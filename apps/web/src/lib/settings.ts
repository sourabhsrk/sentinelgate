import "server-only";

/**
 * The dashboard has no sign-in by design (owner's choice, 2026-12-22): it is a single-workspace demo
 * that records no user data. It always works on one organization, and a public deploy is read-only.
 */
export const WORKSPACE_ORG_ID = process.env.SENTINELGATE_ORG_ID || "demo_org";

/**
 * True on the public deploy: every write (policy settings, rules) is refused on the server.
 * There is no sign-in, so on Vercel a forgotten setting means read-only; only an explicit "false" opens it.
 */
export function isReadOnly(): boolean {
  return isLocked(process.env.DASHBOARD_READ_ONLY);
}

/**
 * True when the review queue can only be viewed. It has its own switch (REVIEW_READ_ONLY), so the policy page can be
 * open to visitors while nobody can teach the guardrail bad attack patterns. A read-only dashboard locks it too.
 */
export function isReviewReadOnly(): boolean {
  return isReadOnly() || isLocked(process.env.REVIEW_READ_ONLY);
}

/** Missing or misspelled values fall back to the safe choice: locked on Vercel, open on your own computer. */
function isLocked(value: string | undefined): boolean {
  if (parseFlag(value)) return true;
  const off = ["0", "false", "no", "off"].includes((value ?? "").trim().toLowerCase());
  return !off && Boolean(process.env.VERCEL);
}

export function parseFlag(v: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((v ?? "").trim().toLowerCase());
}

export class ReadOnlyError extends Error {
  constructor(message = "This dashboard is read-only. Changes are disabled on the public demo.") {
    super(message);
    this.name = "ReadOnlyError";
  }
}

/** Call first in every server action that writes. The UI hides write controls too, but this is the real guard. */
export function assertWritable(): void {
  if (isReadOnly()) throw new ReadOnlyError();
}

/** The same guard for review actions. */
export function assertReviewWritable(): void {
  if (isReviewReadOnly()) throw new ReadOnlyError("The review queue is view-only here.");
}
