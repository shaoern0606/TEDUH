# TEDUH Truth Ledger — 2026-12-04

Status values: `verified` (checked by this run), `code-confirmed` (implementation located),
`pending-human` (requires user/Real User/organizer), `unknown`.
Commands and outputs recorded in the Verification Snapshot (bottom).

| Claim or requirement | Current status | Evidence source | Verified by this run? | Next action |
|---|---|---|---|---|
| Live URL serves latest build | verified | all 8 primary routes HTTP 200 | yes (curl, 2026-12-04) | none |
| Submission repo = work repo | verified | both repos at `6d1d4a0` | yes (gh api + git log) | none |
| Tests pass | verified | 24 files, 211 tests | yes (npm test) | none |
| Guard adversarial eval | verified | 26/26 | yes (npm run eval:guard) | none |
| Production build | verified | exit 0, 11 pages | yes (npm run build) | none |
| Typecheck clean | verified | tsc --noEmit exit 0 | yes | none |
| Heat bands = NWS categories OSHA quotes | code-confirmed | `lib/risk.ts` BAND_EDGE_C 26.7/39.4/52.1, tests | yes (risk.test.ts) | none |
| HI limitations visible to rider | code-confirmed | Why sheet `hiLimitation` line (4 langs) | yes | none |
| Rest planner is safety-first | code-confirmed | `chooseBlock` only ranks blocks inside High windows | yes (rehat.test.ts) | none |
| Second rest spaced ≥ 60 min | code-confirmed | `MIN_REST_GAP_MIN` + test | yes | none |
| Unpriced hours never ranked as cheap rest | code-confirmed | `knownLoss`/`knownHigh` pools in `chooseBlock` + tests | yes (today.test sparse case) | none |
| Posterior β per-hour days; unworked hours null | code-confirmed | `lib/earnings.ts` + regression tests | yes | none |
| OSM spots never called verified shade | code-confirmed | alert/why/voice/Tiles all tier-gated | yes (phrase/fallback tests) | none |
| Bateri Bahang not shown as body percentage | code-confirmed | qualitative words since `6d1d4a0` | yes | none |
| Demo plan computed from demo curve | code-confirmed | `linkedPlan()` in demo page | yes (typecheck + build) | verify visually once deployed |
| Demo weather varies across the day | pending | flat SIM_WEATHER in demo | no — fixing now | this run |
| Guard rejects contradictory actions | pending | not implemented | no — fixing now | this run |
| Mixed-language rejection | code-confirmed | `matchesLang` function words | yes (phrase tests) | none |
| Emergency keywords BM coverage | code-confirmed | loya/lemah/kejang/kepala berat + tests | yes | none |
| 999 first in unwell overlay | code-confirmed | UnwellOverlay order + ui-smoke | prior Playwright run | re-run smoke |
| Language: home EN default; demo/ai follow prefs | code-confirmed | all three pages read prefs.lang | yes | none |
| Real User consent & usage | **pending-human** | none exists | no | user must run `docs/USER_VALIDATION_KIT.md` |
| OCR/ASR eval with real media | **pending-human** | fixtures have labels only | no | collect media with consent |
| Demo video (≤2:00) | **pending-human** | not recorded | no | record after field validation |
| Organizer mixed-tool confirmation | **pending-human** | email drafted, unsent | no | user sends `docs/SUBMISSION_NOTE.md` |
| Push on real device | **pending-human** | G5.1 pending | no | requires Real User phone |
| No secrets in git history | code-confirmed | pre-commit guard + prior scan | prior evidence | re-scan cheap, done this run |
| Screenshots never stored | code-confirmed | scan route processes buffer in memory only | yes (code path) | state in privacy copy matches |

## Verification snapshot (commands actually run, 2026-12-04)

- `npx vitest run` → Test Files 24 passed (24), Tests 211 passed (211)
- `npm run eval:guard` → Guard eval: 26/26 matched expected behavior
- `npm run build` → Compiled successfully, 11 pages, exit 0
- `npx tsc --noEmit -p tsconfig.json` → exit 0
- `npm run lint` → 0 errors, 2 pre-existing warnings (prefs.test `_v`; demo unused import removed this run)
- `curl` all 8 primary routes on https://teduh-xi.vercel.app → HTTP 200
- OCR/ASR evals: **not run** — no labelled media exists; running them would produce empty-table
  claims, which this project refuses to present as evaluation.
