import assert from 'node:assert/strict';
import { Game, clearSlot, allocate, NAIVE, SMART, CROWD, COST, GAS_FUEL, STANDBY, SOC_CAP, FUSE_MAX, BAT_START, TICKER_KINDS, householdPlan, fleetFor } from '../server/engine.js';

let passed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
    console.log('  ✓', name);
  } catch (e) {
    console.error('  ✗', name, '\n   ', e.message);
    process.exitCode = 1;
  }
};

function room(roles) {
  const g = new Game('TEST', 'h');
  roles.forEach((r, i) => g.addPlayer('P' + i, r));
  g.start();
  return g;
}
const go = (g, ph) => {
  let guard = 0;
  while (g.phase !== ph && guard++ < 20) g.advance();
  assert.equal(g.phase, ph);
};

console.log('allocation & clearing');
t('allocate is pro-rata and sums exactly', () => {
  const r = allocate([{ key: 'a', units: 3 }, { key: 'b', units: 3 }, { key: 'c', units: 1 }], 4);
  assert.equal(r.a + r.b + r.c, 4);
  assert.ok(r.a >= 1 && r.b >= 1);
});
t('merit order: renewables first, gas sets price, import last', () => {
  const offers = [
    { pid: 'p', tech: 'solar', units: 3 },
    { pid: 'p', tech: 'wind', units: 1 },
    { pid: 'p', tech: 'gas', units: 3 },
  ];
  assert.equal(clearSlot(3, offers).price, COST.solar);
  assert.equal(clearSlot(4, offers).price, COST.wind);
  assert.equal(clearSlot(5, offers).price, COST.gas);
  assert.equal(clearSlot(8, offers).price, COST.import);
  assert.equal(clearSlot(8, offers).stack.import, 1);
  assert.equal(clearSlot(0, offers).price, 0);
});

console.log('level 1 - day ahead');
t('public fuel cost matches the engine ledger rule', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER']);
  assert.equal(g.publicView().rules.gasFuel, GAS_FUEL);
});
t('shifting load to the sunny slot cuts the household bill and evening gas dispatch', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const p = g.L.prod[0];
  g.autoFit(p);
  const naiveMk = g.computeMarket();
  assert.equal(naiveMk.price[3], COST.gas, 'naive evening needs gas');
  assert.equal(g.setSched(h, SMART), null);
  g.autoFit(p);
  const mk = g.computeMarket();
  assert.ok(mk.stacks[3].gas.acc < naiveMk.stacks[3].gas.acc, 'evening gas dispatch drops when load leaves');
  assert.ok(mk.stacks[3].gas.acc >= 1 && mk.price[3] === COST.gas, 'evening still dispatches gas');
  assert.equal(mk.price[2], COST.solar);
});
t('EV can charge twice in one slot when the fuse permits it', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  assert.equal(g.setSched(g.L.hh[0], { ev: [2, 2], laundry: 1 }), null);
  assert.equal(g.loadOf(g.L.hh[0], 2), 3);
});
t('under-committed gas leads to imports at the import price', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER']);
  go(g, 'PLAN');
  const mk = g.computeMarket();
  assert.equal(mk.price[3], COST.import);
  assert.ok(mk.gasNeed[3] > 0);
});
t('level 1 completes and banks results + stars', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], SMART);
  g.autoFit(g.L.prod[0]);
  g.predict(g.L.guardian, 3);
  go(g, 'RESULTS');
  const hp = [...g.players.values()].find((p) => p.role === 'HOUSEHOLD');
  assert.ok(hp.lastResult.stars >= 2, 'smart household earns stars: ' + JSON.stringify(hp.lastResult));
  assert.ok(Number.isFinite(hp.total));
  const gp = [...g.players.values()].find((p) => p.role === 'GUARDIAN');
  assert.ok(gp.lastResult.stars >= 1);
});

console.log('level 2 - imbalance');
function toLive(roles, setup) {
  const g = room(roles);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], SMART);
  g.autoFit(g.L.prod[0]);
  go(g, 'RESULTS'); // L1
  g.advance(); // L2 BRIEF
  go(g, 'PLAN');
  if (setup) setup(g);
  return g;
}
t('a storm cloud leaves the producer short in the afternoon and the grid under 50 Hz', () => {
  const g = toLive(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'LIVE');
  assert.equal(g.L.live.slot, 0);
  g.advance(); // night -> morning
  g.advance(); // morning -> afternoon
  assert.equal(g.L.live.slot, 2);
  assert.ok(g.L.live.res < 0, 'short: ' + g.L.live.res);
  assert.ok(g.hzOf(g.L.live.res) < 50);
});
t('producer with committed spare gas can ramp up and earn regulation pay', () => {
  const g = toLive(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'LIVE');
  g.advance();
  g.advance();
  const p = g.L.prod[0];
  const before = p.ledger.regulation;
  const res0 = g.L.live.res;
  assert.equal(g.assist(p), null);
  assert.equal(g.L.live.res, res0 + 1);
  assert.ok(p.ledger.regulation > before);
});
t('guardian reserve costs money and pre-booked reserve is cheaper', () => {
  const g = toLive(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'LIVE');
  g.advance();
  g.advance();
  const gd = g.L.guardian;
  const spent = gd.spent;
  assert.equal(g.reserve(gd), null);
  assert.equal(gd.spent - spent, 150);
});
t('unresolved large imbalance causes a blackout fine for everyone', () => {
  const g = toLive(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'LIVE');
  g.advance();
  g.advance(); // afternoon: res = -2 => 0.4 Hz dev => blackout
  const res = g.L.live.res;
  g.advance(); // settle afternoon w/o action
  const log = g.L.slotLog.find((x) => x.slot === 2);
  assert.ok(Math.abs(log.hz - 50) > 0.15, 'dev ' + log.hz + ' res ' + res);
});
t('bot guardian fixes the grid by itself', () => {
  const g = toLive(['HOUSEHOLD', 'PRODUCER']);
  go(g, 'LIVE');
  g.advance();
  g.advance();
  const lv = g.L.live;
  g.botGuardianTick(lv.started + 15000);
  assert.ok(Math.abs(lv.res) < Math.abs(lv.startRes), 'bot reduced imbalance');
});
t('level 2 prepares safe plans and an unattended storm blackouts at every group size', () => {
  for (const n of [1, 2, 3, 5, 10]) {
    const g = room([...Array(n).fill('HOUSEHOLD'), ...Array(Math.max(1, n - 1)).fill('PRODUCER'), 'GUARDIAN']);
    g.jumpToLevel(2);
    g.advance();
    assert.ok(g.L.hh.every((h) => h.sched.hems === 'trader' && !householdPlan(h.sched).shed.some(Boolean)));
    assert.equal(g.setSched(g.L.hh[0], SMART), 'Level 2 planning is automatic');
    g.advance();
    g.advance();
    for (let slot = 0; slot < 2; slot++) {
      assert.equal(g.L.live.end - g.L.live.started, slot === 1 ? 8000 : 30000);
      g.advance();
    }
    assert.equal(g.L.live.startRes, -2 * n);
    assert.equal(g.L.live.end - g.L.live.started, 30000);
    g.tick(g.L.live.end);
    assert.equal(g.L.slotLog[2].blackout, true);
  }
});
t('level 2 CPU guardian can prevent an unattended blackout', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER']);
  g.jumpToLevel(2);
  go(g, 'LIVE');
  g.advance();
  g.advance();
  const lv = g.L.live;
  g.tick(lv.started + 15000);
  assert.ok(lv.reserveUsedNow > 0);
  g.tick(lv.end);
  assert.equal(g.L.slotLog[2].blackout, false);
});
t('level 2 CPU households and producers do not rescue an unattended human-guardian storm', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  g.settings.cpuHousehold = 3;
  g.settings.cpuProducer = 2;
  g.jumpToLevel(2);
  go(g, 'LIVE');
  g.advance();
  g.advance();
  const lv = g.L.live;
  g.tick(lv.started + 15000);
  assert.equal(lv.res, lv.startRes);
  g.tick(lv.end);
  assert.equal(g.L.slotLog[2].blackout, true);
});
t('level 2 moving a load changes frequency now and the later slot without breaking the fuse', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  g.jumpToLevel(2);
  go(g, 'LIVE');
  const h = g.L.hh[0];
  const committed = structuredClone(h.sched);
  assert.equal(g.L.live.res, 1);
  assert.equal(g.shiftLiveLoad(h), null);
  assert.equal(g.L.live.res, 0);
  assert.deepEqual(h.liveShift, [1, 0, -1, 0]);
  assert.deepEqual(h.sched, committed, 'day-ahead commitment stays intact');
  assert.ok(householdPlan(h.liveSched).grid.every((n) => n <= FUSE_MAX));
  assert.equal(g.shiftLiveLoad(h), 'No flexible load can be moved safely');
  g.advance();
  g.advance();
  assert.equal(g.L.live.startRes, -1, 'less afternoon demand offsets one lost solar brick');
  const before = g.L.live.end;
  assert.equal(g.shiftLiveLoad(h), null);
  assert.equal(g.L.live.res, 0);
  assert.equal(g.L.live.end, before, 'restoring balance does not end the slot early');
  assert.ok(h.liveShift.reduce((a, b) => a + b, 0) === 0);
});
t('level 2 rewards live participation and a blackout-free day rather than the automatic plan', () => {
  const make = () => {
    const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
    g.jumpToLevel(2);
    go(g, 'LIVE');
    return g;
  };
  let g = make();
  assert.equal(g.shiftLiveLoad(g.L.hh[0]), null);
  g.advance();
  g.advance();
  assert.equal(g.assist(g.L.prod[0]), null);
  g.advance();
  g.reserve(g.L.guardian);
  g.advance();
  assert.equal(g.L.results[g.L.hh[0].id].stars, 3);
  assert.equal(g.L.results[g.L.prod[0].id].stars, 3);
  assert.ok(g.L.results[g.L.hh[0].id].notes.includes('Live help actions: 1'));
  g = make();
  g.advance();
  g.advance();
  g.advance();
  g.advance();
  assert.equal(g.L.results[g.L.hh[0].id].stars, 0);
  assert.equal(g.L.results[g.L.prod[0].id].stars, 0);
});

console.log('level 3 - intraday');
function toIntraday(extra) {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN', 'PRODUCER']);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], SMART);
  g.L.prod.forEach((p) => g.autoFit(p));
  go(g, 'RESULTS');
  g.advance();
  go(g, 'RESULTS'); // L2 (no human input needed)
  g.advance();
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], NAIVE); // evening demand => wind needed in the evening
  g.L.prod.forEach((p) => g.autoFit(p));
  if (extra) extra(g);
  go(g, 'INTRADAY');
  return g;
}
t('radar reveals the wind lull, holes appear, FlexCo posts liquidity', () => {
  const g = toIntraday();
  assert.equal(g.level, 3);
  const holes = g.L.prod.reduce((n, p) => n + g.holes(p, 3), 0);
  assert.ok(holes >= 1, 'holes ' + holes);
  assert.ok(g.L.listings.some((l) => l.sellerId === 'flexco' && l.slot === 3));
});
t('buying a brick fixes the hole and moves money', () => {
  const g = toIntraday();
  const p = g.L.prod.find((x) => g.holes(x, 3) > 0);
  const l = g.L.listings.find((x) => x.slot === 3);
  const m0 = p.ledger.intraday;
  assert.equal(g.buy(p, l.id), null);
  assert.equal(p.ledger.intraday, m0 - l.price);
  assert.equal(g.buy(p, l.id), 'Too late - somebody else got it!');
});
t('a producer cannot buy where it has no hole', () => {
  const g = toIntraday();
  const p = g.L.prod[0];
  const l = g.L.listings.find((x) => x.slot === 0) || { id: 'x' };
  // morning/night listings from FlexCo don't exist; craft one
  g.L.listings.push({ id: 'zz', slot: 0, price: 50, sellerId: 'flexco', sellerName: 'x' });
  assert.ok(g.buy(p, 'zz'));
  void l;
});
t('household can sell a battery brick, battery drains', () => {
  const g = toIntraday();
  const h = g.L.hh[0];
  assert.equal(g.list(h, 3, 60), null);
  const p = g.L.prod.find((x) => g.holes(x, 3) > 0);
  const l = g.L.listings.find((x) => x.sellerId === h.id);
  assert.equal(g.buy(p, l.id), null);
  assert.equal(h.soc, 1);
  assert.ok(h.ledger.intraday === 60);
});

t('published listings carry a display tech: battery / solar / wind / gas / flex (renewables are listed before gas)', () => {
  const g = toIntraday();
  const h = g.L.hh[0];
  assert.equal(g.list(h, 3, 60), null);
  const seen = new Set(g.publicView().listings.map((l) => l.tech));
  assert.ok(seen.has('flex'), 'FlexCo robot offer is flex');
  assert.ok(seen.has('battery'), 'household offer is a battery brick');
  // a producer with spare capacity: tech must follow the sale order (solar, then wind, then gas) and never be undefined
  const p = g.L.prod.find((x) => [0, 1, 2, 3].some((s) => g.sellable(x, s) > 0));
  assert.ok(p, 'some producer has a spare brick in some slot');
  const s = [0, 1, 2, 3].find((k) => g.sellable(p, k) > 0);
  const order = ['solar', 'wind', 'gas'];
  let last = -1;
  while (g.sellable(p, s) > 0) {
    assert.equal(g.list(p, s, 90), null);
    const mine = g.L.listings.filter((l) => l.sellerId === p.id && l.slot === s);
    const tech = mine[mine.length - 1].tech;
    assert.ok(order.includes(tech), 'producer tech is solar|wind|gas, got ' + tech);
    assert.ok(order.indexOf(tech) >= last, 'renewables are offered before gas');
    last = order.indexOf(tech);
  }
  for (const l of g.publicView().listings) assert.ok(['battery', 'solar', 'wind', 'gas', 'flex'].includes(l.tech), 'public tech ' + l.tech);
});

console.log('level 4 - congestion');
function toGopacs() {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'GUARDIAN']);
  for (let lvl = 1; lvl <= 3; lvl++) {
    go(g, 'RESULTS');
    g.advance();
  }
  assert.equal(g.level, 4);
  go(g, 'PLAN');
  g.L.hh.forEach((h) => g.setSched(h, CROWD));
  g.L.prod.forEach((p) => g.autoFit(p));
  go(g, 'INTRADAY');
  g.advance();
  return g;
}
t('everyone chasing the sunny slot overloads the East-West pipe', () => {
  const g = toGopacs();
  assert.equal(g.phase, 'GOPACS');
  assert.ok(g.L.gop.total > 0);
});
t('sponge + inject pair resolves congestion and pays the bounty', () => {
  const g = toGopacs();
  const s = g.L.gop.slots.findIndex((x) => x.overload > 0);
  const exp = g.L.gop.slots[s].exporter;
  const sponger = [...g.L.hh, ...g.L.prod].find((a) => a.region === exp && g.gopCapFor(a, s).cap > 0 && g.gopCapFor(a, s).side === 'sponge');
  const injector = [...g.L.hh, ...g.L.prod].find((a) => a.region !== exp && g.gopCapFor(a, s).cap > 0 && g.gopCapFor(a, s).side === 'inject');
  assert.ok(sponger && injector, 'both sides have capacity');
  const spent0 = g.L.guardian.spent;
  assert.equal(g.gop(sponger, s), null);
  assert.equal(g.gop(injector, s), null);
  assert.equal(g.L.gop.slots[s].relief, 1);
  assert.equal(g.L.guardian.spent - spent0, 2 * g.L.gop.bounty);
});
t('unresolved congestion trips the pipe and cuts exporting producers', () => {
  const g = toGopacs();
  g.L.guardian.bounty = 20; // too low for bots
  g.L.gop.bounty = 20;
  g.advance(); // finishGopacs
  assert.ok(g.L.guardian.bursts > 0);
  assert.ok(g.L.prod.some((p) => p.cut.some((c) => c > 0)));
});
t('whole 4-level game finishes without NaN money', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  let guard = 0;
  while (g.phase !== 'FINAL' && guard++ < 200) g.advance();
  assert.equal(g.phase, 'FINAL');
  for (const p of g.players.values()) assert.ok(Number.isFinite(p.total));
});
t('late joiners are pending until the next level', () => {
  const g = room(['HOUSEHOLD']);
  const late = g.addPlayer('Late', 'PRODUCER');
  assert.equal(late.pending, true);
  go(g, 'RESULTS');
  g.advance();
  assert.equal(late.pending, false);
  assert.ok(g.L.prod.some((p) => p.id === late.id));
});


// ════════════════════════ UI v2: battery + Meterkast fuse + HEMS ════════════════════════
// small seeded PRNG so the fuzz tests are reproducible
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const legacyLoad = (sc, s) => 1 + sc.ev.filter((x) => x === s).length + (sc.laundry === s ? 1 : 0);
const randLegal = (R, withBat = true) => {
  const e0 = Math.floor(R() * 4);
  let e1 = Math.floor(R() * 4);
  if (e1 === e0) e1 = (e1 + 1 + Math.floor(R() * 3)) % 4;
  const sc = { ev: [e0, e1], laundry: Math.floor(R() * 4) };
  if (withBat) {
    sc.bat = [0, 0, 0, 0].map(() => Math.floor(R() * 3) - 1);
    sc.hems = [null, 'price', 'self', 'trader'][Math.floor(R() * 4)];
  }
  return sc;
};
const randSafe = (R) => {
  let sc;
  do { sc = randLegal(R); } while (householdPlan(sc).shed.some(Boolean) || householdPlan(sc).blocked.some(Boolean));
  return sc;
};
const BANNED = /EPEX|ETPA|BRP|Balance Responsible|merit order|imbalance settlement|redispatch|congestion management|FCR|aFRR|IDCONS|unit commitment|marginal clearing|Regeltoestand|day-ahead|TenneT|aggregator|\bpipe\b/i;

console.log('household plan (battery + fuse)');
t('constants: FUSE_MAX=3, BAT_START=SOC_CAP=2', () => {
  assert.equal(FUSE_MAX, 3);
  assert.equal(SOC_CAP, 2);
  assert.equal(BAT_START, SOC_CAP);
});
t('householdPlan without bat/hems equals the legacy load formula for every legal EV/laundry plan', () => {
  let n = 0;
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++) {
      if (a === b) continue;
      for (let l = 0; l < 4; l++) {
        const sc = { ev: [a, b], laundry: l };
        const p = householdPlan(sc);
        for (let s = 0; s < 4; s++) assert.equal(p.grid[s], legacyLoad(sc, s), JSON.stringify(sc));
        assert.deepEqual(p.bat, [0, 0, 0, 0]);
        assert.deepEqual(p.shed, [false, false, false, false]);
        assert.deepEqual(p.blocked, [false, false, false, false]);
        assert.deepEqual(p.attempt, p.grid);
        assert.equal(p.socEnd, BAT_START);
        n++;
      }
    }
  assert.equal(n, 48);
});
t("bots' NAIVE / SMART scheds (no bat/hems keys) give byte-identical loads through Game.loadOf", () => {
  const g = room(['HOUSEHOLD']);
  for (const sc of [NAIVE, SMART]) {
    const h = { sched: structuredClone(sc) };
    assert.ok(!('bat' in h.sched) && !('hems' in h.sched));
    for (let s = 0; s < 4; s++) assert.equal(g.loadOf(h, s), legacyLoad(sc, s));
  }
  assert.deepEqual(householdPlan(NAIVE).grid, [2, 1, 1, 3]);
  assert.deepEqual(householdPlan(SMART).grid, [2, 2, 2, 1]);
  assert.deepEqual(householdPlan(CROWD).grid, [1, 2, 3, 1]);
});
t('householdPlan is defensive: undefined / null / junk / short / non-array bat all behave like "no battery"', () => {
  const ev = [2, 1];
  const base = householdPlan({ ev, laundry: 2 }).grid;
  for (const bat of [undefined, null, 'abc', 7, {}, [], [1], [1, 1, 1], [1, 1, 1, 1, 1], () => 1]) {
    const p = householdPlan({ ev, laundry: 2, bat });
    assert.deepEqual(p.grid, base, 'bat=' + String(bat));
    assert.deepEqual(p.bat, [0, 0, 0, 0]);
  }
  for (const sc of [undefined, null, {}, 'x', 5, { ev: 'nope' }]) {
    const p = householdPlan(sc);
    assert.deepEqual(p.grid, [1, 1, 1, 1]);
    assert.equal(p.socEnd, BAT_START);
  }
});
t('a request that would push the house to 4/3 bricks is SHED (cancelled), not applied', () => {
  const p = householdPlan({ ev: [2, 1], laundry: 2, bat: [-1, 0, 1, 0] });
  assert.equal(p.shed[2], true);
  assert.equal(p.attempt[2], 4, 'the UI shows 4/3 CLACK');
  assert.equal(p.grid[2], 0, 'a tripped fuse supplies no power');
  assert.equal(p.bat[2], 0);
  assert.equal(p.socEnd, 1, 'a cancelled charge never fills the battery');
  assert.deepEqual(p.shed.filter(Boolean).length, 1);
});
t('charging when the battery is already full is BLOCKED (not shed); it starts full', () => {
  const p = householdPlan({ ev: [0, 1], laundry: 3, bat: [1, 0, 0, 0] });
  assert.equal(p.blocked[0], true);
  assert.equal(p.shed[0], false);
  assert.equal(p.bat[0], 0);
  assert.deepEqual(p.soc, [2, 2, 2, 2]);
});
t('SoC walks 2 -> 1 -> 0 and stays within 0..2; discharging an empty battery is BLOCKED', () => {
  const p = householdPlan({ ev: [0, 1], laundry: 2, bat: [-1, -1, -1, -1] });
  assert.deepEqual(p.bat, [-1, -1, 0, 0]);
  assert.deepEqual(p.blocked, [false, false, true, true]);
  assert.deepEqual(p.soc, [1, 0, 0, 0]);
  assert.equal(p.socEnd, 0);
  assert.deepEqual(p.grid, [1, 1, 2, 1], 'two bricks of discharge worked; the blocked ones leave the full base draw (2 in the afternoon)');
  // a discharge followed by a charge refills it
  const q = householdPlan({ ev: [3, 3 - 1], laundry: 3, bat: [-1, 1, 0, 0] });
  assert.deepEqual(q.soc, [1, 2, 2, 2]);
});
t('discharging in the evening cuts the evening bill; charging in the cheap slot costs a little there', () => {
  const price = [10, 0, 0, 90]; // night, morning, afternoon, evening
  const bill = (pl) => pl.grid.reduce((n, g, s) => n + g * price[s], 0);
  const idle = householdPlan(NAIVE); // everything at 6pm: EV + laundry => 3 bricks
  const used = householdPlan({ ...NAIVE, bat: [0, 0, 0, -1] });
  assert.equal(used.grid[3], idle.grid[3] - 1);
  assert.equal(bill(idle) - bill(used), 90);
  const cycle = householdPlan({ ...NAIVE, bat: [-1, 1, 0, -1] }); // dodge the night, refill at 0 EUR, dodge the evening
  assert.deepEqual(cycle.soc, [1, 2, 2, 1]);
  assert.ok(bill(cycle) < bill(used), 'the full cycle beats a single discharge');
});
t('plan invariants (3000 seeded random legal plans): grid 0..3, soc 0..2, no NaN, attempt>=grid without discharge, energy conserved', () => {
  const R = rng(20240607);
  let sheds = 0, blocks = 0;
  for (let i = 0; i < 3000; i++) {
    const sc = randLegal(R);
    const p = householdPlan(sc);
    let soc = BAT_START;
    for (let s = 0; s < 4; s++) {
      assert.ok(Number.isInteger(p.grid[s]) && p.grid[s] >= 0 && p.grid[s] <= 3, `grid ${JSON.stringify(sc)} -> ${p.grid}`);
      assert.ok(Number.isInteger(p.soc[s]) && p.soc[s] >= 0 && p.soc[s] <= 2, 'soc ' + JSON.stringify(sc));
      assert.ok(Number.isFinite(p.attempt[s]));
      if (sc.bat[s] >= 0) assert.ok(p.attempt[s] >= p.grid[s], 'attempt>=grid when not discharging');
      if (p.shed[s]) { sheds++; assert.ok(p.attempt[s] > FUSE_MAX && sc.bat[s] === 1 && p.bat[s] === 0); }
      if (p.blocked[s]) { blocks++; assert.equal(p.bat[s], 0); }
      soc += p.bat[s];
      assert.equal(p.soc[s], soc, 'soc after slot ' + s);
      assert.equal(p.grid[s], p.shed[s] ? 0 : legacyLoad(sc, s) + p.bat[s]);
    }
    assert.equal(p.socEnd, soc);
    assert.equal(p.socEnd, BAT_START + p.bat.reduce((x, y) => x + y, 0));
    // total drawn from the street = base total + net battery movement
    if (!p.shed.some(Boolean)) assert.equal(p.grid.reduce((x, y) => x + y, 0), [0, 1, 2, 3].reduce((n, s) => n + legacyLoad(sc, s), 0) + (p.socEnd - BAT_START));
  }
  assert.ok(sheds > 100 && blocks > 100, `fuzz reaches both edge cases (sheds ${sheds}, blocks ${blocks})`);
});
t('plan survives 3000 garbage scheds without throwing and still respects the ranges', () => {
  const R = rng(7);
  const junk = () => [undefined, null, NaN, Infinity, -Infinity, 1e308, -1e308, 'x', '1', [], [[1]], {}, true, 0.9, -0.9, 3, -3, 1, -1, 0][Math.floor(R() * 20)];
  for (let i = 0; i < 3000; i++) {
    const sc = { ev: [Math.floor(R() * 4), Math.floor(R() * 4)], laundry: Math.floor(R() * 4), bat: [junk(), junk(), junk(), junk()], hems: junk() };
    if (sc.ev[0] === sc.ev[1]) sc.ev[1] = (sc.ev[1] + 1) % 4;
    const p = householdPlan(sc);
    for (let s = 0; s < 4; s++) {
      assert.ok(p.grid[s] >= 0 && p.grid[s] <= 3 && Number.isInteger(p.grid[s]));
      assert.ok([-2, -1, 0, 1, 2].includes(p.bat[s]));
      assert.ok(p.soc[s] >= 0 && p.soc[s] <= SOC_CAP);
    }
  }
});

console.log('setSched / finalizeDA / views');
t('setSched normalises malformed bat/hems (strings, nested arrays, huge numbers) and never throws', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const cases = [
    { bat: 'abc', hems: 'evil', want: [0, 0, 0, 0], hems_: null },
    { bat: [[1], [1], [1], [1]], hems: ['price'], want: [0, 0, 0, 0], hems_: null },
    { bat: ['1', null, {}, true], hems: 'self', want: [0, 0, 0, 0], hems_: 'self' },
    { bat: [1, 1, 1], hems: 42, want: [0, 0, 0, 0], hems_: null },
    { bat: Array.from({ length: 200 }, () => 1), hems: undefined, want: [0, 0, 0, 0], hems_: null },
    { bat: undefined, hems: undefined, want: [0, 0, 0, 0], hems_: null },
    { bat: [-1, 0, 0, 1], hems: '', want: [-1, 0, 0, 1], hems_: null },
  ];
  for (const c of cases) {
    assert.equal(g.setSched(h, { ev: [2, 1], laundry: 2, bat: c.bat, hems: c.hems }), null, JSON.stringify(c));
    assert.deepEqual(h.sched.bat, c.want, JSON.stringify(c));
    assert.equal(h.sched.hems, c.hems_);
    assert.deepEqual(h.sched.ev, [2, 1]);
    assert.equal(h.locked, false);
    for (let s = 0; s < 4; s++) { const l = g.loadOf(h, s); assert.ok(Number.isInteger(l) && l >= 0 && l <= FUSE_MAX); }
  }
  // garbage in the parts that already existed: rejected or clamped, never thrown
  for (const bad of [null, undefined, 'str', 5, [], { ev: 'nope' }, { ev: [[1], [1]], laundry: { x: 1 } }, { ev: ['a', 'b'], laundry: 'zz' }, { ev: [1e30, -1e30], laundry: 1e30 }]) {
    assert.doesNotThrow(() => g.setSched(h, bad), JSON.stringify(bad));
    assert.ok(h.sched.ev.length === 2 && h.sched.ev.every((x) => x >= 0 && x <= 3));
    if (h.fuseTrip) g.resetFuse(h);
  }
});
t('setSched rejects overloads and preserves the previous plan; wrong phase / role is "Not now"', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER']);
  assert.equal(g.setSched(g.L.hh[0], SMART), 'Not now', 'BRIEF is not the planning phase');
  go(g, 'PLAN');
  const h = g.L.hh[0];
  assert.equal(g.setSched(h, { ev: [1, 2], laundry: 0, bat: [-1, 0, 0, 0], hems: 'price' }), null);
  assert.match(g.setSched(h, { ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] }), /Fuse tripped/);
  assert.deepEqual(h.sched.ev, [1, 2]);
  assert.deepEqual(h.sched.bat, [-1, 0, 0, 0]);
  assert.equal(g.setSched(g.L.prod[0], SMART), 'Not now');
});
t('a fuse trip cuts power, preserves the plan, and requires a manual reset', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const before = structuredClone(h.sched);
  assert.match(g.setSched(h, { ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] }), /Fuse tripped/);
  assert.deepEqual(h.sched, before);
  const me = g.privateView(h.id);
  assert.deepEqual(me.fuseTrip, { slot: 2, attempt: 4 });
  assert.deepEqual(me.loads, [0, 0, 0, 0]);
  assert.equal(me.fuseMax, FUSE_MAX);
  assert.deepEqual(me.loads, me.plan.grid);
  assert.match(g.setSched(h, SMART), /Reset/);
  assert.match(g.setLock(h, true), /Reset/);
  assert.equal(g.resetFuse(h), null);
  assert.deepEqual(g.privateView(h.id).loads, householdPlan(before).grid);
});
t('two-brick battery moves respect stored energy, load, and the fuse', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const safe = { ev: [0, 0], laundry: 0, bat: [-2, 0, 2, 0] };
  assert.equal(g.setSched(h, safe), null);
  assert.deepEqual(g.privateView(h.id).plan.grid, [2, 1, 3, 1]);
  assert.equal(g.privateView(h.id).plan.socEnd, 2);
  assert.match(g.setSched(h, { ev: [0, 0], laundry: 0, bat: [-2, 0, 0, -1] }), /Battery/);
  assert.deepEqual(h.sched.bat, safe.bat);
  assert.match(g.setSched(h, { ev: [0, 0], laundry: 2, bat: [-2, 0, 2, 0] }), /Fuse tripped/);
  assert.deepEqual(h.fuseTrip, { slot: 2, attempt: 4 });
});
t('clearing restores the previous safe plan when the fuse remains tripped', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const before = structuredClone(h.sched);
  assert.match(g.setSched(h, { ev: [2, 2], laundry: 2 }), /Fuse tripped/);
  go(g, 'CLEARING');
  assert.equal(h.fuseTrip, null);
  assert.deepEqual(h.sched, before);
  assert.deepEqual(g.privateView(h.id).loads, householdPlan(before).grid);
  assert.equal(h.fuseTrips, 1);
});
t('clearing allocates only unassigned loads safely and reports their slots', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD']);
  go(g, 'PLAN');
  const [partial, untouched] = g.L.hh;
  const original = structuredClone(untouched.sched);
  assert.equal(g.setSched(partial, { ev: [null, 3], laundry: null, bat: [0, 0, 0, 0] }), null);
  go(g, 'CLEARING');
  assert.equal(partial.sched.ev[1], 3);
  assert.ok(partial.sched.ev.every((s) => Number.isInteger(s) && s >= 0 && s < 4));
  assert.ok(Number.isInteger(partial.sched.laundry));
  assert.ok(householdPlan(partial.sched).grid.every((n) => n <= FUSE_MAX));
  assert.deepEqual(untouched.sched, original);
  assert.deepEqual(partial.autoAllocated, { ev: [{ index: 0, slot: partial.sched.ev[0] }], laundry: partial.sched.laundry });
  go(g, 'RESULTS');
  const note = g.L.results[partial.id].notes.find((s) => s.startsWith('Automatically allocated:'));
  assert.ok(note && note.includes('EV:') && note.includes('Laundry:'));
  assert.ok(!g.L.results[untouched.id].notes.some((s) => s.startsWith('Automatically allocated:')));
});
t('timeout fills missing loads even with auto-advance off, and later edits update attribution', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  assert.equal(g.settings.auto, false);
  assert.equal(g.setSched(h, { ev: [null, 3], laundry: null }), null);
  const deadline = g.deadline;
  assert.equal(g.tick(deadline - 1), false);
  assert.equal(h.sched.ev[0], null);
  g.pause(true);
  assert.equal(g.tick(deadline + 1), false);
  assert.equal(h.sched.ev[0], null);
  g.pause(false);
  g.deadline = deadline;
  assert.equal(g.tick(deadline + 1), true);
  assert.equal(g.phase, 'PLAN');
  assert.ok(Number.isInteger(h.sched.ev[0]));
  const changedLaundry = (h.sched.laundry + 1) % 4;
  const edit = { ...h.sched, laundry: changedLaundry };
  if (!householdPlan(edit).shed.some(Boolean)) {
    assert.equal(g.setSched(h, edit), null);
    assert.equal(h.autoAllocated.laundry, null);
  }
  go(g, 'RESULTS');
  const note = g.L.results[h.id].notes.find((s) => s.startsWith('Automatically allocated:'));
  assert.match(note, /EV:/);
  if (!householdPlan(edit).shed.some(Boolean)) assert.doesNotMatch(note, /Laundry:/);
});
t('autopilot unsafe plans are rejected without tripping the fuse', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0], before = structuredClone(h.sched);
  assert.match(g.setSched(h, { ev: [2, 2], laundry: 2, hems: 'price' }), /unsafe/);
  assert.deepEqual(h.sched, before);
  assert.ok(!h.fuseTrip);
});
t('automatic allocation preserves assigned loads and battery across safe partial plans', () => {
  const R = rng(991);
  for (let i = 0; i < 150; i++) {
    const g = room(['HOUSEHOLD']);
    go(g, 'PLAN');
    const h = g.L.hh[0];
    const partial = randSafe(R);
    if (R() < 0.7) partial.ev[0] = null;
    if (R() < 0.7) partial.ev[1] = null;
    if (R() < 0.7) partial.laundry = null;
    const plan = householdPlan(partial);
    if (plan.shed.some(Boolean) || plan.blocked.some(Boolean)) continue;
    assert.equal(g.setSched(h, partial), null);
    go(g, 'CLEARING');
    for (let n = 0; n < 2; n++) if (partial.ev[n] !== null) assert.equal(h.sched.ev[n], partial.ev[n]);
    if (partial.laundry !== null) assert.equal(h.sched.laundry, partial.laundry);
    assert.deepEqual(h.sched.bat, partial.bat);
    assert.ok(h.sched.ev.every(Number.isInteger) && Number.isInteger(h.sched.laundry));
    const final = householdPlan(h.sched);
    assert.ok(!final.shed.some(Boolean) && !final.blocked.some(Boolean));
  }
});
t('finalizeDA sets every household soc = plan.socEnd (humans and bots), bills the grid draw, and logs a friendly fuse entry', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER']);
  go(g, 'PLAN');
  const [h1, h2] = g.L.hh;
  assert.equal(g.L.hh.length, 2);
  assert.equal(g.setSched(h1, { ev: [2, 1], laundry: 2, bat: [-1, 0, 0, -1], hems: 'price' }), null);
  assert.match(g.setSched(h1, { ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] }), /Fuse tripped/);
  assert.equal(g.resetFuse(h1), null);
  assert.equal(g.setSched(h2, { ev: [0, 1], laundry: 3, bat: [0, -1, 0, 0] }), null);
  const expect1 = householdPlan(h1.sched);
  assert.equal(expect1.socEnd, 0);
  assert.equal(h1.soc, 2, 'untouched until day-ahead is final');
  go(g, 'CLEARING');
  assert.equal(h1.soc, 0);
  assert.equal(h2.soc, 1);
  const price = g.L.da.price;
  assert.equal(h1.ledger.da, 0 - [0, 1, 2, 3].reduce((n, s) => n + expect1.grid[s] * price[s], 0));
  for (const h of g.L.hh) assert.equal(h.soc, householdPlan(h.sched).socEnd);
  const fuse = g.ticker.filter((e) => e.kind === 'fuse');
  assert.equal(fuse.length, 1, 'only the tripped household is reported');
  assert.equal(fuse[0].actor, h1.name);
  assert.equal(fuse[0].slot, 2);
  assert.equal(fuse[0].amount, 1);
  assert.ok(!BANNED.test(fuse[0].text + fuse[0].actor), 'no jargon: ' + fuse[0].text);
  assert.match(fuse[0].text, /fuse/);
});
t('a day without trips writes no fuse entries; the human battery ends where planned, a bot home keeps it full', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER']);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], { ev: [1, 2], laundry: 0, bat: [-1, 0, 0, 0] });
  go(g, 'CLEARING');
  assert.equal(g.ticker.filter((e) => e.kind === 'fuse').length, 0);
  assert.equal(g.L.hh[0].soc, 1);
  const g2 = room(['PRODUCER', 'GUARDIAN']); // no human household => one bot home
  go(g2, 'CLEARING');
  assert.equal(g2.L.hh.length, 1);
  assert.equal(g2.L.hh[0].human, false);
  assert.ok(g2.L.hh[0].soc >= 0 && g2.L.hh[0].soc <= SOC_CAP);
  assert.equal(g2.ticker.filter((e) => e.kind === 'fuse').length, 0);
});
t('restartLevel / jumpToLevel give every household a full battery again', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER']);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], { ev: [1, 2], laundry: 0, bat: [-1, -1, 0, 0] });
  go(g, 'CLEARING');
  assert.equal(g.L.hh[0].soc, 0);
  g.restartLevel();
  assert.equal(g.phase, 'BRIEF');
  assert.equal(g.L.hh[0].soc, SOC_CAP);
  assert.deepEqual(g.L.hh[0].sched.bat, [0, 0, 0, 0]);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], { ev: [1, 2], laundry: 0, bat: [-1, -1, 0, 0] });
  go(g, 'CLEARING');
  g.jumpToLevel(3);
  assert.equal(g.level, 3);
  assert.ok(g.L.hh.every((h) => h.soc === SOC_CAP));
  assert.ok(g.L.hh.every((h) => householdPlan(h.sched).socEnd === SOC_CAP));
});
t('publicView.hems counts presets (humans + bots; bots = manual) and plans.hh carries hems + bat', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  assert.deepEqual(g.publicView().hems, { price: 0, self: 0, trader: 0, manual: 3, total: 3 });
  go(g, 'PLAN');
  const [a, b, c] = g.L.hh;
  g.setSched(a, { ev: [2, 1], laundry: 2, hems: 'price', bat: [-1, 0, 0, 0] });
  g.setSched(b, { ev: [2, 1], laundry: 2, hems: 'trader' });
  g.setSched(c, { ev: [2, 1], laundry: 2, hems: 'bogus' });
  const v = g.publicView();
  assert.deepEqual(v.hems, { price: 1, self: 0, trader: 1, manual: 1, total: 3 });
  assert.equal(v.hems.price + v.hems.self + v.hems.trader + v.hems.manual, v.hems.total);
  const row = v.plans.hh.find((x) => x.id === a.id);
  assert.equal(row.hems, 'price');
  assert.deepEqual(row.bat, [-1, 0, 0, 0]);
  assert.equal(v.plans.hh.find((x) => x.id === c.id).hems, null);
  // bots are counted as manual
  const g2 = new Game('B', 'h');
  g2.addPlayer('Solo', 'PRODUCER');
  g2.start();
  assert.deepEqual(g2.publicView().hems, { price: 0, self: 0, trader: 0, manual: 1, total: 1 }, 'level 1 adds one bot household');
  const lobby = new Game('L', 'h').publicView();
  assert.deepEqual(lobby.hems, { price: 0, self: 0, trader: 0, manual: 0, total: 0 });
});
t('household market maths use the grid draw: demand = sum of grid, price and ledger follow', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER']);
  go(g, 'PLAN');
  g.setSched(g.L.hh[0], { ev: [2, 1], laundry: 2, bat: [-1, 1, 0, -1] });
  g.setSched(g.L.hh[1], NAIVE);
  const mk = g.computeMarket();
  for (let s = 0; s < 4; s++) assert.equal(mk.demand[s], g.L.hh.reduce((n, h) => n + householdPlan(h.sched).grid[s], 0));
  const pub = g.publicView();
  assert.deepEqual(pub.market.demand, mk.demand);
  const p0 = g.L.hh[0];
  const me = g.privateView(p0.id);
  assert.equal(me.est, me.loads.reduce((n, l, s) => n + l * mk.price[s], 0));
});
t('ticker ids are strictly increasing (also across reset), kinds come from the contract list, meta slots are 0..3', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  let guard = 0;
  while (g.phase !== 'FINAL' && guard++ < 200) {
    if (g.phase === 'PLAN' && g.L.hh[0]) g.setSched(g.L.hh[0], { ev: [2, 1], laundry: 2, bat: [0, 0, 1, 0] });
    g.advance();
  }
  assert.equal(g.phase, 'FINAL');
  g.log('📣', 'Host', 'hello class', 'info', { kind: 'host' });
  const oldest = [...g.ticker].reverse();
  for (let i = 1; i < oldest.length; i++) assert.ok(oldest[i].id > oldest[i - 1].id, 'ids ' + oldest[i - 1].id + ' -> ' + oldest[i].id);
  assert.ok(g.ticker.every((e) => Number.isInteger(e.id) && TICKER_KINDS.includes(e.kind)), 'kinds: ' + [...new Set(g.ticker.map((e) => e.kind))]);
  assert.ok(g.ticker.every((e) => e.slot === undefined || (e.slot >= 0 && e.slot <= 3)));
  assert.ok(g.ticker.every((e) => e.amount === undefined || Number.isFinite(e.amount)));
  assert.ok(g.ticker.length <= 40);
  assert.equal(g.publicView().ticker.length <= 25, true);
  const kinds = new Set(g.ticker.map((e) => e.kind));
  assert.ok(kinds.has('host') && kinds.has('info'));
  const lastId = g.ticker[0].id;
  g.reset();
  g.addPlayer('Again', 'HOUSEHOLD');
  g.start();
  assert.ok(g.ticker[0].id > lastId, 'ids keep growing after reset so hosts never replay an old one');
});
t('every kind of ticker entry a full game can produce is tagged (clear / weather / reserve / list / trade / blackout / restore / assist / fuse...)', () => {
  const seen = new Set();
  const lines = new Set();
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'GUARDIAN']);
  let guard = 0;
  const harvest = () => g.ticker.forEach((e) => { seen.add(e.kind); lines.add(`${e.actor} ${e.text}`); });
  while (g.phase !== 'FINAL' && guard++ < 300) {
    if (g.phase === 'PLAN' && g.level !== 2) {
      g.L.hh.forEach((h) => {
        g.setSched(h, { ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] });
        g.resetFuse(h);
      });
      g.L.prod.forEach((p) => g.autoFit(p));
    }
    if (g.phase === 'INTRADAY') {
      g.list(g.L.hh[0], 3, 60);
      for (const p of g.L.prod) for (let s = 0; s < 4; s++) if (g.holes(p, s) > 0 && g.L.listings.some((l) => l.slot === s)) g.buy(p, g.L.listings.find((l) => l.slot === s).id);
      g.prebuy(g.L.guardian, 3);
    }
    if (g.phase === 'GOPACS') for (let s = 0; s < 4; s++) { g.L.hh.forEach((h) => g.gop(h, s)); g.L.prod.forEach((p) => g.gop(p, s)); }
    if (g.phase === 'LIVE' && g.L.live && g.L.live.active) {
      g.assist(g.L.hh[0]);
      g.assist(g.L.prod[0]);
      g.reserve(g.L.guardian);
    }
    harvest();
    g.advance();
    harvest();
  }
  for (const k of ['clear', 'fuse', 'info', 'weather', 'list', 'trade', 'reserve', 'restore']) assert.ok(seen.has(k), `saw kind ${k}; got ${[...seen]}`);
  assert.ok([...seen].every((k) => TICKER_KINDS.includes(k)));
  assert.ok(lines.size > 20);
  for (const l of lines) assert.ok(!BANNED.test(l), 'jargon in the in-play ticker: ' + l);
});
t('results: household notes mention the battery, fuseTrips counts shed charges, star thresholds unchanged', () => {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'PLAN');
  const [a, b] = g.L.hh;
  g.setSched(a, { ev: [2, 1], laundry: 2, bat: [0, 0, 0, -1] });
  g.setSched(a, { ev: [2, 2], laundry: 2, bat: [0, 0, 0, 0] });
  g.resetFuse(a);
  g.setSched(b, SMART); // idle
  g.L.prod.forEach((p) => g.autoFit(p));
  go(g, 'RESULTS');
  const ra = g.L.results[a.id];
  const rb = g.L.results[b.id];
  assert.equal(ra.fuseTrips, 1);
  assert.equal(rb.fuseTrips, 0);
  assert.ok(Number.isInteger(ra.fuseTrips));
  assert.ok(ra.notes.some((n) => /^Battery: charged 0x, used 1x/.test(n)), ra.notes.join(' | '));
  assert.ok(ra.notes.some((n) => /Fuse trips: 1/.test(n)));
  assert.ok(rb.notes.includes('Battery: left idle'));
  assert.ok(!rb.notes.some((n) => /Fuse/.test(n)));
  for (const n of [...ra.notes, ...rb.notes]) assert.ok(!BANNED.test(n), n);
  const savedPct = (r) => Number(/Saved (-?\d+)%/.exec(r.notes[2])[1]);
  const stars = (p) => (p >= 60 ? 3 : p >= 30 ? 2 : p >= 10 ? 1 : 0);
  assert.equal(ra.stars, stars(savedPct(ra)));
  assert.equal(rb.stars, stars(savedPct(rb)));
  assert.ok(g.L.results[g.L.prod[0].id].fuseTrips === undefined);
});
t('whole 4-level game with random battery plans reaches FINAL with finite money, soc always 0..2 (5 seeds)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const R = rng(seed * 7919);
    const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'GUARDIAN']);
    let guard = 0;
    while (g.phase !== 'FINAL' && guard++ < 400) {
      if (g.phase === 'PLAN' && g.level !== 2) {
        for (const h of g.L.hh) assert.equal(g.setSched(h, randSafe(R)), null);
        g.L.prod.forEach((p) => g.autoFit(p));
      }
      if (g.phase === 'CLEARING') for (const h of g.L.hh) assert.equal(h.soc, householdPlan(h.sched).socEnd);
      if (g.phase === 'LIVE' && g.L.live && g.L.live.active) for (const h of g.L.hh) { if (R() < 0.5) g.assist(h); }
      for (const a of g.L.actors.values()) if (a.role === 'HOUSEHOLD') assert.ok(a.soc >= 0 && a.soc <= SOC_CAP, `soc ${a.soc}`);
      g.advance();
    }
    assert.equal(g.phase, 'FINAL', 'seed ' + seed);
    for (const p of g.players.values()) assert.ok(Number.isFinite(p.total) && Number.isFinite(p.starsTotal), 'finite money, seed ' + seed);
    for (const a of g.L.actors.values()) assert.ok(Number.isFinite(g.netOf(a)));
    const pv = g.publicView();
    assert.ok(Object.values(pv.results).every((r) => Number.isFinite(r.net)));
    const t = [...g.ticker].reverse();
    for (let i = 1; i < t.length; i++) assert.ok(t[i].id > t[i - 1].id);
  }
});

console.log('adversarial review regressions');
t('a SPARSE bat array (holes, e.g. new Array(4) or [1,,0,-1]) is normalised to numbers, never NaN (Array.map skips holes)', () => {
  // JSON can never carry holes, so this is an in-process API hole, but householdPlan/setSched are public and used by tests / tools
  const sparse = [1, , 0, -1]; // eslint-disable-line no-sparse-arrays
  for (const bat of [new Array(4), sparse, [, , , ,]]) { // eslint-disable-line no-sparse-arrays
    const p = householdPlan({ ev: [1, 2], laundry: 3, bat });
    for (const k of ['bat', 'grid', 'attempt', 'soc']) assert.ok(p[k].every((x) => Number.isInteger(x)), `${k} = ${p[k]}`);
    assert.ok(p.grid.every((x) => x >= 0 && x <= FUSE_MAX));
  }
  assert.deepEqual(householdPlan({ ev: [1, 2], laundry: 3, bat: sparse }).attempt, [1, 2, 2, 1]);
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  assert.match(g.setSched(h, { ev: [1, 2], laundry: 0, bat: sparse }), /Battery/);
  assert.ok(h.sched.bat.every(Number.isFinite));
  assert.ok(g.privateView(h.id).plan.attempt.every(Number.isFinite));
});
t('replaying a banked level with h:level (jumpToLevel) REPLACES its score; money never double-banks (was +net on every replay)', () => {
  const play = (g) => { go(g, 'PLAN'); g.L.prod.forEach((p) => g.autoFit(p)); go(g, 'RESULTS'); };
  const totals = (g) => [...g.players.values()].map((p) => p.total);
  const sumBanked = (g) => [...g.players.values()].map((p) => Object.values(p.banked).reduce((x, y) => x + y, 0));
  // (a) same level again
  let g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  play(g);
  const first = totals(g);
  assert.ok(first.some((x) => x !== 0), 'the first run must bank something for this test to mean anything');
  g.jumpToLevel(1);
  play(g);
  assert.deepEqual(totals(g), first, 'replaying level 1 must not add its net a second time');
  assert.deepEqual(sumBanked(g), totals(g));
  // (b) an earlier level after a later one was banked
  g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  play(g);
  g.advance(); // level 2
  play(g);
  const two = totals(g);
  g.jumpToLevel(1);
  play(g);
  assert.deepEqual(totals(g), two, 'jump back to level 1 after level 2: still exactly one net per level');
  assert.deepEqual(sumBanked(g), totals(g));
  // (c) restartLevel at RESULTS (the supported replay) still refunds, and the next run banks exactly once
  g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  play(g);
  const one = totals(g);
  g.restartLevel();
  assert.deepEqual(totals(g), [0, 0, 0]);
  assert.deepEqual(sumBanked(g), [0, 0, 0]);
  play(g);
  assert.deepEqual(totals(g), one);
  assert.deepEqual(sumBanked(g), one);
  g.reset();
  assert.deepEqual(totals(g), [0, 0, 0]);
  assert.deepEqual(sumBanked(g), [0, 0, 0]);
});

console.log('pub.stats (per-level counters feeding the end-of-level reveal)');
t('pub.stats: plain numbers only, zero at every level start, and every counter agrees with the plans / market / slot log it summarises', () => {
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const leaves = (o, path, out = []) => {
    if (o === null) out.push([path, null]);
    else if (Array.isArray(o)) o.forEach((x, i) => leaves(x, `${path}[${i}]`, out));
    else if (typeof o === 'object') Object.keys(o).forEach((k) => leaves(o[k], `${path}.${k}`, out));
    else out.push([path, o]);
    return out;
  };
  let sawTrades = false, sawHoles = false, sawHelpers = false, sawReserve = false, sawPairs = false;
  for (const seed of [11, 12, 13, 14]) {
    const R = rng(seed * 104729);
    const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'GUARDIAN']);
    let guard = 0;
    while (g.phase !== 'FINAL' && guard++ < 400) {
      const L = g.L;
      if (g.phase === 'BRIEF') {
        const s0 = g.publicView().stats;
        assert.equal(s0.level, g.level);
        assert.equal(s0.hems, null, 'no HEMS snapshot before the day-ahead close');
        for (const [path, v] of leaves(s0, 'stats')) assert.ok(v === null || (typeof v === 'number' && Number.isFinite(v)), `${path} = ${v}`);
        for (const k of ['trades', 'tradeEur', 'offers', 'assistUp', 'assistDown', 'helpers', 'reservePre', 'reserveBooked', 'reserveLive', 'pairs', 'bountyPaid', 'shedFuses', 'idleGas', 'imports', 'blackouts', 'pipeTrips'])
          assert.equal(s0[k], 0, `${k} starts every level at 0`);
        assert.deepEqual(s0.habitDemand, [0, 0, 0, 0]);
      }
      if (g.phase === 'PLAN' && g.level !== 2) {
        L.hh.forEach((h, i) => assert.equal(g.setSched(h, g.level === 4 ? (i % 2 === 0 ? { ev: [0, 3], laundry: 0, bat: [0, 0, 0, 0], hems: null } : { ev: [2, 1], laundry: 2, bat: [0, 0, 0, 0], hems: 'price' }) : randSafe(R)), null));
        L.prod.forEach((p) => g.autoFit(p));
      }
      if (g.phase === 'INTRADAY') {
        for (const h of L.hh) if (R() < 0.7) g.list(h, Math.floor(R() * 4), 40 + 5 * Math.floor(R() * 8));
        for (const p of L.prod) for (let s = 0; s < 4; s++) while (g.holes(p, s) > 0 && R() < 0.8) { const l = L.listings.filter((x) => x.slot === s).sort((a, b) => a.price - b.price)[0]; if (!l || g.buy(p, l.id)) break; }
        if (R() < 0.7) g.prebuy(L.guardian, Math.floor(R() * 4));
      }
      if (g.phase === 'GOPACS') for (const a of [...L.hh, ...L.prod]) for (let s = 0; s < 4; s++) if (R() < 0.8) g.gop(a, s);
      if (g.phase === 'LIVE' && L.live && L.live.active) {
        for (const h of L.hh) if (R() < 0.5) g.assist(h);
        for (const p of L.prod) if (R() < 0.5) g.assist(p);
        if (R() < 0.5) g.reserve(L.guardian);
      }
      if (g.phase === 'RESULTS') {
        const pv = g.publicView();
        const st = pv.stats;
        const Hc = L.hh.length;
        for (const [path, v] of leaves(st, 'stats')) assert.ok(v === null || (typeof v === 'number' && Number.isFinite(v)), `${path} = ${v}`);
        assert.equal(st.level, g.level);
        assert.deepEqual(st.hems, pv.hems, 'HEMS snapshot = the live count (plans are frozen after planning)');
        assert.equal(st.hems.total, Hc);
        assert.deepEqual(st.habitDemand, [2 * Hc, Hc, Hc, 3 * Hc], 'the old "everything in the evening" habit: 2 + 1 + 1 + 3 bricks per home');
        for (let s = 0; s < 4; s++) {
          assert.equal(st.evBySlot[s], pv.plans.hh.filter((h) => h.sched.ev.includes(s)).length);
          assert.equal(st.laundryBySlot[s], pv.plans.hh.filter((h) => h.sched.laundry === s).length);
          assert.equal(st.batChargeBySlot[s], pv.plans.hh.filter((h) => h.bat[s] > 0).length);
          assert.equal(st.batUseBySlot[s], pv.plans.hh.filter((h) => h.bat[s] < 0).length);
        }
        assert.equal(sum(st.evBySlot), 2 * Hc);
        assert.equal(sum(st.laundryBySlot), Hc);
        assert.equal(st.shedFuses, sum(pv.plans.hh.map((h) => h.fuseTrips)));
        assert.equal(st.fuseHomes, pv.plans.hh.filter((h) => h.fuseTrips > 0).length);
        assert.equal(st.imports, sum(pv.market.stacks.map((x) => x.import)));
        assert.equal(st.idleGas, sum(L.prod.map((p) => p.wasted)));
        assert.equal(st.standbyCost, st.idleGas * 20);
        assert.equal(st.blackouts, pv.guardian.blackouts);
        if (g.level >= 3) {
          assert.ok(Array.isArray(st.holesClose) && st.holesClose.length === 4, 'holes were counted when the Fix-It Bazaar closed');
          assert.equal(st.trades, sum(L.prod.map((p) => sum(p.bought))), 'every trade is one bought brick');
          assert.ok(st.tradesFlex <= st.trades && st.tradeEur >= 5 * st.trades);
          assert.ok(sum(st.holesClose) <= sum(st.holesOpen) + 4 * Hc, 'sanity: holes left cannot exceed what opened plus the surprises');
          assert.equal(st.reservePre, sum(L.guardian.reserve) + st.reserveBooked, 'pre-booked reserve is either still in the vault or was used');
        } else {
          assert.equal(st.trades, 0);
          assert.equal(st.holesClose, null);
          assert.deepEqual(st.holesOpen, [0, 0, 0, 0]);
        }
        if (g.level >= 2) {
          assert.equal(st.assistUp, sum(pv.slotLog.map((x) => x.assistUp)));
          assert.equal(st.assistDown, sum(pv.slotLog.map((x) => x.assistDown)));
          assert.equal(st.reserveBooked + st.reserveLive, sum(pv.slotLog.map((x) => x.reserve)));
          assert.ok(st.helpers <= st.assistUp + st.assistDown && (st.helpers > 0) === (st.assistUp + st.assistDown > 0));
        } else assert.equal(st.assistUp + st.assistDown + st.helpers, 0);
        if (g.level === 4) {
          assert.equal(st.overload, pv.gop.total);
          assert.equal(st.pairs, sum(pv.gop.slots.map((x) => x.relief)));
          assert.equal(st.soaked, sum(pv.gop.slots.map((x) => x.sponge)));
          assert.equal(st.injected, sum(pv.gop.slots.map((x) => x.inject)));
          assert.equal(st.pipeTrips, L.guardian.bursts);
          assert.ok(st.bountyPaid >= 0 && st.pairs <= st.overload);
        }
        sawTrades ||= st.trades > 0; sawHoles ||= sum(st.holesOpen) > 0; sawHelpers ||= st.helpers > 0; sawReserve ||= st.reserveBooked + st.reserveLive > 0; sawPairs ||= st.pairs > 0;
      }
      g.advance();
    }
    assert.equal(g.phase, 'FINAL', 'seed ' + seed);
  }
  assert.ok(sawTrades && sawHoles && sawHelpers && sawReserve, 'the random games must exercise the Bazaar, the live help and the reserve, otherwise this test proves nothing');
  assert.ok(sawPairs, 'at least one seed must pair a cable relief');
});
t('pub.stats is absent in the lobby, and replaying a level (restartLevel) zeroes its counters again', () => {
  const g = new Game('STAT', 'h');
  g.addPlayer('A', 'HOUSEHOLD');
  assert.equal(g.publicView().stats, undefined);
  g.start();
  go(g, 'PLAN');
  g.L.prod.forEach((p) => g.autoFit(p));
  go(g, 'RESULTS');
  assert.ok(g.publicView().stats.habitDemand.some((x) => x > 0));
  g.restartLevel();
  const s = g.publicView().stats;
  assert.deepEqual(s.habitDemand, [0, 0, 0, 0]);
  assert.equal(s.hems, null);
});

t('independent CPU counts per role stack with human players and allow CPU-only start', () => {
  const g0 = new Game('EMPTY', 'h');
  assert.equal(g0.start(), false, 'cannot start with 0 humans and 0 explicit CPUs');

  const gCpu = new Game('CPUS', 'h');
  gCpu.settings.cpuHousehold = 2;
  gCpu.settings.cpuProducer = 3;
  gCpu.settings.cpuGuardian = 2;
  assert.equal(gCpu.start(), true, 'can start with 0 humans when CPUs are configured');
  assert.equal(gCpu.L.hh.length, 2);
  assert.equal(gCpu.L.prod.length, 3);
  assert.equal(gCpu.L.coGuardians.length, 1);

  const gMix = new Game('MIX', 'h');
  gMix.addPlayer('Alice', 'HOUSEHOLD');
  gMix.addPlayer('Bob', 'PRODUCER');
  gMix.addPlayer('Gus', 'GUARDIAN');
  gMix.settings.cpuHousehold = 2;
  gMix.settings.cpuProducer = 1;
  gMix.settings.cpuGuardian = 1;
  assert.equal(gMix.start(), true);
  assert.equal(gMix.L.hh.length, 3, '1 human + 2 CPU households');
  assert.equal(gMix.L.hh.filter((x) => !x.human).length, 2);
  assert.equal(gMix.L.prod.length, 2, '1 human + 1 CPU producer');
  assert.equal(gMix.L.prod.filter((x) => !x.human).length, 1);
  assert.equal(gMix.L.guardian.human, true);
  assert.equal(gMix.L.coGuardians.filter((x) => !x.human).length, 1, '1 CPU co-guardian');
});

t('defaults, adaptive crowding, replayWithRoles, L1 guardian switch, habitPrice', () => {
  const g = new Game('NEWF', 'h');
  assert.equal(g.settings.auto, false);
  assert.equal('cpuDifficulty' in g.settings, false);

  // 5 households all shifting into Afternoon crowd out €0/€10 renewables and push Afternoon to €90 gas
  for (let i = 1; i <= 5; i++) g.addPlayer('H' + i, 'HOUSEHOLD');
  g.addPlayer('P1', 'PRODUCER');
  g.addPlayer('G1', 'GUARDIAN');
  assert.equal(g.start(), true);

  // Level 1 Guardian can switch role during BRIEF/PLAN, rejected in Level 2+
  const gId = g.L.guardian.id;
  assert.equal(g.switchRoleInLevel1(gId, 'HOUSEHOLD'), true);
  assert.equal(g.players.get(gId).role, 'HOUSEHOLD');
  assert.equal(g.switchRoleInLevel1(gId, 'GUARDIAN'), false, 'cannot switch back to GUARDIAN');

  go(g, 'PLAN');
  for (const h of g.L.hh) g.setSched(h, CROWD);
  for (const p of g.L.prod) g.autoFit(p);
  go(g, 'CLEARING');
  const pvClear = g.publicView(true);
  assert.ok(pvClear.market.price[2] >= 90, 'crowding into Afternoon pushes price to €90+, got €' + pvClear.market.price[2]);
  go(g, 'RESULTS');
  const pv = g.publicView(true);
  assert.ok(Array.isArray(pv.stats.habitPrice) && pv.stats.habitPrice.length === 4);
  assert.ok(pv.plans && Array.isArray(pv.plans.hh) && pv.plans.hh.every((x) => Array.isArray(x.shed) && Array.isArray(x.grid)));

  // replayWithRoles returns to LOBBY with replayLevel = 1
  g.replayWithRoles(1);
  assert.equal(g.phase, 'LOBBY');
  assert.equal(g.publicView(true).replayLevel, 1);

  // CPUs shift household loads and match gas.
  const gHard = new Game('HARD', 'h');
  gHard.settings.cpuHousehold = 3;
  gHard.settings.cpuProducer = 2;
  gHard.settings.cpuGuardian = 1;
  gHard.start();
  go(gHard, 'PLAN');
  gHard.botPlan();
  const hardHh = gHard.L.hh[0];
  assert.ok(hardHh.sched.laundry !== 3 || hardHh.sched.bat[3] < 0, 'CPU avoids or offsets expensive evening');

  // switchRoleInLevel1 rejected in Level 2
  gHard.jumpToLevel(2);
  const g2Id = gHard.L.guardian.id;
  assert.equal(gHard.switchRoleInLevel1(g2Id, 'HOUSEHOLD'), false);

  // disableL1Guardian disables Guardian predict & Level 1 Guardian scoring
  const gNoG = new Game('NOGD', 'h');
  gNoG.settings.disableL1Guardian = true;
  gNoG.addPlayer('H1', 'HOUSEHOLD');
  gNoG.addPlayer('P1', 'PRODUCER');
  gNoG.addPlayer('G1', 'GUARDIAN');
  gNoG.start();
  go(gNoG, 'PLAN');
  assert.equal(gNoG.predict(gNoG.L.guardian, 2), 'Grid Guardian is disabled in Level 1');
  go(gNoG, 'RESULTS');
  assert.equal(gNoG.publicView(true).results[gNoG.L.guardian.id], undefined, 'no L1 Guardian result when disabled');
});

t('solo conflict (Hc=1) & adaptive crowding across player counts (Hc=1..10)', () => {
  // Solo player piling everything into Afternoon overflows solar (2) into €90 gas!
  const g1 = room(['HOUSEHOLD', 'PRODUCER']);
  go(g1, 'PLAN');
  g1.setSched(g1.L.hh[0], CROWD);
  g1.autoFit(g1.L.prod[0]);
  assert.ok(g1.computeMarket().price[2] >= 90, 'solo crowding into Afternoon triggers €90 gas, got €' + g1.computeMarket().price[2]);
  // Spreading loads keeps Afternoon at €0 and earns >= 2 stars
  g1.setSched(g1.L.hh[0], SMART);
  g1.autoFit(g1.L.prod[0]);
  assert.equal(g1.computeMarket().price[2], COST.solar, 'solo spreading keeps Afternoon at €0');
  go(g1, 'RESULTS');
  assert.ok([...g1.players.values()].find((p) => p.role === 'HOUSEHOLD').lastResult.stars >= 2);

  // Adaptive fleet scales cleanly from Hc=1 to Hc=10
  for (const n of [1, 2, 3, 4, 5, 10]) {
    const fl = fleetFor(n);
    const afternoonRenew = fl.solar[2] + fl.wind[2];
    assert.equal(afternoonRenew, 2 * n, `Hc=${n}: sunshine covers all homes and washing`);
    assert.ok(3 * n > afternoonRenew, `Hc=${n}: piling (3n=${3 * n}) overflows Afternoon renewables (${afternoonRenew}) into gas`);
  }

  // Exact classroom scenario: 1 human + 3 CPU consumers + 2 CPU producers
  for (const diff of ['single']) {
    const g4 = new Game('U1C3', 'h');
    g4.settings.cpuHousehold = 3;
    g4.settings.cpuProducer = 2;
    g4.addPlayer('Human', 'HOUSEHOLD');
    g4.start();
    const t0 = Date.now();
    g4.advance(t0 + 100); // BRIEF -> PLAN
    g4.setSched(g4.L.hh[0], CROWD);
    g4.touch();
    for (let k = 1; k <= 4; k++) g4.botPlanTick(t0 + 5000 * k);
    const mk = g4.computeMarket();
    assert.ok(mk.price[2] === COST.solar || mk.price[2] >= COST.gas, `valid market price: ${mk.price[2]}`);
  }
});

t('CPU conflict creation, live botPlanTick adaptation, and gas recomputation', () => {
  // 1 human + 1 Normal CPU: when human also piles into Afternoon, Afternoon spikes to €90
  const gNorm = new Game('NORM', 'h');
  gNorm.settings.cpuHousehold = 1;
  gNorm.settings.cpuProducer = 1;
  gNorm.addPlayer('H1', 'HOUSEHOLD');
  gNorm.start();
  go(gNorm, 'PLAN');
  gNorm.setSched(gNorm.L.hh[0], CROWD);
  gNorm.recomputeBotGas();
  assert.ok(gNorm.computeMarket().price[2] >= 90, '1 human + 1 Normal CPU crowding Afternoon triggers €90 spike');

  // 1 human + 1 Hard CPU: botPlanTick reacts after 4s and recomputeBotGas lowers Evening gas when demand leaves Evening
  const gH = new Game('HLIV', 'h');
  gH.settings.cpuHousehold = 1;
  gH.settings.cpuProducer = 1;
  gH.addPlayer('H1', 'HOUSEHOLD');
  gH.start();
  const t0 = Date.now();
  gH.advance(t0 + 100); // BRIEF -> PLAN
  const gasBefore = gH.L.prod[0].gas[3];
  gH.setSched(gH.L.hh[0], SMART); // human moves out of Evening
  gH.touch();
  gH.botPlanTick(t0 + 5000);
  const gasAfter = gH.L.prod[0].gas[3];
  assert.ok(gasAfter < gasBefore, `recomputeBotGas reduces Evening gas (${gasBefore} -> ${gasAfter})`);
});

t('afternoon sunshine covers all homes and washers, with charging triggering committed gas across human and CPU counts', () => {
  for (const [humans, cpus] of [[1, 0], [1, 1], [1, 5], [2, 0], [5, 5], [10, 10]]) {
    const g = new Game('MX', 'h');
    g.settings.cpuHousehold = cpus;
    for (let i = 0; i < humans; i++) g.addPlayer('H' + i, 'HOUSEHOLD');
    g.start();
    go(g, 'PLAN');
    for (const h of g.L.hh) {
      h.sched = { ev: [0, 1], laundry: 2, bat: [0, 0, 0, 0], hems: null };
    }
    g.recomputeBotGas();
    let mk = g.computeMarket();
    assert.equal(mk.demand[2], 2 * (humans + cpus));
    assert.equal(mk.price[2], COST.solar);
    assert.equal(mk.stacks[2].gas.acc, 0);
    assert.equal(g.setSched(g.L.hh[0], { ev: [0, 2], laundry: 2 }), null);
    mk = g.computeMarket();
    assert.equal(mk.price[2], COST.gas);
    assert.equal(mk.stacks[2].gas.acc, 1);
    assert.equal(g.setSched(g.L.hh[0], { ev: [0, 1], laundry: 2 }), null);
    assert.equal(g.computeMarket().stacks[2].gas.acc, 0);
    assert.equal(g.setSched(g.L.hh[0], { ev: [0, 1], laundry: 2, bat: [-1, 0, 1, 0] }), null);
    assert.equal(g.computeMarket().stacks[2].gas.acc, 1);
    assert.equal(g.setSched(g.L.hh[0], { ev: [0, 1], laundry: 2 }), null);
  }
});

t('Evening always dispatches gas (adaptive to Hc) & Producer-vs-Producer Cournot conflict', () => {
  // 1) Across n=1,2,5,10,20, even when all homes spread (SMART), Evening still dispatches gas
  for (const n of [1, 2, 5, 10, 20]) {
    const fl = fleetFor(n, 1);
    const eveNeed = n - fl.wind[3];
    assert.ok(eveNeed >= 1, `Hc=${n}: SMART Evening demand (${n}) exceeds wind (${fl.wind[3]}) -> ${eveNeed} gas needed`);
  }

  // 2) Gas operating margin: €90 clearing - €70 GAS_FUEL = +€20/brick vs -€20 STANDBY
  assert.equal(COST.gas - GAS_FUEL, 20);
  assert.equal(STANDBY, 20);

  // 3) Competitive Producer-vs-Producer conflict: 1 Human Producer + 1 Normal CPU Producer
  const gP = new Game('PROD', 'h');
  gP.settings.cpuHousehold = 2;
  gP.settings.cpuProducer = 1;
  gP.addPlayer('P1', 'PRODUCER');
  gP.start();
  go(gP, 'PLAN');
  const hp = gP.L.prod.find((x) => x.human);
  const cp = gP.L.prod.find((x) => !x.human);
  assert.ok(cp.gas[3] >= 1, `CPU producer claims its share of Evening gas (${cp.gas[3]})`);
  const eveNeed = gP.demandOf(3) - gP.renewFleet(3);
  assert.ok(cp.gas[3] < eveNeed, 'CPU producer leaves room for human producer instead of passively covering 100%');

  // If human commits 0 gas -> imports happen!
  gP.setGas(hp, 3, 0);
  assert.ok(gP.computeMarket().stacks[3].import > 0, 'human committing 0 gas causes €100 imports');

  // If human over-commits max gas -> pro-rata split leaves idle standby waste!
  gP.setGas(hp, 3, hp.fleet.gas[3]);
  const mkOver = gP.computeMarket();
  assert.ok(mkOver.stacks[3].gas.off > mkOver.stacks[3].gas.acc, 'over-committing against CPU causes idle standby gas');

  // If human matches exact remaining share -> 0 imports, 0 idle standby, positive operating profit!
  for (let s = 0; s < 3; s++) gP.setGas(hp, s, 0);
  gP.setGas(hp, 3, eveNeed - cp.gas[3]);
  assert.equal(gP.computeMarket().stacks[3].import, 0);
  assert.equal(gP.computeMarket().stacks[3].gas.off, gP.computeMarket().stacks[3].gas.acc);
  go(gP, 'RESULTS');
  assert.ok(hp.ledger.da + hp.ledger.fuel > 0, 'matched gas earns positive operating profit');
});

console.log(`\n${passed} engine tests passed${process.exitCode ? ' (with failures)' : ''}`);
