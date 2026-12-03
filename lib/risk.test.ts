import { describe, expect, it } from "vitest";
import { assessRisk, bandFor, escalate, heatIndexC, heatIndexF, LEVEL_LABEL, LEVELS, rothfuszF } from "./risk";

const near = (actual: number, expected: number, tol = 0.5) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);

describe("heatIndexC (NOAA Rothfusz, °C in/out)", () => {
  it.each([
    [31, 70, 37.6],
    [32, 66, 39.0],
    [34, 60, 42.2],
  ])("%s°C at %s%% RH ≈ %s°C", (t, rh, hi) => near(heatIndexC(t, rh), hi));

  it("uses the simple formula in mild air (HI below 80°F)", () => {
    // 25°C = 77°F, 40% → simple = 76.28°F = 24.6°C
    near(heatIndexC(25, 40), 24.6, 0.05);
  });

  it("applies the NWS low-RH adjustment (RH < 13%, 80–112°F)", () => {
    const expected = ((13 - 10) / 4) * Math.sqrt((17 - Math.abs(104 - 95)) / 17);
    near(rothfuszF(104, 10) - heatIndexF(104, 10), expected, 1e-9);
  });

  it("applies the NWS high-RH adjustment (RH > 85%, 80–87°F)", () => {
    const expected = ((90 - 85) / 10) * ((87 - 85) / 5);
    near(heatIndexF(85, 90) - rothfuszF(85, 90), expected, 1e-9);
  });
});

describe("bandFor (NWS HI categories quoted by OSHA, in °C)", () => {
  it.each([
    [26.69, "low"],
    [26.7, "caution"],
    [32.79, "caution"],
    [32.8, "caution"],
    [39.39, "caution"],
    [39.4, "high"],
    [46.09, "high"],
    [52.09, "high"],
    [52.1, "very_high"],
  ] as const)("HI %s → %s", (hi, band) => expect(bandFor(hi)).toBe(band));
  it("keeps the NWS Caution range (80–90°F ≈ 26.7–32.2°C) inside 'caution', not 'low'", () => {
    for (const hi of [27, 29, 31, 32.2]) expect(bandFor(hi)).toBe("caution");
  });
});

describe("escalate (one step at most)", () => {
  it("strong sun near the next band raises one level", () => {
    expect(escalate("caution", 38.0, 650, false)).toEqual({ level: "high", escalated: true, reason: "strong_sun" });
  });
  it("strong sun far below the next band does nothing", () => {
    expect(escalate("caution", 36.0, 900, false)).toEqual({ level: "caution", escalated: false, reason: null });
  });
  it("solar threshold is 600 W/m² inclusive", () => {
    expect(escalate("caution", 38.0, 599, false).escalated).toBe(false);
    expect(escalate("caution", 38.0, 600, false).escalated).toBe(true);
  });
  it("'within 2.0°C' is inclusive", () => {
    expect(escalate("caution", 37.4, 700, false).escalated).toBe(true);
    expect(escalate("caution", 37.3, 700, false).escalated).toBe(false);
  });
  it("a new worker (< 2 weeks) raises one level", () => {
    expect(escalate("low", 30, 0, true)).toEqual({ level: "caution", escalated: true, reason: "new_worker" });
  });
  it("sun and new worker together still raise only one level", () => {
    expect(escalate("caution", 38.0, 650, true)).toEqual({
      level: "high",
      escalated: true,
      reason: "sun_and_new_worker",
    });
  });
  it("never goes past the top level", () => {
    expect(escalate("very_high", 47, 900, true)).toEqual({ level: "very_high", escalated: false, reason: null });
  });
});

describe("assessRisk", () => {
  it("combines HI, band and escalation", () => {
    const r = assessRisk({ tempC: 34, rhPct: 60, solarWm2: 0, newWorker: false });
    near(r.hiC, 42.2);
    expect(r.band).toBe("high");
    expect(r.level).toBe("high");
    expect(r.escalated).toBe(false);
  });
});

describe("level labels", () => {
  it("lowest level is 'Rendah / Low' and no level is called safe", () => {
    expect(LEVELS[0]).toBe("low");
    expect(LEVEL_LABEL.low.both).toBe("Rendah / Low");
    for (const l of LEVELS) expect(LEVEL_LABEL[l].both).not.toMatch(/selamat|safe/i);
  });
});
