import { z } from "zod";

/** Public API contract for POST /v1/check. Shared by the API, dashboard and SDK. */
export const VERDICTS = ["allow", "flag", "redact", "block"] as const;
export const VerdictSchema = z.enum(VERDICTS);
export type Verdict = z.infer<typeof VerdictSchema>;

export const MAX_PROMPT_CHARS = 20_000;

export const CheckRequest = z.object({
  prompt: z.string().min(1).max(MAX_PROMPT_CHARS),
  context: z
    .object({
      userId: z.string().max(200).optional(),
      app: z.string().max(200).optional(),
    })
    .optional(),
});
export type CheckRequest = z.infer<typeof CheckRequest>;

export const CheckResponse = z.object({
  requestId: z.string(),
  verdict: VerdictSchema,
  riskScore: z.number().int().min(0).max(100),
  categories: z.array(z.string()),
  redactedPrompt: z.string().nullable(),
  latencyMs: z.number(),
});
export type CheckResponse = z.infer<typeof CheckResponse>;

export const ErrorResponse = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;
