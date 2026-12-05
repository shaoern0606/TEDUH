import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "./__fixtures__/open-meteo.json";
import { normaliseSeed } from "./spots";
import { buildToday, getToday, mytClock, parseTodayQuery, type TodayQuery } from "./today";
import { _resetWeatherCache, parseOpenMeteo, type CachedWeather } from "./weather";

afterEach(() => {
  _resetWeatherCache();
  vi.unstubAllGlobals();
});

const q = (s = "") => {
  const r = parseTodayQuery(new URLSearchParams(s));
  if (!r.ok) throw new Error(r.error);
  return r.q;
};

describe("parseTodayQuery", () => {
  it("defaults to Petaling Jaya, 10:00-21:00, 30-min rest, English", () => {
    expect(q()).toEqual({
      lat: 3.1073, lon: 101.6067, locationSource: "default", shiftStartMin: 600, shiftEndMin: 1260,
      restMin: 30, simulate: false, scenario: null, lang: "en",
    });
  });
  it("reads GPS, shift, rest, simulate and lang", () => {
    expect(q("lat=3.2&lon=101.7&start=11:30&end=20:00&rest=20&simulate=noon&lang=en")).toMatchObject({
      lat: 3.2, lon: 101.7, locationSource: "gps", shiftStartMin: 690, shiftEndMin: 1200, restMin: 20, simulate: true, scenario: "noon", lang: "en",
    });
  });
  it("rejects half or invalid locations, bad shifts, rest lengths, simulate and lang values", () => {
    for (const s of ["lat=3.1", "lat=abc&lon=101", "lat=95&lon=101", "lat=&lon=", "start=9:00",
      "rest=25", "simulate=1", "lang=fr"]) {
      expect(parseTodayQuery(new URLSearchParams(s)).ok).toBe(false);
    }
    expect(q("lang=zh").lang).toBe("zh");
    expect(q("lang=ta").lang).toBe("ta");
    expect(q("restedAt=13:30").restedAtMin).toBe(810);
  });

  it("night shifts: end before start wraps to the next day; span capped at 24 h", () => {
    const night = q("start=20:00&end=02:00");
    expect(night.shiftStartMin).toBe(1200);
    expect(night.shiftEndMin).toBe(1200 + 6 * 60); // 02:00 next day
    const sameDay = q("start=20:00&end=21:00");
    expect(sameDay.shiftEndMin).toBe(1260); // end after start: no wrap
    // 20:00 → 20:00 wraps to exactly 24 h — allowed at the edge
    const fullDay = q("start=20:00&end=20:00");
    expect(fullDay.shiftEndMin).toBe(1200 + 24 * 60);
  });
});

describe("mytClock", () => {
  it("is UTC+8", () => {
    expect(mytClock(new Date("2026-12-03T17:30:00Z"))).toEqual({ date: "2026-12-04", min: 90 });
  });
});

const NOW = new Date("2026-12-03T05:50:00Z"); // 13:50 MYT, same day as the fixture
const weatherAt = (fetchedAt: string): CachedWeather => ({ grid: "3.11_101.61", fetchedAt, weather: parseOpenMeteo(fixture) });
const spots = normaliseSeed({ spots: [{ name: "Petronas SS2", lat: 3.1095, lon: 101.6067, type: "petrol", tier: "verified", verified_at: "2026-12-04" }] });
const base: TodayQuery = { ...q("lat=3.1073&lon=101.6067"), shiftStartMin: 600, shiftEndMin: 1260 };

describe("buildToday", () => {
  it("gives a level, data age, hourly forecast and a rest plan without earnings", async () => {
    const t = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T05:47:00Z"), earnings: null, spots });
    expect(t.risk).toMatchObject({ level: "high", tempC: 33.4, rhPct: 61, solarWm2: 702, dataAgeMin: 3, ageState: "fresh", stale: false, cannotConfirm: false });
    expect(t.risk.hiC).toBeCloseTo(40.9, 1);
    expect(t.forecast.map((f) => f.hour)).toEqual(["12:00", "13:00", "14:00", "15:00", "16:00"]);
    expect(t.forecast[3]).toMatchObject({ hiC: t.forecast[2].hiC, rainPct: null }); // 15:00 carried from 14:00 (null temp in fixture)
    expect(t.forecast.every((f) => f.expRmPerHour === null)).toBe(true);
    expect(t.plan).toMatchObject({ restStart: "14:00", restEnd: "14:30", minutesUntil: 10, expectedLossRM: null, busyLossRM: null, basis: "no_earnings_max_hi" });
    expect(t.spot).toMatchObject({ name: "Petronas SS2", tier: "verified", distanceM: 245 });
    expect(t.exposure.label).toBe("heuristic");
    expect(t.alertLine).toEqual({ text: "HIGH RISK. Rest at 14:00 at Petronas SS2. Drink now.", source: "template" });
    expect(t.why.source).toBe("template");
    expect(t.simulated).toBe(false);
  });

  it("uses the rider's earnings: expected RM/hour, loss of the chosen rest and the busy-time comparison", async () => {
    // two days of uploads covering every forecast hour (12-16), as a regular rider would
    const day = (date: string, hours: [number, number, number][]) => hours.map(([hour, orders, rm]) => ({ date, hour, orders, rm }));
    const earnings = [
      ...day("2026-12-01", [[12, 4, 28], [13, 1, 7], [14, 0, 0], [15, 2, 12], [16, 3, 18]]),
      ...day("2026-12-02", [[12, 3, 21], [13, 2, 14], [14, 1, 6], [15, 1, 7], [16, 2, 13]]),
    ];
    const t = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T05:47:00Z"), earnings, spots });
    expect(t.forecast.every((f) => typeof f.expRmPerHour === "number")).toBe(true);
    expect(t.plan?.basis).toBe("posterior_2_days");
    expect(t.plan?.expectedLossRM).not.toBeNull();
    expect(t.plan!.busyLossRM!).toBeGreaterThanOrEqual(t.plan!.expectedLossRM!);
    expect(t.alertLine.text).toMatch(/You lose about RM\d+\.\d\d only\.$/);
  });

  it("sparsely uploaded hours stay null and do not bend the rest plan", async () => {
    // lunch-only uploads: evening hours are unknown, not cheap
    const earnings = [
      { date: "2026-12-01", hour: 12, orders: 4, rm: 28 },
      { date: "2026-12-01", hour: 13, orders: 1, rm: 7 },
      { date: "2026-12-01", hour: 14, orders: 0, rm: 0 },
    ];
    const t = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T05:47:00Z"), earnings, spots });
    expect(t.forecast.find((f) => f.hour === "15:00")?.expRmPerHour).toBeNull();
    expect(t.forecast.find((f) => f.hour === "16:00")?.expRmPerHour).toBeNull();
    expect(t.plan?.restStart).toBe("14:00"); // still the safest hot-window choice, not a fake-cheap evening slot
  });

  it("marks 31-60 min old data as stale but still shows the level", async () => {
    const t = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T05:10:00Z"), earnings: null, spots });
    expect(t.risk).toMatchObject({ dataAgeMin: 40, ageState: "stale", stale: true, level: "high" });
  });

  it("shows 'cannot confirm current risk' instead of a level when data is over 60 min old", async () => {
    const t = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T04:40:00Z"), earnings: null, spots });
    expect(t.risk).toMatchObject({ level: null, hiC: null, dataAgeMin: 70, ageState: "unknown", cannotConfirm: true });
    expect(t.risk.message?.en).toBe("Cannot confirm current heat risk");
    expect(t.forecast).toEqual([]);
    expect(t.plan).toBeNull();
    expect(t.alertLine.source).toBe("template");
  });

  it("labels the default area when location is denied", async () => {
    const t = await buildToday(q(), { now: NOW, weather: null, earnings: null, spots: [] });
    expect(t.location).toMatchObject({ lat: 3.1073, lon: 101.6067, source: "default", label: null, labelState: "default" });
  });

  it("planState says shift_over when every slot has passed", async () => {
    // shift 12:00-16:00 (forecast window), "now" is 15:50: slots exist but all are past
    const NOW_LATE = new Date("2026-12-03T07:50:00Z"); // 15:50 MYT
    const late = { ...q("start=12:00&end=16:00") };
    const t = await buildToday(late, { now: NOW_LATE, weather: weatherAt("2026-12-03T05:47:00Z"), earnings: null, spots });
    expect(t.plan).toBeNull();
    expect(t.planState).toBe("shift_over");
    // and a plan present -> planState null
    const t2 = await buildToday(base, { now: NOW, weather: weatherAt("2026-12-03T05:47:00Z"), earnings: null, spots });
    expect(t2.plan).not.toBeNull();
    expect(t2.planState).toBeNull();
  });

  it("location labelState: preset, geocoded, unresolved and gps", async () => {
    const weather = { now: NOW, weather: weatherAt("2026-12-03T05:47:00Z"), earnings: null, spots } as const;
    // preset: query matched a known area (coords from findArea in parseTodayQuery)
    const preset = await buildToday(q("area=Subang Jaya"), { ...weather });
    expect(preset.location).toMatchObject({ label: "Subang Jaya", labelState: "preset" });
    // geocoded: unknown text but geocoder resolved it (caller passes no unresolvedArea)
    const geocoded = await buildToday(q("area=SomeRealPlace"), { ...weather });
    expect(geocoded.location).toMatchObject({ label: "SomeRealPlace", labelState: "geocoded" });
    // unresolved: rider's text could not be matched; state must say so
    const unresolved = await buildToday(q("area=NowhereXYZ"), { ...weather, unresolvedArea: "NowhereXYZ" });
    expect(unresolved.location).toMatchObject({ label: "NowhereXYZ", labelState: "unresolved", source: "default" });
    // gps coords
    const gps = await buildToday(q("lat=3.2&lon=101.7"), { ...weather });
    expect(gps.location).toMatchObject({ labelState: "gps" });
  });
});

describe("getToday", () => {
  it("G4: Open-Meteo unreachable and nothing cached gives the cannot-confirm state, not a throw", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("ENOTFOUND api.open-meteo.com"))));
    const t = await getToday(base, null, NOW);
    expect(t.risk).toMatchObject({ level: null, cannotConfirm: true, dataAgeMin: null, ageState: "unknown" });
    expect(t.plan).toBeNull();
    expect(t.alertLine.text).toMatch(/^Cannot confirm current heat risk/);
  });

  it("simulate=noon uses fixed weather and fictional earnings, labelled SIMULASI, without external fetching", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const t = await getToday({ ...base, simulate: true }, null, NOW);
    expect(f).not.toHaveBeenCalled();
    expect(t.simulated).toBe(true);
    expect(t.simulatedLabel).toBe("SIMULASI / SIMULATED");
    expect(t.risk).toMatchObject({ tempC: 34, rhPct: 60, solarWm2: 750, dataAgeMin: 0, ageState: "fresh", level: "high" });
    expect(t.plan?.restStart).toBe("14:00");
    expect(t.plan?.basis).toBe("posterior_1_days");
    expect(t.plan?.expectedLossRM).not.toBeNull();
  });
});
