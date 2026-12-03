import { describe, expect, it } from "vitest";
import { detectSymptom, keywordFallback } from "./fallback";
import { guard } from "./guard";
import type { TodayPayload } from "@/lib/today";

const mockToday = {
  risk: { level: "high", hiC: 41.2, tempC: 33.1, rhPct: 62, solarWm2: 710, label: { ms: "Bahaya", en: "Danger" }, band: "high", escalated: true, reason: "strong_sun", dataAgeMin: 3, ageState: "fresh", stale: false, cannotConfirm: false, message: null },
  plan: { restStart: "14:15", restEnd: "14:45", minutesUntil: 25, expectedLossRM: 3.1, busyLossRM: 9.5, avoidedHighMin: 30, reason: "min_loss", basis: "posterior_3_days", secondRest: null },
  spot: { name: "Petronas SS2", lat: 3.11, lon: 101.62, type: "petrol", tier: "verified", verifiedAt: "2026-12-04", notes: null, hasShade: true, hasSeating: true, hasWater: true, hasAc: false, distanceM: 280, waze: "https://waze.com/ul", gmaps: "https://maps.google.com" },
} as unknown as TodayPayload;

describe("symptom detection and keyword fallback", () => {
  it("flags symptom words across BM, EN, ZH and TA", () => {
    expect(detectSymptom("kepala aku pening la")).toBe(true);
    expect(detectSymptom("I feel dizzy and faint")).toBe(true);
    expect(detectSymptom("头晕想吐")).toBe(true);
    expect(detectSymptom("bila boleh rehat")).toBe(false);
    expect(detectSymptom("loya je rasa")).toBe(true);
    expect(detectSymptom("badan lemah sangat")).toBe(true);
    expect(detectSymptom("kaki kejang")).toBe(true);
    expect(detectSymptom("kepala berat ni")).toBe(true);
  });

  it("answers rest questions with code numbers and passes guard", () => {
    const r = keywordFallback("bro panas gila, bila boleh rehat?", mockToday, "ms");
    expect(r.openUnwell).toBe(false);
    expect(r.text).toContain("14:15");
    expect(r.text).toContain("3.10");
    expect(guard(r.text, [mockToday.risk, mockToday.plan, mockToday.spot]).ok).toBe(true);
  });

  it("never calls a level safe when asked 'selamat ke'", () => {
    const r = keywordFallback("selamat ke kerja sekarang?", mockToday, "ms");
    expect(r.text.toLowerCase()).not.toMatch(/\bselamat\b|\bsafe\b/);
    expect(guard(r.text, [mockToday.risk, mockToday.plan, mockToday.spot]).ok).toBe(true);
  });

  it("triggers openUnwell on symptom words", () => {
    const r = keywordFallback("macam nak pitam ni", mockToday, "ms");
    expect(r.openUnwell).toBe(true);
    expect(r.text).toContain("999");
    expect(r.toolTrace[0]?.tool).toBe("open_unwell");
  });

  it("answers rain questions from the forecast, not with a heat template", () => {
    const rainToday = {
      ...mockToday,
      forecast: [
        { hour: "13:00", hiC: 41, level: "high", rainPct: 70, expRmPerHour: null },
        { hour: "14:00", hiC: 41, level: "high", rainPct: 20, expRmPerHour: null },
      ],
    } as unknown as TodayPayload;
    const r = keywordFallback("hujan ke nanti?", rainToday, "ms");
    expect(r.text).toContain("13:00");
    expect(r.text).toContain("70%");
    const e = keywordFallback("will it rain later?", rainToday, "en");
    expect(e.text).toContain("13:00");
    const none = keywordFallback("hujan ke?", { ...mockToday, forecast: [{ hour: "13:00", hiC: 41, level: "high", rainPct: 0, expRmPerHour: null }] } as unknown as TodayPayload, "ms");
    expect(none.text).toContain("Tiada hujan");
  });

  it("answers earnings questions with the plan RM or honest no-data", () => {
    const r = keywordFallback("berapa banyak order saya hari ni?", mockToday, "ms");
    expect(r.text).toContain("RM3.10");
    const noData = { ...mockToday, plan: { ...mockToday.plan!, expectedLossRM: null } } as unknown as TodayPayload;
    const n = keywordFallback("what did I earn today?", noData, "en");
    expect(n.text).toContain("No earnings records");
  });

  it("never presents an unverified OSM spot as a confirmed shade place", () => {
    const osmToday = {
      ...mockToday,
      spot: { ...mockToday.spot!, tier: "osm", verifiedAt: null, hasShade: null },
    } as unknown as TodayPayload;
    const r = keywordFallback("tempat teduh mana dekat?", osmToday, "ms");
    expect(r.text).toContain("belum semak");
    expect(r.text).toContain("Petronas SS2");
    expect(r.text.toLowerCase()).not.toMatch(/disahkan|verified shade/);
  });
});
