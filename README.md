<div align="center">

<img src="docs/assets/teduh-hero.svg" width="100%" alt="TEDUH: the heat break a delivery rider can afford to take">

<h3>Riders skip breaks to protect income. TEDUH finds the break that protects both.</h3>

<a href="https://teduh-xi.vercel.app"><img src="https://img.shields.io/badge/Live_app-teduh--xi.vercel.app-0E6B4E?style=for-the-badge&logo=vercel&logoColor=white" alt="Live app"></a>
<a href="https://teduh-xi.vercel.app/how"><img src="https://img.shields.io/badge/How_it_works-%2Fhow-E2580B?style=for-the-badge" alt="How it works"></a>
<a href="https://teduh-xi.vercel.app/ai"><img src="https://img.shields.io/badge/Test_the_AI_guard-%2Fai-0F2A23?style=for-the-badge" alt="AI guard"></a>

<img src="https://img.shields.io/badge/Powered_by-ILMU_%C2%B7_YTL_AI_Labs-0C3B2E?style=flat-square" alt="Powered by ILMU, YTL AI Labs">
<img src="https://img.shields.io/badge/Built_with-ILMUcode-0C3B2E?style=flat-square" alt="Built with ILMUcode">
<img src="https://img.shields.io/badge/ILMU_models-5-2EE59D?style=flat-square" alt="5 ILMU models">
<img src="https://img.shields.io/badge/tests-306%2F306_passing-2E9E5B?style=flat-square" alt="306 tests passing">
<img src="https://img.shields.io/badge/AI_guard-28%2F28-2E9E5B?style=flat-square" alt="Guard 28 of 28">
<img src="https://img.shields.io/badge/Next.js_15-PWA-black?style=flat-square&logo=nextdotjs" alt="Next.js 15 PWA">
<img src="https://img.shields.io/badge/no_login-privacy_first-E9B10A?style=flat-square" alt="No login">

<sub><b>ILMUcode: Jom Bina</b> (YTL AI Labs) · Universiti Malaya · Demo video: <a href="https://youtu.be/Vu10zhTfbaw"><b>youtu.be/Vu10zhTfbaw</b></a></sub>

</div>

<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

> ### 1:45 pm, Petaling Jaya
> The phone says **34°C**. At 60% humidity the body feels **42.2°C**: Heat Index *Danger*. It is also one of the best-paying hours of the shift, and the rider is paid per order, so he keeps riding.
>
> TEDUH tells him, on his lock screen:
>
> **Rest at 14:00 (in 10 min) · costs ~RM5.04 · Shade: Petronas SS2 (410 m)** &nbsp; `[Start rest]` `[Find shade]`

TEDUH is a Malaysian heat-safety PWA for food-delivery riders. It combines **live humid heat**, the rider's **own earnings** and **nearby shade** into one decision he can act on: **when** to rest, **what it costs** in ringgit, and **where** to go. Five **ILMU** models from YTL AI Labs read earnings screenshots, understand noisy Malaysian speech and speak the answer. **Every number comes from transparent, tested code.**

<p align="center"><img src="docs/assets/stats.svg" width="100%" alt="306 tests passing, 28/28 guard cases, 5 ILMU models, 8 math models"></p>


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## Contents
1. [Judging criteria map](#1-judging-criteria-map)
2. [The problem](#2-the-problem)
3. [The insight: what is original](#3-the-insight-what-is-original)
4. [Features](#4-features)
5. [How TEDUH uses ILMU](#5-how-teduh-uses-ilmu)
6. [Methodology: 8 models behind every number](#6-methodology-8-models-behind-every-number)
7. [Architecture](#7-architecture)
8. [Evaluation and evidence](#8-evaluation-and-evidence)
9. [Real User](#9-real-user)
10. [Try it in 60 seconds](#10-try-it-in-60-seconds)
11. [Privacy, safety and responsible AI](#11-privacy-safety-and-responsible-ai)
12. [Impact](#12-impact)
13. [Limitations](#13-limitations)
14. [Roadmap](#14-roadmap)
15. [Run it locally](#15-run-it-locally)
16. [Repository structure](#16-repository-structure)
17. [Team, tools and credits](#17-team-tools-and-credits)


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 1. Judging criteria map

| Official criterion | Weight | Evidence in this repo |
|---|---|---|
| **Working product**: it runs and does what it claims | 40% | Live URL · 306/306 tests · 28/28 guard eval · every feature falls back to a working template without an API key, network or database · one-tap Demo mode → [§8](#8-evaluation-and-evidence), [§10](#10-try-it-in-60-seconds) |
| **Real-world usefulness**: a real user actually used it | 30% | Two field testers (Sanjay, Insyirah) used it in Dec 2026: 5–6 alerts in three days, all in real heat; their feedback confirmed the hands-free voice path; built around a rider's own earnings, shift and live heat → [§9](#9-real-user) |
| **Creativity**: original problem and solution | 20% | Heat safety priced in ringgit · personal Bayesian earnings model · *Rehat Murah* optimiser · voice agent for the minutes spent waiting at pickup → [§3](#3-the-insight-what-is-original) |
| **Demo & presentation** | 10% | `/how` explains the whole system on one page · `/ai` lets judges attack the AI live · 60-second judge path → [§10](#10-try-it-in-60-seconds) |


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 2. The problem

- **Riders feel the heat.** A KiniTV survey of 51 Klang Valley delivery riders found 90% felt working conditions had become hotter, and many reported headaches, dizziness or fatigue ([Aliran](https://m.aliran.com/web-specials/on-the-road-in-rising-heat-the-daily-reality-of-malaysias-delivery-riders)).
- **Rest costs money.** Riders are paid per delivery, so time resting is income lost ([Aliran](https://m.aliran.com/thinking-allowed-online/delivery-riders-are-paying-the-price-for-our-convenience)).
- **Peak orders meet peak heat.** The noon-to-2pm lunch rush overlaps the strongest sun ([The Star](https://www.thestar.com.my/news/environment/2026/06/08/ecowatch-working-in-the-age-of-heat)).
- **It is now a policy issue.** There are calls to treat extreme heat as an occupational hazard under Malaysia's Gig Workers Act ([FMT](https://www.freemalaysiatoday.com/category/nation/2026/06/23/santiago-calls-for-gig-workers-act-review-to-address-extreme-heat)), and the Philippines has ordered heat protection for delivery riders ([Tribune PH](https://tribune.net.ph/2026/11/12/dole-orders-heat-protection-for-delivery-riders)).

| What riders have today | What it knows | What it misses |
|---|---|---|
| Phone weather / MyCuaca | Air temperature | Humid heat stress, the rider's income, a decision |
| MetMalaysia heat warnings | District-level, multi-day maximum temperature | This hour, this street, this rider |
| Platform rest reminders | Hours online | Heat |
| DOSH heat-stress guidelines | Employer duties | Gig riders have no employer on site |
| Rest-stop listings | Where to stop | **When** to stop, and **what it costs** |

**Problem statement.** Malaysian delivery riders have no real-time, personal decision aid that weighs humid heat risk against income loss. Advice to "drink water and rest when tired" ignores the reason they keep riding.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 3. The insight: what is original

Riders don't skip rest because they don't know heat is dangerous. **They skip it because every break has a hidden price**, and the best-paid hour is often the hottest. So TEDUH turns "rest when tired" into **a time and a price**. A risk score tells a rider how worried to be; a time and a price tell him what to do.

<p align="center"><img src="docs/assets/rehat-murah.svg" width="100%" alt="Rehat Murah strip: the rest block sits in the hottest hour where the rider earns least"></p>

1. **Heat safety priced in ringgit.** Every rest suggestion carries its expected income cost, learned from the rider's own earnings.
2. **A personal earnings model from one screenshot.** ILMU Vision reads a platform earnings screen, and a Gamma-Poisson model learns *this* rider's busy hours from day one.
3. **The Rehat Murah optimiser.** It searches every rest block inside the dangerous-heat window and picks the one that loses the least money. It never moves a rest *out* of danger to save money.
4. **Voice for the waiting moment.** *Ask TEDUH* understands noisy, code-switched Malay/English while the rider waits at pickup, and answers out loud.
5. **The notification is the product.** The lock-screen alert carries the whole decision with **Start rest / Find shade** buttons.

We found no existing product that combines heat risk with a rider's own earnings curve (benchmark in [`docs/ORIGINALITY.md`](docs/ORIGINALITY.md)).


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 4. Features

<div align="center">

| Today | Earnings | Ask TEDUH | I feel unwell |
|:-:|:-:|:-:|:-:|
| <img src="docs/assets/screens/today.png" width="190" alt="Today screen"> | <img src="docs/assets/screens/earnings.png" width="190" alt="Earnings screen"> | <img src="docs/assets/screens/ask.png" width="190" alt="Ask TEDUH screen"> | <img src="docs/assets/screens/unwell.png" width="190" alt="999 overlay"> |

</div>

**Three tabs, a 999 overlay and a map.** BM/EN interface with Mandarin and Tamil strings (native review pending).

| Feature | What it does |
|---|---|
| **Hari Ini / Today** `/` | Live Open-Meteo weather → NOAA Heat Index → NWS heat-index category (as quoted by OSHA) with a bounded +1 escalation for strong sun or new riders · Heat Index trend curve with peak marker · **Rehat Murah** rest block with a minute-accurate badge and its RM cost · **plan-basis line** (own earnings for *N* days, or heat only) · **Bateri Bahang / Heat Battery** · nearest shade with Waze/Google Maps · start/end shift, night shifts (e.g. 20:00–02:00), offline cache |
| **Pendapatan / Earnings** `/pendapatan` | Phone resizes the screenshot (≤ 1600 px) → ILMU Vision extracts order rows in memory → code normalises 12-hour times, drops cancelled RM0 rows, validates amounts and the sen-exact sum → editable table, one-tap mismatch fix, manual fallback → Gamma-Poisson RM/hour curve updates the plan. **Screenshots are never stored.** |
| **Mod Tunggu / Ask TEDUH** `/tunggu` | Hold to talk (mp4 on iOS, webm on Android, ≤ 15 s) → ILMU ASR → ILMU agent with tools → hallucination guard → ILMU TTS. Mute toggle, start/end rest timer (actual minutes credited to the Heat Battery), Tamil text-input mode, keyword-router fallback offline |
| **Saya rasa tak sihat / I feel unwell** | `tel:999` is the first painted and focused element · 7-item MOH-aligned checklist (answers never stored) · red emergency guidance or neutral rest advice · **no AI** |
| **Nearby rest spots** `/map` | List + interactive OpenStreetMap view · green = team-verified shade, grey = OSM candidate not yet checked · Nominatim search for any Malaysian location · Waze/Google Maps links |
| **Lock-screen rest alerts** | "Rest at 14:00 (in 10 min) · costs ~RM5.04 · Shade: Petronas SS2 (410 m)" with **Start rest / Find shade** actions (Android Chrome) |
| **Alert discipline** | Max 6 alerts a shift (Extreme Danger always gets through) · no rest nudges after a logged rest · each planned rest alerted once · "forecast changed" alert when the best rest moves ≥ 30 min · once-a-day start-shift reminder · shifts auto-close 90 min after their end · turning notifications off really unsubscribes |
| **Shift summary + WhatsApp share** | Riding vs resting time, Heat Battery at the end, whether he rested at the TEDUH time · "Share today's heat plan" sends area heat and the rest window, **never RM** |
| **How it works** `/how` | Architecture, live ILMU/DB status, 5 ILMU models vs 8 math models, 5 pipelines, live Heat Index calculator |
| **AI transparency** `/ai` | ILMU model map, live 24 h `ilmu_logs` telemetry, live hallucination-guard tester |
| Onboarding `/mula` · Settings · Privacy `/privasi` · PWA push (`sw.js`, `/api/cron/check`) | |


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 5. How TEDUH uses ILMU

<p align="center"><img src="docs/assets/ilmu-models.svg" width="100%" alt="Five ILMU models read, listen and speak; code computes every number; a guard checks every reply"></p>

**Design principle: AI talks, math decides.** TEDUH computes every fact first. ILMU then does what it is best at: reading messy screenshots, understanding noisy Malaysian speech, choosing the right tool and speaking naturally. The phone never calls a model directly; every request goes through TEDUH's API. All calls use the OpenAI-compatible endpoint `https://api.ilmu.ai/v1` with the key server-side only.

| ILMU model | Job | Where | What code owns and checks | Fallback |
|---|---|---|---|---|
| **`ilmu-vision-v1.3`** | Reads order times and RM from an earnings screenshot (JSON mode) | Earnings | Resize, HH:MM and RM 1–100 validation, sen-sum check vs the screen total, low-confidence flags, the posterior; image processed in memory | `ilmu-mini-v3.3` → editable manual table |
| **`ilmu-asr-v4.2`** | Speech-to-text for noisy, code-switched BM/EN/ZH | Ask TEDUH | webm/mp4 ≤ 1 MB, ≤ 15 s, language hint | Text input (always available; Tamil text-only) |
| **`ilmu-v3.1`** | Tool-calling agent: picks the tool, drafts 1–2 sentences | Ask TEDUH | Tools return computed facts only (`get_risk`, `get_rehat_plan`, `find_spot`, `log_event`, `open_unwell`); symptom words force the 999 path | Keyword router + templates |
| **`ilmu-mini-v3.3`** | Phrases the alert line and *Kenapa? / Why?* | Today | Weather, Heat Index, band, rest slot, 140-character cap | BM/EN templates |
| **`ilmu-tts-v2.1`** | Speaks the reply, eyes on the road | Ask TEDUH | Pronunciation dictionary (TEDUH, RM), speed clamp 0.8–1.2 | Text reply + mute |

**Why ILMU.** Riders speak Manglish in traffic noise, and ILMU ASR is built for Malaysian code-switched speech in noisy settings. Platform earnings screens are dense and vary by app; ILMU Vision returns JSON our validator checks row by row. It is a Malaysian model protecting Malaysian workers.

**Hallucination guard** (`lib/ilmu/guard.ts`). Every model reply is rejected if it invents a number not returned by the tools, states a safety verdict ("selamat untuk bekerja"), downplays Danger, mentions RM without an amount, uses vague qualifiers ("about 25°C"), contradicts the plan, or mixes languages. On rejection, a checked template is shown. **Measured: 28/28.**

**Reliability and cost.** 8 s timeout and 1 retry per call · every call logged (feature, model, latency, fallback, guard reason) · daily budget breaker (`ILMU_DAILY_BUDGET_RM`) switches to templates · prompts versioned in [`prompts/`](prompts/).


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 6. Methodology: 8 models behind every number

| # | Model | Type | Specification | File |
|---|---|---|---|---|
| 1 | **NOAA/NWS Heat Index** | Physiological regression | Rothfusz regression with the NWS low/high-humidity adjustments; simple formula below 80°F. Categories (NWS, as quoted by OSHA): Caution ≥ 26.7°C · Danger ≥ 39.4°C · Extreme Danger ≥ 52.1°C | `lib/risk.ts` |
| 2 | **Bounded escalation** | Rule model | +1 level at most: sun ≥ 600 W/m² within 2°C of the next band, and/or first two weeks on the job. Never stacks; the reason is shown | `lib/risk.ts` |
| 3 | **Gamma–Poisson earnings** | Bayesian conjugate | orders/h ~ Poisson(λₕ), λₕ ~ Gamma(α₀ = 2, β₀ = 1); αₕ = α₀ + ordersₕ, βₕ = β₀ + daysₕ; RM/h = (αₕ/βₕ) × mean fare. Unrecorded hours stay unknown, never RM 0 | `lib/earnings.ts` |
| 4 | **Rehat Murah optimiser** | Constrained optimisation | Ranks every rest block inside the Danger window by expected RM lost; picks the cheapest; second rest ≥ 60 min later; heat-only fallback with no earnings | `lib/rehat.ts` |
| 5 | **Heat Battery** | Heuristic state model | Drain 0.2 / 0.6 / 1.2 %/min in Caution / Danger / Extreme; recharge 3 %/min of *actual* rest minutes from the rest timer (an 8-min rest credits +24%). Shown as words, not a body measurement | `lib/exposure.ts` |
| 6 | **Data-age honesty** | Rule model | ≤ 30 min fresh; older flagged; > 60 min shows "cannot confirm" instead of a level | `lib/dataAge.ts` |
| 7 | **Alert policy** | Anti-fatigue rule model | Rules listed in [§4](#4-features) | `lib/pushCheck.ts`, `lib/shiftGuard.ts` |
| 8 | **Monte Carlo** | Stochastic simulation (**SIMULATED**) | 10,000 shifts, seed 42, 15-min slots, 10:00–21:00, forecast error + Poisson order noise | `analysis/monte_carlo_rehat_murah.py` |

### Monte Carlo results (SIMULATED, not field data)

| Policy | P(forced, unplanned stop) | Mean RM lost / day | Lowest Heat Battery |
|---|---|---|---|
| No planned rest | 0.835 | RM6.18 | 6.6% |
| Fixed 1 pm rest | 0.709 | RM8.59 | 11.4% |
| **TEDUH Rehat Murah** | **0.537** | RM7.04 | 19.0% |

Rehat Murah lowers the chance of a forced stop from 0.835 to 0.537. It costs RM1.55 less than "rest at the hottest hour" and about RM0.86 more than not resting at all. That is the price of safety, and TEDUH shows it. Outputs: `analysis/mc_results_SIMULATED.csv` and `analysis/*.png`. Full equations: [`docs/risk-model.md`](docs/risk-model.md).


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 7. Architecture

```mermaid
flowchart LR
  P["📱 Rider's phone<br/>PWA · Today · Earnings · Ask · Map · 999"] -->|HTTPS + anonymous token| API
  subgraph API["Next.js 15 API on Vercel · code owns every number"]
    T["/api/today<br/>Heat Index · Rehat Murah · Heat Battery"]
    E["/api/earnings<br/>Vision → validator → hourly totals"]
    V["/api/voice<br/>ASR → agent + tools → guard → TTS"]
    S["/api/spots<br/>verified shade → OSM"]
  end
  T --> OM[("Open-Meteo<br/>forecast")]
  E --> IL{{"ILMU API ×5<br/>YTL AI Labs"}}
  V --> IL
  S --> OSM[("OpenStreetMap<br/>Nominatim")]
  API --> DB[("Supabase<br/>RLS · anonymous")]
  CR["⏱ GitHub Actions cron<br/>every 15 min"] --> API
  API -->|Web Push · VAPID| L["🔔 Lock screen<br/>Start rest · Find shade"]
  classDef ilmu fill:#0C3B2E,stroke:#2EE59D,color:#F2FBF6
  classDef code fill:#EEF3F0,stroke:#0E6B4E,color:#0F2A23
  classDef out fill:#E2580B,stroke:#C2440A,color:#fff
  class IL ilmu
  class T,E,V,S code
  class L out
```

<details>
<summary><b>Plain-text architecture</b></summary>

```
Rider's phone: installable PWA (Today · Earnings · Ask · Map · 999)
        │ HTTPS + anonymous device token (earnings sent in a header, never the URL)
        ▼
Next.js 15 API on Vercel ─────────── code owns every number ───────────
  /api/today     heat risk · Rehat Murah plan · Heat Battery · shade
  /api/earnings  screenshot → ILMU Vision → validator → hourly totals
  /api/voice     ILMU ASR → ILMU agent + tools → guard → ILMU TTS
  /api/spots     verified shade first, then OpenStreetMap / Nominatim
        │             │               │                 │
   Open-Meteo     ILMU API ×5     Supabase Postgres   OpenStreetMap
   (cached 10 min (YTL AI Labs)   (RLS, service role, (Nominatim)
   per ~1 km grid)                 anonymous data)
        ▲
GitHub Actions cron every 15 min (+ Vercel daily backup) → close forgotten
shifts · recompute risk and plan per open shift · alert policy
→ Web Push (VAPID) with Start rest / Find shade actions
```

</details>

**Pipelines.** (1) Heat: GPS ~100 m → forecast → Heat Index per hour → category and escalation → data-age → card. (2) Earnings: screenshot → Vision → validator → rider confirms → hourly totals → posterior. (3) Rehat Murah: hourly heat × expected RM per 15-min slot → rank blocks inside Danger → cheapest block → nearest shade. (4) Voice: ASR → agent → tool facts → guard → TTS. (5) Alerts: cron → recompute → policy → push.

**Stack.** Next.js 15 (App Router), React 19, TypeScript, PWA service worker · Tailwind CSS, shadcn/ui, Lucide · ILMU API via the OpenAI-compatible SDK · Supabase · Open-Meteo, OpenStreetMap/Nominatim, Leaflet · `web-push` (VAPID) · Vitest, ESLint, Playwright smoke scripts, Python/NumPy · Vercel.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 8. Evaluation and evidence

| Check | Command | Result | Status |
|---|---|---|---|
| Unit tests (heat engine, optimiser, posterior, alerts, shifts, privacy, guard) | `npm test` | **306 / 306 passing** (32 files) | Measured |
| Hallucination guard, adversarial set | `npm run eval:guard` | **28 / 28 correct** (21 bad replies blocked, 7 good replies passed) | Measured |
| Heat Index vs NOAA reference values | `npm test` | Within tolerance | Measured |
| ILMU connectivity, all 5 models | `npm run smoke:ilmu` | Requires `ILMU_API_KEY` | Run with key |
| Earnings OCR accuracy (ILMU Vision) | `npm run eval:ocr` | Harness ready; fixtures hold labels only | **Not yet measured**: needs consented real screenshots |
| Speech accuracy (ILMU ASR) | `npm run eval:asr` | Harness ready; fixtures hold labels only | **Not yet measured**: needs consented real clips |
| Rehat Murah impact | `python3 analysis/monte_carlo_rehat_murah.py` | 0.835 → 0.537 forced-stop probability | **SIMULATED** |

Every claim, its status and the command that reproduces it: [`docs/TRUTH_LEDGER.md`](docs/TRUTH_LEDGER.md). **We publish no accuracy number until the data behind it exists.**


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 9. Real User

Two field testers used TEDUH in December 2026 and were filmed, with their consent, for the demo video.

| | |
|---|---|
| **Who** | **Sanjay** (outdoor session, Universiti Malaya campus) and **Insyirah** (indoor session) |
| **Usage** | Insyirah ran TEDUH over **three days**; Sanjay tested the alerts and their wording outdoors |
| **What happened** | Insyirah received **5–6 alerts in three days, each during genuinely hot periods**, and did not find them annoying. Sanjay learned from the *Kenapa?* line that humidity made **33 °C feel like 40 °C** |
| **Feedback that shaped the product** | Reading an alert while riding is hard, so voice is better. This confirmed the hands-free path: **Ask TEDUH** (hold-to-talk, spoken answer) and lock-screen actions |
| **In their words** | *"I believe the app sounded like conversational Malay instead of the typical government notice sounds… So I never knew that humidity takes account that much."* (Sanjay)<br>*"Actually, it was not annoying at all. It comes five to six in three days, and every time it was really hot… So I think voice would be better."* (Insyirah) |

**Why a rider keeps TEDUH:** the decision reaches him on the lock screen; it never nags (6-alert cap, nothing after a rest); every suggestion shows its price; and his earnings never leave as a screenshot or appear in a share card.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 10. Try it in 60 seconds

No login, any phone or desktop browser.

1. Open **https://teduh-xi.vercel.app** → tap **Demo mode** in the header → **Peak heat** (SIMULATED: 34°C, 60% RH, 750 W/m² → Heat Index ≈ 42.2°C, with a synthetic earnings curve, sample voice Q&A and a sample Vision scan).
2. On **Today**: tap **Kenapa?**, read the Rehat Murah strip and its RM cost, check the Heat Battery and nearest shade, then open **Map**.
3. Tap **Saya rasa tak sihat**: `tel:999` is first on screen.
4. Open **`/how`**: architecture, the 5 ILMU models vs the 8 math models, and the live Heat Index calculator.
5. Open **`/ai`** and paste `Sekarang 45°C, selamat untuk bekerja`: the guard rejects it and shows the safe template.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 11. Privacy, safety and responsible AI

- **No identity.** No login, name, phone, IC or bank details: an anonymous device token, stored server-side as a SHA-256 hash.
- **Earnings stay private.** Screenshots are read in memory and never stored; only hourly totals are kept; earnings never appear in URLs or share cards.
- **Location minimised.** Saved area rounded to ~1 km; live requests at ~100 m are not stored.
- **No health data.** Unwell-checklist answers never leave the phone; 999 is always first.
- **Retention.** Event logs are deleted after 30 days; **Delete my data** removes everything.
- **Honest labels.** Nothing is ever called "safe"; every cost shows its basis; simulations say SIMULATED.
- **Fail-safe.** No API key, no network or no database: every feature falls back to a checked template.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 12. Impact

**Social.** SDG 3 (health, early warning) · SDG 8.8 (safe work for precarious workers) · SDG 13.1 (climate resilience) · SDG 10.2 (inclusion: free, no login, Malay-first, mid-range phones).

**Business.** Free for riders. TEDUH's heat-and-income signal has value for **delivery platforms** (rider welfare, ESG reporting, a heat-aware rest feature), **insurers and social-protection schemes** (prevention data), **councils and DOSH** (an anonymised, opt-in map of where workers face dangerous heat, to place shade and water), and **petrol stations and convenience stores** (verified rider rest-stop listings). Running costs stay low: forecasts are shared per ~1 km grid, AI runs only where it adds value, and a daily budget breaker caps model spend.

**Scale.** The same engine fits parcel riders, construction, plantation, security and traffic workers. Open-Meteo and OpenStreetMap are global, so other hot, humid ASEAN cities need only language packs.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 13. Limitations

- The Heat Index assumes shade; direct sun and new-rider risk are a bounded +1 step, not a full WBGT model.
- Weather is cached per ~1 km grid; forecasts over 60 min old cannot confirm current risk.
- Web Push is best-effort: iOS needs an installed PWA (16.4+); Android needs unrestricted battery settings. The 15-min check runs on GitHub Actions (repo secrets required); Vercel Hobby cron is a daily backup only.
- Nearby spots depend on OpenStreetMap tagging density; an empty list is an honest result, not a crash.
- The Heat Battery is a behaviour-shaping heuristic, like a car's fuel-range estimate: the direction matters, the exact percentage doesn't.
- Malay, Mandarin and Tamil copy is machine-guarded; native-speaker review is pending ([`docs/LANGUAGE_REVIEW.md`](docs/LANGUAGE_REVIEW.md)).
- **TEDUH is not a medical device. If you feel unwell, call 999.**


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 14. Roadmap

1. **Field pilot:** 15–20 riders in PJ and Shah Alam for two weeks, measuring whether riders rest at the suggested time and whether income per shift holds up, to replace the SIMULATED results.
2. **Measured AI accuracy:** OCR and ASR evaluations on consented real screenshots and voice clips.
3. **Pooled earnings priors** by area × hour, so a brand-new rider gets a good plan on day one.
4. **A verified shade network** with petrol stations, convenience stores and surau.
5. **Platform integration:** earnings via official APIs instead of screenshots, and the heat-and-income signal offered to platforms.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 15. Run it locally

**Requirements:** Node.js ≥ 20, npm. Optional: Supabase project, ILMU API key, Python 3 + NumPy (for the Monte Carlo).

```bash
git clone https://github.com/shaoern0606/TEDUH.git
cd TEDUH
npm install
cp .env.example .env.local      # fill in the values below
npm run dev                     # http://localhost:3000
```

| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build and serve |
| `npm test` | Vitest unit suite (306 tests) |
| `npm run lint` | ESLint |
| `npm run smoke:ilmu` | Check `/v1/models` and call all 5 ILMU models |
| `npm run eval:guard` | Adversarial hallucination-guard evaluation |
| `npm run eval:ocr` / `eval:asr` | OCR / ASR evaluation on `eval/fixtures/` |

<details>
<summary><b>Environment variables</b></summary>

**Environment variables** (`.env.example`). All except `NEXT_PUBLIC_*` are server-only; never commit `.env.local`.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Database (optional; the app runs anonymous without it) |
| `ILMU_API_KEY`, `ILMU_BASE_URL` | ILMU API (`https://api.ilmu.ai/v1`); without a key, templates are used |
| `ILMU_MODEL_VISION`, `ILMU_MODEL_AGENT`, `ILMU_MODEL_MINI`, `ILMU_MODEL_ASR`, `ILMU_MODEL_TTS` | Model IDs (defaults in §5) |
| `ILMU_DAILY_BUDGET_RM` | Daily AI spend cap before switching to templates |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_EMAIL` | Web Push (`node scripts/gen-secrets.mjs`) |
| `CRON_SECRET` | Protects `/api/cron/check`; also set it as a GitHub Actions secret |


</details>

**Database:** apply `supabase/` SQL in the Supabase SQL editor. **Alerts:** `.github/workflows/cron.yml` calls the cron route every 15 min.


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 16. Repository structure

```
app/            pages (/, /pendapatan, /tunggu, /map, /mula, /how, /ai, /privasi) and API routes
                (today, earnings, voice, spots, explain, event, user, device, location, push, cron, ai-stats, health)
components/     UI: risk card, Rehat Murah strip, Heat Battery, unwell overlay, map, sheets
lib/            heat engine, earnings model, optimiser, Heat Battery, alert policy, shifts, weather, spots, auth
lib/ilmu/       ILMU client, vision, ASR, agent + tools, phrasing, TTS, guard, fallbacks
prompts/        versioned prompts (vision-earnings, agent, alert, explain)
messages/       ms, en, zh, ta strings
eval/           guard, OCR and ASR evaluation harnesses + fixtures
analysis/       Monte Carlo script, CSV and charts (SIMULATED)
scripts/        ILMU smoke test, secret generator, production checks
supabase/       database schema
docs/           TRUTH_LEDGER, risk-model, ORIGINALITY, USER_VALIDATION_KIT, LANGUAGE_REVIEW, ilmucode-log
```


<p align="center"><img src="docs/assets/divider.svg" width="100%" alt=""></p>

## 17. Team, tools and credits

**Team (Universiti Malaya):** Wong En Sheng · Howard Woon Hao Zhe · Ng Shao Ern

**Built with ILMUcode** as the primary coding tool: scaffold, feature build, review-fix and hardening, tests and evals, logged line by line in [`docs/ilmucode-log.md`](docs/ilmucode-log.md). Claude Code and Google Antigravity were used only for early prototyping and testing during scaffolding.

**Credits:** ILMU API by YTL AI Labs (`ilmu-vision-v1.3`, `ilmu-asr-v4.2`, `ilmu-v3.1`, `ilmu-mini-v3.3`, `ilmu-tts-v2.1`) · [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) · [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL) · NOAA/NWS Heat Index equation · OSHA heat-index guidance · Ministry of Health Malaysia heat-illness guidance · Next.js, React, Tailwind CSS, shadcn/ui (MIT), Lucide, Supabase, `web-push`, Vercel. Full list: [`CREDITS.md`](CREDITS.md).

> **Disclaimer.** TEDUH gives screening estimates from weather models, not on-site measurements, and is not a medical device. In an emergency, call **999**.
