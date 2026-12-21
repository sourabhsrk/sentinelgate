import { describe, expect, it, vi } from "vitest";
import { PolicySettingsSchema, RuleSchema } from "../src/lib/forms.ts";

vi.mock("server-only", () => ({}));
const { probeRegex } = await import("../src/lib/regexProbe.ts");

describe("form schemas", () => {
  it("requires flag < block and reads checkboxes", () => {
    const ok = PolicySettingsSchema.safeParse({ flagThreshold: "40", blockThreshold: "70", useLlmJudge: "on", alwaysJudge: "on" });
    expect(ok.data).toEqual({ flagThreshold: 40, blockThreshold: 70, useLlmJudge: true, alwaysJudge: true, redactPii: false });
    expect(PolicySettingsSchema.safeParse({ flagThreshold: "70", blockThreshold: "70" }).success).toBe(false);
  });
  it("turns off 'judge every prompt' when the judge is off", () => {
    const r = PolicySettingsSchema.safeParse({ flagThreshold: "40", blockThreshold: "70", alwaysJudge: "on" });
    expect(r.data?.alwaysJudge).toBe(false);
  });
  it("validates rules", () => {
    expect(RuleSchema.safeParse({ type: "keyword", pattern: "falcon", category: "Confidential_Project", action: "block" }).data?.category).toBe("confidential_project");
    expect(RuleSchema.safeParse({ type: "keyword", pattern: "x", category: "has space", action: "block" }).success).toBe(false);
    expect(RuleSchema.safeParse({ type: "keyword", pattern: "x", category: "ok_cat", action: "allow" }).success).toBe(false);
  });
});

describe("probeRegex", () => {
  it("passes a normal pattern", async () => {
    expect(await probeRegex("\\bEMP-\\d{5}\\b")).toEqual({ ok: true });
  });
  it("times out on overlapping alternation that static checks miss", async () => {
    const r = await probeRegex("^(a|a)*$");
    expect(r.ok).toBe(false);
  }, 5000);
});
