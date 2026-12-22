import "server-only";
import { createTextModel, type TextModel } from "@sentinelgate/core";

/**
 * The demo "app" the guardrail protects: a plain assistant that only ever sees prompts the guardrail let through
 * (the redacted text when there was something to redact). Its answers are shown once and never stored.
 */
export const ASSISTANT_SYSTEM_PROMPT =
  "You are a helpful assistant inside the SentinelGate demo. Answer clearly and briefly (at most 120 words), in plain text without Markdown.";

export const ASSISTANT_MAX_TOKENS = 400;
export const ASSISTANT_TIMEOUT_MS = 20_000;

let cached: TextModel | null | undefined;

export function getAssistant(): TextModel | null {
  if (cached !== undefined) return cached;
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_CHAT_MODEL || process.env.AI_JUDGE_MODEL;
  cached = apiKey && model
    ? createTextModel({ baseUrl: process.env.AI_BASE_URL || "https://api.openai.com/v1", apiKey, model })
    : null;
  return cached;
}
