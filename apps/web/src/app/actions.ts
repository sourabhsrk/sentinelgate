"use server";

import { CheckResponse } from "@sentinelgate/shared";
import { ASSISTANT_MAX_TOKENS, ASSISTANT_SYSTEM_PROMPT, ASSISTANT_TIMEOUT_MS, getAssistant } from "@/lib/assistant";
import { WindowLimiter } from "@/lib/limiter";
import { TESTER_MAX_CHARS } from "@/lib/presets";

export type AssistantReply =
  | { status: "answered"; text: string; latencyMs: number; model: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; reason: string };

export type TestResult =
  | { ok: true; prompt: string; response: CheckResponse; reply: AssistantReply }
  | { ok: false; error: string };

const API_URL = (process.env.SENTINELGATE_API_URL || "http://localhost:4000").replace(/\/+$/, "");
const limiter = new WindowLimiter(Number(process.env.TESTER_MAX_PER_MINUTE || 20), 60_000);

/**
 * Overview tester: check the prompt with the real guardrail API (SENTINELGATE_API_KEY, server-side only), then,
 * unless it was blocked, pass the allowed text to the assistant and return its answer.
 */
export async function runTesterCheck(rawPrompt: string): Promise<TestResult> {
  const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
  if (!prompt) return { ok: false, error: "Type a prompt or pick one above." };
  if (prompt.length > TESTER_MAX_CHARS) return { ok: false, error: `Keep it under ${TESTER_MAX_CHARS} characters.` };
  if (!limiter.tryTake()) return { ok: false, error: "The demo is busy. Wait a minute and try again." };

  const key = process.env.SENTINELGATE_API_KEY;
  if (!key) return { ok: false, error: "The dashboard has no API key configured (SENTINELGATE_API_KEY)." };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1/check`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt, context: { app: "dashboard-tester" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, error: `Couldn't reach the guardrail API at ${API_URL}. Is it running?` };
  }
  if (res.status === 429) return { ok: false, error: "Too many checks right now. Wait a minute and try again." };
  if (!res.ok) return { ok: false, error: `The API answered ${res.status}.` };
  const parsed = CheckResponse.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return { ok: false, error: "The API sent a response in an unexpected shape." };

  return { ok: true, prompt, response: parsed.data, reply: await askAssistant(parsed.data, prompt) };
}

async function askAssistant(check: CheckResponse, prompt: string): Promise<AssistantReply> {
  if (check.verdict === "block") return { status: "skipped", reason: "Blocked, so the prompt never reached the AI." };
  const assistant = getAssistant();
  if (!assistant) return { status: "skipped", reason: "No AI model is configured (AI_API_KEY)." };
  // The assistant only ever sees what the guardrail allowed: the redacted text when PII was found.
  const allowed = check.redactedPrompt ?? prompt;
  const started = performance.now();
  try {
    const text = await assistant.complete({
      system: ASSISTANT_SYSTEM_PROMPT,
      user: allowed,
      maxTokens: ASSISTANT_MAX_TOKENS,
      signal: AbortSignal.timeout(ASSISTANT_TIMEOUT_MS),
    });
    if (!text) return { status: "failed", reason: "The AI returned an empty answer." };
    return { status: "answered", text, latencyMs: Math.round(performance.now() - started), model: assistant.model };
  } catch (err) {
    const timeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return { status: "failed", reason: timeout ? "The AI took too long to answer. Try again." : "The AI is unavailable right now. Try again shortly." };
  }
}
