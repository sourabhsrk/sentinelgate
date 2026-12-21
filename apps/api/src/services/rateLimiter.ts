/**
 * Sliding-window rate limiter (weighted previous + current fixed window), in memory.
 * Good for a single instance; swap for @upstash/ratelimit when running several.
 */
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSec: number;
}

export class SlidingWindowLimiter {
  private windows = new Map<string, { start: number; prev: number; curr: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  hit(key: string): RateLimitResult {
    const t = this.now();
    const windowStart = t - (t % this.windowMs);
    let w = this.windows.get(key);
    if (!w || windowStart - w.start >= 2 * this.windowMs) w = { start: windowStart, prev: 0, curr: 0 };
    else if (windowStart !== w.start) w = { start: windowStart, prev: w.curr, curr: 0 };

    const elapsed = (t - windowStart) / this.windowMs;
    const estimated = w.prev * (1 - elapsed) + w.curr;
    if (estimated + 1 > this.limit) {
      this.windows.set(key, w);
      return { allowed: false, limit: this.limit, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((windowStart + this.windowMs - t) / 1000)) };
    }
    w.curr++;
    this.windows.set(key, w);
    this.gc(t);
    return { allowed: true, limit: this.limit, remaining: Math.max(0, Math.floor(this.limit - estimated - 1)), retryAfterSec: 0 };
  }

  private lastGc = 0;
  private gc(t: number) {
    if (t - this.lastGc < this.windowMs) return;
    this.lastGc = t;
    for (const [k, w] of this.windows) if (t - w.start >= 2 * this.windowMs) this.windows.delete(k);
  }
}
