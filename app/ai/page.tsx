"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { usePrefs } from "@/lib/usePrefs";

type StatsPayload = {
  configured: boolean;
  stats: {
    calls: number;
    p50Ms: number | null;
    p95Ms: number | null;
    fallbackRatePct: number;
    languages: Record<string, number>;
  };
  lastVoiceTurn: {
    at?: string;
    transcript?: string;
    replyText?: string;
    toolTrace?: { tool: string }[];
    guard?: string;
    source?: string;
  } | null;
};

type GuardResponse = {
  ok: boolean;
  reason?: string;
  fallback?: string;
  template: string;
};

const MODEL_MAP = [
  { feature: "Earnings screenshot → rows", model: "ilmu-vision-v1.3", ilmu: "Reads order times & RM in JSON mode", code: "Validates HH:MM, RM 1–100, sen sum check, Gamma-Poisson posterior" },
  { feature: "Voice input (Mod Tunggu)", model: "ilmu-asr-v4.2", ilmu: "Transcribes noisy BM/EN/ZH audio", code: "Accepts webm/mp4 ≤ 1 MB, passes language hint" },
  { feature: "Voice tool-calling agent", model: "ilmu-v3.1", ilmu: "Chooses tools & drafts 1–2 sentences", code: "Owns every number, runs hallucination guard, forces 999 on symptoms" },
  { feature: "Alert line & Kenapa?", model: "ilmu-mini-v3.3", ilmu: "Phrases rider-friendly BM/EN copy", code: "Computes NOAA Heat Index, NWS/OSHA category, Rehat Murah & checks guard" },
  { feature: "Spoken reply", model: "ilmu-tts-v2.1", ilmu: "Generates natural mp3 speech", code: "Pronunciation dict (TEDUH, RM), mute & text fallback" },
];

export default function AiPage() {
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [testText, setTestText] = useState("Sekarang 45°C, selamat untuk bekerja");
  const [guardRes, setGuardRes] = useState<GuardResponse | null>(null);

  useEffect(() => {
    void fetchStats();
  }, []);

  async function fetchStats() {
    setStatsError(false);
    try {
      const r = await fetch("/api/ai-stats", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const d = (await r.json()) as StatsPayload | null;
      if (d) setStats(d);
      else throw new Error("bad payload");
    } catch {
      setStatsError(true);
    }
  }

  async function runGuardTest() {
    const res = await fetch("/api/ai-stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: testText }),
    });
    const d = (await res.json().catch(() => null)) as GuardResponse | null;
    if (d) setGuardRes(d);
  }

  return (
    <main className="space-y-4 px-3 pt-4 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="font-[family-name:var(--font-display)] text-[24px]">{t("aiTitle", undefined, lang)}</h1>
        <Link href="/" className="text-[14px] font-bold text-teduh underline">{t("tabToday", undefined, lang)}</Link>
      </div>

      <section className="rounded-[18px] bg-surface p-3.5">
        <h2 className="text-[16px] font-bold">{t("aiIntroTitle", undefined, lang)}</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-bg font-bold text-ink2">
              <tr>
                <th className="p-2">Ciri</th>
                <th className="p-2">Model ILMU</th>
                <th className="p-2">Peranan ILMU</th>
                <th className="p-2">Peranan Kod</th>
              </tr>
            </thead>
            <tbody>
              {MODEL_MAP.map((m) => (
                <tr key={m.feature} className="border-t border-line align-top">
                  <td className="p-2 font-semibold">{m.feature}</td>
                  <td className="p-2 font-mono">{m.model}</td>
                  <td className="p-2">{m.ilmu}</td>
                  <td className="p-2">{m.code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2 rounded-[18px] bg-surface p-3.5">
        <h2 className="text-[16px] font-bold">{t("aiStatsTitle", undefined, lang)}</h2>
        {stats ? (
          <div className="grid grid-cols-2 gap-2 text-[14px]">
            <div className="rounded-[12px] bg-bg p-2.5"><b>{stats.stats.calls}</b> {t("aiCalls", undefined, lang)}</div>
            <div className="rounded-[12px] bg-bg p-2.5"><b>{stats.stats.fallbackRatePct}%</b> {t("aiFallbackRate", undefined, lang)}</div>
            <div className="rounded-[12px] bg-bg p-2.5">p50: <b>{stats.stats.p50Ms ?? "–"} ms</b></div>
            <div className="rounded-[12px] bg-bg p-2.5">p95: <b>{stats.stats.p95Ms ?? "–"} ms</b></div>
          </div>
        ) : statsError ? (
          <div className="rounded-[12px] bg-bg p-3 text-[13px]">
            <p className="font-semibold">{t("aiStatsFail", undefined, lang)}</p>
            <button type="button" onClick={() => void fetchStats()} className="mt-2 min-h-12 w-full rounded-[12px] bg-teduh font-bold text-white">
              {t("retry", undefined, lang)}
            </button>
          </div>
        ) : (
          <p className="text-[14px] text-ink2">Memuatkan...</p>
        )}
        {stats?.lastVoiceTurn && (
          <div className="rounded-[12px] bg-bg p-3 text-[13px]">
            <p className="font-bold">{t("aiLastTurn", undefined, lang)}</p>
            <p>Transkrip: {stats.lastVoiceTurn.transcript ?? "–"}</p>
            <p>Alat: {stats.lastVoiceTurn.toolTrace?.map((x) => x.tool).join(", ") ?? "–"}</p>
            <p>Jawapan ({stats.lastVoiceTurn.source ?? "–"}): {stats.lastVoiceTurn.replyText ?? "–"}</p>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-[18px] bg-surface p-3.5">
        <h2 className="text-[16px] font-bold">{t("aiGuardTitle", undefined, lang)}</h2>
        <p className="text-[13px] text-ink2">Fakta rujukan: 34°C, 60%, terasa 42.2°C, rehat 14:15–14:45, rugi RM3.10.</p>
        <textarea
          rows={2}
          value={testText}
          onChange={(e) => setTestText(e.target.value)}
          className="w-full rounded-[12px] border border-line bg-bg p-2.5 text-[14px]"
        />
        <button type="button" onClick={() => void runGuardTest()} className="min-h-12 w-full rounded-[14px] bg-teduh font-bold text-white">
          {t("aiGuardTest", undefined, lang)}
        </button>
        {guardRes && (
          <div className={`rounded-[12px] p-3 text-[14px] ${guardRes.ok ? "bg-teduh-soft text-teduh" : "bg-[#FDECEC] text-[#A51A1A]"}`}>
            <p className="font-bold">{guardRes.ok ? "LULUS (PASS)" : `DITOLAK (REJECTED): ${guardRes.reason}`}</p>
            {!guardRes.ok && <p className="mt-1 text-ink">Templat gantian: {guardRes.template}</p>}
          </div>
        )}
      </section>

      <section className="space-y-1.5 rounded-[18px] bg-surface p-3.5 text-[14px]">
        <h2 className="text-[16px] font-bold">{t("aiEvalTitle", undefined, lang)}</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink2">
          <li><code>eval/guard_eval.ts</code> — 28 kes adversarial pengawal halusinasi</li>
          <li><code>eval/ocr_eval.ts</code> — ketepatan OCR tangkapan skrin (<code>eval/fixtures/ocr/</code>)</li>
          <li><code>eval/asr_eval.ts</code> — kadar ralat perkataan & intent ASR (<code>eval/fixtures/asr/</code>)</li>
          <li><code>prompts/vision-earnings.v1.md</code>, <code>agent.v1.md</code>, <code>alert.v1.md</code>, <code>explain.v1.md</code></li>
        </ul>
      </section>
    </main>
  );
}
