import type { PipelineDeps, SimilarityCutoffs } from "@sentinelgate/core";
import type { RequestLogInsert } from "@sentinelgate/db";
import type { PolicyConfig } from "@sentinelgate/shared";

/**
 * Ports: what the HTTP layer and services depend on.
 * Repositories are the raw data access (Prisma in production, fakes in tests);
 * stores wrap them with caching; the composition root (main.ts) wires them together.
 */

/** Who a request acts for. One key, one workspace (personal project, no multi-tenant keys). */
export interface AuthContext {
  orgId: string;
}
export type LogEntry = RequestLogInsert;

// ---- Repositories (raw data access) ----
export interface PolicyRepository {
  findActive(orgId: string): Promise<PolicyConfig | null>;
}
export interface RequestLogRepository {
  insertMany(rows: LogEntry[]): Promise<unknown>;
}

// ---- Stores (cached / batched views used on the hot path) ----
export interface PolicyStore {
  getActive(orgId: string): Promise<PolicyConfig>;
}
export interface LogSink {
  /** Resolves once the entry is written, or after a short limit when the database is slow. Never rejects. */
  save(entry: LogEntry): Promise<void>;
  /** Waits for writes that are still running (shutdown). */
  flush(): Promise<void>;
}

/** Everything buildApp needs. */
export interface AppDeps {
  /** The single API key (SENTINELGATE_API_KEY) and the workspace it acts for. */
  auth: { apiKey: string; orgId: string };
  policies: PolicyStore;
  logs: LogSink;
  pipeline: PipelineDeps;
  judgeTimeoutMs: number;
  /** Layer 2 similarity cut-offs (defaults when omitted). */
  cutoffs?: SimilarityCutoffs;
  /** Readiness probe (DB ping). */
  ping: () => Promise<void>;
}
