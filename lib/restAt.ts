// Rest timestamp with date: "YYYY-MM-DD|HH:MM". A bare time would leak yesterday's rest into
// today's battery display. Stale entries (saved date != today, MYT) are dropped by readers.
const REST_KEY = "teduh.restAt";

export function writeRestAtNow(): void {
  try {
    const t = new Date(Date.now() + 8 * 3600_000);
    const date = t.toISOString().slice(0, 10);
    const hm = `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
    localStorage.setItem(REST_KEY, `${date}|${hm}`);
  } catch { /* ignore */ }
}

/** Today's rest time "HH:MM", or null when absent or saved on a previous day. */
export function readRestAtToday(): string | null {
  try {
    const raw = localStorage.getItem(REST_KEY);
    if (!raw || !raw.includes("|")) return null; // legacy bare time: treat as expired
    const [date, hm] = raw.split("|");
    const t = new Date(Date.now() + 8 * 3600_000);
    return date === t.toISOString().slice(0, 10) ? hm : null;
  } catch {
    return null;
  }
}

export function clearRestAt(): void {
  try { localStorage.removeItem(REST_KEY); } catch { /* ignore */ }
}

/** MYT "HH:MM" right now — the server treats shift minutes as MYT, so store MYT too. */
export function mytNowHM(): string {
  const t = new Date(Date.now() + 8 * 3600_000);
  return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}
