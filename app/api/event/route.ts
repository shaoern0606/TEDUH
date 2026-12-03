// POST /api/event — logs safe rider events (app_open, rest, water, unwell_opened, shift_start, shift_end).
// Never stores health answers or images. Unconfigured-safe when Supabase is missing.
import { ensureDevice } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set([
  "app_open",
  "alert",
  "rest",
  "water",
  "voice_turn",
  "scan",
  "unwell_opened",
  "level_change",
  "plan_shown",
  "plan_followed",
  "shift_start",
  "shift_end",
]);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    type?: unknown;
    level?: unknown;
    hiC?: unknown;
    payload?: unknown;
  } | null;
  if (!body || typeof body.type !== "string" || !ALLOWED_EVENTS.has(body.type)) {
    return Response.json({ error: "bad_event" }, { status: 400 });
  }

  const device = await ensureDevice(req);
  const db = getSupabaseAdmin();
  if (device.kind !== "device" || !db) {
    return Response.json({ logged: false, reason: device.kind === "device" ? "unconfigured" : device.reason });
  }

  try {
    if (body.type === "shift_start") {
      await db.from("shifts").insert({
        user_id: device.userId,
        started_at: new Date().toISOString(),
        last_level: typeof body.level === "string" ? body.level : null,
      });
      return Response.json({ logged: true });
    }
    if (body.type === "shift_end") {
      const { data: openShift } = await db
        .from("shifts")
        .select("id")
        .eq("user_id", device.userId)
        .is("ended_at", null)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (openShift) {
        await db.from("shifts").update({ ended_at: new Date().toISOString() }).eq("id", openShift.id);
      }
      return Response.json({ logged: true });
    }

    const safePayload =
      body.type === "unwell_opened"
        ? null
        : body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
          ? body.payload
          : null;

    const { error } = await db.from("events").insert({
      user_id: device.userId,
      type: body.type,
      level: typeof body.level === "string" ? body.level : null,
      hi_c: typeof body.hiC === "number" && Number.isFinite(body.hiC) ? body.hiC : null,
      payload: safePayload,
    });
    if (error) return Response.json({ logged: false, reason: "db_error" }, { status: 502 });
    return Response.json({ logged: true });
  } catch {
    return Response.json({ logged: false, reason: "db_error" }, { status: 502 });
  }
}
