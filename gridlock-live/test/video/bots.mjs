// Hidden players: plain WebSocket clients that speak the same protocol as the phones (server/server.js).
// They fill the room (so the host roster and the market look like a real classroom) without costing a browser each.
//
//   const bot = await Bot.join({ url, code, name: 'Greta', role: 'PRODUCER' });
//   bot.send({ t: 'gas', slot: 2, n: 1 });     bot.S.pub.phase     bot.S.me.sched
//   await bot.until((S) => S.pub.phase === 'PLAN');
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import fs from 'node:fs';
import WebSocket from 'ws';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Bot {
  constructor(url, code, name, role) {
    this.url = url.replace(/^http/, 'ws') + '/ws';
    this.code = code;
    this.name = name;
    this.role = role;
    this.S = { pub: null, me: null };
    this.id = null;
    this.token = null;
    this.errors = [];
    this.waiters = [];
  }

  static async join({ url, code, name, role }) {
    const b = new Bot(url, code, name, role);
    await b.connect();
    return b;
  }

  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); });
    this.ws.on('error', () => {});
    this.ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.t === 'welcome') { this.id = m.id; this.token = m.token; this._welcome && this._welcome(); }
      else if (m.t === 'state') { this.S = { pub: m.pub, me: m.me }; this.waiters = this.waiters.filter((w) => !w.test()); }
      else if (m.t === 'err') this.errors.push(m.msg);
    });
    const welcome = new Promise((r) => (this._welcome = r));
    this.ws.send(JSON.stringify({ t: 'join', code: this.code, name: this.name, role: this.role }));
    await Promise.race([welcome, sleep(5000).then(() => { throw new Error(`bot ${this.name}: no welcome`); })]);
    this.pinger = setInterval(() => this.send({ t: 'ping' }), 8000);
    await this.until((S) => !!S.pub, 5000);
  }

  send(msg) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  /** resolve when fn(this.S) is truthy (checked on every state message) */
  until(fn, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const test = () => {
        let ok = false;
        try { ok = !!fn(this.S); } catch { ok = false; }
        if (ok) { clearTimeout(timer); resolve(this.S); }
        return ok;
      };
      const timer = setTimeout(() => { this.waiters = this.waiters.filter((w) => w.test !== test); reject(new Error(`bot ${this.name}: timeout waiting for state`)); }, timeout);
      if (!test()) this.waiters.push({ test });
    });
  }

  close() {
    clearInterval(this.pinger);
    try { this.ws.close(); } catch {}
  }
}

// ── GL.hems (the HEMS presets) loaded the way test/hems.test.js loads it, so hidden households can press "Lowest Bill" too ──
let _hems = null;
export function loadHems() {
  if (_hems) return _hems;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(here, '..', '..', 'public', 'js', 'hems.js'), 'utf8');
  const mod = { exports: {} };
  vm.runInNewContext(src, { module: mod, exports: mod.exports, self: undefined, globalThis: {} });
  _hems = mod.exports;
  return _hems;
}
void createRequire;

/** hidden household sends a hand-made plan (ev0/ev1/laundry/bat/hems) */
export function sendPlan(bot, { ev = [2, 1], laundry = 2, bat = [0, 0, 0, 0], hems = null } = {}) {
  bot.send({ t: 'sched', ev0: ev[0], ev1: ev[1], laundry, bat, hems });
}

/** hidden household presses a HEMS preset ('price' | 'self' | 'trader') using the live prices it sees */
export function sendHems(bot, strategy) {
  const hems = loadHems();
  const price = bot.S.pub.market.price;
  const plan = hems.plan(strategy, { price, soc0: 2, fuseMax: (bot.S.me && bot.S.me.fuseMax) || 3 });
  bot.send({ t: 'sched', ev0: plan.ev[0], ev1: plan.ev[1], laundry: plan.laundry, bat: plan.bat, hems: plan.hems });
}
