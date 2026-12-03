import { describe, expect, it } from "vitest";
import { haversineM, MAX_SPOT_M, nearestSpot, normaliseSeed } from "./spots";

const row = (o: Record<string, unknown>) => ({
  name: "Petronas SS2",
  lat: 3.118,
  lon: 101.62,
  type: "petrol",
  tier: "verified",
  verified_at: "2026-12-04",
  notes: "covered seating",
  has_shade: true,
  has_seating: true,
  has_water: true,
  has_ac: false,
  ...o,
});

describe("haversineM", () => {
  it("is 0 for the same point and ~111.2 km per degree of latitude", () => {
    expect(haversineM({ lat: 3, lon: 101 }, { lat: 3, lon: 101 })).toBe(0);
    expect(haversineM({ lat: 3, lon: 101 }, { lat: 4, lon: 101 })).toBeCloseTo(111195, -2);
  });
});

describe("normaliseSeed", () => {
  it("keeps a checked spot as verified", () => {
    expect(normaliseSeed({ spots: [row({})] })[0]).toMatchObject({ tier: "verified", verifiedAt: "2026-12-04", hasShade: true });
  });
  it("downgrades a 'verified' row with no check date to osm and drops its amenity claims", () => {
    const s = normaliseSeed({ spots: [row({ verified_at: null })] })[0];
    expect(s).toMatchObject({ tier: "osm", verifiedAt: null, hasShade: null, hasSeating: null, hasWater: null, hasAc: null });
  });
  it("keeps osm rows as osm without amenity claims", () => {
    expect(normaliseSeed({ spots: [row({ tier: "osm" })] })[0]).toMatchObject({ tier: "osm", hasWater: null });
  });
  it("skips the seed's EXAMPLE placeholder and malformed rows", () => {
    const spots = normaliseSeed({ spots: [row({ name: "EXAMPLE — replace" }), row({ lat: "x" }), row({ type: "mall" }), {}] });
    expect(spots).toEqual([]);
    expect(normaliseSeed(null)).toEqual([]);
  });
});

describe("nearestSpot", () => {
  const spots = normaliseSeed({
    spots: [row({ name: "Far", lat: 3.2, lon: 101.62 }), row({ name: "Near", lat: 3.1095, lon: 101.6067, tier: "osm" })],
  });

  it("returns the closest spot with distance and deep links", () => {
    const n = nearestSpot(3.1073, 101.6067, spots);
    expect(n?.name).toBe("Near");
    expect(n?.distanceM).toBe(245);
    expect(n?.tier).toBe("osm");
    expect(n?.waze).toBe("https://waze.com/ul?ll=3.1095,101.6067&navigate=yes");
    expect(n?.gmaps).toBe("https://www.google.com/maps/dir/?api=1&destination=3.1095,101.6067");
  });

  it("returns null when nothing is within range or the list is empty", () => {
    expect(nearestSpot(3.1073, 101.6067, [])).toBeNull();
    expect(nearestSpot(5.4, 100.3, spots)).toBeNull();
    expect(MAX_SPOT_M).toBe(5000);
  });
});
