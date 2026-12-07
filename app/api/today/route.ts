import { getToday, parseTodayQuery } from "@/lib/today";
import { verifyDevice } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { HourlyRow } from "@/lib/earnings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Earnings history for a registered device; null (plan falls back to max-HI slot) otherwise.
async function loadEarnings(req: Request): Promise<HourlyRow[] | null> {
  const device = await verifyDevice(req);
  const db = getSupabaseAdmin();
  if (device.kind !== "device" || !db) return null;
  const { data, error } = await db
    .from("earnings_hourly")
    .select("day,hour,orders,rm")
    .eq("user_id", device.userId);
  if (error || !data || data.length === 0) return null;
  return data.map((r) => ({ date: r.day, hour: r.hour, orders: r.orders, rm: Number(r.rm) })) as HourlyRow[];
}

import { EARNINGS_HEADER, parseEarnings } from "@/lib/localEarnings";

export async function GET(req: Request) {
  const parsed = parseTodayQuery(new URL(req.url).searchParams);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  // Simulation is public fixture data: don't query a rider's saved earnings in judge demo mode.
  // Server copy first; otherwise the earnings saved on the rider's phone (sent as a header).
  const earnings = parsed.q.simulate
    ? null
    : ((await loadEarnings(req).catch(() => null)) ?? parseEarnings(req.headers.get(EARNINGS_HEADER)));
  const payload = await getToday(parsed.q, earnings);
  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
}
