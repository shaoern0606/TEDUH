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
}): { send: true; reason: "level_rise" | "rest_soon"; urgent: boolean } | { send: false; reason: string } {
  const ago = input.lastAlertAt ? input.now.getTime() - Date.parse(input.lastAlertAt) : NaN;
  if (Number.isFinite(ago) && ago >= 0 && ago < COOLDOWN_MS) {
    return { send: false, reason: "cooldown" };
  }
  const next = input.nextLevel;
  const prev = input.prevLevel;
  if (next && (next === "high" || next === "very_high")) {
    if (!prev || ORDER[next] > ORDER[prev]) {
      return { send: true, reason: "level_rise", urgent: true };
    }
  }
  if (input.minutesUntilRest !== null && input.minutesUntilRest >= 0 && input.minutesUntilRest <= REST_SOON_WINDOW_MIN) {
    const sameRest = Boolean(input.restStart) && input.restStart === input.lastAlertRestStart;
    if (sameRest && Number.isFinite(ago) && ago >= 0 && ago < SAME_REST_DEDUPE_MS) {
      return { send: false, reason: "already_alerted_for_rest" };
    }
    return { send: true, reason: "rest_soon", urgent: next === "high" || next === "very_high" };
  }
  return { send: false, reason: "no_trigger" };
}

export type PushFacts = {
  lang: "ms" | "en";
  reason: "level_rise" | "rest_soon";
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
  if (f.reason === "rest_soon" && f.restStart) {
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
