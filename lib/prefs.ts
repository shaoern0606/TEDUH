// Rider preferences kept on the phone (localStorage "teduh.prefs"). Client-safe; parsing is pure and tested.
export type PrefLang = "ms" | "en" | "zh" | "ta";
export type Experience = "new" | "mid" | "exp";
export type Prefs = {
  lang: PrefLang;
  area: string | null;
  useGps: boolean;
  shiftStart: string; // "HH:MM"
  shiftEnd: string; // "HH:MM"
  experience: Experience;
  restMin: 15 | 20 | 30;
  voice: "female" | "male";
  notify: boolean;
  /** Demo mode: simulated weather across all tabs (judge preview). */
  demoMode: boolean;
  /** Which judge scenario demo mode is showing (noon/rain/extreme/night). */
  scenario: string | null;
};

export const PREFS_KEY = "teduh.prefs";

export const DEFAULT_PREFS: Prefs = {
  lang: "en",
  area: null,
  useGps: false,
  shiftStart: "10:00",
  shiftEnd: "21:00",
  experience: "mid",
  restMin: 30,
  voice: "female",
  notify: false,
  demoMode: false,
  scenario: null,
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const oneOf = <T,>(v: unknown, xs: readonly T[]): v is T => xs.includes(v as T);

/** Null unless every field is present and valid, so a corrupt or old record sends the rider back to /mula. */
export function parsePrefs(raw: string | null): Prefs | null {
  if (!raw) return null;
  let o: Record<string, unknown>;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
    o = v as Record<string, unknown>;
  } catch {
    return null;
  }
  const area = o.area === null ? null : typeof o.area === "string" && o.area.trim() ? o.area.trim().slice(0, 80) : undefined;
  if (
    !oneOf(o.lang, ["ms", "en", "zh", "ta"] as const) ||
    area === undefined ||
    typeof o.useGps !== "boolean" ||
    typeof o.shiftStart !== "string" || !HHMM.test(o.shiftStart) ||
    typeof o.shiftEnd !== "string" || !HHMM.test(o.shiftEnd) ||
    !oneOf(o.experience, ["new", "mid", "exp"] as const) ||
    !oneOf(o.restMin, [15, 20, 30] as const) ||
    !oneOf(o.voice, ["female", "male"] as const) ||
    typeof o.notify !== "boolean" ||
    typeof o.demoMode !== "boolean" ||
    (o.scenario !== null && typeof o.scenario !== "string")
  ) return null;
  return {
    lang: o.lang, area, useGps: o.useGps, shiftStart: o.shiftStart, shiftEnd: o.shiftEnd,
    experience: o.experience, restMin: o.restMin, voice: o.voice, notify: o.notify,
    demoMode: o.demoMode,
    scenario: o.scenario === null ? null : o.scenario.slice(0, 20),
  };
}

export function loadPrefs(): Prefs | null {
  try {
    return parsePrefs(window.localStorage.getItem(PREFS_KEY));
  } catch {
    return null; // storage blocked
  }
}

export function savePrefs(p: Prefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // shortcut: storage blocked means onboarding repeats next visit; revisit if riders report it.
  }
}

/** All four UI languages are supported by /api/today phrasing. */
export function apiLang(lang: PrefLang): PrefLang {
  return lang;
}
