// GL.hems - Home Energy Management System presets (owner: house).   Contract: docs/UI_V2_ARCHITECTURE.md section 3.4.
//
//   GL.hems.plan(strategy, { price:[4], soc0, fuseMax, current, cap }) -> { ev:[a,b], laundry, bat:[4], hems:strategy } | null
//        strategy 'price'  "Lowest Bill"            exhaustive search over every legal plan (<= 2 000), minimise sum(price[s] * grid[s]);
//                                                   the battery may cycle to dodge expensive slots
//                 'self'   "Max Self-Consumption"   fuse-safe: never more than 2 bricks per slot, load goes to the cheapest slots, battery idle
//                 'trader' "Grid Trader"            cheap slots for the EV + laundry, battery left FULL (bat all zero) as a reserve
//   GL.hems.evaluate(plan, { soc0, fuseMax, cap }) -> { grid, shed, blocked, bat, attempt, soc, socEnd, ok, maxGrid }   (mirror of engine.householdPlan)
//   GL.hems.cost(plan, price, opts) -> number         GL.hems.legal(plan, opts) -> boolean       GL.hems.same(a, b) -> boolean
//   GL.hems.STRATEGIES / META / NAIVE / SMART / PREF
//
// DETERMINISTIC on purpose: the same prices always give the same plan (ties are broken Afternoon -> Morning -> Night -> Evening, then
// the plan with the fewest battery actions, then the plan whose EV / laundry sit earliest in that preference order). That is what makes
// blind herding reproducible: every household that presses "Lowest Bill" on the same prices lands on the SAME hours.
// `current` is accepted for forward compatibility but never changes the result (except as a last-resort fallback when nothing is legal).
//
// UMD: works in Node (CommonJS `module.exports`, or ESM `import` -> globalThis.GL.hems) and in the browser (window.GL.hems). No dependencies.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else if (root) {
    root.GL = root.GL || {};
    root.GL.hems = root.GL.hems || api;
  }
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SLOTS = 4;
  const PREF = [2, 1, 0, 3]; // tie-break order: Afternoon, Morning, Night, Evening
  const RANK = [2, 1, 0, 3]; // RANK[slot] = position of the slot in PREF (PREF is its own inverse here)
  PREF.forEach((s, i) => (RANK[s] = i));

  const STRATEGIES = ['price', 'self', 'trader'];
  // names / one-liners for the UI (friendly words only: zero jargon in play)
  const META = {
    price: { id: 'price', title: 'Price-Reactive', sub: 'Lowest Bill', quote: 'Lowest Bill', blurb: 'Moves the car and the laundry to the cheap hours.' },
    self: { id: 'self', title: 'Max Self-Consumption', sub: 'Fuse-safe', quote: 'Max Self-Consumption', blurb: 'Never more than 2 bricks at once, so the fuse stays happy.' },
    trader: { id: 'trader', title: 'Grid Trader', sub: 'Keeps the battery full', quote: 'Grid Trader', blurb: 'Cheap hours for the car, battery kept full for trading.' },
  };
  const NAIVE = { ev: [3, 0], laundry: 3, bat: [0, 0, 0, 0] }; // the old habit: everything in the evening
  const SMART = { ev: [2, 1], laundry: 2, bat: [0, 0, 0, 0] };

  const isSlot = (v) => Number.isInteger(v) && v >= 0 && v < SLOTS;
  const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);
  const normBat = (bat) => {
    const out = [0, 0, 0, 0];
    if (Array.isArray(bat) && bat.length === SLOTS) for (let i = 0; i < SLOTS; i++) out[i] = typeof bat[i] === 'number' && Number.isFinite(bat[i]) ? Math.max(-1, Math.min(1, Math.trunc(bat[i]))) || 0 : 0;
    return out;
  };
  const cfgOf = (o) => {
    o = o || {};
    return { soc0: Math.max(0, Math.trunc(num(o.soc0, 2))), fuseMax: Math.max(1, Math.trunc(num(o.fuseMax, 3))), cap: Math.max(1, Math.trunc(num(o.cap, 2))) };
  };
  const normPrice = (p) => {
    const out = [0, 0, 0, 0];
    if (Array.isArray(p)) for (let i = 0; i < SLOTS; i++) out[i] = Math.max(0, num(p[i], 0));
    return out;
  };

  /** Mirror of engine.householdPlan (server/engine.js) with the battery start / fuse / capacity as parameters. */
  function evaluate(plan, o) {
    const c = cfgOf(o);
    const p = plan && typeof plan === 'object' ? plan : {};
    const ev = Array.isArray(p.ev) ? p.ev : [];
    const req = normBat(p.bat);
    const out = { bat: [0, 0, 0, 0], shed: [false, false, false, false], blocked: [false, false, false, false], grid: [0, 0, 0, 0], attempt: [0, 0, 0, 0], soc: [0, 0, 0, 0], socEnd: c.soc0, ok: true, maxGrid: 0 };
    let soc = c.soc0;
    for (let s = 0; s < SLOTS; s++) {
      const base = 1 + ev.filter((x) => x === s).length + (p.laundry === s ? 1 : 0);
      let eff = 0;
      if (req[s] > 0) {
        if (base >= c.fuseMax) out.shed[s] = true;
        else if (soc >= c.cap) out.blocked[s] = true;
        else eff = 1;
      } else if (req[s] < 0) {
        if (soc <= 0) out.blocked[s] = true;
        else eff = -1;
      }
      soc += eff;
      out.bat[s] = eff;
      out.grid[s] = base + eff;
      out.attempt[s] = base + req[s];
      out.soc[s] = soc;
      if (out.grid[s] > out.maxGrid) out.maxGrid = out.grid[s];
    }
    out.socEnd = soc;
    const evOk = ev.length === 2 && isSlot(ev[0]) && isSlot(ev[1]) && ev[0] !== ev[1];
    out.ok = evOk && isSlot(p.laundry) && !out.shed.some(Boolean) && !out.blocked.some(Boolean) && out.maxGrid <= c.fuseMax;
    return out;
  }
  const legal = (plan, o) => evaluate(plan, o).ok;
  const cost = (plan, price, o) => {
    const g = evaluate(plan, o).grid;
    const pr = normPrice(price);
    let t = 0;
    for (let s = 0; s < SLOTS; s++) t += pr[s] * g[s];
    return t;
  };
  const same = (a, b) => {
    if (!a || !b) return false;
    const ea = (a.ev || []).slice().sort(),
      eb = (b.ev || []).slice().sort();
    const ba = normBat(a.bat),
      bb = normBat(b.bat);
    return ea.length === eb.length && ea.every((x, i) => x === eb[i]) && a.laundry === b.laundry && ba.every((x, i) => x === bb[i]);
  };

  // every legal plan for a given (soc0, fuseMax, cap): <= 6 EV pairs x 4 laundry slots x 81 battery vectors = 1 944 candidates
  const cache = new Map();
  function candidates(c) {
    const key = c.soc0 + '|' + c.fuseMax + '|' + c.cap;
    if (cache.has(key)) return cache.get(key);
    const list = [];
    const BV = [-1, 0, 1];
    for (let a = 0; a < SLOTS; a++)
      for (let b = a + 1; b < SLOTS; b++)
        for (let l = 0; l < SLOTS; l++)
          for (const b0 of BV)
            for (const b1 of BV)
              for (const b2 of BV)
                for (const b3 of BV) {
                  const plan = { ev: [a, b], laundry: l, bat: [b0, b1, b2, b3] };
                  const e = evaluate(plan, c);
                  if (!e.ok) continue;
                  const ranks = [RANK[a], RANK[b]].sort((x, y) => x - y);
                  // deterministic preference key (smaller is better): the two EV ranks, the laundry rank, then the battery
                  // pattern read in PREF order with discharge -> 0, idle -> 1, charge -> 2
                  const batDigits = PREF.map((s) => (plan.bat[s] < 0 ? 0 : plan.bat[s] === 0 ? 1 : 2));
                  list.push({
                    plan,
                    grid: e.grid,
                    maxGrid: e.maxGrid,
                    batActions: Math.abs(b0) + Math.abs(b1) + Math.abs(b2) + Math.abs(b3),
                    batZero: b0 === 0 && b1 === 0 && b2 === 0 && b3 === 0,
                    pref: [ranks[0], ranks[1], RANK[l]].concat(batDigits),
                  });
                }
    cache.set(key, list);
    return list;
  }

  const lexLess = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
    return false;
  };
  /** cheapest legal plan under `filter`, ties broken by (fewest battery actions, preference key). Returns the candidate or null. */
  function search(price, c, filter) {
    let best = null;
    let bestCost = Infinity;
    for (const cand of candidates(c)) {
      if (filter && !filter(cand)) continue;
      let t = 0;
      for (let s = 0; s < SLOTS; s++) t += price[s] * cand.grid[s];
      if (!best || t < bestCost || (t === bestCost && (cand.batActions < best.batActions || (cand.batActions === best.batActions && lexLess(cand.pref, best.pref))))) {
        best = cand;
        bestCost = t;
      }
    }
    return best;
  }

  function plan(strategy, o) {
    if (STRATEGIES.indexOf(strategy) < 0) return null;
    o = o || {};
    const c = cfgOf(o);
    const price = normPrice(o.price);
    let best = null;
    if (strategy === 'price') best = search(price, c, null);
    else if (strategy === 'trader') best = search(price, c, (x) => x.batZero);
    else {
      // self: <= 2 bricks per slot, battery idle; relax only if the fuse is tiny
      best = search(price, c, (x) => x.batZero && x.maxGrid <= Math.min(2, c.fuseMax)) || search(price, c, (x) => x.batZero);
    }
    if (!best) {
      // nothing legal under these parameters (absurd fuseMax): keep the player's own plan if it is legal, else the classic smart plan
      const cur = o.current && Array.isArray(o.current.ev) ? { ev: o.current.ev.slice(), laundry: o.current.laundry, bat: normBat(o.current.bat) } : null;
      const pick = cur && legal(cur, c) ? cur : SMART;
      return { ev: pick.ev.slice().sort((x, y) => x - y), laundry: pick.laundry, bat: normBat(pick.bat), hems: strategy };
    }
    return { ev: best.plan.ev.slice(), laundry: best.plan.laundry, bat: best.plan.bat.slice(), hems: strategy };
  }

  return { plan, evaluate, legal, cost, same, STRATEGIES, META, NAIVE, SMART, PREF, normBat };
});
