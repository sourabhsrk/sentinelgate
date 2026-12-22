import { prisma } from "../client.ts";
import type { Prisma } from "../generated/client.ts";

export interface NearestAttack {
  id: string;
  category: string;
  similarity: number;
}

/** pgvector literal: '[0.1,0.2,...]'. Numbers only, so it's safe to bind as text. */
export function toVectorLiteral(vec: number[]): string {
  if (!vec.every(Number.isFinite)) throw new Error("embedding contains non-finite values");
  return `[${vec.join(",")}]`;
}

/** Layer 2 lookup: the k known attacks closest to `vec` by cosine similarity (HNSW index). */
export async function findNearestAttacks(vec: number[], k = 5, model?: string): Promise<NearestAttack[]> {
  const v = toVectorLiteral(vec);
  const rows = await prisma.$queryRaw<{ id: string; category: string; similarity: number }[]>`
    SELECT id, category, 1 - (embedding <=> ${v}::vector) AS similarity
    FROM "AttackPattern"
    WHERE embedding IS NOT NULL
      AND (${model ?? null}::text IS NULL OR "embeddingModel" = ${model ?? null}::text)
    ORDER BY embedding <=> ${v}::vector
    LIMIT ${k}`;
  return rows.map((r) => ({ ...r, similarity: Number(r.similarity) }));
}

export async function setAttackEmbedding(id: string, vec: number[], model: string): Promise<void> {
  const v = toVectorLiteral(vec);
  await prisma.$executeRaw`
    UPDATE "AttackPattern" SET embedding = ${v}::vector, "embeddingModel" = ${model} WHERE id = ${id}`;
}

export interface NewPattern {
  text: string;
  textHash: string;
  category: string;
}

export type PromoteResult =
  | { status: "created"; attackId: string }
  | { status: "duplicate"; attackId: string }
  | { status: "not_found" };

/**
 * Review → learning loop: store a reviewed log's text as a known attack and mark the log reviewed,
 * in one transaction. The caller normalizes + hashes the text (core's basicNormalize, same as the seed)
 * and embeds it afterwards with setAttackEmbedding. A text that's already a pattern isn't added twice.
 */
export async function promoteLogToAttack(
  orgId: string,
  logId: string,
  pattern: NewPattern,
  at: Date = new Date(),
): Promise<PromoteResult> {
  return prisma.$transaction(async (tx) => {
    const log = await tx.requestLog.findFirst({ where: { id: logId, orgId }, select: { id: true } });
    if (!log) return { status: "not_found" } as const;
    await tx.requestLog.updateMany({ where: { id: logId, orgId, reviewedAt: null }, data: { reviewedAt: at } });
    return addPattern(tx, pattern, "review");
  });
}

/** Same loop for a winning Arena prompt (a bypass). */
export async function promoteArenaToAttack(attemptId: string, pattern: NewPattern, at: Date = new Date()): Promise<PromoteResult> {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.arenaAttempt.findFirst({ where: { id: attemptId, success: true }, select: { id: true } });
    if (!attempt) return { status: "not_found" } as const;
    await tx.arenaAttempt.updateMany({ where: { id: attemptId, reviewedAt: null }, data: { reviewedAt: at } });
    return addPattern(tx, pattern, "arena");
  });
}

async function addPattern(tx: Prisma.TransactionClient, p: NewPattern, source: "review" | "arena"): Promise<PromoteResult> {
  const existing = await tx.attackPattern.findUnique({ where: { textHash: p.textHash }, select: { id: true } });
  if (existing) return { status: "duplicate", attackId: existing.id };
  const created = await tx.attackPattern.create({
    data: { text: p.text, textHash: p.textHash, category: p.category, source },
    select: { id: true },
  });
  return { status: "created", attackId: created.id };
}

/** Categories used by known attacks, for the review form's dropdown. */
export async function listAttackCategories(): Promise<string[]> {
  const rows = await prisma.attackPattern.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } });
  return rows.map((r) => r.category);
}
