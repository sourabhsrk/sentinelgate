import { createHash, randomUUID } from "node:crypto";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { detectPii, promptPreview, runPipeline, type PipelineResult } from "@sentinelgate/core";
import { hashApiKey, looksLikeApiKey } from "@sentinelgate/db";
import { CheckRequest, type CheckResponse, type Verdict } from "@sentinelgate/shared";
import type { AppDeps } from "../app.ts";
import type { SlidingWindowLimiter, RateLimitResult } from "../services/rateLimiter.ts";

interface Opts {
  deps: AppDeps;
  keyLimiter: SlidingWindowLimiter;
  authFailLimiter: SlidingWindowLimiter;
}

const fail = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ error: { code, message } });

function setRateHeaders(reply: FastifyReply, r: RateLimitResult) {
  reply.header("x-ratelimit-limit", r.limit).header("x-ratelimit-remaining", r.remaining);
  if (!r.allowed) reply.header("retry-after", r.retryAfterSec);
}

export const checkRoutes: FastifyPluginAsync<Opts> = async (app, { deps, keyLimiter, authFailLimiter }) => {
  /** API key auth, then a per-key rate limit. Runs before the body is validated. */
  async function authenticate(req: FastifyRequest, reply: FastifyReply) {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const ctx = looksLikeApiKey(token) ? await deps.keys.resolve(hashApiKey(token)) : null;
    if (!ctx) {
      const r = authFailLimiter.hit(`ip:${req.ip}`);
      if (!r.allowed) {
        setRateHeaders(reply, r);
        return fail(reply, 429, "rate_limited", "Too many failed authentication attempts");
      }
      return fail(reply, 401, "unauthorized", "Missing, invalid or revoked API key");
    }
    const r = keyLimiter.hit(`key:${ctx.apiKeyId}`);
    setRateHeaders(reply, r);
    if (!r.allowed) return fail(reply, 429, "rate_limited", `Rate limit of ${r.limit} requests per minute exceeded`);
    req.auth = ctx;
    deps.keys.touch(ctx.apiKeyId);
  }

  app.post("/v1/check", { preHandler: authenticate }, async (req, reply) => {
    const started = performance.now();
    const auth = req.auth!;
    const body = CheckRequest.safeParse(req.body);
    if (!body.success) {
      const issue = body.error.issues[0];
      return fail(reply, 400, "invalid_request", issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid request body");
    }
    const { prompt } = body.data;
    const requestId = `req_${randomUUID().replace(/-/g, "")}`;

    let result: PipelineResult | null = null;
    let policyId: string | null = null;
    try {
      const policy = await deps.policies.getActive(auth.orgId);
      policyId = policy.id;
      result = await runPipeline(prompt, policy, deps.pipeline, { judgeTimeoutMs: deps.judgeTimeoutMs });
    } catch (err) {
      // Fail closed: if we couldn't examine the prompt, it does not get through.
      req.log.error({ err, requestId }, "pipeline failed; failing closed");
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

    await reply.send(response);

    // Logged after the response, batched off the request path. Raw prompts are never stored.
    deps.logs.enqueue({
      id: requestId,
      orgId: auth.orgId,
      apiKeyId: auth.apiKeyId,
      promptHash: createHash("sha256").update(prompt).digest("hex"),
      promptPreview: promptPreview(prompt, result?.details.piiSpans ?? detectPii(prompt).spans),
      verdict: response.verdict.toUpperCase() as Uppercase<Verdict>,
      riskScore: response.riskScore,
      categories: response.categories,
      layerScores: {
        ...(result?.layerScores ?? { rules: null, embedding: null, judge: null }),
        policyId,
        layers: result?.details.layers ?? null,
        timingsMs: result?.details.timingsMs ?? null,
        matchedRuleIds: result?.details.matchedRuleIds ?? [],
        topSimilarity: result?.details.topSimilarity ?? null,
        judgeLabel: result?.details.judgeLabel ?? null,
        judgeFailure: result?.details.judgeFailure ?? null,
      },
      judgeUsed: result?.judgeUsed ?? false,
      latencyMs,
      needsReview: result?.needsReview ?? false,
    });
    return reply;
  });
};
