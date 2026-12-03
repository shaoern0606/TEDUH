// POST /api/push/subscribe — saves Web Push subscription for an anonymous device token.
import { ensureDevice } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    subscription?: { endpoint?: unknown; keys?: Record<string, unknown> };
  } | null;
  const sub = body?.subscription;
  if (!sub || typeof sub.endpoint !== "string" || !sub.keys || typeof sub.keys !== "object") {
    return Response.json({ error: "bad_subscription" }, { status: 400 });
  }

  const device = await ensureDevice(req);
  const db = getSupabaseAdmin();
  if (device.kind !== "device" || !db) {
    return Response.json({ subscribed: false, reason: device.kind === "device" ? "unconfigured" : device.reason });
  }

  try {
    const { error } = await db
      .from("push_subscriptions")
      .upsert({ user_id: device.userId, endpoint: sub.endpoint, keys: sub.keys }, { onConflict: "endpoint" });
    if (error) return Response.json({ subscribed: false, reason: "db_error" }, { status: 502 });
    return Response.json({ subscribed: true });
  } catch {
    return Response.json({ subscribed: false, reason: "db_error" }, { status: 502 });
  }
}
