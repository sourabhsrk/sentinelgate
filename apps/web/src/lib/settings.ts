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
  const flag = process.env.DASHBOARD_READ_ONLY?.trim();
  return flag ? parseFlag(flag) : Boolean(process.env.VERCEL);
}

export function parseFlag(v: string | undefined): boolean {
  return ["1", "true", "yes", "on"].includes((v ?? "").trim().toLowerCase());
}

export class ReadOnlyError extends Error {
  constructor() {
    super("This dashboard is read-only. Changes are disabled on the public demo.");
    this.name = "ReadOnlyError";
  }
}

/** Call first in every server action that writes. The UI hides write controls too, but this is the real guard. */
export function assertWritable(): void {
  if (isReadOnly()) throw new ReadOnlyError();
}
