"use client";
import { useEffect, useRef, useState } from "react";
import { authHeaders } from "@/lib/deviceToken";
import { hourlyTotals, normaliseTime, posterior, validateOrders, type HourlyRow, type HourPosterior } from "@/lib/earnings";
import { t, type UiLang } from "@/lib/i18n";
import { compressImageToJpeg } from "@/lib/imageCompress";
import { formatRM } from "@/lib/todayView";
import { usePrefs } from "@/lib/usePrefs";
import { EarningsCurve } from "@/components/EarningsCurve";
import { EarningsTable, type EditableRow } from "@/components/EarningsTable";
import { DEMO_EARNING_SAMPLES, DEMO_EARNINGS } from "@/lib/demo";

const LOCAL_EARNINGS_KEY = "teduh.earnings";
const LOCAL_DEMO_EARNINGS_KEY = "teduh.demo.earnings";

function DemoEarningsScreenshot({ sample, lang }: { sample: (typeof DEMO_EARNING_SAMPLES)[number]; lang: UiLang }) {
  return (
    <div aria-label={t("demoSelectedAlt", undefined, lang)} className="w-full max-w-[360px] overflow-hidden rounded-[14px] border border-line bg-white text-[#17362c] shadow-sm">
      <div className="bg-[#265e50] px-3 py-2 text-white">
        <b className="block text-[11px] tracking-wide">{t("demoEarningsHeader", undefined, lang)}</b>
        <span className="block text-[9px] text-[#d7f3e7]">{t("demoOrderHistory", undefined, lang)}</span>
      </div>
      <div className="flex justify-between bg-[#f3f7f5] px-3 py-1.5 text-[10px] font-bold uppercase text-ink2">
        <span>{t("timeCol", undefined, lang)}</span><span>{t("demoFare", undefined, lang)}</span>
      </div>
      <div className="divide-y divide-line px-3">
        {sample.rows.map((row, index) => (
          <div key={`${row.time}-${index}`} className="flex justify-between py-1.5 font-mono text-[12px]">
            <span>{row.time}</span>
            <span className={row.lowConfidence ? "font-bold text-[#9a4b00]" : ""}>
              {row.lowConfidence ? "RM8.?0" : `RM${row.amountRM}`}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between border-t border-line bg-[#f3f7f5] px-3 py-2 text-[10px] font-bold">
        <span>{sample.screenTotalRM === null ? t("demoTotalNotShown", undefined, lang) : t("demoTodayTotal", undefined, lang)}</span>
        {sample.screenTotalRM !== null && <span className="text-teduh">RM{sample.screenTotalRM.toFixed(2)}</span>}
      </div>
    </div>
  );
}

function nextId() {
  return Math.random().toString(36).slice(2, 9);
}

export default function PendapatanPage() {
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" }));
  const [platform, setPlatform] = useState<string | null>(null);
  const [screenTotalRM, setScreenTotalRM] = useState<number | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState<"prepared" | "saved" | "failed" | null>(null);
  const [dateWarning, setDateWarning] = useState<string | null>(null);
  const [selectedDemoSample, setSelectedDemoSample] = useState<string | null>(null);
  const [curve, setCurve] = useState<{ hours: HourPosterior[]; days: number }>({ hours: posterior([]).hours, days: 0 });

  useEffect(() => {
    try {
      const key = prefs.demoMode ? LOCAL_DEMO_EARNINGS_KEY : LOCAL_EARNINGS_KEY;
      const raw = localStorage.getItem(key);
      if (raw) {
        const local = JSON.parse(raw) as HourlyRow[];
        if (Array.isArray(local) && local.length > 0) {
          const p = posterior(local);
          setCurve({ hours: p.hours, days: p.days });
          if (prefs.demoMode) return;
        }
      }
    } catch { /* ignore */ }

    if (prefs.demoMode) {
      const p = posterior(DEMO_EARNINGS);
      setCurve({ hours: p.hours, days: p.days });
      return;
    }

    void fetch("/api/earnings/save", { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { posterior?: HourPosterior[]; days?: number } | null) => {
        if (d?.posterior && (d.days ?? 0) > 0) {
          setCurve({ hours: d.posterior, days: d.days ?? 0 });
        }
      })
      .catch(() => null);
  }, [prefs.demoMode]);

  // Unsaved rows are a draft: warn before the tab close/refresh would silently discard them.
  useEffect(() => {
    const hasDraft = rows.length > 0;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasDraft) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [rows.length]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    setScanning(true);
    try {
      const blob = await compressImageToJpeg(file, 1600, 0.8);
      const fd = new FormData();
      fd.append("image", blob, "earnings.jpg");
      const res = await fetch("/api/earnings/scan", { method: "POST", headers: authHeaders(), body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !Array.isArray(data.rows)) {
        const reason: string | undefined = data?.error;
        const msgKey =
          reason === "unconfigured" ? "noAiManual"
          : reason === "rate_limited" ? "scanRateLimited"
          : reason === "image_too_large" ? "scanTooLarge"
          : reason === "unsupported_mime" ? "scanBadType"
          : "scanFailed";
        setNotice(t(msgKey, undefined, lang));
        if (rows.length === 0) addRow();
        return;
      }
      setPlatform(typeof data.platform === "string" ? data.platform : null);
      if (typeof data.date === "string") {
        setDate(data.date);
        // OCR date sanity: a date older than yesterday is likely a misread; flag it, keep the value.
        const todayMY = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
        const yesterdayMY = new Date(Date.now() - 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
        setDateWarning(data.date !== todayMY && data.date !== yesterdayMY ? data.date : null);
      }
      setScreenTotalRM(typeof data.screenTotalRM === "number" ? data.screenTotalRM : null);
      const parsed: EditableRow[] = data.rows.map((r: { time?: string; amountRM?: number; lowConfidence?: boolean }) => ({
        id: nextId(),
        // Convert printed 12-hour times ("11:10 PM") to 24-hour immediately — the table shows
        // strict HH:MM, so riders never see red rows for a format the app already understands.
        time: normaliseTime(String(r.time ?? "")) ?? String(r.time ?? ""),
        amountRM: Number.isFinite(Number(r.amountRM)) ? Number(r.amountRM).toFixed(2) : "",
        lowConfidence: Boolean(r.lowConfidence),
      }));
      setRows(parsed.length > 0 ? parsed : [{ id: nextId(), time: "12:00", amountRM: "", lowConfidence: false }]);
      if (parsed.length === 0) setNotice(t("scanFailed", undefined, lang));
    } catch {
      setNotice(t("scanFailed", undefined, lang));
      if (rows.length === 0) addRow();
    } finally {
      setScanning(false);
    }
  }

  function addRow() {
    setRows((xs) => [...xs, { id: nextId(), time: "12:00", amountRM: "", lowConfidence: false }]);
  }

  function chooseDemoSample(sampleId: string) {
    const sample = DEMO_EARNING_SAMPLES.find((x) => x.id === sampleId);
    if (!sample) return;
    const sampleDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
    const rowsFromDemo: EditableRow[] = sample.rows.map((row) => ({ ...row, id: nextId() }));
    setSelectedDemoSample(sample.id);
    setDate(sampleDate);
    setPlatform("demo-screenshot");
    setScreenTotalRM(sample.screenTotalRM);
    setRows(rowsFromDemo);
    setNotice(null);
    setDemoNotice("prepared");
  }

  function updateRow(id: string, field: "time" | "amountRM", val: string) {
    setRows((xs) => xs.map((r) => (r.id === id ? { ...r, [field]: val, lowConfidence: field === "amountRM" ? false : r.lowConfidence } : r)));
  }

  function removeRow(id: string) {
    setRows((xs) => xs.filter((r) => r.id !== id));
  }

  // RM0 rows are cancelled orders shown on the screen — not income. They validate cleanly
  // (no red row) and are excluded from the saved payload.
  const orderRows = rows
    .map((r) => ({ time: r.time.trim(), amountRM: Number(r.amountRM) }))
    .filter((r) => r.amountRM > 0);
  const check = validateOrders(orderRows, screenTotalRM ?? undefined);
  // Smart mismatch hint: when the screen total differs by a small amount, find the single row
  // that, adjusted by the difference, would make the sum match — that row is the likely OCR misread.
  const diffHint = (() => {
    if (screenTotalRM === null || !Number.isFinite(screenTotalRM)) return null;
    const diffSen = Math.round(screenTotalRM * 100) - Math.round(check.sumRM * 100);
    if (diffSen === 0 || Math.abs(diffSen) > 500) return null;
    const uncertainIndex = rows.findIndex((row) => row.lowConfidence);
    const candidateIndexes = Array.from({ length: orderRows.length }, (_, i) => i)
      .sort((a, b) => (a === uncertainIndex ? -1 : b === uncertainIndex ? 1 : a - b));
    for (const i of candidateIndexes) {
      const a = orderRows[i].amountRM;
      if (!Number.isFinite(a)) continue;
      const adjusted = a + diffSen / 100;
      if (adjusted < 1 || adjusted > 100) continue;
      const others = orderRows.filter((_, j) => j !== i).reduce((s2, r2) => s2 + (Number.isFinite(r2.amountRM) ? Math.round(r2.amountRM * 100) : 0), 0);
      if (others + Math.round(adjusted * 100) === Math.round(screenTotalRM * 100)) {
        return { index: i, amount: (Math.round(adjusted * 100) / 100).toFixed(2), diff: `RM${(Math.abs(diffSen) / 100).toFixed(2)}` };
      }
    }
    return null;
  })();

  async function saveAll() {
    if (rows.length === 0 || check.errors.length > 0 || rows.some((row) => row.lowConfidence)) return;
    setSaving(true);
    setNotice(null);
    setDemoNotice(null);
    try {
      if (prefs.demoMode) {
        const hourly = hourlyTotals(orderRows).map((row) => ({ date, ...row }));
        try {
          const raw = localStorage.getItem(LOCAL_DEMO_EARNINGS_KEY);
          const previous: HourlyRow[] = raw ? JSON.parse(raw) : [];
          const merged = [...previous.filter((row) => row.date !== date), ...hourly];
          localStorage.setItem(LOCAL_DEMO_EARNINGS_KEY, JSON.stringify(merged));
          const p = posterior(merged);
          setCurve({ hours: p.hours, days: p.days });
          setDemoNotice("saved");
          setRows([]);
        } catch {
          setDemoNotice("failed");
        }
        return;
      }
      const res = await fetch("/api/earnings/save", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ date, rows: orderRows }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        let localWriteOk = true;
        if (Array.isArray(data.hourly)) {
          try {
            const prevRaw = localStorage.getItem(LOCAL_EARNINGS_KEY);
            const prev: HourlyRow[] = prevRaw ? JSON.parse(prevRaw) : [];
            const filtered = prev.filter((x) => x.date !== date);
            const merged = [...filtered, ...(data.hourly as HourlyRow[])];
            localStorage.setItem(LOCAL_EARNINGS_KEY, JSON.stringify(merged));
            const p = posterior(merged);
            setCurve({ hours: data.saved ? data.posterior : p.hours, days: data.saved ? data.days : p.days });
          } catch {
            // storage blocked or quota exceeded: the data exists nowhere except this page's draft
            localWriteOk = false;
          }
        }
        // Honest status: server-synced vs device-local vs nothing-saved are three different facts.
        if (data.saved) {
          setNotice(t("savedSynced", undefined, lang));
        } else if (localWriteOk) {
          setNotice(t("savedLocal", undefined, lang));
        } else {
          setNotice(t("savedNowhere", undefined, lang));
        }
        // Saved rows are no longer a draft: clear them so the unsaved-draft guard doesn't
        // nag on the next navigation, and the page returns to its saved-data state.
        if (data.saved || localWriteOk) setRows([]);
      } else {
        setNotice(data?.error === "db_error" ? t("saveDbError", undefined, lang) : t("loadFailed", undefined, lang));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="space-y-3 px-3 pt-4 pb-4">
      <h1 className="font-[family-name:var(--font-display)] text-[26px] text-ink">{t("earningsTitle", undefined, lang)}</h1>

      {prefs.demoMode && <>
        <p role="status" className="rounded-[14px] border border-[#eadcae] bg-[#fff8df] px-3 py-2.5 text-[13px] font-medium leading-snug text-ink">{t("demoPickEarnings", undefined, lang)}</p>
        <div className="space-y-2">
          {DEMO_EARNING_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              aria-pressed={selectedDemoSample === sample.id}
              onClick={() => chooseDemoSample(sample.id)}
              className={`flex w-full items-center gap-3 rounded-[16px] border p-2 text-left transition-colors ${selectedDemoSample === sample.id ? "border-2 border-teduh bg-teduh-soft" : "border-line bg-surface"}`}
            >
              <span className="w-[42%] shrink-0"><DemoEarningsScreenshot sample={sample} lang={lang} /></span>
              <span className="min-w-0">
                <b className="block text-[14px]">{t(sample.id === "sample-1" ? "demoSample1" : sample.id === "sample-2" ? "demoSample2" : "demoSample3", undefined, lang)}</b>
                <span className="mt-1 block text-[12px] leading-snug text-ink2">{t(sample.id === "sample-1" ? "demoSample1Caption" : sample.id === "sample-2" ? "demoSample2Caption" : "demoSample3Caption", undefined, lang)}</span>
              </span>
            </button>
          ))}
        </div>
      </>}

      {!prefs.demoMode && <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => camRef.current?.click()} className="min-h-12 rounded-[14px] bg-teduh px-3 text-[15px] font-bold text-white">
          {t("takePhoto", undefined, lang)}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="min-h-12 rounded-[14px] border border-teduh bg-surface px-3 text-[15px] font-bold text-teduh">
          {t("uploadImage", undefined, lang)}
        </button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ""; }} />
      </div>}

      {!prefs.demoMode && <p className="text-[13px] text-ink2">{t("cropTip", undefined, lang)}</p>}

      {scanning && <p role="status" className="rounded-[14px] bg-teduh-soft px-3 py-2 text-[14px] font-semibold text-teduh">{t("scanLoading", undefined, lang)}</p>}
      {(notice || demoNotice) && <p role="status" className="rounded-[14px] bg-[#FEF6D8] px-3 py-2 text-[14px] font-semibold text-ink">{demoNotice ? t(demoNotice === "prepared" ? "demoPreparedResult" : demoNotice === "saved" ? "demoSavedLocal" : "demoSaveFailed", undefined, lang) : notice}</p>}

      {rows.length > 0 && (
        <section className="space-y-2 rounded-[18px] bg-surface p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-bold">{t("scanResultTitle", undefined, lang)}{platform && platform !== "unknown" ? ` · ${platform === "demo-screenshot" ? t("demoSampleResult", undefined, lang) : platform}` : ""}</h2>
            <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setDateWarning(null); }} className="rounded-[10px] border border-line bg-bg px-2 py-1 text-[13px]" />
          </div>

          {dateWarning && (
            <p role="status" className="rounded-[12px] bg-[#FEF6D8] px-3 py-2 text-[13px] font-semibold text-[#9A4B00]">
              {t("scanDateWarning", { date: dateWarning }, lang)}
            </p>
          )}
          <EarningsTable rows={rows} onChange={updateRow} onRemove={removeRow} lang={lang} />

          <p className={`rounded-[12px] px-3 py-2 text-[13px] font-semibold ${check.sumMatches === false ? "bg-[#FEF6D8] text-[#9A4B00]" : "bg-teduh-soft text-teduh"}`}>
            {check.sumMatches === true
              ? t("sumMatched", { rm: formatRM(check.sumRM) ?? `RM${check.sumRM}` }, lang)
              : check.sumMatches === false && screenTotalRM !== null
                ? t("sumMismatch", { sum: formatRM(check.sumRM) ?? "", screen: formatRM(screenTotalRM) ?? "" }, lang)
                : t("sumNoTotal", { rm: formatRM(check.sumRM) ?? `RM${check.sumRM}` }, lang)}
          </p>

          {check.errors.length > 0 && (
            <div role="alert" className="text-[13px] font-semibold text-[#C21F1F]">
              <p>{t("invalidRowsHint", undefined, lang)}</p>
              <ul className="mt-1 list-disc pl-4 font-normal">
                {check.errors.slice(0, 5).map((e) => (
                  <li key={`${e.index}-${e.field}`}>
                    {t("tableRow", undefined, lang)} #{e.index + 1}: {e.field === "time" ? t("timeCol", undefined, lang) : t("rmCol", undefined, lang)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {diffHint && check.errors.length === 0 && (
            <button
              type="button"
              onClick={() => updateRow(rows[diffHint.index].id, "amountRM", diffHint.amount)}
              className="min-h-12 w-full rounded-[14px] border border-teduh bg-teduh-soft px-3 text-[13px] font-bold text-teduh"
            >
              {t("diffHint", { diff: diffHint.diff, row: diffHint.index + 1, amount: diffHint.amount }, lang)}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={addRow} className="min-h-12 rounded-[14px] border border-line bg-bg font-semibold text-ink">
              {t("addManualRow", undefined, lang)}
            </button>
            <button type="button" disabled={saving || check.errors.length > 0 || rows.some((row) => row.lowConfidence)} onClick={() => void saveAll()} className="min-h-12 rounded-[14px] bg-teduh font-bold text-white disabled:opacity-50">
              {t("saveEarnings", undefined, lang)}
            </button>
          </div>
        </section>
      )}

      {rows.length === 0 && !prefs.demoMode && (
        <>
          <section className="rounded-[18px] bg-surface p-3.5">
            <h2 className="text-[15px] font-bold">{t("earningsWhyTitle", undefined, lang)}</h2>
            <p className="mt-1 text-[13px] leading-snug text-ink2">{t("earningsWhyBody", undefined, lang)}</p>
          </section>
          <button type="button" onClick={addRow} className="min-h-12 w-full rounded-[14px] border border-line bg-surface font-semibold text-teduh">
            {t("addManualRow", undefined, lang)}
          </button>
        </>
      )}

      <EarningsCurve hours={curve.hours} days={curve.days} shiftStart={prefs.shiftStart} shiftEnd={prefs.shiftEnd} lang={lang} />
    </main>
  );
}
