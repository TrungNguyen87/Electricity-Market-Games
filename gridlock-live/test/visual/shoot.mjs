#!/usr/bin/env node
// GridLock Live - visual QA harness CLI (contract section 5).  Full documentation: test/visual/README.md
//
//   node test/visual/shoot.mjs [--out DIR] [--level 1..4|all] [--phase LOBBY|BRIEF|PLAN|CLEARING|INTRADAY|GOPACS|LIVE|RESULTS|FINAL]
//        [--role HOUSEHOLD|PRODUCER|GUARDIAN|host[,..]] [--theme dark|light] [--viewport phone|tablet|host|WxH] [--scale 1|2]
//        [--reduced-motion] [--roles HOUSEHOLD,HOUSEHOLD,PRODUCER,GUARDIAN] [--hook FILE.mjs] [--lenient] [--audit] [--full-page]
//        [--settle MS] [--settle-for PHASE=MS,..] [--slots 0,1,2,3] [--freeze] [--host-viewport V] [--timeout SEC] [--port N]
//
// Exit codes: 0 ok | 1 page error / console.error / failed request / hook error | 2 harness problem (bad args, timeout, server)
//             3 an explicitly requested --phase was never reached (e.g. GOPACS skipped because no cable is overloaded)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as L from './lib.mjs';

const USAGE = `GridLock Live visual harness
  node test/visual/shoot.mjs [options]

  --out DIR            output directory (default: test/visual/out/<timestamp>-<pid>; ALWAYS pass your own when working in parallel)
  --level 1..4|all     level to play (default 1; with --phase and no --level: the lowest level that has that phase). 'all' = 1..4 + FINAL
  --phase PHASE        only this phase: LOBBY BRIEF PLAN CLEARING INTRADAY GOPACS LIVE RESULTS FINAL (default: every phase of the level)
  --role R[,R]         what to photograph: HOUSEHOLD PRODUCER GUARDIAN host (default: host + one phone per role)
  --roles LIST         roster of phones, e.g. HOUSEHOLD,HOUSEHOLD,PRODUCER,GUARDIAN or 3H,2P,1G (default 3 HOUSEHOLD + 2 PRODUCER + 1 GUARDIAN)
  --theme dark|light   colour scheme AND data-theme attribute (default dark)
  --viewport V         phone 390x844 | tablet 820x1180 | host 1920x1080 | WxH   (applies to the phones; to the host with --role host)
  --host-viewport V    force the host page viewport
  --scale 1|2          deviceScaleFactor (default 1; 2 for polish checks)
  --reduced-motion     prefers-reduced-motion: reduce (files get the -rm suffix)
  --hook FILE.mjs      exports async onPhase({level,phase,slot,capture,host,phones,byRole,shot,send,sleep,url,code,...})
  --full-page          full scroll height instead of the visible viewport
  --audit              also run the report-only a11y checks (tap targets < 44 px, text < 14/18 px, overflow)
  --lenient            ignore 404s of /assets/* and *.js / *.css placeholders
  --settle MS          wait before every screenshot (default 800, plus waiting for finite CSS animations; 250 with --reduced-motion)
  --settle-for P=MS    per-phase override, e.g. CLEARING=6000,RESULTS=4000
  --anim-cap MS        longest we wait for finite animations (default 5000)
  --slots LIST         LIVE slots to photograph (default 0,1,2,3)
  --freeze             Playwright animations:'disabled' (finish finite / cancel infinite animations) for pixel-stable PNGs
  --timeout SEC        hard limit for the whole run (default 150, 420 for --level all)
  --port N             fixed server port (default random 4300-4899)
  --quiet              only print the final summary
`;

// ───────────────────────────── args ─────────────────────────────
const SPEC = {
  out: 's', level: 's', phase: 's', role: 's', roles: 's', theme: 's', viewport: 's', 'host-viewport': 's', scale: 'n', hook: 's',
  settle: 'n', 'settle-for': 's', 'anim-cap': 'n', slots: 's', timeout: 'n', port: 'n',
  'reduced-motion': 'b', 'full-page': 'b', audit: 'b', lenient: 'b', freeze: 'b', quiet: 'b', help: 'b',
};
function die(msg, code = 2) {
  console.error(`shoot: ${msg}\n(run with --help for usage)`);
  process.exit(code);
}
function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (!a.startsWith('--')) die(`unexpected argument "${a}"`);
    let key = a.slice(2);
    let val;
    const eq = key.indexOf('=');
    if (eq >= 0) [key, val] = [key.slice(0, eq), key.slice(eq + 1)];
    const kind = SPEC[key];
    if (!kind) die(`unknown option --${key}`);
    if (kind === 'b') o[key] = val == null ? true : !/^(0|false|no|off)$/i.test(val);
    else {
      if (val == null) val = argv[++i];
      if (val == null || (val.startsWith('--') && kind !== 's')) die(`--${key} needs a value`);
      if (kind === 'n') {
        if (!Number.isFinite(Number(val))) die(`--${key} must be a number (got "${val}")`);
        o[key] = Number(val);
      } else o[key] = val;
    }
  }
  return o;
}
const opts = parseArgs(process.argv.slice(2));
if (opts.help) (console.log(USAGE), process.exit(0));

await L.refreshLevelPhases();
const SHORT = { H: 'HOUSEHOLD', P: 'PRODUCER', G: 'GUARDIAN' };
function parseRoles(s) {
  const out = [];
  for (const raw of String(s).split(',').map((x) => x.trim()).filter(Boolean)) {
    let n = 1;
    let name = raw.toUpperCase();
    let m;
    if ((m = name.match(/^(\d+)\s*[X*]?\s*([A-Z]+)$/))) (n = Number(m[1])), (name = m[2]);
    else if ((m = name.match(/^([A-Z]+)\s*[X*]\s*(\d+)$/))) (n = Number(m[2])), (name = m[1]);
    name = SHORT[name] || name;
    if (!L.ROLES.includes(name)) die(`unknown role "${raw}" in --roles (HOUSEHOLD, PRODUCER, GUARDIAN, or H/P/G)`);
    for (let i = 0; i < n; i++) out.push(name);
  }
  if (!out.length) die('--roles is empty');
  if (out.length > 30) die('--roles: at most 30 phones');
  return out;
}
const roster = parseRoles(opts.roles || 'HOUSEHOLD,HOUSEHOLD,HOUSEHOLD,PRODUCER,PRODUCER,GUARDIAN');

const theme = (opts.theme || 'dark').toLowerCase();
if (!['dark', 'light'].includes(theme)) die('--theme must be dark or light');
const scale = opts.scale || 1;
if (scale < 1 || scale > 3) die('--scale must be between 1 and 3');
const reducedMotion = !!opts['reduced-motion'];
let phaseArg = opts.phase ? opts.phase.toUpperCase() : null;
if (phaseArg && !L.PHASES.includes(phaseArg)) die(`unknown --phase "${opts.phase}" (${L.PHASES.join(' ')})`);

const allLevels = String(opts.level || '').toLowerCase() === 'all';
let startLevel;
if (allLevels) startLevel = 1;
else if (opts.level != null) {
  startLevel = Number(opts.level);
  if (![1, 2, 3, 4].includes(startLevel)) die('--level must be 1, 2, 3, 4 or all');
} else if (phaseArg && !['LOBBY', 'FINAL'].includes(phaseArg)) {
  startLevel = Number(Object.keys(L.LEVEL_PHASES).find((k) => L.LEVEL_PHASES[k].includes(phaseArg))) || 1;
} else startLevel = 1;
if (phaseArg && !['LOBBY', 'FINAL'].includes(phaseArg) && !allLevels && !L.LEVEL_PHASES[startLevel].includes(phaseArg)) {
  die(`level ${startLevel} has no ${phaseArg} phase (it has: ${L.LEVEL_PHASES[startLevel].join(', ')})`);
}

// who gets photographed
const wantHost = !opts.role || /(^|,)\s*host\s*(,|$)/i.test(opts.role);
let wantRoles;
if (!opts.role) wantRoles = [...new Set(roster)];
else {
  wantRoles = opts.role.split(',').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== 'host').map((x) => SHORT[x.toUpperCase()] || x.toUpperCase());
  for (const r of wantRoles) {
    if (!L.ROLES.includes(r)) die(`unknown --role "${r}" (HOUSEHOLD PRODUCER GUARDIAN host)`);
    if (!roster.includes(r)) die(`--role ${r} is not in the roster (${roster.join(',')})`);
  }
}
const hostOnly = !!opts.role && wantHost && wantRoles.length === 0;
const phoneVp = (!hostOnly && opts.viewport) || 'phone';
const hostVp = opts['host-viewport'] || (hostOnly && opts.viewport) || 'host';
for (const v of [phoneVp, hostVp]) {
  try {
    L.resolveViewport(v);
  } catch (e) {
    die(e.message);
  }
}

const slotsWanted = new Set(String(opts.slots || '0,1,2,3').split(',').map((x) => Number(x)).filter((x) => x >= 0 && x <= 3));
if (!slotsWanted.size) die('--slots must list numbers 0..3');
const maxSlotWanted = Math.max(...slotsWanted);
const settleMs = opts.settle != null ? opts.settle : reducedMotion ? 250 : 800;
const animCap = opts['anim-cap'] != null ? opts['anim-cap'] : 5000;
const settleFor = {};
for (const kv of String(opts['settle-for'] || '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  if (!L.PHASES.includes((k || '').toUpperCase()) || !Number.isFinite(Number(v))) die(`--settle-for: bad entry "${kv}" (use PHASE=MS)`);
  settleFor[k.toUpperCase()] = Number(v);
}
const timeoutSec = opts.timeout || (allLevels ? 420 : 150);
const OUT = path.resolve(opts.out || process.env.SHOT_OUT || path.join(L.VISUAL_DIR, 'out', new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-') + '-' + process.pid));

const say = (...a) => (opts.quiet ? 0 : console.log(...a));
const sleep = L.sleep;

// ───────────────────────────── run state ─────────────────────────────
const sink = []; // every console entry of every page (+ server / hook entries)
const manifest = []; // every screenshot
const steps = []; // phases visited
const harnessNotes = [];
const visited = new Set();
let srv = null;
let browser = null;
let host = null;
let phones = [];
let code = null;
let runError = null;
let hookMod = null;
const t0 = Date.now();
const note = (text, type = 'harness') => (sink.push({ type, page: 'harness', text, t: Date.now() - L.T0 }), harnessNotes.push(text));

const namesByRole = {
  HOUSEHOLD: ['Sanne', 'Daan', 'Lotte', 'Bram', 'Fleur', 'Joris', 'Noor', 'Tess'],
  PRODUCER: ['Willem', 'Marit', 'Pieter', 'Anouk', 'Gijs', 'Iris'],
  GUARDIAN: ['Greta', 'Hendrik', 'Mila'],
};
const suffix = `-${theme}${reducedMotion ? '-rm' : ''}`;

// ───────────────────────────── cleanup ─────────────────────────────
async function cleanup() {
  for (const p of [host, ...phones.map((x) => x.page)]) if (p && p.glLog) p.glLog.stop();
  try {
    if (browser) await Promise.race([browser.close(), sleep(5000)]);
  } catch {}
  try {
    if (srv) await srv.stop();
  } catch {}
}
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    L.killAllServers();
    console.error(`\nshoot: interrupted (${sig})`);
    process.exit(130);
  });
}
const watchdog = setTimeout(async () => {
  console.error(`\nshoot: hard timeout after ${timeoutSec} s - giving up`);
  note(`hard timeout after ${timeoutSec} s`);
  runError = runError || new Error('hard timeout');
  try { writeReport(2); } catch {}
  L.killAllServers();
  process.exit(2);
}, timeoutSec * 1000);
watchdog.unref();

// ───────────────────────────── helpers ─────────────────────────────
const lc = (r) => String(r).toLowerCase();
const targets = () => {
  const t = [];
  if (wantHost) t.push({ key: 'host', page: host, kind: 'host', role: null });
  for (const r of wantRoles) {
    const ph = phones.find((p) => p.role === r);
    if (ph) t.push({ key: lc(r), page: ph.page, kind: 'phone', role: r, phone: ph });
  }
  return t;
};

function wantCapture(cur) {
  if (cur.phase === 'LOBBY') return phaseArg ? phaseArg === 'LOBBY' : startLevel === 1 || allLevels;
  if (cur.phase === 'FINAL') return !phaseArg || phaseArg === 'FINAL';
  if (!allLevels && cur.level !== startLevel) return false;
  if (phaseArg && phaseArg !== cur.phase) return false;
  if (cur.phase === 'LIVE' && !slotsWanted.has(cur.slot)) return false;
  return true;
}
function shotName(cur, key) {
  const ph = cur.phase === 'LIVE' && cur.slot > 0 ? `LIVE-s${cur.slot}` : cur.phase;
  const lvl = cur.phase === 'LOBBY' ? 0 : cur.level;
  return `L${lvl}-${ph}-${key}${suffix}`;
}
const stateStr = (c) => `L${c.level} ${c.phase}${c.phase === 'LIVE' ? ' slot ' + c.slot : ''}`;

function resolveTarget(t) {
  if (t && typeof t === 'object' && t.page) return t;
  const s = String(t);
  if (s.toLowerCase() === 'host') return { kind: 'host', page: host };
  const m = s.match(/^([A-Za-z]+)(?:[#:](\d+))?$/);
  if (m) {
    const role = (SHORT[m[1].toUpperCase()] || m[1].toUpperCase());
    const list = phones.filter((p) => p.role === role);
    const ph = list[Number(m[2] || 1) - 1];
    if (ph) return ph;
  }
  throw new Error(`no such target "${s}" (use host, HOUSEHOLD, PRODUCER#2 ...)`);
}

async function syncPhones(cur) {
  const res = await Promise.all(phones.map((p) => L.waitPhone(p.page, { phase: cur.phase, level: cur.level, slot: cur.phase === 'LIVE' ? cur.slot : null, timeout: 8000 })));
  res.forEach((ok, i) => {
    if (ok === false) note(`phone ${phones[i].role}#${phones[i].idx}(${phones[i].name}) did not reach ${stateStr(cur)} within 8 s`);
  });
}
async function settleAll(cur) {
  const ms = settleFor[cur.phase] != null ? settleFor[cur.phase] : settleMs;
  await Promise.all(targets().map((t) => L.settle(t.page, { ms, animCap })));
}

function makeHookCtx(cur, capture) {
  const byRole = {};
  for (const r of L.ROLES) {
    const list = phones.filter((p) => p.role === r);
    byRole[r] = list;
    Object.defineProperty(byRole, lc(r), { value: list, enumerable: false });
  }
  return {
    level: cur.phase === 'LOBBY' ? 0 : cur.level,
    phase: cur.phase,
    slot: cur.phase === 'LIVE' ? cur.slot : null,
    capture,
    host,
    phones,
    byRole,
    roster: roster.slice(),
    theme,
    scale,
    reducedMotion,
    outDir: OUT,
    url: srv.url,
    code,
    browser,
    lib: L,
    sleep,
    log: (...a) => say('  [hook]', ...a),
    /** shot(pageOrTarget, 'name', {fullPage}) -> PNG in the output directory (recorded in the manifest) */
    shot: async (t, name, o = {}) => {
      const tg = resolveTarget(t);
      const file = path.join(OUT, /\.png$/i.test(name) ? name : name + '.png');
      await L.shot(tg.page, file, { fullPage: o.fullPage ?? !!opts['full-page'], freeze: !!opts.freeze });
      manifest.push({ file, extra: true, level: cur.level, phase: cur.phase, slot: cur.slot, target: tg.kind === 'host' ? 'host' : lc(tg.role || '?') });
      return file;
    },
    /** send('HOUSEHOLD' | 'HOUSEHOLD#2' | 'host' | phone, rawMessage, {wait:ms}) - then waits (default 300 ms) so the state echo arrives */
    send: async (t, msg, o = {}) => {
      const tg = resolveTarget(t);
      if (tg.kind === 'host') await L.hostSend(host, msg);
      else await L.playerSend(tg.page, msg);
      await sleep(o.wait ?? 300);
    },
  };
}
async function runHook(cur, capture) {
  if (!hookMod || typeof hookMod.onPhase !== 'function') return;
  try {
    await hookMod.onPhase(makeHookCtx(cur, capture));
  } catch (e) {
    note(`hook onPhase threw at ${stateStr(cur)}: ${(e && e.stack) || e}`, 'hook-error');
    say(`  ! hook error at ${stateStr(cur)}: ${e && e.message}`);
  }
}

async function takeShots(cur) {
  const jobs = targets().map(async (t) => {
    const file = path.join(OUT, shotName(cur, t.key) + '.png');
    const meta = await L.pageMeta(t.page, t.kind);
    const rec = { file, level: cur.level, phase: cur.phase, slot: cur.phase === 'LIVE' ? cur.slot : null, target: t.key, theme, viewport: t.page.glViewport.name, scale, meta, audit: null };
    const warn = (m) => (rec.warnings = rec.warnings || []).push(m);
    const st = meta && meta.state;
    if (meta && st) meta.state = { phase: st.phase, level: st.level, slot: st.slot, role: st.role };
    if (meta && !meta.error) {
      if (meta.theme !== theme) warn(`data-theme is "${meta.theme}", expected "${theme}"`);
      if (meta.scheme !== theme) warn(`prefers-color-scheme is ${meta.scheme}`);
      if (meta.rootChars >= 0 && meta.rootChars < 8) warn('#root is (nearly) empty - blank screen');
      if (meta.drawFail) warn('a view threw: "This screen could not be drawn" card is showing');
      if (t.kind === 'phone' && meta.overflowX > 2) warn(`horizontal overflow of ${meta.overflowX}px (page is wider than the viewport)`);
      if (st && t.kind === 'phone') {
        if (st.role && st.role !== t.role) warn(`phone reports role ${st.role}, expected ${t.role}`);
        if (st.phase && st.phase !== cur.phase) warn(`phone shows phase ${st.phase}, host is at ${cur.phase}`);
        if (st.pending) warn('phone is "pending" (joined mid-level)');
      }
    }
    if (opts.audit) rec.audit = await L.auditPage(t.page, t.kind);
    try {
      await L.shot(t.page, file, { fullPage: !!opts['full-page'], freeze: !!opts.freeze });
    } catch (e) {
      note(`screenshot failed ${path.basename(file)}: ${e.message}`, 'pageerror');
      rec.error = e.message;
    }
    manifest.push(rec);
    return rec;
  });
  const recs = await Promise.all(jobs);
  for (const r of recs) for (const w of r.warnings || []) say(`  ! ${path.basename(r.file)}: ${w}`);
  return recs;
}

async function handle(cur) {
  const key = `${cur.level}:${cur.phase}`;
  const first = !visited.has(key);
  visited.add(key);
  const tStart = Date.now();
  if (cur.phase === 'LIVE') await L.extendLive(host); // a balanced slot lasts only 4 s: stretch it before anything else
  await syncPhones(cur);
  const capture = wantCapture(cur);
  if (first && cur.phase !== 'LIVE') steps.push({ level: cur.level, phase: cur.phase, at: L.fmtSec(Date.now() - t0) });
  if (cur.phase === 'LIVE') steps.push({ level: cur.level, phase: `LIVE s${cur.slot}`, at: L.fmtSec(Date.now() - t0) });
  await runHook(cur, capture);
  let n = 0;
  if (capture) {
    await settleAll(cur);
    n = (await takeShots(cur)).length;
  }
  say(`  ${stateStr(cur).padEnd(14)} ${capture ? `${n} shot(s)` : 'passed through'}  (${L.fmtSec(Date.now() - tStart)}, t+${L.fmtSec(Date.now() - t0)})`);
}

/** the game is already beyond what was asked for (e.g. a hook pressed "next" itself, or the engine skipped the phase) */
function overshot(cur) {
  if (allLevels || cur.phase === 'FINAL' || phaseArg === 'FINAL') return false;
  if (cur.level !== startLevel) return true;
  if (!phaseArg) return false;
  const order = L.LEVEL_PHASES[startLevel];
  return order.indexOf(cur.phase) > order.indexOf(phaseArg);
}

function finished(cur) {
  if (cur.phase === 'FINAL') return true;
  if (cur.phase === 'LOBBY') return phaseArg === 'LOBBY';
  if (allLevels) return false; // ends at FINAL
  if (phaseArg === 'FINAL') return false;
  if (cur.level !== startLevel) return true; // overshot (should not happen)
  if (phaseArg) {
    if (cur.phase !== phaseArg) return false;
    return cur.phase !== 'LIVE' || cur.slot >= maxSlotWanted;
  }
  return cur.phase === 'RESULTS';
}

// ───────────────────────────── report ─────────────────────────────
function tally() {
  const failures = [];
  const warnings = [];
  const counts = {};
  // Chrome also logs "Failed to load resource" as a console.error for every failed request: count the request, not both
  const failedUrls = new Set(sink.filter((e) => e.type === 'http' || e.type === 'requestfailed').map((e) => e.page + '|' + e.url));
  for (const e of sink) {
    const c = L.classify(e, { lenient: !!opts.lenient });
    if (c === 'ignore') continue;
    if (e.type === 'console.error' && /^Failed to load resource/i.test(e.text) && failedUrls.has(e.page + '|' + e.url)) continue;
    counts[e.type] = (counts[e.type] || 0) + 1;
    (c === 'fail' ? failures : warnings).push(e);
  }
  return { failures, warnings, counts };
}
/** server-side crashes / handler errors are failures too */
function collectServerErrors() {
  if (!srv) return;
  const bad = srv.stderr().split('\n').filter((l) => /handler error|tick error|Uncaught|TypeError|ReferenceError|RangeError|SyntaxError/.test(l));
  if (bad.length) sink.push({ type: 'server-error', page: 'server', text: bad.slice(0, 8).join('\n'), t: Date.now() - L.T0 });
}
let reportWritten = false;
function writeReport(exitCode, notReached = []) {
  if (reportWritten) return null;
  reportWritten = true;
  collectServerErrors();
  const { failures, warnings, counts } = tally();
  const out = {
    ok: exitCode === 0,
    exitCode,
    seconds: Number(((Date.now() - t0) / 1000).toFixed(1)),
    args: { ...opts, resolved: { level: allLevels ? 'all' : startLevel, phase: phaseArg, theme, scale, reducedMotion, roster, phoneViewport: phoneVp, hostViewport: hostVp, roles: wantRoles, host: wantHost } },
    server: srv ? srv.url : null,
    room: code,
    counts,
    failureCount: failures.length,
    notReached,
    steps,
    notes: harnessNotes,
    runError: runError ? String(runError.stack || runError) : null,
    failures,
    warnings,
    entries: sink,
    shots: manifest,
  };
  fs.writeFileSync(path.join(OUT, 'console.json'), JSON.stringify(out, null, 2));
  return out;
}

function printSummary(out, exitCode) {
  const { failures, warnings, counts } = tally();
  const c = (k) => counts[k] || 0;
  const line = '─'.repeat(78);
  const lines = ['', line];
  lines.push(`GridLock visual harness  level=${allLevels ? 'all' : startLevel}${phaseArg ? ' phase=' + phaseArg : ''}  theme=${theme}${reducedMotion ? ' (reduced motion)' : ''}  scale=${scale}  viewport=${phoneVp}/${hostVp}`);
  lines.push(`room ${code || '-'} on ${srv ? srv.url : '-'}  roster ${roster.length}: ${L.ROLES.map((r) => roster.filter((x) => x === r).length + ' ' + r.slice(0, 4)).join(' + ')}  ·  ${out.seconds}s`);
  lines.push(`output ${OUT}`);
  const shots = manifest.filter((m) => !m.error);
  const failedShots = manifest.length - shots.length;
  lines.push(`shots  ${shots.length}${failedShots ? ` (+${failedShots} FAILED)` : ''}   phases ${steps.map((s) => s.phase.replace(' ', '')).join(' > ') || '-'}`);
  lines.push(
    `console  pageerror ${c('pageerror')} · console.error ${c('console.error')} · requestfailed ${c('requestfailed')} · http>=400 ${c('http')} · websocket ${c('websocket')} · warnings ${warnings.length}` +
      (c('server-error') ? ` · SERVER ERRORS ${c('server-error')}` : '') +
      (c('hook-error') ? ` · HOOK ERRORS ${c('hook-error')}` : ''),
  );
  const short = (e) => `[${e.page}] ${e.type}: ${String(e.text).split('\n')[0].slice(0, 150)}`;
  const group = (list) => {
    const m = new Map();
    for (const e of list) {
      const k = short({ ...e, page: String(e.page || '').replace(/^phone:.*/, 'phone') });
      const g = m.get(k) || { e, n: 0 };
      g.n++;
      m.set(k, g);
    }
    return [...m.values()];
  };
  const fg = group(failures);
  for (const { e, n } of fg.slice(0, 12)) lines.push(`  FAIL ${short(e)}${n > 1 ? `  (x${n})` : ''}`);
  if (fg.length > 12) lines.push(`  ... ${fg.length - 12} more failure kinds, see console.json`);
  for (const { e, n } of group(warnings).slice(0, 5)) lines.push(`  warn ${short(e)}${n > 1 ? `  (x${n})` : ''}`);
  for (const m of manifest.filter((x) => x.warnings && x.warnings.length).slice(0, 6)) lines.push(`  warn ${path.basename(m.file)}: ${m.warnings.join('; ')}`);
  if (opts.audit) {
    const a = manifest.filter((m) => m.audit && !m.audit.error);
    const st = a.reduce((s, m) => s + (m.audit.smallTargetCount || 0), 0);
    const tx = a.reduce((s, m) => s + (m.audit.smallTextCount || 0), 0);
    lines.push(`audit  tap targets <44px: ${st}  ·  text below minimum: ${tx}  (per shot: console.json shots[].audit)`);
  }
  for (const m of out.notReached) lines.push(`  NOT REACHED ${m}`);
  for (const n of harnessNotes.slice(0, 5)) lines.push(`  note ${n.split('\n')[0].slice(0, 150)}`);
  if (runError) lines.push(`  HARNESS ERROR ${String(runError.message || runError).split('\n')[0]}`);
  lines.push(`${exitCode === 0 ? 'PASS' : 'FAIL'}  exit ${exitCode}`, line);
  console.log(lines.join('\n'));
  const list = shots.map((m) => path.relative(OUT, m.file));
  if (list.length && list.length <= 40) console.log('files: ' + list.join('  '));
}

// ───────────────────────────── main ─────────────────────────────
async function main() {
  if (opts.hook) {
    const hp = path.resolve(opts.hook);
    if (!fs.existsSync(hp)) die(`--hook file not found: ${hp}`);
    try {
      hookMod = await import(pathToFileURL(hp).href);
    } catch (e) {
      die(`--hook ${opts.hook} failed to load: ${e.message}`);
    }
    if (typeof hookMod.onPhase !== 'function' && typeof hookMod.onStart !== 'function') die(`--hook ${opts.hook} must export async function onPhase(ctx)`);
  }

  fs.mkdirSync(OUT, { recursive: true });
  srv = await L.startServer({ port: opts.port });
  say(`server ${srv.url}  out ${OUT}`);
  browser = await L.launchBrowser();

  host = await L.openHost(browser, srv.url, { viewport: hostVp, theme, reducedMotion, scale, sink });
  code = await L.getRoomCode(host);

  const counters = {};
  phones = await Promise.all(
    roster.map(async (role, i) => {
      const k = (counters[role] = (counters[role] || 0) + 1);
      const list = namesByRole[role];
      const name = list[k - 1] || `${role.slice(0, 4)}${k}`;
      const page = await L.joinPhone(browser, srv.url, code, { name, role, viewport: phoneVp, theme, reducedMotion, scale, sink, label: `phone:${role}#${k}(${name})` });
      return {
        role, name, idx: k, order: i, page,
        send: (msg, wait = 300) => L.playerSend(page, msg).then(() => sleep(wait)),
        tap: (sel, o) => page.locator(sel).first().click({ timeout: 5000, ...o }),
        eval: (fn, arg) => page.evaluate(fn, arg),
        shot: (name, o = {}) => L.shot(page, path.join(OUT, name), o),
      };
    }),
  );
  // the server is the truth: do the roles on the host roster match what we asked for?
  try {
    await host.waitForFunction((want) => {
      const s = window.__glh.hostState();
      if (s.src !== 'pub') return true;
      const got = {};
      s.players.forEach((p) => (got[p.role] = (got[p.role] || 0) + 1));
      return s.players.length === want.n && Object.keys(want.by).every((r) => (got[r] || 0) === want.by[r]);
    }, { n: roster.length, by: roster.reduce((m, r) => ((m[r] = (m[r] || 0) + 1), m), {}) }, { timeout: 8000, polling: 100 });
  } catch {
    note('roster on the host does not match --roles (a role click did not take)');
  }
  say(`room ${code}: ${roster.length} phones joined (${roster.map((r) => r.slice(0, 1)).join('')})`);

  if (hookMod && typeof hookMod.onStart === 'function') {
    try {
      await hookMod.onStart(makeHookCtx({ level: 0, phase: 'LOBBY', slot: null }, false));
    } catch (e) {
      note(`hook onStart threw: ${(e && e.stack) || e}`, 'hook-error');
    }
  }

  let cur = await L.readPhase(host);
  if (cur.phase === 'LOBBY') {
    await handle(cur); // the lobby is photographed with the real default timers ...
    if (finished(cur)) return;
    await L.freezeTimers(host); // ... then auto-advance goes OFF and the timers get long, so nothing races the screenshots
    cur = await L.advance(host); // start game -> L1 BRIEF
  }
  if (startLevel !== 1 && cur.level !== startLevel) cur = await L.jumpToLevel(host, startLevel); // jumping starts the level at BRIEF

  for (let guard = 0; guard < 80; guard++) {
    if (overshot(cur)) {
      note(`the game moved past the requested phase (now ${stateStr(cur)}); stopping`);
      break;
    }
    await handle(cur);
    if (finished(cur)) break;
    cur = await L.advance(host);
  }
}

let exitCode = 0;
try {
  await main();
} catch (e) {
  runError = e;
  console.error(`\nshoot: ${e && e.message}`);
  if (process.env.SHOOT_DEBUG) console.error(e && e.stack);
} finally {
  clearTimeout(watchdog);
  // which requested phases never showed up?
  const notReached = [];
  if (!runError) {
    if (phaseArg === 'FINAL') {
      if (!visited.has('4:FINAL')) notReached.push('FINAL was not reached');
    } else if (phaseArg && phaseArg !== 'LOBBY') {
      for (const l of allLevels ? [1, 2, 3, 4] : [startLevel])
        if (L.LEVEL_PHASES[l].includes(phaseArg) && !visited.has(`${l}:${phaseArg}`)) notReached.push(`L${l} ${phaseArg} was never reached (skipped by the engine, or a hook pressed next itself)${phaseArg === 'GOPACS' ? ' - GOPACS only opens when a cable is overloaded: use --hook to pile load onto one slot' : ''}`);
    } else if (!phaseArg && !allLevels) {
      for (const p of L.LEVEL_PHASES[startLevel]) if (!visited.has(`${startLevel}:${p}`)) note(`L${startLevel} ${p} was skipped by the engine (no screenshot for it)`);
    }
  }
  await cleanup();
  collectServerErrors();
  exitCode = runError ? 2 : tally().failures.length ? 1 : notReached.length ? 3 : 0;
  const out = writeReport(exitCode, notReached);
  if (out) printSummary(out, exitCode);
}
process.exit(exitCode);
