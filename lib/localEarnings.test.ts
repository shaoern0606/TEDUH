import { describe, expect, it } from "vitest";
import { encodeEarnings, parseEarnings } from "./localEarnings";

describe("local earnings header", () => {
  const rows = [
    { date: "2026-12-06", hour: 11, orders: 1, rm: 8.5 },
    { date: "2026-12-07", hour: 12, orders: 2, rm: 14 },
    { date: "2026-12-07", hour: 13, orders: 2, rm: 15.5 },
  ];
  it("round-trips", () => {
    const enc = encodeEarnings(rows);
    expect(enc).toBe("20261206-11-1-8.5_20261207-12-2-14_20261207-13-2-15.5");
    expect(parseEarnings(enc)).toEqual(rows);
  });
  it("drops malformed and impossible rows", () => {
    expect(parseEarnings("20261231-24-1-5_20260231-10-1-5_x_20261207-10-99-5_20261207-10-1-5000")).toBeNull();
    expect(parseEarnings("20261207-10-1-5_bad")).toEqual([{ date: "2026-12-07", hour: 10, orders: 1, rm: 5 }]);
  });
  it("keeps only the latest 28 days", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ date: `2026-11-${String((i % 30) + 1).padStart(2, "0")}`, hour: 12, orders: 1, rm: 5 }));
    const dates = new Set(parseEarnings(encodeEarnings(many))!.map((r) => r.date));
    expect(dates.size).toBe(28);
    expect(dates.has("2026-11-01")).toBe(false);
  });
  it("ignores empty and oversized input", () => {
    expect(parseEarnings(null)).toBeNull();
    expect(parseEarnings("x".repeat(13_000))).toBeNull();
  });
});
