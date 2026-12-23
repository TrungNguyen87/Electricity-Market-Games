// The launcher with a tunnel (npm run start:public), with a pretended tunnel: a program with the name "ssh" that gives an address, and breaks off.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { check, assert } from './kit.js';
import { Client, freePort, until } from './net.js';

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
  let pupils;
  await check('it finds an address, and starts the game with that address in the QR code', async () => {
    await says(/is running on port/, 15000);
    assert.equal(await address(), 'https://first.tunnl.gg');
    big = await new Client(port).open();
    big.send({ t: 'host:create' });
    await until(() => big.pub, 'the big screen');
    pupils = [];
    for (const name of ['Anna', 'Anna', 'Bram', 'Cas']) pupils.push(await new Client(port, name).join(big.code)); // one by one: who is the second Anna?
    big.send({ t: 'h:next', seen: big.pub.stepKey });
    await until(() => big.pub.phase === 'BRIEF', 'the first level');
  });
  await check('the tunnel breaks off in the middle of the lesson: the game goes on, and the QR code gets the address of the new tunnel', async () => {
    await says(/broke off \(code 255\)\. The game goes on/, 10000);
    for (const c of pupils) c.ws.terminate(); // the phones came in through the tunnel
    big.send({ t: 'h:setting', key: 'robots', value: true });
    await until(() => big.pub.settings.robots, 'the big screen still works');
    await says(/new address: https:\/\/second\.tunnl\.gg/, 15000);
    await until(() => big.pub.qr, 'the big code');
    assert.deepEqual([await address(), big.closed, big.pub.moved, big.pub.phase], ['https://second.tunnl.gg', null, 4, 'BRIEF']);
  });
  await check('for a phone the new address is another website. Who types the same name has the own seat back', async () => {
    const [first, second, bram, cas] = big.pub.players.map((p) => p.id);
    const back = async (name) => (await new Client(port, name).join(big.code)).me.id;
    assert.deepEqual([await back('Anna 2'), await back(' anna'), await back('Bram')], [second, first, bram]);
    await until(() => big.pub.moved === 1, 'three are back');
    assert.equal(big.pub.qr, true, 'one phone still needs the code');
    assert.ok(![first, second, bram, cas].includes(await back('Bram')), 'a second Bram is somebody else');
    assert.equal(await back('CAS'), cas);
    await until(() => !big.pub.moved && !big.pub.qr, 'the game is on the big screen again');
    assert.deepEqual(big.pub.players.map((p) => [p.name, p.connected]), [['Anna', true], ['Anna 2', true], ['Bram', true], ['Cas', true], ['Bram 2', true]]);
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
