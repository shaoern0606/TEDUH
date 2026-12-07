// Pure idempotency and trigger logic for /api/cron/check, plus the push message builder.
import type { Level } from "@/lib/risk";

const ORDER: Record<Level, number> = { low: 0, caution: 1, high: 2, very_high: 3 };
const COOLDOWN_MS = 10 * 60_000;

/**
 * The cron runs every 15 min (and GitHub-scheduled runs can drift), so a 0–5 min "rest soon"
 * window was hit by only about one run in three: most riders never got the rest alert.
 * The window now covers a full cron interval; the dedupe below stops a second alert for
 * the same planned rest.
 */
export const REST_SOON_WINDOW_MIN = 15;
const SAME_REST_DEDUPE_MS = 20 * 60_000;

/** Riders mute apps that nag. After this many alerts in one shift only Extreme Danger gets through. */
export const MAX_ALERTS_PER_SHIFT = 6;
/** A re-planned rest must move at least this far before it is worth a notification. */
export const PLAN_CHANGE_MIN = 30;

const hmToMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** Signed minutes from now until hm, in (-720, 720], so 23:50 → 00:10 is +20, not −1420. */
function minutesUntil(hm: string, nowMin: number): number {
  let d = hmToMin(hm) - nowMin;
  if (d > 720) d -= 1440;
  if (d <= -720) d += 1440;
  return d;
}

export type AlertReason = "level_rise" | "rest_soon" | "plan_changed";

export function shouldSendAlert(input: {
  prevLevel: Level | null;
  nextLevel: Level | null;
  lastAlertAt: string | null;
  minutesUntilRest: number | null;
  now: Date;
  /** Planned rest start ("HH:MM") the rider would be alerted about now. */
  restStart?: string | null;
  /** Planned rest start stored with the previous alert. */
  lastAlertRestStart?: string | null;
  /** Alerts already delivered in this shift. */
  alertsThisShift?: number;
  /** The rider already logged a rest in this shift: no more "go rest" nudges, safety alerts only. */
  restedThisShift?: boolean;
  /** Minutes since MYT midnight, needed to tell a moved plan from a plan whose slot just passed. */
  nowMin?: number;
}): { send: true; reason: AlertReason; urgent: boolean } | { send: false; reason: string } {
  const ago = input.lastAlertAt ? input.now.getTime() - Date.parse(input.lastAlertAt) : NaN;
  if (Number.isFinite(ago) && ago >= 0 && ago < COOLDOWN_MS) {
    return { send: false, reason: "cooldown" };
  }
  const next = input.nextLevel;
  const prev = input.prevLevel;
  const capped = (input.alertsThisShift ?? 0) >= MAX_ALERTS_PER_SHIFT;
  if (next && (next === "high" || next === "very_high")) {
    if (!prev || ORDER[next] > ORDER[prev]) {
      // Extreme Danger always gets through; it is the one alert a rider must never miss.
      if (capped && next !== "very_high") return { send: false, reason: "shift_alert_cap" };
      return { send: true, reason: "level_rise", urgent: true };
    }
  }
  if (capped) return { send: false, reason: "shift_alert_cap" };
  if (input.restedThisShift) return { send: false, reason: "already_rested" };
  if (input.minutesUntilRest !== null && input.minutesUntilRest >= 0 && input.minutesUntilRest <= REST_SOON_WINDOW_MIN) {
    const sameRest = Boolean(input.restStart) && input.restStart === input.lastAlertRestStart;
    if (sameRest && Number.isFinite(ago) && ago >= 0 && ago < SAME_REST_DEDUPE_MS) {
      return { send: false, reason: "already_alerted_for_rest" };
    }
    return { send: true, reason: "rest_soon", urgent: next === "high" || next === "very_high" };
  }
  // The forecast moved the cheapest rest: tell the rider once, while the old time is still ahead
  // (a slot that simply passed is not a "change" the rider needs to hear about).
  if (
    input.restStart && input.lastAlertRestStart && input.nowMin !== undefined &&
    input.minutesUntilRest !== null && input.minutesUntilRest > REST_SOON_WINDOW_MIN &&
    minutesUntil(input.lastAlertRestStart, input.nowMin) > 0 &&
    Math.abs(minutesUntil(input.restStart, input.nowMin) - minutesUntil(input.lastAlertRestStart, input.nowMin)) >= PLAN_CHANGE_MIN
  ) {
    return { send: true, reason: "plan_changed", urgent: false };
  }
  return { send: false, reason: "no_trigger" };
}

export type PushFacts = {
  lang: "ms" | "en";
  reason: AlertReason;
  levelWord: string;
  alertLine: string;
  restStart: string | null;
  minutesUntil: number | null;
  lossRM: number | null;
  spotName: string | null;
  spotDistanceM: number | null;
};

const rm = (n: number) => `RM${n.toFixed(2)}`;
const dist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

/**
 * Builds the notification a rider reads on the lock screen. The useful facts (when, what it
 * costs, where to rest) come first, because most riders glance at it and never open the app.
 * Every number here comes from the computed plan; nothing is phrased by a model.
 */
export function buildPushMessage(f: PushFacts): {
  title: string;
  body: string;
  url: string;
  actions: { action: "rest" | "shade"; title: string }[];
} {
  const en = f.lang === "en";
  const title = `TEDUH · ${f.levelWord}`;
  const hasLoss = f.restStart !== null && f.lossRM !== null && Number.isFinite(f.lossRM) && f.lossRM > 0;
  const shade = f.spotName
    ? `${en ? "Shade" : "Teduh"}: ${f.spotName}${f.spotDistanceM !== null && Number.isFinite(f.spotDistanceM) ? ` (${dist(f.spotDistanceM)})` : ""}`
    : null;
  let body: string;
  if (f.reason === "plan_changed" && f.restStart) {
    const cost = hasLoss ? (en ? `costs ~${rm(f.lossRM!)}` : `rugi ~${rm(f.lossRM!)}`) : null;
    const head = en ? `Forecast changed: best rest is now ${f.restStart}` : `Ramalan berubah: rehat terbaik kini ${f.restStart}`;
    body = [head, cost, shade].filter(Boolean).join(" · ");
  } else if (f.reason === "rest_soon" && f.restStart) {
    // Lock-screen line: when · what it costs · where.
    const when =
      f.minutesUntil !== null && f.minutesUntil <= 0
        ? en ? `Rest now (${f.restStart})` : `Rehat sekarang (${f.restStart})`
        : f.minutesUntil !== null
          ? en ? `Rest at ${f.restStart} (in ${f.minutesUntil} min)` : `Rehat ${f.restStart} (${f.minutesUntil} minit lagi)`
          : en ? `Rest at ${f.restStart}` : `Rehat ${f.restStart}`;
    const cost = hasLoss ? (en ? `costs ~${rm(f.lossRM!)}` : `rugi ~${rm(f.lossRM!)}`) : null;
    body = [when, cost, shade].filter(Boolean).join(" · ");
  } else {
    // Level rise: the computed alert line already names the rest time; add cost and shade.
    const cost = hasLoss ? (en ? `Rest costs ~${rm(f.lossRM!)}` : `Rehat rugi ~${rm(f.lossRM!)}`) : null;
    const extra = [cost, shade].filter(Boolean).join(" · ");
    body = extra ? `${f.alertLine}\n${extra}` : f.alertLine;
  }
  return {
    title,
    body,
    url: "/tunggu",
    actions: [
      { action: "rest", title: en ? "Start rest" : "Mula rehat" },
      { action: "shade", title: en ? "Find shade" : "Cari teduh" },
    ],
  };
}
