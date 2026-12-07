# TEDUH — Proposal (Full)

> **One line:** TEDUH tells a delivery rider *when* to rest in the heat, choosing the moment that costs him the least money, and talks to him by voice while he waits for orders.
>
> **Event:** ILMUcode: Jom Bina Hackathon (YTL AI Labs). Build Week 1–8 Dec 2026. **Submission deadline: 8 Dec 2026, 11:59am** (use this, not 12:00pm). Live URL must work until 14 Dec, and until Finals Day for Top 10.
>
> **Status of numbers in this file:** every number is either (a) from a cited public source, (b) computed by our code, or (c) marked **SIMULATED** (synthetic Monte Carlo, not real data). Nothing else.

---

## 1. The hook

> **"Your phone says 32°C. Your body feels 39°C."**

TEDUH is the first heat tool that treats a rider's **income** as part of the safety problem. Weather apps tell him the temperature, and safety guides tell him to rest. Nothing tells him **which 30 minutes of today he can rest in without losing his lunch-rush money.**

---

## 2. Problem statement

### 2.1 In one paragraph
Malaysian p-hailing riders work through dangerous humid heat because they are paid per order: if a rider stops because of the heat, the income is simply lost ([Aliran](https://m.aliran.com/thinking-allowed-online/delivery-riders-are-paying-the-price-for-our-convenience)). Their busiest window (11:30am–2pm) overlaps the hours of highest solar radiation ([The Star](https://www.thestar.com.my/news/environment/2026/06/08/ecowatch-working-in-the-age-of-heat)). The tools they have (phone weather, MetMalaysia district warnings, DOSH employer guidelines) give **numbers or rules, not a decision**. So riders wait until symptoms appear, and they mistake early heat exhaustion for ordinary tiredness.

### 2.2 Formal problem statement
> Outdoor delivery riders in Malaysia lack a real-time, personal decision aid that weighs **heat risk** against **income loss**. Without one, they skip rest during dangerous heat, and preventable heat illness keeps happening and keeps being under-reported.

### 2.3 Evidence (cited)
| Fact | Source |
|---|---|
| 90% of 51 Klang Valley riders surveyed felt conditions became hotter; many reported headaches, dizziness, fatigue | [KiniTV / Malaysiakini survey](https://m.aliran.com/web-specials/on-the-road-in-rising-heat-the-daily-reality-of-malaysias-delivery-riders) |
| Riders are paid per delivery; no paid rest or sick leave | [Aliran](https://m.aliran.com/thinking-allowed-online/delivery-riders-are-paying-the-price-for-our-convenience) |
| Busiest period (noon–2pm) = highest solar UV | [The Star, Jun 2026](https://www.thestar.com.my/news/environment/2026/06/08/ecowatch-working-in-the-age-of-heat) |
| Calls to treat heat as an occupational hazard under the Gig Workers Act | [FMT, Jun 2026](https://www.freemalaysiatoday.com/category/nation/2026/06/23/santiago-calls-for-gig-workers-act-review-to-address-extreme-heat) |
| Philippines DOLE ordered platforms to protect riders from heat (Nov 2026): the problem is regional and policy-relevant | [Tribune PH](https://tribune.net.ph/2026/11/12/dole-orders-heat-protection-for-delivery-riders) |
| A humid 32°C / 66% RH afternoon gives HI ≈ 39°C (computed by `lib/risk.ts`, NOAA formula) | Our code, unit-tested |

### 2.4 Root causes → what TEDUH attacks
| Root cause | Why current tools miss it | TEDUH answer |
|---|---|---|
| Humidity is invisible | Phone shows air temperature only | Heat Index from temp + RH, every 15 min |
| Rest costs money | No tool knows the rider's income curve | **Rehat Murah**: rest slot chosen against *his own* earnings by hour (from screenshot) |
| No hands free | Riders juggle 2–3 platform apps; can't type | **Mod Tunggu**: voice in (ILMU ASR, noisy, code-switched), voice out (ILMU TTS) |
| Advice is generic | Same text for everyone | ILMU phrases the computed decision in his language; code owns every number |
| "Tahan" culture | Pushing through is normal | Frame rest as *smart money*, not weakness: "Rest at 2:15, you lose ~RM3" (the cost comes from his own earnings, not a guess) |

---

## 3. Target user and the Real User

- **Primary persona:** Food-delivery rider in Klang Valley, 18–35, Android mid-range phone on a handlebar mount, WhatsApp-heavy, speaks BM/Manglish (or Mandarin/English).
- **Real User (required by Terms §8.1):** `[NAME]`, `[platform]` rider in `[area]`, known to `[teammate]`. **Must be outside the team.** Written consent before use or recording (Terms §16.1).
- **Data we never collect (Terms §16.2):** IC number, bank details, health conditions. The unwell checklist is **never stored**. Earnings screenshots are **processed in memory and discarded**; only hourly totals are kept.

---

## 4. Solution overview

### 4.1 What TEDUH is
A mobile-first **PWA** (no Play Store, works by link) with **3 tabs**:

1. **Hari Ini (Today):** current heat level (colour + icon + word), Heat Index, today's timeline (heat × expected earnings) with the **Rehat Murah** slot highlighted, nearest shade spot, and an Exposure Index battery.
2. **Pendapatan (Earnings):** snap or upload a platform earnings screenshot. **ILMU Vision** extracts each order (time and RM) into a table the rider can correct. Code turns it into his personal "RM per hour" curve.
3. **Mod Tunggu (Waiting Mode):** a big hold-to-talk button for the 5–10 minutes he waits outside a restaurant. **ILMU ASR** understands noisy, code-switched speech ("bro panas gila, bila boleh rehat?"). An **ILMU** agent calls our tools, code computes the answer, and **ILMU TTS** speaks it back.

Always on screen: a red **[Saya rasa tak sihat]** button. It opens the overlay with **999 first**, a fixed checklist and cooling steps. No AI touches it.

### 4.2 Design principles
1. **Code decides, ILMU talks.** Heat level, rest slot, RM figures and emergency steps are deterministic and unit-tested. ILMU does what only ILMU does well: reads messy screenshots, understands noisy Malaysian speech, and speaks naturally.
2. **Foreground-first, push as a bonus.** The core loop works in under 10 s when the app is opened. Push alerts are best-effort.
3. **Works with zero AI.** No API key, offline, location denied: the app still shows the level, plan and 999 (template fallbacks plus manual earnings entry).
4. **Never says "safe".** The lowest level is `Rendah / Low`. No "selamat untuk bekerja".
5. **Glanceable.** One colour, one number, one sentence. Readable on a handlebar in sunlight.

### 4.3 Signature innovation (what no one else does)
| Feature | Why it is new |
|---|---|
| **Rehat Murah**: rest timing optimised against the rider's *own* income curve | Grab's rest nudge counts online hours; heat apps ignore income. We found no tool that combines both. |
| **Earnings-by-screenshot**: ILMU Vision OCR → personal Gamma-Poisson earnings model | Zero typing; uses ILMU's handwritten/printed OCR strength. |
| **Mod Tunggu**: voice agent built for the *waiting moment* (interview Q4: the worst heat is standing outside the restaurant) | Uses ILMU ASR's code-switching and noise handling, which global models handle poorly. |
| **Hallucination guard, shown live** on `/ai` | Judges from an AI lab can watch the validator reject invented numbers. |

### 4.4 Explicitly *out* of scope (cut from earlier versions to protect the 40%)
RAG corpus, photo spot verification, comfort votes, Kawan Teduh, Telegram, multi-day hot-night factor, WBGT, weekly reports, 11-screen navigation. These go to Roadmap §14.

---

## 5. Objectives and success metrics

| # | Objective | Target (by 7 Dec) | Measured by |
|---|---|---|---|
| O1 | Working product on a live URL | All 3 tabs + overlay work on Android Chrome and iPhone Safari | Playwright smoke + 2-device manual test |
| O2 | Accurate earnings extraction | ≥ 95% of order amounts correct on Real User's screenshots (≥ 10 screenshots, hand-labelled) | `eval/ocr_eval.ts` |
| O3 | Voice works in real noise | ≥ 90% intent accuracy on 30 utterances recorded at a real pickup spot (with consent) | `eval/asr_eval.ts` |
| O4 | Planner adds value | In simulation, lower P(forced stop) than "no rest" at ≤ RM2 extra expected loss | `analysis/monte_carlo_rehat_murah.py` (**done, see §9**) |
| O5 | Real User actually uses it | Opens TEDUH on ≥ 3 days; takes a planned Rehat Murah rest on ≥ 2 days | `events` table logs |
| O6 | Zero-AI resilience | All tabs usable with `ILMU_API_KEY` empty | Fault-injection test |

---

## 6. Hypotheses (pre-registered before Real User data)

| ID | Hypothesis | Test | Pass rule | Honest limit |
|---|---|---|---|---|
| H1 | ILMU Vision extracts per-order time + amount from platform earnings screenshots | 10+ labelled screenshots | amount accuracy ≥ 95%, sum check matches screen total | Screenshot layouts vary by platform/version |
| H2 | ILMU ASR + intent agent understands noisy code-switched rider speech | 30 recorded utterances, 6 intents | intent accuracy ≥ 90% | Recorded by our team + Real User only |
| H3 | Rehat Murah reduces forced unplanned stops vs no planned rest without large income loss | 10,000-run Monte Carlo | ΔP(forced) < 0 and Δloss ≤ RM2 | **SIMULATED**, heuristic Exposure Index |
| H4 | Rehat Murah beats the naive "rest at the hottest hour" rule on income lost | same Monte Carlo | Δloss < 0 vs fixed 1pm | **SIMULATED** |
| H5 | Open-Meteo hourly HI forecast is accurate enough to plan 1–4 h ahead | Backtest: forecast vs observed HI, 14 days, PJ grid | MAE ≤ 1.5°C at 1–3 h lead | Grid ~1 km; not street level |
| H6 | The Real User follows ≥ 1 planned rest per working day | event logs over 3 days | ≥ 2 of 3 days | n = 1 → a **case study**, not a statistical claim |

---

## 7. Methodology

### 7.1 System loop (agentic, visible)
```
observe  → Open-Meteo forecast (15 min) + rider earnings model + location grid
plan     → risk engine (HI, OSHA band, ≤1 escalation) → Rehat Murah optimiser → Exposure Index
act      → screen update / push alert / spoken alert in Mod Tunggu
verify   → validator: numbers in ILMU text must exist in input JSON; banned safety verdicts
deliver  → rider sees/hears ONE action
update   → logs rest/water/voice events → earnings posterior updates nightly → next plan
```

### 7.2 Heat engine (`lib/risk.ts`, pure functions)
1. **Heat Index:** NOAA Rothfusz regression in °F (simple formula when HI < 80°F; full regression with NWS low-RH (<13%) and high-RH (>85%) adjustments), converted to °C.
2. **Band (NWS heat-index categories as quoted by OSHA):** `low` < 26.7°C · `caution` 26.7–39.4 · `high` 39.4–52.1 · `very_high` ≥ 52.1. Heat Index alone is not a full worksite heat assessment (OSHA); the app states this.
3. **One escalation at most:** +1 level if (solar ≥ 600 W/m² **and** HI within 2.0°C below the next band) **or** the rider self-declares < 2 weeks on the job. If both apply, still +1, with reason `sun_and_new_worker`.
4. **Data age:** stale > 30 min; > 60 min shows "cannot confirm current risk" instead of a level.

### 7.3 Earnings model (time series by hour of day, Bayesian)
- Input: order list `[{time, amountRM}]` from screenshots (or manual entry).
- Per hour-of-day `h`: orders ~ Poisson(λ_h); prior λ_h ~ Gamma(α₀ = 2, β₀ = 1) (≈ 2 orders/h, weak).
- Posterior after `d` days: α_h = α₀ + Σ orders_h, β_h = β₀ + d. **Expected RM/h** = (α_h/β_h) × mean fare.
- Why this model: it works from **day 1 with 1 screenshot** (the prior carries it) and sharpens daily. A deep model needs data we don't have; we say so.
- Weekday/weekend split once ≥ 3 days of each exist (Roadmap).

### 7.4 Rehat Murah optimiser (`lib/rehat.ts`)
- Decision: one 30-min rest block (configurable 15/20/30) inside today's shift.
- Constraint: block must lie inside the forecast `high`/`very_high` window (if none, use the max-HI slot).
- Objective: minimise expected income lost = Σ expected RM over the block; tie-break toward the hotter block.
- Second rest: if the projected Exposure Index drops below 25% later, propose a second block by the same rule.
- Output: `{ restStart, restEnd, expectedLossRM, avoidedHighMinutes, reason }`. ILMU only phrases it.

### 7.5 Exposure Index ("Bateri Bahang", heuristic)
Drain 0 / 0.2 / 0.6 / 1.2 % per minute in low / caution / high / very_high; recharge +3 % per rest minute; clamp 0–100; start 100. **Labelled in-app as a heuristic estimate, not a medical measure**, and documented as tunable in `docs/risk-model.md`. It is used to time a *second* rest and to explain trade-offs. It is not a health claim.

### 7.6 Monte Carlo evaluation (`analysis/monte_carlo_rehat_murah.py`)
- 10,000 simulated rider-days, 10:00–21:00, 15-min resolution.
- Weather uncertainty: actual = forecast + N(0, 1.0°C) day bias + N(0, 0.4°C) slot noise; RH ± N(0, 5%) + N(0, 2%).
- Income uncertainty: orders ~ Poisson(true λ_h); fares ~ N(RM5.8, 1.6) clipped ≥ RM3. The planner sees only the **posterior** from 5 synthetic history days, not the truth.
- Baseline behaviour (from interviews): a rider with no plan keeps going until the Exposure Index hits 0, then is forced into a 30-min unplanned stop (often during a busy hour).
- Policies: **A** no planned rest · **B** fixed 13:00–13:30 · **C** TEDUH Rehat Murah (planned once from the morning forecast).

### 7.7 Forecast backtest (H5, planned, Day 2)
Pull 14 days of Open-Meteo *historical forecast* and *archive observed* values for the Real User's grid. Compute HI for both. Report MAE and bias by lead time (1, 2, 3, 4 h). If MAE > 1.5°C, widen the plan window and say so on `/ai`.

### 7.8 AI quality evaluation
- **OCR:** hand-label 10+ screenshots → field accuracy, sum-check pass rate.
- **ASR + intent:** 30 clips × 6 intents (`bila_rehat`, `tahap_panas`, `tempat_teduh`, `log_rehat`, `log_minum`, `tak_sihat`). Report accuracy and a confusion matrix.
- **Validator:** adversarial set of 20 outputs (invented numbers, "selamat untuk bekerja", "no risk"); target 100% caught.
- **Latency:** p50/p95 per ILMU call from `ilmu_logs`.

---

## 8. Architecture (summary; details in `03_Architecture_and_ILMU_Integration.md`)

```
Rider phone (PWA, Next.js) ──HTTPS──► Next.js API routes on Vercel
   │  service worker (offline shell, push)        │
   │                                              ├─► Open-Meteo (forecast, archive)
   │                                              ├─► ILMU API https://api.ilmu.ai/v1
   │                                              │     ilmu-vision-v1.3   (earnings OCR)
   │                                              │     ilmu-asr-v4.2      (voice in)
   │                                              │     ilmu-v3.1          (agent + tools)
   │                                              │     ilmu-mini-v3.3     (short phrasing)
   │                                              │     ilmu-tts-v2.1      (voice out)
   │                                              ├─► Supabase Postgres (users, events, earnings_hourly, logs)
   │                                              └─► web-push (VAPID) ◄── cron every 15 min
```

---

## 9. Results so far (SIMULATED — synthetic data, 10,000 runs)

Run with `python3 analysis/monte_carlo_rehat_murah.py` (seed 42). Raw output: `analysis/mc_results_SIMULATED.csv`.

| Policy | Income lost/day mean (RM) | p95 (RM) | Lowest Exposure Index (mean) | P(index < 20%) | Minutes working at High+ | **P(forced unplanned stop)** |
|---|---|---|---|---|---|---|
| A. No planned rest | 6.18 | 23.31 | 6.6% | 0.912 | 221.6 | **0.835** |
| B. Fixed 1pm rest | 8.59 | 25.87 | 11.4% | 0.787 | 203.6 | 0.709 |
| C. **TEDUH Rehat Murah** (planned 14:15–14:45) | 7.04 | 24.17 | 19.0% | 0.653 | 199.6 | **0.537** |

**Reading it honestly:**
- vs **no plan (A)**: TEDUH cuts the chance of a forced, unplanned stop from 83.5% to 53.7%, at **+RM0.86/day** expected income. H3 **passes** (Δloss ≤ RM2).
- vs **naive 1pm rule (B)**: TEDUH loses **RM1.55/day less** and is better on every safety metric. H4 **passes**.
- **Limits:** synthetic inputs; the Exposure Index rates are heuristic; one rest block only. A 54% forced-stop rate means one block is not enough on a hot day, which is why the app proposes a **second** block when the index falls below 25%. These numbers must be re-run with the Real User's real earnings and the live forecast before being quoted as findings. Until then they are a method demo.

Figures: `analysis/rehat_murah_timeline_SIMULATED.png`, `analysis/mc_distributions_SIMULATED.png`.

---

## 10. Mapping to the judging criteria

| Criterion (weight) | What we show |
|---|---|
| **Working product (40%)** | Live PWA; 3 tabs and the overlay work end to end; `/demo` triggers a hot-noon scenario any time; unit-tested risk engine; zero-AI fallback; uptime monitor |
| **Real-world usefulness (30%)** | Real User's own screenshots → his own earnings curve → his own Rehat Murah slot; logged rests over ≥ 3 days; his quote; voice clips recorded at his pickup spot |
| **Creativity (20%)** | Income-aware heat safety (new combination); voice agent for the waiting moment; screenshot-to-model with zero typing |
| **Demo (10%)** | 2-min technical video: real screenshot → OCR table → plan; real noisy voice question → spoken answer; `/ai` validator catching a fake number |

AI-assisted scoring (Terms §11.1) → README puts problem, user, outcome and "test in 60 seconds" in the first screen.

---

## 11. Competitive landscape

| Option | What it does | Gap TEDUH fills |
|---|---|---|
| Phone weather / MyCuaca | Temperature, "feels like" | No decision, no income, no voice |
| MetMalaysia heat warnings | District level, 3-day sustained max temp | Not hourly, not personal, not humidity-driven |
| DOSH 2016 guidelines | Employer guidance | Riders have no employer on site |
| Grab rest reminder | Based on online hours | Not heat, not income-optimal, Grab-only |
| Singapore myENV WBGT | Public heat-stress info | Not Malaysia, not rider decision |

---

## 12. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| December rain → few High-heat hours during the Real User window | Medium | High | Rehat Murah still plans for Caution; `/demo` shows High; the evidence shows the app correctly saying "Rendah" (trust) |
| Screenshot layout not parsed | Medium | High | JSON-schema prompt + sum check + manual correction table + manual entry fallback |
| ILMU API down or slow | Low–Med | Medium | 3-s timeout, templates, cached phrasing; Vision fallback to `ilmu-mini-v3.3` (image input supported) |
| Push not delivered (battery savers, iOS) | Medium | Medium | Foreground-first; set up the Real User's phone in person; in-app alert in Mod Tunggu |
| Scope creep | High | High | 3 tabs only; freeze features 6 Dec 6pm |
| Over-claiming | Medium | High | SIMULATED labels; n = 1 called a case study |
| Privacy (earnings) | Low | High | Image never stored; hourly totals only; delete-my-data |

---

## 13. Privacy, safety, compliance
- Built with ILMUcode (Terms §8.2); commits only 1–8 Dec (§8.3); `docs/ilmucode-log.md`.
- Real User written consent (§16.1); no IC, bank or health data (§16.2); the unwell checklist is not stored.
- Anonymous device token (32-byte random; server stores SHA-256 only). GPS rounded to ~1 km on device.
- Not a medical device. Estimates only. In an emergency, call 999.
- Credits: Open-Meteo (CC BY 4.0), OpenStreetMap (ODbL), ILMU API, Leaflet, shadcn/ui.

---

## 14. Roadmap
| Phase | When | What |
|---|---|---|
| 0 | Dec 2026 | This MVP, 1 Real User |
| 1 | Jan–Mar 2027 | 30–50 riders via a rider association; weekday/weekend earnings models; calibrate Exposure Index against comfort self-reports |
| 2 | Q2 2027 | Verified rest-spot network (petrol stations, surau); WhatsApp voice-note channel |
| 3 | Q3 2027 | Platform partnership: plug the heat × income signal into rider apps; anonymised heat-exposure map for councils |

---

## 15. References
- ILMUcode: Jom Bina Terms (provided PDF): §8 challenge, §9 submission, §10 criteria, §11 judging, §16 Real User.
- ILMU API docs: models overview, speech-to-text, text-to-speech — https://docs.ilmu.ai
- NOAA/NWS Heat Index (Rothfusz) — https://www.weather.gov/ama/heatindex
- OSHA, *Using the Heat Index: A Guide for Employers*.
- Open-Meteo Forecast and Historical APIs — https://open-meteo.com
- Sources in §2.3.
