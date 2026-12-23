// "Rush Hour": a few places, a price that climbs, a peak that nobody can see coming, and bricks that you can use only once (server/race.js).
import { check, assert, total, range, Table, seatsOf } from './kit.js';
import { RACE, GRADES, MIN_PLAYERS } from '../server/rules.js';
import { RaceDay } from '../server/race.js';
import { makeRng } from '../server/random.js';
import { Phone, BigScreen, ControlScreen } from './screens.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const HELP = act('help');
const rush = (size = {}) => new Table({ homes: 5, producers: 2, guardians: 1, ...size }).start('race').to('RACE');
const players = (t) => [...t.homes, ...t.plants];
const purse = (t, p) => total(Object.values(t.seat(p).ledger));
/** The time to tap for this price is over, and the places are given. */
const hear = (t) => t.until(() => t.day.stage !== 'race' || !t.day.open);
/** Go on to the start of this race (0 to 6). `helpers(at)` = how many people jump in at once in the races before it. */
const toCall = (t, at, helpers = () => 0) => {
  while (t.day.at < at && !t.day.done) {
    if (t.day.stage === 'race') players(t).slice(0, helpers(t.day.at)).forEach((p) => t.say(p, HELP));
    t.next();
  }
  return t;
};
/** The rules without a room: everybody human. */
const day = ([homes, producers, guards], seed = 1) => {
  const sit = (role, n) => range(n).map((i) => ({ id: role + i, name: role + i, role, human: true, ledger: { help: 0, battery: 0 } }));
  return new RaceDay({ homes: sit('HOUSEHOLD', homes), producers: sit('PRODUCER', producers), guards: sit('GUARDIAN', guards), rng: makeRng(seed), now: 0 });
};
/** All seven calls, one after the other. `f(d)` runs at the start of every race. */
const all = (d, f) => {
  for (let n = 0; !d.done; n++) {
    assert.ok(n < 60);
    if (d.stage === 'race') f(d);
    d.next(n);
  }
  return d;
};
const SIZES = range(27).map((i) => seatsOf(MIN_PLAYERS + i)); // 4 to 30 people
/** What stands under the prices on the big screen. */
const underPrices = (d) => [...new Phone().GL.parts.rungs(d).matchAll(/<small class="[^"]*">([^<]*)</g)].map((x) => x[1]);

console.log('Rush Hour: the calls for help');
await check('one race in the morning, two in the afternoon, four in the evening: first simple, then more', () => {
  const { plan } = rush().pub().day;
  assert.deepEqual([0, 1, 2].map((r) => plan.filter((c) => c.round === r).map((c) => c.kind)), [['rush'], ['sun', 'sun'], ['rush', 'rush', 'wind', 'rush']]);
});
await check('the calls grow with the class: from 4 to 30 people about the same share of the bricks is needed', () => {
  for (const size of SIZES) {
    const n = size[0] + size[1];
    const d = day(size);
    for (const c of d.calls) {
      const share = RACE.rounds[c.round].calls[c.i].share;
      assert.ok(c.size >= 1 && Math.abs(c.size - share * n) <= 0.5 && c.width >= 1 && c.width <= Math.max(1, c.size), `${size}: ${c.size}`);
    }
    const used = (cold) => total(d.calls.filter((c) => c.kind === 'rush').map((c) => c.size * (c.round === 2 ? RACE.evening[cold] : 1)));
    assert.ok(used(0) < RACE.start * n * 0.95, `${size}: on a calm evening there are enough bricks`);
    assert.ok(used(1) > RACE.start * n * 1.15, `${size}: on a cold evening there are not, so somebody has to fill up in the afternoon`);
  }
});
await check('the forecast is never wrong about the borders, and nobody can see the real number before the race is over', () => {
  for (const size of [[4, 2, 1], [9, 4, 2], [18, 9, 3]]) for (const seed of range(25)) all(day(size, seed), (d) => {
    const f = d.forecast();
    assert.ok(f.lo <= f.mid && f.mid <= f.hi);
    assert.ok(d.need >= f.lo && d.need <= f.hi, `${d.need} is not between ${f.lo} and ${f.hi}`);
    const pub = d.view(0);
    assert.equal(pub.need, undefined);
    assert.equal(pub.result, null);
  });
});
await check('a calm or a cold evening: a secret until half of the evening is over, and then everybody knows it', () => {
  for (const seed of range(8)) {
    const t = toCall(rush({ seed }), 3, () => 3);
    const wide = t.pub().day.forecast;
    assert.equal(t.pub().day.news, null);
    toCall(t, 5, () => 7);
    if (t.day.results.at(-1).dark) continue;
    assert.equal(t.pub().day.news, t.day.cold ? 'cold' : 'calm');
    toCall(t, 6, () => 7);
    const now = t.pub().day.forecast;
    assert.ok(now.hi - now.lo < wide.hi - wide.lo, 'now the forecast is better');
  }
});
await check('the news says what is still to come: only the last race feels the weather, and after that race there is nothing to tell', () => {
  const { GL } = new Phone();
  const kinds = new Set();
  let darks = 0;
  for (const seed of range(16)) {
    const t = rush({ seed });
    const seen = [];
    for (let i = 0; !t.day.done; i++) {
      assert.ok(i < 60);
      const { call, stage } = t.day;
      const sky = GL.evening(t.pub().day);
      if (stage === 'result' && t.day.results.at(-1).dark) assert.equal(sky, null, 'this part of the day is over: there is no last race any more');
      if (sky) seen.push(`${call.i} ${stage} ${sky.text}`);
      if (sky) kinds.add(sky.title);
      if (stage === 'race') players(t).forEach((p) => t.say(p, HELP));
      if (stage === t.day.stage) t.next(); // when all places are taken the race is over at once
    }
    darks += t.day.results.at(-1).dark ? 1 : 0;
    if (t.day.results.at(-1).dark) continue;
    const how = t.day.cold ? 'more' : 'less';
    assert.deepEqual(seen, [`1 result The last race needs ${how} help than usual.`, ...['forecast', 'race', 'result'].map((x) => `2 ${x} The last race needs ${how} help than usual.`), ...['forecast', 'race'].map((x) => `3 ${x} This race needs ${how} help than usual.`)]);
  }
  assert.deepEqual([...kinds].sort(), ['A calm evening!', 'A cold evening!']);
  assert.ok(darks > 0 && darks < 16, `${darks} of 16 evenings end in the dark`);
  // and it is true, for every size of the class
  for (const size of SIZES) for (const cold of [0, 1]) {
    const d = day(size);
    Object.assign(d, { cold, at: 5 });
    const [sun, last] = d.calls.slice(5);
    assert.equal(d.forecast(sun).mid, sun.size, 'the race with the sun does not feel it');
    const { mid } = d.forecast(last);
    assert.ok(cold ? mid > last.size : mid < last.size, `${size}: ${mid} is not ${cold ? 'more' : 'less'} than ${last.size}`);
  }
});

console.log('Rush Hour: the race');
await check('the battery on the phone tells how many races are left, also after a dark cable', () => {
  const says = (t) => new Phone().show(t.pub(), t.me(t.homes[0])).match(/class="lv-bat">.*?<b>.*?<\/b><span>(.*?)<\/span>/s)[1];
  const walk = (helpers) => {
    const t = rush();
    const seen = {};
    while (!t.day.done) {
      const { at, stage } = t.day;
      seen[`${at} ${stage}`] = says(t);
      if (stage === 'race') helpers(t);
      if (stage !== 'race' || t.day.stage === 'race') t.next(); // all places taken? Then the result is there already
    }
    return seen;
  };
  const one = 'race where you can give one';
  const some = 'races where you can give one';
  const good = walk((t) => players(t).forEach((p) => t.say(p, HELP)));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((at) => good[`${at} forecast`]), [`after this race: 3 more where you can give one`, `still 3 ${some}`, `still 3 ${some}`, 'after this race: 2 more where you can give one', 'after this race: 1 more where you can give one', `still 1 ${one}`, 'this is the last race']);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((at) => good[`${at} result`]), [`still 3 ${some}`, `still 3 ${some}`, `still 3 ${some}`, `still 2 ${some}`, `still 1 ${one}`, `still 1 ${one}`, 'worth €40 each now']);
  const dark = walk(() => {}); // nobody ever helps: the cable switches itself off, and the evening is over
  const [last] = Object.entries(dark).filter(([k]) => k.endsWith('result')).pop();
  assert.ok(Number(last.split(' ')[0]) < 6, 'the evening ended early');
  assert.equal(dark[last], 'worth €40 each now');
});
await check('an empty battery: the phone never talks about bricks that are not there, or about a race that cannot fill it any more', () => {
  const seen = new Set();
  for (const seed of range(6)) {
    const t = rush({ seed });
    const [a] = t.homes;
    while (!t.day.done) {
      t.day.stock.set(a.id, 0);
      const { plan, at, stage, round } = t.pub().day;
      const dark = stage === 'result' && t.day.results.at(-1).dark;
      const fill = plan.slice(at + 1).some((x) => x.kind !== 'rush' && !(dark && x.round === round));
      const text = new Phone().show(t.pub(), t.me(a)).replace(/<[^>]+>/g, ' ');
      const takes = plan[at].kind !== 'rush';
      if (stage === 'result') assert.ok(!/worth €40 each now|You kept your bricks/.test(text), `race ${at + 1}: ${text}`);
      if (!fill && (stage === 'result' || !takes)) assert.match(text, /nothing left to give/);
      if (stage === 'forecast' && !takes) assert.equal(/then you can fill it again/.test(text), fill, `race ${at + 1}`);
      if (stage === 'forecast' && !takes) seen.add(/too much (sun|wind): then/.exec(text)?.[1] || 'only watch');
      players(t).slice(1).forEach((p) => stage === 'race' && t.say(p, HELP));
      if (stage !== 'race' || t.day.stage === 'race') t.next();
    }
  }
  assert.deepEqual([...seen].sort(), ['only watch', 'sun', 'wind']);
});
await check('every part of the day brings something new: its first race waits for the host. The others start by themselves', () => {
  const t = rush();
  for (const at of range(7)) {
    toCall(t, at, () => 7);
    if (t.day.at !== at) continue; // it went dark before this race
    const first = !t.day.call.i;
    assert.equal(t.pub().day.stageEnd === null, first, `race ${at + 1}`);
    assert.match(t.say(t.homes[0], HELP), /Wait for the start/);
    t.wait(first ? 100000 : RACE.forecastMs + 300);
    assert.equal(t.day.stage, first ? 'forecast' : 'race');
    if (first) t.next();
    assert.equal(t.day.stage, 'race');
  }
  const alone = new Table({ homes: 5, producers: 2, guardians: 1, settings: { auto: true } }).start('race').to('RACE'); // no host: there is more time to read
  assert.equal(alone.day.stageEnd - alone.day.stageAt, 2 * RACE.forecastMs);
});
await check('under every price stands the chance that it comes, also in the middle of a race: counted in 6000 races', () => {
  const phone = new Phone();
  const under = (pub, me) => [...phone.show(pub, me).matchAll(/<li class="[^"]*" data-key="ru\d"><b>[^<]*<\/b><small class="[^"]*">([^<]*)</g)].map((x) => x[1]);
  const big = [];
  for (const seed of range(6000)) big.push(day([4, 2, 1], seed).peak);
  const reached = (k, from = 0) => big.filter((p) => p >= k).length / big.filter((p) => p >= from).length;
  const right = (text, k, from) => Math.abs((text === 'sure' ? 100 : parseInt(text, 10)) - 100 * reached(k, from)) < 3;
  const t = rush({ homes: 9, producers: 3 });
  const before = under(t.pub(), t.me(t.homes[0]));
  assert.equal(before.length, 6);
  before.forEach((x, k) => assert.ok(right(x, k), `€${RACE.prices.rush[k]}: ${x}, counted ${reached(k)}`));
  assert.deepEqual(before.slice(0, 3), ['sure', 'sure', 'sure']);
  t.next();
  for (const step of range(6)) { // the big screen has the same steps next to the race
    t.day.step = step;
    const now = [...underPrices(t.pub().day)];
    assert.deepEqual(now.slice(0, step + 1), [...range(step).map(() => 'over'), 'now']);
    now.slice(step + 1).forEach((x, i) => assert.ok(right(x, step + 1 + i, step), `at step ${step}: ${x}`));
  }
});
await check('one tap is one place, for the price of that moment, and it costs you one brick', () => {
  const t = rush({ homes: 9, producers: 3 });
  t.next();
  const [a, b] = t.homes;
  const { prices, stepMs, tapMs } = t.pub().day;
  const cash = purse(t, a);
  assert.equal(t.say(a, HELP), null);
  assert.match(t.say(a, HELP), /hand is up already/);
  assert.deepEqual([purse(t, a) - cash, t.me(a).day.hand, t.pub().day.taken.length], [0, true, 0], 'first everybody can tap, and then the places are given');
  hear(t);
  assert.equal(purse(t, a) - cash, prices[0]);
  assert.equal(t.me(a).day.stock, RACE.start - 1);
  assert.match(t.say(a, HELP), /have a place already/);
  assert.match(t.say(b, HELP), /Too late for this price. Wait for the next one/);
  t.wait(stepMs - tapMs);
  t.say(b, HELP);
  hear(t);
  assert.equal(t.me(b).day.eur, prices[1], 'who waits gets more');
  assert.deepEqual(t.pub().day.taken.map((x) => [x.id, x.price]), [[a.id, prices[0]], [b.id, prices[1]]], 'everybody can see who helped');
});
await check('all places taken: the race is over at that moment, and who comes next is too late', () => {
  const t = rush();
  t.say(t.guards[0], act('places', { n: 2 }));
  t.next();
  const [a, b, c] = t.homes;
  t.say(a, HELP);
  hear(t);
  assert.equal(t.day.stage, 'race');
  t.until(() => t.day.open);
  t.say(b, HELP);
  assert.equal(t.day.stage, 'race', 'first everybody has time to tap');
  hear(t);
  assert.equal(t.day.stage, 'result');
  assert.match(t.say(c, HELP), /Too late/);
  assert.equal(t.me(c).day.stock, RACE.start, 'and keeps the brick');
  assert.equal(t.pub().day.result.full, true);
});
await check('not the fastest finger: all hands at one price are equal, and the dice decide', () => {
  const wins = { fast: 0, slow: 0 };
  const games = 400;
  for (const seed of range(games)) {
    const t = rush({ homes: 6, seed });
    t.say(t.guards[0], act('places', { n: 2 }));
    t.next();
    const [fast, x, y, slow, late] = t.homes;
    const { tapMs } = t.pub().day;
    t.say(fast, HELP);
    t.wait(150);
    [x, y].forEach((p) => t.say(p, HELP));
    t.wait(tapMs - 450);
    assert.equal(t.say(slow, HELP), null, 'just in time');
    assert.deepEqual([t.pub().day.taken.length, JSON.stringify(t.pub()).includes('"hand')], [0, false], 'nobody can see how many hands there are');
    hear(t);
    assert.deepEqual([t.day.stage, t.pub().day.taken.length], ['result', 2]);
    assert.match(t.say(late, HELP), /Too late/);
    assert.equal(JSON.stringify(t.pub().day.result.lots), '{"price":40,"hands":4,"places":2}');
    const lost = [fast, x, y, slow].filter((p) => t.me(p).day.lost);
    assert.deepEqual([lost.length, lost.map((p) => t.me(p).day.stock)], [2, [RACE.start, RACE.start]], 'no place: you keep your brick');
    assert.deepEqual([...t.desk().lost].sort(), lost.map((p) => p.id).sort());
    if (t.me(fast).day.in) wins.fast++;
    if (t.me(slow).day.in) wins.slow++;
  }
  for (const n of Object.values(wins)) assert.ok(Math.abs(n / games - 0.5) < 0.09, JSON.stringify(wins));
});
await check('who taps just after the time to tap is too late, also before the next tick of the server. And at the last price the phone does not talk about a next one', () => {
  const t = rush({ homes: 6 });
  t.say(t.guards[0], act('places', { n: 2 }));
  t.next();
  const [a, b, c] = t.homes;
  const { stepAt, tapMs } = t.pub().day;
  [a, b].forEach((p) => t.say(p, HELP));
  assert.match(t.g.play(t.seat(c), HELP, stepAt + tapMs), /Too late: this race is over/);
  assert.deepEqual([a, b, c].map((p) => t.me(p).day.in), [true, true, false]);
  const says = new Set();
  for (const seed of range(12)) {
    const q = rush({ homes: 6, seed });
    q.next();
    for (let i = 0; q.day.stage === 'race'; i++) {
      assert.ok(i < 400);
      const { open, step, prices } = q.pub().day;
      const button = /data-act="race:help".*?<\/button>/s.exec(new Phone().show(q.pub(), q.me(q.homes[0])))[0].replace(/<[^>]+>/g, ' ');
      const lastOne = step === prices.length - 1;
      if (open) assert.match(button, /Give a brick/);
      else assert.match(button, lastOne ? /Too late +that was the last price/ : new RegExp(`Next price: €${prices[step + 1]} +${RACE.peak[step] ? 'if there is no peak' : 'in a moment'}`));
      if (!open) assert.match(q.say(q.homes[0], HELP), lastOne ? /that was the last price/ : /Wait for the next one/);
      says.add(`${open ? 'open' : 'shut'} ${step}`);
      q.wait(150);
    }
  }
  assert.equal(says.size, 12, [...says].join());
});
await check('the phones, the big screen and the control screen say it when the dice decided, and only then', async () => {
  const [screen, desk] = [await BigScreen.open(), new ControlScreen()];
  const words = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  for (const places of [2, 4]) for (const at of [0, 1]) {
    const t = toCall(rush({ homes: 6, seed: 4 }), at);
    t.say(t.guards[at % t.guards.length], act('places', { n: places }));
    t.next();
    const hands = t.homes.slice(0, 4);
    hands.forEach((p) => t.say(p, HELP));
    assert.match(words(new Phone().show(t.pub(), t.me(hands[0]))), /Your hand is up! The places are given in a moment/);
    const n = t.day.places; // the Guardian cannot open more than the edge of the forecast
    hear(t);
    if (t.day.stage === 'race') t.next();
    const dice = n < 4;
    const says = new RegExp(`At ${at ? '−€40' : '€40'} there were 4 hands for ${n} places?`);
    assert.equal(says.test(words(screen.show(t.pub()).stage)), dice, `big screen, ${n} places`);
    const control = words(Object.values(desk.show(t.pub(), t.desk())).join(' '));
    assert.equal(says.test(control), dice, 'control screen');
    for (const p of hands) {
      const html = words(new Phone().show(t.pub(), t.me(p)));
      assert.equal(/The dice chose (you|others)/.exec(html)?.[1], dice ? (t.me(p).day.in ? 'you' : 'others') : undefined);
    }
    assert.doesNotMatch(words(new Phone().show(t.pub(), t.me(t.homes[5]))), /dice/, 'who did not tap');
    assert.equal(/also tapped at (€40|−€40), but the dice chose others/.test(control), dice, 'whom to ask');
  }
});
await check('hands and the factory at the same moment: first the hands, and a factory that nobody needs any more is not used up', () => {
  for (const [people, comes] of [[2, 1], [4, 0]]) {
    const t = rush({ homes: 18, producers: 6, guardians: 1 });
    const [g] = t.guards;
    t.say(g, act('places', { n: 3 }));
    t.next();
    assert.equal(t.say(g, act('factory')), null);
    t.homes.slice(0, people).forEach((p) => t.say(p, HELP));
    hear(t);
    assert.deepEqual([t.day.taken.filter((x) => x.id).length, t.day.taken.filter((x) => !x.id).length], [3 - comes, comes]);
    assert.equal(t.me(g).day.factoryLeft, RACE.factoryCalls - comes);
  }
});
await check('the host ends the race while hands are up: they are still in. And a pause does not make the moment shorter', () => {
  const t = rush();
  t.next();
  t.say(t.homes[0], HELP);
  t.next();
  assert.deepEqual([t.day.stage, t.pub().day.taken.length], ['result', 1]);
  toCall(t, 1);
  t.next();
  t.say(t.homes[1], HELP);
  t.g.pause(true, t.now);
  t.wait(20000);
  assert.equal(t.me(t.homes[1]).day.hand, true);
  t.g.pause(false, t.now);
  assert.equal(t.say(t.homes[2], HELP), null);
  assert.equal(t.me(t.homes[2]).day.hand, true, 'still time to tap');
  hear(t);
  assert.deepEqual([t.homes[1], t.homes[2]].map((p) => t.me(p).day.in || t.me(p).day.lost), [true, true]);
});
await check('the peak: never in the first two steps, always before the prices are at the end, and nobody can read it anywhere', () => {
  const ends = range(6).map(() => 0);
  for (const seed of range(200)) {
    const d = day([4, 2, 1], seed);
    assert.ok(!('peak' in d.view(0)) && !JSON.stringify(d.view(0)).includes('peak'));
    ends[d.peak]++;
  }
  assert.deepEqual(ends.slice(0, 2), [0, 0]);
  assert.ok(ends.slice(2).every((n) => n > 20), `the race ended after step 3, 4, 5, 6: ${ends.slice(2)}`);
  const t = rush();
  t.next();
  const from = t.now;
  t.until(() => t.day.stage === 'result');
  const steps = Math.round((t.now - from) / RACE.stepMs[0]);
  assert.equal(steps, t.day.results[0].step + 1);
  assert.ok(steps >= 3 && steps <= 6);
});
await check('too much sun: first you pay for a brick, later you get money, and your battery fills up', () => {
  const t = toCall(rush(), 1);
  t.next();
  const [a] = t.homes;
  const cash = purse(t, a);
  t.say(a, HELP);
  hear(t);
  assert.equal(purse(t, a) - cash, RACE.prices.sun[0]);
  assert.ok(RACE.prices.sun[0] < 0);
  assert.equal(t.me(a).day.stock, RACE.start + 1);
});

console.log('Rush Hour: your bricks go on to the next race');
await check('an empty battery cannot help, a full one cannot take, and the phone says why', () => {
  const t = rush({ homes: 8, producers: 4, seed: 3 });
  const [a] = t.homes;
  toCall(t, 1);
  for (const at of [1, 2]) {
    toCall(t, at);
    t.next();
    t.say(a, HELP);
  }
  assert.equal(t.me(a).day.stock, RACE.max);
  assert.match(t.me(a).day.no, /full/);
  t.day.stock.set(a.id, 0);
  toCall(t, 3);
  t.next();
  assert.match(t.say(a, HELP), /empty/);
  assert.equal(t.pub().day.empty, 1);
});
await check('what is left at the end is worth €40 per brick', () => {
  const t = rush();
  const [a] = t.homes;
  const d = t.day;
  toCall(t, 7);
  assert.ok(d.done);
  assert.equal(purse(t, a), RACE.start * RACE.keep);
});

console.log('Rush Hour: the cable');
await check('in the first round a missing brick costs nothing. After that every one heats the cable, and the heat stays', () => {
  const t = rush();
  t.next();
  t.next(); // nobody helped
  assert.ok(t.day.results[0].missing > 0);
  assert.equal(t.pub().day.heat, 0);
  toCall(t, 1);
  t.next();
  t.next();
  const { missing } = t.day.results[1];
  assert.equal(t.pub().day.heat, missing);
  toCall(t, 2);
  assert.equal(t.pub().day.heat, missing, 'also in the next race');
});
await check('too hot: the lights go out, everybody pays, the rest of that round is over, and the next round starts cool', () => {
  const seed = range(60).find((s) => { const d = day([5, 2, 1], s); while (d.at < 3 && !d.done) d.next(1); return d.results.some((r) => r.dark && r.round === 1 && r.at === 1); }) ?? null;
  for (const s of seed === null ? range(20) : [seed]) {
    const t = rush({ seed: s });
    t.until(() => { if (t.day.stage === 'race' || t.day.stage === 'forecast' || !t.day.results.at(-1).dark) t.next(); return t.day.done || t.day.results.some((r) => r.dark); });
    const dark = t.day.results.at(-1);
    assert.ok(dark.dark && dark.heat > t.day.limit);
    assert.equal(t.pub().day.heat, 0);
    t.next();
    assert.ok(t.day.done || t.day.round === dark.round + 1);
    if (!t.day.done) toCall(t, 7);
    t.to('RESULTS');
    for (const p of [...players(t), ...t.guards]) assert.ok(t.me(p).scores.race.bank.lines.some((l) => l.k === 'dark' || /lights/i.test(l.text)), 'a line on the bank statement');
  }
});
await check('when nobody helps, the lights go out in every class size. When everybody helps they never do', () => {
  for (const size of SIZES) {
    assert.ok(all(day(size, 4), () => {}).results.some((r) => r.dark), `${size}: nobody helped, and nothing happened`);
    for (const seed of range(6)) {
      const d = day(size, seed);
      all(d, () => { d.setPlaces(99); d.places = d.forecast().hi; for (const a of d.players) if (d.canTap(a)) d.help(a, 1); });
      const out = d.results.filter((r) => r.dark);
      assert.ok(out.every((r) => r.round === 2 && r.at === 6), `${size}, game ${seed}: only the last race of a cold evening can go wrong: ${JSON.stringify(out.map((r) => r.at))}`);
    }
  }
});
await check('all help together is one bill, and everybody pays the same part', () => {
  const t = rush();
  toCall(t, 7, () => 5);
  const { bill } = t.day;
  assert.ok(bill > 0);
  assert.equal(bill, total(t.day.results.map((r) => r.cost)));
  t.to('RESULTS');
  for (const p of [...players(t), ...t.guards]) assert.equal(t.me(p).scores.race.bank.lines.find((l) => l.k === 'fee').eur, -Math.round(bill / 8));
});

console.log('Rush Hour: the Guardian');
await check('only the Guardian on duty opens places, from one to the edge of the forecast, and only before the race', () => {
  const t = rush({ homes: 9, producers: 4, guardians: 2 });
  const [g, other] = [t.day.onDuty().id === t.guards[0].id ? t.guards : [...t.guards].reverse()][0];
  const { forecast } = t.pub().day;
  for (const [n, want] of [[3, 3], [0, 1], [-4, 1], [999, forecast.hi], ['x', 1]]) {
    t.say(g, act('places', { n }));
    if (n !== 'x') assert.equal(t.pub().day.places, want, String(n));
  }
  assert.match(t.say(other, act('places', { n: 2 })), /on duty/);
  assert.match(t.say(t.homes[0], act('places', { n: 2 })), /cannot do that/);
  t.next();
  assert.match(t.say(g, act('places', { n: 2 })), /race is on/);
  toCall(t, 1);
  assert.equal(t.pub().day.duty.id, other.id, 'then it is the turn of the other one');
  assert.deepEqual([t.me(g).day.shifts, t.me(other).day.shifts], [[0, 2, 4, 6], [1, 3, 5]]);
});
await check('when the Guardian on duty is away, another one can do it', () => {
  const t = rush({ homes: 9, producers: 4, guardians: 2 });
  const g = t.guards.find((x) => x.id === t.day.onDuty().id);
  const other = t.guards.find((x) => x !== g);
  g.connected = false;
  t.wait(20000);
  assert.equal(t.say(other, act('places', { n: 2 })), null);
  assert.equal(t.pub().day.places, 2);
});
await check('the weather station is always right, and only the Guardian on duty can see it', () => {
  for (const seed of range(30)) all(day([8, 4, 2], seed), (d) => {
    const { mid } = d.forecast();
    if (d.need !== mid) assert.equal(d.more, d.need > mid);
  });
  for (const seed of range(30)) {
    const d = day([8, 4, 2], seed);
    while (!d.done) {
      if (d.stage === 'forecast') assert.equal(d.places, d.forecast().mid, 'the first number of places tells nothing');
      if (d.stage === 'race') d.players.forEach((a) => d.stage === 'race' && d.help(a, 1));
      d.next(1);
    }
  }
  const t = rush({ guardians: 2 });
  const on = t.guards.find((x) => x.id === t.day.onDuty().id);
  assert.equal(typeof t.me(on).day.more, 'boolean');
  assert.equal(t.me(t.guards.find((x) => x !== on)).day.more, null);
  assert.ok(!('more' in t.me(t.homes[0]).day) && !('more' in t.pub().day));
});
await check('the big factory: expensive, only during a race, only for the empty places, and three times in a level', () => {
  const t = rush({ homes: 18, producers: 9, guardians: 1 });
  const [g] = t.guards;
  assert.match(t.say(g, act('factory')), /during a race/);
  for (const at of [0, 1, 2]) {
    toCall(t, at);
    t.say(g, act('places', { n: 99 }));
    t.next();
    const before = t.day.bill;
    assert.equal(t.say(g, act('factory')), null);
    assert.match(t.say(g, act('factory')), /is coming already/);
    hear(t);
    const { taken } = t.day;
    assert.equal(taken.length, Math.round(27 / RACE.factorySize));
    assert.ok(taken.every((x) => x.id === null && x.price === RACE.factory));
    t.next();
    assert.equal(t.day.bill - before, taken.length * RACE.factory);
  }
  toCall(t, 3);
  t.next();
  assert.match(t.say(g, act('factory')), /as often as it can/);
  assert.match(t.say(t.homes[0], act('factory')), /cannot do that/);
});

await check('the factory is no player: its €200 is on the bill, but it is never "the best price", and it makes no trick worth more', () => {
  const t = rush({ homes: 18, producers: 9, guardians: 1, seed: 2 });
  const [a, b] = t.homes;
  t.say(t.guards[0], act('places', { n: 99 }));
  t.next();
  t.say(a, HELP);
  t.say(t.guards[0], act('factory'));
  t.next();
  const r = t.pub().day.result;
  assert.ok(r.factory > 0 && r.cost === 40 + 200 * r.factory);
  assert.equal(r.price, 40, 'the best price that a player got');
  assert.equal(t.cards.rounds[0].worth, 80);
  assert.doesNotMatch(new Phone().show(t.pub(), t.me(b)), /best price in this race/, 'and €40 is not more than what a brick is worth at home');
});
await check('the big screen: the sum after a race is always right, and it says who paid whom', async () => {
  const screen = await BigScreen.open();
  const seen = { missing: 0, 'too many': 0, exactly: 0 };
  const money = new Set();
  for (const seed of range(12)) {
    const t = rush({ seed });
    while (!t.day.done) {
      if (t.day.stage === 'race') {
        if (seed % 2) t.wait(RACE.stepMs[t.day.round] * (seed % 4)); // sometimes everybody waits, and the price goes up
        players(t).slice(0, 2 + (seed % 4)).forEach((p) => t.say(p, HELP));
      }
      if (t.day.stage === 'race') t.next();
      if (t.day.stage === 'result') {
        const text = screen.show(t.pub()).stage;
        const [x, y, z] = /hl-sum">(.*?)<\/div>/s.exec(text)[1].match(/<b>[^<]*<\/b><span>[^<]*/g).map((s) => s.replace(/<b>|<\/b>/g, '').split('<span>'));
        const r = t.pub().day.result;
        assert.equal(Number(x[0]) - Number(y[0]), z[0] === '✓' ? 0 : Number(z[0]), `${x} − ${y} = ${z}`);
        assert.deepEqual([x[1], y[1]], r.spare ? ['came', 'needed'] : ['needed', 'came']);
        seen[z[1]]++;
        const note = /🧾 (.*?)<\/p>/.exec(text)[1].replace(/<[^>]+>/g, '');
        assert.ok(r.cost > 0 ? note === `This help costs €${r.cost.toLocaleString('en-US')}. Everybody pays that together.` : r.cost < 0 ? note.startsWith(`The helpers paid €${-r.cost} `) : /was free|Nobody came/.test(note), note);
        if (r.cost <= 0) assert.doesNotMatch(text, /for nothing/);
        money.add(Math.sign(r.cost));
      }
      t.next();
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 2) && money.size === 3, JSON.stringify(seen));
});

console.log('Rush Hour: points');
await check('the sentence above the result and the tip under it are true: too cheap is only too cheap when the others got more', () => {
  const seen = {};
  for (const seed of range(30)) {
    const t = rush({ homes: 6, producers: 3, seed });
    const nerve = new Map(players(t).map((p, i) => [p.id, (i + seed) % 6])); // from this step on they tap
    while (!t.day.done && t.g.phase === 'RACE') {
      const { stage, at, step } = t.day;
      if (stage !== 'race') { t.next(); continue; }
      const sun = t.day.call.kind !== 'rush';
      for (const p of players(t)) if (t.day.stage === 'race' && t.day.at === at && (sun ? (nerve.get(p.id) + at) % 3 === 0 && step > 1 : step >= nerve.get(p.id))) t.say(p, HELP);
      if (t.day.stage === 'race' && t.day.at === at) t.wait(1000);
    }
    const { day: d } = t.g.L;
    const given = (p) => d.st.get(p.id).helps.filter((h) => d.calls[h.at].kind === 'rush').map((h) => h.price);
    const took = (p) => d.st.get(p.id).helps.length - given(p).length;
    const each = (l) => total(l) / (l.length || 1);
    const [every, last] = [players(t).flatMap(given), d.results.at(-1)];
    t.to('RESULTS');
    for (const p of players(t)) {
      const { headline, tip } = t.me(p).scores.race;
      const [mine, left] = [given(p), d.stock.get(p.id)];
      const say = `${headline} / ${tip} / gave ${mine}, took ${took(p)}, left ${left}, all ${each(every).toFixed(0)}`;
      if (/too cheaply/.test(headline)) assert.ok(each(mine) < each(every), say);
      const few = /Good prices, but you had only (\d) bricks? to sell/.exec(headline);
      if (few) assert.ok(Number(few[1]) === mine.length && each(mine) >= each(every) && took(p) < total(players(t).map(took)) / 9, say);
      const stopped = last.dark && last.at < 6;
      if (/waited too long|the peak does not wait/.test(say)) assert.ok(left > 1 && !stopped, say);
      if (/The lights went out/.test(say)) assert.ok(left > 1 && stopped, say);
      const empty = /battery was empty in the last race, and that one paid €(\d+)/.exec(tip);
      if (empty) assert.ok(left === 0 && Number(empty[1]) === last.price && last.price > Math.max(0, ...mine), say);
      const up = /you could get up to €(\d+)/.exec(tip);
      if (up) assert.ok(left > 1 && Number(up[1]) >= Math.max(40, ...every), say);
      const key = headline.replace(/\d+/, 'N');
      seen[key] = (seen[key] || 0) + 1;
    }
  }
  assert.ok(Object.keys(seen).length >= 5, JSON.stringify(seen));
});
await check('the Guardian: a ✓ only for exactly the right number of places, and otherwise how many too many or too few', () => {
  const seen = new Set();
  for (const seed of range(10)) {
    const t = rush({ seed });
    while (t.g.phase === 'RACE') {
      if (t.day.stage === 'race') players(t).forEach((p) => t.say(p, HELP));
      t.next();
    }
    t.to('RESULTS');
    const { rows, score } = t.me(t.guards[0]).scores.race;
    const list = t.g.L.day.results;
    list.forEach((r, i) => {
      const off = r.places - r.need;
      assert.equal(rows[i].value, r.dark ? '🌑' : off > 0 ? `${off} too many` : off ? `${-off} too few` : '✓');
      assert.equal(rows[i].tone === 'good', !off && !r.dark);
      seen.add(Math.sign(off));
    });
    assert.equal(score, `${list.filter((r) => r.places === r.need).length} of ${list.length} exactly right`);
  }
  assert.equal(seen.size, 3);
});
await check('who earns as much as the average player gets 60 points, and who never helps gets 30 at most', () => {
  const t = rush({ homes: 6, producers: 3, seed: 5 });
  const lazy = t.homes[5];
  while (!t.day.done && t.g.phase === 'RACE') {
    if (t.day.stage === 'race') for (const late of [0, 1]) { // half of them jump in at once, the others wait for more money
      players(t).filter((p, i) => p !== lazy && i % 2 === late).forEach((p) => t.say(p, HELP));
      t.wait(RACE.stepMs[0] * 2);
    }
    if (t.day.stage === 'race' || t.day.stage === 'forecast') t.next();
    if (t.day.stage === 'result') t.next();
  }
  t.to('RESULTS');
  const points = (p) => t.me(p).scores.race.points;
  assert.ok(points(lazy) <= GRADES.race.player.passive);
  const others = players(t).filter((p) => p !== lazy).map(points);
  assert.ok(Math.min(...others) < 60 && Math.max(...others) > 60, others.join());
  for (const p of players(t)) assert.equal(total(t.me(p).scores.race.rows.filter((r) => r.eur !== undefined).map((r) => r.eur)), t.me(p).scores.race.net, `${p.name}: the rows add up`);
});
await check('a Guardian who trusts the weather station does better than one who always opens the middle', () => {
  const points = (f) => {
    const list = range(20).flatMap((seed) => {
      const t = rush({ seed });
      while (t.g.phase === 'RACE') {
        if (t.day.stage === 'forecast') {
          const { mid } = t.pub().day.forecast;
          t.say(t.guards[0], act('places', { n: Math.max(1, mid + f(t.me(t.guards[0]).day.more) * Math.max(1, Math.round(t.day.call.width / 2))) }));
        }
        if (t.day.stage === 'race') players(t).forEach((p) => t.say(p, HELP));
        t.next();
      }
      return t.to('RESULTS').me(t.guards[0]).scores.race.points;
    });
    return total(list) / list.length;
  };
  const [trust, middle] = [points((more) => (more ? 1 : -1)), points(() => 0)];
  assert.ok(trust > middle + 5, `${trust} against ${middle}`);
});
await check('a pause also stops a race', () => {
  const t = rush();
  t.next();
  const { stepAt } = t.day;
  t.g.pause(true, t.now);
  t.wait(30000);
  assert.equal(t.day.step, 0);
  t.g.pause(false, t.now);
  assert.equal(t.day.stepAt, stepAt + 30000);
  assert.equal(t.day.stage, 'race');
});
