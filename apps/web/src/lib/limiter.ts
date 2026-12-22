/**
 * One shared budget for the Overview tester on this server instance. It counts requests, not people:
 * nothing about the visitor (IP, cookie) is read or kept, in line with "no user tracking".
 */
export class WindowLimiter {
  private hits: number[] = [];
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a hit if there's room; returns false when the budget is spent. */
  tryTake(): boolean {
    const t = this.now();
    this.hits = this.hits.filter((h) => t - h < this.windowMs);
    if (this.hits.length >= this.limit) return false;
    this.hits.push(t);
    return true;
  }
}
