# TEDUH Originality & Benchmark Audit

Prepared per the strict review team's prompt, updated 2026-12-04 with named, verifiable sources.
Current ILMUcode: Jom Bina winners are **not yet announced** (Top 10 are judged after the 8 Dec 2026
submission; finals in January 2027), so all benchmarks are verified winners from earlier, comparable competitions.

## 1. Benchmark: named winning projects and the abstract principles TEDUH adopts

| Project & competition | Verifiable source | What made execution effective | Principle TEDUH adopts | What TEDUH does differently |
|---|---|---|---|---|
| **Vite Vere** — Most Impactful App & People's Choice, Google Gemini API Developer Competition 2024 | [Google Developers Blog winners announcement](https://developers.googleblog.com/en/announcing-the-winners-of-the-gemini-api-developer-competition/) | Solved one real accessibility job with photo → step-by-step guidance; impact shown through a real user (Sara) in a real setting | One core user job, real-person evidence, AI restricted to guidance the code can ground | TEDUH's job is heat-safety rest planning for riders; every number is computed and guarded in code, not model-invented |
| **Storm Prophet** — Best Use of Data, NASA Space Apps 2023 | [NASA Science winners announcement](https://science.nasa.gov/directorates/smd/2023-nasa-international-space-apps-challenge-announces-10-global-winners/) | Data model predicting geomagnetic storms with reported deviation metrics (3% / 1.8%) | Quantified, honest evaluation of the model's core claim | TEDUH's guard eval (26 adversarial cases) and template-fallback rates are measured and published on /ai |
| **LunarTech Ensemble / Lunar Trek** — Best Use of Science, NASA Space Apps 2023 | [NASA Science winners announcement](https://science.nasa.gov/directorates/smd/2023-nasa-international-space-apps-challenge-announces-10-global-winners/) · [repo](https://github.com/mohammadhelaly/lunar-trek) | Made dense scientific data understandable through one interactive experience; archived an unmodified submission branch | Turn dense data (weather, earnings) into one decision a rider can act on | TEDUH surfaces a rest time, not a data dashboard; source data attribution (NWS/OSHA) shown in the Why sheet |
| **Muse** — 1st Place, HackMIT 2023 | [Devpost entry](https://devpost.com/software/muse-z8e04y) · [gallery](https://hack-mit-2023.devpost.com/project-gallery) | Clear problem framing (structured learning vs. spotty search) with an end-to-end working demo in 24 h | Clear framing beats feature count; working loop beats mockups | TEDUH's pitch is one sentence: rest at HH:MM, lose about RM X |
| **BeeMovr** — 3rd Place, HackMIT 2023 | [Devpost entry](https://devpost.com/software/beemovr) | Domain-specific (beekeeping) decision support using weather data (Open-Meteo) — no generic dashboard | Domain specificity is the product, weather is an input not the app | TEDUH is rider-specific: earnings posterior + heat bands + rider rest economics |

All lessons are abstract principles. No screen layouts, component arrangements, color systems,
naming, taglines, interaction sequences, feature bundles, narratives, code or assets were taken
from any of these projects. None of them address occupational heat safety or gig-rider earnings.

## 2. Originality Matrix

| Dimension | TEDUH | Overlap risk with benchmark projects | Classification |
|---|---|---|---|
| Problem framing | Heat-stroke risk + income tension for Malaysian gig riders | None of the benchmarks address occupational heat or gig earnings | Independently justified — grounded in Malaysia heat-wave context and rider economics |
| Target user & field context | Malaysian food-delivery riders, outdoor shift work, BM/EN/ZH/TA | Vite Vere (accessibility) and BeeMovr (domain-specific) show domain focus wins, but no overlap in domain | Independently justified |
| Core decision/workflow | "Rest at HH:MM, lose about RM X" — safety-first rest planning under a Gamma-Poisson earnings posterior | None of the benchmarks compute rest timing from earnings | Original to this team |
| Interaction model | Heat banner → one action → Kenapa? explanation → voice while waiting | "One primary action" is a common product convention | Common convention, applied with TEDUH-specific content |
| Visual identity | Awning/canopy green-on-cream identity, Fira Sans/Archivo Black | No benchmark uses it | Original |
| Technical approach | Next.js + Supabase + ILMU 5-model layer with hallucination guard and template fallbacks | Frameworks are common conventions; the guard + tiered-verification spot model is TEDUH's | Mixed: conventions + original guard design |
| Evidence & demo story | Code-owns-numbers transparency page, live telemetry, SIMULASI labels | Storm Prophet's measured-evaluation principle; no artifact copied | Independently justified |
| Comparable projects | Weather apps, delivery-rider earnings trackers, heat-safety guidance sites | Convergent features (weather, earnings) are common conventions | Verified: no direct competitor combines rest-timing + heat safety + earnings for this user |

**Distinct-by-evidence:** TEDUH's differentiators that should be claimed in the pitch are
(a) the Rehat Murah decision, (b) the guard/fallback AI trust architecture, and (c) the tiered
verified/OSM spot honesty model. Do not claim "first/only/unique" without a competitive scan;
claim "specifically built for Malaysian riders' heat + income trade-off" instead.

## 3. Provenance record

- **Team decisions:** problem framing (heat + earnings tension), Rehat Murah concept, Bateri Bahang heuristic, 999-first unwell flow, four-language rider support — recorded in `docs/01_TEDUH_Proposal.md` and the git history.
- **Coding tools:** ILMUcode as the primary tool for the full build (scaffold through review-fix, hardening and audit phases); Claude Code and Google Antigravity used only for early prototyping/testing during scaffolding, none of the shipped implementation. Logged in `docs/ilmucode-log.md` and `CREDITS.md`.
- **Libraries/APIs credited:** Open-Meteo (CC BY 4.0), OpenStreetMap (ODbL), NOAA/NWS heat-index equations, OSHA heat-hazard categories, Supabase, Vercel, shadcn/ui, ILMU API (YTL AI Labs).
- **Unresolved:** ILMUcode eligibility with a mixed-tool workflow — written organiser confirmation is still pending and must be obtained before final submission.

## 4. Verification snapshot (2026-12-04)

- `npm test`: 24 files, 208 tests passed (before Phase B; re-run after each phase).
- `npm run eval:guard`: 26/26 adversarial cases matched expected behavior.
- `npm run build`: exit 0, 11 pages generated.
- Not run / not possible: OCR and ASR evals (fixture media pending Real User collection); live model inference smoke (needs authorisation and API budget).
