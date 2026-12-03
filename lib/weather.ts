// Open-Meteo forecast fetch + 10-min cache per 0.01° grid. Server-only. Spec: docs/03 §3 (weather.ts), schema weather_cache.
// Never throws: on failure it returns the last cached forecast (the caller shows its age) or null.
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { TtlCache } from "@/lib/ttlCache";

export const CACHE_TTL_MIN = 10;
const FETCH_TIMEOUT_MS = 5000;

export type CurrentWeather = { time: string; tempC: number; rhPct: number; solarWm2: number };
export type WeatherSlot = { time: string; hour: number; tempC: number; rhPct: number; solarWm2: number; rainPct: number | null };
export type Weather = { current: CurrentWeather; hourly: WeatherSlot[] };
export type CachedWeather = { grid: string; fetchedAt: string; weather: Weather };

const num = z.number().finite();
const series = z.array(num.nullable());
const Schema = z.object({
  current: z.object({ time: z.string(), temperature_2m: num, relative_humidity_2m: num, shortwave_radiation: num }),
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: series,
    relative_humidity_2m: series,
    shortwave_radiation: series,
    precipitation_probability: series,
  }),
});

/** Parses an Open-Meteo forecast (times are local MYT, "YYYY-MM-DDTHH:MM"). Throws on any other shape. */
export function parseOpenMeteo(json: unknown): Weather {
  const { current: c, hourly: h } = Schema.parse(json);
  const n = h.time.length;
  for (const k of ["temperature_2m", "relative_humidity_2m", "shortwave_radiation", "precipitation_probability"] as const) {
    if (h[k].length !== n) throw new Error(`hourly.${k} length ${h[k].length} != ${n}`);
  }
  const hourly: WeatherSlot[] = [];
  h.time.forEach((time, i) => {
    const tempC = h.temperature_2m[i];
    const rhPct = h.relative_humidity_2m[i];
    if (tempC === null || rhPct === null) return;
    hourly.push({
      time,
      hour: Number(time.slice(11, 13)),
      tempC,
      rhPct,
      solarWm2: h.shortwave_radiation[i] ?? 0,
      rainPct: h.precipitation_probability[i],
    });
  });
  return {
    current: { time: c.time, tempC: c.temperature_2m, rhPct: c.relative_humidity_2m, solarWm2: c.shortwave_radiation },
    hourly,
  };
}

export function gridKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)}_${lon.toFixed(2)}`;
}

export function openMeteoUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: "temperature_2m,relative_humidity_2m,shortwave_radiation",
    hourly: "temperature_2m,relative_humidity_2m,shortwave_radiation,precipitation_probability",
    timezone: "Asia/Kuala_Lumpur",
    forecast_days: "2",
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

// shortcut: per-instance memory cache when Supabase is unconfigured; bounded (LRU-ish, TTL-aware)
// and single-flighted so concurrent requests for one grid trigger at most one Open-Meteo call.
// Resets on cold start — it is not shared across serverless instances.
const WEATHER_MEM_MAX = 500;
const memory = new TtlCache<CachedWeather>({ maxEntries: WEATHER_MEM_MAX, ttlMs: Number.MAX_SAFE_INTEGER }); // expiry handled by CACHE_TTL_MIN check below

/** Test hook. */
export function _resetWeatherCache(): void {
  memory.clear();
}

async function readCache(grid: string): Promise<CachedWeather | null> {
  const db = getSupabaseAdmin();
  if (!db) return memory.get(grid) ?? null;
  try {
    const { data } = await db.from("weather_cache").select("fetched_at,data").eq("grid", grid).maybeSingle();
    if (!data) return null;
    return { grid, fetchedAt: new Date(data.fetched_at).toISOString(), weather: data.data as Weather };
  } catch {
    return null;
  }
}

async function writeCache(entry: CachedWeather): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) {
    memory.set(entry.grid, entry);
    return;
  }
  try {
    await db.from("weather_cache").upsert({ grid: entry.grid, fetched_at: entry.fetchedAt, data: entry.weather });
  } catch {
    // a cache write must never break /api/today
  }
}

async function fetchWeatherOnce(lat: number, lon: number, now: Date): Promise<CachedWeather | null> {
  const grid = gridKey(lat, lon);
  const cached = await readCache(grid);
  if (cached && now.getTime() - new Date(cached.fetchedAt).getTime() < CACHE_TTL_MIN * 60000) return cached;
  try {
    const res = await fetch(openMeteoUrl(lat, lon), { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) throw new Error(`open-meteo ${res.status}`);
    const entry: CachedWeather = { grid, fetchedAt: now.toISOString(), weather: parseOpenMeteo(await res.json()) };
    await writeCache(entry);
    return entry;
  } catch {
    return cached;
  }
}

// single-flight key is the grid; "now" travels with each request batch via a closure argument
const flights = new Map<string, Promise<CachedWeather | null>>();
function flight(grid: string, now: Date): Promise<CachedWeather | null> {
  const existing = flights.get(grid);
  if (existing) return existing;
  const [lat, lon] = grid.split("_").map(Number);
  const p = fetchWeatherOnce(lat, lon, now).finally(() => flights.delete(grid));
  flights.set(grid, p);
  return p;
}

export async function getWeather(lat: number, lon: number, now: Date = new Date()): Promise<CachedWeather | null> {
  return flight(gridKey(lat, lon), now);
}
