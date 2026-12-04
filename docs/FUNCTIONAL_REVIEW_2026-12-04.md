# TEDUH functional review

**Reviewed:** 4 December 2026 (Malaysia time)  
**Scope:** Core pages, API routes, business logic, fallback behavior, and the six issues supplied with this request.

## Verification summary

| Check | Result |
|---|---|
| Vitest unit suite | **Pass:** 24 files, 212 tests |
| Hallucination guard evaluation | **Pass:** 28/28 cases (`node --import tsx eval/guard_eval.ts`) |
| TypeScript check | **Pass:** `npx tsc --noEmit -p tsconfig.json` |
| ESLint | **Pass with warning:** 0 errors; one unused `_v` warning in `lib/prefs.test.ts` |
| Production build | **Blocked by environment:** `next/font` could not reach `fonts.googleapis.com` for Archivo Black and Fira Sans |
| Browser/API end-to-end flows | **Not run:** the included production functional script targets the live deployment, writes and deletes a Supabase test user, and makes external AI calls. No local build could be started after the font fetch failed. |

The existing tests exercise the main pure logic (risk, rest planning, earnings calculations, weather parsing, geocoding helpers, preferences, voice fallbacks/guard, and rate limiting). They do not currently import and test the Next.js route handlers end to end. The runtime-only reports below are based on tracing the route and UI code; they should be covered by route/browser tests when a local build can run.

## Findings

### F-01 — Unknown area names are returned as a real-looking location label

**Severity: Medium · Confirmed in code**

`parseTodayQuery()` keeps the submitted `area` string when it is not in the preset list. `getToday()` tries Nominatim, but if there is no match it retains the default coordinates and the submitted label. This can show a made-up area while weather and nearby spots use the default Petaling Jaya coordinates.

**Action:** When lookup returns no match, set the label to `null` or an explicit “Unknown location” value and expose that the coordinates are the default. Add a regression test for an unknown area and a lookup failure.

### F-02 — Local-only earnings persist, but do not reach Today or voice recommendations

**Severity: High · Confirmed in code**

`/pendapatan` saves returned `hourly` rows into `localStorage` under `teduh.earnings` when the API reports `saved: false`. This does preserve the curve on that device. However, `/api/today` and `/api/voice/ask` load earnings only from Supabase; neither reads the local rows. As a result, local-only earnings do not update the “Rehat Murah” plan or voice answers. The page also shows the generic “Saved! Rehat Murah on Today has been updated” message even for `local_only`, which overstates what happened.

**Action:** Either support a device-local plan by sending validated hourly data with the Today request (with clear limits and no sensitive order detail), or explicitly state that the local curve is saved on this device but cloud-backed Today/voice recommendations are unavailable. Use a distinct confirmation for cloud-saved versus local-only data. Handle browser storage failures visibly.

### F-03 — The busy-hour RM tile has no next step when the estimate is unknown

**Severity: Low · Confirmed in code**

When `busyLossRM` is null, `Stats` renders a dash and “no RM estimate yet.” The tile is not actionable. A separate upload link may appear in the earnings strip, but the permanently blank stat itself offers no path forward.

**Action:** Render the middle tile as a link/button to `/pendapatan` when its value is null, with localized “Scan your earnings” wording. Keep the numeric comparison when an estimate exists.

### F-04 — Voice speed is parsed inconsistently and only clamped in TTS

**Severity: Low · Confirmed in code**

Multipart input uses `Number(value) || 1`; JSON input accepts any numeric value. The route passes that value downstream, where `speakText()` clamps it to 0.8–1.2. This makes route behavior format-dependent (for example, multipart `0` becomes `1`, while JSON `0` becomes `0.8`).

**Action:** Parse finite numeric values once, use the default for missing/invalid values, then clamp to 0.8–1.2 in the route before calling TTS. Add JSON and multipart boundary tests for below-minimum, above-maximum, zero, and invalid inputs.

### F-05 — `metWarning` is a permanently null response field

**Severity: Low · Confirmed in code**

`TodayPayload` declares `metWarning`, and `buildToday()` always returns `null`. No warning source or processing path was found. The field suggests functionality that does not exist.

**Action:** Remove the field from the payload and any consumers until implemented, or mark it explicitly as a TODO in the type and product docs. Do not display an empty warning state as though it had been checked.

### F-06 — Cache and rate-limit state is per process, and full caches are cleared at once

**Severity: Low now; Medium at scale · Confirmed in code**

Weather, OSM/Nominatim results, alert phrases, rate-limit buckets, and the ILMU spend estimate use process memory. OSM maps clear all entries at their capacity; the alert cache also clears wholesale. Serverless cold starts lose these caches and spend totals, and rate limits can reset or differ between instances. The rate-limit bucket map has no expiry sweep for inactive keys.

**Action:** Keep this as a documented hackathon limitation for now. Before scaling, introduce a bounded TTL/LRU utility for ordinary caches and a shared store for rate limits and daily spend/budget accounting. Add eviction and multi-instance tests. A shared LRU alone will not make rate limiting or budget enforcement distributed.

### F-07 — Database read failures look like “no earnings”

**Severity: Medium · Confirmed in code**

`/api/today` converts failed earnings reads into `null`; `/api/earnings/save` GET ignores the Supabase query error and returns the empty posterior. This is fail-safe for heat planning, but the rider cannot distinguish a first-time empty account from a temporary database failure. The UI may show the no-earnings state or an empty curve even though records exist.

**Action:** Return an explicit availability/status field (or an error status for the earnings page). Keep the safe no-earnings fallback for Today, but identify it as “earnings data unavailable” when the database read failed.

### F-08 — Shift event writes can report success after a database failure

**Severity: Low · Confirmed in code**

In `/api/event`, the `shift_start` insert and `shift_end` lookup/update do not inspect Supabase errors, then return `{ logged: true }`. A failed write can therefore look successful to callers, and an ended/started shift may not match server push-reminder state.

**Action:** Check query errors and return `{ logged: false, reason: "db_error" }` with a 502 response. Keep the client-side shift state independent, but avoid implying that server reminders were updated when they were not.

### F-09 — Public geocoding and explanation routes need operational controls

**Severity: Medium before broader public use · Confirmed in code**

`/api/location/search` can call public Nominatim for each distinct query, and `/api/explain` can invoke ILMU without route-level rate limiting. The current in-memory result cache reduces repeated calls on a warm instance, but does not coordinate requests across instances. Voice and screenshot limits are also process-local, so their configured hourly ceilings are not reliable across serverless instances.

**Action:** Add shared, per-device/IP rate limiting for billable AI routes and a server-side throttle for Nominatim. Keep provider timeouts and fallbacks; monitor provider responses and spend.

### F-10 — Earnings date validation checks shape, not calendar validity

**Severity: Low · Confirmed in code**

`/api/earnings/save` accepts any date matching `YYYY-MM-DD`, including impossible dates such as `2026-99-99`. The database may reject it later, resulting in a generic database error.

**Action:** Validate that the date round-trips as a real ISO calendar date before aggregation or database writes. Add leap-day and invalid-month/day tests.

## Feature-flow coverage reviewed

| Flow | Code/test coverage observed | Review note |
|---|---|---|
| Hari Ini: weather, risk, forecast, rest planning, exposure, spots | Core logic has unit tests | Local earnings do not feed server-side recommendations (F-02). Unknown area labels can disagree with coordinates (F-01). |
| Pendapatan: image scan, row correction, save, RM curve | Earnings model has unit tests; scan/save routes are not covered by route tests | Local-only persistence works after a successful API response, but the generic confirmation is misleading and local data is not used by Today (F-02). |
| Mod Tunggu: text/audio, agent tools, guard, TTS | Agent, fallback, phrase, and guard logic tested | Route input normalization, TTS speed boundary, and Supabase error paths lack route-level tests (F-04/F-07). |
| Unwell overlay and 999 action | Unwell logic tested; browser behavior is covered by existing smoke scripts | Browser smoke was not re-run in this environment. |
| Settings, anonymous device, privacy deletion | Preference/user/auth parsing tested | Full API persistence and delete/cascade flow requires a configured Supabase test environment. |
| Push subscribe and cron | Push decision logic tested | Real subscription delivery requires VAPID keys, Supabase, and a test device; not exercised here. |
| Demo and AI transparency pages | Existing UI smoke/production scripts present | Browser flows not re-run because a local production build could not complete. |

## Recommended order

1. Fix F-02 and F-01 first because they can mislead riders about what location and earnings data actually inform the recommendation.
2. Improve the no-earnings action (F-03) and standardize route speed validation (F-04).
3. Make database failures visible and truthful (F-07/F-08), and remove or clearly mark the placeholder field (F-05).
4. Add shared operational controls (F-06/F-09) before increasing real-user traffic; tighten date validation (F-10).
5. Add route-level tests and run browser/API functional checks against a disposable Supabase/ILMU test setup. Avoid running the included production script against the live deployment as a routine regression test because it performs writes/deletes and external model calls.

## Addendum — further review of latest public `main`

**Remote revision inspected:** `a661d5b` (`fix(review): six-issue fix pass`). The local checkout could not fetch GitHub in this session, so these are static findings from the public source snapshot and unchanged code paths; they have not been exercised against a locally running copy of that revision.

### F-11 — Re-saving a day does not remove old hourly rows

**Severity: Medium · Confirmed in the save flow**

The client replaces that date's rows in localStorage, but `/api/earnings/save` only upserts hours present in the new submission. If a rider corrects a screenshot and removes an hour, the old Supabase row for that hour remains. Supabase-backed Today/voice calculations can then use stale earnings that disagree with the displayed local curve.

**Action:** Replace the day's server rows transactionally: delete the user's rows for that date and insert the validated hourly totals in one database transaction/RPC, or send an explicit complete-day replacement operation. Add a test that saves a day with hours 12 and 13, then replaces it with only hour 12 and verifies hour 13 is gone.

### F-12 — Rest marker has no date and can affect later days

**Severity: Medium · Confirmed in code**

The client stores `teduh.restAt` as only `HH:MM`. The Today API also parses only a time and applies it to the current day's past forecast slots. If a rider rests at 14:00, closes the app, and opens it the next day after 14:00, the old 14:00 marker can recharge that day's exposure estimate even though no rest was logged that day.

**Action:** Store an ISO timestamp/date with the rest event, and apply it only when its Malaysia-local date matches the forecast date. Expire or clear old markers. Add a cross-midnight regression test.

### F-13 — Open shifts do not expire, and cron does not gate alerts to an active shift window

**Severity: Medium · Confirmed in code**

Shift start is persisted until a shift-end event updates it. If the app closes or the rider forgets to end the shift, `/api/cron/check` continues selecting `ended_at IS NULL` rows; its alert decision does not verify that the shift is still active or within the user's configured hours. This can cause reminders after the rider has stopped working.

**Action:** Add a maximum shift duration/automatic expiry and check the current Malaysia-local time against the shift window before sending. Ensure a new shift closes or replaces any stale open shift. Test an abandoned shift on the next day.

### F-14 — Push reminders cannot be switched off reliably

**Severity: Medium · Confirmed in code**

The settings control always calls `subscribePush()`; there is no unsubscribe path when notifications are already on. In addition, `subscribePush()` returns success when the VAPID public key is missing, so the UI can say notifications are enabled without creating a push subscription. The cron path also does not consult a notification-enabled preference before sending to stored subscriptions.

**Action:** Make the control a true on/off action. On off, unsubscribe the browser's `PushSubscription` and remove the server row; on, report success only after subscription persistence succeeds. Have cron skip users who disabled reminders. Add tests for missing VAPID configuration, unsubscribe, and disabled users.

### F-15 — Voice fallback can claim it logged water/rest when it did not

**Severity: Low-Medium · Confirmed in code**

When ILMU is unavailable or errors, `answerVoiceQuestion()` returns `keywordFallback()` directly. The fallback returns `logged: "water"` or `logged: "rest"` but does not call the route's `onLogEvent` callback. The client shows the logged reply; for water there is no local record either. (The separate quick-log buttons use another route.)

**Action:** Either run the same logging callback for fallback intents and report success only if it succeeds, or change the reply to say the action was understood but could not be saved. Add no-key and provider-error tests for both water and rest.

### F-16 — Requested spot type can silently fall back to a different type

**Severity: Low · Confirmed in code**

The `find_spot` tool filters by the requested type, but if there is no match it returns `ctx.today.spot`, which may be a different type. A request for a petrol station could therefore return a cafe or another nearby map candidate as though it matched.

**Action:** Return an explicit “no match for this type” result when the filtered search is empty. Only use the general nearest spot when the request is `any`.

### F-17 — English voice fallback includes Malay copy

**Severity: Low · Confirmed in code**

In the English no-key/error fallback for rest-plan questions, the reply includes “Rehat murah” inside an otherwise English sentence. This fallback bypasses the generated-reply language check, so mixed-language output can be returned directly.

**Action:** Localize the phrase in each language and add language assertions for fallback responses, not only ILMU-generated text.
