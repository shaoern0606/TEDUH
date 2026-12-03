import { describe, expect, it } from "vitest";
import { normaliseVisionOutput } from "./vision";

describe("normaliseVisionOutput", () => {
  it("validates orders, preserves confidence flags and checks screen total", () => {
    const out = normaliseVisionOutput(
      {
        platform: "foodpanda",
        date: "2026-12-02",
        rows: [
          { time: "12:05", amountRM: 6.2, confidence: 0.95 },
          { time: "12:31", amountRM: 5.4, confidence: 0.6 },
        ],
        screenTotalRM: 11.6,
      },
      "2026-12-03",
    );
    expect(out.platform).toBe("foodpanda");
    expect(out.date).toBe("2026-12-02");
    expect(out.sumRM).toBe(11.6);
    expect(out.sumMatches).toBe(true);
    expect(out.rows[0].lowConfidence).toBe(false);
    expect(out.rows[1].lowConfidence).toBe(true);
    expect(out.errors).toHaveLength(0);
  });

  it("flags sum mismatch and invalid rows", () => {
    const out = normaliseVisionOutput(
      {
        platform: "grab",
        date: "bad-date",
        rows: [{ time: "25:99", amountRM: 150, confidence: 0.9 }],
        screenTotalRM: 12,
      },
      "2026-12-03",
    );
    expect(out.date).toBe("2026-12-03");
    expect(out.sumMatches).toBe(false);
    expect(out.errors.length).toBeGreaterThan(0);
  });
});
