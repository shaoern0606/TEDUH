"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { authHeaders } from "@/lib/deviceToken";
import { t } from "@/lib/i18n";
import { posterior, type HourlyRow } from "@/lib/earnings";
import { planRest, type Slot } from "@/lib/rehat";
import { assessRisk } from "@/lib/risk";
import type { TodayPayload } from "@/lib/today";
import { usePrefs } from "@/lib/usePrefs";
import { EarningsCurve } from "@/components/EarningsCurve";
import { RestStrip, RiskCard, Stats, Tiles } from "@/components/TodayParts";

const SYNTHETIC_EARNINGS: HourlyRow[] = [
  { date: "2026-12-01", hour: 11, orders: 2, rm: 13.4 },
  { date: "2026-12-01", hour: 12, orders: 3, rm: 21.0 },
  { date: "2026-12-01", hour: 13, orders: 3, rm: 19.5 },
  { date: "2026-12-01", hour: 14, orders: 1, rm: 5.2 },
  { date: "2026-12-01", hour: 18, orders: 3, rm: 22.8 },
];

const SHIFT_START_MIN = 10 * 60;
const SHIFT_END_MIN = 21 * 60;
const SLOT_MIN = 5;

/**
 * Time-varying simulated weather for the demo: a realistic Klang Valley hot day. Morning warms
 * from 29°C, peaks 34°C at 14:00, cools toward evening — so the rest plan genuinely moves with
 * the heat curve instead of a flat 34°C all day.
 */
function simWeatherAt(hour: number): { tempC: number; rhPct: number; solarWm2: number } {
  const phase = Math.max(0, Math.min(1, (hour - 6) / 8)); // 6:00-14:00 ramp
  const tempC = hour < 14 ? 29 + 5 * phase : Math.max(30, 34 - (hour - 14) * 0.6);
  const rhPct = Math.round(Math.max(52, Math.min(88, 92 - (tempC - 26) * 5)));
  const solarWm2 = hour >= 17 ? 350 : 750;
  return { tempC: Math.round(tempC * 10) / 10, rhPct, solarWm2 };
}

/** Same computation as the production /api/today path, run locally on synthetic inputs. */
function linkedPlan() {
  const post = posterior(SYNTHETIC_EARNINGS);
  const slots: Slot[] = [];
  for (let m = SHIFT_START_MIN; m + SLOT_MIN <= SHIFT_END_MIN; m += SLOT_MIN) {
    const h = Math.floor(m / 60);
    const a = assessRisk({ ...simWeatherAt(h), newWorker: false });
    const rm = post.hours[h].rmPerHour;
    slots.push({ startMin: m, hiC: a.hiC, level: a.level, rmPerHour: rm });
  }
  // demo shows the mid-morning scenario: plan as if "now" is just before the heat builds
  const plan = planRest({ slots, nowMin: 11 * 60 + 30, restMin: 30 });
  return { post, plan };
}

export default function DemoPage() {
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  const [payload, setPayload] = useState<TodayPayload | null>(null);
  const [pushPreview, setPushPreview] = useState(false);
  const [voiceOut, setVoiceOut] = useState<{ transcript: string; replyText: string; source: string; toolTrace: { tool: string }[] } | null>(null);
  const [ocrOut, setOcrOut] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Judge scenarios: one tap switches the whole app state (weather curve + plan + labels).
  const SCENARIOS = [
    { id: "noon", chip: "🔥 Lunch Rush", script: "1pm, Danger 42°C. Rest at the cheap window costs RM3 — not RM20." },
    { id: "rain", chip: "🌧️ Rain Relief", script: "Rain came at 2pm — watch the risk drop and urgency soften." },
    { id: "extreme", chip: "🆕 New Rider", script: "Same day, new rider — TEDUH escalates a full level." },
    { id: "night", chip: "🌙 Night Shift", script: "Night is Low heat — no rest nagging. It stays quiet." },
  ] as const;
  const [scenario, setScenario] = useState<(typeof SCENARIOS)[number]["id"]>("noon");

  useEffect(() => {
    const exp = scenario === "extreme" ? "&exp=new" : "";
    const shift = scenario === "night" ? "&start=20:00&end=02:00" : "&start=10:00&end=21:00";
    void fetch(`/api/today?simulate=${scenario}${exp}${shift}&rest=30&lang=${lang}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: TodayPayload | null) => {
        if (d) setPayload(d);
      })
      .catch(() => null);
  }, [lang, scenario]);

  async function runSampleVoice() {
    setBusy("voice");
    try {
      const res = await fetch("/api/voice/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ text: "bro panas gila, bila boleh rehat?", lang: "ms", mute: true }),
      });
      const d = await res.json().catch(() => null);
      if (d) setVoiceOut(d);
    } finally {
      setBusy(null);
    }
  }

  async function runSampleScreenshot() {
    setBusy("ocr");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 420;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, 640, 420);
        ctx.fillStyle = "#111111";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText("Foodpanda Earnings · SIMULASI", 32, 48);
        ctx.font = "20px monospace";
        ctx.fillText("12:05   RM 6.20", 32, 110);
        ctx.fillText("12:31   RM 5.40", 32, 150);
        ctx.fillText("14:10   RM 4.80", 32, 190);
        ctx.fillText("Total   RM 16.40", 32, 250);
      }
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
      if (!blob) return;
      const fd = new FormData();
      fd.append("image", blob, "simulasi.jpg");
      const res = await fetch("/api/earnings/scan", { method: "POST", headers: authHeaders(), body: fd });
      const d = await res.json().catch(() => null);
      if (res.ok && d) {
        setOcrOut(`ILMU Vision (${d.model}): ${d.rows?.length ?? 0} rows · Sum RM${d.sumRM?.toFixed?.(2) ?? d.sumRM} · sumMatches=${String(d.sumMatches)}`);
      } else {
        setOcrOut(`No AI key (${d?.error ?? "offline"}): synthetic sample 12:05 RM6.20, 12:31 RM5.40, 14:10 RM4.80 (Sum RM16.40).`);
      }
    } finally {
      setBusy(null);
    }
  }

  const { post, plan } = linkedPlan();

  // The payload from the API carries the unpriced (no-earnings) plan; swap in the linked plan so
  // the demo's rest block and the synthetic curve come from one computation.
  const shown = payload && plan
    ? {
        ...payload,
        plan: {
          ...payload.plan!,
          restStart: plan.restStart,
          restEnd: plan.restEnd,
          expectedLossRM: plan.expectedLossRM,
          busyLossRM: payload.plan!.busyLossRM,
          basis: `posterior_${post.days}_days`,
          secondRest: plan.secondRest
            ? { restStart: plan.secondRest.restStart, restEnd: plan.secondRest.restEnd, expectedLossRM: plan.secondRest.expectedLossRM }
            : null,
        },
      }
    : payload;

  return (
    <main className="space-y-3 px-3 pt-4 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="font-[family-name:var(--font-display)] text-[24px]">{t("demoTitle", undefined, lang)}</h1>
        <Link href="/" className="text-[14px] font-bold text-teduh underline">{t("tabToday", undefined, lang)}</Link>
      </div>

      {/* Judge scenario picker — one tap switches the whole simulated state */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Scenarios">
        {SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            aria-pressed={scenario === sc.id}
            onClick={() => setScenario(sc.id)}
            className={`min-h-11 rounded-[14px] border px-3 text-[13px] font-bold ${scenario === sc.id ? "border-teduh bg-teduh text-white" : "border-line bg-surface text-ink"}`}
          >
            {sc.chip}
          </button>
        ))}
      </div>

      <p role="status" className="rounded-[14px] bg-[#FFF4CC] px-3 py-2 text-[14px] font-bold text-[#0F2A23]">
        SIMULASI / SIMULATED — {SCENARIOS.find((x) => x.id === scenario)?.script}
      </p>

      <details className="rounded-[14px] bg-surface p-3">
        <summary className="cursor-pointer text-[13px] font-bold text-teduh">📋 Judge script — 6-step walk-through</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] leading-snug text-ink2">
          <li>Tap 🔥 Lunch Rush → point at the Danger card and the Rest 12:00 · RM3 plan.</li>
          <li>Tap Kenapa? → heat-index math, OSHA band, and the Bateri Bahang explainer.</li>
          <li>Tap 🆕 New Rider → the level escalates to Extreme; the voice tells them to stop.</li>
          <li>Tap 🌧️ Rain Relief → risk drops, the plan softens — honest, not alarmist.</li>
          <li>Tap 🌙 Night Shift → Low heat, no rest nagging — it stays quiet.</li>
          <li>Scroll down: Vision scan, voice sample, and push preview — all under 60 s.</li>
        </ol>
      </details>

      {shown && (
        <>
          <RiskCard p={shown} locationLabel={`SIMULASI · Petaling Jaya`} lang={lang} />
          <RestStrip p={shown} sim={true} onSim={() => undefined} lang={lang} />
          <Stats p={shown} lang={lang} />
          <Tiles p={shown} lang={lang} />
          <p className="rounded-[14px] bg-bg p-3 text-[12px] leading-snug text-ink2">{t("demoLinkedPlan", undefined, lang)}</p>
        </>
      )}

      <section className="space-y-2 rounded-[18px] bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-bold">{t("demoCurveTitle", undefined, lang)}</h2>
          <span className="rounded-full bg-[#FFF4CC] px-2.5 py-0.5 text-[11px] font-bold">SIMULATED</span>
        </div>
        <EarningsCurve hours={post.hours} days={post.days} shiftStart="10:00" shiftEnd="21:00" lang={lang} />
      </section>

      <section className="space-y-2 rounded-[18px] bg-surface p-4">
        <h2 className="text-[16px] font-bold">{t("demoLiveTitle", undefined, lang)}</h2>
        <div className="grid grid-cols-1 gap-2">
          <button type="button" disabled={busy !== null} onClick={() => void runSampleVoice()} className="min-h-12 rounded-[14px] bg-teduh px-3 font-bold text-white">
            {busy === "voice" ? t("demoVoiceBusy", undefined, lang) : t("demoVoiceBtn", undefined, lang)}
          </button>
          <button type="button" disabled={busy !== null} onClick={() => void runSampleScreenshot()} className="min-h-12 rounded-[14px] border border-teduh bg-bg px-3 font-bold text-teduh">
            {busy === "ocr" ? t("demoOcrBusy", undefined, lang) : t("demoOcrBtn", undefined, lang)}
          </button>
          <button type="button" onClick={() => setPushPreview((v) => !v)} className="min-h-12 rounded-[14px] border border-line bg-bg px-3 font-semibold">
            {t("demoPushBtn", undefined, lang)}
          </button>
        </div>

        {pushPreview && (
          <div className="rounded-[14px] border border-[#E2580B] bg-[#FFF4CC] p-3 text-[14px]">
            {t("demoPushBody", undefined, lang)}
          </div>
        )}

        {voiceOut && (
          <div className="rounded-[14px] bg-bg p-3 text-[14px]">
            <p><b>Q:</b> {voiceOut.transcript}</p>
            <p className="mt-1"><b>A ({voiceOut.source}):</b> {voiceOut.replyText}</p>
            <p className="mt-1 text-[12px] text-ink2">Tools: {voiceOut.toolTrace.map((x) => x.tool).join(", ") || "none"}</p>
          </div>
        )}

        {ocrOut && <p className="rounded-[14px] bg-bg p-3 text-[14px]">{ocrOut}</p>}
      </section>

      <div className="flex justify-between text-[14px] font-semibold text-teduh">
        <Link href="/ai" className="underline">{t("demoLinkAi", undefined, lang)}</Link>
        <Link href="/privasi" className="underline">{t("privacyLink", undefined, lang)}</Link>
      </div>
    </main>
  );
}
