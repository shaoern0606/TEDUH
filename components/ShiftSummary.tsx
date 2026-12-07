"use client";
import type { UiLang } from "@/lib/i18n";
import { formatDuration, type ShiftSummary as Summary } from "@/lib/shiftSummary";

const COPY = {
  en: {
    title: "Shift done",
    demo: "SIMULATED example",
    ride: "riding",
    rest: "resting",
    battery: "Heat Battery at the end",
    followed: (t: string) => `You rested at the TEDUH time (${t}). That is the cheapest rest of your day.`,
    missed: (t: string) => `TEDUH's rest time was ${t}. Next shift, try resting then: it costs you the least.`,
    noRest: "No rest logged today. On Danger days, a shade break at the TEDUH time lowers your heat risk for the rest of the shift.",
    share: "Share heat plan on WhatsApp",
    close: "Close",
  },
  ms: {
    title: "Syif selesai",
    demo: "Contoh SIMULASI",
    ride: "menunggang",
    rest: "berehat",
    battery: "Bateri Bahang di akhir syif",
    followed: (t: string) => `Anda rehat ikut masa TEDUH (${t}). Itu rehat paling murah hari ini.`,
    missed: (t: string) => `Masa rehat TEDUH ialah ${t}. Syif seterusnya, cuba rehat masa itu: paling kurang rugi.`,
    noRest: "Tiada rehat direkod hari ini. Pada hari Bahaya, rehat di tempat teduh ikut masa TEDUH mengurangkan risiko haba untuk baki syif.",
    share: "Kongsi pelan haba di WhatsApp",
    close: "Tutup",
  },
} as const;

export function ShiftSummaryCard({
  summary,
  simulated,
  lang,
  shareHref,
  onClose,
}: {
  summary: Summary;
  simulated: boolean;
  lang: UiLang;
  shareHref: string;
  onClose: () => void;
}) {
  const c = lang === "ms" ? COPY.ms : COPY.en;
  const s = summary;
  const verdict =
    s.restMin === 0 ? c.noRest : s.plannedRestHM ? (s.followedPlan ? c.followed(s.plannedRestHM) : c.missed(s.plannedRestHM)) : null;
  return (
    <section role="status" aria-label={c.title} className="mx-3 mt-2 rounded-[18px] border border-teduh bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-[family-name:var(--font-display)] text-[20px] text-teduh">{c.title}</h2>
        {simulated && <span className="rounded-full bg-[#FFF4CC] px-2.5 py-0.5 text-[11px] font-bold text-ink">{c.demo}</span>}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-[12px] bg-bg p-2"><b className="block text-[17px]">{formatDuration(s.rideMin, lang)}</b><span className="text-[12px] text-ink2">{c.ride}</span></div>
        <div className="rounded-[12px] bg-teduh-soft p-2"><b className="block text-[17px] text-teduh">{formatDuration(s.restMin, lang)}</b><span className="text-[12px] text-ink2">{c.rest}</span></div>
        <div className="rounded-[12px] bg-bg p-2"><b className="block text-[17px]">{s.batteryPct}%</b><span className="text-[12px] leading-tight text-ink2">{c.battery}</span></div>
      </div>
      {verdict && <p className="mt-2 text-[14px] leading-snug">{verdict}</p>}
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <a href={shareHref} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-[14px] bg-teduh px-3 text-center text-[14px] font-bold text-white">
          {c.share}
        </a>
        <button type="button" onClick={onClose} className="min-h-12 rounded-[14px] border border-line px-4 text-[14px] font-semibold text-ink2">{c.close}</button>
      </div>
    </section>
  );
}
