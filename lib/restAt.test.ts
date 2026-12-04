import { describe, expect, it, beforeEach } from "vitest";
import { readRestSession, readRestAtToday, restInProgressMin } from "./restAt";

// localStorage shim for a Node test env
const store = new Map<string, string>();
const g = globalThis as unknown as { localStorage: Storage };
g.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};

function mytNow(): { date: string; hm: string } {
  const t = new Date(Date.now() + 8 * 3600_000);
  return { date: t.toISOString().slice(0, 10), hm: `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}` };
}

describe("restAt session model", () => {
  beforeEach(() => store.clear());

  it("reads a completed session with actual duration", () => {
    const { date, hm } = mytNow();
    const [h, m] = hm.split(":").map(Number);
    const total = (h * 60 + m + 1440 - 25) % 1440;
    const start = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    store.set("teduh.restAt", `${date}|${start}-${hm}`);
    expect(readRestSession()).toEqual({ date, startHM: start, endHM: hm });
    const r = readRestAtToday();
    expect(r?.startHM).toBe(start);
    expect(r?.minutes).toBe(25);
  });

  it("in-progress session: readRestAtToday null, restInProgressMin counts", () => {
    const { date, hm } = mytNow();
    const [h, m] = hm.split(":").map(Number);
    const total = (h * 60 + m + 1440 - 7) % 1440;
    const start = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    store.set("teduh.restAt", `${date}|${start}-`);
    expect(readRestAtToday()).toBeNull();
    expect(readRestSession()?.endHM).toBeNull();
    expect(restInProgressMin()).toBe(7);
  });

  it("yesterday's session is dropped", () => {
    store.set("teduh.restAt", `2000-01-01|12:00-12:30`);
    expect(readRestSession()).toBeNull();
    expect(readRestAtToday()).toBeNull();
  });

  it("cross-midnight rest credits correctly", () => {
    const { date } = mytNow();
    store.set("teduh.restAt", `${date}|23:50-00:10`);
    const r = readRestAtToday();
    expect(r?.minutes).toBe(20);
  });

  it("duration over 2 h is capped at 120", () => {
    const { date } = mytNow();
    store.set("teduh.restAt", `${date}|09:00-13:00`);
    expect(readRestAtToday()?.minutes).toBe(120);
  });
});
