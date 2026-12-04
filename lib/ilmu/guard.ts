// Hallucination guard for every ILMU-phrased line. Spec: docs/03 §8 (guard.ts); CLAUDE.md product rules 1–3.

export type GuardResult = { ok: true } | { ok: false; reason: string; fallback?: string };

const BANNED: RegExp[] = [
  /selamat untuk (bekerja|kerja|menunggang)/i,
  /safe to (work|ride)/i,
  /tiada risiko/i,
  /no risk/i,
  /\bbagus\b/i,
  /\bsafe\b/i,
  // "selamat" as a verdict; greetings ("Selamat pagi") are fine.
  /\bselamat\b(?!\s+(pagi|tengah\s*hari|petang|malam|datang|jalan|sejahtera)\b)/i,
];

/** Numbers allowed without appearing in the facts: the emergency line only. */
const ALLOWED = new Set([999]);
const NUM = /\d+(?:\.\d+)?/g;
const TOLERANCE = 0.5;

/** Numbers in fact values (keys are ignored); strings such as "14:15" contribute 14 and 15. */
function factNumbers(x: unknown, out: number[] = []): number[] {
  if (typeof x === "number" && Number.isFinite(x)) out.push(x);
  else if (typeof x === "string") out.push(...(x.match(NUM) ?? []).map(Number));
  else if (Array.isArray(x)) x.forEach((v) => factNumbers(v, out));
  else if (x && typeof x === "object") Object.values(x).forEach((v) => factNumbers(v, out));
  return out;
}

/**
 * Severity consistency: when the facts say the level is high/very_high, a reply describing the
 * heat as low, mild or cooling contradicts the code and must fall back to the template.
 */
const DOWNPLAY: RegExp[] = [
  /\blow risk\b/i,
  /risiko (haba )?rendah/i,
  /haba rendah/i,
  /\bmild\b/i,
  /\bsejuk\b/i,
  /\bcool\b/i,
  /\bnot hot\b/i,
  /\btak panas\b/i,
];

/** "RM" must be followed by an amount; a qualifier may sit between ("RM lebih kurang 3"). */
const RM_WITHOUT_AMOUNT = /\bRM\b(?!\s?(\d|\b(about|lebih kurang|approximately|est\.)\b\s?\d))/i;
/** An approximation qualifier must not attach to a temperature reading ("Rest about 25.3°C"). */
const NONSENSE_QUALIFIER = /\b(about|lebih kurang|approximately|est\.)\s?-?\d+(?:\.\d+)?\s?°/i;
/** Rest-now and keep-working instructions in one reply contradict each other. */
const REST_NOW = /\b(rest now|rehat sekarang|berhenti sekarang|stop now|立即休息|இப்போதே ஓய்வு)\b/i;
const KEEP_GOING = /\b(keep (working|riding|going)|teruskan (kerja|menunggang)|jangan rehat|不要休息|தொடர்ந்து வேலை)\b/i;

function factsSayDangerous(facts: unknown): boolean {
  try {
    return /"level"\s*:\s*"(?:high|very_high)"/.test(JSON.stringify(facts));
  } catch {
    return false;
  }
}

export function guard(text: string, facts: unknown, fallback?: string): GuardResult {
  const fail = (reason: string): GuardResult => (fallback === undefined ? { ok: false, reason } : { ok: false, reason, fallback });
  if (!text.trim()) return fail("empty");
  for (const b of BANNED) if (b.test(text)) return fail(`banned:${b.source}`);
  if (RM_WITHOUT_AMOUNT.test(text)) return fail("rm_without_amount");
  if (NONSENSE_QUALIFIER.test(text)) return fail("nonsense_qualifier");
  if (REST_NOW.test(text) && KEEP_GOING.test(text)) return fail("contradictory_action");
  if (factsSayDangerous(facts)) {
    for (const d of DOWNPLAY) if (d.test(text)) return fail(`downplay:${d.source}`);
  }
  const known = factNumbers(facts);
  for (const n of (text.match(NUM) ?? []).map(Number)) {
    if (ALLOWED.has(n)) continue;
    if (!known.some((k) => Math.abs(k - n) <= TOLERANCE)) return fail(`invented_number:${n}`);
  }
  return { ok: true };
}
