import type { PolicyConfig } from "@sentinelgate/shared";
import type { Prisma } from "@sentinelgate/db";

/** Ports the HTTP layer depends on. Prisma-backed in production, fakes in tests. */

export interface AuthContext {
  apiKeyId: string;
  orgId: string;
}

export interface KeyStore {
  /** Look up an active key by its SHA-256 hash. null = unknown or revoked. */
  resolve(hashedKey: string): Promise<AuthContext | null>;
  /** Record usage (throttled, fire-and-forget). */
  touch(apiKeyId: string): void;
}

export interface PolicyStore {
  getActive(orgId: string): Promise<PolicyConfig>;
}

export type LogEntry = Prisma.RequestLogCreateManyInput;

export interface LogSink {
  enqueue(entry: LogEntry): void;
  flush(): Promise<void>;
}
