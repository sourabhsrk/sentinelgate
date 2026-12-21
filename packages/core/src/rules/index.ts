import type { PolicyConfig } from "@sentinelgate/shared";
import type { Normalized } from "../normalize.ts";
import { runCustomRules } from "./custom.ts";
import { combineWeights, matchPhrases } from "./injection.ts";
import { detectPii, type Span } from "./pii.ts";

export interface RulesResult {
  score: number;
  categories: string[];
  /** Spans in the ORIGINAL prompt to redact (PII, secrets, custom REDACT rules). */
  piiSpans: Span[];
  matchedRuleIds: string[];
  invalidRuleIds: string[];
}

/** Hiding an attack behind an encoding is itself a signal. */
const OBFUSCATION_BONUS = 15;

export function runRules(prompt: string, norm: Normalized, policy: PolicyConfig): RulesResult {
  const texts = [
    { text: norm.text, decoded: false },
    ...norm.variants.map((v) => ({ text: v.text, decoded: true })),
  ];
  const hits = matchPhrases(texts);
  const obfuscated = hits.some((h) => h.viaDecoding);
  const phraseScore = combineWeights(hits.map((h) => h.rule.weight + (h.viaDecoding ? OBFUSCATION_BONUS : 0)));

  const pii = detectPii(prompt);
  const custom = runCustomRules(prompt, texts.map((t) => t.text), policy);

  const categories = new Set<string>([...hits.map((h) => h.rule.category), ...pii.categories, ...custom.categories]);
  if (obfuscated) categories.add("obfuscation");

  return {
    score: Math.max(phraseScore, pii.score, custom.score),
    categories: [...categories],
    piiSpans: [...pii.spans, ...custom.spans],
    matchedRuleIds: hits.map((h) => h.rule.id),
    invalidRuleIds: custom.invalidRuleIds,
  };
}

export { detectPii, redact, type Span } from "./pii.ts";
export { PHRASE_RULES, combineWeights } from "./injection.ts";
