// Client-side anonymous device token: 32 random bytes as 64 hex chars in localStorage "teduh.token".
export const TOKEN_KEY = "teduh.token";
const HEX64 = /^[0-9a-f]{64}$/;

export function newToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Null when storage is blocked: callers then send no Authorization header and stay anonymous. */
export function getOrCreateToken(): string | null {
  try {
    const t = window.localStorage.getItem(TOKEN_KEY);
    if (t && HEX64.test(t)) return t;
    const n = newToken();
    window.localStorage.setItem(TOKEN_KEY, n);
    return n;
  } catch {
    return null;
  }
}

export function authHeaders(): Record<string, string> {
  const t = getOrCreateToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}
