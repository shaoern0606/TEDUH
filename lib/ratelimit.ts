// Sliding-window in-memory rate limiter (server-side). Spec: docs/03 §11 (30 voice/h, 10 scans/h).
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, limit: number, windowMs: number, now: number = Date.now()): boolean {
  const cutoff = now - windowMs;
  const arr = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  return true;
}

export function clientRateKey(prefix: string, req: Request, tokenHash?: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${prefix}:${tokenHash ?? ip}`;
}
