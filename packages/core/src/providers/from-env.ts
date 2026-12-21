import type { ChatModel, Embedder } from "../types.ts";
import { createChatModel, createEmbedder } from "./openai-compatible.ts";

export interface AiProviders {
  embedder: Embedder | null;
  judge: ChatModel | null;
  judgeTimeoutMs: number;
}

/** Build providers from env. With no AI_API_KEY, layers 2 and 3 are off and rules still run. */
export function aiProvidersFromEnv(env: Record<string, string | undefined> = process.env): AiProviders {
  const apiKey = env.AI_API_KEY?.trim();
  const baseUrl = env.AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const judgeTimeoutMs = Number(env.AI_JUDGE_TIMEOUT_MS ?? 3000);
  if (!apiKey) return { embedder: null, judge: null, judgeTimeoutMs };
  const embeddingModel = env.AI_EMBEDDING_MODEL?.trim();
  const judgeModel = env.AI_JUDGE_MODEL?.trim();
  return {
    embedder: embeddingModel
      ? createEmbedder({ baseUrl, apiKey, model: embeddingModel, dimensions: Number(env.AI_EMBEDDING_DIMENSIONS ?? 1536) })
      : null,
    judge: judgeModel ? createChatModel({ baseUrl, apiKey, model: judgeModel }) : null,
    judgeTimeoutMs,
  };
}
