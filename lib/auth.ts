// Anonymous device token. Server-only. Spec: docs/03 §11 — 32 random bytes kept on the phone; the server stores sha256 only.
// The client sends `Authorization: Bearer <token>`, token = the 32 bytes as 64 hex chars or 43 base64url chars.
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const TOKEN_BYTES = 32;

export type DeviceContext =
  | { kind: "device"; userId: string; tokenHash: string }
  | { kind: "anonymous"; reason: "no_token" | "bad_token" | "unconfigured" | "unknown_device" | "db_error" };

/** Raw token bytes from an Authorization header; null unless it is exactly 32 bytes. */
export function parseBearer(header: string | null): Buffer | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  if (!m) return null;
  const t = m[1];
  if (/^[0-9a-f]{64}$/i.test(t)) return Buffer.from(t, "hex");
  if (/^[A-Za-z0-9_-]{43}$/.test(t)) {
    const b = Buffer.from(t, "base64url");
    return b.length === TOKEN_BYTES ? b : null;
  }
  return null;
}

export function hashToken(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Never throws. Anonymous when there is no valid token, no Supabase, or no matching user. */
export async function verifyDevice(req: Request): Promise<DeviceContext> {
  const header = req.headers.get("authorization");
  if (!header) return { kind: "anonymous", reason: "no_token" };
  const bytes = parseBearer(header);
  if (!bytes) return { kind: "anonymous", reason: "bad_token" };
  const db = getSupabaseAdmin();
  if (!db) return { kind: "anonymous", reason: "unconfigured" };
  const tokenHash = hashToken(bytes);
  try {
    const { data, error } = await db.from("users").select("id").eq("token_hash", tokenHash).maybeSingle();
    if (error) return { kind: "anonymous", reason: "db_error" };
    return data ? { kind: "device", userId: data.id as string, tokenHash } : { kind: "anonymous", reason: "unknown_device" };
  } catch {
    return { kind: "anonymous", reason: "db_error" };
  }
}

/** Auto-registers a valid unknown 32-byte device token so riders who skip /mula still persist data. */
export async function ensureDevice(req: Request): Promise<DeviceContext> {
  const ctx = await verifyDevice(req);
  if (ctx.kind === "device" || ctx.reason !== "unknown_device") return ctx;
  const bytes = parseBearer(req.headers.get("authorization"));
  const db = getSupabaseAdmin();
  if (!bytes || !db) return ctx;
  const tokenHash = hashToken(bytes);
  try {
    const { data, error } = await db
      .from("users")
      .upsert({ token_hash: tokenHash }, { onConflict: "token_hash" })
      .select("id")
      .single();
    if (error || !data) return { kind: "anonymous", reason: "db_error" };
    return { kind: "device", userId: data.id as string, tokenHash };
  } catch {
    return { kind: "anonymous", reason: "db_error" };
  }
}
