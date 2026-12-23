// A real server process and real WebSocket clients, for the tests that go over the wire (wire.test.js, traffic.test.js and simulate.js).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import WebSocket from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits until something is true, and says what it was waiting for when that never happens. */
export async function until(fn, what, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const x = fn();
    if (x) return x;
    await sleep(15);
  }
  throw new Error(`waited ${ms / 1000} seconds for: ${what}`);
}

export const freePort = () => new Promise((done, fail) => {
  const s = net.createServer().on('error', fail).listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => done(port));
  });
});

/** Starts the server on a free port, so several tests can run at the same time. */
export async function startServer(env = {}, file = 'server/server.js') {
  const port = await freePort();
  const child = spawn(process.execPath, [file], { cwd: ROOT, env: { ...process.env, PORT: String(port), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  const server = { child, port, errors: '', out: '' };
  child.stderr.on('data', (d) => (server.errors += d));
  child.stdout.on('data', (d) => (server.out += d));
  await until(() => {
    if (child.exitCode !== null) throw new Error(`the server stopped: ${server.errors.slice(0, 500)}`);
    return server.out.includes('is running');
  }, 'the server to start');
  server.get = async (url, options) => fetch(`http://127.0.0.1:${server.port}${url}`, options);
  server.alive = async () => child.exitCode === null && (await (await server.get('/healthz')).json()).ok === true;
  server.stop = () => child.kill();
  server.client = (name) => new Client(server.port, name);
  server.page = (name) => new Page(server.port, name);
  return server;
}

/** A phone, the big screen, or the screen of the game master. It never says which state it has, so it gets the whole state every time. */
export class Client {
  constructor(port, name = '') {
    Object.assign(this, { port, name, pub: null, me: null, errors: [], raw: [], closed: null, id: null, token: null, code: null, hostToken: null, onState: null });
  }

  open() {
    return new Promise((done, fail) => {
      this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`);
      this.ws.on('open', () => done(this));
      this.ws.on('error', fail);
      this.ws.on('close', (code) => (this.closed = code));
      this.ws.on('message', (data) => {
        const text = data.toString();
        this.raw.push(text);
        if (this.raw.length > 60) this.raw.shift();
        this.take(JSON.parse(text));
      });
    });
  }

  take(m) {
    if (m.t === 'welcome') Object.assign(this, { id: m.id, token: m.token });
    else if (m.t === 'host:ok') Object.assign(this, { code: m.code, hostToken: m.hostToken });
    else if (m.t === 'control:number') this.number = m.number;
    else if (m.t === 'control:ok') Object.assign(this, { key: m.key, code: m.code });
    else if (m.t === 'watch:ok') this.code = m.code;
    else if (m.t === 'err') this.errors.push(m);
    else if (m.t === 'state') {
      this.pub = m.pub;
      this.me = m.me;
      if (this.onState) this.onState(m.pub, m.me);
    }
  }

  send(m) {
    this.ws.send(typeof m === 'string' || Buffer.isBuffer(m) ? m : JSON.stringify(m));
  }

  /** Take a seat in a room. */
  async join(code, role, token) {
    if (!this.ws) await this.open();
    this.send({ t: 'join', code, name: this.name, role, token });
    await until(() => this.id && this.me, `${this.name} to join`);
    return this;
  }
}

/** The same, but with the connection of the real pages (GL.connect in public/js/common.js): it answers every state, and gets only what changed. */
export class Page extends Client {
  open() {
    const page = this;
    this.bytes = 0;
    class Line extends WebSocket {
      constructor(url) {
        super(url);
        page.ws = this;
        this.on('message', (data) => (page.bytes += data.length));
      }
    }
    const document = { hidden: false, body: null, addEventListener() {} };
    const window = { addEventListener() {} };
    const location = { search: '', protocol: 'http:', host: `127.0.0.1:${this.port}` };
    const world = { window, document, location, navigator: {}, URLSearchParams, WebSocket: Line, console, setTimeout, clearTimeout, setInterval, clearInterval };
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/js/common.js'), 'utf8'), vm.createContext(world));
    return new Promise((done) => {
      this.api = window.GL.connect({ onOpen: () => done(this), onMessage: (m) => this.take(JSON.parse(JSON.stringify(m))) });
    });
  }

  close() { this.api.close(); }
}

/** A new room: the host screen, already connected. */
export async function openRoom(server, kind = 'client') {
  const host = await server[kind]('host').open();
  host.send({ t: 'host:create' });
  await until(() => host.code && host.pub, 'a new room');
  return host;
}
