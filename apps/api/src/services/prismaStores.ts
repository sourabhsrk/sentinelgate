import type { FastifyBaseLogger } from "fastify";
import { findNearestAttacks, prisma } from "@sentinelgate/db";
import type { AttackIndex } from "@sentinelgate/core";
import { DEFAULT_POLICY, type PolicyConfig } from "@sentinelgate/shared";
import { TtlCache } from "./ttlCache.ts";
import type { AuthContext, KeyStore, LogEntry, LogSink, PolicyStore } from "./types.ts";

const KEY_TTL_MS = 30_000; // revocation takes effect within 30 s
const UNKNOWN_KEY_TTL_MS = 10_000; // brief negative cache so key-guessing can't hammer the DB
const POLICY_TTL_MS = 60_000;
const TOUCH_EVERY_MS = 60_000;

export function prismaKeyStore(log: FastifyBaseLogger): KeyStore {
  const cache = new TtlCache<AuthContext | null>();
  const lastTouched = new Map<string, number>();
  return {
    resolve: (hashedKey) =>
      cache.get(
        hashedKey,
        (v) => (v ? KEY_TTL_MS : UNKNOWN_KEY_TTL_MS),
        async () => {
          const key = await prisma.apiKey.findUnique({
            where: { hashedKey },
            select: { id: true, orgId: true, revokedAt: true },
          });
          return key && !key.revokedAt ? { apiKeyId: key.id, orgId: key.orgId } : null;
        },
      ),
    touch(apiKeyId) {
      const now = Date.now();
      if (now - (lastTouched.get(apiKeyId) ?? 0) < TOUCH_EVERY_MS) return;
      lastTouched.set(apiKeyId, now);
      prisma.apiKey
        .update({ where: { id: apiKeyId }, data: { lastUsedAt: new Date(now) } })
        .catch((err: unknown) => log.warn({ err }, "failed to update lastUsedAt"));
    },
  };
}

export function prismaPolicyStore(): PolicyStore {
  const cache = new TtlCache<PolicyConfig>();
  return {
    getActive: (orgId) =>
      cache.get(
        orgId,
        () => POLICY_TTL_MS,
        async () => {
          const p = await prisma.policy.findFirst({
            where: { orgId, isActive: true },
            include: { rules: { where: { enabled: true }, orderBy: { createdAt: "asc" } } },
          });
          if (!p) return { ...DEFAULT_POLICY, id: `default:${orgId}` };
          return {
            id: p.id,
            flagThreshold: p.flagThreshold,
            blockThreshold: p.blockThreshold,
            useLlmJudge: p.useLlmJudge,
            redactPii: p.redactPii,
            rules: p.rules.map((r) => ({
              id: r.id,
              type: r.type.toLowerCase() as PolicyConfig["rules"][number]["type"],
              pattern: r.pattern,
              category: r.category,
              action: r.action.toLowerCase() as PolicyConfig["rules"][number]["action"],
            })),
          };
        },
      ),
  };
}

export function prismaAttackIndex(embeddingModel: string): AttackIndex {
  return { nearest: (vec, k) => findNearestAttacks(vec, k, embeddingModel) };
}

/**
 * Batches RequestLog inserts off the request path: flush every second or every 100 rows.
 * Bounded so a DB outage can't exhaust memory (oldest entries are dropped and counted).
 */
export function batchedLogSink(log: FastifyBaseLogger, opts = { intervalMs: 1_000, batchSize: 100, maxQueue: 10_000 }): LogSink & { stop(): Promise<void> } {
  let queue: LogEntry[] = [];
  let flushing: Promise<void> | null = null;

  const flush = async (): Promise<void> => {
    if (flushing) await flushing;
    if (!queue.length) return;
    const batch = queue;
    queue = [];
    flushing = prisma.requestLog
      .createMany({ data: batch })
      .then(() => undefined)
      .catch((err: unknown) => log.error({ err, dropped: batch.length }, "failed to write request logs"))
      .finally(() => {
        flushing = null;
      });
    await flushing;
  };

  const timer = setInterval(() => void flush(), opts.intervalMs);
  timer.unref();

  return {
    enqueue(entry) {
      if (queue.length >= opts.maxQueue) {
        queue.shift();
        log.warn("request log queue full, dropping oldest entry");
      }
      queue.push(entry);
      if (queue.length >= opts.batchSize) void flush();
    },
    flush,
    async stop() {
      clearInterval(timer);
      await flush();
    },
  };
}
