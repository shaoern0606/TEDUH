// POST /api/user (save profile) & DELETE /api/user ("Padam data saya" cascades all rows).
import { hashToken, parseBearer, verifyDevice } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { parseUserPatch, toDbUser } from "@/lib/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const bytes = parseBearer(req.headers.get("authorization"));
  if (!bytes) return Response.json({ error: "bad_token" }, { status: 400 });
  const patch = parseUserPatch(await req.json().catch(() => null));
  if (!patch) return Response.json({ error: "bad_body" }, { status: 400 });

  const db = getSupabaseAdmin();
  if (!db) return Response.json({ saved: false, reason: "unconfigured" });
  try {
    const { error } = await db
      .from("users")
      .upsert(toDbUser(hashToken(bytes), patch), { onConflict: "token_hash" })
      .abortSignal(AbortSignal.timeout(5000));
    if (error) return Response.json({ saved: false, reason: "db_error" }, { status: 502 });
    return Response.json({ saved: true });
  } catch {
    return Response.json({ saved: false, reason: "db_error" }, { status: 502 });
  }
}

export async function DELETE(req: Request) {
  const device = await verifyDevice(req);
  if (device.kind === "anonymous") {
    if (device.reason === "no_token" || device.reason === "bad_token") {
      return Response.json({ error: device.reason }, { status: 400 });
    }
    return Response.json({ deleted: true, reason: device.reason });
  }
  const db = getSupabaseAdmin();
  if (!db) return Response.json({ deleted: true, reason: "unconfigured" });
  try {
    const { error } = await db
      .from("users")
      .delete()
      .eq("id", device.userId)
      .abortSignal(AbortSignal.timeout(5000));
    if (error) return Response.json({ deleted: false, reason: "db_error" }, { status: 502 });
    return Response.json({ deleted: true });
  } catch {
    return Response.json({ deleted: false, reason: "db_error" }, { status: 502 });
  }
}
