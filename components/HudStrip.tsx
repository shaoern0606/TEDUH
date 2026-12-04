"use client";
import { t, type UiLang } from "@/lib/i18n";
import type { TodayPayload } from "@/lib/today";
import { LEVEL_COLOR, LEVEL_KEY } from "./TodayParts";
import { PinIcon, ThermIcon } from "./icons";

export function HudStrip({ p, lang }: { p: TodayPayload | null; lang: UiLang }) {
  if (!p) {
    return (
      <div className="rounded-[18px] bg-white/10 px-4 py-3 text-[14px] text-white/80">
        {t("loading", undefined, lang)}...
      </div>
    );
  }
  const lvl = p.risk.cannotConfirm ? null : p.risk.level;
  const dot = lvl ? LEVEL_COLOR[lvl] : "#6B7280";
  return (
    <section aria-label={t("hudLabel", undefined, lang)} className="rounded-[18px] bg-white/10 p-3.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[18px]">
          <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full" style={{ background: dot }} />
          <ThermIcon size={20} />
          {lvl ? `${t(LEVEL_KEY[lvl], undefined, lang)} · ${Math.round(p.risk.hiC ?? 0)}°C` : t("cannotConfirm", undefined, lang)}
        </span>
        {p.plan && (
          <span className="rounded-full bg-[#DCEFE6] px-3 py-1 text-[13px] font-bold text-[#0F2A23]">
            {t("restAt", { time: p.plan.restStart }, lang)}
          </span>
        )}
      </div>
      {p.spot && (
        <a href="/map" className="mt-2 flex items-center gap-1.5 text-[14px] text-white/90">
          <PinIcon size={16} />
          <span className="truncate">{p.spot.name}</span>
          <span>· {p.spot.distanceM < 1000 ? t("distanceM", { n: Math.round(p.spot.distanceM) }, lang) : t("distanceKm", { n: (p.spot.distanceM / 1000).toFixed(1) }, lang)}</span>
          <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold">{t("seeMap", undefined, lang)}</span>
        </a>
      )}
    </section>
  );
}
