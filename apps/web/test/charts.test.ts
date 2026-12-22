import { describe, expect, it } from "vitest";
import { axisTicks, dayLabel, fillDays, percent } from "../src/lib/charts.ts";
import { judgeSkipReason, parseLayerDetails } from "../src/lib/logs.ts";

describe("daily chart", () => {
  const now = new Date("2027-01-01T00:30:00Z");
  it("fills missing days with zeros and ends today, in UTC", () => {
    const days = fillDays([{ day: "2026-12-31", verdict: "BLOCK", count: 3 }, { day: "2026-12-31", verdict: "ALLOW", count: 2 }], 3, now);
    expect(days.map((d) => d.day)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(days.map((d) => d.total)).toEqual([0, 5, 0]);
    expect(days[1]!.counts).toEqual({ ALLOW: 2, REDACT: 0, FLAG: 0, BLOCK: 3 });
  });
  it("ignores rows outside the window", () => {
    expect(fillDays([{ day: "2026-01-01", verdict: "ALLOW", count: 9 }], 3, now).every((d) => d.total === 0)).toBe(true);
  });
  it("labels days in UTC", () => expect(dayLabel("2026-12-21")).toBe("21 Dec"));
});

describe("axisTicks", () => {
  it("uses clean whole numbers that cover the maximum, five at most", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(52)).toEqual([0, 20, 40, 60]);
    for (let max = 1; max <= 3000; max++) {
      const t = axisTicks(max);
      expect(t.length).toBeLessThanOrEqual(5);
      expect(t.at(-1)!).toBeGreaterThanOrEqual(max);
      expect(t.every(Number.isInteger)).toBe(true);
    }
  });
});

it("percent has no value without traffic", () => {
  expect(percent(0, 0)).toBeNull();
  expect(percent(20, 52)).toBe(38);
});

describe("layer status text", () => {
  it("recognises a layer that's turned off", () => {
    expect(parseLayerDetails({ rules: 0, layers: { rules: "ran", judge: "disabled" } }).status.judge).toBe("disabled");
  });
  it("explains why the judge was skipped", () => {
    const decided = parseLayerDetails({ rules: 84, embedding: null, layers: { rules: "ran", embedding: "skipped", judge: "skipped" } });
    expect(judgeSkipReason(decided)).toMatch(/rules alone/);
    const clear = parseLayerDetails({ rules: 0, embedding: 0, layers: { rules: "ran", embedding: "ran", judge: "skipped" } });
    expect(judgeSkipReason(clear)).toMatch(/already clear/);
  });
});
