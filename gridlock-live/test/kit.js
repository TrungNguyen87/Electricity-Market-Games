// Small helpers for the tests: a check that keeps going after a failure, and a game table with a clock that only moves when the test says so.
//
//   await check('what has to be true', () => { assert.equal(...) });
//
//   const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 7 });
//   t.start('balance');                          // the briefing of a level: 'market', 'balance', ...
//   t.to('LIVE');                                // press the big button until that phase
//   t.say(t.plants[0], { t: 'act', kind: 'choose', n: 1 });   // a message from a phone: null = it worked, a text = refused
//   t.wait(5000);                                // five seconds go by, robots included
import assert from 'node:assert/strict';
import { Game, LEVELS, ORDER } from '../server/engine.js';

export { assert, LEVELS, ORDER };

/** One thing that has to be true. Prints one line. When something fails the other checks still run, and the file ends with an error. */
export async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.error(`  ✗ ${name}\n      ${String((e && e.stack) || e).split('\n').slice(0, 9).join('\n      ')}`);
  }
}

export const S4 = [0, 1, 2, 3];
export const total = (list) => list.reduce((a, b) => a + b, 0);
export const range = (n) => Array.from({ length: n }, (_, i) => i);
const NAMES = ['Sanne', 'Daan', 'Fatima', 'Bram', 'Noor', 'Yusuf', 'Lotte', 'Thijs', 'Mila', 'Finn', 'Zoë', 'Omar', 'Eva', 'Ravi', 'Julia', 'Sem', 'Aisha', 'Tom', 'Emma', 'Luuk', 'Nina', 'Koen', 'Leyla', 'Max', 'Iris', 'Amir', 'Tess', 'Gijs', 'Sara', 'Jip'];
/** From now on every name has the most letters that the game allows. For the pictures: does the longest name fit? */
export const longNames = () => NAMES.forEach((name, i) => { NAMES[i] = (i % 5 ? `${name} van der Meulen` : `${name} VAN DER MEULEN`.toUpperCase()).slice(0, 16); });

const crowd = (n) => {
  const g = new Game('TEST', 'host-token', n);
  g.settings.robots = true;
  range(n).forEach((i) => g.addPlayer(`P${i}`));
  g.start();
  return g;
};
/** The seats when `n` people join and nobody picks a role: [homes, producers, Guardians], robots included. */
export function seatsOf(n) {
  const { L } = crowd(n);
  return [L.hh.length, L.prod.length, L.guards.length];
}
/** The same without the robots: which role do those people get? */
export const peopleOf = (n) => ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((role) => [...crowd(n).players.values()].filter((p) => p.role === role).length);

export class Table {
  constructor({ homes = 3, producers = 2, guardians = 1, seed = 7, settings = {} } = {}) {
    this.now = Date.now();
    this.g = new Game('TEST', 'host-token', seed);
    Object.assign(this.g.settings, { robots: true }, settings); // robots take the empty chairs, so a test can play with one player
    const sit = (role, n) => range(n).map(() => this.g.addPlayer(NAMES[this.g.players.size % NAMES.length], role));
    this.homes = sit('HOUSEHOLD', homes);
    this.plants = sit('PRODUCER', producers);
    this.guards = sit('GUARDIAN', guardians);
  }

  get day() {
    return this.g.L.day;
  }

  get cards() {
    return this.g.L.cards;
  }

  /** Start the game, at the briefing of a level. */
  start(level = ORDER[0]) {
    assert.ok(this.g.start());
    if (level !== this.g.level) this.g.jumpToLevel(level);
    return this;
  }

  /** The seat of a player at the table. */
  seat(p) {
    return this.g.actorOf(p.id);
  }

  /** A message from a phone. Returns null when it worked, or the friendly reason why not. */
  say(p, msg) {
    return this.g.play(this.seat(p), msg, this.now);
  }

  wait(ms) {
    const end = this.now + ms;
    while (this.now < end) {
      this.now = Math.min(end, this.now + 150);
      this.g.tick(this.now);
    }
    return this;
  }

  until(fn, max = 300000) {
    const end = this.now + max;
    while (!fn() && this.now < end) this.wait(150);
    assert.ok(fn(), `this never happened: ${fn}`);
    return this;
  }

  /** The next step of the game. After a level that is the next level, without the four pages about real life. */
  next() {
    this.g.advance(this.now);
    return this;
  }

  /** The big button of the game master: the same, but after a level it first turns the pages. */
  press() {
    this.g.press(this.now);
    return this;
  }

  /** Press the big button until this phase starts. */
  to(phase, level = this.g.level) {
    for (let i = 0; i < 90 && (this.g.phase !== phase || this.g.level !== level); i++) this.next();
    assert.equal(this.g.phase, phase);
    assert.equal(this.g.level, level);
    return this;
  }

  pub() {
    return JSON.parse(JSON.stringify(this.g.publicView(this.now)));
  }

  me(p) {
    return JSON.parse(JSON.stringify(this.g.privateView(p.id, this.now)));
  }

  /** What only the screen of the game master gets. screens = how many big screens are connected. */
  desk(screens = 1) {
    return JSON.parse(JSON.stringify({ ...this.g.deskView(), screens }));
  }
}
