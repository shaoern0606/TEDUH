# TEDUH Risk & Rehat Murah Model

All heat levels, Heat Index values, rest schedules, and Exposure Index numbers are computed deterministically in TypeScript (`lib/`). ILMU models never compute numbers or override these outputs.

## 1. Heat Index (`lib/risk.ts`)
- Weather inputs come from Open-Meteo (`temperature_2m`, `relative_humidity_2m`, `shortwave_radiation`, `precipitation_probability`) cached per ~1 km grid (`0.01°`) for 10 minutes.
- Apparent temperature is computed via the NWS Heat Index algorithm (`heatIndexF` → `heatIndexC`): simple Steadman formula below 80 °F mean, otherwise the NOAA Rothfusz regression with NWS low-RH (`< 13%`) and high-RH (`> 85%`) adjustments.
- Data age rules (`lib/dataAge.ts`): `≤ 30 min` fresh, `31–60 min` stale (amber warning), `> 60 min` or unavailable → `"Tidak dapat sahkan risiko haba semasa"`.

## 2. NWS Heat-Index Categories (as quoted by OSHA) & Non-Stacking Escalation (`lib/risk.ts`)
TEDUH uses the four NWS heat-index categories that OSHA reproduces in its heat-hazard guidance
(Caution 80–90°F, Extreme Caution 91–103°F, Danger 103–124°F, Extreme Danger > 124°F), merged into
four display bands. OSHA notes the Heat Index alone is **not** a complete worksite heat assessment
(no direct-sun, workload, clothing or acclimatization terms); TEDUH covers part of that gap only
with the bounded escalation below and states this limitation in the app.
| Level | BM Label | EN Label | Heat Index (°C) | NWS range |
|---|---|---|---|---|
| `low` | Rendah | Low | `< 26.7` | below Caution (< 80°F) |
| `caution` | Berhati-hati | Caution | `26.7 – 39.3` | Caution + Extreme Caution (80–103°F) |
| `high` | Bahaya | Danger | `39.4 – 52.0` | Danger (103–124°F) |
| `very_high` | Bahaya Ekstrem | Extreme Danger | `≥ 52.1` | Extreme Danger (> 124°F) |

- **Escalation (`escalate`):** Raises the band by **at most +1 step** when:
  - Strong sun (`shortwave_radiation ≥ 600 W/m²`) and Heat Index is within `2.0°C` of the next band edge, and/or
  - New rider (`experience < 2 weeks`).
- Neither condition stacks beyond `+1`, and no level is ever labelled `"safe"` or `"selamat"`.

## 3. Gamma-Poisson Earnings Curve (`lib/earnings.ts`)
- Screenshots are processed in memory and validated (`HH:MM`, `RM 1.00–100.00`, sum check in sen) before aggregating to `earnings_hourly(day, hour, orders, rm)`.
- Per hour `h`: prior `α₀ = 2, β₀ = 1`; posterior `α_h = 2 + Σ orders_h`, `β_h = 1 + d` (`d` = distinct days).
- Expected RM/hour = `(α_h / β_h) × meanFareRM` (returns `null` until at least one order exists).

## 4. Rehat Murah Optimiser (`lib/rehat.ts`)
- Evaluates consecutive future `5`-minute slots across the rider's shift for the chosen rest length (`15`, `20`, or `30` min).
- Picks the rest block inside the `high`/`very_high` window that **minimises expected RM lost** (tie-broken by higher Heat Index, then earlier start).
- Falls back to the cheapest `high` slot if the High window is shorter than `restMin`, or the hottest (`max HI`) slot when there is no High window. Never schedules in the past.

## 5. Exposure Index — "Bateri Bahang" (`lib/exposure.ts`)
- Labelled heuristic (not a medical metric) starting at `100%`, clamped `0–100%`.
- Drain rates per minute: `low: 0`, `caution: 0.2`, `high: 0.6`, `very_high: 1.2`.
- Recharge rate in rest/shade: `+3% / min`.
- If projected Exposure Index drops below `25%` after the first rest, `planRest` schedules a second rest block.
