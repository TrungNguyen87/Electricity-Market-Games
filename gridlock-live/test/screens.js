// The real screens in Node: loads exactly the files that a browser gets, with a fake page that only remembers what was drawn.
// Fast enough to draw every screen of a complete game. What it cannot see: layout and styles, test/visual/ is for those.
//
//   const phone = new Phone();   phone.show(pub, me)  -> html
//   const big = await BigScreen.open();   big.show(pub)  -> { top, stage, side }
//   problems(html, screen.acts)  -> list of texts: "undefined" on the screen, tags that do not fit, buttons that do nothing ...
//   phone.buttons()  -> what a player can tap now     phone.tap(button)  -> the messages that go to the server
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

  querySelector() { return null; }

  querySelectorAll() { return []; }

  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; }

  closest() { return null; }

  contains() { return false; }

  getAttribute() { return null; }

  hasAttribute() { return false; }

  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }

  addEventListener(type, fn) { (this.on[type] = this.on[type] || []).push(fn); }
}
for (const name of ['removeEventListener', 'dispatchEvent', 'appendChild', 'append', 'prepend', 'insertBefore', 'insertAdjacentHTML', 'insertAdjacentElement', 'remove', 'setAttribute', 'removeAttribute', 'focus', 'blur', 'click', 'scrollIntoView', 'scrollTo']) FakeElement.prototype[name] = function () {};

function openPage(bundle, search = '', skip = []) {
  const byId = new Map();
  const $ = (id) => byId.get(id) || byId.set(id, new FakeElement('div', id)).get(id);
  const listeners = {};
  const errors = [];
  const storage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const document = Object.assign(new FakeElement('#document'), {
    body: new FakeElement('body'), documentElement: new FakeElement('html'), head: new FakeElement('head'), activeElement: null, hidden: false, fonts: { ready: Promise.resolve() },
    getElementById: (id) => (['root', 'conn', 'top', 'stage', 'side'].includes(id) ? $(id) : null), createElement: (tag) => new FakeElement(tag), createElementNS: (_, tag) => new FakeElement(tag),
  });
  const window = {
    innerWidth: 1920, innerHeight: 1080, scrollX: 0, scrollY: 0, scrollTo() {}, devicePixelRatio: 1,
    addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn), removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  const posted = []; // what a phone in "Show a phone" sends to the page around it
  window.parent = { postMessage: (m) => void posted.push(m) };
  $('root').contains = () => true;
  const sandbox = {
    window, document, location: { search, pathname: '/', hostname: 'localhost', origin: 'http://localhost', protocol: 'http:', host: 'localhost' }, history: { replaceState() {} }, navigator: {}, localStorage: storage(), sessionStorage: storage(),
    URLSearchParams, URL, CustomEvent: class {}, WebSocket: class {}, fetch: async () => ({ json: async () => ({ lan: ['http://192.168.1.20:3000'], needsKey: false, publicUrl: '' }) }), getComputedStyle: () => ({ getPropertyValue: () => '' }),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance,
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
      window.GL.connect = (handlers) => { window.GL.wire = handlers; return { send: (m) => window.GL.sent.push(m), close() {} }; };
      window.GL.connect.fake = true;
      window.GL.sent = [];
    }
  }
  return { GL: window.GL, $, listeners, errors, posted, window };
}

/** The buttons in a piece of html that are not grey: [{ act, data, tag, cls, text }]. */
export function tappable(html) {
  const out = [];
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"]|"[^"]*")*)>/g)) {
    const [whole, tag, rest] = m;
    if (!rest.includes('data-act="')) continue;
    const attr = Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], m[2] === undefined ? '' : m[2]]));
    if ('disabled' in attr) continue;
    const data = Object.fromEntries(Object.entries(attr).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
    const from = m.index + whole.length;
    out.push({ act: data.act, data, tag, cls: attr.class || '', text: tag === 'button' ? html.slice(from, html.indexOf('</button>', from)).replace(/<[^>]*>/g, '') : '' });
  }
  return out;
}
function tapOn(root, { data, tag, cls = '' }) {
  const el = Object.assign(new FakeElement(tag), { dataset: { ...data } });
  const fits = (what) => what === '[data-act]' || what === `[data-act="${data.act}"]` || (what[0] === '.' && cls.split(' ').includes(what.slice(1)));
  el.closest = (what) => (what.split(', ').some(fits) ? el : null);
  for (const type of ['pointerdown', 'pointerup', 'click']) for (const fn of root.on[type] || []) fn({ type, target: el, currentTarget: root, clientX: 0, clientY: 0, preventDefault() {}, stopPropagation() {} });
}

export class Phone {
  constructor() {
    Object.assign(this, openPage('/bundle/player.js', '?sim=1&embed=1', ['js/morph.js']));
    this.acts = new Set([...Object.keys(this.GL.actions), 'join', 'role', 'lock', 'unlock', 'coachoff']);
  }

  /** What this player sees now. */
  show(pub, me) {
    this.errors.length = 0;
    for (const fn of this.listeners.message) fn({ data: { glSim: 'state', pub, me } });
    return this.$('root').html;
  }

  buttons() {
    return tappable(this.$('root').html);
  }

  /** Tap a button: the messages that the phone sends. */
  tap(button) {
    this.posted.length = 0;
    tapOn(this.$('root'), button);
    return this.posted.filter((m) => m.glSim === 'act').map((m) => m.msg);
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
  static async open() {
    const b = new BigScreen();
    Object.assign(b, openPage('/bundle/host.js', '', ['js/morph.js']));
    b.acts = new Set([...Object.keys(b.GL.host.actions), 'next', 'reset', 'pause', 'time', 'level', 'restart', 'replayRoles', 'set', 'kick', 'cycle', 'note', 'editurl', 'setting']);
    for (let i = 0; i < 20 && !b.GL.wire; i++) await null; // the shell asks the server for its address first
    b.GL.wire.onMessage({ t: 'host:ok', code: 'TEST', hostToken: 'x' });
    return b;
  }

  show(pub) {
    this.errors.length = 0;
    this.GL.wire.onMessage({ t: 'state', pub });
    return this.html;
  }

  get html() {
    return { top: this.$('top').html, stage: this.$('stage').html, side: this.$('side').html };
  }

  buttons() {
    return tappable(Object.values(this.html).join(''));
  }

  /**
   * Click on a button. The ones that ask "Are you sure?" do that in a window that does not exist here, so they are only good for looking.
   * After every press and every new step the big button rests for a moment. `tired` = click without waiting for that, like a double click.
   */
  tap(button, { tired = false } = {}) {
    if (!tired) this.GL.hostState.restUntil = 0;
    this.GL.sent.length = 0;
    tapOn(this.$('root'), button);
    return [...this.GL.sent];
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
  return out;
}
