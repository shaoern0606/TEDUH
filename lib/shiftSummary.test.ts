import { describe, expect, it } from "vitest";
import { basisLine, formatDuration, shareText, spanMin, summarizeShift, whatsappUrl } from "./shiftSummary";

describe("summarizeShift", () => {
  it("splits riding and rest and credits following the plan", () => {
    const s = summarizeShift({ shiftStartHM: "10:00", endHM: "18:30", rest: { startHM: "14:05", minutes: 30 }, plannedRestHM: "14:00", batteryPct: 62.4, level: "high" });
    expect(s).toMatchObject({ rideMin: 480, restMin: 30, followedPlan: true, batteryPct: 62 });
  });

  it("does not credit a rest far from the plan", () => {
    const s = summarizeShift({ shiftStartHM: "10:00", endHM: "18:00", rest: { startHM: "16:30", minutes: 20 }, plannedRestHM: "14:00", batteryPct: 40, level: "high" });
    expect(s.followedPlan).toBe(false);
  });

  it("handles no rest and night shifts across midnight", () => {
    const s = summarizeShift({ shiftStartHM: "20:00", endHM: "02:00", rest: null, plannedRestHM: null, batteryPct: 130, level: null });
    expect(s).toMatchObject({ rideMin: 360, restMin: 0, followedPlan: false, batteryPct: 100 });
  });

  it("never reports more rest than the shift lasted", () => {
    const s = summarizeShift({ shiftStartHM: "13:00", endHM: "13:20", rest: { startHM: "12:00", minutes: 90 }, plannedRestHM: null, batteryPct: 50, level: "caution" });
    expect(s).toMatchObject({ rideMin: 0, restMin: 20 });
  });
});

describe("helpers", () => {
  it("spanMin wraps midnight", () => expect(spanMin("23:30", "00:15")).toBe(45));
  it("formats durations", () => {
    expect(formatDuration(45, "en")).toBe("45 min");
    expect(formatDuration(120, "en")).toBe("2 h");
    expect(formatDuration(135, "ms")).toBe("2 j 15 min");
  });
  it("explains the plan basis", () => {
    expect(basisLine("posterior_3_days", false, "en")).toBe("Learned from your own earnings · 3 days. More days, more accurate.");
    expect(basisLine("posterior_1_days", false, "en")).toContain("1 day.");
    expect(basisLine("no_earnings_max_hi", false, "ms")).toContain("Belum ada pendapatan");
    expect(basisLine("posterior_1_days", true, "en")).toContain("sample earnings");
    expect(basisLine(undefined, false, "en")).toBeNull();
  });
  it("share text never contains RM", () => {
    const txt = shareText({ lang: "en", area: "Petaling Jaya", levelWord: "Danger", hiC: 42.2, restStart: "14:00", restEnd: "14:30", url: "https://teduh-xi.vercel.app" });
    expect(txt).toBe("Heat in Petaling Jaya today: Danger, feels like 42°C.\nTEDUH suggests resting in shade 14:00–14:30.\nCheck your own rest time: https://teduh-xi.vercel.app");
    expect(txt).not.toMatch(/RM/);
    expect(shareText({ lang: "ms", area: "PJ", levelWord: null, hiC: null, restStart: null, restEnd: null, url: "u", simulated: true })).toBe("[DEMO TEDUH · bukan cuaca sebenar]\nSemak masa rehat anda sendiri: u");
    expect(whatsappUrl("a b\nc")).toBe("https://wa.me/?text=a%20b%0Ac");
  });
});
