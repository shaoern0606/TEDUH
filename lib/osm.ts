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

/**
 * Nearby rest spots via Nominatim bounded search (one query per type, 1 req/s respected).
 * Replaces the Overpass implementation: the public Overpass endpoints proved unreliable
 * in production (connection refusals and runtime errors across all mirrors), while
 * Nominatim — already used for area geocoding — has stayed up throughout.
 */
const SPOT_QUERIES: [string, number, SpotType][] = [
  ["petrol station", 5000, "petrol"],
  ["convenience store", 4000, "convenience"],
  ["surau", 4000, "surau"],
  ["cafe", 3000, "food"],
];

export async function findNearbyOsmSpots(lat: number, lon: number): Promise<Spot[]> {
  if (process.env.VITEST) return [];
  const key = gridKey(lat, lon);
  const hit = spotCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const out: Spot[] = [];
  const seen = new Set<string>();
  for (const [q, radiusM, type] of SPOT_QUERIES) {
    const halfLat = radiusM / 111_000;
    const halfLon = radiusM / (111_000 * Math.cos((lat * Math.PI) / 180));
    const viewbox = `${(lon - halfLon).toFixed(4)},${(lat + halfLat).toFixed(4)},${(lon + halfLon).toFixed(4)},${(lat - halfLat).toFixed(4)}`;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=10&bounded=1&viewbox=${viewbox}&addressdetails=0`,
        { headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000), cache: "no-store" },
      );
      if (!res.ok) continue;
      const list = (await res.json()) as { display_name?: string; lat?: string; lon?: string; name?: string; type?: string; category?: string; extratags?: Record<string, string> }[];
      for (const el of list) {
        const name = (el.name ?? el.display_name?.split(",")[0] ?? "").trim();
        const elLat = Number(el.lat);
        const elLon = Number(el.lon);
        if (!name || !Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;
        const dedup = `${name}@${elLat.toFixed(3)},${elLon.toFixed(3)}`;
        if (seen.has(dedup)) continue;
        seen.add(dedup);
        out.push({
          name: name.slice(0, 80),
          lat: elLat,
          lon: elLon,
          type,
          tier: "osm",
          verifiedAt: null,
          notes: null,
          hasShade: null,
          hasSeating: null,
          hasWater: null,
          hasAc: null,
        });
      }
    } catch { /* one failed type never blocks the others */ }
    await new Promise((r) => setTimeout(r, 1100)); // Nominatim usage policy: max 1 req/s
  }
  setBounded(spotCache, key, { value: out, expiresAt: Date.now() + SPOT_TTL_MS });
  return out;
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
