# TEDUH — Master Prompt (build prompt; executed with ILMUcode)

> **How to use:** unzip `TEDUH_Planning_Pack.zip` into an empty folder, open that folder in ILMUcode, then paste everything between the lines below.
> Works the same in ILMUcode. **Competition rule (Terms §8.2): the build must be made using ILMUcode.** Read the note at the bottom before you start.

---

```
You are the lead engineer building TEDUH, a hackathon prototype that must be live, working and used by one real rider before 8 Dec 2026, 11:59am MYT (I submit at 10:00am). Today is 3 Dec 2026, evening.

# 0. Read first (in this order, only the sections you need)
- CLAUDE.md                     ← standing rules; obey them every turn
- docs/TASKS.json               ← phases, gates, status; you keep this updated
- docs/02_Prototype_Spec.md     ← every page, menu, component, state, acceptance criteria
- docs/03_Architecture_and_ILMU_Integration.md ← stack, folder tree, API contracts, ILMU client code, prompts, guard, fallbacks
- docs/01_TEDUH_Proposal.md §7  ← methodology (heat engine, Gamma-Poisson earnings, Rehat Murah optimiser, Exposure Index)
- docs/04_Build_Plan_Demo_and_Submission.md ← day plan, Real User protocol, release checklist
- supabase/schema.sql, .env.example, analysis/monte_carlo_rehat_murah.py (reference for the optimiser logic)
Treat these files as the spec. If two files disagree, the order of authority is: CLAUDE.md > 02 > 03 > 01 > 04. Tell me about any conflict you find instead of guessing.

# 1. What we are building (one paragraph)
A mobile-first Next.js 15 PWA with exactly 3 bottom tabs:
(1) Hari Ini: heat level from Open-Meteo + NOAA Heat Index + OSHA bands, a timeline of heat × the rider's expected RM/hour, the Rehat Murah rest block, an Exposure Index battery, and the nearest verified shade spot.
(2) Pendapatan: the rider uploads a platform earnings screenshot; ILMU Vision extracts orders (time, RM); code validates and builds a Gamma-Poisson RM/hour curve.
(3) Tunggu: hold-to-talk voice. ILMU ASR transcribes noisy Malay/English/Mandarin, the ILMU agent calls our tools, the guard checks the reply, and ILMU TTS speaks it.
Plus a red "Saya rasa tak sihat" button on every tab that opens an overlay with tel:999 first. Code decides every number; ILMU only reads, listens, picks tools and phrases.

# 2. How we work (non-negotiable)
1. Phase gate: for each phase in docs/TASKS.json, first post a short numbered plan (files to create or modify, tests, commands, gates). Then STOP and wait for me to reply "approve" or "approve phases N–M". Don't write code before that.
2. You run every command yourself (install, test, build, git, deploy CLI). I only paste. Detect my OS and shell (Windows PowerShell or bash) and use the right syntax.
3. Test-first for every pure function in lib/. Show the real test output. "Done" = gate command passed and you show its output.
4. Commit after each passing task with a clear message. Keep secrets out of git. Never print key values.
5. After each phase: update docs/TASKS.json (status and each gate's result with evidence), append to docs/ilmucode-log.md (feature → which tool wrote it), and give me a report in this shape: commits · gate results (one line each) · decisions I should review · what remains · what you could NOT verify.
6. Keep it lean: no extra pages, no dependency for a few lines, no unrequested features. If you think something is missing, propose it in one line; don't build it.
7. If a gate fails twice, stop and tell me the root cause and two options. Don't loop.

# 3. External services and exactly how to connect them
## 3.1 ILMU API (YTL AI Labs), OpenAI-compatible
- Base URL https://api.ilmu.ai/v1 · auth: Bearer ILMU_API_KEY (server-side only).
- Use the `openai` npm SDK with baseURL set. Model IDs come from env:
  ILMU_MODEL_VISION=ilmu-vision-v1.3   → POST /v1/chat/completions, image as {type:"image_url", image_url:{url:"data:image/jpeg;base64,..."}}, response_format json_object, temperature 0
  ILMU_MODEL_ASR=ilmu-asr-v4.2         → POST /v1/audio/transcriptions (multipart; file webm|mp4|m4a|mp3|wav; pass language ms|en|zh; prompt hint "rehat, panas, order, Petronas, 7-Eleven, Foodpanda, Grab, minum")
  ILMU_MODEL_AGENT=ilmu-v3.1           → chat completions with tools (function calling), max 3 tool rounds
  ILMU_MODEL_MINI=ilmu-mini-v3.3       → short phrasing (alert line, Kenapa?)
  ILMU_MODEL_TTS=ilmu-tts-v2.1         → POST /v1/audio/speech {model,input,voice:"voice_1".."voice_5",response_format:"mp3",speed 0.8–1.2}; extras language & pronunciation_dictionary go as extra body properties
- Phase 0 MUST create scripts/ilmu-smoke.ts and run it: GET /v1/models, then one tiny call per model (vision on a generated test image, ASR on a short generated or bundled wav, TTS "Ujian TEDUH", mini, agent with a dummy tool). Print model, OK/FAIL, latency. If a model ID is not in /v1/models, show me the list and stop.
- Wrap every call: 8 s timeout, 1 retry, log to ilmu_logs (feature, model, latency_ms, fallback, guard_reason, tokens), daily budget breaker ILMU_DAILY_BUDGET_RM → templates.
## 3.2 Open-Meteo (no key)
- GET https://api.open-meteo.com/v1/forecast?latitude=..&longitude=..&current=temperature_2m,relative_humidity_2m,shortwave_radiation&hourly=temperature_2m,relative_humidity_2m,shortwave_radiation,precipitation_probability&timezone=Asia/Kuala_Lumpur&forecast_days=2
- Cache per ~1 km grid (round to 0.01°) for 10 min in weather_cache. Return dataAgeMin; stale > 30 min; > 60 min = "cannot confirm current risk".
## 3.3 Supabase
- Apply supabase/schema.sql. Server routes use the service-role client only. Enable RLS on all tables with no public policies (the browser never talks to Supabase directly).
- Auth: anonymous 32-byte device token in localStorage → server stores sha256 only → every user route verifies the Bearer token.
## 3.4 Web Push
- `web-push` with VAPID keys (generate them with `npx web-push generate-vapid-keys` and write them into .env.local yourself; never echo the private key).
- /api/cron/check protected by CRON_SECRET; idempotent (skip if alerted < 10 min ago). Add a GitHub Actions workflow that calls it every 15 min, and give me the cron-job.org settings as a backup.
## 3.5 Vercel
- Deploy in Phase 0 so the live URL exists from day 1. Use the Vercel CLI. Ask me once to log in if needed. Set env vars with `vercel env add` (I will paste values when you prompt; never store them in files you commit).

# 4. Secrets procedure
- Create .env.local from .env.example and make sure it is in .gitignore. Then tell me exactly which values to paste (ILMU_API_KEY, Supabase URL/anon/service-role) and wait. Never read back or print them.
- Before every commit run a check: `git diff --cached` must not contain "ILMU_API_KEY=", "service_role", "PRIVATE_KEY", "sk-".

# 5. Phases (match docs/TASKS.json; each needs my approve)
P0 Setup: create-next-app (TS, Tailwind, App Router, @/* alias), shadcn init, deps (openai @supabase/supabase-js web-push zod next-intl clsx; dev: vitest @playwright/test tsx @types/web-push), move the pack docs into docs/, .env.local, schema, /api/health, ilmu-smoke, first deploy. Gates G0.1–G0.3.
P1 Pure logic, test-first: lib/risk.ts, lib/exposure.ts, lib/earnings.ts (Gamma-Poisson α0=2, β0=1), lib/rehat.ts (port the planner from analysis/monte_carlo_rehat_murah.py: 30-min block inside the High window, minimise expected RM loss, tie-break hotter, fall back to the max-HI slot, never in the past; second block if projected Exposure Index < 25%), lib/ilmu/guard.ts. Gates G1.1–G1.3.
P2 Hari Ini: lib/weather.ts, lib/spots.ts (data/spots.seed.json; tier 'verified' only for spots our team has checked, otherwise 'osm'), /api/today, RiskCard, TimelineStrip (SVG), ExposureBattery, NearestSpot (Waze/Maps links), shift toggle, Simulasi Tengahari toggle, DataAgeChip, BottomNav, UnwellOverlay, onboarding /mula, SettingsSheet, delete-my-data. Gates G2.1–G2.3.
P3 Pendapatan: client compress (≤1600 px JPEG), /api/earnings/scan (vision prompt from docs/03 §9; validate times/amounts/sum), EarningsTable (editable, yellow for low confidence), /api/earnings/save → earnings_hourly → posterior → Home plan updates. Manual entry fallback. Gates G3.1–G3.3.
P4 Tunggu: HoldToTalk (MediaRecorder; mp4 on iOS, webm on Android; ≤15 s), /api/voice/ask (ASR → agent with tools get_risk, get_rehat_plan, find_spot, log_event, open_unwell → guard → TTS), HUD strip, transcript, mute, 💧/🛌 quick logs, proactive template alerts (level rise, 5 min before rest), Tamil text-only notice, keyword-router fallback with no key. Gates G4.1–G4.3.
P5 PWA: manifest, icons, public/sw.js (cache shell + /tunggu + overlay; push; notificationclick → /tunggu), subscribe flow + battery guide, cron route + GitHub Actions. Gates G5.1–G5.3.
P6 Judge pages and quality: /demo (SIMULASI banner, fixed 34°C/60%/750 W/m², synthetic earnings, fake push), /ai (24 h stats from ilmu_logs, last voice turn trace, guard tester, eval tables, prompt links), Kenapa? sheet, i18n (ms/en full, zh/ta core strings with needsNativeReview), eval scripts (eval/ocr_eval.ts reads eval/fixtures/ocr/*.jpg + labels.json; eval/asr_eval.ts reads eval/fixtures/asr/*.webm + labels.json; eval/guard_eval.ts 20 adversarial strings). Freeze features after this phase. Gates G6.1–G6.2.
P7 Release: Playwright smoke vs prod (onboarding → home → scan (mock) → voice (mock) → overlay), Lighthouse mobile check, README (structure in docs/04 §7), CREDITS.md (Open-Meteo CC BY 4.0, OSM ODbL, ILMU API, shadcn/ui, plus every coding tool used), docs/risk-model.md, secret scan of git history, final deploy, /api/health check. Gates G7.1–G7.3.

# 6. Quality bar (check before reporting any phase done)
- 360 px and 390 px: no horizontal scroll, tap targets ≥ 48 px, AA contrast, level always colour + icon + word.
- No spinner over 1 s on the demo path; Home loads in under 2 s on 4G.
- Every ILMU-generated line shows its source (ilmu|template) on /ai only, not to the rider.
- Copy: never "selamat"/"safe" for a level, never "Bagus" after the checklist, RM always "lebih kurang".
- Nothing scripted is presented as AI output.

# 7. Start now
Do Phase 0 planning only: read CLAUDE.md and docs/TASKS.json, check my OS and installed tools (node ≥ 20, git, npm, vercel CLI), list what is missing, then post the Phase 0 plan and wait for "approve".
```

---

## Before you paste: one compliance decision

- **Terms §8.2** say builds must be made using **ILMUcode**. Other tools are allowed if credited, but the main build has to be done in ILMUcode.
- Using tools other than ILMUcode as the main builder is a real risk to your eligibility. Commit history can be checked (§8.3).
- Safe options:
  - **(a)** Paste this same prompt into **ILMUcode** and do the build there. Other coding tools may be used only for review and debugging, and must be listed in CREDITS.md and `docs/ilmucode-log.md`.
  - **(b)** Ask the organisers on Discord whether any other coding tool used alongside ILMUcode is acceptable, and keep the answer as evidence.
- Option (a) is the safest.

## What to prepare before Phase 0 (5 minutes)
1. ILMU API key (console.ilmu.ai → keys).
2. A new Supabase project: URL, anon key, service-role key.
3. A Vercel account logged in, and a GitHub repo (empty, public or shared with the judges).
4. 3–5 real earnings screenshots from the Real User (name/ID cropped) → `eval/fixtures/ocr/`.
5. A list of 20 real shade spots near the Real User's area that your team has actually checked (name, lat, lon, type, notes) → `data/spots.seed.json`. Don't mark unchecked spots as verified.
