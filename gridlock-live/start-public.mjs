// One-command launcher: starts a Cloudflare quick tunnel, reads its public URL,
// then starts the game server with PUBLIC_URL set (so the QR code / join link use it).
import { spawn, execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const exe = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
const local = resolve(here, '..', 'bin', exe);
let cmd = existsSync(local) ? local : null;
if (!cmd) {
  try { execSync(`${process.platform === 'win32' ? 'where' : 'which'} cloudflared`, { stdio: 'ignore' }); cmd = 'cloudflared'; } catch {}
}
if (!cmd) { console.error('cloudflared not found (expected ' + local + ')'); process.exit(1); }

const port = process.env.PORT || '3000';
const tunnel = spawn(cmd, ['tunnel', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
let server = null;
const stop = () => { try { tunnel.kill(); } catch {} try { server && server.kill(); } catch {} process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

const onData = (buf) => {
  if (server) return;
  const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf.toString());
  if (!m) return;
  const url = m[0];
  console.log('\n  Public URL: ' + url + '\n  Host screen: ' + url + '/host  (or http://localhost:' + port + '/host)\n');
  server = spawn(process.execPath, ['server/server.js'], {
    cwd: here, stdio: 'inherit', env: { ...process.env, PUBLIC_URL: url },
  });
  server.on('exit', stop);
};
tunnel.stdout.on('data', onData);
tunnel.stderr.on('data', onData);
tunnel.on('exit', stop);
