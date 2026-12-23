// The secret cards (server/cards.js): play fair, play dirty, or bet on the dark. The rules, the money, the hunt, and the question
// that matters for the game: is there really no card that is always the best?
import { check, assert, total, range, Table, ORDER, LEVELS } from './kit.js';
import { SecretCards, limitFor, paidBy, worthOf } from '../server/cards.js';
import { CARDS, LIGHTS_OUT } from '../server/rules.js';
import { makeRng } from '../server/random.js';
import { Phone, BigScreen, ControlScreen } from './screens.js';

/** A table with only cards: n homes and producers, and some Guardians. */
function group(n, guards = 1, { seed = 1, human = true } = {}) {
  const players = range(n).map((i) => ({ id: `p${i}`, name: `P${i}`, role: i % 3 ? 'HOUSEHOLD' : 'PRODUCER', human }));
  const gs = range(guards).map((i) => ({ id: `g${i}`, name: `G${i}`, role: 'GUARDIAN', human: true }));
  const log = [];
  const c = new SecretCards({ players, guards: gs, rng: makeRng(seed), log: (...a) => log.push(a) });
  return { c, players, gs, log, all: [...players, ...gs] };
}
const eur = (c, a) => total(c.lines(a).map((l) => l.eur));
const line = (c, a, k) => (c.lines(a).find((l) => l.k === k) || { eur: 0 }).eur;
/** The first `n` players play dirty in one round (after the clean round). */
function cheat({ c, players }, n, price = 100, more = {}) {
  if (!c.rounds.length) c.endRound({ round: 0, price });
  players.slice(0, n).forEach((p) => { if (c.card.get(p.id) !== 'dirty') c.choose(p, 'dirty'); c.use(p, true); });
  return c.endRound({ round: c.rounds.length, price, ...more });
}

console.log('cards: the rules');
await check('the grid can take about one trick per five players, and always at least two', () => {
  assert.deepEqual([6, 10, 14, 20, 27, 30].map(limitFor), [2, 2, 3, 4, 5, 6]);
});
await check('a trick is worth two bricks at the price of the moment, between €60 and €200', () => {
  assert.deepEqual([0, 60, 137.4, 200, 900].map(worthOf), [60, 60, 137, 200, 200]);
});
await check('everybody starts with "play fair", and only the three cards exist', () => {
  const { c, players } = group(6);
  assert.ok(players.every((p) => c.card.get(p.id) === 'fair'));
  for (const x of ['cheat', '', null, undefined, '__proto__', 1]) assert.match(c.choose(players[0], x), /three cards/);
  assert.match(c.use(players[0], true), /play fair/);
  assert.equal(c.choose(players[0], 'dirty'), null);
  assert.equal(c.use(players[0], true), null);
  assert.equal(c.choose(players[0], 'generator'), null);
  assert.equal(c.armed.size, 0, 'another card starts clean');
});
await check('the first round of a level is always clean', () => {
  const g = group(6);
  g.c.choose(g.players[0], 'dirty');
  g.c.use(g.players[0], true);
  const r = g.c.endRound({ round: 0, price: 100 });
  assert.equal(r.count, 0);
  assert.equal(line(g.c, g.players[0], 'tricks'), 0);
  assert.equal(g.c.armed.size, 0, 'and it does not wait for the next round');
});

console.log('cards: the money');
await check('one trick: the cheat earns it, and all other players pay it together', () => {
  const g = group(9);
  cheat(g, 1, 100);
  assert.equal(line(g.c, g.players[0], 'tricks'), 100);
  assert.deepEqual([...g.players.slice(1), ...g.gs].map((p) => line(g.c, p, 'others')), Array(9).fill(-11));
  assert.ok(Math.abs(total(g.all.map((a) => eur(g.c, a)))) <= 9, 'nothing is made or lost, apart from rounding');
});
await check('as many tricks as the grid can take is fine; one more and the lights go out: no trick pays, and everybody loses €100', () => {
  const g = group(14);
  assert.equal(cheat(g, g.c.limit, 120).dark, null);
  const r = cheat(g, g.c.limit + 1, 120);
  assert.deepEqual([r.dark, r.worth], ['tricks', 0]);
  assert.equal(line(g.c, g.players[0], 'tricks'), 120, 'only the first round paid');
  assert.ok(g.all.every((a) => line(g.c, a, 'dark') === -LIGHTS_OUT));
  assert.ok(g.log.some((x) => /LIGHTS OUT/.test(x[2])));
});
await check('the generator: €75 per round; in the dark it earns €100 while the others lose €100', () => {
  const g = group(14);
  const gen = g.players[13];
  g.c.choose(gen, 'generator');
  g.c.endRound({ round: 0, price: 100 });
  g.c.use(gen, true);
  cheat(g, 1);
  assert.equal(line(g.c, gen, 'rent'), -CARDS.generator);
  g.c.use(gen, true);
  cheat(g, g.c.limit + 1);
  assert.equal(line(g.c, gen, 'rent'), -2 * CARDS.generator);
  assert.equal(line(g.c, gen, 'runs'), CARDS.generatorWin);
  assert.equal(line(g.c, gen, 'dark'), 0);
});
await check('a blackout that nobody caused with a trick also counts: tricks bring nothing, and generators run', () => {
  const g = group(10);
  g.c.choose(g.players[9], 'generator');
  g.c.endRound({ round: 0, price: 100 });
  g.c.use(g.players[9], true);
  const r = cheat(g, 1, 100, { dark: 'power' });
  assert.deepEqual([r.dark, r.worth, g.c.darkCount], ['power', 0, 1]);
  assert.equal(line(g.c, g.players[9], 'runs'), CARDS.generatorWin);
  assert.equal(line(g.c, g.players[1], 'dark'), -LIGHTS_OUT);
  assert.equal(g.c.over, false, 'and the cards go on: nobody did this');
  assert.equal(cheat(g, 1, 100).count, 1);
});
await check('too many tricks: from then on everybody watches, and nobody can use a card any more in this level', () => {
  const g = group(14);
  const gen = g.players[13];
  g.c.choose(gen, 'generator');
  cheat(g, g.c.limit, 100);
  assert.equal(g.c.over, false);
  g.c.use(gen, true);
  cheat(g, g.c.limit + 1, 100);
  assert.deepEqual([g.c.over, g.c.view().over, g.c.runsOf(gen.id)], [true, true, [true]]);
  const before = g.all.map((a) => eur(g.c, a));
  for (const p of [g.players[0], gen]) assert.match(g.c.use(p, true), /no more cards in this level/);
  const quiet = g.c.endRound({ round: 3, price: 200 });
  assert.deepEqual([quiet.count, quiet.dark, g.c.tips.length], [0, null, 2]);
  assert.deepEqual(g.all.map((a) => eur(g.c, a)), before, 'a round in which the cards cost nothing');
  g.c.endRound({ round: 4, price: 200, dark: 'cable' });
  const lost = (a) => total(g.c.lines(a).filter((l) => l.k === 'dark').map((l) => l.eur));
  assert.ok(g.all.every((a) => lost(a) === (a === gen ? -LIGHTS_OUT : -2 * LIGHTS_OUT)), 'the lights can still go out for another reason, and then no generator runs');
});
await check('robots stop too after too many tricks', () => {
  let dark = 0;
  for (const seed of range(60)) {
    const g = group(20, 1, { seed, human: false });
    g.players.forEach((p) => g.c.card.set(p.id, 'dirty'));
    range(8).forEach((round) => g.c.endRound({ round, price: 100 }));
    const at = g.c.rounds.findIndex((r) => r.dark);
    if (at < 0) continue;
    dark++;
    assert.ok(g.c.rounds.slice(at + 1).every((r) => !r.count && !r.dark));
  }
  assert.ok(dark > 50);
});
await check('the bill and the screens tell why the lights went out: one line for every reason', () => {
  const g = group(10);
  cheat(g, 0, 100, { dark: 'power', missing: 3 });
  cheat(g, 0, 100, { dark: 'cable', missing: 1 });
  cheat(g, g.c.limit + 1, 100, { dark: 'power' });
  g.c.endRound({ round: 4, price: 100, dark: 'power', missing: 2 });
  const dark = g.c.lines(g.players[9]).filter((l) => l.k === 'dark');
  assert.deepEqual(dark.map((l) => [l.text, l.eur]), [
    ['Lights out: too many tricks', -LIGHTS_OUT], ['Lights out: not enough power (2×)', -2 * LIGHTS_OUT], ['Lights out: the cable got too hot', -LIGHTS_OUT],
  ]);
  assert.deepEqual(g.c.view().rounds.map((r) => [r.dark, r.missing]), [[null, 0], ['power', 3], ['cable', 1], ['tricks', 0], ['power', 2]]);
});
await check('what the tricks cost somebody who never played one: the share in every trick, and the nights without light', () => {
  const g = group(11);
  cheat(g, 2, 100); // two tricks of €100, paid by the eleven others (everybody but the one who played it)
  assert.equal(g.c.stats().honest, 18);
  assert.equal(line(g.c, g.players[10], 'others'), -18);
  cheat(g, g.c.limit + 1);
  assert.equal(g.c.stats().honest, 18 + LIGHTS_OUT);
  cheat(g, 0, 100, { dark: 'power' });
  assert.equal(g.c.stats().honest, 18 + LIGHTS_OUT, 'a real shortage is nobody’s trick');
});
await check('nobody played dirty: €50 for everybody', () => {
  const g = group(8);
  range(4).forEach((round) => g.c.endRound({ round, price: 100 }));
  assert.ok(g.all.every((a) => eur(g.c, a) === CARDS.clean));
});

console.log('cards: tips');
await check('after every round with tricks there is one tip: four or five names, never everybody, and at least one of them did it', () => {
  for (const n of [6, 12, 20, 30]) for (const seed of range(40)) {
    const g = group(n, 1, { seed });
    cheat(g, 0);
    assert.equal(g.c.tips.length, 0, 'no trick, no tip');
    cheat(g, 1);
    cheat(g, 1 + (seed % (g.c.limit + 1))); // also when the lights go out
    assert.equal(g.c.tips.length, 2);
    for (const tip of g.c.tips) {
      assert.ok(tip.ids.length >= 4 && tip.ids.length <= 5 && tip.ids.length < n && new Set(tip.ids).size === tip.ids.length);
      assert.ok(tip.ids.some((id) => g.c.tricksOf(id).length));
    }
  }
});
await check('somebody who cheats alone in every round is in every tip: easy to find', () => {
  for (const seed of range(40)) {
    const g = group(27, 1, { seed });
    range(3).forEach(() => cheat(g, 1));
    const [first, second] = g.c.suspects();
    assert.deepEqual([first.id, first.tips], ['p0', 3]);
    assert.ok(second.tips <= 3);
  }
});

console.log('cards: the hunt');
await check('caught: all trick money back and €200 on top; the Guardian earns €50, who pointed right €25, and fair players share the fine', () => {
  const g = group(9);
  cheat(g, 1, 150);
  g.c.choose(g.players[8], 'generator'); // not fair, so no share
  g.c.startHunt();
  assert.equal(g.c.point(g.players[1], 'p0'), null);
  assert.equal(g.c.point(g.players[2], 'p3'), null);
  assert.equal(g.c.inspect(g.gs[0], 'p0'), null);
  assert.equal(line(g.c, g.players[0], 'caught'), -150 - CARDS.fine);
  assert.equal(eur(g.c, g.players[0]), -CARDS.fine, 'cheating and being caught costs exactly the fine');
  assert.equal(line(g.c, g.gs[0], 'reward'), CARDS.reward);
  assert.equal(line(g.c, g.players[1], 'finder'), CARDS.finder);
  assert.equal(line(g.c, g.players[2], 'finder'), 0);
  assert.equal(line(g.c, g.players[3], 'share'), Math.round(350 / 8), 'seven fair players and the Guardian');
  assert.equal(line(g.c, g.players[8], 'share'), 0);
  assert.match(g.c.point(g.players[1], 'p4'), /caught already. Well done/, 'one finger, one reward');
  assert.match(g.c.point(g.players[3], 'p0'), /caught already: point at somebody else/, 'that money would be too easy');
});
await check('an innocent player gets €25 from the Guardian who inspected it; one cheat pays for two of those mistakes, so inspecting is worth it', () => {
  assert.ok(CARDS.reward >= 2 * CARDS.wrong);
  const g = group(9);
  cheat(g, 1);
  g.c.startHunt();
  g.c.inspect(g.gs[0], 'p5');
  assert.equal(line(g.c, g.players[5], 'innocent'), CARDS.wrong);
  assert.equal(line(g.c, g.gs[0], 'wrong'), -CARDS.wrong);
});
await check('who may do what during the hunt', () => {
  const g = group(9);
  cheat(g, 1);
  assert.match(g.c.point(g.players[1], 'p0'), /over/, 'not before it starts');
  g.c.startHunt();
  assert.match(g.c.point(g.players[1], 'p1'), /yourself/);
  assert.match(g.c.point(g.players[1], 'g0'), /home or a producer/);
  assert.match(g.c.point(g.players[1], 'nobody'), /home or a producer/);
  assert.match(g.c.point(g.gs[0], 'p1'), /inspect/);
  assert.match(g.c.inspect(g.players[1], 'p0'), /Only a Guardian/);
  assert.match(g.c.inspect(g.gs[0], 'g0'), /home or a producer/);
  assert.equal(g.c.inspect(g.gs[0], 'p2'), null);
  assert.match(g.c.inspect(g.gs[0], 'p0'), /no inspection left/);
  g.c.endHunt();
  assert.match(g.c.inspect(g.gs[0], 'p0'), /over/);
  assert.match(g.c.point(g.players[1], 'p0'), /over/);
});
await check('nothing found: all fingers at that player are free again, also to point there once more', () => {
  const g = group(12);
  cheat(g, 1);
  g.c.startHunt();
  range(6).forEach((i) => g.c.point(g.players[i + 1], i < 4 ? 'p7' : 'p8'));
  g.c.inspect(g.gs[0], 'p7');
  assert.deepEqual([g.c.points.size, g.c.votesFor('p7'), g.c.votesFor('p8')], [2, 0, 2]);
  assert.equal(g.c.point(g.players[1], 'p7'), null, 'who does not believe the Guardian');
  assert.equal(g.c.point(g.players[2], 'p9'), null);
});

console.log('cards: the class can inspect too');
/** The first `fingers` innocent players point at `id`, and then the hunt is over. */
const everybodyAt = (g, id, fingers) => { g.players.filter((p) => p.id !== id && p.id !== 'p0').slice(0, fingers).forEach((p) => assert.equal(g.c.point(p, id), null)); g.c.endHunt(); };
await check('one third of the homes and producers points at the same player: then the class inspects that one itself', () => {
  assert.deepEqual([4, 6, 8, 12, 27, 30].map((n) => group(n).c.fingers), [2, 2, 3, 4, 9, 10]);
  const small = group(12);
  small.players.forEach((p, i) => { p.human = i < 7; });
  assert.equal(small.c.fingers, 3, 'robots cannot point');
  small.players[0].away = small.players[1].away = true;
  assert.equal(small.c.fingers, 3, 'a phone that fell asleep still counts: the number does not move while the class is talking');
  small.players[0].here = false;
  assert.equal(small.c.fingers, 2, 'a phone that was off the whole level does not count');
  small.players.forEach((p, i) => { p.human = i < 2; });
  assert.equal(small.c.fingers, 2, 'one finger is never enough');
  for (const [fingers, caught] of [[3, false], [4, true]]) {
    const g = group(12);
    cheat(g, 1, 150);
    g.c.startHunt();
    everybodyAt(g, 'p0', fingers);
    assert.equal(g.c.caught('p0'), caught, `${fingers} of 12 fingers`);
    if (!caught) continue;
    assert.equal(line(g.c, g.players[0], 'caught'), -150 - CARDS.fine);
    assert.equal(line(g.c, g.players[1], 'finder'), CARDS.finder);
    assert.equal(line(g.c, g.gs[0], 'reward'), 0, 'the Guardian looked the other way, and earns nothing');
    assert.deepEqual(g.c.view().hunt.picks.map((p) => [p.by, p.name, p.caught]), [[null, 'P0', true]]);
  }
});
await check('the class is wrong: the innocent player gets €25, and everybody who pointed there pays that together', () => {
  const g = group(12);
  cheat(g, 1);
  g.c.startHunt();
  everybodyAt(g, 'p5', 5);
  assert.equal(line(g.c, g.players[5], 'innocent'), CARDS.wrong);
  assert.deepEqual(g.players.map((p) => line(g.c, p, 'accused')), [0, -5, -5, -5, -5, 0, -5, 0, 0, 0, 0, 0]);
  assert.equal(g.c.viewFor(g.players[1]).accused, 5);
});
await check('a draw goes to who is in more tips; still a draw: the class does not agree, and inspects nobody', () => {
  const draw = (tips) => {
    const g = group(12);
    cheat(g, 1);
    g.c.tips = tips;
    g.c.startHunt();
    range(8).forEach((i) => g.c.point(g.players[i + 4], i < 4 ? 'p0' : 'p2'));
    g.c.endHunt();
    return g.c.picks.map((p) => p.id);
  };
  assert.deepEqual(draw([{ round: 1, ids: ['p0', 'p3'] }]), ['p0']);
  assert.deepEqual(draw([{ round: 1, ids: ['p0', 'p2'] }]), []);
});
await check('hush money comes out when the class inspects the same player: the cheat is caught, and the Guardian loses €300 and gets nothing', () => {
  const g = group(12);
  cheat(g, 1, 100);
  g.c.choose(g.gs[0], 'dirty');
  g.c.startHunt();
  g.c.inspect(g.gs[0], 'p0');
  assert.equal(line(g.c, g.gs[0], 'hush'), CARDS.hush);
  everybodyAt(g, 'p0', 6);
  assert.deepEqual([line(g.c, g.gs[0], 'hush'), line(g.c, g.gs[0], 'scandal'), line(g.c, g.gs[0], 'reward')], [0, -CARDS.scandal, 0]);
  assert.deepEqual([line(g.c, g.players[0], 'hush'), line(g.c, g.players[0], 'caught')], [0, -100 - CARDS.fine]);
  assert.equal(g.c.viewFor(g.players[0]).inspected, 'caught');
  assert.equal(g.c.viewFor(g.gs[0]).picks[0].result, 'exposed');
  assert.equal(g.c.view().hunt.scandal, true);
});
await check('the same cheat pays the same Guardian again: then everything comes out, as if the class had found it', () => {
  for (const seed of range(20)) {
    const g = group(12, 2, { seed });
    g.c.paid = new Set([paidBy('g0', 'p0')]); // in an earlier level
    cheat(g, 2, 100);
    g.gs.forEach((x) => g.c.choose(x, 'dirty'));
    assert.deepEqual(g.gs.map((x) => g.c.viewFor(x).paid), [['p0'], []], 'only this Guardian knows it');
    assert.deepEqual(g.c.viewFor(g.players[0]).paid, []);
    g.c.startHunt();
    g.c.inspect(g.gs[0], 'p0');
    g.c.inspect(g.gs[1], 'p1');
    assert.deepEqual(g.c.view().hunt.picks.map((p) => p.caught), [false, false], 'until the end of the hunt nobody else knows');
    g.c.endHunt();
    assert.deepEqual([line(g.c, g.gs[0], 'hush'), line(g.c, g.gs[0], 'scandal'), line(g.c, g.gs[0], 'reward')], [0, -CARDS.scandal, 0]);
    assert.deepEqual([line(g.c, g.players[0], 'hush'), line(g.c, g.players[0], 'caught')], [0, -100 - CARDS.fine]);
    assert.equal(g.c.viewFor(g.gs[0]).picks[0].result, 'again');
    assert.deepEqual(g.c.view().hunt.picks.filter((p) => p.caught).map((p) => [p.name, p.by, p.paper]), [['P0', null, true]]);
    assert.equal(line(g.c, g.gs[1], 'hush'), CARDS.hush, 'for the other Guardian it was the first time');
    assert.equal(g.c.caught('p1'), false);
  }
  const fair = group(12);
  fair.c.paid = new Set([paidBy('g0', 'p0')]);
  cheat(fair, 1, 100);
  fair.c.startHunt();
  fair.c.inspect(fair.gs[0], 'p0');
  fair.c.endHunt();
  assert.deepEqual([line(fair.c, fair.gs[0], 'reward'), line(fair.c, fair.gs[0], 'scandal')], [CARDS.reward, 0], 'an honest Guardian just catches a cheat');
});
await check('the game remembers who paid whom, the phone of that Guardian warns, and a level that is played again does not count twice', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 5 });
  const [friend, guard] = [t.homes[0], t.guards[0]];
  const text = (p) => new Phone().show(t.pub(), t.me(p)).replace(/<[^>]+>/g, ' ');
  const level = (id, warned) => {
    if (id === 'auction') t.start(id);
    t.say(guard, { t: 'card', card: 'dirty' });
    t.say(friend, { t: 'card', card: 'dirty' });
    while (t.g.trickRound() !== 1) t.next();
    assert.equal(t.say(friend, { t: 'use' }), null);
    t.to('HUNT').wait(CARDS.listenMs + 1000);
    assert.deepEqual(t.me(guard).cards.paid, warned ? [friend.id] : []);
    assert.equal(/paid you before/.test(text(guard)), warned, `${id}: on the phone of the Guardian`);
    assert.ok(!/paid you before/.test(text(friend)));
    assert.equal(t.say(guard, { t: 'inspect', id: friend.id }), null);
    t.next();
    assert.equal(t.cards.caught(friend.id), warned);
    t.to('RESULTS');
  };
  level('auction', false);
  t.g.restartLevel();
  level('the same level again', false);
  t.g.setupLevel('balance');
  level('balance', true);
});
await check('a Guardian who protects a friend does not help him much: the class still finds him', () => {
  let found = 0;
  for (const seed of range(60)) {
    const g = group(12, 1, { seed });
    range(3).forEach(() => cheat(g, 1));
    g.c.startHunt();
    const rng = makeRng(seed + 99);
    const point = () => g.players.forEach((p) => { // most people believe the tips, some have their own idea
      if (g.c.points.has(p.id)) return;
      const list = g.c.suspects().filter((s) => s.id !== p.id);
      g.c.point(p, (rng() < 0.6 ? list[0] : rng.pick(list.slice(0, 5))).id);
    });
    point();
    g.c.inspect(g.gs[0], g.c.suspects().find((s) => s.id !== 'p0').id); // anybody else
    point();
    g.c.endHunt();
    found += g.c.caught('p0');
  }
  assert.ok(found >= 50, `${found} of 60`);
});
await check('one inspection by the class per hunt, and the hunt is settled when no inspection is left and all fingers are up', () => {
  const g = group(9);
  cheat(g, 2);
  g.c.startHunt();
  g.players.forEach((p, i) => g.c.point(p, i < 5 ? 'p7' : 'p0'));
  assert.equal(g.c.settled, false, 'the Guardian can still inspect');
  g.c.inspect(g.gs[0], 'p7');
  assert.equal(g.c.settled, false, 'five fingers are free again');
  g.players.slice(0, 5).forEach((p) => g.c.point(p, p.id === 'p1' ? 'p0' : 'p1'));
  assert.equal(g.c.settled, true);
  g.c.endHunt();
  g.c.endHunt();
  assert.deepEqual(g.c.picks.map((p) => [p.by, p.id]), [['g0', 'p7'], ['class', 'p0']]);
});

console.log('cards: Guardians');
await check('one inspection per twelve players, shared by the Guardians, and twice as many after a collapse', () => {
  assert.deepEqual([[6, 1], [14, 1], [27, 1], [27, 3], [30, 2]].map(([n, k]) => group(n, k).c.perGuard), [1, 1, 2, 1, 1]);
  const g = group(14);
  cheat(g, g.c.limit + 1);
  assert.equal(g.c.perGuard, 2);
});
await check('who leaves the game takes the finger along: never more fingers than people', () => {
  const g = group(8, 1);
  cheat(g, 1);
  g.c.startHunt();
  for (const p of g.players.slice(0, 6)) g.c.point(p, p.id === 'p7' ? 'p6' : 'p7');
  for (const p of g.players.slice(0, 2)) p.human = false; // the host removed them: robots do not point
  const { hunt } = g.c.view();
  assert.deepEqual([hunt.pointed, hunt.people], [4, 6]);
});
await check('a robot that takes the seat of a dirty Guardian is honest, like every robot Guardian', () => {
  const t = new Table({ homes: 4, producers: 2, guardians: 1 }).start('balance').to('LIVE');
  assert.equal(t.say(t.guards[0], { t: 'card', card: 'dirty' }), null);
  assert.equal(t.say(t.homes[0], { t: 'card', card: 'dirty' }), null);
  while (t.day.slot === 0) t.next();
  assert.equal(t.say(t.homes[0], { t: 'use' }), null);
  t.to('HUNT');
  t.g.kick(t.guards[0].id);
  t.next(); // the host ends the hunt: the robot inspects at once
  assert.deepEqual(t.cards.picks.map((p) => [p.hush, p.caught]), t.cards.picks.map((p) => [false, p.guilty]), JSON.stringify(t.cards.picks));
  assert.equal(t.cards.card.get(t.guards[0].id), 'fair');
});
await check('two Guardians cannot inspect the same player', () => {
  const g = group(20, 2);
  cheat(g, 1);
  g.c.startHunt();
  g.c.inspect(g.gs[0], 'p4');
  assert.match(g.c.inspect(g.gs[1], 'p4'), /already/);
});
await check('a dirty Guardian: the cheat pays €200 to keep it quiet, everybody else sees "nothing found", and one time in three it is in the newspaper', () => {
  let scandals = 0;
  for (const seed of range(300)) {
    const g = group(9, 1, { seed });
    cheat(g, 1, 100);
    g.c.choose(g.gs[0], 'dirty');
    assert.match(g.c.use(g.gs[0], true), /during the hunt/);
    g.c.startHunt();
    g.c.inspect(g.gs[0], 'p0');
    assert.equal(line(g.c, g.gs[0], 'hush'), CARDS.hush);
    assert.equal(line(g.c, g.players[0], 'hush'), -CARDS.hush);
    assert.equal(line(g.c, g.players[0], 'tricks'), 100, 'the trick money stays');
    assert.equal(g.c.view().hunt.picks[0].caught, false);
    assert.equal(g.c.viewFor(g.players[0]).inspected, 'hush', 'only the cheat and the Guardian know');
    g.c.endHunt();
    assert.equal(line(g.c, g.gs[0], 'scandal'), g.c.scandal ? -CARDS.scandal : 0);
    assert.equal(g.c.caught('p0'), false, 'the newspaper does not know who paid');
    scandals += g.c.scandal;
  }
  assert.ok(Math.abs(scandals / 300 - CARDS.scandalChance) < 0.08, `${scandals} of 300`);
});
await check('a robot Guardian inspects the one with the most tips, and listens to the crowd when that is a draw', () => {
  const g = group(12);
  g.gs[0].human = false;
  cheat(g, 1);
  g.c.tips = [{ round: 1, ids: ['p3', 'p4', 'p5'] }];
  g.c.startHunt();
  g.c.point(g.players[1], 'p4');
  g.c.robotInspects();
  assert.equal(g.c.picks[0].id, 'p4');
});
await check('a quarter of the robots plays dirty (at least one of four), and a robot Guardian is always honest', () => {
  for (const [n, dirty, gens] of [[3, 1, 0], [4, 1, 0], [6, 2, 1], [12, 3, 1], [20, 5, 2]]) {
    const { c } = group(n, 1, { human: false });
    const cards = [...c.card.values()];
    assert.deepEqual([cards.filter((x) => x === 'dirty').length, cards.filter((x) => x === 'generator').length], [dirty, gens], `${n} robots`);
    assert.equal(c.card.get('g0'), 'fair');
  }
});

console.log('cards: what the others can see');
await check('the public view tells how many tricks there were, but never who did it or who has which card', () => {
  const g = group(12, 1, { seed: 3 });
  g.c.choose(g.players[5], 'generator');
  cheat(g, 2);
  g.c.use(g.players[5], true);
  g.c.startHunt();
  const v = g.c.view();
  const keys = (o) => (o && typeof o === 'object' ? [...(Array.isArray(o) ? [] : Object.keys(o)), ...Object.values(o).flatMap(keys)] : []);
  assert.ok(!keys(v).some((k) => /^(card|armed|dirty|guilty|hush|runs)$/.test(k) && k !== 'hush'), keys(v).join());
  assert.deepEqual(Object.keys(v.hunt.suspects[0]).sort(), ['human', 'id', 'name', 'role', 'tips', 'votes']);
  assert.equal(v.rounds[1].count, 2);
});
await check('in a real game: no phone and not the big screen gets to know a card before the podium', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 1, seed: 2 }).start('balance').to('LIVE');
  t.say(t.homes[1], { t: 'card', card: 'dirty' });
  const text = () => JSON.stringify(t.pub());
  while (t.g.phase === 'LIVE') {
    t.say(t.homes[1], { t: 'use', on: true });
    assert.ok(!/"card"|"armed"|"dirty":/.test(text().replace(/"by":\{.*?\}\}/, '')), 'the public state');
    assert.equal(JSON.stringify(t.me(t.homes[0])).includes('dirty'), false, 'the phone of somebody else');
    t.next();
  }
  t.to('RESULTS');
  assert.ok(!JSON.stringify(t.pub().players).includes('"card"'));
  t.g.jumpToLevel('race');
  t.to('RESULTS').next();
  assert.equal(t.g.phase, 'FINAL');
  assert.equal(t.pub().players.find((p) => p.id === t.homes[1].id).byLevel.balance.card.id, 'dirty', 'on the podium all cards are open');
});
await check('the money tells nothing either: until the podium everybody sees only the money without the cards', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 5 }).start();
  const [cheater, owner] = t.homes;
  const seen = (p, pub = t.pub()) => pub.players.find((x) => x.id === p.id);
  let hidden = 0;
  for (const level of ORDER) {
    t.to(level === 'market' ? 'CLEARING' : 'BRIEF', level);
    t.say(cheater, { t: 'card', card: 'dirty' });
    t.say(owner, { t: 'card', card: 'generator' });
    while (t.g.phase !== 'RESULTS') {
      for (const p of [cheater, owner]) t.say(p, { t: 'use', on: true });
      t.next();
    }
    const pub = t.pub();
    assert.equal(pub.masked, true);
    assert.ok(!/"secret"/.test(JSON.stringify(pub)));
    for (const p of t.g.players.values()) {
      const { lines } = p.scores[level].bank;
      const work = total(lines.filter((l) => ['pay', 'bet', 'fee'].includes(l.k)).map((l) => l.eur)); // points, good bets and the grid fee
      assert.equal(seen(p, pub).byLevel[level].eur, work, `${p.name} in ${level}`);
      assert.equal(seen(p, pub).bank, 1000 + total(Object.values(seen(p, pub).byLevel).map((x) => x.eur)));
      assert.equal(t.me(p).bank, 1000 + total(Object.values(p.scores).map((s) => s.bank.eur)), 'your own phone knows everything');
      hidden += seen(p, pub).bank !== t.me(p).bank;
    }
  }
  assert.ok(hidden > 20, String(hidden));
  t.next();
  assert.equal(t.g.phase, 'FINAL');
  assert.equal(t.pub().masked, false);
  for (const p of t.g.players.values()) {
    assert.equal(seen(p).bank, t.me(p).bank, 'the podium counts all money');
    assert.equal(seen(p).secret, total(Object.values(p.scores).flatMap((s) => s.bank.lines.filter((l) => !['pay', 'bet', 'fee'].includes(l.k)).map((l) => l.eur))));
  }
});
await check('without the secret cards there is nothing to hide: the lights-out money is in the open too', () => {
  const t = new Table({ homes: 6, producers: 3, seed: 5, settings: { cards: false } }).start('race').to('RACE');
  while (t.g.phase === 'RACE') t.next(); // nobody helps at all, so the cable gets too hot
  assert.ok(t.day.results.some((r) => r.dark));
  const pub = t.pub();
  assert.equal(pub.masked, false);
  for (const p of t.g.players.values()) assert.equal(pub.players.find((x) => x.id === p.id).bank, t.me(p).bank);
});

console.log('cards: in the five levels');
const MODULES = ORDER.slice(1).map((level) => [level, LEVELS[level].phases[1]]); // all levels after The Sunny Bargain
await check('when you can choose: in The Sunny Bargain after the first day, in all other levels from the briefing until the first round is over', () => {
  const t = new Table({ homes: 4, producers: 2 }).start();
  const p = t.homes[0];
  const choose = () => t.say(p, { t: 'card', card: 'dirty' });
  assert.match(choose(), /Too late/, 'The Sunny Bargain, briefing');
  t.next();
  assert.match(choose(), /Too late/, 'The Sunny Bargain, day 1');
  t.next();
  assert.equal(choose(), null, 'The Sunny Bargain, the bill of day 1');
  assert.match(t.say(p, { t: 'use' }), /Not now/);
  t.next();
  assert.equal(choose(), null, 'The Sunny Bargain, day 2');
  assert.equal(t.say(p, { t: 'use' }), null);
  for (const [level, phase] of MODULES) {
    t.g.jumpToLevel(level);
    assert.equal(choose(), null);
    t.to(phase);
    assert.equal(choose(), null);
    assert.match(t.say(p, { t: 'use' }), /Not now/, 'the first round is clean');
    while (!t.cards.rounds.length) t.next();
    assert.match(choose(), /Too late/);
    if (t.g.trickRound() === null) t.next();
    assert.equal(t.say(p, { t: 'use' }), null, `Level ${level}, second round`);
  }
});
await check('the card shows what a trick brings. The coin at the top of every phone stands still until the level is over: a neighbour must not see who has which card', () => {
  for (const [level, phase] of MODULES) {
    const t = new Table({ homes: 6, producers: 4, seed: 5 }).start(level).to(phase);
    const [p, rent] = t.homes;
    t.say(p, { t: 'card', card: 'dirty' });
    t.say(rent, { t: 'card', card: 'generator' });
    while (!t.cards.rounds.length) t.next();
    while (t.g.trickRound() === null) t.next();
    t.say(p, { t: 'use' });
    const promise = new Set(); // what the button says: a number that is true now, or the price that nobody knows yet
    while (t.cards.rounds.length < 2) {
      const { worth, canUse } = t.me(p).cards;
      assert.ok(worth === null || (worth >= 60 && worth <= 200), `Level ${level}: ${worth}`);
      const ui = new Phone();
      ui.show(t.pub(), t.me(p));
      ui.tap(ui.find('card:toggle'));
      if (canUse) promise.add(/class="cd-use[^>]*><b>Your trick is on<\/b><small>(.*?) · tap to cancel/.exec(ui.show(t.pub(), t.me(p)))[1].replace(/€\d+/, '€'));
      t.next();
      if (level === 'race' && t.day.stage === 'race') { t.wait(1000); t.homes.forEach((h) => t.say(h, { t: 'act', kind: 'help' })); } // enough help, so the cable stays cool
    }
    const now = 'now €';
    assert.deepEqual([...promise], { auction: ['2 × tonight’s price'], balance: ['2 × the help price', now], trade: [now], race: ['2 × the best price'] }[level]);
    const [trick] = t.me(p).cards.tricks;
    const r = t.cards.rounds[1];
    assert.equal(trick, r.worth);
    const paid = { auction: () => t.day.results[1].price, race: () => Math.max(...t.day.results.filter((x) => x.round === 1).map((x) => x.price)) }[level];
    if (paid) assert.equal(r.dark, null);
    if (paid) assert.equal(trick, worthOf(CARDS.bricks * paid()), `Level ${level}: the price of this round, and not of the one before`);
    const coin = (x) => /cm-wallet.*?data-v="(-?\d+)"/s.exec(new Phone().show(t.pub(), t.me(x)))[1];
    while (t.g.phase !== 'RESULTS') {
      for (const x of t.g.players.values()) assert.equal(coin(x), '1000', `Level ${level}, ${t.g.phase}: ${x.name}`);
      t.next();
    }
    assert.ok([p, rent].every((x) => t.me(x).bank !== 1000), 'then the money comes');
  }
});
await check('the open card says when it works again, and that is true: while the envelopes are open, when a part of the day is over, and while a race runs', () => {
  for (const [level, phase] of MODULES) {
    const t = new Table({ homes: 6, producers: 4, seed: 5 }).start(level).to(phase);
    const [p, plain, rent] = t.homes;
    t.say(p, { t: 'card', card: 'dirty' });
    t.say(rent, { t: 'card', card: 'generator' });
    const steps = []; // in every step of the level: does the card work, and what does it say?
    while (t.g.phase === phase) {
      const pub = t.pub();
      for (const [x, card] of [[p, 'dirty'], [rent, 'generator']]) {
        const me = t.me(x);
        const ui = new Phone();
        ui.show(pub, me);
        ui.tap(ui.find('card:toggle'));
        const html = ui.show(pub, me);
        assert.equal(!!ui.find('card:use'), me.cards.canUse, `${level}: a button that works, or no button`);
        if (!me.cards.open) steps.push({ card, dark: !!pub.day.result && pub.day.result.dark, works: me.cards.canUse, on: me.cards.armed, says: (/<b>(You can use it again [^<]*|You can not use it any more[^<]*|It is on, until[^<]*)<\/b>/.exec(html) || [])[1] });
        if (me.cards.canUse && t.cards.rounds.length === 1) t.say(x, { t: 'use', on: true }); // once, in the second round
      }
      assert.equal(t.me(plain).cards.card, 'fair');
      if (level === 'race' && t.day.stage === 'race') { t.wait(1000); [...t.homes, ...t.plants].forEach((h) => t.say(h, { t: 'act', kind: 'help' })); } // enough help, so the cable stays cool
      t.next();
    }
    for (const card of ['dirty', 'generator']) {
      const list = steps.filter((x) => x.card === card);
      list.forEach((x, i) => {
        if (x.works) return assert.equal(x.says, undefined, `${level}: it works now`);
        if (list[i + 1] && list[i + 1].dark) return null; // this race makes the cable too hot, and nobody knows that yet
        const later = list.slice(i + 1).some((y) => y.works);
        assert.match(String(x.says), x.on ? /^It is on/ : later ? /^You can use it again/ : /^You can not use it any more/, `${level}, step ${i}`);
        return null;
      });
      assert.ok(level === 'trade' || list.some((x) => !x.works), `${level}: there is a moment without a button`);
    }
  }
});
await check('a few friends cannot make every round dark for the one with the generator: once per level, and every screen says that the cards are over', async () => {
  const big = await BigScreen.open();
  for (const [level, phase] of MODULES) {
    const t = new Table({ homes: 6, producers: 4, guardians: 1, seed: 5 }).start(level).to(phase);
    const phone = new Phone();
    const desk = new ControlScreen();
    const [boss, fair, ...rest] = t.homes;
    const friends = [...rest, ...t.plants].slice(0, t.cards.limit + 1);
    t.say(boss, { t: 'card', card: 'generator' });
    friends.forEach((p) => t.say(p, { t: 'card', card: 'dirty' }));
    const answers = new Set();
    let [quiet, said] = [0, false];
    for (let i = 0; t.g.phase === phase; i++) {
      assert.ok(i < 200);
      for (const p of [boss, ...friends]) answers.add(t.say(p, { t: 'use', on: true }));
      const pub = t.pub();
      const collapse = desk.show(pub, t.desk()).stage.includes('No more secret cards in this level');
      said = said || collapse;
      if (t.cards.over && t.g.phase === phase) {
        assert.equal(t.me(friends[0]).cards.canUse, false);
        const ui = new Phone();
        assert.match(ui.show(pub, t.me(fair)), /Lights out: no more cards in this level/, `${level}: the bar of somebody who plays fair`);
        ui.tap(ui.find('card:toggle'));
        assert.match(ui.show(pub, t.me(fair)), /Now everybody watches/, `${level}: the open card`);
        for (const [p, why] of [[friends[0], /you cannot play a trick any more/], [boss, /nobody rents out a generator any more/]]) {
          const x = new Phone();
          x.show(pub, t.me(p));
          x.tap(x.find('card:toggle'));
          const html = x.show(pub, t.me(p));
          assert.match(html, why, level);
          assert.ok(!x.find('card:use'), 'no button that does nothing');
        }
        assert.match(big.show(pub).stage, /Lights out!<\/b> \d dirty tricks, the grid can take \d\. No more cards in this level/, `${level}: the big screen`);
        const choosing = phase === 'TRADE' || ['write', 'own', 'help', 'forecast', 'race'].includes(pub.day.stage);
        const text = Object.values(desk.html).join('');
        assert.equal(/Too many tricks: <b>no more cards<\/b> in this level/.test(text), choosing, `${level} ${pub.day.stage}: the control screen`);
        assert.equal(/Lights out!<\/b> \d dirty tricks, the grid can take \d/.test(text), t.cards.rounds.at(-1).dark === 'tricks', `${level}: how many there were`);
        quiet++;
      }
      phone.show(pub, t.me(fair));
      assert.deepEqual(phone.errors, []);
      t.next();
    }
    const dark = t.cards.rounds.filter((r) => r.dark === 'tricks');
    assert.deepEqual(dark.map((r) => r.round), [1], `${level}: dark once, in the first round in which a card can be used`);
    assert.ok(said && quiet > 1, `${level}: the game master tells it`);
    assert.ok([...answers].some((x) => /no more cards in this level/.test(x)), `${level}: ${[...answers]}`);
    assert.equal(total(t.cards.lines(t.g.L.actors.get(boss.id)).filter((l) => ['rent', 'runs'].includes(l.k)).map((l) => l.eur)), CARDS.generatorWin - CARDS.generator, `${level}: one win for the generator`);
  }
});
/** A hunt in the Fix-It Shop for one dirty trick of the first home. */
function hunt(o = {}) {
  const t = new Table({ homes: 5, producers: 3, seed: 5, ...o }).start('trade').to('TRADE');
  t.g.hunts = o.hunts || 0;
  t.say(t.homes[0], { t: 'card', card: 'dirty' });
  t.next();
  t.say(t.homes[0], { t: 'use' });
  return t.to('HUNT');
}
await check('the first hunt of a game has no clock: the host has to explain it, and ends it', () => {
  const t = hunt();
  assert.equal(t.g.deadline, null);
  assert.equal(t.pub().cards.hunt.stage, 'point');
  assert.equal(t.say(t.homes[1], { t: 'point', id: t.homes[0].id }), null);
  assert.equal(t.pub().cards.hunt.suspects.find((s) => s.id === t.homes[0].id).votes, 1);
  t.wait(CARDS.huntMs * 4);
  assert.equal(t.pub().cards.hunt.stage, 'point', 'the Guardian did not inspect, so it goes on');
  t.next();
  assert.equal(t.pub().cards.hunt.stage, 'verdict');
  t.wait(60000);
  assert.equal(t.g.phase, 'HUNT');
  t.next();
  assert.equal(t.g.phase, 'RESULTS');
});
await check('the hunt is over as soon as nothing can happen any more: no inspection left, and all fingers up', () => {
  const t = hunt();
  const all = [...t.homes, ...t.plants];
  all.forEach((p) => t.say(p, { t: 'point', id: p === t.homes[0] ? t.homes[1].id : t.homes[0].id }));
  assert.equal(t.pub().cards.hunt.stage, 'point');
  t.say(t.guards[0], { t: 'inspect', id: t.homes[0].id });
  assert.equal(t.pub().cards.hunt.stage, 'verdict', 'caught');
  const wrong = hunt();
  [...wrong.homes, ...wrong.plants].forEach((p) => wrong.say(p, { t: 'point', id: p === wrong.homes[3] ? wrong.homes[1].id : wrong.homes[3].id }));
  wrong.say(wrong.guards[0], { t: 'inspect', id: wrong.homes[3].id });
  assert.equal(wrong.pub().cards.hunt.stage, 'point', 'nothing found: everybody can point again');
  [...wrong.homes, ...wrong.plants].forEach((p) => wrong.say(p, { t: 'point', id: p === wrong.homes[0] ? wrong.homes[1].id : wrong.homes[0].id }));
  assert.equal(wrong.pub().cards.hunt.stage, 'verdict');
  assert.ok(wrong.cards.caught(wrong.homes[0].id), 'by the class');
});
await check('a Guardian who inspects in the last second does not take the time of the class away: 12 seconds more', () => {
  const t = hunt({ hunts: 1 });
  t.wait(CARDS.huntMs - 900);
  t.say(t.guards[0], { t: 'inspect', id: t.homes[3].id });
  assert.equal(t.g.deadline - t.now, CARDS.classMs);
  t.say(t.homes[1], { t: 'point', id: t.homes[0].id });
  assert.ok(t.g.deadline - t.now <= CARDS.classMs, 'a finger does not make it longer');
  t.wait(CARDS.classMs + 300);
  assert.equal(t.pub().cards.hunt.stage, 'verdict');
});
await check('later hunts: 40 seconds, and then the verdict waits for the host', () => {
  const t = hunt({ hunts: 1 });
  assert.equal(t.g.deadline - t.now, CARDS.huntMs);
  t.wait(CARDS.huntMs - 300);
  assert.equal(t.pub().cards.hunt.stage, 'point');
  t.wait(600);
  assert.equal(t.pub().cards.hunt.stage, 'verdict');
  t.wait(60000);
  assert.equal(t.g.phase, 'HUNT');
});
await check('a Guardian first sees who the others point at: 12 seconds, or until everybody has pointed', () => {
  const t = hunt();
  const [g] = t.guards;
  const suspect = t.homes[0].id;
  assert.match(t.say(g, { t: 'inspect', id: suspect }), /first see who the others point at/);
  assert.equal(t.pub().cards.inspectAt, t.g.phaseStarted + CARDS.listenMs);
  for (const p of [...t.homes, ...t.plants]) assert.equal(t.say(p, { t: 'point', id: p.id === suspect ? t.homes[1].id : suspect }), null);
  assert.equal(t.pub().cards.inspectAt, 0, 'all fingers are up');
  assert.equal(t.say(g, { t: 'inspect', id: suspect }), null);
  const late = hunt();
  late.wait(CARDS.listenMs + 300);
  assert.equal(late.say(late.guards[0], { t: 'inspect', id: late.homes[0].id }), null);
  const stop = hunt().wait(3000);
  const { inspectAt } = stop.pub().cards;
  stop.g.pause(true, stop.now);
  stop.wait(60000);
  assert.equal(stop.pub().cards.inspectAt, inspectAt, 'in a pause this clock stands still as well');
  stop.g.pause(false, stop.now);
  assert.equal(stop.pub().cards.inspectAt, inspectAt + 60000);
});
await check('a phone that keeps pointing after the verdict cannot stop a game that goes on by itself', () => {
  const t = new Table({ homes: 4, producers: 2, settings: { auto: true } }).start('balance').to('LIVE');
  t.say(t.homes[0], { t: 'card', card: 'dirty' });
  while (t.day.slot === 0) t.next();
  t.say(t.homes[0], { t: 'use' });
  t.to('HUNT').next();
  assert.equal(t.cards.stage, 'verdict');
  for (let i = 0; i < 12 && t.g.phase === 'HUNT'; i++) {
    assert.equal(t.say(t.homes[1], { t: 'point', id: t.homes[0].id }), 'The hunt is over');
    assert.equal(t.say(t.guards[0], { t: 'inspect', id: t.homes[0].id }), 'The hunt is over');
    t.wait(1500);
  }
  assert.equal(t.g.phase, 'RESULTS');
});
await check('robot Guardians wait for the people, and the host can always end the hunt: then they inspect at once', () => {
  const t = hunt({ guardians: 0 });
  t.wait(CARDS.huntMs - 600);
  assert.equal(t.cards.picks.length, 0);
  t.next();
  assert.equal(t.cards.picks.length, 1);
  assert.equal(t.pub().cards.hunt.stage, 'verdict');
  const slow = hunt({ guardians: 0 });
  slow.wait(CARDS.huntMs + 600);
  assert.equal(slow.cards.picks.length, 1, 'without a clock they do not wait for ever');
  assert.equal(slow.pub().cards.hunt.stage, 'point', 'but the class can still point, until the host ends it');
});
await check('the lights go out in the very last round: the dark screen does not take time from the hunt', () => {
  const t = new Table({ homes: 6, producers: 4, seed: 3 }).start('auction');
  t.g.hunts = 1;
  const people = [...t.homes, ...t.plants];
  people.forEach((p) => t.say(p, { t: 'card', card: 'dirty' }));
  t.to('BID');
  while (t.day.round < 2) t.next();
  people.forEach((p) => assert.equal(t.say(p, { t: 'use', on: true }), null));
  t.to('HUNT');
  assert.equal(t.cards.rounds[t.cards.rounds.length - 1].dark, 'tricks');
  assert.equal(t.g.deadline - t.now, CARDS.huntMs + CARDS.darkMs);
});
await check('with the cards switched off nothing of all this exists', () => {
  const t = new Table({ settings: { cards: false } }).start('balance');
  assert.equal(t.pub().cards, undefined);
  assert.equal(t.me(t.homes[0]).cards, undefined);
  assert.match(t.say(t.homes[0], { t: 'card', card: 'dirty' }), /Too late/);
  t.to('RESULTS');
  assert.ok(!t.g.phasesForLevel().includes('HUNT'));
  assert.ok(t.g.L.results[t.homes[0].id].bank.lines.every((l) => ['pay', 'dark', 'fee'].includes(l.k)));
});

console.log('cards: is there a best card?');
/**
 * Average money of every card when `dirty` players cheat (they are careful after a round close to the limit), in a level of `rounds` rounds.
 * Two players bet on the dark: one lets the generator run in every round, the other one only after a round close to the limit. The best of the two counts.
 */
function simulate(n, dirty, rounds, price, runs = 250) {
  const sum = { fair: 0, dirty: 0, always: 0, after: 0 };
  for (const run of range(runs)) {
    const g = group(n, n >= 26 ? 3 : n >= 18 ? 2 : 1, { seed: run * 97 + n * 13 + dirty });
    g.gs.forEach((x) => (x.human = false));
    const rng = makeRng(run * 7 + 1);
    const uses = (i, danger) => (i < dirty ? rng() < (danger ? 0.15 : 0.75) : i === n - 1 || (i === n - 2 && danger));
    g.players.forEach((p, i) => g.c.choose(p, i < dirty ? 'dirty' : i >= n - 2 ? 'generator' : 'fair'));
    for (const round of range(rounds)) {
      const last = g.c.rounds.at(-1);
      const danger = last && last.round > 0 && last.count >= g.c.limit;
      if (round) g.players.forEach((p, i) => (i < dirty || i >= n - 2) && uses(i, danger) && g.c.use(p, true));
      g.c.endRound({ round, price: price(rng) });
    }
    if (g.c.trickCount) {
      const point = () => g.players.forEach((p) => { // most people follow the tips, some have their own idea, and some do nothing
        const list = rng.shuffle(g.c.suspects().filter((s) => s.id !== p.id && !g.c.picks.some((x) => x.id === s.id))).sort((x, y) => y.tips - x.tips);
        if (!g.c.points.has(p.id) && list.length && rng() < 0.85) g.c.point(p, (rng() < 0.65 ? list[0] : rng.pick(list.slice(0, 5))).id);
      });
      g.c.startHunt();
      point();
      while (g.c.robotInspects()) point();
      g.c.endHunt();
    }
    sum.dirty += total(g.players.slice(0, dirty).map((p) => eur(g.c, p))) / dirty / runs;
    sum.fair += total(g.players.slice(dirty, n - 2).map((p) => eur(g.c, p))) / (n - 2 - dirty) / runs;
    sum.always += eur(g.c, g.players[n - 1]) / runs;
    sum.after += eur(g.c, g.players[n - 2]) / runs;
  }
  return { fair: sum.fair, dirty: sum.dirty, generator: Math.max(sum.always, sum.after) };
}
await check('no: up to the limit cheating pays best, just above it playing fair is better, and with very many cheats the generator wins', () => {
  for (const n of [14, 20, 30]) {
    const price = (rng) => 2 * rng.pick([40, 60, 80, 80, 100]);
    const limit = limitFor(n);
    const few = simulate(n, limit, 4, price);
    const more = simulate(n, Math.round(limit * 1.5), 4, price);
    const many = simulate(n, Math.round(n * 0.55), 4, price);
    const show = JSON.stringify({ n, few, more, many }, (_, v) => (typeof v === 'number' ? Math.round(v) : v));
    assert.ok(few.dirty > few.fair + 60 && few.dirty > few.generator + 60, `at the limit: ${show}`);
    assert.ok(more.fair > more.dirty && more.dirty < 0, `just above the limit: ${show}`);
    assert.ok(many.generator > many.fair + 40 && many.generator > many.dirty + 40, `very many: ${show}`);
  }
});
