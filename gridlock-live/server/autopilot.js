// The autopilot of a smart home (HEMS) for Level 1. Pure functions; the Game decides when a home may look again.
//
// The old autopilot looked at the prices on the screen and forgot that its own three or four bricks change them. Every home then jumped to
// the same cheap hour, made it expensive, and jumped away again. This one asks: "what would each hour cost WITH my bricks in it, if the
// others stay where they are?" (a best response). Homes look one at a time, and moving gets harder after every move, so the town settles.
import { householdPlan, normBat, priceFor, sum, SLOTS4 } from './market.js';
import { AUTOPILOT, FLAG_FEE, SLOT_NAMES } from './rules.js';

export const STRATEGIES = ['bill', 'battery']; // what players can choose; robot homes use 'loads' (car and laundry, no smart battery)

// Every safe day of one home (car x car x laundry x battery), reduced to one plan per distinct [car, laundry, load shape].
const ALL_PLANS = (() => {
  const best = new Map();
  for (const a of SLOTS4) for (let b = a; b < 4; b++) for (const laundry of SLOTS4) {
    for (let i = 0; i < 625; i++) {
      const bat = [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25) % 5, Math.floor(i / 125)].map((x) => x - 2);
      const plan = householdPlan({ ev: [a, b], laundry, bat });
      if (plan.shed.some(Boolean) || plan.blocked.some(Boolean)) continue;
      const key = `${a}${b}${laundry}|${plan.grid.join('')}`;
      const moves = sum(bat.map(Math.abs));
      const old = best.get(key);
      if (!old || moves < old.moves) best.set(key, { ev: [a, b], laundry, bat, grid: plan.grid, moves });
    }
  }
  return [...best.values()];
})();

const sameCar = (x, y) => x.slice().sort().join() === y.slice().sort().join();
const hasGap = (sched) => sched.ev.some((x) => x === null) || sched.laundry === null;

/** Bill of one load shape when the others use `others`, at the price that shape itself causes. `flag` = part of the day with the grid fee. */
function costOf(grid, others, fleet, flag) {
  let bill = 0;
  let town = 0;
  for (const s of SLOTS4) {
    const price = priceFor(fleet, s, others[s] + grid[s]);
    bill += grid[s] * (price + (s === flag ? FLAG_FEE : 0));
    town += others[s] * price;
  }
  return { bill, town };
}

/**
 * The cheapest safe day for one home, given what everybody else uses.
 *   others   bricks used by all other homes per part of the day
 *   fleet    fleetFor(homes)
 *   sched    the home's current plan {ev, laundry, bat}; null = not placed yet
 *   strategy 'bill' = move everything, 'battery' = keep the car and the laundry where the player put them, 'loads' = never touch the battery
 *   flag     part of the day with the Guardian's flag (or null): every brick costs FLAG_FEE extra there
 * Ties: lowest bill -> lowest bill for the neighbours -> fewest changes -> fewest battery moves.
 * Returns { sched, grid, bill, now } where `now` is the bill of the current plan (Infinity while something is not placed).
 */
export function bestDay({ others, fleet, sched, strategy = 'bill', flag = null }) {
  const cur = { ev: sched.ev.slice(), laundry: sched.laundry, bat: normBat(sched.bat) };
  const fixed = strategy === 'battery' ? cur.ev.filter((x) => x !== null) : [];
  const now = hasGap(cur) ? Infinity : costOf(householdPlan(cur).grid, others, fleet, flag).bill;
  let best = null;
  for (const p of ALL_PLANS) {
    if (strategy === 'loads' && p.moves) continue;
    if (strategy === 'battery') {
      if (cur.laundry !== null && p.laundry !== cur.laundry) continue;
      if (fixed.length === 2 ? !sameCar(p.ev, fixed) : fixed.length === 1 && !p.ev.includes(fixed[0])) continue;
    }
    const { bill, town } = costOf(p.grid, others, fleet, flag);
    const changes = (sameCar(p.ev, cur.ev) ? 0 : 1) + (p.laundry === cur.laundry ? 0 : 1);
    const key = [bill, town, changes, p.moves];
    if (!best || lower(key, best.key)) best = { key, p };
  }
  const p = best.p;
  return { sched: { ev: sameCar(p.ev, cur.ev) ? cur.ev : p.ev.slice(), laundry: p.laundry, bat: p.bat.slice() }, grid: p.grid.slice(), bill: best.key[0], now };
}

/** Planning time is over: give every load that was not placed the cheapest safe part of the day; the rest of the plan stays. */
export function placeMissing({ others, fleet, sched, flag = null }) {
  let best = null;
  const tryAll = (ev, i) => {
    if (i < 2) {
      if (ev[i] !== null) return tryAll(ev, i + 1);
      for (const s of SLOTS4) {
        const next = ev.slice();
        next[i] = s;
        tryAll(next, i + 1);
      }
      return;
    }
    for (const laundry of sched.laundry === null ? SLOTS4 : [sched.laundry]) {
      const plan = householdPlan({ ev, laundry, bat: sched.bat });
      if (plan.shed.some(Boolean) || plan.blocked.some(Boolean)) continue;
      const { bill } = costOf(plan.grid, others, fleet, flag);
      if (!best || bill < best.bill) best = { bill, ev, laundry };
    }
  };
  tryAll(sched.ev.slice(), 0);
  return best && { ev: best.ev, laundry: best.laundry };
}

function lower(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** How much a change must save before the autopilot makes it, after `movesSoFar` moves on this day. */
export const requiredGain = (movesSoFar) => AUTOPILOT.minGain + AUTOPILOT.gainPerMove * movesSoFar;

/** One plain sentence about what changed, for the player ("Car to Night and Morning, laundry to Afternoon, battery helps in the Evening"). */
export function describeMove(from, to) {
  const parts = [];
  if (!sameCar(from.ev, to.ev)) {
    const [a, b] = to.ev.slice().sort();
    parts.push(`car to ${a === b ? `${SLOT_NAMES[a]} (twice)` : `${SLOT_NAMES[a]} and ${SLOT_NAMES[b]}`}`);
  }
  if (from.laundry !== to.laundry) parts.push(`laundry to ${SLOT_NAMES[to.laundry]}`);
  const before = normBat(from.bat).join();
  if (before !== to.bat.join()) {
    const use = SLOTS4.filter((s) => to.bat[s] < 0).map((s) => SLOT_NAMES[s]);
    const fill = SLOTS4.filter((s) => to.bat[s] > 0).map((s) => SLOT_NAMES[s]);
    if (use.length) parts.push(`battery used in the ${use.join(' and ')}`);
    if (fill.length) parts.push(`battery filled in the ${fill.join(' and ')}`);
    if (!use.length && !fill.length) parts.push('battery switched off');
  }
  const text = parts.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : 'Nothing to change';
}
