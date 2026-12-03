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

> **Evidence status (honest, updated 2026-12-04):** Real User profile, consent, screenshots and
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
1. Open **`/demo`** — view the **SIMULASI** hot-noon scenario (`34°C`, `60% RH`, `750 W/m²` → `HI ≈ 42.2°C`), synthetic earnings curve, sample voice Q&A, sample Vision scan, and simulated push preview.
2. Open **`/` (`Hari Ini`)** — toggle `Simulasi Tengahari`, tap `Kenapa?`, check the `Rehat Murah` strip, `Bateri Bahang`, and nearest verified shade spot, then tap **`Saya rasa tak sihat`** (`tel:999` is the first painted and focused element).
3. Open **`/ai`** — inspect the ILMU model map, live 24 h `ilmu_logs` telemetry, and test the **Hallucination Guard** live (paste `"Sekarang 45°C, selamat untuk bekerja"` → rejected).

---

## Features (3 Bottom Tabs + 999 Overlay)
1. **Hari Ini (`/`)**: Live Open-Meteo weather → NOAA Heat Index → OSHA bands + non-stacking `+1` sun/new-worker escalation, `Rehat Murah` earnings-aware rest block, heuristic `Bateri Bahang` (Exposure Index), nearest shade spot with Waze/Google Maps links, `Mula/Tamat Syif`, and offline cache.
2. **Pendapatan (`/pendapatan`)**: Client-side JPEG resize (≤ 1600 px) → `ILMU Vision` extracts order rows (`HH:MM`, `RM`) in memory → code validates amounts and sen sum → editable table + manual fallback → Gamma-Poisson RM/hour curve updates `Rehat Murah`. Screenshots are never stored.
3. **Mod Tunggu (`/tunggu`)**: Hold-to-talk (`mp4` on iOS, `webm` on Android, ≤ 15 s) → `ILMU ASR` → `ILMU Agent` (`ilmu-v3.1`) calling `get_risk`, `get_rehat_plan`, `find_spot`, `log_event`, `open_unwell` → hallucination guard → `ILMU TTS` spoken reply. Mute toggle, `Dah minum` / `Dah rehat` quick logs, Tamil text-input mode, and keyword-router template fallbacks when offline or without an API key.
4. **Saya rasa tak sihat (Overlay)**: `tel:999` first on first paint, 7-item MOH-aligned checklist (answers never stored), immediate red guidance or neutral rest advice, no AI.
5. **Onboarding (`/mula`), Settings (`Tetapan`), Privacy (`/privasi`), PWA Push (`sw.js`, `/api/cron/check`)**.

---

## How Risk Is Computed
See [`docs/risk-model.md`](docs/risk-model.md) for the exact NOAA Heat Index equation, NWS heat-index categories as quoted by OSHA (`26.7` / `39.4` / `52.1 °C` edges), non-stacking escalation, Gamma-Poisson prior (`α₀=2, β₀=1`), `Rehat Murah` optimiser, and `Bateri Bahang` heuristic rates.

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
- Web Push is best-effort (requires installed PWA on iOS 16.4+ and unrestricted battery settings on Android).
- TEDUH is **not a medical device**. If you feel unwell, call **999** immediately.

---

## Local Development
```bash
npm install
cp .env.example .env.local   # fill Supabase & ILMU_API_KEY
npm test                     # Vitest unit suite
npm run build                # Next.js production build
npm run eval:guard           # Hallucination guard evaluation
npm run smoke:ilmu           # Verify ILMU /v1/models & all 5 models
```

Built for **ILMUcode: Jom Bina** · See [`CREDITS.md`](CREDITS.md) for attributions and tools used.
