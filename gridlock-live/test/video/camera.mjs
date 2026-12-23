// The world of the video with a real browser: the real game on a stage (stage.html), real taps, and a camera. See film.mjs for what a world has to do.
//
// The camera is the screencast of Chrome: a picture for every change on the stage. Nothing in the game knows that it is filmed. While something is
// prepared behind a title (`work`), the film stands still: that time is cut out.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { readingTime } from './dry.mjs';
import { titleText } from './film.mjs';
import { RATE } from './voice.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PHONE = { w: 390, h: 844 };
// every phone has its own address, so it also has its own memory, like a real phone
const DEVICES = {
  screen: { kind: 'screen', w: 1920, h: 1080, host: '127.0.0.1' },
  sanne: { kind: 'phone', ...PHONE, host: '127.0.0.2', label: 'Sanne · home', color: '#2f6fd6' },
  bram: { kind: 'phone', ...PHONE, host: '127.0.0.3', label: 'Bram · producer', color: '#c8781a' },
  lotte: { kind: 'phone', ...PHONE, host: '127.0.0.4', label: 'Lotte · Guardian', color: '#2a9150' },
  laptop: { kind: 'laptop', w: 1100, h: 700, host: '127.0.0.1', label: 'Your laptop', color: '#8a6a1f' }, // the same computer as the big screen, so the same memory
};
const MARGIN = 0.3; // seconds: the voice starts a moment after the words are there
const NOISES = ['click', 'clack', 'coin', 'bell', 'alarm', 'whoosh', 'ding', 'zap', 'buzz'];
export const heard = new Map(); // the sounds of the game, as samples

export class Camera {
  /**
   *   browser, port, rooms    Chromium, and the server of the game, which runs in this same process
   *   voice                   a Voice, or null: then every line stays as long as people need to read it
   *   dir                     a folder for the pictures      still = make no film, only one picture of every line
   */
  static async open({ browser, port, rooms, voice, dir, still = false }) {
    const c = Object.assign(new Camera(), { port, rooms, voice, dir, still, wrong: [], frames: [], cuts: [], lines: [], sounds: [], shots: 0 });
    c.live = false; // do people see what happens on the stage now?
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    c.context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, colorScheme: 'light', locale: 'en-US', timezoneId: 'Europe/Amsterdam', serviceWorkers: 'block' });
    c.page = await c.context.newPage();
    c.page.on('pageerror', (e) => c.wrong.push(`error: ${(e && e.stack) || e}`));
    c.page.on('console', (m) => m.type() === 'error' && c.wrong.push(`console: ${m.text()}`));
    await c.page.exposeFunction('filmSound', (name, vol) => { if (c.live) c.sounds.push({ at: c.time(), name, vol }); });
    await c.page.goto(pathToFileURL(path.join(HERE, 'stage.html')).href);
    c.devs = new Map();
    c.play = setInterval(() => c.film && c.film.step(Date.now()), 150);
    return c;
  }

  async close() {
    clearInterval(this.play);
    clearInterval(this.follow);
    if (this.desk0) this.desk0.close();
    await this.context.close();
  }

  // ───────────── time ─────────────
  now() { return Date.now(); }

  wait(ms) { return sleep(ms); }

  /** Seconds in the film: the real time without the parts that are cut out. */
  time(at = Date.now()) {
    return (at - this.began - this.cuts.reduce((n, [a, b]) => n + Math.max(0, Math.min(at, b ?? at) - a), 0)) / 1000;
  }

  /** The film starts now. */
  async roll() {
    if (!this.still) await this.film1();
    this.began = Date.now();
  }

  async film1() {
    this.cdp = await this.context.newCDPSession(this.page);
    let writing = Promise.resolve();
    this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = path.join(this.dir, `f${String(this.frames.length).padStart(6, '0')}.jpg`);
      this.frames.push({ at: metadata.timestamp * 1000, file });
      writing = writing.then(() => fs.promises.writeFile(file, Buffer.from(data, 'base64')));
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
    while (!this.frames.length) await sleep(20);
    this.written = () => writing;
  }

  /** The end of the film: all pictures that belong in it, each with the number of seconds that it stays. */
  async stop() {
    this.ended = Date.now();
    await this.cdp.send('Page.stopScreencast').catch(() => {});
    await this.written();
    const parts = [];
    let from = this.began;
    for (const [a, b] of [...this.cuts, [this.ended, this.ended]]) {
      if (a > from) parts.push([from, a]);
      from = b;
    }
    const list = [];
    for (const [a, b] of parts) {
      const before = this.frames.filter((f) => f.at <= a).pop() || this.frames[0]; // a picture stays until the next one comes
      const own = [{ ...before, at: a }, ...this.frames.filter((f) => f.at > a && f.at < b)];
      own.forEach((f, i) => list.push({ file: f.file, seconds: Math.max(0.001, ((own[i + 1] ? own[i + 1].at : b) - f.at) / 1000) }));
    }
    return { list, seconds: this.time(this.ended) };
  }

  /** Pictures per second, in the parts of the film where something moves. */
  get speed() {
    const gaps = this.frames.slice(1).map((f, i) => f.at - this.frames[i].at).filter((ms) => ms < 200);
    return gaps.length ? Math.round(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)) : 0;
  }

  // ───────────── the devices ─────────────
  has(who) { return this.devs.has(who); }

  frame(who) { return this.page.frame({ name: who }); }

  true(frame, what) { return frame.waitForFunction(what, null, { polling: 60, timeout: 15000 }); }

  async add(who, address) {
    const { host, ...d } = DEVICES[who];
    await this.page.evaluate(([name, dev, url]) => { stage.add(name, dev); stage.open(name, url); }, [who, d, `http://${host}:${this.port}${address}`]);
    this.devs.set(who, d);
    for (let i = 0; i < 200 && !(this.frame(who) && this.frame(who).url().includes(address)); i++) await sleep(25);
    const frame = this.frame(who);
    await this.true(frame, () => window.GL && GL.sfx);
    await frame.evaluate(() => {
      const { play } = GL.sfx;
      GL.sfx.play = (name, o) => { window.filmSound(name, o && o.vol != null ? o.vol : 1); return play(name, o); };
      window.open = (url) => { window.filmOpened = url; return { closed: true, focus() {} }; }; // see opened()
      Element.prototype.requestFullscreen = async () => {}; // on the stage every device stays in its own frame
    });
    return frame;
  }

  async room(film) {
    this.film = null;
    const frame = await this.add('screen', '/host');
    await this.true(frame, () => GL.hostApp && GL.hostApp.H.pub && GL.hostApp.H.code);
    this.code = await frame.evaluate(() => GL.hostApp.H.code);
    const room = this.rooms.get(this.code);
    this.game = room.game;
    if (film.master !== 'screen') { // somebody that you do not see leads the game from another device. So the big screen has no buttons
      room.controls.set('film', true);
      this.desk0 = new WebSocket(`ws://127.0.0.1:${this.port}/ws`);
      this.desk0.on('open', () => this.desk0.send(JSON.stringify({ t: 'control:resume', code: this.code, key: 'film' })));
      await this.true(frame, () => GL.hostApp.H.pub.remote === 'on');
    }
    if (this.voice) for (const name of NOISES) if (!heard.has(name)) heard.set(name, await this.sample(frame, name));
    this.refuse = (a, m, no) => this.wrong.push(`${a.name}: ${JSON.stringify(m)} was refused: ${no}`);
    const { play } = this.game;
    this.game.play = (a, m, now) => { const no = play.call(this.game, a, m, now); if (no && Object.values(film.ids).includes(a.id)) this.refuse(a, m, no); return no; };
    this.film = film;
  }

  /** One sound of the game, as samples. */
  async sample(frame, name) {
    const s = await frame.evaluate(async (n) => { const x = await GL.sfx._render(n); return x && { rate: x.rate, samples: [...x.samples].map((v) => Math.round(v * 1e4) / 1e4) }; }, name);
    if (!s) return new Float32Array(0);
    return Float32Array.from({ length: Math.floor((s.samples.length * RATE) / s.rate) }, (_, i) => { // to the number of samples per second of the film
      const x = (i * s.rate) / RATE;
      const j = Math.floor(x);
      return s.samples[j] + ((s.samples[j + 1] ?? 0) - s.samples[j]) * (x - j);
    });
  }

  async phone(who) {
    const frame = await this.add(who, `/join/${this.code}`);
    await frame.waitForSelector('#name');
    await sleep(600);
  }

  /** The window that the game opened just now is this device. (A new window would not be on the stage, so add() keeps its address.) */
  async opened(who) {
    await this.true(this.frame('screen'), () => window.filmOpened);
    const frame = await this.add(who, await this.frame('screen').evaluate(() => window.filmOpened));
    await this.true(frame, () => GL.controlApp.H.pub);
  }

  // ───────────── the picture ─────────────
  async see(names) {
    await this.page.evaluate((list) => { stage.say(''); stage.see(list); }, names); // the old words do not belong to the new picture
    await sleep(this.live ? 750 : 50);
  }

  /** Starts a line of the voice. Gives the number of seconds that it needs. */
  speak(text, clip, silent) {
    const at = this.time();
    const seconds = clip ? clip.seconds + MARGIN + 0.2 : this.still ? silent * 0.3 : silent;
    this.lines.push({ at, text, seconds });
    if (clip) this.sounds.push({ at: at + MARGIN, samples: clip.samples });
    return seconds;
  }

  async caption(text) {
    const clip = this.voice && (await this.voice.clip(text));
    await this.shot();
    await this.page.evaluate((t) => stage.say(t), text);
    return this.speak(text, clip, readingTime(text));
  }

  /** Without a film: one picture at the end of every line. */
  async shot() {
    if (this.still && this.lines.length > this.shots) await this.page.screenshot({ path: path.join(this.dir, `${String(++this.shots).padStart(2, '0')}.png`) });
  }

  async card(words, work) {
    const text = titleText(words);
    const clip = this.voice && (await this.voice.clip(text));
    await this.shot();
    await this.page.evaluate((w) => { stage.say(''); stage.ring(); stage.hand(); stage.card(w); }, { kick: words.kick, title: words.title, text: words.text });
    await sleep(500);
    this.live = false;
    const first = !this.began; // then the film starts when everything is ready
    if (first) {
      await work();
      await this.roll();
    }
    const from = this.time();
    const seconds = this.speak(text, clip, 2.4);
    if (!first) {
      const cut = [Date.now(), null];
      this.cuts.push(cut);
      await work();
      await sleep(400);
      cut[1] = Date.now();
    }
    await sleep(Math.max(0, seconds - (this.time() - from)) * 1000);
    await this.shot();
    await this.page.evaluate(() => stage.card(null));
    await sleep(450);
    this.live = true;
  }

  /** The place of a part of a page on the stage. A phone scrolls to it when it is not in the picture. */
  async place(who, selector) {
    const frame = this.frame(who);
    const spot = () => frame.evaluate((what) => {
      const list = [...document.querySelectorAll(what)].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height);
      if (!list.length) return null;
      const [x, y] = [Math.min(...list.map((r) => r.left)), Math.min(...list.map((r) => r.top))];
      return { x, y, w: Math.max(...list.map((r) => r.right)) - x, h: Math.max(...list.map((r) => r.bottom)) - y, tall: innerHeight, wide: innerWidth };
    }, selector);
    let r = await spot();
    if (!r) throw new Error(`${who} (${this.game && this.game.phase}): there is no ${selector}`);
    const top = 78; // the bar at the top of a phone
    if (DEVICES[who].kind !== 'screen' && (r.y < top || r.y + r.h > r.tall - 14)) {
      await frame.evaluate(([what, quick]) => document.querySelector(what).scrollIntoView({ block: 'center', behavior: quick ? 'instant' : 'smooth' }), [selector, !this.live]);
      for (let i = 0, y = null; i < 30 && y !== r.y; i++) {
        y = r.y;
        await sleep(90);
        r = await spot();
      }
    }
    // never bigger than the glass of the device
    const x = Math.max(0, r.x);
    const y = Math.max(0, r.y);
    return this.page.evaluate(([name, box]) => stage.place(name, box), [who, { x, y, w: Math.min(r.wide, r.x + r.w) - x, h: Math.min(r.tall, r.y + r.h) - y }]);
  }

  async ring(who, selector) {
    clearInterval(this.follow);
    this.marked = null; // a drawing that is on its way comes too late now
    if (!who) return this.page.evaluate(() => stage.ring());
    const draw = async () => { const r = await this.place(who, selector); if (this.marked === mark) await this.page.evaluate((x) => stage.ring(x), r); };
    const mark = (this.marked = {});
    await draw();
    this.follow = setInterval(() => draw().catch(() => {}), 220); // the ring goes along when something moves
    return null;
  }

  // ───────────── the fingers ─────────────
  async tap(who, selector, again) {
    const frame = this.frame(who);
    if (!this.live) return frame.locator(selector).first().evaluate((el) => el.click()); // nobody sees this
    await this.ring();
    let r = await this.place(who, selector);
    if (!again) {
      await this.page.evaluate(([x, y]) => stage.hand(x, y), [r.x + r.w / 2, r.y + r.h / 2]);
      await sleep(560);
      r = await this.place(who, selector);
    }
    const [x, y] = [r.x + r.w / 2, r.y + r.h / 2];
    await this.page.evaluate(([a, b]) => { stage.hand(a, b); stage.press(a, b); }, [x, y]);
    await sleep(110);
    await this.page.mouse.click(x, y);
    clearTimeout(this.away);
    this.away = setTimeout(() => this.page.evaluate(() => stage.hand()).catch(() => {}), 900);
    return null;
  }

  async type(who, selector, text) {
    const field = this.frame(who).locator(selector);
    if (!this.live) return field.fill(text);
    await this.tap(who, selector);
    return field.pressSequentially(text, { delay: 110 });
  }

  answer(who) { return this.tap(who, '#gl-modal-ok'); }
}
