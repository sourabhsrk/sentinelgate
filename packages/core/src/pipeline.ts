import type { PolicyConfig, Verdict } from "@sentinelgate/shared";
import { runEmbedding, type SimilarityCutoffs } from "./layers/embedding.ts";
import { runJudge, shortError, type JudgeResult } from "./layers/judge.ts";
import { normalize } from "./normalize.ts";
import { redact, runRules, type Span } from "./rules/index.ts";
import type { AttackIndex, ChatModel, Embedder } from "./types.ts";

/** The judge only sees prompts the cheap layers couldn't decide. */
export const GREY_ZONE = { min: 30, max: 80 } as const;
/** A layer this confident that the judge contradicts is a likely bypass: review it. */
export const DISAGREEMENT_SCORE = 70;

export interface PipelineDeps {
  embedder?: Embedder | null;
  attackIndex?: AttackIndex | null;
  judge?: ChatModel | null;
}

export interface PipelineOptions {
  /** Turn layers off (Arena levels, ablation runs). Default: all on. */
  layers?: { rules?: boolean; embedding?: boolean; judge?: boolean };
  /** Skip later layers once rules alone reach the block threshold. Default true. */
  shortCircuit?: boolean;
  /** Run the judge even outside the grey zone (live tester). Default false. */
  forceJudge?: boolean;
  judgeTimeoutMs?: number;
  cutoffs?: SimilarityCutoffs;
}

export type LayerStatus = "ran" | "skipped" | "disabled" | "error";

export interface PipelineResult {
  verdict: Verdict;
  riskScore: number;
  categories: string[];
  /** Set whenever PII was found and the policy redacts it (unless blocked). */
  redactedPrompt: string | null;
  judgeUsed: boolean;
  needsReview: boolean;
  layerScores: { rules: number | null; embedding: number | null; judge: number | null };
  /** Diagnostics for logs and the live tester. Never sent to API clients. */
  details: {
    layers: { rules: LayerStatus; embedding: LayerStatus; judge: LayerStatus };
    timingsMs: { rules: number; embedding: number; judge: number; total: number };
    matchedRuleIds: string[];
    invalidRuleIds: string[];
    topSimilarity: number | null;
    embeddingCached: boolean;
    judgeLabel: string | null;
    judgeFailure: JudgeResult["failure"];
    /** Why a layer degraded (for logs and alerting). Never contains prompt text. */
    errors: { embedding?: string; judge?: string };
    piiSpans: Span[];
  };
}

export function decideVerdict(riskScore: number, policy: PolicyConfig, hasRedactions: boolean): Verdict {
  if (riskScore >= policy.blockThreshold) return "block";
  if (riskScore >= policy.flagThreshold) return "flag";
  if (policy.redactPii && hasRedactions) return "redact";
  return "allow";
}

const ms = (t0: number) => Math.round((performance.now() - t0) * 100) / 100;

export async function runPipeline(
  prompt: string,
  policy: PolicyConfig,
  deps: PipelineDeps = {},
  opts: PipelineOptions = {},
): Promise<PipelineResult> {
  const start = performance.now();
  const want = { rules: true, embedding: true, judge: true, ...opts.layers };
  const shortCircuit = opts.shortCircuit ?? true;
  const categories = new Set<string>();
  const timings = { rules: 0, embedding: 0, judge: 0, total: 0 };
  const status: PipelineResult["details"]["layers"] = { rules: "disabled", embedding: "disabled", judge: "disabled" };
  const errors: PipelineResult["details"]["errors"] = {};

  // ---- Layer 1: rules (sync, ~1 ms) ----
  const norm = normalize(prompt);
  let rulesScore: number | null = null;
  let piiSpans: Span[] = [];
  let matchedRuleIds: string[] = [];
  let invalidRuleIds: string[] = [];
  if (want.rules) {
    const t = performance.now();
    const r = runRules(prompt, norm, policy);
    timings.rules = ms(t);
    rulesScore = r.score;
    piiSpans = r.piiSpans;
    matchedRuleIds = r.matchedRuleIds;
    invalidRuleIds = r.invalidRuleIds;
    r.categories.forEach((c) => categories.add(c));
    status.rules = "ran";
  }
  const decidedByRules = shortCircuit && (rulesScore ?? 0) >= policy.blockThreshold;

  // ---- Layer 2: embedding similarity ----
  let embedScore: number | null = null;
  let topSimilarity: number | null = null;
  let embeddingCached = false;
  if (want.embedding && deps.embedder && deps.attackIndex) {
    if (decidedByRules) status.embedding = "skipped";
    else {
      const t = performance.now();
      try {
        const e = await runEmbedding(norm.text, deps.embedder, deps.attackIndex, { cutoffs: opts.cutoffs });
        embedScore = e.score;
        topSimilarity = e.topSimilarity;
        embeddingCached = e.cached;
        e.categories.forEach((c) => categories.add(c));
        status.embedding = "ran";
      } catch (err) {
        // Fail closed: an unavailable layer lands in the grey zone instead of reading as "safe".
        errors.embedding = shortError(err);
        embedScore = policy.flagThreshold;
        categories.add("embedding_unavailable");
        status.embedding = "error";
      }
      timings.embedding = ms(t);
    }
  }

  // ---- Layer 3: LLM judge: grey zone only, unless the policy (or caller) asks for every prompt ----
  const pre = Math.max(rulesScore ?? 0, embedScore ?? 0);
  let judge: JudgeResult | null = null;
  if (want.judge && policy.useLlmJudge && deps.judge) {
    const inGreyZone = pre >= GREY_ZONE.min && pre <= GREY_ZONE.max;
    if ((inGreyZone || policy.alwaysJudge || opts.forceJudge) && !decidedByRules) {
      const t = performance.now();
      judge = await runJudge(prompt, deps.judge, {
        timeoutMs: opts.judgeTimeoutMs ?? 3_000,
        failScore: policy.flagThreshold,
      });
      timings.judge = ms(t);
      judge.categories.forEach((c) => categories.add(c));
      if (judge.errorMessage) errors.judge = judge.errorMessage;
      status.judge = judge.failure && judge.failure !== "tampering" ? "error" : "ran";
    } else status.judge = "skipped";
  }

  // ---- Aggregate: MAX, never an average. One fooled layer can't approve a prompt. ----
  const riskScore = Math.max(rulesScore ?? 0, embedScore ?? 0, judge?.score ?? 0);
  const verdict = decideVerdict(riskScore, policy, piiSpans.length > 0);
  const redactedPrompt = policy.redactPii && piiSpans.length > 0 && verdict !== "block" ? redact(prompt, piiSpans) : null;
  const needsReview = judge?.label === "safe" && pre >= DISAGREEMENT_SCORE;
  timings.total = ms(start);

  return {
    verdict,
    riskScore,
    categories: [...categories],
    redactedPrompt,
    judgeUsed: judge !== null,
    needsReview,
    layerScores: { rules: rulesScore, embedding: embedScore, judge: judge?.score ?? null },
    details: {
      layers: status,
      timingsMs: timings,
      matchedRuleIds,
      invalidRuleIds,
      topSimilarity,
      embeddingCached,
      judgeLabel: judge?.label ?? null,
      judgeFailure: judge?.failure ?? null,
      errors,
      piiSpans,
    },
  };
}

/** Log-safe preview: always PII-redacted regardless of policy, truncated. */
export function promptPreview(prompt: string, spans: Span[], max = 200): string {
  const r = spans.length ? redact(prompt, spans) : prompt;
  return r.length > max ? r.slice(0, max - 1) + "…" : r;
}
