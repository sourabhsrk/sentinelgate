import type { PipelineDeps, SimilarityCutoffs } from "@sentinelgate/core";
import type { ApiKeyAuth, RequestLogInsert } from "@sentinelgate/db";
import type { PolicyConfig } from "@sentinelgate/shared";

/**
 * Ports: what the HTTP layer and services depend on.
 * Repositories are the raw data access (Prisma in production, fakes in tests);
 * stores wrap them with caching; the composition root (main.ts) wires them together.
 */

export type AuthContext = ApiKeyAuth;
export type LogEntry = RequestLogInsert;

// ---- Repositories (raw data access) ----
export interface ApiKeyRepository {
  findActiveByHash(hashedKey: string): Promise<AuthContext | null>;
  touchLastUsed(apiKeyId: string, at: Date): Promise<void>;
}
export interface PolicyRepository {
  findActive(orgId: string): Promise<PolicyConfig | null>;
}
export interface RequestLogRepository {
  insertMany(rows: LogEntry[]): Promise<unknown>;
}

// ---- Stores (cached / batched views used on the hot path) ----
export interface KeyStore {
  /** Active key by hash; null = unknown or revoked. */
  resolve(hashedKey: string): Promise<AuthContext | null>;
  /** Record usage (throttled, fire-and-forget). */
  touch(apiKeyId: string): void;
}
export interface PolicyStore {
  getActive(orgId: string): Promise<PolicyConfig>;
}
export interface LogSink {
  enqueue(entry: LogEntry): void;
  flush(): Promise<void>;
}

/** Everything buildApp needs. */
export interface AppDeps {
  keys: KeyStore;
  policies: PolicyStore;
  logs: LogSink;
  pipeline: PipelineDeps;
  judgeTimeoutMs: number;
  /** Layer 2 similarity cut-offs (defaults when omitted). */
  cutoffs?: SimilarityCutoffs;
  /** Readiness probe (DB ping). */
  ping: () => Promise<void>;
}
