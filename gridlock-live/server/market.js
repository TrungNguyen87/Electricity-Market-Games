// Pure functions of the daily auction (level "market"): the home's day, the merit order and the weather-dependent fleet. No state, no I/O.
import { COST, WEATHER, GAS_PER_HOME, FUSE_MAX, SOC_CAP, BAT_START, TECHS } from './rules.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const zeros = () => [0, 0, 0, 0];
export const SLOTS4 = [0, 1, 2, 3];

/** Battery request: exactly 4 finite numbers -> whole numbers -2..2; anything else -> zeros. */
export function normBat(bat) {
  if (!Array.isArray(bat) || bat.length !== 4) return zeros();
  // index loop, NOT bat.map(): map() skips (and keeps) holes of a sparse array, which would leak undefined -> NaN into the plan
  return SLOTS4.map((i) => {
    const v = bat[i];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(Math.trunc(v), -2, 2) || 0 : 0;
  });
}

/**
 * A household's day, slot by slot (pure, defensive). The battery starts full.
 *   base[s]  = 1 + (EV charging in s) + (laundry in s)            the must-run home
 *   req > 0  charge from the street, subject to battery capacity and the fuse.
 *   req < 0  discharge into the house, subject to stored energy and household load.
 *   grid[s]    = base + effective battery step   (bricks drawn from the street)
 *   attempt[s] = base + requested step           (can be 4 => the "4/3 CLACK!" the UI shows when shed)
 */
export function householdPlan(sched) {
  const sc = sched && typeof sched === 'object' ? sched : {};
  const ev = Array.isArray(sc.ev) ? sc.ev : [];
  const req = normBat(sc.bat);
  const out = { bat: zeros(), shed: [false, false, false, false], blocked: [false, false, false, false], grid: zeros(), attempt: zeros(), soc: zeros(), socEnd: BAT_START };
  let soc = BAT_START;
  for (let s = 0; s < 4; s++) {
    const base = 1 + ev.filter((x) => x === s).length + (sc.laundry === s ? 1 : 0);
    let eff = req[s];
    if (req[s] > SOC_CAP - soc || -req[s] > soc || base + req[s] < 0) {
      out.blocked[s] = true;
      eff = 0;
    }
    out.attempt[s] = base + eff;
    if (out.attempt[s] > FUSE_MAX) {
      out.shed[s] = true;
      eff = 0;
    }
    soc += eff;
    out.bat[s] = eff;
    out.grid[s] = out.shed[s] ? 0 : base + eff;
    out.soc[s] = soc;
  }
  out.socEnd = soc;
  return out;
}

/**
 * The battery plan that comes closest to the wish in `sched.bat` and that the battery can really do. Steps only get smaller, nothing is added,
 * and the wish for part `keep` of the day (the last change of the player) counts in full: the rest of the day makes room for it.
 * When there is a choice, the earlier part of the day gives way, because evenings are the expensive ones. null = impossible, whatever gives way.
 */
export function fitBattery(sched, keep = -1) {
  const want = normBat(sched.bat);
  const use = SLOTS4.map((s) => 1 + sched.ev.filter((x) => x === s).length + (sched.laundry === s ? 1 : 0));
  let best = null;
  const walk = (s, soc, bat, lost) => {
    if (best && lost >= best.lost) return;
    if (s === 4) {
      best = { bat, lost };
      return;
    }
    const most = Math.abs(want[s]);
    for (let n = s === keep ? most : 0; n <= most; n++) {
      const step = Math.sign(want[s]) * n || 0;
      if (soc + step >= 0 && soc + step <= SOC_CAP && use[s] + step >= 0) walk(s + 1, soc + step, [...bat, step], lost + most - n);
    }
  };
  walk(0, BAT_START, [], 0);
  return best && best.bat;
}

/**
 * All sun, wind and gas plants for a town of `homes` homes on a day with weather 0 (sunny) or 1 (grey and windy).
 * On both days there are just enough cheap bricks for everybody, but in different parts of the day, and never enough for all homes in the
 * same part of the day. The evening only has a little wind, so somebody needs gas there.
 */
export function fleetFor(homes, weather = 0) {
  const n = Math.max(1, int(homes, 1));
  const w = WEATHER[weather] || WEATHER[0];
  const cheap = (s) => (s === 3 ? Math.floor((n - 1) * w.wind[3]) : Math.max(1, Math.round((w.solar[s] + w.wind[s]) * n + (s === 0 ? 0.25 : -0.25))));
  const solar = SLOTS4.map((s) => (w.wind[s] === 0 ? cheap(s) : Math.min(cheap(s), Math.floor(w.solar[s] * n))));
  return { solar, wind: SLOTS4.map((s) => cheap(s) - solar[s]), gas: SLOTS4.map(() => GAS_PER_HOME * n) };
}

/**
 * Deal out the surprises: every producer gets the same `sizes`, one per part of the day, in an order that brings the country as close as
 * possible to `target` (bricks per scale unit and producer, one number per part of the day). So every class size tells the same story.
 * How: start with random orders, let one producer after the other take the order that fits best, until nobody can improve; best of 24 tries.
 * least = the problem of the first part of the day is at least this many bricks, when the sizes allow it.
 * The first ones who may choose get other orders than the last ones, so at the end the rows are shuffled: no chair is better than another one.
 */
export function dealSurprises(producers, sizes, k, target, rng, least = 0) {
  const orders = [];
  for (const a of SLOTS4) for (const b of SLOTS4) for (const c of SLOTS4) if (a !== b && a !== c && b !== c) orders.push([a, b, c, 6 - a - b - c].map((i) => sizes[i]));
  const goal = target.map((x) => x * k * producers);
  const missOf = (total) => sum(total.map((x, s) => (x - goal[s]) ** 2 + (x * goal[s] > 0 ? 0 : 1000))) + (Math.abs(total[0]) < least ? 500 : 0); // the right direction comes first
  let best = null;
  for (let start = 0; start < 24; start++) {
    const rows = Array.from({ length: producers }, () => rng.pick(orders));
    let total = SLOTS4.map((s) => sum(rows.map((r) => r[s])));
    let miss = missOf(total);
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < producers; i++) for (const o of orders) {
        const next = total.map((x, s) => x - rows[i][s] + o[s]);
        const m = missOf(next);
        if (m >= miss - 1e-9) continue;
        [rows[i], total, miss, again] = [o, next, m, true];
      }
    }
    if (!best || miss < best.miss - 1e-9) best = { miss, rows };
  }
  return rng.shuffle(best.rows.map((r) => r.slice()));
}

/** Pro-rata allocation with largest-remainder rounding. items: [{key, units}] */
export function allocate(items, qty) {
  const out = {};
  const total = sum(items.map((i) => i.units));
  if (total <= 0 || qty <= 0) {
    items.forEach((i) => (out[i.key] = 0));
    return out;
  }
  if (qty >= total) {
    items.forEach((i) => (out[i.key] = i.units));
    return out;
  }
  let used = 0;
  const rem = [];
  items.forEach((i, idx) => {
    const exact = (i.units * qty) / total;
    const base = Math.floor(exact);
    out[i.key] = base;
    used += base;
    rem.push({ key: i.key, frac: exact - base, idx });
  });
  rem.sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  for (let k = 0; k < qty - used; k++) out[rem[k % rem.length].key] += 1;
  return out;
}

/**
 * Uniform-price auction for one part of the day. offers: [{pid, tech, units}]
 * Cheapest kind first; the LAST brick needed sets one price for everybody. When nobody uses power the price is what the
 * first brick would cost, so an empty evening does not look free.
 */
export function clearSlot(demand, offers) {
  let remain = demand;
  let price = null;
  const acc = {}; // pid -> tech -> units
  const stack = { solar: { acc: 0, off: 0 }, wind: { acc: 0, off: 0 }, gas: { acc: 0, off: 0 }, import: 0 };
  let first = COST.import;
  for (const tech of TECHS) {
    const items = offers.filter((o) => o.tech === tech && o.units > 0);
    const U = sum(items.map((i) => i.units));
    stack[tech].off = U;
    if (U > 0) first = Math.min(first, COST[tech]);
    if (U === 0 || remain <= 0) continue;
    const q = Math.min(remain, U);
    const split = allocate(items.map((i) => ({ key: i.pid, units: i.units })), q);
    for (const pid of Object.keys(split)) {
      acc[pid] = acc[pid] || {};
      acc[pid][tech] = split[pid];
    }
    stack[tech].acc = q;
    remain -= q;
    price = COST[tech];
  }
  if (remain > 0) {
    stack.import = remain;
    price = COST.import;
  }
  return { price: price === null ? first : price, acc, stack };
}

/** What one part of the day would cost per brick at a given total demand, if enough gas is switched on. */
export function priceFor(fleet, s, demand) {
  const d = Math.max(1, demand);
  if (d <= fleet.solar[s]) return COST.solar;
  if (d <= fleet.solar[s] + fleet.wind[s]) return COST.wind;
  return COST.gas;
}
