// The launcher with a tunnel (npm run start:public), with a pretended tunnel: a program with the name "ssh" that gives an address, and breaks off.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, assert } from './kit.js';
import { Client, freePort, sleep, until } from './net.js';

console.log('the launcher with a tunnel');
if (process.platform === 'win32') {
  console.log('  – not on Windows: a pretended ssh is a shell script');
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gridlock-tunnel-'));
const file = (name) => path.join(dir, name);
fs.writeFileSync(file('ssh'), `#!/bin/sh
if [ -e "${file('second')}" ]; then echo "https://second.tunnl.gg"; exec sleep 60; fi
touch "${file('second')}"
echo "https://first.tunnl.gg"
sleep 3
exit 255
`, { mode: 0o755 });
// both addresses answer, like a real tunnel
fs.writeFileSync(file('fetch.mjs'), `const real = globalThis.fetch;
globalThis.fetch = (url, options) => (/tunnl\\.gg/.test(String(url)) ? Promise.resolve(new Response('{"ok":true,"rooms":0}')) : real(url, options));
`);

const port = await freePort();
const launcher = spawn(process.execPath, ['--import', pathToFileURL(file('fetch.mjs')).href, 'start-public.mjs'], {
  cwd: path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH}`, TUNNEL: 'tunnl', PORT: String(port), PUBLIC_URL: '' },
});
let out = '';
for (const stream of [launcher.stdout, launcher.stderr]) stream.on('data', (d) => (out += d));
const says = (words, ms) => until(() => {
  if (launcher.exitCode !== null) throw new Error(`the launcher stopped: ${out}`);
  return words.test(out);
}, `the launcher to say ${words}`, ms);
const address = async () => (await (await fetch(`http://127.0.0.1:${port}/api/info`)).json()).publicUrl;

try {
  let big;
  await check('it finds an address, and starts the game with that address in the QR code', async () => {
    await says(/is running on port/, 15000);
    assert.equal(await address(), 'https://first.tunnl.gg');
    big = await new Client(port).open();
    big.send({ t: 'host:create' });
    await until(() => big.pub, 'the big screen');
  });
  await check('the tunnel breaks off in the middle of the lesson: the game goes on, and the QR code gets the address of the new tunnel', async () => {
    await says(/broke off \(code 255\)\. The game goes on/, 10000);
    big.send({ t: 'h:setting', key: 'robots', value: true });
    await until(() => big.pub.settings.robots, 'the big screen still works');
    await says(/new address: https:\/\/second\.tunnl\.gg/, 15000);
    await sleep(100);
    assert.deepEqual([await address(), big.closed, big.pub.players], ['https://second.tunnl.gg', null, []]);
  });
  await check('it stops: the game and the tunnel stop too', async () => {
    launcher.kill();
    await until(() => launcher.exitCode !== null && big.closed !== null, 'the end');
    await assert.rejects(address());
  });
} finally {
  launcher.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
