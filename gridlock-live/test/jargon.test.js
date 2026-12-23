// The real names of the markets are a surprise: they come after a level. So no text of the game may have them, except host/reveal.js, which shows them.
// The words of the instruction video count too. We look at the values of all texts in the code, not at names in the code such as `phase === 'TRADE'`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const EXEMPT = new Set(['js/host/reveal.js']);

const BANNED = [
  /\bEPEX\b/i, /\bETPA\b/i, /\bBRP\b/, /balance responsible/i, /merit[- ]order/i, /imbalance/i, /redispatch/i, /\bGOPACS\b/i, /\bintraday\b/i,
  /congestion management/i, /\bFCR\b/, /\baFRR\b/i, /\bIDCONS\b/, /unit commitment/i, /marginal clearing/i, /regeltoestand/i,
  /day[- ]ahead/i, /aggregator/i, /netcongestie/i,
];

/** Extract string-literal VALUES (' " `, template text only) from JS source, skipping comments and regex-ish noise. */
export function literals(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  const readStr = (q) => {
    let s = '';
    i++;
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') { s += src[i + 1] || ''; i += 2; continue; }
      if (src[i] === '\n' && q !== '`') break;
      if (q === '`' && src[i] === '$' && src[i + 1] === '{') {
        // skip the ${ ... } expression but still scan nested literals inside it
        out.push(s); s = '';
        let depth = 1; i += 2;
        const start = i;
        while (i < n && depth > 0) {
          const c = src[i];
          if (c === '{') depth++;
          else if (c === '}') depth--;
          else if (c === '\'' || c === '"' || c === '`') { const save = i; readStr(c); if (i === save) i++; continue; }
          i++;
        }
        void start;
        continue;
      }
      s += src[i++];
    }
    out.push(s);
    i++;
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '\'' || c === '"' || c === '`') { readStr(c); continue; }
    i++;
  }
  return out;
}

// A literal is "text-like" if a human could read it on screen: has a space or a sentence mark or an HTML tag; identifiers, class names,
// data-act names, protocol keys (single tokens such as INTRADAY / gopacs / house:slot) are code, not copy.
const textLike = (s) => /\s/.test(s.trim()) || /<[a-z][^>]*>/i.test(s) || /[.!?…]/.test(s);

function walk(dir, acc = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p, acc);
    else if (f.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}

const report = [];
const story = path.join(ROOT, '..', 'test', 'video', 'script.mjs');
for (const file of [...walk(path.join(ROOT, 'js')), story]) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (EXEMPT.has(rel)) continue;
  for (const s of literals(fs.readFileSync(file, 'utf8')).filter(textLike)) {
    for (const re of BANNED) if (re.test(s)) report.push(`${rel}: ${re} in "${s.trim().slice(0, 90)}"`);
  }
}

// The search itself must work (else it finds nothing, and nobody notices).
const probe1 = literals("const a = 'x y', b = `t${f('q r')}u`; // 'no'\n/* \"no\" */").filter(Boolean).sort();
assert.deepEqual(probe1, ['q r', 't', 'u', 'x y']);
const probe = literals(`x('EPEX is fun'); // EPEX in a comment`).filter(textLike);
assert.equal(probe.length, 1, 'scanner finds real literals and ignores comments');

if (report.length) {
  console.error(`  ✗ ${report.length} texts have the real name of a market before the level is over (those belong in host/reveal.js only)`);
  for (const r of report) console.error(`     - ${r}`);
  process.exitCode = 1;
} else {
  console.log('  ✓ no real market name in any text of the game or of the video, except in reveal.js');
}
