"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { authHeaders } from "@/lib/deviceToken";
import { t, type UiLang } from "@/lib/i18n";
import { getLiveCoords, readAreaCoords, readCachedCoords } from "@/lib/locationClient";
import type { TodayPayload } from "@/lib/today";
import { CACHE_KEY, cachedAgeMin, readCache, todayUrl, writeCache } from "@/lib/todayView";
import { usePrefs } from "@/lib/usePrefs";
import { localEarningsHeaders } from "@/lib/localEarnings";
import { endRest, mytNowHM, readRestAtToday, restInProgressMin, startRest } from "@/lib/restAt";
import { DEMO_LOCATION } from "@/lib/demo";
import { AwningIcon, GearIcon, MoonIcon, RainIcon, SproutIcon, SunIcon } from "@/components/icons";
import { SettingsSheet } from "@/components/SettingsSheet";
import { LEVEL_KEY, RestStrip, RiskCard, Stats, Tiles } from "@/components/TodayParts";
import { ShiftSummaryCard } from "@/components/ShiftSummary";
import { shareText, summarizeShift, whatsappUrl, type ShiftSummary } from "@/lib/shiftSummary";

type Coords = { lat: number; lon: number } | null;
type View = { p: TodayPayload; ageMin: number | null; offline: boolean };

const SHIFT_KEY = "teduh.shift";
const DEMO_SHIFT_KEY = "teduh.demo.shift";
const DEMO_REST_START_KEY = "teduh.demo.restStart";
type RestNotice = {
  key: "restStarted" | "restTooShort" | "restCredited" | "demoRestStarted" | "demoRestEnded";
  vars?: Record<string, string | number>;
};

const DEMO_SCENARIOS = [
  { id: "noon", Icon: SunIcon, label: "demoScenarioNoon", description: "demoScenarioNoonDesc" },
  { id: "rain", Icon: RainIcon, label: "demoScenarioRain", description: "demoScenarioRainDesc" },
  { id: "extreme", Icon: SproutIcon, label: "demoScenarioNew", description: null },
  { id: "night", Icon: MoonIcon, label: "demoScenarioNight", description: null },
] as const;

function DataAgeChip({ ageMin, stale, lang }: { ageMin: number | null; stale: boolean; lang: UiLang }) {
  const warn = stale || ageMin === null;
  const cls = `inline-flex min-h-8 items-center rounded-full px-3 text-[12px] font-semibold ${warn ? "bg-[#FDECEC] text-[#A51A1A]" : "bg-teduh-soft text-teduh"}`;
  if (ageMin === null) return <span className={cls}>{t("noData", undefined, lang)}</span>;
  if (ageMin === 0 && !stale) return <span className={cls}>{t("updatedNow", undefined, lang)}</span>;
  return (
    <span className={cls}>
      {stale && <span className="mr-1">{t("staleData", undefined, lang)}:</span>}
      <span className="hidden min-[380px]:inline">{t("updatedAgo", { n: ageMin }, lang)}</span>
      <span className="min-[380px]:hidden">{t("updatedAgoShort", { n: ageMin }, lang)}</span>
    </span>
  );
}

export default function HariIni() {
  const { prefs, hasSaved, ready, updatePrefs } = usePrefs();
  const lang = prefs.lang;
  const selectedScenario = DEMO_SCENARIOS.find((scenario) => scenario.id === (prefs.scenario ?? "noon"));
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [gpsWarn, setGpsWarn] = useState(false);
  const sim = prefs.demoMode; // demo toggle lives in prefs — one switch for all tabs
  const setSim = (v: boolean | ((s: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(sim) : v;
    if (!next) {
      try { sessionStorage.removeItem(DEMO_REST_START_KEY); } catch { /* ignore */ }
      setRestNotice(null);
    }
    updatePrefs({ ...prefs, demoMode: next, scenario: next ? (prefs.scenario ?? "noon") : null });
  };
  const [shiftStart, setShiftStart] = useState<string | null>(null);
  const [resting, setResting] = useState(false);
  const [restMinShown, setRestMinShown] = useState(0);
  const [restNotice, setRestNotice] = useState<RestNotice | null>(null);
  const [summary, setSummary] = useState<ShiftSummary | null>(null);
  // Demo: a judge's tapped "shift" lasts seconds and restarts the battery, so the example summary
  // uses the battery the scenario showed for a full morning before the shift button was tapped.
  const demoBatteryPct = useRef<number | null>(null);
  const coords = useRef<Coords | undefined>(undefined);
  const lastLoadAt = useRef<number>(0);
  const settings = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      const s = localStorage.getItem(sim ? DEMO_SHIFT_KEY : SHIFT_KEY);
      if (s) setShiftStart(s);
      else setShiftStart(null);
    } catch { /* ignore */ }
  }, [sim]);

  useEffect(() => {
    if (!ready) return;
    const syncRestState = () => {
      if (sim) {
        try {
          const startedAt = Number(sessionStorage.getItem(DEMO_REST_START_KEY));
          if (Number.isFinite(startedAt) && startedAt > 0) {
            setResting(true);
            setRestMinShown(Math.floor((Date.now() - startedAt) / 60_000));
            return;
          }
        } catch { /* storage unavailable */ }
        setResting(false);
        setRestMinShown(0);
      } else {
        const mins = restInProgressMin();
        setResting(mins !== null);
        setRestMinShown(mins ?? 0);
      }
    };
    syncRestState();
    const timer = setInterval(syncRestState, 5_000);
    window.addEventListener("focus", syncRestState);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", syncRestState);
    };
  }, [ready, sim]);

  // "Start rest" button on a push notification opens /?action=rest: start the timer straight
  // away so the rider never has to find the button. Demo mode never touches real rest data.
  useEffect(() => {
    if (!ready) return;
    let action: string | null = null;
    try { action = new URLSearchParams(window.location.search).get("action"); } catch { /* ignore */ }
    if (action !== "rest" && action !== "shift") return;
    try { window.history.replaceState(null, "", window.location.pathname); } catch { /* ignore */ }
    if (sim) return;
    if (action === "shift") {
      // "Start shift" on the start-of-shift reminder: one tap from the lock screen, no hunting.
      let open: string | null = null;
      try { open = localStorage.getItem(SHIFT_KEY); } catch { /* ignore */ }
      if (open) return;
      const now = mytNowHM();
      try { localStorage.setItem(SHIFT_KEY, now); } catch { /* ignore */ }
      setShiftStart(now);
      void fetch("/api/event", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ type: "shift_start" }),
      }).catch(() => null);
      return;
    }
    if (restInProgressMin() !== null) return;
    startRest();
    setResting(true);
    setRestMinShown(0);
    setRestNotice({ key: "restStarted" });
    void fetch("/api/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ type: "rest", payload: { source: "push_action" } }),
    }).catch(() => null);
  }, [ready, sim]);

  const load = useCallback(async (simulate: boolean, activeOverride?: string | null) => {
    setFailed(false);
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 15_000);
    /** Fetches /api/today for given coords; falls back to the offline cache. Returns false when it fell back to nothing. */
    const fetchToday = async (c: Coords): Promise<boolean> => {
      let activeFrom = activeOverride;
      if (activeFrom === undefined) {
        try { activeFrom = localStorage.getItem(simulate ? DEMO_SHIFT_KEY : SHIFT_KEY); } catch { activeFrom = null; }
      }
      let restedAt: string | null = null;
      let restedMin: number | null = null;
      const rest = simulate ? null : readRestAtToday();
      if (rest) { restedAt = rest.startHM; restedMin = rest.minutes; }
      try {
        const scenario = simulate ? (prefs.scenario ?? "noon") : null;
        const effectivePrefs = simulate
          ? { ...prefs, area: DEMO_LOCATION.label, useGps: false, experience: scenario === "extreme" ? "new" as const : "mid" as const, ...(scenario === "night" ? { shiftStart: "20:00", shiftEnd: "02:00" } : {}) }
          : prefs;
        const url = todayUrl({ coords: c, simulate, prefs: effectivePrefs, activeFrom, restedAt, restedMin, scenario });
        const res = await fetch(url, { cache: "no-store", headers: { ...authHeaders(), ...(simulate ? {} : localEarningsHeaders()) } });
        if (!res.ok) throw new Error(String(res.status));
        const p = (await res.json()) as TodayPayload;
        lastLoadAt.current = Date.now();
        if (!p.simulated) {
          try { localStorage.setItem(CACHE_KEY, writeCache(p, new Date())); } catch { /* storage full or blocked */ }
        }
        setView({ p, ageMin: p.risk.dataAgeMin, offline: false });
        return true;
      } catch {
        if (simulate) {
          setView(null);
          setFailed(true);
          return false;
        }
        let raw: string | null = null;
        try { raw = localStorage.getItem(CACHE_KEY); } catch { /* blocked */ }
        const cachedView = readCache(raw);
        if (cachedView) setView({ p: cachedView.payload, ageMin: cachedAgeMin(cachedView.payload.risk.dataAgeMin, cachedView.savedAt, new Date()), offline: true });
        else { setView(null); setFailed(true); }
        return false;
      }
    };
    let resolvedCoords: Coords = null;
    let gpsWarnNext = false;
    // Prefer last-known coords immediately; GPS (8s worst case) must never block the first paint.
    const cached = readCachedCoords();
    if (simulate) {
      resolvedCoords = { lat: DEMO_LOCATION.lat, lon: DEMO_LOCATION.lon };
    } else if (prefs.useGps || !prefs.area) {
      if (cached) resolvedCoords = cached;
      const gps = await getLiveCoords();
      if (gps.ok) {
        // GPS improved on the cached guess: reload with precise coords if they differ materially.
        const moved = cached ? Math.abs(cached.lat - gps.lat) > 0.01 || Math.abs(cached.lon - gps.lon) > 0.01 : true;
        resolvedCoords = { lat: gps.lat, lon: gps.lon };
        if (cached && moved) {
          const refreshed = await fetchToday(resolvedCoords);
          if (refreshed) {
            clearTimeout(slowTimer);
            return;
          }
        }
      } else if (!cached) {
        gpsWarnNext = true;
        resolvedCoords = readAreaCoords(prefs.area);
      }
    } else {
      resolvedCoords = readAreaCoords(prefs.area);
    }
    coords.current = resolvedCoords;
    setGpsWarn(gpsWarnNext);
    await fetchToday(resolvedCoords);
    clearTimeout(slowTimer);
  }, [prefs]);

  useEffect(() => {
    if (!ready) return;
    if (sim) setView(null);
    void load(sim);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(sim);
    }, 15 * 60_000);
    const onFocus = () => {
      if (Date.now() - lastLoadAt.current > 5 * 60_000) void load(sim);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, ready, sim]);

  async function toggleShift() {
    const shiftKey = sim ? DEMO_SHIFT_KEY : SHIFT_KEY;
    if (shiftStart) {
      const p0 = view?.p;
      if (p0) {
        if (sim && demoBatteryPct.current === null) demoBatteryPct.current = p0.exposure.pct;
        const minToHM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        // Demo: show a complete example shift on the scenario clock (labelled SIMULATED), because
        // the demo "shift" a judge just tapped lasts seconds. Live: the rider's real times only.
        const demoNight = prefs.scenario === "night";
        setSummary(sim
          ? summarizeShift({
              shiftStartHM: demoNight ? "20:00" : prefs.shiftStart,
              endHM: demoNight ? "02:00" : prefs.shiftEnd,
              rest: p0.plan ? { startHM: p0.plan.restStart, minutes: prefs.restMin } : null,
              plannedRestHM: p0.plan?.restStart ?? null,
              batteryPct: demoBatteryPct.current ?? p0.exposure.pct,
              level: p0.risk.cannotConfirm ? null : p0.risk.level,
            })
          : summarizeShift({
              shiftStartHM: shiftStart,
              endHM: minToHM(p0.nowMin),
              rest: readRestAtToday(),
              plannedRestHM: p0.plan?.restStart ?? null,
              batteryPct: p0.exposure.pct,
              level: p0.risk.cannotConfirm ? null : p0.risk.level,
            }));
      }
      try { localStorage.removeItem(shiftKey); } catch { /* ignore */ }
      setShiftStart(null);
      void load(sim, null);
      if (!sim) await fetch("/api/event", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ type: "shift_end", level: view?.p.risk.level }),
      }).catch(() => null);
    } else {
      setSummary(null);
      if (sim) demoBatteryPct.current = view?.p.exposure.pct ?? null;
      const now = mytNowHM(); // MYT, matching the server’s shift-minute math
      try { localStorage.setItem(shiftKey, now); } catch { /* ignore */ }
      setShiftStart(now);
      void load(sim, now);
      if (!sim) await fetch("/api/event", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ type: "shift_start", level: view?.p.risk.level }),
      }).catch(() => null);
    }
  }

  async function toggleRestTimer() {
    setRestNotice(null);
    if (sim) {
      if (resting) {
        let mins = 0;
        try {
          const startedAt = Number(sessionStorage.getItem(DEMO_REST_START_KEY));
          if (Number.isFinite(startedAt) && startedAt > 0) mins = Math.max(1, Math.floor((Date.now() - startedAt) / 60_000));
          sessionStorage.removeItem(DEMO_REST_START_KEY);
        } catch { /* ignore */ }
        setResting(false);
        setRestMinShown(0);
        setRestNotice({ key: "demoRestEnded", vars: { n: mins } });
      } else {
        try { sessionStorage.setItem(DEMO_REST_START_KEY, String(Date.now())); } catch { /* ignore */ }
        setResting(true);
        setRestMinShown(0);
        setRestNotice({ key: "demoRestStarted" });
      }
      return;
    }

    if (resting) {
      const mins = endRest();
      setResting(false);
      setRestMinShown(0);
      setRestNotice(mins === null
        ? { key: "restTooShort" }
        : { key: "restCredited", vars: { n: mins, pct: Math.min(mins * 3, 100) } });
      void load(false);
    } else {
      startRest();
      setResting(true);
      setRestMinShown(0);
      setRestNotice({ key: "restStarted" });
    }

    void fetch("/api/event", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ type: "rest", level: view?.p.risk.level, hiC: view?.p.risk.hiC }),
    }).catch(() => null);
  }

  const p = view?.p;
  const locState = p?.location.labelState;
  // An unresolvable area must not be presented as the location we actually have weather for.
  const label =
    locState === "unresolved"
      ? t("areaUnresolved", { area: p!.location.label ?? "" }, lang)
      : p
        ? (p.location.label ?? (p.location.source === "gps" ? t("yourLocation", undefined, lang) : prefs.area ?? t("defaultArea", undefined, lang)))
        : "";
  const stale = p ? p.risk.stale || (view?.offline ?? false) : false;
  const shareHref = p
    ? whatsappUrl(shareText({
        lang,
        area: label || (lang === "ms" ? "kawasan saya" : "my area"),
        levelWord: p.risk.cannotConfirm || !p.risk.level ? null : t(LEVEL_KEY[p.risk.level], undefined, lang),
        hiC: p.risk.cannotConfirm ? null : p.risk.hiC,
        restStart: p.plan?.restStart ?? null,
        restEnd: p.plan?.restEnd ?? null,
        url: "https://teduh-xi.vercel.app",
        simulated: p.simulated,
      }))
    : "";

  return (
    <main className="pb-2">
      <header className="flex items-center gap-2 px-3 py-1">
        <span className="flex items-center gap-1.5 text-teduh"><AwningIcon size={26} /><span className="font-[family-name:var(--font-display)] text-[20px]">{t("appName", undefined, lang)}</span></span>
        <button
          type="button"
          aria-pressed={sim}
          onClick={() => setSim(!sim)}
          className={`min-h-9 rounded-full px-3 text-[12px] font-bold ${sim ? "bg-[#FFF4CC] text-[#0F2A23]" : "bg-surface text-ink2 border border-line"}`}
        >
          {sim ? t("demoOn", undefined, lang) : t("demoOff", undefined, lang)}
        </button>
        <span className="ml-auto">{p && <DataAgeChip ageMin={view?.ageMin ?? null} stale={stale} lang={lang} />}</span>
        <button type="button" aria-label={t("settings", undefined, lang)} onClick={() => settings.current?.showModal()} className="grid h-12 w-12 place-items-center rounded-[14px] text-ink2"><GearIcon /></button>
      </header>
      {sim && (
        <section aria-label={t("demoChooseScenario", undefined, lang)} className="mx-3 mb-2 rounded-[16px] bg-surface p-2.5">
          <p className="mb-2 text-[12px] font-bold text-ink2">{t("demoChooseScenario", undefined, lang)}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {DEMO_SCENARIOS.map((scenario) => {
              const selected = (prefs.scenario ?? "noon") === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setView(null);
                    updatePrefs({ ...prefs, demoMode: true, scenario: scenario.id });
                  }}
                  className={`flex min-h-[66px] flex-col items-center justify-center gap-1 rounded-[12px] border px-1 text-center text-[11px] font-bold leading-tight ${selected ? "border-teduh bg-teduh text-white" : "border-line bg-bg text-ink"}`}
                >
                  <span aria-hidden="true"><scenario.Icon size={20} /></span>
                  {t(scenario.label, undefined, lang)}
                </button>
              );
            })}
          </div>
          {selectedScenario?.description && (
            <p className="mt-2 rounded-[10px] bg-bg px-2.5 py-2 text-[12px] leading-snug text-ink2">
              {t(selectedScenario.description, undefined, lang)}
            </p>
          )}
        </section>
      )}
      {!hasSaved && (
        <div className="mx-3 mb-2 space-y-1.5">
          <p className="text-[12px] font-semibold text-ink2">{t("firstRunHint", undefined, lang)}</p>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t("langLabel", undefined, lang)}>
            {([["en", "EN"], ["ms", "BM"]] as const).map(([code, txt]) => (
              <button
                key={code}
                type="button"
                onClick={() => updatePrefs({ ...prefs, lang: code })}
                className={`min-h-12 rounded-[12px] border text-[13px] font-bold ${lang === code ? "border-teduh bg-teduh-soft text-teduh" : "border-line bg-surface text-ink"}`}
              >
                {txt}
              </button>
            ))}
          </div>
          <Link href="/mula" className="flex min-h-12 items-center justify-between rounded-[14px] bg-teduh-soft px-3 py-1.5 text-[13px] font-semibold text-teduh">
            <span>{t("startSetup", undefined, lang)}</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      )}
      {gpsWarn && p && !p.simulated && (
        <button
          type="button"
          onClick={() => settings.current?.showModal()}
          className="mx-3 mb-2 flex min-h-12 w-[calc(100%-24px)] items-center rounded-[14px] bg-[#FEF6D8] px-3 py-2 text-left text-[12px] font-semibold text-[#9A4B00]"
        >
          {t("areaFallbackNote", { area: label }, lang)}
        </button>
      )}
      {p?.simulated && <p role="status" className="mx-3 mb-2 rounded-[14px] bg-[#FFF4CC] px-3 py-2 text-[13px] font-semibold text-ink">{t("simBanner", undefined, lang)}</p>}
      {view?.offline && <p role="status" className="mx-3 mb-2 rounded-[14px] bg-line px-3 py-2 text-[13px] font-semibold">{t("offlineBanner", undefined, lang)}</p>}
      {p ? (
        <>
          <RiskCard p={p} locationLabel={label} lang={lang} onPickLocation={() => settings.current?.showModal()} />
          {/* Glance order: verdict → when to rest and what it costs → the action → the chart that explains it. */}
          <Stats p={p} lang={lang} shiftEnd={prefs.shiftEnd} />
          <div className="mx-3 mt-2 space-y-1.5">
            <button
              type="button"
              aria-pressed={resting}
              onClick={() => void toggleRestTimer()}
              className={`min-h-12 w-full rounded-[14px] text-[15px] font-bold ${resting ? "border border-[#E9B10A] bg-[#FFF4CC] text-ink" : "bg-teduh text-white"}`}
            >
              {resting ? `${t("restEndBtn", undefined, lang)} · ${restMinShown}m` : t("startRestBtn", undefined, lang)}
            </button>
            {restNotice && <p role="status" className="rounded-[12px] bg-surface px-3 py-2 text-[13px] font-medium text-ink2">{t(restNotice.key, restNotice.vars, lang)}</p>}
            {p.plan && (
              <a href={shareHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center gap-1 text-[13px] font-bold text-teduh underline decoration-teduh/40 underline-offset-2">
                {lang === "ms" ? "Kongsi pelan haba ke group WhatsApp" : "Share today's heat plan to your WhatsApp group"} <span aria-hidden="true">→</span>
              </a>
            )}
          </div>
          <RestStrip p={p} lang={lang} />
          <Tiles p={p} lang={lang} shiftActive={Boolean(shiftStart)} />
          {summary && <ShiftSummaryCard summary={summary} simulated={p.simulated} lang={lang} shareHref={shareHref} onClose={() => setSummary(null)} />}
          <div className="mx-3 mt-2">
            <button
              type="button"
              onClick={() => void toggleShift()}
              className={`min-h-12 w-full rounded-[14px] text-[15px] font-bold ${shiftStart ? "border border-teduh bg-teduh-soft text-teduh" : "bg-teduh text-white"}`}
            >
              {shiftStart ? `${t("shiftEndBtn", undefined, lang)} · ${t("shiftActive", { time: shiftStart }, lang)}` : t("shiftStartBtn", undefined, lang)}
            </button>
          </div>
        </>
      ) : failed ? (
        <div className="mx-3 rounded-[18px] bg-surface p-4">
          <p className="text-[16px] font-semibold">{t("loadFailed", undefined, lang)}</p>
          <button type="button" onClick={() => void load(sim)} className="mt-3 min-h-12 w-full rounded-[14px] bg-teduh font-bold text-white">{t("retry", undefined, lang)}</button>
        </div>
      ) : (
        <div aria-busy="true" aria-label={t("loading", undefined, lang)} className="space-y-2 px-3">
          {/* Structured skeleton: each block mirrors the real card it becomes, so the load
              reads as "TEDUH is preparing your heat picture", not a broken gray page. */}
          <p className="flex items-center gap-2 py-1 text-[13px] font-semibold text-teduh">
            <span aria-hidden="true" className="inline-block h-2 w-2 animate-pulse rounded-full bg-teduh" />
            {t("loadStatus", undefined, lang)}
          </p>
          {/* RiskCard: level word, big temperature, chips, alert strip */}
          <div className="skeleton space-y-3 rounded-[26px] p-4">
            <div className="skeleton-line w-[38%] h-6" />
            <div className="skeleton-line w-[46%] h-12" />
            <div className="flex gap-1.5">
              <div className="skeleton-line h-5 w-20 rounded-full" />
              <div className="skeleton-line h-5 w-16 rounded-full" />
              <div className="skeleton-line h-5 w-24 rounded-full" />
            </div>
            <div className="skeleton-line h-12 w-full rounded-[16px] opacity-70" />
          </div>
          {/* Rehat strip: title + hour columns */}
          <div className="skeleton space-y-2 rounded-[18px] p-3">
            <div className="skeleton-line h-4 w-[45%]" />
            <div className="flex items-end gap-1">
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="skeleton-line flex-1 rounded-t-[3px]" style={{ height: `${16 + ((i * 13) % 30)}px` }} />
              ))}
            </div>
          </div>
          {/* Stats tiles */}
          <div className="grid grid-cols-3 gap-2">
            <div className="skeleton h-[72px] rounded-[16px]" />
            <div className="skeleton h-[72px] rounded-[16px]" />
            <div className="skeleton h-[72px] rounded-[16px]" />
          </div>
          {/* Battery + nearest spot */}
          <div className="grid grid-cols-2 gap-2">
            <div className="skeleton h-[110px] rounded-[18px]" />
            <div className="skeleton h-[110px] rounded-[18px]" />
          </div>
          {slow && (
            <div className="rounded-[18px] bg-surface p-3">
              <p className="text-[14px] font-semibold">{t("slowLoad", undefined, lang)}</p>
              <button type="button" onClick={() => void load(sim)} className="mt-2 min-h-12 w-full rounded-[14px] bg-teduh font-bold text-white">{t("retry", undefined, lang)}</button>
            </div>
          )}
        </div>
      )}
      <SettingsSheet ref={settings} onSaved={() => { coords.current = undefined; void load(sim); }} />
    </main>
  );
}
