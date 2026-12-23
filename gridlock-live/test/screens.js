// The real screens in Node: loads exactly the files that a browser gets, with a fake page that only remembers what was drawn.
// Fast enough to draw every screen of a complete game. What it cannot see: layout and styles, test/visual/ is for those.
//
//   const phone = new Phone();   phone.show(pub, me)  -> html
//   const big = await BigScreen.open();   big.show(pub)  -> { top, stage, side }
//   const desk = new ControlScreen();   desk.show(pub, me)  -> { top, stage, side, more, foot }     the screen of the game master
//   problems(html, screen.acts)  -> list of texts: "undefined" on the screen, tags that do not fit, buttons that do nothing ...
//   phone.buttons()  -> what a player can tap now     phone.tap(button)  -> the messages that go to the server
//   phone.tap(button, { at: [x, y] })  -> the same with a finger on that place: only fingers make double taps and stray taps
//   phone.wait(ms)  -> time in the page moves on (else it stands still)     phone.over('toast')  -> what lies on top of the page
import fs from 'node:fs';
import vm from 'node:vm';
import { BUNDLES } from '../server/bundles.js';

/** An element that accepts everything and remembers nothing, except the html that was drawn in it. */
class FakeElement {
  constructor(tag = 'div', id = '') {
    Object.assign(this, { tagName: tag.toUpperCase(), id, on: {}, html: '', textContent: '', value: '', dataset: {}, children: [], childNodes: [], className: '', offsetWidth: 0, offsetHeight: 0 });
    this.style = { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' };
    this.classList = { add() {}, remove() {}, toggle: () => false, contains: () => false };
  }

  set innerHTML(x) { this.html = x; }

  get innerHTML() { return this.html; }

  /** '#id' = that element in what was drawn, so a test can press the button of a dialog. */
  querySelector(what) {
    if (what[0] !== '#') return this.querySelectorAll(what)[0] || null;
    const id = what.slice(1);
    this.parts = this.parts || {};
    return this.html.includes(`id="${id}"`) ? (this.parts[id] = this.parts[id] || new FakeElement('button', id)) : null;
  }

  /** Only what the screens need: the buttons in what was drawn, and what was laid on top of the page by hand. */
  querySelectorAll(what) {
    if (what === '[data-act]') return tappable(this.html, true).map((b) => ({ dataset: b.data }));
    if (what === '[data-choice]') return (this.choices = this.choices || [...this.html.matchAll(/data-choice="([^"]*)"/g)].map(([, choice]) => Object.assign(new FakeElement('button'), { dataset: { choice } }))); // the answers in a question
    return this.children.filter((c) => what[0] === '.' && c.className.split(' ').includes(what.slice(1)));
  }

  appendChild(el) {
    el.remove();
    el.parent = this;
    this.children.push(el);
    return el;
  }

  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }

  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }

  closest() { return null; }

  contains() { return false; }

  getAttribute() { return null; }

  hasAttribute() { return false; }

  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }

  addEventListener(type, fn) { (this.on[type] = this.on[type] || []).push(fn); }
}
for (const name of ['removeEventListener', 'dispatchEvent', 'append', 'prepend', 'insertBefore', 'insertAdjacentHTML', 'insertAdjacentElement', 'setAttribute', 'removeAttribute', 'focus', 'blur', 'click', 'scrollIntoView', 'scrollTo']) FakeElement.prototype[name] = function () {};

const PLACES = ['root', 'conn', 'top', 'stage', 'side', 'code']; // the parts of a page that are always there
/**
 * `stored` = what the browser remembers from before. `info` = what the server says about its addresses. `hostname`, `pathname` = what is in the
 * address bar. `places` = the parts of this page. `computer` = { window, navigator } with more than a browser has here, like two displays.
 * `beat` = setInterval works too, on the clock of wait(ms).
 */
function openPage(bundle, search = '', skip = [], { stored = {}, info = {}, hostname = 'localhost', pathname = '/', places = PLACES, computer = {}, beat = false } = {}) {
  const byId = new Map();
  const $ = (id) => byId.get(id) || byId.set(id, new FakeElement('div', id)).get(id);
  const listeners = {};
  const errors = [];
  // Time inside the page stands still, until wait(ms)
  const time = { now: Date.now(), timers: new Map(), id: 0 };
  const PageDate = class extends Date {
    constructor(...a) { super(...(a.length ? a : [time.now])); }

    static now() { return time.now; }
  };
  const wait = (ms) => {
    const end = time.now + ms;
    for (;;) {
      const [next] = [...time.timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at);
      if (!next) break;
      time.now = Math.max(time.now, next[1].at);
      time.timers.delete(next[0]);
      next[1].fn();
    }
    time.now = end;
  };
  const storage = (all = {}) => { const m = new Map(Object.entries(all)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const document = Object.assign(new FakeElement('#document'), {
    body: new FakeElement('body'), documentElement: new FakeElement('html'), head: new FakeElement('head'), activeElement: null, hidden: false, fonts: { ready: Promise.resolve() },
    getElementById: (id) => (places.includes(id) || byId.has(id) ? $(id) : null), createElement: (tag) => new FakeElement(tag), createElementNS: (_, tag) => new FakeElement(tag),
  });
  document.querySelectorAll = (what) => document.body.querySelectorAll(what);
  const window = {
    innerWidth: 1920, innerHeight: 1080, scrollX: 0, scrollY: 0, scrollTo() {}, devicePixelRatio: 1,
    addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn), removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  Object.assign(window, computer.window);
  const posted = []; // what a phone in "Show a phone" sends to the page around it
  window.parent = { postMessage: (m) => void posted.push(m) };
  $('root').contains = () => true;
  const every = (fn, ms) => {
    const id = ++time.id;
    const next = () => time.timers.set(id, { fn: () => { next(); fn(); }, at: time.now + ms });
    next();
    return id;
  };
  const location = { search, pathname, hostname, origin: `http://${hostname}`, protocol: 'http:', host: hostname };
  const history = { replaceState: (state, title, url) => void Object.assign(location, { pathname: url.split('?')[0], search: url.includes('?') ? `?${url.split('?')[1]}` : '' }) };
  const sandbox = {
    window, document, location, history, navigator: computer.navigator || {}, localStorage: storage(stored), sessionStorage: storage(),
    URLSearchParams, URL, CustomEvent: class {}, WebSocket: class {}, fetch: async () => ({ json: async () => ({ lan: ['http://192.168.1.20:3000'], needsKey: false, publicUrl: '', ...info }) }), getComputedStyle: () => ({ getPropertyValue: () => '' }),
    Date: PageDate, setTimeout: (fn, ms = 0) => { time.timers.set(++time.id, { fn, at: time.now + ms }); return time.id; }, clearTimeout: (id) => void time.timers.delete(id), setInterval: beat ? every : () => 0, clearInterval: (id) => void time.timers.delete(id), requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance,
    console: { ...console, error: (...a) => errors.push(a.map((x) => (x && x.stack) || String(x)).join(' ')) },
  };
  vm.createContext(sandbox);
  // in the browser everything on `window` is also a global
  Object.defineProperty(sandbox, 'GL', { get: () => window.GL });
  for (const file of BUNDLES[bundle]) {
    if (skip.includes(file)) continue;
    vm.runInContext(fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8'), sandbox, { filename: file });
    // the real morph patches a page; here the new drawing simply replaces the old one
    if (window.GL && !window.GL.morph) window.GL.morph = (el, html) => void (el.html = html);
    if (window.GL && window.GL.connect && !window.GL.connect.fake) {
      window.GL.connect = (handlers) => { // like the real one
        let said = 0;
        let known = 0;
        window.GL.wire = { ...handlers, onMessage(m) {
          if (m.t === 'state') {
            window.GL.offset = m.pub.serverNow - time.now;
            known = m.did ?? said;
          }
          handlers.onMessage(m);
        } };
        return { send: (m) => !window.GL.noLine && (window.GL.sent.push(m), ++said), done: (k) => k <= known, close() {} };
      };
      window.GL.connect.fake = true;
      window.GL.sent = [];
    }
  }
  /** What lies on top of the page: the texts of the elements with this class. */
  const over = (cls) => document.querySelectorAll(`.${cls}`).map((el) => el.textContent || el.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  return { GL: window.GL, $, listeners, errors, posted, window, document, location: sandbox.location, wait, over, stored: sandbox.localStorage };
}

/** The buttons in a piece of html that are not grey (`grey` = those too): [{ act, data, tag, cls, text }]. */
export function tappable(html, grey = false) {
  const out = [];
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g)) {
    const [whole, tag, rest] = m;
    if (!rest.includes('data-act="')) continue;
    const attr = Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] === undefined ? '' : m[2]]));
    if ('disabled' in attr && !grey) continue;
    const data = Object.fromEntries(Object.entries(attr).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
    const from = m.index + whole.length;
    out.push({ act: data.act, data, tag, cls: attr.class || '', text: tag === 'button' ? html.slice(from, html.indexOf('</button>', from)).replace(/<[^>]*>/g, '') : '' });
  }
  return out;
}
const plain = (x) => JSON.parse(JSON.stringify(x)); // without the page that it came from: then deepEqual works
/** at = [x, y] of a finger. Without it: the Enter key, like in a browser (detail 0). `held` = that key was down already. */
function tapOn({ document, $ }, { data, tag, cls = '' }, at, held = false) {
  const el = Object.assign(new FakeElement(tag), { dataset: { ...data } });
  const fits = (what) => {
    const [, name, value] = /^\[data-(\w+)(?:="([^"]*)")?\]$/.exec(what) || [];
    if (name) return name in data && (value === undefined || value === data[name]);
    return what[0] === '.' ? cls.split(' ').includes(what.slice(1)) : what === tag;
  };
  el.matches = (what) => what.split(', ').some(fits);
  el.closest = (what) => (el.matches(what) ? el : null);
  const [clientX, clientY] = at || [0, 0];
  if (!at) for (const fn of document.on.keydown || []) fn({ type: 'keydown', key: 'Enter', repeat: held, target: el, preventDefault() {} });
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    let stopped = false;
    const e = { type, target: el, detail: at ? 1 : 0, clientX, clientY, preventDefault() {}, stopPropagation: () => void (stopped = true) };
    for (const place of [document, $('root')]) if (!stopped) for (const fn of place.on[type] || []) fn(e); // the page itself hears it first
  }
}

export class Phone {
  /** line = a phone with a line to a server: then this.GL.wire has the ends of that line, see `server`. Else the phone of "Show a phone". */
  constructor({ line = false, ...world } = {}) {
    Object.assign(this, openPage('/bundle/player.js', line ? '?room=TEST' : '?sim=1&embed=1', ['js/morph.js'], world), { line, said: 0 });
    this.acts = new Set([...Object.keys(this.GL.actions), 'join', 'role', 'lock', 'unlock', 'coachoff']);
  }

  /** What this player sees now. did = the number of the last message of this phone that the server had then. Without it: all of them. */
  show(pub, me, did = this.said) {
    this.errors.length = 0;
    if (this.line) this.server({ t: 'state', did, pub, me });
    else for (const fn of this.listeners.message) fn({ data: { glSim: 'state', did, pub, me } });
    return this.$('root').html;
  }

  /** The server says something. (Without a line, GL.noLine = true, nothing goes to the server.) */
  server(message) {
    this.GL.wire.onMessage(message);
  }

  buttons() {
    return tappable(this.$('root').html);
  }

  /** The button with this action (and this data), when it can be tapped now. */
  find(act, data = {}) {
    return this.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v)));
  }

  /** Tap a button: the messages that the phone sends. `said` = how many that are together, since this page was loaded. */
  tap(button, { at } = {}) {
    this.posted.length = 0;
    this.GL.sent.length = 0;
    tapOn(this, button, at);
    const sent = plain(this.line ? this.GL.sent : this.posted.filter((m) => m.glSim === 'act').map(({ msg: { k, ...msg } }) => msg));
    this.said += sent.length;
    return sent;
  }

  /** What is on the screen now. */
  get html() {
    return this.$('root').html;
  }

  /** A fresh phone: every tab closed, nothing chosen. */
  reset() {
    for (const fn of this.listeners.message) fn({ data: { glSim: 'resetUi' } });
  }
}

export class BigScreen {
  /** `in: false` = the page as it opens, before the server has given it a room. */
  static async open({ code = 'TEST', search = '', in: inside = true, ...world } = {}) {
    const b = new BigScreen();
    Object.assign(b, openPage('/bundle/host.js', search, ['js/morph.js'], world));
    b.acts = new Set([...Object.keys(b.GL.host.actions), ...b.GL.hostButtons.names]);
    for (let i = 0; i < 20 && !b.GL.wire; i++) await null; // the shell asks the server for its address first
    if (inside) b.GL.wire.onMessage(b.GL.watching ? { t: 'watch:ok', code } : { t: 'host:ok', code, hostToken: 'x' });
    return b;
  }

  show(pub) {
    this.errors.length = 0;
    this.GL.wire.onMessage({ t: 'state', pub });
    return this.html;
  }

  get html() {
    return { top: this.$('top').html, stage: this.$('stage').html, side: this.$('side').html, code: this.$('code').html };
  }

  buttons() {
    return tappable(Object.values(this.html).join(''));
  }

  /**
   * Click on a button. The ones that ask "Are you sure?" do that in a window that does not exist here, so they are only good for looking.
   * After every press and every new step the big button rests for a moment. `tired` = click without waiting for that, like a double click.
   * `held` = with a key that was down already.
   */
  tap(button, { tired = false, at, held } = {}) {
    if (!tired) this.GL.hostState.restUntil = 0;
    this.GL.sent.length = 0;
    tapOn(this, button, at, held);
    return plain(this.GL.sent);
  }
}

const DESK = ['top', 'stage', 'side', 'live', 'window', 'more', 'foot'];
/** The screen of the game master (/control). `in: false` = the page as it opens, before the server has said anything: see server(). */
export class ControlScreen {
  constructor({ code = 'TEST', in: inside = true, ...world } = {}) {
    Object.assign(this, openPage('/bundle/control.js', '', ['js/morph.js'], { pathname: `/control/${code}`, places: [...PLACES, ...DESK, 'door', 'view'], ...world }));
    this.acts = new Set([...Object.keys(this.GL.host.actions), ...this.GL.hostButtons.names]);
    if (inside) this.server({ t: 'control:ok', code, key: 'k' });
  }

  /** The line is open, or: the server says something. */
  open() { this.GL.wire.onOpen(); }

  server(message) { this.GL.wire.onMessage(message); }

  show(pub, me) {
    this.errors.length = 0;
    this.server({ t: 'state', pub, me });
    return this.html;
  }

  get html() {
    return Object.fromEntries(DESK.map((id) => [id, this.$(id).html]));
  }

  /** The page in front of the desk: the number, or the question for the code. */
  get door() {
    return this.$('door').html;
  }

  buttons() {
    return tappable(this.$('root').dataset.page === 'door' ? this.door : [this.$('root').html, ...Object.values(this.html)].join('')); // the page, and what was drawn in its parts
  }

  find(act, data = {}) {
    return this.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v)));
  }

  /** Tap a button: the messages that go to the server. */
  tap(button, { at, held, tired = false } = {}) {
    if (!tired) this.GL.hostState.restUntil = 0;
    this.GL.sent.length = 0;
    tapOn(this, button, at, held);
    return plain(this.GL.sent);
  }
}

const VOID = new Set(['area', 'br', 'hr', 'img', 'input', 'link', 'meta', 'wbr']);
/** Everything that is wrong with a piece of html, as a list of texts. `acts` = the actions that exist. */
export function problems(html, acts) {
  const out = [];
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const bad = /\b(undefined|NaN|Infinity|null)\b|\[object |\$\{|could not be drawn/.exec(text) || /="[^"]*(undefined|NaN|\[object )[^"]*"/.exec(html);
  if (bad) out.push(`"${bad[0]}" in: …${(html.slice(Math.max(0, bad.index - 60), bad.index + 60))}…`);
  const open = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g)) {
    const [, end, tag, rest] = m;
    if (VOID.has(tag.toLowerCase()) || rest.endsWith('/')) continue;
    if (!end) open.push(tag);
    else if (open.pop() !== tag) { out.push(`</${tag}> does not fit near: …${html.slice(Math.max(0, m.index - 90), m.index + 20)}…`); break; }
  }
  if (open.length && !out.length) out.push(`never closed: ${open.join(' ')}`);
  for (const m of html.matchAll(/<button\b((?:[^>"]|"[^"]*")*)>([\s\S]*?)<\/button>/g)) if (!m[2].replace(/<[^>]*>/g, '').trim() && !/aria-label="[^"]+"/.test(m[1])) out.push(`a button without a text: ${m[0].slice(0, 120)}`);
  if (acts) for (const m of html.matchAll(/data-act="([^"]*)"/g)) if (!acts.has(m[1])) out.push(`nothing happens for data-act="${m[1]}"`);
  for (const b of tappable(html)) {
    const stepper = /^\s*[+−]\s*\d*( s)?\s*$/.test(b.text) && !['house:ev', 'house:laundry'].includes(b.act); // the + of the car puts one thing in one place
    if (stepper && !Number(b.data.step)) out.push(`"${b.text.trim()}" (${b.act}) is a stepper without data-step: quick taps would not count`);
  }
  return out;
}
