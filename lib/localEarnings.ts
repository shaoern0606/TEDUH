// Device-local earnings → /api/today. When the server has no saved earnings for this rider
// (database unreachable, save failed, or the rider never synced), the plan still has to use
// what the rider entered on this phone; otherwise "Rehat Murah updated" would be untrue.
// Sent in a request header (not the URL) so hourly income never lands in access logs.
import type { HourlyRow } from "@/lib/earnings";

export const EARNINGS_HEADER = "x-teduh-earnings";
const MAX_ROWS = 300;
const MAX_DAYS = 28;
const ROW = /^(\d{4})(\d{2})(\d{2})-(\d{1,2})-(\d{1,3})-(\d{1,4}(?:\.\d{1,2})?)$/;

/** Most recent MAX_DAYS days, at most MAX_ROWS rows: "20261207-11-1-8.5_20261207-12-2-14". */
export function encodeEarnings(rows: readonly HourlyRow[]): string {
  const dates = [...new Set(rows.map((r) => r.date))].sort().slice(-MAX_DAYS);
  const keep = new Set(dates);
  return rows
    .filter((r) => keep.has(r.date) && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
    .slice(-MAX_ROWS)
    .map((r) => `${r.date.replaceAll("-", "")}-${r.hour}-${r.orders}-${Math.round(r.rm * 100) / 100}`)
    .join("_");
}

/** Strict parse; any malformed entry is dropped. Returns null when nothing valid remains. */
export function parseEarnings(raw: string | null | undefined): HourlyRow[] | null {
  if (!raw || raw.length > 12_000) return null;
  const out: HourlyRow[] = [];
  for (const part of raw.split("_").slice(0, MAX_ROWS)) {
    const m = ROW.exec(part);
    if (!m) continue;
    const [, y, mo, d, h, o, rm] = m;
    const date = `${y}-${mo}-${d}`;
    const dt = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== date) continue;
    const hour = Number(h), orders = Number(o), amount = Number(rm);
    if (hour > 23 || orders > 60 || amount > 1000) continue;
    out.push({ date, hour, orders, rm: amount });
  }
  return out.length > 0 ? out : null;
}

/** Client helper: header carrying this phone's saved earnings, or nothing. */
export function localEarningsHeaders(): Record<string, string> {
  try {
    const raw = localStorage.getItem("teduh.earnings");
    if (!raw) return {};
    const rows = JSON.parse(raw) as HourlyRow[];
    if (!Array.isArray(rows) || rows.length === 0) return {};
    const enc = encodeEarnings(rows);
    return enc ? { [EARNINGS_HEADER]: enc } : {};
  } catch {
    return {};
  }
}
