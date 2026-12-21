import assert from 'node:assert/strict';
import { Game, LEVEL2_RULE_KEYS, LEVEL2_ROUNDS } from '../server/engine.js';

function game(roles, enabled = []) {
  const g = new Game('TEST', 'host');
  for (const key of LEVEL2_RULE_KEYS) g.settings[key] = false;
  roles.forEach((role, i) => g.addPlayer(`Player ${i}`, role));
  g.start();
  for (const key of enabled) g.settings[key] = true;
  g.jumpToLevel(2);
  g.advance();
  g.advance();
  g.advance();
  return g;
}

function test(name, fn) {
  fn();
  console.log(`  ✓ ${name}`);
}

test('Round 1 is the default and presets match their rules', () => {
  const fresh = new Game('TEST', 'host');
  assert.equal(fresh.settings.l2Round, 1);
  for (const round of [1, 2, 3]) {
    assert.equal(fresh.setLevel2Round(round), true);
    for (const key of LEVEL2_RULE_KEYS) assert.equal(fresh.settings[key], LEVEL2_ROUNDS[round][key]);
  }
  assert.equal(fresh.setLevel2Round(4), false);
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  for (const key of LEVEL2_RULE_KEYS) assert.equal(g.settings[key], false);
  assert.equal(g.L.live.end - g.L.live.started, 30000);
});

test('balanced Morning lasts eight seconds; shifted demand keeps the full slot', () => {
  const calm = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  calm.advance();
  assert.equal(calm.L.live.end - calm.L.live.started, 8000);
  const changed = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  changed.L.hh[0].liveShift[1] = 1;
  changed.advance();
  assert.equal(changed.L.live.end - changed.L.live.started, 30000);
});

test('dispatch wave queues simultaneous orders and settles in arrival order', () => {
  const g = game(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Overshoot', 'l2Scarcity', 'l2Reserve']);
  assert.equal(g.shiftLiveLoad(g.L.hh[0]), null);
  const lv = g.L.live;
  const intent = { slot: lv.slot, revision: lv.revision, direction: 'down' };
  const now = Date.now();
  assert.equal(g.queueLiveAction(g.L.prod[0], 'assist', intent, now), null);
  assert.equal(g.queueLiveAction(g.L.hh[1], 'shift', intent, now + 1), null);
  assert.match(g.queueLiveAction(g.L.hh[1], 'shift', intent, now + 2), /already queued/);
  assert.equal(lv.res, 1);
  assert.equal(g.advance(now + 2), false);
  g.tick(now + 2499);
  assert.equal(lv.res, 1);
  g.tick(now + 2500);
  assert.equal(lv.res, -1);
  assert.equal(g.L.hh[1].liveHelp, 0);
  assert.match(g.privateView(g.L.hh[1].id).dispatchResult.text, /OVERSHOOT/);
  assert.equal(g.L.drama.overshoots.length, 1);
});

test('pause freezes a dispatch wave and a late action gets its full window', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Overshoot']);
  const lv = g.L.live;
  lv.end = Date.now() + 100;
  g.deadline = lv.end;
  assert.equal(g.queueLiveAction(g.L.hh[0], 'shift', { slot: 0, revision: lv.revision, direction: 'down' }), null);
  assert.equal(lv.end, lv.dispatch.end);
  g.pause(true);
  g.tick(Date.now() + 10000);
  assert.ok(lv.dispatch);
  assert.equal(lv.res, 1);
  g.pause(false);
  assert.ok(lv.dispatch.end - Date.now() > 2000);
  g.tick(lv.dispatch.end);
  assert.equal(lv.res, 0);
});

test('co-guardians queue independently and share the same reserve pool', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN', 'GUARDIAN'], ['l2Overshoot', 'l2Reserve']);
  const guards = [...g.L.actors.values()].filter((a) => a.role === 'GUARDIAN');
  assert.equal(guards.length, 2);
  const now = Date.now();
  for (const guard of guards) assert.equal(g.queueLiveAction(guard, 'reserve', null, now), null);
  assert.ok(guards.every((guard) => g.privateView(guard.id).dispatchQueued));
  g.tick(now + 2500);
  assert.equal(g.L.guardian.reserveUsed[0], 2);
  assert.ok(guards.every((guard) => g.privateView(guard.id).dispatchResult));
  const names = g.ticker.filter((entry) => entry.kind === 'reserve').map((entry) => entry.actor);
  assert.ok(guards.every((guard) => names.includes(guard.name)));
});

test('escalating preserves roles and replaces the previous Level 2 score', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  g.setLevel2Round(1);
  const roles = [...g.players.values()].map((p) => p.role);
  for (let i = 0; i < 4; i++) g.advance();
  assert.equal(g.phase, 'RESULTS');
  assert.ok([...g.players.values()].some((p) => p.lastResult && p.lastResult.level === 2));
  assert.equal(g.escalateLevel2(), true);
  assert.equal(g.phase, 'BRIEF');
  assert.equal(g.settings.l2Round, 2);
  assert.deepEqual([...g.players.values()].map((p) => p.role), roles);
  assert.ok([...g.players.values()].every((p) => !p.lastResult));
});

test('scarcity pay depends on supply-demand deviation, not the clock', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Scarcity']);
  const s = g.L.live.slot;
  assert.equal(g.livePay(0, false, s), 40);
  assert.equal(g.livePay(1, false, s), 90);
  assert.equal(g.livePay(2, false, s), 160);
  const pay = g.livePay(-2, true, s);
  g.L.live.end += 20000;
  assert.equal(g.livePay(-2, true, s), pay);
  assert.equal(pay, 160 + g.L.da.price[s]);
});

test('simultaneous stale actions can overshoot once without a balancing payout', () => {
  const g = game(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Overshoot']);
  const [first, second] = g.L.hh;
  const producer = g.L.prod[0];
  assert.equal(g.shiftLiveLoad(first), null);
  assert.equal(g.L.live.res, 1);
  const intent = { slot: 0, revision: g.L.live.revision, direction: 'down' };
  assert.equal(g.assist(producer, intent), null);
  assert.equal(g.L.live.res, 0);
  const old = second.ledger.regulation;
  const option = g.liveLoadOptions(second, false)[0];
  assert.ok(option);
  assert.equal(g.shiftLiveLoad(second, intent), null);
  assert.equal(g.L.live.res, -1);
  assert.equal(second.ledger.regulation - old, g.L.da.price[option.from] - g.L.da.price[option.to]);
  assert.equal(second.liveHelp, 0);
  assert.ok(g.shiftLiveLoad(second, intent));
  assert.ok(g.assist(producer, { ...intent, slot: 1 }));
  assert.equal(g.reserve(g.L.guardian), null);
  assert.equal(g.ticker.find((entry) => entry.kind === 'reserve').direction, 'up');
});

test('old or duplicate live orders cannot be replayed', () => {
  const g = game(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Overshoot']);
  const intent = { slot: 0, revision: g.L.live.revision, direction: 'down' };
  assert.equal(g.shiftLiveLoad(g.L.hh[0], intent), null);
  g.L.live.snapshots.get(intent.revision).invalidatedAt = Date.now() - 1001;
  const before = g.L.live.res;
  assert.match(g.shiftLiveLoad(g.L.hh[1], intent), /out of date/);
  assert.equal(g.L.live.res, before);
  g.advance();
  assert.match(g.assist(g.L.prod[0], intent), /out of date/);
});

test('shared reserve is limited to two for the day and charges exactly €150 per use', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN', 'GUARDIAN'], ['l2Reserve']);
  const actors = [...g.L.actors.values()];
  assert.equal(g.reserve(g.L.guardian), null);
  assert.equal(actors.reduce((n, a) => n + a.ledger.sharedReserve, 0), -150);
  assert.ok(actors.every((a) => a.ledger.sharedReserve < 0));
  assert.equal(g.publicView().live.reserveLeft, 1);
  g.advance();
  g.advance();
  assert.equal(g.reserve(g.L.guardian), null);
  assert.equal(g.publicView().live.reserveLeft, 0);
  assert.match(g.reserve(g.L.guardian), /used up/);
  assert.equal(actors.reduce((n, a) => n + a.ledger.sharedReserve, 0), -300);
  g.advance();
  g.advance();
  const [lead, co] = [g.L.guardian, g.L.coGuardians[0]];
  assert.equal(g.L.results[co.id].net - g.L.results[lead.id].net, co.ledger.sharedReserve - lead.ledger.sharedReserve);
});

test('a CPU guardian conserves limited reserves for the blackout-risk storm at different group sizes', () => {
  for (const n of [1, 2, 5, 10]) {
    const g = game([...Array(n).fill('HOUSEHOLD'), 'PRODUCER'], ['l2Reserve']);
    let lv = g.L.live;
    g.tick(lv.started + 15000);
    assert.equal(g.publicView().live.reserveLeft, 2);
    g.advance();
    g.advance();
    lv = g.L.live;
    g.tick(lv.started + 15000);
    assert.equal(g.publicView().live.reserveLeft, 1);
    g.tick(lv.end);
    assert.equal(g.L.slotLog[2].blackout, false);
  }
});

test('hidden reserves redact other players on the host screen but preserve own information', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Hidden']);
  const view = g.publicView();
  assert.equal(view.plans.hh[0].soc, undefined);
  assert.equal(view.plans.prod[0].gas, undefined);
  assert.equal(view.plans.prod[0].fleet.gas, undefined);
  assert.equal(g.privateView(g.L.hh[0].id).soc, 2);
  assert.ok(Array.isArray(g.privateView(g.L.prod[0].id).gas));
});

test('night surplus incurs a penalty and evening battery reduces the real bill and demand', () => {
  const g = game(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], ['l2Evening']);
  const p = g.L.prod[0];
  const h = g.L.hh[0];
  g.advance();
  assert.equal(p.ledger.imbalance, -40);
  g.advance();
  g.advance();
  const before = h.ledger.da;
  const res = g.L.live.res;
  assert.equal(g.useEveningBattery(h), null);
  assert.equal(h.ledger.da - before, g.L.da.price[3]);
  assert.equal(g.L.live.res, res + 1);
  assert.equal(h.soc, 1);
  assert.match(g.useEveningBattery(h), /No battery or evening load/);
});
