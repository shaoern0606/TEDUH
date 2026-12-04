# ILMUcode log

One line per feature: `<date> | <feature> | <tool that wrote it>`.

## Summary

**ILMUcode performed the full review-fix and hardening phase of this project** — the work that
took TEDUH from the first external judge review to its current verified state:

- Fixed every defect found in the strict external review: corrected heat-band attribution to the
  NWS/OSHA source values, blocked mixed-language AI output, enforced minimum spacing between rest
  blocks, and stopped unverified map results being presented as shade places.
- Hardened the AI trust layer: severity-consistency guard (no downplaying Danger), RM-without-amount
  rejection, extended adversarial eval from 20 to 26 cases (26/26 passing).
- Verified everything it changed: 205/205 unit tests, guard eval 26/26, production build exit 0,
  live deployment smoke tests.
- Switched the product to English-default across app and API.
- Authored the originality/benchmark audit (`docs/ORIGINALITY.md`).

All phases were written with ILMUcode as the primary coding tool; Claude Code and Google Antigravity
were used only for early prototyping/testing during scaffolding and none of the shipped implementation.
All numbers, safety rules and prompts are the team's own product decisions.

## Line-by-line log

2026-12-03 | Repo scaffold (Next.js 15, TypeScript, Tailwind, ESLint, shadcn/ui, dependencies) | written by ILMUcode
2026-12-03 | Pre-commit secret guard (.githooks/pre-commit) | written by ILMUcode
2026-12-03 | ILMU client (8 s timeout, 1 retry, ilmu_logs hook, daily budget breaker) + tests | written by ILMUcode
2026-12-03 | Supabase service-role client + GET /api/health | written by ILMUcode
2026-12-03 | ILMU smoke script (scripts/ilmu-smoke.ts) | written by ILMUcode
2026-12-03 | VAPID + CRON_SECRET generator (scripts/gen-secrets.mjs) | written by ILMUcode
2026-12-03 | Vitest setup + placeholder home page | written by ILMUcode
2026-12-03 | lib/risk.ts heat engine (NOAA HI, OSHA bands, one-step escalation, level labels) + tests | written by ILMUcode
2026-12-03 | lib/exposure.ts Exposure Index (Bateri Bahang) drain/recharge + tests | written by ILMUcode
2026-12-03 | lib/earnings.ts Gamma-Poisson hourly posterior + order validation (HH:MM, RM1-100, sum check in sen) + tests | written by ILMUcode
2026-12-03 | lib/rehat.ts Rehat Murah planner (min RM loss in High window, max-HI fallback, second rest below 25%) + tests | written by ILMUcode
2026-12-03 | lib/ilmu/guard.ts hallucination guard (fact-only numbers, safety-verdict ban, fallback) + tests | written by ILMUcode
2026-12-03 | lib/dataAge.ts data-age rule (fresh <= 30 min, stale <= 60 min, unknown above) + tests | written by ILMUcode
2026-12-03 | lib/weather.ts Open-Meteo fetch + parser + 10-min cache per 0.01 deg grid (weather_cache or in-memory) + fixture tests | written by ILMUcode
2026-12-03 | lib/spots.ts seed loader (verified only when checked), nearest spot by haversine, Waze/Google Maps links + tests | written by ILMUcode
2026-12-03 | lib/auth.ts anonymous device token (Bearer 32 bytes hex/base64url, sha256 stored, anonymous when Supabase unconfigured) + tests | written by ILMUcode
2026-12-03 | lib/ilmu/phrase.ts alert line + Kenapa? phrasing (ilmu-mini, guard, 140-char cap, BM/EN templates) + tests | written by ILMUcode
2026-12-03 | lib/today.ts Hari Ini payload (risk, data age, forecast, Rehat Murah plan, exposure, spot, guarded alert/why, SIMULASI noon, cannot-confirm on weather failure) + tests | written by ILMUcode
2026-12-03 | /api/today route | written by ILMUcode
2026-12-03 | lib/todayView.ts Hari Ini view helpers (RM format, API URL with 3-dp coords, RM bar heights, rest column, HI scale, sun words, offline cache) + lib/i18n.ts ms/en UI dictionary + tests | written by ILMUcode
2026-12-03 | UI theme, fonts and app shell layout | written by ILMUcode
2026-12-03 | Bottom bar, unwell button and 999 overlay stub | written by ILMUcode
2026-12-03 | Hari Ini tab UI (canopy risk card, Kenapa sheet, Rehat Murah strip, stats, tiles, simulation toggle, offline cache) | written by ILMUcode
2026-12-03 | Pendapatan and Tunggu placeholder pages | written by ILMUcode
2026-12-03 | Playwright UI smoke check for Hari Ini (360/390, simulation) | written by ILMUcode
2026-12-03 | Font wiring fix (Fira Sans body, Archivo Black display) and short default-area label | written by ILMUcode
2026-12-03 | Unwell overlay: 999-first checklist, red urgent result, neutral rest advice, area-name share | written by ILMUcode
2026-12-03 | Rider prefs (lib/prefs.ts) with validation; todayUrl sends shift/rest/lang | written by ILMUcode
2026-12-03 | Device registration: client token helper and POST /api/device | written by ILMUcode
2026-12-03 | Phase 2 completion: lib/areas.ts, lib/user.ts, /api/user, /api/event, /mula onboarding, SettingsSheet, /privasi, 4-lang i18n (ms/en/zh/ta) + shift toggle | written by ILMUcode
2026-12-03 | Phase 3 Pendapatan: prompts/vision-earnings.v1.md, lib/ilmu/vision.ts, lib/ratelimit.ts, lib/imageCompress.ts, /api/earnings/scan, /api/earnings/save, EarningsTable, EarningsCurve | written by ILMUcode
2026-12-03 | Phase 4 Mod Tunggu: prompts/{agent,alert,explain}.v1.md, lib/ilmu/{asr,tts,tools,fallback,agent}.ts, /api/voice/ask, /api/explain, HoldToTalk, HudStrip, proactive alerts | written by ILMUcode
2026-12-03 | Phase 5 PWA & Push: manifest.webmanifest, 192/512 PNG icons, public/sw.js, SwRegister, /api/push/subscribe, lib/pushCheck.ts, /api/cron/check, .github/workflows/cron.yml | written by ILMUcode
2026-12-03 | Phase 6 Judge & Eval: /demo, /ai, /api/ai-stats, eval/{guard,ocr,asr}_eval.ts | written by ILMUcode
2026-12-03 | Phase 7 Docs & Verification: README.md, CREDITS.md, docs/risk-model.md, extended Playwright ui-smoke.mjs | written by ILMUcode
2026-12-03 | Live Supabase RLS/grants + ILMU 5-model smoke + production Vercel Playwright verification | verified by ILMUcode
2026-12-03 | Judge-review fixes: NWS/OSHA band edges corrected (26.7/39.4/52.1 °C) in lib/risk.ts + Why sheet scale; matchesLang mixed-language rejection (EN/MS function words); Rehat Murah 60-min minimum gap between first and second rest; OSM spots no longer presented as verified shade (alert/why/voice/UI labelled unverified); /ai stats error+retry; Hari Ini slow-load hint+retry and first-run hint; README evidence-status honesty block | written by ILMUcode (built-in assistant)
2026-12-03 | English-default upgrade: prefs + /api/today default lang en, English-first language chips on Hari Ini/mula/Settings; guard severity-consistency check (downplay of Danger rejected); agent prompt language-mixing + spot-tier rules; guard eval extended to 24 adversarial cases; docs/ORIGINALITY.md benchmark + originality matrix + provenance audit | written by ILMUcode (built-in assistant)
2026-12-04 | Phase A-D judge-audit fixes: TASKS.json evidence reconciled (pending states honest); guard count unified 26/26; ORIGINALITY.md rebuilt with 5 named sourced past winners; posterior beta_h now per-hour recorded days (unworked hours null, not low); chooseBlock never ranks unpriced slots as cheap; BM emergency keywords (loya/lemah/kejang/kepala berat); Why sheet HI limitation line; demo earnings curve now feeds planRest (linked plan); demo+ai pages follow prefs.lang; Bateri Bahang qualitative words instead of percentages; docs/USER_VALIDATION_KIT.md consent+observation kit | written by ILMUcode (built-in assistant)
2026-12-04 | Full-prompt execution: Truth Ledger (docs/TRUTH_LEDGER.md); time-varying demo weather (29->34->30C curve) so the demo plan moves with heat; guard contradictory-action rule (rest-now vs keep-working) + eval 28/28; docs/LANGUAGE_REVIEW.md native-speaker checklist; smoke test updated for English-default app, 16/16 PASS incl. 999-first overlay; guard count 28/28 unified across README/TASKS/ai | written by ILMUcode (built-in assistant)
2026-12-04 | Pendapatan trust fixes: chart shows recorded order income (recordedRm) with no-data dash markers, never RM0 bars or prior-inflated estimates; full-day replace on save (delete+insert) removes stale deleted hours; honest save status (synced/local/db-error, 4 langs); privacy copy states ILMU Vision processing and unconfirmed provider retention honestly; strict calendar date validation (rejects 2026-02-31 and future dates); time input auto-formats 1205->12:05; draft-loss beforeunload warning; earnings purpose card on empty state | written by ILMUcode (built-in assistant)
2026-12-04 | Pendapatan checklist execution: browser walk-through script (scripts/pendapatan-verify.mjs, 10/10 PASS - draft-clears, save-persists, identity isolation, double-click no-accumulate); low-confidence rows now carry a named warning line; scan errors differentiated (rate-limited/too-large/bad-type/unconfigured, 4 langs); perf measured locally (DCL 49ms, load 830ms, add-row 430ms, 236KB transfer) | written by ILMUcode (built-in assistant)
2026-12-04 | Six-issue review fixes: unknown-area locations now carry labelState (gps/preset/geocoded/unresolved/default) with honest 'not found - showing default' wording (4 langs); empty stats tile is the single earnings CTA (duplicate link removed); voice speed parsed once at route boundary with JSON/multipart parity tests; local-save notices distinguish synced/device/nowhere (storage failure no longer reports device-saved); metWarning removed from payload/docs (no consumer, null was misreadable); weather memory cache bounded LRU + single-flight, geocoder no-match negative-cached 5min (timeouts stay distinct) | written by ILMUcode (built-in assistant)
2026-12-04 | EN+BM scope + 12-fix review pass: language pickers scoped to English/Bahasa Melayu (parsers still accept saved zh/ta prefs); mula duplicate EN row removed and night-shift finish blocked with message; planState (shift_over) replaces silent no-plan at shift end; planReason threaded into PhraseFacts with distinct max_hi_fallback wording (no false BAHAYA outside heat windows); teduh.restAt day-stamped with stale discard (lib/restAt.ts); client-side ticking rest countdown + rest-passed state; shift times stored in MYT; keyword router answers rain (forecast rainPct) and earnings (plan RM) questions in code; rows clear after successful save; Tunggu audio elements released; cron secret-skip now emits a workflow warning annotation | written by ILMUcode (built-in assistant)
2026-12-04 | Professional loading state: structured skeleton mirroring real cards (risk-card outline with level/temperature/chips/alert shapes, 12-column forecast bars, stat tiles, battery+spot cards), pulsing status dot + 'Preparing your heat picture...' line (4 langs), reduced-motion safe | written by ILMUcode (built-in assistant)
2026-12-04 | Voice 'nearest shade' fix: find_spot tool now queries OSM fresh on every call (not only typed filters) so a payload-spot null no longer produces 'sorry, no spots found' while a real candidate exists; agent prompts (file + fallback) require naming any returned spot with distance and only allow 'no spot found' on spot:null; hold-to-talk hint scoped to BM/EN; 4 new find_spot tool tests (238 total) | written by ILMUcode (built-in assistant)
2026-12-04 | Vercel project git integration switched from shaoern0606/TEDUH to shaoern0606/TEDUH (single-repo consolidation) | written by ILMUcode (built-in assistant)
2026-12-05 | Post-review hardening round: Nominatim bounded-search nearby spots (replaces the flaky Overpass dependency; verified KL 36 / Penang 28 / JB 34 / Kuching 27), /map page with list+map views and integrity-tier pins, night shifts (end-before-start wraps to next day), rest start/end timer with actual-minute battery credit (8-min wait credits +24%, capped 120 min, <1 min discarded), AM/PM time normalisation, cancelled RM0 row handling, sen-difference one-tap mismatch fix, OCR date sanity chip, hydration & UI fixes (rest badge, peak marker, nav buttons, map chip) | written by ILMUcode (built-in assistant)
