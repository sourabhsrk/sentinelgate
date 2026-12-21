import type { FastifyBaseLogger } from "fastify";
import type { ApiKeyRepository, AuthContext, KeyStore } from "../ports.ts";
import { TtlCache } from "./ttlCache.ts";

export const KEY_TTL_MS = 30_000; // revocation takes effect within 30 s
export const UNKNOWN_KEY_TTL_MS = 10_000; // brief negative cache so key-guessing can't hammer the DB
const TOUCH_EVERY_MS = 60_000;

/** Caches key lookups and throttles lastUsedAt writes to one per key per minute. */
export function cachedKeyStore(repo: ApiKeyRepository, log: FastifyBaseLogger, now: () => number = Date.now): KeyStore {
  const cache = new TtlCache<AuthContext | null>(10_000, now);
  const lastTouched = new Map<string, number>();
  return {
    resolve: (hashedKey) =>
      cache.get(hashedKey, (v) => (v ? KEY_TTL_MS : UNKNOWN_KEY_TTL_MS), () => repo.findActiveByHash(hashedKey)),
    touch(apiKeyId) {
      const t = now();
      const last = lastTouched.get(apiKeyId);
      if (last !== undefined && t - last < TOUCH_EVERY_MS) return;
      lastTouched.set(apiKeyId, t);
      repo.touchLastUsed(apiKeyId, new Date(t)).catch((err: unknown) => log.warn({ err }, "failed to update lastUsedAt"));
    },
  };
}
