// The "video director": plays one scene against the real game while a recorder films the stage page.
// See README.md for the big picture; scenes/*.mjs are written against the Director API below.
//
//   scene = { id:'03', slug:'household', title, subtitle, kicker?, chip, next, steps, intro, outro, posterAt, async run(d) }
//
//   Time          d.t()                   seconds since the first frame of the video
//   Captions      d.caption(text, {narration, step=true, min})   shows the caption bar; the PREVIOUS caption is always kept on
//                                          screen long enough to read (so actions can run while you read)
//   Cards         d.title({setup})  d.end()
//   Frames        d.layout([...])  d.load(id, path)  d.frame(id)  d.hostPub() / d.phoneState(id)
//   Doing         d.tap(id, selector, {caption, ...})  d.type(id, selector, text)  d.spot(id, selector, ms)  d.drag(...)
//   Waiting       d.beat(sec)  d.until(id, fn, arg, timeout)  d.phase(wanted)
//   Debug         d.snap('name')  (PNG of the whole stage into the scratch folder)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import * as L from '../visual/lib.mjs';
import { STAGE_HTML } from './stage.mjs';
import { injectHelpers } from './inject.mjs';
import { Bot } from './bots.mjs';
import { outer } from './layouts.mjs';
import { captionChanges, alignChapters, cuesFromChapters } from './align.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ───────────────────────────── the stage web server (127.0.0.9, random port) ─────────────────────────────
export async function startStageServer() {
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(STAGE_HTML);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.9', r));
  return { url: `http://127.0.0.9:${srv.address().port}/`, close: () => new Promise((r) => srv.close(r)) };
}

// ───────────────────────────── recorder: CDP screencast -> JPEG frames -> constant-rate H.264 ─────────────────────────────
// Why not context.recordVideo? It encodes VP8 at ~1 Mbit/s in real time, which turns 14 px UI text into mush; an H.264 encode of
// that is not better. Screencast frames are JPEG q90 and we encode offline (no CPU stolen from the game while filming).
// `--recorder playwright` is still available (see record.mjs) and is used for comparison.
class ScreencastRecorder {
  constructor(page, dir, quality = 90) {
    this.page = page;
    this.dir = dir;
    this.quality = quality;
    this.frames = [];
    this.pending = 0;
    this.n = 0;
  }

  async start() {
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', (ev) => {
      const ts = ev.metadata && ev.metadata.timestamp ? ev.metadata.timestamp * 1000 : Date.now();
      const file = path.join(this.dir, `f${String(this.n++).padStart(6, '0')}.jpg`);
      this.frames.push({ t: ts, file, arrived: Date.now() });
      this.pending++;
      fs.writeFile(file, Buffer.from(ev.data, 'base64'), () => { this.pending--; });
      this.cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
    });
    await this.cdp.send('Page.startScreencast', { format: 'jpeg', quality: this.quality, everyNthFrame: 1 });
    // first frame = t0 of the video
    const t = Date.now();
    while (!this.frames.length && Date.now() - t < 5000) await sleep(20);
    if (!this.frames.length) throw new Error('screencast produced no frame');
    return this.frames[0].t;
  }

  async stop() {
    try { await this.cdp.send('Page.stopScreencast'); } catch {}
    const t = Date.now();
    while (this.pending > 0 && Date.now() - t < 5000) await sleep(20);
    this.tEnd = Date.now();
  }

  /** frames per second actually delivered, per 5 s window (the stutter check) */
  fpsReport() {
    if (this.frames.length < 2) return { avg: 0, min: 0, windows: [] };
    const t0 = this.frames[0].t;
    const wins = [];
    for (const f of this.frames) {
      const w = Math.floor((f.t - t0) / 5000);
      wins[w] = (wins[w] || 0) + 1;
    }
    const arr = Array.from(wins, (c) => (c || 0) / 5);
    const dur = (this.frames[this.frames.length - 1].t - t0) / 1000;
    return { avg: +(this.frames.length / Math.max(1, dur)).toFixed(1), min: +Math.min(...arr).toFixed(1), windows: arr.map((x) => +x.toFixed(1)) };
  }

  /** concat list with per-frame durations, cut to [fromMs, toMs] (absolute epoch ms) */
  writeList(listFile, fromMs, toMs) {
    const fr = this.frames.filter((f) => f.t >= fromMs - 1 && f.t <= toMs);
    // the last frame BEFORE fromMs is the picture visible at fromMs (screencast only sends on change)
    const before = [...this.frames].reverse().find((f) => f.t < fromMs);
    const list = before && (!fr.length || fr[0].t > fromMs + 5) ? [{ ...before, t: fromMs }, ...fr] : fr;
    const baseDir = path.dirname(listFile);
    const relFile = (f) => path.relative(baseDir, f).replace(/\\/g, '/');
    let out = 'ffconcat version 1.0\n';
    for (let i = 0; i < list.length; i++) {
      const next = i + 1 < list.length ? list[i + 1].t : toMs;
      const dur = Math.max(0.001, (next - list[i].t) / 1000);
      out += `file '${relFile(list[i].file)}'\nduration ${dur.toFixed(4)}\n`;
    }
    out += `file '${relFile(list[list.length - 1].file)}'\n`;
    fs.writeFileSync(listFile, out);
    return list.length;
  }
}

export const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';

export function ffmpeg(args, label = 'ffmpeg') {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG_BIN, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`${label} exited ${c}: ${err.slice(-800)}`))));
  });
}
export function ffprobe(file) {
  const probeFromFfmpeg = (resolve, reject, errLabel) => {
    const f = spawn(FFMPEG_BIN, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    f.stderr.on('data', (d) => (err += d));
    f.on('exit', () => {
      const m = err.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (!m) return reject(new Error(errLabel));
      const dur = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      const vm = err.match(/Video:\s*([a-z0-9_]+).*?,\s*([a-z0-9_]+).*?,\s*(\d+)x(\d+)/i);
      const streams = vm
        ? [{ codec_type: 'video', codec_name: vm[1].toLowerCase(), pix_fmt: vm[2], width: Number(vm[3]), height: Number(vm[4]) }]
        : [{ codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080 }];
      resolve({ format: { duration: String(dur) }, streams });
    });
  };
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('error', () => probeFromFfmpeg(resolve, reject, 'ffmpeg duration probe failed'));
    p.on('exit', (c) => {
      if (c === 0) {
        try { return resolve(JSON.parse(out)); } catch {}
      }
      probeFromFfmpeg(resolve, reject, 'ffprobe ' + c);
    });
  });
}

const srtTime = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
export function toSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text.replace(/\*\*|==/g, '')}\n`).join('\n');
}

// ───────────────────────────── the Director ─────────────────────────────
export class Director {
  /**
   * env = { browser, startServer(): Promise<srv>, scratch, size:{w,h}, fast, speed, recorder, publicUrl, log }
   */
  constructor(scene, env) {
    this.scene = scene;
    this.env = env;
    this.log = env.log || (() => {});
    this.fast = !!env.fast;
    this.speed = env.fast ? 0.2 : 1;
    this.cues = [];
    this.chapters = [];
    this.stepN = 0;
    this.minUntil = 0;
    this.bots = [];
    this.dialogText = '';
    this.issues = [];
    this.consoleSink = [];
    this.srv = null;
    this.t0 = null;
    this.work = path.join(env.scratch, scene.id + '-' + scene.slug);
    fs.mkdirSync(this.work, { recursive: true });
  }

  // ── lifecycle ──────────────────────────────────────────────────────────────────────────────────
  async open() {
    const { browser } = this.env;
    const useVideo = this.env.recorder === 'playwright' && !this.fast;
    this.ctx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      colorScheme: 'dark',
      locale: 'en-US',
      timezoneId: 'Europe/Amsterdam',
      serviceWorkers: 'block',
      ...(useVideo ? { recordVideo: { dir: path.join(this.work, 'pwvideo'), size: { width: 1920, height: 1080 } } } : {}),
    });
    await this.ctx.addInitScript(injectHelpers);
    this.page = await this.ctx.newPage();
    this.pageCreatedAt = Date.now();
    // dialogs first (so the prompt text is ours), the console collector second (it also accepts, harmlessly: already handled)
    this.page.on('dialog', async (dlg) => {
      const txt = dlg.type() === 'prompt' ? this.dialogText || dlg.defaultValue() : undefined;
      this.log(`   dialog ${dlg.type()}: ${dlg.message().slice(0, 80)}${txt ? '  -> "' + txt + '"' : ''}`);
      try { await dlg.accept(txt); } catch {}
    });
    L.collectConsole(this.page, { label: 'stage', sink: this.consoleSink });
    this.stage = await startStageServerOnce(this.env);
    await this.page.goto(this.stage.url, { waitUntil: 'load' });
    await this.page.evaluate(([a, b]) => window.__stage.chip(a, b), ['GridLock Live', this.scene.chip || `Tutorial ${this.scene.id}`]);
    // title card is ON from the first frame (the app loads behind it)
    await this.page.evaluate((o) => window.__stage.card(o), this.cardOpts('title'));
    await sleep(350);
  }

  cardOpts(kind) {
    const s = this.scene;
    const n = Number(s.id);
    const total = this.env.totalScenes || 6;
    if (kind === 'title') return { kicker: `Tutorial ${s.id} of ${String(total).padStart(2, '0')}`, title: s.title, sub: s.subtitle, n, total };
    return { kicker: 'Well done', title: s.endTitle || 'That is it for this video', sub: s.endSub || '', next: s.next ? `Next: ${s.next}` : '', n, total };
  }

  async startRecording() {
    if (this.fast) { this.t0 = Date.now(); return; }
    if (this.env.recorder === 'playwright') {
      this.t0 = Date.now();
      this.pwStart = this.pageCreatedAt;
      return;
    }
    this.rec = new ScreencastRecorder(this.page, path.join(this.work, 'frames'), this.env.quality || 90);
    this.t0 = await this.rec.start();
  }

  t() { return (Date.now() - this.t0) / 1000; }

  async finish() {
    this.tStop = Date.now();
    if (this.rec) await this.rec.stop();
  }

  async close() {
    (this._intervals || []).forEach(clearInterval);
    for (const b of this.bots) b.close();
    try { await this.ctx.close(); } catch {}
    this.warnFromConsole();
  }

  warnFromConsole() {
    for (const e of this.consoleSink) {
      const c = L.classify(e, {});
      if (c === 'fail') this.issues.push(`console ${e.type} [${e.page}] ${e.text.slice(0, 160)}`);
    }
  }

  // ── time ───────────────────────────────────────────────────────────────────────────────────────
  /** deliberate pause (scaled in --fast mode) */
  async beat(sec) { await sleep(sec * 1000 * this.speed); }

  holdMs(text, min) {
    const chars = text.replace(/\*\*|==/g, '').length;
    const sec = min != null ? min : clamp(1.0 + chars / 18, 3.0, 8);
    return sec * 1000 * this.speed;
  }

  async holdMin() {
    const w = this.minUntil - Date.now();
    if (w > 0) await sleep(w);
  }

  // ── captions / cards ───────────────────────────────────────────────────────────────────────────
  async caption(text, o = {}) {
    await this.holdMin();
    const step = o.step === false ? null : ++this.stepN;
    const total = this.scene.steps || this.stepN;
    const t = this.t();
    this.cues.push({ start: t, text, step });
    this.chapters.push({ t: +t.toFixed(2), caption: text.replace(/\*\*|==/g, ''), narration: o.narration || '' });
    await this.page.evaluate(([x, s, n]) => window.__stage.caption(x, s, n), [text, step, total]);
    this.minUntil = Date.now() + this.holdMs(text, o.min);
    this.log(`   [${t.toFixed(1)}s] ${step ? 'step ' + step + ' ' : ''}${text}`);
  }

  async captionOff() {
    await this.holdMin();
    await this.page.evaluate(() => window.__stage.captionOff());
    if (this.cues.length && this.cues[this.cues.length - 1].end == null) this.cues[this.cues.length - 1].end = this.t();
  }

  /** title card; `setup` runs behind it (server, joins, hidden players ...). Card is held >= 3 s. */
  async title({ setup, min = 3 } = {}) {
    const t = this.t();
    this.chapters.push({ t: +t.toFixed(2), caption: `${this.scene.title}: ${this.scene.subtitle || ''}`.trim(), narration: this.scene.intro || '' });
    this.cues.push({ start: t, text: `${this.scene.title}${this.scene.subtitle ? ' - ' + this.scene.subtitle : ''}`, step: null });
    const hold = sleep(min * 1000 * this.speed);
    if (setup) await setup(this);
    await hold;
    await this.page.evaluate(() => window.__stage.cardOff());
    await sleep(650 * Math.max(this.speed, 0.4));
    this.cues[this.cues.length - 1].end = this.t();
  }

  /** mission briefing card shown right after title card: Goal, Role, Actions, Why */
  async missionCard({ kicker, title, goal, role, actions, why, caption, narration, sec }) {
    await this.page.evaluate((o) => window.__stage.mission(o), { kicker, title, goal, role, actions, why });
    const hold = sec != null ? sec : clamp(Math.ceil((narration || '').length / 13.0) + 1.5, 9, 17);
    await this.caption(caption, { step: false, narration, min: hold });
    await this.holdMin();
    await this.page.evaluate(() => window.__stage.missionOff());
    await sleep(450 * Math.max(this.speed, 0.4));
  }

  async end({ min = 3.2 } = {}) {
    await this.holdMin();
    if (this.cues.length && this.cues[this.cues.length - 1].end == null) this.cues[this.cues.length - 1].end = this.t();
    await this.page.evaluate(() => window.__stage.captionOff());
    await this.page.evaluate((o) => window.__stage.card(o), this.cardOpts('end'));
    const t = this.t();
    this.chapters.push({ t: +t.toFixed(2), caption: `Next: ${this.scene.next || 'the end'}`, narration: this.scene.outro || '' });
    this.cues.push({ start: t, text: this.scene.next ? `Next: ${this.scene.next}` : 'The end', step: null });
    await sleep(min * 1000 * this.speed);
    await sleep(500 * Math.max(this.speed, 0.4));
    this.cues[this.cues.length - 1].end = this.t();
  }

  // ── stage layout / frames ──────────────────────────────────────────────────────────────────────
  async layout(devices) {
    const had = !!this.devices;
    this.devices = Object.assign(this.devices || {}, Object.fromEntries(devices.map((d) => [d.id, d])));
    for (const d of devices) {
      if (d.hidden) continue;
      const o = outer(d);
      if (d.y + o.h > 1080 - 150 - 4 || d.x + o.w > 1900 || d.x < 0 || d.y < 0) this.issues.push(`layout: device ${d.id} (${d.x},${d.y} ${o.w}x${o.h}) leaves the safe area (bottom <= 926, right <= 1900)`);
    }
    await this.page.evaluate((cfg) => window.__stage.layout(cfg), devices);
    if (had) await sleep(850 * Math.max(this.speed, 0.4)); // CSS transition
  }

  async show(id, on = true) { await this.page.evaluate(([i, o]) => window.__stage.show(i, o), [id, on]); }
  async tag(id, text) { await this.page.evaluate(([i, t]) => window.__stage.tag(i, t), [id, text]); }

  /** the throw-away server (started by record.mjs, or by the scene itself with d.startServer()) */
  async startServer() {
    if (!this.srv) this.srv = await this.env.startServer();
    return this.srv;
  }

  originFor(id) {
    if (id === 'host') return `http://127.0.0.1:${this.srv.port}`;
    const i = Number(String(id).replace(/\D/g, '')) || 1; // p1 -> 127.0.0.2, p2 -> 127.0.0.3 ...
    return `http://127.0.0.${i + 1}:${this.srv.port}`;
  }

  /** point an iframe at the app and wait until the app has booted */
  async load(id, urlPath = '/') {
    await this.startServer();
    const url = this.originFor(id) + urlPath;
    await this.page.evaluate(([i, u]) => window.__stage.src(i, u), [id, url]);
    const t = Date.now();
    while (Date.now() - t < 15000) {
      const fr = this.frame(id, true);
      if (fr && fr.url().startsWith(this.originFor(id))) {
        try {
          await fr.waitForFunction(() => !!(window.GL && document.getElementById('root') && document.getElementById('root').children.length), null, { timeout: 8000 });
          if (id !== 'host') {
            await fr.evaluate(() => {
              for (const r of ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN', 'household', 'producer', 'guardian']) {
                try { localStorage.setItem('gl.tut.seen.' + r, '1'); } catch {}
              }
            }).catch(() => {});
          }
          return fr;
        } catch {}
      }
      await sleep(100);
    }
    throw new Error(`frame ${id} did not load ${url}`);
  }

  frame(id, soft = false) {
    const f = this.page.frames().find((x) => x.name() === id);
    if (!f && !soft) throw new Error(`no frame "${id}"`);
    return f;
  }

  hostPub() { return this.frame('host').evaluate(() => (window.GL.hostApp.H.pub ? JSON.parse(JSON.stringify(window.GL.hostApp.H.pub, (k, v) => (k === 'plans' ? undefined : v))) : null)); }
  async hostCode() {
    await this.until('host', () => !!(window.GL && window.GL.hostApp && window.GL.hostApp.H && window.GL.hostApp.H.code));
    return this.frame('host').evaluate(() => window.GL.hostApp.H.code);
  }
  phoneState(id) { return this.frame(id).evaluate(() => { const S = window.GL.player.S; return { phase: S.pub && S.pub.phase, level: S.pub && S.pub.level, me: S.me, joined: S.joined }; }); }

  /** wait for `fn(arg)` (runs inside the frame; may use window.GL) */
  async until(id, fn, arg, timeout = 15000) {
    const f = this.frame(id);
    try {
      await f.waitForFunction(fn, arg, { timeout, polling: 100 });
    } catch (e) {
      throw new Error(`until(${id}) timed out after ${timeout} ms: ${String(fn).slice(0, 120)}`);
    }
  }

  async phase(want, { level = null, timeout = 20000 } = {}) {
    await this.until('host', ([p, l]) => { const x = window.GL.hostApp.H.pub; return !!x && x.phase === p && (l == null || x.level === l); }, [want, level], timeout);
  }

  /** also wait for every visible phone to show the same phase */
  async phonesAt(ids, want, timeout = 15000) {
    for (const id of ids) await this.until(id, (p) => { const S = window.GL.player.S; return !!(S.pub && S.pub.phase === p); }, want, timeout);
  }

  // ── pointing ──────────────────────────────────────────────────────────────────────────────────
  async box(id) {
    const b = await this.page.evaluate((i) => window.__stage.box(i), id);
    if (!b) throw new Error(`no device ${id}`);
    return b;
  }

  /** ring around an element for `ms` (no click). Resolves when the ring has been shown for `ms`. */
  async spot(id, sel, { ms = 1500, scroll = true } = {}) {
    const fr = this.frame(id);
    const loc = fr.locator(sel).first();
    await loc.waitFor({ state: 'visible', timeout: 8000 });
    if (scroll) await this.reveal(loc, { id });
    await loc.evaluate((el, m) => window.__dir.spot(el, m), ms * Math.max(this.speed, 0.5));
  }

  /** hide Spark's tip bubble in these frames (it covers the bottom of the phone; video 03 shows it on purpose) */
  async hideCoach(...ids) {
    for (const id of ids) await this.frame(id).addStyleTag({ content: '.coach,.cm-coach{display:none!important}' });
  }

  /** ring around the union of several elements (an AREA of the screen) */
  async spotArea(id, sel, { ms = 2000, pad = 10 } = {}) {
    const fr = this.frame(id);
    await fr.locator(sel).first().waitFor({ state: 'visible', timeout: 8000 });
    await fr.evaluate(([s, m, p]) => {
      const els = [...document.querySelectorAll(s)];
      if (!els.length) return undefined;
      const r = els.map((e) => e.getBoundingClientRect());
      const x = Math.min(...r.map((q) => q.left)) - p;
      const y = Math.min(...r.map((q) => q.top)) - p;
      const x2 = Math.max(...r.map((q) => q.right)) + p;
      const y2 = Math.max(...r.map((q) => q.bottom)) + p;
      return window.__dir.ring({ x, y, w: x2 - x, h: y2 - y }, m); // returned: evaluate() waits for the ring to finish
    }, [sel, ms * Math.max(this.speed, 0.5), pad]);
  }

  /** scroll an element to the middle of its scroller if it is (partly) outside what is visible; resolves when it stopped moving.
   *  Visible = the frame viewport clipped by every scrolling ancestor, minus `top` / `bottom` px for sticky bars (phone header / lock bar). */
  async reveal(loc, o = {}) {
    const id = o.id;
    const top = o.top != null ? o.top : id === 'host' ? 10 : 84;
    const bottom = o.bottom != null ? o.bottom : id === 'host' ? 10 : 100;
    return loc.evaluate(async (el, [t, b]) => {
      const visibleRect = () => {
        let x0 = 0, y0 = 0, x1 = innerWidth, y1 = innerHeight;
        for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(cs.overflowY + cs.overflowX)) {
            const r = p.getBoundingClientRect();
            x0 = Math.max(x0, r.left); y0 = Math.max(y0, r.top); x1 = Math.min(x1, r.right); y1 = Math.min(y1, r.bottom);
          }
        }
        return { y0, y1 };
      };
      const inside = () => {
        const r = el.getBoundingClientRect();
        const v = visibleRect();
        const tight = r.height > v.y1 - v.y0 - t - b; // taller than the window: just require its middle on screen
        return tight ? r.top < v.y1 - b && r.bottom > v.y0 + t : r.top >= v.y0 + t - 1 && r.bottom <= v.y1 - b + 1;
      };
      if (inside()) return false;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await new Promise((res) => {
        let last = -1e9, same = 0;
        const t0 = performance.now();
        const f = () => {
          const y = el.getBoundingClientRect().top;
          same = Math.abs(y - last) < 0.5 ? same + 1 : 0;
          last = y;
          if (same >= 6 || performance.now() - t0 > 2500) res();
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
      return true;
    }, [top, bottom]);
  }

  /** the point (in stage pixels) at the middle of an element, picking a spot that really hits it */
  async pointOf(id, loc) {
    const fb = await this.box(id);
    const hit = await loc.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const tries = [[0.5, 0.5], [0.3, 0.5], [0.7, 0.5], [0.5, 0.3], [0.5, 0.7], [0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]];
      for (const [fx, fy] of tries) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const t = document.elementFromPoint(x, y);
        if (t && (t === el || el.contains(t) || (t.contains && t.contains(el) && t !== document.body && t !== document.documentElement))) return { x, y, ok: true, w: r.width, h: r.height };
      }
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, ok: false, w: r.width, h: r.height };
    });
    return { px: fb.x + hit.x * fb.scale, py: fb.y + hit.y * fb.scale, hit };
  }

  /**
   * THE director move: scroll to it, ring it, glide the finger to it, press it with a real mouse click, let the ripple play.
   *   o.caption  shows a caption first (same as d.caption)     o.pre  ring time before the press (ms, 800)     o.post  pause after (ms, 450)
   */
  async tap(id, sel, o = {}) {
    if (o.caption) await this.caption(o.caption, { narration: o.narration, min: o.min });
    const fr = this.frame(id);
    const loc = fr.locator(sel).first();
    await loc.waitFor({ state: 'visible', timeout: o.timeout || 8000 });
    await this.reveal(loc, { id });
    const pre = (o.pre != null ? o.pre : 800) * Math.max(this.speed, 0.5);
    const ringing = loc.evaluate((el, ms) => window.__dir.spot(el, ms), pre);
    const { px, py, hit } = await this.pointOf(id, loc);
    await this.page.evaluate(([x, y]) => window.__stage.cursor(x, y), [px, py]);
    await Promise.all([ringing, sleep(620 * Math.max(this.speed, 0.5))]);
    const fin = await this.pointOf(id, loc); // the page may have moved while the finger travelled: aim again
    if (process.env.VIDEO_DEBUG_TAP) {
      const what = await loc.evaluate((el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return `${el.tagName}.${el.className} @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} top=${t && t.tagName}.${t && t.className} vh=${innerHeight}`; });
      this.log(`   tap ${id} ${sel}: ${what} -> stage ${Math.round(fin.px)},${Math.round(fin.py)} ok=${fin.hit.ok}`);
    }
    if (fin.hit.ok) {
      await this.page.mouse.move(fin.px, fin.py);
      await this.page.mouse.down();
      await sleep(70);
      await this.page.mouse.up();
    } else {
      this.issues.push(`tap ${id} ${sel}: element is covered at every probe point, used el.click()`);
      await loc.evaluate((el) => el.click());
    }
    await sleep((o.post != null ? o.post : 450) * Math.max(this.speed, 0.5));
    if (o.keepFinger !== true) await this.page.evaluate(() => window.__stage.cursorOff());
  }

  /** type into an input like a person (focus by tapping it first) */
  async type(id, sel, text, o = {}) {
    if (o.caption) await this.caption(o.caption, { narration: o.narration, min: o.min });
    await this.tap(id, sel, { pre: 500, post: 150, keepFinger: false });
    const loc = this.frame(id).locator(sel).first();
    await loc.press('Control+a').catch(() => {});
    await loc.press('Delete').catch(() => {});
    await loc.pressSequentially(text, { delay: Math.round((o.delay || 85) * Math.max(this.speed, 0.4)) });
    await sleep(350 * Math.max(this.speed, 0.5));
  }

  /** drag between two points given in FRAME coordinates (used for sliders) */
  async drag(id, from, to, { steps = 14 } = {}) {
    const fb = await this.box(id);
    const X = (p) => fb.x + p.x * fb.scale, Y = (p) => fb.y + p.y * fb.scale;
    await this.page.evaluate(([x, y]) => window.__stage.cursor(x, y), [X(from), Y(from)]);
    await sleep(650 * Math.max(this.speed, 0.5));
    await this.page.mouse.move(X(from), Y(from));
    await this.page.mouse.down();
    await this.page.mouse.move(X(to), Y(to), { steps });
    await sleep(120);
    await this.page.mouse.up();
    await this.page.evaluate(() => window.__stage.cursorOff());
  }

  /** drag a native range input to `value` with a real mouse drag (the finger glides, the thumb follows) */
  async slide(id, sel, value, { steps = 18 } = {}) {
    const fr = this.frame(id);
    const loc = fr.locator(sel).first();
    await loc.waitFor({ state: 'visible', timeout: 8000 });
    await this.reveal(loc, { id });
    const g = await loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width, min: +el.min, max: +el.max, v: +el.value }; });
    const th = 28; // thumb width (approx.): the thumb centre travels between x + th/2 and x + w - th/2
    const at = (v) => ({ x: g.x + th / 2 + ((v - g.min) / (g.max - g.min)) * (g.w - th), y: g.y });
    await this.drag(id, at(g.v), at(value), { steps });
    await sleep(300 * Math.max(this.speed, 0.4));
  }

  /** smooth-scroll an element to the middle (or top) of its frame */
  async scrollTo(id, sel, block = 'center') {
    await this.frame(id).locator(sel).first().evaluate((el, b) => el.scrollIntoView({ block: b, behavior: 'smooth' }), block);
    await sleep(900 * Math.max(this.speed, 0.4));
  }

  /** scroll a scroller inside a frame (smooth) */
  async scrollBy(id, sel, dy) {
    await this.frame(id).locator(sel).first().evaluate((el, d) => el.scrollBy({ top: d, behavior: 'smooth' }), dy);
    await sleep(700 * Math.max(this.speed, 0.4));
  }

  // ── panels / terminal ──────────────────────────────────────────────────────────────────────────
  async panel(id, html, o) { await this.page.evaluate(([i, h, op]) => window.__stage.panel(i, h, op), [id, html, o]); }
  async panelOff(id) { await this.page.evaluate((i) => window.__stage.panelOff(i), id); }

  // ── players ────────────────────────────────────────────────────────────────────────────────────
  async bot(name, role) {
    const code = await this.hostCode();
    const b = await Bot.join({ url: this.srv.url, code, name, role });
    this.bots.push(b);
    return b;
  }

  // ── debugging / bookkeeping ───────────────────────────────────────────────────────────────────
  async snap(name) {
    if (!this.env.snaps) return null;
    const f = path.join(this.work, `snap-${name}.png`);
    await this.page.screenshot({ path: f });
    return f;
  }

  /** run fn every ms (hidden players keeping the market covered ...); stopped automatically when the scene ends */
  interval(ms, fn) {
    const id = setInterval(() => { Promise.resolve().then(fn).catch(() => {}); }, ms);
    (this._intervals = this._intervals || []).push(id);
    return () => clearInterval(id);
  }

  /** every 700 ms look inside all frames for "Reconnecting...", error cards ... (reported at the end, with the time) */
  startWatchdog() {
    this._wd = setInterval(async () => {
      for (const f of this.page.frames()) {
        if (f === this.page.mainFrame() || !f.name()) continue;
        let w = [];
        try { w = await f.evaluate(() => (window.__dir ? window.__dir.watch() : [])); } catch { continue; }
        for (const msg of w) {
          const key = f.name() + msg;
          if (!this._seen) this._seen = new Set();
          if (this._seen.has(key)) continue;
          this._seen.add(key);
          this.issues.push(`[${this.t().toFixed(1)}s] ${f.name()}: ${msg}`);
        }
      }
    }, 700);
  }
  stopWatchdog() { clearInterval(this._wd); }

  // ── output ─────────────────────────────────────────────────────────────────────────────────────
  async encode(outDir) {
    const s = this.scene;
    const base = `${s.id}-${s.slug}`;
    const mp4 = path.join(outDir, base + '.mp4');
    const srt = path.join(outDir, base + '.srt');
    const poster = path.join(outDir, base + '-poster.jpg');
    const { w, h } = this.env.size;
    const vf = `${w === 1920 ? '' : `scale=${w}:${h}:flags=lanczos,`}format=yuv420p`;
    const fps = this.env.fps || 25;
    const x264 = ['-c:v', 'libx264', '-preset', this.env.preset || 'medium', '-crf', String(this.env.crf || 27), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-r', String(fps), '-an'];
    let trimSec = 0;
    if (this.env.recorder === 'playwright') {
      await this.ctx.close().catch(() => {});
      const webm = await this.page.video().path();
      trimSec = Math.max(0, (this.t0 - this.pwStart) / 1000);
      const dur = (this.tStop - this.t0) / 1000;
      await ffmpeg(['-ss', trimSec.toFixed(3), '-i', webm, '-t', dur.toFixed(3), '-vf', vf, ...x264, mp4], 'encode');
      if (this.env.keepWebm) fs.copyFileSync(webm, path.join(outDir, base + '.webm'));
    } else {
      const list = path.join(this.work, 'frames.txt');
      const n = this.rec.writeList(list, this.t0, this.tStop);
      this.log(`   ${n} unique frames, delivered fps: ${JSON.stringify(this.rec.fpsReport())}`);
      await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${fps},${vf}`, ...x264, mp4], 'encode');
      if (!this.env.keepFrames) fs.rmSync(path.join(this.work, 'frames'), { recursive: true, force: true });
    }
    const info = await ffprobe(mp4);
    const dur = Number(info.format.duration);
    // chapter times were noted with Date.now(); snap them to the caption changes that are really in the encoded video (see align.mjs)
    try {
      const al = alignChapters(this.chapters.map((c) => c.t), await captionChanges(mp4));
      this.log(`   chapters aligned to the video: largest correction ${Math.max(...al.shifts.map(Math.abs)).toFixed(2)} s, ${al.missed} not found`);
      if (al.missed > 1) this.issues.push(`${al.missed} chapters could not be matched to a caption change in the video`);
      this.chapters.forEach((c, i) => { c.t = al.times[i]; });
    } catch (e) { this.issues.push('caption alignment failed: ' + e.message); }
    // captions -> srt (a cue lasts until the next chapter; the last one until the end of the video)
    fs.writeFileSync(srt, toSrt(cuesFromChapters(this.chapters, dur)));
    const at = clamp(s.posterAt != null ? s.posterAt : Math.min(dur * 0.4, 40), 1, dur - 1);
    await ffmpeg(['-ss', at.toFixed(2), '-i', mp4, '-frames:v', '1', '-q:v', '3', poster], 'poster');
    const st = fs.statSync(mp4);
    return { file: path.basename(mp4), srt: path.basename(srt), poster: path.basename(poster), durationSec: +dur.toFixed(1), sizeMB: +(st.size / 1048576).toFixed(2), chapters: this.chapters, issues: this.issues, fps: this.rec ? this.rec.fpsReport() : null };
  }
}

let _stage = null;
async function startStageServerOnce(env) {
  if (!_stage) _stage = await startStageServer();
  return _stage;
}
export async function stopStageServer() {
  if (_stage) { await _stage.close(); _stage = null; }
}
