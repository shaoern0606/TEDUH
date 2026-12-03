// Shared client-side GPS & custom area coordinate helpers across Home (/), Wait (/tunggu), Onboarding & Settings.
"use client";

export type LatLon = { lat: number; lon: number };
export type AreaCoords = LatLon & { name: string };
export type GpsResult = { ok: true; lat: number; lon: number } | { ok: false; reason: "unsupported" | "denied" | "timeout" };

const COORDS_SESSION_KEY = "teduh.coords";
const AREA_COORDS_KEY = "teduh.areaCoords";
const COORDS_MAX_AGE_MS = 5 * 60_000;

export function readCachedCoords(): LatLon | null {
  try {
    const raw = sessionStorage.getItem(COORDS_SESSION_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as { lat?: unknown; lon?: unknown; at?: unknown };
    if (typeof o.lat !== "number" || typeof o.lon !== "number" || typeof o.at !== "number") return null;
    if (Date.now() - o.at > COORDS_MAX_AGE_MS) return null;
    return { lat: o.lat, lon: o.lon };
  } catch {
    return null;
  }
}

export function writeCachedCoords(c: LatLon | null): void {
  try {
    if (!c) sessionStorage.removeItem(COORDS_SESSION_KEY);
    else sessionStorage.setItem(COORDS_SESSION_KEY, JSON.stringify({ lat: c.lat, lon: c.lon, at: Date.now() }));
  } catch { /* ignore */ }
}

export function readAreaCoords(areaName: string | null | undefined): LatLon | null {
  if (!areaName) return null;
  try {
    const raw = localStorage.getItem(AREA_COORDS_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as { name?: unknown; lat?: unknown; lon?: unknown };
    if (typeof o.name === "string" && o.name.toLowerCase() === areaName.trim().toLowerCase() && typeof o.lat === "number" && typeof o.lon === "number") {
      return { lat: o.lat, lon: o.lon };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeAreaCoords(c: AreaCoords | null): void {
  try {
    if (!c) localStorage.removeItem(AREA_COORDS_KEY);
    else localStorage.setItem(AREA_COORDS_KEY, JSON.stringify(c));
  } catch { /* ignore */ }
}

export function getLiveCoords(opts?: { force?: boolean }): Promise<GpsResult> {
  if (!opts?.force) {
    const cached = readCachedCoords();
    if (cached) return Promise.resolve({ ok: true, ...cached });
  }
  return new Promise((res) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      res({ ok: false, reason: "unsupported" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        writeCachedCoords(c);
        res({ ok: true, ...c });
      },
      (err) => {
        res({ ok: false, reason: err.code === 1 ? "denied" : "timeout" });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: opts?.force ? 0 : 120_000 },
    );
  });
}
