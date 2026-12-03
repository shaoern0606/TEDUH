"""
TEDUH — Rehat Murah Monte Carlo (SIMULATED, synthetic data only).

Purpose: compare three rest policies for one rider-day before any real data exists.
  A. no_planned_rest   : rider rests only when forced (baseline behaviour from interviews)
  B. fixed_1pm         : naive advice "rest at the hottest hour" (13:00-13:30)
  C. teduh_rehat_murah : pick the 30-min slot inside the High-heat window that loses the
                         least expected income (Bayesian earnings curve x heat forecast)

Everything here is synthetic and labelled SIMULATED. Replace the inputs with the
Real User's OCR'd earnings history and live Open-Meteo forecasts before quoting numbers.

Run:  python3 monte_carlo_rehat_murah.py   (numpy, matplotlib)
"""
import csv
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

RNG = np.random.default_rng(42)
N_RUNS = 10_000
SLOT_MIN = 15                      # simulation resolution (minutes)
START_H, END_H = 10, 21            # shift 10:00-21:00
SLOTS = np.arange(START_H * 60, END_H * 60, SLOT_MIN)   # minute-of-day for each slot
REST_MIN = 30                      # one planned rest block
REST_SLOTS = REST_MIN // SLOT_MIN

# ---------- Heat engine (same formula the app uses) ----------
def heat_index_c(t_c, rh):
    """NOAA Rothfusz regression with NWS adjustments; input/output in Celsius."""
    T = t_c * 9 / 5 + 32
    hi = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094)
    full = hi >= 80
    r = (-42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh
         - 0.00683783 * T * T - 0.05481717 * rh * rh + 0.00122874 * T * T * rh
         + 0.00085282 * T * rh * rh - 0.00000199 * T * T * rh * rh)
    low = (rh < 13) & (T >= 80) & (T <= 112)
    r = np.where(low, r - ((13 - rh) / 4) * np.sqrt(np.clip((17 - np.abs(T - 95)) / 17, 0, None)), r)
    high = (rh > 85) & (T >= 80) & (T <= 87)
    r = np.where(high, r + ((rh - 85) / 10) * ((87 - T) / 5), r)
    hi = np.where(full, r, hi)
    return (hi - 32) * 5 / 9

BANDS = np.array([32.8, 39.4, 46.1])           # OSHA HI bands in C
def level(hi):                                   # 0 low,1 caution,2 high,3 very_high
    return np.searchsorted(BANDS, hi, side="right")

DRAIN = np.array([0.0, 0.2, 0.6, 1.2])          # Exposure Index %/min (heuristic, NOT medical)
RECHARGE = 3.0                                    # %/rest-minute (heuristic)

# Synthetic "dry December afternoon in Petaling Jaya" forecast (per slot)
hours = SLOTS / 60
temp_fc = 28 + 5.5 * np.exp(-((hours - 14.5) ** 2) / (2 * 2.6 ** 2))   # peak ~33.5C at 14:30
rh_fc = 80 - 18 * np.exp(-((hours - 14.5) ** 2) / (2 * 3.0 ** 2))      # trough ~62%

# ---------- Earnings model: Gamma-Poisson per hour-of-day ----------
# Synthetic history: 5 past days of OCR'd orders per hour (what the screenshot scan produces)
true_rate = np.array([1.2, 2.6, 2.8, 1.6, 0.8, 0.7, 0.8, 1.0, 2.2, 2.7, 1.9])  # orders/h, 10..20h
history = RNG.poisson(true_rate, size=(5, 11))
alpha0, beta0 = 2.0, 1.0                     # weak prior: ~2 orders/h
alpha_post = alpha0 + history.sum(0)
beta_post = beta0 + history.shape[0]
post_mean_rate = alpha_post / beta_post      # orders/h estimate used by the planner
FARE_MEAN, FARE_SD = 5.8, 1.6                # RM per order (synthetic)

def hour_idx(slot_minutes):
    return (slot_minutes // 60 - START_H).astype(int)

# Expected income per 15-min slot under the posterior (planner's view)
exp_income_slot = post_mean_rate[hour_idx(SLOTS)] * FARE_MEAN * SLOT_MIN / 60

# ---------- Policies ----------
def plan_teduh(hi_forecast):
    lv = level(hi_forecast)
    hot = np.where(lv >= 2)[0]
    if hot.size == 0:                         # no High window: rest at max HI slot anyway
        hot = np.array([int(np.argmax(hi_forecast))])
    best, best_score = None, np.inf
    for s in range(len(SLOTS) - REST_SLOTS + 1):
        block = np.arange(s, s + REST_SLOTS)
        if not np.isin(block, hot).all():
            continue
        loss = exp_income_slot[block].sum()
        # tie-break: prefer hotter block (more exposure avoided per RM)
        score = loss - 0.01 * hi_forecast[block].mean()
        if score < best_score:
            best, best_score = block, score
    if best is None:                           # window shorter than rest block
        c = int(hot[np.argmin(exp_income_slot[hot])])
        best = np.arange(c, min(c + REST_SLOTS, len(SLOTS)))
    return best

def plan_fixed_1pm():
    s = int(np.where(SLOTS == 13 * 60)[0][0])
    return np.arange(s, s + REST_SLOTS)

# ---------- Simulation ----------
teduh_plan_fc = plan_teduh(heat_index_c(temp_fc, rh_fc))
results = {k: {"loss": [], "min_ei": [], "hot_min": [], "forced": []}
           for k in ["A_no_planned_rest", "B_fixed_1pm", "C_teduh_rehat_murah"]}

for _ in range(N_RUNS):
    # actual weather = forecast + error (Open-Meteo-like error, synthetic)
    t_act = temp_fc + RNG.normal(0, 1.0) + RNG.normal(0, 0.4, len(SLOTS))
    rh_act = np.clip(rh_fc + RNG.normal(0, 5) + RNG.normal(0, 2, len(SLOTS)), 20, 100)
    hi_act = heat_index_c(t_act, rh_act)
    lv_act = level(hi_act)
    # actual orders: rider's true rate (unknown to planner) x random fares
    orders = RNG.poisson(true_rate[hour_idx(SLOTS)] * SLOT_MIN / 60)
    fares = np.array([RNG.normal(FARE_MEAN, FARE_SD, n).clip(3).sum() for n in orders])

    plans = {
        "A_no_planned_rest": np.array([], dtype=int),
        "B_fixed_1pm": plan_fixed_1pm(),
        "C_teduh_rehat_murah": teduh_plan_fc,  # planned once from the morning forecast
    }
    for name, rest in plans.items():
        ei, min_ei, hot, forced = 100.0, 100.0, 0, 0
        resting = set(rest.tolist())
        lost = fares[list(resting)].sum() if resting else 0.0
        for i in range(len(SLOTS)):
            if i in resting:
                ei = min(100.0, ei + RECHARGE * SLOT_MIN)
            else:
                ei = max(0.0, ei - DRAIN[lv_act[i]] * SLOT_MIN)
                if lv_act[i] >= 2:
                    hot += SLOT_MIN
                # baseline behaviour: forced unplanned 30-min stop when EI hits 0
                if ei <= 0.0:
                    forced += 1
                    lost += fares[i:i + REST_SLOTS].sum()
                    ei = min(100.0, RECHARGE * REST_MIN)
            min_ei = min(min_ei, ei)
        r = results[name]
        r["loss"].append(lost); r["min_ei"].append(min_ei)
        r["hot_min"].append(hot); r["forced"].append(forced)

# ---------- Report ----------
rows = []
for name, r in results.items():
    loss = np.array(r["loss"]); mei = np.array(r["min_ei"]); hot = np.array(r["hot_min"])
    forced = np.array(r["forced"])
    rows.append({
        "policy": name,
        "income_lost_RM_mean": round(loss.mean(), 2),
        "income_lost_RM_p5": round(np.percentile(loss, 5), 2),
        "income_lost_RM_p95": round(np.percentile(loss, 95), 2),
        "min_exposure_index_mean": round(mei.mean(), 1),
        "P(exposure_index_below_20)": round((mei < 20).mean(), 3),
        "minutes_working_at_High_plus_mean": round(hot.mean(), 1),
        "P(forced_unplanned_stop)": round((forced > 0).mean(), 3),
    })

with open("mc_results_SIMULATED.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=rows[0].keys()); w.writeheader(); w.writerows(rows)

plan_times = [f"{SLOTS[i]//60:02d}:{SLOTS[i]%60:02d}" for i in teduh_plan_fc]
print("SIMULATED — synthetic inputs, N =", N_RUNS)
print("Posterior orders/h (10..20h):", np.round(post_mean_rate, 2).tolist())
print("TEDUH planned rest slots:", plan_times)
for r in rows:
    print(r)

# Chart
fig, ax = plt.subplots(1, 2, figsize=(11, 4))
for name, r in results.items():
    ax[0].hist(r["loss"], bins=40, alpha=0.5, label=name)
    ax[1].hist(r["min_ei"], bins=40, alpha=0.5, label=name)
ax[0].set_title("Income lost per day (RM) — SIMULATED"); ax[0].set_xlabel("RM")
ax[1].set_title("Lowest Exposure Index in the day — SIMULATED"); ax[1].set_xlabel("%")
ax[0].legend(fontsize=7)
fig.tight_layout(); fig.savefig("mc_distributions_SIMULATED.png", dpi=130)

fig2, ax2 = plt.subplots(figsize=(9, 3.5))
hi_fc = heat_index_c(temp_fc, rh_fc)
ax2.plot(hours, hi_fc, label="Heat Index forecast (C)")
ax2.bar(hours, exp_income_slot * 4, width=0.22, alpha=0.35, label="Expected RM/h (posterior)")
for b in BANDS[:2]:
    ax2.axhline(b, ls="--", lw=0.8, color="grey")
ax2.axvspan(SLOTS[teduh_plan_fc[0]] / 60, SLOTS[teduh_plan_fc[-1]] / 60 + 0.25, color="green", alpha=0.25,
            label="TEDUH Rehat Murah slot")
ax2.set_xlabel("Hour"); ax2.set_title("Rehat Murah: hottest x cheapest — SIMULATED"); ax2.legend(fontsize=7)
fig2.tight_layout(); fig2.savefig("rehat_murah_timeline_SIMULATED.png", dpi=130)
