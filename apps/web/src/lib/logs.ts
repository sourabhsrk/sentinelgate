import type { LogFilter, Verdict } from "@sentinelgate/db";

export const PAGE_SIZE = 25;

export const VERDICTS = ["ALLOW", "FLAG", "REDACT", "BLOCK"] as const satisfies readonly Verdict[];

export const RANGES = {
  "24h": { label: "Last 24 hours", ms: 24 * 3600_000 },
  "7d": { label: "Last 7 days", ms: 7 * 24 * 3600_000 },
  "30d": { label: "Last 30 days", ms: 30 * 24 * 3600_000 },
  all: { label: "All time", ms: null },
} as const;
export type RangeKey = keyof typeof RANGES;

export interface LogQuery {
  verdict: Verdict | null;
  category: string | null;
  range: RangeKey;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;

/** Reads filters from the URL. Anything invalid is ignored (falls back to the default), never an error page. */
export function parseLogQuery(params: Params): LogQuery {
  const verdict = one(params.verdict)?.toUpperCase();
  const category = one(params.category);
  const range = one(params.range);
  const page = Number(one(params.page));
  return {
    verdict: (VERDICTS as readonly string[]).includes(verdict ?? "") ? (verdict as Verdict) : null,
    category: category && /^[a-z][a-z0-9_]{1,39}$/.test(category) ? category : null,
    range: range && range in RANGES ? (range as RangeKey) : "7d",
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
  };
}

export function toLogFilter(q: LogQuery, now: Date = new Date()): LogFilter {
  const ms = RANGES[q.range].ms;
  return {
    ...(q.verdict ? { verdict: q.verdict } : {}),
    ...(q.category ? { category: q.category } : {}),
    ...(ms ? { since: new Date(now.getTime() - ms) } : {}),
  };
}

/** URL for the same filters on another page (defaults left out to keep links short). */
export function logsHref(q: LogQuery, patch: Partial<LogQuery> = {}): string {
  const n = { ...q, ...patch };
  const sp = new URLSearchParams();
  if (n.verdict) sp.set("verdict", n.verdict.toLowerCase());
  if (n.category) sp.set("category", n.category);
  if (n.range !== "7d") sp.set("range", n.range);
  if (n.page > 1) sp.set("page", String(n.page));
  const s = sp.toString();
  return s ? `/logs?${s}` : "/logs";
}

export function pageCount(total: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

// ---------- Layer details stored in RequestLog.layerScores (written by the API's log mapper) ----------

export type LayerName = "rules" | "embedding" | "judge";
export type LayerStatus = "ran" | "skipped" | "disabled" | "error" | "unknown";

export interface LayerDetails {
  scores: Record<LayerName, number | null>;
  status: Record<LayerName, LayerStatus>;
  timingsMs: Partial<Record<LayerName | "total", number>>;
  matchedRuleIds: string[];
  topSimilarity: number | null;
  judgeLabel: string | null;
  judgeFailure: string | null;
  errors: Partial<Record<"embedding" | "judge", string>>;
}

const LAYERS: LayerName[] = ["rules", "embedding", "judge"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : null);

/** Defensive parse: the column is JSON, and older rows may lack fields. */
export function parseLayerDetails(json: unknown): LayerDetails {
  const o = isObj(json) ? json : {};
  const layers = isObj(o.layers) ? o.layers : {};
  const timings = isObj(o.timingsMs) ? o.timingsMs : {};
  const errors = isObj(o.errors) ? o.errors : {};
  const scores = {} as LayerDetails["scores"];
  const status = {} as LayerDetails["status"];
  for (const l of LAYERS) {
    scores[l] = num(o[l]);
    const s = str(layers[l]);
    status[l] = s === "ran" || s === "skipped" || s === "disabled" || s === "error" ? s : scores[l] === null ? "unknown" : "ran";
  }
  const timingsMs: LayerDetails["timingsMs"] = {};
  for (const k of [...LAYERS, "total"] as const) {
    const t = num(timings[k]);
    if (t !== null) timingsMs[k] = t;
  }
  return {
    scores,
    status,
    timingsMs,
    matchedRuleIds: Array.isArray(o.matchedRuleIds) ? o.matchedRuleIds.filter((x): x is string => typeof x === "string") : [],
    topSimilarity: num(o.topSimilarity),
    judgeLabel: str(o.judgeLabel),
    judgeFailure: str(o.judgeFailure),
    errors: {
      ...(str(errors.embedding) ? { embedding: str(errors.embedding)! } : {}),
      ...(str(errors.judge) ? { judge: str(errors.judge)! } : {}),
    },
  };
}

/** Why the judge wasn't asked. Rules decide alone when they reach the block level, which also skips the embedding layer. */
export function judgeSkipReason(d: LayerDetails): string {
  const before = Math.max(d.scores.rules ?? 0, d.scores.embedding ?? 0);
  const rulesDecided = d.status.embedding === "skipped" || (before >= 30 && before <= 80);
  return rulesDecided ? "Skipped: the rules alone already decided" : "Skipped: the score was already clear (outside 30–80)";
}

/** Why a log is in the review queue, in plain words. */
export function reviewReason(row: { needsReview: boolean; verdict: Verdict }, d: LayerDetails): string {
  if (row.needsReview) return "Layers disagreed: the cheap layers scored it high, the judge said safe. Likely bypass attempt.";
  if (d.judgeFailure) return "Flagged because the judge didn't answer in time (fail closed). Check whether it was harmless.";
  return "Flagged: risky enough to mark, not enough to block.";
}

/** Pre-select the log's own category when it's an attack category, else prompt_injection. */
export function pickCategory(logCats: string[], attackCats: string[]): string {
  return (
    logCats.find((c) => attackCats.includes(c)) ??
    (attackCats.includes("prompt_injection") ? "prompt_injection" : (attackCats[0] ?? "prompt_injection"))
  );
}

/** Text to store as an attack pattern: the redacted preview, without the cut-off ellipsis. */
export function patternTextFromPreview(preview: string | null): string | null {
  const t = (preview ?? "").replace(/…$/, "").trim();
  return t.length >= 8 ? t : null;
}
