import { randomUUID } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import { runPipeline, type PipelineDeps, type PipelineResult, type SimilarityCutoffs } from "@sentinelgate/core";
import type { CheckRequest, CheckResponse } from "@sentinelgate/shared";
import { toRequestLogEntry } from "../mappers/requestLog.ts";
import type { AuthContext, LogSink, PolicyStore } from "../ports.ts";

export interface CheckService {
  check(auth: AuthContext, input: CheckRequest, log: FastifyBaseLogger): Promise<CheckResponse>;
}

export function newRequestId(): string {
  return `req_${randomUUID().replace(/-/g, "")}`;
}

/**
 * Use case behind POST /v1/check: load policy → run pipeline → build response → save log.
 * Fails closed: if the prompt can't be examined, the verdict is "block".
 */
export function createCheckService(deps: {
  policies: PolicyStore;
  logs: LogSink;
  pipeline: PipelineDeps;
  judgeTimeoutMs: number;
  cutoffs?: SimilarityCutoffs;
}): CheckService {
  return {
    async check(auth, { prompt }, log) {
      const started = performance.now();
      const requestId = newRequestId();

      let result: PipelineResult | null = null;
      let policyId: string | null = null;
      try {
        const policy = await deps.policies.getActive(auth.orgId);
        policyId = policy.id;
        result = await runPipeline(prompt, policy, deps.pipeline, { judgeTimeoutMs: deps.judgeTimeoutMs, cutoffs: deps.cutoffs });
        const { errors, layers } = result.details;
        if (errors.embedding || errors.judge) log.warn({ requestId, layers, errors }, "detection layer degraded; failed closed");
      } catch (err) {
        log.error({ err, requestId }, "pipeline failed; failing closed");
      }

      const latencyMs = Math.round(performance.now() - started);
      const response: CheckResponse = result
        ? {
            requestId,
            verdict: result.verdict,
            riskScore: result.riskScore,
            categories: result.categories,
            redactedPrompt: result.redactedPrompt,
            latencyMs,
          }
        : { requestId, verdict: "block", riskScore: 100, categories: ["guardrail_unavailable"], redactedPrompt: null, latencyMs };

      // Wait for the write: after the response, Cloud Run may freeze the CPU. latencyMs above doesn't include it.
      await deps.logs.save(toRequestLogEntry({ auth, prompt, response, result, policyId }));
      return response;
    },
  };
}
