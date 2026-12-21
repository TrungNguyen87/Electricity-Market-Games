// GridLock Live - HTTP + WebSocket server.
// One Node process, no build step. Rooms live in memory (see docs/HOSTING_GUIDE.md).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Game, LEVEL2_RULE_KEYS } from './engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || '';
const APP_URL = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL.trim() : '';
const PUBLIC_URL = (process.env.PUBLIC_URL || APP_URL || '').trim().replace(/\/+$/, '');
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 60;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;
const ROOM_TTL_MS = (Number(process.env.ROOM_TTL_HOURS) || 8) * 3600 * 1000;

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

const BUNDLES = {
  '/bundle/host.css': ['css/style.css', 'css/art.css', 'css/host-board.css', 'css/host-floor.css', 'css/reveal.css'],
  '/bundle/host.js': ['js/common.js', 'js/content.js', 'js/morph.js', 'js/sfx.js', 'js/fx.js', 'js/art.js', 'js/hems.js', 'js/host/board.js', 'js/host/floor.js', 'js/host/reveal.js', 'js/host/sim.js', 'js/host.js'],
  '/bundle/player.css': ['css/style.css', 'css/art.css', 'css/phone-common.css', 'css/house.css', 'css/yard.css', 'css/desk.css', 'css/bazaar.css', 'css/tutorial.css'],
  '/bundle/player.js': ['js/common.js', 'js/content.js', 'js/morph.js', 'js/sfx.js', 'js/fx.js', 'js/art.js', 'js/hems.js', 'js/views/common.js', 'js/views/household.js', 'js/views/producer.js', 'js/views/guardian.js', 'js/views/bazaar.js', 'js/views/tutorial.js', 'js/player.js'],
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

/** @type {Map<string, {game: Game, sockets: Set<any>, sent: number}>} */
const rooms = new Map();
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

function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(`http://${i.address}:${PORT}`);
  return out;
}

// ───────────────────────── HTTP ─────────────────────────
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const headers = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json', ...headers });
      return res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: Math.round(process.uptime()) }));
    }
    if (url.pathname === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
      return res.end(JSON.stringify({ publicUrl: PUBLIC_URL, lan: lanUrls(), needsKey: !!HOST_KEY, port: PORT }));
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
    let rel = url.pathname;
    if (rel === '/' || /^\/join\/?/.test(rel)) rel = '/index.html';
    if (rel === '/host') rel = '/host.html';
    if (rel === '/demo') rel = '/demo.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) {
      res.writeHead(403, headers);
      return res.end('forbidden');
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain', ...headers });
        return res.end('Not found');
      }
      const ext = path.extname(file);
      const isAssetImg = rel.startsWith('/assets/');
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

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.bucket = 40;
  ws.lastRefill = Date.now();
  ws.ctx = null; // { room, kind: 'host' | 'player', id }
  // REQUIRED: ws emits 'error' (e.g. RangeError 1009 "Max payload size exceeded" for a frame > maxPayload, or a malformed frame)
  // and an unhandled 'error' event throws and kills the whole process, i.e. every room, from one hostile phone.
  // ws closes that one socket by itself afterwards (1009 / 1002), so swallowing the event is all that is needed.
  ws.on('error', () => {});
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', (raw) => {
    ws.isAlive = true; // active JSON heartbeats / gameplay keep proxied sockets alive even if control pongs are stripped
    const now = Date.now();
    ws.bucket = Math.min(40, ws.bucket + ((now - ws.lastRefill) / 1000) * 30);
    ws.lastRefill = now;
    if (--ws.bucket < 0) return; // flood protection
    let m;
    try {
      m = JSON.parse(raw.toString());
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
  ws.on('close', () => {
    const c = ws.ctx;
    if (!c) return;
    const r = rooms.get(c.room);
    if (!r) return;
    r.sockets.delete(ws);
    if (c.kind === 'player') {
      const p = r.game.players.get(c.id);
      const stillThere = [...r.sockets].some((s) => s.ctx && s.ctx.kind === 'player' && s.ctx.id === c.id);
      if (p && !stillThere) {
        p.connected = false;
        r.game.touch();
      }
    }
  });
});

function handle(ws, m) {
  // ── host session ──
  if (m.t === 'host:create') {
    if (HOST_KEY && !safeEq(m.key || '', HOST_KEY)) return send(ws, { t: 'err', fatal: true, msg: 'Wrong host key' });
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', fatal: true, msg: 'Server is full - try again later' });
    const code = newCode();
    const hostToken = crypto.randomBytes(16).toString('hex');
    rooms.set(code, { game: new Game(code, hostToken), sockets: new Set(), sent: -1 });
    return bindHost(ws, code, hostToken);
  }
  if (m.t === 'host:resume') {
    const r = rooms.get(String(m.code || '').toUpperCase());
    if (!r || !safeEq(m.hostToken || '', r.game.hostToken)) return send(ws, { t: 'err', fatal: true, msg: 'Room not found (server restarted?)', gone: true });
    return bindHost(ws, r.game.code, r.game.hostToken);
  }
  // ── player session ──
  if (m.t === 'join') {
    const code = String(m.code || '').toUpperCase().slice(0, 4);
    const r = rooms.get(code);
    if (!r) return send(ws, { t: 'err', fatal: true, msg: `No room "${code}". Check the code on the big screen.`, gone: true });
    const g = r.game;
    let p = null;
    if (m.token) p = [...g.players.values()].find((x) => safeEq(x.token, m.token));
    if (!p) {
      const maxP = Number.isFinite(Number(g.settings.maxPlayers)) ? Number(g.settings.maxPlayers) : MAX_PLAYERS;
      const playerCap = Math.min(MAX_PLAYERS, Math.max(0, maxP));
      if (g.players.size >= playerCap) return send(ws, { t: 'err', fatal: true, msg: 'This room is full' });
      p = g.addPlayer(m.name, m.role);
    }
    p.connected = true;
    ws.ctx = { room: code, kind: 'player', id: p.id };
    r.sockets.add(ws);
    send(ws, { t: 'welcome', id: p.id, token: p.token, code });
    g.touch();
    return;
  }
  if (m.t === 'ping') return send(ws, { t: 'pong', now: Date.now() });

  const c = ws.ctx;
  if (!c) return;
  const r = rooms.get(c.room);
  if (!r) return;
  const g = r.game;

  if (c.kind === 'host') return hostAction(ws, g, m);
  return playerAction(ws, g, c.id, m);
}

function bindHost(ws, code, hostToken) {
  const r = rooms.get(code);
  ws.ctx = { room: code, kind: 'host' };
  r.sockets.add(ws);
  send(ws, { t: 'host:ok', code, hostToken });
  r.game.touch();
}

function hostAction(ws, g, m) {
  switch (m.t) {
    case 'h:next':
      if (g.phase === 'LOBBY') {
        if (!g.start()) send(ws, { t: 'err', msg: 'Wait for at least one player to join' });
      } else if (!g.advance()) send(ws, { t: 'err', msg: 'Wait for the dispatch wave to settle before skipping' });
      break;
    case 'h:pause':
      g.pause(!!m.v);
      break;
    case 'h:time':
      g.addTime(Math.max(-60, Math.min(120, Number(m.sec) || 0)));
      break;
    case 'h:setting': {
      const lim = {
        planSec: [20, 600],
        intradaySec: [15, 300],
        gopacsSec: [15, 300],
        liveSlotSec: [6, 60],
        maxPlayers: [0, MAX_PLAYERS],
        cpuHousehold: [0, 10],
        cpuProducer: [0, 10],
        cpuGuardian: [0, 3],
      };
      if (LEVEL2_RULE_KEYS.includes(m.key)) {
        if (g.phase !== 'LOBBY' && !(g.level === 2 && g.phase === 'BRIEF')) {
          send(ws, { t: 'err', msg: 'Level 2 rules can only be changed in the lobby or Level 2 briefing' });
          break;
        }
        g.settings[m.key] = !!m.value;
        g.settings.l2Round = 0;
      } else if (m.key === 'auto') g.settings.auto = !!m.value;
      else if (m.key === 'disableL1Guardian') g.settings.disableL1Guardian = !!m.value;
      else if (Object.hasOwn(lim, m.key)) {
        const raw = Number(m.value);
        const val = Number.isFinite(raw) ? Math.round(raw) : lim[m.key][0];
        g.settings[m.key] = Math.max(lim[m.key][0], Math.min(lim[m.key][1], val));
      }
      g.touch();
      break;
    }
    case 'h:l2round':
      if ((g.phase !== 'LOBBY' && !(g.level === 2 && g.phase === 'BRIEF')) || !g.setLevel2Round(Number(m.round))) send(ws, { t: 'err', msg: 'Choose a valid round in the lobby or Level 2 briefing' });
      break;
    case 'h:l2escalate':
      if (!g.escalateLevel2()) send(ws, { t: 'err', msg: 'Escalation is only available after Round 1 or 2' });
      break;
    case 'h:level':
      if (g.phase !== 'LOBBY') g.jumpToLevel(Number(m.level));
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
    case 'h:kick':
      g.kick(String(m.id));
      break;
    case 'h:role':
      if (g.setRole(String(m.id), String(m.role)) && g.phase !== 'LOBBY') {
        const p = g.players.get(String(m.id));
        if (p) p.pending = true; // takes effect next level
      }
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
  if (!p) return send(ws, { t: 'err', fatal: true, msg: 'You were removed from the room', gone: true });
  if (m.t === 'role') {
    const role = String(m.role);
    if (g.phase === 'LOBBY') {
      g.setRole(id, role);
      return;
    }
    if (g.level === 1 && (g.phase === 'BRIEF' || g.phase === 'PLAN') && p.role === 'GUARDIAN' && (role === 'HOUSEHOLD' || role === 'PRODUCER')) {
      g.switchRoleInLevel1(id, role);
      return;
    }
    return send(ws, { t: 'err', msg: 'Roles can only be changed in the lobby (or Level 1 for Guardian)' });
  }
  const a = g.L ? g.L.actors.get(id) : null;
  if (!a || p.pending) return send(ws, { t: 'err', msg: 'You will join at the next level' });
  const target = a.co ? g.L.guardian : a; // co-guardians act through the lead guardian
  let err = null;
  switch (m.t) {
    case 'sched':
      err = g.setSched(a, { ev: [m.ev0, m.ev1], laundry: m.laundry, bat: m.bat, hems: m.hems }); // bat/hems optional (old clients)
      break;
    case 'fuse:reset':
      err = g.resetFuse(a);
      break;
    case 'gas':
      err = g.setGas(a, m.slot, m.n);
      break;
    case 'autofit':
      err = g.autoFit(a);
      break;
    case 'predict':
      err = g.predict(target, m.slot);
      break;
    case 'lock':
      err = g.setLock(a, m.v !== false);
      break;
    case 'list':
      err = g.list(a, m.slot, m.price);
      break;
    case 'cancel':
      err = g.cancelListing(a, String(m.id));
      break;
    case 'buy':
      err = g.buy(a, String(m.id));
      break;
    case 'prebuy':
      err = g.prebuy(target, m.slot);
      break;
    case 'bounty':
      err = g.setBounty(target, m.v);
      break;
    case 'gop':
      err = g.gop(a, m.slot);
      break;
    case 'assist':
      err = g.level === 2 ? g.queueLiveAction(a, 'assist', m.intent) : g.assist(a, m.intent);
      break;
    case 'live:shift':
      err = g.queueLiveAction(a, 'shift', m.intent);
      break;
    case 'live:evening':
      err = g.queueLiveAction(a, 'evening');
      break;
    case 'reserve':
      err = g.level === 2 ? g.queueLiveAction(a, 'reserve') : g.reserve(target);
      break;
    default:
      return;
  }
  if (err) send(ws, { t: 'err', msg: err });
  g.touch();
}

// ───────────────────────── loops ─────────────────────────
function broadcast(r) {
  const g = r.game;
  const now = Date.now();
  const pub = g.publicView(now);
  const slim = { ...pub };
  delete slim.plans;
  for (const ws of r.sockets) {
    if (!ws.ctx) continue;
    if (ws.ctx.kind === 'host') send(ws, { t: 'state', pub, host: true, code: g.code });
    else send(ws, { t: 'state', pub: slim, me: g.privateView(ws.ctx.id) });
  }
  r.sent = g.version;
}

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms) {
    try {
      r.game.tick(now);
    } catch (e) {
      console.error('tick error', code, e);
    }
    if (r.sent !== r.game.version) {
      try {
        broadcast(r);
      } catch (e) {
        // a view bug in ONE room must not take the whole process (every room) down; skip this version instead of retrying every 150 ms
        console.error('broadcast error', code, e);
        r.sent = r.game.version;
      }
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
  console.log(`  Host screen : http://localhost:${PORT}/host`);
  for (const u of lanUrls()) console.log(`  Players (LAN): ${u}`);
  if (PUBLIC_URL) console.log(`  PUBLIC_URL   : ${PUBLIC_URL}`);
  if (HOST_KEY) console.log('  Host key protection: ON');
  console.log('');
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
