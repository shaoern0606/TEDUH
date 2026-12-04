// Rehat Murah optimiser (pure). Spec: docs/01 §7.4; reference: analysis/monte_carlo_rehat_murah.py plan_teduh().
import { projectExposure } from "./exposure";
import type { Level } from "./risk";

export type Slot = { startMin: number; hiC: number; level: Level; rmPerHour: number | null };
export type RestReason = "min_loss_in_high" | "short_high_window" | "max_hi_fallback";
export type RestBlock = {
  restStart: string;
  restEnd: string;
  expectedLossRM: number | null;
  avoidedHighMin: number;
  reason: RestReason;
};
export type RestPlan = RestBlock & { secondRest: RestBlock | null };

export const SECOND_REST_BELOW_PCT = 25;
/** A second rest immediately after the first is one long break, not a second break. */
export const MIN_REST_GAP_MIN = 60;

const isHigh = (l: Level) => l === "high" || l === "very_high";
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

type Pick = { start: number; reason: RestReason };

/** Best block of `k` slots starting in [first, last]. Strict ranking: least RM lost, then hotter, then earlier. */
function chooseBlock(slots: readonly Slot[], k: number, slotMin: number, first: number, last: number): Pick | null {
  const maxStart = Math.min(last, slots.length - k);
  if (first > maxStart) return null;
  const lossSen = (s: number) =>
    Math.round(slots.slice(s, s + k).reduce((sum, x) => sum + ((x.rmPerHour ?? 0) * slotMin) / 60, 0) * 100);
  const knownLoss = (s: number) => slots.slice(s, s + k).every((x) => x.rmPerHour !== null);
  const meanHi = (s: number) => slots.slice(s, s + k).reduce((sum, x) => sum + x.hiC, 0) / k;

  // Prefer blocks whose cost is fully known. An hour the rider never uploaded is unknown, not
  // free — ranking null hours as zero loss would steer the rest plan into unpriced slots.
  const knownBlocks: number[] = [];
  const unknownBlocks: number[] = [];
  for (let s = first; s <= maxStart; s++) {
    if (!slots.slice(s, s + k).every((x) => isHigh(x.level))) continue;
    (knownLoss(s) ? knownBlocks : unknownBlocks).push(s);
  }
  const pool = knownBlocks.length > 0 ? knownBlocks : unknownBlocks;
  let best: number | null = null;
  for (const s of pool) {
    if (best === null || lossSen(s) < lossSen(best) || (lossSen(s) === lossSen(best) && meanHi(s) > meanHi(best))) {
      best = s;
    }
  }
  if (best !== null) return { start: best, reason: "min_loss_in_high" };

  // No whole block fits in High: anchor on one slot (cheapest known High slot, else hottest slot), as the reference does.
  const reach = slots.slice(first, maxStart + k).map((x, j) => ({ ...x, i: first + j }));
  const high = reach.filter((x) => isHigh(x.level));
  const knownHigh = high.filter((x) => x.rmPerHour !== null);
  const poolHigh = knownHigh.length > 0 ? knownHigh : high;
  const poolAny = poolHigh.length > 0 ? poolHigh : reach;
  const anchor = poolAny.reduce((a, b) => {
    if (poolHigh.length > 0) {
      const ra = a.rmPerHour ?? Number.POSITIVE_INFINITY;
      const rb = b.rmPerHour ?? Number.POSITIVE_INFINITY;
      return rb < ra || (rb === ra && b.hiC > a.hiC) ? b : a;
    }
    return b.hiC > a.hiC ? b : a;
  });
  return { start: Math.min(anchor.i, maxStart), reason: high.length > 0 ? "short_high_window" : "max_hi_fallback" };
}

function toBlock(slots: readonly Slot[], k: number, slotMin: number, pick: Pick): RestBlock {
  const block = slots.slice(pick.start, pick.start + k);
  const known = block.every((x) => x.rmPerHour !== null);
  const loss = block.reduce((sum, x) => sum + ((x.rmPerHour ?? 0) * slotMin) / 60, 0);
  return {
    restStart: hhmm(block[0].startMin),
    restEnd: hhmm(block[0].startMin + k * slotMin),
    expectedLossRM: known ? Math.round(loss * 100) / 100 : null,
    avoidedHighMin: block.filter((x) => isHigh(x.level)).length * slotMin,
    reason: pick.reason,
  };
}

/**
 * One rest block inside today's High window that costs the least expected RM; never starts before `nowMin`.
 * Adds a second block (same rule) if the projected Exposure Index would fall below 25% after the first.
 * `slots` are consecutive, equal-length forecast slots for the shift.
 */
export function planRest(input: {
  slots: readonly Slot[];
  nowMin: number;
  restMin: number;
  exposurePct?: number;
}): RestPlan | null {
  const { slots, nowMin, restMin, exposurePct = 100 } = input;
  const slotMin = slots.length > 1 ? slots[1].startMin - slots[0].startMin : restMin;
  if (!(slotMin > 0 && restMin > 0 && restMin % slotMin === 0)) {
    throw new RangeError(`restMin ${restMin} must be a whole number of ${slotMin}-min slots`);
  }
  const k = restMin / slotMin;
  const firstFuture = slots.findIndex((s) => s.startMin >= nowMin);
  if (firstFuture === -1) return null;

  // No High window at all → heat never reaches a level where a scheduled rest is meaningful.
  // A "hottest slot" rest on a mild day is noise, not safety. Return null and let the UI say so.
  if (!slots.some((x) => isHigh(x.level))) return null;
  const pick = chooseBlock(slots, k, slotMin, firstFuture, slots.length - 1);
  if (!pick) return null;
  const first = toBlock(slots, k, slotMin, pick);

  const ahead = slots.slice(firstFuture);
  const rest = new Set(Array.from({ length: k }, (_, j) => pick.start - firstFuture + j));
  const projected = projectExposure(exposurePct, ahead, slotMin, rest);
  const afterFirst = pick.start + k;
  const dropIdx = projected.findIndex((pct, j) => firstFuture + j >= afterFirst && pct < SECOND_REST_BELOW_PCT);
  // the second block must start at least MIN_REST_GAP_MIN after the first ends, or it merges into one long break
  const gapSlots = Math.ceil(MIN_REST_GAP_MIN / slotMin);
  const second = dropIdx === -1 ? null : chooseBlock(slots, k, slotMin, afterFirst + gapSlots, firstFuture + dropIdx);

  return { ...first, secondRest: second ? toBlock(slots, k, slotMin, second) : null };
}
