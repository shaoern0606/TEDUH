import { describe, expect, it } from "vitest";
import { hourlyTotals, isValidTime, normaliseTime, posterior, validateOrders } from "./earnings";

describe("isValidTime (HH:MM, one day)", () => {
  it.each([
    ["00:00", true],
    ["12:05", true],
    ["23:59", true],
    ["24:00", false],
    ["12:60", false],
    ["9:05", false],
    ["12:5", false],
    ["", false],
  ])("%j → %s", (s, ok) => expect(isValidTime(s)).toBe(ok));
});

describe("validateOrders", () => {
  it("accepts amounts from RM1 to RM100 inclusive", () => {
    const r = validateOrders([
      { time: "12:00", amountRM: 1 },
      { time: "12:10", amountRM: 100 },
    ]);
    expect(r.errors).toEqual([]);
  });

  it.each([0.99, 100.01, Number.NaN, Number.POSITIVE_INFINITY, 6.255])("rejects amount %s", (amount) => {
    const r = validateOrders([{ time: "12:00", amountRM: amount }]);
    expect(r.errors).toEqual([{ index: 0, field: "amountRM", reason: expect.any(String) }]);
  });

  it.each([0, -5])("treats amount %s as a cancelled order — no error, not counted", (amount) => {
    const r = validateOrders([
      { time: "12:00", amountRM: amount },
      { time: "13:00", amountRM: 8.5 },
    ], 8.5);
    expect(r.errors).toEqual([]);
    expect(r.sumRM).toBe(8.5);
    expect(r.sumMatches).toBe(true);
  });

  it("hourlyTotals skips cancelled RM0 rows", () => {
    const totals = hourlyTotals([
      { time: "12:00", amountRM: 0 },
      { time: "12:30", amountRM: 6.2 },
    ]);
    expect(totals).toEqual([{ hour: 12, orders: 1, rm: 6.2 }]);
  });

  it("rejects a bad time", () => {
    const r = validateOrders([{ time: "25:00", amountRM: 5 }]);
    expect(r.errors).toEqual([{ index: 0, field: "time", reason: expect.any(String) }]);
  });

  it("sums in sen so float noise never breaks the sum check", () => {
    const rows = [
      { time: "12:05", amountRM: 10.1 },
      { time: "12:40", amountRM: 20.2 },
      { time: "13:10", amountRM: 54.3 },
    ];
    expect(validateOrders(rows, 84.6)).toMatchObject({ sumRM: 84.6, sumMatches: true });
    expect(validateOrders(rows, 84.61).sumMatches).toBe(false);
    expect(validateOrders(rows).sumMatches).toBeNull();
  });
});

describe("hourlyTotals", () => {
  it("groups orders by hour with RM rounded to sen", () => {
    expect(
      hourlyTotals([
        { time: "12:05", amountRM: 6.2 },
        { time: "12:55", amountRM: 3.4 },
        { time: "13:00", amountRM: 5 },
      ]),
    ).toEqual([
      { hour: 12, orders: 2, rm: 9.6 },
      { hour: 13, orders: 1, rm: 5 },
    ]);
  });
});

describe("posterior (Gamma-Poisson, α0=2, β0=1)", () => {
  it("with no data every hour carries the prior and RM is unknown", () => {
    const p = posterior([]);
    expect(p.days).toBe(0);
    expect(p.meanFareRM).toBeNull();
    expect(p.hours).toHaveLength(24);
    expect(p.hours[12]).toMatchObject({ hour: 12, alpha: 2, beta: 1, ordersPerHour: 2, rmPerHour: null, recordedRm: null, observedDays: 0 });
  });

  it("updates α with orders and β with the hour's own days; RM/h = λ × mean fare", () => {
    const p = posterior([
      { date: "2026-12-02", hour: 12, orders: 3, rm: 18 },
      { date: "2026-12-02", hour: 13, orders: 1, rm: 6 },
    ]);
    expect(p.days).toBe(1);
    expect(p.meanFareRM).toBe(6);
    expect(p.hours[12]).toMatchObject({ hour: 12, alpha: 5, beta: 2, ordersPerHour: 2.5, rmPerHour: 15, recordedRm: 18, observedDays: 1 });
    expect(p.hours[13]).toMatchObject({ alpha: 3, beta: 2, ordersPerHour: 1.5, rmPerHour: 9 });
    // hour 10 was never uploaded: prior only, RM unknown
    expect(p.hours[10]).toMatchObject({ alpha: 2, beta: 1, ordersPerHour: 2, rmPerHour: null });
  });

  it("counts distinct dates as days", () => {
    const p = posterior([
      { date: "2026-12-01", hour: 12, orders: 2, rm: 10 },
      { date: "2026-12-02", hour: 12, orders: 4, rm: 20 },
    ]);
    expect(p.days).toBe(2);
    expect(p.hours[12]).toMatchObject({ alpha: 8, beta: 3 });
  });

  it("recordedRm is the actual recorded total, never inflated by the prior (RM55 stays 55)", () => {
    const p = posterior([{ date: "2026-12-04", hour: 12, orders: 1, rm: 55 }]);
    expect(p.hours[12].recordedRm).toBe(55);
    expect(p.hours[12].rmPerHour).toBe(82.5); // prior-inflated estimate — never shown as a chart bar
    for (const h of [10, 11, 13, 14, 18]) expect(p.hours[h].recordedRm).toBeNull();
  });

  it("recordedRm sums across days per hour and reports observedDays", () => {
    const p = posterior([
      { date: "2026-12-01", hour: 12, orders: 3, rm: 18 },
      { date: "2026-12-02", hour: 12, orders: 2, rm: 12 },
    ]);
    expect(p.hours[12]).toMatchObject({ recordedRm: 30, observedDays: 2 });
  });

  it("hours the rider never uploaded are unknown (null), not low estimates", () => {
    // lunch-only uploads: evening hours must not be priced as cheap rest slots
    const p = posterior([
      { date: "2026-12-01", hour: 11, orders: 2, rm: 13.4 },
      { date: "2026-12-01", hour: 12, orders: 3, rm: 21 },
      { date: "2026-12-01", hour: 13, orders: 3, rm: 19.5 },
    ]);
    expect(p.days).toBe(1);
    expect(p.hours[12]).toMatchObject({ rmPerHour: expect.any(Number) });
    expect(p.hours[12].rmPerHour).toBeGreaterThan(0);
    for (const h of [18, 19, 20]) {
      expect(p.hours[h].rmPerHour).toBeNull();
      expect(p.hours[h].beta).toBe(1);
    }
  });

  it("β_h counts only days the hour actually appears", () => {
    const p = posterior([
      { date: "2026-12-01", hour: 12, orders: 3, rm: 18 },
      { date: "2026-12-02", hour: 18, orders: 4, rm: 24 },
    ]);
    expect(p.days).toBe(2);
    expect(p.hours[12]).toMatchObject({ beta: 2 });
    expect(p.hours[18]).toMatchObject({ beta: 2 });
    expect(p.hours[10]).toMatchObject({ beta: 1, rmPerHour: null });
  });
});

describe("normaliseTime", () => {
  it("converts 12-hour PM to 24-hour", () => {
    expect(normaliseTime("11:10 PM")).toBe("23:10");
    expect(normaliseTime("9:05pm")).toBe("21:05");
    expect(normaliseTime("12:45 AM")).toBe("00:45");
    expect(normaliseTime("12:00pm")).toBe("12:00");
    expect(normaliseTime("12:00am")).toBe("00:00");
  });
  it("passes 24-hour times through", () => {
    expect(normaliseTime("23:10")).toBe("23:10");
    expect(normaliseTime("12:05")).toBe("12:05");
    expect(normaliseTime("2310")).toBe("23:10");
  });
  it("rejects garbage and impossible times", () => {
    expect(normaliseTime("abc")).toBeNull();
    expect(normaliseTime("25:00")).toBeNull();
    expect(normaliseTime("13:00 PM")).toBeNull();
  });
});
