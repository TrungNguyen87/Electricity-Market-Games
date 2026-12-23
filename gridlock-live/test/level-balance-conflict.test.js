// "The Broken Promise" is a conflict: producers against each other (who starts the expensive generator, and who waits for the others?), homes against
// producers (every euro for a helper is paid by a producer) and the Guardian in between (patience against the clock). A good conflict has no
// strategy that is always the best. That is what this file measures, with complete days in classes of different sizes.
import { check, assert, total, range, Table } from './kit.js';
import { BALANCE, LIGHTS_OUT } from '../server/rules.js';
import { unitOf } from '../server/balance.js';
import { makeRng } from '../server/random.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const helpful = (t, d, p) => d.price >= d.tagOf(t.seat(p)); // joins at once when the price is good enough
/** People need 1.5 to 4.5 seconds to see the new price and to decide. */
const human = () => {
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
 * Plays The Broken Promise `days` times. First producer: `me`, the others: `rest` (both: (day, rng) -> bricks). Returns the averages:
 * points and euros of the first producer, euros per home and per producer (with what lights out costs), blackouts, points of the Guardian.
 */
function play({ homes = 12, producers = 6, me, rest = me, help = helpful, days = 12, guard = null }) {
  const out = { points: 0, eur: 0, homes: 0, producers: 0, blackouts: 0, guardian: 0 };
  for (const seed of range(days)) {
    const rng = makeRng(seed * 31 + 7);
    const t = new Table({ homes, producers, guardians: guard ? 1 : 0, seed, settings: { auto: true, cards: false } }).start('balance').to('LIVE');
    const d = t.day;
    for (let n = 0; !d.done && n < 5000; n++) {
      if (d.dir && d.stage === 'own') for (const p of t.plants) if (d.stage === 'own' && !d.choice.has(p.id)) t.say(p, act('choose', { n: (p === t.plants[0] ? me : rest)(d, rng) }));
      if (d.stage === 'help') for (const p of t.homes) if (d.stage === 'help' && !d.helps.some((h) => h.id === p.id) && help(t, d, p)) t.say(p, act('help'));
      if (guard && d.stage === 'help' && guard(d, t.now)) t.say(t.guards[0], act('price'));
      t.wait(450);
    }
    assert.ok(d.done, 'the day ends');
    t.until(() => t.g.phase === 'RESULTS');
    const r = t.g.L.results;
    const lost = (p) => total(r[p.id].bank.lines.filter((l) => l.k === 'dark').map((l) => l.eur));
    const mean = (list) => total(list.map((p) => r[p.id].net + lost(p))) / list.length / days;
    out.points += r[t.plants[0].id].points / days;
    out.eur += r[t.plants[0].id].net / days;
    out.homes += mean(t.homes);
    out.producers += mean(t.plants);
    out.blackouts += d.blackouts / days;
    if (guard) out.guardian += r[t.guards[0].id].points / days;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(v * 10) / 10]));
}
const own = (d) => d.max;
const wait = () => 0;
const coin = (d, rng) => range(d.max).filter(() => rng() < 0.5).length;
/** What will help cost when the others start half of what they can? More than my own generator: start it. */
const think = (d) => {
  const rest = Math.max(0, Math.round(d.need - 0.5 * (d.producers.length - 1) * d.max));
  const price = rest ? d.fairPrice(rest) ?? 150 : d.prices[0];
  return price > unitOf(d.dir) ? d.max : 0;
};
const say = (x) => `${Math.round(x.points)} points and €${Math.round(x.eur)}`;

console.log('The Broken Promise: producers against each other');
for (const [homes, producers] of [[8, 4], [18, 9]]) {
  await check(`${homes} homes, ${producers} producers: when all others repair it pays to wait, when all others wait it pays to repair`, () => {
    const lazy = play({ homes, producers, me: wait, rest: own });
    const dumb = play({ homes, producers, me: own, rest: own });
    assert.ok(lazy.points > dumb.points + 25 && lazy.eur > dumb.eur + 50, `the others repair. Waiting: ${say(lazy)}. Repairing: ${say(dumb)}`);
    const hero = play({ homes, producers, me: own, rest: wait });
    const sheep = play({ homes, producers, me: wait, rest: wait });
    assert.ok(hero.points > sheep.points + 25 && hero.eur > sheep.eur + 50, `the others wait. Repairing: ${say(hero)}. Waiting: ${say(sheep)}`);
  });
}
await check('next to unpredictable others, thinking about the hour beats always repairing and always waiting', () => {
  const clever = play({ me: think, rest: coin, days: 18 });
  const always = play({ me: own, rest: coin, days: 18 });
  const never = play({ me: wait, rest: coin, days: 18 });
  assert.ok(clever.points > always.points + 8 && clever.points > never.points + 4, `thinking: ${say(clever)}. Always own: ${say(always)}. Always wait: ${say(never)}`);
  assert.ok(clever.eur > always.eur && clever.eur > never.eur);
});
await check('if everybody hopes for the others, all producers are poorer than if everybody repairs', () => {
  const all = play({ me: own });
  const none = play({ me: wait });
  assert.ok(none.producers < all.producers - 40, `everybody waits: €${none.producers}. Everybody repairs: €${all.producers}`);
});

console.log('The Broken Promise: homes against producers');
await check('what is bad for producers is good for homes: an expensive evening pays the helpers', () => {
  const all = play({ me: own });
  const none = play({ me: wait });
  assert.ok(none.homes > all.homes + 10, `homes earn €${none.homes} when producers wait and €${all.homes} when they repair`);
});
await check('a home that waits for a higher price often finds the problem solved by the neighbours', () => {
  const earn = (extra) => {
    let eur = 0;
    for (const seed of range(16)) {
      const t = new Table({ homes: 12, producers: 6, guardians: 0, seed, settings: { auto: true, cards: false } }).start('balance').to('LIVE');
      const d = t.day;
      const rng = makeRng(seed * 31 + 7);
      for (let n = 0; !d.done && n < 5000; n++) {
        if (d.dir && d.stage === 'own') for (const p of t.plants) if (d.stage === 'own' && !d.choice.has(p.id)) t.say(p, act('choose', { n: coin(d, rng) }));
        if (d.stage === 'help') t.homes.forEach((p, i) => { if (d.stage === 'help' && !d.helps.some((h) => h.id === p.id) && d.price >= d.tagOf(t.seat(p)) + (i ? 0 : extra)) t.say(p, act('help')); });
        t.wait(450);
      }
      eur += total(d.hm.get(t.homes[0].id).bills.map((b) => b.total)) / 16;
    }
    return eur;
  };
  const fair = earn(0);
  const greedy = earn(40);
  assert.ok(fair > greedy, `joins at its own tag: €${Math.round(fair)}. Waits for €40 more: €${Math.round(greedy)}`);
});

console.log('The Broken Promise: the Guardian between patience and the clock');
await check('raising the price as fast as possible costs points, never touching it costs even more, and calm steps win', () => {
  const calm = play({ me: coin, help: human(), guard: (d, now) => now - d.priceAt > 4500 && !d.atLimit });
  const hasty = play({ me: coin, help: human(), guard: (d) => !d.atLimit });
  const asleep = play({ me: coin, help: human(), guard: () => false });
  assert.ok(calm.guardian > hasty.guardian + 8, `calm ${calm.guardian}, hasty ${hasty.guardian}`);
  assert.ok(calm.guardian > asleep.guardian + 30, `calm ${calm.guardian}, asleep ${asleep.guardian}`);
});
await check('when nobody repairs and nobody helps, the lights go out for everybody', () => {
  const dark = play({ me: wait, help: () => false, days: 6 });
  assert.ok(dark.blackouts >= 1, `${dark.blackouts} blackouts a day`);
  assert.ok(dark.homes <= -LIGHTS_OUT && dark.producers <= -LIGHTS_OUT, `a home loses €${-dark.homes}`);
  assert.ok(BALANCE.prices.short[3] > BALANCE.gas, 'the last price step is higher than the price of an own generator');
});
