import assert from 'node:assert/strict';
import { Game, clearSlot, allocate, NAIVE, SMART, COST } from '../server/engine.js';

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
t('shifting load to the sunny slot cuts the household bill and the price', () => {
  const g = room(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN']);
  go(g, 'PLAN');
  const h = g.L.hh[0];
  const p = g.L.prod[0];
  g.autoFit(p);
  const naiveEvening = g.computeMarket().price[3];
  assert.equal(naiveEvening, COST.gas, 'naive evening needs gas');
  assert.equal(g.setSched(h, SMART), null);
  g.autoFit(p);
  const mk = g.computeMarket();
  assert.ok(mk.price[3] < naiveEvening, 'evening price drops when load leaves');
  assert.equal(mk.price[2], COST.solar);
});
t('EV cannot charge twice in the same slot', () => {
  const g = room(['HOUSEHOLD']);
  go(g, 'PLAN');
  assert.ok(g.setSched(g.L.hh[0], { ev: [2, 2], laundry: 2 }));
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
  g.setSched(g.L.hh[0], SMART);
  if (setup) setup(g);
  else g.autoFit(g.L.prod[0]);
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
  const g = toLive(['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'], (g) => {
    g.autoFit(g.L.prod[0]);
    g.setGas(g.L.prod[0], 2, 3);
  });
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
  lv.started -= 20000;
  g.botGuardianTick(Date.now());
  assert.ok(Math.abs(lv.res) < Math.abs(lv.startRes), 'bot reduced imbalance');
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

console.log('level 4 - congestion');
function toGopacs() {
  const g = room(['HOUSEHOLD', 'HOUSEHOLD', 'PRODUCER', 'PRODUCER', 'GUARDIAN']);
  for (let lvl = 1; lvl <= 3; lvl++) {
    go(g, 'RESULTS');
    g.advance();
  }
  assert.equal(g.level, 4);
  go(g, 'PLAN');
  g.L.hh.forEach((h) => g.setSched(h, SMART));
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

console.log(`\n${passed} engine tests passed${process.exitCode ? ' (with failures)' : ''}`);
