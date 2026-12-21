/** Composition root: the only file that wires real infrastructure (Prisma, AI providers) together. */
import { aiProvidersFromEnv } from "@sentinelgate/core";
import {
  findActiveApiKeyByHash,
  findActivePolicyConfig,
  findNearestAttacks,
  insertRequestLogs,
  prisma,
  touchApiKeyLastUsed,
} from "@sentinelgate/db";
import { pino } from "pino";
import { buildApp } from "./app.ts";
import { loadEnv } from "./env.ts";
import { cachedKeyStore } from "./stores/keyStore.ts";
import { batchedLogSink } from "./stores/logSink.ts";
import { cachedPolicyStore } from "./stores/policyStore.ts";

const env = loadEnv();
const ai = aiProvidersFromEnv();

// Never log credentials or prompt bodies (Fastify doesn't log bodies by default).
const logger = pino({ level: env.LOG_LEVEL, redact: ["req.headers.authorization", "req.headers.cookie"] });

const logs = batchedLogSink({ insertMany: insertRequestLogs }, logger);

const app = await buildApp(
  {
    keys: cachedKeyStore({ findActiveByHash: findActiveApiKeyByHash, touchLastUsed: touchApiKeyLastUsed }, logger),
    policies: cachedPolicyStore({ findActive: findActivePolicyConfig }),
    logs,
    pipeline: {
      embedder: ai.embedder,
      attackIndex: ai.embedder ? { nearest: (vec, k) => findNearestAttacks(vec, k, ai.embedder!.model) } : null,
      judge: ai.judge,
    },
    judgeTimeoutMs: ai.judgeTimeoutMs,
    cutoffs: ai.cutoffs,
    ping: async () => {
      await prisma.$queryRaw`SELECT 1`;
    },
  },
  {
    logger,
    corsOrigins: env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
    rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE,
  },
);

logger.info(
  { embedding: ai.embedder?.model ?? false, judge: ai.judge?.model ?? false, cutoffs: ai.cutoffs },
  ai.embedder || ai.judge ? "AI layers enabled" : "AI_API_KEY not set: running with layer 1 (rules) only",
);

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutting down");
  await app.close();
  await logs.stop(); // flush queued request logs
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

// Open a DB connection before taking traffic so the first request doesn't pay for it.
await prisma.$queryRaw`SELECT 1`.catch((err: unknown) => logger.warn({ err }, "database not reachable at startup"));
await app.listen({ port: env.PORT, host: env.HOST });
