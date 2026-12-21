// Host "tabletop" board (owner: host-board): PLAN, CLEARING and LIVE stages + the top bar + the facilitator side panel.
// Look: docs/art/07-host-board-towers-seesaw.jpg (primary), 01 (materials), 02 (bricks).  CSS: css/host-board.css (everything scoped under .hb-*).
//
// Registers (merge, never replace):  GL.host.stages.{PLAN,CLEARING,LIVE}   GL.host.top   GL.host.side
//                                    GL.host.actions['board:replay'|'board:sound']   GL.host.deriveNews(pub)
//                                    GL.host.buckets (legacy, kept verbatim: js/host/reveal.js still calls it)
// Uses:  GL.host.events.on('ticker', fn)  GL.onHostRender(fn)  GL.hostApp.render()  GL.art.*  GL.fx  GL.sfx   (all documented in the contract)
//
// Rendering model: every stage is a pure function pub -> html (the shell morphs it into #stage).  Cubes are absolutely positioned and
// carry a data-key (run:slot:tech:index) with `translate` set inline, so a plan change MOVES existing cubes (CSS transition) instead of
// rebuilding the tower.  One-shot effects (clearing pour, badge flights, blackout flash) live in the small state object B below and are
// keyed on H.phaseSeq / ticker ids, so a state broadcast never replays them.
(function () {
  const GL = window.GL;
  const A = GL.art;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;

  // ───────────────────────── tiny helpers ─────────────────────────
  const num = (v, d = 0) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const reduced = () => !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
  const SLOT_KEY = ['night', 'morning', 'afternoon', 'evening'];
  const TECHS = ['solar', 'wind', 'gas'];
  const TECH_NAME = { solar: 'Solar', wind: 'Wind', gas: 'Gas', import: 'Import' };
  const TECH_ICON = { solar: 'sun', wind: 'turbine', gas: 'flame' };
  const GHOST_COLOR = { solar: 'var(--brick-solar)', wind: 'var(--brick-wind)', gas: 'var(--brick-gas)' };
  // The fixed fuel prices of the game (labels only: every real price on screen comes from pub.market.price).
  const PRICE = { solar: 0, wind: 10, gas: 90, import: 100 };
  const bricksTxt = (n) => `${n} ${n === 1 ? 'Brick' : 'Bricks'}`;
  const homes = (n) => `${n} ${n === 1 ? 'Household' : 'Households'}`;
  const slotIcon = (s, size) => A.icon(SLOT_KEY[s], { size: size || 26 });
  const NARROW = 1100; // style.css collapses the host to one column below this width

  // ───────────────────────── one-shot state ─────────────────────────
  const B = {
    seq: -1, // H.phaseSeq of the CLEARING entry already handled
    run: 0, // part of every cube key: bump -> the cubes are re-created (the pour plays again)
    anim: false, // clearing pour armed for this run
    landed: true, // waterline has stopped (final state)
    fresh: false, // hook: schedule the sounds
    timers: [],
    fit: { plan: { adj: 0, k: 1 }, clearing: { adj: 0, k: 1 }, live: { adj: 0, k: 1 } }, // overflow corrections per stage (px off the cylinder, scale factor of the brass scale)
    fitTry: 0,
    topH: {}, // measured heights of the top bar (one row / two rows)
    lag: [], // badges in flight: {d:+1|-1, until}
    liveKey: '',
    restoreUntil: 0,
    restoreSlot: -1,
    lastWhoosh: 0,
    popSeen: {}, // run:slot keys whose first PLAN render already played the entry pop
    seenBlackout: {},
  };
  const FLIGHT = 950; // ms a name badge needs to fly to its pan
  const T = { solar: 250, wind: 1300, gas: 2350, import: 3350, land: 4850 }; // clearing timeline (ms)

  function rerender() {
    try { GL.hostApp && GL.hostApp.render(); } catch (e) { console.error('[board rerender]', e); }
  }
  function later(ms, fn) {
    const id = setTimeout(fn, ms);
    B.timers.push(id);
    return id;
  }
  function clearTimers() {
    B.timers.forEach(clearTimeout);
    B.timers = [];
  }
  const curPub = () => (GL.hostApp && GL.hostApp.H ? GL.hostApp.H.pub : null);

  // ───────────────────────── market data ─────────────────────────
  function mk(pub) {
    const m = pub.market || {};
    const stacks = m.stacks || [];
    const st = (s) => {
      const x = stacks[s] || {};
      const g = (t) => ({ acc: num(x[t] && x[t].acc), off: num(x[t] && x[t].off) });
      return { solar: g('solar'), wind: g('wind'), gas: g('gas'), import: num(x.import) };
    };
    return { demand: m.demand || [0, 0, 0, 0], price: m.price || [0, 0, 0, 0], gasNeed: m.gasNeed || [0, 0, 0, 0], final: !!m.final, st };
  }
  // the brick sitting at the waterline = the price-setting one
  function marginal(st) {
    if (st.import > 0) return 'import';
    if (st.gas.acc > 0) return 'gas';
    if (st.wind.acc > 0) return 'wind';
    if (st.solar.acc > 0) return 'solar';
    return 'none';
  }
  // price if the demand were d (same cheapest-first order as the server: solar, wind, gas, then imports)
  function priceAt(st, d) {
    if (d <= 0) return 0;
    const S = st.solar.off, W = st.wind.off, G = st.gas.off;
    return d <= S ? 0 : d <= S + W ? 10 : d <= S + W + G ? 90 : 100;
  }
  // cubes of one tower, cheapest first; solid = accepted (the waterline sits above the last solid one)
  function cubesOf(st) {
    const out = [];
    TECHS.forEach((t) => { for (let i = 0; i < st[t].off; i++) out.push({ tech: t, i, solid: i < st[t].acc }); });
    for (let i = 0; i < st.import; i++) out.push({ tech: 'import', i, solid: true });
    return out;
  }
  function slotLogOf(pub, s) {
    return (pub.slotLog || []).find((x) => x.slot === s) || null;
  }
  function roleOf(pub, name) {
    const a = (pub.actors || []).find((x) => x.name === name);
    if (a) return a.role;
    const p = (pub.players || []).find((x) => x.name === name);
    if (p) return p.role;
    if (pub.guardian && pub.guardian.name === name) return 'GUARDIAN';
    return null;
  }
  const roleColor = (role) => (ROLE[role] ? ROLE[role].color : '#8c95a6');

  // ───────────────────────── derived news (jargon free, truthful, computed from pub) ─────────────────────────
  const SLOT_ADJ = ['quiet Night', 'bright Morning', 'sunny Afternoon', 'Evening'];
  function deriveNews(pub) {
    const out = [];
    if (!pub || !pub.market) return out;
    const M = mk(pub);
    const hh = (pub.plans && pub.plans.hh) || [];
    const phase = pub.phase;
    const cleared = M.final || phase === 'CLEARING' || phase === 'LIVE';
    const evBy = [0, 0, 0, 0], evHomes = [0, 0, 0, 0], lauBy = [0, 0, 0, 0];
    hh.forEach((h) => {
      const sc = h.sched || {};
      (sc.ev || []).forEach((s) => { if (Number.isInteger(s) && s >= 0 && s < 4) evBy[s]++; });
      new Set(sc.ev || []).forEach((s) => { if (Number.isInteger(s) && s >= 0 && s < 4) evHomes[s]++; });
      if (Number.isInteger(sc.laundry) && sc.laundry >= 0 && sc.laundry < 4) lauBy[sc.laundry]++;
    });
    const slots = [0, 1, 2, 3];
    const peak = Math.max(...M.price);
    // 1) the price story: who pushed a slot into gas / import
    slots.filter((s) => M.price[s] >= 90).sort((a, b) => M.price[b] - M.price[a]).slice(0, 2).forEach((s) => {
      const st = M.st(s), p = M.price[s], d = M.demand[s];
      const verb = cleared ? 'cleared at' : 'is heading for';
      const ev = evBy[s], lau = lauBy[s];
      let why = '';
      if (ev > 0 && priceAt(st, d - ev) < p) why = ` because ${homes(evHomes[s])} plugged in EVs!`;
      else if (lau > 0 && priceAt(st, d - lau) < p) why = ` because ${homes(lau)} ran the laundry at the same time!`;
      else if (ev + lau > 0 && priceAt(st, d - ev - lau) < p) why = ' because EV charging and laundry raised demand together!';
      else if (st.import > 0) why = ' - not enough gas was switched on!';
      else why = p === peak && Math.min(...M.price) < p ? ' - the dearest time of the day.' : '.';
      out.push({ icon: SLOT_ICON[s], text: `${SLOTS[s]} ${verb} €${p}${why}` });
    });
    // 2) good news: cheap hours people moved into
    slots.filter((s) => s !== 3 && M.price[s] === 0 && (lauBy[s] > 0 || evBy[s] > 0)).slice(0, 2).forEach((s) => {
      if (lauBy[s] > 0) out.push({ icon: '🧺', text: `${homes(lauBy[s]).replace('Households', 'homes').replace('Household', 'home')} moved the laundry to the ${SLOT_ADJ[s]} - it is €0 now!` });
      else out.push({ icon: '🚗', text: `${evBy[s]} EV ${evBy[s] === 1 ? 'brick is' : 'bricks are'} scheduled in the ${SLOT_ADJ[s]} - it is €0 now!` });
    });
    // 3) herd of autopilots: several "Lowest bill" homes that picked the same hour
    const herd = [0, 0, 0, 0];
    hh.filter((h) => h.hems === 'price').forEach((h) => new Set((h.sched || {}).ev || []).forEach((s) => { if (Number.isInteger(s) && s >= 0 && s < 4) herd[s]++; }));
    const hs = herd.indexOf(Math.max(...herd));
    if (herd[hs] >= 2) out.push({ icon: '🤖', text: `${herd[hs]} homes let the Lowest-bill autopilot (HEMS) plan the day - they all charge in the ${SLOTS[hs]}!` });
    // 4) fuses
    const trips = hh.filter((h) => h.fuseTrips > 0).length;
    if (trips > 0) out.push({ icon: '⚡', text: `${trips} ${trips === 1 ? 'home tripped its fuse' : 'homes tripped their fuses'} - overloaded changes were cancelled.` });
    // 5) gas shortage / robot helpers
    if (!M.final && phase === 'PLAN') {
      const need = slots.filter((s) => M.gasNeed[s] > 0);
      const robots = (pub.actors || []).some((a) => a.role === 'PRODUCER' && !a.human);
      if (need.length) out.push({ icon: '🔥', text: `Not enough gas switched on for the ${need.map((s) => SLOTS[s]).join(' and ')}.${robots ? ' Robot producers will top it up when the market closes.' : ''}` });
    } else if (M.final) {
      const imp = slots.filter((s) => M.st(s).import > 0);
      imp.slice(0, 2).forEach((s) => out.push({ icon: '🚢', text: `${bricksTxt(M.st(s).import)} had to be imported in the ${SLOTS[s]} at €${PRICE.import}.` }));
    }
    if (phase === 'CLEARING' && pub.level === 1 && !(pub.settings && pub.settings.disableL1Guardian)) out.push({ icon: '🔮', text: 'Guardians: were your price guesses right?' });
    // 6) radar + live
    (pub.events || []).filter((e) => !e.revealed).forEach((e) => out.push({ icon: '📡', text: `Radar: ${e.label} (${SLOTS[e.slot]}).` }));
    if (phase === 'LIVE' && pub.live) {
      (pub.events || []).filter((e) => e.revealed && e.slot === pub.live.slot).forEach((e) => out.push({ icon: e.icon, text: `${e.label}!` }));
      if (pub.live.active && Math.abs(pub.live.res) >= 1) out.push({ icon: pub.live.res < 0 ? '🔻' : '🔺', text: `${SLOTS[pub.live.slot]}: the grid is ${pub.live.res < 0 ? 'short' : 'too full'} by ${bricksTxt(Math.abs(pub.live.res))} - who will help?` });
    }
    if (!out.length) out.push({ icon: '📰', text: phase === 'PLAN' ? (pub.level === 2 ? 'HEMS prepared the day. Get ready to balance the live grid.' : 'Everybody plans the day - watch the price tags move!') : 'All quiet on the grid.' });
    return out;
  }
  GL.host.deriveNews = deriveNews;
  GL.host.boardDebug = () => ({ B, geo: B.geo }); // test hook (read-only use)

  // ───────────────────────── geometry (cube size from the room we really have) ─────────────────────────
  function unit() {
    const W = window.innerWidth, Hh = window.innerHeight;
    return W <= NARROW ? clamp(W / 1500, 0.55, 1) : Math.max(0.52, Math.min(Hh / 1080, W / 1920));
  }
  function readyRows(pub, w, u) {
    const list = (pub.players || []).filter((p) => !p.pending);
    if (!list.length) return 1;
    const compact = list.length > 16;
    const total = list.reduce((n, p) => n + (compact ? 38 : 62 + 12 * Math.min(String(p.name || '').length, 11)) * u + 14 * u, 0);
    return clamp(Math.ceil(total / Math.max(200, w - (u < 0.8 ? 150 : 300) * u)), 1, 3);
  }
  function geometry(pub, mode) {
    const W = window.innerWidth, Hh = window.innerHeight;
    const narrow = W <= NARROW;
    const u = unit();
    const stage = document.getElementById('stage');
    let stageH = stage && !narrow ? stage.clientHeight : 0;
    let stageW = stage ? stage.clientWidth : 0;
    if (!stageW) stageW = narrow ? W - 28 : W - 462;
    // #stage is measured BEFORE this render's top bar is patched (the shell builds all parts first), so also compute it from the window
    const topH = B.topH[topWraps(pub) ? 'two' : 'one'] || (topWraps(pub) ? 113 : 80);
    if (!narrow) stageH = stageH ? Math.min(stageH, Hh - topH - 28) : Hh - topH - 28;
    if (!stageH) stageH = Hh;
    const lf = mode === 'live' ? 0.85 : 1.7; // width ratio towers : scale
    const boardW = stageW - 24 * u - 28 * u;
    const leftW = narrow ? boardW : (boardW * lf) / (lf + 1) - 14 * u;
    const railW = (narrow ? 60 : 92) * u;
    const colW = (leftW - railW - 10) / 4;
    const rows = mode === 'plan' ? readyRows(pub, boardW, u) : 0;
    const overhead = (mode === 'live' ? 278 : 232) * u + (reduced() ? 12 * u : 0);
    const readyH = mode === 'plan' ? (rows * 58 + 8) * u : 0;
    const hasStrip = mode === 'clearing' || u >= 0.8; // the coach line gives way to the stage on small projectors (the Game master card says the same)
    const mainH = narrow ? 0 : stageH - overhead - readyH;
    const natural = mode === 'live' ? 760 : 680; // height of the scale block in design pixels
    const F = B.fit[mode];
    const k = narrow ? 1 : clamp((mainH / (natural * u)) * F.k, 0.5, 1.2);
    let ch = narrow ? clamp(Hh * 0.42, 280, 460) : clamp(mainH - (mode === 'live' || !hasStrip ? 196 : 244) * u - 12 - F.adj, 150, 1000);
    ch = Math.round(ch);
    // cube fit: the biggest cubes that let the busiest tower fit (and 2 wide when there is room)
    const M = mk(pub);
    let maxN = 0;
    [0, 1, 2, 3].forEach((s) => { maxN = Math.max(maxN, cubesOf(M.st(s)).filter((c) => c.solid || mode !== 'live').length); });
    maxN = Math.max(maxN + 1, 14);
    const padX = 10, padY = 22;
    const usableH = Math.max(80, ch - padY);
    const wMax = Math.max(60, colW - 14);
    let pick = null;
    for (let cols = 2; cols <= 10; cols++) {
      const r = Math.ceil(maxN / cols);
      const bs = Math.min(64, (usableH * 2) / (r + 1), (wMax - 2 * padX) / (cols * 0.84375));
      if (!pick || bs > pick.bs + 0.5) pick = { cols, bs };
      if (bs >= 34) { pick = { cols, bs }; break; }
    }
    const bs = Math.max(11, Math.floor(pick.bs));
    const cw = Math.round(Math.min(wMax, Math.max(pick.cols * bs * 0.84375 + 2 * padX, 118 * u)));
    return { u, ch, bs, cols: pick.cols, cw, colW, leftW, rows, narrow, stageH, stageW, mainH, hasStrip, k: Math.round(k * 1000) / 1000 };
  }

  // ───────────────────────── clearing entry (once per phase entry) ─────────────────────────
  function armClearing(pub, H) {
    if (B.seq === H.phaseSeq) return;
    B.seq = H.phaseSeq;
    B.run++;
    clearTimers();
    // the server gives CLEARING a 20 s clock: when the host page opens late in the phase there is nothing to "witness" any more
    let old = false;
    try {
      const left = pub.paused ? (pub.pausedLeft == null ? null : pub.pausedLeft) : pub.deadline ? pub.deadline - GL.now() : null;
      old = left != null && 20000 - left > T.land + 1200;
    } catch (e) { /* ignore */ }
    B.anim = !reduced() && !old;
    B.landed = !B.anim;
    B.fresh = B.anim;
  }
  function replay() {
    B.run++;
    clearTimers();
    B.anim = !reduced();
    B.landed = !B.anim;
    B.fresh = B.anim;
  }
  function scheduleClearing() {
    // sounds + the "ding" when the waterline stops; the final state is a re-render (never a replay)
    const ok = () => { const p = curPub(); return p && p.phase === 'CLEARING'; };
    const play = (n, o) => { if (ok()) GL.sfx.play(n, o); };
    later(T.solar, () => play('click'));
    later(T.wind, () => play('click'));
    later(T.gas, () => play('click'));
    later(T.import - 50, () => { const p = curPub(); if (p && p.market && p.market.stacks.some((st) => st.import > 0)) play('clack', { vol: 0.7 }); });
    later(T.land - 650, () => play('whoosh', { vol: 0.8 }));
    later(T.land, () => {
      if (!ok()) return;
      B.landed = true;
      rerender();
      GL.sfx.play('ding');
    });
    later(T.land + 600, () => { const p = curPub(); if (ok() && p.market) { const pr = p.market.price; if (Math.max(...pr) > Math.min(...pr)) GL.sfx.play('bell', { vol: 0.6 }); } });
  }

  // ───────────────────────── weather banner (4 sky tiles + solar/wind counts + radar badges + live results) ─────────────────────────
  function weather(pub, mode) {
    const M = mk(pub);
    const lv = pub.live || { slot: -1, active: false };
    const live = mode === 'live';
    const events = pub.events || [];
    const cells = [0, 1, 2, 3].map((s) => {
      const st = M.st(s);
      const isLive = live && lv.slot === s && lv.active;
      const evBadges = events.filter((e) => e.slot === s).map((e) => {
        const f = num(e.factor, 1);
        const eff = f === 0 ? 'none' : f < 1 ? `-${Math.round((1 - f) * 100)}%` : `+${Math.round((f - 1) * 100)}%`;
        const tech = e.tech === 'wind' ? 'turbine' : 'sun';
        const known = !e.revealed;
        return `<span class="hb-ev ${known ? 'is-known' : 'is-hit'}" title="${esc(e.label)}" aria-label="${esc((known ? 'Radar warning: ' : 'Happened: ') + e.label)}"><i aria-hidden="true">⚠</i>${A.icon(tech, { size: 20 })}<b>${eff}</b></span>`;
      }).join('');
      let res = '';
      if (live) {
        const l = slotLogOf(pub, s);
        if (isLive) res = '<span class="hb-res is-live"><i class="hb-dot" aria-hidden="true"></i>LIVE</span>';
        else if (l) {
          const fixes = num(l.assistUp) + num(l.assistDown) + num(l.reserve);
          const dev = Math.abs(num(l.hz, 50) - 50);
          res = l.blackout
            ? '<span class="hb-res is-bad"><i aria-hidden="true">🌑</i>BLACKOUT</span>'
            : `<span class="hb-res ${dev > 0.15 ? 'is-warn' : 'is-ok'}"><i aria-hidden="true">${dev > 0.15 ? '⚠' : '✔'}</i>${num(l.hz, 50).toFixed(2)} Hz</span>${fixes ? `<span class="hb-fix" title="Helpers this slot"><i aria-hidden="true">🛠</i>${fixes}</span>` : ''}`;
        } else res = '<span class="hb-res is-next">next</span>';
      }
      return `<div class="hb-skycol" data-key="wxc${s}"><div class="hb-skycell${isLive ? ' is-live' : ''}${live && !isLive && !slotLogOf(pub, s) ? ' is-future' : ''}" data-key="cell${s}">
        ${A.sky(s)}
        <div class="hb-wx" data-key="wx${s}" aria-label="${esc(SLOTS[s])} forecast: ${st.solar.off} solar bricks, ${st.wind.off} wind bricks">
          <span class="hb-chip k-solar">${A.icon('sun', { size: 22 })}<b>${st.solar.off}</b></span><span class="hb-chip k-wind">${A.icon('turbine', { size: 22 })}<b>${st.wind.off}</b></span>
        </div>
        ${evBadges ? `<div class="hb-evs" data-key="evs${s}">${evBadges}</div>` : ''}
      </div>${live ? `<div class="hb-rescell" data-key="res${s}">${res}</div>` : ''}</div>`;
    }).join('');
    return `<div class="hb-weather${live ? ' has-res' : ''}" data-key="weather">
      <span class="hb-tab">Daily weather forecast</span>
      <div class="hb-skystrip">${cells}</div></div>`;
  }

  // ───────────────────────── towers ─────────────────────────
  function railHtml(mode) {
    const it = (k, name, price) => `<div class="gl-rail-item k-${k}"><span class="gl-rail-ic">${A.icon(TECH_ICON[k], { size: 28 })}</span><span><small>${name}</small><b>€${price}</b></span></div>`;
    const legend = mode === 'live' ? '' : `<div class="hb-legend" data-key="legend"><span class="hb-lg" title="Dashed cubes: offered, not needed">${A.brick('ghost', { size: 'xs', decorative: true })}<span>Not needed</span></span><span class="hb-lg" title="Demand line"><i class="hb-dl" aria-hidden="true"></i><span>Demand</span></span></div>`;
    return `<div class="hb-railcol" data-key="railcol"><div class="gl-rail hb-rail" aria-label="Price of each brick type">${it('solar', 'Solar', PRICE.solar)}${it('wind', 'Wind', PRICE.wind)}${it('gas', 'Gas', PRICE.gas)}</div>${legend}</div>`;
  }

  function tower(pub, M, s, G, mode, peakSet) {
    const st = M.st(s);
    const d = M.demand[s];
    const p = M.price[s];
    const list = cubesOf(st).filter((c) => c.solid || mode !== 'live'); // in LIVE only the promised (accepted) bricks matter
    const total = list.length;
    const nsol = list.reduce((n, c) => n + (c.solid ? 1 : 0), 0);
    const { bs, cols, cw } = G;
    const rows = Math.max(1, Math.ceil(total / cols));
    const cb = bs * 0.84375;
    const stackW = cw - 4;
    const size = bs >= 50 ? 'l' : bs >= 30 ? 'm' : bs >= 21 ? 's' : 'xs';
    const anim = B.anim && mode === 'clearing';
    const popKey = B.run + ':' + s;
    const popIn = mode === 'plan' && !B.popSeen[popKey];
    const layerN = {};
    list.forEach((c) => { layerN[c.tech] = (layerN[c.tech] || 0) + 1; });
    const mg = marginal(st);
    const peak = peakSet[s];
    let cubes = '';
    list.forEach((c, k) => {
      const r = Math.floor(k / cols);
      const inRow = r < rows - 1 ? cols : total - (rows - 1) * cols;
      const x = (stackW - inRow * cb) / 2 + (k % cols) * cb;
      const y = (r * bs) / 2;
      const surplus = !c.solid;
      const showGhost = surplus && (!anim || B.landed);
      const kind = showGhost ? 'ghost' : c.tech;
      let cls = '';
      let delay = 0;
      if (anim) {
        cls = 'hb-pour';
        const step = Math.min(70, 900 / Math.max(1, layerN[c.tech]));
        delay = T[c.tech] + c.i * step;
        if (showGhost) cls += ' hb-dim';
      } else if (popIn) {
        cls = 'hb-pop';
        delay = Math.min(k * 14, 600);
      } else if (showGhost) cls = 'hb-dim';
      if (!surplus && k === nsol - 1 && (!anim || B.landed)) cls += ' hb-marg k-m-' + c.tech;
      const key = `${B.run}:${s}:${c.tech}:${c.i}`;
      const fall = anim ? `;--fall:${-Math.max(60, Math.round(G.ch - 30 - y - bs * 0.6))}px` : '';
      const style = `translate:${Math.round(x * 10) / 10}px ${-Math.round(y * 10) / 10}px;z-index:${k + 1};--d:${Math.round(delay)}ms${fall}${showGhost ? `;color:${GHOST_COLOR[c.tech] || 'currentColor'}` : ''}`;
      const html = A.brick(kind, { size, decorative: true, cls });
      cubes += html.startsWith('<svg ') ? `<svg data-key="${key}" style="${style}" ${html.slice(5)}` : html;
    });
    if (mode === 'plan') B.popSeen[popKey] = 1;
    const solidRows = Math.ceil(nsol / cols);
    const wlY = Math.round((solidRows * bs) / 2 + bs * 0.16);
    const wlTop = G.ch - 20;
    const label = `${SLOTS[s]} tower: ${st.solar.acc} solar, ${st.wind.acc} wind, ${st.gas.acc} gas${st.import ? `, ${st.import} imported` : ''}. Demand ${bricksTxt(d)}. Price ${eur(p)}.`;
    const landed = !anim || B.landed;
    const tierCls = GL.priceClass(p);
    const need = M.gasNeed[s];
    const covKey = `data-key="${B.run}:cover:${s}"`;
    const cover = st.import > 0 && M.final ? `<div class="hb-cover is-bad" ${covKey} aria-label="${st.import} imported"><span aria-hidden="true">🚢</span> ${st.import}<span class="hb-cov-t"> imported!</span></div>`
      : need > 0 || st.import > 0 ? `<div class="hb-cover is-warn" ${covKey} aria-label="needs ${need || st.import} more gas"><span aria-hidden="true">⚠</span><span class="hb-cov-t"> needs</span> +${need || st.import}<span class="hb-cov-t"> gas</span></div>`
      : `<div class="hb-cover is-ok" ${covKey} aria-label="covered"><span aria-hidden="true">✔</span><span class="hb-cov-t"> covered</span></div>`;
    const priceFace = landed
      ? `<b class="hb-eur">${eur(p)}</b><i class="hb-arrow ${tierCls}" aria-label="${p <= 10 ? 'cheap' : p < 100 ? 'medium' : 'expensive'}">${GL.priceArrow(p)}</i>`
      : '<b class="hb-eur hb-wait" aria-hidden="true">· · ·</b>';
    const isLiveSlot = mode === 'live' && pub.live && pub.live.slot === s && pub.live.active;
    const nameLive = isLiveSlot ? `<span class="hb-livepill" data-key="${B.run}:lp:${s}" aria-hidden="true">LIVE</span>` : '';
    return `<div class="hb-col m-${mg}${peak ? ' is-peak' : ''}${isLiveSlot ? ' is-live' : ''}${mode === 'live' && !isLiveSlot ? ' is-calm' : ''}" data-key="${B.run}:col:${s}" data-slot="${s}">
      <div class="hb-colhd" data-key="${B.run}:hd:${s}">${slotIcon(s, 28)}<span>${esc(SLOTS[s])}</span></div>
      <div class="hb-cylwrap" data-key="${B.run}:wrap:${s}">
        ${nameLive}
        ${peak && landed ? `<span class="hb-crown" data-key="${B.run}:crown:${s}" role="img" aria-label="Peak price">👑</span>` : ''}
        <div class="gl-cyl hb-cyl" data-key="${B.run}:cyl:${s}" role="img" aria-label="${esc(label)}" style="--cw:${cw}px;--ch:${G.ch}px;--hb-bs:${bs}px">
          <div class="hb-stack" data-key="${B.run}:stack:${s}">${cubes}</div>
          <div class="hb-wl${anim ? ' hb-drops' : ''}" data-key="${B.run}:wl:${s}" style="--wl-y:${wlY}px;--wl-from:${wlTop}px"><b>${esc(bricksTxt(d))}</b></div>
        </div>
      </div>
      <div class="hb-tag k-${mg}${landed && anim ? ' hb-flip' : ''}" data-key="${B.run}:tag:${s}"><div class="hb-tag-price">${priceFace}</div></div>
      ${landed ? cover : `<div class="hb-cover is-wait" data-key="${B.run}:cover:${s}">&nbsp;</div>`}
    </div>`;
  }

  function towers(pub, G, mode) {
    const M = mk(pub);
    const prices = M.price;
    const mx = Math.max(...prices), mn = Math.min(...prices);
    const peakSet = prices.map((p) => mode === 'clearing' && mx > mn && p === mx);
    return `<div class="hb-towers${G.colW < 98 ? ' hb-iconly' : G.colW < 150 ? ' hb-noicon' : ''}${G.ch < 260 ? ' hb-tight' : ''}" data-key="towers" style="--ch:${G.ch}px;--hb-bs:${G.bs}px">${railHtml(mode)}${[0, 1, 2, 3].map((s) => tower(pub, M, s, G, mode, peakSet)).join('')}</div>`;
  }

  // ───────────────────────── bottom strip: coach line + who is ready + replay ─────────────────────────
  const COACH = {
    plan: 'Watch the price tags move as plans change!',
    clearing: 'The last brick we need sets the price for everybody.',
    live: 'Keep the needle in the green!',
  };
  function readyStrip(pub, G) {
    if (pub.level === 2) return '<div class="hb-ready is-empty" data-key="ready">HEMS prepared the day. Players will act during Live Grid.</div>';
    const list = (pub.players || []).filter((p) => !p.pending);
    if (!list.length) return '<div class="hb-ready is-empty" data-key="ready">Waiting for players to join...</div>';
    const locked = list.filter((p) => p.locked).length;
    const compact = list.length > 16;
    const items = list.map((p) => {
      const col = roleColor(p.role);
      const role = (ROLE[p.role] || {}).name || p.role;
      const lab = `${p.name}, ${role}, ${p.locked ? 'ready (locked in)' : 'still planning'}`;
      return `<span class="hb-pl${p.locked ? ' is-locked' : ''}${p.connected === false ? ' is-off' : ''}" data-key="rd-${esc(p.id)}" title="${esc(lab)}" aria-label="${esc(lab)}">
        <span class="hb-pl-m">${A.meeple(col, { size: 'm', shadow: true })}<i class="hb-lock" aria-hidden="true">${p.locked ? '🔒' : '✏️'}</i></span>${compact ? '' : `<span class="hb-pl-n">${esc(p.name)}</span>`}</span>`;
    }).join('');
    return `<div class="hb-ready${compact ? ' is-compact' : ''}" data-key="ready" role="group" aria-label="Who is ready">
      <span class="hb-ready-hd">${A.plaque('Who is ready?', { size: 's' })}<b class="hb-count">${locked}/${list.length}</b><span class="hb-ready-w">ready</span></span>
      <div class="hb-ready-row">${items}</div></div>`;
  }
  function strip(pub, G, mode) {
    const replay = mode === 'clearing'
      ? '<button type="button" class="btn hb-btn hb-replay" data-key="replay" data-act="board:replay" aria-label="Replay the clearing animation">▶ Replay clearing</button>'
      : '';
    const coach = mode === 'plan' && pub.level === 2 ? 'HEMS prepared the day. Review, then clear the market.' : COACH[mode];
    return `<div class="hb-strip" data-key="strip"><div class="hb-coach"><span aria-hidden="true">💬</span><span>${esc(coach)}</span></div>${replay}</div>`;
  }

  // ───────────────────────── the brass scale + dial ─────────────────────────
  function liveModel(pub) {
    const lv = pub.live || { slot: -1, active: false, res: 0, startRes: 0, hz: 50 };
    const key = pub.level + ':' + lv.slot;
    if (B.liveKey !== key) { B.liveKey = key; B.lag = []; }
    const now = Date.now();
    B.lag = B.lag.filter((x) => x.until > now);
    const net = sum(B.lag.map((x) => x.d));
    const Hc = Math.max(1, num(pub.counts && pub.counts.hh, 1));
    const res = num(lv.res) - net;
    const hz = net === 0 ? num(lv.hz, 50) : clamp(50 + (0.2 * res) / Hc, 49.2, 50.8);
    return { lv, res, hz, startRes: num(lv.startRes), slot: lv.slot, active: !!lv.active, pending: net !== 0 };
  }
  function zoneOf(hz) {
    const dev = Math.abs(hz - 50);
    return dev >= 0.4 - 1e-9 ? 'bad' : dev >= 0.15 - 1e-9 ? 'warn' : 'ok';
  }
  const ZONE_WORD = { ok: 'Safe', warn: 'Warning', bad: 'Blackout' };
  const DIAL_ZONES = [
    { from: 49.5, to: 49.6, cls: 'bad', label: 'Blackout' },
    { from: 49.6, to: 49.85, cls: 'warn', label: 'Warning' },
    { from: 49.85, to: 50.15, cls: 'ok', label: 'Safe' },
    { from: 50.15, to: 50.4, cls: 'warn', label: 'Warning' },
    { from: 50.4, to: 50.5, cls: 'bad', label: 'Blackout' },
  ];
  const DIAL_TICKS = [{ v: 49.5, label: '49.5' }, { v: 49.75, label: '' }, { v: 50, label: '' }, { v: 50.25, label: '' }, { v: 50.5, label: '50.5' }];

  // composition of the supply pile (day or slot) as a flat list of kinds, cheapest first
  function supplyKinds(pub, mode, slot) {
    const M = mk(pub);
    const slots = mode === 'live' && slot >= 0 ? [slot] : [0, 1, 2, 3];
    const out = [];
    ['solar', 'wind', 'gas', 'import'].forEach((t) => {
      let n = 0;
      slots.forEach((s) => { const st = M.st(s); n += t === 'import' ? st.import : st[t].acc; });
      for (let i = 0; i < n; i++) out.push(t);
    });
    return out;
  }
  function pile(kinds, cls) {
    return `<div class="hb-pile ${cls || ''}">${kinds.map((k) => A.brick(k.kind || k, { size: 's', decorative: true, cls: ((k.cls || '') + ' pop' + (k.glow ? ' glow' : '')).trim() })).join('')}</div>`;
  }

  function scale(pub, G, mode, L) {
    const M = mk(pub);
    const live = mode === 'live';
    const slot = live ? L.slot : -1;
    const kinds = supplyKinds(pub, mode, slot);
    const demandN = live && slot >= 0 ? M.demand[slot] : sum(M.demand);
    const res = live ? L.res : 0;
    const hz = live ? L.hz : 50;
    const zone = zoneOf(hz);
    // the dial picks its caption zone with `value >= from`; nudge the needle off the exact boundaries so it always agrees with `zone`
    const dev = Math.abs(hz - 50);
    const dd = zone === 'bad' ? Math.max(dev, 0.4005) : zone === 'warn' ? clamp(dev, 0.1505, 0.3995) : Math.min(dev, 0.1495);
    const dialHz = 50 + (hz < 50 ? -dd : dd);
    const common = Math.min(kinds.length, demandN);
    const k = Math.max(1, Math.ceil(Math.max(common, 1) / 12));
    const nCommon = Math.ceil(common / k);
    const pick = (i) => kinds[Math.min(kinds.length - 1, Math.floor((i + 0.5) * k))];
    const sup = [], dem = [];
    for (let i = 0; i < nCommon; i++) { sup.push(pick(i)); dem.push({ kind: 'wind', cls: 'hb-dcube' }); }
    if (res > 0) for (let i = 0; i < Math.min(8, res); i++) sup.push({ kind: 'battery', glow: true, cls: 'hb-extra' });
    if (res < 0) for (let i = 0; i < Math.min(8, -res); i++) dem.push({ kind: 'wind', cls: 'hb-dcube hb-extra' });
    const supplyN = live ? Math.max(0, demandN + res) : kinds.length;
    const ang = clamp((-(hz - 50) / 0.4) * 14, -17, 17);
    const dial = A.dial({ min: 49.5, max: 50.5, value: dialHz, face: 'parch', size: 'l', label: live ? 'Live grid' : 'Whole day', valueText: hz.toFixed(2) + ' Hz', zones: DIAL_ZONES, ticks: DIAL_TICKS });
    const stateWord = live && zone === 'bad' ? 'Blackout zone' : ZONE_WORD[zone];
    const stateIcon = zone === 'ok' ? '🛡' : zone === 'warn' ? '⚠' : '🌑';
    const kNote = k > 1 ? `<div class="hb-knote" data-key="knote">1 cube = ${k} bricks</div>` : '';
    // imbalance start -> now (LIVE only)
    let imb = '';
    if (live) {
      const word = (r) => (r === 0 ? 'balanced' : r < 0 ? `${Math.abs(r)} short` : `${r} extra`);
      imb = `<div class="hb-imb ${zone === 'ok' && res === 0 ? 'is-ok' : zone === 'bad' ? 'is-bad' : 'is-warn'}" data-key="imb">
        <span class="hb-imb-v"><span>Start <b>${esc(word(L.startRes))}</b></span><i aria-hidden="true">➜</i><span>Now <b>${esc(word(res))}</b></span></span></div>`;
    } else {
      imb = `<div class="hb-imb is-ok" data-key="imb"><span class="hb-imb-v"><i aria-hidden="true">⚖</i><span>Matched for the whole day</span><i aria-hidden="true">✔</i></span></div>`;
    }
    const restore = live && B.restoreUntil > Date.now() ? `<div class="hb-restored" role="status" data-key="restored-${B.restoreSlot}-${B.restoreUntil}">✔ 50.00 Hz restored!</div>` : '';
    return `<div class="hb-scale${live ? ' is-live' : ''}" style="--ang:${ang.toFixed(2)}deg;--k:${G.k}" data-zone="${zone}">
      ${live ? eventBanner(pub, L) : ''}
      <div class="hb-dialwrap" data-key="dialwrap">
        <div class="hb-dialhead"><span class="hb-flank l"><b>±0.40 Hz</b><small>Blackout</small></span>
        <div class="hb-state is-${zone}"><i aria-hidden="true">${stateIcon}</i>${stateWord}</div>
        <span class="hb-flank r"><b>±0.40 Hz</b><small>Blackout</small></span></div>
        ${dial}
        ${restore}
      </div>
      <div class="hb-rig" data-key="rig">
        <div class="hb-post" aria-hidden="true"></div><div class="hb-basedish" aria-hidden="true"></div>
        <div class="hb-beam" aria-hidden="true"><span class="hb-beamrod"></span>
          <div class="hb-hang l"><svg class="hb-chain" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0L3 60M50 0L97 60"/></svg>
            <div class="hb-pan l" data-pan="supply">${pile(sup, 'l')}<span class="hb-dish"></span></div>
            <span class="hb-plate l"><small>Supply</small><b>${supplyN}</b></span></div>
          <div class="hb-hang r"><svg class="hb-chain" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0L3 60M50 0L97 60"/></svg>
            <div class="hb-pan r" data-pan="demand">${pile(dem, 'r')}<span class="hb-dish"></span></div>
            <span class="hb-plate r"><small>Demand</small><b>${demandN}</b></span></div>
        </div>
        <span class="hb-hub" aria-hidden="true"></span>
      </div>
      ${kNote}${imb}
    </div>`;
  }

  // weather-event card for the live slot: storm cloud with rain over the sun, wind gust, or "all as forecast"
  function eventBanner(pub, L) {
    const evs = (pub.events || []).filter((e) => e.revealed && e.slot === L.slot);
    if (!evs.length) {
      const calm = pub.level === 2 && L.slot === 1 && L.res === 0 ? 'Morning balanced! Check your resources and € rank before Afternoon.' : L.slot >= 0 ? COACH.live : 'Waiting for the first slot...';
      return `<div class="hb-event is-calm" data-key="ev-calm"><span aria-hidden="true">${L.slot >= 0 ? SLOT_ICON[L.slot] : '⏳'}</span><span>${esc(calm)}</span></div>`;
    }
    return evs.map((e) => {
      const f = num(e.factor, 1);
      const eff = f === 0 ? 'none left' : f < 1 ? `${Math.round((1 - f) * 100)}% less` : `${Math.round((f - 1) * 100)}% more`;
      const tech = e.tech === 'wind' ? 'Wind' : 'Sun';
      let art;
      if (e.tech === 'solar' && f < 1) {
        art = `<span class="hb-evart is-storm" aria-hidden="true"><span class="hb-sun">${A.icon('sun', { size: 44 })}</span>
          <svg class="hb-cloud" viewBox="0 0 120 60"><path d="M24 50A18 18 0 0 1 26 15A24 24 0 0 1 72 10A22 22 0 0 1 104 28A14 14 0 0 1 100 50Z"/></svg>
          <span class="hb-rain">${'<i></i>'.repeat(7)}</span></span>`;
      } else if (e.tech === 'wind') {
        art = `<span class="hb-evart is-wind" aria-hidden="true">${A.icon('turbine', { size: 46 })}<span class="hb-gust">${'<i></i>'.repeat(4)}</span></span>`;
      } else art = `<span class="hb-evart" aria-hidden="true">${A.icon('sun', { size: 46 })}</span>`;
      return `<div class="hb-event ${e.tech === 'solar' && f < 1 ? 'is-stormy' : f > 1 ? 'is-gusty' : 'is-lull'}" role="status" data-key="ev-${esc(e.id || e.label)}">${art}
        <span class="hb-evtxt"><b>${esc(e.icon)} ${esc(e.label)}</b><small>${tech}: ${eff}</small></span></div>`;
    }).join('');
  }

  // ───────────────────────── news & events tape ─────────────────────────
  function tapeItems(pub) {
    const derived = deriveNews(pub).map((n) => ({ icon: n.icon, html: esc(n.text), news: true }));
    const ticks = (pub.ticker || []).slice(0, 8).map((t) => ({ icon: t.icon, html: `<b>${esc(t.actor)}</b> ${esc(t.text)}`, sev: t.sev }));
    return derived.concat(ticks);
  }
  function tape(pub) {
    const items = tapeItems(pub);
    const one = items.map((it) => `<span class="hb-news${it.news ? ' is-derived' : ''}${it.sev ? ' sev-' + esc(it.sev) : ''}"><i aria-hidden="true">${esc(it.icon)}</i><span>${it.html}</span></span>`).join('<span class="hb-sep" aria-hidden="true">◆</span>');
    const chars = items.reduce((n, it) => n + it.html.replace(/<[^>]+>/g, '').length + 6, 0);
    const dur = clamp(Math.round(chars * 0.13), 28, 240);
    const latest = items[0] ? items[0].html.replace(/<[^>]+>/g, '') : '';
    return `<div class="hb-tape" data-key="tape" role="region" aria-label="News and events">
      <span class="hb-tape-label"><span>News &amp; Events</span></span>
      <div class="hb-tape-view"><div class="hb-tape-track" style="--dur:${dur}s"><div class="hb-tape-run">${one}</div><div class="hb-tape-run hb-tape-copy" aria-hidden="true"><span class="hb-sep">◆</span>${one}</div></div></div>
      <p class="gl-sr" aria-live="off">${esc(latest)}</p></div>`;
  }

  // ───────────────────────── stages ─────────────────────────
  // the one aria-live=polite summary of a stage: changes only on big state changes (never per broadcast)
  function summaryText(pub, mode, L) {
    const M = mk(pub);
    if (mode === 'plan') {
      const list = (pub.players || []).filter((p) => !p.pending);
      return `Planning the day. ${list.filter((p) => p.locked).length} of ${list.length} players are ready.`;
    }
    if (mode === 'clearing') {
      if (!(!B.anim || B.landed)) return 'The market is clearing.';
      return 'The market cleared. ' + [0, 1, 2, 3].map((s) => `${SLOTS[s]} ${eur(M.price[s])}${M.st(s).import ? ', imported bricks needed' : ''}`).join('. ') + '.';
    }
    const zone = zoneOf(L.hz);
    return `${L.slot >= 0 ? SLOTS[L.slot] + ': ' : ''}grid ${zone === 'ok' ? 'safe' : zone === 'warn' ? 'in warning' : 'in blackout zone'}, ${num(L.hz, 50).toFixed(2)} Hz.`;
  }
  function board(pub, H, mode) {
    if (!pub.market) return '<div class="hb-stage"><div class="card center">Waiting for the market...</div></div>';
    if (mode === 'clearing') armClearing(pub, H);
    if (B.fitSeq !== H.phaseSeq) { B.fitSeq = H.phaseSeq; Object.keys(B.fit).forEach((m) => { B.fit[m] = { adj: 0, k: 1 }; }); B.fitTry = 0; }
    const L = mode === 'live' ? liveModel(pub) : null;
    const G = geometry(pub, mode);
    B.geo = G;
    const style = `--u:${G.u.toFixed(4)}px;--ch:${G.ch}px;--hb-bs:${G.bs}px`;
    return `<div class="hb-stage hb-m-${mode}${B.anim && mode === 'clearing' ? ' is-anim' : ''}" style="${style}">
      <div class="hb-table gl-wood shelf">
        <div class="hb-board gl-panel navy">
          ${weather(pub, mode)}
          <div class="hb-main" data-key="main">
            <div class="hb-left">${towers(pub, G, mode)}${mode === 'live' || !G.hasStrip ? '' : strip(pub, G, mode)}</div>
            <div class="hb-right">${scale(pub, G, mode, L)}</div>
          </div>
          ${mode === 'plan' ? readyStrip(pub, G) : ''}
          ${pub.paused ? '<div class="hb-paused" data-key="paused" role="status"><span aria-hidden="true">⏸</span> Game paused</div>' : ''}
        </div>
        ${tape(pub)}
        <p class="gl-sr" data-key="summary" aria-live="polite">${esc(summaryText(pub, mode, L))}</p>
      </div>
    </div>`;
  }
  const plan = (pub, H) => board(pub, H, 'plan');
  const clearing = (pub, H) => board(pub, H, 'clearing');
  const live = (pub, H) => board(pub, H, 'live');

  // ───────────────────────── side panel: Game master card, controls, roster, cause and effect ─────────────────────────
  function side(pub, H) {
    const sc = pub.phase === 'LOBBY' ? GL.SCRIPT.LOBBY : pub.phase === 'FINAL' ? GL.SCRIPT.FINAL : (GL.SCRIPT[pub.level] || {})[pub.phase];
    const nextLabel = { LOBBY: pub.replayLevel ? `▶ START LEVEL ${pub.replayLevel}` : '▶ START GAME', BRIEF: '▶ Start level', PLAN: '⏭ Close planning & clear market', CLEARING: 'Continue ▶', INTRADAY: '⏭ Close the Fix-It Bazaar', GOPACS: '⏭ Settle the grid', LIVE: '⏭ Skip this slot', RESULTS: pub.level >= 4 ? 'Final podium ▶' : `▶ Level ${pub.level + 1}`, FINAL: '↺ Back to lobby' }[pub.phase];
    const card = sc ? `<section class="hb-gm" aria-label="Game master card">
        <header><span class="hb-gm-tag">Game master card</span><h3>${esc(sc.title)}</h3></header>
        <div class="hb-gm-say">${(sc.say || []).map((t) => `<p>${esc(t)}</p>`).join('')}</div>
        ${sc.ask ? `<p class="hb-gm-ask"><span aria-hidden="true">❓</span> ${esc(sc.ask)}</p>` : ''}
        ${sc.tip ? `<p class="hb-gm-tip"><span aria-hidden="true">💡</span> ${esc(sc.tip)}</p>` : ''}</section>` : '';
    const running = pub.phase !== 'LOBBY' && pub.phase !== 'FINAL';
    const escalate = pub.level === 2 && pub.phase === 'RESULTS' && [1, 2].includes(pub.settings.l2Round) ? `<button class="btn primary big hb-btn" data-act="l2escalate">▶ Escalate to Round ${pub.settings.l2Round + 1}</button>` : '';
    const ctl = `<section class="hb-ctl" aria-label="Host controls">
      ${escalate}
      <button class="btn primary big hb-btn hb-go" data-act="${pub.phase === 'FINAL' ? 'reset' : 'next'}">${nextLabel}</button>
      ${running ? `<div class="hb-ctl-3">
        <button class="btn small hb-btn" data-act="pause" data-v="${pub.paused ? 0 : 1}">${pub.paused ? '▶ Resume' : '⏸ Pause'}</button>
        <button class="btn small hb-btn" data-act="time" data-sec="30">+30 s</button>
        <button class="btn small hb-btn" data-act="time" data-sec="-10">−10 s</button>
      </div>
      <details class="hb-more">
        <summary><span>⚙️ More controls</span><i>▾</i></summary>
        <div class="hb-more-body">
          <div class="hb-ctl-3">
            <button class="btn small hb-btn" data-act="note">📣 Announce</button>
            <button class="btn small hb-btn" data-act="restart">↺ Replay</button>
            <button class="btn small hb-btn" data-act="replayRoles">🎭 Roles</button>
          </div>
          <div class="hb-levels" role="group" aria-label="Jump to level">${[1, 2, 3, 4].map((l) => `<button class="btn small hb-btn ${pub.level === l ? 'primary is-on' : ''}" data-act="level" data-level="${l}" ${pub.level === l ? 'aria-current="true"' : ''}>L${l}</button>`).join('')}</div>
          <label class="hb-auto"><input type="checkbox" data-act="auto" ${pub.settings.auto ? ' checked' : ''}> <span>Auto-advance</span></label>
        </div>
      </details>` : ''}
    </section>`;
    const pls = pub.players || [];
    const roster = pub.phase === 'LOBBY' ? '' : `<section class="hb-roster" aria-label="Players">
      <h3>Players <b>${pls.length}</b></h3>
      <div class="hb-roster-list">${pls.map((p) => `<div class="hb-rp${p.connected ? '' : ' is-off'}${p.pending ? ' is-pending' : ''}" data-key="rp-${esc(p.id)}" data-pid="${esc(p.id)}">
        <span class="dot ${p.connected ? 'on' : ''}" role="img" aria-label="${p.connected ? 'connected' : 'offline'}"></span>${A.meeple(roleColor(p.role), { size: 's' })}
        <span class="hb-rp-n">${esc(p.name)}${p.pending ? ' <small>(next level)</small>' : ''}</span>
        <span class="hb-rp-l" aria-label="${p.locked ? 'locked in' : ''}">${p.locked ? '🔒' : ''}</span><b class="hb-rp-s" aria-label="${p.stars} stars">⭐${p.stars}</b></div>`).join('')}</div></section>`;
    const cause = `<section class="hb-cause" aria-label="Cause and effect"><h3><span aria-hidden="true">📜</span> Cause &amp; effect</h3>
      <div class="hb-cause-list">${(pub.ticker || []).map((t) => `<div class="hb-ce sev-${esc(t.sev)}" data-key="ce-${t.id != null ? t.id : esc(t.t + t.text)}"><time>${esc(t.t)}</time> <span aria-hidden="true">${esc(t.icon)}</span> <b>${esc(t.actor)}</b> ${esc(t.text)}</div>`).join('') || '<span class="mute">Nothing yet</span>'}</div></section>`;
    return `<div class="hb-side">${card}${ctl}${GL.dispatchBanner(pub)}${pub.level === 2 ? GL.marketBoard(pub) : ''}${roster}${cause}</div>`;
  }

  // ───────────────────────── top bar ─────────────────────────
  // the phase track gets its own row when it cannot sit next to the plates (the stage height depends on it)
  // facilitator shortcuts (player join page, split-view demo): shown while setting up (lobby), never when embedded in /demo (?embed=1)
  const showNav = (pub) => !GL.embed && pub.phase === 'LOBBY';
  const topWraps = (pub) => window.innerWidth - 40 < 1260 + ((pub.phases || []).length || 4) * 138 + (showNav(pub) ? 250 : 0);
  function top(pub, H) {
    const secs = GL.secsLeft(pub);
    const idx = (pub.phases || []).indexOf(pub.phase);
    const muted = GL.sfx && GL.sfx.muted;
    const lvls = [1, 2, 3, 4].map((l) => `<span class="${pub.level === l ? 'on' : pub.level > l || pub.phase === 'FINAL' ? 'done' : ''}"${pub.level === l ? ' aria-current="step"' : ''}>L${l}</span>`).join('');
    const steps = (pub.phases || []).map((p, i) => `<span class="${p === pub.phase ? 'on' : i < idx ? 'past' : ''}">${esc(GL.PHASE[p])}</span>`).join('');
    const url = H.code ? esc(H.joinUrl().replace(/^https?:\/\//, '')) : '';
    const wrap = topWraps(pub);
    return `<div class="hb-top${wrap ? ' hb-top-wrap' : ''}">
      <div class="hb-logo"><span class="hb-logo-ic" aria-hidden="true">${A.icon('bolt', { size: 30 })}</span><span class="hb-logo-t">GridLock Live</span></div>
      ${H.code ? `<div class="hb-room pill" aria-label="Room code ${esc(H.code)}"><span class="hb-room-l">Room</span><b class="hb-room-c">${esc(H.code)}</b></div><div class="hb-url pill mute" id="topurl">${url}</div>` : ''}
      <div class="lv" role="group" aria-label="Level">${lvls}</div>
      <div class="steps" role="group" aria-label="Phases of the day" style="--n:${(pub.phases || []).length || 4}">${steps}</div>
      ${showNav(pub) ? `<nav class="hb-nav" aria-label="Facilitator shortcuts"><a class="hb-nav-a" href="/join">📱 Player join</a><a class="hb-nav-a" href="/demo">🧪 Split preview</a></nav>` : ''}
      ${pub.phase === 'LOBBY' || pub.phase === 'BRIEF' ? `<button type="button" class="btn small hb-btn hb-demo-btn" data-act="sim:open">🎭 Demo Roles</button>` : ''}
      <button type="button" class="hb-snd" data-act="board:sound" aria-pressed="${!muted}" aria-label="${muted ? 'Sound is off, turn on' : 'Sound is on, turn off'}">${muted ? '🔇' : '🔊'}</button>
      <div class="hb-watch"><span class="hb-watch-crown" aria-hidden="true"></span><div class="hb-watch-face"><span class="timer${secs != null && secs <= 5 && !pub.paused ? ' low' : ''}" id="tmr">${pub.paused ? '⏸ ' : ''}${secs != null ? GL.clock(secs) : ''}</span></div></div>
    </div>`;
  }

  // ───────────────────────── registrations ─────────────────────────
  GL.host.stages.PLAN = plan;
  GL.host.stages.CLEARING = clearing;
  GL.host.stages.LIVE = live;
  GL.host.top = top;
  GL.host.side = side;
  GL.host.actions['board:replay'] = { click() { replay(); } };
  GL.host.actions['board:sound'] = { click() { GL.sfx.toggle(); } };
  window.addEventListener('gl:sfx', rerender);

  // ───────────────────────── legacy buckets, kept verbatim (js/host/reveal.js still calls GL.host.buckets) ─────────────────────────
  function buckets(pub, focusPeak) {
    const m = pub.market;
    const total = (st) => st.solar.off + st.wind.off + st.gas.off;
    const yMax = Math.max(6, ...m.stacks.map((st, s) => Math.max(m.demand[s], total(st) + st.import))) * 1.1;
    const pct = (n) => (n / yMax) * 100;
    const peak = Math.max(...m.price);
    const cols = [0, 1, 2, 3].map((s) => {
      const st = m.stacks[s];
      const ghost = (t) => st[t].off - st[t].acc;
      return `<div class="bucket ${focusPeak && m.price[s] === peak ? 'focus' : ''}">
        <div class="hd">${SLOT_ICON[s]} ${SLOTS[s]}</div>
        <div class="price ${GL.priceClass(m.price[s])}">${GL.priceArrow(m.price[s])} €${m.price[s]}</div>
        <div class="glass" role="img" aria-label="${SLOTS[s]} supply stack">
          <div class="b solar" style="height:${pct(st.solar.acc)}%"></div><div class="b wind" style="height:${pct(st.wind.acc)}%"></div>
          <div class="b gas" style="height:${pct(st.gas.acc)}%"></div><div class="b import" style="height:${pct(st.import)}%"></div>
          ${['solar', 'wind', 'gas'].map((t) => `<div class="b ghost" style="height:${pct(ghost(t))}%;${ghost(t) ? '' : 'border:0'}"></div>`).join('')}
          <div class="demand" style="bottom:${pct(m.demand[s])}%"><span>Demand ${m.demand[s]}</span></div>
        </div>
        <div class="need ${m.gasNeed[s] > 0 ? 'warnc' : 'ok'}">${m.stacks[s].import > 0 ? `🚢 ${m.stacks[s].import} imported!` : m.gasNeed[s] > 0 ? `⚠ needs +${m.gasNeed[s]} gas` : '✔ covered'}</div>
        ${focusPeak && m.price[s] === peak ? '<div class="pill">👑 Peak price</div>' : ''}
      </div>`;
    }).join('');
    return `<div class="buckets">${cols}</div>
      <div class="legend"><span><i style="background:var(--green)"></i>Solar €0</span><span><i style="background:var(--teal)"></i>Wind €10</span><span><i style="background:var(--orange)"></i>Gas €90</span><span><i style="background:var(--red)"></i>Import €100</span><span><i style="border:2px dashed var(--mute);background:none"></i>Offered, not needed</span><span>┄ Demand line</span></div>`;
  }
  GL.host.buckets = buckets;

  // ───────────────────────── one-shot effects: ticker events (badges, blackout flash, restore, tape whoosh) ─────────────────────────
  let flyLayer = null;
  function layer() {
    if (flyLayer && flyLayer.isConnected) return flyLayer;
    flyLayer = document.createElement('div');
    flyLayer.className = 'hb-fly';
    flyLayer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(flyLayer);
    return flyLayer;
  }
  function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * 0.35, w: r.width, h: r.height };
  }
  // a name badge (meeple + name + "+1 bolt") flies from the player's roster row to the pan it helps
  function flyBadge(e, pub) {
    const stage = document.getElementById('stage');
    const up = e.kind === 'assist-up' || (e.kind === 'reserve' && (e.direction ? e.direction === 'up' : num(pub.live && pub.live.startRes) < 0));
    const d = up ? 1 : -1;
    const role = roleOf(pub, e.actor);
    const panEl = stage && stage.querySelector(up ? '.hb-pan.l' : '.hb-pan.r');
    const finalise = () => { /* lag already removed */ };
    if (!panEl || reduced()) {
      if (panEl && e.kind !== 'reserve') GL.fx.coin(panEl, `+€${num(e.amount)}`, true);
      return;
    }
    const delay = B.lag.length * 170;
    const entry = { d, until: Date.now() + delay + FLIGHT + 250 };
    if (!(pub.level === 2 && pub.settings && pub.settings.l2Overshoot)) B.lag.push(entry);
    rerender(); // show the state from BEFORE this helper landed; the landing re-renders again
    const p = pub.players && pub.players.find((x) => x.name === e.actor);
    const row = p && document.querySelector(`#side [data-pid="${(window.CSS && CSS.escape) ? CSS.escape(p.id) : p.id}"]`);
    const from = row ? centerOf(row) : { x: window.innerWidth - 260, y: window.innerHeight * 0.55 + (Math.random() - 0.5) * 120 };
    const to = centerOf(panEl);
    const el = document.createElement('div');
    el.className = 'hb-badge' + (up ? '' : ' is-down');
    el.innerHTML = `${A.meeple(roleColor(role), { size: 's', shadow: true })}<b>${esc(e.actor)}</b><span>+1⚡</span>`;
    layer().appendChild(el);
    el.style.opacity = '0';
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      el.remove();
      B.lag = B.lag.filter((x) => x !== entry);
      rerender();
      const pn = document.querySelector(up ? '#stage .hb-pan.l' : '#stage .hb-pan.r');
      if (pn) {
        try { pn.animate([{ translate: '0 0' }, { translate: '0 10px' }, { translate: '0 -3px' }, { translate: '0 0' }], { duration: 420, easing: 'ease-out' }); } catch (err) { /* cosmetic */ }
        GL.fx.burst(pn, 'good');
        if (e.kind !== 'reserve') GL.fx.coin(pn, `+€${num(e.amount)}`, true);
      }
      GL.sfx.play(e.kind === 'reserve' ? 'bell' : 'coin');
      const dial = document.querySelector('#stage .gl-dial');
      if (dial) GL.fx.shake(dial, { kind: 'clack' });
    };
    const w = 250;
    const go = () => {
      const dx = to.x - from.x, dy = to.y - from.y;
      const tf = (x, y, s, r) => `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`;
      let anim;
      try {
        anim = el.animate([
          { transform: tf(from.x, from.y, 0.5, -8), opacity: 0 },
          { transform: tf(from.x, from.y - 18, 1.05, -4), opacity: 1, offset: 0.14 },
          { transform: tf(from.x + dx * 0.55, from.y + dy * 0.5 - 70, 1, 3), opacity: 1, offset: 0.6 },
          { transform: tf(to.x, to.y, 0.72, 0), opacity: 1, offset: 0.92 },
          { transform: tf(to.x, to.y, 0.55, 0), opacity: 0 },
        ], { duration: FLIGHT, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'forwards' });
        anim.onfinish = land;
      } catch (err) { land(); }
      setTimeout(land, FLIGHT + 120);
    };
    void w;
    void finalise;
    if (delay) setTimeout(go, delay); else go();
  }

  function blackoutFlash(e) {
    const old = document.getElementById('hb-blackout');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'hb-blackout';
    el.className = 'hb-blackout';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<div class="hb-bo-card"><span class="hb-bo-ic" aria-hidden="true">🌑</span><b>BLACKOUT</b><span class="hb-bo-fine">-€${num(e.amount, 100)} for everyone</span><small>${e.slot != null ? esc(SLOTS[e.slot]) + ' - ' : ''}the grid went too far from 50 Hz</small></div>`;
    document.body.appendChild(el);
    GL.sfx.play('alarm');
    GL.fx.haptic && GL.fx.haptic('alarm');
    if (!reduced() && el.animate) {
      try { el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.55, offset: 0.2 }, { opacity: 1, offset: 0.32 }, { opacity: 0.6, offset: 0.46 }, { opacity: 1, offset: 0.6 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], { duration: 3600, easing: 'linear' }); } catch (err) { /* cosmetic */ }
    }
    const kill = () => { el.remove(); };
    el.addEventListener('click', kill);
    setTimeout(kill, reduced() ? 3200 : 3600);
  }

  function onTicker(e) {
    const pub = curPub();
    if (!pub) return;
    const showing = pub.phase === 'PLAN' || pub.phase === 'CLEARING' || pub.phase === 'LIVE';
    // the last slot's blackout arrives together with the switch to the results screen: still flash it
    if (e.kind === 'blackout' && (pub.phase === 'LIVE' || pub.phase === 'RESULTS')) {
      const key = pub.level + ':' + e.id;
      if (B.seenBlackout[key]) return;
      B.seenBlackout[key] = 1;
      const wait = B.lag.reduce((m, x) => Math.max(m, x.until - Date.now()), 0);
      setTimeout(() => blackoutFlash(e), wait);
      return;
    }
    if (!showing) return;
    const inLive = pub.phase === 'LIVE';
    if (inLive && (e.kind === 'assist-up' || e.kind === 'assist-down' || e.kind === 'reserve')) {
      flyBadge(e, pub);
      return;
    }
    if (inLive && e.kind === 'restore') {
      const wait = B.lag.reduce((m, x) => Math.max(m, x.until - Date.now()), 0);
      setTimeout(() => {
        const p = curPub();
        if (!p || p.phase !== 'LIVE') return;
        B.restoreUntil = Date.now() + 3600;
        B.restoreSlot = num(e.slot, -1);
        rerender();
        GL.sfx.play('ding');
        const d = document.querySelector('#stage .gl-dial');
        if (d) GL.fx.burst(d, 'good');
        setTimeout(rerender, 3700);
      }, wait + 60);
      return;
    }
    if (inLive && e.kind === 'weather') { GL.sfx.play('alarm', { vol: 0.6 }); return; }
    const t = Date.now();
    if (t - B.lastWhoosh > 700) { B.lastWhoosh = t; GL.sfx.play('whoosh', { vol: 0.5 }); }
  }
  GL.host.events.on('ticker', onTicker);

  // after each patch: start the clearing sounds once, then make sure the stage fits without scrolling
  GL.onHostRender((stageEl, pub, H) => {
    if (B.fresh && pub.phase === 'CLEARING') {
      B.fresh = false;
      scheduleClearing();
    }
    const narrow = window.innerWidth <= NARROW;
    const topEl = document.getElementById('top');
    if (topEl && topEl.offsetHeight > 30 && !narrow) B.topH[topEl.querySelector('.hb-top-wrap') ? 'two' : 'one'] = topEl.offsetHeight;
    const root = stageEl && stageEl.querySelector('.hb-stage');
    if (narrow || !root) return;
    const mode = pub.phase === 'LIVE' ? 'live' : pub.phase === 'CLEARING' ? 'clearing' : 'plan';
    const F = B.fit[mode];
    const sc = root.querySelector('.hb-scale'), left = root.querySelector('.hb-left');
    let changed = false;
    if (B.fitTry < 5) {
      const scLast = sc && [...sc.children].filter((c) => !c.classList.contains('gl-sr')).pop();
      if (sc && sc.scrollHeight > sc.clientHeight + 1) { F.k = clamp((F.k * sc.clientHeight) / sc.scrollHeight - 0.01, 0.45, 1.3); changed = true; }
      else if (sc && scLast) {
        const slackS = sc.getBoundingClientRect().bottom - scLast.getBoundingClientRect().bottom;
        if (slackS > 26 && F.k < 1.3) { const used = sc.clientHeight - slackS; F.k = clamp(F.k * Math.min(1.25, sc.clientHeight / Math.max(used, 1)) - 0.01, 0.45, 1.3); changed = true; }
      }
      if (left && left.scrollHeight > left.clientHeight + 1) { F.adj += left.scrollHeight - left.clientHeight + 2; changed = true; }
      if (!changed && stageEl.scrollHeight > stageEl.clientHeight + 2) { F.adj += stageEl.scrollHeight - stageEl.clientHeight + 2; changed = true; }
      // slack at the bottom of the left column: give it to the cylinders
      if (!changed && left && left.lastElementChild) {
        const lastEl = left.lastElementChild;
        const bottomOf = lastEl.classList.contains('hb-towers') && lastEl.querySelector('.hb-col') ? lastEl.querySelector('.hb-col') : lastEl;
        const slack = left.getBoundingClientRect().bottom - bottomOf.getBoundingClientRect().bottom;
        if (slack > 14) { F.adj = clamp(F.adj - slack + 6, -260, 500); changed = true; }
      }
    }
    if (changed) { B.fitTry++; rerender(); } else B.fitTry = 0;
  });
  let rz = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { Object.keys(B.fit).forEach((m) => { B.fit[m] = { adj: 0, k: 1 }; }); B.fitTry = 0; rerender(); }, 160);
  });
})();
