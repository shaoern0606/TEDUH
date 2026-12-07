// Pure shift rules for the cron: close forgotten shifts, and decide the once-a-day start reminder.
// A rider who forgets "End shift" must not get heat alerts at midnight; a rider who forgets
// "Start shift" gets one gentle nudge at their saved start time, never more.

const DAY = 1440;
/** No delivery shift lasts longer than this; an open shift past it was forgotten. */
export const MAX_SHIFT_MS = 14 * 3600_000;
/** Grace after the saved shift end before an open shift is closed automatically. */
export const END_GRACE_MIN = 90;
/** The start reminder is sent in this window after the saved shift start (one cron interval). */
export const REMINDER_WINDOW_MIN = 15;

/** True when nowMin is inside [startMin, endMin), wrapping past midnight for night shifts. */
export function inWindow(nowMin: number, startMin: number, endMin: number): boolean {
  if (startMin === endMin) return true;
  return startMin < endMin ? nowMin >= startMin && nowMin < endMin : nowMin >= startMin || nowMin < endMin;
}

/** Minutes after endMin (0 when not past it), wrapping midnight. */
function minutesPast(nowMin: number, endMin: number): number {
  return (((nowMin - endMin) % DAY) + DAY) % DAY;
}

export function shouldAutoEndShift(input: {
  startedAt: string;
  now: Date;
  nowMin: number;
  shiftStartMin: number;
  shiftEndMin: number;
}): boolean {
  const started = Date.parse(input.startedAt);
  if (!Number.isFinite(started)) return true;
  const age = input.now.getTime() - started;
  if (age >= MAX_SHIFT_MS) return true;
  if (age < 60 * 60_000) return false; // a rider riding outside their usual hours just started: respect it
  if (inWindow(input.nowMin, input.shiftStartMin, input.shiftEndMin)) return false;
  return minutesPast(input.nowMin, input.shiftEndMin) >= END_GRACE_MIN;
}

export function shiftReminderDue(input: {
  nowMin: number;
  shiftStartMin: number;
  hasOpenShift: boolean;
  remindedToday: boolean;
}): boolean {
  if (input.hasOpenShift || input.remindedToday) return false;
  return minutesPast(input.nowMin, input.shiftStartMin) < REMINDER_WINDOW_MIN;
}

export function shiftReminderMessage(lang: "ms" | "en", shiftStart: string): {
  title: string;
  body: string;
  url: string;
  actions: { action: "shift"; title: string }[];
} {
  const en = lang === "en";
  return {
    title: "TEDUH",
    body: en
      ? `Starting work (${shiftStart})? Tap to start your shift and TEDUH will time your rest. Off today? Just ignore this.`
      : `Mula kerja (${shiftStart})? Tekan untuk mula syif dan TEDUH akan atur masa rehat. Cuti hari ini? Abaikan sahaja.`,
    url: "/",
    actions: [{ action: "shift", title: en ? "Start shift" : "Mula syif" }],
  };
}
