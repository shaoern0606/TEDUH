# TEDUH enhancements — 7 Dec 2026

Branch: `feat/judge-polish` (5 commits on top of `42ffaf3`). No database migration needed.
Checks on the final commit: **306 tests pass** (40 new), `tsc` clean, ESLint 0 errors, `next build` OK.
The demo flows were checked in a browser.

---

## 1. Positioning (use this sentence everywhere)

> **TEDUH is not a weather app. It tells a delivery rider *when* to rest so the heat break costs the least money.**

| What riders have now | What it can't do | TEDUH |
|---|---|---|
| Weather apps (myCuaca, "RealFeel") | Temperature only, no action, no income | One rest time + its RM cost |
| Grab fatigue reminder | Counts online hours, ignores heat | Driven by Heat Index + the rider's own earnings |
| Grab/PETRONAS pit stops | A place, not a time | Time + nearest shade |
| OSHA-NIOSH Heat Safety Tool (US) | English, US, no gig income | BM/EN, Malaysian riders, earnings-aware |

**The core idea:** heat risk × the rider's own earnings curve → the cheapest rest. We found no other product doing this.

## 2. Adoption principles (why a rider keeps it, not deletes it)

1. **The notification is the product.** Riders won't open an app mid-ride, so the push carries the decision itself: *when · what it costs · where*.
2. **One tap or less.** Start shift is a lock-screen button. Start rest is a lock-screen button. Shifts close themselves.
3. **Never nag.** These guards are all built and tested:
   - a cap of 6 alerts per shift
   - no "go rest" nudges after the rider has already rested
   - each planned rest is alerted once
   - shift reminders come at most once a day and say "Off today? Just ignore this"
   - alerts can be switched off in Settings
4. **Money first, safety always.** Alerts lead with the RM cost. Extreme Danger always gets through, even past the cap.
5. **Honest numbers.** Every screen says whether the rest cost comes from the rider's own earnings (N days), from sample earnings (demo), or from heat only.
6. **Private by default.** No login. Screenshots are never stored. WhatsApp shares never include RM. Emergency location goes only to the contact the rider picks, and TEDUH never receives it.

## 3. What changed

### Commit 1 — judge polish, richer alerts, glance-first Today
- Demo countdown uses the scenario clock. At night it used to show "781 min until your rest"; it now shows 130 min.
- Today order: risk card → rest cost + countdown → Start rest → chart → battery/shade.
- Push body example: `Rest at 14:00 (in 10 min) · costs ~RM5.04 · Shade: Petronas SS2 (410 m)`.
  - Buttons **Start rest** / **Find shade** (Chrome/Android; iOS shows the text only).
  - `renotify` is on, so a replaced alert still buzzes.
- **Bug fix:** the rest-soon window was 0–5 min but the cron runs every 15 min, so about 2 in 3 riders never got the rest alert. The window is now 0–15 min, with a dedupe per planned rest.
- `/?action=rest` starts the rest timer straight from the notification.
- `/ai`:
  - EN/BM copy throughout.
  - "fallback rate" is now "used a checked template", with an explanation and a small-sample note.
- Docs:
  - unsourced RM15 removed
  - README demo steps fixed
  - ORIGINALITY date typo fixed

### Commit 2 — shift summary, WhatsApp share, plan basis
- **End-of-shift card:** riding vs resting time, Heat Battery at the end, and whether the rider rested at the TEDUH time. Demo mode shows a labelled SIMULATED example.
- **"Share today's heat plan to your WhatsApp group":** sends the area heat and the rest window, never RM. Demo shares are prefixed "not real weather". Rider groups on WhatsApp are the growth channel.
- **Plan-basis line** under the rest cost (see principle 5).

### Commit 3 — never troublesome, safer emergencies, cleaner UI
- **Shift auto-close:**
  - closes 90 min after the saved shift end, or after 14 h at most
  - night shifts are handled
  - a rider who just started outside their usual hours is respected
- **Start-of-shift reminder:**
  - at most once a day, only within 15 min of the saved shift start
  - only for riders with notifications on and no open shift
  - has a **Start shift** button
  - logged as an `alert` event with `payload.reason = "shift_reminder"`
- **Alert rules** (`lib/pushCheck.ts`):
  - 6-alert cap per shift (Extreme Danger is exempt)
  - no rest nudges after a logged rest
  - a **"Forecast changed: best rest is now 15:30"** alert when the plan moves 30 min or more while the old time is still ahead
- **Notifications off** really turns them off: the browser unsubscribes and `DELETE /api/push/subscribe` removes the server copy.
- **Dead push endpoints** (404/410) are deleted automatically.
- **Unwell overlay:** a new **"Send my exact location to a friend"** button.
  - It reads GPS once and sends a Google Maps link through the phone's share sheet or SMS.
  - It falls back to the area name. Nothing is stored.
- **UI:** emoji icons replaced by the app's line icons (sun, rain, sprout, moon).

### Commit 4 — live-mode audit fixes (found by running every page with Demo mode OFF)
The audit ran the real live code path offline: Open-Meteo/Nominatim were answered by a realistic Klang Valley day. These are the defects it found and what was done:

| # | Defect in real use | Fix |
|---|---|---|
| 1 | **Earnings saved on the phone were ignored by the plan.** If the server save failed (or no DB), Earnings said "Rehat Murah updated" but Today still said "No earnings yet". | The phone's totals are sent in an `x-teduh-earnings` **header** (not the URL, so they stay out of logs). `/api/today` and `/api/voice/ask` use them when the server has none. Verified: the plan changed from "follows hottest hour" to "Rest 14:15 · lose RM5.39". |
| 2 | **Heat risk waited on the shade search.** Four rate-limited Nominatim calls took ≥4.4 s on a cold start (up to ~36 s on timeouts) before Today could show anything. | The shade search is capped at 2.5 s for Today, which falls back to the curated spots; `/map` still does the full search and warms the cache. Measured: 4.4 s → 2.5 s cold, 0.02 s warm. |
| 3 | **Privacy page promised "event logs expire after 30 days"**, but nothing deleted them (it was only an SQL comment). | Every cron run now deletes events older than 30 days. |
| 4 | **Privacy page said location is rounded to ~1 km**, but requests use ~100 m (only the *saved* area is ~1 km). | The copy now states exactly what happens, plus the phone-earnings header and the emergency location share (EN/BM/ZH). |
| 5 | **Onboarding asked for notification permission without saying what the rider would get.** | It now lists exactly what they will get: one shift reminder, Danger + best-rest alerts with time/RM/shade, max 6 a shift, off any time. |
| 6 | The map showed a debug line (`GPS 3.107,101.607 → 4 spots`) in English even in BM. | Replaced with rider copy, e.g. "Near your GPS location · 4 places" / "Dekat lokasi GPS anda · 4 tempat". |
| 7 | The no-earnings rest tile said "14:10 / Rest 14:10". | It now says "14:10 / rest until 14:40". |
| 8 | "Based on 1 days" | "Based on 1 day(s)". |
| 9 | After adding earnings, Today still said "Add earnings" (first-time wording). | It now says "Add more · Each day makes the cost more yours". |

**Verified working in live mode:**
- Today: risk, plan, countdown, chart, battery, shade, Waze/Maps links.
- Start/End shift, with the battery audit line.
- Start/End rest timer.
- Earnings: manual entry → save → curve → Today plan.
- Ask TEDUH: the 3 chips + typed question. A false "45°C" in the question is corrected to the computed 42°C.
- Map list.
- Onboarding: 4 steps.
- Settings: notifications on/off, delete data.
- Privacy, `/ai` (EN and BM).
- Unwell: urgent path, 999 first, exact-location share.
- No page errors in the console.

**Not verifiable from the sandbox:**
- real ILMU calls (vision OCR, ASR, TTS, agent)
- real Supabase writes
- real Web Push delivery

Test these on the deployed preview (section 5).

### Commit 5 — new page `/how` ("How TEDUH works")
The page is linked from Settings and from the top of `/ai`. It shows the whole system on one mobile page:
- **Principle:** "AI talks. Math decides."
- **Architecture diagram:** phone → API → Open-Meteo / OSM / ILMU ×5 / Supabase → cron → Web Push.
- **Live status:** read from `/api/health` and `/api/ai-stats`: ILMU connected?, database connected?, ILMU calls in the last 24 h, latency p50/p95.
- **The 5 ILMU models:** each one's job, the code check on it, and where it appears in the app.
- **The 8 math & statistical models:** NOAA Heat Index, bounded escalation, Gamma–Poisson posterior, Rehat Murah optimiser, Heat Battery, data-age rule, alert policy, Monte Carlo. Each lists its formula or parameters and the source file. The numbers are read from the real constants in the code.
- **5 pipelines** drawn step by step: heat, earnings, Rehat Murah, voice, alerts.
- **"Try the math":** a live Heat Index calculator using the same `heatIndexC` function the app uses.
- **Evaluation table**, with honest status labels:
  - guard 28/28 correct (21 blocked, 7 passed) — Measured
  - 300+ tests — Measured
  - OCR/ASR — **Not yet measured**: scripts are ready, but they need consented real media
- **Monte Carlo table**, labelled SIMULATED.
- **Tech stack, privacy by design, sources:** NOAA, OSHA, Open-Meteo, OSM, GitHub.

## 4. Files

| File | What |
|---|---|
| `lib/pushCheck.ts` (+ tests) | Alert rules: window, dedupe, cap, rested, plan changed; lock-screen message builder |
| `lib/shiftGuard.ts` (+ tests) | Auto-close shifts, once-a-day start reminder |
| `lib/shiftSummary.ts` (+ tests) | Shift summary, plan-basis line, WhatsApp text |
| `app/api/cron/check/route.ts` | Uses all of the above; returns `{checked, sent, autoEnded, reminded}` |
| `app/api/push/subscribe/route.ts` | New `DELETE` |
| `public/sw.js` | Action buttons (`rest`, `shade`, `shift`), `renotify`, cache v4 |
| `app/page.tsx` | Glance order, `?action=rest|shift`, shift summary, share link, icons |
| `components/ShiftSummary.tsx` | End-of-shift card |
| `components/TodayParts.tsx` | Demo countdown fix, basis line, icons |
| `components/UnwellOverlay.tsx` | Exact-location share |
| `components/SettingsSheet.tsx` | Notifications on/off |
| `components/icons.tsx` | Rain, Moon, Sprout icons |
| `lib/localEarnings.ts` (+ tests) | Phone earnings header codec (strict parse, 28 days, 300 rows max) |
| `app/api/today/route.ts`, `app/api/voice/ask/route.ts` | Use phone earnings when the server has none |
| `lib/today.ts` | 2.5 s cap on the shade search for Today |
| `app/privasi/page.tsx`, `app/mula/page.tsx`, `supabase/schema.sql` | Accurate privacy copy, alert expectations, retention note |
| `app/how/page.tsx` | "How TEDUH works" page |
| `app/ai/page.tsx`, `app/map/page.tsx` | EN/BM copy |

## 5. How to verify after merging (10 min)
1. **Demo, Peak heat (EN and BM):**
   - countdown says 130 min
   - Today order is right
   - tap Start shift → End shift → the summary card appears
   - "Share today's heat plan" opens WhatsApp with a `[TEDUH DEMO · not real weather]` line
2. **`/ai`** in EN: there should be no BM headers.
3. **Real phone (Android Chrome), Demo off:**
   - set your shift to start a few minutes from now, turn notifications on, wait for the next cron run → the reminder should arrive with a **Start shift** button
   - tap it → the shift starts
4. **Cron:** trigger the workflow manually (Actions → run workflow). The response should show `autoEnded`/`reminded` counts.
5. **Unwell flow:** tick a red symptom → **Send my exact location** → the share sheet shows a Maps link.

## 6. Talking points for judges
- "AI talks, math decides": every number comes from code (NOAA Heat Index, Gamma-Poisson earnings, Rehat Murah optimiser). ILMU phrases it, and a guard blocks invented numbers (28/28 adversarial cases).
- We designed against alert fatigue: cap, dedupe, rested suppression, auto-close, off switch.
- We designed for the rider's real situation: phone mounted, hands busy, data and privacy concerns.

## 7. Finals roadmap (January)
- **WBGT** (Liljegren). The Heat Index ignores direct sun; WBGT is the standard occupational heat-stress measure.
- **Pooled earnings priors** by area × hour, so a new rider gets a good plan on day one.
- **Confidence band** on the earnings curve. The Gamma posterior already has α, β.
- **Opt-in auto-shift** from the saved schedule. This needs a `users.auto_shift` column, so it was deliberately not done before the deadline.
- **Scheduler:** move from GitHub Actions cron (can drift 10–30 min) to Supabase `pg_cron`, with pre-planned send times.
- **Pilot:** 5–10 riders × 1 week, to replace the SIMULATED Monte Carlo with measured "followed plan" rates. `events` already logs rests from push actions (`payload.source = "push_action"`).
