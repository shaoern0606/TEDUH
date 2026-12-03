"use client";
import type { HourPosterior } from "@/lib/earnings";
import { t, type UiLang } from "@/lib/i18n";
import { formatRM } from "@/lib/todayView";

/**
 * Recorded order income by hour. Hours the rider never uploaded are shown as a dash marker —
 * NOT a zero-value bar — because "no records" and "recorded zero earnings" are different facts.
 * Values are actual recorded totals (sum of uploaded orders per hour), not model estimates.
 */
export function EarningsCurve({
  hours,
  days,
  shiftStart,
  shiftEnd,
  lang,
}: {
  hours: HourPosterior[];
  days: number;
  shiftStart: string;
  shiftEnd: string;
  lang: UiLang;
}) {
  const sH = Number(shiftStart.slice(0, 2)) || 10;
  const eH = Number(shiftEnd.slice(0, 2)) || 21;
  const slice = hours.filter((h) => h.hour >= sH && h.hour <= eH);
  const recorded = slice.filter((h) => h.recordedRm !== null);
  const hasRm = recorded.length > 0;
  const max = Math.max(1, ...recorded.map((h) => h.recordedRm ?? 0));

  return (
    <section className="rounded-[18px] bg-surface p-4">
      <h2 className="text-[16px] font-bold">{t("curveTitle", undefined, lang)}</h2>
      {!hasRm ? (
        <p className="mt-2 text-[14px] text-ink2">{t("curveEmpty", undefined, lang)}</p>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-1" style={{ height: 96 }} role="img" aria-label={t("curveAria", { n: recorded.length }, lang)}>
            {slice.map((h) => {
              const rm = h.recordedRm;
              if (rm === null) {
                // unobserved hour: flat marker, no value shown, never rendered as zero
                return (
                  <div key={h.hour} className="flex flex-1 flex-col items-center justify-end gap-1">
                    <span aria-hidden="true" className="text-[10px] text-ink2">–</span>
                    <div aria-hidden="true" className="w-full border-t-2 border-dashed border-line" style={{ height: 2 }} />
                    <span className="text-[11px] text-ink2">{String(h.hour).padStart(2, "0")}</span>
                  </div>
                );
              }
              const pct = rm === 0 ? 2 : Math.max(8, Math.round((rm / max) * 100));
              return (
                <div key={h.hour} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] font-semibold text-ink2">{formatRM(rm)?.replace("RM", "") ?? ""}</span>
                  <div
                    className={`w-full rounded-t-[4px] ${rm === 0 ? "bg-line" : "bg-teduh"}`}
                    style={{ height: `${pct}%` }}
                    title={`${String(h.hour).padStart(2, "0")}:00 ${formatRM(rm) ?? ""}`}
                  />
                  <span className="text-[11px] text-ink2">{String(h.hour).padStart(2, "0")}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[13px] text-ink2">{t("curveBasis", { n: days }, lang)}</p>
          <p className="mt-1 text-[12px] leading-snug text-ink2">{t("curveCoverage", { n: recorded.length }, lang)}</p>
        </>
      )}
    </section>
  );
}
