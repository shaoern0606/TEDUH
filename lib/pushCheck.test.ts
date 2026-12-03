import { describe, expect, it } from "vitest";
import { shouldSendAlert } from "./pushCheck";

describe("shouldSendAlert (idempotent cron rule)", () => {
  const now = new Date("2026-12-03T06:10:00Z");

  it("skips if an alert was sent less than 10 minutes ago", () => {
    const res = shouldSendAlert({
      prevLevel: "caution",
      nextLevel: "high",
      lastAlertAt: "2026-12-03T06:03:00Z",
      minutesUntilRest: 3,
      now,
    });
    expect(res).toEqual({ send: false, reason: "cooldown" });
  });

  it("triggers when level rises to high or very_high", () => {
    const res = shouldSendAlert({
      prevLevel: "caution",
      nextLevel: "high",
      lastAlertAt: "2026-12-03T05:45:00Z",
      minutesUntilRest: 40,
      now,
    });
    expect(res).toEqual({ send: true, reason: "level_rise", urgent: true });
  });

  it("triggers 5 min before Rehat Murah", () => {
    const res = shouldSendAlert({
      prevLevel: "caution",
      nextLevel: "caution",
      lastAlertAt: null,
      minutesUntilRest: 4,
      now,
    });
    expect(res).toEqual({ send: true, reason: "rest_soon", urgent: false });
  });
});
