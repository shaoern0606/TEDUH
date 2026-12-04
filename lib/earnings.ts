// Earnings model (pure). Gamma-Poisson per hour of day. Spec: docs/01 §7.3, validator: docs/02 (Pendapatan flow).

export const PRIOR_ALPHA = 2;
export const PRIOR_BETA = 1;
export const AMOUNT_MIN_RM = 1;
export const AMOUNT_MAX_RM = 100;

export type OrderRow = { time: string; amountRM: number };
export type HourlyRow = { date: string; hour: number; orders: number; rm: number };
export type OrderError = { index: number; field: "time" | "amountRM"; reason: string };
export type HourPosterior = {
  hour: number;
  alpha: number;
  beta: number;
  ordersPerHour: number;
  rmPerHour: number | null;
  /** Total RM actually recorded in this hour across days; null when nothing was ever recorded. */
  recordedRm: number | null;
  /** Distinct days this hour appears in the data. */
  observedDays: number;
};

const toSen = (rm: number) => Math.round(rm * 100);

export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/**
 * Normalises a time as printed on rider screenshots into strict HH:MM (24 h):
 * 12-hour forms ("11:10 PM", "12:45 am", "11.10pm"), missing colons ("2310"),
 * and stray whitespace are all accepted; anything unparseable returns null.
 */
export function normaliseTime(raw: string): string | null {
  // "11:10pm", "11:10 P.M." and "11:10 pm" must all register the AM/PM marker.
  const t = raw.trim().toUpperCase().replace(/\./g, "").replace(/\s+/g, " ");
  const ampm = /(\d)\s?(AM|PM)\b/.exec(t)?.[2] as "AM" | "PM" | undefined;
  const m = /(\d{1,2})[\.:时点h]?(\d{2})?/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] !== undefined ? Number(m[2]) : 0;
  if (min > 59 || m[2] === undefined) return null;
  if (ampm) {
    if (h < 1 || h > 12) return null;
    if (ampm === "PM" && h !== 12) h += 12;
    if (ampm === "AM" && h === 12) h = 0;
  }
  if (h > 23) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function amountError(a: number): string | null {
  if (!Number.isFinite(a)) return "not_a_number";
  if (a < AMOUNT_MIN_RM || a > AMOUNT_MAX_RM) return "out_of_range";
  if (Math.abs(a * 100 - toSen(a)) > 1e-6) return "not_whole_sen";
  return null;
}

/** Checks rows read from a screenshot. Sums in sen; `sumMatches` is null when no screen total was read. */
export function validateOrders(rows: readonly OrderRow[], screenTotalRM?: number) {
  const errors: OrderError[] = [];
  let sumSen = 0;
  rows.forEach((r, index) => {
    const normalised = normaliseTime(r.time);
    if (normalised !== null) r = { ...r, time: normalised };
    if (normalised === null || !isValidTime(normalised)) errors.push({ index, field: "time", reason: "not_hh_mm" });
    // RM0 (or negative) rows are cancelled / non-earning orders: drop them silently instead of
    // flagging an error — they are valid screen content, just not income.
    if (r.amountRM <= 0) return;
    const e = amountError(r.amountRM);
    if (e) errors.push({ index, field: "amountRM", reason: e });
    if (Number.isFinite(r.amountRM)) sumSen += toSen(r.amountRM);
  });
  const sumMatches =
    screenTotalRM === undefined || !Number.isFinite(screenTotalRM) ? null : toSen(screenTotalRM) === sumSen;
  return { errors, sumRM: sumSen / 100, sumMatches };
}

/** Aggregates validated orders to hourly totals (what gets stored). */
export function hourlyTotals(rows: readonly OrderRow[]): { hour: number; orders: number; rm: number }[] {
  const byHour = new Map<number, { orders: number; sen: number }>();
  for (const r of rows) {
    if (!(r.amountRM > 0)) continue; // cancelled / RM0 rows are not income
    const n = normaliseTime(r.time) ?? r.time;
    const hour = Number(n.slice(0, 2));
    const cur = byHour.get(hour) ?? { orders: 0, sen: 0 };
    byHour.set(hour, { orders: cur.orders + 1, sen: cur.sen + toSen(r.amountRM) });
  }
  return [...byHour.entries()]
    .sort(([a], [b]) => a - b)
    .map(([hour, v]) => ({ hour, orders: v.orders, rm: v.sen / 100 }));
}

/**
 * Posterior per hour of day: α_h = α0 + Σ orders_h, β_h = β0 + d_h (d_h = distinct dates on
 * which hour h actually appears in the data, i.e. hours the rider plausibly worked).
 * Expected RM/h = (α_h/β_h) × mean fare; RM is null for hours with no recorded days — an
 * hour the rider never uploaded must not be treated as "worked but earned nothing", which
 * would systematically understate that hour and bend the rest plan toward it.
 */
export function posterior(rows: readonly HourlyRow[]) {
  const ordersByHour = new Array<number>(24).fill(0);
  const rmByHour = new Array<number>(24).fill(0);
  const daysByHour = new Array<number>(24).fill(0);
  const daysByHourSet = Array.from({ length: 24 }, () => new Set<string>());
  let totalOrders = 0;
  let totalSen = 0;
  for (const r of rows) {
    if (!daysByHourSet[r.hour].has(r.date)) {
      daysByHourSet[r.hour].add(r.date);
      daysByHour[r.hour] += 1;
    }
    ordersByHour[r.hour] += r.orders;
    rmByHour[r.hour] += toSen(r.rm);
    totalOrders += r.orders;
    totalSen += toSen(r.rm);
  }
  const days = new Set(rows.map((r) => r.date)).size;
  const meanFareRM = totalOrders > 0 ? totalSen / 100 / totalOrders : null;
  const hours: HourPosterior[] = ordersByHour.map((orders, hour) => {
    const alpha = PRIOR_ALPHA + orders;
    const beta = PRIOR_BETA + daysByHour[hour];
    const ordersPerHour = alpha / beta;
    return {
      hour,
      alpha,
      beta,
      ordersPerHour,
      rmPerHour: meanFareRM === null || daysByHour[hour] === 0 ? null : ordersPerHour * meanFareRM,
      recordedRm: daysByHour[hour] === 0 ? null : rmByHour[hour] / 100,
      observedDays: daysByHour[hour],
    };
  });
  return { days, meanFareRM, hours };
}
