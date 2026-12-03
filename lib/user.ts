// Validation and mapping for POST /api/user and DELETE /api/user.
import { findArea, roundGrid } from "./areas";
import type { Experience, PrefLang } from "./prefs";

export type UserPatch = {
  lang: PrefLang;
  experience: Experience;
  grid: string | null;
  shiftStart: string;
  shiftEnd: string;
  restMin: 15 | 20 | 30;
  voice: "female" | "male";
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const oneOf = <T,>(v: unknown, xs: readonly T[]): v is T => xs.includes(v as T);

export function parseUserPatch(raw: unknown): UserPatch | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!oneOf(o.lang, ["ms", "en", "zh", "ta"] as const)) return null;
  if (!oneOf(o.experience, ["new", "mid", "exp"] as const)) return null;
  if (typeof o.shiftStart !== "string" || !HHMM.test(o.shiftStart)) return null;
  if (typeof o.shiftEnd !== "string" || !HHMM.test(o.shiftEnd)) return null;
  if (toMin(o.shiftEnd) <= toMin(o.shiftStart)) return null;
  if (!oneOf(o.restMin, [15, 20, 30] as const)) return null;
  if (!oneOf(o.voice, ["female", "male"] as const)) return null;

  let grid: string | null = null;
  if (typeof o.lat === "number" && typeof o.lon === "number" && Number.isFinite(o.lat) && Number.isFinite(o.lon)) {
    grid = roundGrid(o.lat, o.lon);
  } else if (typeof o.area === "string") {
    grid = findArea(o.area)?.grid ?? null;
  }

  return {
    lang: o.lang,
    experience: o.experience,
    grid,
    shiftStart: o.shiftStart,
    shiftEnd: o.shiftEnd,
    restMin: o.restMin,
    voice: o.voice,
  };
}

const EXP_MAP: Record<Experience, "new" | "mid" | "veteran"> = { new: "new", mid: "mid", exp: "veteran" };

export function toDbUser(tokenHash: string, p: UserPatch) {
  return {
    token_hash: tokenHash,
    language: p.lang,
    experience_band: EXP_MAP[p.experience],
    grid: p.grid,
    shift_start: p.shiftStart,
    shift_end: p.shiftEnd,
    rest_min: p.restMin,
    voice: p.voice === "male" ? "voice_2" : "voice_1",
  };
}
