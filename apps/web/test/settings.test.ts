import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assertReviewWritable, assertWritable, isReadOnly, isReviewReadOnly, parseFlag, ReadOnlyError } = await import("../src/lib/settings.ts");

describe("read-only mode", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("parses flags", () => {
    expect(parseFlag("true")).toBe(true);
    expect(parseFlag(" YES ")).toBe(true);
    expect(parseFlag("0")).toBe(false);
    expect(parseFlag(undefined)).toBe(false);
  });
  it("refuses writes when read-only", () => {
    vi.stubEnv("DASHBOARD_READ_ONLY", "true");
    expect(isReadOnly()).toBe(true);
    expect(() => assertWritable()).toThrow(ReadOnlyError);
    vi.stubEnv("DASHBOARD_READ_ONLY", "");
    expect(() => assertWritable()).not.toThrow();
  });
  it("is read-only on Vercel unless it's explicitly turned off", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DASHBOARD_READ_ONLY", "");
    expect(isReadOnly()).toBe(true);
    vi.stubEnv("DASHBOARD_READ_ONLY", "false");
    expect(isReadOnly()).toBe(false);
    vi.stubEnv("DASHBOARD_READ_ONLY", "flase");
    expect(isReadOnly()).toBe(true);
  });
  it("can lock only the review queue", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("DASHBOARD_READ_ONLY", "false");
    vi.stubEnv("REVIEW_READ_ONLY", "true");
    expect(() => assertWritable()).not.toThrow();
    expect(() => assertReviewWritable()).toThrow(ReadOnlyError);
    vi.stubEnv("REVIEW_READ_ONLY", "false");
    expect(() => assertReviewWritable()).not.toThrow();
  });
  it("keeps the review queue locked on Vercel by default, and whenever the dashboard is read-only", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DASHBOARD_READ_ONLY", "false");
    vi.stubEnv("REVIEW_READ_ONLY", "");
    expect(isReviewReadOnly()).toBe(true);
    vi.stubEnv("DASHBOARD_READ_ONLY", "true");
    vi.stubEnv("REVIEW_READ_ONLY", "false");
    expect(isReviewReadOnly()).toBe(true);
  });
});

describe("runWrite", async () => {
  const { runWrite } = await import("../src/lib/safeAction.ts");
  afterEach(() => vi.unstubAllEnvs());
  it("refuses in read-only mode without running the write", async () => {
    vi.stubEnv("DASHBOARD_READ_ONLY", "true");
    const write = vi.fn(async () => ({ status: "ok" as const }));
    const r = await runWrite("test", write);
    expect(write).not.toHaveBeenCalled();
    expect(r).toMatchObject({ status: "error", message: expect.stringContaining("read-only") });
  });
  it("refuses review actions when only the review queue is view-only", async () => {
    vi.stubEnv("DASHBOARD_READ_ONLY", "false");
    vi.stubEnv("REVIEW_READ_ONLY", "true");
    const { addAsAttackAction, markReviewedAction } = await import("../src/app/review/actions.ts");
    for (const action of [addAsAttackAction, markReviewedAction]) {
      const r = await action({ status: "idle" }, new FormData());
      expect(r).toMatchObject({ status: "error", message: expect.stringContaining("view-only") });
    }
  });
  it("turns unexpected errors into a plain message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await runWrite("test", async () => { throw new Error("db down"); });
    expect(r).toEqual({ status: "error", message: "Something went wrong on the server. Try again in a moment." });
    spy.mockRestore();
  });
});
