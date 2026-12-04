// GET /api/spots?lat=&lon= — all nearby rest-spot candidates for the map page:
// verified seed spots + live OSM candidates within 5 km, each with distance and nav links.
// Read-only, cache-friendly, no auth required (no personal data).
import { findNearbyOsmSpots } from "@/lib/osm";
import { haversineM, loadSpots, MAX_SPOT_M, type NearestSpot, type Spot } from "@/lib/spots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function withNav(s: Spot, d: number): NearestSpot {
  const ll = `${s.lat},${s.lon}`;
  return {
    ...s,
    distanceM: Math.round(d),
    waze: `https://waze.com/ul?ll=${ll}&navigate=yes`,
    gmaps: `https://www.google.com/maps/dir/?api=1&destination=${ll}`,
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: "lat and lon must be valid numbers" }, { status: 400 });
  }

  const [osm, seed] = await Promise.all([
    findNearbyOsmSpots(lat, lon),
    Promise.resolve(loadSpots()),
  ]);

  const all: NearestSpot[] = [
    ...seed.map((s) => withNav(s, haversineM({ lat, lon }, s))),
    ...osm.map((s) => withNav(s, haversineM({ lat, lon }, s))),
  ]
    .filter((s) => s.distanceM <= MAX_SPOT_M)
    // verified first, then nearest
    .sort((a, b) => (a.tier === b.tier ? a.distanceM - b.distanceM : a.tier === "verified" ? -1 : 1));

  return Response.json({ spots: all });
}
