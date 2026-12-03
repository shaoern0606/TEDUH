import { describe, expect, it } from "vitest";
import type { Level } from "./risk";
import { planRest, type Slot } from "./rehat";

const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

/** 15-min slots from `from`; `f(start)` gives each slot's fields. */
function slots(from: string, to: string, f: (t: number) => Partial<Slot>): Slot[] {
  const out: Slot[] = [];
  for (let t = hm(from); t < hm(to); t += 15) {
    out.push({ startMin: t, hiC: 35, level: "caution" as Level, rmPerHour: 12, ...f(t) });
  }
  return out;
}

const inHigh = (t: number) => t >= hm("13:00") && t < hm("14:45");

describe("planRest", () => {
  it("picks the 30-min block inside the High window with the least expected RM lost", () => {
    const s = slots("12:00", "16:00", (t) => ({
      level: inHigh(t) ? "high" : "caution",
      hiC: inHigh(t) ? 41 : 36,
      rmPerHour: t >= hm("14:00") && t < hm("14:30") ? 8 : t >= hm("14:30") ? 12 : 20,
    }));
    const p = planRest({ slots: s, nowMin: hm("11:00"), restMin: 30 });
    expect(p).toMatchObject({
      restStart: "14:00",
      restEnd: "14:30",
      expectedLossRM: 4,
      avoidedHighMin: 30,
      reason: "min_loss_in_high",
    });
  });

  it("breaks a tie toward the hotter block", () => {
    const s = slots("12:00", "16:00", (t) => ({
      level: inHigh(t) ? "high" : "caution",
      hiC: t >= hm("14:15") && t < hm("14:45") ? 44 : inHigh(t) ? 41 : 36,
      rmPerHour: 12,
    }));
    expect(planRest({ slots: s, nowMin: hm("11:00"), restMin: 30 })?.restStart).toBe("14:15");
  });

  it("falls back to the max-HI slot when there is no High window", () => {
    const s = slots("12:00", "16:00", (t) => ({ level: "caution", hiC: t === hm("13:30") ? 38 : 35 }));
    expect(planRest({ slots: s, nowMin: hm("11:00"), restMin: 30 })).toMatchObject({
      restStart: "13:30",
      restEnd: "14:00",
      avoidedHighMin: 0,
      reason: "max_hi_fallback",
    });
  });

  it("never plans a block that starts in the past", () => {
    const s = slots("12:00", "16:00", (t) => ({
      level: inHigh(t) ? "high" : "caution",
      rmPerHour: t >= hm("14:00") && t < hm("14:30") ? 8 : 20,
    }));
    expect(planRest({ slots: s, nowMin: hm("14:10"), restMin: 30 })?.restStart).toBe("14:15");
  });

  it("returns null when no block fits in the rest of the shift", () => {
    const s = slots("12:00", "16:00", () => ({}));
    expect(planRest({ slots: s, nowMin: hm("15:40"), restMin: 30 })).toBeNull();
  });

  it("leaves expected loss unknown when there is no earnings data", () => {
    const s = slots("12:00", "16:00", (t) => ({ level: inHigh(t) ? "high" : "caution", rmPerHour: null }));
    const p = planRest({ slots: s, nowMin: hm("11:00"), restMin: 30 });
    expect(p?.expectedLossRM).toBeNull();
    expect(p?.reason).toBe("min_loss_in_high");
  });

  it("rejects a rest length that is not a whole number of slots", () => {
    const s = slots("12:00", "16:00", () => ({}));
    expect(() => planRest({ slots: s, nowMin: 0, restMin: 20 })).toThrow();
  });

  it("adds no second block while the projected Exposure Index stays at or above 25%", () => {
    const s = slots("12:00", "16:00", (t) => ({ level: inHigh(t) ? "high" : "caution" }));
    expect(planRest({ slots: s, nowMin: hm("11:00"), restMin: 30 })?.secondRest).toBeNull();
  });

  it("adds a second block when the projected Exposure Index drops below 25%", () => {
    const s = slots("12:00", "16:00", () => ({ level: "very_high", hiC: 47 }));
    const p = planRest({ slots: s, nowMin: hm("11:00"), restMin: 30, exposurePct: 60 });
    expect(p?.restStart).toBe("12:00");
    expect(p?.secondRest).not.toBeNull();
    expect(hm(p!.secondRest!.restStart)).toBeGreaterThanOrEqual(hm(p!.restEnd));
    // the battery would fall below 25% during 13:30–13:45, so rest must start by then
    expect(hm(p!.secondRest!.restStart)).toBeLessThanOrEqual(hm("13:30"));
  });

  it("never starts the second rest immediately after the first ends", () => {
    const s = slots("12:00", "16:00", () => ({ level: "very_high", hiC: 47 }));
    const p = planRest({ slots: s, nowMin: hm("11:00"), restMin: 30, exposurePct: 60 });
    expect(p?.secondRest).not.toBeNull();
    expect(hm(p!.secondRest!.restStart)).toBeGreaterThanOrEqual(hm(p!.restEnd) + 60);
  });
});
