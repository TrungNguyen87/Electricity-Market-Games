// Runs every test/*.test.js (alphabetical), then the end-to-end test/simulate.js, and aggregates the exit codes.
// Each file runs in its own Node process so a crash or a stuck server cannot hide the others.
// Usage: node test/run-all.js [filter]     (filter = substring of the file name, e.g. "engine")
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const filter = process.argv[2] || '';
const PER_FILE_TIMEOUT_MS = 10 * 60 * 1000;

const unit = fs
  .readdirSync(here)
  .filter((f) => /\.test\.m?js$/.test(f))
  .sort();
const files = [...unit, 'simulate.js'].filter((f) => fs.existsSync(path.join(here, f)) && f.includes(filter));

const results = [];
for (const f of files) {
  const label = f.replace(/\.m?js$/, '');
  console.log(`\n━━━━━━━━ ${f} ━━━━━━━━`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join('test', f)], { cwd: root, stdio: 'inherit', timeout: PER_FILE_TIMEOUT_MS });
  const code = r.status === null ? (r.error ? 1 : 2) : r.status;
  if (r.error) console.error(`${f}: ${r.error.message}`);
  if (r.signal) console.error(`${f}: killed by ${r.signal} (timeout ${PER_FILE_TIMEOUT_MS / 1000}s?)`);
  results.push({ label, code, sec: ((Date.now() - t0) / 1000).toFixed(1) });
}

console.log('\n━━━━━━━━ summary ━━━━━━━━');
for (const r of results) console.log(`  ${r.code === 0 ? '✓' : '✗'} ${r.label.padEnd(18)} ${r.sec}s${r.code === 0 ? '' : `  (exit ${r.code})`}`);
if (!results.length) console.log(`  no test files matched "${filter}"`);
const failed = results.filter((r) => r.code !== 0);
if (results.length) console.log(failed.length ? `\n${failed.length} of ${results.length} test file(s) FAILED` : `\nall ${results.length} test file(s) passed`);
process.exit(failed.length || !results.length ? 1 : 0);
