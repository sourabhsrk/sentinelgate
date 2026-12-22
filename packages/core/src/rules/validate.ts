import safeRegex from "safe-regex2";
import type { RuleType } from "@sentinelgate/shared";

export const MAX_CUSTOM_PATTERN_LENGTH = 500;
export const MAX_RULE_TERMS = 50;
export const MAX_TERM_LENGTH = 100;

export type PatternCheck = { ok: true } | { ok: false; error: string };

/**
 * Static safety check for a custom rule pattern. Runs on save (dashboard) AND when the pipeline
 * compiles a rule, so a bad pattern that reached the database some other way is skipped, not run.
 *
 * ReDoS: rejects nested quantifiers (star height > 1, e.g. `(a+)+`) via safe-regex2, and
 * backreferences (which make matching exponential in general). The dashboard adds a timed run
 * in a worker thread for what static analysis can't see, like overlapping alternation `(a|a)*`.
 */
export function checkRulePattern(type: RuleType, pattern: string): PatternCheck {
  if (!pattern.trim()) return { ok: false, error: "Pattern is empty." };
  if (pattern.length > MAX_CUSTOM_PATTERN_LENGTH) {
    return { ok: false, error: `Pattern is longer than ${MAX_CUSTOM_PATTERN_LENGTH} characters.` };
  }
  if (type !== "regex") {
    const terms = pattern.split(",").map((t) => t.trim()).filter(Boolean);
    if (!terms.length) return { ok: false, error: "Add at least one term (comma-separated)." };
    if (terms.length > MAX_RULE_TERMS) return { ok: false, error: `Use at most ${MAX_RULE_TERMS} terms.` };
    const long = terms.find((t) => t.length > MAX_TERM_LENGTH);
    if (long) return { ok: false, error: `Each term must be at most ${MAX_TERM_LENGTH} characters.` };
    return { ok: true };
  }
  let re: RegExp;
  try {
    re = new RegExp(pattern, "giu");
  } catch (err) {
    return { ok: false, error: `Not a valid regular expression: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (/\\[1-9]|\\k</.test(pattern)) return { ok: false, error: "Backreferences (\\1, \\k<name>) aren't allowed: they can make matching very slow." };
  let safe: boolean;
  try {
    safe = safeRegex(re);
  } catch {
    safe = false;
  }
  if (!safe) return { ok: false, error: "This pattern can take exponential time on some inputs (nested repetition like (a+)+). Simplify it." };
  if (re.test("")) return { ok: false, error: "This pattern matches empty text, so it would match every prompt." };
  return { ok: true };
}
