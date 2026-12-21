import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { assertWritable, isReadOnly, parseFlag, ReadOnlyError } = await import("../src/lib/settings.ts");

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
});
