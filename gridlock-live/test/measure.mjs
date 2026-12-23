// Measures the tables of docs/ALGORITHMS.md again: the real rules, played by simulated people on a fake clock. Do this after you changed a number in
// server/rules.js. Every table takes about a minute; more games give calmer numbers.
//
//   npm run measure                                       the list of tables
//   npm run measure -- flag
//   npm run measure -- cards --class 20 --games 1000      other sizes, separated by commas: 8,14,20,30 people, or homes+producers+Guardians like 8+4+1
//
// "Points" are the points of one player with this strategy, next to a class with the habits of people.js.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Table, LEVELS, ORDER, S4, range, total, seatsOf } from './kit.js';
import { People } from './people.js';
import { BigScreen } from './screens.js';
import { Game } from '../server/engine.js';
import { AuctionDay } from '../server/auction.js';
import { SecretCards, limitFor } from '../server/cards.js';
import { bestDay } from '../server/hems.js';
import { makeRng } from '../server/random.js';
import { AUCTION, EMERGENCY_PRICE, RACE, TRADE } from '../server/rules.js';
import { unitOf } from '../server/balance.js';

const r = Math.round;
const mean = (list) => (list.length ? total(list) / list.length : NaN);
const spread = (list) => Math.sqrt(mean(list.map((x) => (x - mean(list)) ** 2)));
const eur = (x) => (Number.isNaN(x) ? '–' : `${r(x) < 0 ? '−' : ''}€${Math.abs(r(x)).toLocaleString('en-US')}`);
const name = (size) => size.join(' + ');
const table = (head, rows) => console.log([head, head.map(() => '---'), ...rows].map((x) => `| ${x.join(' | ')} |`).join('\n'));
const LIMIT = 20000; // steps of the clock: no simulation may run for ever

/**
 * One level with a scripted class. `who(table)` picks the players who do not follow their habit: `mine(actor, now, game)` says what they do, as a message
 * of a phone, or null for "nothing". Returns { t, day, points } with the points of these players together.
 */
function level(id, { size: [homes, producers, guardians], seed, who = () => [], mine = () => null, habits = {}, fast = null }) {
  const t = new Table({ homes, producers, guardians, seed, settings: { auto: true, cards: false } });
  const people = new People(t.g, { seed, habits });
  const mates = new Set(who(t).map((p) => p.id));
  const usual = people.play.bind(people);
  people.play = (a, now) => {
    if (!mates.has(a.id)) return usual(a, now);
    if (fast) people.next.set(a.id, now + fast);
    const m = mine(a, now, t.g);
    return m && (() => t.g.play(a, m, now));
  };
  t.start(id).next();
  for (let n = 0; t.g.phase !== 'RESULTS'; n++) {
    if (n > LIMIT) throw new Error(`${id} never ends`);
    people.step(t.now);
    t.wait(300);
  }
  return { t, day: t.g.L.day, points: mean([...mates].map((x) => t.g.L.results[x].points)) };
}
/** A complete game with `n` people on a fake clock. after(game, people) = what to look at when a level is over. */
function evening(n, { seed, crowd, habits = {}, after }) {
  const g = new Game('TEST', 'host-token', seed);
  Object.assign(g.settings, { robots: true, auto: true });
  range(n).forEach((i) => g.addPlayer(`P${i}`));
  const people = new People(g, { seed: crowd, habits });
  let [now, last] = [Date.now(), ''];
  g.start();
  for (let i = 0; g.phase !== 'FINAL'; i++) {
    if (i > 4 * LIMIT) throw new Error('the game never ends');
    if (g.phase === 'RESULTS' && last !== g.level) {
      last = g.level;
      after(g, people);
    }
    if (g.phase === 'BRIEF' || g.phase === 'RESULTS') g.advance(now);
    now += 300;
    people.step(now);
    g.tick(now);
  }
  return g;
}
const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
/** The average of `games` levels, for one strategy. Every game has other dice, and another seat. */
const average = (games, play) => mean(range(games).map((i) => play(i + 1)));

// ───────────── The Sunny Bargain ─────────────
/** Day 2: everybody switches the HEMS on. What does it bring, does the town calm down, and could any home still do better alone? */
function hems({ sizes, games }) {
  const rows = sizes.map(([homes, producers, guardians]) => {
    const [old, bill, moves, calm, left] = [[], [], [], [], []];
    for (const seed of range(games)) {
      const t = new Table({ homes, producers, guardians, seed: seed + 1, settings: { auto: true, cards: false } });
      const people = new People(t.g, { seed: seed + 1, habits: { HOUSEHOLD: ['simple'] } });
      t.start('market').next();
      for (let n = 0; n < LIMIT && t.g.L.dayNo === 0; n++) { people.step(t.now); t.wait(150); }
      t.until(() => t.g.phase === 'PLAN');
      old.push(...t.homes.map((p) => t.me(p).est));
      const { L } = t.g;
      const from = t.now;
      let [plans, last] = ['', 0];
      t.homes.forEach((p, i) => { p.at = from + 1500 + ((i * 777) % 9000); });
      while (t.now < t.g.deadline - 200) {
        for (const p of t.homes) if (p.at && t.now >= p.at) { t.say(p, { t: 'hems', on: true, strategy: 'bill' }); p.at = 0; }
        t.wait(150);
        const now = JSON.stringify(L.hh.map((a) => a.sched));
        if (now !== plans) [plans, last] = [now, t.now - from];
      }
      for (const p of t.homes) {
        const a = t.seat(p);
        const best = bestDay({ others: t.g.othersOf(a), fleet: L.fleet, sched: a.sched, strategy: 'bill', flag: L.flag });
        bill.push(t.me(p).est);
        moves.push(a.hems.moves + 1);
        left.push(best.now - best.bill);
      }
      calm.push(last / 1000);
    }
    return [name([homes, producers, guardians]), eur(mean(old)), eur(mean(bill)), `${mean(moves).toFixed(1)} (${Math.max(...moves)})`, `${r(mean(calm))} s`, Math.max(...left) > 0 ? `yes, ${eur(Math.max(...left))} at most` : 'no'];
  });
  table(['Homes + producers + Guardians', 'Bill with yesterday\'s plan', 'Bill with the HEMS', 'Changes per home (most)', 'Last change after', 'Could any home still save something alone?'], rows);
}

/** How often does a Guardian have to look? */
function flag({ sizes, games }) {
  const every = [1, 5, 10, 20, 30, 0];
  const points = every.map((sec) => average(games, (seed) => {
    const looked = new Map();
    return level('market', { size: sizes[seed % sizes.length], seed, who: (t) => t.guards, fast: 500, mine: (a, now, g) => {
      if (g.phase !== 'PLAN' || g.onDuty() !== a) return null;
      const day = `${a.id}${g.L.dayNo}`;
      if (looked.has(day) && (!sec || now < looked.get(day) + sec * 1000)) return null;
      looked.set(day, now);
      const use = S4.map((s) => g.demandOf(s));
      const top = use.indexOf(Math.max(...use));
      return g.L.flag === top ? null : { t: 'flag', slot: top };
    } }).points;
  }));
  table(['The Guardian looks every', ...every.map((x) => (x ? `${x} s` : 'never again'))], [['Points', ...points.map(r)]]);
}

// ───────────── The Broken Promise ─────────────
/** How many bricks does a producer start (or switch off)? */
export const PLANT = {
  own: (d) => d.max,
  wait: () => 0,
  half: (d) => r(d.max / 2),
  coin: (d, rng) => range(d.max).filter(() => rng() < 0.5).length,
  /** What does every choice of mine bring when the others start half of what they can? With my own brick the help price can end one step lower. */
  think: (d, rng, p) => {
    const others = 0.5 * (d.producers.length - 1) * d.max;
    const delta = d.pr.get(p.id).delta[d.slot];
    const worth = range(d.max + 1).map((n) => {
      const rest = r(d.need - others - n);
      const price = rest > 0 ? d.fairPrice(rest) ?? EMERGENCY_PRICE : d.prices[0]; // too few homes: emergency power
      return -d.dir * (delta - d.dir * n) * price - n * unitOf(d.dir);
    });
    return worth.indexOf(Math.max(...worth));
  },
  /** Repair exactly what I promised and do not have, or switch off what I have too many. Is my own problem the other way round than that of the country? Then nothing. */
  exact: (d, rng, p) => Math.max(0, d.dir * d.pr.get(p.id).delta[d.slot]),
};
const helpful = (t, d, p) => d.price >= d.tagOf(t.seat(p)); // joins at once when the price is good enough
/** People need 1.5 to 4.5 seconds to see the new price and to decide. */
export const human = () => {
  const seen = new Map();
  const rng = makeRng(99);
  return (t, d, p) => {
    if (!helpful(t, d, p)) return false;
    const key = `${t.g.code}${d.dayName}${d.slot}${p.id}`;
    if (!seen.has(key)) seen.set(key, t.now + 1500 + rng() * 3000);
    return t.now >= seen.get(key);
  };
};
/**
 * Plays The Broken Promise `days` times. First producer: `me`, the others: `rest` (both: (day, rng, player) => bricks), or robots. Returns averages: points and euros
 * of the first producer, euros per home and per producer (with what lights out costs), blackouts, points of the Guardian, bricks of emergency power.
 */
export function promise({ homes = 12, producers = 6, me, rest = me, help = helpful, days = 12, guard = null, robots = false }) {
  const out = { points: 0, eur: 0, homes: 0, producers: 0, blackouts: 0, guardian: 0, emergency: 0 };
  for (const seed of range(days)) {
    const rng = makeRng(seed * 31 + 7);
    const t = new Table({ homes, producers: robots ? 1 : producers, guardians: guard ? 1 : 0, seed, settings: { auto: true, cards: false, ...(robots ? { cpuProducer: producers - 1 } : {}) } }).start('balance').to('LIVE');
    const d = t.day;
    for (let n = 0; !d.done; n++) {
      if (n > LIMIT) throw new Error('the day never ends');
      if (d.dir && d.stage === 'own') for (const p of t.plants) if (d.stage === 'own' && !d.choice.has(p.id)) t.say(p, act('choose', { n: (p === t.plants[0] ? me : rest)(d, rng, p) }));
      if (d.stage === 'help') for (const p of t.homes) if (d.stage === 'help' && !d.helps.some((h) => h.id === p.id) && help(t, d, p)) t.say(p, act('help'));
      if (guard && d.stage === 'help' && guard(d, t.now)) t.say(t.guards[0], act('price'));
      t.wait(guard ? 150 : 450);
    }
    t.until(() => t.g.phase === 'RESULTS');
    const res = t.g.L.results;
    const lost = (p) => total(res[p.id].bank.lines.filter((l) => l.k === 'dark').map((l) => l.eur));
    const each = (list) => total(list.map((p) => res[p.id].net + lost(p))) / list.length / days;
    out.points += res[t.plants[0].id].points / days;
    out.eur += res[t.plants[0].id].net / days;
    out.homes += each(t.homes);
    out.producers += each(t.plants);
    out.blackouts += d.blackouts / days;
    out.emergency += (d.emergencyMax - d.emergencyLeft) / days;
    if (guard) out.guardian += res[t.guards[0].id].points / days;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, r(v * 10) / 10]));
}

/** Is there one choice that always wins? */
function chicken({ sizes, games }) {
  for (const [homes, producers] of sizes) {
    console.log(`\n${homes} homes, ${producers} producers:\n`);
    table(['My strategy', 'Others: half start gas', 'Others: all wait', 'Others: all start', 'Others: robots'], [['own', 'Always start my own gas'], ['wait', 'Always wait for help'], ['half', 'Always start half'], ['think', 'Count first: how much is missing, how much help is there?'], ['exact', 'Repair exactly my own problem, never more']].map(([me, text]) => [text, ...['coin', 'wait', 'own', 'robots'].map((rest) => {
      const x = promise({ homes, producers, me: PLANT[me], rest: PLANT[rest] || PLANT.wait, robots: rest === 'robots', days: games });
      return `${r(x.points)}, ${eur(x.eur)}`;
    })]));
  }
}

/** How fast should the Guardian move the price? Helpers who need 1.5 to 4.5 seconds. */
function price({ sizes, games }) {
  table(['The Guardian moves the price every', ...sizes.map(name)], [2, 3, 3.5, 4.5, 6, 8, 0].map((sec) => [sec ? `${sec} seconds` : 'never', ...sizes.map(([homes, producers]) => {
    let [at, key] = [0, ''];
    const guard = (d, now) => {
      const k = `${d.slot}${d.price}`;
      if (k !== key) [key, at] = [k, now];
      return sec > 0 && now - at >= sec * 1000;
    };
    const x = promise({ homes, producers, me: PLANT.coin, help: human(), days: games, guard });
    return `${r(x.guardian)} (${x.emergency.toFixed(1)} emergency)`;
  })]));
}

// ───────────── The Fix-It Shop ─────────────
/** A strategy looks at one part of the day at a time: x = { d, a, s, left, pos, buy, sell }, and gives a message or null. */
const eachPart = (f) => (a, now, g) => {
  const d = g.L.day;
  if (!d || d.done || g.phase !== 'TRADE') return null;
  for (let s = d.open; s <= d.last; s++) {
    const m = f({ d, a, s, left: d.left(s, now), pos: a.role === 'PRODUCER' ? d.pos(a, s) : 0, buy: d.best(s, 'buy', a.id), sell: d.best(s, 'sell', a.id) });
    if (m) return m;
  }
  return null;
};
const take = (x, side) => (x.d.whyNot(x.a, x.s, side, false) ? null : act('take', { slot: x.s, side, price: x[side].price }));
const offer = (x, side, at, most = 1) => (x.d.mine(x.a, x.s, side).length >= most || x.d.whyNotCard(x.a, x.s, side) ? null : act('offer', { slot: x.s, side, price: at }));
const gas = (x) => (x.d.gasLeft(x.a, x.s) > 0 ? act('gas', { slot: x.s }) : null);
const older = (x, side, at) => { // a card with another price than I want now: away with it
  const o = x.d.mine(x.a, x.s, side).find((y) => (side === 'sell' ? y.price > at : y.price < at));
  return o ? act('cancel', { id: o.id }) : null;
};
const sellFrom = (x, at, most = 3) => (x.sell && x.sell.price >= at ? take(x, 'sell') : older(x, 'sell', at) || offer(x, 'sell', at, most));
const buyTo = (x, at, most = 3) => (x.buy.price <= at ? take(x, 'buy') : older(x, 'buy', at) || offer(x, 'buy', at, most));
const ownGas = (x) => gas(x) || (x.left < 9000 ? take(x, 'buy') : null);
const TRADERS = [
  ['Producer', 'Repair everything with own gas, sell nothing', eachPart((x) => (x.pos < 0 ? ownGas(x) : null))],
  ['Producer', 'Buy everything at once for any price, also in the robot shop', eachPart((x) => (x.pos < 0 ? take(x, 'buy') : x.pos > 0 ? sellFrom(x, 60) : null))],
  ['Producer', 'Repair everything with own gas, and sell the extra bricks for €60 or more', eachPart((x) => (x.pos < 0 ? ownGas(x) : x.pos > 0 ? sellFrom(x, 60) : null))],
  ['Producer', '**Be patient:** bid €40, later €60, and use own gas only when the time runs out. Sell extra bricks for €80, later for less', eachPart((x) => (x.pos < 0 ? (x.left < 16000 ? gas(x) || take(x, 'buy') : buyTo(x, x.left > 45000 ? 40 : 60)) : x.pos > 0 ? sellFrom(x, x.left > 45000 ? 80 : x.left > 25000 ? 60 : x.left > 12000 ? 40 : 20) : null))],
  ['Home', 'Do nothing', () => null],
  ['Home', 'Sell the brick in the battery immediately, for any price', eachPart((x) => (x.d.hm.get(x.a.id).deals ? null : x.sell ? take(x, 'sell') : offer(x, 'sell', 60)))],
  ['Home', 'Sell that brick once, for €80 or more', eachPart((x) => (x.d.hm.get(x.a.id).deals ? null : sellFrom(x, 80, 1)))],
  ['Home', '**Buy for €40 or less, sell for €80 or more**', eachPart((x) => (x.sell && x.sell.price >= 80 && take(x, 'sell')) || (x.buy.price <= 40 && take(x, 'buy')) || (x.s % 2 ? offer(x, 'sell', 80, 2) : offer(x, 'buy', 20, 2)))],
  ['Guardian', 'Buy nothing', () => null],
  ['Guardian', 'Buy 2 bricks for every part of the day', eachPart((x) => (x.d.booked[x.s] < 2 ? buyTo(x, 60, 1) : null))],
  ['Guardian', '**Look at the envelopes that are still closed**', eachPart((x) => {
    const worth = x.d.chance(x.d.booked[x.s]) * TRADE.emergency;
    const most = x.s === x.d.open ? worth : Math.min(worth, 60);
    return x.buy.price < most && (x.buy.price <= 60 || x.left < 10000) ? take(x, 'buy') : most > 60 && x.s === x.d.open ? offer(x, 'buy', 60) : null;
  })],
];
function trade({ sizes, games }) {
  const seats = { Producer: (t) => t.plants, Home: (t) => t.homes, Guardian: (t) => t.guards };
  table(['Who', 'Strategy', ...sizes.map(name)], TRADERS.map(([role, text, mine]) => [role, text, ...sizes.map((size) => r(average(games, (seed) => level('trade', {
    size, seed, mine, fast: 1500 + ((seed * 700) % 1500), who: (t) => (role === 'Guardian' ? t.guards : [seats[role](t)[seed % seats[role](t).length]]),
  }).points)))]));
}

// ───────────── The Blind Auction ─────────────
/** The auction alone, without a game around it: that is quick, so many evenings are possible. `mine(day, me)` = the envelope of one player. */
function evenings({ size: [homes, producers, guardians], seed, role, mine }) {
  const sit = (kind, n) => range(n).map((i) => ({ id: kind + i, name: kind + i, role: kind, human: true, ledger: { auction: 0 } }));
  const d = new AuctionDay({ homes: sit('HOUSEHOLD', homes), producers: sit('PRODUCER', producers), guards: sit('GUARDIAN', guardians), rng: makeRng(seed), now: 0 });
  const rng = makeRng(seed + 7);
  const group = d.all.filter((a) => a.role === role);
  const me = group[seed % group.length];
  for (const n of range(3)) {
    d.all.forEach((a, i) => {
      const learned = n > 0 && rng() < 0.7; // most people write their real number when everybody pays the same price
      const part = learned ? 1 : rng.pick([0.6, 0.7, 0.8, 0.9]);
      const usual = a.role === 'HOUSEHOLD' ? { price: d.worth(a) * part, car: d.worth(a, 'car') * part }
        : a.role === 'PRODUCER' ? { price: d.costOf(a) + (learned ? 0 : rng.pick([10, 25, 40])), wind: 1 } : { room: d.cables.get(a.id).evenings[n].windy ? 2 : 0 };
      d.act(a, { kind: 'write', ...usual, ...(a === me ? mine(d, a) : {}) }, i);
    });
    d.next(1); // all envelopes open
    if (n === 2) d.next(2); // the wind
    d.next(3);
  }
  return { d, list: d.st.get(me.id).evenings };
}
function auction({ sizes, games }) {
  const missed = (role, mine) => sizes.map((size) => {
    const lost = range(games).map((seed) => evenings({ size, seed, role, mine }).list.map((e) => e.lost));
    return range(3).map((n) => eur(mean(lost.map((x) => x[n])))).join(' · ');
  });
  console.log('\nEuros that a home missed per evening (Monday · Tuesday · Wednesday), against the best envelope:\n');
  table(['The home writes', ...sizes.map(name)], [1, 0.9, 0.8, 0.7, 0.6, 0.5].map((part) => [part === 1 ? 'exactly what a brick is worth' : `${part * 100}% of that`, ...missed('HOUSEHOLD', (d, a) => ({ price: d.worth(a) * part, car: d.worth(a, 'car') * part }))]));
  console.log('\nThe same for a producer:\n');
  table(['The producer asks the own cost', ...sizes.map(name)], [0, 10, 20, 30, 40, 60].map((more) => [more ? `+ €${more}` : 'and nothing more', ...missed('PRODUCER', (d, a) => ({ price: d.costOf(a) + more }))]));
  console.log('\nWind of the third evening: euros that a producer missed, when all others promise 1 brick:\n');
  table(['The producer promises', ...sizes.map(name)], range(AUCTION.windMax + 1).map((wind) => [`${wind}`, ...sizes.map((size) => eur(mean(range(games).map((seed) => evenings({ size, seed, role: 'PRODUCER', mine: (d, a) => ({ price: d.costOf(a), wind }) }).list[2].lost))))]));
  console.log('\nHomes with dinner, and the average price:\n');
  table(['', 'Monday', 'Tuesday', 'Wednesday'], sizes.map((size) => {
    const days = range(games).map((seed) => evenings({ size, seed, role: 'HOUSEHOLD', mine: () => ({}) }).d.results);
    return [name(size), ...range(3).map((n) => `${r(100 * mean(days.map((x) => x[n].dinners / size[0])))}%, ${eur(mean(days.map((x) => x[n].price || 0)))}`)];
  }));
}

// ───────────── Rush Hour ─────────────
function race({ sizes, games }) {
  const up = RACE.prices.rush;
  const play = (size, seed, who, mine) => level('race', { size, seed, who, mine, fast: 400 });
  const player = (t, seed) => [[...t.homes, ...t.plants][seed % (t.homes.length + t.plants.length)]];
  console.log('\nPoints of a home or a producer:\n');
  table(['Gives (or takes) a brick', ...sizes.map(name)], [...up.map((x, i) => [i ? `from step ${i + 1} on (€${x})` : 'at once, for the first price (€40)', i]), ['never', 9]].map(([text, step]) => [text, ...sizes.map((size) => r(average(games, (seed) => play(size, seed, (t) => player(t, seed), (a, now, g) => {
    const d = g.L.day;
    return d.canTap(a, now) && d.step >= step && now >= d.stepAt + 900 ? act('help') : null;
  }).points)))]));
  console.log('\nIs a brick from the sun or the wind worth it? Points of a player who gives from step 3 on (€80), and who ...\n');
  table(['Takes', ...sizes.map(name)], [['never a brick', 9, 0], ['one brick, when it is free', 2, 1], ['one brick for €20', 1, 1], ['one brick at once, for €40', 0, 1]].map(([text, step, max]) => [text, ...sizes.map((size) => r(mean(range(games).map((seed) => play(size, seed + 1, (t) => player(t, seed), (a, now, g) => {
    const d = g.L.day;
    const took = d.st.get(a.id).helps.filter((h) => d.calls[h.at].kind !== 'rush').length;
    return d.canTap(a, now) && (d.call.kind === 'rush' ? d.step >= 2 : took < max && d.step >= step) && now >= d.stepAt + 900 ? act('help') : null;
  }).points))))]));
  console.log('\nThe Guardian (points, and how often the lights go out in a level):\n');
  const half = (d) => Math.max(1, r(d.call.width / 2));
  table(['Opens', ...sizes.map(name)], [
    ['**what the weather station says:** the middle, and a bit more or less', (d) => d.forecast().mid + (d.more ? half(d) : -half(d))],
    ['always the middle', (d) => d.forecast().mid], ['always the most', (d) => d.forecast().hi], ['always the least', (d) => d.forecast().lo],
  ].map(([text, places]) => [text, ...sizes.map((size) => {
    const list = range(games).map((seed) => play(size, seed + 1, (t) => t.guards, (a, now, g) => {
      const d = g.L.day;
      if (d.onDuty() !== a || d.stage !== 'forecast' || a.looked === d.at) return null;
      a.looked = d.at;
      return act('places', { n: places(d) });
    }));
    return `${r(mean(list.map((x) => x.points)))}, ${mean(list.map((x) => x.day.results.filter((c) => c.dark).length)).toFixed(1)}×`;
  })]));
}

// ───────────── The secret cards ─────────────
const LEVEL = ORDER.map((_, i) => `Level ${i + 1}`);
const from = (rng, list) => list[Math.floor(rng() * list.length)];
/** The smallest class with so many homes and producers. */
function classOf(n) {
  const people = range(31).find((x) => x >= 4 && total(seatsOf(x).slice(0, 2)) >= n);
  if (!people) throw new Error(`a class of 30 people has less than ${n} homes and producers`);
  return people;
}
/**
 * What is a trick worth in every round? From complete games with a class of this size: { level: [null, [euros, euros, 'cable', ...], ...] }. The first
 * round is clean, and 'cable' = the lights went out without any trick.
 */
function worths(n, games = 40) {
  const people = classOf(n);
  const seen = Object.fromEntries(ORDER.map((id) => [id, []]));
  for (const k of range(games)) {
    evening(people, { seed: 4000 + k * 23 + n, crowd: k + 1, after: (g) => g.L.cards.rounds.forEach((x, i) => {
      if (!i) seen[g.level][0] = null;
      else if (x.dark !== 'tricks') (seen[g.level][i] ||= []).push(x.dark ? 'cable' : x.worth);
    }) });
  }
  return seen;
}
/** The habits of a player with a card: does it use the card in this round? last = the round before, once = the only round of a very careful cheat. */
const HABIT = {
  fair: ['fair', () => false],
  dirty: ['dirty', () => true],
  'dirty now and then': ['dirty', (last, limit, rng) => rng() < 0.5],
  'dirty and careful': ['dirty', (last, limit, rng) => rng() < (last.round > 0 && last.count >= limit ? 0.15 : 0.75)],
  'dirty once': ['dirty', (last, limit, rng, round, once) => round === once],
  generator: ['generator', () => true],
  'generator after danger': ['generator', (last, limit, rng) => (last.round > 0 ? last.count >= limit : rng() < 0.5)],
};
/** Only the cards of one level, with people who point. who = the habit of every player. Returns the average euros per habit, and how often it got dark. */
function deal(trick, who, seed) {
  const rng = makeRng(seed);
  const n = who.length;
  const players = who.map((_, i) => ({ id: `p${i}`, name: `P${i}`, role: 'HOUSEHOLD', human: true }));
  const guards = range(n >= 26 ? 3 : n >= 12 ? 2 : 1).map((i) => ({ id: `g${i}`, name: `G${i}`, role: 'GUARDIAN', human: false }));
  const c = new SecretCards({ players, guards, rng });
  players.forEach((p, i) => c.choose(p, HABIT[who[i]][0]));
  const once = players.map(() => 1 + Math.floor(rng() * (trick.length - 1)));
  trick.forEach((prices, round) => {
    const last = c.rounds[c.rounds.length - 1];
    if (round) players.forEach((p, i) => HABIT[who[i]][1](last, c.limit, rng, round, once[i]) && c.use(p, true));
    const x = prices ? from(rng, prices) : 100;
    c.endRound({ round, slot: round, price: x === 'cable' ? 160 : x, dark: x === 'cable' ? 'cable' : null });
  });
  const point = (again) => {
    for (const a of players) {
      if (again && c.points.get(a.id)) continue;
      const list = rng.shuffle(c.suspects().filter((s) => s.id !== a.id && !(c.picks.some((p) => p.id === s.id) && (again || c.caught(s.id))))).sort((x, y) => y.tips - x.tips);
      if (!list.length || rng() < 0.15) continue;
      const named = list.filter((s) => s.tips);
      c.point(a, (rng() < 0.65 || !named.length ? list[0] : from(rng, named)).id);
    }
  };
  if (c.trickCount) {
    c.startHunt();
    point(false);
    for (let k = 0; c.stage === 'point' && k < 9 && c.robotInspects(); k++) point(true);
    c.endHunt();
  }
  const by = {};
  players.forEach((p, i) => (by[who[i]] ||= []).push(total(c.lines(p).map((l) => l.eur))));
  return { by: Object.fromEntries(Object.entries(by).map(([k, list]) => [k, mean(list)])), dark: c.darkCount };
}
const n5 = (x) => 5 * r(x / 5);
const signed = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : '0');
const crowd = (size) => size[0] + size[1]; // homes and producers

/** No card is always the best: every cheat plays a trick in every round, one player has a generator, all others are fair. */
function cards({ sizes, games }) {
  for (const n of sizes.map(crowd)) {
    const limit = limitFor(n);
    const trick = worths(n);
    console.log(`\n*A class of ${classOf(n)}: ${n} homes and producers, limit ${limit}:*\n`);
    table(['Number of cheats', ...LEVEL], [...new Set([1, limit - 1, limit, limit + 1, r(n / 2)])].filter((x) => x > 0).map((cheats) => [`${cheats}${cheats === limit ? ' (the limit)' : ''}`, ...ORDER.map((id, k) => {
      const run = (gen) => range(games).map((g) => deal(trick[id], range(n).map((i) => (i < cheats ? 'dirty' : i === cheats ? gen : 'fair')), g * 97 + n * 13 + k * 7 + cheats).by);
      const all = run('generator');
      const v = [mean(all.map((x) => x.fair)), mean(all.map((x) => x.dirty)), Math.max(mean(all.map((x) => x.generator)), mean(run('generator after danger').map((x) => x['generator after danger'])))].map(n5);
      return v.map((x) => (x === Math.max(...v) ? `**${signed(x)}**` : signed(x))).join(' / ');
    })]));
  }
}

/** Players remember what a card brought them, and choose the better one more often. */
function learn({ sizes, games }) {
  const names = Object.keys(HABIT);
  const rows = sizes.map(crowd).flatMap((n) => {
    const trick = worths(n);
    const cells = ORDER.map((id, k) => {
      const share = Object.fromEntries(names.map((x) => [x, 1 / names.length]));
      const worth = Object.fromEntries(names.map((x) => [x, 0]));
      const rng = makeRng(n * 31 + k);
      const seen = [];
      for (const g of range(games)) {
        const who = range(n).map(() => { let u = rng(); return names.find((x) => (u -= share[x]) <= 0) || 'fair'; });
        const { by, dark } = deal(trick[id], who, g * 131 + n);
        for (const x of names) if (by[x] !== undefined) worth[x] += 0.03 * (by[x] - worth[x]);
        const all = total(names.map((x) => Math.exp(worth[x] / 30)));
        for (const x of names) share[x] += 0.02 * (Math.exp(worth[x] / 30) / all - share[x]);
        if (g >= games * 0.4) seen.push({ ...share, dark, eur: mean(who.map((x) => by[x])) });
      }
      const part = (x) => r(100 * total(names.filter((y) => y.startsWith(x)).map((y) => mean(seen.map((z) => z[y])))));
      return [`${part('fair')} / ${part('dirty')} / ${part('generator')}%`, `${eur(mean(seen.map((x) => x.eur)))}, ${mean(seen.map((x) => x.dark)).toFixed(1)}×`];
    });
    return [[n, 'fair / dirty / generator', ...cells.map((x) => x[0])], ['', 'average money, lights out', ...cells.map((x) => x[1])]];
  });
  table(['Homes + producers', '', ...LEVEL], rows);
}

// ───────────── complete games ─────────────
/** One in five plays dirty, one in ten has a generator. Everybody does their best, or (`mixed`) there are also greedy people, waiters and lazy ones. In a small class robots take the empty seats. */
function whole({ sizes, games, mixed }) {
  const roles = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const habits = mixed ? {} : { HOUSEHOLD: ['smart', 'simple'], PRODUCER: ['clever', 'fair'], GUARDIAN: ['calm'] };
  const rows = [];
  const notes = [];
  for (const n of sizes.map(total)) {
    const [won, bank, habit, dark] = [{}, {}, {}, {}];
    const [work, card, caught] = [[], [], []];
    let [other, seats] = [0, null];
    for (const k of range(games)) {
      const mine = {};
      const g = evening(n, { seed: 7000 + k * 19 + n, crowd: k + 1, habits, after: (game, people) => {
        seats ||= roles.map((x) => game.humanActors().filter((a) => a.role === x).length);
        for (const a of game.humanActors()) {
          const s = game.players.get(a.id).scores[game.level];
          ((habit[`${a.role} ${people.habit(a)}`] ||= {})[game.level] ||= []).push(s.points);
          const m = (mine[a.id] ||= { work: 0, card: 0 });
          for (const l of s.bank.lines) m[['pay', 'fee', 'bet'].includes(l.k) ? 'work' : 'card'] += l.eur;
          if (s.card && s.card.id === 'dirty' && s.card.tricks) caught.push(s.bank.lines.some((l) => l.k === 'caught') ? 1 : 0);
        }
        (dark[game.level] ||= []).push(game.L.cards.rounds.filter((x) => x.dark).length);
      } });
      const list = [...g.players.values()].map((p) => ({ role: p.role, eur: g.bankOf(p), open: g.openBankOf(p) })).sort((a, b) => b.eur - a.eur);
      won[list[0].role] = (won[list[0].role] || 0) + 1;
      if (Math.max(...list.map((x) => x.open)) !== list[0].open) other++;
      for (const x of list) (bank[x.role] ||= []).push(x.eur);
      for (const m of Object.values(mine)) { work.push(m.work); card.push(m.card); }
    }
    rows.push([`${name(seats)} (${seats.map((x) => r((100 * x) / total(seats))).join(' / ')}%)`, ...roles.map((x) => `${r((100 * (won[x] || 0)) / games)}%`), roles.map((x) => eur(10 * r(mean(bank[x]) / 10))).join(' / ')]);
    notes.push(`${n} people: money differs by ${eur(spread(work))} from work and by ${eur(spread(card))} from cards (standard deviation). Another winner on the podium than on the open list in ${r((100 * other) / games)}% of the games. ${r(100 * mean(caught))}% of the cheats are caught. Lights out per level: ${ORDER.map((l) => `${mean(dark[l]).toFixed(1)}`).join(', ')} (Level 1 to 5)`);
    notes.push(...Object.entries(habit).map(([h, by]) => `   ${h.padEnd(20)} points in Level 1 to 5: ${ORDER.map((l) => r(mean(by[l] || []))).join(', ')}`));
  }
  table(['Homes + producers + Guardians, without robots (share of the class)', 'A home wins', 'A producer wins', 'A Guardian wins', 'Average money at the end'], rows);
  console.log(`\n${notes.join('\n')}`);
}

// ───────────── what a host can expect ─────────────
/** Complete games with all kinds of people, also lazy and greedy ones. The numbers are those of the first page of the debrief. */
async function expect({ sizes, games }) {
  const { numbers } = (await BigScreen.open()).GL.host.reveal;
  const DAYS = ['Monday', 'Tuesday', 'Wednesday'];
  const SLOT = ['Night', 'Morning', 'Afternoon', 'Evening'];
  const SUNS = ['🌙', '🌅', '☀️', '🌆'];
  const all = sizes.map((size) => {
    const [seen, dark] = [Object.fromEntries(ORDER.map((l) => [l, []])), Object.fromEntries(ORDER.map((l) => [l, []]))];
    for (const k of range(games)) {
      evening(total(size), { seed: 9000 + k * 17 + total(size), crowd: k + 1, after: (g) => {
        const pub = g.publicView();
        const bills = g.level === 'trade' ? g.L.prod.map((p) => g.L.results[p.id].rows) : [];
        seen[g.level].push({ ...numbers(pub), days: pub.days, alone: mean(bills.map((x) => -x.find((y) => y.icon === '🧍').eur)), repair: mean(bills.map((x) => -total(x.filter((y) => SUNS.includes(y.icon)).map((y) => y.eur)))), day: pub.day, people: pub.actors.length, producers: pub.actors.filter((a) => a.role === 'PRODUCER').length });
        dark[g.level].push(g.L.cards.rounds.filter((x) => x.dark === 'tricks').length);
      } });
    }
    return { size, seen, dark };
  });
  const rows = (id, lines) => {
    console.log(`\n**${LEVELS[id].name}**\n`);
    table(['', ...all.map((x) => `${total(x.size)} students`)], lines.map(([title, f]) => [title, ...all.map((x) => f(x.seen[id], x))]));
  };
  const of = (list, f) => mean(list.map(f).filter((x) => Number.isFinite(x)));
  const share = (list, f) => `${r(100 * mean(list.map((x) => (f(x) ? 1 : 0))))}%`;
  // Gas or import outside the evening: there one more brick made the whole bucket expensive.
  const full = (x) => x.days[0].stacks.slice(0, 3).some((s) => s.gas.acc + s.import > 0);
  const tricks = (id) => ['Lights out because of too many tricks, times per level', (l, x) => mean(x.dark[id]).toFixed(1)];
  rows('market', [
    ['An average home would pay with the old habit', (l) => l[0].bills.map((_, d) => eur(of(l, (x) => x.bills[d].old))).join(' and ')],
    ['Day 1, planned by hand', (l) => eur(of(l, (x) => x.bills[0].now))],
    ['Day 1, too many bricks in one cheap part of the day: how often, and what an average home pays then (and in all other classes)', (l) => `${share(l, full)}, ${eur(of(l.filter(full), (x) => x.bills[0].now))} (${eur(of(l.filter((x) => !full(x)), (x) => x.bills[0].now))})`],
    ['Day 2, homes with a HEMS', (l) => eur(of(l, (x) => x.auto.n && x.auto.bill))],
    ['Day 2, homes without', (l) => eur(of(l, (x) => (x.hand.n ? x.hand.bill : NaN)))],
    ['Gas and import, both days (with the old habit)', (l) => `${r(of(l, (x) => x.gas))} (${r(of(l, (x) => x.gasHabit))}) bricks`], tricks('market')]);
  rows('auction', [
    ...DAYS.map((d, i) => [`${d}: homes with dinner`, (l) => `${r(100 * of(l, (x) => x.rounds[i].dinners / x.homes))}%`]),
    ['Monday: lowest and highest price that a home paid', (l) => `${eur(of(l, (x) => x.rounds[0].low))} and ${eur(of(l, (x) => x.rounds[0].high))}`],
    ...[1, 2].map((i) => [`${DAYS[i]}: the price for everybody`, (l) => eur(of(l, (x) => (x.rounds[i].deals ? x.rounds[i].price : NaN)))]),
    ['Monday: money for the trader', (l) => eur(of(l, (x) => x.gap))],
    ['Wind that was sold, and the part that never came', (l) => `${of(l, (x) => x.wind.sold).toFixed(1)} and ${of(l, (x) => x.wind.late).toFixed(1)} bricks`], tricks('auction')]);
  rows('balance', [
    ...SLOT.map((s, i) => [`${s}: solved by the producers themselves`, (l) => `${r(100 * of(l, (x) => (x.rows[i].dir ? Math.min(1, x.rows[i].started / x.rows[i].need) : NaN)))}%`]),
    ...SLOT.map((s, i) => [`${s}: the price of help (and how often nobody had to help)`, (l) => `${eur(of(l, (x) => (x.rows[i].left ? x.rows[i].pay : NaN)))} (${share(l, (x) => x.rows[i].dir && !x.rows[i].left)})`]),
    ['Emergency power', (l) => `${of(l, (x) => x.emergency).toFixed(1)} bricks`], tricks('balance')]);
  rows('trade', [
    ['In how many deals is one player?', (l) => (of(l, (x) => (2 * x.deals) / x.people)).toFixed(1)],
    ['Average price between players', (l) => eur(of(l, (x) => x.price))],
    ['A producer pays for all repairs (and alone)', (l) => `${eur(of(l, (x) => x.repair))} (${eur(of(l, (x) => x.alone))})`],
    ['A missing brick, repaired in advance', (l) => eur(of(l, (x) => x.early.eur / x.early.bricks))],
    ['The same in The Broken Promise, at the last minute', (l) => eur(of(l, (x) => x.late.eur / x.late.bricks))],
    ['Bricks that were too late', (l) => of(l, (x) => x.missed).toFixed(1)],
    ['Emergency bricks of the Guardian: bought, and missing at a bad moment', (l) => `${of(l, (x) => x.booked).toFixed(1)} and ${of(l, (x) => x.needed).toFixed(1)}`], tricks('trade')]);
  rows('race', [
    ...range(7).map((i) => [`Race ${i + 1}: needed, came, and the best price`, (l) => `${r(of(l, (x) => (x.races[i] ? x.races[i].need : NaN)))}, ${r(of(l, (x) => (x.races[i] ? x.races[i].got : NaN)))}, ${eur(of(l, (x) => (x.races[i] && x.races[i].got ? x.races[i].price : NaN)))}`]),
    ['The cable got too hot, times per level', (l) => of(l, (x) => x.dark).toFixed(1)],
    ['The factory had to help: how often, and how many bricks', (l) => `${share(l, (x) => x.factory)}, ${of(l, (x) => x.factory).toFixed(1)}`],
    ['Everybody pays for all help', (l) => eur(of(l, (x) => x.fee))], tricks('race')]);
}

// ───────────── the list of tables ─────────────
const both = [[18, 9, 3], [8, 4, 1]];
const TABLES = {
  hems: { does: hems, about: 'The HEMS on day 2 of The Sunny Bargain', sizes: [[2, 1, 1], [3, 2, 1], [6, 3, 1], [12, 6, 2], [18, 9, 3]], games: 10 },
  flag: { does: flag, about: 'How often the Guardian has to look at the peak', sizes: [[3, 2, 1], [8, 4, 1], [12, 6, 2]], games: 60 },
  chicken: { does: chicken, about: 'The Broken Promise: own gas or wait?', sizes: [[8, 4]], games: 24 },
  price: { does: price, about: 'The Broken Promise: how fast should the Guardian move the price?', sizes: [[4, 2], [8, 4], [12, 6], [18, 9]], games: 20 },
  trade: { does: trade, about: 'The Fix-It Shop: strategies of every role', sizes: both, games: 40 },
  auction: { does: auction, about: 'The Blind Auction: which number is best?', sizes: [[3, 2, 1], [8, 4, 1], [18, 9, 3]], games: 200 },
  race: { does: race, about: 'Rush Hour: at which price do you help, and how many places does the Guardian open?', sizes: [[3, 2, 1], [8, 4, 1], [18, 9, 3]], games: 40 },
  cards: { does: cards, about: 'The secret cards: what every card brings', sizes: [[13, 7]], games: 300 },
  learn: { does: learn, about: 'The secret cards, with players who learn', sizes: [[5, 3], [13, 7], [18, 9]], games: 1500 },
  expect: { does: expect, about: 'What a host can expect: the tables of the host guides', sizes: [[6], [13], [30]], games: 60 },
  whole: { does: whole, about: 'Complete games: who wins? With --mixed also people who are greedy or lazy', sizes: [[6], [20]], games: 20 },
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (key) => (args.includes(key) ? args[args.indexOf(key) + 1] : null);
  const what = TABLES[args[0]];
  if (!what) {
    console.log(`npm run measure -- TABLE [--class 8,20 or 8+4+1] [--games N]\n\n${Object.entries(TABLES).map(([k, x]) => `  ${k.padEnd(9)}${x.about}`).join('\n')}`);
    process.exit(args.length ? 1 : 0);
  }
  const sizes = option('--class') ? option('--class').split(',').map((x) => (x.includes('+') ? x.split('+').map(Number) : ['cards', 'learn', 'whole', 'expect'].includes(args[0]) ? [Number(x), 0] : seatsOf(Number(x)))) : what.sizes;
  const games = Number(option('--games')) || what.games;
  console.log(`${what.about}\n${games} ${games === 1 ? 'game' : 'games'} per number\n`);
  await what.does({ sizes, games, mixed: args.includes('--mixed') });
}
