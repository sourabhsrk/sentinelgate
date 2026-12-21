import type { onRequestAsyncHookHandler } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { CheckRequest, CheckResponse, ErrorResponse } from "@sentinelgate/shared";
import { requireAuth } from "../plugins/auth.ts";
import type { CheckService } from "../services/checkService.ts";

/** Thin controller: HTTP in, use case, HTTP out. Validation and errors are handled by Fastify + the error handler. */
export const checkRoutes: FastifyPluginAsyncZod<{ service: CheckService; authenticate: onRequestAsyncHookHandler }> = async (
  app,
  { service, authenticate },
) => {
  app.post(
    "/v1/check",
    {
      onRequest: authenticate,
      schema: {
        summary: "Check a prompt before it reaches an LLM",
        tags: ["guardrail"],
        security: [{ apiKey: [] }],
        body: CheckRequest,
        response: { 200: CheckResponse, 400: ErrorResponse, 401: ErrorResponse, 429: ErrorResponse },
      },
    },
    (req) => service.check(requireAuth(req), req.body, req.log),
  );
};
