import type { Verdict } from "./check.ts";

export type RuleType = "regex" | "keyword" | "topic";

/** A custom org rule, as the detection pipeline sees it (decoupled from Prisma). */
export interface RuleConfig {
  id: string;
  type: RuleType;
  pattern: string;
  category: string;
  action: Verdict;
}

/** Everything the pipeline needs to know about an org's active policy. */
export interface PolicyConfig {
  id: string;
  flagThreshold: number;
  blockThreshold: number;
  useLlmJudge: boolean;
  /** Ask the judge about every prompt, not only grey-zone scores. Slower and more AI calls. */
  alwaysJudge: boolean;
  redactPii: boolean;
  rules: RuleConfig[];
}

export const DEFAULT_POLICY: PolicyConfig = {
  id: "default",
  flagThreshold: 40,
  blockThreshold: 70,
  useLlmJudge: true,
  alwaysJudge: false,
  redactPii: true,
  rules: [],
};
