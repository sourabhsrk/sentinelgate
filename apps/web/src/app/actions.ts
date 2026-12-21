"use server";

import { CheckResponse } from "@sentinelgate/shared";
import { findPreset } from "@/lib/presets";

export type TestResult =
  | { ok: true; presetId: string; prompt: string; response: CheckResponse }
  | { ok: false; presetId: string; error: string };

const API_URL = (process.env.SENTINELGATE_API_URL || "http://localhost:4000").replace(/\/+$/, "");

/**
 * Sends one preset prompt through the real guardrail API with the workspace's demo key.
 * The key stays on the server; the browser only ever sends a preset id.
 */
export async function runPresetCheck(presetId: string): Promise<TestResult> {
  const preset = findPreset(presetId);
  if (!preset) return { ok: false, presetId, error: "Unknown prompt." };
  const key = process.env.SG_DEMO_KEY;
  if (!key) return { ok: false, presetId, error: "The dashboard has no API key configured (SG_DEMO_KEY)." };

  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1/check`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt: preset.prompt, context: { app: "dashboard-tester" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, presetId, error: `Couldn't reach the guardrail API at ${API_URL}. Is it running?` };
  }
  if (res.status === 429) return { ok: false, presetId, error: "Too many checks right now. Wait a minute and try again." };
  if (!res.ok) return { ok: false, presetId, error: `The API answered ${res.status}.` };

  const parsed = CheckResponse.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return { ok: false, presetId, error: "The API sent a response in an unexpected shape." };
  return { ok: true, presetId, prompt: preset.prompt, response: parsed.data };
}
