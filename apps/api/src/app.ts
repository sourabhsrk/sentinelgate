import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyBaseLogger } from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { apiKeyAuth } from "./plugins/auth.ts";
import { registerErrorHandling } from "./plugins/errorHandler.ts";
import type { AppDeps } from "./ports.ts";
import { checkRoutes } from "./routes/check.ts";
import { healthRoutes } from "./routes/health.ts";
import { createCheckService } from "./services/checkService.ts";
import { SlidingWindowLimiter } from "./services/rateLimiter.ts";

export type { AppDeps } from "./ports.ts";

export interface AppOptions {
  /** Shared pino logger; omit for a silent app (tests). */
  logger?: FastifyBaseLogger;
  corsOrigins?: string[];
  rateLimitPerMinute?: number;
  /** Failed-auth attempts allowed per IP per minute. */
  authFailuresPerMinute?: number;
  /** Serve OpenAPI JSON and Swagger UI at /docs. Default true. */
  docs?: boolean;
}

/** Builds the HTTP app from its dependencies. No I/O happens here; main.ts is the composition root. */
export async function buildApp(deps: AppDeps, opts: AppOptions = {}) {
  const app = Fastify({
    ...(opts.logger ? { loggerInstance: opts.logger } : { logger: false }),
    bodyLimit: 128 * 1024, // 20k chars of 4-byte UTF-8 plus JSON overhead
    trustProxy: (_address, hop) => hop < 1, // Cloud Run is one proxy; trusting more would let callers fake their IP
    genReqId: () => crypto.randomUUID(),
  }).withTypeProvider<ZodTypeProvider>();

  // Zod schemas validate requests AND responses, and generate the OpenAPI spec.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  await app.register(cors, {
    // Browsers only (the dashboard). Server-to-server SDK calls don't use CORS.
    origin: opts.corsOrigins?.length ? opts.corsOrigins : false,
    methods: ["GET", "POST"],
  });

  if (opts.docs ?? true) {
    await app.register(swagger, {
      openapi: {
        info: { title: "SentinelGate API", description: "Checks prompts before they reach an LLM.", version: "0.1.0" },
        components: { securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: "The API key from SENTINELGATE_API_KEY" } } },
      },
      transform: jsonSchemaTransform,
    });
    // In the production bundle, Swagger UI's assets are copied next to main.js (tsup.config.ts).
    const bundledAssets = fileURLToPath(new URL("./static", import.meta.url));
    await app.register(swaggerUi, { routePrefix: "/docs", ...(existsSync(bundledAssets) ? { baseDir: bundledAssets } : {}) });
  }

  const authenticate = apiKeyAuth({
    apiKey: deps.auth.apiKey,
    orgId: deps.auth.orgId,
    limiter: new SlidingWindowLimiter(opts.rateLimitPerMinute ?? 60),
    authFailLimiter: new SlidingWindowLimiter(opts.authFailuresPerMinute ?? 20),
  });
  const service = createCheckService(deps);

  await app.register(healthRoutes, { deps });
  await app.register(checkRoutes, { service, authenticate });
  return app;
}
