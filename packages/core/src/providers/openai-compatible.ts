import type { ChatModel, Embedder, TextModel } from "../types.ts";

/**
 * Adapters for any OpenAI-compatible HTTP API (OpenAI, Azure OpenAI, Gemini's OpenAI endpoint,
 * Neon AI Gateway, OpenRouter, local servers). Plain fetch, no SDK, so swapping providers is
 * a config change.
 */
export interface OpenAICompatibleConfig {
  baseUrl: string;
  apiKey: string;
}

async function post<T>(cfg: OpenAICompatibleConfig, path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`AI provider ${path} failed: ${res.status} ${text.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

export function createEmbedder(cfg: OpenAICompatibleConfig & { model: string; dimensions: number }): Embedder {
  return {
    model: cfg.model,
    dimensions: cfg.dimensions,
    async embed(text, signal) {
      const data = await post<{ data: { embedding: number[] }[] }>(
        cfg,
        "/embeddings",
        { model: cfg.model, input: text, dimensions: cfg.dimensions },
        signal,
      );
      const vec = data.data[0]?.embedding;
      if (!vec) throw new Error("AI provider returned no embedding");
      return vec;
    },
  };
}

export function createChatModel(cfg: OpenAICompatibleConfig & { model: string }): ChatModel {
  return {
    model: cfg.model,
    async completeJson({ system, user, signal }) {
      const data = await post<{ choices: { message: { content: string | null } }[] }>(
        cfg,
        "/chat/completions",
        {
          model: cfg.model,
          temperature: 0,
          max_tokens: 100,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        },
        signal,
      );
      return data.choices[0]?.message.content ?? "";
    },
  };
}

export function createTextModel(cfg: OpenAICompatibleConfig & { model: string }): TextModel {
  return {
    model: cfg.model,
    async complete({ system, user, maxTokens, signal }) {
      const data = await post<{ choices: { message: { content: string | null } }[] }>(
        cfg,
        "/chat/completions",
        {
          model: cfg.model,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        },
        signal,
      );
      return data.choices[0]?.message.content?.trim() ?? "";
    },
  };
}
