// GridLock Live - HTTP + WebSocket server.
// One Node process, no build step. Rooms live in memory (see docs/HOSTING_GUIDE.md).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Game, ORDER } from './engine.js';
import { MIN_PLAYERS } from './rules.js';
import { BUNDLES, ENGINE } from './bundles.js';
import { lanUrls } from './lan.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || '';
const APP_URL = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.trim() : '';
const asUrl = (x) => String(x || '').trim().replace(/\/+$/, '');
let PUBLIC_URL = asUrl(process.env.PUBLIC_URL || APP_URL);
process.on('message', (m) => { // start-public.mjs opened another tunnel
  const url = asUrl(m && m.publicUrl);
  if (!url || url === PUBLIC_URL) return;
  PUBLIC_URL = url;
  for (const { game } of rooms.values()) game.newAddress();
});
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 60;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;
const ROOM_TTL_MS = (Number(process.env.ROOM_TTL_HOURS) || 8) * 3600 * 1000;
const MAX_GUESTS = 40; // pages in one room that only look, and as many that ask to control it

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const bundleCache = new Map();

function getBundle(pathname) {
  const files = BUNDLES[pathname];
  if (!files) return null;
  let maxMtime = 0;
  for (const rel of files) {
    const st = fs.statSync(path.join(PUBLIC, rel));
    if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
  }
  const cached = bundleCache.get(pathname);
  if (cached && cached.maxMtime === maxMtime) return cached;
  const isCss = pathname.endsWith('.css');
  const sep = isCss ? '\n' : '\n;\n';
  const raw = Buffer.from(files.map((rel) => fs.readFileSync(path.join(PUBLIC, rel), 'utf8')).join(sep), 'utf8');
  const gz = zlib.gzipSync(raw, { level: 6 });
  const entry = {
    maxMtime,
    raw,
    gz,
    etag: `W/"${Math.trunc(maxMtime)}-${raw.length}"`,
    mime: isCss ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
  };
  bundleCache.set(pathname, entry);
  return entry;
}

/**
 * controls = the screens of the game master in this room: secret key -> is it open? (A phone that sleeps is still open, a closed page is not.)
 * @type {Map<string, {game: Game, sockets: Set<any>, controls: Map<string, boolean>}>}
 */
export const rooms = new Map(); // also for the video tool, which plays along in the same process
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I / L / O to avoid confusion on a projector

function newCode() {
  for (let i = 0; i < 200; i++) {
    let c = '';
    for (let k = 0; k < 4; k++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}

const safeEq = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ───────────────────────── HTTP ─────────────────────────
function sendFile(req, res, file, isAssetImg, headers) {
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain', ...headers });
      return res.end('Not found');
    }
    const ext = path.extname(file);
    const canGz = ['.html', '.js', '.css', '.svg', '.json'].includes(ext) && /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
    const out = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': isAssetImg ? 'public, max-age=86400' : 'no-store, no-cache, must-revalidate',
      ...(isAssetImg ? {} : { Pragma: 'no-cache', Expires: '0' }),
      Vary: 'Accept-Encoding',
      ...headers,
    };
    if (canGz) out['Content-Encoding'] = 'gzip';
    res.writeHead(200, out);
    res.end(canGz ? zlib.gzipSync(buf, { level: 6 }) : buf);
  });
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...headers });
      return res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: Math.round(process.uptime()) }));
    }
    if (url.pathname === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
      return res.end(JSON.stringify({ publicUrl: PUBLIC_URL, lan: lanUrls(PORT), needsKey: !!HOST_KEY, port: PORT }));
    }
    if (url.pathname === '/api/qr') {
      const text = (url.searchParams.get('text') || '').trim().replace(/\s+/g, '');
      if (!/^https?:\/\/[\w.:\-\/?=&%#@~+,;\[\]]{4,300}$/.test(text)) {
        res.writeHead(400, headers);
        return res.end('bad text');
      }
      const svg = await QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b1020', light: '#ffffff' } });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600', ...headers });
      return res.end(svg);
    }
    if (Object.hasOwn(BUNDLES, url.pathname)) {
      const b = getBundle(url.pathname);
      if (req.headers['if-none-match'] === b.etag) {
        res.writeHead(304, { ETag: b.etag, 'Cache-Control': 'public, max-age=60', ...headers });
        return res.end();
      }
      const useGz = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
      const out = { 'Content-Type': b.mime, 'Cache-Control': 'public, max-age=60', ETag: b.etag, Vary: 'Accept-Encoding', ...headers };
      if (useGz) out['Content-Encoding'] = 'gzip';
      res.writeHead(200, out);
      return res.end(useGz ? b.gz : b.raw);
    }
    const rule = /^\/engine\/([a-z0-9]+\.js)$/.exec(url.pathname);
    if (rule && ENGINE.includes(rule[1])) return sendFile(req, res, path.join(__dirname, rule[1]), false, headers);
    let rel = url.pathname;
    if (rel === '/' || /^\/join\/?/.test(rel)) rel = '/index.html';
    if (rel === '/host' || /^\/screen(\/|$)/.test(rel)) rel = '/host.html'; // /screen/CODE is the same screen, only to look at
    if (/^\/control(\/|$)/.test(rel)) rel = '/control.html';
    if (rel === '/demo') rel = '/demo.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) {
      res.writeHead(403, headers);
      return res.end('forbidden');
    }
    sendFile(req, res, file, rel.startsWith('/assets/'), headers);
  } catch {
    res.writeHead(500);
    res.end('error');
  }
});

// ───────────────────────── WebSocket ─────────────────────────
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

const send = (ws, obj) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
};

let lines = 0;
wss.on('connection', (ws, req) => {
  ws.no = ++lines; // a page that opens a new line has a higher number there
  ws.isAlive = true;
  ws.bucket = 40;
  ws.lastRefill = Date.now();
  ws.ctx = null; // { room, kind, id }, see "who may do what"
  Object.assign(ws, { version: null, sent: 0, got: 0, has: null, did: 0, told: 0 }); // see "the state goes to the pages"
  // REQUIRED: ws emits 'error' (e.g. RangeError 1009 "Max payload size exceeded" for a frame > maxPayload, or a malformed frame)
  // and an unhandled 'error' event throws and kills the whole process, i.e. every room, from one hostile phone.
  // ws closes that one socket by itself afterwards (1009 / 1002), so swallowing the event is all that is needed.
  ws.on('error', () => {});
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', (raw) => {
    ws.isAlive = true; // active JSON heartbeats / gameplay keep proxied sockets alive even if control pongs are stripped
    const text = raw.toString();
    if (/^\d{1,9}$/.test(text)) { // "I have state number ..."
      ws.got = Math.max(ws.got, Math.min(ws.sent, Number(text)));
      return;
    }
    const now = Date.now();
    ws.bucket = Math.min(40, ws.bucket + ((now - ws.lastRefill) / 1000) * 30);
    ws.lastRefill = now;
    if (--ws.bucket < 0) return; // flood protection
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m.t !== 'string') return;
    try {
      handle(ws, m);
    } catch (e) {
      console.error('handler error', m.t, e);
      send(ws, { t: 'err', msg: 'Server error - please try again' });
    }
  });
  ws.on('close', (code) => leave(ws, code === 1001)); // 1001 = the page was closed. When a phone falls asleep the line just stops
});

// ───────────── who may do what: ws.ctx.kind ─────────────
//   host     the big screen: everything
//   control  the screen of the game master, on another device or in another window: the same, except letting other devices in
//   guest    a device that asks to be the screen of the game master. It shows a number, and can do nothing until somebody types that number on
//            the big screen. So a student who opens /control has nothing but a number.
//   watch    a big screen that is only there to look at (/screen/CODE)
//   player   a phone, with a seat (id)

/** This socket sits down in a room: it gets the state at the next tick. */
function enter(ws, r, ctx) {
  ws.ctx = ctx;
  ws.version = null;
  ws.first = ws.sent + 1; // the number of the first state that it gets here
  r.sockets.add(ws);
}

/** This socket is not in its room any more: closed, or it goes to another room. bye = somebody closed the page. */
function leave(ws, bye = false) {
  const c = ws.ctx;
  const r = c && rooms.get(c.room);
  ws.ctx = null;
  if (!r) return;
  r.sockets.delete(ws);
  if (c.kind === 'control' && bye && r.controls.has(c.key) && ![...r.sockets].some((s) => s.ctx.key === c.key)) r.controls.set(c.key, false);
  if (c.kind === 'control' || c.kind === 'host') r.game.touch(); // the other screens of the game master show who is there
  if (c.kind !== 'player') return;
  const g = r.game;
  const p = g.players.get(c.id);
  if (!p) return;
  if (ws.got >= ws.first) p.seen = true; // a phone really showed this seat
  if ([...r.sockets].some((s) => s.ctx && s.ctx.kind === 'player' && s.ctx.id === c.id)) return;
  p.connected = false;
  if (!p.seen && (p.pending || g.phase === 'LOBBY')) g.kick(p.id); // the answer to "Join" never arrived, so nobody knows that this seat exists
  g.touch();
}

function handle(ws, m) {
  // ── host session ──
  if (m.t === 'host:create') {
    if (HOST_KEY && !safeEq(m.key || '', HOST_KEY)) return send(ws, { t: 'err', fatal: true, msg: 'Wrong host key' });
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', fatal: true, msg: 'Server is full - try again later' });
    const code = newCode();
    const hostToken = crypto.randomBytes(16).toString('hex');
    const game = new Game(code, hostToken);
    game.settings.robots = m.robots === true; // the page for one person (/demo): nobody else is coming
    rooms.set(code, { game, sockets: new Set(), controls: new Map() });
    return bindHost(ws, rooms.get(code));
  }
  if (m.t === 'host:resume') {
    const r = findRoom(m.code, (x) => safeEq(m.hostToken || '', x.game.hostToken));
    if (!r) return send(ws, { t: 'err', fatal: true, msg: 'Room not found (server restarted?)', gone: true });
    if (m.as === 'control') return bindControl(ws, r); // the screen of the game master in the browser of the big screen: it has the key already
    return bindHost(ws, r);
  }
  // ── the screen of the game master, and screens that only look ──
  if (['control:ask', 'control:resume', 'watch'].includes(m.t)) {
    const code = String(m.code || '').toUpperCase().slice(0, 4);
    const keyOf = (x) => [...x.controls.keys()].find((k) => safeEq(k, m.key || ''));
    const r = m.t === 'control:resume' ? findRoom(code, keyOf) || rooms.get(code) : rooms.get(code);
    if (!r) return send(ws, { t: 'err', fatal: true, msg: `No room "${code}". Check the code on the big screen.`, gone: true });
    if (m.t === 'control:resume') return keyOf(r) ? bindControl(ws, r, keyOf(r)) : send(ws, { t: 'err', fatal: true, msg: 'This device does not control the game any more', gone: true });
    leave(ws);
    const kind = m.t === 'watch' ? 'watch' : 'guest';
    const same = [...r.sockets].filter((s) => s.ctx.kind === kind);
    if (same.length >= MAX_GUESTS) { // the oldest one goes: so somebody who opens a lot of pages can not keep the game master out
      send(same[0], { t: 'err', fatal: true, msg: 'Too many screens in this room' });
      leave(same[0]);
    }
    let number;
    do number = String(crypto.randomInt(1000, 10000)); while (same.some((s) => s.ctx && s.ctx.number === number));
    enter(ws, r, { room: code, kind, number });
    return greet(ws, r);
  }
  // ── player session ──
  if (m.t === 'join') {
    const code = String(m.code || '').toUpperCase().slice(0, 4);
    const r = rooms.get(code);
    if (!r) return send(ws, { t: 'err', fatal: true, msg: `No room "${code}". Check the code on the big screen.`, gone: true });
    const page = typeof m.page === 'string' && m.page.length > 9 ? m.page.slice(0, 40) : null; // which page asks: only that page knows it
    if (page && [...wss.clients].some((x) => x.page === page && x.no > ws.no)) return; // it has a newer line. This "Join" stood still on the old one
    const g = r.game;
    if (ws.ctx && (ws.ctx.kind !== 'player' || ws.ctx.room !== code)) leave(ws);
    const seats = [...g.players.values()];
    let p = ws.ctx ? g.players.get(ws.ctx.id) || null : null;
    if (!p && m.token) p = seats.find((x) => safeEq(x.token, m.token));
    if (!p && page) p = seats.find((x) => x.page === page); // it asked before, but the answer (with the token) never arrived
    if (!p) p = seats.find((x) => !x.connected && !x.seen && x.asked === m.name); // the same, and then somebody loaded the page again
    if (!p) p = g.lostSeat(m.name); // the address is a new one, so this phone does not know its seat any more
    if (!p) {
      const maxP = Number.isFinite(Number(g.settings.maxPlayers)) ? Number(g.settings.maxPlayers) : MAX_PLAYERS;
      const playerCap = Math.min(MAX_PLAYERS, Math.max(0, maxP));
      if (g.players.size >= playerCap) return send(ws, { t: 'err', fatal: true, msg: 'This room is full' });
      p = g.addPlayer(m.name, m.role);
      p.asked = m.name;
    }
    p.connected = true;
    if (p.lost) {
      p.lost = false;
      if (!g.noSeat) g.showCode(false); // everybody is back
    }
    p.page = ws.page = page;
    enter(ws, r, { room: code, kind: 'player', id: p.id });
    if (page) for (const old of [...r.sockets]) if (old !== ws && old.page === page) leave(old); // what the old line of this page still says is too late
    send(ws, { t: 'welcome', id: p.id, token: p.token, code });
    g.touch();
    return;
  }
  const c = ws.ctx;
  if (m.t === 'ping') return send(ws, { t: 'pong', now: Date.now(), seat: !!c });
  if (Number.isSafeInteger(m.k)) ws.did = m.k;
  if (!c) return;
  const r = rooms.get(c.room);
  if (!r) return;
  const g = r.game;

  if (c.kind === 'host' || c.kind === 'control') return hostAction(ws, r, m);
  return c.kind === 'player' ? playerAction(ws, g, c.id, m) : undefined;
}

/** The room with this code, for somebody with its key. Did another class come in while this screen was asleep? Then the code is a new one: look for the key. */
function findRoom(code, hasKey) {
  const r = rooms.get(String(code || '').toUpperCase());
  return r && hasKey(r) ? r : [...rooms.values()].find(hasKey);
}

/** What a screen has to know about its room. */
function greet(ws, { game: { code, hostToken } }) {
  const { kind, key, number } = ws.ctx;
  send(ws, { host: { t: 'host:ok', code, hostToken }, control: { t: 'control:ok', code, key }, guest: { t: 'control:number', code, number }, watch: { t: 'watch:ok', code } }[kind]);
}

function bindHost(ws, r) {
  leave(ws);
  enter(ws, r, { room: r.game.code, kind: 'host' });
  greet(ws, r);
  r.game.touch();
}

/** This socket becomes a screen of the game master. The key brings it back after a reload, or when the phone wakes up. */
function bindControl(ws, r, key = crypto.randomBytes(16).toString('hex')) {
  leave(ws);
  r.controls.set(key, true);
  enter(ws, r, { room: r.game.code, kind: 'control', key });
  greet(ws, r);
  r.game.touch();
}

/** The big screen takes the game back from all other devices, or one device stops by itself. */
function unbindControl(ws, r) {
  for (const s of [...r.sockets].filter((x) => x.ctx.kind === 'control' && (ws.ctx.kind === 'host' || x === ws))) {
    r.controls.delete(s.ctx.key);
    send(s, { t: 'err', fatal: true, msg: 'This device does not control the game any more', gone: true });
    if (s !== ws) leave(s);
  }
  if (ws.ctx.kind === 'host') r.controls.clear();
  else leave(ws);
  r.game.touch();
}

/**
 * Another class comes in: an empty table and a new code, for the same screens and with the same settings. The phones of the class before go out, and with
 * the old code nobody can come back.
 */
function newClass(r) {
  const { code: old, hostToken, settings } = r.game;
  const code = newCode();
  r.game = new Game(code, hostToken);
  r.game.settings = settings;
  rooms.delete(old);
  rooms.set(code, r);
  for (const ws of [...r.sockets]) {
    if (ws.ctx.kind === 'player') {
      dismiss(r, ws, { title: 'The game is over', msg: 'Thank you for playing! The next game has a new code. It is on the big screen.', over: true });
      continue;
    }
    ws.ctx.room = code;
    ws.version = null;
    greet(ws, r);
  }
}

function hostAction(ws, r, m) {
  const g = r.game;
  switch (m.t) {
    case 'h:next':
    case 'h:skip': // after a level: not the next page, but the next level
      if (m.seen !== undefined && m.seen !== g.stepKey) break; // a double click, or the step had just ended by itself: the press was for the step before
      if (g.phase === 'LOBBY') {
        if (!g.start()) send(ws, { t: 'err', msg: `${g.missing} more ${g.missing === 1 ? 'player' : 'players'} needed. Or fill the empty chairs with robots` });
      } else if (m.t === 'h:skip') g.advance();
      else g.press();
      break;
    case 'h:page':
      g.turn(m.by === undefined ? m.page : g.pageNo + m.by); // "back" sends a step: three quick clicks are three pages, also on a slow line
      break;
    case 'h:who':
      g.openResults(m.id);
      break;
    case 'h:connect': {
      const number = String(m.number).replace(/\D/g, '');
      const guest = ws.ctx.kind === 'host' && [...r.sockets].find((s) => s.ctx.kind === 'guest' && s.ctx.number === number);
      if (guest) bindControl(guest, r);
      else send(ws, { t: 'err', msg: 'No device shows that number. Look at it again' });
      break;
    }
    case 'h:disconnect':
      unbindControl(ws, r);
      break;
    case 'h:qr':
      g.showCode(!!m.v);
      break;
    case 'h:pause':
      g.pause(!!m.v);
      break;
    case 'h:time':
      g.addTime(Math.max(-60, Math.min(120, Number(m.sec) || 0)));
      break;
    case 'h:setting': {
      const lim = { pace: [0.5, 2], maxPlayers: [MIN_PLAYERS, MAX_PLAYERS], cpuHousehold: [0, 10], cpuProducer: [0, 10], cpuGuardian: [0, 3] };
      if (['auto', 'allHomes', 'cards', 'robots'].includes(m.key)) g.settings[m.key] = !!m.value;
      else if (m.key === 'levels') {
        const list = ORDER.filter((l) => Array.isArray(m.value) && m.value.includes(l));
        if (list.length) g.settings.levels = list;
      }
      else if (Object.hasOwn(lim, m.key)) {
        const [lo, hi] = lim[m.key];
        const raw = m.by === undefined ? Number(m.value) : g.settings[m.key] + Number(m.by); // + and − send a step, so a slow line does not lose one
        const val = Number.isFinite(raw) ? (m.key === 'pace' ? Math.round(raw * 100) / 100 : Math.round(raw)) : lo;
        g.settings[m.key] = Math.max(lo, Math.min(hi, val));
      }
      g.touch();
      break;
    }
    case 'h:level':
      if (g.phase !== 'LOBBY') g.jumpToLevel(m.level);
      break;
    case 'h:finish': // the bell rings: the podium, now
      if (g.phase !== 'FINAL' && !g.finish()) send(ws, { t: 'err', msg: 'First finish one level: then there is something to show' });
      break;
    case 'h:restart':
      g.restartLevel();
      break;
    case 'h:replayRoles':
      g.replayWithRoles(m.level);
      break;
    case 'h:reset':
      g.reset();
      break;
    case 'h:class':
      if (m.code === g.code) newClass(r); // the second screen may ask at the same moment: one new code is enough
      break;
    case 'h:kick':
      g.kick(String(m.id));
      break;
    case 'h:role':
      g.nextRole(String(m.id)); // outside the lobby it takes effect at the next level
      break;
    case 'h:note':
      g.log('📣', 'Host', String(m.text || '').slice(0, 140), 'info', { kind: 'host' });
      g.touch();
      break;
    default:
      break;
  }
}

function playerAction(ws, g, id, m) {
  const p = g.players.get(id);
  if (!p) return dismiss(rooms.get(g.code), ws);
  if (m.t === 'role') {
    g.setRole(id, String(m.role)); // during a level the player keeps the seat; the new role starts at the next level
    return;
  }
  const a = g.actorOf(id);
  if (!a || p.pending) return send(ws, { t: 'err', msg: 'You will join at the next level' });
  const err = g.play(a, m);
  if (err) send(ws, { t: 'err', msg: err });
  g.touch();
}

/** This player has no seat any more: the phone says why, and goes back to the join form. */
function dismiss(r, ws, why = { msg: 'The host removed you from the room' }) {
  send(ws, { t: 'err', fatal: true, gone: true, ...why });
  r.sockets.delete(ws);
  ws.ctx = null;
}

// ───────────────────────── the state goes to the pages ─────────────────────────
// A page shows the whole state, but a message holds only the parts that changed since the message before. After every message the page says which one
// it has (GL.connect in common.js), and at most ON_THE_WAY messages are on their way to it. So a phone with a slow line, for example one of 30 phones
// on a single Wi-Fi point, skips a few states. Without that it gets a queue of old ones, and falls further and further behind.
// A client that never answers gets the whole state, every time.
// A page also numbers what it says itself (`k`), and the state tells which of that it has (`did`). So the page knows when its own tap has arrived. That
// answer never waits: somebody is looking at it.
const ON_THE_WAY = 2;
const waits = (ws) => ws.did === ws.told && ws.got > 0 && ws.sent - ws.got >= ON_THE_WAY;

/** The parts of a view, each as text. */
const inParts = (view) => new Map(Object.entries(view).filter(([, x]) => x !== undefined).map(([name, x]) => [name, JSON.stringify(x)]));

function sendState(ws, views) {
  if (ws.readyState !== 1) return;
  const { has } = ws;
  // a part that is gone (another level, another phase) can not be sent: then everything again
  const all = !ws.got || !has || Object.keys(views).some((v) => !has[v] || [...has[v].keys()].some((name) => !views[v].has(name)));
  const text = (v) => [...views[v]].filter(([name, x]) => all || has[v].get(name) !== x).map(([name, x]) => `"${name}":${x}`).join();
  ws.has = views;
  ws.told = ws.did;
  ws.send(`{"t":"state","n":${++ws.sent},"did":${ws.did},"all":${all},${Object.keys(views).map((v) => `"${v}":{${text(v)}}`).join()}}`);
}

/** Is there a screen of the game master? Then the big screen needs no buttons. 'asleep' = there is one, but it says nothing now: a phone in a pocket. */
const remote = (r) => ([...r.sockets].some((s) => s.ctx.kind === 'control') ? 'on' : [...r.controls.values()].some(Boolean) ? 'asleep' : null);

function broadcast(r, to) {
  const g = r.game;
  const now = Date.now();
  const { ticker, results, ...whole } = g.publicView(now);
  const pub = inParts({ ...whole, ticker, results });
  const kinds = (kind) => [...r.sockets].filter((s) => s.ctx.kind === kind).length;
  const big = () => ({ pub: new Map(pub).set('remote', JSON.stringify(remote(r))) });
  // the phones: no plans of other people, only the news that comes up on a phone, and only their own result
  const slim = new Map(pub).set('ticker', JSON.stringify(ticker.filter((t) => t.kind === 'host')));
  slim.delete('plans');
  for (const ws of to) {
    if (!ws.ctx) continue;
    const { kind, id } = ws.ctx;
    if (kind === 'host') sendState(ws, big());
    else if (kind === 'control') sendState(ws, { pub, me: inParts({ ...g.deskView(), screens: kinds('host') }) });
    else if (kind === 'watch') sendState(ws, { pub });
    else if (kind === 'guest') continue; // it only waits for somebody who types its number
    else if (g.players.has(id)) {
      const own = results ? new Map(slim).set('results', JSON.stringify({ [id]: results[id] })) : slim;
      sendState(ws, { pub: own, me: inParts(g.privateView(id, now)) });
    } else dismiss(r, ws);
  }
}

// ───────────────────────── loops ─────────────────────────

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    try {
      r.game.tick(now);
    } catch (e) {
      console.error('tick error', code, e);
    }
    const to = [...r.sockets].filter((ws) => ws.version !== r.game.version && !waits(ws));
    for (const ws of to) ws.version = r.game.version; // also when it goes wrong: then skip this version instead of trying again every 150 ms
    try {
      if (to.length) broadcast(r, to);
    } catch (e) {
      console.error('broadcast error', code, e); // a view bug in ONE room must not take the whole process (every room) down
    }
    if (r.sockets.size === 0 && now - r.game.touched > ROOM_TTL_MS) rooms.delete(code);
  }
}, 150);

// keep NAT/proxy connections alive and drop dead phones
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {}
  }
}, 20000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  GridLock Live is running on port ${PORT}`);
  console.log(`  Host screen : http://localhost:${PORT}/host     (and for the game master: /control)`);
  for (const u of lanUrls(PORT)) console.log(`  Players (LAN): ${u}`);
  if (PUBLIC_URL) console.log(`  PUBLIC_URL   : ${PUBLIC_URL}`);
  if (HOST_KEY) console.log('  Host key protection: ON');
  console.log('');
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
