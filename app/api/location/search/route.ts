// GET /api/location/search?q=... — searches Malaysian areas/landmarks via Nominatim + local presets.
import { AREAS } from "@/lib/areas";
import { forwardAreaSearch } from "@/lib/osm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return Response.json({ results: [] });
  }
  const lower = q.toLowerCase();
  const preset = AREAS.filter((a) => a.name.toLowerCase().includes(lower)).map((a) => ({
    name: a.name,
    displayName: `${a.name}, Malaysia`,
    lat: a.lat,
    lon: a.lon,
  }));
  const remote = await forwardAreaSearch(q);
  const seen = new Set(preset.map((p) => p.name.toLowerCase()));
  const merged = [...preset, ...remote.filter((r) => !seen.has(r.name.toLowerCase()))].slice(0, 6);
  return Response.json({ results: merged });
}
