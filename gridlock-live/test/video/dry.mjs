// The world of the video without a browser and without a camera: a clock that jumps, and the fake pages of test/screens.js. What it checks:
// every button that the story taps is there and works, every part with a ring is on the screen, and nothing takes for ever.
import { Game } from '../../server/engine.js';
import { BigScreen, ControlScreen, Phone, problems, tappable } from '../screens.js';

/** How long a line stays in the picture when there is no voice: people read slowly in another language. */
export const readingTime = (text) => Math.max(2.4, 0.9 + text.replace(/\*\*/g, '').length / 15);

// ───────────── a small piece of CSS: `.a.b`, `[data-x="1"]`, `tag`, `#id`, and a space between them ─────────────
const parts = (selector) => selector.match(/(?:[^\s[]|\[[^\]]*\])+/g);
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
function fits({ tag, id, cls, attr }, part) {
  const rules = part.match(/^[a-z][\w-]*|\.[\w-]+|#[\w-]+|\[[^\]]*\]/g);
  if (!rules || rules.join('') !== part) throw new Error(`the video without a browser does not understand ${part}`);
  return rules.every((rule) => {
    if (rule[0] === '.') return cls.includes(rule.slice(1));
    if (rule[0] === '#') return id === rule.slice(1);
    if (rule[0] !== '[') return tag === rule;
    const [, name, value] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(rule);
    return name in attr && (value === undefined || attr[name] === value);
  });
}
function tagsOf(html) {
  return [...html.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g)].map(([, tag, rest]) => {
    const attr = Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] ?? '']));
    return { tag: tag.toLowerCase(), id: attr.id, cls: (attr.class || '').split(/\s+/), attr };
  });
}
const has = (html, selector) => { const tags = tagsOf(html); return parts(selector).every((part) => tags.some((t) => fits(t, part))); };

export class Dry {
  constructor() {
    this.t = Date.now();
    this.start = this.t;
    this.pages = {}; // name -> { kind, page, id }
  }

  /** Seconds since the start of the film. */
  get seconds() { return (this.t - this.start) / 1000; }

  now() { return this.t; }

  async wait(ms) {
    const end = this.t + ms;
    while (this.t < end) {
      const by = Math.min(150, end - this.t);
      this.t += by;
      for (const { page } of Object.values(this.pages)) page.wait(by);
      this.film.step(this.t);
      this.game.tick(this.t);
    }
  }

  // ───────────── the devices ─────────────
  async room(film) {
    this.film = film;
    this.game = new Game('TEST', 'host-token', 1);
    const page = await BigScreen.open();
    this.pages = { screen: { kind: 'screen', page } };
    this.window = null; // the question that lies on top of the big screen
    this.url = null; // the address of the window that it opened
    page.GL.hostState.dialog = (o) => { this.window = o; return { isConnected: false }; };
    page.window.open = (url) => { this.url = url; return { closed: true, focus() {} }; };
  }

  has(who) { return who in this.pages; }

  async phone(who) {
    const page = new Phone({ line: true });
    this.pages[who] = { kind: 'phone', page };
    page.wait(1000);
    page.GL.wire.onOpen();
    page.$('code').value = 'TEST'; // the address in the QR code has it
  }

  /** The window that the big screen opened just now: the control screen, in the same browser. */
  async opened(who) {
    if (this.url !== '/control/TEST') throw new Error(`the big screen opened ${this.url || 'no window'}`);
    const page = new ControlScreen({ in: false, stored: { 'gl.host': JSON.stringify({ code: 'TEST', token: 'host-token' }) } });
    this.pages[who] = { kind: 'desk', page };
    page.open();
    const [m] = page.GL.sent.splice(0);
    if (m.hostToken !== this.game.hostToken || m.as !== 'control') throw new Error(`the control screen has no key: ${JSON.stringify(m)}`);
    page.server({ t: 'control:ok', code: 'TEST', key: 'k' });
  }

  /** What is on this device now, as one piece of html. */
  html(who) {
    const { kind, page, id } = this.pages[who] || {};
    if (!page) throw new Error(`there is no device "${who}"`);
    const pub = JSON.parse(JSON.stringify(this.game.publicView(this.t)));
    if (kind === 'phone') return id ? page.show(pub, JSON.parse(JSON.stringify(this.game.privateView(id, this.t)))) : page.html;
    const above = () => page.document.body.children.map((x) => `<div class="${x.className}">${x.html}</div>`).join(''); // messages and questions
    const top = (o) => (o ? `<div class="gl-modal"><h3>${o.title}</h3>${o.body}<button type="button" id="gl-modal-ok">${o.confirmLabel}</button></div>` : '');
    if (kind === 'screen') return Object.values(page.show({ ...pub, remote: this.film.master === 'screen' ? null : 'on' })).join('') + top(this.window) + above();
    return Object.values(page.show(pub, { ...JSON.parse(JSON.stringify(this.game.deskView())), screens: 1 })).join('') + above();
  }

  /** Draw this device, and look for mistakes in it. */
  check(who) {
    const { page } = this.pages[who];
    const html = this.html(who);
    const wrong = [...page.errors, ...problems(html, page.acts)];
    if (wrong.length) throw new Error(`${who}: ${wrong.join(' | ')}`);
    return html;
  }

  // ───────────── the picture ─────────────
  async see(names) {
    for (const who of names) this.check(who);
    await this.wait(700);
  }

  async caption(text) { return readingTime(text); }

  async card(words, work) {
    const from = this.t;
    if (work) await work();
    this.start += this.t - from; // nobody sees that, so it is not in the film
    await this.wait(2500);
  }

  async ring(who, selector) {
    if (who && !has(this.check(who), selector)) throw new Error(`${who} (${this.game.phase}): there is no ${selector} to put a ring around`);
  }

  // ───────────── the fingers ─────────────
  async tap(who, selector) {
    await this.wait(500);
    const { page } = this.pages[who];
    const html = this.check(who);
    const [last, ...outer] = parts(selector).reverse();
    const layer = page.document.body.children.find((x) => outer.includes(`.${x.className}`)); // a message on top of the page has its own buttons
    if (layer && has(layer.html, last)) return void layer.remove();
    if (last === 'summary' && has(html, selector)) return; // a part of the page that opens: the server hears nothing of that
    const tag = (b) => ({ tag: b.tag, cls: b.cls.split(/\s+/), attr: Object.fromEntries(Object.entries(b.data).map(([k, v]) => [`data-${kebab(k)}`, v])) });
    const all = tappable(html);
    const button = all.find((b) => fits(tag(b), last));
    if (!button || !outer.every((part) => has(html, part))) throw new Error(`${who} (${this.game.phase}): there is no button ${selector}. There is: ${[...new Set(all.map((b) => `${b.act}${JSON.stringify({ ...b.data, act: undefined })}`))].join(', ')}`);
    this.send(who, page.tap(button, { at: [150, 600] }));
    this.check(who);
  }

  async type(who, selector, text) {
    await this.wait(text.length * 90);
    this.pages[who].page.$(selector.slice(1)).value = text;
  }

  async answer(who) {
    const { page } = this.pages[who];
    const o = this.window;
    const asks = page.document.body.children.find((x) => x.id === 'gl-modal'); // the windows of js/host/buttons.js
    if (!o && !asks) throw new Error(`${who}: nobody asked anything`);
    this.window = null;
    page.GL.sent.length = 0;
    if (o) o.onConfirm();
    else asks.querySelector('#gl-modal-ok').onclick();
    this.send(who, page.GL.sent.splice(0));
    this.check(who);
  }

  /** What a page says goes to the game, like in server.js. */
  send(who, messages) {
    const { kind } = this.pages[who];
    const g = this.game;
    for (const { k, ...m } of messages) {
      let no = null;
      if (m.t === 'join') {
        const p = g.addPlayer(m.name);
        this.pages[who].id = p.id;
        this.pages[who].page.server({ t: 'welcome', id: p.id, code: 'TEST', token: p.token });
      } else if (m.t === 'role') g.setRole(this.pages[who].id, m.role);
      else if (kind === 'phone') no = g.play(g.actorOf(this.pages[who].id), m, this.t);
      else if (m.t === 'h:next') no = m.seen !== g.stepKey ? 'too late' : !(g.phase === 'LOBBY' ? g.start() : g.press(this.t)) && 'the game does not go on';
      else if (m.t === 'h:pause') g.pause(!!m.v, this.t);
      else if (m.t === 'h:time') g.addTime(Number(m.sec), this.t);
      else if (m.t === 'h:finish') no = !g.finish() && 'no level is finished yet';
      else no = 'the video without a browser does not know this message';
      if (no) throw new Error(`${who}: ${JSON.stringify(m)} was refused: ${no}`);
    }
  }
}
