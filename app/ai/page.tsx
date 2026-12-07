"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { t, type UiLang } from "@/lib/i18n";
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

type ModelRow = { feature: string; model: string; ilmu: string; code: string };

const MODEL_MAP_EN: ModelRow[] = [
  { feature: "Earnings screenshot → rows", model: "ilmu-vision-v1.3", ilmu: "Reads order times & RM in JSON mode", code: "Validates HH:MM, RM 1–100, sen sum check, Gamma-Poisson posterior" },
  { feature: "Voice input (Ask TEDUH)", model: "ilmu-asr-v4.2", ilmu: "Transcribes noisy BM/EN/ZH audio", code: "Accepts webm/mp4 ≤ 1 MB, passes language hint" },
  { feature: "Voice tool-calling agent", model: "ilmu-v3.1", ilmu: "Chooses tools & drafts 1–2 sentences", code: "Owns every number, runs hallucination guard, forces 999 on symptoms" },
  { feature: "Alert line & Why?", model: "ilmu-mini-v3.3", ilmu: "Phrases rider-friendly BM/EN copy", code: "Computes NOAA Heat Index, NWS/OSHA category, Rehat Murah & checks guard" },
  { feature: "Spoken reply", model: "ilmu-tts-v2.1", ilmu: "Generates natural mp3 speech", code: "Pronunciation dict (TEDUH, RM), mute & text fallback" },
];

const MODEL_MAP_MS: ModelRow[] = [
  { feature: "Tangkapan skrin pendapatan → baris", model: "ilmu-vision-v1.3", ilmu: "Membaca masa pesanan & RM dalam mod JSON", code: "Sahkan HH:MM, RM 1–100, semakan jumlah sen, posterior Gamma-Poisson" },
  { feature: "Input suara (Tanya TEDUH)", model: "ilmu-asr-v4.2", ilmu: "Transkrip audio BM/EN/ZH yang bising", code: "Terima webm/mp4 ≤ 1 MB, hantar petunjuk bahasa" },
  { feature: "Ejen suara berpanggil-alat", model: "ilmu-v3.1", ilmu: "Pilih alat & draf 1–2 ayat", code: "Kod pegang semua nombor, jalankan pengawal halusinasi, paksa 999 jika ada simptom" },
  { feature: "Ayat amaran & Kenapa?", model: "ilmu-mini-v3.3", ilmu: "Ungkap ayat mesra penghantar BM/EN", code: "Kira Indeks Haba NOAA, kategori NWS/OSHA, Rehat Murah & semak pengawal" },
  { feature: "Jawapan suara", model: "ilmu-tts-v2.1", ilmu: "Jana suara mp3 semula jadi", code: "Kamus sebutan (TEDUH, RM), senyap & teks gantian" },
];

/** /ai page copy. The rider UI offers BM and EN; zh/ta fall back to EN here (judge-facing page). */
const COPY_EN = {
  map: MODEL_MAP_EN,
  thFeature: "Feature",
  thModel: "ILMU model",
  thIlmu: "ILMU's job",
  thCode: "Code's job",
  safeTemplate: "used a checked template",
  safeTemplateNote: "When ILMU is slow, unavailable or the guard rejects a reply, TEDUH shows a pre-checked template instead. Numbers never come from the model.",
  smallSample: "Small sample: under 20 calls in 24 h, so these figures are not yet stable.",
  loading: "Loading…",
  transcript: "Transcript",
  tools: "Tools",
  reply: "Reply",
  facts: "Reference facts: 34°C, 60%, feels like 42.2°C, rest 14:15–14:45, loss RM3.10.",
  pass: "PASS",
  rejected: "REJECTED",
  replacement: "Replacement template",
  evalGuard: "28 adversarial hallucination-guard cases",
  evalOcr: "screenshot OCR accuracy",
  evalAsr: "ASR word-error and intent rate",
};
type Copy = typeof COPY_EN;
const COPY_MS: Copy = {
  map: MODEL_MAP_MS,
  thFeature: "Ciri",
  thModel: "Model ILMU",
  thIlmu: "Peranan ILMU",
  thCode: "Peranan Kod",
  safeTemplate: "guna templat tersemak",
  safeTemplateNote: "Bila ILMU lambat, tiada, atau pengawal menolak jawapan, TEDUH papar templat yang sudah disemak. Nombor tidak pernah datang daripada model.",
  smallSample: "Sampel kecil: kurang 20 panggilan dalam 24 jam, jadi angka ini belum stabil.",
  loading: "Memuatkan…",
  transcript: "Transkrip",
  tools: "Alat",
  reply: "Jawapan",
  facts: "Fakta rujukan: 34°C, 60%, terasa 42.2°C, rehat 14:15–14:45, rugi RM3.10.",
  pass: "LULUS",
  rejected: "DITOLAK",
  replacement: "Templat gantian",
  evalGuard: "28 kes adversarial pengawal halusinasi",
  evalOcr: "ketepatan OCR tangkapan skrin",
  evalAsr: "kadar ralat perkataan & intent ASR",
};
const copyFor = (lang: UiLang): Copy => (lang === "ms" ? COPY_MS : COPY_EN);

export default function AiPage() {
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  const c = copyFor(lang);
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
      <Link href="/how" className="flex min-h-12 items-center justify-between rounded-[14px] bg-teduh px-4 text-[14px] font-bold text-white">
        <span>{lang === "ms" ? "Lihat semua model, saluran data & seni bina" : "See every model, pipeline & the architecture"}</span><span aria-hidden="true">→</span>
      </Link>

      <section className="rounded-[18px] bg-surface p-3.5">
        <h2 className="text-[16px] font-bold">{t("aiIntroTitle", undefined, lang)}</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-bg font-bold text-ink2">
              <tr>
                <th className="p-2">{c.thFeature}</th>
                <th className="p-2">{c.thModel}</th>
                <th className="p-2">{c.thIlmu}</th>
                <th className="p-2">{c.thCode}</th>
              </tr>
            </thead>
            <tbody>
              {c.map.map((m) => (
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
            <div className="rounded-[12px] bg-bg p-2.5"><b>{stats.stats.fallbackRatePct}%</b> {c.safeTemplate}</div>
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
          <p className="text-[14px] text-ink2">{c.loading}</p>
        )}
        {stats && (
          <p className="text-[12px] leading-snug text-ink2">
            {c.safeTemplateNote}
            {stats.stats.calls < 20 && <> {c.smallSample}</>}
          </p>
        )}
        {stats?.lastVoiceTurn && (
          <div className="rounded-[12px] bg-bg p-3 text-[13px]">
            <p className="font-bold">{t("aiLastTurn", undefined, lang)}</p>
            <p>{c.transcript}: {stats.lastVoiceTurn.transcript ?? "–"}</p>
            <p>{c.tools}: {stats.lastVoiceTurn.toolTrace?.map((x) => x.tool).join(", ") ?? "–"}</p>
            <p>{c.reply} ({stats.lastVoiceTurn.source ?? "–"}): {stats.lastVoiceTurn.replyText ?? "–"}</p>
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-[18px] bg-surface p-3.5">
        <h2 className="text-[16px] font-bold">{t("aiGuardTitle", undefined, lang)}</h2>
        <p className="text-[13px] text-ink2">{c.facts}</p>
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
            <p className="font-bold">{guardRes.ok ? c.pass : `${c.rejected}: ${guardRes.reason}`}</p>
            {!guardRes.ok && <p className="mt-1 text-ink">{c.replacement}: {guardRes.template}</p>}
          </div>
        )}
      </section>

      <section className="space-y-1.5 rounded-[18px] bg-surface p-3.5 text-[14px]">
        <h2 className="text-[16px] font-bold">{t("aiEvalTitle", undefined, lang)}</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink2">
          <li><code>eval/guard_eval.ts</code> — {c.evalGuard}</li>
          <li><code>eval/ocr_eval.ts</code> — {c.evalOcr} (<code>eval/fixtures/ocr/</code>)</li>
          <li><code>eval/asr_eval.ts</code> — {c.evalAsr} (<code>eval/fixtures/asr/</code>)</li>
          <li><code>prompts/vision-earnings.v1.md</code>, <code>agent.v1.md</code>, <code>alert.v1.md</code>, <code>explain.v1.md</code></li>
        </ul>
      </section>
    </main>
  );
}
