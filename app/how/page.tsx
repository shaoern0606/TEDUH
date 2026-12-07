"use client";
// /how — "How TEDUH works": architecture, every model (ILMU + statistical), pipelines, live status,
// measured evaluation, tech stack and sources. Every number on this page is either computed live,
// produced by a script in this repo, or explicitly labelled SIMULATED / NOT YET MEASURED.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BAND_EDGE_C, bandFor, heatIndexC, LEVEL_LABEL, type Level } from "@/lib/risk";
import { DRAIN_PCT_PER_MIN, RECHARGE_PCT_PER_MIN } from "@/lib/exposure";
import { PRIOR_ALPHA, PRIOR_BETA } from "@/lib/earnings";
import { usePrefs } from "@/lib/usePrefs";
import { AwningIcon } from "@/components/icons";

type Health = { ok: boolean; db: "ok" | "error" | "unconfigured"; ilmu: "configured" | "unconfigured"; time: string };
type Stats = { configured: boolean; stats: { calls: number; p50Ms: number | null; p95Ms: number | null; fallbackRatePct: number } };

const LEVEL_HEX: Record<Level, string> = { low: "#2E9E5B", caution: "#E9B10A", high: "#E2580B", very_high: "#C21F1F" };

const SECTIONS = [
  ["principle", "Principle"],
  ["architecture", "Architecture"],
  ["live", "Live status"],
  ["models", "Models"],
  ["pipelines", "Pipelines"],
  ["try", "Try the math"],
  ["evaluation", "Evaluation"],
  ["stack", "Tech stack"],
  ["privacy", "Privacy"],
  ["sources", "Sources"],
] as const;

const ILMU_MODELS = [
  { model: "ilmu-vision-v1.3", job: "Reads order times and RM from an earnings screenshot (JSON mode).", guard: "Code validates HH:MM, RM 1–100, the sen-sum against the screen total, flags low-confidence rows; the image is processed in memory and never stored.", where: "Earnings → Take photo / Upload" },
  { model: "ilmu-asr-v4.2", job: "Speech-to-text for noisy, code-switched BM/EN/ZH questions.", guard: "webm/mp4 ≤ 1 MB, ≤ 15 s, language hint; typed input always available.", where: "Ask TEDUH → Hold to talk" },
  { model: "ilmu-v3.1", job: "Tool-calling agent: decides which tool answers the question and drafts 1–2 sentences.", guard: "Tools return computed facts (get_risk, get_rehat_plan, find_spot, log_event, open_unwell); every reply passes the hallucination guard; symptom words force the 999 path.", where: "Ask TEDUH" },
  { model: "ilmu-mini-v3.3", job: "Phrases the alert line and the Why? explanation in plain BM/EN.", guard: "Numbers come from code; guard rejects invented numbers, downplaying, contradictions; a checked template is used on any failure.", where: "Today → alert line, Why?" },
  { model: "ilmu-tts-v2.1", job: "Speaks the reply so a rider can listen with eyes on the road.", guard: "Pronunciation dictionary (TEDUH, RM), mute toggle, text always shown.", where: "Ask TEDUH → spoken reply" },
];

const STAT_MODELS = [
  {
    name: "NOAA / NWS Heat Index",
    kind: "Physiological regression",
    what: "Feels-like temperature from air temperature and humidity: Rothfusz regression with the NWS low/high-humidity adjustments, simple formula below 80 °F.",
    detail: `Bands (NWS categories quoted by OSHA): Caution ≥ ${BAND_EDGE_C.caution} °C · Danger ≥ ${BAND_EDGE_C.high} °C · Extreme ≥ ${BAND_EDGE_C.very_high} °C.`,
    file: "lib/risk.ts",
  },
  {
    name: "Bounded escalation",
    kind: "Rule model",
    what: "At most one level up: strong sun (≥ 600 W/m²) within 2 °C of the next band, and/or a rider in their first 2 weeks (not yet acclimatised).",
    detail: "Never stacks. The reason is shown on the card (e.g. “Strong sun”).",
    file: "lib/risk.ts",
  },
  {
    name: "Gamma–Poisson earnings model",
    kind: "Bayesian (conjugate) model",
    what: `Orders per hour ~ Poisson(λ_h), λ_h ~ Gamma(α₀ = ${PRIOR_ALPHA}, β₀ = ${PRIOR_BETA}). After the rider's own data: α_h = α₀ + orders_h, β_h = β₀ + days_h; expected RM/h = (α_h / β_h) × mean fare.`,
    detail: "Learns each rider's busy hours from day one; hours never recorded stay unknown (not RM 0) so they can't be mistaken for cheap rest.",
    file: "lib/earnings.ts",
  },
  {
    name: "Rehat Murah optimiser",
    kind: "Constrained optimisation",
    what: "Searches every rest block inside the Danger window and picks the one with the lowest expected RM lost; a second rest is spaced ≥ 60 min.",
    detail: "Safety first: only blocks inside high-heat windows are ranked; with no earnings it falls back to the hottest hour.",
    file: "lib/rehat.ts",
  },
  {
    name: "Heat Battery (exposure index)",
    kind: "Heuristic state model",
    what: `Drains per 15 min: Caution −${DRAIN_PCT_PER_MIN.caution * 15}%, Danger −${DRAIN_PCT_PER_MIN.high * 15}%, Extreme −${DRAIN_PCT_PER_MIN.very_high * 15}%; recharges +${RECHARGE_PCT_PER_MIN}% per minute of actual rest.`,
    detail: "Shown as words (OK / Warm / Tired / Drained), not a body measurement.",
    file: "lib/exposure.ts",
  },
  {
    name: "Data-age honesty",
    kind: "Rule model",
    what: "Weather ≤ 30 min old is fresh; older is flagged; > 60 min shows “cannot confirm” instead of a risk level.",
    detail: "Offline: last plan shown with its age.",
    file: "lib/dataAge.ts",
  },
  {
    name: "Alert policy",
    kind: "Rule model (anti-fatigue)",
    what: "Alerts on rise to Danger/Extreme, 0–15 min before the best rest, and when the forecast moves the rest ≥ 30 min. Max 6 per shift (Extreme exempt), none after a logged rest, 10-min cooldown.",
    detail: "Forgotten shifts close themselves; one start-of-shift reminder a day.",
    file: "lib/pushCheck.ts · lib/shiftGuard.ts",
  },
  {
    name: "Monte Carlo policy simulation",
    kind: "Stochastic simulation (SIMULATED)",
    what: "10,000 simulated shifts (seed 42, 15-min slots, 10:00–21:00) compare no planned rest, a fixed 1 pm rest, and Rehat Murah.",
    detail: "Evidence for the design, not field results. Script and CSV are in the repo.",
    file: "analysis/monte_carlo_rehat_murah.py",
  },
];

const MC = [
  { policy: "No planned rest", forced: 0.835, lost: 6.18, minExp: 6.6 },
  { policy: "Fixed 1 pm rest", forced: 0.709, lost: 8.59, minExp: 11.4 },
  { policy: "TEDUH Rehat Murah", forced: 0.537, lost: 7.04, minExp: 19.0 },
];

const PIPELINES: { title: string; steps: string[] }[] = [
  { title: "1 · Heat risk (every load, every 15 min for alerts)", steps: ["GPS (~100 m) or saved area", "Open-Meteo hourly forecast (cached 10 min per ~1 km grid)", "NOAA Heat Index per hour", "NWS/OSHA band + bounded escalation", "Data-age check", "Risk card · hourly strip"] },
  { title: "2 · Earnings → personal cost curve", steps: ["Screenshot (resized ≤ 1600 px on the phone)", "ILMU Vision → JSON rows", "Validator (times, RM, sen-sum, low-confidence)", "Rider confirms / edits", "Hourly totals (image discarded)", "Gamma–Poisson posterior per hour"] },
  { title: "3 · Rehat Murah decision", steps: ["Hourly heat levels in the shift", "Expected RM per 15-min slot", "Rank rest blocks inside Danger", "Cheapest block (+ spaced second rest)", "Nearest shade (verified first, then OSM)", "“Rest 14:00 · ~RM5.04 · Shade 410 m”"] },
  { title: "4 · Ask TEDUH (voice)", steps: ["Hold to talk (≤ 15 s)", "ILMU ASR", "ILMU agent picks a tool", "Tool returns computed facts", "Hallucination guard", "ILMU TTS + text"] },
  { title: "5 · Alerts without opening the app", steps: ["GitHub Actions cron, every 15 min", "Close forgotten shifts · purge logs > 30 days", "Recompute risk + plan per open shift", "Alert policy (cap, cooldown, dedupe, rested)", "Web Push (VAPID) with action buttons", "Start rest / Find shade / Start shift"] },
];

const STACK: [string, string][] = [
  ["App", "Next.js 15 (App Router), React 19, TypeScript, installable PWA with service worker"],
  ["UI", "Tailwind CSS, shadcn/ui, hand-drawn line icons; Archivo Black + Fira Sans; BM/EN"],
  ["AI", "ILMU API (YTL AI Labs) through the OpenAI-compatible SDK: 5 models above"],
  ["Data", "Supabase Postgres with row-level security (service role only), anonymous device tokens"],
  ["Weather & maps", "Open-Meteo forecast API, OpenStreetMap / Nominatim, Leaflet, Waze & Google Maps deep links"],
  ["Notifications", "Web Push (VAPID, web-push), GitHub Actions cron every 15 min"],
  ["Quality", "Vitest (300+ tests), ESLint, adversarial guard eval, Python Monte Carlo (NumPy)"],
  ["Hosting", "Vercel"],
];

function Section({ id, title, children, kicker }: { id: string; title: string; kicker?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 space-y-3">
      {kicker && <p className="text-[12px] font-bold uppercase tracking-wide text-teduh">{kicker}</p>}
      <h2 className="font-[family-name:var(--font-display)] text-[22px] leading-tight">{title}</h2>
      {children}
    </section>
  );
}

function Badge({ tone, children }: { tone: "ok" | "warn" | "off" | "sim"; children: React.ReactNode }) {
  const cls = { ok: "bg-teduh-soft text-teduh", warn: "bg-[#FDECEC] text-[#A51A1A]", off: "bg-line text-ink2", sim: "bg-[#FFF4CC] text-ink" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{children}</span>;
}

/** Architecture, drawn as a vertical flow so it reads on a 360 px phone. */
function ArchitectureDiagram() {
  const box = (x: number, y: number, w: number, h: number, title: string, sub: string, fill = "#FFFFFF", stroke = "#D5E0DA") => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={fill} stroke={stroke} />
      <text x={x + w / 2} y={y + 22} textAnchor="middle" fontSize={13} fontWeight={700} fill="#0F2A23">{title}</text>
      <text x={x + w / 2} y={y + 40} textAnchor="middle" fontSize={10.5} fill="#4A5F58">{sub}</text>
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, dashed = false) => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0E6B4E" strokeWidth={1.6} strokeDasharray={dashed ? "4 3" : undefined} markerEnd="url(#arr)" />
  );
  return (
    <svg viewBox="0 0 360 470" className="w-full" role="img" aria-label="TEDUH architecture: rider phone PWA talks to Next.js API on Vercel, which uses Open-Meteo, OpenStreetMap, ILMU models and Supabase; a 15-minute cron sends Web Push alerts back to the phone.">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#0E6B4E" /></marker>
      </defs>
      {box(70, 6, 220, 52, "Rider's phone (PWA)", "Today · Earnings · Ask · Map · 999", "#DCEFE6", "#0E6B4E")}
      {arrow(180, 58, 180, 92)}
      {box(40, 94, 280, 66, "Next.js API on Vercel", "/api/today · /api/voice/ask · /api/earnings", "#FFFFFF", "#0E6B4E")}
      <text x={180} y={150} textAnchor="middle" fontSize={10.5} fill="#0E6B4E" fontWeight={700}>Code owns every number</text>
      {arrow(90, 160, 50, 206)}
      {arrow(150, 160, 135, 206)}
      {arrow(210, 160, 225, 206)}
      {arrow(270, 160, 310, 206)}
      {box(4, 208, 86, 62, "Open-Meteo", "hourly forecast")}
      {box(94, 208, 82, 62, "OSM", "shade spots")}
      {box(180, 208, 86, 62, "ILMU ×5", "vision · asr · llm")}
      {box(270, 208, 86, 62, "Supabase", "anon data")}
      {box(40, 306, 280, 56, "GitHub Actions cron · every 15 min", "close shifts · recompute · alert policy", "#FFF4CC", "#E9B10A")}
      {arrow(313, 270, 270, 306, true)}
      {arrow(180, 362, 180, 398)}
      {box(70, 400, 220, 56, "Web Push to lock screen", "Start rest · Find shade · Start shift", "#DCEFE6", "#0E6B4E")}
    </svg>
  );
}

function HeatCalculator() {
  const [t, setT] = useState(34);
  const [rh, setRh] = useState(60);
  const hi = useMemo(() => heatIndexC(t, rh), [t, rh]);
  const lvl = bandFor(hi);
  return (
    <div className="rounded-[18px] bg-surface p-4">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[13px] font-semibold text-ink2">Air temperature <b className="text-ink">{t} °C</b>
          <input type="range" min={24} max={42} step={0.5} value={t} onChange={(e) => setT(Number(e.target.value))} className="mt-2 w-full accent-teduh" />
        </label>
        <label className="text-[13px] font-semibold text-ink2">Humidity <b className="text-ink">{rh}%</b>
          <input type="range" min={30} max={95} step={1} value={rh} onChange={(e) => setRh(Number(e.target.value))} className="mt-2 w-full accent-teduh" />
        </label>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-[14px] p-3 text-white" style={{ background: LEVEL_HEX[lvl] }}>
        <span className="text-[14px] font-semibold">Feels like</span>
        <span className="font-[family-name:var(--font-display)] text-[30px] leading-none">{hi.toFixed(1)} °C</span>
        <span className="text-[14px] font-bold">{LEVEL_LABEL[lvl].en}</span>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-ink2">This is the same function the app and the alert cron use (<code>heatIndexC</code> in <code>lib/risk.ts</code>), running in your browser.</p>
    </div>
  );
}

export default function HowPage() {
  const { prefs } = usePrefs();
  const [health, setHealth] = useState<Health | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [liveErr, setLiveErr] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/health", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/ai-stats", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([h, s]) => {
        if (!alive) return;
        if (h) setHealth(h as Health);
        if (s) setStats(s as Stats);
        if (!h && !s) setLiveErr(true);
      })
      .catch(() => alive && setLiveErr(true));
    return () => { alive = false; };
  }, []);

  return (
    <main className="space-y-8 px-4 pt-4 pb-12">
      <header className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-teduh"><AwningIcon size={24} /><span className="font-[family-name:var(--font-display)] text-[18px]">TEDUH</span></span>
          <Link href="/" className="text-[14px] font-bold text-teduh underline">Today</Link>
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-[30px] leading-[1.05]">How TEDUH works</h1>
        <p className="text-[15px] leading-snug text-ink2">Every model, pipeline and number behind one sentence on a rider’s lock screen: <b className="text-ink">“Rest at 14:00 · costs ~RM5.04 · Shade 410 m.”</b></p>
        {prefs.lang === "ms" && <p className="rounded-[12px] bg-surface px-3 py-2 text-[13px] text-ink2">Halaman teknikal ini dalam Bahasa Inggeris.</p>}
        <nav aria-label="Sections" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-1.5 pb-1">
            {SECTIONS.map(([id, label]) => (
              <li key={id}><a href={`#${id}`} className="inline-flex min-h-9 items-center whitespace-nowrap rounded-full border border-line bg-surface px-3 text-[12px] font-semibold text-ink">{label}</a></li>
            ))}
          </ul>
        </nav>
      </header>

      <Section id="principle" kicker="Design principle" title="AI talks. Math decides.">
        <div className="rounded-[18px] bg-teduh p-4 text-white">
          <p className="text-[15px] leading-snug">Heat risk, rest time and RM cost are computed by transparent formulas and a Bayesian model. ILMU models read screenshots, understand speech and phrase the answer, and a guard rejects any reply that invents a number, downplays danger or contradicts itself.</p>
        </div>
        <ul className="grid grid-cols-3 gap-2 text-center">
          <li className="rounded-[14px] bg-surface p-2"><b className="block font-[family-name:var(--font-display)] text-[20px] text-teduh">5</b><span className="text-[11px] text-ink2">ILMU models</span></li>
          <li className="rounded-[14px] bg-surface p-2"><b className="block font-[family-name:var(--font-display)] text-[20px] text-teduh">8</b><span className="text-[11px] text-ink2">math & statistical models</span></li>
          <li className="rounded-[14px] bg-surface p-2"><b className="block font-[family-name:var(--font-display)] text-[20px] text-teduh">28/28</b><span className="text-[11px] text-ink2">guard test cases correct</span></li>
        </ul>
      </Section>

      <Section id="architecture" kicker="System" title="Architecture">
        <div className="rounded-[18px] bg-bg p-2 ring-1 ring-line"><ArchitectureDiagram /></div>
        <p className="text-[13px] leading-snug text-ink2">The phone never talks to an AI model directly. Every request goes through TEDUH’s API, which computes the facts first and gives models only what they need to phrase or read.</p>
      </Section>

      <Section id="live" kicker="Right now" title="Live status">
        <div className="grid grid-cols-2 gap-2 text-[13px]">
          <div className="rounded-[14px] bg-surface p-3"><p className="text-ink2">ILMU API</p>{health ? (health.ilmu === "configured" ? <Badge tone="ok">Connected</Badge> : <Badge tone="off">Not configured · templates in use</Badge>) : <Badge tone="off">{liveErr ? "Unavailable" : "Checking…"}</Badge>}</div>
          <div className="rounded-[14px] bg-surface p-3"><p className="text-ink2">Database</p>{health ? (health.db === "ok" ? <Badge tone="ok">Connected</Badge> : health.db === "error" ? <Badge tone="warn">Error</Badge> : <Badge tone="off">Not configured · on-device only</Badge>) : <Badge tone="off">{liveErr ? "Unavailable" : "Checking…"}</Badge>}</div>
          <div className="rounded-[14px] bg-surface p-3"><p className="text-ink2">ILMU calls, last 24 h</p><b className="text-[18px]">{stats ? stats.stats.calls : "–"}</b></div>
          <div className="rounded-[14px] bg-surface p-3"><p className="text-ink2">Latency p50 / p95</p><b className="text-[18px]">{stats?.stats.p50Ms ?? "–"} / {stats?.stats.p95Ms ?? "–"} ms</b></div>
        </div>
        <p className="text-[12px] text-ink2">{health ? `Checked ${new Date(health.time).toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" })} MYT. ` : ""}When ILMU is unavailable every feature still works from checked templates; numbers never depend on a model. <Link href="/ai" className="font-semibold text-teduh underline">Test the hallucination guard live →</Link></p>
      </Section>

      <Section id="models" kicker="Models" title="5 ILMU models (YTL AI Labs)">
        <ul className="space-y-2">
          {ILMU_MODELS.map((m) => (
            <li key={m.model} className="rounded-[16px] bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><code className="text-[14px] font-bold text-teduh">{m.model}</code><span className="text-[11px] text-ink2">{m.where}</span></div>
              <p className="mt-1 text-[14px] leading-snug">{m.job}</p>
              <p className="mt-1 text-[12px] leading-snug text-ink2"><b className="text-ink">Code’s check:</b> {m.guard}</p>
            </li>
          ))}
        </ul>
        <h3 className="pt-2 font-[family-name:var(--font-display)] text-[18px]">8 math & statistical models</h3>
        <ul className="space-y-2">
          {STAT_MODELS.map((m) => (
            <li key={m.name} className="rounded-[16px] bg-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-[15px]">{m.name}</b>{m.kind.includes("SIMULATED") ? <Badge tone="sim">{m.kind}</Badge> : <Badge tone="ok">{m.kind}</Badge>}</div>
              <p className="mt-1 text-[14px] leading-snug">{m.what}</p>
              <p className="mt-1 text-[12px] leading-snug text-ink2">{m.detail} <code className="text-[11px]">{m.file}</code></p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="pipelines" kicker="Data flow" title="Pipelines">
        <div className="space-y-3">
          {PIPELINES.map((p) => (
            <div key={p.title} className="rounded-[16px] bg-surface p-3">
              <p className="text-[14px] font-bold">{p.title}</p>
              <ol className="mt-2 space-y-1.5">
                {p.steps.map((s, i) => (
                  <li key={s} className="flex items-start gap-2 text-[13px] leading-snug">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teduh-soft text-[11px] font-bold text-teduh">{i + 1}</span>{s}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      <Section id="try" kicker="Verify it yourself" title="Try the math">
        <HeatCalculator />
      </Section>

      <Section id="evaluation" kicker="Evidence" title="Evaluation & accuracy">
        <div className="overflow-x-auto rounded-[16px] bg-surface">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-bg text-ink2"><tr><th className="p-2">What</th><th className="p-2">Result</th><th className="p-2">Status</th></tr></thead>
            <tbody>
              <tr className="border-t border-line align-top"><td className="p-2">Hallucination guard: 21 bad replies (invented numbers, downplaying, contradictions, mixed language) + 7 good replies that must pass</td><td className="p-2 font-bold">28 / 28 correct (21 blocked, 7 passed)</td><td className="p-2"><Badge tone="ok">Measured</Badge></td></tr>
              <tr className="border-t border-line align-top"><td className="p-2">Automated tests: heat engine, optimiser, posterior, alerts, shifts, privacy</td><td className="p-2 font-bold">300+ passing</td><td className="p-2"><Badge tone="ok">Measured</Badge></td></tr>
              <tr className="border-t border-line align-top"><td className="p-2">Heat Index vs NOAA reference values</td><td className="p-2 font-bold">Unit-tested</td><td className="p-2"><Badge tone="ok">Measured</Badge></td></tr>
              <tr className="border-t border-line align-top"><td className="p-2">Earnings OCR accuracy (ILMU Vision)</td><td className="p-2">Script ready (<code>eval/ocr_eval.ts</code>)</td><td className="p-2"><Badge tone="off">Not yet measured</Badge></td></tr>
              <tr className="border-t border-line align-top"><td className="p-2">Speech word-error rate (ILMU ASR)</td><td className="p-2">Script ready (<code>eval/asr_eval.ts</code>)</td><td className="p-2"><Badge tone="off">Not yet measured</Badge></td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-[12px] leading-snug text-ink2">OCR and speech accuracy need real screenshots and voice clips collected with riders’ consent. We will not publish a number until that data exists.</p>
        <div className="rounded-[16px] bg-surface p-3">
          <div className="flex items-center justify-between gap-2"><p className="text-[14px] font-bold">Monte Carlo: 10,000 simulated shifts</p><Badge tone="sim">SIMULATED</Badge></div>
          <table className="mt-2 w-full text-left text-[12px]">
            <thead className="text-ink2"><tr><th className="py-1">Policy</th><th className="py-1">P(forced stop)</th><th className="py-1">RM lost (mean)</th><th className="py-1">Lowest battery</th></tr></thead>
            <tbody>
              {MC.map((r) => (
                <tr key={r.policy} className={`border-t border-line ${r.policy.startsWith("TEDUH") ? "font-bold text-teduh" : ""}`}>
                  <td className="py-1.5">{r.policy}</td>
                  <td className="py-1.5">
                    <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2 rounded-full bg-current opacity-60" style={{ width: `${r.forced * 48}px` }} />{r.forced.toFixed(3)}</span>
                  </td>
                  <td className="py-1.5">RM{r.lost.toFixed(2)}</td>
                  <td className="py-1.5">{r.minExp.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[12px] leading-snug text-ink2">Rehat Murah cut the chance of a forced, unplanned stop from 0.835 to 0.537 and costs RM1.55 less than a fixed 1 pm break. It costs ~RM0.86 more than not resting at all. That is the price of safety, and we show it. Source: <code>analysis/monte_carlo_rehat_murah.py</code>, <code>mc_results_SIMULATED.csv</code>.</p>
        </div>
      </Section>

      <Section id="stack" kicker="Built with" title="Tech stack">
        <dl className="divide-y divide-line rounded-[16px] bg-surface">
          {STACK.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[96px_1fr] gap-2 p-3 text-[13px]"><dt className="font-bold">{k}</dt><dd className="leading-snug text-ink2">{v}</dd></div>
          ))}
        </dl>
        <p className="text-[12px] leading-snug text-ink2">Built with ILMUcode as the primary coding tool (logged in <code>docs/ilmucode-log.md</code>).</p>
      </Section>

      <Section id="privacy" kicker="By design" title="Privacy & safety">
        <ul className="space-y-1.5 rounded-[16px] bg-surface p-3 text-[13px] leading-snug">
          {[
            "No login, name, phone number, IC or bank details: an anonymous device token only.",
            "Earnings screenshots are read in memory and never stored; only hourly totals are kept.",
            "Saved location is rounded to ~1 km; live requests use ~100 m and are not stored.",
            "Health checklist answers never leave the phone; 999 is always the first thing on screen.",
            "Event logs are deleted after 30 days; “Delete my data” removes everything at once.",
            "Heat Index is not a full occupational heat assessment, and TEDUH is not a medical device. Both are stated in the app.",
          ].map((x) => <li key={x} className="flex gap-2"><span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-teduh" />{x}</li>)}
        </ul>
        <Link href="/privasi" className="inline-block text-[13px] font-semibold text-teduh underline">Full privacy & limits →</Link>
      </Section>

      <Section id="sources" kicker="Resources" title="Sources & credits">
        <ul className="space-y-1.5 text-[13px] leading-snug">
          {[
            ["NOAA / NWS Heat Index equation", "https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml"],
            ["OSHA: using the Heat Index", "https://www.osha.gov/heat-exposure/hazards"],
            ["Open-Meteo forecast API (CC BY 4.0)", "https://open-meteo.com/"],
            ["OpenStreetMap contributors (ODbL)", "https://www.openstreetmap.org/copyright"],
            ["Source code (GitHub)", "https://github.com/shaoern0606/TEDUH"],
          ].map(([label, href]) => (
            <li key={href}><a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-teduh underline decoration-teduh/40 underline-offset-2">{label}</a></li>
          ))}
          <li className="text-ink2">ILMU API by YTL AI Labs · Ministry of Health Malaysia heat-stroke guidance (999)</li>
        </ul>
      </Section>

      <footer className="border-t border-line pt-4 text-[12px] text-ink2">
        TEDUH · built for Malaysian delivery riders · <Link href="/ai" className="underline">AI transparency</Link> · <Link href="/privasi" className="underline">Privacy</Link>
      </footer>
    </main>
  );
}
