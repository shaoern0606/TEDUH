// Rest session with date: "YYYY-MM-DD|HH:MM-HH:MM" (start-end). A bare start time means a
// rest is in progress. Stale entries (saved date != today, MYT) are dropped by readers.
const REST_KEY = "teduh.restAt";
const MIN_REST_MIN = 1; // below this the tap was accidental
const MAX_REST_MIN = 120; // forgot-to-stop cap: a rest longer than 2 h cannot credit more

export type RestSession = {
  date: string;
  startHM: string;
  endHM: string | null; // null = in progress
};

function mytDateHM(): { date: string; hm: string } {
  const t = new Date(Date.now() + 8 * 3600_000);
  return {
    date: t.toISOString().slice(0, 10),
    hm: `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`,
  };
}

function hmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

/** Starts a rest session (or re-starts after an end). */
export function startRest(): void {
  try {
    const { date, hm } = mytDateHM();
    localStorage.setItem(REST_KEY, `${date}|${hm}-`);
  } catch { /* ignore */ }
}

/**
 * Ends the active rest session. Returns the actual credited minutes (1-120), or null when no
 * session was active or the tap was accidental (< 1 min). Cap 2 h guards forgot-to-stop.
 */
export function endRest(): number | null {
  const s = readRestSession();
  if (!s || s.endHM !== null) return null;
  const { hm } = mytDateHM();
  try {
    localStorage.setItem(REST_KEY, `${s.date}|${s.startHM}-${hm}`);
  } catch { /* ignore */ }
  let mins = hmToMin(hm) - hmToMin(s.startHM);
  if (mins < 0) mins += 24 * 60; // crossed midnight
  if (mins < MIN_REST_MIN) {
    clearRestAt();
    return null;
  }
  return Math.min(mins, MAX_REST_MIN);
}

/** Today's rest session, or null when absent/finished-and-archived/previous-day. */
export function readRestSession(): RestSession | null {
  try {
    const raw = localStorage.getItem(REST_KEY);
    if (!raw) return null;
    const [date, span] = raw.split("|");
    if (!date || !span) return null;
    const today = mytDateHM().date;
    if (date !== today) return null;
    const [startHM, endHM] = span.split("-");
    if (!/^\d{2}:\d{2}$/.test(startHM)) return null;
    const end = endHM && /^\d{2}:\d{2}$/.test(endHM) ? endHM : null;
    return { date, startHM, endHM: end };
  } catch {
    return null;
  }
}

/** Today's COMPLETED rest (start + end), for the battery replay: "HH:MM" start + minutes, or null. */
export function readRestAtToday(): { startHM: string; minutes: number } | null {
  const s = readRestSession();
  if (!s || s.endHM === null) return null;
  let mins = hmToMin(s.endHM) - hmToMin(s.startHM);
  if (mins < 0) mins += 24 * 60;
  return { startHM: s.startHM, minutes: Math.min(Math.max(mins, 0), MAX_REST_MIN) };
}

/** Rest currently in progress: minutes since start, else null. */
export function restInProgressMin(): number | null {
  const s = readRestSession();
  if (!s || s.endHM !== null) return null;
  const mins = hmToMin(mytDateHM().hm) - hmToMin(s.startHM);
  return mins >= 0 ? Math.min(mins, MAX_REST_MIN) : mins + 24 * 60;
}

export function clearRestAt(): void {
  try { localStorage.removeItem(REST_KEY); } catch { /* ignore */ }
}

/** MYT "HH:MM" right now — the server treats shift minutes as MYT, so store MYT too. */
export function mytNowHM(): string {
  return mytDateHM().hm;
}
