# TEDUH — Architecture & ILMU API Integration

Model IDs, endpoints and prices below were checked against https://docs.ilmu.ai on 3 Dec 2026. **Day-1 task: run `scripts/ilmu-smoke.ts` with your key** to confirm each model answers for your account (`GET /v1/models`).

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 15 (App Router) + TypeScript strict | UI + API in one repo, Vercel-native |
| UI | Tailwind CSS + shadcn/ui | fast, accessible |
| PWA | custom `public/sw.js` + `manifest.webmanifest` | installable, offline shell, push |
| DB | Supabase Postgres | free tier, SQL |
| Weather | Open-Meteo forecast + archive (no key) | hourly temp, RH, radiation, rain |
| AI | ILMU API, OpenAI-compatible, `https://api.ilmu.ai/v1` | vision, ASR, TTS, agent |
| SDK | `openai` npm package pointed at the ILMU base URL | docs show this pattern |
| Push | `web-push` (VAPID) + cron every 15 min (cron-job.org; GitHub Actions as backup) | best-effort alerts |
| Map link | Waze / Google Maps deep links (no map SDK in MVP) | cut Leaflet to save time |
| Tests | Vitest (unit), Playwright (smoke) | |
| Host | Vercel Hobby | live URL day 1 |

## 2. ILMU model map (TEDUH)

| Feature | Model | Endpoint | Price (PAYG, docs) | Fallback |
|---|---|---|---|---|
| Earnings screenshot → rows | `ilmu-vision-v1.3` | `POST /v1/chat/completions` (image as `image_url` data URL) | RM1.60 in / RM4.80 out per 1M tokens | `ilmu-mini-v3.3` (image input supported) → manual table |
| Voice in | `ilmu-asr-v4.2` | `POST /v1/audio/transcriptions` (multipart; ≤ 25 MB, ≤ 70 min) | RM0.0002 per audio second | text box |
| Voice agent (tool calling) | `ilmu-v3.1` | `POST /v1/chat/completions` with `tools` | RM4 in / RM16 out per 1M | keyword intent router → templates |
| Short phrasing (alert line, Kenapa?) | `ilmu-mini-v3.3` | `POST /v1/chat/completions` | RM0.20 in / RM1.20 out per 1M | templates |
| Voice out | `ilmu-tts-v2.1` | `POST /v1/audio/speech` (`voice_1`…`voice_5`, mp3, `language` ms/en/zh/auto, `speed` 0.8–1.2) | RM0.08 per 1,000 chars | text only |

Note: the earlier plan used `ilmu-glm-5.3-flash` for alerts. That is a **coding** model (it powers ILMUcode). Use `ilmu-mini-v3.3` for rider-facing text.

**Cost sanity (per rider-day, computed from doc prices):** 10 voice turns × 8 s ASR = RM0.016 · 10 TTS replies × 150 chars = RM0.12 · 2 screenshots (assume ≤ 3k tokens each) ≈ RM0.03 · 10 agent turns (assume ~2k in / 200 out) ≈ RM0.11. **Total ≈ RM0.28/day.** Token counts are estimates; `ilmu_logs` records the real ones.

## 3. Architecture diagram

```
┌──────────── Rider phone: TEDUH PWA ────────────┐
│ Hari Ini │ Pendapatan │ Mod Tunggu │ Overlay 999 │
│ IndexedDB/localStorage: lang, token, grid,      │
│ last /api/today payload (offline)               │
│ sw.js: offline shell (/, /tunggu, overlay),     │
│ push + notificationclick                        │
└───────┬────────────────────────────▲────────────┘
        │ HTTPS (Bearer device token) │ Web Push
┌───────▼─────────── Next.js on Vercel ─┴──────────┐
│ /api/today        risk + plan + spot + exposure  │
│ /api/earnings/scan  → ILMU Vision → validate     │
│ /api/earnings/save  → earnings_hourly            │
│ /api/voice/ask    ASR → agent(tools) → guard→TTS │
│ /api/explain      mini → guard                    │
│ /api/event        rest / water / unwell_opened    │
│ /api/user  POST|DELETE (token_hash auth)          │
│ /api/push/subscribe                               │
│ /api/cron/check   (CRON_SECRET) level rise / rest │
│ /api/ai-stats     /ai page                        │
│ lib/risk.ts  lib/rehat.ts  lib/earnings.ts        │
│ lib/exposure.ts  lib/ilmu/*  lib/weather.ts       │
└──┬──────────────┬──────────────┬─────────────────┘
   ▼              ▼              ▼
Open-Meteo    ILMU API       Supabase Postgres
```

## 4. Folder structure

```
teduh/
├─ app/
│  ├─ layout.tsx            nav, i18n, SW registration, UnwellButton
│  ├─ page.tsx              Hari Ini
│  ├─ pendapatan/page.tsx
│  ├─ tunggu/page.tsx
│  ├─ mula/page.tsx         onboarding
│  ├─ demo/page.tsx  ai/page.tsx  privasi/page.tsx
│  └─ api/ today, earnings/scan, earnings/save, voice/ask, explain,
│          event, user, push/subscribe, cron/check, ai-stats
├─ components/ RiskCard, TimelineStrip, ExposureBattery, NearestSpot,
│              EarningsTable, EarningsCurve, HoldToTalk, HudStrip,
│              UnwellOverlay, SettingsSheet, BottomNav, DataAgeChip
├─ lib/
│  ├─ risk.ts        HI, band, escalation          (pure)
│  ├─ exposure.ts    drain/recharge                (pure)
│  ├─ earnings.ts    Gamma-Poisson posterior       (pure)
│  ├─ rehat.ts       optimiser                     (pure)
│  ├─ weather.ts     Open-Meteo fetch + 10-min cache per grid
│  ├─ spots.ts       verified spots + haversine
│  ├─ auth.ts        token → sha256 → user
│  └─ ilmu/ client.ts vision.ts asr.ts tts.ts agent.ts tools.ts
│            guard.ts fallback.ts log.ts
├─ prompts/ vision-earnings.v1.md agent.v1.md explain.v1.md alert.v1.md
├─ messages/ ms.json en.json zh.json ta.json
├─ data/spots.seed.json     ≥20 verified spots in the Real User's zone
├─ eval/ ocr_eval.ts asr_eval.ts guard_eval.ts  (+ labelled fixtures)
├─ analysis/ monte_carlo_rehat_murah.py
├─ scripts/ ilmu-smoke.ts seed.ts backtest-forecast.ts
├─ supabase/schema.sql
├─ public/ sw.js manifest.webmanifest icons/
├─ docs/ risk-model.md ilmucode-log.md
├─ tests/ (vitest) e2e/ (playwright)
└─ README.md CREDITS.md .env.example
```

## 5. Environment (`.env.example`)
See the file `.env.example` in this pack. All server keys stay server-side; only `NEXT_PUBLIC_*` reach the browser.

## 6. Data model
See `supabase/schema.sql`. Tables: `users`, `push_subscriptions`, `shifts`, `events`, `earnings_hourly`, `weather_cache`, `spots`, `ilmu_logs`. No image, health or account data columns exist by design.

## 7. API contracts

### `GET /api/today?grid=3.11_101.62&demo=0`
```json
{
  "risk": {"level":"high","hiC":41.2,"tempC":33.1,"rhPct":62,"solarWm2":710,
           "escalated":true,"reason":"strong_sun","dataAgeMin":3,"stale":false},
  "forecast":[{"hour":"12:00","hiC":38.9,"level":"caution","rainPct":20,"expRmPerHour":15.2}],
  "plan":{"restStart":"14:15","restEnd":"14:45","expectedLossRM":3.1,
          "avoidedHighMin":30,"secondRest":null,"basis":"posterior_3_days"},
  "exposure":{"pct":64,"label":"heuristic"},
  "spot":{"name":"Petronas SS2","distanceM":280,"tier":"verified","waze":"https://waze.com/ul?ll=..."},
  "alertLine":{"text":"Rehat 14:15 di Petronas SS2, rugi lebih kurang RM3 je.","source":"ilmu|template"},
}
```

### `POST /api/earnings/scan` (multipart: `image`)
→ `{ "platform":"foodpanda","date":"2026-12-02","rows":[{"time":"12:05","amountRM":6.2,"confidence":0.97}],
     "screenTotalRM":84.6,"sumRM":84.6,"sumMatches":true,"model":"ilmu-vision-v1.3","latencyMs":2100 }`

### `POST /api/earnings/save` `{date, rows[]}` → `{ "posterior":[{"hour":10,"ordersPerHour":1.5,"rmPerHour":8.7}] }`

### `POST /api/voice/ask` (multipart: `audio`, `lang`)
→ `{ "transcript":"bro panas gila bila boleh rehat", "replyText":"…", "audioBase64":"…",
     "toolTrace":[{"tool":"get_rehat_plan","args":{},"ms":12}], "guard":"pass" }`

### `POST /api/cron/check` (Header `Authorization: Bearer $CRON_SECRET`)
For each active shift: compute level → if the level rose, or the rest slot starts in ≤ 5 min, and no alert in the last 10 min → push (`urgency: high` for high/very_high) → log the event. Idempotent.

## 8. ILMU client code (drop-in)

```ts
// lib/ilmu/client.ts
import OpenAI from "openai";
export const ilmu = process.env.ILMU_API_KEY
  ? new OpenAI({ apiKey: process.env.ILMU_API_KEY, baseURL: process.env.ILMU_BASE_URL ?? "https://api.ilmu.ai/v1", timeout: 8000, maxRetries: 1 })
  : null; // null => every feature uses its fallback
export const M = {
  vision: process.env.ILMU_MODEL_VISION ?? "ilmu-vision-v1.3",
  agent:  process.env.ILMU_MODEL_AGENT  ?? "ilmu-v3.1",
  mini:   process.env.ILMU_MODEL_MINI   ?? "ilmu-mini-v3.3",
  asr:    process.env.ILMU_MODEL_ASR    ?? "ilmu-asr-v4.2",
  tts:    process.env.ILMU_MODEL_TTS    ?? "ilmu-tts-v2.1",
};
```

```ts
// lib/ilmu/vision.ts — earnings screenshot -> rows (JSON mode)
import { ilmu, M } from "./client";
import prompt from "@/prompts/vision-earnings.v1.md"; // or fs.readFileSync
export async function scanEarnings(jpegB64: string) {
  if (!ilmu) throw new Error("NO_AI");
  const r = await ilmu.chat.completions.create({
    model: M.vision,
    response_format: { type: "json_object" },
    temperature: 0,
    messages: [
      { role: "system", content: prompt },
      { role: "user", content: [
        { type: "text", text: "Extract the orders from this earnings screenshot." },
        { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpegB64}` } },
      ]},
    ],
  });
  return JSON.parse(r.choices[0].message.content ?? "{}"); // then validateEarnings()
}
```

```ts
// lib/ilmu/asr.ts
import { ilmu, M } from "./client";
import { toFile } from "openai";
export async function transcribe(buf: Buffer, lang: "ms"|"en"|"zh") {
  if (!ilmu) throw new Error("NO_AI");
  const t = await ilmu.audio.transcriptions.create({
    model: M.asr, file: await toFile(buf, "q.webm"), language: lang,
    prompt: "rehat, panas, order, Petronas, 7-Eleven, Foodpanda, Grab, minum", response_format: "json",
  });
  return t.text;
}
```

```ts
// lib/ilmu/tts.ts
import { ilmu, M } from "./client";
export async function speak(text: string, lang = "auto", voice = "voice_1") {
  if (!ilmu) return null;
  const a = await ilmu.audio.speech.create({
    model: M.tts, input: text.slice(0, 600), voice, response_format: "mp3",
    // ILMU extensions go as extra properties:
    ...({ language: lang, pronunciation_dictionary: { TEDUH: "teh-duh", RM: "ringgit" } } as object),
  } as never);
  return Buffer.from(await a.arrayBuffer()).toString("base64");
}
```

```ts
// lib/ilmu/tools.ts — the agent may only get numbers from these
export const TOOLS = [
  { type:"function", function:{ name:"get_risk", description:"Current heat level and heat index for the rider's grid", parameters:{type:"object",properties:{},required:[]} } },
  { type:"function", function:{ name:"get_rehat_plan", description:"Today's Rehat Murah slot, expected income loss and minutes until it", parameters:{type:"object",properties:{},required:[]} } },
  { type:"function", function:{ name:"find_spot", description:"Nearest verified shade spot", parameters:{type:"object",properties:{type:{type:"string",enum:["any","petrol","convenience","surau"]}},required:[]} } },
  { type:"function", function:{ name:"log_event", description:"Log that the rider rested or drank water", parameters:{type:"object",properties:{type:{type:"string",enum:["rest","water"]}},required:["type"]} } },
  { type:"function", function:{ name:"open_unwell", description:"Open the emergency overlay. MUST be called if the rider mentions any symptom (dizzy, faint, vomit, headache, confused).", parameters:{type:"object",properties:{},required:[]} } },
] as const;
```

```ts
// lib/ilmu/agent.ts — max 3 tool rounds, then guard
export async function answer(transcript: string, ctx: Ctx) {
  const msgs: any[] = [{ role:"system", content: agentPrompt(ctx.lang) }, { role:"user", content: transcript }];
  const facts: unknown[] = []; const trace = [];
  for (let round = 0; round < 3; round++) {
    const r = await ilmu!.chat.completions.create({ model: M.agent, messages: msgs, tools: TOOLS as any, tool_choice: "auto", max_tokens: 300, temperature: 0.3 });
    const m = r.choices[0].message;
    if (!m.tool_calls?.length) {
      const g = guard(m.content ?? "", facts);
      return g.ok ? { text: m.content!, trace } : { text: fallbackReply(ctx), trace, guard: g.reason };
    }
    msgs.push(m);
    for (const tc of m.tool_calls) {
      const out = await runTool(tc.function.name, JSON.parse(tc.function.arguments || "{}"), ctx);
      facts.push(out); trace.push({ tool: tc.function.name });
      msgs.push({ role:"tool", tool_call_id: tc.id, content: JSON.stringify(out) });
    }
  }
  return { text: fallbackReply(ctx), trace, guard: "max_rounds" };
}
```

```ts
// lib/ilmu/guard.ts — hallucination guard (shown live on /ai)
const BANNED = [/selamat untuk (bekerja|kerja|menunggang)/i, /safe to (work|ride)/i, /tiada risiko/i, /no risk/i, /\bbagus\b/i];
const ALLOWED_CONST = new Set([10, 15, 20, 30, 45, 999]);
export function guard(text: string, facts: unknown[]) {
  if (!text.trim()) return { ok:false, reason:"empty" };
  for (const b of BANNED) if (b.test(text)) return { ok:false, reason:`banned:${b.source}` };
  const known = JSON.stringify(facts).match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  for (const n of (text.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)) {
    if (ALLOWED_CONST.has(n)) continue;
    if (!known.some(k => Math.abs(k - n) <= 0.5)) return { ok:false, reason:`invented_number:${n}` };
  }
  return { ok:true };
}
```
Times like "14:15" are split into numbers 14 and 15; both come from the plan facts, so they pass. Unit-test this.

**Logging:** every call writes `ilmu_logs(feature, model, latency_ms, fallback, guard_reason, tokens_in, tokens_out)`. **Budget breaker:** if the day's estimated spend exceeds `ILMU_DAILY_BUDGET_RM`, switch to templates.

## 9. Prompts (commit in `/prompts`, judges can read them)

### `prompts/vision-earnings.v1.md`
```
You read a screenshot of a Malaysian food-delivery rider's earnings/history page (Grab, Foodpanda, ShopeeFood or Lalamove).
Return JSON only:
{"platform": "grab|foodpanda|shopeefood|lalamove|unknown",
 "date": "YYYY-MM-DD or null",
 "rows": [{"time":"HH:MM","amountRM": number,"confidence": 0-1}],
 "screenTotalRM": number or null}
Rules:
- One row per completed order/trip. Ignore tips lines unless shown as part of the order total; ignore incentives/bonus rows (list them nowhere).
- Copy amounts exactly as printed. Never estimate or fill missing values; omit a row you cannot read.
- Do not output any name, phone number, rider ID, plate number or bank detail.
- If this is not an earnings screen, return {"platform":"unknown","rows":[]}.
```

### `prompts/agent.v1.md`
```
You are TEDUH, a heat-safety helper for Malaysian delivery riders. Reply in {lang}, in 1–2 short spoken sentences, friendly rider tone.
Always call tools before stating any heat level, time, distance or ringgit amount. Use ONLY numbers returned by tools.
Never say the rider is "safe" or "not safe". Never give medical advice.
If the rider mentions any symptom (dizzy, pening, nak pitam, muntah, sakit kepala, 头晕, confused), call open_unwell and tell them to press 999 if it is serious.
If asked "safe or not?", give the current level and one action instead.
```

### `prompts/alert.v1.md` and `prompts/explain.v1.md`
Same rules: ≤ 140 characters for the alert; 2–3 sentences for Kenapa?; input is JSON; numbers only from the input.

## 10. Fallback templates (no AI), `lib/ilmu/fallback.ts`
| Level | BM | EN |
|---|---|---|
| low | Risiko haba rendah. Minum air setiap jam. | Heat risk low. Sip water every hour. |
| caution | Panas meningkat. Minum air kerap, rehat di teduh antara order. | Heat building. Drink often; shade between orders. |
| high | BAHAYA. Rehat {restStart} di {spot}. Minum air sekarang. | HIGH RISK. Rest at {restStart} at {spot}. Drink now. |
| very_high | BAHAYA EKSTREM. Berhenti kerja luar jika boleh. Cari teduh sekarang. | VERY HIGH. Stop outdoor work if you can. Get to shade now. |

Voice fallback reply: `"{level}, terasa {hiC}°C. Rehat murah {restStart}."` filled by code.

## 11. Security & reliability checklist
- Device token: 32 random bytes in localStorage; the server stores `sha256(token)` only; every user/shift/event route checks it.
- Upload limits: image ≤ 4 MB; audio ≤ 15 s / 1 MB; reject other MIME types.
- Rate limit per token: 30 voice turns/hour, 10 scans/hour.
- No secrets in the repo; Vercel env vars only; `.env.local` git-ignored.
- `/api/health` returns the build SHA, DB ok and ILMU ok, for UptimeRobot.
