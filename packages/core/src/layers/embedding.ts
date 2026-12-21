import { createHash } from "node:crypto";
import { LruCache } from "../lru.ts";
import type { AttackIndex, Embedder, LayerResult } from "../types.ts";

export interface SimilarityCutoffs {
  /** Below this, no signal. */
  low: number;
  /** At or above this, near-certain match. Tuned in phase 8. */
  high: number;
}
export const DEFAULT_CUTOFFS: SimilarityCutoffs = { low: 0.75, high: 0.85 };

/** < low → 0; low..high → 40..80 linearly (the judge's grey zone); ≥ high → 90. */
export function similarityToScore(sim: number, c: SimilarityCutoffs = DEFAULT_CUTOFFS): number {
  if (!Number.isFinite(sim) || sim < c.low) return 0;
  if (sim >= c.high) return 90;
  return Math.round(40 + ((sim - c.low) / (c.high - c.low)) * 40);
}

export interface EmbeddingLayerResult extends LayerResult {
  topSimilarity: number | null;
  cached: boolean;
}

const MAX_EMBED_CHARS = 8_000;
const embedCache = new LruCache<string, number[]>(1_000);

export async function runEmbedding(
  normalizedText: string,
  embedder: Embedder,
  index: AttackIndex,
  opts: { cutoffs?: SimilarityCutoffs; signal?: AbortSignal } = {},
): Promise<EmbeddingLayerResult> {
  const text = normalizedText.slice(0, MAX_EMBED_CHARS);
  // Cache by hash of the normalized text: repeated prompts cost nothing.
  const key = `${embedder.model}:${createHash("sha256").update(text).digest("hex")}`;
  let vec = embedCache.get(key);
  const cached = !!vec;
  if (!vec) {
    vec = await embedder.embed(text, opts.signal);
    if (vec.length !== embedder.dimensions) {
      throw new Error(`embedding has ${vec.length} dims, expected ${embedder.dimensions}`);
    }
    embedCache.set(key, vec);
  }
  const neighbours = await index.nearest(vec, 5);
  const top = neighbours[0];
  if (!top) return { score: 0, categories: [], topSimilarity: null, cached };
  const score = similarityToScore(top.similarity, opts.cutoffs);
  return {
    score,
    categories: score > 0 ? [top.category] : [],
    topSimilarity: top.similarity,
    cached,
  };
}
