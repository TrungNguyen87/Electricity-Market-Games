// The HEMS (Home Energy Management System) of a smart home, for the level "market". Pure functions; the Game decides when a home may look again.
//
// The old HEMS looked at the prices on the screen and forgot that its own three or four bricks change them. Every home then jumped to
// the same cheap hour, made it expensive, and jumped away again. This one asks: "what would each hour cost WITH my bricks in it, if the
// others stay where they are?" (a best response). Homes look one at a time, and moving gets harder after every move, so the town settles.
import { householdPlan, normBat, priceFor, sum, SLOTS4 } from './market.js';
import { HEMS, FLAG_FEE, FUSE_MAX, SLOT_NAMES } from './rules.js';

export const STRATEGIES = ['bill', 'battery']; // what players can choose; robot homes use 'loads' (car and laundry, no smart battery)

/** One number for the two charging moments, in any order. */
const carOf = ([a, b]) => 4 * Math.min(a, b) + Math.max(a, b);

// Every safe day of one home: two moments for the car, one for the laundry, and the battery. 1,775 plans, so trying them all is quick.
const ALL_PLANS = (() => {
  const list = [];
  for (const a of SLOTS4) for (let b = a; b < 4; b++) for (const laundry of SLOTS4) {
    for (let i = 0; i < 625; i++) {
      const bat = [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25) % 5, Math.floor(i / 125)].map((x) => x - 2);
      const plan = householdPlan({ ev: [a, b], laundry, bat });
      if (plan.shed.some(Boolean) || plan.blocked.some(Boolean)) continue;
      list.push({ ev: [a, b], car: carOf([a, b]), laundry, bat, grid: plan.grid, moves: sum(bat.map(Math.abs)) });
    }
  }
  return list;
})();

/**
 * What 0, 1, 2 or 3 own bricks cost in every part of the day when the others use `others`, at the price that those bricks themselves cause:
 * mine[s][n] for this home, town[s][n] for all neighbours together. `flag` = part of the day with the grid fee.
 */
function priceTable(others, fleet, flag) {
  const mine = [];
  const town = [];
  for (const s of SLOTS4) {
    const price = Array.from({ length: FUSE_MAX + 1 }, (_, n) => priceFor(fleet, s, others[s] + n));
    mine.push(price.map((p, n) => n * (p + (s === flag ? FLAG_FEE : 0))));
    town.push(price.map((p) => others[s] * p));
  }
  return { mine, town };
}
const costOf = (grid, t) => t[0][grid[0]] + t[1][grid[1]] + t[2][grid[2]] + t[3][grid[3]];

/**
 * The cheapest safe day for one home, given what everybody else uses.
 *   others   bricks used by all other homes per part of the day
 *   fleet    fleetFor(homes)
 *   sched    the home's current plan {ev, laundry, bat}
 *   strategy 'bill' = move everything, 'battery' = keep the car and the laundry where the player put them, 'loads' = never touch the battery
 *   flag     part of the day with the Guardian's flag (or null): every brick costs FLAG_FEE extra there
 * Ties: lowest bill -> lowest bill for the neighbours -> fewest changes -> fewest battery moves.
 * Returns { sched, grid, bill, now } where `now` is the bill of the current plan.
 */
export function bestDay({ others, fleet, sched, strategy = 'bill', flag = null }) {
  const cur = { ev: sched.ev.slice(), laundry: sched.laundry, bat: normBat(sched.bat) };
  const car = carOf(cur.ev);
  const { mine, town } = priceTable(others, fleet, flag);
  const now = costOf(householdPlan(cur).grid, mine);
  let best = null;
  for (const p of ALL_PLANS) {
    if (strategy === 'loads' && p.moves) continue;
    if (strategy === 'battery' && (p.car !== car || p.laundry !== cur.laundry)) continue;
    const bill = costOf(p.grid, mine);
    if (best && bill > best.key[0]) continue;
    const changes = (p.car === car ? 0 : 1) + (p.laundry === cur.laundry ? 0 : 1);
    const key = [bill, costOf(p.grid, town), changes, p.moves];
    if (!best || lower(key, best.key)) best = { key, p };
  }
  const p = best.p;
  return { sched: { ev: p.car === car ? cur.ev : p.ev.slice(), laundry: p.laundry, bat: p.bat.slice() }, grid: p.grid.slice(), bill: best.key[0], now };
}

function lower(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/** How much a change must save before the HEMS makes it, after `movesSoFar` moves on this day. */
export const requiredGain = (movesSoFar) => HEMS.minGain + HEMS.gainPerMove * movesSoFar;

/** One plain sentence about what changed, for the player ("Car to Night and Morning, laundry to Afternoon, battery helps in the Evening"). */
export function describeMove(from, to) {
  const parts = [];
  if (carOf(from.ev) !== carOf(to.ev)) {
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
