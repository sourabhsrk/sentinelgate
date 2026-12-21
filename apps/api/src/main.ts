import { aiProvidersFromEnv } from "@sentinelgate/core";
import { prisma } from "@sentinelgate/db";
import { pino } from "pino";
import { buildApp } from "./app.ts";
import { loadEnv } from "./env.ts";
import { batchedLogSink, prismaAttackIndex, prismaKeyStore, prismaPolicyStore } from "./services/prismaStores.ts";

const env = loadEnv();
const ai = aiProvidersFromEnv();

// Never log credentials or prompt bodies (Fastify doesn't log bodies by default).
const logger = pino({ level: env.LOG_LEVEL, redact: ["req.headers.authorization", "req.headers.cookie"] });
const logs = batchedLogSink(logger);

const app = await buildApp(
  {
    keys: prismaKeyStore(logger),
    policies: prismaPolicyStore(),
    logs,
    pipeline: {
      embedder: ai.embedder,
      attackIndex: ai.embedder ? prismaAttackIndex(ai.embedder.model) : null,
      judge: ai.judge,
    },
    judgeTimeoutMs: ai.judgeTimeoutMs,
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
  { embedding: !!ai.embedder, judge: !!ai.judge },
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
