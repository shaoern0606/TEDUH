// Rest spots: seed loader, nearest by haversine, map deep links. Spec: docs/02 (spot card), data/spots.seed.json _readme.
import seed from "@/data/spots.seed.json";

export const SPOT_TYPES = ["petrol", "convenience", "surau", "food", "other"] as const;
export type SpotType = (typeof SPOT_TYPES)[number];
export type Tier = "verified" | "osm";

export type Spot = {
  name: string;
  lat: number;
  lon: number;
  type: SpotType;
  tier: Tier;
  verifiedAt: string | null;
  notes: string | null;
  hasShade: boolean | null;
  hasSeating: boolean | null;
  hasWater: boolean | null;
  hasAc: boolean | null;
};

export type NearestSpot = Spot & { distanceM: number; waze: string; gmaps: string };

/** A spot further than this is not worth suggesting for a 15–30 min rest. */
export const MAX_SPOT_M = 5000;

const R_EARTH_M = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_M * Math.asin(Math.sqrt(h));
}

const isDate = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const bool = (x: unknown) => (typeof x === "boolean" ? x : null);

/**
 * Seed rows → spots. A row is 'verified' only when it says tier "verified" AND carries a verified_at date
 * (the team physically checked it); anything else is 'osm' and claims no shade/seating/water/AC.
 */
export function normaliseSeed(raw: unknown): Spot[] {
  const rows = (raw as { spots?: unknown } | null)?.spots;
  if (!Array.isArray(rows)) return [];
  const out: Spot[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r.name !== "string" || r.name.startsWith("EXAMPLE")) continue;
    if (typeof r.lat !== "number" || typeof r.lon !== "number" || !Number.isFinite(r.lat) || !Number.isFinite(r.lon)) continue;
    if (!SPOT_TYPES.includes(r.type as SpotType)) continue;
    const verified = r.tier === "verified" && isDate(r.verified_at);
    out.push({
      name: r.name,
      lat: r.lat,
      lon: r.lon,
      type: r.type as SpotType,
      tier: verified ? "verified" : "osm",
      verifiedAt: verified ? (r.verified_at as string) : null,
      notes: typeof r.notes === "string" ? r.notes : null,
      hasShade: verified ? bool(r.has_shade) : null,
      hasSeating: verified ? bool(r.has_seating) : null,
      hasWater: verified ? bool(r.has_water) : null,
      hasAc: verified ? bool(r.has_ac) : null,
    });
  }
  return out;
}

export function loadSpots(): Spot[] {
  return normaliseSeed(seed);
}

export function nearestSpot(lat: number, lon: number, spots: readonly Spot[]): NearestSpot | null {
  let best: { s: Spot; d: number } | null = null;
  for (const s of spots) {
    const d = haversineM({ lat, lon }, s);
    if (d <= MAX_SPOT_M && (best === null || d < best.d)) best = { s, d };
  }
  if (!best) return null;
  const ll = `${best.s.lat},${best.s.lon}`;
  return {
    ...best.s,
    distanceM: Math.round(best.d),
    waze: `https://waze.com/ul?ll=${ll}&navigate=yes`,
    gmaps: `https://www.google.com/maps/dir/?api=1&destination=${ll}`,
  };
}
