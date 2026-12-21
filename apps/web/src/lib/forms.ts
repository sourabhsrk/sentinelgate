import { z } from "zod";
import { MAX_CUSTOM_PATTERN_LENGTH } from "@sentinelgate/core";

/** Result shape every form action returns (works with useActionState). */
export type FormState = {
  status: "idle" | "ok" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const IDLE: FormState = { status: "idle" };

const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const PolicySettingsSchema = z
  .object({
    flagThreshold: z.coerce.number().int("Use a whole number.").min(1, "Use 1 to 99.").max(99, "Use 1 to 99."),
    blockThreshold: z.coerce.number().int("Use a whole number.").min(2, "Use 2 to 100.").max(100, "Use 2 to 100."),
    useLlmJudge: checkbox,
    alwaysJudge: checkbox,
    redactPii: checkbox,
  })
  .refine((v) => v.flagThreshold < v.blockThreshold, { path: ["blockThreshold"], message: "Must be higher than the flag threshold." })
  // "Judge every prompt" means nothing without the judge.
  .transform((v) => ({ ...v, alwaysJudge: v.useLlmJudge && v.alwaysJudge }));

export const RULE_TYPES = ["regex", "keyword", "topic"] as const;
export const RULE_ACTIONS = ["block", "flag", "redact"] as const;

export const RuleSchema = z.object({
  type: z.enum(RULE_TYPES, { message: "Pick a rule type." }),
  pattern: z.string().trim().min(1, "Enter a pattern.").max(MAX_CUSTOM_PATTERN_LENGTH, `Keep it under ${MAX_CUSTOM_PATTERN_LENGTH} characters.`),
  category: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{1,39}$/, "Use 2–40 lowercase letters, digits or underscores, e.g. confidential_project."),
  action: z.enum(RULE_ACTIONS, { message: "Pick an action." }),
});

/** First message per field, for showing next to inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
