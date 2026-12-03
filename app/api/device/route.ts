// POST /api/device — registers the phone's anonymous token. Stores sha256(token) and the language only.
import { hashToken, parseBearer } from "@/lib/auth";
import { parseDeviceBody } from "@/lib/device";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const bytes = parseBearer(req.headers.get("authorization"));
  if (!bytes) return Response.json({ error: "bad_token" }, { status: 400 });
  const body = parseDeviceBody(await req.json().catch(() => null));
  if (!body) return Response.json({ error: "bad_body" }, { status: 400 });
  const db = getSupabaseAdmin();
  if (!db) return Response.json({ registered: false, reason: "unconfigured" });
  try {
    const { error } = await db
      .from("users")
      .upsert({ token_hash: hashToken(bytes), language: body.lang }, { onConflict: "token_hash" })
      .abortSignal(AbortSignal.timeout(5000));
    if (error) return Response.json({ registered: false, reason: "db_error" }, { status: 502 });
    return Response.json({ registered: true });
  } catch {
    return Response.json({ registered: false, reason: "db_error" }, { status: 502 });
  }
}
