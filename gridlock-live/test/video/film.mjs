// The words in which the story of the instruction video is written: see, say, tap, press, ring ... (the story itself is in script.mjs)
// The same story is played in two worlds:
//   camera.mjs   the real game in a real browser, with a camera: that makes the video
//   dry.mjs      no browser, and a clock that jumps: `npm test` plays the whole story like that. A story that does not fit the game any more is an error.
//
// A world knows how to do these things:
//   now()                       the clock of the game
//   wait(ms)                    time goes by, and the class plays on
//   room(film)                  a new room, with the big screen
//   phone(who)                  a phone opens the page of the QR code: the form with your name
//   opened(who)                 the window that the game opened just now is this device: the control screen on a laptop
//   see(names)                  only these devices are in the picture
//   caption(text)               the words at the bottom, and the voice: gives the number of seconds
//   card(words, work)           a title over the whole picture. What happens in `work` is not in the film
//   ring(who, selector)         a bright ring around a part of a device. ring() takes it away
//   tap(who, selector)          a finger taps on that button. An error when it is not there
//   type(who, selector, text)   somebody types
//   answer(who)                 OK, in the window that asks something
import { Game } from '../../server/engine.js';
import { People } from '../people.js';
import { on } from '../visual/fingers.mjs';

export { on };
/** The people whose phone is in the picture, and the rest of the class. */
export const STARS = { sanne: ['Sanne', 'HOUSEHOLD'], bram: ['Bram', 'PRODUCER'], lotte: ['Lotte', 'GUARDIAN'] };
const OTHERS = { HOUSEHOLD: ['Daan', 'Noor', 'Yusuf', 'Mila', 'Thijs', 'Finn'], PRODUCER: ['Fatima', 'Omar'], GUARDIAN: ['Eva'] };
const REST = 380; // a moment of silence after every line

/** A title as sentences, for the voice. */
export const titleText = ({ kick, title, text }) => [kick, title, text].filter(Boolean).map((x) => (/[.?!]$/.test(x) ? x : `${x}.`)).join(' ');

export class Film {
  constructor(world, chapter = null) {
    this.w = world;
    this.chapter = chapter;
    this.lines = []; // everything that was said
    this.master = null; // the device with the big button, when it is in the picture. Else the game master is somebody that you do not see
    this.playing = true; // do the others play?
    this.hidden = false; // behind a card: nobody sees what happens now
  }

  get g() { return this.w.game; }

  get day() { return this.g.L.day; }

  /** The seat of Sanne, Bram or Lotte. */
  star(who) { return this.g.actorOf(this.ids[who]); }

  // ───────────── the class ─────────────
  /**
   * A new room with a class, at the briefing of a level (without a level: in the lobby, and nobody is there yet).
   *   level, homes, producers, guardians, pace, cards      the settings of the game
   *   master             'screen' = the buttons are on the big screen. Else the class has a game master that you do not see
   *   fits(day, seat)    every game is different: this looks for the first one that starts as the story needs it. seat('bram') = the seat of Bram
   *   stars              who has a phone in the picture
   *   habits, mind       how the others play (like a real class, see test/people.js), and how many of them take a dirty card or a generator
   */
  async room({ level, homes = 5, producers = 2, guardians = 1, pace = level ? 2 : 1, cards = false, master = null, fits, stars = Object.keys(STARS), habits, mind = { dirty: 0, generator: 0 } } = {}) {
    const left = { HOUSEHOLD: homes, PRODUCER: producers, GUARDIAN: guardians };
    for (const who of Object.keys(STARS)) left[STARS[who][1]]--;
    this.others = Object.entries(left).flatMap(([role, n]) => OTHERS[role].slice(0, n).map((name) => ({ name, role })));
    const settings = { pace, cards, robots: false, auto: false };
    const seed = fits ? this.findDice(level, settings, fits) : 1;
    this.ids = {};
    this.master = master;
    this.playing = true;
    await this.w.room(this);
    const { g } = this;
    g.seed = seed;
    Object.assign(g.settings, settings);
    this.people = new People(g, { seed, habits, cards: mind });
    if (!level) return;
    for (const who of Object.keys(STARS)) { // always the same people, also when their phone is not in the picture
      if (stars.includes(who)) await this.join(who);
      else this.ids[who] = this.sit(...STARS[who]).id;
    }
    await this.everybody();
    this.hold(...Object.keys(STARS));
    g.start();
    g.jumpToLevel(level);
  }

  /** Sanne, Bram and Lotte wait for the story. After free() they play along by themselves, like all the others. */
  hold(...who) { for (const w of who) this.people.next.set(this.ids[w], Infinity); }

  free(...who) { for (const w of who) this.people.next.delete(this.ids[w]); }

  /** The number of the first game that starts as the story needs it: `fits` looks at it after the briefing. */
  findDice(level, settings, fits) {
    for (let seed = 1; seed < 600; seed++) {
      const g = new Game('DICE', 'x', seed);
      Object.assign(g.settings, settings);
      const seats = Object.fromEntries(Object.entries(STARS).map(([who, [name, role]]) => [who, g.addPlayer(name, role)]));
      for (const { name, role } of this.others) g.addPlayer(name, role);
      g.start();
      g.jumpToLevel(level);
      g.advance();
      if (fits(g.L.day || g, (who) => g.actorOf(seats[who].id))) return seed;
    }
    throw new Error(`no game of ${level} starts as the story needs it`);
  }

  /** Somebody joins with the form, and gets the role of the story. */
  async join(who) {
    const [name, role] = STARS[who];
    if (!this.w.has(who)) await this.w.phone(who);
    await this.type(who, '#name', name);
    await this.tap(who, on('join'));
    const player = () => [...this.g.players.values()].find((p) => p.name === name);
    await this.until(`${name} joins`, player);
    this.ids[who] = player().id;
    this.g.setRole(player().id, role);
  }

  sit(name, role) { return this.g.addPlayer(name, role); }

  /** The rest of the class comes in. `seconds` = between two people. */
  async everybody(seconds = 0) {
    for (const { name, role } of this.others.splice(0)) {
      this.sit(name, role);
      if (seconds) await this.wait(seconds);
    }
  }

  /** The world calls this many times per second. */
  step(now) {
    if (this.playing && this.people) this.people.step(now);
  }

  /** What somebody does whose phone is not in the picture. */
  play(name, message) {
    const a = [...this.g.L.actors.values()].find((x) => x.name === name);
    const no = this.g.play(a, message, this.w.now());
    if (no) throw new Error(`${name} can not do ${JSON.stringify(message)}: ${no}`);
    this.g.touch(); // the pages have to know, just as when a phone sends it
  }

  // ───────────── the picture and the words ─────────────
  see(...names) { return this.w.see(names); }

  /**
   * Time goes by, and the class plays on. Behind a card that is only a moment: the game gets a clock that runs ahead, and then it is paused at that
   * time and goes on at the time of now. So all its clocks are right again.
   */
  async wait(seconds) {
    if (!this.hidden) return this.w.wait(seconds * 1000);
    const { g } = this;
    const from = this.w.now();
    const end = from + Math.round(seconds * 1000);
    for (let now = from; now < end;) {
      now = Math.min(end, now + 150);
      this.step(now);
      g.tick(now);
    }
    g.pause(true, end);
    g.pause(false, from);
    if (this.people) for (const [id, at] of this.people.next) this.people.next.set(id, at - (end - from));
    return this.w.wait(15); // the pages also need a moment
  }

  /** One line of the story, and what happens in the meantime. **these words** are gold. */
  async say(text, during) {
    this.lines.push(text);
    const seconds = await this.w.caption(text);
    const end = this.w.now() + seconds * 1000;
    if (during) await during();
    await this.w.wait(Math.max(0, end - this.w.now()) + REST);
    if (this.w.shot) await this.w.shot();
    await this.w.ring();
  }

  /** A title over the whole picture: { kick, title, text }. In `work` everything gets ready for the next part; nobody sees that. */
  async card(words, work) {
    this.lines.push(titleText(words));
    await this.w.card(words, async () => {
      this.hidden = true;
      if (work) await work();
      this.hidden = false;
    });
  }

  ring(who, selector) { return this.w.ring(who, selector); }

  // ───────────── the fingers ─────────────
  async tap(who, selector, times = 1) {
    for (let i = 0; i < times; i++) {
      await this.w.tap(who, selector, i > 0);
      await this.w.wait(i + 1 < times ? 280 : 450);
    }
  }

  async type(who, selector, text) {
    await this.w.type(who, selector, text);
    await this.w.wait(350);
  }

  /** OK, in the window that asks something. */
  answer(who) { return this.w.answer(who); }

  /** The big button of the game master. */
  async press() {
    if (this.master) return this.tap(this.master, '.hb-go');
    this.g.press(this.w.now());
    return this.w.wait(300);
  }

  /** Time goes by until this is true. */
  async until(what, ok, seconds = 60) {
    const end = this.w.now() + seconds * 1000;
    for (let n = 0; !ok(); n++) {
      if (this.w.now() > end || n > seconds * 7) throw new Error(`this never happened: ${what}`);
      await this.wait(0.15);
    }
  }

  /** The game master goes on until this is true. `seconds` = how long the class gets for every step. Only for work behind a card. */
  async skip(what, ok, seconds = 0) {
    for (let i = 0; i < 60; i++) {
      for (let s = 0; s <= seconds; s += 0.15) {
        if (ok()) return this.w.wait(300);
        await this.wait(0.15);
      }
      this.g.advance(this.w.now());
    }
    throw new Error(`the game never came to: ${what}`);
  }

  /** The whole game from here to the podium, in a moment: everybody plays, also the people of the story. Only for work behind a card. */
  finish() {
    const { g, people } = this;
    this.free(...Object.keys(this.ids));
    g.settings.auto = true;
    let now = this.w.now();
    for (let n = 0, since = now, step = ''; g.phase !== 'FINAL'; n++, now += 300) {
      if (n > 20000) throw new Error('this game has no end');
      if (step !== g.stepKey) [step, since] = [g.stepKey, now];
      if (['BRIEF', 'RESULTS'].includes(g.phase) && now - since > 9000) g.advance(now);
      people.step(now);
      g.tick(now);
    }
  }
}
