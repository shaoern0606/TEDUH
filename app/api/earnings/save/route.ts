// GET/POST /api/earnings/save — stores hourly totals only (screenshots are never saved) and returns Gamma-Poisson posterior.
import { ensureDevice, verifyDevice } from "@/lib/auth";
import { hourlyTotals, posterior, validateOrders, type HourlyRow, type OrderRow } from "@/lib/earnings";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { mytClock } from "@/lib/today";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Real-calendar, not-future date check in Malaysia time; JS Date rolls 2026-02-31 into March, so verify components. */
function isValidEarnDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > daysInMonth) return false;
  const today = mytClock(new Date()).date;
  return s <= today;
}

export async function GET(req: Request) {
  const device = await verifyDevice(req);
  const db = getSupabaseAdmin();
  if (device.kind !== "device" || !db) {
    return Response.json({ posterior: posterior([]).hours, days: 0, meanFareRM: null, configured: Boolean(db) });
  }
  const { data } = await db
    .from("earnings_hourly")
    .select("day,hour,orders,rm")
    .eq("user_id", device.userId);
  const rows: HourlyRow[] = (data ?? []).map((r) => ({ date: r.day, hour: r.hour, orders: r.orders, rm: Number(r.rm) }));
  const p = posterior(rows);
  return Response.json({ posterior: p.hours, days: p.days, meanFareRM: p.meanFareRM, configured: true });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { date?: unknown; rows?: unknown } | null;
  if (!body || !Array.isArray(body.rows)) {
    return Response.json({ error: "bad_body" }, { status: 400 });
  }
  const date = typeof body.date === "string" && isValidEarnDate(body.date) ? body.date : mytClock(new Date()).date;
  const rows: OrderRow[] = body.rows
    .filter((r): r is { time?: unknown; amountRM?: unknown } => Boolean(r && typeof r === "object"))
    .map((r) => ({ time: String(r.time ?? "").trim(), amountRM: Number(r.amountRM) }));

  const v = validateOrders(rows);
  if (rows.length === 0 || v.errors.length > 0) {
    return Response.json({ error: "invalid_rows", errors: v.errors }, { status: 400 });
  }

  const hourly = hourlyTotals(rows);
  const localHourly: HourlyRow[] = hourly.map((h) => ({ date, ...h }));
  const device = await ensureDevice(req);
  const db = getSupabaseAdmin();

  if (device.kind !== "device" || !db) {
    const p = posterior(localHourly);
    return Response.json({ saved: false, reason: "local_only", hourly: localHourly, posterior: p.hours, days: p.days, meanFareRM: p.meanFareRM });
  }

  try {
    // Full-day replace: delete this user's rows for the date first, then insert the new set.
    // A plain upsert would leave hours the user deleted in the editor alive in the database.
    // The delete+insert pair is not transactional; if the insert fails after a successful
    // delete, the day is lost server-side but the client still holds the draft (it is only
    // cleared after a 2xx) and the local fallback copy, so the user can retry.
    const del = await db.from("earnings_hourly").delete().eq("user_id", device.userId).eq("day", date);
    if (del.error) return Response.json({ error: "db_error" }, { status: 502 });
    const upserts = hourly.map((h) => ({ user_id: device.userId, day: date, hour: h.hour, orders: h.orders, rm: h.rm }));
    const { error } = await db.from("earnings_hourly").upsert(upserts, { onConflict: "user_id,day,hour" });
    if (error) return Response.json({ error: "db_error" }, { status: 502 });
    const { data } = await db.from("earnings_hourly").select("day,hour,orders,rm").eq("user_id", device.userId);
    const allRows: HourlyRow[] = (data ?? []).map((r) => ({ date: r.day, hour: r.hour, orders: r.orders, rm: Number(r.rm) }));
    const p = posterior(allRows);
    return Response.json({ saved: true, hourly: localHourly, posterior: p.hours, days: p.days, meanFareRM: p.meanFareRM });
  } catch {
    return Response.json({ error: "db_error" }, { status: 502 });
  }
}
