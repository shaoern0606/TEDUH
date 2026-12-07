import { describe, expect, it } from "vitest";
import { inWindow, shiftReminderDue, shiftReminderMessage, shouldAutoEndShift } from "./shiftGuard";

const m = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));

describe("inWindow", () => {
  it("day and night shifts", () => {
    expect(inWindow(m("12:00"), m("10:00"), m("21:00"))).toBe(true);
    expect(inWindow(m("22:00"), m("10:00"), m("21:00"))).toBe(false);
    expect(inWindow(m("01:00"), m("20:00"), m("02:00"))).toBe(true);
    expect(inWindow(m("10:00"), m("20:00"), m("02:00"))).toBe(false);
  });
});

describe("shouldAutoEndShift", () => {
  const base = { shiftStartMin: m("10:00"), shiftEndMin: m("21:00") };
  it("closes a shift left open past the end + 90 min", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "2026-12-07T02:00:00Z", now: new Date("2026-12-07T14:45:00Z"), nowMin: m("22:45") })).toBe(true);
  });
  it("keeps it open inside the grace period", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "2026-12-07T02:00:00Z", now: new Date("2026-12-07T13:45:00Z"), nowMin: m("21:45") })).toBe(false);
  });
  it("keeps it open during the shift", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "2026-12-07T02:00:00Z", now: new Date("2026-12-07T06:00:00Z"), nowMin: m("14:00") })).toBe(false);
  });
  it("respects a rider who just started outside usual hours", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "2026-12-07T15:00:00Z", now: new Date("2026-12-07T15:30:00Z"), nowMin: m("23:30") })).toBe(false);
  });
  it("always closes after 14 h", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "2026-12-06T22:00:00Z", now: new Date("2026-12-07T12:30:00Z"), nowMin: m("20:30") })).toBe(true);
  });
  it("handles night shifts across midnight", () => {
    const night = { shiftStartMin: m("20:00"), shiftEndMin: m("02:00") };
    expect(shouldAutoEndShift({ ...night, startedAt: "2026-12-07T12:00:00Z", now: new Date("2026-12-07T17:00:00Z"), nowMin: m("01:00") })).toBe(false);
    expect(shouldAutoEndShift({ ...night, startedAt: "2026-12-07T12:00:00Z", now: new Date("2026-12-07T20:00:00Z"), nowMin: m("04:00") })).toBe(true);
  });
  it("closes a shift with a broken start time", () => {
    expect(shouldAutoEndShift({ ...base, startedAt: "nope", now: new Date(), nowMin: 0 })).toBe(true);
  });
});

describe("shift reminder", () => {
  it("fires once in the 15 min after the saved start", () => {
    expect(shiftReminderDue({ nowMin: m("10:05"), shiftStartMin: m("10:00"), hasOpenShift: false, remindedToday: false })).toBe(true);
    expect(shiftReminderDue({ nowMin: m("10:20"), shiftStartMin: m("10:00"), hasOpenShift: false, remindedToday: false })).toBe(false);
    expect(shiftReminderDue({ nowMin: m("09:55"), shiftStartMin: m("10:00"), hasOpenShift: false, remindedToday: false })).toBe(false);
  });
  it("never fires twice or when a shift is open", () => {
    expect(shiftReminderDue({ nowMin: m("10:05"), shiftStartMin: m("10:00"), hasOpenShift: false, remindedToday: true })).toBe(false);
    expect(shiftReminderDue({ nowMin: m("10:05"), shiftStartMin: m("10:00"), hasOpenShift: true, remindedToday: false })).toBe(false);
  });
  it("works for a midnight start", () => {
    expect(shiftReminderDue({ nowMin: m("00:10"), shiftStartMin: m("00:00"), hasOpenShift: false, remindedToday: false })).toBe(true);
  });
  it("tells the rider they can ignore it", () => {
    const msg = shiftReminderMessage("en", "10:00");
    expect(msg.body).toContain("Off today? Just ignore this.");
    expect(msg.actions[0]).toEqual({ action: "shift", title: "Start shift" });
  });
});
