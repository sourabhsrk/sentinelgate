"use server";

import { aiProvidersFromEnv, runPipeline, type AiProviders } from "@sentinelgate/core";
import { findActivePolicyConfig, findNearestAttacks } from "@sentinelgate/db";
import { DEFAULT_POLICY, type Verdict } from "@sentinelgate/shared";
import { parseLayerDetails, type LayerDetails } from "@/lib/logs";
import { TESTER_MAX_CHARS } from "@/lib/presets";
import { WORKSPACE_ORG_ID } from "@/lib/settings";
import { testerBudget } from "@/lib/testerBudget";

export type LayerTestResult =
  | {
      ok: true;
      verdict: Verdict;
      riskScore: number;
      categories: string[];
      redactedPrompt: string | null;
      details: LayerDetails;
      flagAt: number;
      blockAt: number;
      everyLayer: boolean;
    }
  | { ok: false; error: string };

// Kept between calls so the embedding cache (keyed by embedder) works, like in the API.
let providers: AiProviders | undefined;

/**
 * Live tester: the API's own pipeline, called directly because the API contract hides layer details from clients.
 * Nothing is logged or stored. `everyLayer` turns off the shortcuts, so each layer gives its own opinion.
 */
export async function runLayerTest(rawPrompt: string, everyLayer: boolean): Promise<LayerTestResult> {
  const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
  if (!prompt) return { ok: false, error: "Type a prompt or pick one above." };
  if (prompt.length > TESTER_MAX_CHARS) return { ok: false, error: `Keep it under ${TESTER_MAX_CHARS} characters.` };
  if (!testerBudget.tryTake()) return { ok: false, error: "The demo is busy. Wait a minute and try again." };

  const all = everyLayer === true;
  try {
    const ai = (providers ??= aiProvidersFromEnv());
    const embedder = ai.embedder;
    const policy = (await findActivePolicyConfig(WORKSPACE_ORG_ID)) ?? DEFAULT_POLICY;
    const r = await runPipeline(
      prompt,
      policy,
      {
        embedder,
        attackIndex: embedder ? { nearest: (vec, k) => findNearestAttacks(vec, k, embedder.model) } : null,
        judge: ai.judge,
      },
      { judgeTimeoutMs: ai.judgeTimeoutMs, cutoffs: ai.cutoffs, shortCircuit: !all, forceJudge: all },
    );
    return {
      ok: true,
      verdict: r.verdict,
      riskScore: r.riskScore,
      categories: r.categories,
      redactedPrompt: r.redactedPrompt,
      details: parseLayerDetails({ ...r.layerScores, ...r.details }),
      flagAt: policy.flagThreshold,
      blockAt: policy.blockThreshold,
      everyLayer: all,
    };
  } catch (err) {
    console.error("[dashboard] live tester failed:", err);
    return { ok: false, error: "The check couldn't run. The real API would block this prompt (it fails closed)." };
  }
}
