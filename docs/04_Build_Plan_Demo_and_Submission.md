# TEDUH — Build Plan (3–8 Dec), Real User Protocol, Demo Video, Submission

**Rules:** build with ILMUcode (Terms §8.2), commit small and often, freeze features **6 Dec 6pm**, submit **8 Dec by 10:00am** (deadline 11:59am). If anything slips, cut from the "Stretch" list. Never cut the Real User path.

---

## 1. Day-by-day plan with gates

| Day | Build | Gate (must pass before moving on) |
|---|---|---|
| **Wed 3 Dec (tonight)** | Repo + Next.js skeleton deployed to Vercel (live URL day 1). `supabase/schema.sql` applied. `.env` set in Vercel. `scripts/ilmu-smoke.ts`: one call each to vision, asr, tts, mini, v3.1. | G1 live URL 200 · G2 smoke script prints 5 ✅ with latency |
| **Thu 4 Dec** | `lib/risk.ts` + `lib/exposure.ts` + `lib/earnings.ts` + `lib/rehat.ts` with Vitest. `lib/weather.ts` (Open-Meteo + cache). `/api/today`. Hari Ini page (RiskCard, TimelineStrip, battery, spot, shift toggle). Overlay 999. Onboarding. | G3 `npm test` green (HI reference cases ±0.5°C, band edges, non-stacking escalation, optimiser picks the min-loss block in the High window) · G4 Home shows a real level on a phone |
| **Fri 5 Dec** | Pendapatan: scan → validate → table → save → posterior. Mod Tunggu: hold-to-talk → ASR → agent + tools → guard → TTS. Fallbacks for both. `sw.js` + push subscribe + `/api/cron/check`. **Install on the Real User's phone in person.** | G5 a real screenshot of the Real User parses with sumMatches · G6 a voice question at a real roadside answers in < 5 s · G7 test push arrives on the Real User's phone |
| **Sat 6 Dec** | `/demo`, `/ai` (stats + guard tester), Kenapa?, i18n (BM/EN full; zh/ta core strings). Eval scripts: OCR (≥10 screenshots), ASR (30 clips), guard (20 adversarial). Fix the top 3 Real User issues. **Feature freeze 6pm.** | G8 eval tables generated · G9 ILMU key removed → app still usable |
| **Sun 7 Dec** | README, CREDITS, `docs/risk-model.md`, `docs/ilmucode-log.md`. Re-run the Monte Carlo with the Real User's real hourly earnings (keep the SIMULATED weather label). Record the demo video. Collect proof (screenshots, events export, quote). Playwright smoke on the live URL. | G10 Playwright green on prod · G11 video ≤ 2:00 |
| **Mon 8 Dec** | Final checks; submit by 10:00am. | G12 submission receipt |

**Stretch (only if all gates are green):** H5 forecast backtest script · second-rest suggestion · weekday/weekend curves · MetMalaysia banner · light mode.

---

## 2. Task breakdown (each 30–90 min, test first where it is logic)

1. `lib/risk.ts`: `computeHeatIndex`, `getBaseLevel`, `sunEscalationApplies`, `getRiskResult`. Tests: 31°C/70% ≈ 37.6; 32/66 ≈ 39.0; 34/60 ≈ 42.2; band boundaries 32.7/32.8/39.3/39.4/46.0/46.1; new worker + strong sun → +1 only.
2. `lib/exposure.ts`: `drain(pct, level, minutes)`, `recharge(pct, minutes)`; clamp 0–100.
3. `lib/earnings.ts`: `posterior(history[], alpha0=2, beta0=1)` → per-hour `{ordersPerHour, rmPerHour}`; `meanFare(rows)`.
4. `lib/rehat.ts`: `planRest(forecast[], rmPerHour[], restMin)` → block; tests: picks the cheapest block inside High; falls back to the max-HI slot when there is no High; never in the past.
5. `lib/weather.ts`: fetch `temperature_2m, relative_humidity_2m, shortwave_radiation, precipitation_probability` (current + hourly, `timezone=Asia/Kuala_Lumpur`); cache 10 min per grid in `weather_cache`; return `dataAgeMin`.
6. `/api/today` composes 1–5 + spot + alertLine (ILMU mini → guard → template).
7. UI: BottomNav, RiskCard, TimelineStrip (SVG), ExposureBattery, NearestSpot, UnwellOverlay (999 first), SettingsSheet, DataAgeChip.
8. Pendapatan: client image compress (canvas to JPEG 0.8, max 1600 px) → `/api/earnings/scan` → `validateEarnings` (times, amounts, sum) → EarningsTable → save.
9. Mod Tunggu: `HoldToTalk` (MediaRecorder webm/opus) → `/api/voice/ask` → play mp3; proactive template alerts; mute.
10. Push: VAPID keys, subscribe, cron route, `notificationclick` → `/tunggu`.
11. `/demo`, `/ai`, i18n, eval scripts, README.

---

## 3. Dependencies

```bash
npx create-next-app@latest teduh --ts --tailwind --app --eslint --src-dir=false --import-alias "@/*"
cd teduh
npm i openai @supabase/supabase-js web-push zod next-intl clsx
npm i -D vitest @vitest/coverage-v8 @playwright/test @types/web-push tsx
npx shadcn@latest init && npx shadcn@latest add button card sheet dialog badge table toast
npx web-push generate-vapid-keys   # put into .env
```
Python (analysis only): `pip install numpy matplotlib` → `python3 analysis/monte_carlo_rehat_murah.py`.

---

## 4. Paste-ready kickoff prompt for ILMUcode

```
You are building TEDUH, a mobile-first Next.js 15 (App Router, TypeScript strict, Tailwind, shadcn/ui) PWA for Malaysian delivery riders.
Read these files in the repo first: docs/01_TEDUH_Proposal.md, docs/02_Prototype_Spec.md, docs/03_Architecture_and_ILMU_Integration.md, docs/04_Build_Plan_Demo_and_Submission.md, supabase/schema.sql, .env.example.
Rules:
1) Give me a numbered implementation plan for TODAY's gates only (see section 1 of 04_Build_Plan) and wait for me to reply "approve" before writing code.
2) Pure logic in lib/ (risk, exposure, earnings, rehat) is written test-first with Vitest; run `npm test` and show the output.
3) Code owns every number; ILMU only reads screenshots, transcribes, calls tools and phrases text. Every ILMU call has a template fallback and goes through lib/ilmu/guard.ts.
4) Use the openai npm SDK with baseURL https://api.ilmu.ai/v1 and the model IDs in .env. Never expose ILMU_API_KEY to the client.
5) Never store images, health checklist answers, IC or bank data.
6) Only 3 bottom tabs: Hari Ini, Pendapatan, Tunggu, plus the 999 overlay; do not add other pages.
7) After each task: run the narrowest test, then commit with a clear message.
```

---

## 5. Real User protocol (this is the 30%)

| When | What | Evidence collected |
|---|---|---|
| Before 5 Dec | Explain TEDUH, what is recorded, how it is used; get **written consent** (WhatsApp message saved is fine). Ask: platform, area, usual shift, phone model. | Consent screenshot |
| 5 Dec, in person | Install PWA, onboarding, notification + battery settings, scan **his** 2–3 earnings screenshots, test push, record 10 voice clips at his pickup spot (he speaks naturally) | Screen recording of setup (face only if agreed) |
| 5–7 Dec | He works as usual; opens Hari Ini before lunch, uses Tunggu while waiting; we check logs nightly and fix issues | `events` export: opens, rests, voice turns, alerts |
| Each evening | 2-question check-in: "Did you rest at the suggested time? Was the RM estimate close?" | His replies (quote) |
| 7 Dec | 30-s quote in his words (BM ok) + rating 1–5 | Video or text statement |

Use the interview guide questions Q1–Q5 again on 7 Dec for before/after quotes. **Never script his answers** (Terms §15.2).

---

## 6. Demo video (≤ 2:00, technical, shows the product working)

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:12 | Rider at the roadside; phone shows 32°C | "His phone says 32°C. His body feels 39°C. And stopping costs him money." |
| 0:12–0:25 | Hari Ini: RiskCard Bahaya 41°C, timeline, green Rehat Murah block | "TEDUH computes Heat Index from live Open-Meteo data, NOAA formula, OSHA bands. Code, not AI, decides the level." |
| 0:25–0:50 | Pendapatan: snap a real earnings screenshot → table appears → sum check ✓ → curve updates → plan moves to 14:15 | "ILMU Vision reads his earnings screenshot, every order and amount. A Bayesian model learns his ringgit per hour, and the optimiser picks the hottest half-hour that costs him least: about RM3." |
| 0:50–1:15 | Tunggu: he holds the button outside a restaurant, says "bro panas gila, bila boleh rehat?" → tool trace → spoken BM answer | "While he waits, ILMU ASR understands noisy Manglish. An ILMU agent calls our tools. Every number comes from code, and ILMU TTS speaks it back." |
| 1:15–1:30 | `/ai`: paste "45°C, selamat untuk bekerja" → rejected; latency/fallback stats | "Our hallucination guard rejects invented numbers and safety verdicts, live." |
| 1:30–1:40 | Overlay: 999 first | "If he feels unwell: 999 first, fixed checklist, no AI." |
| 1:40–1:55 | Real User stats + quote; Monte Carlo chart labelled SIMULATED | "Over 3 days, [Name] got [X] plans and took [Y] rests. In simulation, planned rest cut forced stops from 84% to 54% for under RM1 a day." |
| 1:55–2:00 | Logo, "Built with ILMUcode" | "TEDUH. Rest at the right time." |

Replace bracketed numbers with real logged values only.

---

## 7. README structure (AI-assisted scoring reads this first)
1. One-line pitch + live URL + 2-min video link
2. Built for: [Name], [platform] rider in [area]
3. Problem (2 sentences, cited)
4. Test in 60 seconds: `/demo`, `/ai`, three steps
5. Features (match the video exactly)
6. How the risk is computed (link `docs/risk-model.md`)
7. ILMU layer table (feature → model → fallback)
8. Architecture diagram
9. Evaluation: OCR/ASR/guard results + Monte Carlo (SIMULATED label)
10. Real User evidence summary
11. Limitations (HI assumes shade; ~1 km grid; push best-effort; not a medical device; n = 1)
12. Built with ILMUcode · Credits · Disclaimer (call 999)

---

## 8. Release checklist (8 Dec morning)
- [ ] `npm test` and `npx playwright test` green against prod URL
- [ ] Incognito on Android Chrome + iPhone Safari: onboarding → Home → scan → voice → overlay
- [ ] `ILMU_API_KEY` removed in a preview deploy → still usable (then restore)
- [ ] `/api/health` green; UptimeRobot every 5 min
- [ ] No secrets in git history (`git log -p | grep -i "sk-\|ILMU_API_KEY="`)
- [ ] Commits dated 1–8 Dec; `docs/ilmucode-log.md` filled
- [ ] Remove the v3 prompt line claiming the project is outside the competition
- [ ] Video ≤ 2:00, English or BM, numbers match logs
- [ ] Proof of use uploaded in the required format; consent on file
- [ ] Submitted by 10:00am; screenshot of the receipt

## 9. Q&A prep (short)
| Judge asks | Answer |
|---|---|
| Isn't this a weather app? | A weather app gives a number. TEDUH gives one decision: rest at 14:15, lose about RM3. It uses his own earnings, and he can ask by voice. |
| Why ILMU and not GPT? | Noisy code-switched Malaysian speech and local OCR are ILMU's strengths. All inference stays on Malaysian infrastructure. |
| Can the AI give wrong advice? | It cannot invent numbers: the guard rejects any number not returned by our tools, and safety content is fixed. |
| Is the Exposure Index medical? | No. It is a labelled heuristic for timing a second rest. Rates are documented and tunable. |
| Proof it helps? | Simulation (labelled) plus a 3-day case study with one real rider. A larger pilot is the next step. |
