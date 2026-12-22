import type { PolicyConfig, RuleConfig } from "@sentinelgate/shared";
import type { Span } from "./pii.ts";
import { checkRulePattern } from "./validate.ts";

export interface CustomRuleResult {
  score: number;
  categories: string[];
  spans: Span[];
  /** Rules that failed to compile; surfaced so the dashboard can show them. */
  invalidRuleIds: string[];
}

const compiled = new Map<string, RegExp | null>();

function compile(rule: RuleConfig): RegExp | null {
  const key = `${rule.type}:${rule.pattern}`;
  if (compiled.has(key)) return compiled.get(key)!;
  let re: RegExp | null = null;
  try {
    // Same check the dashboard runs on save; an unsafe pattern is reported, never executed.
    if (!checkRulePattern(rule.type, rule.pattern).ok) throw new Error("unsafe or invalid pattern");
    if (rule.type === "regex") {
      re = new RegExp(rule.pattern, "giu");
    } else {
      // keyword / topic: comma-separated terms, matched as whole words, case-insensitive.
      const terms = rule.pattern.split(",").map((t) => t.trim()).filter(Boolean);
      if (!terms.length) throw new Error("no terms");
      const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
      re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join("|")})(?![\\p{L}\\p{N}])`, "giu");
    }
  } catch {
    re = null;
  }
  if (compiled.size > 5_000) compiled.clear();
  compiled.set(key, re);
  return re;
}

/**
 * Org-defined rules. The rule's action sets the score relative to the policy's thresholds,
 * so one "max of layer scores" aggregation stays the single source of truth:
 * BLOCK → blockThreshold, FLAG → flagThreshold, REDACT → redaction spans only, ALLOW → no-op.
 *
 * ReDoS: every pattern passes checkRulePattern before it is compiled (see validate.ts).
 */
export function runCustomRules(prompt: string, normalizedTexts: string[], policy: PolicyConfig): CustomRuleResult {
  const categories = new Set<string>();
  const spans: Span[] = [];
  const invalidRuleIds: string[] = [];
  let score = 0;

  for (const rule of policy.rules) {
    if (rule.action === "allow") continue;
    const re = compile(rule);
    if (!re) {
      invalidRuleIds.push(rule.id);
      continue;
    }
    if (rule.action === "redact") {
      for (const m of prompt.matchAll(re)) {
        if (m[0].length) spans.push({ start: m.index, end: m.index + m[0].length, category: rule.category });
      }
      if (spans.length) categories.add(rule.category);
      continue;
    }
    const hit = [prompt, ...normalizedTexts].some((t) => {
      re.lastIndex = 0;
      return re.test(t);
    });
    if (!hit) continue;
    categories.add(rule.category);
    score = Math.max(score, rule.action === "block" ? policy.blockThreshold : policy.flagThreshold);
  }
  return { score, categories: [...categories], spans, invalidRuleIds };
}
