import { describe, expect, it } from "vitest";
import { projectExposure, stepExposure } from "./exposure";

describe("stepExposure (Bateri Bahang, heuristic)", () => {
  it.each([
    ["low", 100],
    ["caution", 98],
    ["high", 94],
    ["very_high", 88],
  ] as const)("10 min working at %s from 100 → %s", (level, pct) => {
    expect(stepExposure(100, level, 10, false)).toBeCloseTo(pct, 9);
  });
  it("recharges 3% per rest minute whatever the level", () => {
    expect(stepExposure(50, "very_high", 10, true)).toBeCloseTo(80, 9);
  });
  it("clamps to 0–100", () => {
    expect(stepExposure(5, "very_high", 10, false)).toBe(0);
    expect(stepExposure(95, "low", 10, true)).toBe(100);
  });
});

describe("projectExposure", () => {
  it("returns the level at the end of each slot, resting where asked", () => {
    const slots = [{ level: "high" }, { level: "high" }, { level: "very_high" }] as const;
    // 15-min slots: -9, +45 (rest), -18
    expect(projectExposure(100, slots, 15, new Set([1]))).toEqual([91, 100, 82]);
  });
});
