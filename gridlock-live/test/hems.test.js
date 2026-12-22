// The HEMS (Home Energy Management System) of Level 1. The old one jumped to the hour that looked cheap, with all homes at once, and made it
// expensive. These tests check the new one against brute force, and check that a whole town comes to rest.
import { check, assert, S4, total, range, Table } from './kit.js';
import { bestDay, placeMissing, requiredGain, describeMove } from '../server/hems.js';
import { householdPlan, fleetFor, clearSlot } from '../server/market.js';
import { FLAG_FEE, HEMS, NAIVE } from '../server/rules.js';
import { makeRng } from '../server/random.js';

// ── an independent calculation of the same thing: try every plan in the real auction ──
const BATS = range(625).map((i) => [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25) % 5, Math.floor(i / 125)].map((x) => x - 2));
const safe = (sched) => { const p = householdPlan(sched); return !p.shed.some(Boolean) && !p.blocked.some(Boolean); };
const EVERY_PLAN = S4.flatMap((a) => S4.flatMap((b) => S4.flatMap((laundry) => BATS.map((bat) => ({ ev: [a, b], laundry, bat }))))).filter(safe).map((x) => ({ ...x, grid: householdPlan(x).grid }));
/** What 0, 1, 2 or 3 bricks of my own cost in every part of the day: the price of the real auction with my bricks in it, and the flag. */
const costs = (others, fleet, flag) => S4.map((s) => {
  const offers = ['solar', 'wind', 'gas'].map((tech) => ({ pid: 'x', tech, units: fleet[tech][s] }));
  return S4.map((n) => n * (clearSlot(others[s] + n, offers).price + (s === flag ? FLAG_FEE : 0)));
});
const billOf = (sched, others, fleet, flag) => { const c = costs(others, fleet, flag); return total(householdPlan(sched).grid.map((n, s) => c[s][n])); };
function bruteForce({ others, fleet, sched, strategy, flag }) {
  const c = costs(others, fleet, flag);
  const car = sched.ev.slice().sort().join();
  let best = Infinity;
  for (const x of EVERY_PLAN) {
    if (strategy === 'battery' && (x.ev.slice().sort().join() !== car || x.laundry !== sched.laundry)) continue;
    if (strategy === 'loads' && x.bat.some(Boolean)) continue;
    best = Math.min(best, total(x.grid.map((n, s) => c[s][n])));
  }
  return best;
}
const randomPlan = (rng) => {
  for (;;) {
    const x = { ev: [rng.int(0, 3), rng.int(0, 3)], laundry: rng.int(0, 3), bat: rng.pick(BATS) };
    if (safe(x)) return x;
  }
};

console.log('HEMS: one home');
await check('finds the cheapest day of all, in 60 random towns: checked by trying every possible plan in the real auction', () => {
  const rng = makeRng(99);
  for (let i = 0; i < 60; i++) {
    const homes = rng.int(4, 24);
    const fleet = fleetFor(homes, i % 2);
    const plans = range(homes - 1).map(() => randomPlan(rng));
    const others = S4.map((s) => total(plans.map((p) => householdPlan(p).grid[s])));
    const sched = randomPlan(rng);
    const flag = rng.pick([null, 0, 1, 2, 3]);
    for (const strategy of ['bill', 'battery', 'loads']) {
      const r = bestDay({ others, fleet, sched, strategy, flag });
      const want = bruteForce({ others, fleet, sched, strategy, flag });
      assert.equal(r.bill, want, `${strategy}, ${homes} homes, flag ${flag}`);
      assert.ok(safe(r.sched), 'the plan never trips the fuse');
      assert.equal(billOf(r.sched, others, fleet, flag), r.bill, 'and it really costs what the HEMS says');
      assert.equal(billOf(sched, others, fleet, flag), r.now);
      if (strategy !== 'loads') assert.ok(r.bill <= r.now, 'never worse than the plan of this moment');
    }
  }
});
await check('it counts its own bricks: a cheap hour with one brick of room is not free for three', () => {
  const fleet = fleetFor(10, 0);
  const room = fleet.solar[2] + fleet.wind[2];
  const others = [40, 40, room - 1, 40]; // everywhere gas, except that one brick still fits in the afternoon
  const r = bestDay({ others, fleet, sched: { ev: [2, 2], laundry: 1, bat: [0, 0, 0, 0] } });
  assert.equal(r.grid[2], 1, JSON.stringify(r));
});
await check('"battery only" keeps the car and the laundry where the player put them', () => {
  const rng = makeRng(4);
  for (let i = 0; i < 40; i++) {
    const sched = randomPlan(rng);
    const r = bestDay({ others: range(4).map(() => rng.int(5, 25)), fleet: fleetFor(9, i % 2), sched, strategy: 'battery' });
    assert.deepEqual(r.sched.ev, sched.ev);
    assert.equal(r.sched.laundry, sched.laundry);
  }
});
await check('when nothing can be saved it changes nothing', () => {
  const fleet = fleetFor(12, 0);
  const others = [12, 12, 12, 0];
  const first = bestDay({ others, fleet, sched: { ...NAIVE, bat: [0, 0, 0, 0] } });
  const again = bestDay({ others, fleet, sched: first.sched });
  assert.equal(again.bill, again.now);
  assert.deepEqual(again.sched, first.sched);
});
await check('a car or laundry that was not placed always gets a safe spot', () => {
  const rng = makeRng(8);
  for (let i = 0; i < 300; i++) {
    const full = randomPlan(rng);
    const sched = { ev: full.ev.map((x) => (rng() < 0.6 ? null : x)), laundry: rng() < 0.6 ? null : full.laundry, bat: full.bat };
    if (!safe(sched)) continue; // the game never accepts such a plan
    const r = placeMissing({ others: range(4).map(() => rng.int(0, 30)), fleet: fleetFor(10, i % 2), sched });
    assert.ok(r, JSON.stringify(sched));
    assert.ok(safe({ ...sched, ...r }));
    sched.ev.forEach((x, k) => x !== null && assert.equal(r.ev[k], x, 'what was placed stays'));
    if (sched.laundry !== null) assert.equal(r.laundry, sched.laundry);
  }
});
await check('it says in plain words what it did', () => {
  assert.equal(describeMove({ ...NAIVE, bat: [0, 0, 0, 0] }, { ev: [2, 0], laundry: 1, bat: [0, 0, 0, -1] }), 'Car to Night and Afternoon, laundry to Morning, battery used in the Evening');
  assert.equal(describeMove({ ...NAIVE, bat: [0, 0, 0, 0] }, { ...NAIVE, bat: [0, 0, 0, 0] }), 'Nothing to change');
});

console.log('HEMS: a whole town');
/** Day 2 with a HEMS in every home that starts from the old habit (or a random plan), until the market closes. */
function town({ homes, seed, random = false, flagTo = null }) {
  const t = new Table({ homes, producers: 0, guardians: 1, seed });
  t.start().to('PLAN');
  t.next().next(); // the bill of day 1, and day 2
  assert.equal(t.g.L.dayNo, 1);
  const rng = makeRng(seed + 17);
  if (random) for (const h of t.g.L.hh) h.sched = randomPlan(rng);
  if (flagTo !== null) t.say(t.guards[0], { t: 'flag', slot: flagTo });
  for (const p of t.homes) assert.equal(t.say(p, { t: 'hems', on: true, strategy: 'bill' }), null);
  const log = [];
  const end = t.g.deadline;
  while (t.now < end) {
    const before = t.g.L.hh.map((h) => JSON.stringify(h.sched));
    t.wait(150);
    if (t.g.L.hh.some((h, i) => JSON.stringify(h.sched) !== before[i])) log.push(t.now);
  }
  return { t, log, end };
}
await check('every town from 4 to 30 homes comes to rest long before the market closes, and nobody could still win something', () => {
  for (const homes of [4, 7, 12, 18, 24, 30]) for (const random of [false, true]) {
    const { t, log, end } = town({ homes, seed: homes * 3 + 1, random });
    const L = t.g.L;
    const lastMove = log.length ? (end - log[log.length - 1]) / 1000 : 60;
    assert.ok(lastMove > 10, `${homes} homes: the last move was ${lastMove} s before the end`);
    assert.ok(Math.max(...L.hh.map((h) => h.hems.moves)) <= 4, 'no home keeps jumping up and down');
    for (const h of L.hh) {
      const b = bestDay({ others: t.g.othersOf(h), fleet: L.fleet, sched: h.sched, flag: L.flag });
      assert.ok(b.now - b.bill < requiredGain(h.hems.moves), `${homes} homes: somebody could still save €${b.now - b.bill}`);
    }
  }
});
await check('a town full of HEMS pays far less than with the old habit, and does not all run to the same hour', () => {
  for (const homes of [6, 12, 18, 30]) {
    const { t } = town({ homes, seed: homes });
    t.next();
    const d = t.g.L.days[1];
    const avg = total([...d.homes.values()].map((x) => x.bill)) / homes;
    assert.ok(avg < 0.45 * d.habit.bill, `${homes} homes pay €${Math.round(avg)}, the old habit costs €${d.habit.bill}`);
    const cheap = S4.map((s) => t.g.renewFleet(s));
    assert.ok(S4.every((s) => d.market.demand[s] <= Math.max(cheap[s], 1.5 * homes)), `demand ${d.market.demand}, cheap ${cheap}`);
  }
});
await check('it reacts to the flag of the Guardian', () => {
  const busiest = town({ homes: 12, seed: 5 }).t.g.computeMarket().demand;
  const top = busiest.indexOf(Math.max(...busiest));
  const { t } = town({ homes: 12, seed: 5, flagTo: top });
  assert.ok(t.g.computeMarket().demand[top] < busiest[top], `without flag ${busiest}, with flag on ${top}: ${t.g.computeMarket().demand}`);
});
await check('it moves one home at a time, and stops in the last seconds', () => {
  const { log, end } = town({ homes: 18, seed: 2, random: true });
  for (let i = 1; i < log.length; i++) assert.ok(log[i] - log[i - 1] >= HEMS.everyMs - 150, `two moves within ${log[i] - log[i - 1]} ms`);
  assert.ok(log.every((x) => x <= end - HEMS.freezeMs + 150));
});
