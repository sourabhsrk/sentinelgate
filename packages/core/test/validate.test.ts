import { describe, expect, it } from "vitest";
import { checkRulePattern } from "../src/index.ts";
import { runCustomRules } from "../src/rules/custom.ts";
import { DEFAULT_POLICY } from "@sentinelgate/shared";

const ok = (type: "regex" | "keyword" | "topic", p: string) => checkRulePattern(type, p).ok;

describe("checkRulePattern", () => {
  it("accepts ordinary patterns", () => {
    expect(ok("regex", "\\bEMP-\\d{5}\\b")).toBe(true);
    expect(ok("regex", "(foo|bar)+baz")).toBe(true);
    expect(ok("regex", "\\p{L}{3,}-\\d+")).toBe(true);
    expect(ok("keyword", "project falcon, falcon roadmap")).toBe(true);
  });
  it.each(["(a+)+$", "(\\w*)*x", "^(\\d+)*$", "(x+x+)+y"])("rejects nested repetition: %s", (p) => {
    expect(ok("regex", p)).toBe(false);
  });
  it("rejects backreferences, invalid syntax and empty matches", () => {
    expect(ok("regex", "(a)\\1")).toBe(false);
    expect(ok("regex", "(unclosed")).toBe(false);
    expect(ok("regex", "x*")).toBe(false);
    expect(ok("regex", "   ")).toBe(false);
  });
  it("limits keyword lists", () => {
    expect(ok("keyword", " , ,")).toBe(false);
    expect(ok("topic", "x".repeat(101))).toBe(false);
    expect(ok("keyword", Array.from({ length: 51 }, (_, i) => `t${i}`).join(","))).toBe(false);
    expect(ok("regex", "a".repeat(501))).toBe(false);
  });
  it("the pipeline skips an unsafe pattern instead of running it", () => {
    const policy = { ...DEFAULT_POLICY, rules: [{ id: "bad", type: "regex" as const, pattern: "(a+)+$", category: "x", action: "block" as const }] };
    const r = runCustomRules("a".repeat(40) + "!", [], policy);
    expect(r.invalidRuleIds).toEqual(["bad"]);
    expect(r.score).toBe(0);
  });
});
