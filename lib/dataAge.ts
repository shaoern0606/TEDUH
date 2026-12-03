// Data-age rule (pure). Spec: docs/01_TEDUH_Proposal.md §7.2 item 4.
// stale > 30 min; > 60 min (or no data) the UI shows "cannot confirm current risk" instead of a level.

export const STALE_AFTER_MIN = 30;
export const UNKNOWN_AFTER_MIN = 60;

export type AgeState = "fresh" | "stale" | "unknown";

/** Whole minutes since `fetchedAt`; null when missing or unreadable. A clock skew into the future reads as 0. */
export function dataAgeMin(fetchedAt: Date | string | null, now: Date): number | null {
  if (fetchedAt === null) return null;
  const t = new Date(fetchedAt).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now.getTime() - t) / 60000));
}

export function ageState(min: number | null): AgeState {
  if (min === null || min > UNKNOWN_AFTER_MIN) return "unknown";
  return min > STALE_AFTER_MIN ? "stale" : "fresh";
}
