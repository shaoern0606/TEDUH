// Exposure Index ("Bateri Bahang"). Heuristic estimate, not a medical measure. Spec: docs/01 §7.5.
import type { Level } from "./risk";

export const DRAIN_PCT_PER_MIN: Record<Level, number> = { low: 0, caution: 0.2, high: 0.6, very_high: 1.2 };
export const RECHARGE_PCT_PER_MIN = 3;
export const EXPOSURE_START_PCT = 100;

const clamp = (pct: number) => Math.round(Math.min(100, Math.max(0, pct)) * 1e6) / 1e6;

export function stepExposure(pct: number, level: Level, minutes: number, resting: boolean): number {
  const delta = resting ? RECHARGE_PCT_PER_MIN * minutes : -DRAIN_PCT_PER_MIN[level] * minutes;
  return clamp(pct + delta);
}

/** Exposure at the end of each slot; slots whose index is in `restIdx` recharge. */
export function projectExposure(
  startPct: number,
  slots: readonly { level: Level }[],
  slotMin: number,
  restIdx: ReadonlySet<number>,
): number[] {
  const out: number[] = [];
  let pct = startPct;
  slots.forEach((s, i) => {
    pct = stepExposure(pct, s.level, slotMin, restIdx.has(i));
    out.push(pct);
  });
  return out;
}
