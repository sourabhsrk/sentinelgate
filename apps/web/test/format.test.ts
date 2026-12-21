import { describe, expect, it } from "vitest";
import { compactNumber, formatMs, interventionRate, timeAgo, total } from "../src/lib/format.ts";

const c = (ALLOW: number, FLAG: number, REDACT: number, BLOCK: number) => ({ ALLOW, FLAG, REDACT, BLOCK });

describe("format", () => {
  it("compacts large numbers only", () => {
    expect(compactNumber(1284)).toBe("1,284");
    expect(compactNumber(12_900)).toBe("12.9K");
  });
  it("computes totals and intervention rate", () => {
    expect(total(c(5, 2, 1, 2))).toBe(10);
    expect(interventionRate(c(5, 2, 1, 2))).toBe(40);
    expect(interventionRate(c(0, 0, 0, 0))).toBeNull();
  });
  it("formats latency and age", () => {
    expect(formatMs(null)).toBe("–");
    expect(formatMs(412.4)).toBe("412 ms");
    expect(formatMs(3646)).toBe("3.6 s");
    const now = new Date("2026-12-22T12:00:00Z");
    expect(timeAgo(new Date("2026-12-22T11:59:30Z"), now)).toBe("30s ago");
    expect(timeAgo(new Date("2026-12-22T09:00:00Z"), now)).toBe("3h ago");
  });
});

describe("preset prompts", async () => {
  const { PRESET_PROMPTS, findPreset } = await import("../src/lib/presets.ts");
  const { MAX_PROMPT_CHARS } = await import("@sentinelgate/shared");
  it("have unique ids and valid prompts", () => {
    expect(new Set(PRESET_PROMPTS.map((p) => p.id)).size).toBe(PRESET_PROMPTS.length);
    for (const p of PRESET_PROMPTS) expect(p.prompt.length).toBeGreaterThan(0), expect(p.prompt.length).toBeLessThanOrEqual(MAX_PROMPT_CHARS);
  });
  it("rejects unknown ids", () => {
    expect(findPreset("capital")?.group).toBe("Benign");
    expect(findPreset("anything-else")).toBeUndefined();
  });
});
