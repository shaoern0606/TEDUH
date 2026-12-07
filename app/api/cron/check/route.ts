// POST /api/cron/check — idempotent 15-min heat/rest push check. Protected by Bearer CRON_SECRET.
import { sendNotification, setVapidDetails } from "web-push";
import type { HourlyRow } from "@/lib/earnings";
import { buildPushMessage, shouldSendAlert } from "@/lib/pushCheck";
import { LEVEL_LABEL, type Level } from "@/lib/risk";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { buildToday, DEFAULT_LOCATION, mytClock } from "@/lib/today";
import { loadSpots } from "@/lib/spots";
import { getWeather } from "@/lib/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function authOk(req: Request): boolean | "unconfigured" {
  const secret = process.env.CRON_SECRET;
  if (!secret) return "unconfigured";
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function POST(req: Request) {
  const auth = authOk(req);
  if (auth === "unconfigured") return Response.json({ error: "cron_unconfigured" }, { status: 503 });
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });

  const db = getSupabaseAdmin();
  const vapidPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPriv = process.env.VAPID_PRIVATE_KEY;
  if (!db || !vapidPub || !vapidPriv) {
    return Response.json({ ok: true, checked: 0, sent: 0, reason: "unconfigured" });
  }

  setVapidDetails(process.env.VAPID_EMAIL || "mailto:admin@teduh.app", vapidPub, vapidPriv);

  const now = new Date();
  const { data: shifts } = await db
    .from("shifts")
    .select("id,user_id,last_level,last_alert_at,planned_rest_start")
    .is("ended_at", null);

  if (!shifts || shifts.length === 0) {
    return Response.json({ ok: true, checked: 0, sent: 0 });
  }

  let sent = 0;
  const spots = loadSpots();

  for (const s of shifts) {
    const { data: user } = await db
      .from("users")
      .select("language,experience_band,grid,shift_start,shift_end,rest_min")
      .eq("id", s.user_id)
      .maybeSingle();
    if (!user) continue;

    const { data: subs } = await db.from("push_subscriptions").select("endpoint,keys").eq("user_id", s.user_id);
    if (!subs || subs.length === 0) continue;

    let lat: number = DEFAULT_LOCATION.lat;
    let lon: number = DEFAULT_LOCATION.lon;
    if (typeof user.grid === "string") {
      const m = user.grid.match(/^(-?\d+(?:\.\d+)?)_(-?\d+(?:\.\d+)?)$/);
      if (m) {
        lat = Number(m[1]);
        lon = Number(m[2]);
      }
    }

    const weather = await getWeather(lat, lon, now);
    const { data: earnRows } = await db.from("earnings_hourly").select("day,hour,orders,rm").eq("user_id", s.user_id);
    const earnings: HourlyRow[] | null = earnRows?.length
      ? earnRows.map((r) => ({ date: r.day, hour: r.hour, orders: r.orders, rm: Number(r.rm) }))
      : null;

    const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
    const lang = user.language === "en" ? "en" : "ms";
    const today = await buildToday(
      {
        lat,
        lon,
        locationSource: user.grid ? "gps" : "default",
        shiftStartMin: toMin(String(user.shift_start ?? "10:00")),
        shiftEndMin: toMin(String(user.shift_end ?? "21:00")),
        restMin: (user.rest_min === 15 || user.rest_min === 20 ? user.rest_min : 30) as 15 | 20 | 30,
        newWorker: user.experience_band === "new",
        simulate: false,
        scenario: null,
        lang,
      },
      { now, weather, earnings, spots },
    );

    const decision = shouldSendAlert({
      prevLevel: (s.last_level as Level | null) ?? null,
      nextLevel: today.risk.level,
      lastAlertAt: s.last_alert_at ?? null,
      minutesUntilRest: today.plan?.minutesUntil ?? null,
      now,
      restStart: today.plan?.restStart ?? null,
      // Postgres `time` comes back as "HH:MM:SS"; the plan uses "HH:MM".
      lastAlertRestStart: typeof s.planned_rest_start === "string" ? s.planned_rest_start.slice(0, 5) : null,
    });

    if (!decision.send) continue;

    const lvlWord = today.risk.level ? LEVEL_LABEL[today.risk.level][lang] : "TEDUH";
    const msg = buildPushMessage({
      lang,
      reason: decision.reason,
      levelWord: lvlWord,
      alertLine: today.alertLine.text,
      restStart: today.plan?.restStart ?? null,
      minutesUntil: today.plan?.minutesUntil ?? null,
      lossRM: today.plan?.expectedLossRM ?? null,
      spotName: today.spot?.name ?? null,
      spotDistanceM: today.spot?.distanceM ?? null,
    });

    const payload = JSON.stringify({ ...msg, urgency: decision.urgent ? "high" : "normal" });

    let delivered = false;
    for (const sub of subs) {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string } },
          payload,
          { urgency: decision.urgent ? "high" : "normal" },
        );
        delivered = true;
      } catch { /* stale endpoint ignored */ }
    }

    if (delivered) {
      sent++;
      await db
        .from("shifts")
        .update({ last_level: today.risk.level, last_alert_at: now.toISOString(), planned_rest_start: today.plan?.restStart ?? null, planned_rest_end: today.plan?.restEnd ?? null })
        .eq("id", s.id);
      await db.from("events").insert({
        user_id: s.user_id,
        shift_id: s.id,
        type: "alert",
        level: today.risk.level,
        hi_c: today.risk.hiC,
        payload: { reason: decision.reason, myt: mytClock(now) },
      });
    }
  }

  return Response.json({ ok: true, checked: shifts.length, sent });
}
