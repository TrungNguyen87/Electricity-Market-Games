// The end-of-level reveal (public/js/host/reveal.js, UMD): the story generators are PURE, so we can check them here.
//   1. synthetic pubs: every branch of the four stories, plus empty / partial / hostile input (never throws, never NaN / undefined)
//   2. pubs produced by the REAL engine (random plans, helpers, trades, cable pairs, 4 levels, many seeds):
//        - no NaN / undefined / null / [object in any text
//        - every number printed in a text is a fact computed from the pub (story.facts) or one of the game's fixed prices
//        - the key facts match an independent recomputation from the pub
//        - NO claim of a price spike / import / gas-set price when the prices of that day did not do that
//        - no invented real-world term: story.term is one of the known terms, every acronym is a known one
// reveal.js is the ONE file where real-world names (EPEX, TenneT, GOPACS ...) are allowed, so the in-play jargon ban is NOT enforced here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Game, COST, householdPlan } from '../server/engine.js';

const SRC = fs.readFileSync(new URL('../public/js/host/reveal.js', import.meta.url), 'utf8');
const mod = { exports: {} };
vm.runInNewContext(SRC, { module: mod, exports: mod.exports, console }); // no `window` here: only the pure half installs
const R = mod.exports;
const J = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const story = (level, pub) => J(R.story(level, pub));

let passed = 0;
const t = (name, fn) => {
  try {
    fn();
    passed++;
    console.log('  ✓', name);
  } catch (e) {
    console.error('  ✗', name, '\n   ', e.stack ? e.stack.split('\n').slice(0, 4).join('\n    ') : e.message);
    process.exitCode = 1;
  }
};

const KNOWN_TERMS = new Set([
  'Day-ahead auction · merit-order pricing', 'Day-ahead merit-order herding',
  'Imbalance settlement', 'Intraday market', 'Grid congestion · GOPACS',
]);
const KNOWN_NAMES = new Set(['EPEX', 'ETPA', 'TenneT', 'GOPACS', 'IDCONS', 'FCR', 'aFRR', 'HEMS', 'BRP', 'DOWN', 'UP', 'ONE', 'BLACKOUT']);
const FIXED = new Set([0, 10, 50, 90, 100]); // the game's fuel prices (€0 sun, €10 wind, €90 gas, €100 import) and the 50 Hz of the grid
const textOf = (s) => [s.headline, s.lede, s.term, s.termNote, s.body, s.doYou].filter((x) => x != null).join(' \n ');

function flat(o, out = []) {
  if (o && typeof o === 'object') Object.values(o).forEach((v) => flat(v, out));
  else if (typeof o === 'number') out.push(o);
  return out;
}
function checkText(s, label) {
  for (const k of ['headline', 'term', 'body', 'doYou']) assert.ok(typeof s[k] === 'string' && s[k].length > 8, `${label}: ${k} must be a real string`);
  const all = textOf(s);
  assert.ok(!/NaN|undefined|null|\[object|Infinity|\$\{|\bfalse\b|\btrue\b/.test(all), `${label}: bad token in text: ${all}`);
  assert.ok(s.headline.length <= 240, `${label}: headline too long (${s.headline.length})`);
  assert.ok(s.body.split(/(?<=[.!?])\s+/).length <= 4, `${label}: the explanation must stay at 2-3 sentences`);
  assert.ok(!/\s{3,}\n|\s\.\s|,,|\.\./.test(all.replace(/ {2}/g, ' ')), `${label}: stray punctuation: ${all}`);
  assert.ok(KNOWN_TERMS.has(s.term), `${label}: unknown term "${s.term}"`);
  for (const w of all.match(/\b[a-z]*[A-Z][A-Za-z]*[A-Z][A-Za-z]*\b|\b[A-Z]{2,}\b/g) || []) assert.ok(KNOWN_NAMES.has(w), `${label}: invented name/acronym "${w}"`);
  // every number in the text is a fact of this pub (or a fixed game price)
  const facts = new Set(flat(s.facts));
  const plain = all.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, ' ');
  for (const m of plain.match(/\d+(?:\.\d+)?/g) || []) {
    const v = parseFloat(m);
    assert.ok(facts.has(v) || FIXED.has(v), `${label}: number ${m} in the text is not a fact of the pub (facts: ${[...facts]}) - text: ${all}`);
  }
}

// ───────────────────────────── 1. synthetic pubs ─────────────────────────────
console.log('story generators - synthetic pubs');
const stk = (solar, wind, gas, imp = 0, acc) => ({ solar: { off: solar, acc: acc ? acc[0] : solar }, wind: { off: wind, acc: acc ? acc[1] : wind }, gas: { off: gas, acc: acc ? acc[2] : 0 }, import: imp });
function pub1({ demand, stacks, hh, hems }) {
  const price = demand.map((d, s) => { const st = stacks[s]; return d === 0 ? 0 : d <= st.solar.off ? 0 : d <= st.solar.off + st.wind.off ? 10 : d <= st.solar.off + st.wind.off + st.gas.off ? 90 : 100; });
  return { level: 1, phase: 'RESULTS', market: { demand, price, stacks }, plans: { hh }, hems, counts: { hh: hh.length } };
}
const home = (ev, laundry, hemsK = null) => ({ sched: { ev, laundry, bat: [0, 0, 0, 0], hems: hemsK }, hems: hemsK });
t('L1: the herd moved into the sun but the price did NOT move: say what happened, name the headroom, no spike', () => {
  const p = pub1({ demand: [3, 6, 9, 3], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)], hh: [home([2, 1], 2, 'price'), home([2, 1], 2, 'price'), home([2, 1], 2, 'price')], hems: { price: 3 } });
  const s = story(1, p);
  checkText(s, 'herd-calm');
  assert.match(s.headline, /3 homes piled into ☀️ Afternoon: demand reached 9 bricks against 9 free sun bricks/);
  assert.match(s.lede, /stayed €0, but one more brick and wind \(€10\) would have set it/);
  assert.match(s.lede, /3 homes let .*Lowest Bill decide, and 3 of them charged the car in ☀️ Afternoon at the same moment/);
  assert.equal(s.term, 'Day-ahead merit-order herding');
  assert.ok(!/spike|soar|jump|skyrocket|shot up|surge/i.test(textOf(s)));
});
t('L1: room left under the sun -> says how many bricks of room, no herd claim for a single Lowest-Bill home', () => {
  const p = pub1({ demand: [3, 4, 5, 3], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)], hh: [home([2, 1], 2, 'price'), home([2, 0], 3), home([3, 0], 3)], hems: { price: 1 } });
  const s = story(1, p);
  checkText(s, 'room');
  assert.match(s.lede, /room for 4 more bricks before wind \(€10\)/);
  assert.equal(s.term, 'Day-ahead auction · merit-order pricing');
  assert.ok(!/Lowest Bill decide/.test(s.lede));
});
t('L1: "piled into" only for a real pile (>= a third of the homes); no habit / Lowest-Bill claims when the plans are not in the pub', () => {
  const many = Array.from({ length: 9 }, (_, i) => (i < 2 ? home([2, 1], 2) : home([3, 0], 3)));
  let s = story(1, pub1({ demand: [3, 3, 10, 9], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)], hh: many, hems: { price: 0 } })); // busiest = Afternoon, where only 2 of 9 homes run something
  checkText(s, 'few'); assert.doesNotMatch(s.headline, /piled/); assert.match(s.headline, /was the busiest hour/);
  const p = pub1({ demand: [3, 3, 9, 3], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)], hh: [], hems: { price: 3 } });
  p.counts = { hh: 3 };
  s = story(1, p); checkText(s, 'no plans');
  assert.doesNotMatch(s.doYou, /habit|Lowest Bill/); assert.doesNotMatch(textOf(s), /piled|Lowest Bill decide/);
});
t('L1: wind sets the price / gas sets the price / imports: each claim only in its own case', () => {
  const base = { hh: [home([3, 0], 3), home([3, 0], 3), home([3, 0], 3)], hems: { price: 0 } };
  const w = story(1, pub1({ ...base, demand: [3, 3, 3, 11], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(6, 6, 9)] }));
  checkText(w, 'wind'); assert.match(w.headline, /so wind \(€10\) set the price\./); assert.ok(!/gas \(€90\) set the price/.test(textOf(w)));
  const g = story(1, pub1({ ...base, demand: [3, 3, 3, 9], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)] }));
  checkText(g, 'gas'); assert.match(g.headline, /more than the 3 cheap sun and wind bricks, so gas \(€90\) set the price for everybody\./); assert.match(g.lede, /cheapest hour of the day cost €0/);
  const i = story(1, pub1({ ...base, demand: [3, 3, 3, 9], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 0, 6)] }));
  checkText(i, 'import'); assert.match(i.headline, /6 bricks had to be imported at €100/);
});
t('L1: empty, null, partial and hostile pubs fall back to the generic card without throwing', () => {
  for (const p of [undefined, null, {}, { market: {} }, { market: { demand: [NaN, 'x', null, undefined] }, plans: { hh: [{}, null] } }, 'str', 42, [], { plans: { hh: [{ sched: { ev: 'no', laundry: 'x' } }] } }]) {
    for (const lv of [1, 2, 3, 4, 0, 9, NaN, undefined]) {
      const s = story(lv, p);
      checkText(s, `generic L${lv}`);
      assert.ok(s.level >= 1 && s.level <= 4);
    }
  }
  assert.equal(story(1, null).generic, true);
});
const slotRow = (o) => ({ slot: 2, startRes: -2, endRes: 0, hz: 50, blackout: false, assistUp: 0, assistDown: 0, reserve: 0, fees: [], ...o });
function pub2(rows, extra = {}) {
  return { level: 2, phase: 'RESULTS', slotLog: rows, events: [{ slot: 2, tech: 'solar', label: 'Storm cloud over the solar fields', icon: '⛈️', revealed: true }], guardian: { blackouts: rows.filter((r) => r.blackout).length, spent: 150 }, counts: { hh: 3 }, ...extra };
}
t('L2: helped / half helped / nobody helped / blackout / a calm sky', () => {
  const calm = [0, 1, 2, 3].map((slot) => slotRow({ slot, startRes: 0, endRes: 0 }));
  let s = story(2, pub2(calm)); checkText(s, 'calm'); assert.match(s.headline, /stayed in balance at 50\.00 Hz/); assert.equal(s.kind, 'calm');
  const helped = [slotRow({ slot: 2, startRes: -3, endRes: 0, assistUp: 2, reserve: 1, hz: 50 })];
  s = story(2, pub2(helped, { stats: { helpers: 2 } })); checkText(s, 'helped'); assert.match(s.headline, /Storm cloud over the solar fields: the grid was 3 bricks short in ☀️ Afternoon/); assert.match(s.lede, /2 helper bricks and 1 reserve brick restored 50\.00 Hz/);
  const half = [slotRow({ slot: 2, startRes: -4, endRes: -2, assistUp: 1, reserve: 1, hz: 49.87 })];
  s = story(2, pub2(half)); checkText(s, 'half'); assert.match(s.lede, /got it to 49\.87 Hz, with 2 bricks still short/);
  const none = [slotRow({ slot: 3, startRes: 1, endRes: 1, hz: 50.07 })];
  s = story(2, pub2(none, { events: [] })); checkText(s, 'none'); assert.match(s.headline, /A surprise: the grid was 1 brick long in 🌆 Evening/); assert.match(s.lede, /Nobody helped, so it settled at 50\.07 Hz with 1 brick still long/);
  const black = [slotRow({ slot: 2, startRes: -9, endRes: -9, hz: 49.2, blackout: true })];
  s = story(2, pub2(black)); checkText(s, 'blackout'); assert.match(s.lede, /BLACKOUT at 49\.20 Hz/); assert.equal(s.kind, 'blackout'); assert.match(s.doYou, /1 blackout\b/);
});
const gopSlot = (o) => ({ flow: 0, overload: 0, relief: 0, sponge: 0, inject: 0, exporter: 'E', ...o });
const pub4 = (slots, o = {}) => ({ level: 4, phase: 'RESULTS', gop: { slots, bounty: 60, total: slots.reduce((n, x) => n + x.overload, 0), cap: 3 }, guardian: { bursts: 0, spent: 0 }, ...o });
t('L3 and L4: the Bazaar (nothing missing / nothing repaired / all repaired / some left) and the cable (calm / paired / tripped)', () => {
  const st3 = (o) => ({ stats: { holesOpen: [0, 0, 0, 0], holesClose: [0, 0, 0, 0], trades: 0, tradeEur: 0, offers: 0, ...o }, events: [{ slot: 3, label: 'Wind drops', revealed: true }] });
  let s = story(3, { level: 3, ...st3({}) }); checkText(s, 'quiet'); assert.match(s.headline, /nobody was missing a brick/); assert.equal(s.kind, 'calm');
  s = story(3, { level: 3, ...st3({ holesOpen: [0, 0, 0, 4], holesClose: [0, 0, 0, 4], offers: 2 }) }); checkText(s, 'none-repaired'); assert.match(s.headline, /4 bricks went missing, and nobody repaired them/);
  s = story(3, { level: 3, ...st3({ holesOpen: [0, 0, 0, 3], holesClose: [0, 0, 0, 0], trades: 3, tradeEur: 230, offers: 3 }) }); checkText(s, 'fixed'); assert.match(s.lede, /3 trades cost €230 in total, about €77 each\. Every hole was closed\./);
  s = story(3, { level: 3, ...st3({ holesOpen: [0, 1, 0, 3], holesClose: [0, 0, 0, 3], trades: 1, tradeEur: 110, offers: 1 }) }); checkText(s, 'partly'); assert.match(s.lede, /3 holes still open at closing time/);
  assert.equal(story(3, { level: 3, events: [] }).generic, true, 'no stats -> generic card, no invented numbers');
  s = story(4, pub4([gopSlot({ flow: 2 }), gopSlot({ flow: -3 })])); checkText(s, 'cable calm'); assert.match(s.headline, /never overloaded: its busiest hour carried 3 bricks of the 3 it can take/);
  s = story(4, pub4([gopSlot({ flow: 4, overload: 1, relief: 1, sponge: 1, inject: 1 })], { stats: { overload: 1, pipeTrips: 0, bountyPaid: 120 } })); checkText(s, 'paired');
  assert.match(s.headline, /asked to carry 4 bricks but holds only 3: the extra brick was relieved by paired actions/); assert.match(s.lede, /bounty of €60 per brick cost €120 in total/); assert.match(s.doYou, /1 pair\b/);
  s = story(4, pub4([gopSlot({ flow: 6, overload: 3, relief: 1, sponge: 1, inject: 1 })], { guardian: { bursts: 2, spent: 0 }, stats: { overload: 3, pipeTrips: 2, bountyPaid: 120 } })); checkText(s, 'tripped');
  assert.match(s.headline, /1 of the 3 extra bricks were relieved/); assert.match(s.lede, /2 bricks could not be paired: the cable tripped/);
});
t('a frozen pub is never mutated, and the same pub always gives the same story', () => {
  const p = J(pub1({ demand: [3, 6, 9, 3], stacks: [stk(0, 6, 9), stk(6, 3, 9), stk(9, 3, 9), stk(0, 3, 9)], hh: [home([2, 1], 2, 'price'), home([2, 1], 2, 'price')], hems: { price: 2 } }));
  const deep = (o) => { Object.values(o).forEach((v) => v && typeof v === 'object' && deep(v)); return Object.freeze(o); };
  deep(p);
  assert.deepEqual(story(1, p), story(1, p));
});
t('the four concept cards: one per level, unique ids, real names only here', () => {
  const c = J(R.CARDS);
  assert.deepEqual(c.map((x) => x.level), [1, 2, 3, 4]);
  assert.deepEqual(c.map((x) => x.title), ['EPEX Spot', 'TenneT', 'Intraday', 'GOPACS']);
  assert.equal(new Set(c.map((x) => x.id)).size, 4);
  for (const x of c) assert.ok(x.line.length > 40 && x.toy && x.sub && /^#[0-9a-f]{6}$/i.test(x.color));
  for (let lv = 1; lv <= 4; lv++) assert.equal(story(lv, null).card, c[lv - 1].id);
});

// ───────────────────────────── 2. pubs produced by the real engine ─────────────────────────────
console.log('story generators - real engine games (random plans, 4 levels)');
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const pick = (r, a) => a[Math.floor(r() * a.length)];
function playGame(seed) {
  const r = rng(seed * 7919 + 13);
  const nH = 1 + Math.floor(r() * 6), nP = 1 + Math.floor(r() * 3), nG = r() < 0.8 ? 1 : 0;
  const g = new Game('RV' + seed, 'h');
  for (let i = 0; i < nH; i++) g.addPlayer('H' + i, 'HOUSEHOLD');
  for (let i = 0; i < nP; i++) g.addPlayer('P' + i, 'PRODUCER');
  for (let i = 0; i < nG; i++) g.addPlayer('G' + i, 'GUARDIAN');
  g.start();
  const out = [];
  const style = pick(r, ['herd', 'random', 'habit', 'sun']); // how the households plan
  const gasStyle = pick(r, ['fit', 'fit', 'none', 'random']);
  let guard = 0;
  while (g.phase !== 'FINAL' && guard++ < 400) {
    const L = g.L;
    if (g.phase === 'PLAN') {
      L.hh.forEach((h, i) => {
        if (!h.human) return;
        const sc = { herd: { ev: [2, 1], laundry: 2, hems: 'price' }, habit: { ev: [3, 0], laundry: 3, hems: null }, sun: { ev: [2, 1], laundry: 2, hems: null }, random: { ev: pick(r, [[0, 1], [1, 2], [2, 3], [0, 3], [1, 3]]), laundry: Math.floor(r() * 4), hems: pick(r, [null, 'price', 'self', 'trader']) } }[style];
        g.setSched(h, { ...sc, bat: style === 'random' ? [Math.floor(r() * 3) - 1, Math.floor(r() * 3) - 1, 0, Math.floor(r() * 3) - 1] : [0, 0, 0, 0] });
      });
      L.prod.forEach((p) => {
        if (!p.human) return;
        if (gasStyle === 'fit') g.autoFit(p);
        else if (gasStyle === 'random') for (let s = 0; s < 4; s++) g.setGas(p, s, Math.floor(r() * (p.fleet.gas[s] + 1)));
      });
    }
    if (g.phase === 'INTRADAY') {
      for (const h of L.hh) if (h.human && r() < 0.7) g.list(h, Math.floor(r() * 4), 40 + 5 * Math.floor(r() * 8));
      for (const p of L.prod) for (let s = 0; s < 4; s++) while (g.holes(p, s) > 0 && r() < 0.8) { const l = L.listings.filter((x) => x.slot === s).sort((a, b) => a.price - b.price)[0]; if (!l || g.buy(p, l.id)) break; }
      if (L.guardian.human && r() < 0.6) g.prebuy(L.guardian, Math.floor(r() * 4));
    }
    if (g.phase === 'GOPACS') for (const a of [...L.hh, ...L.prod]) if (a.human) for (let s = 0; s < 4; s++) if (r() < 0.6) g.gop(a, s);
    if (g.phase === 'LIVE' && L.live && L.live.active) {
      for (const a of [...L.hh, ...L.prod]) if (a.human && r() < 0.5) g.assist(a);
      if (L.guardian.human && r() < 0.5) g.reserve(L.guardian);
    }
    if (g.phase === 'RESULTS') out.push(J(g.publicView()));
    g.advance();
  }
  return out;
}
const kinds = {};
const dayPrices = (p) => (p.market && p.market.price) || [];
t('every story from 60 random engine games: clean text, numbers are facts, claims match the day, known terms only', () => {
  let n = 0;
  for (let seed = 1; seed <= 60; seed++) {
    for (const pub of playGame(seed)) {
      const lv = pub.level;
      const s = story(lv, pub);
      const label = `seed ${seed} L${lv} (${s.kind})`;
      kinds[lv + ':' + s.kind] = (kinds[lv + ':' + s.kind] || 0) + 1;
      checkText(s, label);
      assert.equal(s.generic, undefined, `${label}: a played level must give a data story, not the generic card`);
      const all = textOf(s);
      const price = dayPrices(pub);
      if (lv === 1) {
        const d = pub.market.demand;
        const f = d.reduce((b, v, i) => (v > d[b] || (v === d[b] && price[i] >= price[b]) ? i : b), 0);
        assert.equal(s.facts.demand, d[f], label + ': demand of the busiest slot');
        assert.equal(s.facts.slot, f);
        assert.ok(s.headline.includes(`demand reached ${d[f]} ${d[f] === 1 ? 'brick' : 'bricks'}`), label + ': headline names the real demand');
        assert.ok(!/gas \(€90\) set the price/.test(all) || price.includes(90), label + ': gas never set a price that day');
        assert.ok(!/had to be imported/.test(all) || price.includes(100), label + ': no imports that day');
        assert.ok(!/wind \(€10\) set the price/.test(all) || price[f] === 10, label + ': wind did not set the busiest price');
        if (Math.max(...price) < 90) assert.ok(!/spike|spiked|soar|skyrocket|shot up|surge|jumped|climbed/i.test(all), label + ': claimed a spike on a day without one');
        if (price[f] === 0) assert.match(s.lede, /The price stayed €0/);
        assert.equal(s.facts.homes, pub.plans.hh.length);
        const herdHomes = pub.plans.hh.filter((h) => h.hems === 'price').length;
        if (!(herdHomes >= 2)) assert.ok(!/Lowest Bill decide/.test(all), label + ': no herd claim without two Lowest Bill homes');
        if (/Lowest Bill decide/.test(all)) assert.ok(herdHomes >= 2 && s.term === 'Day-ahead merit-order herding');
      }
      if (lv === 2) {
        const gaps = pub.slotLog.map((x) => Math.abs(x.startRes));
        if (sum(gaps) === 0) assert.match(s.headline, /stayed in balance/);
        else {
          const wi = gaps.reduce((b, v, i) => (v >= gaps[b] ? i : b), 0);
          assert.equal(s.facts.gap, gaps[wi]);
          assert.equal(s.facts.totalGap, sum(gaps));
          assert.equal(/BLACKOUT/.test(all), !!pub.slotLog[wi].blackout, label + ': the BLACKOUT words appear exactly when the worst slot blacked out');
          assert.equal(s.facts.blackouts, pub.guardian.blackouts);
          assert.equal(s.facts.reserve, sum(pub.slotLog.map((x) => x.reserve)));
        }
      }
      if (lv === 3) {
        const st = pub.stats;
        assert.equal(s.facts.open, sum(st.holesOpen));
        assert.equal(s.facts.trades, st.trades);
        assert.equal(s.facts.left, sum(st.holesClose));
        assert.equal(sum(st.holesOpen) - st.trades, sum(st.holesClose), label + ': engine invariant holes open - trades = holes left');
        if (st.trades === 0) assert.ok(!/got repaired|trades cost/.test(all), label + ': nothing was repaired');
        if (sum(st.holesClose) > 0) assert.ok(!/Every hole was closed/.test(all), label + ': holes were left open');
      }
      if (lv === 4) {
        assert.equal(s.facts.cap, pub.gop.cap);
        assert.equal(s.facts.peak, Math.max(...pub.gop.slots.map((x) => Math.abs(x.flow))));
        if (pub.stats.overload === 0) assert.match(s.headline, /never overloaded/);
        else { assert.equal(s.facts.pairs, sum(pub.gop.slots.map((x) => x.relief))); assert.equal(s.facts.overload, pub.stats.overload); }
        if (pub.stats.pipeTrips === 0) assert.ok(!/cable tripped/.test(all), label + ': the cable never tripped');
      }
      n++;
    }
  }
  assert.ok(n >= 200, `expected ~240 level stories, got ${n}`);
  console.log('    coverage:', JSON.stringify(kinds));
  const l1 = Object.keys(kinds).filter((k) => k.startsWith('1:')).length;
  assert.ok(l1 >= 3, 'the random games should reach at least 3 different Level-1 outcomes');
  assert.ok(Object.keys(kinds).some((k) => k.startsWith('2:')) && Object.keys(kinds).some((k) => k.startsWith('3:')) && Object.keys(kinds).some((k) => k.startsWith('4:')));
});
t('a level-N pub given to the other levels\' stories never throws or prints NaN', () => {
  const pubs = playGame(5);
  for (const pub of pubs) for (let lv = 1; lv <= 4; lv++) checkText(story(lv, pub), `L${pub.level} pub as L${lv}`);
});

console.log(`\n${passed} reveal tests passed${process.exitCode ? ' (with failures)' : ''}`);
void COST; void householdPlan;
