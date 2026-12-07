// POST /api/cron/check — idempotent 15-min heat/rest push check. Protected by Bearer CRON_SECRET.
// Order per run: close forgotten shifts → alert open shifts (capped, no nudges after a rest) →
// one start-of-shift reminder for riders with notifications on and no open shift.
import { sendNotification, setVapidDetails } from "web-push";
import type { HourlyRow } from "@/lib/earnings";
import { buildPushMessage, shouldSendAlert } from "@/lib/pushCheck";
import { shiftReminderDue, shiftReminderMessage, shouldAutoEndShift } from "@/lib/shiftGuard";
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

// Vercel Cron triggers with GET; the GitHub Actions workflow uses POST. Accept both —
// both are authenticated the same way, so accepting GET doesn't weaken the endpoint.
export async function GET(req: Request) {
  return POST(req);
}

export async function POST(req: Request) {
  const auth = authOk(req);
  if (auth === "unconfigured") return Response.json({ error: "cron_unconfigured" }, { status: 503 });
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });

  const db = getSupabaseAdmin();
  // Privacy promise on /privasi: event logs expire after 30 days. Enforced here, every run (cheap, indexed on at).
  if (db) {
    await db.from("events").delete().lt("at", new Date(Date.now() - 30 * 86_400_000).toISOString()).then(() => undefined, () => undefined);
  }
  const vapidPub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPriv = process.env.VAPID_PRIVATE_KEY;
  if (!db || !vapidPub || !vapidPriv) {
    return Response.json({ ok: true, checked: 0, sent: 0, reason: "unconfigured" });
  }

  setVapidDetails(process.env.VAPID_EMAIL || "mailto:admin@teduh.app", vapidPub, vapidPriv);

  const now = new Date();
  const clock = mytClock(now);
  const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  const { data: shiftRows } = await db
    .from("shifts")
    .select("id,user_id,started_at,last_level,last_alert_at,planned_rest_start")
    .is("ended_at", null);
  const shifts = shiftRows ?? [];

  // 404/410 = the browser dropped this subscription for good (app uninstalled, permission revoked).
  const dropIfGone = async (err: unknown, endpoint: string) => {
    const code = (err as { statusCode?: number } | null)?.statusCode;
    if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
  };

  let sent = 0;
  let autoEnded = 0;
  const spots = loadSpots();
  const openUsers = new Set<string>();

  for (const s of shifts) {
    const { data: user } = await db
      .from("users")
      .select("language,experience_band,grid,shift_start,shift_end,rest_min")
      .eq("id", s.user_id)
      .maybeSingle();
    if (!user) continue;

    // A forgotten "End shift" must not mean heat alerts at midnight.
    if (shouldAutoEndShift({
      startedAt: String(s.started_at),
      now,
      nowMin: clock.min,
      shiftStartMin: toMin(String(user.shift_start ?? "10:00")),
      shiftEndMin: toMin(String(user.shift_end ?? "21:00")),
    })) {
      await db.from("shifts").update({ ended_at: now.toISOString() }).eq("id", s.id);
      autoEnded++;
      continue;
    }
    openUsers.add(String(s.user_id));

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

    // Rider-friendliness inputs: how many alerts this shift already, and whether they already rested.
    const [{ count: alertCount }, { count: restCount }] = await Promise.all([
      db.from("events").select("id", { count: "exact", head: true }).eq("shift_id", s.id).eq("type", "alert"),
      db.from("events").select("id", { count: "exact", head: true }).eq("user_id", s.user_id).eq("type", "rest").gte("at", String(s.started_at)),
    ]);

    const decision = shouldSendAlert({
      prevLevel: (s.last_level as Level | null) ?? null,
      nextLevel: today.risk.level,
      lastAlertAt: s.last_alert_at ?? null,
      minutesUntilRest: today.plan?.minutesUntil ?? null,
      now,
      restStart: today.plan?.restStart ?? null,
      // Postgres `time` comes back as "HH:MM:SS"; the plan uses "HH:MM".
      lastAlertRestStart: typeof s.planned_rest_start === "string" ? s.planned_rest_start.slice(0, 5) : null,
      alertsThisShift: alertCount ?? 0,
      restedThisShift: (restCount ?? 0) > 0,
      nowMin: clock.min,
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
      } catch (err) {
        await dropIfGone(err, sub.endpoint);
      }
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

  // One gentle start-of-shift nudge per day, only for riders who turned notifications on.
  // Forgetting "Start shift" is the main reason a rider would get no alerts at all.
  let reminded = 0;
  const { data: allSubs } = await db.from("push_subscriptions").select("user_id,endpoint,keys");
  const subsByUser = new Map<string, { endpoint: string; keys: unknown }[]>();
  for (const sub of allSubs ?? []) {
    const id = String(sub.user_id);
    if (openUsers.has(id)) continue;
    subsByUser.set(id, [...(subsByUser.get(id) ?? []), { endpoint: sub.endpoint, keys: sub.keys }]);
  }
  if (subsByUser.size > 0) {
    const { data: users } = await db.from("users").select("id,language,shift_start").in("id", [...subsByUser.keys()]);
    const midnightUtc = new Date(Date.parse(`${clock.date}T00:00:00+08:00`)).toISOString();
    for (const u of users ?? []) {
      const startHM = String(u.shift_start ?? "10:00").slice(0, 5);
      if (!shiftReminderDue({ nowMin: clock.min, shiftStartMin: toMin(startHM), hasOpenShift: false, remindedToday: false })) continue;
      const { count: already } = await db
        .from("events").select("id", { count: "exact", head: true })
        .eq("user_id", u.id).eq("type", "alert").gte("at", midnightUtc)
        .contains("payload", { reason: "shift_reminder" });
      if ((already ?? 0) > 0) continue;
      const msg = shiftReminderMessage(u.language === "en" ? "en" : "ms", startHM);
      let delivered = false;
      for (const sub of subsByUser.get(String(u.id)) ?? []) {
        try {
          await sendNotification({ endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string } }, JSON.stringify({ ...msg, urgency: "normal" }), { urgency: "normal" });
          delivered = true;
        } catch (err) {
          await dropIfGone(err, sub.endpoint);
        }
      }
      if (delivered) {
        reminded++;
        await db.from("events").insert({ user_id: u.id, type: "alert", payload: { reason: "shift_reminder", myt: clock } });
      }
    }
  }

  return Response.json({ ok: true, checked: shifts.length, sent, autoEnded, reminded });
}
