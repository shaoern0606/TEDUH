# TEDUH — Humidity-Aware Heat Risk & Rehat Murah for Malaysian Riders

> **One-line pitch:** TEDUH turns live weather and a rider's own earnings into one clear decision — *rest at 14:15, lose about RM3* — plus a hands-free voice assistant for waiting at pickup spots and a 999-first unwell overlay.

- **Live URL:** https://teduh-xi.vercel.app
- **GitHub Repo (submission):** https://github.com/shaoern0606/TEDUH
- **Demo Video (≤ 2:00):** _Pending final recording_
- **Built for:** Malaysian food-delivery rider

> **Verification & evidence docs:** `docs/TRUTH_LEDGER.md` (claim-by-claim status with commands),
> `docs/ORIGINALITY.md` (named, sourced benchmark winners), `docs/USER_VALIDATION_KIT.md` (field
> protocol), `docs/LANGUAGE_REVIEW.md` (native-speaker review checklist — languages are
> machine-guarded, human review pending).

> **Evidence status (honest, updated 2026-12-07):** Real User profile, consent, screenshots and
> field usage logs are **not yet collected** — they are pending, not done. OCR/ASR fixtures contain
> labels only (no media yet), so those evals are unrun. Monte Carlo results are synthetic (SIMULATED).
> Eligibility: the build was written with ILMUcode (see `docs/ilmucode-log.md` and `CREDITS.md`);
> Claude Code and Google Antigravity were used only for early prototyping/testing during scaffolding
> and none of the shipped implementation.

---

## The Problem
Malaysian delivery riders ride through high heat and humidity where air temperature alone understates thermal strain (34°C at 60% RH feels like ~42°C Heat Index), and stopping during peak lunch rush directly cuts hourly income. Generic weather apps give a raw temperature without telling a rider *when* stopping hurts their wallet least.

---

## Test in 60 Seconds
1. On **`/` (`Today`)**, tap **Demo mode** in the header and pick the **Peak heat** scenario — the **SIMULATED** hot-noon scenario (`34°C`, `60% RH`, `750 W/m²` → `HI ≈ 42.2°C`), synthetic earnings curve, sample voice Q&A (Ask TEDUH tab) and sample Vision scan (Earnings tab). (`/demo` now just redirects to `/`.)
2. Open **`/` (`Hari Ini`)** — tap `Kenapa?`, check the `Rehat Murah` strip (HI curve + peak marker), `Bateri Bahang`, and nearest shade spot (tap `Map` for the full list/map view), then tap **`Saya rasa tak sihat`** (`tel:999` is the first painted and focused element).
3. Open **`/how`** — the full system on one page: architecture diagram, live ILMU/DB status, the 5 ILMU models vs the 8 math models, the 5 pipelines, and a **"Try the math"** Heat Index calculator using the same code the app uses.
4. Open **`/ai`** — inspect the ILMU model map (EN/BM), live 24 h `ilmu_logs` telemetry, and test the **Hallucination Guard** live (paste `"Sekarang 45°C, selamat untuk bekerja"` → rejected, with the replacement template shown).

---

## Features (3 Bottom Tabs + Overlay + Map)
1. **Hari Ini (`/`)**: Live Open-Meteo weather → NOAA Heat Index → OSHA bands + non-stacking `+1` sun/new-worker escalation, `Rehat Murah` earnings-aware rest block (minute-accurate rest badge, HI trend curve, peak marker), heuristic `Bateri Bahang` (Exposure Index — drains in heat, recharges on logged rests), nearest shade spot with Waze/Google Maps links, `Mula/Tamat Syif`, night shifts (e.g. `20:00–02:00`), and offline cache.
2. **Pendapatan (`/pendapatan`)**: Client-side JPEG resize (≤ 1600 px) → `ILMU Vision` extracts order rows in memory → code normalises printed times (12-hour `PM/AM` → 24 h), drops cancelled `RM0` rows, validates amounts and sen sum → editable table + manual fallback + one-tap mismatch fix → Gamma-Poisson RM/hour curve updates `Rehat Murah`. Screenshots are never stored.
3. **Mod Tunggu (`/tunggu`)**: Hold-to-talk (`mp4` on iOS, `webm` on Android, ≤ 15 s) → `ILMU ASR` → `ILMU Agent` (`ilmu-v3.1`) calling `get_risk`, `get_rehat_plan`, `find_spot`, `log_event`, `open_unwell` → hallucination guard → `ILMU TTS` spoken reply. Mute toggle, **start/end rest session** (actual minutes credited to `Bateri Bahang` — no more fixed-length guessing), Tamil text-input mode, and keyword-router template fallbacks when offline or without an API key.
4. **Saya rasa tak sihat (Overlay)**: `tel:999` first on first paint, 7-item MOH-aligned checklist (answers never stored), immediate red guidance or neutral rest advice, no AI.
5. **Nearby rest spots (`/map`)**: Opened from the Hari Ini shade card or the Mod Tunggu HUD — list + interactive OpenStreetMap views, integrity tiers carried over (green = team-verified shade, grey = OSM candidate not yet checked), Waze/Google Maps deep links. Spots are resolved via Nominatim bounded search for any Malaysian location.
6. **Onboarding (`/mula`), Settings (`Tetapan`), Privacy (`/privasi`), PWA Push (`sw.js`, `/api/cron/check`)**.
7. **Rest alerts that work from the lock screen**: the push says when to rest, what it costs (from the rider's own earnings) and the nearest shade, e.g. `Rest at 14:00 (in 10 min) · costs ~RM5.04 · Shade: Petronas SS2 (410 m)`. **Start rest** / **Find shade** action buttons (Chrome/Android) start the rest timer or open the map. The rest-soon window covers a full 15-min cron interval and each planned rest is alerted once.
8. **Shift summary + WhatsApp share**: ending a shift shows riding vs resting time, Heat Battery at the end, and whether the rider rested at the TEDUH time. "Share today's heat plan" sends the area's heat level and rest window to a WhatsApp group. It never includes the rider's RM figures.
9. **Plan basis line**: under the rest cost, TEDUH says whether the cost is learned from the rider's own earnings (and from how many days) or follows heat only, so riders know how far to trust it.
10. **Alert discipline (never troublesome)**: a cap of 6 alerts per shift (Extreme Danger always gets through), no rest nudges after the rider has rested, each planned rest alerted once, a "forecast changed" alert when the best rest moves ≥ 30 min, once-a-day shift reminder with a **Start shift** button, shifts auto-close 90 min past their end, and notifications-off really unsubscribes. The phone's saved earnings travel in a header (never the URL) so the plan works even without the database.
11. **How it works (`/how`)**: architecture, every ILMU model's job vs the code's check on it, the 8 statistical models with their formulas, the 5 pipelines, live ILMU status and a Heat Index calculator — full transparency for judges and riders.

---

## How Risk Is Computed
See [`docs/risk-model.md`](docs/risk-model.md) for the exact NOAA Heat Index equation, NWS heat-index categories as quoted by OSHA (`26.7` / `39.4` / `52.1 °C` edges), non-stacking escalation, Gamma-Poisson prior (`α₀=2, β₀=1`), `Rehat Murah` optimiser, and `Bateri Bahang` heuristic rates (drain `0.2–1.2 %/min` by heat level; recharge `3 %/min` of **actual** rest minutes from the start/end rest timer — an 8-min wait credits `+24 %`, not the preferred-length default).

---

## ILMU Layer & Fallbacks
| Feature | ILMU Model | What Code Owns | Fallback (No Key / Error / Guard Fail) |
|---|---|---|---|
| Screenshot OCR | `ilmu-vision-v1.3` | JPEG resize, `HH:MM` & RM `1–100` validation, sen sum check, posterior | `ilmu-mini-v3.3` → editable manual table |
| Voice ASR | `ilmu-asr-v4.2` | `webm`/`mp4` ≤ 1 MB validation, language hint | Text input box (always available; Tamil text-only) |
| Voice Agent | `ilmu-v3.1` | All tool numbers, symptom → `open_unwell`, hallucination guard | Deterministic keyword router + templates |
| Alert & Kenapa? | `ilmu-mini-v3.3` | Weather, Heat Index, OSHA band, rest slot, 140-char cap | BM/EN templates |
| Voice Out | `ilmu-tts-v2.1` | Pronunciation dict (`TEDUH`, `RM`), speed clamp `0.8–1.2` | Text-only reply + mute toggle |

---

## Evaluation & Monte Carlo
- **Hallucination Guard (`npm run eval:guard`):** 28/28 adversarial cases passed (rejects invented numbers, safety verdicts, downplayed Danger, `RM` without amounts, nonsense qualifiers like "about 25°C", and contradictory rest/keep-working advice).
- **OCR (`npm run eval:ocr`) & ASR (`npm run eval:asr`):** Run against `eval/fixtures/{ocr,asr}/` once Real User screenshots and clips are placed.
- **Monte Carlo (`analysis/monte_carlo_rehat_murah.py`):** **SIMULATED** synthetic weather/shift model (`seed=42`); outputs in `analysis/mc_results_SIMULATED.csv` and `analysis/*.png`.

---

## Limitations
- Heat Index assumes shade; direct sun and new-worker escalation are a bounded `+1` step heuristic.
- Weather is cached per ~1 km (`0.01°`) grid; forecasts over 60 min old cannot confirm current risk.
- Web Push is best-effort (requires installed PWA on iOS 16.4+ and unrestricted battery settings on Android). The 15-min check runs via GitHub Actions cron (repo secrets required); Vercel's Hobby-plan cron provides a daily backup run — so a fresh deployment without the repo secrets alerts at most once a day.
- Nearby spots come from live OpenStreetMap (Nominatim); availability depends on local tagging density, and the public endpoints can occasionally be slow — an empty list is an honest result, not a crash.
- `Bateri Bahang` is a fixed-rate behaviour-shaping heuristic (like a car's fuel-range estimate), not a body measurement: direction is meaningful, exact percentages are not.
- TEDUH is **not a medical device**. If you feel unwell, call **999** immediately.

---

## Local Development
```bash
npm install
cp .env.example .env.local   # fill Supabase & ILMU_API_KEY
npm test                     # Vitest unit suite (306 tests)
npm run build                # Next.js production build
npm run eval:guard           # Hallucination guard evaluation
npm run smoke:ilmu           # Verify ILMU /v1/models & all 5 models
```

Built for **ILMUcode: Jom Bina** · See [`CREDITS.md`](CREDITS.md) for attributions and tools used.
