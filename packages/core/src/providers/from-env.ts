import { DEFAULT_CUTOFFS, type SimilarityCutoffs } from "../layers/embedding.ts";
import type { ChatModel, Embedder } from "../types.ts";
import { createChatModel, createEmbedder } from "./openai-compatible.ts";

export interface AiProviders {
  embedder: Embedder | null;
  judge: ChatModel | null;
  judgeTimeoutMs: number;
  /** Layer 2 similarity cut-offs; tune per embedding model (phase 8). */
  cutoffs: SimilarityCutoffs;
}

/** Build providers from env. With no AI_API_KEY, layers 2 and 3 are off and rules still run. */
export function aiProvidersFromEnv(env: Record<string, string | undefined> = process.env): AiProviders {
  const apiKey = env.AI_API_KEY?.trim();
  const baseUrl = env.AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const judgeTimeoutMs = Number(env.AI_JUDGE_TIMEOUT_MS ?? 3000);
  const cutoffs = parseCutoffs(env.AI_SIMILARITY_LOW, env.AI_SIMILARITY_HIGH);
  if (!apiKey) return { embedder: null, judge: null, judgeTimeoutMs, cutoffs };
  const embeddingModel = env.AI_EMBEDDING_MODEL?.trim();
  const judgeModel = env.AI_JUDGE_MODEL?.trim();
  return {
    embedder: embeddingModel
      ? createEmbedder({ baseUrl, apiKey, model: embeddingModel, dimensions: Number(env.AI_EMBEDDING_DIMENSIONS ?? 1536) })
      : null,
    judge: judgeModel ? createChatModel({ baseUrl, apiKey, model: judgeModel }) : null,
    judgeTimeoutMs,
    cutoffs,
  };
}

export function parseCutoffs(low?: string, high?: string): SimilarityCutoffs {
  const c = { low: low ? Number(low) : DEFAULT_CUTOFFS.low, high: high ? Number(high) : DEFAULT_CUTOFFS.high };
  if (!(c.low > 0 && c.low < c.high && c.high <= 1)) {
    throw new Error(`Invalid similarity cut-offs: need 0 < AI_SIMILARITY_LOW < AI_SIMILARITY_HIGH <= 1 (got ${c.low}, ${c.high})`);
  }
  return c;
}
