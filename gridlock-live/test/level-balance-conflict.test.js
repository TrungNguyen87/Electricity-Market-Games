// "The Broken Promise" is a conflict: producers against each other (who starts the expensive generator, and who waits for the others?), homes against
// producers (every euro for a helper is paid by a producer) and the Guardian in between (patience against the clock). A good conflict has no
// strategy that is always the best. That is what this file measures, with complete days in classes of different sizes.
import { check, assert, total, range, Table } from './kit.js';
import { promise as play, PLANT, human } from './measure.mjs';
import { BALANCE, LIGHTS_OUT } from '../server/rules.js';
import { makeRng } from '../server/random.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const { own, wait, coin, think } = PLANT;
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
