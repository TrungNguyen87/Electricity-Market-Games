// Hostile-client tests over a REAL WebSocket against a REAL server process (UI v2 wire protocol: sched.bat / sched.hems, plans host-only).
// Fast (~3 s). Picked up automatically by test/run-all.js.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const PORT = 4900 + Math.floor(Math.random() * 400);
const srv = spawn('node', ['server/server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'pipe'] });
let srvErr = '';
srv.stderr.on('data', (d) => (srvErr += d));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = `ws://127.0.0.1:${PORT}/ws`;

function client(label) {
  const c = { label, ws: null, state: null, me: null, errs: [], token: null, id: null, raw: [], closed: null };
  c.open = () =>
    new Promise((res) => {
      c.ws = new WebSocket(url);
      c.ws.on('open', res);
      c.ws.on('close', (code) => (c.closed = code));
      c.ws.on('message', (raw) => {
        const s = raw.toString();
        c.raw.push(s);
        if (c.raw.length > 30) c.raw.shift();
        const m = JSON.parse(s);
        if (m.t === 'state') { c.state = m.pub; c.me = m.me; }
        if (m.t === 'welcome') { c.token = m.token; c.id = m.id; }
        if (m.t === 'host:ok') c.code = m.code;
        if (m.t === 'err') c.errs.push(m);
      });
    });
  c.send = (o) => c.ws.send(JSON.stringify(o));
  c.sendRaw = (s) => c.ws.send(s);
  return c;
}
async function until(fn, ms = 5000, what = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await sleep(30); }
  throw new Error('timeout waiting for ' + what);
}
const alive = async () => (await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json()).ok === true && srv.exitCode === null;
let n = 0;
const ok = (msg) => { n++; console.log('  ✓', msg); };

try {
  for (let i = 0; i < 100; i++) { // wait for the server instead of guessing a sleep
    try { if ((await fetch(`http://127.0.0.1:${PORT}/healthz`)).ok) break; } catch {}
    await sleep(50);
  }
  console.log('hostile clients over the wire');
  const host = client('host');
  await host.open();
  host.send({ t: 'host:create' });
  await until(() => host.code, 3000, 'room');
  const code = host.code;
  const join = async (name, role) => { const p = client(name); await p.open(); p.send({ t: 'join', code, name, role }); await until(() => p.id, 2000, 'welcome ' + name); return p; };
  const A = await join('Alice', 'HOUSEHOLD');
  const B = await join('Bob', 'HOUSEHOLD');
  const P = await join('Pam', 'PRODUCER');
  const G = await join('Gus', 'GUARDIAN');
  const X = await join('<img src=x onerror=alert(1)>'.repeat(30), 'HOUSEHOLD'); // ~900 chars
  assert.ok(host.state.players.every((p) => p.name.length <= 16 && !/[<>&"'`]/.test(p.name)), 'names are capped and stripped');
  ok('a ~900-char hostile name is capped to 16 chars and stripped of < > & " \' `');

  // host-only settings: prototype keys must not be written into settings
  host.send({ t: 'h:setting', key: 'constructor', value: 50 });
  host.send({ t: 'h:setting', key: '__proto__', value: 50 });
  host.send({ t: 'h:setting', key: 'toString', value: 50 });
  host.send({ t: 'h:setting', key: 'planSec', value: 600 });
  host.send({ t: 'h:setting', key: 'cpuHousehold', value: 2 });
  host.send({ t: 'h:setting', key: 'cpuProducer', value: 0 });
  host.send({ t: 'h:setting', key: 'maxPlayers', value: 10 });
  host.send({ t: 'h:setting', key: 'cpuDifficulty', value: 'hard' });
  await until(() => host.state.settings.planSec === 600 && host.state.settings.cpuHousehold === 2 && host.state.settings.maxPlayers === 10, 2000, 'settings');
  assert.deepEqual(Object.keys(host.state.settings).sort(), ['auto', 'cpuGuardian', 'cpuHousehold', 'cpuProducer', 'disableL1Guardian', 'gopacsSec', 'intradaySec', 'l2Evening', 'l2Hidden', 'l2Overshoot', 'l2Reserve', 'l2Round', 'l2Scarcity', 'liveSlotSec', 'maxPlayers', 'planSec'], JSON.stringify(host.state.settings));
  ok('h:setting with prototype keys (constructor / __proto__ / toString) does not pollute settings and updates player/CPU controls');

  host.send({ t: 'h:next' });
  await until(() => host.state.phase === 'BRIEF', 3000, 'BRIEF');
  host.send({ t: 'h:next' });
  await until(() => host.state.phase === 'PLAN' && A.me && A.me.plan, 3000, 'PLAN');

  A.send({ t: 'sched', ev0: 1, ev1: 3, laundry: 1, bat: [-1, 0, 1, -1], hems: 'trader' });
  await until(() => A.me.sched.hems === 'trader', 2000, 'alice plan');
  const alicePlan = JSON.stringify(A.me.sched);

  // 1) a frame above maxPayload (4096) used to kill the WHOLE process (unhandled ws 'error' event)
  const C = await join('Carl', 'HOUSEHOLD');
  C.sendRaw(JSON.stringify({ t: 'sched', ev0: 1, ev1: 2, laundry: 0, bat: new Array(5000).fill(1) }));
  await until(() => C.closed !== null, 2000, 'offender closed');
  await sleep(200);
  assert.ok(await alive(), 'server must survive an oversize frame: ' + srvErr.slice(0, 300));
  assert.equal(C.closed, 1009);
  assert.equal(host.closed, null);
  assert.equal(A.closed, null);
  ok('a 5000-entry bat frame (> maxPayload) closes only the offender (1009); server and other clients survive');

  // 2) hostile but small sched payloads never throw, never leave the plan out of range
  const base = { t: 'sched', ev0: 2, ev1: 0, laundry: 3 };
  const bad = [
    { ...base, bat: '1111' }, { ...base, bat: { 0: 1, 1: 1, 2: 1, 3: 1, length: 4 } }, { ...base, bat: [null, null, null, null] }, { ...base, bat: [[1], [1], [1], [1]] },
    { ...base, bat: ['1', '-1', '1', '-1'] }, { ...base, bat: [1, 1, 1, 1, 1] }, { ...base, bat: [1, 1, 1] }, { ...base, bat: [-1e9, 1e9, 0.4, -0.4] },
    { ...base, hems: { price: 1 } }, { ...base, hems: ['price'] }, { ...base, hems: '__proto__' }, { t: 'sched', ev0: '1', ev1: '2', laundry: '3' },
    { t: 'sched', ev0: [1], ev1: {}, laundry: { a: 1 } }, { t: 'sched', ev0: null, ev1: null, laundry: null }, { t: 'sched' },
    JSON.parse('{"t":"sched","ev0":1,"ev1":2,"laundry":0,"__proto__":{"bat":[1,1,1,1]},"constructor":{"prototype":{"x":1}}}'),
  ];
  for (const m of bad) { B.send(m); await sleep(40); }
  for (const s of [
    '{"t":"sched","ev0":1,"ev1":2,"laundry":0,"bat":[1e999,-1e999,1e999,-1e999],"hems":"price"}', // JSON.stringify can never produce 1e999 (-> Infinity)
    '{"t":"sched","ev0":1e999,"ev1":-1e999,"laundry":1e999}',
    '{"t":"sched","ev0":1,"ev1":2,"laundry":0,"bat":' + '['.repeat(400) + ']'.repeat(400) + '}',
    '{"t":"sched","ev0":1,"ev1":2,"laundry":0,"bat":NaN}', 'not json', '[1,2,3]', 'null', '"sched"', '{"t":{"a":1}}',
  ]) B.sendRaw(s);
  B.ws.send(Buffer.from([0, 1, 2, 3, 255]));
  await sleep(500);
  assert.ok(await alive(), srvErr.slice(0, 300));
  assert.equal(B.closed, null, 'small hostile payloads must not disconnect the sender');
  assert.ok(!B.errs.some((e) => /Server error/.test(e.msg)), 'no handler exception: ' + JSON.stringify(B.errs.slice(-3)));
  const bp = B.me.plan;
  assert.ok(bp.grid.every((x) => Number.isInteger(x) && x >= 0 && x <= 3) && bp.soc.every((x) => x >= 0 && x <= 2), JSON.stringify(bp));
  assert.ok(B.me.sched.bat.length === 4 && B.me.sched.bat.every((x) => [-2, -1, 0, 1, 2].includes(x)) && ['price', 'self', 'trader', null].includes(B.me.sched.hems));
  assert.ok(Object.keys(host.state).every((k) => host.state[k] === null || typeof host.state[k] !== 'number' || Number.isFinite(host.state[k])));
  ok('hostile sched payloads (string / object / nested / NaN / 1e999 / -1e9 / prototype keys / binary) are normalised or ignored; no server error');

  // 3) privacy: nobody sees another household's draft; pub.plans only reaches the host
  await sleep(300);
  const tokens = [A.token, B.token, P.token, G.token, X.token];
  for (const c of [A, B, P, G, X]) {
    assert.equal(c.state.plans, undefined, c.label + ' must not receive pub.plans');
    for (const s of c.raw) {
      for (const tk of tokens) if (tk !== c.token) assert.ok(!s.includes(tk), c.label + ' received a foreign token');
      if (c !== A) assert.ok(!s.includes(alicePlan), `${c.label} received Alice's raw sched`);
    }
  }
  assert.ok(host.state.plans && host.state.plans.hh.every((h) => 'hems' in h && Array.isArray(h.bat) && Array.isArray(h.shed) && Array.isArray(h.grid)));
  assert.ok(!('plan' in P.me) && !('sched' in P.me) && !('plan' in G.me) && !('loads' in G.me));
  assert.equal(A.state.hems.total, host.state.hems.total);
  ok('no foreign draft / token in any phone payload; pub.plans is host-only; producer / guardian get no household fields');

  // 4) players cannot drive host controls (incl. h:note, which would forge a ticker entry)
  A.send({ t: 'h:note', text: 'HACK' });
  A.send({ t: 'h:next' });
  A.send({ t: 'h:kick', id: B.id });
  A.send({ t: 'h:reset' });
  A.send({ t: 'h:setting', key: 'planSec', value: 20 });
  await sleep(300);
  assert.equal(host.state.phase, 'PLAN');
  assert.ok(host.state.players.some((p) => p.id === B.id));
  assert.ok(!host.state.ticker.some((e) => e.text === 'HACK'));
  assert.equal(host.state.settings.planSec, 600);
  ok('a phone cannot h:note / h:next / h:kick / h:reset / h:setting');

  host.send({ t: 'h:note', text: 'x'.repeat(500) });
  host.send({ t: 'h:note', text: { a: 1 } });
  await sleep(300);
  const notes = host.state.ticker.filter((e) => e.kind === 'host');
  assert.equal(notes.length, 2);
  assert.ok(notes.every((e) => e.text.length <= 140 && Number.isInteger(e.id)));
  ok('facilitator notes are kind=host, capped at 140 chars');

  // 5) kicked mid-PLAN keeps talking; late joiner (pending) cannot plan
  host.send({ t: 'h:kick', id: X.id });
  await sleep(250);
  X.send({ t: 'sched', ev0: 1, ev1: 2, laundry: 0, bat: [1, 1, 1, 1] });
  await sleep(250);
  assert.ok(X.errs.some((e) => e.fatal && e.gone), JSON.stringify(X.errs));
  assert.equal(host.state.actors.find((a) => a.id === X.id).human, false, 'the kicked seat is a bot now');
  const L = await join('Late', 'HOUSEHOLD');
  await until(() => L.me && L.me.pending, 2000, 'late pending');
  L.send({ t: 'sched', ev0: 1, ev1: 2, laundry: 0, bat: [1, 1, 1, 1] });
  await sleep(200);
  assert.ok(L.errs.some((e) => /next level/.test(e.msg)) && !('plan' in L.me));
  ok('kicked player gets the fatal "removed" error; late joiner is pending and has no plan');

  // 6) lock-in: after CLEARING the plan is frozen and the battery ends where it was planned
  P.send({ t: 'autofit' });
  host.send({ t: 'h:next' });
  await until(() => host.state.phase === 'CLEARING', 5000, 'CLEARING');
  const before = JSON.stringify(A.me.sched);
  A.send({ t: 'sched', ev0: 0, ev1: 1, laundry: 2, bat: [1, 1, 1, 1] });
  await sleep(250);
  assert.ok(A.errs.some((e) => e.msg === 'Not now'));
  assert.equal(JSON.stringify(A.me.sched), before);
  assert.equal(A.me.soc, A.me.plan.socEnd);
  const ids = host.state.ticker.map((e) => e.id);
  assert.ok(ids.every((x, i) => Number.isInteger(x) && (i === 0 || x < ids[i - 1])), 'ticker ids: ' + ids);
  ok('sched during CLEARING is refused and the plan stays; soc == plan.socEnd; ticker ids are strictly decreasing ints');

  // 7) h:replayRoles returns to LOBBY with replayLevel set, and Level 1 Guardian can switch role
  host.send({ t: 'h:replayRoles', level: 1 });
  await until(() => host.state.phase === 'LOBBY' && host.state.replayLevel === 1, 3000, 'replayRoles lobby');
  host.send({ t: 'h:next' });
  await until(() => host.state.phase === 'BRIEF' && host.state.level === 1, 3000, 'L1 brief after replayRoles');
  G.send({ t: 'role', role: 'HOUSEHOLD' });
  await until(() => G.me && G.me.role === 'HOUSEHOLD', 2000, 'L1 guardian switched to HOUSEHOLD');
  ok('h:replayRoles returns to LOBBY and Level 1 Guardian can switch to HOUSEHOLD');

  assert.ok(await alive());
  assert.ok(!/Error/.test(srvErr), 'server stderr: ' + srvErr.slice(0, 400));
  ok('server never logged an exception');
  console.log(`\n${n} wire tests passed`);
} catch (e) {
  console.error('  ✗', e.message);
  if (srvErr) console.error('server stderr:', srvErr.slice(0, 800));
  process.exitCode = 1;
} finally {
  srv.kill();
}
