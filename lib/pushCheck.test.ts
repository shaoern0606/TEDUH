import { describe, expect, it } from "vitest";
import { buildPushMessage, shouldSendAlert } from "./pushCheck";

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

describe("rest-soon window and dedupe", () => {
  const now = new Date("2026-12-03T06:10:00Z");

  it("still fires when the 15-min cron lands 12 min before the rest", () => {
    const res = shouldSendAlert({ prevLevel: "caution", nextLevel: "caution", lastAlertAt: null, minutesUntilRest: 12, now, restStart: "14:20" });
    expect(res).toEqual({ send: true, reason: "rest_soon", urgent: false });
  });

  it("does not fire more than 15 min ahead", () => {
    const res = shouldSendAlert({ prevLevel: "caution", nextLevel: "caution", lastAlertAt: null, minutesUntilRest: 16, now });
    expect(res).toEqual({ send: false, reason: "no_trigger" });
  });

  it("does not alert twice for the same planned rest", () => {
    const res = shouldSendAlert({
      prevLevel: "high", nextLevel: "high", lastAlertAt: "2026-12-03T05:55:00Z", minutesUntilRest: 2, now,
      restStart: "14:15", lastAlertRestStart: "14:15",
    });
    expect(res).toEqual({ send: false, reason: "already_alerted_for_rest" });
  });

  it("alerts again when the plan moved to a new rest time", () => {
    const res = shouldSendAlert({
      prevLevel: "high", nextLevel: "high", lastAlertAt: "2026-12-03T05:55:00Z", minutesUntilRest: 2, now,
      restStart: "14:15", lastAlertRestStart: "13:30",
    });
    expect(res).toEqual({ send: true, reason: "rest_soon", urgent: true });
  });
});

describe("buildPushMessage", () => {
  const base = {
    lang: "en" as const, reason: "rest_soon" as const, levelWord: "High risk", alertLine: "HIGH RISK. Rest at 14:00.",
    restStart: "14:00", minutesUntil: 10, lossRM: 5.04, spotName: "Petronas SS2", spotDistanceM: 412,
  };

  it("puts time, cost and shade on the lock screen", () => {
    const m = buildPushMessage(base);
    expect(m.title).toBe("TEDUH · High risk");
    expect(m.body).toBe("Rest at 14:00 (in 10 min) · costs ~RM5.04 · Shade: Petronas SS2 (410 m)");
    expect(m.actions.map((a) => a.action)).toEqual(["rest", "shade"]);
  });

  it("says rest now at the start minute and writes BM", () => {
    const m = buildPushMessage({ ...base, lang: "ms", minutesUntil: 0 });
    expect(m.body).toBe("Rehat sekarang (14:00) · rugi ~RM5.04 · Teduh: Petronas SS2 (410 m)");
    expect(m.actions[0].title).toBe("Mula rehat");
  });

  it("keeps the alert line first for a level rise, then cost and shade", () => {
    const m = buildPushMessage({ ...base, reason: "level_rise" });
    expect(m.body).toBe("HIGH RISK. Rest at 14:00.\nRest costs ~RM5.04 · Shade: Petronas SS2 (410 m)");
  });

  it("omits facts it does not have", () => {
    const m = buildPushMessage({ ...base, reason: "level_rise", lossRM: null, spotName: null, spotDistanceM: null });
    expect(m.body).toBe("HIGH RISK. Rest at 14:00.");
  });

  it("falls back to the alert line when there is no plan", () => {
    const m = buildPushMessage({ ...base, restStart: null, spotName: null });
    expect(m.body).toBe("HIGH RISK. Rest at 14:00.");
  });
});

describe("not troublesome: cap, rested, plan changed", () => {
  const now = new Date("2026-12-03T06:10:00Z"); // 14:10 MYT
  const nowMin = 14 * 60 + 10;

  it("stops rest nudges after the shift cap", () => {
    expect(shouldSendAlert({ prevLevel: "caution", nextLevel: "caution", lastAlertAt: null, minutesUntilRest: 5, now, alertsThisShift: 6 }))
      .toEqual({ send: false, reason: "shift_alert_cap" });
  });

  it("lets Extreme Danger through the cap, but not plain Danger", () => {
    expect(shouldSendAlert({ prevLevel: "high", nextLevel: "very_high", lastAlertAt: null, minutesUntilRest: null, now, alertsThisShift: 9 }))
      .toEqual({ send: true, reason: "level_rise", urgent: true });
    expect(shouldSendAlert({ prevLevel: "caution", nextLevel: "high", lastAlertAt: null, minutesUntilRest: null, now, alertsThisShift: 9 }))
      .toEqual({ send: false, reason: "shift_alert_cap" });
  });

  it("does not ask a rider who already rested to rest again", () => {
    expect(shouldSendAlert({ prevLevel: "high", nextLevel: "high", lastAlertAt: null, minutesUntilRest: 5, now, restedThisShift: true }))
      .toEqual({ send: false, reason: "already_rested" });
  });

  it("still warns a rested rider when heat rises", () => {
    expect(shouldSendAlert({ prevLevel: "caution", nextLevel: "high", lastAlertAt: null, minutesUntilRest: 5, now, restedThisShift: true }))
      .toEqual({ send: true, reason: "level_rise", urgent: true });
  });

  it("announces a rest that the forecast moved by 30+ min", () => {
    expect(shouldSendAlert({ prevLevel: "high", nextLevel: "high", lastAlertAt: "2026-12-03T05:00:00Z", minutesUntilRest: 80, now, nowMin, restStart: "15:30", lastAlertRestStart: "14:45" }))
      .toEqual({ send: true, reason: "plan_changed", urgent: false });
  });

  it("ignores small moves and slots that already passed", () => {
    expect(shouldSendAlert({ prevLevel: "high", nextLevel: "high", lastAlertAt: "2026-12-03T05:00:00Z", minutesUntilRest: 50, now, nowMin, restStart: "15:00", lastAlertRestStart: "14:45" }).send).toBe(false);
    expect(shouldSendAlert({ prevLevel: "high", nextLevel: "high", lastAlertAt: "2026-12-03T05:00:00Z", minutesUntilRest: 80, now, nowMin, restStart: "15:30", lastAlertRestStart: "13:30" }).send).toBe(false);
  });

  it("writes the plan-changed message", () => {
    const msg = buildPushMessage({ lang: "en", reason: "plan_changed", levelWord: "Danger", alertLine: "x", restStart: "15:30", minutesUntil: 80, lossRM: 3.2, spotName: null, spotDistanceM: null });
    expect(msg.body).toBe("Forecast changed: best rest is now 15:30 · costs ~RM3.20");
  });
});
