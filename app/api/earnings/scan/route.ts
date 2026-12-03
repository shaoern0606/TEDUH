// POST /api/earnings/scan — reads an uploaded screenshot in memory with ILMU Vision. Never writes images to disk or DB.
import { verifyDevice } from "@/lib/auth";
import { scanEarnings } from "@/lib/ilmu/vision";
import { checkRateLimit, clientRateKey } from "@/lib/ratelimit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { mytClock } from "@/lib/today";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

export async function POST(req: Request) {
  const device = await verifyDevice(req);
  const tokenHash = device.kind === "device" ? device.tokenHash : undefined;
  if (!checkRateLimit(clientRateKey("scan", req, tokenHash), 10, 3600_000)) {
    return Response.json({ error: "rate_limited" }, { status: 429 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof File)) {
    return Response.json({ error: "missing_image" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return Response.json({ error: "unsupported_mime" }, { status: 415 });
  }
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "image_too_large" }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  const fallbackDate = mytClock(new Date()).date;
  const res = await scanEarnings(buf.toString("base64"), mime, fallbackDate);

  if (!res.ok) {
    const status = res.reason === "unconfigured" ? 503 : 502;
    return Response.json({ error: res.reason }, { status });
  }

  const db = getSupabaseAdmin();
  if (db && device.kind === "device") {
    await db
      .from("events")
      .insert({ user_id: device.userId, type: "scan", payload: { platform: res.data.platform, rows: res.data.rows.length } })
      .then(() => null, () => null);
  }

  return Response.json({
    ...res.data,
    model: res.model,
    latencyMs: res.latencyMs,
  });
}
