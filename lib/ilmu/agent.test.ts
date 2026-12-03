import { describe, expect, it } from "vitest";
import { answerVoiceQuestion } from "./agent";
import type { TodayPayload } from "@/lib/today";

const mockToday = {
  risk: { level: "high", hiC: 41.2, tempC: 33.1, rhPct: 62, solarWm2: 710, label: { ms: "Bahaya", en: "Danger" }, band: "high", escalated: true, reason: "strong_sun", dataAgeMin: 3, ageState: "fresh", stale: false, cannotConfirm: false, message: null },
  plan: { restStart: "14:15", restEnd: "14:45", minutesUntil: 25, expectedLossRM: 3.1, busyLossRM: 9.5, avoidedHighMin: 30, reason: "min_loss", basis: "posterior_3_days", secondRest: null },
  spot: { name: "Petronas SS2", lat: 3.11, lon: 101.62, type: "petrol", tier: "verified", verifiedAt: "2026-12-04", notes: null, hasShade: true, hasSeating: true, hasWater: true, hasAc: false, distanceM: 280, waze: "https://waze.com/ul", gmaps: "https://maps.google.com" },
} as unknown as TodayPayload;

describe("answerVoiceQuestion (without ILMU_API_KEY)", () => {
  it("falls back to keyword router when unconfigured", async () => {
    delete process.env.ILMU_API_KEY;
    const r = await answerVoiceQuestion("tempat teduh mana dekat?", { today: mockToday, lang: "ms" });
    expect(r.source).toBe("template");
    expect(r.text).toContain("Petronas SS2");
    expect(r.text).toContain("280");
    expect(r.guard).toBe("pass");
  });

  it("forces open_unwell immediately on symptom words", async () => {
    const r = await answerVoiceQuestion("rasa muntah dan pening", { today: mockToday, lang: "ms" });
    expect(r.openUnwell).toBe(true);
    expect(r.toolTrace.some((t) => t.tool === "open_unwell")).toBe(true);
  });
});
