// Small process-local TTL cache with bounded size and LRU-ish eviction (drop-oldest-inserted).
// NOT shared across serverless instances and NOT a cold-start fix: entries vanish with the
// process. Use for per-instance dedupe of external calls only.
export type TtlCacheOptions = { maxEntries: number; ttlMs: number };

export class TtlCache<T> {
  private map = new Map<string, { value: T; expiresAt: number }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor({ maxEntries, ttlMs }: TtlCacheOptions) {
    if (maxEntries < 1 || ttlMs < 1) throw new RangeError("maxEntries and ttlMs must be >= 1");
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, now = Date.now()): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= now) {
      // expired: evict just this entry, not the whole map
      this.map.delete(key);
      return undefined;
    }
    // refresh insertion order so the LRU-ish victim is the least recently used
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.map.size >= this.maxEntries) {
      // drop the oldest insertion (first map key) — bounded memory without a full clear
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: now + this.ttlMs });
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

/**
 * Single-flight: concurrent identical keys share one in-flight promise, so a burst of
 * requests for the same grid triggers at most one external call. Failures are NOT cached
 * (the promise is removed) so a retry can attempt again immediately.
 */
export function singleFlight<K, V>(fn: (key: K) => Promise<V>): (key: K) => Promise<V> {
  const inflight = new Map<K, Promise<V>>();
  return (key: K) => {
    const existing = inflight.get(key);
    if (existing) return existing;
    const p = fn(key).finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}
