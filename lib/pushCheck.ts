// Pure idempotency and trigger logic for /api/cron/check.
import type { Level } from "@/lib/risk";

const ORDER: Record<Level, number> = { low: 0, caution: 1, high: 2, very_high: 3 };
const COOLDOWN_MS = 10 * 60_000;

export function shouldSendAlert(input: {
  prevLevel: Level | null;
  nextLevel: Level | null;
  lastAlertAt: string | null;
  minutesUntilRest: number | null;
  now: Date;
}): { send: true; reason: "level_rise" | "rest_soon"; urgent: boolean } | { send: false; reason: string } {
  if (input.lastAlertAt) {
    const ago = input.now.getTime() - Date.parse(input.lastAlertAt);
    if (Number.isFinite(ago) && ago >= 0 && ago < COOLDOWN_MS) {
      return { send: false, reason: "cooldown" };
    }
  }
  const next = input.nextLevel;
  const prev = input.prevLevel;
  if (next && (next === "high" || next === "very_high")) {
    if (!prev || ORDER[next] > ORDER[prev]) {
      return { send: true, reason: "level_rise", urgent: true };
    }
  }
  if (input.minutesUntilRest !== null && input.minutesUntilRest >= 0 && input.minutesUntilRest <= 5) {
    return { send: true, reason: "rest_soon", urgent: next === "high" || next === "very_high" };
  }
  return { send: false, reason: "no_trigger" };
}
