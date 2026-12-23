// "The Sunny Bargain": two days of planning, with an auction for every part of the day.
import { check, assert, S4, total, range, Table } from './kit.js';
import { Phone, BigScreen, ControlScreen } from './screens.js';
import { householdPlan } from '../server/market.js';
import { COST, GAS_FUEL, STANDBY, FLAG_FEE, NAIVE, SMART, QUIET_MS, SLOT_NAMES } from '../server/rules.js';
import { makeRng } from '../server/random.js';
import { grade } from '../server/results.js';

const sched = (ev0, ev1, laundry, bat = [0, 0, 0, 0]) => ({ t: 'sched', ev0, ev1, laundry, bat });
const plan = (seed = 7, size = {}) => new Table({ homes: 4, producers: 2, guardians: 1, seed, ...size }).start().to('PLAN');

console.log('The Sunny Bargain: the home');
await check('starts with the old evening habit, a full battery, and a bill that is the yardstick of the day', () => {
  const t = plan();
  const me = t.me(t.homes[0]);
  assert.deepEqual(me.sched, { ...NAIVE, bat: [0, 0, 0, 0] });
  assert.deepEqual(me.plan.grid, [2, 1, 1, 3]);
  assert.equal(me.habit, total([2, 1, 1, 3].map((x, s) => x * t.g.L.habit.price[s])));
});
await check('a new plan changes the use of the town and the bill at once', () => {
  const t = plan();
  const before = t.pub().market.demand;
  assert.equal(t.say(t.homes[0], sched(2, 0, 1, [0, 0, 0, -1])), null);
  const after = t.pub().market.demand;
  assert.deepEqual(S4.map((s) => after[s] - before[s]), [0, 1, 1, -3]);
  const me = t.me(t.homes[0]);
  assert.equal(me.est, total(me.plan.grid.map((n, s) => n * t.pub().market.price[s])));
});
await check('four bricks at once: the fuse switches the power off, the change is cancelled, and nothing works until the main switch is on again', () => {
  const t = plan();
  assert.equal(t.say(t.homes[0], sched(2, 0, 1)), null);
  assert.match(t.say(t.homes[0], sched(2, 2, 2)), /Too much at once: your fuse can take 3 bricks/);
  const me = t.me(t.homes[0]);
  assert.deepEqual(me.fuseTrip, { slot: 2, attempt: 4 });
  assert.deepEqual(me.sched, { ...SMART, ev: [2, 0], laundry: 1, bat: [0, 0, 0, 0] }, 'the house is dark, but the safe plan is still there');
  assert.match(t.say(t.homes[0], sched(0, 1, 2)), /First switch the power on/);
  assert.equal(t.say(t.homes[0], { t: 'fuse:reset' }), null);
  assert.deepEqual(t.me(t.homes[0]).plan.grid, [2, 2, 2, 1]);
  assert.match(t.say(t.homes[0], { t: 'fuse:reset' }), /already on/);
});
await check('a tripped fuse changes nothing for the neighbours: nobody sees room in a bucket that is gone again when the market closes', () => {
  const t = plan();
  const before = t.pub().market;
  assert.match(t.say(t.homes[0], sched(3, 3, 3)), /Too much at once/);
  assert.deepEqual(t.pub().market.demand, before.demand);
  const { est } = t.me(t.homes[0]);
  t.next();
  assert.deepEqual(t.g.L.days[0].market.demand, before.demand);
  assert.equal(t.g.L.days[0].homes.get(t.homes[0].id).bill, est, 'the bill is the one of the plan before');
});
await check('the last wish of a player counts: the battery does less in another part of the day', () => {
  const t = new Table().start().to('PLAN');
  const [p] = t.homes;
  const a = t.seat(p);
  const plan = { t: 'sched', ev0: 0, ev1: 3, laundry: 3 };
  assert.equal(t.say(p, { ...plan, bat: [0, 0, 0, -2] }), null);
  assert.equal(t.say(p, { ...plan, bat: [-1, 0, 0, -2] }), null, 'the evening makes room');
  assert.deepEqual(a.sched.bat, [-1, 0, 0, -1]);
  assert.equal(t.say(p, { ...plan, bat: [-2, 0, 0, -1] }), null);
  assert.deepEqual(a.sched.bat, [-2, 0, 0, 0]);
  assert.equal(t.say(p, { ...plan, bat: [-2, 0, 2, 0] }), null, 'empty, so there is room to charge');
  assert.equal(t.say(p, { ...plan, bat: [0, 0, 2, 0] }), null, 'but not when the night does not use anything');
  assert.deepEqual(a.sched.bat, [0, 0, 0, 0]);
});

await check('moving the laundry always works, also when the battery fed it', () => {
  const t = new Table().start().to('PLAN');
  const [p] = t.homes;
  const a = t.seat(p);
  assert.equal(t.say(p, { t: 'sched', ev0: 0, ev1: 3, laundry: 1, bat: [0, -2, 0, 0] }), null);
  assert.equal(t.say(p, { t: 'sched', ev0: 0, ev1: 3, laundry: 2, bat: [0, -2, 0, 0] }), null);
  assert.deepEqual(a.sched, { ev: [0, 3], laundry: 2, bat: [0, -1, 0, 0] }, 'only one brick is used in the morning now');
});

await check('what the battery can never do is refused with the reason, and the old plan stays', () => {
  const t = new Table().start().to('PLAN');
  const [p] = t.homes;
  const old = JSON.stringify(t.seat(p).sched);
  assert.match(t.say(p, { t: 'sched', ev0: 0, ev1: 3, laundry: 3, bat: [1, 0, 0, 0] }), /too full/);
  assert.match(t.say(p, { t: 'sched', ev0: 0, ev1: 3, laundry: 3, bat: [0, -2, 0, 0] }), /does not use that much in the Morning/);
  assert.equal(JSON.stringify(t.seat(p).sched), old);
});

await check('the HEMS comes on day 2; on day 1 you plan by hand', () => {
  const t = plan();
  assert.match(t.say(t.homes[0], { t: 'hems', on: true }), /tomorrow/);
  t.next().next();
  assert.equal(t.say(t.homes[0], { t: 'hems', on: true, strategy: 'bill' }), null);
  const me = t.me(t.homes[0]);
  assert.equal(me.hems.on, true);
  assert.ok(me.hems.last.text.length > 5, 'it tells what it did');
  assert.ok(me.est < me.habit);
  assert.equal(me.hems.last.to, me.est, 'the bill that the HEMS promises is the bill on the phone');
  assert.equal(t.say(t.homes[0], sched(3, 0, 3)), null);
  assert.equal(t.me(t.homes[0]).hems.on, false, 'a change by hand takes over');
});
await check('a plan is always complete: what a message leaves out stays where it was', () => {
  const t = plan();
  const [p] = t.homes;
  assert.equal(t.say(p, sched(2, 0, 1)), null);
  const { sched: was } = t.me(p);
  assert.equal(t.say(p, { t: 'sched', ev0: null, laundry: null, bat: was.bat }), null);
  assert.deepEqual(t.me(p).sched, was);
  assert.equal(total(t.me(p).plan.grid), 7);
});

console.log('The Sunny Bargain: the market');
await check('money is never lost: what the homes pay is what the producers and the import receive, and the flag brings the grid fee', () => {
  for (const seed of range(12)) {
    const t = plan(seed, { homes: 5, producers: 3 });
    const rng = [2, 1, 0, 3, 2];
    t.homes.forEach((p, i) => t.say(p, sched(rng[(i + seed) % 5], rng[(i * 2 + seed) % 5], rng[(i + 1) % 5])));
    t.homes.forEach((p) => t.say(p, { t: 'fuse:reset' }));
    t.say(t.guards[0], { t: 'flag', slot: seed % 4 });
    t.plants.forEach((p, i) => { t.say(p, { t: 'autofit' }); if (i === 0) t.say(p, { t: 'gas', slot: 3, n: seed % 5 }); });
    t.next();
    const d = t.g.L.days[0];
    const mk = d.market;
    const bills = total([...d.homes.values()].map((h) => h.bill - h.fee));
    const turnover = total(mk.demand.map((x, s) => x * mk.price[s]));
    const income = total(S4.map((s) => total(Object.values(mk.acc).map((a) => a.solar[s] + a.wind[s] + a.gas[s])) * mk.price[s]));
    assert.equal(bills, turnover);
    assert.equal(income + total(mk.stacks.map((x) => x.import)) * COST.import, turnover);
    for (const h of t.g.L.hh) {
      const x = d.homes.get(h.id);
      assert.equal(x.fee, x.plan.grid[seed % 4] * FLAG_FEE);
      assert.equal(x.bill, total(x.plan.grid.map((n, s) => n * mk.price[s])) + x.fee);
    }
    for (const p of t.g.L.prod) {
      const a = mk.acc[p.id];
      const x = d.prod.get(p.id);
      const own = total(S4.map((s) => (a.solar[s] + a.wind[s] + a.gas[s]) * mk.price[s] - a.wind[s] * COST.wind - a.gas[s] * GAS_FUEL - (x.gas[s] - a.gas[s]) * STANDBY));
      assert.equal(x.eur, own, 'the bill of a producer: income, fuel, and gas that nobody needed');
    }
  }
});
await check('when every producer takes the equal share there is exactly enough gas', () => {
  for (const [homes, producers] of [[4, 2], [9, 5], [12, 5], [18, 9]]) {
    const t = plan(3, { homes, producers });
    t.plants.forEach((p) => t.say(p, { t: 'autofit' }));
    const mk = t.pub().market;
    assert.deepEqual(mk.gasNeed, [0, 0, 0, 0]);
    assert.ok(mk.stacks.every((x) => x.import === 0 && x.gas.acc === x.gas.off), 'no import and nothing idle');
  }
});
await check('a producer who sleeps with much gas on takes nothing away from the others: "My share" is always sold', () => {
  for (const [homes, producers] of [[4, 2], [8, 4], [18, 9]]) {
    const t = plan(3, { homes, producers });
    const [sleeps, ...rest] = t.plants;
    S4.forEach((slot) => t.say(sleeps, { t: 'gas', slot, n: 99 }));
    rest.forEach((p) => t.say(p, { t: 'autofit' }));
    t.next();
    const [d] = t.g.L.days;
    rest.forEach((p) => assert.equal(d.prod.get(p.id).idle, 0));
    assert.ok(d.prod.get(sleeps.id).idle > 0);
  }
});
await check('without gas the town has to import, and everybody pays the import price', () => {
  const t = plan();
  const mk = t.pub().market;
  assert.equal(mk.price[3], COST.import);
  assert.ok(mk.stacks[3].import > 0);
});
await check('robot producers offer exactly what is needed, also when the homes change their plans', () => {
  for (const producers of [0, 1]) { // only robots, and robots next to one person who takes the equal share
    const t = plan(5, { homes: 13, producers });
    for (const m of [sched(2, 2, 1), sched(3, 3, 0), sched(1, 0, 2, [0, 0, 0, -1])]) {
      t.homes.forEach((p) => t.say(p, m));
      t.plants.forEach((p) => t.say(p, { t: 'autofit' }));
      const mk = t.pub().market;
      assert.ok(mk.stacks.every((x) => x.import === 0 && x.gas.acc === x.gas.off), JSON.stringify(mk.stacks));
    }
  }
});
await check('a brick that is left over does not always go to who joined first: after two days everybody sold about the same', () => {
  for (const [homes, producers] of [[8, 4], [12, 6], [18, 9]]) {
    const sold = Array(producers).fill(0);
    const points = Array(producers).fill(0);
    for (const seed of [1, 2, 3, 4]) {
      const t = plan(seed, { homes, producers });
      for (const day of [0, 1]) {
        t.homes.forEach((p, i) => t.say(p, sched((seed + i) % 4, (i + 2) % 4, 1))); // every game needs other amounts of gas
        t.plants.forEach((p) => t.say(p, { t: 'autofit' }));
        t.next();
        t.plants.forEach((p, i) => { sold[i] += total(t.g.L.days[day].market.acc[p.id].gas); });
        if (!day) t.next();
      }
      const gas = t.plants.map((p) => total(t.g.L.days.map((d) => total(d.market.acc[p.id].gas))));
      assert.ok(Math.max(...gas) - Math.min(...gas) <= 3, `one game: ${gas}`);
      t.to('RESULTS');
      t.plants.forEach((p, i) => { points[i] += t.g.L.results[p.id].points / 4; });
    }
    const half = Math.floor(producers / 2);
    const early = total(sold.slice(0, half)) / half;
    const late = total(sold.slice(-half)) / half;
    assert.ok(Math.abs(early - late) <= 2, `gas in four games, in the order of joining: ${sold}`);
    assert.ok(Math.min(...points) >= 80, `points, in the order of joining: ${points}`);
  }
});
await check('a town that plans well needs one brick of gas. The dice say who sells it, so in many games every chair gets it about as often', () => {
  for (const producers of [2, 3, 5, 9]) {
    const first = S4.map(() => Array(producers).fill(0));
    const games = producers * 20;
    for (let seed = 1; seed <= games; seed++) {
      const { g, plants } = plan(seed, { homes: producers * 2, producers });
      for (const s of S4) first[s][plants.findIndex((p) => p.id === g.turns(s)[0].id)]++;
    }
    for (const s of S4) assert.deepEqual(first[s], Array(producers).fill(20), `${producers} producers, part ${s}: ${first[s]}`);
  }
});

console.log('The Sunny Bargain: the Guardian and the last seconds');
await check('the flag costs €20 per brick, and a second tap takes it away', () => {
  const t = plan();
  const before = t.me(t.homes[0]).est;
  assert.equal(t.say(t.guards[0], { t: 'flag', slot: 3 }), null);
  assert.equal(t.me(t.homes[0]).est, before + 3 * FLAG_FEE);
  assert.equal(t.say(t.guards[0], { t: 'flag', slot: 3 }), null);
  assert.equal(t.pub().flag, null);
});
await check('several Guardians work one day each', () => {
  const t = plan(1, { guardians: 2 });
  assert.match(t.say(t.guards[1], { t: 'flag', slot: 1 }), /on duty/);
  assert.equal(t.say(t.guards[0], { t: 'flag', slot: 1 }), null);
  t.next().next();
  assert.match(t.say(t.guards[0], { t: 'flag', slot: 1 }), /on duty/);
  assert.equal(t.say(t.guards[1], { t: 'flag', slot: 2 }), null);
  assert.equal(t.pub().flag, 2, 'the second Guardian moves the flag of the first one');
});
await check('a third Guardian never has the flag here, and reads that before the level starts', () => {
  const t = new Table({ homes: 14, producers: 7, guardians: 3 }).start('market');
  const third = (p) => /So you have no flag in this level/.test(new Phone().show(t.pub(), t.me(p)));
  assert.deepEqual(t.guards.map(third), [false, false, true]);
  const duty = [];
  for (let day = 0; day < 2; day++) {
    t.to('PLAN');
    duty.push(t.g.onDuty().id);
    t.next();
  }
  assert.deepEqual(duty, t.guards.slice(0, 2).map((p) => p.id));
  t.to('BRIEF', 'auction');
  assert.deepEqual(t.guards.map(third), [false, false, false], 'from the next level on there is work for everybody');
});
await check('in the last 12 seconds nobody can make power more expensive, but cheaper is always allowed', () => {
  const t = plan(4, { homes: 6, producers: 0 });
  t.homes.forEach((p) => t.say(p, sched(2, 0, 1)));
  t.until(() => t.g.deadline - t.now < QUIET_MS - 200);
  assert.equal(t.pub().quiet, true);
  const price = t.pub().market.price;
  assert.match(t.say(t.guards[0], { t: 'flag', slot: 1 }), /Too late/);
  let refused = 0;
  for (const p of t.homes) for (const m of [sched(1, 1, 3), sched(2, 2, 3), sched(3, 3, 2), sched(2, 0, 1, [0, 0, 0, -1])]) {
    const before = t.pub().market.price;
    const r = t.say(p, m);
    if (r) refused++;
    assert.ok(t.pub().market.price.every((x, s) => x <= before[s]), `${JSON.stringify(m)}: ${before} -> ${t.pub().market.price}`);
  }
  assert.ok(refused > 0, 'something had to be refused');
  assert.ok(t.pub().market.price.every((x, s) => x <= price[s]));
});
await check('a robot Guardian keeps its flag on the busiest part of the day', () => {
  const t = plan(6, { homes: 12, producers: 3, guardians: 0 });
  t.wait(60000);
  const { demand } = t.pub().market;
  assert.ok(demand[t.pub().flag] >= 0.9 * Math.max(...demand), `${demand}, flag on ${t.pub().flag}`);
});

console.log('The Sunny Bargain: what day 1 leaves behind');
await check('day 2 starts where day 1 stopped: the plan of a home, the gas of a producer and the flag of the Guardian', () => {
  for (const guardians of [1, 2]) for (const flag of [3, null]) {
    const t = plan(5, { homes: 6, producers: 3, guardians });
    const mine = sched(2, 0, 1, [0, 0, 0, -1]);
    t.say(t.homes[0], mine);
    t.say(t.plants[0], { t: 'gas', slot: 3, n: 2 });
    t.say(t.plants[0], { t: 'gas', slot: 0, n: 1 });
    if (flag !== null) t.say(t.guards[0], { t: 'flag', slot: flag });
    t.next().next();
    const { L } = t.g;
    assert.deepEqual([t.g.phase, L.dayNo, L.flag], ['PLAN', 1, flag]);
    assert.deepEqual(t.me(t.homes[0]).sched, { ev: [2, 0], laundry: 1, bat: [0, 0, 0, -1] });
    assert.deepEqual(t.me(t.plants[0]).gas, [1, 0, 0, 2]);
    assert.deepEqual(t.me(t.plants[1]).gas, [0, 0, 0, 0], 'who made nothing still makes nothing');
    assert.ok(L.prod.every((p) => p.gas.every((n, s) => n <= p.fleet.gas[s])), 'and never more than the plant can make');
    // yesterday's gas is not free: who does not look at it again pays for it
    const { idle } = t.next().g.L.days[1].prod.get(t.plants[0].id);
    assert.equal(idle, 3 - total(L.days[1].market.acc[t.plants[0].id].gas));
    // and a new game of the level starts empty again
    t.g.restartLevel();
    t.to('PLAN');
    assert.deepEqual([t.g.L.dayNo, t.g.L.flag, t.me(t.plants[0]).gas], [0, null, [0, 0, 0, 0]]);
  }
});
await check('... and every screen says it: the phones, the big screen, the control screen and the card of the game master', async () => {
  const b = await BigScreen.open();
  for (const [gas, flag, words] of [[2, 3, ['Your 2 bricks of gas from yesterday still stand ready', 'The flag starts where it stood yesterday: in the Evening']],
    [1, 0, ['Your 1 brick of gas from yesterday still stands ready', 'in the Night']], [0, null, ['so the town needs other bricks', 'Nobody planted a flag yesterday']]]) {
    const t = plan(5, { homes: 6, producers: 3 });
    const show = (p) => new Phone().show(t.pub(), t.me(p));
    const both = () => [b.show(t.pub()).stage, new ControlScreen().show(t.pub(), t.desk()).stage];
    const starts = /Day 2 starts where day 1 stopped: the plans, the gas and the flag/;
    both().forEach((html) => assert.doesNotMatch(html, starts));
    if (gas) t.say(t.plants[0], { t: 'gas', slot: 3, n: gas });
    if (flag !== null) t.say(t.guards[0], { t: 'flag', slot: flag });
    t.next().next();
    both().forEach((html) => assert.match(html, starts));
    assert.match(new ControlScreen().show(t.pub(), t.desk()).stage, /Everything still stands as yesterday/);
    assert.match(show(t.homes[0]), /Yesterday’s plan is still in place/);
    assert.ok(show(t.plants[0]).includes(words[0]), words[0]);
    assert.ok(show(t.guards[0]).includes(words[1]), words[1]);
    if (flag !== null) t.say(t.guards[0], { t: 'flag', slot: 1 });
    if (flag !== null) assert.ok(show(t.guards[0]).includes(words[1]), 'still true when the flag has moved');
  }
});

console.log('The Sunny Bargain: points');
await check('the points follow the scale of the rules', () => {
  const at = { zero: 0, at: [25, 55, 80] };
  assert.deepEqual([-10, 0, 25, 55, 80, 105].map((x) => grade(x, at)), [0, 0, 40, 60, 80, 100]);
  assert.deepEqual([1300, 1200, 900, 770, 650, 530].map((x) => grade(x, { zero: 1200, at: [900, 770, 650] })), [0, 0, 40, 60, 80, 100], 'also when less is better');
});
await check('who keeps the old habit gets nothing; who moves with the weather gets two or three stars', () => {
  for (const seed of [1, 2, 3]) {
    const t = plan(seed, { homes: 8, producers: 0, guardians: 0 });
    const good = t.homes.slice(0, 6);
    good.forEach((p, i) => t.say(p, sched(2, i % 2 ? 0 : 1, i % 3 === 0 ? 0 : 1, [0, 0, 0, -1])));
    t.next().next();
    good.forEach((p) => t.say(p, { t: 'hems', on: true, strategy: 'bill' }));
    t.wait(50000).to('RESULTS');
    const stars = (p) => t.g.L.results[p.id].stars;
    assert.ok(good.every((p) => stars(p) >= 2), good.map((p) => t.g.L.results[p.id].points).join());
    assert.ok(t.homes.slice(6).every((p) => t.g.L.results[p.id].points < 40), 'the old habit');
  }
});
await check('a producer gets points for gas that was needed, not for gas that was idle or missing', () => {
  const points = (gas) => {
    const t = plan(2, { homes: 6, producers: 2 });
    for (const day of [0, 1]) {
      t.say(t.plants[0], { t: 'autofit' });
      if (gas === 'fit') t.say(t.plants[1], { t: 'autofit' });
      else S4.forEach((slot) => t.say(t.plants[1], { t: 'gas', slot, n: gas }));
      t.next();
      if (!day) t.next();
    }
    t.to('RESULTS');
    return t.g.L.results[t.plants[1].id].points;
  };
  assert.ok(points('fit') >= 80);
  assert.ok(points(9) < 40, 'everything on, all day long');
  assert.ok(points(0) < 40, 'nothing');
});
await check('gas was missing: the tip is true. One brick more from this producer would have been sold for sure', () => {
  let tips = 0;
  for (const seed of range(30)) {
    const t = plan(seed, { homes: 6 + (seed % 5), producers: 3 });
    const rng = makeRng(seed);
    const markets = []; // what the market would be with one brick more: [day][producer][part of the day]
    for (const day of [0, 1]) {
      t.plants.forEach((p) => S4.forEach((slot) => t.say(p, { t: 'gas', slot, n: rng.pick([0, 1, 2, 3, 9]) })));
      markets.push(t.plants.map((p) => S4.map((slot) => {
        const a = t.g.L.actors.get(p.id);
        if (a.gas[slot] === a.fleet.gas[slot]) return null; // there is no brick more
        const sold = () => t.g.computeMarket().acc[p.id].gas[slot];
        const before = sold();
        a.gas[slot]++;
        const more = sold() - before;
        a.gas[slot]--;
        return more;
      })));
      t.next();
      if (!day) t.next();
    }
    t.to('RESULTS');
    const imports = t.g.L.days.some((d) => d.market.stacks.some((s) => s.import));
    t.plants.forEach((p, i) => {
      const { tip } = t.g.L.results[p.id];
      const said = /In the (\w+) of day (\d) there was not enough gas.*sold for sure/.exec(tip);
      if (said) assert.equal(markets[said[2] - 1][i][SLOT_NAMES.indexOf(said[1])], 1, `${seed}: ${tip}`);
      if (/Exactly enough gas/.test(tip)) assert.ok(!imports, `${seed}: ${tip}`);
      tips += !!said;
    });
  }
  assert.ok(tips > 20, `${tips} tips`);
  // one producer had everything ready in the only part where gas was missing, and the other one did nothing
  const t = plan(4, { homes: 4, producers: 2 });
  for (const day of [0, 1]) {
    t.say(t.plants[0], { t: 'gas', slot: 3, n: 99 });
    t.next();
    if (!day) t.next();
  }
  t.to('RESULTS');
  assert.ok(t.g.L.days.every((d) => d.market.stacks[3].import && d.market.stacks.slice(0, 3).every((s) => !s.import)));
  assert.match(t.g.L.results[t.plants[0].id].tip, /All your gas was ready where it was missing/);
  assert.match(t.g.L.results[t.plants[1].id].tip, /In the Evening of day 1 there was not enough gas/);
});
await check('a producer who never touched the plant gets no points for luck', () => {
  const t = plan(2, { homes: 6, producers: 2, guardians: 1 }).to('RESULTS');
  assert.ok(t.g.L.results[t.plants[0].id].points <= 30);
  assert.match(t.g.L.results[t.plants[0].id].headline, /stood still/);
});
await check('the Guardian: a flag that follows the crowd gets three stars, a flag that never moves does not', () => {
  const t = plan(3, { homes: 8, producers: 0, guardians: 1 });
  const follow = () => { const { demand } = t.pub().market; const top = demand.indexOf(Math.max(...demand)); if (t.pub().flag !== top) t.say(t.guards[0], { t: 'flag', slot: top }); };
  for (const day of [0, 1]) {
    for (let i = 0; i < 50; i++) {
      follow();
      if (i % 5 === 0) t.say(t.homes[(i / 5) % 8], sched(i % 4, (i + 1) % 4, 1));
      t.wait(1000);
    }
    if (!day) t.next().next();
  }
  t.to('RESULTS');
  assert.equal(t.g.L.results[t.guards[0].id].stars, 3);
  const none = plan(3, { homes: 8, producers: 0, guardians: 1 }).wait(60000).to('RESULTS');
  assert.equal(none.g.L.results[none.guards[0].id].points, 0);
});
