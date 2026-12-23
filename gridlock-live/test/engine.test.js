// The game around the levels (server/engine.js): players, roles, robots, phases, the clock, playing again, and phones that send nonsense.
import { check, assert, total, range, Table } from './kit.js';
import { Game, LEVELS, ORDER, DEFAULTS, BANK, MIN_PLAYERS, TICKER_KINDS } from '../server/engine.js';
import { results } from '../server/results.js';
import { OFF_MS } from '../server/rules.js';

const count = (t, role) => [...t.g.players.values()].filter((p) => p.role === role).length;
const robots = (list) => list.filter((a) => !a.human).length;
/** Press the big button, with 150 ms between, until the podium. Returns the phases of all levels. */
const walk = (t) => {
  const seen = [];
  for (let i = 0; i < 300 && t.g.phase !== 'FINAL'; i++) {
    const at = `${t.g.level}${t.g.phase}`;
    if (seen[seen.length - 1] !== at) seen.push(at);
    t.wait(150).next();
  }
  return seen;
};

console.log('engine: the lobby');
await check('who does not pick a role gets one: a class of 30 becomes 18 homes, 9 producers and 3 Guardians', () => {
  const t = new Table({ homes: 0, producers: 0, guardians: 0 });
  range(30).forEach((i) => t.g.addPlayer(`P${i}`));
  assert.deepEqual(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((r) => count(t, r)), [18, 9, 3]);
});
await check('names are short, clean and different', () => {
  const g = new Game('AAAA', 'h', 1);
  const name = (n) => g.addPlayer(n, 'HOUSEHOLD').name;
  assert.equal(name('  Sanne  '), 'Sanne');
  assert.equal(name('sanne'), 'sanne 2');
  assert.equal(name('Sanne'), 'Sanne 3');
  assert.equal(name('<img src=x onerror="alert(1)">'), 'img src=x onerro');
  assert.equal(name(''), 'Player');
  assert.equal(name(null), 'Player 2');
  assert.equal(name({ a: 1 }), '[object Object]');
  assert.equal(name('Maximiliaan van den Berg'), 'Maximiliaan van');
  assert.equal(name('Maximiliaan van den Berg'), 'Maximiliaan v 2');
});
await check(`the game starts with ${MIN_PLAYERS} people. With fewer the host has to say that robots take the empty chairs`, () => {
  for (const people of range(6)) {
    const g = new Game('AAAA', 'h', 1);
    range(people).forEach((i) => g.addPlayer(`P${i}`));
    assert.equal(g.missing, Math.max(0, MIN_PLAYERS - people));
    assert.equal(g.start(), people >= MIN_PLAYERS, `${people} people`);
    if (people >= MIN_PLAYERS) continue;
    assert.equal(g.phase, 'LOBBY');
    g.settings.robots = true;
    assert.deepEqual([g.missing, g.start(), g.phase], [0, true, 'BRIEF']);
  }
});
await check('the first four people get two homes, a producer and a Guardian, and robots make the town complete', () => {
  const t = new Table({ homes: 0, producers: 0, guardians: 0, settings: { robots: false } });
  range(4).forEach((i) => t.g.addPlayer(`P${i}`));
  assert.deepEqual(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((r) => count(t, r)), [2, 1, 1]);
  t.start();
  assert.deepEqual([t.g.L.hh, t.g.L.prod, t.g.L.guards].map((l) => [l.length, robots(l)]), [[4, 2], [2, 1], [1, 0]]);
});
await check('the lobby knows who sits where before the game starts, also the robots', () => {
  const t = new Table({ homes: 7, producers: 1, guardians: 0 });
  const { seats } = t.pub();
  t.start();
  const of = (list) => ({ people: list.length - robots(list), robots: robots(list) });
  assert.deepEqual(seats, { HOUSEHOLD: of(t.g.L.hh), PRODUCER: of(t.g.L.prod), GUARDIAN: of(t.g.L.guards) });
});
await check('a short lesson: only the levels of today are played, in the normal order, and then the podium', () => {
  const t = new Table({ settings: { cards: false, levels: ['race', 'market'] } }).start('market');
  assert.deepEqual(t.pub().levels, ['market', 'race']);
  assert.deepEqual([...new Set(walk(t).map((x) => x.replace(/[A-Z]+$/, '')))], ['market', 'race']);
  assert.equal(t.g.phase, 'FINAL');
  assert.deepEqual(Object.keys(t.homes[0].scores), ['market', 'race']);
  for (const levels of [[], null, 'x', ['x']]) assert.deepEqual(new Table({ settings: { levels } }).g.levels, ORDER, JSON.stringify(levels));
});
await check('robots fill the empty chairs: at least four homes, two producers and one Guardian, and both groups stay in proportion', () => {
  for (const [homes, producers, guardians] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [3, 2, 1], [18, 9, 3], [0, 12, 0], [25, 0, 0], [30, 0, 0]]) {
    const t = new Table({ homes, producers, guardians }).start();
    const L = t.g.L;
    assert.ok(L.hh.length >= 4 && L.prod.length >= 2 && L.guards.length >= 1, JSON.stringify([homes, producers, guardians]));
    assert.ok(L.hh.length >= (2 / 3) * L.prod.length && L.prod.length >= L.hh.length / 5);
    assert.equal(L.hh.length - robots(L.hh), homes);
    assert.equal(L.prod.length - robots(L.prod), producers);
    if (guardians) assert.equal(robots(L.guards), 0);
  }
});
await check('extra robots, and "everybody runs a home" in The Sunny Bargain only', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 1, settings: { cpuHousehold: 4, cpuGuardian: 1, allHomes: true } }).start();
  assert.equal(t.g.L.hh.length, 13, 'nine people and four robots');
  assert.equal(robots(t.g.L.prod), t.g.L.prod.length);
  t.g.jumpToLevel('balance');
  assert.equal(t.g.L.hh.length, 9);
  assert.equal(t.g.L.prod.length, 3);
  assert.equal(t.g.L.guards.length, 2);
});

console.log('engine: the phases');
await check('the big button walks through all levels, step by step, and ends at the podium', () => {
  const t = new Table({ settings: { cards: false } }).start();
  const want = ORDER.flatMap((l) => LEVELS[l].phases.map((p) => `${l}${p}`));
  assert.deepEqual(walk(t), want);
  assert.equal(t.g.phase, 'FINAL');
  assert.equal(t.g.advance(t.now), false, 'after the podium the button does nothing');
});
await check('with the secret cards every level has a hunt, but only when somebody played a trick', () => {
  const t = new Table().start();
  const hunts = walk(t).filter((x) => x.includes('HUNT')).length;
  assert.ok(hunts <= ORDER.length);
  const none = new Table({ homes: 4, producers: 2, guardians: 1 }).start(); // no robots in the way: all chairs are taken
  assert.equal(walk(none).filter((x) => x.includes('HUNT')).length, 0, 'nobody played dirty, so nobody is hunted');
  assert.ok(none.g.phase === 'FINAL');
});
await check('a game that moves by itself plays all levels without the host', () => {
  const t = new Table({ settings: { auto: true, pace: 0.5 } }).start();
  const start = t.now;
  for (let i = 0; i < 60 && t.g.phase !== 'FINAL'; i++) {
    if (['BRIEF', 'RESULTS'].includes(t.g.phase)) t.next(); // reading takes as long as it takes: these two always wait for the host
    else t.until(() => ['BRIEF', 'RESULTS', 'FINAL'].includes(t.g.phase), 900000);
  }
  assert.equal(t.g.phase, 'FINAL');
  const minutes = (t.now - start) / 60000;
  assert.ok(minutes > 3 && minutes < 15, `${minutes} minutes at half the normal time`);
});
await check('when the host leads the game nothing important ends by itself: the market, the bill and the first round', () => {
  const t = new Table().start().to('PLAN').wait(200000);
  assert.equal(t.g.phase, 'PLAN', 'the time is up, but the host closes the market');
  t.next().wait(100000);
  assert.equal(t.g.phase, 'CLEARING');
  t.g.jumpToLevel('balance');
  t.to('LIVE').wait(200000);
  assert.equal(t.day.slot, 0);
  assert.equal(t.day.noClock, true);
});
await check('after the first round the clock runs while people choose, and every result waits for the host (unless the game goes on by itself)', () => {
  for (const auto of [false, true]) {
    const two = new Table({ settings: { auto } }).start('balance').to('LIVE');
    while (two.day.slot === 0) two.next();
    assert.ok(two.g.deadline, 'The Broken Promise, step 1: a clock');
    two.until(() => two.day.stage === 'help', 60000);
    assert.ok(two.g.deadline, 'The Broken Promise, step 2: a clock');
    two.until(() => two.day.stage === 'bill', 60000);
    assert.equal(!!two.g.deadline, auto, 'The Broken Promise: the bill');
    const bids = new Table({ settings: { auto } }).start('auction').to('BID');
    while (bids.day.round === 0) bids.next();
    assert.ok(bids.g.deadline, 'The Blind Auction, step 1: a clock');
    bids.until(() => bids.day.stage === 'open', 120000);
    assert.equal(!!bids.g.deadline, auto, 'The Blind Auction: the open envelopes');
    const race = new Table({ settings: { auto } }).start('race').to('RACE');
    while (race.day.round === 0) race.next();
    assert.equal(!!race.g.deadline, auto, 'Rush Hour: the first race of the afternoon is new, so the host starts it');
    race.next();
    race.until(() => race.day.at === 2, 60000);
    assert.ok(race.g.deadline, 'Rush Hour, the next race: a clock');
    race.until(() => race.day.at === 2 && race.day.stage === 'result', 120000);
    assert.equal(!!race.g.deadline, auto, 'Rush Hour: the end of the afternoon');
    if (auto) continue;
    for (const t of [two, bids, race]) t.wait(100000);
    assert.deepEqual([two.day.slot, two.day.stage, bids.day.round, bids.day.stage, race.day.at, race.day.stage], [1, 'bill', 1, 'open', 2, 'result']);
  }
});
await check('"Go on by itself" works at any moment, also in the middle of a level or a hunt, and so does switching it off', () => {
  const at = (t) => [t.g.phase, t.day.at ?? t.day.slot ?? t.day.round ?? t.day.open, t.day.stage, t.cards.stage].join();
  for (const [level, phase] of ORDER.slice(1).map((l) => [l, LEVELS[l].phases[1]])) {
    const t = new Table({ homes: 4, producers: 2, settings: { cards: false } }).start(level).to(phase).wait(120000);
    const first = at(t);
    assert.equal(t.g.deadline, null, `Level ${level}: the first round waits for the host`);
    t.g.settings.auto = true;
    t.until(() => at(t) !== first, 90000);
    t.until(() => t.g.phase === 'RESULTS', 900000); // and now the whole level goes by itself, every bill too
    const back = new Table({ homes: 4, producers: 2, settings: { cards: false, auto: true } }).start(level).to(phase).wait(300);
    assert.ok(back.g.deadline, `Level ${level}: everything has a clock`);
    back.g.settings.auto = false;
    const now = at(back);
    back.wait(200000);
    assert.deepEqual([at(back), back.g.deadline], [now, null], `Level ${level}: now it waits for the host again`);
  }
  const t = new Table({ homes: 4, producers: 2 }).start('balance').to('LIVE');
  t.say(t.homes[0], { t: 'card', card: 'dirty' });
  while (t.day.slot === 0) t.next();
  assert.equal(t.say(t.homes[0], { t: 'use' }), null);
  t.to('HUNT').wait(200000);
  assert.deepEqual([t.cards.stage, t.g.deadline], ['point', null], 'the first hunt waits for the host');
  t.g.settings.auto = true;
  t.until(() => t.cards.stage === 'verdict', 60000);
  t.g.settings.auto = false;
  t.wait(100000);
  assert.deepEqual([t.g.phase, t.cards.stage], ['HUNT', 'verdict']);
  t.g.settings.auto = true;
  t.until(() => t.g.phase === 'RESULTS', 30000);
});
await check('every step has its own key, so a press on the big button can never count for the next step', () => {
  const t = new Table({ homes: 5, producers: 3 }).start();
  const keys = [];
  while (t.g.phase !== 'FINAL') {
    keys.push(t.pub().stepKey);
    assert.ok(keys.length < 200, 'stuck');
    if (t.g.phase === 'PLAN') t.say(t.homes[0], { t: 'sched', ev0: 1, ev1: 0, laundry: 2, bat: [0, 0, 0, 0] });
    assert.equal(t.pub().stepKey, keys[keys.length - 1], 'what players do does not change it');
    t.next();
  }
  assert.equal(new Set(keys).size, keys.length);
});

console.log('engine: the clock');
await check('a pause stops everything, and afterwards exactly the same time is left', () => {
  for (const level of ORDER) {
    const t = new Table({ settings: { auto: true } }).start(level).to(LEVELS[level].phases[1]).wait(3000);
    const left = t.g.deadline - t.now;
    const before = JSON.stringify({ ...t.pub(), serverNow: 0, deadline: 0 });
    const at = t.now;
    t.g.pause(true, at);
    assert.equal(t.pub().pausedLeft, left);
    t.wait(500000);
    assert.equal(t.pub().pausedAt, at, 'the bars on the screens stand still at this moment');
    assert.equal(t.g.phase, LEVELS[level].phases[1], `${level} waits`);
    const now = t.pub();
    assert.equal(JSON.stringify({ ...now, serverNow: 0, deadline: 0, paused: false, pausedAt: null, pausedLeft: null }), before, `Level ${level}: nothing has changed`);
    t.g.pause(false, t.now);
    assert.equal(t.g.deadline - t.now, left);
  }
});
await check('during a pause nobody can play, in no level and not during the hunt', () => {
  const t = new Table({ homes: 4, producers: 2 }).start().to('PLAN');
  const [home, plant, guard] = [t.homes[0], t.plants[0], t.guards[0]];
  const nobody = (list) => {
    t.g.pause(true, t.now);
    for (const [p, m] of list) assert.equal(t.say(p, m), 'The game is paused', JSON.stringify(m));
    t.g.pause(false, t.now);
  };
  nobody([[home, { t: 'sched', ev0: 1, ev1: 0, laundry: 2, bat: [0, 0, 0, 0] }], [plant, { t: 'gas', slot: 1, n: 1 }], [guard, { t: 'flag', slot: 3 }], [home, { t: 'lock', v: true }], [home, { t: 'use' }]]);
  assert.equal(t.say(guard, { t: 'flag', slot: 3 }), null, 'and after the pause everybody can go on');
  t.g.jumpToLevel('balance');
  t.to('LIVE');
  assert.equal(t.say(home, { t: 'card', card: 'dirty' }), null);
  nobody([[plant, { t: 'act', kind: 'choose', n: 1 }]]);
  while (t.day.slot === 0) t.next();
  assert.equal(t.say(home, { t: 'use' }), null);
  t.to('HUNT').wait(15000);
  nobody([[plant, { t: 'point', id: home.id }], [guard, { t: 'inspect', id: home.id }]]);
  assert.equal(t.say(plant, { t: 'point', id: home.id }), null);
});
await check('the big button ends a pause, also during the hunt', () => {
  const t = new Table({ homes: 4, producers: 2 }).start('balance').to('LIVE');
  assert.equal(t.say(t.homes[0], { t: 'card', card: 'dirty' }), null);
  t.until(() => t.day.stage === 'own', 1).next().next().next(); // the practice round
  assert.equal(t.day.slot, 1);
  assert.equal(t.say(t.homes[0], { t: 'use' }), null);
  t.to('HUNT');
  t.g.pause(true, t.now);
  t.next();
  assert.equal(t.g.paused, false);
  assert.equal(t.cards.stage, 'verdict');
});
await check('extra time: before the end, after the end, and during a pause', () => {
  const t = new Table().start().to('PLAN');
  const end = t.g.deadline;
  t.g.addTime(30, t.now);
  assert.equal(t.g.deadline, end + 30000);
  t.wait(end + 30000 - t.now + 60000); // a minute too late
  t.g.addTime(30, t.now);
  assert.equal(t.g.deadline, t.now + 30000, 'counts from now, not from the old end');
  t.g.pause(true, t.now);
  t.g.addTime(15, t.now + 9999);
  assert.equal(t.g.pausedLeft, 45000);
  t.wait(5000);
  t.g.pause(false, t.now);
  assert.equal(t.g.deadline - t.now, 45000);
  t.g.addTime(-60, t.now);
  assert.ok(t.g.deadline < t.now, 'and the host can also take time away');
});

console.log('engine: scores and playing again');
await check('the bank is the only score: €1,000 to start with, €5 for every point, and the lines of the cards', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 2 }).start().to('RESULTS');
  for (const p of t.g.players.values()) {
    const s = p.scores.market;
    assert.equal(s.bank.lines[0].eur, s.points * BANK.perPoint);
    assert.equal(total(s.bank.lines.map((l) => l.eur)), s.bank.eur);
    assert.equal(t.g.bankOf(p), BANK.start + s.bank.eur);
    assert.equal(t.me(p).bank, t.g.bankOf(p));
  }
});
await check('playing a level again: the old result does not count any more, and it is another day', () => {
  const t = new Table().start('balance').to('RESULTS');
  const p = t.homes[0];
  const first = t.day.dayName;
  t.g.restartLevel();
  assert.equal(p.scores.balance, undefined);
  assert.equal(t.g.bankOf(p), BANK.start);
  t.to('LIVE');
  assert.notEqual(t.day.dayName, first);
  t.to('RESULTS');
  t.g.jumpToLevel('trade');
  assert.ok(p.scores.balance, 'another level keeps it');
  t.g.jumpToLevel('balance');
  assert.equal(p.scores.balance, undefined, 'and jumping back starts it again');
});
await check('The Sunny Bargain again is another day too: other robots play dirty', () => {
  const t = new Table({ homes: 4, producers: 2, settings: { cpuHousehold: 10 } }).start();
  const dirty = () => [...t.g.L.actors.values()].filter((a) => !a.human && t.cards.card.get(a.id) === 'dirty').map((a) => a.id).join();
  const days = [];
  for (let i = 0; i < 4; i++) {
    t.to('PLAN');
    days.push(dirty());
    t.to('RESULTS').g.restartLevel();
  }
  assert.ok(days.every(Boolean) && new Set(days).size > 1, JSON.stringify(days));
});
await check('after a replay the results of later levels stay: the big button goes to the first level without a result, or to the podium', () => {
  const t = new Table().start();
  for (const [i, level] of ORDER.slice(0, -1).entries()) t.to('RESULTS', level).to('BRIEF', ORDER[i + 1]);
  t.g.jumpToLevel('market');
  t.to('RESULTS');
  assert.equal(t.pub().todo, ORDER.at(-1));
  const three = t.homes[0].scores.trade;
  t.next();
  assert.deepEqual([t.g.phase, t.g.level], ['BRIEF', ORDER.at(-1)]);
  assert.equal(t.homes[0].scores.trade, three);
  t.to('RESULTS');
  assert.equal(t.pub().todo, null);
  t.g.jumpToLevel('balance');
  t.to('RESULTS').next();
  assert.equal(t.g.phase, 'FINAL');
  assert.deepEqual(Object.keys(t.homes[0].scores).sort(), ORDER.slice().sort());
});
await check('a level that is played again without the secret cards leaves nothing of its old cards on the podium', () => {
  const t = new Table({ homes: 4, producers: 2 }).start('race').to('RESULTS');
  assert.ok(t.g.cardsPaid());
  assert.equal(t.pub().masked, true);
  t.g.settings.cards = false;
  t.g.restartLevel();
  t.to('RESULTS');
  assert.equal(t.pub().masked, false);
  assert.equal(t.next().g.cardsPaid(), null);
});
await check('after the podium the last level can be played again, without counting it twice', () => {
  const t = new Table().start(ORDER.at(-1)).to('RESULTS').next();
  assert.equal(t.g.phase, 'FINAL');
  t.g.restartLevel();
  assert.equal(t.g.phase, 'BRIEF');
  assert.equal(t.homes[0].scores[ORDER.at(-1)], undefined);
});
await check('the bell rings: from every step the podium is one press away. Every finished level counts, the level that is still going on does not', () => {
  const steps = (n) => {
    const t = new Table({ seed: 3 }).start();
    for (let i = 0; i < n && t.g.phase !== 'FINAL'; i++) t.next();
    return t;
  };
  assert.equal(new Table().g.finish(), false, 'not from the lobby');
  let podiums = 0;
  for (let n = 0; ; n++) {
    const t = steps(n);
    if (t.g.phase === 'FINAL') break;
    const { level, phase } = t.g;
    const done = ORDER.slice(0, ORDER.indexOf(level) + (phase === 'RESULTS' ? 1 : 0));
    if (n % 3 === 0) t.g.pause(true, t.now);
    assert.equal(t.g.finish(), done.length > 0, `${level} ${phase}`);
    if (!done.length) { assert.equal(t.g.phase, phase); continue; }
    podiums++;
    const pub = t.pub();
    assert.deepEqual([pub.phase, pub.paused, pub.deadline, pub.masked], ['FINAL', false, null, false], `${level} ${phase}`);
    for (const p of pub.players) {
      assert.deepEqual(Object.keys(p.byLevel), done, `${level} ${phase}: the levels of ${p.name}`);
      assert.equal(p.bank, BANK.start + total(Object.values(p.byLevel).map((x) => x.eur)), `${level} ${phase}: the money of ${p.name}`);
    }
    assert.equal(t.g.finish(), false, 'only once');
  }
  assert.ok(podiums > 40, `${podiums} steps`);
});
await check('back to the lobby to change roles: the other results stay, and the same level comes back', () => {
  const t = new Table().start().to('RESULTS');
  t.next().to('RESULTS', 'balance');
  const one = t.homes[0].scores.market;
  t.g.replayWithRoles('balance');
  assert.equal(t.g.phase, 'LOBBY');
  assert.equal(t.homes[0].scores.balance, undefined);
  assert.equal(t.homes[0].scores.market, one);
  t.g.setRole(t.homes[0].id, 'PRODUCER');
  assert.ok(t.g.start());
  assert.equal(t.g.level, 'balance');
  assert.equal(t.seat(t.homes[0]).role, 'PRODUCER');
});
await check('a full reset keeps the people and forgets the rest', () => {
  const t = new Table().start().to('RESULTS');
  const last = t.g.tickerSeq;
  t.g.reset();
  assert.equal(t.g.phase, 'LOBBY');
  assert.equal(t.g.players.size, 6);
  assert.ok([...t.g.players.values()].every((p) => t.g.bankOf(p) === BANK.start));
  t.start();
  assert.ok(t.g.ticker.every((e) => e.id > last), 'news ids keep going up, so the screens never mix up two games');
});

console.log('engine: people come and go');
await check('who comes in late watches, and plays from the next level', () => {
  const t = new Table().start().to('PLAN');
  const late = t.g.addPlayer('Late', 'PRODUCER');
  assert.equal(late.pending, true);
  assert.equal(t.seat(late), undefined);
  assert.equal(t.me(late).role, 'PRODUCER');
  t.to('BRIEF', 'balance');
  assert.equal(late.pending, false);
  assert.equal(t.seat(late).role, 'PRODUCER');
});
await check('who comes in late gets a little money for every level that was missed. A level that you play again counts for real', () => {
  const t = new Table({ homes: 4 }).start();
  const each = BANK.missed * BANK.perPoint;
  const money = (p, missed) => {
    assert.equal(t.g.bankOf(p), BANK.start + missed * each, p.name);
    assert.deepEqual([t.me(p).bank, t.pub().players.find((x) => x.id === p.id).bank], [t.g.bankOf(p), t.g.bankOf(p)]);
  };
  const one = t.g.addPlayer('In Level 1', 'HOUSEHOLD');
  money(one, 0); // nobody has a result yet
  t.to('RESULTS');
  money(one, 1);
  const two = t.g.addPlayer('After Level 1', 'PRODUCER');
  money(two, 1);
  t.to('RESULTS', 'auction');
  assert.ok(!one.scores.auction.missed && !two.scores.auction.missed, 'they play from the next level');
  const three = t.g.addPlayer('After Level 2', 'GUARDIAN');
  money(three, 2);
  assert.ok([...t.homes, ...t.plants, ...t.guards].every((p) => !p.scores.market.missed));
  t.g.jumpToLevel('market'); // again, and now with everybody
  money(three, 1);
  t.to('RESULTS');
  assert.ok([one, two, three].every((p) => !p.scores.market.missed && p.scores.market.bank.lines[0].k === 'pay'));
  t.g.replayWithRoles('market'); // the lobby, between two levels
  const four = t.g.addPlayer('In the lobby', 'HOUSEHOLD');
  assert.equal(four.pending, false);
  money(four, 1); // only the auction: Level 1 comes again
  t.g.reset();
  for (const p of t.g.players.values()) money(p, 0);
});
await check('another role in the middle of a level starts at the next level', () => {
  const t = new Table().start().to('PLAN');
  t.g.setRole(t.homes[0].id, 'GUARDIAN');
  assert.equal(t.seat(t.homes[0]).role, 'HOUSEHOLD');
  assert.equal(t.me(t.homes[0]).nextRole, 'GUARDIAN');
  t.to('BRIEF', 'balance');
  assert.equal(t.seat(t.homes[0]).role, 'GUARDIAN');
});
await check('who is removed leaves a robot behind, in every role and level, and a dark house gets its light back', () => {
  for (const level of ORDER) {
    const t = new Table({ homes: 4, producers: 2, guardians: 1, settings: { auto: true, pace: 0.3 } }).start(level).to(LEVELS[level].phases[1]).wait(1000);
    if (level === 'market') {
      t.say(t.homes[0], { t: 'sched', ev0: 2, ev1: 2, laundry: 2, bat: [0, 0, 0, 0] });
      assert.ok(t.seat(t.homes[0]).fuseTrip);
    }
    const seats = [t.homes[0], t.plants[0], t.guards[0]].map((p) => t.seat(p));
    for (const p of [t.homes[0], t.plants[0], t.guards[0]]) t.g.kick(p.id);
    assert.ok(seats.every((a) => !a.human && !a.fuseTrip));
    assert.equal(t.g.players.size, 4);
    t.until(() => t.g.phase === 'RESULTS', 900000);
    assert.ok(seats.every((a) => t.g.L.results[a.id]), 'the seat has a result too');
  }
});
await check('a phone that is away: the game goes on, and it can come back', () => {
  const t = new Table({ settings: { auto: true } }).start('balance').to('LIVE').wait(500);
  t.plants[0].connected = false;
  t.wait(OFF_MS - 500);
  assert.deepEqual([t.seat(t.plants[0]).away, t.day.choice.has(t.plants[0].id)], [false, false], 'a line that is gone for a moment is not a phone that is off');
  assert.ok(!t.desk().busy.includes(t.plants[0].id), 'but nobody has to wait for it');
  t.wait(6000);
  assert.equal(t.seat(t.plants[0]).away, true);
  assert.ok(t.day.choice.has(t.plants[0].id) || t.day.stage !== 'own', 'a robot chooses for it');
  t.plants[0].connected = true;
  t.wait(300);
  assert.equal(t.seat(t.plants[0]).away, false);
});
await check('the Wi-Fi is gone for a second, or for a minute: no step ends, and no robot chooses', () => {
  const steps = [];
  for (const level of ORDER) for (const ms of [1000, 60000]) for (let n = 1; ; n++) {
    const go = (gone) => {
      const t = new Table({ homes: 5, producers: 3, guardians: 1, seed: 11 }).start(level);
      for (let i = 0; i < n; i++) t.next();
      if (t.g.phase === 'RESULTS' || t.g.level !== level) return null;
      t.wait(4000);
      const at = t.g.stepKey;
      const { deadline } = t.g;
      const people = [...t.g.players.values()];
      const line = (on) => people.forEach((p) => { p.connected = on; });
      if (gone) line(false);
      t.wait(Math.min(ms, deadline ? deadline - t.now - 300 : ms)); // a clock goes on, and may end the step
      const after = [t.g.stepKey, t.cards.picks.length, people.filter((p) => t.seat(p).away).length];
      line(true);
      return { at, after };
    };
    const x = go(true);
    if (!x) break;
    const y = go(false);
    assert.deepEqual(x.after, y.after, `${level}: ${ms / 1000} s without Wi-Fi in ${x.at}`);
    if (x.after[0] === x.at) steps.push(x.at);
  }
  assert.ok(new Set(steps).size > 30, `${new Set(steps).size} steps`);
});
await check('after the Wi-Fi is back the phones come one by one: nobody is "off" because another one was faster', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 1 }).start('auction').to('BID').next().next(); // the second evening: now everybody ready = the envelopes open
  const people = [...t.g.players.values()];
  assert.deepEqual([t.day.round, t.day.stage], [1, 'write']);
  people.forEach((p) => { p.connected = false; });
  t.wait(20000);
  people[0].connected = true;
  t.wait(OFF_MS - 1000);
  assert.deepEqual([t.day.stage, people.filter((p) => t.seat(p).away).length], ['write', 0]);
  t.wait(1500);
  assert.equal(people.filter((p) => t.seat(p).away).length, people.length - 1, 'who does not come back at all is off');
});
await check('no clock: the class is talking, and phones fall asleep. No robot makes a choice that you can make only once', () => {
  const table = (level) => new Table({ homes: 7, producers: 4, guardians: 1, seed: 5 }).start(level).to(LEVELS[level].phases[1]);
  const sleep = (list, t, ms = 60000) => { list.forEach((p) => { p.connected = false; }); t.wait(ms); };
  // the first part of The Broken Promise: a producer chooses once
  let t = table('balance');
  sleep(t.plants.slice(0, 3), t);
  assert.deepEqual([t.day.noClock, t.day.stage, t.day.choice.size], [true, 'own', 0]);
  t.plants[0].connected = true;
  t.wait(300);
  assert.equal(t.say(t.plants[0], { t: 'act', kind: 'choose', n: 1 }), null);
  // ... and with a clock a robot plays for the ones who are still away
  while (t.day.slot === 0) t.next();
  assert.equal(t.day.stage, 'own');
  t.wait(OFF_MS - 1000);
  assert.equal(t.day.choice.has(t.plants[1].id), false, 'ten seconds to wake the phone up');
  t.wait(10000);
  assert.ok(t.day.stage !== 'own' || t.plants.slice(1, 3).every((p) => t.day.choice.has(p.id)));
  // the first gate of The Fix-It Shop: emergency bricks cost money
  t = table('trade');
  sleep(t.guards, t);
  assert.deepEqual([t.day.noClock, t.day.booked[0], t.day.orders.filter((o) => o.pid === t.guards[0].id).length], [true, 0, 0]);
  // the first hunt: the numbers on the screens do not move when phones fall asleep, and the Guardian still has the inspection
  t = table('trade');
  t.say(t.homes[0], { t: 'card', card: 'dirty' });
  t.next();
  assert.equal(t.say(t.homes[0], { t: 'use', on: true }), null);
  t.to('HUNT').wait(1000);
  const others = [...t.homes, ...t.plants].filter((p) => p !== t.homes[0]);
  others.slice(0, 5).forEach((p) => assert.equal(t.say(p, { t: 'point', id: t.homes[0].id }), null));
  const see = () => { const h = t.pub().cards.hunt; return [h.stage, h.pointed, h.people, h.fingers, h.left]; };
  assert.deepEqual(see(), ['point', 5, 11, 4, 1]);
  sleep([...others.slice(0, 8), t.guards[0]], t);
  assert.deepEqual(see(), ['point', 5, 11, 4, 1]);
  t.guards[0].connected = true;
  t.wait(300);
  assert.equal(t.say(t.guards[0], { t: 'inspect', id: t.homes[0].id }), null);
  others.slice(8).forEach((p) => t.say(p, { t: 'point', id: t.homes[1].id }));
  t.say(t.homes[0], { t: 'point', id: t.homes[1].id });
  t.wait(300);
  assert.equal(see()[0], 'point', 'three people sleep and did not point yet: the game master ends this hunt');
  t.next();
  assert.equal(see()[0], 'verdict');
});
await check('a Guardian who is not there when the hunt ends: a robot inspects, and not before', () => {
  for (const auto of [false, true]) {
    const t = new Table({ homes: 7, producers: 4, guardians: 1, seed: 5, settings: { auto } }).start('trade').to('TRADE');
    t.say(t.homes[0], { t: 'card', card: 'dirty' });
    t.next();
    assert.equal(t.say(t.homes[0], { t: 'use', on: true }), null);
    t.to('HUNT').wait(300);
    t.guards[0].connected = false;
    [...t.homes, ...t.plants].forEach((p, i, all) => t.say(p, { t: 'point', id: all[(i + 1) % all.length].id }));
    t.wait(15000);
    assert.deepEqual([t.cards.stage, t.cards.picks.length], ['point', 0], `auto ${auto}`);
    if (auto) t.until(() => t.cards.stage !== 'point', 60000);
    else t.wait(60000).next();
    assert.deepEqual([t.cards.stage, t.cards.picks.filter((p) => p.by === t.guards[0].id).length], ['verdict', 1], `auto ${auto}`);
  }
});
/** One person in this role, and robots who play well in all other chairs. Returns [table, person], at the briefing of the level. */
const alone = (level, role, seed) => {
  const t = new Table({ homes: 0, producers: 0, guardians: 0, [role]: 1, seed, settings: { auto: true, cards: false } }).start(level);
  const [p] = t.g.players.values();
  t.g.addPlayer('Late'); // somebody who waits for the next level: one phone with a line, so it is not the Wi-Fi
  return [t, p];
};
/** The points of a seat when nobody looks at the phone that was off. */
const played = (t, a) => {
  const { here, rounds } = a;
  Object.assign(a, { here: true, rounds: new Map() });
  const { points } = results(t.g.level, t.g.L)[a.id];
  Object.assign(a, { here, rounds });
  return points;
};
await check('a phone that is off the whole level: exactly 30 points in every level and every role, however well the robot plays', () => {
  const robot = [];
  for (const level of ORDER) for (const role of ['homes', 'producers', 'guardians']) for (const seed of [3, 4, 5]) {
    const [t, p] = alone(level, role, seed);
    p.connected = false;
    t.to(LEVELS[level].phases[1]).until(() => t.g.phase === 'RESULTS', 900000);
    const r = t.pub().results[p.id];
    assert.deepEqual([r.points, r.stars, r.headline, r.score], [BANK.missed, 0, 'Your phone was off', 'phone off'], `${level} ${role}`);
    assert.match(r.how, /off the whole level.* 30 points/);
    assert.equal(p.scores[level].bank.lines[0].eur, BANK.missed * BANK.perPoint);
    if (level === 'balance') robot.push(played(t, t.seat(p)));
  }
  assert.ok(robot.filter((x) => x > 60).length >= 6, `the robot itself plays well, so the rule matters: ${robot}`);
});
await check('a phone that is off in a part of the rounds: so many points less are possible, and the phone says why', () => {
  let less = 0;
  for (const role of ['homes', 'producers', 'guardians']) for (const off of [[], [1], [0, 2], [1, 2, 3]]) for (const seed of [1, 2, 3, 4, 5]) {
    const [t, p] = alone('balance', role, seed);
    t.to('LIVE');
    while (t.g.phase === 'LIVE') {
      p.connected = !off.includes(t.day.slot);
      t.wait(150);
    }
    const a = t.seat(p);
    const rounds = [...a.rounds.values()];
    const gone = rounds.filter((x) => !x).length;
    assert.ok([...a.rounds].every(([slot, on]) => on === !off.includes(slot)), `${role} ${off}`);
    const most = Math.round(100 - (70 * gone) / rounds.length);
    const raw = played(t, a);
    const r = t.pub().results[p.id];
    assert.equal(r.points, Math.min(raw, most), `${role} ${off}`);
    const said = r.how.match(/off (?:in (\d) of (\d) rounds|when it was your turn).* So you get (\d+) points at most$/);
    assert.equal(!!said, raw > most);
    if (said) assert.deepEqual([said[1] || String(gone), said[2] || String(gone), said[3]], [String(gone), String(rounds.length), String(most)]);
    less += !!said;
  }
  assert.ok(less >= 9, `the rule was needed ${less} times`);
});
await check('a phone that falls asleep for a moment in every round costs nothing', () => {
  for (const role of ['homes', 'producers', 'guardians']) {
    const [t, p] = alone('balance', role, 2);
    t.to('LIVE');
    let k = 0;
    while (t.g.phase === 'LIVE') {
      p.connected = k++ % 6 < 2; // two of every six moments
      t.wait(150);
    }
    const a = t.seat(p);
    assert.ok([...a.rounds.values()].every(Boolean));
    assert.equal(t.pub().results[p.id].points, played(t, a), role);
  }
});
await check('two Guardians in shifts: who is gone in the own shift gets 30 points at most, and the other one keeps the points', () => {
  for (const level of ['market', 'balance', 'trade', 'race']) {
    const t = new Table({ homes: 6, producers: 4, guardians: 2, seed: 6, settings: { auto: true, cards: false, pace: 0.3 } }).start(level).to(LEVELS[level].phases[1]);
    const [gone, here] = t.guards;
    const duty = () => (t.day ? t.day.onDuty() : t.g.onDuty());
    let last = null;
    while (t.g.phase !== 'RESULTS') {
      gone.connected = !['PLAN', LEVELS[level].phases[1]].includes(t.g.phase) || duty() !== t.seat(gone);
      if (duty() === t.seat(here) && last !== t.g.stepKey) { t.say(here, level === 'market' ? { t: 'flag', slot: 3, on: true } : { t: 'act', kind: level === 'race' ? 'places' : 'price', n: 2 }); last = t.g.stepKey; }
      t.wait(150);
    }
    const pub = t.pub();
    assert.ok(pub.results[gone.id].points <= BANK.missed, `${level}: ${pub.results[gone.id].points}`);
    if (played(t, t.seat(gone)) > BANK.missed) assert.match(pub.results[gone.id].how, /off when it was your turn/);
    assert.equal(pub.results[here.id].points, played(t, t.seat(here)), level);
  }
});

console.log('engine: phones that send nonsense');
const NONSENSE = [undefined, null, '', 'x', -1, 4, 99, 1e999, -1e999, NaN, 0.5, true, [], [1], {}, { a: 1 }, '__proto__', 'constructor', '2', [null, null], '😈'];
await check('every message with every kind of nonsense, for every role, in every phase of every level: no crash, and the numbers stay numbers', () => {
  let sent = 0;
  for (const level of ORDER) {
    const t = new Table({ homes: 3, producers: 2, guardians: 1, settings: { auto: true, pace: 0.1 } }).start(level);
    const people = [t.homes[0], t.plants[0], t.guards[0]];
    let k = 0;
    for (let step = 0; step < 60 && !(t.g.phase === 'RESULTS'); step++) {
      for (const p of people) for (let j = 0; j < 24; j++) {
        const x = NONSENSE[(k += 7) % NONSENSE.length];
        const y = NONSENSE[(k += 5) % NONSENSE.length];
        const kinds = ['choose', 'help', 'price', 'offer', 'take', 'cancel', 'gas', 'buy', 'dial', 'write', 'back', 'places', 'factory', x];
        const m = [
          { t: 'sched', ev0: x, ev1: y, laundry: x, bat: y }, { t: 'sched', ev0: 1, ev1: 0, laundry: 2, bat: [x, y, x, y] }, { t: 'gas', slot: x, n: y }, { t: 'hems', on: x, strategy: y }, { t: 'flag', slot: x }, { t: 'lock', v: x }, { t: 'autofit' }, { t: 'fuse:reset' },
          { t: 'card', card: x }, { t: 'use', on: x }, { t: 'point', id: x }, { t: 'inspect', id: y }, { t: x }, { t: 'act' },
          { t: 'act', kind: kinds[k % kinds.length], n: x, price: y, slot: x, side: y, id: x }, { t: 'act', kind: kinds[(k + 3) % kinds.length], n: y, price: x, slot: j % 4, side: 'sell', id: y }, { t: 'act', kind: kinds[(k + 6) % kinds.length], n: x, price: y, slot: j % 4, side: 'buy', car: x, wind: y, room: x },
        ][(k + j) % 17];
        const r = t.say(p, m);
        sent++;
        assert.ok(r === null || typeof r === 'string', `${JSON.stringify(m)} -> ${r}`);
      }
      const text = JSON.stringify(t.g.publicView(t.now)) + people.map((p) => JSON.stringify(t.g.privateView(p.id, t.now))).join('');
      assert.ok(!/NaN|Infinity|undefined/.test(text));
      for (const h of t.g.L.hh) assert.ok(h.sched.ev.every((s) => s === null || [0, 1, 2, 3].includes(s)) && h.sched.bat.every((b) => Number.isInteger(b) && Math.abs(b) <= 2));
      for (const p of t.g.L.prod) assert.ok(p.gas.every((n) => Number.isInteger(n) && n >= 0));
      if (step % 3 === 2) t.next(); else t.wait(700);
    }
    t.to('RESULTS');
    for (const r of Object.values(t.g.L.results)) assert.ok(Number.isFinite(r.net) && Number.isFinite(r.points) && r.points >= 0 && r.points <= 100 && Number.isFinite(r.bank.eur));
  }
  assert.ok(sent > 5000, String(sent));
});
await check('settings start with the documented values, and every kind of news is known to the screens', () => {
  assert.deepEqual(new Game('AAAA', 'h', 1).settings, DEFAULTS);
  const kinds = new Set();
  for (const seed of [1, 2, 3]) {
    const t = new Table({ homes: 6, producers: 3, seed, settings: { auto: true, pace: 0.3 } }).start();
    const log = t.g.log.bind(t.g);
    t.g.log = (icon, actor, text, sev, meta) => { kinds.add((meta && meta.kind) || 'info'); assert.ok(icon && actor && text, 'news has an icon, a name and a text'); log(icon, actor, text, sev, meta); };
    for (let i = 0; i < 40 && t.g.phase !== 'FINAL'; i++) t.wait(60000).next();
  }
  for (const k of kinds) assert.ok(TICKER_KINDS.includes(k), k);
});
