// Runs every test/*.test.js and the complete game over real connections (test/simulate.js), several files at the same time.
// Every file runs in its own process, so a crash or a stuck server cannot hide the others. The output comes per file, when it is done.
// Usage: node test/run-all.js [filter]     (filter = part of the file name, for example "level-balance")
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const filter = process.argv[2] || '';
const LIMIT_MS = 3 * 60 * 1000;
const FIRST = ['simulate.js', 'screens.test.js', 'wire.test.js']; // the longest ones start first

const files = fs
  .readdirSync(here)
  .filter((f) => (/\.test\.m?js$/.test(f) || f === 'simulate.js') && f.includes(filter))
  .sort((a, b) => (FIRST.indexOf(b) >= 0) - (FIRST.indexOf(a) >= 0) || a.localeCompare(b));

function run(file) {
  return new Promise((done) => {
    const started = Date.now();
    let out = '';
    const child = spawn(process.execPath, [path.join('test', file)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    const stop = setTimeout(() => {
      out += `\n${file}: stopped after ${LIMIT_MS / 1000} seconds\n`;
      child.kill('SIGKILL');
    }, LIMIT_MS);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (e) => (out += `${e.message}\n`));
    child.on('close', (code) => {
      clearTimeout(stop);
      const sec = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`\n━━━━━━━━ ${file} ━━━━━━━━\n${out.trimEnd()}`);
      done({ file, ok: code === 0, sec });
    });
  });
}

const queue = files.slice();
const results = [];
const seats = Math.max(2, Math.min(4, os.availableParallelism ? os.availableParallelism() : os.cpus().length));
await Promise.all(
  Array.from({ length: seats }, async () => {
    while (queue.length) results.push(await run(queue.shift()));
  })
);

console.log('\n━━━━━━━━ summary ━━━━━━━━');
for (const r of results.sort((a, b) => a.file.localeCompare(b.file))) console.log(`  ${r.ok ? '✓' : '✗'} ${r.file.padEnd(26)} ${r.sec}s`);
const failed = results.filter((r) => !r.ok);
if (!results.length) console.log(`  no test file has "${filter}" in its name`);
else console.log(failed.length ? `\n${failed.length} of ${results.length} test files FAILED` : `\nall ${results.length} test files passed`);
process.exit(failed.length || !results.length ? 1 : 0);
