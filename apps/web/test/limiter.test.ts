import { describe, expect, it } from "vitest";
import { WindowLimiter } from "../src/lib/limiter.ts";

describe("WindowLimiter", () => {
  it("allows up to the limit per window, then frees up", () => {
    let t = 0;
    const l = new WindowLimiter(2, 1000, () => t);
    expect(l.tryTake()).toBe(true);
    expect(l.tryTake()).toBe(true);
    expect(l.tryTake()).toBe(false);
    t = 1000;
    expect(l.tryTake()).toBe(true);
  });
});
