// Client-safe helpers for the Hari Ini screen. Pure: no fetch, no storage access.
import { STRONG_SUN_WM2 } from "@/lib/risk";
import type { ForecastHour, TodayPayload } from "@/lib/today";
import { apiLang, type Prefs } from "@/lib/prefs";

/** "RM7" for whole ringgit, "RM1.50" otherwise. Null stays null so callers render an empty state, never "RM0". */
export function formatRM(rm: number | null): string | null {
  if (rm === null || !Number.isFinite(rm)) return null;
  const cents = Math.round(rm * 100);
  return cents % 100 === 0 ? `RM${cents / 100}` : `RM${(cents / 100).toFixed(2)}`;
}

/** Coordinates rounded to 3 decimals (about 110 m): enough for the nearest shade spot, less precise than raw GPS. */
export function todayUrl(o: {
  coords: { lat: number; lon: number } | null;
  simulate: boolean;
  prefs?: (Pick<Prefs, "shiftStart" | "shiftEnd" | "restMin" | "lang"> & Partial<Pick<Prefs, "experience" | "area" | "useGps">>) | null;
  activeFrom?: string | null;
  restedAt?: string | null;
}): string {
  const p = new URLSearchParams();
  if (o.coords) {
    p.set("lat", o.coords.lat.toFixed(3));
    p.set("lon", o.coords.lon.toFixed(3));
  }
  if (o.prefs) {
    p.set("start", o.prefs.shiftStart);
    p.set("end", o.prefs.shiftEnd);
    p.set("rest", String(o.prefs.restMin));
    p.set("lang", apiLang(o.prefs.lang));
    if (o.prefs.experience === "new") p.set("exp", "new");
    if ((!o.coords || !o.prefs.useGps) && o.prefs.area) p.set("area", o.prefs.area);
  }
  if (o.activeFrom) p.set("activeFrom", o.activeFrom);
  if (o.restedAt) p.set("restedAt", o.restedAt);
  if (o.simulate) p.set("simulate", "noon");
  const qs = p.toString();
  return qs ? `/api/today?${qs}` : "/api/today";
}

/** Bar heights 0..1 relative to the busiest hour; null when no hour has an RM estimate. */
export function barHeights(forecast: readonly ForecastHour[]): number[] | null {
  if (!forecast.some((f) => f.expRmPerHour !== null)) return null;
  const max = Math.max(...forecast.map((f) => f.expRmPerHour ?? 0));
  return forecast.map((f) => (max > 0 ? (f.expRmPerHour ?? 0) / max : 0));
}

/** Index of the forecast column whose hour holds `restStart` ("HH:MM"); -1 when outside the strip. */
export function restColumn(forecast: readonly ForecastHour[], restStart: string): number {
  return forecast.findIndex((f) => f.hour.slice(0, 2) === restStart.slice(0, 2));
}

/** Level scale in the Kenapa? sheet runs 0 to 55.1 °C (band edges 26.7 / 39.4 / 52.1). */
export const SCALE_MAX_C = 55.1;
export function scaleMarkerPct(hiC: number): number {
  return Math.min(100, Math.max(0, (hiC / SCALE_MAX_C) * 100));
}

// shortcut: 200 W/m² split between moderate and weak sun is a display choice, not a risk input; revisit with field feedback.
export function sunWord(solarWm2: number | null): "strong" | "moderate" | "weak" | null {
  if (solarWm2 === null) return null;
  if (solarWm2 >= STRONG_SUN_WM2) return "strong";
  return solarWm2 >= 200 ? "moderate" : "weak";
}

export const CACHE_KEY = "teduh.today";
export const CACHE_VERSION = 1;
export type CachedToday = { payload: TodayPayload; savedAt: string };

export function writeCache(payload: TodayPayload, now: Date): string {
  return JSON.stringify({ v: CACHE_VERSION, savedAt: now.toISOString(), payload });
}

export function readCache(raw: string | null): CachedToday | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as { v?: unknown; savedAt?: unknown; payload?: Partial<TodayPayload> };
    if (o.v !== CACHE_VERSION || typeof o.savedAt !== "string" || !Number.isFinite(Date.parse(o.savedAt))) return null;
    if (!o.payload || typeof o.payload.risk !== "object" || o.payload.risk === null || !Array.isArray(o.payload.forecast)) return null;
    return { payload: o.payload as TodayPayload, savedAt: o.savedAt };
  } catch {
    return null;
  }
}

/** Weather age shown for a cached payload: its age when saved plus the time since. */
export function cachedAgeMin(ageAtSave: number | null, savedAt: string, now: Date): number | null {
  if (ageAtSave === null) return null;
  return ageAtSave + Math.max(0, Math.floor((now.getTime() - Date.parse(savedAt)) / 60000));
}
