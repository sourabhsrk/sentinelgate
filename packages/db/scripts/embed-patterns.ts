/**
 * Embeds every AttackPattern that has no vector yet (or one from a different model).
 *   pnpm db:embed            pnpm db:embed -- --all   (re-embed everything)
 */
import "./env.ts";
import { aiProvidersFromEnv, basicNormalize } from "@sentinelgate/core";
import { prisma, setAttackEmbedding } from "../src/index.ts";

const CONCURRENCY = 4;

async function main() {
  const { embedder } = aiProvidersFromEnv();
  if (!embedder) {
    console.error("AI_API_KEY and AI_EMBEDDING_MODEL must be set in .env to embed patterns.");
    process.exitCode = 1;
    return;
  }
  const all = process.argv.includes("--all");
  const todo = await prisma.$queryRaw<{ id: string; text: string }[]>`
    SELECT id, text FROM "AttackPattern"
    WHERE ${all} OR embedding IS NULL OR "embeddingModel" IS DISTINCT FROM ${embedder.model}`;
  console.log(`Embedding ${todo.length} pattern(s) with ${embedder.model} (${embedder.dimensions} dims)…`);

  let done = 0;
  let failed = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        try {
          // Same normalization the pipeline applies to incoming prompts.
          const vec = await embedder.embed(basicNormalize(row.text));
          await setAttackEmbedding(row.id, vec, embedder.model);
          done++;
        } catch (e) {
          failed++;
          console.error(`  ${row.id}: ${(e as Error).message}`);
        }
      }
    }),
  );
  console.log(`Done: ${done} embedded, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

main().finally(() => prisma.$disconnect());
