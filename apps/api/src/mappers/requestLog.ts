import { createHash } from "node:crypto";
import { detectPii, promptPreview, type PipelineResult } from "@sentinelgate/core";
import type { CheckResponse, Verdict } from "@sentinelgate/shared";
import type { AuthContext, LogEntry } from "../ports.ts";

/**
 * Pure mapping from one check to its RequestLog row.
 * Privacy: the raw prompt is never stored, only its SHA-256 and an always-redacted preview.
 * `result` is null when the pipeline failed and the request was failed closed.
 */
export function toRequestLogEntry(input: {
  auth: AuthContext;
  prompt: string;
  response: CheckResponse;
  result: PipelineResult | null;
  policyId: string | null;
}): LogEntry {
  const { auth, prompt, response, result, policyId } = input;
  return {
    id: response.requestId,
    orgId: auth.orgId,
    apiKeyId: auth.apiKeyId,
    promptHash: createHash("sha256").update(prompt).digest("hex"),
    promptPreview: promptPreview(prompt, result?.details.piiSpans ?? detectPii(prompt).spans),
    verdict: response.verdict.toUpperCase() as Uppercase<Verdict>,
    riskScore: response.riskScore,
    categories: response.categories,
    // Detailed reasons stay in the logs; clients only get the verdict and categories.
    layerScores: {
      ...(result?.layerScores ?? { rules: null, embedding: null, judge: null }),
      policyId,
      layers: result?.details.layers ?? null,
      timingsMs: result?.details.timingsMs ?? null,
      matchedRuleIds: result?.details.matchedRuleIds ?? [],
      topSimilarity: result?.details.topSimilarity ?? null,
      judgeLabel: result?.details.judgeLabel ?? null,
      judgeFailure: result?.details.judgeFailure ?? null,
      errors: result?.details.errors ?? null,
    },
    judgeUsed: result?.judgeUsed ?? false,
    latencyMs: response.latencyMs,
    needsReview: result?.needsReview ?? false,
  };
}
