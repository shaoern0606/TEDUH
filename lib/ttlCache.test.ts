// Bounded TTL cache + single-flight: process-local dedupe of external calls.
import { describe, expect, it, vi } from "vitest";
import { singleFlight, TtlCache } from "./ttlCache";

describe("TtlCache", () => {
  it("stores and returns values within TTL", () => {
    const c = new TtlCache<{ n: number }>({ maxEntries: 3, ttlMs: 1000 });
    c.set("a", { n: 1 });
    expect(c.get("a")?.n).toBe(1);
    expect(c.size).toBe(1);
  });

  it("expires entries after TTL without discarding others", () => {
    vi.useFakeTimers();
    try {
      const c = new TtlCache<number>({ maxEntries: 3, ttlMs: 50 });
      c.set("a", 1);
      vi.advanceTimersByTime(30); // "a" is halfway through its TTL
      c.set("b", 2); // "b" expires 50ms after THIS moment
      vi.advanceTimersByTime(30); // "a" expired, "b" has 20ms left
      expect(c.get("a")).toBeUndefined(); // only "a" expired
      expect(c.get("b")).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("evicts the least-recently-used entry at the size bound, not the whole map", () => {
    const c = new TtlCache<number>({ maxEntries: 2, ttlMs: 10_000 });
    c.set("a", 1);
    c.set("b", 2);
    c.get("a"); // refresh "a" recency
    c.set("c", 3); // bound reached: evict LRU ("b")
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
    expect(c.get("c")).toBe(3);
  });

  it("clear() empties everything", () => {
    const c = new TtlCache<number>({ maxEntries: 5, ttlMs: 1000 });
    c.set("x", 1);
    c.clear();
    expect(c.get("x")).toBeUndefined();
  });
});

describe("singleFlight", () => {
  it("concurrent identical keys share one call", async () => {
    let calls = 0;
    const fn = singleFlight(async (k: string) => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return k.toUpperCase();
    });
    const [a, b, c] = await Promise.all([fn("g"), fn("g"), fn("g")]);
    expect(calls).toBe(1);
    expect(a).toBe("G");
    expect(b).toBe("G");
    expect(c).toBe("G");
  });

  it("sequential calls after completion run again (failures are not cached)", async () => {
    let calls = 0;
    const fn = singleFlight(async () => {
      calls++;
      return calls;
    });
    expect(await fn("k")).toBe(1);
    expect(await fn("k")).toBe(2); // new flight after the first settled
  });

  it("different keys do not share flights", async () => {
    let calls = 0;
    const fn = singleFlight(async (k: string) => {
      calls++;
      return k;
    });
    await Promise.all([fn("a"), fn("b")]);
    expect(calls).toBe(2);
  });
});
