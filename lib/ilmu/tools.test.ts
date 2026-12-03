// find_spot tool: the untyped path must also look up fresh OSM spots instead of returning
// a null payload spot unchanged (the cause of "Sorry, no verified shade spots found" replies
// while a real candidate existed 2 km away).
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TodayPayload } from "@/lib/today";

const osm = vi.fn();
vi.mock("@/lib/osm", () => ({
  findNearbyOsmSpots: (...a: unknown[]) => osm(...a),
}));

import { runAgentTool, type ToolContext } from "./tools";

const osmCandidate = {
  name: "Petronas SS2",
  lat: 3.1165,
  lon: 101.6225,
  type: "petrol",
  tier: "osm",
  verifiedAt: null,
  notes: null,
  hasShade: null,
  hasSeating: null,
  hasWater: null,
  hasAc: null,
};

const ctxWith = (spot: unknown): ToolContext => ({
  today: { location: { lat: 3.1073, lon: 101.6067, source: "default", label: null, labelState: "default" }, spot } as unknown as TodayPayload,
  lang: "en",
});

afterEach(() => osm.mockReset());

describe("find_spot tool", () => {
  it("queries OSM even without a type filter when the payload has no spot", async () => {
    osm.mockResolvedValue([osmCandidate]);
    const r = await runAgentTool("find_spot", {}, ctxWith(null));
    expect(osm).toHaveBeenCalledWith(3.1073, 101.6067);
    expect(r.out).toMatchObject({ name: "Petronas SS2", tier: "osm" });
  });

  it("queries OSM even when the payload already has a spot (fresh beats stale)", async () => {
    osm.mockResolvedValue([osmCandidate]);
    const stale = { ...osmCandidate, name: "Old Cached Spot", distanceM: 4000 };
    const r = await runAgentTool("find_spot", {}, ctxWith(stale));
    expect(osm).toHaveBeenCalled();
    expect((r.out as { name: string }).name).toBe("Petronas SS2");
  });

  it("filters by requested type", async () => {
    osm.mockResolvedValue([osmCandidate]);
    const r = await runAgentTool("find_spot", { type: "petrol" }, ctxWith(null));
    expect(r.out).toMatchObject({ name: "Petronas SS2" });
    osm.mockResolvedValue([]);
    const none = await runAgentTool("find_spot", { type: "surau" }, ctxWith(null));
    expect(none.out).toMatchObject({ spot: null });
  });

  it("returns a guidance hint with spot null when nothing exists anywhere", async () => {
    osm.mockResolvedValue([]);
    // far from any preset seed (northern Peninsular interior) so only OSM could supply a spot
    const farCtx: ToolContext = {
      today: { location: { lat: 6.2, lon: 102.0, source: "default", label: null, labelState: "default" }, spot: null } as unknown as TodayPayload,
      lang: "en",
    };
    const r = await runAgentTool("find_spot", {}, farCtx);
    expect(r.out).toMatchObject({ spot: null, hint: expect.stringContaining("petrol station") });
  });
});
