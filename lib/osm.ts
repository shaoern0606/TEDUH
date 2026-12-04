// Live OpenStreetMap helpers (Overpass nearby shade spots + Nominatim reverse/forward area geocoding). Server-only.
import { AREAS } from "@/lib/areas";
import { haversineM, type Spot, type SpotType } from "@/lib/spots";
import { gridKey } from "@/lib/weather";
import { TtlCache } from "@/lib/ttlCache";

const SPOT_TTL_MS = 30 * 60_000;
const GEO_TTL_MS = 24 * 60 * 60_000;
const OVERPASS_TIMEOUT_MS = 4000;
const NOMINATIM_TIMEOUT_MS = 1800;
const USER_AGENT = "TEDUH-HeatSafety-PWA/1.0 (https://teduh-eight.vercel.app)";

const spotCache = new Map<string, { value: Spot[]; expiresAt: number }>();
const revCache = new Map<string, { value: string | null; expiresAt: number }>();
const fwdCache = new Map<string, { value: LocationMatch[]; expiresAt: number }>();

export type LocationMatch = {
  name: string;
  displayName: string;
  lat: number;
  lon: number;
};

function mapOsmType(tags: Record<string, string | undefined>): SpotType {
  if (tags.amenity === "fuel") return "petrol";
  if (tags.shop === "convenience") return "convenience";
  if (tags.amenity === "place_of_worship") return "surau";
  if (tags.amenity === "fast_food" || tags.amenity === "cafe") return "food";
  return "other";
}

function setBounded<T>(map: Map<string, T>, key: string, value: T, max = 250) {
  if (map.size >= max) map.clear();
  map.set(key, value);
}

/** Nearest preset Klang Valley / Malaysia area within 12 km if Nominatim is offline. */
export function nearestPresetArea(lat: number, lon: number, maxM = 12_000): string | null {
  let best: { name: string; d: number } | null = null;
  for (const a of AREAS) {
    const d = haversineM({ lat, lon }, a);
    if (d <= maxM && (!best || d < best.d)) best = { name: a.name, d };
  }
  return best?.name ?? null;
}

/** Queries OpenStreetMap Overpass for real nearby petrol stations, convenience stores, suraus & cafes within 2.5 km. */
export async function findNearbyOsmSpots(lat: number, lon: number): Promise<Spot[]> {
  if (process.env.VITEST) return [];
  const key = gridKey(lat, lon);
  const hit = spotCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const query = `[out:json][timeout:3];(
    nwr["amenity"="fuel"]["name"](around:5000,${lat.toFixed(4)},${lon.toFixed(4)});
    nwr["shop"="convenience"]["name"](around:4000,${lat.toFixed(4)},${lon.toFixed(4)});
    nwr["amenity"="place_of_worship"]["religion"="muslim"]["name"](around:4000,${lat.toFixed(4)},${lon.toFixed(4)});
    nwr["amenity"~"^(fast_food|cafe)$"]["name"](around:3000,${lat.toFixed(4)},${lon.toFixed(4)});
  );out center 50;`;

  try {
    // Try mirrors in order — overpass-api.de rate-limits aggressively; the community mirrors
    // absorb the overflow so a single busy endpoint never blanks the map.
    const MIRRORS = [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.kumi.systems/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
    ];
    let res: Response | null = null;
    for (const base of MIRRORS) {
      try {
        const r = await fetch(base, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
          cache: "no-store",
        });
        if (r.ok) { res = r; break; }
      } catch { /* try next mirror */ }
    }
    if (!res) return [];
    const data = (await res.json()) as {
      elements?: {
        lat?: number;
        lon?: number;
        center?: { lat?: number; lon?: number };
        tags?: Record<string, string | undefined>;
      }[];
    };
    const out: Spot[] = [];
    for (const el of data.elements ?? []) {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const name = el.tags?.name?.trim();
      if (!name || typeof elLat !== "number" || typeof elLon !== "number") continue;
      out.push({
        name,
        lat: elLat,
        lon: elLon,
        type: mapOsmType(el.tags ?? {}),
        tier: "osm",
        verifiedAt: null,
        notes: null,
        hasShade: null,
        hasSeating: null,
        hasWater: null,
        hasAc: null,
      });
    }
    setBounded(spotCache, key, { value: out, expiresAt: Date.now() + SPOT_TTL_MS });
    return out;
  } catch {
    return [];
  }
}

/** Reverse-geocodes (lat, lon) into a real Malaysian suburb/town name (24h cached per ~1 km grid). */
export async function reverseAreaName(lat: number, lon: number): Promise<string | null> {
  if (process.env.VITEST) return null;
  const key = gridKey(lat, lon);
  const hit = revCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&zoom=14&addressdetails=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
      signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(String(res.status));
    const json = (await res.json()) as {
      address?: Record<string, string | undefined>;
      name?: string;
    };
    const a = json.address ?? {};
    const label =
      a.suburb ||
      a.neighbourhood ||
      a.quarter ||
      a.village ||
      a.town ||
      a.city_district ||
      a.city ||
      a.state ||
      json.name ||
      nearestPresetArea(lat, lon);
    const clean = label ? label.trim().slice(0, 60) : null;
    setBounded(revCache, key, { value: clean, expiresAt: Date.now() + GEO_TTL_MS });
    return clean;
  } catch {
    return nearestPresetArea(lat, lon);
  }
}

// Searches Malaysian areas/landmarks via OSM Nominatim (for manual location entry outside preset list).
// Geocoder failures are NOT cached as "no match": a timeout must stay distinguishable from a real
// empty result. Genuine empty results get a short negative cache so an unresolvable area does not
// hit Nominatim on every request.
const NO_MATCH_TTL_MS = 5 * 60_000;
const noMatchCache = new TtlCache<true>({ maxEntries: 250, ttlMs: NO_MATCH_TTL_MS });

export async function forwardAreaSearch(query: string): Promise<LocationMatch[]> {
  const q = query.trim();
  if (!q || process.env.VITEST) return [];
  const key = q.toLowerCase();
  if (noMatchCache.get(key)) return [];
  const hit = fwdCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=my&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const list = (await res.json()) as {
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      address?: Record<string, string | undefined>;
    }[];
    const out: LocationMatch[] = [];
    for (const item of list) {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const a = item.address ?? {};
      const short =
        item.name ||
        a.suburb ||
        a.town ||
        a.city ||
        item.display_name?.split(",")[0]?.trim() ||
        q;
      out.push({
        name: short.trim().slice(0, 60),
        displayName: (item.display_name ?? short).slice(0, 120),
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
      });
    }
    setBounded(fwdCache, key, { value: out, expiresAt: Date.now() + GEO_TTL_MS });
    if (out.length === 0) noMatchCache.set(key, true); // genuine "no match": short negative cache
    return out;
  } catch {
    return []; // geocoder timeout/failure: NOT cached — stays distinguishable from no-match
  }
}
