import { ilmuStatus } from "@/lib/ilmu/client";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = getSupabaseAdmin();
  let dbStatus: "ok" | "error" | "unconfigured" = "unconfigured";
  if (db) {
    try {
      const { error } = await db.from("spots").select("*", { head: true }).limit(1).abortSignal(AbortSignal.timeout(3000));
      dbStatus = error ? "error" : "ok";
    } catch {
      dbStatus = "error";
    }
  }
  return Response.json({ ok: true, db: dbStatus, ilmu: ilmuStatus(), time: new Date().toISOString() });
}
