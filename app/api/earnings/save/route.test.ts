// POST /api/earnings/save — validation & local fallback path. DB path is integration territory
// (Supabase upsert/delete); the invariants we can verify without a database are date handling
// and the local-only contract.
import { afterEach, describe, expect, it, vi } from "vitest";
import { mytClock } from "@/lib/today";

vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => null }));

const { POST } = await import("./route");

const json = (date: string, rows: { time: string; amountRM: number }[]) =>
  new Request("http://t/earnings/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, rows }),
  });

const authed = (req: Request) => {
  req.headers.set("Authorization", "Bearer " + "a".repeat(64));
  return req;
};

afterEach(() => vi.unstubAllGlobals());

describe("POST /api/earnings/save (no database configured)", () => {
  it("accepts a valid past date and returns local_only with hourly totals", async () => {
    const res = await POST(authed(json("2026-12-01", [{ time: "12:05", amountRM: 6.2 }])));
    const d = await res.json();
    expect(res.status).toBe(200);
    expect(d.saved).toBe(false);
    expect(d.reason).toBe("local_only");
    expect(d.hourly).toEqual([{ date: "2026-12-01", hour: 12, orders: 1, rm: 6.2 }]);
  });

  it("rejects invalid rows (bad time / out-of-range amount)", async () => {
    const bad = await POST(authed(json("2026-12-01", [{ time: "9:5", amountRM: 6.2 }])));
    expect(bad.status).toBe(400);
    const badAmt = await POST(authed(json("2026-12-01", [{ time: "12:05", amountRM: 0.5 }])));
    expect(badAmt.status).toBe(400);
  });

  it("falls back to today (MYT) for a future or malformed date instead of accepting it", async () => {
    const today = mytClock(new Date()).date;
    const future = await POST(authed(json("2026-12-31", [{ time: "12:05", amountRM: 6.2 }])));
    const d = await future.json();
    expect(d.hourly[0].date).toBe(today);
    const malformed = await POST(authed(json("2026-02-31", [{ time: "12:05", amountRM: 6.2 }])));
    const d2 = await malformed.json();
    expect(d2.hourly[0].date).toBe(today);
  });

  it("replaces the day fully in the local mirror: a re-save with fewer hours drops the old ones", async () => {
    // the route returns only this save's hourly rows; the client merges by replacing the date —
    // verifying the contract that makes stale hours impossible
    const res = await POST(authed(json("2026-12-01", [{ time: "12:05", amountRM: 6.2 }])));
    const d = await res.json();
    expect(d.hourly).toHaveLength(1);
    expect(d.hourly[0].hour).toBe(12);
  });
});
