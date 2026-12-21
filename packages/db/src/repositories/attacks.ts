import { prisma } from "../client.ts";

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
