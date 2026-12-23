// The situations that shoot.mjs draws: { name, pub, me, ui } for the phones, { name, pub, desk, ui } for the big screen and the screen of the game master.
// They come straight from the rules on a fake clock, so nothing has to be clicked and nothing can time out.
// ui = what this phone has open (for example the secret card), or which button of the big screen was pressed. desk = what only the game master gets.
import { Table } from '../kit.js';
import { People } from '../people.js';

const DAY = ['night', 'morning', 'afternoon', 'evening'];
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
  t.shot('lobby-home', t.home());
  t.shot('lobby-producer', t.plant());
  t.shot('lobby-guardian', guard);
  for (let i = 0; i < 24; i++) t.g.addPlayer(`Player ${i}`, ['HOUSEHOLD', 'PRODUCER', 'HOUSEHOLD'][i % 3]);
  t.shot('lobby-27-people', guard);
}

function market(out) {
  const t = new Film({ homes: 3, producers: 2, guardians: 1, seed: 7 }, out).start('market');
  t.all('market-brief');
  t.next().wait(300);
  t.all('market-day1-start');
  t.do(t.guard(), { t: 'flag', slot: 3 }).wait(1000);
  t.do(t.home(), { t: 'sched', ev0: 0, ev1: 2, laundry: 2, bat: [0, 0, 0, -1] }).do(t.plant(), { t: 'gas', slot: 3, n: 2 }).wait(5000);
  t.all('market-day1-busy');
  t.say(t.home(1), { t: 'sched', ev0: 3, ev1: 3, laundry: 3, bat: [0, 0, 0, 0] }); // too much at once
  t.shot('market-day1-fuse-tripped-home', t.home(1));
  t.do(t.home(1), { t: 'fuse:reset' }).until(() => t.g.L.quiet);
  t.all('market-day1-last-seconds');
  t.to('CLEARING');
  t.all('market-day1-bill');
  t.next().wait(400);
  t.all('market-day2-start');
  t.do(t.home(), { t: 'hems', on: true, strategy: 'bill' }).wait(9000);
  t.shot('market-day2-hems-home', t.home());
  t.to('RESULTS');
  t.all('market-results');
}

/** One producer for the whole town has so many gas plants that the switch becomes a stepper: with 5 homes 8 plants, with 10 homes 14 or more. */
function manyPlants(out) {
  for (const homes of [5, 10]) {
    const t = new Film({ homes, producers: 1, guardians: 0, seed: 7 }, out).start('market').next().wait(1000);
    const slot = t.me(t.plant()).share.indexOf(Math.max(...t.me(t.plant()).share));
    t.shot(`market-one-producer-${homes}-homes-start`, t.plant(), { producer: { slot } });
    t.do(t.plant(), { t: 'gas', slot, n: t.me(t.plant()).share[slot] });
    t.shot(`market-one-producer-${homes}-homes-share`, t.plant(), { producer: { slot } });
  }
}

function balance(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 11 }, out).start('balance');
  const d = () => t.day;
  t.all('balance-brief');
  t.next().wait(300);
  t.all('balance-1night-own');
  let helper = null;
  t.do(t.plant(0), act('choose', { n: 1 })).wait(300);
  t.shot('balance-1night-chosen-producer', t.plant());
  t.do(t.plant(1), act('choose', { n: 0 })).do(t.plant(2), act('choose', { n: 1 })).wait(150);
  if (d().stage === 'help') {
    t.all('balance-1night-help');
    t.wait(2300).do(t.guard(), act('price')).wait(450);
    helper = t.homes.find((p) => d().tagOf(t.seat(p)) <= d().price);
    if (helper) t.do(helper, act('help')).wait(300).shot('balance-1night-joined-home', helper);
    t.shot('balance-1night-raised-guardian', t.guard());
  }
  while (d().stage !== 'bill') t.next(); // the Night has no clock
  t.wait(150).all('balance-1night-bill');
  if (helper) t.shot('balance-1night-bill-helper', helper); // the battery is emptier now ...
  ['2morning', '3afternoon', '4evening'].forEach((name, i) => {
    while (d().slot < i + 1) t.next();
    t.wait(300).all(`balance-${name}-own`);
    if (helper && !i) t.shot('balance-2morning-own-helper', helper); // ... so the price tag went up
    if (!i) t.shot('balance-2morning-own-short-producer', t.plants.reduce((a, b) => (t.me(b).day.delta < t.me(a).day.delta ? b : a))); // the biggest broken promise, for the tutorial
    if (i) t.do(t.home(), act('bet', { price: 60 })).wait(300).shot(`balance-${name}-bet-home`, t.home()); // right in the Afternoon, wrong in the Evening
    t.do(t.plant(), act('choose', { n: Math.min(i + 1, d().max) }));
    if (i === 1) t.do(t.plant(1), act('choose', { n: 1 })).do(t.plant(2), act('choose', { n: 1 }));
    if (d().stage === 'own') t.next();
    t.wait(300);
    if (d().stage === 'help') t.all(`balance-${name}-help`);
    if (i === 2) { // the price went up: now it is more than the price tag of somebody
      t.wait(2300).do(t.guard(), act('price')).wait(300);
      t.shot('balance-4evening-good-price-home', t.homes.find((p) => d().tagOf(t.seat(p)) < d().price));
    }
    t.until(() => d().stage === 'bill', 60000).all(`balance-${name}-bill`);
  });
  t.to('RESULTS').all('balance-results');

  // The Night of a bigger class that plays well: a bill without emergency power, for the tutorial.
  const w = new Film({ homes: 9, producers: 4, guardians: 1, seed: 11 }, out).start('balance').next();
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
  w.shot('balance-5well-bill-producer', short);
  w.shot('balance-5well-bill-home', w.homes.find((p) => s().helps.some((h) => h.id === p.id)));
}

function trade(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 5 }, out).start('trade');
  const d = () => t.day;
  const all = (name) => (t.all(name), t.shot(`${name}-producer2`, t.plant(1)));
  t.all('trade-brief');
  t.next().wait(300);
  t.plants.sort((a, b) => d().pos(t.seat(a), 1) - d().pos(t.seat(b), 1)); // plant() = who misses the most bricks in the Morning: the dice decide who that is
  all('trade-1night-start');
  t.do(t.plant(), act('offer', { slot: 0, side: d().pos(t.seat(t.plant()), 0) < 0 ? 'buy' : 'sell', price: 60 }));
  t.do(t.home(1), act('offer', { slot: 0, side: 'buy', price: 40 })).do(t.home(2), act('offer', { slot: 0, side: 'sell', price: 80 })).wait(600);
  all('trade-1night-board');
  t.next().wait(4000);
  all('trade-2morning-start');
  t.do(t.plant(), act('offer', { slot: 1, side: 'buy', price: 40 })).do(t.home(), act('offer', { slot: 1, side: 'sell', price: 80 })).do(t.home(3), act('offer', { slot: 1, side: 'sell', price: 60 })).wait(9000);
  all('trade-2morning-board');
  t.until(() => d().gasShut, 90000);
  all('trade-2morning-last-call');
  t.until(() => d().open === 2, 90000).wait(300);
  all('trade-3afternoon');
  t.until(() => d().open === 3, 90000).wait(3000);
  all('trade-4evening');
  t.to('RESULTS');
  all('trade-results');
}

function auction(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 2, seed: 5 }, out).start('auction');
  const d = () => t.day;
  const start = (p) => t.me(p).day.start;
  const write = (p, x = {}) => t.do(p, act('write', { ...start(p), ...x }));
  const everybody = [...t.homes, ...t.plants, ...t.guards];
  t.all('auction-brief');
  t.next().wait(300);
  t.all('auction-1monday-write');
  write(t.home(), { price: start(t.home()).price + 20 }).wait(300).shot('auction-1monday-closed-home', t.home());
  write(t.plant()).wait(300).shot('auction-1monday-closed-producer', t.plant());
  write(t.guard()).wait(300).shot('auction-1monday-closed-guardian', t.guard());
  write(t.home(4), { price: 20 }); // much too low: a sandwich
  write(t.plant(2), { price: 180 }); // much too expensive: a cold plant
  everybody.filter((p) => !t.me(p).day.mine).forEach((p) => write(p));
  t.next().wait(200).all('auction-1monday-open'); // no clock on Monday: the host opens the envelopes
  t.shot('auction-1monday-open-hungry-home', t.home(4));
  t.shot('auction-1monday-open-cold-producer', t.plant(2));
  t.next().wait(300).all('auction-2tuesday-write');
  t.shot('auction-2tuesday-write-hungry-home', t.home(4));
  t.shot('auction-2tuesday-write-cold-producer', t.plant(2));
  everybody.slice(0, -1).forEach((p) => write(p)); // the second Guardian forgets it
  t.until(() => d().stage === 'open', 90000).wait(200).all('auction-2tuesday-open');
  t.shot('auction-2tuesday-open-forgot-guardian', t.guard(1));
  t.next().wait(300).all('auction-3wednesday-write');
  write(t.plant(), { wind: 2 }).wait(300).shot('auction-3wednesday-closed-producer', t.plant());
  write(t.home()).wait(300).shot('auction-3wednesday-closed-home', t.home());
  everybody.filter((p) => !t.me(p).day.mine).forEach((p) => write(p));
  t.until(() => d().stage === 'open', 5000).wait(200).all('auction-3wednesday-open');
  t.next().wait(200).all('auction-4wind');
  t.to('RESULTS').all('auction-results');
}

function race(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 2, seed: 5 }, out).start('race');
  const d = () => t.day;
  const help = (p) => t.say(p, act('help')); // too late is fine here
  const all = (name) => (t.all(name), t.shot(`${name}-guardian2`, t.guard(1)));
  t.all('race-brief');
  const name = () => `race-${d().at + 1}${['morning', 'sun', 'sun', 'evening', 'evening', 'wind', 'evening'][d().at]}`;
  t.next().wait(300);
  for (let at = 0; at < 7 && t.g.phase === 'RACE'; at++) {
    all(`${name()}-forecast`);
    t.do(t.guard(at % 2), act('places', { n: t.pub().day.forecast.hi })).wait(200).shot(`${name()}-more-places-guardian`, t.guard(at % 2));
    while (d().stage === 'forecast') t.next();
    t.wait(800).all(`${name()}-race-start`);
    t.until(() => d().stage !== 'race' || d().step === 2, 20000);
    if (d().stage === 'race') {
      help(t.home());
      t.wait(150);
      if (d().stage === 'race') all(`${name()}-race`);
      t.until(() => d().stage !== 'race' || !d().open, 5000); // now the places are given
      if (d().stage === 'race') all(`${name()}-given`);
    }
    t.until(() => d().stage === 'result', 60000).wait(150);
    all(`${name()}-result`);
    t.next().wait(300);
    if (t.g.phase === 'RACE' && d().at <= at) break;
  }
  t.to('RESULTS').all('race-results');
}

/** A class that always sends enough help: the complete evening, also the race with too much wind. */
function wind(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 9 }, out).start('race').next().wait(300);
  const all = (name) => t.day.at > 3 && t.all(`race-${t.day.at + 1}${t.day.call.kind === 'wind' ? 'wind' : 'good'}-${name}`);
  for (let at = 0; at < 7 && t.g.phase === 'RACE'; at++) {
    all('forecast');
    t.do(t.guard(), act('places', { n: t.day.need }));
    while (t.day.stage === 'forecast') t.next();
    const players = [...t.homes, ...t.plants].filter((p) => !t.me(p).day.no).sort((a, b) => (t.me(b).day.stock - t.me(a).day.stock) * (t.day.call.kind === 'rush' ? 1 : -1));
    if (t.day.call.kind !== 'rush') t.wait(6000);
    players.forEach((p, i) => {
      if (i === 1) all('race');
      if (t.day.stage === 'race') t.say(p, act('help'));
    });
    if (t.day.stage === 'race') t.say(t.guard(), act('factory'));
    t.until(() => t.day.stage === 'result', 60000).wait(150);
    all('result');
    t.next().wait(300);
  }
  t.to('RESULTS').all('race-results-good');
}

/** Five hands for two places: the dice choose. */
function dice(out) {
  const t = new Film({ homes: 5, producers: 3, guardians: 1, seed: 5 }, out).start('race').next().wait(300);
  t.do(t.guard(), act('places', { n: 2 })).next().wait(400);
  t.homes.forEach((p) => t.say(p, act('help')));
  t.until(() => t.day.stage === 'result', 5000).wait(150);
  for (const p of t.homes.slice(0, 5)) t.shot(`race-1dice-${t.me(p).day.lost ? 'lost' : 'won'}-home`, p);
}

/** The money, the secret cards, the hunt and the help window. */
function cards(out) {
  const t = new Film({ homes: 7, producers: 4, guardians: 1, seed: 11 }, out).start('market');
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
  t.to('BRIEF', 'auction').shot('C9-auction-brief-home', t.home());
  pick([[t.home(0), 'dirty'], [t.plant(0), 'dirty']]);
  t.to('BID').next().next().wait(500).shot('C9-auction-home', t.home(), open);
  t.shot('C9-auction-producer', t.plant(), open);
  t.to('BRIEF', 'balance').shot('C9-balance-brief-home', t.home());
  pick([[t.home(0), 'dirty'], [t.home(2), 'dirty'], [t.plant(0), 'generator'], [t.guard(), 'dirty'], [t.plant(1), 'dirty']]);
  t.to('LIVE').wait(1000).shot('C9-balance-practice-round', t.home(), open);
  t.next().next().next().wait(2000).shot('C9-balance-own-bar', t.plant(1));
  t.shot('C9-balance-own', t.plant(1), open);
  use([t.home(0), t.plant(1)]);
  t.until(() => t.day.stage === 'help').wait(1500).shot('C9-balance-help', t.home(2), open);
  t.until(() => t.day.stage === 'bill').shot('C9-balance-bill', t.home());
  t.shot('C9-balance-guardian', t.guard(), open);
  t.to('HUNT');
  listened();
  const cheat = t.cards.suspects().find((x) => t.cards.tricksOf(x.id).length);
  t.do(t.guard(), { t: 'inspect', id: cheat.id }).shot('C9-hush-money-guardian', t.guard());
  const paid = [...t.homes, ...t.plants].find((p) => p.id === cheat.id);
  if (paid) t.shot('C9-hush-money-cheat', paid);
  // the same two, one level later: the phone of the Guardian warns
  t.to('BRIEF', 'trade');
  pick([[paid || t.home(0), 'dirty'], [t.guard(), 'dirty']]);
  t.to('TRADE').next().wait(1000);
  use([paid || t.home(0)]);
  t.to('HUNT');
  listened();
  t.shot('C9-hush-money-again', t.guard(), { cards: { pick: cheat.id } });
  t.to('FINAL', 'race').shot('final-home', t.home());
  t.shot('final-guardian', t.guard());
}

/** Too many dirty tricks: the lights go out, and the cards are over for the rest of the level. */
function dark(out) {
  const t = new Film({ homes: 6, producers: 4, guardians: 1, seed: 5 }, out).start('trade');
  const open = { cards: { open: true } };
  const cheats = [t.home(0), t.home(1), t.plant(0), t.plant(1)];
  for (const p of cheats) t.do(p, { t: 'card', card: 'dirty' });
  t.do(t.home(2), { t: 'card', card: 'generator' }).do(t.home(3), { t: 'card', card: 'fair' }).do(t.guard(), { t: 'card', card: 'dirty' });
  t.to('TRADE').next().wait(300).shot('dark-1before', t.home(3)); // a phone shows "Lights out" only when it saw the round before
  for (const p of [...cheats, t.home(2)]) t.do(p, { t: 'use', on: true });
  t.next().wait(300).shot('dark-2lights-out-home', t.home(3));
  t.shot('dark-3after-bar', t.home(3));
  t.shot('dark-3after-fair', t.home(3), open);
  t.shot('dark-3after-dirty', t.home(0), open);
  t.shot('dark-3after-generator', t.home(2), open);
  t.shot('dark-3after-guardian', t.guard(), open);
}

/** The button of a trick in every level: for which price? These words have to fit on one line. */
function tricks(out) {
  for (const level of ['auction', 'balance', 'trade', 'race']) {
    const t = new Film({ homes: 6, producers: 4, guardians: 1, seed: 5 }, out).start(level).next();
    t.do(t.home(), { t: 'card', card: 'dirty' });
    while (t.g.trickRound() === null) t.next();
    t.shot(`trick-${level}-1off-home`, t.home(), { cards: { open: true } });
    t.do(t.home(), { t: 'use', on: true }).shot(`trick-${level}-2on-home`, t.home(), { cards: { open: true } });
    if (level === 'balance') t.until(() => t.day.stage === 'help', 60000).shot(`trick-${level}-3help-home`, t.home(), { cards: { open: true } });
    if (level === 'trade') continue; // there the card works at every moment
    while (t.g.trickRound() !== null) t.next();
    t.shot(`trick-${level}-4asleep-home`, t.home(), { cards: { open: true } });
  }
}

/** Somebody comes in late, and three phones are off: the home and the producer all day, the Guardian in two of the four rounds. */
function late(out) {
  const t = new Film({ homes: 4, producers: 2, guardians: 1, seed: 5, settings: { cards: false, auto: true } }, out).start('market').to('PLAN');
  const guest = t.g.addPlayer('Sophie', 'HOUSEHOLD');
  t.shot('late-1waits-home', guest);
  t.to('RESULTS').shot('late-2waits-home', guest);
  t.to('LIVE', 'balance');
  const people = new People(t.g, { seed: 5 });
  while (t.g.phase === 'LIVE') {
    t.home().connected = t.plant().connected = false;
    t.guard().connected = t.day.slot % 2 === 1;
    people.step(t.now);
    t.wait(150);
  }
  for (const p of [t.home(), t.plant(), t.guard()]) p.connected = true;
  t.all('late-3phone-off');
  t.g.finish();
  t.shot('late-4podium-home', guest);
}

/** Every phone situation, in groups that do not depend on each other. */
export const PHONES = { lobby, market, manyPlants, auction, balance, trade, race, wind, dice, cards, tricks, dark, late };
export function phones(groups = Object.keys(PHONES)) {
  const out = [];
  for (const name of groups) PHONES[name](out);
  return out;
}

/** The big screen during one complete game of a scripted class. */
export function bigScreen({ homes = 11, producers = 5, guardians = 2, seed = 5, cards = { dirty: 0.25, generator: 0.12 } } = {}) {
  const out = [];
  const empty = new Table({ homes: 0, producers: 0, guardians: 0 });
  out.push({ name: 'lobby-empty', pub: empty.pub(), desk: { ...empty.g.deskView(), screens: 1 } });
  const t = new Table({ homes, producers, guardians, seed });
  const { g } = t;
  const people = new People(g, { seed, cards });
  const shot = (name, ui) => out.push({ name, ui, pub: { ...copy(g.publicView(t.now)), remote: null }, desk: { ...copy(g.deskView()), screens: 1 } });
  /** The same moment when the game master has a screen of their own: then the big screen has no buttons. */
  const bare = () => out.push({ ...out.at(-1), name: `${out.at(-1).name}-no-buttons`, pub: { ...out.at(-1).pub, remote: 'on' } });
  /** The same moment with "More controls" open. */
  const more = () => out.push({ ...out.at(-1), name: `${out.at(-1).name}-more`, more: true });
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
    shot(`${level}-results`);
    more();
    g.openResults([...g.players.values()].slice(0, 2).pop().id);
    shot(`${level}-results-one-player`);
    for (let i = 0; i < 4; i++) {
      g.turn(i);
      shot(`${level}-results-page${i + 1}`);
    }
  };
  const hunt = (level) => {
    if (g.phase !== 'HUNT') return;
    run(8000);
    if (g.L.cards.stage === 'point') shot(`${level}-hunt`);
    until(() => g.L.cards.stage === 'verdict' || (!g.deadline && t.now - g.phaseStarted > 40000));
    if (g.L.cards.stage === 'point') t.next(); // the first hunt has no clock
    shot(`${level}-verdict`);
    t.next();
  };

  shot('lobby');
  bare();
  shot('lobby-code', { act: 'floor:qr' });
  t.start('market');
  shot('market-brief');
  t.next();
  run(1500);
  shot('market-day1-start');
  run(38000);
  shot('market-day1-busy');
  bare();
  g.showCode(true);
  shot('market-day1-qr');
  g.showCode(false);
  shot('market-day1-announce', { ask: 'note' });
  until(() => g.deadline - t.now < 9000);
  shot('market-day1-last-seconds');
  until(() => t.now >= g.deadline);
  shot('market-day1-over');
  t.next();
  shot('market-day1-bill-start');
  run(9000);
  shot('market-day1-bill', { wait: 9000 });
  t.next();
  run(20000);
  shot('market-day2-hems');
  until(() => t.now >= g.deadline);
  t.next();
  run(200);
  shot('market-day2-bill', { wait: 9000 });
  t.next();
  hunt('market');
  debrief('market');

  t.next();
  run(9000);
  shot('auction-brief');
  t.next();
  run(9000);
  while (g.phase === 'BID') {
    const d = t.day;
    const key = `${d.round}${d.stage}`;
    const same = () => g.phase === 'BID' && `${d.round}${d.stage}` === key;
    run(d.stage === 'write' ? 4000 : 1500);
    if (!same()) continue;
    shot(`auction-${d.round + 1}${['monday', 'tuesday', 'wednesday'][d.round]}-${d.stage}`, { wait: 4000 });
    until(() => !same() || (!d.stageEnd && t.now - d.stageAt > 60000));
    if (same()) t.next();
  }
  hunt('auction');
  debrief('auction');

  t.next();
  run(9000);
  shot('balance-brief');
  t.next();
  run(1500);
  shot('balance-1night-own-start');
  while (g.phase === 'LIVE') {
    const d = t.day;
    const key = `${d.slot}${d.stage}`;
    const same = () => g.phase === 'LIVE' && `${d.slot}${d.stage}` === key;
    run(d.stage === 'bill' ? 1200 : 6500);
    if (!same()) continue;
    shot(`balance-${d.slot + 1}${DAY[d.slot]}-${d.stage}`);
    until(() => !same() || (!d.stageEnd && t.now - d.stageAt > 30000));
    if (same()) t.next();
  }
  hunt('balance');
  debrief('balance');

  t.next();
  run(9000);
  shot('trade-brief');
  t.next();
  while (g.phase === 'TRADE') {
    const d = t.day;
    const { open } = d;
    const same = () => g.phase === 'TRADE' && d.open === open;
    run(16000);
    if (!same()) continue;
    shot(`trade-${open + 1}${DAY[open]}-board`);
    until(() => !same() || (d.noClock && t.now - d.openedAt > 60000));
    if (same()) t.next();
    if (g.phase !== 'TRADE') break;
    run(900);
    shot(`trade-${open + 1}${DAY[open]}-gate`);
  }
  hunt('trade');
  debrief('trade');

  t.next();
  run(9000);
  shot('race-brief');
  t.next();
  run(1500);
  while (g.phase === 'RACE') {
    const d = t.day;
    const key = `${d.at}${d.stage}`;
    const same = () => g.phase === 'RACE' && `${d.at}${d.stage}` === key;
    run(d.stage === 'race' ? 5000 : 2500);
    if (!same()) continue;
    shot(`race-${d.at + 1}${DAY[d.call && d.call.slot]}-${d.stage}`, { wait: 1500 });
    until(() => !same() || (!d.stageEnd && d.stage !== 'race' && t.now - d.stageAt > 30000));
    if (same()) t.next();
  }
  hunt('race');
  debrief('race');
  t.next();
  shot('final');
  shot('final-who-plays-next', { ask: 'reset' });
  shot('final-level-again', { ask: 'level', data: { level: 'market' } });
  g.reset(); // the class goes home, and the names stay on the list
  for (const p of g.players.values()) p.connected = false;
  shot('lobby-class-before');
  shot('lobby-another-class', { ask: 'class' });
  g.newAddress(t.now);
  shot('lobby-new-address');
  blackout({ homes, producers, guardians, seed }, out);
  return out;
}

/** The same class in the second level: everybody plays dirty on Tuesday. "Lights out", what the game master says about it, and the evening after it. */
function blackout(size, out) {
  const t = new Table(size).start('auction');
  const shot = (name, ui) => out.push({ name, ui, pub: { ...copy(t.pub()), remote: null }, desk: { ...copy(t.g.deskView()), screens: 1 } });
  const all = [...t.homes, ...t.plants];
  for (const p of all) t.say(p, { t: 'card', card: 'dirty' });
  t.to('BID').next().next().wait(500);
  shot('dark-tuesday-write'); // the big screen only goes dark when it saw the moment before
  for (const p of all) t.say(p, { t: 'use', on: true });
  t.next().wait(1500);
  if (!t.cards.over) return; // a very small class with only a few people in it
  shot('dark-tuesday-lights-out', { dark: true });
  shot('dark-tuesday-open', { wait: 4000 });
  t.next().wait(4000);
  shot('dark-wednesday-write');
}
