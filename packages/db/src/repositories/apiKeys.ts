import { prisma } from "../client.ts";

export interface ApiKeyAuth {
  apiKeyId: string;
  orgId: string;
}

/** Active (non-revoked) key by SHA-256 hash, or null. */
export async function findActiveApiKeyByHash(hashedKey: string): Promise<ApiKeyAuth | null> {
  const key = await prisma.apiKey.findUnique({
    where: { hashedKey },
    select: { id: true, orgId: true, revokedAt: true },
  });
  return key && !key.revokedAt ? { apiKeyId: key.id, orgId: key.orgId } : null;
}

export async function touchApiKeyLastUsed(apiKeyId: string, at: Date = new Date()): Promise<void> {
  await prisma.apiKey.update({ where: { id: apiKeyId }, data: { lastUsedAt: at } });
}
