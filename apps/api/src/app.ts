import cors from "@fastify/cors";
import Fastify, { type FastifyBaseLogger } from "fastify";
import type { PipelineDeps } from "@sentinelgate/core";
import { checkRoutes } from "./routes/check.ts";
import { healthRoutes } from "./routes/health.ts";
import { SlidingWindowLimiter } from "./services/rateLimiter.ts";
import type { AuthContext, KeyStore, LogSink, PolicyStore } from "./services/types.ts";

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

export interface AppDeps {
  keys: KeyStore;
  policies: PolicyStore;
  logs: LogSink;
  pipeline: PipelineDeps;
  judgeTimeoutMs: number;
  /** Readiness probe (DB ping). */
  ping: () => Promise<void>;
}

export interface AppOptions {
  /** Shared pino logger; omit for a silent app (tests). */
  logger?: FastifyBaseLogger;
  corsOrigins?: string[];
  rateLimitPerMinute?: number;
  /** Failed-auth attempts allowed per IP per minute. */
  authFailuresPerMinute?: number;
}

export async function buildApp(deps: AppDeps, opts: AppOptions = {}) {
  const app = Fastify({
    ...(opts.logger ? { loggerInstance: opts.logger } : { logger: false }),
    bodyLimit: 128 * 1024, // 20k chars of 4-byte UTF-8 plus JSON overhead
    trustProxy: true, // behind Render/Railway/Fly load balancers
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(cors, {
    // Browsers only (the dashboard). Server-to-server SDK calls don't use CORS.
    origin: opts.corsOrigins?.length ? opts.corsOrigins : false,
    methods: ["GET", "POST"],
  });

  app.setErrorHandler((err: { statusCode?: number; code?: string; message: string }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, "unhandled error");
    return reply.status(status).send({
      error: { code: status >= 500 ? "internal_error" : (err.code ?? "bad_request"), message: status >= 500 ? "Internal server error" : err.message },
    });
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: { code: "not_found", message: "Route not found" } }));

  await app.register(healthRoutes, { deps });
  await app.register(checkRoutes, {
    deps,
    keyLimiter: new SlidingWindowLimiter(opts.rateLimitPerMinute ?? 60),
    authFailLimiter: new SlidingWindowLimiter(opts.authFailuresPerMinute ?? 20),
  });
  return app;
}
