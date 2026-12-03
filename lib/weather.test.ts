import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "./__fixtures__/open-meteo.json";
import { _resetWeatherCache, getWeather, gridKey, openMeteoUrl, parseOpenMeteo } from "./weather";

afterEach(() => {
  _resetWeatherCache();
  vi.unstubAllGlobals();
});

describe("parseOpenMeteo", () => {
  it("reads current conditions and typed hourly slots", () => {
    const w = parseOpenMeteo(fixture);
    expect(w.current).toEqual({ time: "2026-12-03T13:45", tempC: 33.4, rhPct: 61, solarWm2: 702 });
    expect(w.hourly[0]).toEqual({ time: "2026-12-03T12:00", hour: 12, tempC: 32.1, rhPct: 65, solarWm2: 690, rainPct: 10 });
  });
  it("drops hours with no temperature or humidity and keeps a missing rain chance as null", () => {
    const w = parseOpenMeteo(fixture);
    expect(w.hourly.map((s) => s.hour)).toEqual([12, 13, 14, 16]);
    expect(w.hourly[2].rainPct).toBeNull();
  });
  it("throws on a payload that is not an Open-Meteo forecast", () => {
    expect(() => parseOpenMeteo({ error: true, reason: "bad" })).toThrow();
    expect(() => parseOpenMeteo({ ...fixture, hourly: { ...fixture.hourly, temperature_2m: [1] } })).toThrow(/length/);
  });
});

describe("gridKey / openMeteoUrl", () => {
  it("snaps to a 0.01° grid", () => {
    expect(gridKey(3.10734, 101.60671)).toBe("3.11_101.61");
  });
  it("asks for the documented fields in MYT for 2 days", () => {
    const u = new URL(openMeteoUrl(3.1073, 101.6067));
    expect(u.searchParams.get("current")).toBe("temperature_2m,relative_humidity_2m,shortwave_radiation");
    expect(u.searchParams.get("hourly")).toBe(
      "temperature_2m,relative_humidity_2m,shortwave_radiation,precipitation_probability",
    );
    expect(u.searchParams.get("timezone")).toBe("Asia/Kuala_Lumpur");
    expect(u.searchParams.get("forecast_days")).toBe("2");
  });
});

describe("getWeather (Supabase unconfigured: in-memory cache)", () => {
  const ok = () => Promise.resolve(new Response(JSON.stringify(fixture), { status: 200 }));

  it("serves the cache within 10 minutes without refetching", async () => {
    const f = vi.fn(ok);
    vi.stubGlobal("fetch", f);
    const t0 = new Date("2026-12-03T05:50:00Z");
    const a = await getWeather(3.1073, 101.6067, t0);
    const b = await getWeather(3.1074, 101.6068, new Date(t0.getTime() + 9 * 60000));
    expect(f).toHaveBeenCalledTimes(1);
    expect(a?.fetchedAt).toBe(t0.toISOString());
    expect(b?.fetchedAt).toBe(t0.toISOString());
  });

  it("refetches after 10 minutes", async () => {
    const f = vi.fn(ok);
    vi.stubGlobal("fetch", f);
    const t0 = new Date("2026-12-03T05:50:00Z");
    await getWeather(3.1073, 101.6067, t0);
    await getWeather(3.1073, 101.6067, new Date(t0.getTime() + 11 * 60000));
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("falls back to the old cache when a refetch fails, keeping the old fetch time", async () => {
    const t0 = new Date("2026-12-03T05:50:00Z");
    vi.stubGlobal("fetch", vi.fn(ok));
    await getWeather(3.1073, 101.6067, t0);
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    const w = await getWeather(3.1073, 101.6067, new Date(t0.getTime() + 45 * 60000));
    expect(w?.fetchedAt).toBe(t0.toISOString());
  });

  it("returns null, without throwing, when the fetch fails and nothing is cached", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    await expect(getWeather(3.1073, 101.6067, new Date())).resolves.toBeNull();
  });

  it("treats an HTTP error or a bad body as a failure", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}", { status: 200 }))));
    await expect(getWeather(3.1073, 101.6067, new Date())).resolves.toBeNull();
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("busy", { status: 503 }))));
    await expect(getWeather(3.1073, 101.6067, new Date())).resolves.toBeNull();
  });
});
