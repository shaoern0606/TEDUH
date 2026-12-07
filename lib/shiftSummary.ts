// Pure helpers for the end-of-shift summary, the plan "basis" line and the WhatsApp share text.
// Client-safe; no storage or network here so every branch is unit-tested.
import type { Level } from "@/lib/risk";

type Lang = "ms" | "en" | "zh" | "ta";
const isMs = (lang: Lang) => lang === "ms";

const hmToMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** Minutes from a to b on the clock, wrapping past midnight (night shifts). */
export function spanMin(fromHM: string, toHM: string): number {
  const d = hmToMin(toHM) - hmToMin(fromHM);
  return d < 0 ? d + 24 * 60 : d;
}

export type ShiftSummary = {
  rideMin: number;
  restMin: number;
  restStartHM: string | null;
  plannedRestHM: string | null;
  /** True when the rider rested within 20 min of the TEDUH plan. */
  followedPlan: boolean;
  batteryPct: number;
  level: Level | null;
};

export function summarizeShift(input: {
  shiftStartHM: string;
  endHM: string;
  rest: { startHM: string; minutes: number } | null;
  plannedRestHM: string | null;
  batteryPct: number;
  level: Level | null;
}): ShiftSummary {
  const total = spanMin(input.shiftStartHM, input.endHM);
  const restMin = Math.max(0, Math.min(input.rest?.minutes ?? 0, total));
  const planned = input.plannedRestHM;
  const restStart = input.rest?.startHM ?? null;
  let followedPlan = false;
  if (planned && restStart && restMin > 0) {
    const gap = Math.min(spanMin(planned, restStart), spanMin(restStart, planned));
    followedPlan = gap <= 20;
  }
  return {
    rideMin: Math.max(0, total - restMin),
    restMin,
    restStartHM: restStart,
    plannedRestHM: planned,
    followedPlan,
    batteryPct: Math.max(0, Math.min(100, Math.round(input.batteryPct))),
    level: input.level,
  };
}

export function formatDuration(min: number, lang: Lang): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return isMs(lang) ? `${h} j` : `${h} h`;
  return isMs(lang) ? `${h} j ${m} min` : `${h} h ${m} min`;
}

/**
 * Plan basis from the payload ("posterior_3_days" | "no_earnings_max_hi"): tells the rider
 * whether the rest cost is learned from their own earnings or not, so they know how far to trust it.
 */
export function basisLine(basis: string | null | undefined, simulated: boolean, lang: Lang): string | null {
  if (!basis) return null;
  if (simulated) return isMs(lang) ? "Kos rehat dikira daripada pendapatan contoh (demo)." : "Rest cost is calculated from sample earnings (demo).";
  const m = /^posterior_(\d+)_days$/.exec(basis);
  if (m) {
    const n = Number(m[1]);
    return isMs(lang)
      ? `Dipelajari daripada pendapatan anda sendiri · ${n} hari. Lebih banyak hari, lebih tepat.`
      : `Learned from your own earnings · ${n} ${n === 1 ? "day" : "days"}. More days, more accurate.`;
  }
  if (basis === "no_earnings_max_hi") {
    return isMs(lang)
      ? "Belum ada pendapatan: masa rehat ikut jam paling panas sahaja."
      : "No earnings yet: rest time follows the hottest hour only.";
  }
  return null;
}

/**
 * WhatsApp text for rider groups. Shares the area's heat and the rest window only, never the
 * rider's own RM figures: earnings are personal and stay on the phone unless they type them.
 */
export function shareText(input: {
  lang: Lang;
  area: string;
  levelWord: string | null;
  hiC: number | null;
  restStart: string | null;
  restEnd: string | null;
  url: string;
  /** Demo data must never be forwarded as if it were today's real weather. */
  simulated?: boolean;
}): string {
  const ms = isMs(input.lang);
  const lines: string[] = [];
  if (input.simulated) lines.push(ms ? "[DEMO TEDUH · bukan cuaca sebenar]" : "[TEDUH DEMO · not real weather]");
  if (input.levelWord && input.hiC !== null) {
    lines.push(ms
      ? `Panas di ${input.area} hari ini: ${input.levelWord}, terasa ${Math.round(input.hiC)}°C.`
      : `Heat in ${input.area} today: ${input.levelWord}, feels like ${Math.round(input.hiC)}°C.`);
  }
  if (input.restStart && input.restEnd) {
    lines.push(ms
      ? `TEDUH cadang rehat di tempat teduh ${input.restStart}–${input.restEnd}.`
      : `TEDUH suggests resting in shade ${input.restStart}–${input.restEnd}.`);
  }
  lines.push(ms ? `Semak masa rehat anda sendiri: ${input.url}` : `Check your own rest time: ${input.url}`);
  return lines.join("\n");
}

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
