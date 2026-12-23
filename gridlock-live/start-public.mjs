// One-command launcher: starts a Cloudflare tunnel (Named or Quick Tunnel, with tunnl.gg fallback),
// reads its public URL, starts the game server with PUBLIC_URL set, and verifies live reachability.
// Does the tunnel break off during the lesson? Then the game goes on, because the rooms live in its memory, and this program opens a new tunnel.
import { spawn, execSync } from 'node:child_process';
import dns from 'node:dns';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const isWin = process.platform === 'win32';
const exe = isWin ? 'cloudflared.exe' : 'cloudflared';
const local = resolve(here, '..', 'bin', exe);
let cfCmd = existsSync(local) ? local : null;
if (!cfCmd) {
  try { execSync(`${isWin ? 'where' : 'which'} cloudflared`, { stdio: 'ignore' }); cfCmd = 'cloudflared'; } catch {}
}

let hasSsh = false;
try { execSync(`${isWin ? 'where' : 'which'} ssh`, { stdio: 'ignore' }); hasSsh = true; } catch {}

const port = process.env.PORT || '3000';
const prefer = (process.env.TUNNEL || '').toLowerCase(); // 'tunnl' | 'cf' | ''
const targetOrigin = `http://127.0.0.1:${port}`; // IPv4 explicit (server.js binds 0.0.0.0; avoids Windows ::1 502)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let activeTunnel = null;
let server = null;
let shuttingDown = false;

const killProc = (p) => {
  if (!p) return;
  try {
    if (isWin && p.pid) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill();
  } catch {}
};

const ended = (child) => new Promise((r) => {
  child.once('exit', (code) => r(code ?? 'null'));
  child.on('error', () => r('it did not start'));
});

const stop = (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  killProc(server);
  killProc(activeTunnel);
  process.exit(code);
};
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function tryTunnel({ label, cmd, args, urlRe, readyRe, timeoutMs }) {
  return new Promise((resolveAttempt) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const gone = ended(child);
    activeTunnel = child;
    let buf = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killProc(child);
      resolveAttempt({ ok: false, reason: `${label} timed out after ${Math.round(timeoutMs / 1000)}s`, output: buf });
    }, timeoutMs);

    const onData = (chunk) => {
      if (settled) return;
      buf += chunk.toString();
      const m = urlRe.exec(buf);
      if (m && (!readyRe || readyRe.test(buf))) {
        settled = true;
        clearTimeout(timer);
        resolveAttempt({ ok: true, url: m[0], child, gone });
      }
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveAttempt({ ok: false, reason: `${label} failed to start: ${err.message}`, output: buf });
    });
    child.on('exit', (code) => {
      if (settled) return; // a tunnel that worked and then broke off: see keepOpen()
      settled = true;
      clearTimeout(timer);
      const is429 = /429|Tunnelstore request failed/i.test(buf);
      const reason = is429
        ? 'Cloudflare rate-limited (HTTP 429)'
        : `${label} exited (code ${code ?? 'null'}) before providing a URL`;
      resolveAttempt({ ok: false, reason, output: buf });
    });
  });
}

function startProbeServer(listenPort) {
  return new Promise((resolveServer, rejectServer) => {
    const probe = http.createServer((req, res) => {
      res.writeHead(200, { 'Connection': 'close', 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, probe: true }));
    });
    probe.on('error', rejectServer);
    probe.listen(Number(listenPort), '127.0.0.1', () => {
      resolveServer({
        close: () => new Promise((done) => {
          probe.closeAllConnections?.();
          probe.close(() => done());
        }),
      });
    });
  });
}

async function waitCloudflareAuthoritativeDns(hostname, { timeoutMs = 15000, intervalMs = 2000 } = {}) {
  const resolver = new dns.promises.Resolver();
  try {
    const nsIps = await dns.promises.resolve4('kevin.ns.cloudflare.com');
    if (nsIps && nsIps.length) resolver.setServers([nsIps[0], '1.1.1.1']);
    else resolver.setServers(['1.1.1.1', '8.8.8.8']);
  } catch {
    resolver.setServers(['1.1.1.1', '8.8.8.8']);
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !shuttingDown) {
    try {
      const ips = await resolver.resolve4(hostname);
      if (ips && ips.length) return true;
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}

async function waitReachable(url, { initialDelayMs, attempts, intervalMs }) {
  if (initialDelayMs > 0) await sleep(initialDelayMs);
  for (let i = 0; i < attempts; i++) {
    if (shuttingDown) return false;
    try {
      const res = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) return true;
    } catch {}
    if (i < attempts - 1) await sleep(intervalMs);
  }
  return false;
}

/** Before the game runs, a small server answers in its place, to see if the address works. */
const answering = async () => (server ? { close: async () => {} } : startProbeServer(port));

/** A tunnel that works: { url, child, gone }, or null when none of them does. */
async function acquireTunnel() {
  const cfToken = (process.env.CLOUDFLARE_TUNNEL_TOKEN || '').trim();
  const cfNamedUrl = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (cfToken && cfNamedUrl && cfCmd && prefer !== 'tunnl') {
    console.log(`  Starting named Cloudflare tunnel for ${cfNamedUrl}...`);
    const child = spawn(cfCmd, ['tunnel', '--no-autoupdate', 'run', '--token', cfToken], { stdio: ['ignore', 'pipe', 'pipe'] });
    const gone = ended(child);
    activeTunnel = child;
    const probe = await answering();
    try {
      const ok = await waitReachable(cfNamedUrl, { initialDelayMs: 3000, attempts: 8, intervalMs: 2000 });
      if (ok) return { ok: true, url: cfNamedUrl, child, gone };
      console.warn(`  ! Named Cloudflare URL ${cfNamedUrl} did not answer /healthz — falling back.`);
    } finally {
      await probe.close();
    }
    if (activeTunnel === child) activeTunnel = null;
    killProc(child);
  }

  const cfDelays = prefer === 'tunnl' ? [] : [0, 1500];
  let lastErr = null;
  const probe = await answering();

  try {
    if (cfDelays.length && cfCmd) {
      for (let i = 0; i < cfDelays.length; i++) {
        if (cfDelays[i] > 0) {
          console.log(`  Retrying Cloudflare tunnel in ${cfDelays[i] / 1000}s (attempt ${i + 1}/${cfDelays.length})...`);
          await sleep(cfDelays[i]);
        }
        const proto = (process.env.CF_PROTOCOL || (i === 0 ? '' : 'http2')).trim();
        const cfArgs = ['tunnel', '--no-autoupdate'];
        if (proto) cfArgs.push('--protocol', proto);
        cfArgs.push('--url', targetOrigin);
        const res = await tryTunnel({
          label: 'Cloudflare tunnel',
          cmd: cfCmd,
          args: cfArgs,
          urlRe: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/,
          readyRe: /Registered tunnel connection/i,
          timeoutMs: 20000,
        });
        if (!res.ok) {
          lastErr = res;
          console.warn(`  ! ${res.reason}`);
          continue;
        }
        const cfHost = new URL(res.url).hostname;
        console.log(`  Verifying Cloudflare DNS for ${cfHost}...`);
        const dnsOk = await waitCloudflareAuthoritativeDns(cfHost, { timeoutMs: 15000, intervalMs: 2000 });
        if (!dnsOk) {
          console.warn(`  ! Cloudflare DNS for ${cfHost} returned NXDOMAIN after 15s (upstream trycloudflare.com delay) — switching to fallback tunnel.`);
          if (activeTunnel === res.child) activeTunnel = null;
          killProc(res.child);
          lastErr = { reason: `Cloudflare DNS NXDOMAIN for ${cfHost}`, output: '' };
          break;
        }
        const ok = await waitReachable(res.url, { initialDelayMs: 1000, attempts: 5, intervalMs: 2000 });
        if (ok) return res;
        console.warn(`  ! Cloudflare URL ${res.url} did not answer /healthz — switching to fallback tunnel.`);
        if (activeTunnel === res.child) activeTunnel = null;
        killProc(res.child);
        lastErr = { reason: `Cloudflare URL ${res.url} unreachable`, output: '' };
        break;
      }
    } else if (!cfCmd && prefer !== 'tunnl') {
      console.warn(`  ! cloudflared not found (expected ${local})`);
    }

    if (hasSsh && prefer !== 'cf') {
      console.log('  Using tunnl.gg SSH tunnel...');
      const res = await tryTunnel({
        label: 'tunnl.gg tunnel',
        cmd: 'ssh',
        args: [
          '-T',
          '-o', 'StrictHostKeyChecking=no',
          '-o', 'BatchMode=yes',
          '-o', 'ExitOnForwardFailure=yes',
          '-o', 'ConnectTimeout=8',
          '-o', 'ServerAliveInterval=30',
          '-o', 'ServerAliveCountMax=4',
          '-R', `80:127.0.0.1:${port}`,
          'proxy.tunnl.gg',
        ],
        urlRe: /https:\/\/[a-z0-9.-]+\.tunnl\.gg/,
        timeoutMs: 15000,
      });
      if (res.ok) {
        const ok = await waitReachable(res.url, { initialDelayMs: 800, attempts: 5, intervalMs: 1200 });
        if (ok) return res;
        console.warn(`  ! tunnl.gg URL ${res.url} did not answer /healthz.`);
        if (activeTunnel === res.child) activeTunnel = null;
        killProc(res.child);
        lastErr = { reason: `tunnl.gg URL ${res.url} unreachable`, output: '' };
      } else {
        lastErr = res;
        console.warn(`  ! ${res.reason}`);
      }
    }
  } finally {
    await probe.close();
  }

  console.error('\n  Could not open a public tunnel.');
  if (lastErr && lastErr.output) {
    const tail = lastErr.output.trim().split(/\r?\n/).slice(-5).join('\n  ');
    if (tail) console.error('  Last tunnel output:\n  ' + tail);
  }
  return null;
}

/**
 * As long as the game runs: when the tunnel breaks off, open a new one. The big screen on this computer does not need it, so the game goes on. The game
 * hears the new address, and puts it in the QR code.
 */
async function keepOpen(tunnel) {
  for (let now = tunnel; ;) {
    const code = await now.gone;
    if (shuttingDown) return;
    console.error(`\n  ! The tunnel broke off (code ${code}). The game goes on: the big screen on this computer does not need it. The phones have no connection now.`);
    const old = now.url;
    now = null;
    for (let i = 0; !now; i++) {
      await sleep([2000, 5000, 10000, 20000][i] ?? 30000);
      if (shuttingDown) return;
      console.log('  Opening a new tunnel...');
      now = await acquireTunnel();
    }
    if (server.connected) server.send({ publicUrl: now.url });
    console.log(now.url === old ? '  ✅ The tunnel is back with the same address. Every phone comes back by itself.\n'
      : `  ✅ The tunnel is back with a new address: ${now.url}\n     The QR code on the big screen has it. Everybody scans it again and types the same name: then they get their own seat back.\n`);
  }
}

async function verifyServer(url) {
  for (let i = 0; i < 5; i++) {
    await sleep(1000);
    if (shuttingDown) return;
    try {
      const res = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        if (data && data.rooms !== undefined) {
          console.log(`  ✅ Public URL verified reachable: ${url}/host\n`);
          return;
        }
      }
    } catch {}
  }
  console.warn(`  ⚠ Game server on ${url} did not answer /healthz within 5s.\n`);
}

console.log(`\n  Starting public tunnel for ${targetOrigin}...`);
const tunnel = await acquireTunnel();
if (!tunnel) {
  console.error('  Tip: wait ~1 minute if rate-limited and retry, or run "npm start" for local LAN Wi-Fi.\n');
  process.exit(1);
}
const { url } = tunnel;
console.log(`\n  Public URL   : ${url}`);
console.log(`  Game Master  : http://localhost:${port}/host  (fastest; QR code points phones to ${url})`);
console.log(`  Players      : ${url}  (works on any Wi-Fi / 4G / 5G)`);
console.log(`  Tip          : set TUNNEL=tunnl for instant fallback, or CLOUDFLARE_TUNNEL_TOKEN + PUBLIC_URL for a permanent Cloudflare Named Tunnel.\n`);

server = spawn(process.execPath, ['server/server.js'], {
  cwd: here,
  stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
  env: { ...process.env, PUBLIC_URL: url, PORT: port },
});
server.on('exit', (code) => stop(code ?? 0));
verifyServer(url);
keepOpen(tunnel);
