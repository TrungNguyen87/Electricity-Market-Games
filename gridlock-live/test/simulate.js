// End-to-end: real server process, real WebSockets, 1 host + 7 phones playing all 4 levels.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const PORT = 4100 + Math.floor(Math.random() * 500);
const srv = spawn('node', ['server/server.js'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = `ws://127.0.0.1:${PORT}/ws`;

function client(label) {
  const c = { label, ws: null, state: null, me: null, errs: [], token: null, id: null };
  c.open = () =>
    new Promise((res) => {
      c.ws = new WebSocket(url);
      c.ws.on('open', res);
      c.ws.on('message', (raw) => {
        const m = JSON.parse(raw);
        if (m.t === 'state') { c.state = m.pub; c.me = m.me; }
        if (m.t === 'welcome') { c.token = m.token; c.id = m.id; }
        if (m.t === 'host:ok') { c.code = m.code; c.hostToken = m.hostToken; }
        if (m.t === 'err') c.errs.push(m.msg);
      });
    });
  c.send = (o) => c.ws.send(JSON.stringify(o));
  return c;
}
async function until(fn, ms = 20000, what = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await sleep(40); }
  throw new Error('timeout waiting for ' + what);
}

let failed = false;
try {
  await until(() => true);
  await sleep(600);
  const host = client('host');
  await host.open();
  host.send({ t: 'host:create' });
  await until(() => host.code, 3000, 'room');
  const code = host.code;
  assert.match(code, /^[A-Z]{4}$/);

  const roles = ['HOUSEHOLD', 'HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'PRODUCER', 'GUARDIAN'];
  const phones = [];
  for (let i = 0; i < roles.length; i++) {
    const p = client('p' + i);
    await p.open();
    p.send({ t: 'join', code, name: 'Bot' + i, role: roles[i] });
    phones.push(p);
  }
  await until(() => host.state && host.state.players.length === 7, 3000, '7 players');
  console.log('  ✓ 7 phones joined room', code);

  // security: a player socket cannot drive host controls
  phones[0].send({ t: 'h:next' });
  await sleep(300);
  assert.equal(host.state.phase, 'LOBBY', 'player must not be able to start the game');
  console.log('  ✓ players cannot use host commands');

  // wrong code
  const stray = client('stray'); await stray.open(); stray.send({ t: 'join', code: 'ZZZZ', name: 'x' });
  await until(() => stray.errs.length, 2000, 'bad code error');
  console.log('  ✓ unknown room code rejected');

  assert.equal(host.state.settings.auto, false, 'auto-advance defaults to false');
  host.send({ t: 'h:setting', key: 'auto', value: true });
  host.send({ t: 'h:setting', key: 'planSec', value: 20 });
  host.send({ t: 'h:setting', key: 'liveSlotSec', value: 6 });
  host.send({ t: 'h:setting', key: 'intradaySec', value: 15 });
  host.send({ t: 'h:setting', key: 'gopacsSec', value: 15 });
  host.send({ t: 'h:next' }); // start
  await until(() => host.state.phase === 'BRIEF' && host.state.level === 1, 3000, 'level 1 brief');

  const act = (p, o) => p.send(o);
  const by = (r) => phones.filter((p, i) => roles[i] === r);
  const batPhone = by('HOUSEHOLD')[2]; // the third household plays with the battery at level 1 (UI v2 wire protocol)
  let lateJoined = false;
  const everyone = () => (lateJoined && lateJoined.me && !lateJoined.me.pending ? [...phones, lateJoined] : phones);
  let reconnectDone = false;
  const seen = new Set();

  for (let level = 1; level <= 4; level++) {
    await until(() => host.state.phase === 'BRIEF' && host.state.level === level, 5000, `L${level} brief`);
    host.send({ t: 'h:next' });
    await until(() => host.state.phase === 'PLAN', 3000, 'PLAN');
    seen.add('PLAN');
    await sleep(150);
    // smart household spreads loads across cheap slots while phones[1] stays naive, producers auto-fit, guardian predicts
    if (level !== 2) {
      act(by('HOUSEHOLD')[0], { t: 'sched', ev0: 2, ev1: 0, laundry: 1 });
      by('PRODUCER').forEach((p) => act(p, { t: 'autofit' }));
      act(by('GUARDIAN')[0], { t: 'predict', slot: 3 });
    }
    await sleep(200);
    if (level !== 2) assert.ok(phones[0].me.est !== undefined && phones[0].me.est < phones[0].me.naive, 'smart household sees savings');
    else assert.equal(phones[0].me.sched.hems, 'trader', 'level 2 plan is prepared automatically');
    if (level === 1) {
      // ── UI v2: battery + Meterkast fuse over the wire ──
      const hh = batPhone;
      assert.equal(hh.me.fuseMax, 3, 'me.fuseMax is sent to households');
      assert.deepEqual(hh.me.sched.bat, [0, 0, 0, 0], 'a fresh plan already carries bat zeros');
      // A) An overloaded plan trips the fuse, preserves the prior plan, and cuts power.
      const previous = JSON.stringify(hh.me.sched);
      act(hh, { t: 'sched', ev0: 2, ev1: 1, laundry: 2, bat: [-1, 0, 1, -1], hems: null });
      await until(() => hh.me.fuseTrip, 3000, 'fuse trip echoed back');
      assert.deepEqual(hh.me.fuseTrip, { slot: 2, attempt: 4 });
      assert.equal(JSON.stringify(hh.me.sched), previous);
      assert.deepEqual(hh.me.loads, [0, 0, 0, 0]);
      assert.ok(hh.errs.length > 0, 'overload reports an error');
      act(hh, { t: 'fuse:reset' });
      await until(() => !hh.me.fuseTrip, 3000, 'manual fuse reset');
      assert.deepEqual(hh.me.loads, hh.me.plan.grid);
      hh.errs.length = 0;
      console.log('  ✓ overload trips fuse, preserves plan, cuts power and resets over WebSocket');
      // B) a stale OLD-style message (no bat, no hems) still works and resets the battery plan
      act(hh, { t: 'sched', ev0: 2, ev1: 1, laundry: 2 });
      await until(() => hh.me.sched.ev[0] === 2 && hh.me.sched.ev[1] === 1 && hh.me.sched.laundry === 2, 3000, 'old-style sched applied');
      assert.deepEqual(hh.me.sched.bat, [0, 0, 0, 0]);
      assert.deepEqual(hh.me.plan.bat, [0, 0, 0, 0]);
      assert.deepEqual(hh.me.loads, [1, 2, 3, 1]);
      assert.equal(hh.errs.length, 0, 'old-style message is not an error: ' + hh.errs);
      console.log('  ✓ stale old-style {t:"sched",ev0,ev1,laundry} still works (bat defaults to zeros)');
      // C) malformed bat / hems from a hostile client are normalised, not rejected, and never crash the server
      act(hh, { t: 'sched', ev0: 2, ev1: 1, laundry: 2, bat: [-1, 'x', {}, 1], hems: 'evil' });
      await until(() => hh.me.sched.bat[0] === -1, 3000, 'malformed bat normalised');
      assert.deepEqual(hh.me.sched.bat, [-1, 0, 0, 1]);
      assert.equal(hh.me.sched.hems, null);
      act(hh, { t: 'sched', ev0: 2, ev1: 1, laundry: 2, bat: 'nope', hems: { x: 1 } });
      await until(() => hh.me.sched.bat[0] === 0, 3000, 'non-array bat becomes zeros');
      assert.equal(hh.errs.length, 0);
      console.log('  ✓ malformed bat/hems over the wire are normalised (no error, no crash)');
      // D) the plan we actually play with for the rest of the day
      act(hh, { t: 'sched', ev0: 2, ev1: 1, laundry: 2, bat: [-1, 1, 0, -1], hems: 'price' });
      await until(() => hh.me.sched.hems === 'price', 3000, 'final bat plan');
    }
    // mid-game reconnect of a phone using its token
    if (level === 2 && !reconnectDone) {
      const p = phones[1];
      p.ws.terminate();
      await sleep(200);
      const q = client('re'); await q.open();
      q.send({ t: 'join', code, name: 'whatever', token: p.token });
      await until(() => q.me && q.me.id === p.id, 3000, 'reconnect same identity');
      phones[1] = q; q.token = p.token;
      reconnectDone = true;
      console.log('  ✓ phone reconnected with token and kept its identity');
    }
    if (level === 3 && !lateJoined) {
      const l = client('late'); await l.open();
      l.send({ t: 'join', code, name: 'Latecomer' });
      await until(() => l.me && l.me.pending, 3000, 'pending late joiner');
      act(l, { t: 'assist' });
      lateJoined = l;
      console.log('  ✓ late joiner is held until next level');
    }
    everyone().forEach((p) => act(p, { t: 'lock', v: true }));
    await until(() => host.state.phase === 'CLEARING', 5000, 'CLEARING');
    seen.add('CLEARING');
    assert.equal(host.state.market.final, true);
    if (level === 1) {
      const hh = batPhone;
      await until(() => hh.state.phase === 'CLEARING' && hh.me.soc === 1, 3000, 'battery ends the day where the plan left it');
      const fuse = host.state.ticker.find((e) => e.kind === 'fuse');
      assert.ok(fuse, 'ticker reports the tripped Meterkast');
      assert.ok(Number.isInteger(fuse.id) && fuse.slot === 2 && fuse.amount === 1 && fuse.actor === hh.me.name, JSON.stringify(fuse));
      const ids = host.state.ticker.map((e) => e.id);
      assert.ok(ids.every((x, i) => i === 0 || x < ids[i - 1]), 'ticker ids strictly decrease newest-first: ' + ids);
      assert.deepEqual(host.state.hems, { price: 1, self: 0, trader: 0, manual: 2, total: 3 });
      const row = host.state.plans.hh.find((x) => x.id === hh.id);
      assert.equal(row.hems, 'price');
      assert.deepEqual(row.bat, [-1, 1, 0, -1]);
      assert.equal(hh.state.plans, undefined, 'plans stay host-only');
      assert.deepEqual(hh.state.hems, host.state.hems, 'phones get the HEMS counts too');
      console.log('  ✓ day-ahead: fuse ticker entry (kind/slot/amount/id), pub.hems counts, plans.hh hems+bat, soc = socEnd');
    }
    host.send({ t: 'h:next' });

    if (level >= 3) {
      await until(() => host.state.phase === 'INTRADAY', 3000, 'INTRADAY');
      seen.add('INTRADAY');
      await sleep(200);
      // any producer with a hole buys the cheapest listing
      for (const p of by('PRODUCER')) {
        const holes = p.me.holes || [];
        holes.forEach((h, s) => {
          if (h > 0) {
            const l = host.state.listings.filter((x) => x.slot === s).sort((a, b) => a.price - b.price)[0];
            if (l) act(p, { t: 'buy', id: l.id });
          }
        });
      }
      act(by('GUARDIAN')[0], { t: 'prebuy', slot: 3 });
      await sleep(200);
      everyone().forEach((p) => act(p, { t: 'lock', v: true }));
    }
    if (level === 4) {
      await until(() => ['GOPACS', 'LIVE'].includes(host.state.phase), 5000, 'GOPACS/LIVE');
      if (host.state.phase === 'GOPACS') {
        seen.add('GOPACS');
        act(by('GUARDIAN')[0], { t: 'bounty', v: 100 });
        await sleep(200);
        everyone().forEach((p) => act(p, { t: 'lock', v: true }));
      }
    }
    if (level >= 2) {
      await until(() => host.state.phase === 'LIVE', 8000, 'LIVE');
      seen.add('LIVE');
      let helped = 0;
      const t0 = Date.now();
      while (host.state.phase === 'LIVE' && Date.now() - t0 < 40000) {
        const lv = host.state.live;
        if (lv && lv.active && Math.abs(lv.res) >= 1) {
          for (const p of [...by('PRODUCER'), ...by('HOUSEHOLD')]) { act(p, { t: 'assist' }); helped++; }
        }
        await sleep(120);
        if (level === 2 && host.state.phase === 'LIVE') {
          const current = host.state.live.slot;
          host.send({ t: 'h:next' });
          await until(() => host.state.phase !== 'LIVE' || host.state.live.slot !== current, 3000, 'next live slot');
        }
      }
      assert.ok(host.state.slotLog.length === 4, 'all 4 slots settled, got ' + host.state.slotLog.length);
      console.log(`  ✓ level ${level} live delivery done (${helped} assist taps, ${host.state.slotLog.filter((s) => s.blackout).length} blackouts)`);
    }
    await until(() => host.state.phase === 'RESULTS', 8000, 'RESULTS');
    seen.add('RESULTS');
    assert.ok(Object.keys(host.state.results).length >= 3);
    for (const p of phones) assert.ok(Number.isFinite(p.me.total), 'finite totals');
    if (level === 1) {
      const h = phones[0];
      assert.ok(h.state.results[h.id].stars >= 2, 'smart household earned stars at L1');
      const r = batPhone.state.results[batPhone.id];
      assert.equal(r.fuseTrips, 1, 'results report the fuse trip');
      assert.ok(r.notes.some((n) => /^Battery:/.test(n)) && r.notes.some((n) => /Fuse trips: 1/.test(n)), r.notes.join(' | '));
      assert.equal(h.state.results[h.id].fuseTrips, 0);
    }
    console.log(`  ✓ level ${level} complete: ${host.state.levelName}`);
    host.send({ t: 'h:next' });
  }
  await until(() => host.state.phase === 'FINAL', 5000, 'FINAL');
  for (const ph of ['PLAN', 'CLEARING', 'INTRADAY', 'LIVE', 'RESULTS']) assert.ok(seen.has(ph), 'saw ' + ph);
  assert.ok(lateJoined.me && !lateJoined.me.pending, 'late joiner became a full player');
  console.log('  ✓ reached FINAL; phases seen:', [...seen].join(', '));

  host.send({ t: 'h:reset' });
  await until(() => host.state.phase === 'LOBBY', 3000, 'reset');
  console.log('  ✓ host reset back to lobby');

  // host resume after refresh
  const h2 = client('host2'); await h2.open();
  h2.send({ t: 'host:resume', code, hostToken: host.hostToken });
  await until(() => h2.state && h2.state.code === code, 3000, 'host resume');
  const h3 = client('host3'); await h3.open();
  h3.send({ t: 'host:resume', code, hostToken: 'nope' });
  await until(() => h3.errs.length, 3000, 'bad host token');
  console.log('  ✓ host can resume; wrong host token is refused');
  console.log('\nsimulate: ALL GOOD');
} catch (e) {
  failed = true;
  console.error('\nsimulate FAILED:', e.stack || e.message);
}
srv.kill();
process.exit(failed ? 1 : 0);
