// Voice TTS speed parsing shared by the /api/voice/ask route and its tests.
export const SPEED_MIN = 0.8;
export const SPEED_MAX = 1.2;
export const SPEED_DEFAULT = 1.0;

/**
 * One speed parser for both JSON and multipart bodies, run before any model call.
 * Multipart values arrive as strings ("1.1", "abc", ""); JSON values as any type.
 * Malformed / non-finite values use the safe default rather than failing the request:
 * a bad speed should not cost the rider their whole voice reply.
 */
export function parseSpeed(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return SPEED_DEFAULT;
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, n));
}
