// "The Full Cable": secret offers, pairs, and one brick more than forecast (server/cable.js).
import { check, assert, total, range, Table } from './kit.js';
import { CABLE } from '../server/rules.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const cable = (size = {}) => new Table({ homes: 4, producers: 4, guardians: 1, ...size }).start('cable').to('CABLE');
const players = (t) => [...t.homes, ...t.plants];
/** Everybody offers its own cost plus `extra`. */
const offerAll = (t, extra = 30) => players(t).forEach((p, i) => t.day.stage === 'offer' && assert.equal(t.say(p, act('offer', { price: t.me(p).day.job.cost + (typeof extra === 'function' ? extra(i) : extra) })), null));

console.log('The Full Cable: the players');
await check('everybody lives East or West, both sides are equally big, and both roles live on both sides', () => {
  for (const [homes, producers] of [[4, 2], [4, 4], [9, 5], [18, 9]]) {
    const t = cable({ homes, producers });
    const side = (list, s) => list.filter((p) => t.me(p).day.side === s).length;
    assert.ok(Math.abs(side(players(t), 'E') - side(players(t), 'W')) <= 1);
    assert.ok(side(t.homes, 'E') && side(t.homes, 'W') && side(t.plants, 'E') && side(t.plants, 'W'));
  }
});
await check('everybody gets a cheap, a normal and an expensive round', () => {
  const t = cable();
  for (const list of t.day.costs.values()) {
    assert.deepEqual(list.map((x) => x.k).sort(), [0, 1, 2]);
    for (const { k, cost } of list) assert.ok(Math.abs(cost - CABLE.costs[k]) <= CABLE.spread);
  }
});
await check('on the full side you use more or make less, on the other side the opposite', () => {
  const t = cable();
  const { from } = t.pub().day;
  for (const p of players(t)) {
    const me = t.me(p).day;
    assert.equal(me.job.dir, me.side === from ? 'down' : 'up');
    assert.ok(me.job.what && me.job.why);
  }
});

console.log('The Full Cable: secret offers');
await check('an offer stays secret until the Guardian buys: the others only see that the envelope is in', () => {
  const t = cable();
  const [p] = t.homes;
  assert.equal(t.say(p, act('offer', { price: 87 })), null);
  assert.equal(t.me(p).day.offer, 85, 'in steps of €5');
  const text = JSON.stringify(t.pub().day);
  assert.ok(t.pub().day.ready.includes(p.id));
  assert.equal(t.pub().day.up, null);
  assert.ok(!text.includes('"offer":85') && !text.includes('"price":85'));
  offerAll(t);
  assert.equal(t.day.stage, 'buy');
  assert.ok(t.pub().day.up.length && t.pub().day.down.length, 'now everybody can see them');
  assert.match(t.say(p, act('offer', { price: 10 })), /closed/);
});
await check('an offer lies between €0 and €200', () => {
  const t = cable();
  t.say(t.homes[0], act('offer', { price: 5000 }));
  assert.equal(t.me(t.homes[0]).day.offer, 200);
  t.say(t.homes[0], act('offer', { price: -40 }));
  assert.equal(t.me(t.homes[0]).day.offer, 0);
});

console.log('The Full Cable: pairs and money');
await check('the Guardian gets the cheapest pairs: one helper up and one down, and at the same price the first envelope', () => {
  const t = cable();
  offerAll(t, (i) => 10 + 5 * (i % 3));
  const { up, down, need } = t.pub().day;
  for (const list of [up, down]) assert.deepEqual(list.map((o) => o.price), list.map((o) => o.price).sort((a, b) => a - b));
  t.say(t.guards[0], act('wish', { n: need }));
  t.say(t.guards[0], act('buy'));
  const o = t.pub().day.outcome;
  assert.equal(o.bought, need);
  assert.equal(o.cost, total(range(need).map((i) => Math.min(CABLE.contract, up[i].price + down[i].price))));
  assert.deepEqual(o.pairs.map((p) => p.up).filter(Boolean), up.slice(0, need - o.contract).map((x) => x.id));
});
await check('chosen players get exactly what they asked, minus their own cost; the others get nothing', () => {
  const t = cable();
  offerAll(t, 25);
  const cost = new Map(players(t).map((p) => [p.id, t.me(p).day.job.cost]));
  t.say(t.guards[0], act('buy'));
  const won = new Set(t.pub().day.outcome.pairs.flatMap((p) => [p.up, p.down]));
  for (const p of players(t)) {
    const { help, work } = t.seat(p).ledger;
    assert.deepEqual([help, work], won.has(p.id) ? [Math.round((cost.get(p.id) + 25) / 5) * 5, -cost.get(p.id)] : [0, 0]);
  }
});
await check('the factory always helps for €160 per pair, so greedy offers are never bought', () => {
  const t = cable();
  players(t).forEach((p) => t.day.stage === 'offer' && t.say(p, act('offer', { price: 200 })));
  t.say(t.guards[0], act('buy'));
  const o = t.pub().day.outcome;
  assert.equal(o.contract, o.bought);
  assert.equal(o.cost, o.bought * CABLE.contract);
  assert.ok(players(t).every((p) => t.me(p).day.won === 0));
});
await check('everybody pays the bill together, as a grid fee', () => {
  const t = cable();
  t.to('RESULTS');
  const fee = t.day.feeTotal;
  assert.equal(fee, total(t.day.rounds.map((r) => Math.round(r.cost / 9))));
  for (const p of [...players(t), ...t.guards]) assert.equal(t.g.L.results[p.id].bank.lines.find((l) => l.k === 'fee').eur, -fee);
});

console.log('The Full Cable: the risk');
await check('exactly one of the three rounds has one brick more; the chance is 1 in 3, then 1 in 2, then certain, and nothing after it has happened', () => {
  const where = [0, 0, 0];
  for (const seed of range(60)) {
    const t = cable({ seed, homes: 4, producers: 2 });
    let happened = false;
    for (const round of [0, 1, 2]) {
      assert.equal(t.day.round, round);
      assert.equal(t.pub().day.risk, happened ? 0 : 1 / (3 - round));
      while (t.day.stage !== 'test') t.next();
      const o = t.pub().day.outcome;
      if (o.actual > o.need) { where[round]++; happened = true; }
      t.next();
    }
    assert.ok(happened);
  }
  assert.equal(total(where), 60);
  assert.ok(where.every((n) => n >= 8), String(where));
});
await check('too few pairs: the cable trips, and that costs everybody €100', () => {
  const t = cable();
  offerAll(t);
  t.say(t.guards[0], act('wish', { n: 0 }));
  t.say(t.guards[0], act('buy'));
  assert.equal(t.pub().day.outcome.trip, true);
  t.to('RESULTS');
  const { trips } = t.day;
  assert.ok(trips >= 1);
  for (const p of [...players(t), ...t.guards]) assert.equal(t.g.L.results[p.id].bank.lines.find((l) => l.k === 'dark').eur, -100 * trips);
});
await check('"Too expensive!" works once: everybody may lower the price, nobody can raise it', () => {
  const t = cable();
  offerAll(t, 60);
  const [p] = t.homes;
  const was = t.me(p).day.offer;
  assert.equal(t.say(t.guards[0], act('shout')), null);
  assert.equal(t.day.stage, 'lower');
  assert.match(t.say(p, act('offer', { price: was + 20 })), /only go lower/);
  assert.equal(t.say(p, act('offer', { price: was - 30 })), null);
  assert.equal(t.me(p).day.offer, was - 30);
  t.wait(CABLE.lowerMs + 300);
  assert.equal(t.day.stage, 'buy');
  assert.match(t.say(t.guards[0], act('shout')), /only do that once/);
});
await check('a robot that lowers its price: the screens hear it at once', () => {
  const t = cable({ homes: 1, producers: 1, settings: { cpuHousehold: 6, cpuProducer: 4 } });
  t.until(() => t.day.offers.size >= 8, 30000);
  t.next();
  assert.equal(t.say(t.guards[0], act('shout')), null);
  const sum = () => total([...t.day.offers.values()].map((o) => o.price));
  let lowered = 0;
  for (let i = 0; i < 60 && t.day.stage === 'lower'; i++) {
    const [before, version] = [sum(), t.g.version];
    t.wait(150);
    if (sum() === before) continue;
    lowered++;
    assert.ok(t.g.version > version, 'a new state for everybody');
  }
  assert.ok(lowered >= 3, String(lowered));
});
await check('a Guardian who does nothing buys what the wheel shows, and gets few points for it; a button that does not work is not a decision', () => {
  const t = cable({ settings: { auto: true } });
  for (const kind of ['buy', 'nonsense']) assert.ok(t.say(t.guards[0], act(kind)), 'not now');
  t.until(() => t.day.done);
  assert.equal(t.day.decisions, 0);
  assert.ok(t.day.rounds.every((r) => r.bought === r.need));
  t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS');
  assert.ok(t.g.L.results[t.guards[0].id].points <= 30);
});
await check('a thinking robot Guardian: a spare pair when the risk is worth it, and at most one trip', () => {
  let trips = 0;
  for (const seed of range(20)) {
    const t = cable({ seed, guardians: 0, homes: 9, producers: 5, settings: { auto: true } });
    while (!t.day.done) { if (t.day.stage === 'offer') offerAll(t, 20); t.wait(300); }
    trips += t.day.trips;
  }
  assert.ok(trips <= 4, `${trips} trips in 20 games`);
});

console.log('The Full Cable: points');
await check('a bit more than your own cost is best: asking nothing extra earns nothing, asking far too much is never chosen', () => {
  // one player asks its cost plus `extra`, all others ask 20 to 40 more than their cost
  const profit = (extra) => total(range(30).map((seed) => {
    const t = cable({ seed, homes: 9, producers: 5 });
    for (let k = 0; k < 3; k++) {
      offerAll(t, (i) => (i === 0 ? extra : 20 + 10 * ((i + k + seed) % 3)));
      while (t.day.stage !== 'test') t.next();
      t.next();
    }
    return t.day.st.get(t.homes[0].id).earned / 30;
  }));
  const list = Object.fromEntries([0, 10, 25, 35, 50, 80, 120].map((x) => [x, Math.round(profit(x))]));
  assert.equal(list[0], 0);
  assert.ok(Math.max(list[25], list[35]) > list[10] && Math.max(list[25], list[35], list[50]) > list[80] && list[120] < 10, JSON.stringify(list));
});
await check('the Guardian: no trips and cheap pairs give three stars', () => {
  let points = 0;
  for (const seed of range(10)) {
    const t = cable({ seed, homes: 9, producers: 5 });
    while (!t.day.done) {
      offerAll(t, 15);
      const { need, risk } = t.pub().day;
      t.say(t.guards[0], act('wish', { n: need + (risk >= 1 / 3 ? 1 : 0) }));
      t.say(t.guards[0], act('buy'));
      t.next();
    }
    t.to('RESULTS');
    assert.equal(t.day.trips, 0);
    points += t.g.L.results[t.guards[0].id].points / 10;
  }
  assert.ok(points >= 75, String(points));
});
