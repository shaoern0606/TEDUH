// Hari Ini payload for GET /api/today. Server-only. Contract: docs/03 §7; data age: docs/01 §7.2.
// Code decides every number here; ILMU only phrases the alert line and the "Kenapa?" text (with template fallback).
import { ageState, dataAgeMin, type AgeState } from "@/lib/dataAge";
import { findArea } from "@/lib/areas";
import { posterior, type HourlyRow } from "@/lib/earnings";
import { projectExposure } from "@/lib/exposure";
import { alertTemplate, explainTemplate, phraseAlert, type Lang, type Phrased, type PhraseFacts } from "@/lib/ilmu/phrase";
import { planRest, type Slot } from "@/lib/rehat";
import { assessRisk, LEVEL_LABEL, type EscalationReason, type Level } from "@/lib/risk";
import { loadSpots, nearestSpot, type NearestSpot, type Spot } from "@/lib/spots";
import { findNearbyOsmSpots, reverseAreaName, forwardAreaSearch } from "@/lib/osm";
import { getWeather, type CachedWeather, type Weather, type WeatherSlot } from "@/lib/weather";
import { DEMO_EARNINGS, DEMO_SPOTS } from "@/lib/demo";

export const DEFAULT_LOCATION = { lat: 3.1073, lon: 101.6067, label: "Petaling Jaya" } as const;
export const SIM_WEATHER = { tempC: 34, rhPct: 60, solarWm2: 750 } as const;

/** Judge demo scenarios: full-day weather curves per hour. All labeled SIMULASI in the UI. */
export type ScenarioName = "noon" | "rain" | "extreme" | "night";
export const SCENARIOS: Record<ScenarioName, { label: string; hourly: { tempC: number; rhPct: number; solarWm2: number; rainPct: number | null }[] }> = {
  noon: {
    label: "Lunch Rush Danger",
    hourly: Array.from({ length: 24 }, (_, h) => {
      // Danger peak 12:00-15:00, caution shoulders, rain cools after 16:00
      const peak = h >= 12 && h <= 15;
      const shoulder = (h >= 10 && h < 12) || (h > 15 && h <= 16);
      const rainy = h >= 16;
      return peak ? { tempC: 34, rhPct: 60, solarWm2: 750, rainPct: 20 }
           : shoulder ? { tempC: 32, rhPct: 62, solarWm2: 600, rainPct: rainy ? 80 : 30 }
           : rainy ? { tempC: 27, rhPct: 80, solarWm2: 150, rainPct: 85 }
                    : { tempC: 28, rhPct: 70, solarWm2: 300, rainPct: 20 };
    }),
  },
  rain: {
    label: "Rain Relief",
    hourly: Array.from({ length: 24 }, (_, h) => {
      const danger = h >= 11 && h <= 13;
      const rain = h >= 14 && h <= 19;
      return danger ? { tempC: 34, rhPct: 58, solarWm2: 700, rainPct: 10 }
           : rain ? { tempC: 26, rhPct: 90, solarWm2: 100, rainPct: 90 }
                  : { tempC: 30, rhPct: 65, solarWm2: 400, rainPct: 30 };
    }),
  },
  extreme: {
    label: "New Rider Extreme",
    hourly: Array.from({ length: 24 }, (_, h) => {
      const peak = h >= 11 && h <= 16;
      return peak ? { tempC: 35, rhPct: 62, solarWm2: 800, rainPct: 10 }
                  : { tempC: 30, rhPct: 65, solarWm2: 450, rainPct: 20 };
    }),
  },
  night: {
    label: "Night Shift Low",
    hourly: Array.from({ length: 48 }, (_, h) => ({ tempC: 26, rhPct: 75, solarWm2: h >= 7 && h <= 19 ? 400 : 0, rainPct: 30 })),
  },
};

function scenarioWeather(date: string, name: ScenarioName): Weather {
  const hourly: WeatherSlot[] = SCENARIOS[name].hourly.map((w, i) => {
    const hour = i % 24;
    const day = Math.floor(i / 24);
    const d = new Date(`${date}T00:00:00+00:00`).getTime() + day * 86_400_000;
    const ds = new Date(d).toISOString().slice(0, 10);
    return {
      time: `${ds}T${String(hour).padStart(2, "0")}:00`,
      hour,
      tempC: w.tempC,
      rhPct: w.rhPct,
      solarWm2: w.solarWm2,
      rainPct: w.rainPct,
    };
  });
  const currentHour: Record<ScenarioName, number> = { noon: 12, rain: 14, extreme: 10, night: 20 };
  const current = hourly[currentHour[name]];
  return { current: { time: `${date}T${String(currentHour[name]).padStart(2, "0")}:00`, tempC: current.tempC, rhPct: current.rhPct, solarWm2: current.solarWm2 }, hourly };
}
export const REST_OPTIONS = [15, 20, 30] as const;
const SLOT_MIN = 5; // gcd of the rest options, so every rest length is a whole number of slots
const MYT_OFFSET_MS = 8 * 3600_000;

export type TodayQuery = {
  lat: number;
  lon: number;
  locationSource: "gps" | "default";
  areaLabel?: string;
  shiftStartMin: number;
  shiftEndMin: number;
  activeFromMin?: number;
  restedAtMin?: number;
  /** Actual completed rest minutes (start/end timer); absent = use restMin preference. */
  restedActualMin?: number;
  restMin: 15 | 20 | 30;
  newWorker?: boolean;
  simulate: boolean;
  scenario: ScenarioName | null;
  lang: Lang;
};

/** How the displayed location label came to be — UI wording and trust depend on it. */
export type LabelState = "gps" | "preset" | "geocoded" | "unresolved" | "default";

const toMin = (s: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function parseTodayQuery(p: URLSearchParams): { ok: true; q: TodayQuery } | { ok: false; error: string } {
  const latS = p.get("lat");
  const lonS = p.get("lon");
  const gridS = p.get("grid");
  let lat: number = DEFAULT_LOCATION.lat;
  let lon: number = DEFAULT_LOCATION.lon;
  let locationSource: TodayQuery["locationSource"] = "default";
  if (latS !== null || lonS !== null) {
    lat = Number(latS);
    lon = Number(lonS);
    if (latS === null || lonS === null || latS === "" || lonS === "" || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return { ok: false, error: "lat and lon must both be valid numbers" };
    }
    locationSource = "gps";
  } else if (gridS) {
    const m = gridS.match(/^(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)$/);
    if (!m) return { ok: false, error: "grid must be lat_lon" };
    lat = Number(m[1]);
    lon = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return { ok: false, error: "grid coordinates out of range" };
    }
  }
  const shiftStartMin = toMin(p.get("start") ?? "10:00");
  let shiftEndMin = toMin(p.get("end") ?? "21:00");
  // Night shifts: end earlier than start means the shift crosses midnight — treat end as next day.
  // The day's forecast window is capped at 24h from shift start, matching the 2-day fetch.
  if (shiftStartMin === null || shiftEndMin === null) {
    return { ok: false, error: "start and end must be HH:MM" };
  }
  if (shiftEndMin <= shiftStartMin) shiftEndMin += 24 * 60; // wrap: end is next day
  // With wrap, any HH:MM pair yields a span in (0, 24 h] — nothing further to reject.
  const restMin = Number(p.get("rest") ?? "30");
  if (!REST_OPTIONS.includes(restMin as 15)) return { ok: false, error: "rest must be 15, 20 or 30" };
  const sim = p.get("simulate");
  const SIM_NAMES = ["noon", "rain", "extreme", "night"];
  if (sim !== null && !SIM_NAMES.includes(sim)) return { ok: false, error: "simulate must be one of: " + SIM_NAMES.join(", ") };
  const lang = p.get("lang") ?? "en";
  if (lang !== "ms" && lang !== "en" && lang !== "zh" && lang !== "ta") {
    return { ok: false, error: "lang must be ms, en, zh or ta" };
  }
  const activeFromS = p.get("activeFrom");
  const activeFromMin = activeFromS ? toMin(activeFromS) : null;
  const restedAtS = p.get("restedAt");
  const restedAtMin = restedAtS ? toMin(restedAtS) : null;
  // Actual rest duration from the start/end timer; falls back to the preference for old clients.
  const restedMinN = Number(p.get("restedMin"));
  const restedActualMin = Number.isFinite(restedMinN) && restedMinN >= 1 && restedMinN <= 120 ? Math.round(restedMinN) : null;
  const areaLabel = p.get("area")?.trim().slice(0, 80) || null;
  if (latS === null && lonS === null && !gridS && areaLabel) {
    const found = findArea(areaLabel);
    if (found) {
      lat = found.lat;
      lon = found.lon;
    }
  }
  const newWorker = p.get("exp") === "new";
  return {
    ok: true,
    q: {
      lat,
      lon,
      locationSource,
      ...(areaLabel ? { areaLabel } : {}),
      shiftStartMin,
      shiftEndMin,
      ...(activeFromMin !== null ? { activeFromMin } : {}),
      ...(restedAtMin !== null ? { restedAtMin } : {}),
      ...(restedActualMin !== null ? { restedActualMin } : {}),
      restMin: restMin as 15 | 20 | 30,
      ...(newWorker ? { newWorker: true } : {}),
      simulate: sim !== null,
      scenario: (sim !== null ? sim : null) as ScenarioName | null,
      lang,
    },
  };
}

export type ForecastHour = { hour: string; hiC: number; level: Level; rainPct: number | null; expRmPerHour: number | null };

export type TodayPayload = {
  simulated: boolean;
  simulatedLabel: "SIMULASI / SIMULATED" | null;
  location: {
    lat: number;
    lon: number;
    source: "gps" | "default";
    label: string | null;
    /** gps = device coords; preset = matched area; geocoded = Nominatim hit; unresolved = rider's text could not be matched; default = no location supplied. */
    labelState: LabelState;
  };
  risk: {
    level: Level | null;
    label: { ms: string; en: string } | null;
    hiC: number | null;
    tempC: number | null;
    rhPct: number | null;
    solarWm2: number | null;
    band: Level | null;
    escalated: boolean;
    reason: EscalationReason | null;
    dataAgeMin: number | null;
    ageState: AgeState;
    stale: boolean;
    cannotConfirm: boolean;
    message: { ms: string; en: string } | null;
  };
  forecast: ForecastHour[];
  /** Up to 2 h before and after the shift, for context; dimmed in the UI. Same shape as forecast. */
  contextBefore: ForecastHour[];
  contextAfter: ForecastHour[];
  plan: {
    restStart: string;
    restEnd: string;
    minutesUntil: number;
    expectedLossRM: number | null;
    busyLossRM: number | null;
    avoidedHighMin: number;
    reason: string;
    basis: string;
    secondRest: { restStart: string; restEnd: string; expectedLossRM: number | null } | null;
  } | null;
  /** Why there is no plan: shift_over = every slot has passed; no_shift = shift not started/missing; null = plan exists. */
  planState: "shift_over" | "no_shift" | null;
  /** MYT minutes since midnight at payload build time; anchors the "now" marker in the strip. */
  nowMin: number;
  exposure: { pct: number; label: "heuristic"; creditedRestMin?: number; heatDrainedPct?: number; ridingMin?: number };
  spot: NearestSpot | null;
  alertLine: Phrased;
  why: Phrased;
};

/** Minutes since local midnight and the local date in Malaysia (UTC+8, no DST). */
/** Resolves with `fallback` if `p` has not settled within `ms`; `p` itself keeps running. */
function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(fallback); });
  });
}

export function mytClock(now: Date): { date: string; min: number } {
  const t = new Date(now.getTime() + MYT_OFFSET_MS);
  return { date: t.toISOString().slice(0, 10), min: t.getUTCHours() * 60 + t.getUTCMinutes() };
}



/** Today's hours inside the shift; an hour missing from the forecast carries the previous hour's values. */
function shiftHours(w: Weather, date: string, startMin: number, endMin: number): Map<number, WeatherSlot> {
  const today = new Map(w.hourly.filter((s) => s.time.startsWith(date)).map((s) => [s.hour, s]));
  // Night shifts cross midnight: hours >= 24 come from the following day's forecast.
  const nextDate = new Date(`${date}T00:00:00+00:00`).getTime() + 86_400_000;
  const nextDateStr = new Date(nextDate).toISOString().slice(0, 10);
  const tomorrow = new Map(w.hourly.filter((s) => s.time.startsWith(nextDateStr)).map((s) => [s.hour, s]));
  const out = new Map<number, WeatherSlot>();
  const lastHour = Math.max(-1, ...today.keys(), ...[...tomorrow.keys()].map((h) => h + 24));
  let prev: WeatherSlot | undefined;
  for (let h = Math.floor(startMin / 60); h * 60 < endMin && h <= lastHour; h++) {
    const s = h < 24 ? (today.get(h) ?? prev) : (tomorrow.get(h - 24) ?? prev);
    if (s) out.set(h % 24, s);
    prev = s;
  }
  return out;
}

function busiestLossRM(slots: readonly Slot[], k: number, fromIdx: number): number | null {
  if (slots.some((s) => s.rmPerHour === null)) return null;
  let best: number | null = null;
  for (let s = fromIdx; s + k <= slots.length; s++) {
    const loss = slots.slice(s, s + k).reduce((sum, x) => sum + ((x.rmPerHour ?? 0) * SLOT_MIN) / 60, 0);
    if (best === null || loss > best) best = loss;
  }
  return best === null ? null : r2(best);
}

const CANNOT_CONFIRM = {
  ms: "Tidak dapat sahkan risiko haba semasa",
  en: "Cannot confirm current heat risk",
} as const;

export type BuildTodayOpts = { skipPhrase?: boolean; noCache?: boolean };

const ALERT_CACHE_TTL_MS = 10 * 60_000;
const alertCache = new Map<string, { value: Phrased; expiresAt: number }>();

async function getAlertLine(facts: PhraseFacts, lang: Lang, opts?: BuildTodayOpts): Promise<Phrased> {
  if (opts?.skipPhrase) return { text: alertTemplate(facts, lang), source: "template" };
  const useCache = !opts?.noCache && !process.env.VITEST;
  const key = useCache ? `${lang}:${JSON.stringify(facts)}` : "";
  if (useCache) {
    const hit = alertCache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
  }
  const res = await phraseAlert(facts, lang);
  if (useCache) {
    if (alertCache.size >= 200) alertCache.clear();
    alertCache.set(key, { value: res, expiresAt: Date.now() + ALERT_CACHE_TTL_MS });
  }
  return res;
}

/** How the location label earned its trust: derived from the query and whether the rider's area text was resolved. */
function labelStateFor(q: TodayQuery, unresolvedArea: string | null): LabelState {
  if (q.locationSource === "gps") return "gps";
  if (!q.areaLabel) return "default";
  if (unresolvedArea && unresolvedArea.toLowerCase() === q.areaLabel.toLowerCase()) return "unresolved";
  if (findArea(q.areaLabel)) return "preset";
  return "geocoded";
}

export async function buildToday(
  q: TodayQuery,
  input: { now: Date; weather: CachedWeather | null; earnings: HourlyRow[] | null; spots: readonly Spot[]; unresolvedArea?: string | null },
  opts?: BuildTodayOpts,
): Promise<TodayPayload> {
  const { date, min: nowMin } = mytClock(input.now);
  const ageMin = input.weather ? dataAgeMin(input.weather.fetchedAt, input.now) : null;
  const age = ageState(ageMin);
  const w = age === "unknown" ? null : input.weather!.weather;

  const post = input.earnings && input.earnings.length > 0 ? posterior(input.earnings) : null;
  const rmFor = (hour: number) => {
    const v = post?.hours[hour].rmPerHour;
    return v === undefined || v === null ? null : r2(v);
  };

  let risk: TodayPayload["risk"];
  if (w) {
    const c = w.current;
    const a = assessRisk({ tempC: c.tempC, rhPct: c.rhPct, solarWm2: c.solarWm2, newWorker: Boolean(q.newWorker) });
    risk = {
      level: a.level,
      label: { ms: LEVEL_LABEL[a.level].ms, en: LEVEL_LABEL[a.level].en },
      hiC: r1(a.hiC),
      tempC: r1(c.tempC),
      rhPct: Math.round(c.rhPct),
      solarWm2: Math.round(c.solarWm2),
      band: a.band,
      escalated: a.escalated,
      reason: a.reason,
      dataAgeMin: ageMin,
      ageState: age,
      stale: age === "stale",
      cannotConfirm: false,
      message: null,
    };
  } else {
    risk = {
      level: null, label: null, hiC: null, tempC: null, rhPct: null, solarWm2: null, band: null,
      escalated: false, reason: null, dataAgeMin: ageMin, ageState: "unknown", stale: false,
      cannotConfirm: true, message: CANNOT_CONFIRM,
    };
  }

  const forecast: ForecastHour[] = [];
  let contextBefore: ForecastHour[] = [];
  let contextAfter: ForecastHour[] = [];
  const slots: Slot[] = [];
  if (w) {
    const hours = shiftHours(w, date, q.shiftStartMin, q.shiftEndMin);
    for (const [hour, s] of hours) {
      const a = assessRisk({ tempC: s.tempC, rhPct: s.rhPct, solarWm2: s.solarWm2, newWorker: Boolean(q.newWorker) });
      forecast.push({ hour: hhmm(hour * 60), hiC: r1(a.hiC), level: a.level, rainPct: s.rainPct, expRmPerHour: rmFor(hour) });
    }
    // ±2 h context beyond the shift so riders see heat building before their start and cooling after.
    // Look up weather directly (not the shift map, which only holds in-shift hours).
    const ctx = (fromMin: number, toMin: number): ForecastHour[] => {
      const out: ForecastHour[] = [];
      for (let m = fromMin; m < toMin; m += 60) {
        const h = ((Math.floor(m / 60) % 24) + 24) % 24;
        const slot = w.hourly.find((x) => x.hour === h) ?? w.hourly.find((x) => x.hour === h % 24);
        if (!slot) continue;
        const a = assessRisk({ tempC: slot.tempC, rhPct: slot.rhPct, solarWm2: slot.solarWm2, newWorker: Boolean(q.newWorker) });
        out.push({ hour: hhmm(h * 60), hiC: r1(a.hiC), level: a.level, rainPct: slot.rainPct, expRmPerHour: rmFor(h) });
      }
      return out;
    };
    contextBefore = ctx(q.shiftStartMin - 120, q.shiftStartMin);
    contextAfter = ctx(q.shiftEndMin, q.shiftEndMin + 120);
    for (let m = q.shiftStartMin; m + SLOT_MIN <= q.shiftEndMin; m += SLOT_MIN) {
      const h = Math.floor(m / 60) % 24;
      const f = forecast.find((x) => x.hour === hhmm(h * 60));
      if (!f) continue;
      slots.push({ startMin: m, hiC: f.hiC, level: f.level, rmPerHour: f.expRmPerHour });
    }
  }

  // Exposure: drain from active shift start when riding (or simulate morning-to-noon); default 100% before shift starts.
  const drainStart = q.activeFromMin ?? (q.simulate ? q.shiftStartMin : undefined);
  const pastIdx = slots.findIndex((s) => s.startMin >= nowMin);
  const pastAll = drainStart === undefined ? [] : pastIdx === -1 ? slots : slots.slice(0, pastIdx);
  const past = drainStart === undefined ? [] : pastAll.filter((s) => s.startMin >= drainStart);
  const restIdx = new Set<number>();
  if (q.restedAtMin !== undefined) {
    const restWindow = q.restedActualMin ?? q.restMin;
    past.forEach((s, i) => {
      if (s.startMin >= q.restedAtMin! && s.startMin < q.restedAtMin! + restWindow) restIdx.add(i);
    });
  }
  const exposurePct = past.length ? (projectExposure(100, past, SLOT_MIN, restIdx).at(-1) ?? 100) : 100;
  // Actual % drained by heat so far (replay WITHOUT rest recharge): cause for the tile narrative.
  const drainedPct = past.length ? (projectExposure(100, past, SLOT_MIN, new Set()).at(-1) ?? 100) : 100;
  const heatDrainedPct = Math.max(0, Math.round(100 - drainedPct));
  // Post-rest feedback: the actual credited recharge so the tile can say cause + effect.
  const restCreditedMin = q.restedActualMin ?? null;

  let plan: TodayPayload["plan"] = null;
  const consecutive = slots.every((s, i) => i === 0 || s.startMin - slots[i - 1].startMin === SLOT_MIN);
  if (slots.length > 0 && consecutive) {
    const p = planRest({ slots, nowMin, restMin: q.restMin, exposurePct });
    if (p) {
      const startIdx = slots.findIndex((s) => hhmm(s.startMin) === p.restStart);
      plan = {
        restStart: p.restStart,
        restEnd: p.restEnd,
        minutesUntil: Math.max(0, slots[startIdx].startMin - nowMin),
        expectedLossRM: p.expectedLossRM,
        busyLossRM: busiestLossRM(slots, q.restMin / SLOT_MIN, pastIdx === -1 ? slots.length : pastIdx),
        avoidedHighMin: p.avoidedHighMin,
        reason: p.reason,
        basis: post ? `posterior_${post.days}_days` : "no_earnings_max_hi",
        secondRest: p.secondRest
          ? { restStart: p.secondRest.restStart, restEnd: p.secondRest.restEnd, expectedLossRM: p.secondRest.expectedLossRM }
          : null,
      };
    }
  }
  // Distinguish "no future slots left" (shift effectively over) from "nothing to suggest"
  const noFutureSlots = slots.length > 0 && nowMin >= slots[slots.length - 1].startMin + SLOT_MIN;
  const shiftSoonOver = q.shiftEndMin - nowMin > 0 && q.shiftEndMin - nowMin <= 30;

  const spot = nearestSpot(q.lat, q.lon, input.spots);
  const facts: PhraseFacts = {
    level: risk.level,
    hiC: risk.hiC,
    tempC: risk.tempC,
    rhPct: risk.rhPct,
    escalationReason: risk.reason,
    restStart: plan?.restStart ?? null,
    restEnd: plan?.restEnd ?? null,
    lossRM: plan?.expectedLossRM ?? null,
    spotName: spot && spot.tier === "verified" ? spot.name : null,
    planReason: (plan?.reason as PhraseFacts["planReason"]) ?? null,
  };
  const alertLine = await getAlertLine(facts, q.lang, opts);
  // Keep initial /api/today fast; Kenapa? fetches /api/explain on demand when tapped.
  const why: Phrased = { text: explainTemplate(facts, q.lang), source: "template" };

  return {
    simulated: q.simulate,
    simulatedLabel: q.simulate ? "SIMULASI / SIMULATED" : null,
    // Keep the timeline marker aligned with each scenario's simulated time, clamped into the rider's shift.
    nowMin: q.simulate ? Math.min(Math.max(nowMin, q.shiftStartMin), q.shiftEndMin) : nowMin,
    location: {
      lat: q.lat,
      lon: q.lon,
      source: q.locationSource,
      label: q.areaLabel ?? null,
      labelState: labelStateFor(q, input.unresolvedArea ?? null),
    },
    risk,
    forecast,
    contextBefore,
    contextAfter,
    plan,
    planState: plan ? null : noFutureSlots || shiftSoonOver ? "shift_over" : slots.length === 0 ? "no_shift" : null,
    exposure: { pct: Math.round(exposurePct), label: "heuristic", ...(restCreditedMin ? { creditedRestMin: restCreditedMin } : {}), ...(q.activeFromMin !== undefined ? { heatDrainedPct, ridingMin: Math.max(0, Math.min(nowMin, 1440) - q.activeFromMin) } : {}) },
    spot,
    alertLine,
    why,
  };
}

/** Gathers weather, live reverse-geocoded area & nearby OSM spots (or SIMULASI noon). Never throws. */
export async function getToday(
  q: TodayQuery,
  earnings: HourlyRow[] | null,
  now: Date = new Date(),
  opts?: BuildTodayOpts,
): Promise<TodayPayload> {
  if (q.simulate) {
    const scenario: ScenarioName = q.scenario ?? "noon";
    // Anchor the simulated "now" inside the day's heat story:
    // rain → just after the rain starts (relief visible), noon/extreme → just before the peak,
    // night → after the shift start.
    const { date } = mytClock(now);
    const anchors: Record<ScenarioName, string> = {
      noon: `${date}T11:50:00+08:00`,
      rain: `${date}T14:20:00+08:00`,
      extreme: `${date}T10:50:00+08:00`,
      night: `${date}T20:30:00+08:00`,
    };
    const now2 = new Date(anchors[scenario]);
    const weather: CachedWeather = { grid: "simulated", fetchedAt: now2.toISOString(), weather: scenarioWeather(date, scenario) };
    // Demo mode must be deterministic and must not expose a rider's real earnings.
    return buildToday(q, { now: now2, weather, earnings: DEMO_EARNINGS, spots: DEMO_SPOTS }, { ...opts, skipPhrase: true });
  }

  let resolvedQ = q;
  let unresolvedArea: string | null = null;
  if (
    !process.env.VITEST &&
    q.locationSource === "default" &&
    q.areaLabel &&
    !findArea(q.areaLabel) &&
    q.lat === DEFAULT_LOCATION.lat &&
    q.lon === DEFAULT_LOCATION.lon
  ) {
    const matches = await forwardAreaSearch(q.areaLabel);
    if (matches[0]) {
      resolvedQ = { ...q, lat: matches[0].lat, lon: matches[0].lon, areaLabel: matches[0].name };
    } else {
      // No geocoder match (or the geocoder itself failed): the rider's text must not be echoed
      // as if the default-coordinate weather were for that place.
      unresolvedArea = q.areaLabel;
    }
  }

  const [weather, osmSpots, revLabel] = await Promise.all([
    getWeather(resolvedQ.lat, resolvedQ.lon, now),
    // Heat risk must never wait on the shade search (4 rate-limited Nominatim calls, ≥4.4 s cold).
    // After 2.5 s Today answers with the curated spots; the search keeps warming its cache for /map.
    withTimeout(findNearbyOsmSpots(resolvedQ.lat, resolvedQ.lon), process.env.VITEST ? 60_000 : 2_500, [] as Spot[]),
    resolvedQ.locationSource === "gps" && !resolvedQ.areaLabel
      ? reverseAreaName(resolvedQ.lat, resolvedQ.lon)
      : Promise.resolve(resolvedQ.areaLabel ?? null),
  ]);

  const spots = [...loadSpots(), ...osmSpots];
  const finalQ = revLabel ? { ...resolvedQ, areaLabel: revLabel } : resolvedQ;
  return buildToday(finalQ, { now, weather, earnings, spots, unresolvedArea }, opts);
}
