import { describe, expect, it } from "vitest";
import {
  barHeights,
  CACHE_VERSION,
  cachedAgeMin,
  degToNextBand,
  formatRM,
  heatTrend,
  peakHour,
  readCache,
  restColumn,
  scaleMarkerPct,
  stripPosition,
  sunWord,
  todayUrl,
  writeCache,
} from "@/lib/todayView";
import type { ForecastHour, TodayPayload } from "@/lib/today";

const fh = (hour: string, expRmPerHour: number | null): ForecastHour => ({ hour, hiC: 40, level: "high", rainPct: null, expRmPerHour });

describe("formatRM", () => {
  it("drops decimals for whole ringgit and keeps two otherwise", () => {
    expect(formatRM(7)).toBe("RM7");
    expect(formatRM(1.5)).toBe("RM1.50");
    expect(formatRM(0.333)).toBe("RM0.33");
  });
  it("never renders a null amount as a number", () => {
    expect(formatRM(null)).toBeNull();
  });
});

describe("todayUrl", () => {
  it("omits location when none is known so the server uses the default area", () => {
    expect(todayUrl({ coords: null, simulate: false })).toBe("/api/today");
  });
  it("rounds coordinates to 3 decimals (about 110 m) and adds simulate=noon", () => {
    expect(todayUrl({ coords: { lat: 3.123456, lon: 101.654321 }, simulate: true })).toBe(
      "/api/today?lat=3.123&lon=101.654&simulate=noon",
    );
  });
  it("sends shift, rest and language from prefs", () => {
    const prefs = { shiftStart: "08:30", shiftEnd: "17:00", restMin: 20 as const, lang: "zh" as const };
    expect(todayUrl({ coords: null, simulate: false, prefs })).toBe("/api/today?start=08%3A30&end=17%3A00&rest=20&lang=zh");
    expect(todayUrl({ coords: null, simulate: false, prefs: { ...prefs, lang: "en" } })).toContain("lang=en");
  });
});

describe("barHeights", () => {
  it("scales expected RM per hour to the busiest hour", () => {
    expect(barHeights([fh("10:00", 5), fh("11:00", 10), fh("12:00", 0)])).toEqual([0.5, 1, 0]);
  });
  it("is null when no hour has an RM estimate (no earnings uploaded)", () => {
    expect(barHeights([fh("10:00", null), fh("11:00", null)])).toBeNull();
    expect(barHeights([])).toBeNull();
  });
  it("treats a missing hour as zero height when others have estimates", () => {
    expect(barHeights([fh("10:00", null), fh("11:00", 4)])).toEqual([0, 1]);
  });
});

describe("restColumn", () => {
  it("finds the forecast column holding the rest start hour", () => {
    expect(restColumn([fh("13:00", 1), fh("14:00", 1)], "14:15")).toBe(1);
  });
  it("is -1 when the rest hour is outside the strip", () => {
    expect(restColumn([fh("13:00", 1)], "18:00")).toBe(-1);
  });
});

describe("scaleMarkerPct", () => {
  it("places a heat index on the 0 to 55.1 C scale and clamps the ends", () => {
    expect(scaleMarkerPct(55.1)).toBe(100);
    expect(scaleMarkerPct(60)).toBe(100);
    expect(scaleMarkerPct(-3)).toBe(0);
    expect(scaleMarkerPct(27.55)).toBeCloseTo(50);
  });
});

describe("sunWord", () => {
  it("bands solar radiation into words a rider reads", () => {
    expect(sunWord(600)).toBe("strong");
    expect(sunWord(599)).toBe("moderate");
    expect(sunWord(199)).toBe("weak");
    expect(sunWord(null)).toBeNull();
  });
});

describe("offline cache", () => {
  const payload = { risk: { level: "high" }, forecast: [] } as unknown as TodayPayload;
  it("round-trips a payload with the time it was saved", () => {
    const saved = new Date("2026-12-03T05:00:00Z");
    const back = readCache(writeCache(payload, saved));
    expect(back?.payload).toEqual(payload);
    expect(back?.savedAt).toBe(saved.toISOString());
  });
  it("rejects missing, corrupt, old-version or wrong-shape entries", () => {
    expect(readCache(null)).toBeNull();
    expect(readCache("{not json")).toBeNull();
    expect(readCache(JSON.stringify({ v: CACHE_VERSION - 1, savedAt: "2026-12-03T05:00:00Z", payload }))).toBeNull();
    expect(readCache(JSON.stringify({ v: CACHE_VERSION, savedAt: "2026-12-03T05:00:00Z", payload: { risk: null } }))).toBeNull();
    expect(readCache(JSON.stringify({ v: CACHE_VERSION, savedAt: "yesterday", payload }))).toBeNull();
  });
  it("ages cached weather by the time since it was saved", () => {
    const now = new Date("2026-12-03T05:20:00Z");
    expect(cachedAgeMin(3, "2026-12-03T05:00:00Z", now)).toBe(23);
    expect(cachedAgeMin(null, "2026-12-03T05:00:00Z", now)).toBeNull();
  });
});


describe("heatTrend", () => {
  const hot = (hour: string, hiC: number): ForecastHour => ({ hour, hiC, level: "high", rainPct: null, expRmPerHour: null });
  it("heating when next hour is ≥0.5°C hotter", () => {
    expect(heatTrend([hot("10:00", 32.0), hot("11:00", 32.6)])).toBe(1);
  });
  it("cooling when next hour is ≥0.5°C cooler", () => {
    expect(heatTrend([hot("15:00", 36.0), hot("16:00", 35.0)])).toBe(-1);
  });
  it("steady within ±0.5°C", () => {
    expect(heatTrend([hot("10:00", 32.0), hot("11:00", 32.3)])).toBe(0);
  });
  it("null when forecast too short", () => {
    expect(heatTrend([hot("10:00", 32.0)])).toBeNull();
    expect(heatTrend([])).toBeNull();
  });
});

describe("degToNextBand", () => {
  it("counts down to the high edge below 39.4", () => {
    expect(degToNextBand(38.1)).toEqual({ deg: 1.3, next: "high" });
  });
  it("counts down to the very_high edge between 39.4 and 52.1", () => {
    expect(degToNextBand(42.2)).toEqual({ deg: 9.9, next: "very_high" });
  });
  it("null at/above very_high", () => {
    expect(degToNextBand(52.1)).toBeNull();
    expect(degToNextBand(55.0)).toBeNull();
  });
  it("low band still counts toward the high edge", () => {
    expect(degToNextBand(25.0)).toEqual({ deg: 14.4, next: "high" });
  });
});

describe("peakHour", () => {
  const hot = (hour: string, hiC: number): ForecastHour => ({ hour, hiC, level: "high", rainPct: null, expRmPerHour: null });
  it("returns the hottest hour with rounded temp", () => {
    expect(peakHour([hot("10:00", 32), hot("13:00", 38.1), hot("16:00", 33)])).toEqual({ temp: 38, time: "13:00" });
  });
  it("regression: rounded temp must remain findable by the render path", () => {
    const pk = peakHour([hot("10:00", 25.3), hot("11:00", 26.7)]);
    expect(pk).toEqual({ temp: 27, time: "11:00" });
    const pi = [25.3, 26.7].findIndex((h) => Math.round(h) === (pk?.temp ?? -1));
    expect(pi).toBe(1);
  });
  it("null on empty forecast", () => {
    expect(peakHour([])).toBeNull();
  });
  it("ties resolve to the earlier hour", () => {
    expect(peakHour([hot("12:00", 40), hot("13:00", 40)])).toEqual({ temp: 40, time: "12:00" });
  });
});

describe("stripPosition", () => {
  const bars: ForecastHour[] = [
    { hour: "10:00", hiC: 30, level: "low", rainPct: null, expRmPerHour: null },
    { hour: "11:00", hiC: 30, level: "low", rainPct: null, expRmPerHour: null },
    { hour: "12:00", hiC: 30, level: "low", rainPct: null, expRmPerHour: null },
  ];
  it("start of first bar = 0", () => {
    expect(stripPosition(bars, "10:00")).toBe(0);
  });
  it("end of last bar = 1", () => {
    expect(stripPosition(bars, "13:00")).toBe(1);
  });
  it("mid-span lands proportionally (11:00 of 10-13 = 1/3)", () => {
    expect(stripPosition(bars, "11:00")).toBeCloseTo(1 / 3, 5);
  });
  it("half-hour offsets are honored (11:30 = 0.5)", () => {
    expect(stripPosition(bars, "11:30")).toBeCloseTo(0.5, 5);
  });
  it("null outside the strip", () => {
    expect(stripPosition(bars, "09:00")).toBeNull();
    expect(stripPosition(bars, "14:00")).toBeNull();
  });
  it("null on empty forecast", () => {
    expect(stripPosition([], "11:00")).toBeNull();
  });
});
