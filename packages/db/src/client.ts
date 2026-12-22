import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";

/**
 * One PrismaClient per process (each owns a connection pool).
 * Runtime traffic goes through Neon's pooled DATABASE_URL.
 * The globalThis cache keeps Next.js hot-reload from opening a new pool on every edit.
 */
const globalForPrisma = globalThis as unknown as { __sgPrisma?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({ connectionString, max: Number(process.env.DB_POOL_MAX ?? 10) });
  // Prisma waits only 2 s for a connection by default; a cold Neon connection can take longer.
  return new PrismaClient({ adapter, transactionOptions: { maxWait: 10_000, timeout: 10_000 } });
}

export function getPrisma(): PrismaClient {
  globalForPrisma.__sgPrisma ??= createClient();
  return globalForPrisma.__sgPrisma;
}

/** Lazy proxy so importing this module never needs DATABASE_URL (tests, type-only imports). */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const client = getPrisma() as unknown as Record<PropertyKey, unknown>;
    const value = client[prop];
    return typeof value === "function" ? (value as Function).bind(client) : value;
  },
});
