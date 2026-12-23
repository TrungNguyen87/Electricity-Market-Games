// The situations that shoot.mjs draws: { name, pub, me, ui } for the phones, { name, pub, ui } for the big screen.
// They come straight from the rules on a fake clock, so nothing has to be clicked and nothing can time out.
// ui = what this phone has open (for example the secret card), or which button of the big screen was pressed.
import { Table } from '../kit.js';
import { People } from '../people.js';

const copy = (x) => JSON.parse(JSON.stringify(x));
const act = (kind, more = {}) => ({ t: 'act', kind, ...more });

/** A table that remembers situations. home(0), plant(0), guard(0) = the players. */
class Film extends Table {
  constructor(options, out) {
    super(options);
    this.out = out;
  }
  home = (i = 0) => this.homes[i];
  plant = (i = 0) => this.plants[i];
  guard = (i = 0) => this.guards[i];
  shot(name, player, ui) {
    const pub = this.pub();
    delete pub.plans; // only the big screen gets the plans of everybody
    this.out.push({ name, pub, me: this.me(player), ui });
  }
  /** One picture per role. */
  all(name) {
    this.shot(`${name}-producer`, this.plant());
    this.shot(`${name}-home`, this.home());
    this.shot(`${name}-guardian`, this.guard());
  }
  do(player, message) {
    const no = this.say(player, message);
    if (no) throw new Error(`${player.name} ${JSON.stringify(message)}: ${no}`);
    return this;
  }
}

function lobby(out) {
  const t = new Film({ homes: 1, producers: 1, guardians: 0, seed: 3 }, out);
  const guard = t.g.addPlayer('Maximiliaan van de Ven', 'GUARDIAN');
  t.shot('L0-lobby-home', t.home());
  t.shot('L0-lobby-producer', t.plant());
  t.shot('L0-lobby-guardian', guard);
  for (let i = 0; i < 24; i++) t.g.addPlayer(`Player ${i}`, ['HOUSEHOLD', 'PRODUCER', 'HOUSEHOLD'][i % 3]);
  t.shot('L0-lobby-27-people', guard);
}

function level1(out) {
  const t = new Film({ homes: 3, producers: 2, guardians: 1, seed: 7 }, out).start(1);
  t.all('L1-brief');
  t.next().wait(300);
  t.all('L1-day1-start');
  t.do(t.guard(), { t: 'flag', slot: 3 }).wait(1000);
  t.do(t.home(), { t: 'sched', ev0: 0, ev1: 2, laundry: 2, bat: [0, 0, 0, -1] }).do(t.plant(), { t: 'gas', slot: 3, n: 2 }).wait(5000);
  t.all('L1-day1-busy');
  t.say(t.home(1), { t: 'sched', ev0: 3, ev1: 3, laundry: 3, bat: [0, 0, 0, 0] }); // too much at once
  t.shot('L1-day1-fuse-tripped-home', t.home(1));
  t.do(t.home(1), { t: 'fuse:reset' }).until(() => t.g.L.quiet);
  t.all('L1-day1-last-seconds');
  t.to('CLEARING');
  t.all('L1-day1-bill');
  t.next().wait(400);
  t.all('L1-day2-start');
  t.do(t.home(), { t: 'hems', on: true, strategy: 'bill' }).wait(9000);
  t.shot('L1-day2-hems-home', t.home());
  t.to('RESULTS');
  t.all('L1-results');
}

/** One producer for the whole town has so many gas plants that the switch becomes a stepper: with 5 homes 8 plants, with 10 homes 14 or more. */
function manyPlants(out) {
  for (const homes of [5, 10]) {
    const t = new Film({ homes, producers: 1, guardians: 0, seed: 7 }, out).start(1).next().wait(1000);
    const slot = t.me(t.plant()).share.indexOf(Math.max(...t.me(t.plant()).share));
    t.shot(`L1-one-producer-${homes}-homes-start`, t.plant(), { producer: { slot } });
    t.do(t.plant(), { t: 'gas', slot, n: t.me(t.plant()).share[slot] });
    t.shot(`L1-one-producer-${homes}-homes-share`, t.plant(), { producer: { slot } });
  }
}

function level2(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 11 }, out).start(2);
  const d = () => t.day;
  t.all('L2-brief');
  t.next().wait(300);
  t.all('L2-1night-own');
  t.do(t.plant(0), act('choose', { n: 1 })).wait(300);
  t.shot('L2-1night-chosen-producer', t.plant());
  t.do(t.plant(1), act('choose', { n: 0 })).do(t.plant(2), act('choose', { n: 1 })).wait(150);
  if (d().stage === 'help') {
    t.all('L2-1night-help');
    t.wait(2300).do(t.guard(), act('price')).wait(450);
    const helper = t.homes.find((p) => d().tagOf(t.seat(p)) <= d().price);
    if (helper) t.do(helper, act('help')).wait(300).shot('L2-1night-joined-home', helper);
    t.shot('L2-1night-raised-guardian', t.guard());
  }
  while (d().stage !== 'bill') t.next(); // the Night has no clock
  t.wait(150).all('L2-1night-bill');
  ['2morning', '3afternoon', '4evening'].forEach((name, i) => {
    while (d().slot < i + 1) t.next();
    t.wait(300).all(`L2-${name}-own`);
    if (i) t.do(t.home(), act('bet', { price: 60 })).wait(300).shot(`L2-${name}-bet-home`, t.home()); // right in the Afternoon, wrong in the Evening
    t.do(t.plant(), act('choose', { n: Math.min(i + 1, d().max) }));
    if (i === 1) t.do(t.plant(1), act('choose', { n: 1 })).do(t.plant(2), act('choose', { n: 1 }));
    if (d().stage === 'own') t.next();
    t.wait(300);
    if (d().stage === 'help') t.all(`L2-${name}-help`);
    if (i === 2) { // the price went up: now it is more than the price tag of somebody
      t.wait(2300).do(t.guard(), act('price')).wait(300);
      t.shot('L2-4evening-good-price-home', t.homes.find((p) => d().tagOf(t.seat(p)) < d().price));
    }
    t.until(() => d().stage === 'bill', 60000).all(`L2-${name}-bill`);
  });
  t.to('RESULTS').all('L2-results');

  // The Night of a bigger class that plays well: a bill without emergency power, for the tutorial.
  const w = new Film({ homes: 9, producers: 4, guardians: 1, seed: 11 }, out).start(2).next();
  const s = () => w.day;
  const missing = (p) => -s().pr.get(p.id).delta[0];
  const short = w.plants.slice().sort((a, b) => missing(b) - missing(a))[0]; // the biggest broken promise
  w.plants.forEach((p) => w.do(p, act('choose', { n: p === short ? 1 : 0 })));
  while (s().stage === 'own') w.next();
  for (let i = 0; i < 30 && s().stage === 'help'; i++) {
    w.homes.filter((p) => s().tagOf(w.seat(p)) <= s().price).forEach((p) => w.say(p, act('help')));
    w.wait(2300);
    if (s().stage === 'help') w.say(w.guard(), act('price'));
  }
  w.shot('L2-5well-bill-producer', short);
  w.shot('L2-5well-bill-home', w.homes.find((p) => s().helps.some((h) => h.id === p.id)));
}

function level3(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 5 }, out).start(3);
  const d = () => t.day;
  const all = (name) => (t.all(name), t.shot(`${name}-producer2`, t.plant(1)));
  t.all('L3-brief');
  t.next().wait(300);
  all('L3-1night-start');
  t.do(t.plant(), act('offer', { slot: 0, side: d().pos(t.seat(t.plant()), 0) < 0 ? 'buy' : 'sell', price: 60 }));
  t.do(t.home(1), act('offer', { slot: 0, side: 'buy', price: 40 })).do(t.home(2), act('offer', { slot: 0, side: 'sell', price: 80 })).wait(600);
  all('L3-1night-board');
  t.next().wait(4000);
  all('L3-2morning-start');
  t.do(t.plant(), act('offer', { slot: 1, side: 'buy', price: 40 })).do(t.home(), act('offer', { slot: 1, side: 'sell', price: 80 })).do(t.home(3), act('offer', { slot: 1, side: 'sell', price: 60 })).wait(9000);
  all('L3-2morning-board');
  t.until(() => d().gasShut, 90000);
  all('L3-2morning-last-call');
  t.until(() => d().open === 2, 90000).wait(300);
  all('L3-3afternoon');
  t.until(() => d().open === 3, 90000).wait(3000);
  all('L3-4evening');
  t.to('RESULTS');
  all('L3-results');
}

function level4(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 5 }, out).start(4);
  const d = () => t.day;
  const bid = (p, extra) => t.do(p, act('offer', { price: d().job(t.seat(p)).cost + extra }));
  t.all('L4-brief');
  t.next().wait(300);
  t.all('L4-1offer-start');
  bid(t.plant(0), 20);
  bid(t.home(0), 60);
  bid(t.home(1), 10);
  bid(t.home(2), 30);
  t.wait(300).all('L4-1offer-given');
  bid(t.plant(1), 90);
  bid(t.plant(2), 15);
  bid(t.home(3), 5);
  bid(t.home(4), 40);
  t.wait(20000).all('L4-1buy');
  t.do(t.guard(), act('wish', { n: d().need + 1 })).wait(200).shot('L4-1buy-spare-guardian', t.guard());
  t.do(t.guard(), act('shout')).wait(300).all('L4-1lower');
  t.until(() => d().stage === 'buy', 20000).do(t.guard(), act('buy')).wait(200).all('L4-1test');
  t.shot('L4-1test-chosen-home', t.home(1));
  t.next().wait(3000).all('L4-2offer');
  t.until(() => d().stage === 'buy', 60000).do(t.guard(), act('wish', { n: d().need - 1 })).wait(200).shot('L4-2buy-too-few-guardian', t.guard());
  t.do(t.guard(), act('buy')).wait(200).all('L4-2trip');
  t.next().until(() => d().round === 2 && d().stage === 'buy', 90000).shot('L4-3buy-guardian', t.guard());
  t.to('RESULTS').all('L4-results');
}

/** The money, the secret cards, the hunt and the help window. */
function cards(out) {
  const t = new Film({ homes: 7, producers: 4, guardians: 1, seed: 11 }, out).start(1);
  const open = { cards: { open: true } };
  const help = (tab) => ({ tutorial: { open: true, tab } });
  const pick = (list) => list.forEach(([p, card]) => t.do(p, { t: 'card', card }));
  const use = (list) => list.forEach((p) => t.do(p, { t: 'use', on: true }));
  t.next().wait(4000);
  for (const tab of ['goal', 'money', 'who']) t.shot(`C1-help-${tab}`, t.home(), help(tab));
  t.shot('C1-help-try-home', t.home(), help('try'));
  t.shot('C1-help-try-producer', t.plant(), help('try'));
  t.shot('C1-help-try-guardian', t.guard(), help('try'));
  t.to('CLEARING').shot('C2-choose-card', t.home());
  pick([[t.home(0), 'dirty'], [t.plant(0), 'generator'], [t.home(1), 'fair'], [t.guard(), 'fair'], [t.home(2), 'dirty'], [t.home(3), 'dirty'], [t.plant(1), 'dirty']]);
  t.shot('C2-card-chosen', t.home());
  t.to('PLAN').wait(5000);
  t.shot('C3-bar', t.home());
  t.shot('C3-must-choose', t.home(5));
  t.shot('C4-dirty', t.home(), open);
  t.shot('C4-generator', t.plant(), open);
  t.shot('C4-fair', t.home(1), open);
  t.shot('C4-must-choose', t.home(5), open);
  use([t.home(0), t.plant(0), t.home(2), t.home(3), t.plant(1)]);
  t.shot('C4-dirty-on', t.home(), open);
  t.to('CLEARING').shot('C5-lights-out-home', t.home());
  t.shot('C5-lights-out-generator', t.plant());
  const listened = () => t.until(() => t.now >= t.g.inspectAt); // first everybody points, then the Guardian may inspect
  t.to('HUNT').shot('C6-hunt-home', t.home(1));
  t.shot('C6-listen-guardian', t.guard());
  const list = t.cards.suspects();
  for (const p of [t.home(1), t.home(4)]) t.do(p, { t: 'point', id: list[0].id });
  t.shot('C6-pointed-home', t.home(1));
  listened().shot('C6-hunt-guardian', t.guard());
  t.shot('C6-pick-guardian', t.guard(), { cards: { pick: list[0].id } });
  t.do(t.guard(), { t: 'inspect', id: list[0].id });
  if (t.cards.stage === 'point') t.do(t.guard(), { t: 'inspect', id: list[1].id });
  t.shot('C7-verdict-home', t.home(1));
  t.shot('C7-verdict-cheat', t.home(0));
  t.shot('C7-verdict-guardian', t.guard());
  t.to('RESULTS').shot('C8-results-fair', t.home(1));
  t.shot('C8-results-dirty', t.home(0));
  t.shot('C8-results-generator', t.plant(0));
  t.shot('C8-results-guardian', t.guard());
  t.to('BRIEF', 2).shot('C9-L2-brief-home', t.home());
  pick([[t.home(0), 'dirty'], [t.home(2), 'dirty'], [t.plant(0), 'generator'], [t.guard(), 'dirty'], [t.plant(1), 'dirty']]);
  t.to('LIVE').wait(1000).shot('C9-L2-practice-round', t.home(), open);
  t.next().next().next().wait(2000).shot('C9-L2-own-bar', t.plant(1));
  t.shot('C9-L2-own', t.plant(1), open);
  use([t.home(0), t.plant(1)]);
  t.until(() => t.day.stage === 'help').wait(1500).shot('C9-L2-help', t.home(2), open);
  t.until(() => t.day.stage === 'bill').shot('C9-L2-bill', t.home());
  t.shot('C9-L2-guardian', t.guard(), open);
  t.to('HUNT');
  listened();
  const cheat = t.cards.suspects().find((x) => t.cards.tricksOf(x.id).length);
  t.do(t.guard(), { t: 'inspect', id: cheat.id }).shot('C9-hush-money-guardian', t.guard());
  const paid = [...t.homes, ...t.plants].find((p) => p.id === cheat.id);
  if (paid) t.shot('C9-hush-money-cheat', paid);
  t.to('FINAL', 4).shot('L5-final-home', t.home());
  t.shot('L5-final-guardian', t.guard());
}

/** Every phone situation, in groups that do not depend on each other. */
export const PHONES = { lobby, level1, manyPlants, level2, level3, level4, cards };
export function phones(groups = Object.keys(PHONES)) {
  const out = [];
  for (const name of groups) PHONES[name](out);
  return out;
}

/** The big screen during one complete game of a scripted class. */
export function bigScreen({ homes = 11, producers = 5, guardians = 2, seed = 5, cards = { dirty: 0.25, generator: 0.12 } } = {}) {
  const out = [];
  const empty = new Table({ homes: 0, producers: 0, guardians: 0 });
  out.push({ name: '00-lobby-empty', pub: empty.pub() });
  const t = new Table({ homes, producers, guardians, seed });
  const { g } = t;
  const people = new People(g, { seed, cards });
  const shot = (name, ui) => out.push({ name, ui, pub: copy(g.publicView(t.now)) });
  const run = (ms) => {
    for (const end = t.now + ms; t.now < end; ) {
      people.step(t.now);
      t.wait(150);
    }
  };
  const until = (fn, max = 300000) => {
    const end = t.now + max;
    while (!fn() && t.now < end) run(150);
    if (!fn()) throw new Error(`never happened: ${fn}`);
  };
  const debrief = (level) => {
    shot(`${level}9-results`);
    shot(`${level}9-results-one-player`, { act: 'reveal:who', data: { id: [...g.players.values()].slice(0, 2).pop().id } });
    for (let i = 0; i < 4; i++) shot(`${level}9-results-page${i + 1}`, { act: 'reveal:go', data: { i } });
  };
  const hunt = (level) => {
    if (g.phase !== 'HUNT') return;
    run(8000);
    if (g.L.cards.stage === 'point') shot(`${level}8-hunt`);
    until(() => g.L.cards.stage === 'verdict' || (!g.deadline && t.now - g.phaseStarted > 40000));
    if (g.L.cards.stage === 'point') t.next(); // the first hunt has no clock
    shot(`${level}8-verdict`);
    t.next();
  };

  shot('01-lobby');
  shot('01-lobby-code', { act: 'floor:qr' });
  t.start(1);
  shot('10-brief');
  t.next();
  run(1500);
  shot('11-day1-start');
  run(38000);
  shot('11-day1-busy');
  until(() => g.deadline - t.now < 9000);
  shot('11-day1-last-seconds');
  until(() => t.now >= g.deadline);
  shot('11-day1-over');
  t.next();
  shot('12-day1-bill-start');
  run(9000);
  shot('12-day1-bill', { wait: 9000 });
  t.next();
  run(20000);
  shot('13-day2-hems');
  until(() => t.now >= g.deadline);
  t.next();
  run(200);
  shot('14-day2-bill', { wait: 9000 });
  t.next();
  hunt(1);
  debrief(1);

  t.next();
  run(9000);
  shot('20-brief');
  t.next();
  run(1500);
  shot('21-night-own-start');
  while (g.phase === 'LIVE') {
    const d = t.day;
    const key = `${d.slot}${d.stage}`;
    const same = () => g.phase === 'LIVE' && `${d.slot}${d.stage}` === key;
    run(d.stage === 'bill' ? 1200 : 6500);
    if (!same()) continue;
    shot(`2${d.slot + 2}-${['night', 'morning', 'afternoon', 'evening'][d.slot]}-${d.stage}`);
    until(() => !same() || (!d.stageEnd && t.now - d.stageAt > 30000));
    if (same()) t.next();
  }
  hunt(2);
  debrief(2);

  t.next();
  run(9000);
  shot('30-brief');
  t.next();
  while (g.phase === 'TRADE') {
    const d = t.day;
    const { open } = d;
    const same = () => g.phase === 'TRADE' && d.open === open;
    run(16000);
    if (!same()) continue;
    shot(`3${open + 1}-${['night', 'morning', 'afternoon', 'evening'][open]}-board`);
    until(() => !same() || (d.noClock && t.now - d.openedAt > 60000));
    if (same()) t.next();
    if (g.phase !== 'TRADE') break;
    run(900);
    shot(`3${open + 1}-${['night', 'morning', 'afternoon', 'evening'][open]}-gate`);
  }
  hunt(3);
  debrief(3);

  t.next();
  run(9000);
  shot('40-brief');
  t.next();
  while (g.phase === 'CABLE') {
    const d = t.day;
    const key = `${d.round}${d.stage}`;
    const same = () => g.phase === 'CABLE' && `${d.round}${d.stage}` === key;
    run(5000);
    if (!same()) continue;
    shot(`4${d.round + 1}-${['afternoon', 'night', 'evening'][d.round]}-${d.stage}`);
    until(() => !same() || (!d.stageEnd && t.now - d.stageAt > 30000));
    if (same()) t.next();
  }
  hunt(4);
  debrief(4);
  t.next();
  shot('50-final');
  return out;
}
