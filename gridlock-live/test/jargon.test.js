// "Zero jargon at the start" lint (contract rule 11, docs/UI_V2_ARCHITECTURE.md).
// Every in-play string literal in the client must be free of real-market jargon. The real names live ONLY in public/js/host/reveal.js
// (curtain-pull + concept cards), which is exempt. We scan string VALUES (not property keys such as `GOPACS:` or `phase === 'INTRADAY'`).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const EXEMPT = new Set(['js/host/reveal.js']);

// Hard ban: must never appear in a text-like literal.
const HARD = [
  /\bEPEX\b/i, /\bETPA\b/i, /\bBRP\b/, /balance responsible/i, /merit[- ]order/i, /imbalance settlement/i, /redispatch/i,
  /congestion management/i, /\bFCR\b/, /\baFRR\b/i, /\bIDCONS\b/, /unit commitment/i, /marginal clearing/i, /regeltoestand/i,
  /day[- ]ahead/i, /aggregator/i, /netcongestie/i,
];
// Conditional: allowed only in the exact shapes the spec uses.
const COND = [
  { re: /\bintraday\b/i, ok: /\(\s*intraday\s*\)/i, why: 'Intraday may only appear as a small parenthetical, e.g. "Fix-It Bazaar (Intraday)"' },
  { re: /\bGOPACS\b/, ok: /bounty/i, why: 'GOPACS may only appear on the cable bounty label' },
  { re: /\bimbalance\b/i, ok: /^$/, why: 'say "out of balance" / "short" / "long" instead of "imbalance"' },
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

let failed = 0;
const report = [];
for (const file of walk(path.join(ROOT, 'js'))) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (EXEMPT.has(rel)) continue;
  const lits = literals(fs.readFileSync(file, 'utf8')).filter(textLike);
  for (const s of lits) {
    for (const re of HARD) if (re.test(s)) report.push(`${rel}: banned term ${re} in "${s.trim().slice(0, 90)}"`);
    for (const c of COND) if (c.re.test(s) && !c.ok.test(s)) report.push(`${rel}: ${c.why} — in "${s.trim().slice(0, 90)}"`);
  }
}

// The scanner itself must work (guards against it silently matching nothing).
const probe1 = literals("const a = 'x y', b = `t${f('q r')}u`; // 'no'\n/* \"no\" */").filter(Boolean).sort();
assert.deepEqual(probe1, ['q r', 't', 'u', 'x y']);
const probe = literals(`x('EPEX is fun'); // EPEX in a comment`).filter(textLike);
assert.equal(probe.length, 1, 'scanner finds real literals and ignores comments');

if (report.length) {
  console.error(`  ✗ jargon lint: ${report.length} in-play string(s) contain market jargon (real names belong in js/host/reveal.js only)`);
  for (const r of report) console.error('     - ' + r);
  failed = 1;
} else {
  console.log('  ✓ jargon lint: no market jargon in any in-play string literal (reveal.js exempt)');
}
if (failed) process.exitCode = 1;
