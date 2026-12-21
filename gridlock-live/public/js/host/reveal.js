// Host RESULTS stage + the post-level "curtain pull" reveal + collectible concept cards (owner: reveal).
// Look: docs/art/10-curtain-pull-herding-card.jpg (primary), 09 (map), 01 (cards on the table), 02 (bricks).  CSS: css/reveal.css (all scoped under .rv-*).
//
// THIS IS THE ONLY FILE WHERE REAL-WORLD NAMES MAY APPEAR (EPEX Spot, merit order, TenneT, imbalance, intraday, BRP, GOPACS, redispatch ...).
// Everything in play stays friendly (contract rule 11); test/jargon.test.js exempts this file.
//
// Registers (merge, never replace):  GL.host.stages.RESULTS(pub, H)      the leaderboard stage (+ opens the reveal once per level per room)
//                                    GL.host.legacyResults(pub, H, final) the old table, still used by floor.js FINAL until its podium exists
//                                    GL.host.reveal = { cards(pub,H,opts), replay(), open(level), close(), story(level,pub), CARDS }
//                                    GL.host.actions['reveal:replay'|'reveal:open'|'reveal:close']
// Uses:  GL.art.*  GL.fx  GL.sfx  GL.hostApp.render()  GL.onHostRender   (all in the contract)
//
// UMD: the story generators are PURE (pub -> plain object) and run in Node (test/reveal.test.js); the DOM half only installs when
// window.GL.host exists.  Truthful-only: every claim is computed from pub (market, plans, hems, slotLog, gop, guardian, results,
// events, stats).  When something did NOT happen (no price spike, no pairs ...) the text says what DID happen.
(function (root, factory) {
  const api = factory(typeof window !== 'undefined' ? window : null);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(this, function (win) {
  'use strict';

  // ═══════════════════════════════════════════ PURE PART: numbers -> story ═══════════════════════════════════════════
  const SL = ['Night', 'Morning', 'Afternoon', 'Evening'];
  const SI = ['🌙', '🌅', '☀️', '🌆'];
  const LEVEL_NAMES = { 1: 'The Sunny Bargain', 2: 'The Cloud Surprise', 3: 'The Fix-It Shop', 4: 'Master of the Grid' };
  const TIER = { 0: 'solar', 10: 'wind', 90: 'gas', 100: 'import' }; // the four fixed prices of the game (labels only)
  const slotName = (s) => `${SI[s]} ${SL[s]}`;
  const n0 = (v, d) => (typeof v === 'number' && isFinite(v) ? v : v != null && v !== '' && isFinite(+v) ? +v : d == null ? 0 : d);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const arr4 = (a) => [0, 1, 2, 3].map((i) => n0(a && a[i]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const argmax = (a, prefLast) => a.reduce((b, v, i) => (v > a[b] || (prefLast && v === a[b]) ? i : b), 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, one, many) => `${+n} ${+n === 1 ? one : many}`;
  const eur = (n) => '€' + Math.round(n);

  // The four collectible concept cards (the real names live here and in the stories below, nowhere else).
  const CARDS = [
    { level: 1, id: 'epex', title: 'EPEX Spot', sub: 'The day-ahead auction', color: '#4f9a3a', line: 'Tomorrow’s power is sold in one auction. Offers line up cheapest first and the last brick needed sets ONE price for everybody.', toy: 'The four glass buckets' },
    { level: 2, id: 'tennet', title: 'TenneT', sub: 'Keeper of 50 Hz', color: '#e07b24', line: 'The national grid operator keeps supply and demand equal every second, and pays whoever helps to bring the frequency back.', toy: 'The brass seesaw' },
    { level: 3, id: 'intraday', title: 'Intraday', sub: 'The repair market', color: '#8e4fd0', line: 'After the auction, forecasts change. Traders buy and sell bricks until a short deadline before delivery to repair their own mistakes.', toy: 'The Fix-It Bazaar' },
    { level: 4, id: 'gopacs', title: 'GOPACS', sub: 'Paired relief for full cables', color: '#2f7fc0', line: 'When a cable is full, one party turns up on one side and another turns down on the other. The cable cools; 50 Hz does not move.', toy: 'The East-West cable bounty' },
  ];

  // Collects every number that ends up in a text, so a test can check "each number is a fact from the pub".
  function mk() {
    const F = {};
    return { F, n: (k, v) => ((F[k] = v), String(v)), b: (k, v) => ((F[k] = v), plural(v, 'brick', 'bricks')), e: (k, v) => ((F[k] = v), eur(v)) };
  }

  /** Normalise what the stories need from a (host) pub. Never throws, never returns NaN. */
  function digest(pub) {
    pub = pub && typeof pub === 'object' ? pub : {};
    const m = pub.market || {};
    const price = arr4(m.price), demand = arr4(m.demand);
    const stacks = [0, 1, 2, 3].map((s) => {
      const x = (m.stacks || [])[s] || {};
      const g = (t) => ({ acc: n0(x[t] && x[t].acc), off: n0(x[t] && x[t].off) });
      return { solar: g('solar'), wind: g('wind'), gas: g('gas'), import: n0(x.import) };
    });
    const objs = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object') : []);
    const hh = objs(pub.plans && pub.plans.hh);
    const st = pub.stats && typeof pub.stats === 'object' ? pub.stats : null;
    const doBy = [0, 0, 0, 0], evBy = [0, 0, 0, 0], herdBy = [0, 0, 0, 0];
    let moved = 0, priceHomes = 0;
    hh.forEach((h) => {
      const sc = h.sched || {};
      const ev = (Array.isArray(sc.ev) ? sc.ev : []).filter((x) => x >= 0 && x < 4);
      const lau = n0(sc.laundry, -1);
      for (let s = 0; s < 4; s++) {
        if (ev.includes(s)) evBy[s]++;
        if (ev.includes(s) || lau === s) doBy[s]++;
      }
      if (!(ev.length === 2 && ev.includes(0) && ev.includes(3) && lau === 3)) moved++; // the old habit = everything in the evening
      if (h.hems === 'price' || sc.hems === 'price') {
        priceHomes++;
        ev.forEach((s) => herdBy[s]++);
      }
    });
    const homes = hh.length || (st && st.hems && n0(st.hems.total)) || n0(pub.counts && pub.counts.hh);
    let focus = 0;
    for (let s = 1; s < 4; s++) if (demand[s] > demand[focus] || (demand[s] === demand[focus] && price[s] >= price[focus])) focus = s;
    return {
      pub, st, price, demand, stacks, homes, doBy, evBy, herdBy, moved, priceHomes, focus, hasPlans: hh.length > 0,
      level: n0(pub.level), slotLog: objs(pub.slotLog), events: objs(pub.events),
      gop: pub.gop && Array.isArray(pub.gop.slots) ? { ...pub.gop, slots: objs(pub.gop.slots) } : null, guardian: pub.guardian && typeof pub.guardian === 'object' ? pub.guardian : {},
    };
  }

  const GENERIC = {
    1: { headline: 'The street planned its whole day, and the market gave every hour ONE price.', lede: 'Cheap hours came from sun and wind; expensive hours needed gas.', term: 'Day-ahead auction · merit-order pricing', termNote: 'EPEX Spot · one uniform clearing price per hour', body: 'In the real day-ahead auction on EPEX Spot, offers are lined up cheapest first: sun and wind, then gas. The last brick needed sets ONE price that every buyer pays and every seller gets: the uniform clearing price. Moving demand into hours with plenty of sun and wind keeps that last brick cheap.' },
    2: { headline: 'The weather did not follow the forecast, so the grid had to be balanced live.', lede: 'Helpers and reserves pushed the frequency back towards 50 Hz.', term: 'Imbalance settlement', termNote: 'TenneT · 50 Hz frequency balancing · FCR / aFRR reserves', body: 'TenneT, the national grid operator, keeps supply and demand equal so the frequency stays at 50 Hz. Whoever is out of balance pays the imbalance price, and whoever helps to push the grid back is paid: that is active balancing. Reserves (FCR and aFRR) are the paid backup that steps in when the helpers are not enough.' },
    3: { headline: 'Forecast mistakes were repaired in the Fix-It Bazaar before the live grid started.', lede: 'Buyers and sellers traded bricks until the shop closed.', term: 'Intraday market', termNote: 'continuous trading on EPEX Spot / ETPA · gate closure', body: 'After the day-ahead auction, forecasts change. On the intraday market, traders keep buying and selling until a short deadline before delivery, called gate closure. Each Balance Responsible Party (BRP) uses it to repair its own forecast error cheaply, instead of paying the imbalance price afterwards.' },
    4: { headline: 'A full cable was relieved with paired actions, one on each side of the bottleneck.', lede: 'The national balance stayed untouched while the cable cooled down.', term: 'Grid congestion · GOPACS', termNote: 'netcongestie · paired redispatch · IDCONS', body: 'Cheap power in the East cannot reach the West when the cable between them is full: that is grid congestion, a local problem even when the whole country is in balance. On the GOPACS platform, grid operators ask for paired orders: one party turns UP on one side of the bottleneck and another turns DOWN on the other. The national balance stays at 50 Hz while the cable cools down.' },
  };
  const WANT_NUMBERS = 'Play a level to see your own numbers here.';

  // ── Level 1: The Sunny Bargain ────────────────────────────────────────────────────────────────────────────────
  function storyL1(d) {
    const { F, n, b, e } = mk();
    const f = d.focus, D = d.demand[f], p = d.price[f];
    const S = d.stacks[f].solar.off, W = d.stacks[f].wind.off, G = d.stacks[f].gas.off;
    const slot = slotName(f);
    const nf = d.doBy[f];
    const tier = TIER[p] || (p >= 100 ? 'import' : p >= 90 ? 'gas' : p >= 10 ? 'wind' : 'solar');
    F.slot = f; F.price = p;
    const lead = nf >= 2 && nf * 3 >= d.homes ? `${n('homesInSlot', nf)} homes piled into ${slot}` : `${slot} was the busiest hour`;
    const nextTier = (cap) => (cap === 'wind' ? 'wind (€10)' : cap === 'gas' ? 'gas (€90)' : 'imports (€100)');
    let headline, ledeA = '';
    if (tier === 'solar') {
      headline = `${lead}: demand reached ${b('demand', D)} against ${n('sun', S)} free sun bricks.`;
      const nxt = W > 0 ? 'wind' : G > 0 ? 'gas' : 'import';
      const room = S - D;
      ledeA = room <= 0 ? `The price stayed ${e('price', 0)}, but one more brick and ${nextTier(nxt)} would have set it.` : `The price stayed ${e('price', 0)}, with room for ${n('room', room)} more ${room === 1 ? 'brick' : 'bricks'} before ${nextTier(nxt)} would have set it.`;
    } else if (tier === 'wind') {
      headline = `${lead}: demand reached ${b('demand', D)}, more than the ${n('sun', S)} free sun bricks, so wind (€10) set the price.`;
      const room = S + W - D;
      const nxt = G > 0 ? 'gas' : 'import';
      ledeA = room <= 0 ? `One more brick and ${nextTier(nxt)} would have set it.` : `There was room for ${n('room', room)} more ${room === 1 ? 'brick' : 'bricks'} before ${nextTier(nxt)} would have set it.`;
    } else if (tier === 'gas') {
      headline = `${lead}: demand reached ${b('demand', D)}, more than the ${n('cheap', S + W)} cheap sun and wind bricks, so gas (€90) set the price for everybody.`;
      const lo = Math.min(...d.price);
      if (lo < p) ledeA = `That hour cost ${e('price', p)} per brick while the cheapest hour of the day cost ${e('cheapest', lo)}.`;
    } else {
      const imp = d.stacks[f].import;
      headline = `${lead}: demand reached ${b('demand', D)}, more than all the sun, wind and gas on offer, so ${b('imports', imp)} had to be imported at €100.`;
      ledeA = 'Nobody had switched on enough gas for that hour.';
    }
    let ledeB = '';
    let herd = false;
    if (d.priceHomes >= 2) {
      const mx = Math.max(...d.herdBy);
      const h = d.herdBy[f] === mx ? f : argmax(d.herdBy); // prefer the slot the story is about
      const c = d.herdBy[h];
      if (c >= 2) {
        herd = true;
        ledeB = `${n('lowestBillHomes', d.priceHomes)} homes let 🤖 Lowest Bill decide, and ${n('herdHomes', c)} of them charged the car in ${slotName(h)} at the same moment.`;
        F.herdSlot = h;
      }
    }
    const prices = [0, 1, 2, 3].map((s) => `${SI[s]} ${e('p' + s, d.price[s])}`).join('  ');
    const parts = [plural(n('homes', d.homes), 'home', 'homes')];
    if (d.hasPlans) {
      if (d.priceHomes > 0) parts.push(`${n('lowestBill', d.priceHomes)} on Lowest Bill`);
      parts.push(`${n('moved', d.moved)} left the old evening habit`);
    }
    parts.push(`prices ${prices}`);
    return {
      kind: herd ? 'herd' : tier === 'solar' ? 'calm' : 'tier-' + tier, headline,
      lede: [ledeA, ledeB].filter(Boolean).join(' '),
      term: herd ? 'Day-ahead merit-order herding' : 'Day-ahead auction · merit-order pricing',
      termNote: herd ? 'synchronised smart-home (HEMS) load shifting' : 'EPEX Spot · one uniform clearing price per hour',
      body: `In the real day-ahead auction on EPEX Spot, offers are lined up cheapest first: sun and wind, then gas. The last brick needed sets ONE price that every buyer pays and every seller gets: the uniform clearing price. ${herd ? 'Smart-home computers (HEMS) that all chase the same cheap hour move together, so their combined demand can climb the ladder.' : 'Spreading demand over the day keeps that last brick cheap for everybody.'}`,
      doYou: 'Your room: ' + parts.join(' · '),
      art: { scene: 'herding', slot: f, sun: S, wind: W, gas: G, demand: D, price: p, tier },
      facts: F,
    };
  }

  // ── Level 2: The Cloud Surprise ───────────────────────────────────────────────────────────────────────────────
  function storyL2(d) {
    const { F, n, b } = mk();
    const log = d.slotLog;
    const gaps = log.map((x) => Math.abs(n0(x.startRes)));
    const totalGap = sum(gaps);
    const acts = sum(log.map((x) => n0(x.assistUp) + n0(x.assistDown)));
    const reserve = sum(log.map((x) => n0(x.reserve)));
    const hzs = log.map((x) => n0(x.hz, 50));
    let worstHz = 50;
    hzs.forEach((h) => { if (Math.abs(h - 50) > Math.abs(worstHz - 50)) worstHz = h; });
    const blackouts = n0(d.guardian.blackouts, log.filter((x) => x.blackout).length);
    const helpers = d.st ? n0(d.st.helpers) : 0;
    const wi = gaps.length ? argmax(gaps, true) : 0;
    const w = log[wi] || {};
    const gap = gaps[wi] || 0;
    const slot = n0(w.slot, 2);
    const dir = n0(w.startRes) < 0 ? -1 : 1; // -1 = short, +1 = long
    const ev = d.events.find((x) => x.revealed && x.slot === slot) || d.events.find((x) => x.revealed);
    F.slot = slot;
    let headline, lede = '';
    const hzTxt = (h) => n0(h, 50).toFixed(2);
    if (!log.length) return null;
    if (totalGap === 0) {
      headline = 'The sky behaved: the grid stayed in balance at 50.00 Hz all day.';
      lede = 'Nobody had to step in, and the reserve stayed in its vault.';
    } else {
      const who = ev && ev.label ? `${ev.label}:` : 'A surprise:';
      headline = `${who} the grid was ${b('gap', gap)} ${dir < 0 ? 'short' : 'long'} in ${slotName(slot)}.`;
      const a = n0(w.assistUp) + n0(w.assistDown), r = n0(w.reserve), end = Math.abs(n0(w.endRes));
      const hz = hzTxt(w.hz);
      if (w.blackout) lede = `${a > 0 || r > 0 ? `Helpers (${n('helperBricks', a)}) and reserve (${n('reserveBricks', r)}) were not enough` : 'Nobody stepped in'}: BLACKOUT at ${hz} Hz, and everybody paid a fine.`;
      else if (a + r === 0) lede = `Nobody helped, so it settled at ${hz} Hz with ${b('openGap', end)} still ${dir < 0 ? 'short' : 'long'}.`;
      else {
        const who = [a > 0 ? `${n('helperBricks', a)} helper ${a === 1 ? 'brick' : 'bricks'}` : '', r > 0 ? plural(n('reserveBricks', r), 'reserve brick', 'reserve bricks') : ''].filter(Boolean).join(' and ');
        lede = `${who} ${end === 0 ? 'restored 50.00 Hz' : `got it to ${hz} Hz, with ${b('openGap', end)} still ${dir < 0 ? 'short' : 'long'}`}.`;
      }
      F.hz = +n0(w.hz, 50).toFixed(2);
    }
    const parts = [`${b('totalGap', totalGap)} out of balance over the day`];
    if (helpers > 0) parts.push(`${plural(n('helpers', helpers), 'player', 'players')} helped ${plural(n('helperTaps', acts), 'time', 'times')}`);
    else if (acts > 0) parts.push(`${plural(n('helperTaps', acts), 'helper tap', 'helper taps')}`);
    parts.push(`${n('reserve', reserve)} reserve ${reserve === 1 ? 'brick' : 'bricks'}`);
    F.worstHz = +worstHz.toFixed(2);
    parts.push(`worst settled frequency ${hzTxt(worstHz)} Hz`);
    parts.push(plural(n('blackouts', blackouts), 'blackout', 'blackouts'));
    return {
      kind: blackouts > 0 ? 'blackout' : totalGap === 0 ? 'calm' : 'surprise', headline, lede,
      term: 'Imbalance settlement',
      termNote: 'TenneT · 50 Hz frequency balancing · FCR / aFRR reserves · passive vs active',
      body: 'TenneT, the national grid operator, keeps supply and demand equal so the frequency stays at 50 Hz. Whoever is out of balance pays the imbalance price, and whoever helps to push the grid back is paid: that is active balancing, while being short or long by accident is passive. Reserves (FCR and aFRR) are the paid backup that steps in when the helpers are not enough.',
      doYou: 'Your room: ' + parts.join(' · '),
      art: { scene: 'storm', slot, gap, dir: totalGap === 0 ? 0 : dir, hz: n0(w.hz, 50), tech: ev ? ev.tech : 'solar', helpers: helpers || (acts > 0 ? 1 : 0), blackout: blackouts > 0 },
      facts: F,
    };
  }

  // ── Level 3: The Fix-It Shop ──────────────────────────────────────────────────────────────────────────────────
  function storyL3(d) {
    const st = d.st;
    if (!st || !Array.isArray(st.holesOpen)) return null;
    const { F, n, b, e } = mk();
    const open = sum(arr4(st.holesOpen));
    const trades = n0(st.trades);
    const left = Array.isArray(st.holesClose) ? sum(arr4(st.holesClose)) : Math.max(0, open - trades);
    const offers = n0(st.offers);
    const eurs = n0(st.tradeEur);
    const known = d.events.filter((x) => x.revealed);
    let headline, lede = '';
    if (open === 0) {
      headline = `The radar warned of trouble, yet nobody was missing a brick when the Fix-It Bazaar opened.`;
      lede = trades > 0 ? `${plural(n('trades', trades), 'trade', 'trades')} still happened (${e('tradeEur', eurs)} in total).` : `The shop stayed quiet: ${plural(n('offers', offers), 'offer', 'offers')} posted, ${plural(n('trades', trades), 'trade', 'trades')} made.`;
    } else if (trades === 0) {
      headline = `${b('open', open)} went missing, and nobody repaired them: they went straight into the live grid.`;
      lede = `${plural(n('offers', offers), 'offer', 'offers')} ${offers === 1 ? 'was' : 'were'} posted, but ${n('trades', 0)} trades closed.`;
    } else {
      headline = `${b('open', open)} went missing, and ${n('trades', trades)} got repaired in the Fix-It Bazaar before the live grid started.`;
      lede = `${plural(n('trades', trades), 'trade', 'trades')} cost ${e('tradeEur', eurs)} in total, about ${e('avg', Math.round(eurs / trades))} each. ${left === 0 ? 'Every hole was closed.' : `${plural(n('left', left), 'hole', 'holes')} still open at closing time.`}`;
    }
    F.left = left;
    const parts = [`${b('open2', open)} missing at the start`, `${plural(n('offers2', offers), 'offer', 'offers')} posted`, `${plural(n('trades2', trades), 'trade', 'trades')}`, `${n('left2', left)} left unrepaired`];
    return {
      kind: open === 0 ? 'calm' : left === 0 ? 'fixed' : 'open', headline, lede,
      term: 'Intraday market',
      termNote: 'continuous trading on EPEX Spot / ETPA · Balance Responsible Parties · gate closure',
      body: 'After the day-ahead auction, forecasts change. On the intraday market, traders keep buying and selling until a short deadline before delivery, called gate closure. Each Balance Responsible Party (BRP) uses it to repair its own forecast error cheaply, instead of paying the imbalance price afterwards.',
      doYou: 'Your room: ' + parts.join(' · '),
      art: { scene: 'bazaar', open, trades, left, offers, events: known.length },
      facts: F,
    };
  }

  // ── Level 4: Master of the Grid ───────────────────────────────────────────────────────────────────────────────
  function storyL4(d) {
    const g = d.gop;
    if (!g) return null;
    const { F, n, b, e } = mk();
    const cap = n0(g.cap);
    const slots = g.slots;
    const over = d.st ? n0(d.st.overload) : n0(g.total, sum(slots.map((x) => n0(x.overload))));
    const pairs = sum(slots.map((x) => n0(x.relief)));
    const trips = d.st ? n0(d.st.pipeTrips) : n0(d.guardian.bursts);
    const flows = slots.map((x) => Math.abs(n0(x.flow)));
    const peak = Math.max(0, ...flows);
    const bounty = n0(g.bounty);
    const paid = d.st ? n0(d.st.bountyPaid) : null;
    const ps = flows.indexOf(peak);
    F.cap = cap; F.peak = peak;
    let headline, lede = '';
    if (over === 0) {
      headline = `The East-West cable never overloaded: its busiest hour carried ${b('peak', peak)} of the ${n('cap', cap)} it can take.`;
      lede = 'No pair had to be made, so the bounty stayed in the Guardian’s pocket.';
    } else {
      const pr = n('pairs', pairs), ov = n('overload', over), ext = over === 1 ? 'extra brick' : 'extra bricks';
      const rel = pairs >= over ? (over === 1 ? `the ${ext} was` : `all ${ov} ${ext} were`) : `${pr} of the ${ov} ${ext} ${over === 1 ? 'was' : 'were'}`;
      headline = `The East-West cable was asked to carry ${b('peak', peak)} but holds only ${n('cap', cap)}: ${rel} relieved by paired actions.`;
      lede = trips > 0 ? `${b('tripped', trips)} could not be paired: the cable tripped and the exporters lost ${trips === 1 ? 'it' : 'them'}. ` : 'A soaker in the East and an injector in the West were paired up, so the cable cooled down without touching 50 Hz. ';
      lede += paid != null ? `The bounty of ${e('bounty', bounty)} per brick cost ${e('paid', paid)} in total.` : `The bounty was ${e('bounty', bounty)} per brick.`;
    }
    const parts = [`cable limit ${n('cap2', cap)} bricks`, `${b('overload2', over)} too many`, plural(n('pairs2', pairs), 'pair', 'pairs'), `${n('trips', trips)} cable ${trips === 1 ? 'trip' : 'trips'}`];
    if (paid != null) parts.push(`${e('paid2', paid)} of bounty paid`);
    return {
      kind: over === 0 ? 'calm' : trips > 0 ? 'tripped' : 'paired', headline, lede,
      term: 'Grid congestion · GOPACS',
      termNote: 'netcongestie · paired redispatch · IDCONS',
      body: 'Cheap power in the East cannot reach the West when the cable between them is full: that is grid congestion, a local problem even when the whole country is in balance. On the GOPACS platform, grid operators ask for paired orders: one party turns UP on one side of the bottleneck and another turns DOWN on the other. The national balance stays at 50 Hz while the cable cools down.',
      doYou: 'Your room: ' + parts.join(' · '),
      art: { scene: 'map', cap, peak, peakSlot: ps, over, pairs, trips, slot: ps },
      facts: F,
    };
  }

  /** story(level, pub) -> { headline, lede, term, termNote, body, doYou, kind, art, facts, level, card, levelName, generic }  (never throws) */
  function story(level, pub) {
    level = clamp(Math.floor(n0(level, 1)) || 1, 1, 4);
    let s = null;
    try {
      const d = digest(pub);
      if (pub) {
        if (level === 1 && d.homes > 0 && Math.max(...d.demand) > 0) s = storyL1(d);
        else if (level === 2) s = storyL2(d);
        else if (level === 3) s = storyL3(d);
        else if (level === 4) s = storyL4(d);
      }
    } catch (err) {
      s = null;
      if (typeof console !== 'undefined') console.error('[reveal story]', err);
    }
    const g = GENERIC[level];
    if (!s) s = { kind: 'generic', headline: g.headline, lede: g.lede, term: g.term, termNote: g.termNote, body: g.body, doYou: WANT_NUMBERS, art: { scene: ['herding', 'storm', 'bazaar', 'map'][level - 1], generic: true }, facts: {}, generic: true };
    s.level = level;
    s.levelName = LEVEL_NAMES[level];
    s.card = CARDS[level - 1].id;
    return s;
  }

  const api = { story, digest, CARDS, LEVEL_NAMES, SL, SI };

  // ═══════════════════════════════════════════ DOM PART (browser only) ═══════════════════════════════════════════
  if (!win || !win.GL || !win.GL.host) return api;
  const GL = win.GL;
  const A = GL.art;
  const doc = win.document;
  const ROLE = GL.ROLE;
  const INK = '#2b1d05';
  const f1 = (v) => (Math.round(v * 10) / 10).toString();

  const reduced = () => !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
  const rerender = () => { try { GL.hostApp && GL.hostApp.render(); } catch (err) { console.error('[reveal rerender]', err); } };
  const curH = () => (GL.hostApp ? GL.hostApp.H : null);
  const REVEAL_MS = 20000;
  const RING_C = 163.4;

  // what survives a host page reload (same room): which reveals were shown, which cards are unlocked, and their story snapshots
  const KEY = (code) => 'gl.reveal.' + code;
  const store = {
    get(k) { try { return win.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { win.localStorage.setItem(k, v); } catch (e) { /* private mode / blocked: keep in memory only */ } },
  };
  function save(R) {
    if (!R || !R.code) return;
    store.set(KEY(R.code), JSON.stringify({ shownFor: R.shownFor, unlocked: R.unlocked, stories: R.stories }));
  }
  function load(code) {
    try {
      const o = JSON.parse(store.get(KEY(code)) || 'null');
      if (o && typeof o === 'object') {
        const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
        return { shownFor: obj(o.shownFor), unlocked: obj(o.unlocked), stories: obj(o.stories) };
      }
    } catch (e) { /* corrupt: start fresh */ }
    return { shownFor: {}, unlocked: {}, stories: {} };
  }
  function state(H) {
    let R = H.reveal;
    if (!R || R.code !== H.code) {
      const old = H.code ? load(H.code) : { shownFor: {}, unlocked: {}, stories: {} };
      R = H.reveal = { code: H.code, ...old, sealed: {}, flip: {}, open: null, run: 0, elapsed: 0, last: 0, timer: 0, arming: false, focusBack: null, lim: {}, noNotes: false, compact: false };
    }
    return R;
  }

  // ── small SVG kit (storybook outline style) ─────────────────────────────────────────────────────────────────
  function cube(x, y, w, c) {
    const s = w / 54, sw = (2.4 / s).toFixed(2);
    return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(3)})" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"><path d="M27 2L53 17L27 32L1 17Z" fill="${c[0]}"/><path d="M1 17L27 32V62L1 47Z" fill="${c[1]}"/><path d="M27 32L53 17V47L27 62Z" fill="${c[2]}"/></g>`;
  }
  const DARK = ['#6f7fb8', '#4a5690', '#2c3562'];
  const sym = (kind, x, y, w) => `<use href="#gl-b-${kind}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(w * 64 / 54)}"/>`;
  function sunSvg(cx, cy, r, shy) {
    let rays = '';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, a1 = a - 0.14, a2 = a + 0.14;
      const P = (t, k) => `${f1(cx + Math.cos(t) * r * k)} ${f1(cy + Math.sin(t) * r * k)}`;
      rays += `<path d="M${P(a1, 1.1)}L${P(a, 1.65)}L${P(a2, 1.1)}Z"/>`;
    }
    return `<g><g fill="#ffd34d" stroke="${INK}" stroke-width="3" stroke-linejoin="round">${rays}</g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#rv-g-sun)" stroke="${INK}" stroke-width="3.5"/>
      <ellipse cx="${cx - r * 0.36}" cy="${cy - r * 0.12}" rx="${r * 0.13}" ry="${r * 0.17}" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="${cx - r * 0.33}" cy="${cy - r * 0.1}" r="${r * 0.07}" fill="${INK}"/>
      <ellipse cx="${cx + r * 0.36}" cy="${cy - r * 0.12}" rx="${r * 0.13}" ry="${r * 0.17}" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="${cx + r * 0.39}" cy="${cy - r * 0.1}" r="${r * 0.07}" fill="${INK}"/>
      <path d="M${cx - r * 0.45} ${cy + r * 0.28}Q${cx} ${cy + r * (shy ? 0.5 : 0.72)} ${cx + r * 0.45} ${cy + r * 0.28}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${cx - r * 0.58}" cy="${cy + r * 0.18}" r="${r * 0.14}" fill="#ff9a6a" opacity=".55"/><circle cx="${cx + r * 0.58}" cy="${cy + r * 0.18}" r="${r * 0.14}" fill="#ff9a6a" opacity=".55"/></g>`;
  }
  function cloudSvg(cx, cy, k, fill, angry) {
    const C = [[-40, 10, 30], [-6, -14, 38], [36, 6, 32], [2, 22, 30], [-34, 26, 22], [34, 28, 22]];
    const circ = (extra) => C.map((c) => `<circle cx="${f1(cx + c[0] * k)}" cy="${f1(cy + c[1] * k)}" r="${f1(c[2] * k)}" ${extra}/>`).join('');
    const face = angry
      ? `<path d="M${cx - 30 * k} ${cy - 6 * k}L${cx - 10 * k} ${cy + 2 * k}M${cx + 30 * k} ${cy - 6 * k}L${cx + 10 * k} ${cy + 2 * k}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="${cx - 18 * k}" cy="${cy + 10 * k}" r="${4.5 * k}" fill="${INK}"/><circle cx="${cx + 18 * k}" cy="${cy + 10 * k}" r="${4.5 * k}" fill="${INK}"/><path d="M${cx - 14 * k} ${cy + 34 * k}Q${cx} ${cy + 22 * k} ${cx + 14 * k} ${cy + 34 * k}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`
      : '';
    return `<g>${circ(`fill="${INK}" stroke="${INK}" stroke-width="8"`)}${circ(`fill="${fill}"`)}${face}</g>`;
  }
  function meeples(n, x0, y, gap) {
    const cols = ['#3b86e6', '#35b45a', '#f2c230', '#e0463c'];
    let s = '';
    for (let i = 0; i < n; i++) s += `<use href="#gl-meeple" x="${f1(x0 + i * gap)}" y="${f1(y - (i % 2) * 6)}" width="24" height="26" style="color:${cols[i % 4]}"/>`;
    return s;
  }

  // ── the four illustrations (viewBox 360 x 500, same outline style as art 10) ─────────────────────────────────
  const DEFS = `<defs><radialGradient id="rv-g-sun" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fff6a8"/><stop offset=".6" stop-color="#ffd23a"/><stop offset="1" stop-color="#f2a21a"/></radialGradient>
    <linearGradient id="rv-g-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6df94"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#8a6a22"/></linearGradient>
    <linearGradient id="rv-g-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c58d55"/><stop offset="1" stop-color="#8a5a32"/></linearGradient></defs>`;

  function sceneStorm(a) {
    const gap = clamp(a.gap || 0, 0, 4), dir = a.dir || 0;
    const th = dir === 0 ? 0 : (dir < 0 ? 1 : -1) * clamp(4 + gap * 3, 5, 15); // short = the demand pan sinks (clockwise)
    const sup = 5 + (dir > 0 ? gap : -gap), dem = 5 + (dir < 0 ? 0 : 0);
    const pyramid = (n, cx, y, c, use) => {
      let s = '';
      const rows = [3, 2, 1];
      let left = clamp(n, 0, 6), r = 0;
      while (left > 0 && r < 3) {
        const k = Math.min(rows[r], left);
        const w = 30;
        for (let i = 0; i < k; i++) s += use(cx - (k * w) / 2 + i * w, y - r * 19, w, c);
        left -= k; r++;
      }
      return s;
    };
    const supCubes = pyramid(clamp(sup, 1, 6), 0, 0, null, (x, y, w) => sym('solar', x, y - 36, w));
    const demCubes = pyramid(clamp(dem, 1, 6), 0, 0, DARK, (x, y, w, c) => cube(x, y - 36, w, c));
    const ang = clamp(((a.hz || 50) - 50) / 0.4, -1, 1) * 62;
    const wind = a.tech === 'wind';
    const sky = wind
      ? `<g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".9"><path d="M20 90Q80 70 130 92T200 84"/><path d="M10 130Q70 112 120 132T190 126"/><path d="M40 168Q90 154 140 170"/></g><g transform="translate(95 150)"><path d="M-5 0L-9 150H9L5 0Z" fill="#f2ecd8" stroke="${INK}" stroke-width="3"/><g fill="#fff" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path d="M0 0L-8 -62Q0 -70 8 -62Z"/><path d="M0 0L-8 -62Q0 -70 8 -62Z" transform="rotate(120)"/><path d="M0 0L-8 -62Q0 -70 8 -62Z" transform="rotate(240)"/></g><circle r="9" fill="#c9a24a" stroke="${INK}" stroke-width="3"/></g>`
      : `${cloudSvg(105, 100, 1.05, '#6b7396', true)}<path d="M104 152L88 186H103L92 220L130 172H112L124 152Z" fill="#ffd23a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><g stroke="#8ed0ff" stroke-width="4" stroke-linecap="round"><path d="M58 162l-6 18M150 160l-6 18M70 196l-5 14M146 200l-5 14"/></g>`;
    return `<svg class="rv-scene" viewBox="0 0 360 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${DEFS}
      <defs><linearGradient id="rv-g-sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3478"/><stop offset=".55" stop-color="#9a5f9c"/><stop offset=".85" stop-color="#f19a5b"/></linearGradient></defs>
      <rect width="360" height="500" fill="url(#rv-g-sky2)"/>
      ${sunSvg(286, 96, 34, dir !== 0)}
      ${sky}
      ${a.blackout ? `<rect width="360" height="440" fill="#070718" opacity=".5"/>` : ''}
      <path d="M0 410Q60 372 130 394T260 388T360 380V500H0Z" fill="#3b2d62" stroke="${INK}" stroke-width="3"/>
      <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round">${[[16, 386, 34], [62, 392, 28], [262, 384, 32], [306, 380, 36]].map((h, i) => `<path d="M${h[0]} ${h[1] + 30}V${h[1] + 8}L${h[0] + h[2] / 2} ${h[1] - 8}L${h[0] + h[2]} ${h[1] + 8}V${h[1] + 30}Z" fill="${i % 2 ? '#6a4a7a' : '#8a5a6a'}"/><rect x="${h[0] + h[2] / 2 - 4}" y="${h[1] + 12}" width="8" height="9" fill="${a.blackout ? '#2a2a44' : '#ffd36a'}" stroke-width="1.5"/>`).join('')}</g>
      <path d="M0 440H360V500H0Z" fill="#4f7a3c" stroke="${INK}" stroke-width="3"/>
      <rect x="64" y="440" width="232" height="18" rx="4" fill="url(#rv-g-wood)" stroke="${INK}" stroke-width="3"/>
      <path d="M146 440L180 300L214 440Z" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
      <g transform="rotate(${th} 180 300)">
        <rect x="38" y="290" width="284" height="18" rx="9" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3.5"/>
        <g transform="translate(72 300) rotate(${-th})"><path d="M0 0L-44 66M0 0L44 66" stroke="${INK}" stroke-width="3"/><path d="M-52 66Q0 88 52 66Z" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3.5"/><g transform="translate(0 64)">${supCubes}</g></g>
        <g transform="translate(288 300) rotate(${-th})"><path d="M0 0L-44 66M0 0L44 66" stroke="${INK}" stroke-width="3"/><path d="M-52 66Q0 88 52 66Z" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3.5"/><g transform="translate(0 64)">${demCubes}</g></g>
        <circle cx="180" cy="300" r="13" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3.5"/><circle cx="180" cy="300" r="4" fill="${INK}"/>
      </g>
      <g transform="translate(180 392)"><circle r="27" fill="#f6ecd0" stroke="${INK}" stroke-width="4"/><path d="M-21 6A22 22 0 0 1 -9 -19" stroke="#e0344a" stroke-width="5" fill="none"/><path d="M-8 -20A22 22 0 0 1 8 -20" stroke="#35d07f" stroke-width="5" fill="none"/><path d="M9 -19A22 22 0 0 1 21 6" stroke="#e0344a" stroke-width="5" fill="none"/>
        <g transform="rotate(${f1(ang)})"><path d="M-2.5 4L0 -21L2.5 4Z" fill="${INK}"/></g><circle r="4.5" fill="#c9a24a" stroke="${INK}" stroke-width="2"/></g>
      ${meeples(clamp(a.helpers || 0, 0, 4), 70, 424, 26)}
      <g stroke="${INK}" stroke-width="2.5" font-family="system-ui,sans-serif" font-weight="900" font-size="17" text-anchor="middle"><rect x="10" y="458" width="90" height="30" rx="5" fill="url(#rv-g-brass)"/><rect x="260" y="458" width="90" height="30" rx="5" fill="url(#rv-g-brass)"/>
        <text x="55" y="480" fill="${INK}" stroke="none">SUPPLY</text><text x="305" y="480" fill="${INK}" stroke="none">DEMAND</text></g>
    </svg>`;
  }

  function sceneBazaar(a) {
    const open = Math.max(0, a.open || 0), trades = Math.min(a.trades || 0, open), left = Math.max(0, open - trades);
    const draw = Math.min(open, 8), healed = open ? Math.round((trades / open) * draw) : 0;
    const badge = Math.min(a.trades || 0, 8);
    const pyr = (n, cx, y, w, fn) => {
      let s = '', left2 = n, r = 0;
      const rows = [3, 2, 2, 1];
      while (left2 > 0 && r < 4) {
        const k = Math.min(rows[r], left2);
        for (let i = 0; i < k; i++) s += fn(cx - (k * w) / 2 + i * w, y - r * (w * 0.62), w, r * 3 + i);
        left2 -= k; r++;
      }
      return s;
    };
    const L = a.trades > 0 ? pyr(badge, 100, 392, 38, (x, y, w) => sym('battery', x, y, w)) : pyr(3, 100, 392, 38, (x, y, w) => `<use href="#gl-b-ghost" x="${f1(x)}" y="${f1(y)}" width="${w}" height="${f1(w * 64 / 54)}" style="color:#f2e6c9"/>`);
    const R = draw > 0 ? pyr(draw, 262, 392, 38, (x, y, w, i) => sym(i < healed ? 'solar' : 'cracked', x, y, w)) : pyr(3, 262, 392, 38, (x, y, w) => `<use href="#gl-b-ghost" x="${f1(x)}" y="${f1(y)}" width="${w}" height="${f1(w * 64 / 54)}" style="color:#f2e6c9"/>`);
    let ticks = '';
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; ticks += `M${f1(180 + Math.sin(t) * 50)} ${f1(120 - Math.cos(t) * 50)}L${f1(180 + Math.sin(t) * 58)} ${f1(120 - Math.cos(t) * 58)}`; }
    return `<svg class="rv-scene" viewBox="0 0 360 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${DEFS}
      <defs><linearGradient id="rv-g-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a4a30"/><stop offset="1" stop-color="#2f1f14"/></linearGradient></defs>
      <rect width="360" height="500" fill="url(#rv-g-wall)"/>
      <g stroke="#1d130b" stroke-width="2" opacity=".55"><path d="M60 0V300M120 0V300M180 0V300M240 0V300M300 0V300"/></g>
      <path d="M0 34Q90 70 180 40T360 34" fill="none" stroke="${INK}" stroke-width="3"/>
      <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"><path d="M24 48l16 4l-8 22z" fill="#e0463c"/><path d="M70 56l16 0l-8 22z" fill="#f2c230"/><path d="M118 58l16-2l-8 22z" fill="#35b45a"/><path d="M226 58l16 2l-8 22z" fill="#3b86e6"/><path d="M274 56h16l-8 22z" fill="#ee6fa8"/><path d="M322 50l16-4l-6 22z" fill="#e0463c"/></g>
      <g><rect x="166" y="38" width="28" height="18" rx="5" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3"/><circle cx="180" cy="120" r="70" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="4"/><circle cx="180" cy="120" r="58" fill="#f6ecd0" stroke="${INK}" stroke-width="3"/>
        <path d="${ticks}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><circle cx="180" cy="120" r="22" fill="#c9a24a" stroke="${INK}" stroke-width="2.5" opacity=".55"/>
        <path d="M180 120L180 82M180 120L206 132" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M180 120L208 92" stroke="#e0344a" stroke-width="3" stroke-linecap="round"/><circle cx="180" cy="120" r="6" fill="${INK}"/>
        <rect x="132" y="178" width="96" height="22" rx="6" fill="url(#rv-g-brass)" stroke="${INK}" stroke-width="3"/></g>
      <g transform="translate(46 262)"><rect x="-4" y="30" width="8" height="70" fill="#7a4a22" stroke="${INK}" stroke-width="3"/><rect x="-34" y="0" width="68" height="42" rx="5" fill="url(#rv-g-wood)" stroke="${INK}" stroke-width="3.5"/><text x="0" y="31" text-anchor="middle" font-family="Georgia,serif" font-weight="800" font-size="25" fill="#2d7a2a">+€</text></g>
      <g transform="translate(314 262)"><rect x="-4" y="30" width="8" height="70" fill="#7a4a22" stroke="${INK}" stroke-width="3"/><rect x="-34" y="0" width="68" height="42" rx="5" fill="url(#rv-g-wood)" stroke="${INK}" stroke-width="3.5"/><text x="0" y="31" text-anchor="middle" font-family="Georgia,serif" font-weight="800" font-size="25" fill="#b8232e">−€</text></g>
      <path d="M26 330H334L356 450H4Z" fill="url(#rv-g-wood)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <g stroke="#5b3a1e" stroke-width="2" opacity=".6"><path d="M180 330V450M105 330L80 450M255 330L280 450"/></g>
      <path d="M4 450H356V484H4Z" fill="#6a4020" stroke="${INK}" stroke-width="4"/>
      ${L}${R}
      <g stroke="${INK}" stroke-width="2.5"><ellipse cx="172" cy="425" rx="15" ry="6" fill="#e8c25c"/><ellipse cx="172" cy="419" rx="15" ry="6" fill="#f6df94"/><ellipse cx="172" cy="413" rx="15" ry="6" fill="#e8c25c"/><ellipse cx="196" cy="428" rx="15" ry="6" fill="#f6df94"/></g>
      <g transform="translate(182 392)"><circle cx="0" cy="-14" r="11" fill="#e8c25c" stroke="${INK}" stroke-width="3"/><path d="M4 -19a6 6 0 1 0 0 9M-5 -16.5h8M-5 -12.5h8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><use href="#gl-meeple" x="-14" y="-6" width="28" height="31" style="color:#8e4fd0"/></g>
    </svg>`;
  }

  // ── an ornate gold corner (the same symbol is mirrored into all four corners) ──────────────────────────────────
  const SPRITE = `<svg id="rv-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <symbol id="rv-orn" viewBox="0 0 90 90"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="${INK}" stroke-width="8"><path d="M8 84V26Q8 8 26 8H84"/><path d="M24 70V38Q24 24 38 24H70"/><path d="M40 40q14-4 16 8q2 14-12 12q-10-2-8-10q2-6 8-3"/></g>
      <g stroke="#f4d27a" stroke-width="3.6"><path d="M8 84V26Q8 8 26 8H84"/><path d="M24 70V38Q24 24 38 24H70"/><path d="M40 40q14-4 16 8q2 14-12 12q-10-2-8-10q2-6 8-3"/></g>
      <g stroke="${INK}" stroke-width="5"><path d="M58 8q6 12 18 8M8 58q12 6 8 18"/></g><g stroke="#f4d27a" stroke-width="2.4"><path d="M58 8q6 12 18 8M8 58q12 6 8 18"/></g></g>
      <path d="M14 3L25 14L14 25L3 14Z" fill="#f4d27a" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="14" cy="14" r="3" fill="${INK}"/></symbol>
    <symbol id="rv-crown" viewBox="0 0 24 24"><path d="M3 18L2 7l5.5 4.5L12 4l4.5 7.5L22 7l-1 11Z" fill="#f4d27a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></symbol>
    <symbol id="rv-star" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8Z" fill="currentColor"/></symbol></defs></svg>`;
  function ensureSprite() {
    if (doc.body && !doc.getElementById('rv-sprite')) doc.body.insertAdjacentHTML('afterbegin', SPRITE);
  }
  if (doc.body) ensureSprite();
  else doc.addEventListener('DOMContentLoaded', ensureSprite);

  // ── concept card emblems (64 x 64) ─────────────────────────────────────────────────────────────────────────────
  function emblem(id) {
    const o = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
    const body = {
      epex: `<path d="M8 56h48" ${o}/><g>${sym('solar', 8, 28, 22)}${sym('solar', 8, 40, 22)}${sym('wind', 24, 34, 22)}${sym('gas', 36, 22, 22)}${sym('gas', 36, 8, 22)}</g><path d="M4 22h56" stroke="#e0344a" stroke-width="3" stroke-dasharray="4 3"/>`,
      tennet: `<path d="M20 58L32 34L44 58Z" fill="#c9a24a" ${o}/><g transform="rotate(-12 32 34)"><rect x="6" y="30" width="52" height="7" rx="3.5" fill="#e8c25c" ${o}/></g><circle cx="32" cy="34" r="5" fill="#f6df94" ${o}/><path d="M12 20a24 24 0 0 1 40 0" fill="none" stroke="#35d07f" stroke-width="4" stroke-linecap="round"/><path d="M32 20v-8" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
      intraday: `<circle cx="32" cy="36" r="22" fill="#e8c25c" ${o}/><circle cx="32" cy="36" r="16" fill="#f6ecd0" ${o}/><path d="M32 36V24M32 36l9 5" ${o}/><rect x="27" y="8" width="10" height="8" rx="2" fill="#c9a24a" ${o}/><circle cx="50" cy="12" r="8" fill="#e8c25c" ${o}/><path d="M53 8.5a4.4 4.4 0 1 0 0 7M45.5 10.5h6M45.5 13.5h6" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
      gopacs: `<path d="M6 40Q32 26 58 40" fill="none" stroke="#e0463c" stroke-width="6" stroke-linecap="round"/><path d="M10 42C18 58 30 58 38 46" fill="none" stroke="#4aa3ff" stroke-width="4" stroke-linecap="round"/><path d="M54 40C46 24 36 22 28 32" fill="none" stroke="#35d07f" stroke-width="4" stroke-linecap="round"/><path d="M36 48l3-4l-5-1M30 29l-3 3l5 2" fill="none" ${o}/>`,
    }[id] || '';
    return `<svg class="rv-emb" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  // ── the concept-card shelf ───────────────────────────────────────────────────────────────────────────────────────
  function cardHtml(c, R, size) {
    const un = !!R.unlocked[c.level], sealed = un && !!R.sealed[c.level], flip = un && !sealed && !!R.flip[c.level];
    const face = un && !sealed;
    const stateTxt = face ? 'unlocked' : 'locked';
    const label = face ? `Replay the Level ${c.level} reveal: ${c.title}, ${c.sub}` : `Locked card. Play Level ${c.level} to unlock it`;
    return `<button type="button" class="rv-card3 sz-${size}${face ? ' is-face' : ' is-back'}${flip ? ' is-flip' : ''}" data-key="card-${c.id}" data-act="reveal:open" data-level="${c.level}" style="--cc:${c.color}" aria-label="${esc(label)}" ${face ? '' : 'aria-disabled="true"'} data-state="${stateTxt}">
      <span class="rv-c3-in">
        <span class="rv-c3-face"><span class="rv-c3-head"><b>${esc(c.title)}</b>${size === 'l' ? `<i>Level ${c.level}</i>` : ''}</span>${emblem(c.id)}<span class="rv-c3-sub">${esc(c.sub)}</span>${size === 'l' ? `<span class="rv-c3-line">${esc(c.line)}</span><span class="rv-c3-toy">In the game: ${esc(c.toy)}</span>` : ''}</span>
        <span class="rv-c3-back"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 6L58 32L32 58L6 32Z" fill="none" stroke="#f4d27a" stroke-width="3"/><path d="M32 16L48 32L32 48L16 32Z" fill="none" stroke="#f4d27a" stroke-width="2"/><text x="32" y="42" text-anchor="middle" font-family="Georgia,serif" font-weight="800" font-size="28" fill="#f4d27a">?</text></svg><span>Level ${c.level}</span></span>
      </span></button>`;
  }
  /** html of the "Cards you unlocked" shelf (floor.js FINAL embeds this). opts: {size:'s'|'l', title:false} */
  function cards(pub, H, opts) {
    opts = opts || {};
    H = H || curH();
    const R = H ? state(H) : { unlocked: {}, sealed: {}, flip: {} };
    const size = opts.size === 'l' ? 'l' : 's';
    const got = CARDS.filter((c) => R.unlocked[c.level]).length;
    return `<section class="rv-shelf sz-${size}" aria-label="Cards you unlocked">
      ${opts.title === false ? '' : `<h3 class="rv-shelf-h"><span aria-hidden="true">🎴</span> Cards you unlocked <b>${got}/4</b></h3>`}
      <div class="rv-cards">${CARDS.map((c) => cardHtml(c, R, size)).join('')}</div></section>`;
  }

  // ── stage helpers ───────────────────────────────────────────────────────────────────────────────────────────────
  const medalHtml = (stars) => [0, 1, 2].map((i) => `<i class="rv-sm${i < stars ? ' on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#rv-star"/></svg></i>`).join('');
  const starsHtml = (stars) => `<span class="rv-stars" role="img" aria-label="${stars} of 3 stars">${medalHtml(stars)}</span>`;
  const rankBadge = (i) => `<span class="rv-rank r${Math.min(i + 1, 4)}" aria-label="Rank ${i + 1}">${i === 0 ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#rv-crown"/></svg>' : ''}<b>${i + 1}</b></span>`;
  function roleCol(pub, role, list, lim, roomy) {
    const R = ROLE[role];
    const shown = list.length > lim ? list.slice(0, Math.max(1, lim)) : list;
    const rest = list.length - shown.length;
    const rows = shown.map((r, i) => {
      const pl = (pub.players || []).find((p) => p.id === r.id);
      return `<li class="rv-row is-click${i === 0 ? ' is-top' : ''}" role="button" tabindex="0" data-act="reveal:inspect" data-id="${esc(r.id)}" title="Inspect ${esc(r.name)}'s screen" data-key="rw-${esc(r.id)}">${rankBadge((pub.level === 2 ? GL.marketRank(list, r) : GL.scoreRank(list, r, 'net')) - 1)}<span class="rv-who">${A.meeple(R.color, { size: i === 0 ? 'm' : 's' })}<span class="rv-nmw"><b class="rv-nm">${esc(r.name)}</b>${pl && pub.level >= 2 ? `<small class="rv-sig" aria-label="Total over all levels ${GL.signed(pl.total)}">Σ ${esc(GL.signed(pl.total))}</small>` : ''}</span></span>${starsHtml(r.stars)}<span class="rv-net">${A.coin(GL.signed(r.net), { kind: r.net < 0 ? 'minus' : 'plus', size: 's' })}</span>${i === 0 && r.headline ? `<span class="rv-hl">${esc(r.headline)}</span>` : ''}${i === 0 && roomy && Array.isArray(r.notes) && r.notes.length ? `<ul class="rv-notes">${r.notes.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</li>`;
    }).join('');
    const more = rest > 0 ? `<li class="rv-more" data-key="more">+ ${rest} more<span class="gl-sr">: ${esc(list.slice(shown.length).map((r) => `${r.name} ${r.stars} of 3 stars`).join(', '))}</span></li>` : '';
    return `<section class="rv-col gl-panel plain role-${role.toLowerCase()}${list.length <= 4 ? ' few' : ''}" data-col="${role}" style="--rc:${R.color}" aria-label="${esc(R.name)}s">
      ${A.meeple(R.color, { size: 'l', cls: 'rv-wm' })}<h3 class="rv-colh">${A.meeple(R.color, { size: 's' })}<span>${esc(R.name)}s</span></h3>
      <ol class="rv-rows">${rows || '<li class="rv-empty">Nobody in this role yet</li>'}${more}</ol></section>`;
  }

  function overallCol(pub, lim) {
    const all = (pub.players || []).filter((p) => !p.pending).slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const shown = all.length > lim ? all.slice(0, Math.max(1, lim)) : all;
    const rest = all.length - shown.length;
    return `<section class="rv-col gl-panel plain role-all${all.length <= 4 ? ' few' : ''}" data-col="ALL" aria-label="Overall ranking">
      <h3 class="rv-colh"><span class="rv-cup" aria-hidden="true">🏆</span><span>Overall</span><small>stars, then €</small></h3>
      <ol class="rv-rows">${shown.map((p, i) => `<li class="rv-row is-click${i === 0 ? ' is-top' : ''}" role="button" tabindex="0" data-act="reveal:inspect" data-id="${esc(p.id)}" title="Inspect ${esc(p.name)}'s screen" data-key="ov-${esc(p.id)}">${rankBadge(GL.scoreRank(all, p, 'total') - 1)}<span class="rv-who">${A.meeple((ROLE[p.role] || {}).color, { size: 's' })}<b class="rv-nm">${esc(p.name)}</b></span><span class="rv-stars tot" role="img" aria-label="${p.stars} stars in total"><i class="rv-sm on"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#rv-star"/></svg></i><b>${p.stars}</b></span><span class="rv-net">${A.coin(GL.signed(p.total), { kind: p.total < 0 ? 'minus' : 'plus', size: 's' })}</span></li>`).join('') || '<li class="rv-empty">No players</li>'}${rest > 0 ? `<li class="rv-more" data-key="more">+ ${rest} more in the player list<span class="gl-sr">: ${esc(all.slice(shown.length).map((p) => `${p.name} ${p.stars} stars`).join(', '))}</span></li>` : ''}</ol></section>`;
  }

  function marketStrip(pub) {
    const m = pub.market;
    if (!m || !Array.isArray(m.stacks)) return '';
    const peak = Math.max(...m.price);
    const chip = (kind, v, name) => (v > 0 ? `<span class="rv-chip" aria-label="${v} ${name} bricks">${A.brick(kind, { size: 'xs', decorative: true })}<b>${v}</b></span>` : '');
    return `<section class="rv-market" aria-label="How the market closed">${[0, 1, 2, 3].map((s) => {
      const st = m.stacks[s], p = m.price[s];
      const tier = TIER[p] || 'solar';
      return `<div class="rv-slot${p === peak && peak > 0 ? ' is-peak' : ''}" data-key="ms${s}">${A.sky(s)}
        <div class="rv-tag k-${tier}"><i class="rv-arr" aria-hidden="true">${GL.priceArrow(p)}</i><b>${eur(p)}</b>${p === peak && peak > 0 ? '<span class="rv-peak" aria-label="highest price">👑</span>' : ''}</div>
        <div class="rv-chips">${chip('solar', st.solar.acc, 'solar')}${chip('wind', st.wind.acc, 'wind')}${chip('gas', st.gas.acc, 'gas')}${chip('import', st.import, 'import')}</div>
        <div class="rv-want">wanted <b>${m.demand[s]}</b></div></div>`;
    }).join('')}</section>`;
  }

  function gridHealth(pub) {
    if (pub.level < 2) return '';
    const hz = (pub.slotLog || []).map((x) => n0(x.hz, 50));
    let worst = 50;
    hz.forEach((h) => { if (Math.abs(h - 50) > Math.abs(worst - 50)) worst = h; });
    const bo = n0(pub.guardian && pub.guardian.blackouts);
    return `<section class="rv-health" aria-label="Grid health"><b class="rv-health-t"><span aria-hidden="true">🌍</span> Grid health</b>
      <span class="rv-pill ${bo ? 'bad' : 'ok'}"><span aria-hidden="true">${bo ? '🌑' : '✔'}</span> Blackouts: <b>${bo}</b></span>
      ${hz.length ? `<span class="rv-pill ${Math.abs(worst - 50) >= 0.4 ? 'bad' : Math.abs(worst - 50) >= 0.15 ? 'warn' : 'ok'}">Worst: <b>${worst.toFixed(2)} Hz</b></span>` : ''}
      <span class="rv-pill">Reserve &amp; bounty spend: <b>${eur(n0(pub.guardian && pub.guardian.spent))}</b></span></section>`;
  }

  function summaryText(pub) {
    const res = Object.values(pub.results || {}).filter((r) => r && r.role);
    const best = res.slice().sort((a, b) => b.stars - a.stars || b.net - a.net)[0];
    return `Level ${pub.level} is over. ${best ? `Best result: ${best.name}, ${best.stars} of 3 stars.` : ''} The story card for this level can be replayed with the Replay reveal button.`;
  }

  // the leaderboard never scrolls: the layout settings below are measured (see the render hook) and reset when the room, size or level changes
  function fitReset(R, pub) {
    const k = [pub.level, (pub.players || []).length, win.innerWidth, win.innerHeight].join(':');
    if (R.fitKey !== k) { R.fitKey = k; R.lim = {}; R.noNotes = false; R.compact = false; }
  }

  function loadPriceChart(pub) {
    const m = pub.market || {};
    const st = pub.stats || {};
    const actD = arr4(m.demand);
    const actP = arr4(m.price);
    const habD = Array.isArray(st.habitDemand) && st.habitDemand.length === 4 ? arr4(st.habitDemand) : actD.slice();
    const habP = Array.isArray(st.habitPrice) && st.habitPrice.length === 4 ? arr4(st.habitPrice) : actP.slice();
    const maxD = Math.max(4, ...actD, ...habD);
    const W = 760, H = 300, padL = 64, padR = 64, padT = 32, padB = 54;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const yD = (v) => padT + plotH - (v / maxD) * plotH;
    const yP = (p) => padT + plotH - (Math.min(100, Math.max(0, p)) / 100) * plotH;
    const xs = [0, 1, 2, 3].map((s) => padL + (s + 0.5) * (plotW / 4));
    const bars = [0, 1, 2, 3].map((s) => {
      const cx = xs[s], bw = 32;
      const hd = habD[s], ad = actD[s];
      const yh = yD(hd), ya = yD(ad);
      const col = ad > hd && actP[s] >= 90 ? '#e0463c' : ad < hd ? '#35b45a' : '#2f7fc0';
      return `<g>
        <rect x="${cx - bw - 3}" y="${yh.toFixed(1)}" width="${bw}" height="${(padT + plotH - yh).toFixed(1)}" rx="6" fill="rgba(160,150,130,0.32)" stroke="#8c7d65" stroke-width="2" stroke-dasharray="4 3"/>
        <rect x="${cx + 3}" y="${ya.toFixed(1)}" width="${bw}" height="${(padT + plotH - ya).toFixed(1)}" rx="6" fill="${col}" stroke="${INK}" stroke-width="2"/>
        <text x="${cx - bw / 2 - 3}" y="${Math.max(18, yh - 6).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="#6b5d47">${hd}</text>
        <text x="${cx + bw / 2 + 3}" y="${Math.max(18, ya - 6).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="900" fill="${INK}">${ad}</text>
        <text x="${cx}" y="${H - 22}" text-anchor="middle" font-size="15" font-weight="800" fill="${INK}">${SI[s]} ${SL[s]}</text>
        <text x="${cx}" y="${H - 5}" text-anchor="middle" font-size="12" font-weight="700" fill="${actP[s] >= 90 ? '#b8232e' : '#2d7a2a'}">€${actP[s]} (was €${habP[s]})</text>
      </g>`;
    }).join('');
    const pLine = (arr, stroke, dash) => {
      const pts = xs.map((x, s) => `${x.toFixed(1)},${yP(arr[s]).toFixed(1)}`).join(' ');
      const dots = xs.map((x, s) => `<circle cx="${x.toFixed(1)}" cy="${yP(arr[s]).toFixed(1)}" r="${dash ? 4 : 6}" fill="${stroke}" stroke="#fff" stroke-width="2"/>`).join('');
      return `<polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="${dash ? 3 : 4}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
    };
    const yTicks = [0, 25, 50, 75, 100].map((p) => {
      const y = yP(p).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(43,29,5,0.12)" stroke-width="1"/><text x="${W - padR + 8}" y="${+y + 4}" font-size="12" font-weight="700" fill="#7a4a22">€${p}</text>`;
    }).join('');
    let crowd = -1;
    for (let s = 0; s < 4; s++) if (actD[s] > habD[s] && actP[s] >= 90 && actP[s] > habP[s]) crowd = s;
    const note = crowd >= 0
      ? `⚠️ Crowding effect: shifting load into <b>${SL[crowd]}</b> raised demand (${habD[crowd]} → ${actD[crowd]}) and pushed the price from €${habP[crowd]} to <b>€${actP[crowd]}</b>!`
      : `✅ Spreading load kept peaks lower and avoided crowding spikes.`;
    return `<section class="rv-chart-wrap gl-panel plain" aria-label="Load shift and price change">
      <div class="rv-chart-head"><h3>📊 How load shifting changed demand &amp; prices</h3><span class="rv-chart-note">${note}</span></div>
      <div class="rv-legend">
        <span><i class="lg-box hab"></i> Old habit demand</span>
        <span><i class="lg-box act"></i> Actual demand</span>
        <span><i class="lg-line hab"></i> Old habit price</span>
        <span><i class="lg-line act"></i> Actual price</span>
      </div>
      <svg class="rv-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Load shift and price chart">
        ${yTicks}
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="${INK}" stroke-width="2"/>
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="${INK}" stroke-width="2"/>
        <text x="14" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" font-weight="800" fill="${INK}" transform="rotate(-90 14 ${padT + plotH / 2})">Bricks (demand)</text>
        ${bars}
        ${pLine(habP, '#8c7d65', '6 4')}
        ${pLine(actP, '#d2374a', '')}
      </svg>
    </section>`;
  }

  function meritOrderChart(pub) {
    const m = pub.market || {};
    const stacks = m.stacks || [];
    const dem = arr4(m.demand);
    const pr = arr4(m.price);
    // Textbook Merit Order Effect palette + proportional ascending step heights
    const tierDefs = [
      { key: 'solar', label: 'Solar', price: 0, hFrac: 0.18, col: '#24c4c1' },
      { key: 'wind', label: 'Wind', price: 10, hFrac: 0.36, col: '#30a2a7' },
      { key: 'gas', label: 'Gas', price: 90, hFrac: 0.78, col: '#4c8286' },
      { key: 'import', label: 'Import', price: 100, hFrac: 0.92, col: '#c44d56' },
    ];
    const hOfPrice = (p) => (p >= 100 ? 0.92 : p >= 90 ? 0.78 : p >= 10 ? 0.36 : 0.18);

    const W = 860, H = 325, padL = 62, padR = 24, padT = 42, padB = 46;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const base = padT + plotH;
    const slotW = plotW / 4;
    const slotPad = 18;
    const innerW = slotW - slotPad * 2;

    const yTicks = [
      { p: 0, hFrac: 0.18, lbl: '€0' },
      { p: 10, hFrac: 0.36, lbl: '€10' },
      { p: 90, hFrac: 0.78, lbl: '€90' },
      { p: 100, hFrac: 0.92, lbl: '€100' },
    ].map((t) => {
      const y = (base - t.hFrac * plotH).toFixed(1);
      return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(34,68,71,0.09)"/><text x="${padL - 8}" y="${(+y + 4).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="#224447">${t.lbl}</text>`;
    }).join('');

    const slotsSvg = [0, 1, 2, 3].map((s) => {
      const st = stacks[s] || {};
      const xStart = padL + s * slotW + slotPad;
      const tiers = tierDefs.map((t) => ({
        ...t,
        off: t.key === 'import' ? n0(st.import) : n0(st[t.key] && st[t.key].off),
        acc: t.key === 'import' ? n0(st.import) : n0(st[t.key] && st[t.key].acc),
      })).filter((t) => t.off > 0);
      const totalSup = Math.max(1, dem[s], tiers.reduce((a, t) => a + t.off, 0));
      const xOfB = (b) => xStart + (b / totalSup) * innerW;

      let cum = 0;
      const blocks = tiers.map((t) => {
        const x0 = xOfB(cum), w = Math.max(2, xOfB(cum + t.off) - x0);
        const h = t.hFrac * plotH, y = base - h;
        const wAcc = t.acc > 0 ? Math.max(2, (t.acc / t.off) * w) : 0;
        const wIdle = Math.max(0, w - wAcc);
        cum += t.off;
        return `<g>
          ${wAcc > 0 ? `<rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${wAcc.toFixed(1)}" height="${h.toFixed(1)}" fill="${t.col}"/>` : ''}
          ${wIdle > 0.5 ? `<rect x="${(x0 + wAcc).toFixed(1)}" y="${y.toFixed(1)}" width="${wIdle.toFixed(1)}" height="${h.toFixed(1)}" fill="${t.col}" fill-opacity="0.45"/>` : ''}
          ${w >= 32 ? `<text x="${(x0 + w / 2).toFixed(1)}" y="${(y + h / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#fff">${t.label}</text>` : ''}
        </g>`;
      }).join('');

      const xDem = xOfB(dem[s]);
      const ySpot = base - hOfPrice(pr[s]) * plotH;
      const div = s > 0 ? `<line x1="${(padL + s * slotW).toFixed(1)}" y1="${padT - 8}" x2="${(padL + s * slotW).toFixed(1)}" y2="${base}" stroke="rgba(34,68,71,0.16)" stroke-dasharray="4 4"/>` : '';
      const spotLblX = Math.max(xStart + 36, Math.min(xStart + innerW - 36, (xStart + xDem) / 2));
      const demLblX = Math.max(xStart + 36, Math.min(xStart + innerW - 36, xDem));

      return `<g>
        ${div}
        <text x="${(xStart + innerW / 2).toFixed(1)}" y="${padT - 14}" text-anchor="middle" font-size="12.5" font-weight="800" fill="#14203a">${SI[s]} ${SL[s]} · €${pr[s]}</text>
        ${blocks}
        ${dem[s] > 0 ? `<line x1="${xStart.toFixed(1)}" y1="${ySpot.toFixed(1)}" x2="${xDem.toFixed(1)}" y2="${ySpot.toFixed(1)}" stroke="#224447" stroke-width="2" stroke-dasharray="5 4"/>
        <text x="${spotLblX.toFixed(1)}" y="${(ySpot - 7).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#224447">Spot €${pr[s]}</text>
        <line x1="${xDem.toFixed(1)}" y1="${ySpot.toFixed(1)}" x2="${xDem.toFixed(1)}" y2="${base}" stroke="#224447" stroke-width="2" stroke-dasharray="5 4"/>
        <circle cx="${xDem.toFixed(1)}" cy="${ySpot.toFixed(1)}" r="4" fill="#224447"/>` : `<circle cx="${xDem.toFixed(1)}" cy="${base}" r="4" fill="#224447"/>`}
        <text x="${demLblX.toFixed(1)}" y="${base + 16}" text-anchor="middle" font-size="11" font-weight="800" fill="#224447">Demand (${dem[s]})</text>
      </g>`;
    }).join('');

    return `<section class="rv-chart-wrap gl-panel plain" aria-label="Merit Order Effect">
      <div class="rv-chart-head"><h3>⚖️ Merit Order Effect</h3><div class="rv-chart-note">All 4 hours on one timeline — the last brick needed sets the Spot Price.</div></div>
      <svg class="rv-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Merit Order Effect across all four time slots">
        <defs>
          <marker id="rv-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#111827"/>
          </marker>
        </defs>
        <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff" rx="10"/>
        ${yTicks}
        ${slotsSvg}
        <line x1="${padL}" y1="${base}" x2="${padL}" y2="${padT - 10}" stroke="#111827" stroke-width="2.2" marker-end="url(#rv-arr)"/>
        <line x1="${padL}" y1="${base}" x2="${W - padR + 10}" y2="${base}" stroke="#111827" stroke-width="2.2" marker-end="url(#rv-arr)"/>
        <text x="16" y="${padT + plotH / 2}" text-anchor="middle" font-size="12" font-weight="800" fill="#111827" transform="rotate(-90 16 ${padT + plotH / 2})">Cost per brick (€)</text>
        <text x="${W - padR}" y="${base + 34}" text-anchor="end" font-size="12" font-weight="800" fill="#111827">Supply / Demand (bricks)</text>
      </svg>
    </section>`;
  }

  function playerModalHtml(pub, id) {
    if (!id) return '';
    const players = (pub.players || []).filter((p) => !p.pending);
    const idx = players.findIndex((p) => p.id === id);
    if (idx < 0) return '';
    const p = players[idx];
    const prev = players[(idx - 1 + players.length) % players.length];
    const next = players[(idx + 1) % players.length];
    const res = (pub.results || {})[id] || {};
    const plans = pub.plans || {};
    let body = '';
    if (p.role === 'HOUSEHOLD') {
      const h = (plans.hh || []).find((x) => x.id === id);
      const sc = (h && h.sched) || {};
      const m = pub.market || {};
      const pr = arr4(m.price);
      const slots = [0, 1, 2, 3].map((s) => {
        const evCount = Array.isArray(sc.ev) ? sc.ev.filter((slot) => slot === s).length : 0;
        const hasWash = sc.laundry === s;
        const bat = Array.isArray(sc.bat) ? sc.bat[s] : 0;
        const tripped = Array.isArray(h && h.shed) && h.shed[s];
        return `<div class="rv-pm-slot${tripped ? ' is-trip' : ''}">
          <div class="rv-pm-sh">${SI[s]} <b>${SL[s]}</b><span>€${pr[s]}</span></div>
          <div class="rv-pm-badges">
            <span class="rv-pm-b">🏠 Base</span>
            ${evCount ? `<span class="rv-pm-b on">🚗 EV ×${evCount}</span>` : ''}
            ${hasWash ? '<span class="rv-pm-b on">🧺 Wash</span>' : ''}
            ${bat > 0 ? `<span class="rv-pm-b on">🔋 +${bat}</span>` : bat < 0 ? `<span class="rv-pm-b dis">🔋 −${-bat}</span>` : ''}
            ${tripped ? '<span class="rv-pm-b bad">⚡ Breaker tripped!</span>' : '<span class="rv-pm-b ok">✔ Fuse OK</span>'}
          </div>
        </div>`;
      }).join('');
      body = `<div class="rv-pm-meta"><span>Auto-pilot: <b>${esc((h && h.hems) || 'none')}</b></span><span>Fuse trips: <b>${(h && h.fuseTrips) || 0}</b></span><span>Level net: <b>${esc(GL.signed(res.net || 0))}</b></span><span>Stars: <b>${'★'.repeat(res.stars || 0)}${'☆'.repeat(3 - (res.stars || 0))}</b></span></div>
        <div class="rv-pm-grid">${slots}</div>`;
    } else if (p.role === 'PRODUCER') {
      const prd = (plans.prod || []).find((x) => x.id === id);
      const gas = (prd && prd.gas) || [0, 0, 0, 0];
      const trades = (prd && prd.trades) || 0;
      const m = pub.market || {};
      const slots = [0, 1, 2, 3].map((s) => `<div class="rv-pm-slot">
        <div class="rv-pm-sh">${SI[s]} <b>${SL[s]}</b><span>€${arr4(m.price)[s]}</span></div>
        <div class="rv-pm-badges">
          <span class="rv-pm-b">🔥 Gas offered: <b>${gas[s] || 0}</b></span>
        </div>
      </div>`).join('');
      body = `<div class="rv-pm-meta"><span>Bazaar trades: <b>${trades}</b></span><span>Level net: <b>${esc(GL.signed(res.net || 0))}</b></span><span>Stars: <b>${'★'.repeat(res.stars || 0)}${'☆'.repeat(3 - (res.stars || 0))}</b></span></div>
        <div class="rv-pm-grid">${slots}</div>`;
    } else {
      const g = (plans.guardian && plans.guardian.id === id) ? plans.guardian : (plans.guardian || {});
      const gd = pub.guardian || {};
      const resSum = Array.isArray(g.reserve) ? g.reserve.reduce((a, b) => a + n0(b), 0) : n0(g.res);
      body = `<div class="rv-pm-meta"><span>Level net: <b>${esc(GL.signed(res.net || 0))}</b></span><span>Blackouts: <b>${n0(gd.blackouts)}</b></span><span>Stars: <b>${'★'.repeat(res.stars || 0)}${'☆'.repeat(3 - (res.stars || 0))}</b></span></div>
        <div class="rv-pm-grid"><div class="rv-pm-slot"><div class="rv-pm-sh">🛡️ <b>Guardian actions</b></div><div class="rv-pm-badges">
          <span class="rv-pm-b">Pre-booked: <b>${resSum}</b></span>
          <span class="rv-pm-b">Bounty: <b>€${n0(g.bounty != null ? g.bounty : gd.bounty)}</b></span>
          <span class="rv-pm-b">Spent: <b>€${n0(gd.spent)}</b></span>
        </div></div></div>`;
    }
    const notes = Array.isArray(res.notes) && res.notes.length ? `<ul class="rv-pm-notes">${res.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
    const R = ROLE[p.role] || {};
    return `<div id="rv-player-modal" class="rv-pm-ov" role="dialog" aria-modal="true" aria-label="Player screen inspector">
      <div class="rv-pm-card gl-panel">
        <header class="rv-pm-head">
          <button type="button" class="btn sm" data-act="reveal:inspect" data-id="${esc(prev.id)}">◀ Prev</button>
          <div class="rv-pm-title">${A.meeple(R.color || '#8c95a6', { size: 'm' })}<div><b>${esc(p.name)}</b><small>${esc(R.name || p.role)}${p.isBot ? ' · 🤖 CPU' : ''}</small></div></div>
          <div class="rv-pm-nav">
            <button type="button" class="btn sm" data-act="reveal:inspect" data-id="${esc(next.id)}">Next ▶</button>
            <button type="button" class="btn sm bad" data-act="reveal:inspectClose" aria-label="Close">✕</button>
          </div>
        </header>
        ${body}
        ${notes}
      </div>
    </div>`;
  }

  function stage(pub, H) {
    const R = state(H);
    if (!R.viewTab) R.viewTab = 'scores';
    if (R.settleSlot == null) R.settleSlot = 0;
    if (pub.phase === 'RESULTS') {
      if (!R.stories[pub.level]) { R.stories[pub.level] = story(pub.level, pub); save(R); } // snapshot: replays later still show THIS session's numbers
      if (!R.shownFor[pub.level] && !R.arming) {
        R.arming = true;
        setTimeout(() => {
          R.arming = false;
          const p = H.pub;
          if (p && p.phase === 'RESULTS' && !R.shownFor[p.level]) open(p.level);
        }, 90);
      }
    }
    fitReset(R, pub);
    const stEl = doc.getElementById('stage');
    const roomy = !!stEl && stEl.clientHeight >= 900 && !R.noNotes && !R.compact;
    const lim = (k) => (R.lim[k] == null ? Infinity : R.lim[k]);
    const hideGuard = pub.level === 1 && pub.settings && pub.settings.disableL1Guardian;
    const roleList = hideGuard ? ['HOUSEHOLD', 'PRODUCER'] : ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
    const cols = roleList.map((role) => ({ role, list: Object.entries(pub.results || {}).map(([id, r]) => ({ id, ...r })).filter((r) => r.role === role && (pub.level === 2 || !(pub.actors.find((a) => a.id === r.id) || {}).co)).sort((a, b) => pub.level === 2 ? b.net - a.net : b.stars - a.stars || b.net - a.net) }));
    const firstP = (pub.players || []).find((p) => !p.pending);
    const tabs = `<div class="rv-tabs" role="tablist" aria-label="Results view">
      <button type="button" class="btn sm${R.viewTab === 'scores' ? ' active' : ''}" data-act="reveal:tab" data-tab="scores">🏆 Scores</button>
      <button type="button" class="btn sm${R.viewTab === 'chart' ? ' active' : ''}" data-act="reveal:tab" data-tab="chart">📊 Load &amp; Prices</button>
      <button type="button" class="btn sm${R.viewTab === 'settle' ? ' active' : ''}" data-act="reveal:tab" data-tab="settle">⚖️ Price Settlement</button>
    </div>`;
    const mainBody = R.viewTab === 'chart'
      ? loadPriceChart(pub)
      : R.viewTab === 'settle'
        ? meritOrderChart(pub)
        : `<div class="rv-main${hideGuard || pub.level === 2 ? ' cols-3' : ''}">${cols.map((c) => roleCol(pub, c.role, c.list, lim(c.role), roomy)).join('')}${pub.level === 2 ? '' : overallCol(pub, lim('ALL'))}</div>${gridHealth(pub)}${marketStrip(pub)}`;
    return `<div class="rv-stage${R.compact ? ' compact' : ''}" data-level="${pub.level}"><div class="rv-table gl-wood shelf">
      <header class="rv-head"><div class="rv-banner"><span class="rv-banner-in"><b class="rv-day">Day over!</b><span class="rv-lv">Level ${pub.level} · ${esc(pub.levelName || LEVEL_NAMES[pub.level] || '')}</span></span></div>
        ${tabs}
        <div class="rv-head-acts">
          ${firstP ? `<button type="button" class="btn sm" data-act="reveal:inspect" data-id="${esc(firstP.id)}">👤 Inspect Players</button>` : ''}
          <button type="button" class="btn rv-btn" data-act="reveal:replay"><span aria-hidden="true">🎴</span> Replay reveal</button>
        </div></header>
      ${pub.level === 2 && pub.drama ? `<section class="rv-drama"><b>What just happened?</b>${pub.drama.map((line) => `<span>${esc(line)}</span>`).join('')}</section>` : ''}
      ${mainBody}
      ${R.viewTab === 'scores' ? cards(pub, H) : ''}
      ${playerModalHtml(pub, R.inspectId)}
      <p class="gl-sr" aria-live="polite" data-key="summary">${esc(summaryText(pub))}</p></div></div>`;
  }

  // ── the curtain-pull overlay (a <body> child: never inside the morphed #stage) ──────────────────────────────────
  const ov = () => doc.getElementById('rv-ov');

  function artHtml(s) {
    const a = s.art || {};
    const chip = (pos, k, v, tone) => `<span class="rv-ac at-${pos}${tone ? ' ' + tone : ''}"><small>${esc(k)}</small><b>${esc(v)}</b></span>`;
    if (a.scene === 'herding') {
      const img = `<img class="rv-img" src="/assets/art/card-herding.jpg" alt="" decoration="true" draggable="false">`;
      if (a.generic) return `<div class="rv-art-in"><div class="rv-crop h">${img}</div></div>`;
      const tot = Math.max(1, a.sun + a.wind + a.gas, a.demand);
      const seg = (cls, v) => (v > 0 ? `<i class="${cls}" style="flex:${v} 1 0"></i>` : '');
      const tier = a.tier;
      return `<div class="rv-art-in"><div class="rv-crop h">${img}</div>
        <div class="rv-tower" role="img" aria-label="${esc(SL[a.slot])}: ${a.demand} bricks wanted, ${a.sun} sun, ${a.wind} wind, ${a.gas} gas bricks offered, price ${eur(a.price)}">
          <span class="rv-tower-h">${SI[a.slot]} ${esc(SL[a.slot])}</span>
          <span class="rv-tower-bar">${seg('s', a.sun)}${seg('w', a.wind)}${seg('g', a.gas)}<span class="rv-tower-wl" style="bottom:${Math.min(100, (a.demand / tot) * 100).toFixed(1)}%"><b>${a.demand}</b></span></span>
          <span class="rv-tower-p k-${tier}"><i aria-hidden="true">${GL.priceArrow(a.price)}</i>${eur(a.price)}</span></div></div>`;
    }
    if (a.scene === 'storm') {
      if (a.generic) return `<div class="rv-art-in">${sceneStorm({ gap: 0, dir: 0 })}</div>`;
      const txt = a.dir === 0 ? 'in balance' : `${a.gap} ${a.dir < 0 ? 'short' : 'long'}`;
      return `<div class="rv-art-in">${sceneStorm(a)}${chip('tl', SI[a.slot] + ' ' + SL[a.slot], txt, a.dir === 0 ? 'ok' : 'warn')}${chip('bc', a.blackout ? 'Blackout' : 'Worst', `${a.hz.toFixed(2)} Hz`, a.blackout ? 'bad' : '')}</div>`;
    }
    if (a.scene === 'bazaar') {
      if (a.generic) return `<div class="rv-art-in">${sceneBazaar({ open: 0, trades: 0 })}</div>`;
      return `<div class="rv-art-in">${sceneBazaar(a)}${chip('tl', 'Missing', String(a.open), a.open ? 'warn' : '')}${chip('tr', 'Repaired', String(a.trades), a.trades ? 'ok' : '')}</div>`;
    }
    const img = `<img class="rv-img" src="/assets/art/map-east-west.jpg" alt="East and West regions joined by one glowing cable" draggable="false">`;
    if (a.generic) return `<div class="rv-art-in gl-wood rv-mapwood"><div class="rv-map">${img}</div></div>`;
    const pct = clamp((a.peak / Math.max(1, a.cap * 2)) * 100, 0, 100).toFixed(1);
    return `<div class="rv-art-in gl-wood rv-mapwood"><div class="rv-map">${img}</div>${tray(a)}
      <div class="rv-plate"><div class="rv-plate-t"><span aria-hidden="true">🔌</span> East-West cable</div>
        <div class="rv-pipe ${a.over ? 'over' : 'ok'}" role="img" aria-label="Busiest hour: ${a.peak} bricks on a cable that holds ${a.cap}"><i style="width:${pct}%"></i><span class="cap" style="left:50%"></span><b>${a.peak} / ${a.cap}</b></div>
        <div class="rv-plate-r"><span>${a.over ? 'Paired relief' : 'Pairs needed'}</span><b class="${a.trips ? 'warn' : a.over ? 'ok' : ''}">${a.pairs} / ${a.over}</b></div>
        ${a.trips ? `<div class="rv-plate-r"><span>Cable trips</span><b class="bad">${a.trips}</b></div>` : ''}</div></div>`;
  }

  // the tokens on the table: one blue (West injects) + one green (East soaks) cube joined by a gold arc per pair; a cracked cube per tripped brick
  function tray(a) {
    const trips = clamp(a.trips || 0, 0, 2), pairs = clamp(a.pairs || 0, 0, trips ? 3 : 4);
    let g = '';
    if (!a.over && !a.pairs) g = [0, 1].map((i) => `<use href="#gl-b-ghost" x="${40 + i * 56}" y="44" width="40" height="${f1(40 * 64 / 54)}" style="color:#f2e6c9"/>`).join('');
    for (let i = 0; i < pairs; i++) {
      const x = 14 + i * 88;
      g += `<g>${sym('wind', x, 44, 38)}${sym('solar', x + 40, 44, 38)}<path d="M${x + 19} 42Q${x + 40} 8 ${x + 59} 42" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M${x + 19} 42Q${x + 40} 8 ${x + 59} 42" fill="none" stroke="#f4d27a" stroke-width="3.2" stroke-linecap="round"/></g>`;
    }
    for (let i = 0; i < trips; i++) g += sym('cracked', 284 + i * 38, 44, 36);
    return `<svg class="rv-tray" viewBox="0 0 360 100" aria-hidden="true" focusable="false">${g}</svg>`;
  }

  function overlayHtml(s, level) {
    const c = CARDS[level - 1];
    const corner = (pos) => `<svg class="rv-corner ${pos}" aria-hidden="true" focusable="false"><use href="#rv-orn"/></svg>`;
    return `<div class="rv-scrim" data-rv="scrim"></div>
      <div class="rv-card rv-lv${level}" style="--cc:${c.color}">
        ${corner('tl')}${corner('tr')}${corner('bl')}${corner('br')}
        <div class="rv-card-in">
          <figure class="rv-art">${artHtml(s)}</figure>
          <div class="rv-text">
            <div class="rv-ribbon"><span>Level ${level} · ${esc(LEVEL_NAMES[level])}</span></div>
            <h2 id="rv-h" class="rv-headline">${esc(s.headline)}</h2>
            ${s.lede ? `<p class="rv-lede">${esc(s.lede)}</p>` : ''}
            <div class="rv-term"><span class="rv-term-k">In the real Dutch market this is called:</span><b class="rv-term-v">${esc(s.term)}</b>${s.termNote ? `<small>${esc(s.termNote)}</small>` : ''}</div>
            <p id="rv-b" class="rv-body">${s.body.split(/(?<=[.!?])\s+/).map((t, i) => `<span class="b${i + 1}">${esc(t)}</span>`).join(' ')}</p>
            <p class="rv-do"><span aria-hidden="true">📋</span> ${esc(s.doYou)}</p>
            <div class="rv-foot">
              <div class="rv-ring" role="timer" aria-label="Time until this card closes"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle class="bg" cx="32" cy="32" r="26"/><circle class="fg" cx="32" cy="32" r="26" stroke-dasharray="${RING_C}" stroke-dashoffset="0" transform="rotate(-90 32 32)"/></svg><b id="rv-secs">20</b></div>
              <span class="rv-hint">Esc, ✕ or a tap outside closes this card. Replay it any time from the leaderboard.</span>
              <button type="button" class="btn rv-btn rv-ok" data-rv="close">Got it</button>
            </div>
          </div>
          <span class="rv-new" aria-hidden="true">${esc(c.title)} card unlocked</span>
        </div>
        <button type="button" class="rv-x" data-rv="close" aria-label="Close the story card">✕</button>
      </div>
      <div class="rv-valance" aria-hidden="true"></div><div class="rv-curtain cl" aria-hidden="true"></div><div class="rv-curtain cr" aria-hidden="true"></div>
      <p class="gl-sr" aria-live="polite">Level ${level} story card. ${esc(s.headline)} ${esc(s.lede || '')} In the real Dutch market this is called: ${esc(s.term)}.</p>`;
  }

  function place() {
    const el = ov();
    if (!el) return;
    const st = doc.getElementById('stage');
    const narrow = win.innerWidth <= 1100; // style.css stacks the host below this width: the stage is not a fixed box any more -> use the whole screen
    const r = st && !narrow ? st.getBoundingClientRect() : { left: 0, top: 0, width: win.innerWidth, height: win.innerHeight };
    const top = Math.max(0, r.top), left = Math.max(0, r.left);
    const w = Math.min(win.innerWidth - left, r.width), h = Math.min(win.innerHeight - top, r.height);
    el.style.setProperty('--rv-l', left + 'px');
    el.style.setProperty('--rv-t', top + 'px');
    el.style.setProperty('--rv-w', w + 'px');
    el.style.setProperty('--rv-h', h + 'px');
    el.style.setProperty('--u', clamp(Math.min(w / 1458, h / 990), 0.5, 1.3).toFixed(3) + 'px');
    fit();
  }

  // the card must never overflow the stage: drop the least important lines tier by tier until the text column fits
  function fit() {
    const el = ov();
    const text = el && el.querySelector('.rv-text');
    if (!text) return;
    const TIERS = ['t-s', 't-m', 't-l', 't-xl', 't-xs'];
    el.classList.remove(...TIERS);
    const over = () => text.scrollHeight > text.clientHeight + 1;
    for (const t of TIERS) if (over()) el.classList.add(t);
  }

  function tick() {
    const H = curH();
    if (!H) return;
    const R = state(H);
    const el = ov();
    if (!el || R.open == null) { clearInterval(R.timer); R.timer = 0; return; }
    const t = Date.now();
    const paused = !!(H.pub && H.pub.paused);
    if (!paused) R.elapsed += t - R.last;
    R.last = t;
    const left = Math.max(0, REVEAL_MS - R.elapsed);
    const fg = el.querySelector('.rv-ring .fg');
    if (fg) fg.style.strokeDashoffset = String(((R.elapsed / REVEAL_MS) * RING_C).toFixed(1));
    const sec = el.querySelector('#rv-secs');
    if (sec) sec.textContent = paused ? '⏸' : String(Math.ceil(left / 1000));
    el.classList.toggle('is-paused', paused);
    if (left <= 0) close();
  }

  /** open the curtain-pull card of `level` (default: the current level). Marks it shown + its concept card unlocked. */
  function open(level) {
    const H = curH();
    if (!H || !H.pub) return;
    const R = state(H);
    level = clamp(Math.floor(n0(level, H.pub.level)) || H.pub.level || 1, 1, 4);
    closeNow();
    const s = R.stories[level] || (H.pub.level === level && (H.pub.phase === 'RESULTS' || H.pub.phase === 'FINAL') ? story(level, H.pub) : story(level, null));
    if (!R.stories[level] && !s.generic) R.stories[level] = s;
    R.shownFor[level] = true;
    R.unlocked[level] = true;
    R.sealed[level] = true;
    save(R);
    R.open = level;
    R.run++;
    R.elapsed = 0;
    R.last = Date.now();
    R.focusBack = doc.activeElement;
    ensureSprite();
    const el = doc.createElement('div');
    el.id = 'rv-ov';
    el.className = 'rv-ov is-opening' + (reduced() ? ' is-still' : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'rv-h');
    el.setAttribute('aria-describedby', 'rv-b');
    el.dataset.level = String(level);
    el.innerHTML = overlayHtml(s, level);
    doc.body.appendChild(el);
    place();
    el.addEventListener('click', (e) => {
      const t = e.target;
      if (t && t.closest && (t.closest('[data-rv="close"]') || t.matches('.rv-scrim') || t === el)) close();
    });
    clearInterval(R.timer);
    R.timer = setInterval(tick, 250);
    tick();
    el.tabIndex = -1;
    try { el.focus({ preventScroll: true }); } catch (err) { /* cosmetic */ }
    GL.sfx && GL.sfx.play('bell');
    rerender(); // the shelf shows this card face-down until the curtain closes
  }

  function unseal(level, flipIt) {
    const H = curH();
    if (!H) return;
    const R = state(H);
    delete R.sealed[level];
    if (flipIt) {
      R.flip[level] = true;
      setTimeout(() => { delete R.flip[level]; rerender(); }, 2400);
    }
    rerender();
    if (flipIt) {
      GL.sfx && GL.sfx.play('ding');
      setTimeout(() => { const c = doc.querySelector(`#stage .rv-card3[data-level="${level}"]`); if (c && GL.fx) GL.fx.burst(c, 'good'); }, 380);
    }
  }

  function closeNow() {
    const H = curH();
    if (!H) return;
    const R = state(H);
    const el = ov();
    clearInterval(R.timer);
    R.timer = 0;
    if (el) el.remove();
    if (R.open != null) delete R.sealed[R.open];
    R.open = null;
  }

  /** close the card with the curtain falling again, then flip the unlocked concept card on the shelf */
  function close(opts) {
    const H = curH();
    if (!H) return;
    const R = state(H);
    const el = ov();
    if (R.open == null || !el) return;
    const level = R.open;
    R.open = null;
    clearInterval(R.timer);
    R.timer = 0;
    const back = R.focusBack;
    const done = () => {
      el.remove();
      // give the focus back only to what the person was using (the Replay button); an automatic opening never grabbed any
      try { if (back && back !== doc.body && back.isConnected) back.focus({ preventScroll: true }); } catch (err) { /* cosmetic */ }
      unseal(level, !(opts && opts.silent));
    };
    if (reduced() || (opts && opts.instant)) done();
    else {
      el.classList.remove('is-opening');
      el.classList.add('is-closing');
      setTimeout(done, 560);
    }
  }

  function replay() {
    const H = curH();
    if (H && H.pub) open(H.pub.level);
  }

  // ── actions + hooks ────────────────────────────────────────────────────────────────────────────────────────────
  GL.host.actions['reveal:replay'] = { click() { replay(); return false; } };
  GL.host.actions['reveal:open'] = { click(d) { const c = CARDS[(+d.level || 1) - 1]; const H = curH(); if (c && H && state(H).unlocked[c.level]) open(c.level); return false; } };
  GL.host.actions['reveal:close'] = { click() { close(); return false; } };
  GL.host.actions['reveal:tab'] = { click(d) { const H = curH(); if (!H) return false; state(H).viewTab = d.tab || 'scores'; rerender(); return false; } };
  GL.host.actions['reveal:slot'] = { click(d) { const H = curH(); if (!H) return false; state(H).settleSlot = clamp(+d.slot || 0, 0, 3); rerender(); return false; } };
  GL.host.actions['reveal:inspect'] = { click(d) { const H = curH(); if (!H) return false; state(H).inspectId = d.id || null; rerender(); return false; } };
  GL.host.actions['reveal:inspectClose'] = { click() { const H = curH(); if (!H) return false; state(H).inspectId = null; rerender(); return false; } };

  doc.addEventListener('keydown', (e) => {
    const H = curH();
    if (!H || !H.reveal || H.reveal.open == null) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') {
      const el = ov();
      const f = el ? [...el.querySelectorAll('button')].filter((b) => b.offsetParent !== null) : [];
      if (!f.length) return;
      const i = f.indexOf(doc.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i < 0 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  let rz = 0;
  win.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { place(); const H = curH(); if (H && H.pub && H.pub.phase === 'RESULTS') { rerender(); } }, 140);
  });

  GL.onHostRender((stageEl, pub, H) => {
    const R = state(H);
    // a fresh game (lobby) forgets everything; replaying a level (BRIEF again) forgets that level's snapshot so the new numbers show
    if (pub.phase === 'LOBBY') {
      if (Object.keys(R.shownFor).length || Object.keys(R.unlocked).length || Object.keys(R.stories).length) { store.set(KEY(R.code), 'null'); H.reveal = null; state(H); }
      closeNow();
      return;
    }
    if (pub.phase === 'BRIEF' && R.shownFor[pub.level]) { delete R.shownFor[pub.level]; delete R.stories[pub.level]; R.inspectId = null; R.viewTab = 'scores'; save(R); }
    if (R.open != null && pub.phase !== 'RESULTS' && pub.phase !== 'FINAL') { const l = R.open; closeNow(); unseal(l, false); }
    if (R.open != null) place();
    // measure: if a column overflows, first drop the champion's notes, then hide rows (the rest becomes "+ n more"), then the extras
    if (pub.phase === 'RESULTS' && stageEl && win.innerWidth > 1100) {
      const over = [...stageEl.querySelectorAll('.rv-col')].map((c) => ({ c, rows: c.querySelector('.rv-rows') })).filter((x) => x.rows && x.rows.scrollHeight > x.rows.clientHeight);
      if (over.length) {
        if (!R.noNotes && stageEl.querySelector('.rv-notes')) R.noNotes = true;
        else {
          let did = false;
          for (const { c, rows } of over) {
            const items = rows.querySelectorAll('li.rv-row').length;
            if (items <= 1) continue;
            const reg = [...rows.querySelectorAll('li.rv-row:not(.is-top)')];
            const rowH = reg.length ? reg.reduce((n, li) => n + li.offsetHeight, 0) / reg.length : 60;
            const excess = rows.scrollHeight - rows.clientHeight;
            const cut = excess > rowH * 2.5 ? Math.max(1, Math.floor(excess / rowH) - 1) : 1; // far too many: cut in bulk, then one row at a time
            R.lim[c.dataset.col] = Math.max(1, items - cut);
            did = true;
          }
          if (!did) { if (R.compact) return; R.compact = true; }
        }
        rerender();
      }
    }
  });

  GL.host.stages.RESULTS = stage;
  GL.host.reveal = { cards, replay, open, close, story, CARDS, digest, playerModal: (pub, H) => playerModalHtml(pub, state(H).inspectId) };

  // ── the legacy table, kept for floor.js FINAL until its podium exists ──────────────────────────────────────────
  const { eur: geur, signed } = GL;
  function legacyResults(pub, H, final) {
    const res = pub.results || {};
    const cols = Object.keys(ROLE).map((role) => {
      const list = Object.entries(res).map(([id, r]) => ({ id, ...r })).filter((r) => r.role === role && !(pub.actors.find((a) => a.id === r.id) || {}).co).sort((a, b) => b.stars - a.stars || b.net - a.net);
      return `<div class="card col"><h3 style="color:${ROLE[role].color}">${ROLE[role].icon} ${ROLE[role].name}s</h3>${list.map((r, i) => {
        const pl = pub.players.find((p) => p.id === r.id);
        return `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span class="grow">${esc(r.name)}</span><span class="stars" style="font-size:1.2rem;letter-spacing:0">${'⭐'.repeat(r.stars) || '–'}</span><b class="${r.net < 0 ? 'p-high' : 'p-low'}">${signed(r.net)}</b>${pl ? `<span class="mute">Σ ${signed(pl.total)}</span>` : ''}</div><div class="mute" style="font-size:.85rem">${esc(r.headline)}</div>`;
      }).join('') || '<div class="mute">–</div>'}</div>`;
    }).join('');
    const all = pub.players.filter((p) => !p.pending).slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const podium = `<div class="card"><h3>🏆 Overall (stars, then €)</h3><table class="board"><tbody>${all.map((p, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${ROLE[p.role].icon} ${esc(p.name)}</td><td class="num">⭐ ${p.stars}</td><td class="num">${signed(p.total)}</td></tr>`).join('')}</tbody></table></div>`;
    const grid = pub.level >= 2 ? `<div class="card row wrap"><b>🌍 Grid health</b><span class="pill">Blackouts: ${pub.guardian.blackouts}</span><span class="pill">Reserve & bounty spend: ${geur(pub.guardian.spent)}</span></div>` : '';
    return `${final ? '<div class="card center"><h1 style="font-size:3rem">🏁 Final results</h1></div>' : ''}<div class="buckets" style="grid-template-columns:repeat(3,1fr)">${cols}</div>${grid}${podium}${final || pub.phase !== 'RESULTS' ? '' : GL.host.buckets(pub, true)}`;
  }
  GL.host.legacyResults = legacyResults;

  return api;
});
