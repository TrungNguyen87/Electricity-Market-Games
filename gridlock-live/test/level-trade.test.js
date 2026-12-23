// "The Fix-It Shop": non-stop trading until the gate closes (server/trade.js).
import { check, assert, S4, total, range, Table } from './kit.js';
import { TRADE, GAS_FUEL, BATTERY_VALUE, NORMAL_PRICE, SOC_CAP } from '../server/rules.js';
import { SHOP, aloneCost, forecasts } from '../server/trade.js';
import { scaleOf } from '../server/rules.js';
import { makeRng } from '../server/random.js';
import { Phone } from './screens.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const offer = (slot, side, price) => act('offer', { slot, side, price });
const take = (slot, side, price) => act('take', { slot, side, price });
const trade = (size = {}) => new Table({ homes: 4, producers: 4, guardians: 1, ...size }).start('trade').to('TRADE');
/** The producers with a spare brick, and those who miss one, in part of the day `s`. */
const split = (t, s) => ({ long: t.plants.filter((p) => t.day.pos(t.seat(p), s) > 0), short: t.plants.filter((p) => t.day.pos(t.seat(p), s) < 0) });
const orders = (t, s, side) => t.day.orders.filter((o) => o.slot === s && o.side === side);

console.log('The Fix-It Shop: the day');
await check('a night and an afternoon with too much, a morning and an evening with too little, for every class size', () => {
  for (const [homes, producers] of [[4, 2], [8, 4], [18, 9], [12, 3]]) for (const seed of [1, 2, 3]) {
    const t = trade({ homes, producers, seed });
    const net = S4.map((s) => total([...t.day.pr.values()].map((p) => p.final[s])));
    assert.deepEqual(net.map(Math.sign), [1, -1, 1, -1], String(net));
  }
});
await check('the first forecast of the Afternoon and the Evening is wrong, by the same amount for everybody, once better and once worse', () => {
  for (const producers of [2, 5, 9]) {
    const scale = scaleOf(2 * producers, producers);
    for (const f of forecasts(producers, scale, makeRng(3))) {
      assert.deepEqual(f.change.slice(0, 2), [0, 0]);
      assert.equal(f.change[2] + f.change[3], 0);
      assert.equal(Math.abs(f.change[2]), scale.plant);
      assert.deepEqual(S4.map((s) => f.first[s] + f.change[s]), f.final);
    }
  }
});
await check('nobody can know from the seat which way the forecast is wrong, and still half of the producers get the good news first', () => {
  const up = range(6).map(() => 0);
  for (const seed of range(200)) {
    const signs = forecasts(6, scaleOf(12, 6), makeRng(seed)).map((f) => f.change[2] > 0);
    assert.equal(signs.filter(Boolean).length, 3);
    signs.forEach((x, i) => (up[i] += x));
  }
  assert.ok(up.every((n) => n > 70 && n < 130), `good news in 200 games, per seat: ${up}`);
});
await check('first the Night alone, then always two parts of the day; every gate closes one after the other', () => {
  const t = trade({ settings: { auto: true } });
  const seen = [];
  let last = '';
  t.until(() => {
    const at = `${t.day.open}-${t.day.last}`;
    if (!t.day.done && at !== last) seen.push((last = at));
    return t.day.done;
  });
  assert.deepEqual(seen, ['0-0', '1-2', '2-3', '3-3']);
});
await check('news: the forecast changes at the moment that part of the day becomes the next one', () => {
  const t = trade({ settings: { auto: true } });
  const p = t.plants[0];
  const st = t.day.pr.get(p.id);
  t.until(() => t.day.open === 1);
  assert.equal(st.delta[2], st.first[2]);
  t.until(() => t.day.open === 2);
  assert.equal(st.delta[2], st.final[2]);
  assert.equal(t.pub().day.news.slot, 2);
  assert.equal(st.delta[3], st.first[3]);
});

console.log('The Fix-It Shop: the board');
await check('two prices that fit are a deal at once, at the price that was on the board first', () => {
  const t = trade();
  const { long, short } = split(t, 0);
  const [seller] = long;
  const buyer = t.homes[0];
  const purse = (p) => total(Object.values(t.seat(p).ledger));
  const [a, b] = [purse(seller), purse(buyer)];
  assert.equal(t.say(seller, offer(0, 'sell', 40)), null);
  assert.equal(orders(t, 0, 'sell').length, 1);
  assert.equal(t.say(buyer, offer(0, 'buy', 80)), null, 'who asks more than the best offer ...');
  assert.equal(t.day.deals.at(-1).price, 40, '... pays what the seller asked');
  assert.equal(orders(t, 0, 'sell').length, 0);
  assert.equal(purse(seller), a + 40);
  assert.equal(purse(buyer), b - 40);
  assert.ok(short.length + long.length <= 4);
});
await check('best price first, and at the same price first come, first served', () => {
  const t = trade({ homes: 4, producers: 6, seed: 3 });
  const { long } = split(t, 0);
  assert.ok(long.length >= 3, String(long.length));
  t.say(long[0], offer(0, 'sell', 60));
  t.say(long[1], offer(0, 'sell', 40));
  t.say(long[2], offer(0, 'sell', 40));
  const seller = () => t.day.deals.at(-1).sellerId;
  assert.equal(t.say(t.homes[0], take(0, 'buy', 40)), null);
  assert.equal(seller(), long[1].id);
  assert.equal(t.say(t.homes[1], take(0, 'buy', 40)), null);
  assert.equal(seller(), long[2].id);
});
await check('one tap never costs more than the price on your screen', () => {
  const t = trade();
  const { long } = split(t, 0);
  t.say(long[0], offer(0, 'sell', 60));
  assert.match(t.say(t.homes[0], take(0, 'buy', 40)), /faster/);
  assert.equal(t.day.deals.length, 0);
  assert.match(t.say(long[0], take(0, 'sell', 40)), /faster/, 'there is no buyer at all');
});
await check('nobody trades with itself, and nobody sells what it does not have', () => {
  const t = trade();
  const { long } = split(t, 0);
  const p = long[0];
  const spare = t.day.pos(t.seat(p), 0);
  const plant = t.day.gasLeft(t.seat(p), 0);
  range(TRADE.boardMax).forEach(() => t.say(p, offer(0, 'sell', 80)));
  assert.equal(orders(t, 0, 'sell').length, Math.min(TRADE.boardMax, spare + plant));
  assert.match(t.say(p, offer(0, 'buy', 80)), /not missing/);
  assert.match(t.say(t.homes[0], offer(1, 'sell', 80)), /not open/);
});
await check('you can take your own offer back, and only your own', () => {
  const t = trade();
  const { long } = split(t, 0);
  t.say(long[0], offer(0, 'sell', 80));
  const { id } = t.day.orders[0];
  assert.match(t.say(t.homes[0], act('cancel', { id })), /already gone/);
  assert.equal(t.say(long[0], act('cancel', { id })), null);
  assert.equal(t.day.orders.length, 0);
});
await check('the battery: one brick to start with, room for one more, and no brick can be sold twice', () => {
  const t = trade();
  const home = t.homes[0];
  const { long } = split(t, 0);
  long.forEach((p) => t.say(p, offer(0, 'sell', 20)));
  assert.equal(t.say(home, take(0, 'buy', 20)), null);
  assert.match(t.say(home, take(0, 'buy', 120)), /full/);
  assert.equal(t.say(home, offer(0, 'sell', 100)), null);
  assert.equal(t.say(home, offer(0, 'sell', 100)), null);
  assert.match(t.say(home, offer(0, 'sell', 100)), /empty|already/);
  assert.ok(t.me(home).day.battery.every((x) => x >= 0 && x <= SOC_CAP));
});
await check('your brick is on the board already: the small buttons sleep, and the phone says why and where to take it back', () => {
  const t = trade();
  const [h] = t.homes;
  const phone = new Phone();
  const sell = () => /<div class="lv-counter k-sell">.*?<\/div><\/div>/s.exec(phone.show(t.pub(), t.me(h)))[0];
  assert.doesNotMatch(sell(), /on the board already/);
  assert.equal(t.say(h, offer(0, 'sell', 120)), null);
  assert.match(sell(), /Your card is on the board already. Another price\? Tap on it below to take it back/);
  assert.ok([...sell().matchAll(/<button[^>]*trade:offer[^>]*>/g)].every((b) => / disabled/.test(b[0])), 'and none of them can be tapped');
  assert.equal(t.say(h, act('cancel', { id: t.me(h).day.mine[0].id })), null);
  assert.doesNotMatch(sell(), /on the board already/);
});
await check('the last part of the day: a brick that a home buys now is worth €40 tonight, and the big button knows it', () => {
  const t = trade();
  const [h, other] = t.homes;
  const phone = new Phone();
  const text = () => phone.show(t.pub(), t.me(h)).replace(/<[^>]+>/g, ' ');
  assert.equal(t.say(other, offer(0, 'sell', 80)), null);
  assert.doesNotMatch(text(), /than it is worth/, 'in the Night nobody knows yet what a brick will bring');
  while (t.day.open < 3) t.next();
  t.day.hm.get(h.id).sold[0] = 1; // the battery is empty
  t.day.hm.get(other.id).sold.fill(0);
  t.day.orders = [];
  for (const [price, says] of [[80, 'more than it is worth'], [40, 'exactly what it is worth'], [20, 'less than it is worth']]) {
    t.day.orders = [];
    assert.equal(t.say(other, offer(3, 'sell', price)), null);
    assert.match(text(), new RegExp(`Buy now: €${price}[^]*?${says}`));
    assert.match(text(), /Last part of the day. A brick that you buy now and do not sell is worth only €40 tonight/);
  }
});
await check('own gas: only against a missing brick, only until twelve seconds before the gate, and never more than the plant can do', () => {
  const t = trade({ homes: 8, producers: 4, settings: { auto: true } });
  t.until(() => t.day.open === 1);
  const { short } = split(t, 1);
  const p = short[0];
  const missing = -t.day.pos(t.seat(p), 1);
  const fuel = t.seat(p).ledger.fuel;
  assert.equal(t.say(p, act('gas', { slot: 1 })), null);
  assert.equal(t.day.pos(t.seat(p), 1), -missing + 1);
  assert.equal(t.seat(p).ledger.fuel, fuel - GAS_FUEL);
  for (let i = 0; i < 9; i++) t.say(p, act('gas', { slot: 1 }));
  assert.ok(t.day.pr.get(p.id).gas[1] <= t.g.L.scale.plant && t.day.pos(t.seat(p), 1) <= 0);
  const other = short.find((x) => x !== p && t.day.pos(t.seat(x), 1) < 0);
  t.until(() => t.day.gateAt - t.now < TRADE.gasMs - 200);
  assert.equal(t.pub().day.gasShut, true);
  if (other) assert.match(t.say(other, act('gas', { slot: 1 })), /Too late/);
});
await check('the game goes on by itself, and the game master changes that in the last seconds of the first gate: then the gas plants work again too', () => {
  const t = trade({ homes: 8, producers: 4, settings: { auto: true } });
  t.until(() => t.day.open === 0 && t.day.gasShut);
  t.g.settings.auto = false;
  t.wait(300);
  assert.deepEqual([t.day.open, t.day.noClock, t.g.deadline, t.pub().day.gasShut], [0, true, null, false]);
  const p = split(t, 0).short[0];
  if (p) assert.equal(t.say(p, act('gas', { slot: 0 })), null);
});
await check('selling without a spare brick starts the own gas plant, and that costs the fuel', () => {
  const t = trade({ homes: 4, producers: 3, seed: 2 });
  const p = t.plants.find((x) => t.day.pos(t.seat(x), 0) >= 0);
  const spare = t.day.pos(t.seat(p), 0);
  for (let i = 0; i < spare; i++) { t.say(p, offer(0, 'sell', 20)); t.say(t.homes[i], take(0, 'buy', 20)); }
  assert.equal(t.day.pos(t.seat(p), 0), 0);
  const { fuel } = t.seat(p).ledger;
  assert.equal(t.say(p, offer(0, 'sell', 100)), null);
  assert.equal(t.say(t.homes[3], take(0, 'buy', 100)), null);
  assert.equal(t.seat(p).ledger.fuel, fuel - GAS_FUEL);
  assert.equal(t.day.pos(t.seat(p), 0), 0);
});
await check('the robot shop always sells, for €120', () => {
  const t = trade({ settings: { auto: true } });
  t.until(() => t.day.open === 1 && !t.day.gasShut);
  const p = split(t, 1).short[0];
  while (orders(t, 1, 'sell').length) t.day.orders.splice(t.day.orders.findIndex((o) => o.side === 'sell'), 1);
  assert.equal(t.say(p, take(1, 'buy', TRADE.shop)), null);
  assert.equal(t.day.deals.at(-1).sellerId, SHOP.id);
  assert.equal(t.day.deals.at(-1).price, TRADE.shop);
});

console.log('The Fix-It Shop: the gate and the money');
await check('a laptop that slept closes one gate, not all of them, and the next part of the day gets its full time', () => {
  const t = trade();
  t.next();
  assert.equal(t.day.open, 1);
  t.now += 600000; // nobody played for ten minutes
  t.g.tick(t.now);
  assert.equal(t.day.open, 2);
  assert.equal(t.g.deadline - t.now, TRADE.gateMs);
});
await check('a brick that is still missing costs €200, a spare brick is worth nothing', () => {
  const t = trade();
  const before = t.plants.map((p) => ({ p, pos: t.day.pos(t.seat(p), 0), promise: t.seat(p).ledger.promise }));
  t.next();
  for (const { p, pos, promise } of before) assert.equal(t.seat(p).ledger.promise, promise - Math.max(0, -pos) * TRADE.fee);
  assert.match(t.say(t.plants[0], offer(0, 'sell', 40)), /closed/);
});
await check('money and bricks add up over a whole day with robots: what one player pays another one gets, apart from the shop, the fuel, the emergency power and the fines', () => {
  for (const seed of range(8)) {
    const t = new Table({ homes: 0, producers: 0, guardians: 0, seed, settings: { auto: true, cpuHousehold: 6 + seed, cpuProducer: 3 + (seed % 4) } }).start('trade').to('TRADE');
    t.until(() => t.day.done);
    const { L } = t.g;
    const d = t.day;
    const shop = d.deals.filter((x) => x.sellerId === SHOP.id);
    const inTrade = total([...L.hh, ...L.prod].map((a) => a.ledger.trade)) - total(d.bookEur);
    assert.equal(inTrade + shop.length * TRADE.shop, 0, 'only the shop takes money out of the game');
    for (const s of S4) {
      const bought = total([...d.pr.values(), ...d.hm.values()].map((x) => x.bought[s])) + d.booked[s];
      const sold = total([...d.pr.values(), ...d.hm.values()].map((x) => x.sold[s])) + shop.filter((x) => x.slot === s).length;
      assert.equal(bought, sold);
    }
    for (const a of L.prod) {
      const p = d.pr.get(a.id);
      assert.equal(a.ledger.da, d.promise * 4 * NORMAL_PRICE);
      for (const s of S4) assert.equal(p.final[s] + p.bought[s] - p.sold[s] + p.gas[s], p.spare[s] - p.missing[s]);
    }
    for (const a of L.hh) assert.equal(a.ledger.battery, (d.battery(a)[3] - 1) * BATTERY_VALUE);
  }
});
await check('robots repair their promises: hardly any brick is missing at the gate, and trading is cheaper than repairing alone', () => {
  let missing = 0;
  let bricks = 0;
  let cheaper = 0;
  let n = 0;
  for (const seed of range(8)) {
    const t = new Table({ homes: 0, producers: 0, guardians: 0, seed, settings: { auto: true, cpuHousehold: 12, cpuProducer: 6 } }).start('trade').to('TRADE');
    const start = t.now;
    t.until(() => t.day.done);
    assert.ok(t.now - start > 150000 && t.now - start < 240000, 'about three minutes');
    for (const a of t.g.L.prod) {
      const p = t.day.pr.get(a.id);
      missing += total(p.missing);
      bricks += -total(p.final.filter((x) => x < 0));
      n++;
      if (a.ledger.da - total(Object.values(a.ledger)) < aloneCost(p.final, t.g.L.scale.plant)) cheaper++;
    }
  }
  assert.ok(missing / bricks < 0.02, `${missing} of ${bricks} bricks missing`);
  assert.ok(cheaper / n > 0.85, `${cheaper} of ${n} producers were cheaper than alone`);
});

console.log('The Fix-It Shop: the sealed envelopes');
await check('four envelopes with 0, 1, 2 and 3 broken bricks, and the chance that one more brick is needed follows from the ones that are left', () => {
  const t = trade({ seed: 4 });
  const d = t.day;
  assert.deepEqual(d.outage.slice().sort(), [0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((n) => d.chance(n)), [0.75, 0.5, 0.25, 0]);
  const first = d.outage[0];
  t.next();
  const left = [0, 1, 2, 3].filter((x) => x !== first);
  assert.deepEqual(t.pub().day.envelopes, left);
  assert.equal(d.chance(0), left.filter((x) => x > 0).length / 3);
  assert.equal(t.pub().day.seen[1], null, 'the others are still secret');
});
await check('one closed envelope left: the Guardian knows what is in it, and the phone says so', () => {
  for (const seed of range(6)) {
    const t = trade({ seed });
    const phone = new Phone();
    const text = () => phone.show(t.pub(), t.me(t.guards[0])).replace(/<[^>]+>/g, '');
    while (t.day.open < 3) {
      assert.match(text(), /Nobody knows which is which/);
      t.next();
    }
    const [, n] = /Only one envelope is still closed. So you know what is in it: (no brick|\d) ?\w* will fail in the Evening/.exec(text());
    t.next();
    assert.equal(n === 'no brick' ? 0 : Number(n), t.day.view(t.now).seen[3].lost);
  }
});
await check('emergency bricks in advance cost the price on the board; what was not booked costs €200', () => {
  const t = trade({ seed: 6 });
  const { long } = split(t, 0);
  t.say(long[0], offer(0, 'sell', 40));
  assert.equal(t.say(t.guards[0], take(0, 'buy', 40)), null);
  assert.equal(t.day.booked[0], 1);
  t.next();
  const need = Math.max(0, t.day.outage[0] - 1);
  assert.equal(t.seat(t.guards[0]).ledger.reserve, -40 - need * TRADE.emergency);
});
await check('three emergency bricks per part of the day at most, and a Guardian only buys', () => {
  const t = trade({ homes: 4, producers: 6, seed: 3 });
  assert.equal(range(5).map(() => t.say(t.guards[0], offer(0, 'buy', 20))).filter((x) => x === null).length, TRADE.reserveMax);
  assert.match(t.say(t.guards[0], offer(0, 'sell', 20)), /only buy/);
});
await check('several Guardians share the envelopes, and one purse', () => {
  const t = trade({ guardians: 2, seed: 4 });
  assert.match(t.say(t.guards[1], offer(0, 'buy', 40)), /looks after/);
  t.to('RESULTS');
  const r = t.g.L.results;
  assert.equal(r[t.guards[0].id].points, r[t.guards[1].id].points);
});
await check('thinking pays: a Guardian who compares the price with the chance spends less than one who buys everything or nothing', () => {
  const spend = (want) => total(range(24).map((seed) => {
    const t = trade({ homes: 6, producers: 3, seed, settings: { auto: true } });
    const d = t.day;
    const g = t.guards[0];
    while (!d.done) {
      const s = d.open;
      const b = d.best(s, 'buy', g.id);
      if (d.booked[s] < 3 && b.price <= want(d, s) && !d.whyNot(t.seat(g), s, 'buy', false)) t.say(g, take(s, 'buy', b.price));
      t.wait(600);
    }
    return -t.seat(g).ledger.reserve / 24;
  }));
  const thinking = spend((d, s) => d.chance(d.booked[s]) * TRADE.emergency - 1);
  const everything = spend(() => TRADE.shop);
  const nothing = spend(() => 0);
  assert.ok(thinking < everything - 50 && thinking < nothing - 50, `thinking €${Math.round(thinking)}, everything €${Math.round(everything)}, nothing €${Math.round(nothing)}`);
});
