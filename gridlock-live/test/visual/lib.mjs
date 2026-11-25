// GridLock Live - visual QA harness: reusable helpers (contract section 5).
// Used by shoot.mjs and importable from your own scripts / --hook files:
//     import * as H from './lib.mjs';           // (or '../lib.mjs' from test/visual/hooks/)
//
// Everything here is "forgiving": every UI interaction has a protocol fallback (GL.hostApp.send / GL.player.send, then a raw
// WebSocket) and nothing throws just because a view is still a stub. Nothing here edits the app.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const APP_DIR = path.resolve(HERE, '..', '..'); // .../gridlock-live
export const VISUAL_DIR = HERE;
export const T0 = Date.now();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
export const PHASES = ['LOBBY', 'BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'GOPACS', 'LIVE', 'RESULTS', 'FINAL'];
// Mirror of server/engine.js LEVEL_PHASES, only used for planning/validation. The running game's own pub.phases always wins.
export const LEVEL_PHASES = {
  1: ['BRIEF', 'PLAN', 'CLEARING', 'RESULTS'],
  2: ['BRIEF', 'PLAN', 'CLEARING', 'LIVE', 'RESULTS'],
  3: ['BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'LIVE', 'RESULTS'],
  4: ['BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'GOPACS', 'LIVE', 'RESULTS'],
};
export async function refreshLevelPhases() {
  try {
    const m = await import(path.join(APP_DIR, 'server', 'engine.js'));
    if (m.LEVEL_PHASES) for (const k of Object.keys(m.LEVEL_PHASES)) LEVEL_PHASES[k] = m.LEVEL_PHASES[k].slice();
  } catch {
    /* engine mid-edit by someone else: the static copy above is good enough */
  }
  return LEVEL_PHASES;
}

// ───────────────────────────── viewports ─────────────────────────────
export const VIEWPORTS = {
  phone: { width: 390, height: 844, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, isMobile: true, hasTouch: true },
  host: { width: 1920, height: 1080, isMobile: false, hasTouch: false },
};
/** 'phone' | 'tablet' | 'host' | 'WxH' | {width,height,...} -> {name,width,height,isMobile,hasTouch} */
export function resolveViewport(v, fallback = 'phone') {
  if (v && typeof v === 'object') return { name: `${v.width}x${v.height}`, isMobile: false, hasTouch: false, ...v };
  const key = String(v || fallback).toLowerCase();
  if (VIEWPORTS[key]) return { name: key, ...VIEWPORTS[key] };
  const m = key.match(/^(\d{2,4})x(\d{2,4})$/);
  if (m) {
    const w = Number(m[1]);
    return { name: key, width: w, height: Number(m[2]), isMobile: w <= 600, hasTouch: w <= 600 };
  }
  throw new Error(`unknown viewport "${v}" (use phone | tablet | host | WIDTHxHEIGHT)`);
}

// ───────────────────────────── playwright ─────────────────────────────
let _pw = null;
export function loadPlaywright() {
  if (_pw) return _pw;
  const req = createRequire(import.meta.url);
  const tries = [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].filter(Boolean);
  let last = null;
  for (const t of tries) {
    try {
      const m = req(t);
      if (m && m.chromium) return (_pw = m);
    } catch (e) {
      last = e;
    }
  }
  throw new Error('Cannot load playwright (tried ' + tries.join(', ') + '): ' + (last && last.message));
}
export async function launchBrowser(opts = {}) {
  const { chromium } = loadPlaywright();
  const winChrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
  const executablePath = opts.executablePath || process.env.CHROME_PATH || winChrome;
  return chromium.launch({ args: ['--force-color-profile=srgb', '--font-render-hinting=none'], ...(executablePath ? { executablePath } : {}), ...opts });
}

// ───────────────────────────── server ─────────────────────────────
const running = new Set();
let exitHooked = false;
function hookExit() {
  if (exitHooked) return;
  exitHooked = true;
  process.on('exit', () => {
    for (const c of running) {
      try {
        c.kill('SIGKILL');
      } catch {}
    }
  });
}
/** Kill every server this process started (called by shoot.mjs on SIGINT/SIGTERM). */
export function killAllServers() {
  for (const c of running) {
    try {
      c.kill('SIGKILL');
    } catch {}
  }
}

function portBusy(port) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
    s.setTimeout(500, () => (s.destroy(), resolve(false)));
  });
}
function healthz(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/healthz', timeout: 800 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => (req.destroy(), resolve(false)));
  });
}

function spawnServer(port, { env = {}, publicUrl, readyTimeoutMs }) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server/server.js'], {
      cwd: APP_DIR,
      env: { ...process.env, PORT: String(port), HOST_KEY: '', PUBLIC_URL: publicUrl, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    running.add(child);
    let out = '';
    let err = '';
    let done = false;
    let listening = false;
    const exited = new Promise((r) => child.once('exit', r));
    child.stdout.on('data', (d) => {
      out += d;
      if (/running on port/i.test(out)) listening = true;
    });
    child.stderr.on('data', (d) => (err += d));
    child.once('exit', (code, sig) => {
      running.delete(child);
      if (!done) {
        done = true;
        const e = new Error(`server exited early (code ${code} ${sig || ''})\n${err || out}`);
        e.portBusy = /EADDRINUSE/.test(err);
        reject(e);
      }
    });
    const srv = {
      url: `http://127.0.0.1:${port}`,
      port,
      proc: child,
      logs: () => out + (err ? '\n[stderr]\n' + err : ''),
      stderr: () => err,
      stdout: () => out,
      async stop() {
        if (child.exitCode != null || child.signalCode) return;
        try {
          child.kill('SIGTERM');
        } catch {}
        await Promise.race([exited, sleep(2500)]);
        if (child.exitCode == null && !child.signalCode) {
          try {
            child.kill('SIGKILL');
          } catch {}
          await Promise.race([exited, sleep(1000)]);
        }
        running.delete(child);
      },
    };
    (async () => {
      const t0 = Date.now();
      let firstHealthy = 0;
      while (!done && Date.now() - t0 < readyTimeoutMs) {
        if (await healthz(port)) {
          firstHealthy = firstHealthy || Date.now();
          // our own "running on port" line, or (if the wording changes) 500 ms of the child staying alive after a healthy answer
          if (listening || Date.now() - firstHealthy > 500) {
            if (child.exitCode == null && !done) {
              done = true;
              return resolve(srv);
            }
          }
        }
        await sleep(60);
      }
      if (!done) {
        done = true;
        await srv.stop();
        reject(new Error(`server did not become healthy within ${readyTimeoutMs} ms\n${err || out}`));
      }
    })();
  });
}

/**
 * Spawns `node server/server.js` on PORT (random 4300..4899 unless given), waits for /healthz.
 * Returns { url, port, proc, stop(), logs(), stderr() }. Always call stop() (it is also killed when this process exits).
 * PUBLIC_URL is pinned to http://gridlock.local so the host screen shows a stable join address instead of this machine's LAN IP.
 */
export async function startServer({ port, env = {}, publicUrl = 'http://gridlock.local', readyTimeoutMs = 15000 } = {}) {
  hookExit();
  const fixed = Number(port) || 0;
  let last = null;
  for (let attempt = 0; attempt < (fixed ? 1 : 10); attempt++) {
    const p = fixed || 4300 + Math.floor(Math.random() * 600);
    if (!fixed && (await portBusy(p))) continue;
    try {
      return await spawnServer(p, { env, publicUrl, readyTimeoutMs });
    } catch (e) {
      last = e;
      if (!e.portBusy) break;
    }
  }
  throw last || new Error('could not find a free port');
}

// ───────────────────────────── console collection ─────────────────────────────
/** Entry types that fail the run (exit code 1) unless classify() ignores them. */
export const FAIL_TYPES = new Set(['pageerror', 'console.error', 'requestfailed', 'http', 'websocket', 'server-error', 'hook-error']);

/**
 * Attach listeners to `page`; returns the (live) array of entries { type, page, text, url?, status?, t }.
 * type: pageerror | console.error | console.warning | requestfailed | request-aborted | http | websocket | dialog | dialog-confirm | harness
 * Pass `sink` to share one array between several pages. `log.stop()` freezes it (used before teardown).
 */
export function collectConsole(page, { label = 'page', sink } = {}) {
  const log = sink || [];
  const state = { stopped: false };
  const push = (type, text, extra = {}) => {
    if (state.stopped) return;
    log.push({ type, page: label, text: String(text == null ? '' : text).slice(0, 1500), t: Date.now() - T0, ...extra });
  };
  page.on('pageerror', (e) => push('pageerror', (e && (e.stack || e.message)) || String(e)));
  page.on('console', (m) => {
    const ty = m.type();
    if (ty !== 'error' && ty !== 'warning' && ty !== 'warn') return;
    const loc = m.location() || {};
    push(ty === 'error' ? 'console.error' : 'console.warning', m.text(), { url: loc.url || '', line: loc.lineNumber });
  });
  page.on('requestfailed', (r) => {
    const f = (r.failure() && r.failure().errorText) || 'failed';
    push(/ERR_ABORTED/.test(f) ? 'request-aborted' : 'requestfailed', `${r.method()} ${r.url()} - ${f}`, { url: r.url() });
  });
  page.on('response', (r) => {
    if (r.status() >= 400) push('http', `${r.status()} ${r.request().method()} ${r.url()}`, { url: r.url(), status: r.status() });
  });
  page.on('websocket', (ws) => ws.on('socketerror', (e) => push('websocket', String(e), { url: ws.url() })));
  // Every dialog is accepted (confirm() for "jump to level" etc.); alerts are logged because they usually mean a server "err".
  page.on('dialog', (d) => {
    push(d.type() === 'confirm' ? 'dialog-confirm' : 'dialog', `${d.type()}: ${d.message()}`);
    d.accept().catch(() => {});
  });
  (log._states = log._states || []).push(state);
  log.stop = () => log._states.forEach((st) => (st.stopped = true)); // a shared sink stops all of its pages
  return log;
}

const urlPath = (u) => {
  try {
    return new URL(u || '', 'http://x').pathname;
  } catch {
    return '';
  }
};
/** 'fail' | 'warn' | 'ignore' for one console entry. lenient: tolerate 404s of /assets/* and *.js / *.css placeholders. */
export function classify(e, { lenient = false } = {}) {
  const p = urlPath(e.url);
  const missing = (status) => status === 404 && (/\/favicon\.ico$/.test(p) || (lenient && (p.startsWith('/assets/') || /\.(js|css)$/i.test(p))));
  switch (e.type) {
    case 'http':
      return missing(e.status) ? 'ignore' : 'fail';
    case 'console.error': {
      const m = /Failed to load resource.*status of (\d+)/i.exec(e.text);
      if (m && missing(Number(m[1]))) return 'ignore';
      return 'fail';
    }
    case 'dialog-confirm':
      return 'ignore'; // expected: "jump to level", "replay level" ... are auto-accepted
    case 'console.warning':
    case 'dialog':
    case 'request-aborted':
    case 'harness':
      return 'warn';
    default:
      return FAIL_TYPES.has(e.type) ? 'fail' : 'warn';
  }
}

// ───────────────────────────── in-page helpers ─────────────────────────────
// Injected into every harness page with context.addInitScript (so it works even under a strict CSP and survives reloads).
// Defines window.__glh = { hostState(), phoneState(), settle(cap), meta(kind), audit(kind) } and applies data-theme.
function harnessInit(opts) {
  const theme = opts && opts.theme;
  window.__GL_HARNESS = true;
  const applyTheme = () => {
    try {
      const d = document.documentElement;
      if (theme && d && d.getAttribute('data-theme') !== theme) d.setAttribute('data-theme', theme);
    } catch (e) {}
  };
  applyTheme();
  document.addEventListener('readystatechange', applyTheme);
  document.addEventListener('DOMContentLoaded', applyTheme);
  if (!document.documentElement) {
    const mo = new MutationObserver(() => {
      if (document.documentElement) {
        applyTheme();
        mo.disconnect();
      }
    });
    mo.observe(document, { childList: true });
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isFinite_ = (a) => {
    try {
      return a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime);
    } catch (e) {
      return false;
    }
  };
  const desc = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.dataset && el.dataset.act) s += '[data-act=' + el.dataset.act + ']';
    const c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    if (c.length) s += '.' + c.join('.');
    return s;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const h = (window.__glh = {
    hostState() {
      const G = window.GL;
      const app = G && G.hostApp;
      const pub = app && app.H && app.H.pub;
      if (pub) {
        const lv = pub.live || null;
        return { src: 'pub', phase: pub.phase, level: pub.level, slot: lv ? lv.slot : null, active: !!(lv && lv.active), paused: !!pub.paused, code: app.H.code || null, phases: pub.phases || [], settings: pub.settings || null, players: (pub.players || []).map((p) => ({ id: p.id, name: p.name, role: p.role, connected: p.connected })) };
      }
      // DOM fallback (top bar step list + level pills)
      const labels = (G && G.PHASE) || {};
      const on = document.querySelector('#top .steps .on');
      let phase = null;
      if (on) {
        const t = on.textContent.trim().toLowerCase();
        phase = Object.keys(labels).find((k) => String(labels[k]).toLowerCase() === t || k.toLowerCase() === t) || null;
      }
      const lv = document.querySelector('#top .lv .on');
      const level = lv ? Number((lv.textContent.match(/\d+/) || [0])[0]) : 0;
      if (!phase && document.getElementById('top')) {
        if (!level && document.querySelectorAll('#top .lv .done').length >= 4) phase = 'FINAL';
        else if (!level) phase = 'LOBBY';
      }
      const room = (document.getElementById('top') ? document.getElementById('top').innerText : '').match(/\b[A-HJ-NP-Z]{4}\b/);
      return { src: 'dom', phase, level, slot: null, active: false, paused: false, code: room ? room[0] : null, phases: [], settings: null, players: [] };
    },
    phoneState() {
      const G = window.GL;
      const p = G && G.player;
      if (!p || !p.S) return null;
      const S = p.S;
      const lv = S.pub && S.pub.live;
      return { phase: S.pub ? S.pub.phase : null, level: S.pub ? S.pub.level : null, slot: lv ? lv.slot : null, role: S.me ? S.me.role : null, name: S.me ? S.me.name : null, joined: !!S.joined, pending: !!(S.me && S.me.pending) };
    },
    /** fonts + images + finite animations/transitions (infinite ambient loops are ignored), bounded by cap ms */
    async settle(cap) {
      const t0 = performance.now();
      try {
        if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, sleep(2000)]);
        const pend = [...document.images].filter((i) => !i.complete);
        if (pend.length) await Promise.race([Promise.all(pend.map((i) => new Promise((r) => ((i.onload = i.onerror = r), 0)))), sleep(3000)]);
      } catch (e) {}
      const raf = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), sleep(200)]);
      let quiet = 0;
      while (performance.now() - t0 < cap && quiet < 2) {
        const fin = document.getAnimations().filter(isFinite_);
        if (!fin.length) {
          quiet++;
          await raf();
          continue;
        }
        quiet = 0;
        await Promise.race([Promise.allSettled(fin.map((a) => a.finished)), sleep(250)]);
      }
      return Math.round(performance.now() - t0);
    },
    meta(kind) {
      const root = document.getElementById('root');
      const de = document.documentElement;
      const alerts = [...document.querySelectorAll('[role="alert"]')].map((e) => (e.textContent || '').trim().slice(0, 120)).filter(Boolean);
      return {
        theme: de.getAttribute('data-theme'),
        scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        rootChars: root ? root.textContent.trim().length : -1,
        nodes: document.getElementsByTagName('*').length,
        overflowX: Math.max(0, de.scrollWidth - de.clientWidth),
        scrollHeight: de.scrollHeight,
        inner: [innerWidth, innerHeight],
        dpr: devicePixelRatio,
        drawFail: alerts.some((a) => /could not be drawn/i.test(a)),
        alerts: alerts.slice(0, 3),
        state: kind === 'host' ? h.hostState() : h.phoneState(),
      };
    },
    /** accessibility spot checks (contract rule 9): small touch targets and small text. Report-only, never fails a run. */
    audit(kind) {
      const phone = kind !== 'host';
      const minText = phone ? 14 : 18;
      const small = new Map();
      const tiny = new Map();
      const add = (m, key, extra) => {
        const e = m.get(key) || { sel: key, n: 0, ...extra };
        e.n++;
        m.set(key, e);
      };
      if (phone) {
        for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [data-act]')) {
          if (!visible(el)) continue;
          if (el.tagName === 'INPUT' && el.type === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (r.width < 44 || r.height < 44) add(small, desc(el), { size: Math.round(r.width) + 'x' + Math.round(r.height) });
        }
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const t = n.nodeValue.trim();
        if (!t) continue;
        const el = n.parentElement;
        if (!el || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName) || !visible(el)) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < minText) add(tiny, desc(el), { px: Math.round(fs * 10) / 10, sample: t.slice(0, 30) });
      }
      const top = (m) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12);
      return { minText, smallTargets: top(small), smallTargetCount: [...small.values()].reduce((s, x) => s + x.n, 0), smallText: top(tiny), smallTextCount: [...tiny.values()].reduce((s, x) => s + x.n, 0) };
    },
  });
}

// ───────────────────────────── contexts / pages ─────────────────────────────
/** New isolated browser context (own localStorage = own player/host identity) + page with the harness attached. */
export async function newPage(browser, url, { viewport = 'phone', theme = 'dark', reducedMotion = false, scale = 1, label = 'page', sink } = {}) {
  const vp = resolveViewport(viewport);
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: Number(scale) || 1,
    isMobile: !!vp.isMobile,
    hasTouch: !!vp.hasTouch,
    colorScheme: theme === 'light' ? 'light' : 'dark',
    reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    locale: 'en-US',
    timezoneId: 'Europe/Amsterdam',
    serviceWorkers: 'block',
  });
  await context.addInitScript(harnessInit, { theme: theme === 'light' ? 'light' : 'dark' });
  const page = await context.newPage();
  page.glLabel = label;
  page.glUrl = String(url).replace(/\/+$/, '');
  page.glViewport = vp;
  page.glTheme = theme;
  page.glLog = collectConsole(page, { label, sink });
  return page;
}

async function waitPageGL(page, what, timeout) {
  try {
    await page.waitForFunction(() => !!(window.GL && window.__glh), null, { timeout });
  } catch {
    page.glLog.push({ type: 'harness', page: page.glLabel, t: Date.now() - T0, text: `${what}: window.GL not available after ${timeout} ms (scripts failed to load?)` });
  }
}

/** Opens a host page on /host (a brand-new room is created), waits until the room code is known. Returns the Playwright Page. */
export async function openHost(browser, url, { viewport = 'host', theme = 'dark', reducedMotion = false, scale = 1, label = 'host', sink, timeout = 15000 } = {}) {
  const page = await newPage(browser, url, { viewport, theme, reducedMotion, scale, label, sink });
  await page.goto(page.glUrl + '/host', { waitUntil: 'domcontentloaded' });
  await waitPageGL(page, 'host', timeout);
  try {
    await page.waitForFunction(() => {
      const s = window.__glh && window.__glh.hostState();
      return !!(s && s.code && (s.src === 'dom' || s.phase));
    }, null, { timeout });
  } catch {
    page.glLog.push({ type: 'harness', page: page.glLabel, t: Date.now() - T0, text: 'host: no room code / state after ' + timeout + ' ms' });
  }
  return page;
}

/** Room code shown on the host (GL.hostApp.H.code, then the top bar). */
export async function getRoomCode(host) {
  const s = await host.evaluate(() => window.__glh && window.__glh.hostState());
  if (s && s.code) return s.code;
  throw new Error('could not read the room code from the host page');
}

/**
 * Opens a phone on /join/CODE, fills the join form (#code, #name, [data-act="join"]), then picks `role` in the lobby via
 * [data-act="role"][data-role=ROLE]. Returns the Page (page.glRole / glName / glCode are set). Never requires GL.player.
 */
export async function joinPhone(browser, url, code, { name = 'Player', role, viewport = 'phone', theme = 'dark', reducedMotion = false, scale = 1, label, sink, timeout = 15000 } = {}) {
  const page = await newPage(browser, url, { viewport, theme, reducedMotion, scale, label: label || `phone:${role || '?'}:${name}`, sink });
  page.glRole = role ? String(role).toUpperCase() : null;
  page.glName = name;
  page.glCode = code;
  await page.goto(`${page.glUrl}/join/${code}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#code', { timeout });
  await page.fill('#code', code);
  await page.fill('#name', name);
  await page.click('[data-act="join"]');
  await page.waitForSelector('[data-act="role"]', { timeout });
  if (role) await pickRole(page, page.glRole, timeout);
  return page;
}

/** Click the lobby role button and confirm it took (via GL.player when present; otherwise trust the click). */
export async function pickRole(page, role, timeout = 8000) {
  const sel = `[data-act="role"][data-role="${role}"]`;
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.click(sel, { timeout });
    try {
      await page.waitForFunction((r) => {
        const s = window.__glh && window.__glh.phoneState();
        return !s || !s.joined || (s.role === r);
      }, role, { timeout: 3000 });
      return true;
    } catch {
      /* retry the click once */
    }
  }
  page.glLog.push({ type: 'harness', page: page.glLabel, t: Date.now() - T0, text: `role ${role} was clicked but the phone still reports another role` });
  return false;
}

// ───────────────────────────── raw WebSocket fallbacks ─────────────────────────────
async function wsSession(baseUrl, msgs, waitMs = 300) {
  const { default: WebSocket } = await import('ws'); // gridlock-live/node_modules
  const ws = new WebSocket(baseUrl.replace(/^http/, 'ws') + '/ws');
  await new Promise((res, rej) => (ws.once('open', res), ws.once('error', rej)));
  for (const m of msgs) {
    ws.send(JSON.stringify(m));
    await sleep(40);
  }
  await sleep(waitMs);
  ws.close();
}

/** Send a raw protocol message as the host (GL.hostApp.send, else a second host socket via host:resume). */
export async function hostSend(host, msg) {
  const ok = await host.evaluate((m) => {
    const a = window.GL && window.GL.hostApp;
    if (a && typeof a.send === 'function') return (a.send(m), true);
    return false;
  }, msg);
  if (ok) return true;
  const stored = await host.evaluate(() => {
    try {
      return localStorage.getItem('gl.host');
    } catch {
      return null;
    }
  });
  if (!stored) throw new Error('hostSend: GL.hostApp missing and no stored host session');
  const s = JSON.parse(stored);
  await wsSession(host.glUrl, [{ t: 'host:resume', code: s.code, hostToken: s.token }, msg]);
  return true;
}

/** Send a raw protocol message as this phone's player (GL.player.send, else a second socket that re-joins with the stored token). */
export async function playerSend(page, msg) {
  const ok = await page.evaluate((m) => {
    const p = window.GL && window.GL.player;
    if (p && typeof p.send === 'function') return (p.send(m), true);
    return false;
  }, msg);
  if (ok) return true;
  const token = await page.evaluate((c) => {
    try {
      return localStorage.getItem('gl.token.' + c);
    } catch {
      return null;
    }
  }, page.glCode);
  if (!token) throw new Error('playerSend: GL.player missing and no stored token');
  await wsSession(page.glUrl, [{ t: 'join', code: page.glCode, name: page.glName, token }, msg]);
  return true;
}

// ───────────────────────────── host driving ─────────────────────────────
/** {phase, level, slot, active, ...} of the host (GL.hostApp.H.pub, falling back to the top-bar DOM). */
export async function readPhase(host) {
  return host.evaluate(() => window.__glh.hostState());
}
const stateText = (s) => (s ? `${s.src}: L${s.level} ${s.phase}${s.slot != null && s.phase === 'LIVE' ? ' slot ' + s.slot : ''}` : 'unknown');

/** Resolve when the host shows PHASE (optionally level / live slot). Throws (with the current state) on timeout. */
export async function waitPhase(host, PHASE, { level = null, slot = null, timeout = 15000 } = {}) {
  const phase = String(PHASE).toUpperCase();
  try {
    await host.waitForFunction(
      (a) => {
        const s = window.__glh.hostState();
        return s.phase === a.phase && (a.level == null || s.level === a.level) && (a.slot == null || s.slot === a.slot);
      },
      { phase, level, slot },
      { timeout, polling: 50 },
    );
  } catch {
    throw new Error(`waitPhase(${phase}${level ? ' L' + level : ''}${slot != null ? ' slot ' + slot : ''}) timed out after ${timeout} ms; host is at ${stateText(await readPhase(host).catch(() => null))}`);
  }
  return readPhase(host);
}

/** Click a host control with a plain DOM click (no scrolling, so screenshots are not disturbed). true if the element existed. */
async function hostClick(host, selector, { real = false } = {}) {
  const loc = host.locator(selector).first();
  if (!(await loc.count())) return false;
  if (real) {
    await loc.click({ timeout: 4000 });
    return true;
  }
  await loc.evaluate((el) => el.click());
  return true;
}

/**
 * Press the host's [data-act="next"] and wait until the host state (level / phase / live slot) changes.
 * Falls back to the protocol message {t:'h:next'} if the button cannot be found. Returns the new state.
 */
export async function advance(host, { timeout = 12000, real = false } = {}) {
  const before = await readPhase(host);
  const key = `${before.level}|${before.phase}|${before.slot}`;
  if (!(await hostClick(host, '[data-act="next"]', { real }))) {
    host.glLog.push({ type: 'harness', page: host.glLabel, t: Date.now() - T0, text: 'advance: [data-act="next"] not found, used h:next' });
    await hostSend(host, { t: 'h:next' });
  }
  try {
    await host.waitForFunction((k) => {
      const s = window.__glh.hostState();
      return `${s.level}|${s.phase}|${s.slot}` !== k;
    }, key, { timeout, polling: 50 });
  } catch {
    throw new Error(`advance(): the host did not leave ${stateText(before)} within ${timeout} ms`);
  }
  return readPhase(host);
}

/**
 * Answer the host's in-page dialog (#gl-modal: "Jump to Level 3?", "Back to lobby?", the Announce text box ...).
 * `text` types into the dialog's text field first (Announce / host key / join address). Returns false when no dialog showed up
 * (an older server used native confirm()/prompt(), which the console collector auto-accepts).
 */
export async function confirmHostDialog(host, { text = null, timeout = 3000, real = false } = {}) {
  try {
    await host.waitForSelector('#gl-modal-ok', { state: 'visible', timeout });
  } catch {
    return false;
  }
  if (text != null) await host.fill('#gl-modal-in', String(text));
  return hostClick(host, '#gl-modal-ok', { real });
}

/** Jump to level n ([data-act="level"][data-level=n] + the "Jump to Level n?" dialog). Starts the game first when in the lobby. */
export async function jumpToLevel(host, n, { timeout = 12000, real = false } = {}) {
  n = Number(n);
  let s = await readPhase(host);
  if (s.phase === 'LOBBY') s = await advance(host, { timeout });
  if (!(await hostClick(host, `[data-act="level"][data-level="${n}"]`, { real }))) {
    host.glLog.push({ type: 'harness', page: host.glLabel, t: Date.now() - T0, text: `jumpToLevel: level button ${n} not found, used h:level` });
    await hostSend(host, { t: 'h:level', level: n });
  } else {
    await confirmHostDialog(host, { real });
  }
  return waitPhase(host, 'BRIEF', { level: n, timeout });
}

/**
 * Make timing deterministic: auto-advance OFF and long timers (plan 600 s, bazaar 300 s, cable 300 s, live slot 60 s).
 * Verified against pub.settings when GL.hostApp is available.
 */
export async function freezeTimers(host, { liveSlotSec = 60 } = {}) {
  const msgs = [
    { t: 'h:setting', key: 'auto', value: false },
    { t: 'h:setting', key: 'planSec', value: 600 },
    { t: 'h:setting', key: 'intradaySec', value: 300 },
    { t: 'h:setting', key: 'gopacsSec', value: 300 },
    { t: 'h:setting', key: 'liveSlotSec', value: liveSlotSec },
  ];
  for (const m of msgs) await hostSend(host, m);
  try {
    await host.waitForFunction((ls) => {
      const s = window.__glh.hostState().settings;
      return !s || (s.auto === false && s.planSec === 600 && s.liveSlotSec === ls);
    }, liveSlotSec, { timeout: 5000, polling: 50 });
  } catch {
    host.glLog.push({ type: 'harness', page: host.glLabel, t: Date.now() - T0, text: 'freezeTimers: pub.settings did not reflect the new timers' });
  }
}

/** LIVE slots last 4 s when the grid is balanced: push the deadline out by +120 s (h:time) so nothing races the screenshots. */
export async function extendLive(host, sec = 120) {
  await hostSend(host, { t: 'h:time', sec });
}

/** Wait until the phone's own state (GL.player.S) shows the phase/level/slot. Returns true/false, or null when GL.player is missing. */
export async function waitPhone(page, { phase, level = null, slot = null, timeout = 8000 } = {}) {
  const has = await page.evaluate(() => !!(window.__glh && window.__glh.phoneState())).catch(() => false);
  if (!has) {
    await sleep(500);
    return null;
  }
  try {
    await page.waitForFunction((a) => {
      const s = window.__glh.phoneState();
      return !!s && s.phase === a.phase && (a.level == null || s.level === a.level) && (a.slot == null || s.slot === a.slot);
    }, { phase, level, slot }, { timeout, polling: 50 });
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────────── screenshots ─────────────────────────────
/** Wait for fonts/images and for finite animations to end (bounded by animCap ms), after a base delay of `ms`. */
export async function settle(page, { ms = 800, animCap = 5000 } = {}) {
  await sleep(ms);
  try {
    await page.evaluate((cap) => window.__glh.settle(cap), animCap);
  } catch {
    /* page navigated / closed: nothing to wait for */
  }
}

/** PNG of the page. freeze:true makes Playwright fast-forward finite animations and cancel infinite ones (pixel-stable). */
export async function shot(page, file, { fullPage = false, freeze = false, timeout = 30000 } = {}) {
  if (!/\.png$/i.test(file)) file += '.png';
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  await page.screenshot({ path: file, fullPage, animations: freeze ? 'disabled' : 'allow', caret: 'hide', timeout });
  return file;
}

/** Cheap per-shot facts: theme actually applied, blank root, view-error cards, horizontal overflow, DOM size, current state. */
export async function pageMeta(page, kind) {
  return page.evaluate((k) => window.__glh.meta(k), kind).catch((e) => ({ error: String(e && e.message) }));
}
/** Report-only a11y spot checks: touch targets < 44 px (phones) and text < 14 px (phones) / < 18 px (host). */
export async function auditPage(page, kind) {
  return page.evaluate((k) => window.__glh.audit(k), kind).catch((e) => ({ error: String(e && e.message) }));
}

export const fmtSec = (ms) => (ms / 1000).toFixed(1) + 's';
