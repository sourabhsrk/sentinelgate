/** Per-process TTL cache with in-flight de-duplication (one DB query per key, not one per request). */
export class TtlCache<V> {
  private store = new Map<string, { value: V; expires: number }>();
  private inflight = new Map<string, Promise<V>>();
  constructor(
    private readonly maxEntries = 10_000,
    private readonly now: () => number = Date.now,
  ) {}

  async get(key: string, ttlMs: (v: V) => number, load: () => Promise<V>): Promise<V> {
    const hit = this.store.get(key);
    if (hit && hit.expires > this.now()) return hit.value;
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const p = load()
      .then((value) => {
        if (this.store.size >= this.maxEntries) this.store.delete(this.store.keys().next().value as string);
        this.store.set(key, { value, expires: this.now() + ttlMs(value) });
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  delete(key: string): void {
    this.store.delete(key);
  }
}
