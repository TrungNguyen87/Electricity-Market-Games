// The daily auction and the home of The Sunny Bargain (server/market.js): pure functions, no game around them.
import { check, assert, S4, total, range } from './kit.js';
import { householdPlan, normBat, fitBattery, fleetFor, inTurns, clearSlot, priceFor, dealSurprises } from '../server/market.js';
import { COST, NAIVE, SMART, CROWD, SOC_CAP, FUSE_MAX, scaleOf } from '../server/rules.js';
import { makeRng } from '../server/random.js';

console.log('market: the home');
await check('the three known days have the loads that the rules promise', () => {
  assert.deepEqual(householdPlan(NAIVE).grid, [2, 1, 1, 3]);
  assert.deepEqual(householdPlan(SMART).grid, [2, 2, 2, 1]);
  assert.deepEqual(householdPlan(CROWD).grid, [1, 2, 3, 1]);
});
await check('every possible day: the fuse, the battery and the energy always add up', () => {
  let safe = 0;
  for (const a of S4) for (const b of S4) for (const laundry of S4) for (let i = 0; i < 625; i++) {
    const bat = [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25) % 5, Math.floor(i / 125)].map((x) => x - 2);
    const p = householdPlan({ ev: [a, b], laundry, bat });
    assert.ok(p.grid.every((x) => x >= 0 && x <= FUSE_MAX), JSON.stringify({ a, b, laundry, bat, p }));
    assert.ok(p.soc.every((x) => x >= 0 && x <= SOC_CAP));
    assert.equal(p.socEnd, SOC_CAP + total(p.bat), 'what goes in and out of the battery is what is left');
    if (p.shed.some(Boolean) || p.blocked.some(Boolean)) continue;
    safe++;
    assert.deepEqual(p.bat, bat, 'a safe plan is done exactly as it was asked');
    assert.equal(total(p.grid), 7 + total(bat), 'four bricks for the house, two for the car and one for the laundry');
  }
  assert.ok(safe > 1000, String(safe));
});
await check('the battery starts full, cannot give more than it holds, and never sends power back to the street', () => {
  assert.deepEqual(householdPlan({ ...NAIVE, bat: [0, 0, 0, -2] }).grid, [2, 1, 1, 1]);
  assert.deepEqual(householdPlan({ ...NAIVE, bat: [1, 0, 0, 0] }).blocked, [true, false, false, false], 'already full');
  assert.deepEqual(householdPlan({ ...NAIVE, bat: [-2, 0, 0, -1] }).blocked, [false, false, false, true], 'empty');
  assert.deepEqual(householdPlan({ ...NAIVE, bat: [0, -2, 0, 0] }).blocked, [false, true, false, false], 'the house only uses one brick in the morning');
});
await check('more than three bricks at once trips the fuse', () => {
  const p = householdPlan({ ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] });
  assert.deepEqual(p.shed, [false, false, true, false]);
  assert.equal(p.attempt[2], 4);
});
await check('nonsense for a battery plan becomes "do nothing"', () => {
  for (const x of [null, undefined, '1111', {}, [1, 1, 1], [1, 1, 1, 1, 1], ['1', '-1', {}, [2]], [NaN, Infinity, -Infinity, null], new Array(4)]) assert.deepEqual(normBat(x), [0, 0, 0, 0], String(x));
  assert.deepEqual(normBat([9, -9, 1.9, -0.5]), [2, -2, 1, 0]);
});

await check('fitBattery: always possible, never more than the wish, the last wish in full, and nothing better exists (all 625 wishes in every home)', () => {
  const can = (sched) => { const p = householdPlan(sched); return !p.blocked.some(Boolean); };
  const all = [];
  for (let i = 0; i < 625; i++) all.push([0, 1, 2, 3].map((s) => (Math.floor(i / 5 ** s) % 5) - 2));
  const size = (b) => total(b.map(Math.abs));
  // a charge that trips the fuse counts as "not charged" in householdPlan, so only homes and wishes without overload are compared
  const calm = (sched) => S4.every((s) => 1 + sched.ev.filter((x) => x === s).length + (sched.laundry === s ? 1 : 0) + Math.max(0, sched.bat[s]) <= 3);
  for (const home of [NAIVE, { ev: [0, 1], laundry: 2 }, { ev: [2, 2], laundry: 0 }, { ev: [null, 1], laundry: null }]) {
    const possible = all.filter((bat) => can({ ...home, bat }));
    for (const bat of all) {
      if (!calm({ ...home, bat })) continue;
      for (const keep of [-1, 0, 1, 2, 3]) {
        const fit = fitBattery({ ...home, bat }, keep);
        const smaller = possible.filter((b) => b.every((x, s) => Math.abs(x) <= Math.abs(bat[s]) && x * bat[s] >= 0) && (keep < 0 || b[keep] === bat[keep]));
        if (!smaller.length) assert.equal(fit, null, `${bat} keep ${keep}`);
        else {
          assert.ok(smaller.some((b) => b.join() === fit.join()), `${bat} → ${fit}`);
          assert.equal(size(fit), Math.max(...smaller.map(size)), `${bat} → ${fit}: too much taken away`);
        }
      }
    }
  }
});

console.log('market: the auction');
const offers = [{ pid: 'a', tech: 'solar', units: 3 }, { pid: 'b', tech: 'wind', units: 2 }, { pid: 'a', tech: 'gas', units: 2 }, { pid: 'b', tech: 'gas', units: 2 }];
await check('from cheap to expensive, and the last brick sets one price for everybody', () => {
  const price = range(12).map((d) => clearSlot(d, offers).price);
  assert.deepEqual(price, [0, 0, 0, 0, 10, 10, 90, 90, 90, 90, 100, 100]);
  const r = clearSlot(7, offers);
  assert.deepEqual(r.stack, { solar: { acc: 3, off: 3 }, wind: { acc: 2, off: 2 }, gas: { acc: 2, off: 4 }, import: 0 });
  assert.deepEqual(r.acc, { a: { solar: 3, gas: 1 }, b: { wind: 2, gas: 1 } });
  assert.equal(clearSlot(11, offers).stack.import, 2, 'what nobody offers has to be imported');
});
await check('when nobody uses power the price is what the first brick would cost', () => {
  assert.equal(clearSlot(0, offers).price, 0);
  assert.equal(clearSlot(0, offers.slice(1)).price, COST.wind);
  assert.equal(clearSlot(0, offers.slice(2)).price, COST.gas);
  assert.equal(clearSlot(0, []).price, COST.import);
});
await check('random auctions: everything that is used was sold by somebody, nobody sells more than it offers, a higher demand is never cheaper', () => {
  const rng = makeRng(11);
  for (let i = 0; i < 400; i++) {
    const list = range(rng.int(1, 9)).map((k) => ({ pid: `p${k % 4}`, tech: rng.pick(['solar', 'wind', 'gas']), units: rng.int(0, 9) })).filter((o, k, all) => all.findIndex((x) => x.pid === o.pid && x.tech === o.tech) === k);
    let last = -1;
    for (let d = 0; d < 40; d += rng.int(1, 4)) {
      const r = clearSlot(d, list);
      const sold = total(Object.values(r.acc).flatMap((t) => Object.values(t)));
      assert.equal(sold + r.stack.import, d);
      for (const o of list) assert.ok(((r.acc[o.pid] || {})[o.tech] || 0) <= o.units);
      assert.ok(r.price >= last, 'price goes up with demand');
      last = r.price;
    }
  }
});
await check('more offered than needed: everybody sells in turns, so an equal share is always sold, also when others offer far too much', () => {
  assert.deepEqual(inTurns([{ key: 'sleeps', units: 6 }, { key: 'a', units: 1 }, { key: 'b', units: 1 }], 4), { sleeps: 2, a: 1, b: 1 });
  const rng = makeRng(5);
  for (let i = 0; i < 500; i++) {
    const items = range(rng.int(1, 8)).map((k) => ({ key: `k${k}`, units: rng.int(0, 12) }));
    const all = total(items.map((x) => x.units));
    const qty = rng.int(0, all + 3);
    const out = inTurns(items, qty);
    assert.equal(total(Object.values(out)), Math.min(qty, all));
    items.forEach((x, k) => {
      assert.ok(out[x.key] <= x.units);
      const share = Math.floor(qty / items.length) + (k < qty % items.length ? 1 : 0);
      assert.ok(out[x.key] >= Math.min(x.units, share), 'nobody is left with a part of an equal share');
      if (out[x.key] < x.units) assert.ok(Object.values(out).every((n) => n <= out[x.key] + 1), 'who has bricks left sold as many as everybody else, or one less');
    });
  }
});

console.log('market: the weather');
await check('every town size: just enough cheap bricks for everybody, but never enough for all homes in the same part of the day', () => {
  for (let homes = 4; homes <= 40; homes++) for (const w of [0, 1]) {
    const f = fleetFor(homes, w);
    const cheap = S4.map((s) => f.solar[s] + f.wind[s]);
    const perHome = total(cheap) / homes; // a home with a full battery needs 5 bricks from the street
    assert.ok(perHome > 4.4 && perHome < 6.9, `${homes} homes, weather ${w}: ${perHome} cheap bricks per home`);
    assert.ok(cheap.every((x) => x < FUSE_MAX * homes), 'not everybody fits into one part of the day');
    assert.ok(cheap[3] < homes, 'the evening needs gas, or batteries');
    assert.ok(f.gas.every((x) => x >= FUSE_MAX * homes), 'and gas can always serve the old habit');
  }
});
await check('the cheap hours are in other places on the second day', () => {
  for (const homes of [4, 9, 18, 30]) {
    const best = [0, 1].map((w) => { const f = fleetFor(homes, w); return S4.map((s) => f.solar[s] + f.wind[s]); });
    assert.equal(best[0].indexOf(Math.max(...best[0])) !== best[1].indexOf(Math.max(...best[1])) || best[0][2] > best[1][2], true);
    assert.ok(best[1][0] >= best[0][0] && best[1][2] < best[0][2], 'a windy night, and hardly any sun');
  }
});
await check('the quick price is the price of the real auction when enough gas is offered', () => {
  for (const homes of [4, 11, 23]) for (const w of [0, 1]) {
    const f = fleetFor(homes, w);
    for (const s of S4) for (let d = 1; d <= 3 * homes; d++) {
      const r = clearSlot(d, [{ pid: 'x', tech: 'solar', units: f.solar[s] }, { pid: 'x', tech: 'wind', units: f.wind[s] }, { pid: 'x', tech: 'gas', units: f.gas[s] }]);
      assert.equal(priceFor(f, s, d), r.price);
    }
  }
});

console.log('market: dealing out the surprises');
await check('every producer gets the same four surprises, and every class size gets the same kind of day', () => {
  for (let producers = 2; producers <= 14; producers++) for (const homes of [4, 2 * producers, 5 * producers]) {
    const scale = scaleOf(homes, producers);
    for (const [sizes, target] of [[scale.live, [-0.86, -1.36, 1.29, -1.93]], [scale.trade, [1.1, -1.5, 1.5, -2.1]]]) {
      const rows = dealSurprises(producers, sizes, scale.k, target, makeRng(producers * 31 + homes));
      assert.equal(rows.length, producers);
      for (const r of rows) assert.deepEqual(r.slice().sort((a, b) => a - b), sizes.slice().sort((a, b) => a - b));
      const net = S4.map((s) => total(rows.map((r) => r[s])));
      assert.deepEqual(net.map(Math.sign), target.map(Math.sign), `${producers} producers, ${homes} homes: ${net}`);
    }
  }
});
await check('no chair is better than another one: over many days everybody misses the same number of bricks in every part of the day', () => {
  for (const [homes, producers] of [[3, 2], [8, 4], [18, 9]]) {
    const scale = scaleOf(homes, producers);
    const days = 400;
    const all = range(producers).map(() => [0, 0, 0, 0]);
    for (let seed = 1; seed <= days; seed++) dealSurprises(producers, scale.trade, scale.k, [1.1, -1.5, 1.5, -2.1], makeRng(seed)).forEach((r, i) => r.forEach((x, s) => { all[i][s] += x / days; }));
    for (const s of S4) {
      const list = all.map((r) => r[s]);
      const spread = Math.max(...list) - Math.min(...list);
      assert.ok(spread < 0.2 * Math.max(...scale.trade.map(Math.abs)), `${producers} producers, part ${s}: ${list.map((x) => x.toFixed(2))}`);
    }
  }
});
await check('the same seed gives the same day', () => {
  const scale = scaleOf(12, 6);
  const deal = (seed) => JSON.stringify(dealSurprises(6, scale.live, scale.k, [-0.86, -1.36, 1.29, -1.93], makeRng(seed)));
  assert.equal(deal(3), deal(3));
  assert.ok(new Set(range(20).map(deal)).size > 10, 'and another seed another day');
});
