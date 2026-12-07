import express from 'express';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import QRCode from 'qrcode';
// @ts-ignore - JS engine module inside gridlock-live
import { Game, CPU_DIFFICULTIES } from './gridlock-live/server/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.join(__dirname, 'gridlock-live', 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST_KEY = process.env.HOST_KEY || '';
const APP_URL =
  process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
    ? process.env.APP_URL
    : '';
const PUBLIC_URL = (process.env.PUBLIC_URL || APP_URL || '').trim().replace(/\/+$/, '');
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 60;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;
const ROOM_TTL_MS = (Number(process.env.ROOM_TTL_HOURS) || 8) * 3600 * 1000;

interface SocketContext {
  room: string;
  kind: 'host' | 'player';
  id?: string;
}

type TrackedWebSocket = WebSocket & {
  isAlive?: boolean;
  bucket?: number;
  lastRefill?: number;
  ctx?: SocketContext | null;
};

interface RoomEntry {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  game: any;
  sockets: Set<TrackedWebSocket>;
  sent: number;
}

const rooms = new Map<string, RoomEntry>();
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

function newCode(): string | null {
  for (let i = 0; i < 200; i++) {
    let c = '';
    for (let k = 0; k < 4; k++) {
      c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    }
    if (!rooms.has(c)) return c;
  }
  return null;
}

function safeEq(a: unknown, b: unknown): boolean {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function lanUrls(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return out;
}

function sendJson(ws: WebSocket, obj: unknown) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
  }
}

function bindHost(ws: TrackedWebSocket, code: string, hostToken: string) {
  const room = rooms.get(code);
  if (!room) return;
  ws.ctx = { room: code, kind: 'host' };
  room.sockets.add(ws);
  sendJson(ws, { t: 'host:ok', code, hostToken });
  room.game.touch();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hostAction(ws: TrackedWebSocket, g: any, m: Record<string, any>) {
  switch (m.t) {
    case 'h:next':
      if (g.phase === 'LOBBY') {
        if (!g.start()) {
          sendJson(ws, { t: 'err', msg: 'Wait for at least one player to join' });
        }
      } else {
        g.advance();
      }
      break;
    case 'h:pause':
      g.pause(!!m.v);
      break;
    case 'h:time':
      g.addTime(Math.max(-60, Math.min(120, Number(m.sec) || 0)));
      break;
    case 'h:setting': {
      const lim: Record<string, [number, number]> = {
        planSec: [20, 600],
        intradaySec: [15, 300],
        gopacsSec: [15, 300],
        liveSlotSec: [6, 60],
        maxPlayers: [0, MAX_PLAYERS],
        cpuHousehold: [0, 10],
        cpuProducer: [0, 10],
        cpuGuardian: [0, 3],
      };
      const key = String(m.key);
      if (key === 'auto') {
        g.settings.auto = !!m.value;
      } else if (key === 'disableL1Guardian') {
        g.settings.disableL1Guardian = !!m.value;
      } else if (key === 'cpuDifficulty') {
        const v = String(m.value || '').toLowerCase();
        if (CPU_DIFFICULTIES.includes(v)) g.settings.cpuDifficulty = v;
      } else if (Object.hasOwn(lim, key)) {
        const [min, max] = lim[key];
        const raw = Number(m.value);
        const val = Number.isFinite(raw) ? Math.round(raw) : min;
        g.settings[key] = Math.max(min, Math.min(max, val));
      }
      g.touch();
      break;
    }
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
        if (p) p.pending = true;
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

function playerAction(
  ws: TrackedWebSocket,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  g: any,
  id: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  m: Record<string, any>
) {
  const p = g.players.get(id);
  if (!p) {
    return sendJson(ws, {
      t: 'err',
      fatal: true,
      msg: 'You were removed from the room',
      gone: true,
    });
  }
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
    return sendJson(ws, { t: 'err', msg: 'Roles can only be changed in the lobby (or Level 1 for Guardian)' });
  }
  const a = g.L ? g.L.actors.get(id) : null;
  if (!a || p.pending) {
    return sendJson(ws, { t: 'err', msg: 'You will join at the next level' });
  }
  const target = a.co ? g.L.guardian : a;
  let err: string | null = null;
  switch (m.t) {
    case 'sched':
      err = g.setSched(a, { ev: [m.ev0, m.ev1], laundry: m.laundry, bat: m.bat, hems: m.hems });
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
      err = g.assist(a);
      break;
    case 'reserve':
      err = g.reserve(target);
      break;
    default:
      return;
  }
  if (err) sendJson(ws, { t: 'err', msg: err });
  g.touch();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function handleWsMessage(ws: TrackedWebSocket, m: Record<string, any>) {
  if (m.t === 'host:create') {
    if (HOST_KEY && !safeEq(m.key || '', HOST_KEY)) {
      return sendJson(ws, { t: 'err', fatal: true, msg: 'Wrong host key' });
    }
    if (rooms.size >= MAX_ROOMS) {
      return sendJson(ws, {
        t: 'err',
        fatal: true,
        msg: 'Server is full - try again later',
      });
    }
    const code = newCode();
    if (!code) {
      return sendJson(ws, { t: 'err', fatal: true, msg: 'Could not allocate room' });
    }
    const hostToken = crypto.randomBytes(16).toString('hex');
    rooms.set(code, {
      game: new Game(code, hostToken),
      sockets: new Set(),
      sent: -1,
    });
    return bindHost(ws, code, hostToken);
  }

  if (m.t === 'host:resume') {
    const r = rooms.get(String(m.code || '').toUpperCase());
    if (!r || !safeEq(m.hostToken || '', r.game.hostToken)) {
      return sendJson(ws, {
        t: 'err',
        fatal: true,
        msg: 'Room not found (server restarted?)',
        gone: true,
      });
    }
    return bindHost(ws, r.game.code, r.game.hostToken);
  }

  if (m.t === 'join') {
    const code = String(m.code || '').toUpperCase().slice(0, 4);
    const r = rooms.get(code);
    if (!r) {
      return sendJson(ws, {
        t: 'err',
        fatal: true,
        msg: `No room "${code}". Check the code on the big screen.`,
        gone: true,
      });
    }
    const g = r.game;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let p: any = null;
    if (m.token) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p = [...g.players.values()].find((x: any) => safeEq(x.token, m.token));
    }
    if (!p) {
      const maxP = Number.isFinite(Number(g.settings.maxPlayers)) ? Number(g.settings.maxPlayers) : MAX_PLAYERS;
      const playerCap = Math.min(MAX_PLAYERS, Math.max(0, maxP));
      if (g.players.size >= playerCap) {
        return sendJson(ws, { t: 'err', fatal: true, msg: 'This room is full' });
      }
      p = g.addPlayer(m.name, m.role);
    }
    p.connected = true;
    ws.ctx = { room: code, kind: 'player', id: p.id };
    r.sockets.add(ws);
    sendJson(ws, { t: 'welcome', id: p.id, token: p.token, code });
    g.touch();
    return;
  }

  if (m.t === 'ping') {
    return sendJson(ws, { t: 'pong', now: Date.now() });
  }

  const c = ws.ctx;
  if (!c) return;
  const r = rooms.get(c.room);
  if (!r) return;
  const g = r.game;

  if (c.kind === 'host') return hostAction(ws, g, m);
  if (c.id) return playerAction(ws, g, c.id, m);
}

function broadcastRoom(r: RoomEntry) {
  const g = r.game;
  const now = Date.now();
  const pub = g.publicView(now);
  const slim = { ...pub };
  delete slim.plans;
  for (const ws of r.sockets) {
    if (!ws.ctx) continue;
    if (ws.ctx.kind === 'host') {
      sendJson(ws, { t: 'state', pub, host: true, code: g.code });
    } else if (ws.ctx.id) {
      sendJson(ws, { t: 'state', pub: slim, me: g.privateView(ws.ctx.id) });
    }
  }
  r.sent = g.version;
}

function setNoStore(res: express.Response) {
  res.setHeader(
    'Cache-Control',
    'no-store, no-cache, must-revalidate, proxy-revalidate'
  );
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
}

function isPhoneRequest(req: express.Request): boolean {
  if (req.query.room || req.query.slot || req.query.phone === '1') {
    return true;
  }
  const ua = String(req.headers['user-agent'] || '');
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

async function startServer() {
  const app = express();
  app.set('etag', false);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.get('/healthz', (_req, res) => {
    setNoStore(res);
    res.json({ ok: true, rooms: rooms.size, uptime: Math.round(process.uptime()) });
  });

  app.get('/api/info', (_req, res) => {
    setNoStore(res);
    res.json({
      publicUrl: PUBLIC_URL,
      lan: lanUrls(),
      needsKey: !!HOST_KEY,
      port: PORT,
    });
  });

  app.get('/api/qr', async (req, res) => {
    const text = (typeof req.query.text === 'string' ? req.query.text : '').trim();
    if (!/^https?:\/\/[\w.:\-\/?=&%#@~+,;\[\]]{4,300}$/.test(text)) {
      res.status(400).send('bad text');
      return;
    }
    try {
      const svg = await QRCode.toString(text, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0b1020', light: '#ffffff' },
      });
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(svg);
    } catch {
      res.status(500).send('qr error');
    }
  });

  // Serve GridLock Live multiplayer routes
  app.get('/', (req, res) => {
    setNoStore(res);
    const entry = isPhoneRequest(req) ? 'index.html' : 'demo.html';
    res.sendFile(path.join(PUBLIC_DIR, entry), { etag: false, lastModified: false });
  });

  app.get(['/join', '/join/:code'], (_req, res) => {
    setNoStore(res);
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'), { etag: false, lastModified: false });
  });

  app.get(['/host', '/host.html'], (_req, res) => {
    setNoStore(res);
    res.sendFile(path.join(PUBLIC_DIR, 'host.html'), { etag: false, lastModified: false });
  });

  app.get(['/demo', '/demo.html'], (_req, res) => {
    setNoStore(res);
    res.sendFile(path.join(PUBLIC_DIR, 'demo.html'), { etag: false, lastModified: false });
  });

  app.use(
    express.static(PUBLIC_DIR, {
      etag: false,
      lastModified: false,
      maxAge: 0,
      setHeaders: (res) => {
        setNoStore(res);
      },
    })
  );

  // Fallback for Vite build / legacy simulator if requested at /classic
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.join(__dirname, 'dist');
    app.use('/classic', express.static(distPath));
    app.get('/classic*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      base: '/classic/',
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use('/classic', vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });

  wss.on('connection', (ws: TrackedWebSocket) => {
    ws.isAlive = true;
    ws.bucket = 40;
    ws.lastRefill = Date.now();
    ws.ctx = null;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      const now = Date.now();
      ws.bucket = Math.min(
        40,
        (ws.bucket ?? 40) + ((now - (ws.lastRefill ?? now)) / 1000) * 30
      );
      ws.lastRefill = now;
      ws.bucket -= 1;
      if (ws.bucket < 0) return;

      let m: Record<string, unknown>;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!m || typeof m.t !== 'string') return;
      try {
        handleWsMessage(ws, m);
      } catch (err) {
        console.error('ws handler error', m.t, err);
        sendJson(ws, { t: 'err', msg: 'Server error - please try again' });
      }
    });

    ws.on('close', () => {
      const c = ws.ctx;
      if (!c) return;
      const r = rooms.get(c.room);
      if (!r) return;
      r.sockets.delete(ws);
      if (c.kind === 'player' && c.id) {
        const p = r.game.players.get(c.id);
        const stillThere = [...r.sockets].some(
          (s) => s.ctx && s.ctx.kind === 'player' && s.ctx.id === c.id
        );
        if (p && !stillThere) {
          p.connected = false;
          r.game.touch();
        }
      }
    });
  });

  setInterval(() => {
    const now = Date.now();
    for (const [code, r] of rooms) {
      try {
        r.game.tick(now);
      } catch (e) {
        console.error('tick error', code, e);
      }
      if (r.sent !== r.game.version) {
        broadcastRoom(r);
      }
      if (r.sockets.size === 0 && now - r.game.touched > ROOM_TTL_MS) {
        rooms.delete(code);
      }
    }
  }, 150);

  setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as TrackedWebSocket;
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }
  }, 20000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  GridLock Live is running on http://0.0.0.0:${PORT}`);
    console.log(`  Player Join : http://localhost:${PORT}/`);
    console.log(`  Host Screen : http://localhost:${PORT}/host`);
    console.log(`  Split View  : http://localhost:${PORT}/demo`);
    for (const u of lanUrls()) {
      console.log(`  Players (LAN): ${u}`);
    }
    if (PUBLIC_URL) console.log(`  PUBLIC_URL   : ${PUBLIC_URL}`);
  });
  for (const sig of ['SIGINT', 'SIGTERM'] as const) {
    process.on(sig, () => process.exit(0));
  }
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
