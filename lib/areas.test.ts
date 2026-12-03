import { describe, expect, it } from "vitest";
import { AREAS, findArea, roundGrid } from "./areas";

describe("areas", () => {
  it("lists common Klang Valley delivery zones with rounded 0.01 deg grids", () => {
    expect(AREAS.length).toBeGreaterThanOrEqual(6);
    for (const a of AREAS) {
      expect(a.grid).toBe(roundGrid(a.lat, a.lon));
    }
  });

  it("finds area by id or name case-insensitively", () => {
    expect(findArea("petaling-jaya")?.name).toBe("Petaling Jaya");
    expect(findArea("Subang Jaya")?.id).toBe("subang-jaya");
    expect(findArea("unknown")).toBeNull();
  });

  it("formats 0.01-degree grid string", () => {
    expect(roundGrid(3.1073, 101.6067)).toBe("3.11_101.61");
  });
});
