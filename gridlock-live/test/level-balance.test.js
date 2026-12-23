// "The Broken Promise": live balance. The most important question here: does every producer have a real choice, and does the bill
// show exactly what was paid for, and why? (In the old version a producer always got a fine, whatever it did.)
import { check, assert, S4, total, range, Table } from './kit.js';
import { BALANCE, EMERGENCY_PRICE, NORMAL_PRICE, scaleOf } from '../server/rules.js';
import { dealTags, overpaid, unitOf } from '../server/balance.js';
import { results } from '../server/results.js';
import { makeRng } from '../server/random.js';
import { Phone, BigScreen } from './screens.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const live = (size = {}) => new Table({ homes: 8, producers: 4, guardians: 1, settings: { auto: true }, ...size }).start('balance').to('LIVE');
/** Everybody who only watches step 1 bets on the help price. Then step 1 is over as soon as all producers have chosen. */
const betAll = (t, price = 0) => {
  for (const p of [...t.homes, ...t.guards]) if (t.day.canBet(t.seat(p))) assert.equal(t.say(p, act('bet', { price })), null);
};
/** The first part of the day is over: from now on everybody who watches can bet. */
const second = (t) => {
  while (t.day.slot === 0) t.next();
  return t;
};
/** Play the whole day (or up to part `to`): choose(producer seat, day, table) = bricks (null = do not choose), and the homes help when their price tag is reached. */
function playDay(t, { choose = () => 0, help = (price, tag) => price >= tag, price = true, to = null } = {}) {
  const d = t.day;
  while (!d.done && d.slot !== to) {
    if (d.dir && d.stage === 'own') {
      if (!d.bets.size) betAll(t);
      for (const p of t.plants) {
        const n = choose(t.seat(p), d, t);
        if (n !== null && d.stage === 'own') assert.equal(t.say(p, act('choose', { n })), null);
      }
    }
    if (d.stage === 'help') {
      for (const p of t.homes) if (d.stage === 'help' && !d.helps.some((h) => h.id === p.id) && help(d.price, d.tagOf(t.seat(p)))) assert.equal(t.say(p, act('help')), null);
      if (price && d.stage === 'help' && t.now - d.priceAt >= BALANCE.raiseMs + 1500 && !d.atLimit) t.say(t.guards[0], act('price'));
    }
    t.wait(300);
  }
  return d;
}

console.log('The Broken Promise: the day');
await check('three hours with too little and one with too much; every producer gets the same four surprises', () => {
  for (const [homes, producers] of [[4, 2], [8, 4], [18, 9], [12, 3], [10, 10]]) for (const seed of [1, 2, 3]) {
    const t = live({ homes, producers, seed });
    const list = [...t.day.pr.values()].map((p) => p.delta.slice().sort((a, b) => a - b).join());
    assert.equal(new Set(list).size, 1, 'nobody is luckier than somebody else');
    const net = S4.map((s) => total([...t.day.pr.values()].map((p) => p.delta[s])));
    assert.equal(net.filter((x) => x < 0).length, 3, String(net));
    assert.equal(net.filter((x) => x > 0).length, 1, String(net));
  }
});
await check('the price tags of the homes: everybody gets an easy, a normal, a hard and a very hard hour', () => {
  for (const homes of [4, 8, 17, 30]) {
    const tags = dealTags(homes, makeRng(homes));
    for (const x of tags) assert.deepEqual(x.slice().sort(), [0, 1, 2, 3]);
    if (homes % 4 === 0) for (const s of S4) for (const k of S4) assert.equal(tags.filter((x) => x[s] === k).length, homes / 4);
  }
});

console.log('The Broken Promise: the choice of the producers');
await check('choices stay secret until everybody has chosen, and can be changed until then', () => {
  const t = live();
  assert.equal(t.say(t.plants[0], act('choose', { n: 2 })), null);
  assert.equal(t.say(t.plants[0], act('choose', { n: 1 })), null);
  const seen = t.pub().day.producers.find((p) => p.id === t.plants[0].id);
  assert.equal(seen.chosen, true);
  assert.equal(seen.n, null, 'the others see that it chose, but not what');
  assert.equal(t.pub().day.started, null);
  betAll(t);
  t.plants.slice(1).forEach((p) => t.say(p, act('choose', { n: 0 })));
  assert.equal(t.day.stage, 'help');
  assert.equal(t.pub().day.producers.find((p) => p.id === t.plants[0].id).n, 1);
  assert.match(t.say(t.plants[0], act('choose', { n: 2 })), /Too late/);
});
await check('no more than the plant can do, and no choice counts as "wait"', () => {
  const t = live();
  const { max } = t.pub().day;
  t.say(t.plants[0], act('choose', { n: 99 }));
  assert.equal(t.me(t.plants[0]).day.n, max);
  t.say(t.plants[0], act('choose', { n: -5 }));
  assert.equal(t.me(t.plants[0]).day.n, 0);
  t.wait(BALANCE.ownMs + 300);
  assert.equal(t.day.stage, 'help');
  assert.equal(t.me(t.plants[1]).day.n, null);
});
await check('THE OLD COMPLAINT: whatever a producer does it gets a fine. Now the choice decides, and the best choice depends on what the others do', () => {
  // what will the price be when `share` of the others start their gas (or switch off)? Own power when that price is higher than its own cost
  const thinks = (share) => (d) => {
    const rest = Math.round(d.need - share * (d.producers.length - 1) * d.max);
    const price = rest > 0 ? d.fairPrice(rest) : d.prices[0];
    return price === null || price > unitOf(d.dir) ? d.max : 0;
  };
  const own = (d) => d.max;
  const wait = () => 0;
  /** Average points of the first producer when it plays `mine` and all others play `others`. */
  const points = (mine, others) => total(range(14).map((seed) => {
    const t = live({ seed });
    const rng = makeRng(seed * 31 + 7);
    playDay(t, { choose: (a, d) => (a.id === t.plants[0].id ? mine(d) : others(d, rng)) });
    return t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS').g.L.results[t.plants[0].id].points / 14;
  }));
  const half = (d, rng) => range(d.max).filter(() => rng() < 0.5).length;
  const table = { 'all others wait': [points(own, wait), points(wait, wait)], 'all others start': [points(own, own), points(wait, own)], 'half of them': [points(own, half), points(wait, half), points(thinks(0.5), half)] };
  const text = JSON.stringify(table);
  assert.ok(table['all others wait'][0] > table['all others wait'][1] + 30, `when everybody waits your own power is best: ${text}`);
  assert.ok(table['all others start'][1] > table['all others start'][0] + 20, `when everybody starts it is better to wait: ${text}`);
  const [o, w, clever] = table['half of them'];
  assert.ok(clever >= 80 && clever > o + 10 && clever > w + 5, `and who thinks about the others is better than who always does the same: ${text}`);
});
await check('bad weather costs money but no points: the best choice gives 100 points, also in the worst hour', () => {
  for (const seed of range(6)) {
    const t = live({ seed });
    const d = playDay(t, { choose: () => 0 });
    for (const p of d.producers) for (const b of d.pr.get(p.id).bills) b.total = b.best; // as if everybody had known the future
    const r = results('balance', t.g.L);
    assert.deepEqual(t.plants.map((p) => r[p.id].points), [100, 100, 100, 100]);
  }
});
await check('the bill explains itself: own gas + settlement = total, and it shows the result of every other choice', () => {
  for (const seed of range(10)) {
    const t = live({ seed });
    const d = playDay(t, { choose: (a, x) => (a.idx + x.slot + seed) % (x.max + 1) });
    for (const p of d.producers) for (const [s, b] of d.pr.get(p.id).bills.entries()) {
      const day = d.days[s];
      assert.equal(b.total, b.own + b.settle);
      assert.equal(b.own, -b.n * unitOf(day.dir) || 0);
      assert.equal(b.pos, b.delta - day.dir * b.n);
      assert.equal(b.options[b.n], b.total, 'my own choice is in the list, with the same amount');
      assert.equal(b.prices[b.n], b.each, 'and with the same price');
      assert.equal(b.best, Math.max(...b.options));
      if (b.pos * day.dir > 0) assert.ok(b.settle < 0 && b.settle === -Math.abs(b.pos) * day.pay, 'still wrong: pay');
      else if (b.pos) assert.ok(b.settle > 0 && b.settle === Math.abs(b.pos) * day.price, 'this helps the country: receive');
      else assert.equal(b.settle, 0, 'promise kept: nothing to pay');
    }
  }
});
await check('"What if?" is true: the same day again, with only that one choice different, gives exactly the amount on the bill', () => {
  const awake = (price, tag) => price >= tag;
  const half = (price, tag) => price >= tag && tag % 40 === 0; // half of the homes never look at the phone
  let checked = 0;
  let cheaper = 0;
  for (const [homes, producers] of [[4, 2], [7, 3], [8, 4], [18, 9]]) for (const seed of range(5)) for (const help of [awake, half]) {
    const size = { homes, producers, seed };
    const usual = (a, d) => (a.idx * 5 + d.slot * 3 + seed) % (d.max + 1);
    const { days, max } = playDay(live(size), { choose: usual, help });
    for (const s of S4) for (const [k, b] of days[s].producers.entries()) {
      if (!days[s].dir || (homes > 8 && k > 1)) continue;
      for (const i of range(max + 1)) {
        // Homes that sleep are the one thing that nobody can know: would they wake up when one brick more is needed?
        if (i === b.n || (help === half && i < b.n && !days[s].emergency && !days[s].dark)) continue;
        const again = playDay(live(size), { choose: (a, d) => (d.producers.indexOf(a) === k && d.slot === s ? i : usual(a, d)), help }).days[s].producers[k];
        assert.equal(b.options[i], again.total, `${homes}+${producers}, seed ${seed}, part ${s}, ${b.n} -> ${i}`);
        assert.equal(b.prices[i], again.each);
        checked++;
        if (i > b.n && b.prices[i] < b.each) cheaper++;
      }
    }
  }
  assert.ok(checked > 400 && cheaper > checked / 10, `one brick more often makes the price lower too: ${cheaper} of ${checked}`);
});

console.log('The Broken Promise: the money');
await check('nobody earns money from nothing: who broke the promise pays exactly what the helpers, the lucky producers and the emergency power receive', () => {
  for (const seed of range(30)) {
    const t = live({ seed, homes: 4 + (seed % 9), producers: 2 + (seed % 5) });
    const d = playDay(t, { choose: (a, x) => (seed % 3 === 0 ? 0 : (a.idx * 7 + x.slot * 3 + seed) % (x.max + 1)), help: seed % 4 === 1 ? () => false : undefined });
    for (const b of d.days) {
      if (!b.dir) continue;
      const pay = -total(b.producers.filter((p) => p.pos * b.dir > 0).map((p) => p.settle));
      const get = total(b.producers.filter((p) => p.pos * b.dir < 0).map((p) => p.settle));
      const forced = (b.emergency + b.dark) * EMERGENCY_PRICE;
      const wrong = total(b.producers.map((p) => Math.max(0, p.pos * b.dir)));
      if (b.started <= b.need) assert.ok(Math.abs(pay - get - b.helps.length * b.price - forced) <= wrong / 2 + 1, `paid ${pay}, received ${get} + ${b.helps.length} × ${b.price} + ${forced}`);
    }
  }
});
await check('every helper gets the price of the last helper, so joining early costs nothing', () => {
  const t = live({ seed: 4 });
  const d = playDay(t);
  for (const b of d.days.filter((x) => x.helps.length)) {
    assert.equal(b.price, b.helps[b.helps.length - 1].price);
    for (const h of b.helps) {
      const mine = d.hm.get(h.id).bills[b.slot];
      assert.equal(mine.price, b.price);
      assert.equal(mine.total, b.price - mine.tag);
    }
  }
});
await check('everybody waits: help gets expensive. Everybody repairs: help is cheap or not needed', () => {
  const pay = (n) => { let sum = 0; for (const seed of range(6)) { const d = playDay(live({ seed }), { choose: (a, x) => (n ? x.max : 0) }); sum += total(d.days.map((b) => b.pay)); } return sum / 24; };
  const wait = pay(0);
  const repair = pay(1);
  assert.ok(wait > 90, `everybody waits: €${wait} per brick`);
  assert.ok(repair < 70, `everybody repairs: €${repair} per brick`);
});
await check('yesterday’s sale and the bills are all the money of a producer', () => {
  const t = live({ seed: 9 });
  const d = playDay(t, { choose: () => 1 });
  for (const p of t.plants) {
    const a = t.seat(p);
    assert.equal(a.ledger.da, d.promise * 4 * NORMAL_PRICE);
    assert.equal(total(Object.values(a.ledger)), a.ledger.da + total(d.pr.get(a.id).bills.map((b) => b.total)));
  }
});

console.log('The Broken Promise: the bets');
await check('homes, and Guardians who are not on duty, can bet on the help price. It stays a secret, and they can change it until the choices are shown', () => {
  const t = live({ guardians: 2, seed: 3 });
  const [home, other] = t.homes;
  assert.equal(t.me(home).day.bet.can, false, 'not in the first part of the day: there everybody first sees how it works');
  assert.match(t.say(home, act('bet', { price: 0 })), /next part of the day/);
  second(t);
  const { prices } = t.day;
  assert.deepEqual(t.me(home).day.bet, { can: true, bet: null, won: null, wins: 0 });
  assert.match(t.say(t.plants[0], act('bet', { price: 0 })), /work to do/);
  assert.match(t.say(t.guards[1], act('bet', { price: 0 })), /work to do/, 'the Guardian on duty moves the price itself');
  assert.equal(t.say(t.guards[0], act('bet', { price: 0 })), null);
  for (const x of [1, -60, 1000, 'a', null, undefined, NaN].filter((y) => Number(y) !== 0)) assert.match(t.say(home, act('bet', { price: x })), /one of the prices/);
  assert.equal(t.say(home, act('bet', { price: prices[1] })), null);
  assert.equal(t.say(home, act('bet', { price: prices[2] })), null);
  assert.equal(t.me(home).day.bet.bet, prices[2]);
  assert.equal(t.me(other).day.bet.bet, null);
  assert.equal(t.pub().day.bets, 2, 'the big screen knows how many, and nothing else');
  t.wait(BALANCE.ownMs + 300);
  assert.equal(t.day.stage, 'help');
  assert.match(t.say(home, act('bet', { price: 0 })), /Too late/);
});
await check('quick producers wait ten seconds for the bets, not longer; and for nobody when all bets are in', () => {
  const first = live({ seed: 3 });
  first.plants.forEach((p) => first.say(p, act('choose', { n: 0 })));
  assert.equal(first.wait(300).day.stage, 'help', 'in the first part of the day there are no bets to wait for');
  const t = second(live({ seed: 3 }));
  t.plants.forEach((p) => t.say(p, act('choose', { n: 0 })));
  t.wait(BALANCE.betMs - 1000);
  assert.equal(t.day.stage, 'own');
  t.wait(1500);
  assert.equal(t.day.stage, 'help');
  const q = second(live({ seed: 3 }));
  q.plants.forEach((p) => q.say(p, act('choose', { n: 0 })));
  betAll(q);
  assert.equal(q.day.stage, 'help');
});
await check('a good bet brings €25 in the bank and no points; a wrong one costs nothing', () => {
  let good = 0;
  for (const seed of range(6)) {
    const t = live({ seed });
    const d = t.day;
    const guess = new Map();
    const wins = new Map(t.homes.map((p) => [p.id, 0]));
    while (!d.done) {
      if (d.dir && d.stage === 'own' && !d.bets.size) {
        const options = [0, ...d.prices];
        if (d.slot) t.homes.forEach((p, i) => { guess.set(p.id, options[(i + d.slot) % options.length]); t.say(p, act('bet', { price: guess.get(p.id) })); });
        t.plants.forEach((p, i) => t.say(p, act('choose', { n: (i + seed) % 2 ? d.max : 0 })));
      }
      const before = d.days.length;
      if (d.stage === 'help') t.homes.forEach((p) => { if (d.stage === 'help' && d.price >= d.tagOf(t.seat(p))) t.say(p, act('help')); });
      t.wait(300);
      if (d.days.length > before && d.days.at(-1).dir) {
        const b = d.days.at(-1);
        const end = b.left ? b.price : 0;
        for (const p of t.homes) if (guess.get(p.id) === end) wins.set(p.id, wins.get(p.id) + 1);
        assert.equal(b.end, end);
        assert.equal(b.winners, t.homes.filter((p) => guess.get(p.id) === end).length);
      }
    }
    t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS');
    for (const p of t.homes) {
      const line = t.g.L.results[p.id].bank.lines.find((l) => l.k === 'bet');
      assert.equal(line ? line.eur : 0, wins.get(p.id) * BALANCE.bet);
      good += wins.get(p.id);
    }
  }
  assert.ok(good > 10, `${good} good bets in six games`);
});

console.log('The Broken Promise: the Guardian');
await check('the price goes up step by step, never faster than two seconds, and stops at the end of the ladder', () => {
  const t = live({ homes: 4, producers: 2, seed: 3 });
  betAll(t);
  t.plants.forEach((p) => t.say(p, act('choose', { n: 0 })));
  const g = t.guards[0];
  assert.equal(t.day.stage, 'help');
  assert.match(t.say(g, act('price')), /moment/);
  const seen = [t.day.price];
  while (t.day.stage === 'help' && !t.day.atLimit) {
    t.wait(BALANCE.raiseMs + 10);
    if (t.day.stage !== 'help') break;
    assert.equal(t.say(g, act('price')), null);
    seen.push(t.day.price);
  }
  assert.deepEqual(seen, t.day.prices.slice(0, seen.length));
  assert.match(t.say(t.homes[0], act('price')) || '', /cannot/);
});
await check('a Guardian who does nothing: the price moves by itself, much too slowly, and that costs points', () => {
  const t = live({ seed: 2 });
  const d = playDay(t, { choose: () => 0, price: false });
  assert.ok(d.slow > 0);
  t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS');
  assert.ok(t.g.L.results[t.guards[0].id].points <= 30);
});
await check('a calm Guardian who waits for the answers gets at least two stars, in every class size', () => {
  for (const [homes, producers] of [[4, 2], [8, 4], [12, 6], [18, 9]]) for (const seed of [1, 2, 3]) {
    const t = live({ homes, producers, seed });
    playDay(t, { choose: (a, d) => (a.idx + d.slot) % (d.max + 1) });
    t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS');
    const r = t.g.L.results[t.guards[0].id];
    assert.ok(r.points >= 60, `${homes} homes, ${producers} producers, seed ${seed}: ${r.points} (${r.score})`);
  }
});
await check('nobody helps: first the emergency power, and when that is gone the lights go out', () => {
  const t = live({ seed: 5, homes: 4, producers: 4 });
  const d = playDay(t, { choose: () => 0, help: () => false });
  assert.ok(d.blackouts >= 1);
  assert.equal(total(d.days.filter((b) => b.dir < 0).map((b) => b.emergency)), d.emergencyMax);
  t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase)).to('RESULTS');
  const dark = t.g.L.results[t.homes[0].id].bank.lines.find((l) => l.k === 'dark');
  assert.equal(dark.eur, -100 * d.blackouts, 'a blackout costs everybody €100');
});
/** The Evening of a small class with no emergency power left: exactly `left` bricks for the four homes. Homes with the price tags in `help` give one. */
const evening = ({ left, help = [] }) => {
  const t = live({ homes: 4, producers: 2 });
  const d = playDay(t, { choose: (a, x) => x.max, to: 3 });
  d.emergencyLeft = 0;
  betAll(t);
  let own = d.need - left;
  for (const p of t.plants) { const n = Math.min(own, d.max); own -= n; t.say(p, act('choose', { n })); }
  assert.deepEqual([d.dir, d.stage, d.left], [-1, 'help', left]);
  const tagged = (tag) => t.homes.find((p) => d.tagOf(t.seat(p)) === tag);
  const during = Object.fromEntries(d.prices.map((tag) => [tag, new Phone().show(t.pub(), t.me(tagged(tag)))]));
  for (const tag of help) assert.equal(t.say(tagged(tag), act('help')), null);
  t.until(() => d.stage === 'bill');
  return { t, d, tagged, during, phone: (tag) => new Phone().show(t.pub(), t.me(tagged(tag))), result: (tag) => results('balance', t.g.L)[tagged(tag).id] };
};
await check('no emergency power left: the phone says it before one brick decides about the lights, and nobody reads "good that you waited" in the dark', () => {
  const x = evening({ left: 2, help: [60] });
  assert.equal(x.d.bill.dark, 1);
  assert.match(x.during[80], /Below your price tag.*no emergency power any more.*the lights go out.*costs everybody €100/s);
  assert.doesNotMatch(x.during[60], /emergency power any more/, 'who can earn something reads only that');
  const html = x.phone(80);
  assert.match(html, /You waited, and the lights went out/);
  assert.match(html, /1 brick more, and they would have stayed on. Your brick would have cost you €20. The dark costs you <b>€100/);
  assert.doesNotMatch(html, /Good that you waited/);
  assert.match(x.phone(60), /You helped, but 1 brick more was needed: the lights went out/);
  const bill = new Phone().show(x.t.pub(), x.t.me(x.t.plants[0]));
  if (/Still missing/.test(bill)) assert.match(bill, /1 brick never came/);
  const { note, value } = x.result(80).rows.at(-1);
  assert.match(note, /the lights went out: a brick was missing/);
  assert.equal(value, '✗');
  assert.match(x.result(80).tip, /help, also below your price tag: that would have cost you €20, and the dark cost you €100/);
});
await check('who gives the last brick keeps the lights on: that is always right, also below the own price tag', () => {
  const x = evening({ left: 2, help: [60, 100] });
  assert.equal(x.d.bill.dark, 0);
  assert.match(x.phone(100), /Without your brick the lights would have gone out/);
  const [hero, other] = [x.result(100), x.result(120)];
  assert.equal(hero.points, 100, hero.how);
  assert.match(hero.how, /Then helping is always right/);
  assert.match(hero.rows.at(-1).note, /without your brick the lights would have gone out/);
  assert.equal(other.rows.at(-1).value, '✓', 'and who waited did nothing wrong, because the lights stayed on');
});
await check('after the dark every screen tells the same story: how many bricks never came, and what was emergency power', async () => {
  const x = evening({ left: 3, help: [60] });
  const { t, d } = x;
  assert.deepEqual([d.bill.dark, d.bill.emergency], [2, 0]);
  const b = await BigScreen.open();
  assert.match(b.show(t.pub()).stage, /2 bricks still missing: too few homes helped, and the emergency power was used up/);
  for (const x of d.days.slice(0, 3).filter((y) => y.left)) assert.match(b.html.stage, new RegExp(`waited: €${x.pay}`), 'and in the row with the parts of the day: what waiting cost, not what a helper got');
  const guard = results('balance', t.g.L)[t.guards[0].id];
  const used = total(d.days.map((b) => b.emergency));
  assert.ok(guard.rows.some((r) => /^Emergency power/.test(r.text) && r.value === `${used} ${used === 1 ? 'brick' : 'bricks'}`), JSON.stringify(guard.rows));
  assert.ok(guard.rows.some((r) => /Never came/.test(r.text) && r.value === '2 bricks'));
});
await check('too expensive is measured per brick against the cheapest possible help', () => {
  const b = (price, helps, more = {}) => ({ dir: -1, left: 4, price, fair: 80, helps: range(helps), emergency: 0, dark: 0, ...more });
  assert.equal(overpaid([b(80, 4)], 8), 0);
  assert.equal(overpaid([b(100, 4)], 8), 20);
  assert.equal(overpaid([b(80, 2, { emergency: 2 })], 8), 60);
  assert.equal(overpaid([{ ...b(80, 0), left: 0 }], 8), null);
});
await check('several Guardians: one part of the day each', () => {
  const t = live({ guardians: 2, seed: 6 });
  betAll(t);
  t.plants.forEach((p) => t.say(p, act('choose', { n: 0 })));
  t.wait(2500);
  assert.match(t.say(t.guards[1], act('price')), /on duty/);
  assert.equal(t.say(t.guards[0], act('price')), null);
});

console.log('The Broken Promise: the first round and the clock');
await check('when the host leads, the first round has no clock: it waits for the big button', () => {
  const t = new Table({ homes: 4, producers: 2 }).start('balance').to('LIVE');
  assert.equal(t.pub().deadline, null);
  t.wait(100000);
  assert.equal(t.day.slot, 0);
  t.next();
  assert.notEqual(t.day.stage, 'own');
  while (t.day.slot === 0) t.next();
  assert.ok(t.pub().deadline > t.now, 'after that the clock runs');
});
await check('and it has no hidden clock either: the price stands still, and no emergency power is bought while the host explains', () => {
  const t = new Table({ homes: 6, producers: 3 }).start('balance').to('LIVE');
  t.plants.slice(1).forEach((p) => assert.equal(t.say(p, act('choose', { n: 0 })), null));
  t.wait(120000);
  assert.equal(t.day.stage, 'own', 'one producer still thinks, and nobody hurries anybody');
  assert.equal(t.say(t.plants[0], act('choose', { n: 0 })), null);
  t.wait(300);
  assert.equal(t.day.stage, 'help', 'all have chosen');
  const { price, gap } = t.pub().day;
  assert.ok(gap > 0);
  t.wait(120000);
  assert.deepEqual([t.day.stage, t.pub().day.price, t.day.slow], ['help', price, 0], 'only the Guardian moves the price');
  for (let i = 0; i < 100 && !t.day.atLimit; i++) {
    t.say(t.guards[0], act('price'));
    t.wait(300);
  }
  t.wait(120000);
  assert.deepEqual([t.day.atLimit, t.day.stage], [true, 'help'], 'also at the end of the ladder');
  t.next();
  assert.equal(t.day.stage, 'bill');
});
await check('with only robots the day is over in about three minutes, and the lights stay on', () => {
  for (const seed of range(6)) {
    const t = new Table({ homes: 0, producers: 0, guardians: 0, seed, settings: { auto: true, cpuHousehold: 12, cpuProducer: 6 } }).start('balance').to('LIVE');
    const start = t.now;
    t.until(() => ['HUNT', 'RESULTS'].includes(t.g.phase), 600000);
    const sec = (t.now - start) / 1000;
    assert.ok(sec > 60 && sec < 210, `${sec} seconds`);
    assert.equal(t.day.blackouts, 0);
  }
});
await check('about the same share of the homes is needed in every class size', () => {
  const share = [[4, 2], [8, 4], [18, 9], [20, 5], [8, 8]].map(([homes, producers]) => {
    const { live: sizes } = scaleOf(homes, producers);
    return (producers * -total(sizes)) / homes / 4;
  });
  assert.ok(share.every((x) => x > 0.3 && x < 1.6), share.map((x) => x.toFixed(2)).join());
});
