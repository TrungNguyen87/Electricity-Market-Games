// HEMS autopilot presets (public/js/hems.js, UMD) checked against the REAL engine (server/engine.js householdPlan).
// No dependencies, picked up automatically by test/run-all.js.  Fast (< 2 s).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { householdPlan, NAIVE, SMART, FUSE_MAX, SOC_CAP, BAT_START } from '../server/engine.js';

// ── load hems.js the way a CommonJS consumer would (the package is "type":"module", so use vm + a fake `module`) ──
const SRC = fs.readFileSync(new URL('../public/js/hems.js', import.meta.url), 'utf8');
const mod = { exports: {} };
vm.runInNewContext(SRC, { module: mod, exports: mod.exports, console });
// the vm context has its own Array/Object prototypes: round-trip results through JSON so deepStrictEqual compares like with like
const J = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const raw = mod.exports;
const hems = {
  ...raw,
  plan: (strat, o) => J(raw.plan(strat, o)),
  evaluate: (p, o) => J(raw.evaluate(p, o)),
};

let n = 0;
const ok = (msg) => { n++; console.log('  ✓', msg); };

// seeded PRNG (mulberry32) so a failure is reproducible
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// price vectors: real tiers (0 / 10 / 90 / 100), arbitrary euros, all-equal, all-zero and heavy ties
function priceVectors(count, seed) {
  const r = rng(seed);
  const TIERS = [0, 10, 90, 100];
  const out = [[0, 0, 0, 0], [10, 10, 10, 10], [100, 100, 100, 100], [0, 0, 0, 90], [90, 0, 0, 90], [100, 90, 10, 0], [0, 10, 90, 100], [10, 0, 0, 90], [0, 90, 0, 90]];
  while (out.length < count) {
    const mode = Math.floor(r() * 4);
    const v = [0, 1, 2, 3].map(() => (mode === 0 ? TIERS[Math.floor(r() * 4)] : mode === 1 ? Math.floor(r() * 101) : mode === 2 ? [0, 10][Math.floor(r() * 2)] : Math.floor(r() * 4) * 30));
    out.push(v);
  }
  return out;
}
const sched = (p) => ({ ev: p.ev, laundry: p.laundry, bat: p.bat, hems: p.hems });
const billOf = (price, grid) => grid.reduce((t, g, s) => t + g * price[s], 0);

console.log('hems presets');

// ── 0. constants agree with the engine, evaluate() is a faithful mirror of householdPlan() ──
assert.equal(FUSE_MAX, 3);
assert.equal(SOC_CAP, 2);
assert.equal(BAT_START, 2);
{
  const r = rng(7);
  for (let i = 0; i < 3000; i++) {
    const a = Math.floor(r() * 4);
    let b = Math.floor(r() * 4);
    if (b === a) b = (a + 1) % 4;
    const s = { ev: [a, b], laundry: Math.floor(r() * 4), bat: [0, 0, 0, 0].map(() => Math.floor(r() * 3) - 1) };
    const mine = hems.evaluate(s, { soc0: BAT_START, fuseMax: FUSE_MAX, cap: SOC_CAP });
    const eng = householdPlan(s);
    for (const k of ['bat', 'shed', 'blocked', 'grid', 'attempt', 'soc']) assert.deepEqual(mine[k], eng[k], `evaluate().${k} differs for ${JSON.stringify(s)}`);
    assert.equal(mine.socEnd, eng.socEnd);
    assert.equal(mine.ok, !eng.shed.some(Boolean) && !eng.blocked.some(Boolean) && Math.max(...eng.grid) <= FUSE_MAX);
  }
  ok('evaluate() mirrors engine.householdPlan on 3000 random schedules (grid, shed, blocked, soc, attempt, bat)');
}

// ── 1. legality: every strategy, 2000 price vectors (ties, zeros, equal prices included) ──
const V = priceVectors(2000, 20240601);
for (const strat of hems.STRATEGIES) {
  for (const price of V) {
    const p = hems.plan(strat, { price, soc0: BAT_START, fuseMax: FUSE_MAX, current: SMART });
    assert.ok(p, `${strat}: a plan for ${price}`);
    assert.equal(p.hems, strat);
    assert.equal(p.ev.length, 2);
    assert.ok(p.ev[0] !== p.ev[1], `${strat}: EV slots must be distinct (${price} -> ${p.ev})`);
    p.ev.forEach((x) => assert.ok(Number.isInteger(x) && x >= 0 && x <= 3));
    assert.ok(Number.isInteger(p.laundry) && p.laundry >= 0 && p.laundry <= 3);
    assert.equal(p.bat.length, 4);
    p.bat.forEach((x) => assert.ok(x === -1 || x === 0 || x === 1));
    const e = householdPlan(sched(p));
    assert.ok(!e.shed.some(Boolean), `${strat}: no fuse trip for ${price} -> ${JSON.stringify(p)}`);
    assert.ok(!e.blocked.some(Boolean), `${strat}: no blocked battery step for ${price}`);
    assert.ok(Math.max(...e.grid) <= FUSE_MAX, `${strat}: grid <= 3 for ${price}`);
    assert.deepEqual(e.bat, p.bat, `${strat}: every requested battery step is effective`);
    assert.ok(e.grid.every((g) => g >= 0));
  }
  ok(`${strat}: 2000 price vectors -> always a legal plan (distinct EV slots, no shed, no blocked, grid <= 3)`);
}

// ── 2. determinism + herd reproducibility: same prices -> identical plan, whatever `current` was ──
{
  const currents = [undefined, NAIVE, SMART, { ev: [0, 1], laundry: 0, bat: [1, 1, 0, 0] }, { ev: [1, 1], laundry: 9 }, null];
  for (const price of V.slice(0, 300)) {
    for (const strat of hems.STRATEGIES) {
      const ref = JSON.stringify(hems.plan(strat, { price, soc0: 2, fuseMax: 3 }));
      for (const cur of currents) assert.equal(JSON.stringify(hems.plan(strat, { price: price.slice(), soc0: 2, fuseMax: 3, current: cur })), ref, `${strat}: the plan must not depend on 'current'`);
    }
  }
  ok('deterministic: identical plan for identical prices, independent of `current` (blind herding is reproducible)');
  // 5 "homes" on the same provisional prices all land on the same hours
  const price = [10, 0, 0, 90];
  const homes = [0, 1, 2, 3, 4].map((i) => hems.plan('price', { price, soc0: 2, fuseMax: 3, current: i % 2 ? NAIVE : SMART }));
  homes.forEach((h) => assert.deepEqual(h, homes[0]));
  ok('herd: 5 homes on the same prices run exactly the same plan');
}

// ── 3. strategy guarantees ──
for (const price of V) {
  const t = hems.plan('trader', { price });
  const et = householdPlan(sched(t));
  assert.deepEqual(t.bat, [0, 0, 0, 0], 'trader never touches the battery');
  assert.equal(et.socEnd, SOC_CAP, 'trader leaves the battery FULL (soc 2)');
  assert.deepEqual(et.soc, [2, 2, 2, 2]);
  const s = hems.plan('self', { price });
  const es = householdPlan(sched(s));
  assert.deepEqual(s.bat, [0, 0, 0, 0], 'self keeps the battery idle');
  assert.ok(Math.max(...es.grid) <= 2, `self: never more than 2 bricks in a slot (${price} -> ${es.grid})`);
}
ok("'trader' leaves soc 2 and the battery untouched, 'self' never exceeds 2 bricks per slot (2000 vectors)");

// ── 4. 'price' never costs more than the old NAIVE habit; trader/self never beat 'price' ──
for (const price of V) {
  const naive = billOf(price, householdPlan({ ev: NAIVE.ev, laundry: NAIVE.laundry, bat: [0, 0, 0, 0] }).grid);
  const p = hems.plan('price', { price });
  const bill = billOf(price, householdPlan(sched(p)).grid);
  assert.ok(bill <= naive, `price (${bill}) must not cost more than the naive plan (${naive}) for ${price}`);
  for (const other of ['trader', 'self']) {
    const o = hems.plan(other, { price });
    const ob = billOf(price, householdPlan(sched(o)).grid);
    assert.ok(bill <= ob, `price (${bill}) must not be dearer than ${other} (${ob}) for ${price}`);
  }
  assert.equal(hems.cost(p, price), bill, 'hems.cost agrees with the engine bill');
}
ok("'price' is never dearer than the NAIVE habit, nor than 'trader' / 'self' (2000 vectors)");

// ── 5. 'price' equals the brute-force optimum (independent search straight on the engine) on 200 random vectors ──
{
  // all candidate schedules, judged ONLY by engine.householdPlan
  const all = [];
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 4; b++)
      for (let l = 0; l < 4; l++)
        for (let i = 0; i < 81; i++) {
          const bat = [0, 1, 2, 3].map((k) => Math.floor(i / 3 ** k) % 3 - 1);
          const s = { ev: [a, b], laundry: l, bat };
          const e = householdPlan(s);
          if (e.shed.some(Boolean) || e.blocked.some(Boolean) || Math.max(...e.grid) > FUSE_MAX) continue;
          all.push({ s, grid: e.grid });
        }
  assert.ok(all.length <= 2000, `legal plans: ${all.length}`);
  const r = rng(99);
  const vecs = priceVectors(200, 4242).map((v, i) => (i < 20 ? v : [0, 1, 2, 3].map(() => Math.floor(r() * 111))));
  for (const price of vecs) {
    let best = Infinity;
    for (const c of all) best = Math.min(best, billOf(price, c.grid));
    const p = hems.plan('price', { price, soc0: 2, fuseMax: 3 });
    assert.equal(billOf(price, householdPlan(sched(p)).grid), best, `price must reach the optimum ${best} for ${price}`);
  }
  ok(`'price' reaches the brute-force optimum on ${vecs.length} vectors (${all.length} legal plans searched through the engine)`);
}

// ── 6. tie-break order (Afternoon -> Morning -> Night -> Evening) ──
{
  const eq = [5, 5, 5, 5];
  // 'price' spends the full battery (free stored bricks always lower the bill), preferring Afternoon then Morning
  assert.deepEqual(hems.plan('price', { price: eq }), { ev: [1, 2], laundry: 2, bat: [0, -1, -1, 0], hems: 'price' });
  assert.deepEqual(hems.plan('trader', { price: eq }), { ev: [1, 2], laundry: 2, bat: [0, 0, 0, 0], hems: 'trader' });
  assert.deepEqual(hems.plan('self', { price: eq }), { ev: [1, 2], laundry: 0, bat: [0, 0, 0, 0], hems: 'self' });
  // equal cheap slots: the preferred one wins; with the dear slot excluded
  assert.deepEqual(hems.plan('price', { price: [0, 0, 0, 90] }).ev, [1, 2]);
  assert.deepEqual(hems.plan('self', { price: [0, 0, 90, 0] }).ev, [0, 1], 'self: cheapest two slots first, then the preference order');
  ok('ties are broken Afternoon -> Morning -> Night -> Evening, deterministically');
}

// ── 7. a realistic Level-1 picture: prices 10 / 0 / 0 / 90 ──
{
  const price = [10, 0, 0, 90];
  const p = hems.plan('price', { price });
  const e = householdPlan(sched(p));
  assert.ok(p.ev.every((s) => s === 1 || s === 2), 'EV in the free slots');
  assert.ok(p.laundry === 1 || p.laundry === 2, 'laundry in a free slot');
  assert.equal(billOf(price, e.grid), 0, 'with a full battery the whole day can be paid for with free power + battery');
  assert.equal(e.grid[3], 0, 'no bricks from the street in the €90 evening');
  ok('Level-1 prices 10/0/0/90: EV + laundry land in the free hours and the evening is battery-powered');
}

// ── 8. hostile / odd input never throws, unknown strategy gives null, ESM-style loading attaches GL.hems ──
{
  assert.equal(hems.plan('nonsense', { price: [1, 2, 3, 4] }), null);
  for (const bad of [undefined, null, {}, { price: null }, { price: [NaN, 'x', undefined, -5] }, { price: [1, 2] }, { fuseMax: 0, price: [1, 2, 3, 4] }, { fuseMax: 1, price: [1, 2, 3, 4] }, { soc0: 0, price: [9, 9, 0, 9] }, { soc0: 9, cap: 9, price: [9, 9, 0, 9] }]) {
    for (const strat of hems.STRATEGIES) {
      const p = hems.plan(strat, bad);
      assert.ok(p && p.ev.length === 2 && p.ev[0] !== p.ev[1] && p.bat.length === 4, `${strat} survives ${JSON.stringify(bad)}`);
    }
  }
  // soc0 0: the battery cannot be discharged at first, so the plan must never start with a discharge
  const p0 = hems.plan('price', { price: [100, 0, 0, 100], soc0: 0 });
  const e0 = hems.evaluate(p0, { soc0: 0 });
  assert.ok(e0.ok, 'a plan that is legal for an empty battery');
  assert.notEqual(p0.bat[0], -1);
  // loading through ESM `import` (no `module`) puts the API on globalThis.GL
  await import('../public/js/hems.js');
  assert.equal(typeof globalThis.GL.hems.plan, 'function');
  ok('hostile input never throws; empty-battery plans are legal; ESM import exposes GL.hems');
}

console.log(`\nall ${n} hems checks passed`);
