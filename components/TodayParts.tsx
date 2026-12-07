"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { t, type StringKey, type UiLang } from "@/lib/i18n";
import type { Level } from "@/lib/risk";
import type { TodayPayload } from "@/lib/today";
import { barHeights, degToNextBand, formatRM, heatTrend, peakHour, restColumn, scaleMarkerPct, stripPosition, sunWord, SCALE_MAX_C } from "@/lib/todayView";
import { PinIcon, SproutIcon, SunIcon, ThermIcon } from "./icons";
import { basisLine } from "@/lib/shiftSummary";

export const LEVEL_KEY: Record<Level, StringKey> = { low: "lvlLow", caution: "lvlCaution", high: "lvlHigh", very_high: "lvlVeryHigh" };
export const LEVEL_COLOR: Record<Level, string> = { low: "#2E9E5B", caution: "#E9B10A", high: "#E2580B", very_high: "#C21F1F" };
const SUN_KEY = { strong: "sunStrong", moderate: "sunModerate", weak: "sunWeak" } as const;
const r = (n: number | null) => (n === null ? null : Math.round(n));

export function RiskCard({ p, locationLabel, lang = "ms", onPickLocation }: { p: TodayPayload; locationLabel: string; lang?: UiLang; onPickLocation?: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const k = p.risk;
  const level = k.cannotConfirm ? null : k.level;
  const sun = sunWord(k.solarWm2);
  const whyKey = `${lang}:${level}:${k.hiC}:${p.plan?.restStart ?? ""}:${p.spot?.name ?? ""}`;
  const [fetchedWhy, setFetchedWhy] = useState<{ key: string; why: TodayPayload["why"] } | null>(null);
  const activeWhy = fetchedWhy && fetchedWhy.key === whyKey ? fetchedWhy.why : p.why;

  function openWhy() {
    sheet.current?.showModal();
    if (level === null || activeWhy.source === "ilmu") return;
    fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lang,
        facts: {
          level,
          hiC: k.hiC,
          tempC: k.tempC,
          rhPct: k.rhPct,
          escalationReason: k.reason,
          restStart: p.plan?.restStart ?? null,
          restEnd: p.plan?.restEnd ?? null,
          lossRM: p.plan?.expectedLossRM ?? null,
          spotName: p.spot?.name ?? null,
          planReason: (p.plan?.reason as "min_loss_in_high" | "short_high_window" | "max_hi_fallback" | null) ?? null,
        },
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TodayPayload["why"] | null) => {
        if (data && typeof data.text === "string" && data.text.trim()) {
          setFetchedWhy({ key: whyKey, why: data });
        }
      })
      .catch(() => { /* keep synchronous template explanation */ });
  }

  return (
    <section aria-label={t("tabToday", undefined, lang)} className={`canopy canopy-${level ?? "none"} mx-3 px-4 pt-3 ${level === "very_high" ? "animate-pulse" : ""}`}>
      {p.simulated && <span className="chip-fact mb-2 inline-block px-3 py-0.5 text-[12px] font-bold">{t("simChip", undefined, lang)}</span>}
      {level === null ? (
        <div className="py-2">
          <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[24px] leading-tight"><ThermIcon size={28} />{t("cannotConfirm", undefined, lang)}</p>
          <p className="mt-2 text-[15px]">{t("cannotConfirmSub", undefined, lang)}</p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[30px] leading-none"><ThermIcon size={30} />{t(LEVEL_KEY[level], undefined, lang)}</p>
            {onPickLocation ? (
              <button type="button" onClick={onPickLocation} className="flex min-h-12 min-w-0 max-w-[55%] items-center gap-1 whitespace-nowrap rounded-[12px] px-2 text-[13px] font-semibold underline decoration-white/60 underline-offset-2">
                <PinIcon size={16} />
                <span className="truncate">{locationLabel}</span>
              </button>
            ) : (
              <p className="flex min-w-0 items-center gap-1 whitespace-nowrap text-[13px] font-semibold"><PinIcon size={16} /><span className="truncate">{locationLabel}</span></p>
            )}
          </div>
          <p className="mt-1 flex items-baseline gap-2"><span className="font-[family-name:var(--font-display)] text-[58px] leading-none">{r(k.hiC)}°C</span><span className="text-[16px] font-semibold">{t("feelsLike", undefined, lang)}</span></p>
          <ul className="mt-1.5 flex flex-wrap gap-1 text-[12px] font-semibold">
            {(() => {
              const trend = heatTrend(p.forecast);
              if (trend === null) return null;
              const key = trend === 1 ? "trendUp" : trend === -1 ? "trendDown" : "trendFlat";
              const arrow = trend === 1 ? "↗" : trend === -1 ? "↘" : "→";
              return <li className="chip-fact px-2.5 py-0.5" aria-label={t(String(key) as never, undefined, lang)}>{arrow} {t(String(key) as never, undefined, lang)}</li>;
            })()}
            {(() => {
              const nb = k.hiC !== null ? degToNextBand(k.hiC) : null;
              if (!nb) return null;
              const nextKey = nb.next === "high" ? "lvlHigh" : "lvlVeryHigh";
              return <li className="chip-fact px-2.5 py-0.5">{t("toNextBand", { deg: nb.deg, level: t(nextKey, undefined, lang) }, lang)}</li>;
            })()}
            {k.tempC !== null && <li className="chip-fact px-2.5 py-0.5">{t("temp", undefined, lang)} {r(k.tempC)}°C</li>}
            {k.rhPct !== null && <li className="chip-fact px-2.5 py-0.5">{t("humidity", undefined, lang)} {r(k.rhPct)}%</li>}
            {sun && <li className="chip-fact flex items-center gap-1 px-2.5 py-0.5"><SunIcon size={14} />{t(SUN_KEY[sun], undefined, lang)}</li>}
            {k.reason === "strong_sun" && <li className="chip-fact flex items-center gap-1 px-2.5 py-0.5"><SunIcon size={14} />{t("reasonSun", undefined, lang)}</li>}
            {k.reason === "new_worker" && <li className="chip-fact flex items-center gap-1 px-2.5 py-0.5"><SproutIcon size={14} />{t("reasonNew", undefined, lang)}</li>}
            {k.reason === "sun_and_new_worker" && <li className="chip-fact flex items-center gap-1 px-2.5 py-0.5"><SunIcon size={14} />{t("reasonSunNew", undefined, lang)}</li>}
          </ul>
        </>
      )}
      <div className="mt-2 flex items-center gap-2 rounded-[16px] bg-surface/95 p-1.5 pl-3 text-ink">
        <p className="flex-1 text-[14px] leading-snug">{p.alertLine.text}</p>
        <button type="button" onClick={openWhy} className="min-h-12 shrink-0 rounded-[14px] bg-teduh px-4 text-[15px] font-bold text-white">{t("why", undefined, lang)}</button>
      </div>
      <WhySheet ref={sheet} p={p} why={activeWhy} lang={lang} />
    </section>
  );
}

function WhySheet({ p, why, ref, lang }: { p: TodayPayload; why: TodayPayload["why"]; ref: React.Ref<HTMLDialogElement>; lang: UiLang }) {
  const k = p.risk;
  const level = k.cannotConfirm ? null : k.level;
  const edges = [26.7, 39.4, 52.1].map((e) => (e / SCALE_MAX_C) * 100);
  return (
    <dialog ref={ref} aria-label={t("why", undefined, lang)} className="mt-auto mb-0 w-full max-w-[480px] mx-auto rounded-t-[26px] bg-surface p-5 text-ink">
      <h2 className="text-[18px] font-bold">{level ? t("whyTitle", { level: t(LEVEL_KEY[level], undefined, lang) }, lang) : t("cannotConfirm", undefined, lang)}</h2>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1 text-center">
        <div className="rounded-[16px] bg-bg p-2"><b className="block text-[20px]">{r(k.tempC) ?? "–"}°C</b><span className="text-[12px] text-ink2">{t("airTemp", undefined, lang)}</span></div>
        <span aria-hidden="true">+</span>
        <div className="rounded-[16px] bg-bg p-2"><b className="block text-[20px]">{r(k.rhPct) ?? "–"}%</b><span className="text-[12px] text-ink2">{t("humidity", undefined, lang)}</span></div>
        <span aria-hidden="true">=</span>
        <div className="rounded-[16px] bg-teduh-soft p-2"><b className="block text-[20px]">{r(k.hiC) ?? "–"}°C</b><span className="text-[12px] text-ink2">{t("feelsLike", undefined, lang)}</span></div>
      </div>
      <div className="relative mt-4 h-3 rounded-full" style={{ background: `linear-gradient(90deg, #2E9E5B ${edges[0]}%, #E9B10A ${edges[0]}% ${edges[1]}%, #E2580B ${edges[1]}% ${edges[2]}%, #C21F1F ${edges[2]}%)` }}>
        {k.hiC !== null && <span aria-hidden="true" className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded bg-ink" style={{ left: `${scaleMarkerPct(k.hiC)}%` }} />}
      </div>
      <ul className="mt-1 flex justify-between text-[12px] text-ink2">{(["low", "caution", "high", "very_high"] as const).map((l) => <li key={l}>{t(LEVEL_KEY[l], undefined, lang)}</li>)}</ul>

      {/* Battery explainer: how Bateri Bahang moves, in the rider's own units (15-min blocks) */}
      <div className="mt-4 rounded-[16px] bg-bg p-3">
        <p className="text-[14px] font-bold">{t("batteryHowTitle", undefined, lang)}</p>
        <p className="mt-1 text-[13px] leading-snug text-ink2">{t("batteryHowBase", undefined, lang)}</p>
        <ul className="mt-1.5 space-y-1 text-[13px] leading-snug">
          <li className="flex justify-between"><span>{t("batteryHowCaution", undefined, lang)}</span><span className="text-ink2">−3%</span></li>
          <li className="flex justify-between"><span>{t("batteryHowHigh", undefined, lang)}</span><span className="text-ink2">−9%</span></li>
          <li className="flex justify-between"><span>{t("batteryHowExtreme", undefined, lang)}</span><span className="text-ink2">−18%</span></li>
          <li className="flex justify-between font-semibold text-teduh"><span>{t("batteryHowRest", undefined, lang)}</span><span>+3%/min</span></li>
        </ul>
        <p className="mt-2 text-[11px] leading-tight text-ink2">{t("batteryHowDisclaimer", undefined, lang)}</p>
      </div>

      <p className="mt-3 text-[15px] leading-snug">{why.text}</p>
      <p className="mt-2 text-[12px] text-ink2">{t(String(why.source) === "ilmu" ? "whySourceIlmu" : "whySourceTemplate", undefined, lang)}</p>
      {level !== null && <p className="mt-1 text-[12px] leading-snug text-ink2">{t("hiLimitation", undefined, lang)}</p>}
      <form method="dialog" className="mt-4"><button className="min-h-12 w-full rounded-[14px] bg-teduh text-[16px] font-bold text-white">{t("understood", undefined, lang)}</button></form>
    </dialog>
  );
}

export function RestStrip({ p, lang = "ms" }: { p: TodayPayload; lang?: UiLang }) {
  // Strip shows shift hours only — dimmed context bars were confusing to riders.
  const f = p.forecast;
  const rm = barHeights(f);
  const col = p.plan ? restColumn(f, p.plan.restStart) : -1;
  const n = Math.max(1, f.length);
  // Minute-accurate positions: badge/highlight sit where the rest actually starts, not at the hour bucket.
  const restPos = p.plan ? stripPosition(f, p.plan.restStart) : null;
  // A flat curve (max-min < 0.5°C, e.g. the noon sim) has no meaningful "peak hour" —
  // announcing one would be misleading, so the marker and caption are suppressed.
  const peakPos = (() => {
    if (f.length === 0) return null;
    const his = f.map((h) => h.hiC);
    if (Math.max(...his) - Math.min(...his) < 0.5) return null;
    const pk = peakHour(f);
    if (!pk) return null;
    return f.findIndex((h) => Math.round(h.hiC) === pk.temp);
  })();
  return (
    <section className="mx-3 mt-2 rounded-[18px] bg-surface px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">{t("restTitle", undefined, lang)} <span className="text-[12px] font-normal text-ink2">{t("restSub", undefined, lang)}</span></h2>
      </div>
      {f.length > 0 && <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] leading-tight text-ink2" aria-label={t("restSub", undefined, lang)}>
        <span className="inline-flex items-center gap-1"><i aria-hidden="true" className="h-[2px] w-4 shrink-0 bg-[#C21F1F]" />{t("chartHeatLegend", undefined, lang)}</span>
        <span className="inline-flex items-center gap-1"><i aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#4A5F58]" />{t(rm ? "chartEarningsLegend" : "chartNoEarningsLegend", undefined, lang)}</span>
      </div>}
      {f.length === 0 ? <p className="py-3 text-[14px] text-ink2">{t("noForecast", undefined, lang)}</p> : (
        <>
          <div className="relative mt-1">
            {/* Badge row: fixed height above the chart, chip always fully inside the card */}
            <div className="relative mb-1 h-6">
              {col >= 0 && p.plan && restPos !== null && (() => {
                const anchorPct = Math.min(92, Math.max(8, restPos * 100));
                return (
                  <p
                    className="absolute top-0 rounded-full bg-teduh px-2.5 py-0.5 text-[12px] font-bold whitespace-nowrap text-white"
                    style={{ left: `${anchorPct}%`, transform: "translateX(-50%)" }}
                  >
                    {t("restAt", { time: p.plan.restStart }, lang)}
                  </p>
                );
              })()}
            </div>
            <svg viewBox={`0 0 ${n * 10} 50`} preserveAspectRatio="none" className="block h-[38px] w-full" aria-hidden="true">
              {col >= 0 && col < n && <rect x={col * 10} y={0} width={10} height={50} rx={2} fill="#E7F1E7" opacity={0.85} />}
              {f.map((hour, i) => {
                if (hour.expRmPerHour === null) return <rect key={i} x={i * 10 + 2} y={47.5} width={6} height={2.5} rx={1.25} fill="#B9C9C1" />;
                const height = (rm?.[i] ?? 0) * 46;
                return <rect key={i} x={i * 10 + 2} y={50 - height} width={6} height={height} rx={1.5} fill={i === col ? "#0E6B4E" : "#4A5F58"} />;
              })}
              <polyline
                points={(() => {
                  // Normalize within the day's own HI range so real variation stays visible
                  // (a 38-42°C day on a 0-55 scale renders as a nearly flat line).
                  const his = f.map((h) => h.hiC);
                  const lo = Math.min(...his);
                  const span = Math.max(1, Math.max(...his) - lo);
                  return f.map((h, i) => `${i * 10 + 5},${50 - (0.15 + 0.85 * ((h.hiC - lo) / span)) * 46}`).join(" ");
                })()}
                fill="none" stroke="#C21F1F" strokeWidth={1.5} strokeOpacity={rm ? 0.55 : 0.9} strokeLinejoin="round" vectorEffect="non-scaling-stroke"
              />
              {(() => {
                if (peakPos === null || peakPos < 0) return null;
                const his = f.map((h) => h.hiC);
                const lo = Math.min(...his);
                const span = Math.max(1, Math.max(...his) - lo);
                return <circle cx={peakPos * 10 + 5} cy={50 - (0.15 + 0.85 * ((f[peakPos].hiC - lo) / span)) * 46 - 2} r={1.8} fill="#C21F1F" />;
              })()}
              {(() => {
                if (restPos !== null && restPos < 0.97 && Math.floor(restPos * n) !== col)
                  return <line x1={restPos * n * 10} y1={0} x2={restPos * n * 10} y2={50} stroke="#0E6B4E" strokeWidth={1.5} opacity={0.9} vectorEffect="non-scaling-stroke" />;
                return null;
              })()}
              {(() => {
                if (p.simulated) return null; // sim clock is fake; a dashed "now" would mislead
                const first = f[0]?.hour.slice(0, 2);
                const last = f[f.length - 1]?.hour.slice(0, 2);
                if (first === undefined || last === undefined) return null;
                const startMin = Number(first) * 60;
                const endMin = (Number(last) + 1) * 60;
                if (p.nowMin < startMin || p.nowMin > endMin) return null;
                const x = ((p.nowMin - startMin) / (endMin - startMin)) * n * 10;
                return <line x1={x} y1={0} x2={x} y2={50} stroke="#0F2A23" strokeWidth={0.8} strokeDasharray="2 1.5" opacity={0.5} vectorEffect="non-scaling-stroke" />;
              })()}
            </svg>
            {/* Peak caption: right below the chart, anchored to the peak column but clamped to card edges */}
            {(() => {
              if (peakPos === null || peakPos < 0) {
                // flat curve: state the honest fact instead of a fake peak hour
                const his = f.map((h) => h.hiC);
                if (f.length === 0) return null;
                return (
                  <p className="mt-1 text-center text-[12px] font-medium text-ink2">
                    {t("flatAllDay", { temp: Math.round(Math.max(...his)) }, lang)}
                  </p>
                );
              }
              const pk = peakHour(f);
              if (!pk) return null;
              const anchorPct = Math.min(78, Math.max(10, (peakPos / n) * 100));
              return (
                <p
                  className="absolute -bottom-5 whitespace-nowrap text-[12px] font-semibold text-[#C21F1F]"
                  style={{ left: `${anchorPct}%`, transform: "translateX(-50%)" }}
                >
                  ▲ {t("peakAt", { temp: pk.temp, time: pk.time }, lang)}
                </p>
              );
            })()}
          </div>
          <ul className="mt-6 flex">
            {f.map((h, i) => (
              <li key={h.hour} className={`flex flex-1 flex-col items-center gap-0.5 ${i === col ? "font-bold text-teduh" : "text-ink2"}`}>
                <span role="img" aria-label={t(LEVEL_KEY[h.level], undefined, lang)} className="h-1.5 w-4/5 rounded-full" style={{ background: LEVEL_COLOR[h.level] }} />
                <span className="text-[12px]">{h.hour.slice(0, 2)}</span>
              </li>
            ))}
          </ul>
          {/* earnings CTA consolidated: the empty stats tile links to /pendapatan, so no second link here */}
        </>
      )}
    </section>
  );
}

export function Stats({ p, lang = "ms", shiftEnd }: { p: TodayPayload; lang?: UiLang; shiftEnd?: string }) {
  const plan = p.plan;
  // F4: derive the countdown client-side so it ticks between fetches instead of freezing on a
  // stale minutesUntil. Hooks must run before the no-plan early return.
  // Demo payloads run on a fixed scenario clock, not the device clock: ticking them against real
  // time produced nonsense like "781 min until your rest" at night. Live payloads still tick.
  const [nowTick, setNowTick] = useState(() => mytMinutesNow());
  useEffect(() => {
    if (p.simulated) return;
    const id = setInterval(() => setNowTick(mytMinutesNow()), 30_000);
    return () => clearInterval(id);
  }, [p.simulated]);
  if (!plan) {
    const shiftOver = p.planState === "shift_over";
    return (
      <div className="mx-3 mt-2 rounded-[16px] bg-surface p-3 text-[14px] text-ink2">
        <p>{shiftOver ? t("planShiftOver", { end: shiftEnd ?? "" }, lang) : t("noPlan", undefined, lang)}</p>
      </div>
    );
  }
  const restMin = hmToMin(plan.restStart);
  const liveUntil = p.simulated ? plan.minutesUntil : restMin - nowTick;
  const restPassed = liveUntil <= -Math.max(15, 30); // well past the rest window, not just at it
  const atRest = liveUntil <= 0 && !restPassed;
  const loss = formatRM(plan.expectedLossRM);
  const busy = formatRM(plan.busyLossRM);
  const tile = "rounded-[16px] bg-surface p-2";
  const big = "block font-[family-name:var(--font-display)] text-[20px] leading-tight";
  const basis = basisLine(plan.basis, p.simulated, lang);
  return (
    <>
    <div className="mx-3 mt-2 grid grid-cols-3 gap-2">
      <div className={tile}><b className={`${big} text-teduh`}>{loss ?? plan.restStart}</b><span className="text-[12px] leading-tight text-ink2">{loss ? t("lossAtRest", { time: plan.restStart }, lang) : (lang === "ms" ? `rehat hingga ${plan.restEnd}` : `rest until ${plan.restEnd}`)}</span></div>
      {busy ? (
        <div className={tile}><b className={`${big} text-[#B13E0A]`}>{busy}</b><span className="text-[12px] leading-tight text-ink2">{t("lossBusy", undefined, lang)}</span></div>
      ) : (
        // the empty tile itself is the one earnings CTA: whole tile links to /pendapatan
        <Link href="/pendapatan" className={`${tile} block`}>
          {/* Once earnings exist the tile asks for more days, not for the first upload again. */}
          {plan.basis.startsWith("posterior_") && !p.simulated ? (
            <>
              <b className="block font-[family-name:var(--font-display)] text-[17px] leading-tight text-teduh underline">{lang === "ms" ? "Tambah lagi" : "Add more"}</b>
              <span className="text-[12px] leading-tight text-ink2">{lang === "ms" ? "Setiap hari menjadikan kos lebih tepat untuk anda" : "Each day makes the cost more yours"}</span>
            </>
          ) : (
            <>
              <b className="block font-[family-name:var(--font-display)] text-[17px] leading-tight text-teduh underline">{t("addIncomeTile", undefined, lang)}</b>
              <span className="text-[12px] leading-tight text-ink2">{t("addIncomeNote", undefined, lang)}</span>
            </>
          )}
        </Link>
      )}
      <div className={tile}>
        <b className={big}>
          {restPassed ? t("restPassed", undefined, lang) : atRest ? t("restNow", undefined, lang) : t("minUntil", { n: Math.max(0, liveUntil) }, lang)}
        </b>
        <span className="text-[12px] leading-tight text-ink2">
          {restPassed ? t("restPassedLbl", undefined, lang) : atRest ? t("restNowLbl", undefined, lang) : t("minUntilLbl", undefined, lang)}
        </span>
      </div>
    </div>
    {basis && <p className="mx-3 mt-1 text-[12px] leading-snug text-ink2">{basis}</p>}
    </>
  );
}

/** Minutes since MYT midnight right now (device clock, +8 offset applied). */
function mytMinutesNow(): number {
  const t = new Date(Date.now() + 8 * 3600_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

function hmToMin(s: string): number {
  return Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
}

export function Tiles({ p, lang = "ms", shiftActive = false }: { p: TodayPayload; lang?: UiLang; shiftActive?: boolean }) {
  const pct = Math.max(0, Math.min(100, Math.round(p.exposure.pct)));
  const s = p.spot;
  const level = p.risk.cannotConfirm ? null : p.risk.level;
  const draining = level === "high" || level === "very_high";
  const verified = s !== null && s.tier === "verified";
  const dist = s === null ? "" : s.distanceM < 1000 ? t("distanceM", { n: Math.round(s.distanceM) }, lang) : t("distanceKm", { n: (s.distanceM / 1000).toFixed(1) }, lang);
  const batteryHint = !shiftActive && !p.simulated
    ? t("batteryStartHint", undefined, lang)
    : draining && level
      ? t("batteryDrain", { level: t(LEVEL_KEY[level], undefined, lang) }, lang)
      : t("batteryRecharge", undefined, lang);
  // One-line explainer so the tile is self-explanatory: what the meter is, and how it moves.
  const batterySub = t("batterySub", undefined, lang);
  // Actual credited recharge replaces the generic hint right after a completed rest.
  const credited = p.exposure.creditedRestMin;
  const batteryHintFinal =
    credited && !draining
      ? t("restCredited", { n: credited, pct: Math.min(credited * 3, 100) }, lang)
      : batteryHint;
  // Words, not numbers: a precise percentage reads like a body measurement, which this heuristic is not.
  const batteryWord = pct >= 75 ? "batteryOk" : pct >= 50 ? "batteryWarm" : pct >= 25 ? "batteryTired" : "batteryDrained";
  return (
    <div className="mx-3 mt-2 grid grid-cols-2 gap-2">
      <div className="rounded-[18px] bg-surface p-2.5">
        <h3 className="text-[13px] font-semibold text-ink2">{t("battery", undefined, lang)}</h3>
        <b className="font-[family-name:var(--font-display)] text-[22px]">{t(batteryWord, undefined, lang)}</b>
        <div aria-hidden="true" className="mt-1 h-2.5 rounded-full bg-line"><div className="h-full rounded-full bg-teduh" style={{ width: `${pct}%` }} /></div>
        <p className="mt-1 text-[12px] font-semibold leading-tight">{batteryHintFinal}</p>
        <p className="mt-0.5 text-[11px] leading-tight text-ink2">
          {(() => {
            // Audit line when a shift is active: minutes ridden + % drained + which level did it.
            const drained = p.exposure.heatDrainedPct;
            const ride = p.exposure.ridingMin;
            if (drained === undefined || ride === undefined || p.simulated) return batterySub;
            const worst = draining ? (level ?? "caution") : "caution";
            return t("batteryAudited", { ride, drained, level: t(LEVEL_KEY[worst as keyof typeof LEVEL_KEY], undefined, lang) }, lang);
          })()}
        </p>
      </div>
      <div className="rounded-[18px] bg-surface p-2.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-ink2">{t("nearestSpot", undefined, lang)}</h3>
          <a href="/map" className="flex shrink-0 items-center gap-1.5 rounded-[12px] border border-line bg-bg px-3 py-2 text-[13px] font-bold text-teduh">
            <PinIcon size={14} />{t("seeMap", undefined, lang)}
          </a>
        </div>
        {s === null ? (
          <><p className="mt-2 text-[14px] font-semibold leading-tight">{t("noSpot", undefined, lang)}</p><p className="mt-1 text-[12px] leading-tight text-ink2">{t("noSpotSub", undefined, lang)}</p></>
        ) : (
          <>
            <p className="truncate text-[15px] font-bold">{s.name}</p>
            <p className="flex flex-wrap items-center gap-1 text-[12px] text-ink2">
              <span>{dist}</span>
              <span className={`rounded-full px-1.5 font-semibold ${verified ? "bg-teduh-soft text-teduh" : "bg-bg text-ink2"}`}>
                {verified ? t("verified", undefined, lang) : t("osmTag", undefined, lang)}
              </span>
            </p>
            {!verified && <p className="text-[12px] leading-tight text-ink2">{t("osmUnverifiedNote", undefined, lang)}</p>}
            {p.simulated ? (
              <p className="mt-1.5 text-[11px] font-semibold text-ink2">{lang === "ms" ? "Tempat contoh · arah dimatikan" : "Sample place · directions disabled"}</p>
            ) : (
              <div className="mt-1.5 flex flex-col">
                <a href={s.waze} target="_blank" rel="noopener noreferrer" className="flex min-h-8 items-center gap-1 text-[13px] font-bold text-teduh underline decoration-teduh/40 underline-offset-2">
                  {t("openWaze", undefined, lang)} <span aria-hidden="true">→</span>
                </a>
                <a href={s.gmaps} target="_blank" rel="noopener noreferrer" className="flex min-h-8 items-center gap-1 text-[13px] font-bold text-teduh underline decoration-teduh/40 underline-offset-2">
                  {t("openMaps", undefined, lang)} <span aria-hidden="true">→</span>
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
