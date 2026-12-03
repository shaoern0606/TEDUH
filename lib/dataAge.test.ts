import { describe, expect, it } from "vitest";
import { ageState, dataAgeMin } from "./dataAge";

describe("dataAgeMin", () => {
  const now = new Date("2026-12-03T06:00:00Z");
  it("returns whole minutes since fetch", () => {
    expect(dataAgeMin("2026-12-03T05:57:30Z", now)).toBe(2);
    expect(dataAgeMin(new Date("2026-12-03T05:00:00Z"), now)).toBe(60);
  });
  it("is null when the fetch time is missing or unreadable", () => {
    expect(dataAgeMin(null, now)).toBeNull();
    expect(dataAgeMin("not a date", now)).toBeNull();
  });
  it("clamps a fetch time slightly in the future to 0", () => {
    expect(dataAgeMin("2026-12-03T06:00:20Z", now)).toBe(0);
  });
});

describe("ageState (docs/01 §7.2: stale > 30 min, > 60 min cannot confirm)", () => {
  it("is fresh up to and including 30 min", () => {
    expect(ageState(0)).toBe("fresh");
    expect(ageState(30)).toBe("fresh");
  });
  it("is stale above 30 up to and including 60 min", () => {
    expect(ageState(31)).toBe("stale");
    expect(ageState(60)).toBe("stale");
  });
  it("is unknown above 60 min or with no age", () => {
    expect(ageState(61)).toBe("unknown");
    expect(ageState(null)).toBe("unknown");
  });
});
