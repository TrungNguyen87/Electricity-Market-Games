// Interactive role-specific tutorial overlay (GL.tutorial).
// Explains each role's primary UI mechanics, interactive mini-sandbox, multi-level markets, and win/star rules.
// Contract check: follows test/jargon.test.js (zero market jargon during play).
(function () {
  'use strict';
  const GL = (window.GL = window.GL || {});
  const esc = GL.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const A = () => GL.art;

  const ROLE_KEYS = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const STEP_LABELS = ['Goal', 'Try it', 'Tools', 'Win'];

  const ROLE_META = {
    HOUSEHOLD: {
      name: 'Smart Household',
      color: 'blue',
      goalTitle: 'Keep your electricity bill as low as possible',
      goalSub: 'Shift heavy loads to sunny hours, use your battery, and help the grid for bonus euros.',
      stars: [
        { s: 1, label: 'Save 10% or more', sub: 'Better than running car + laundry in the evening.' },
        { s: 2, label: 'Save 30% or more', sub: 'Split your car charges and laundry into cheap hours.' },
        { s: 3, label: 'Save 60% or more', sub: 'Catch free solar sun + use your home battery wisely.' },
      ],
      tools: [
        { ic: '🌤️', title: 'Sky time-slot tabs', desc: 'Tap Night, Morning, Afternoon, or Evening. Green ▼ prices mean cheap sun or wind.' },
        { ic: '🚗', title: 'Home appliances', desc: 'Tap your Electric Car (2 slots) or Laundry inside the house to move them to cheaper hours.' },
        { ic: '🔌', title: 'Meterkast & Home Battery', desc: 'Each slot holds at most 3 bricks (3/3). Charging your battery on top of a full slot trips the fuse!' },
        { ic: '🤖', title: 'HEMS Auto-Pilot (optional)', desc: 'Pick Price Saver, Sun Keeper, or Bazaar Trader presets — or adjust everything manually.' },
      ],
      levels: [
        { lv: 1, name: 'Level 1 · Plan the day', body: 'Move EV charges and laundry away from expensive gas hours. Watch prices update live as players move!' },
        { lv: 2, name: 'Level 2 · Live grid wobble', body: 'Real weather can differ from forecast. Tap Inject +1 (grid short) or Soak up −1 (grid long) to earn rapid pay.' },
        { lv: 3, name: 'Level 3 · Fix-It Bazaar (Intraday)', body: 'Producers with cracked bricks need help! Offer battery bricks for €30–€110 to earn extra profit.' },
        { lv: 4, name: 'Level 4 · East–West cable', body: 'Check your East/West badge. Help the Grid Guardian relieve overloaded cables to claim the GOPACS bounty.' },
      ],
    },
    PRODUCER: {
      name: 'Power Producer',
      color: 'orange',
      goalTitle: 'Cover demand reliably and maximize net profit',
      goalSub: 'Renewables offer automatically. Commit just enough gas without idle waste or shortage fees.',
      stars: [
        { s: 1, label: '0 forced imports', sub: 'Cover every time slot so the market never needs €100 imports.' },
        { s: 2, label: 'Max 2 idle gas bricks', sub: 'Each committed but unused gas brick costs a €20 standby fee.' },
        { s: 3, label: 'Profitable & accurate', sub: 'Earn > €0 profit in Level 1, or keep missing-brick fees ≤ 5% in Levels 2–4.' },
      ],
      tools: [
        { ic: '☀️', title: 'Free renewables', desc: 'Your Solar (€0) and Wind (€10) always enter automatically — watch weather radar for storms.' },
        { ic: '🎛️', title: 'Brass Gas Lever & Auto-fit', desc: 'Add gas to meet remaining demand. Fuel costs apply when used. Keep 1–2 spare bricks in Levels 2+ if you want backup power.' },
        { ic: '🧰', title: 'Substation Meter', desc: 'Compares your promised bricks vs actual output. Red cracked bricks mean you are short!' },
        { ic: '⚖️', title: 'Standby vs Shortage Fee', desc: 'Unused gas costs €20 standby. Missing a promised brick live costs market price + €100!' },
      ],
      levels: [
        { lv: 1, name: 'Level 1 · Cover the curve', body: 'Check demand in each slot. Pull Gas to fill red shortage bars cleanly without over-committing.' },
        { lv: 2, name: 'Level 2 · Weather surprises', body: 'When clouds or wind lulls hit, pull Ramp up gas +1 to rescue a short grid. You earn price + €100, less the fuel cost shown on your plant.' },
        { lv: 3, name: 'Level 3 · Fix-It Bazaar (Intraday)', body: 'Spot red cracked deficits early! Buy the cheapest brick below fee (and under €110 FlexCo) or sell your spare bricks.' },
        { lv: 4, name: 'Level 4 · East–West cable', body: 'If your region exports too much, relieve the cable via GOPACS bounty or exporting plants get cut off.' },
      ],
    },
    GUARDIAN: {
      name: 'Grid Guardian',
      color: 'green',
      goalTitle: 'Keep the national grid steady at 50.00 Hz on budget',
      goalSub: 'Predict peak prices, pre-book cheaper vault crates, set smart bounties, and prevent blackouts.',
      stars: [
        { s: 1, label: 'Zero blackouts', sub: 'Never let frequency reach ±0.40 Hz (blackout fines everyone −€100!).' },
        { s: 2, label: 'Stay inside ±0.15 Hz', sub: 'Keep every time slot inside the green/amber safe warning zone.' },
        { s: 3, label: '0 cable trips & ≤ €450 spend', sub: 'In Level 1, predict the highest-price slot correctly for an instant 3 stars!' },
      ],
      tools: [
        { ic: '🔮', title: 'Peak Price Forecast (Level 1)', desc: 'Pick the time slot you think will finish with the highest clearing price.' },
        { ic: '📦', title: 'Reserve Vault (€100 vs €150)', desc: 'Pre-book backup crates during Fix-It Bazaar (Intraday) for €100 instead of €150 live.' },
        { ic: '🎚️', title: 'Cable Bounty Slider (Level 4)', desc: '€50+ brings half helper bots; €80+ clears all remaining overload so no cables trip!' },
        { ic: '⚖️', title: '50 Hz Seesaw & Dispatch Lever', desc: 'Wait a beat if fast Households/Producers are helping, then fire Reserve before hitting Red ±0.40 Hz.' },
      ],
      levels: [
        { lv: 1, name: 'Level 1 · Spot the peak', body: 'Check where demand spikes against low sun/wind and lock in your peak price slot prediction.' },
        { lv: 2, name: 'Level 2 · Guard 50.00 Hz', body: 'Watch the brass seesaw live. Hit Activate Reserve whenever players do not fix a blackout drop in time.' },
        { lv: 3, name: 'Level 3 · Pre-book Vault', body: 'Weather radar warns of gaps ahead. Pre-book up to 2 reserve crates per affected slot for €100 each.' },
        { lv: 4, name: 'Level 4 · GOPACS bounty', body: 'Set the GOPACS bounty high enough (usually €60–€80) to balance East–West cables without overspending €450.' },
      ],
    },
  };

  function roleKey(ctx) {
    const r = ctx && ctx.me && ctx.me.role;
    return ROLE_KEYS.includes(r) ? r : 'HOUSEHOLD';
  }

  function defaultState(u) {
    if (!u.hh) u.hh = { ev1: 'eve', wash: 'eve', bat: 'idle', shedFlash: false };
    if (!u.pr) u.pr = { gas: 1, storm: false, repaired: false };
    if (!u.gd) u.gd = { res: -2, spent: 0, startRes: -2 };
    if (u.step == null) u.step = 0;
    if (u.lv == null) u.lv = 1;
    if (!u.visited) u.visited = { 0: true };
    if (!u.autoSeen) u.autoSeen = {};
    return u;
  }

  function playSfx(name) {
    try { GL.sfx && GL.sfx.play(name); } catch (e) { /* cosmetic */ }
  }

  function haptic(kind) {
    try { GL.fx && GL.fx.haptic && GL.fx.haptic(kind); } catch (e) { /* cosmetic */ }
  }

  function markSeen(ctx, r) {
    try {
      ctx.store && ctx.store.set('gl.tut.seen.' + r, '1');
    } catch (e) { /* ignore */ }
  }

  // Called inside player.js build(ctx) before rendering #root
  function sync(ctx) {
    const u = defaultState(ctx.ui);
    if (!ctx.pub || !ctx.me || ctx.me.pending) return;
    const r = roleKey(ctx);
    const ph = ctx.pub.phase;
    // Automatically show once per role for new players when entering BRIEF or PLAN
    if (!u.open && !u.autoSeen[r] && (ph === 'BRIEF' || ph === 'PLAN')) {
      let alreadySeen = false;
      try { alreadySeen = !!(ctx.store && ctx.store.get('gl.tut.seen.' + r)); } catch (e) { /* ignore */ }
      u.autoSeen[r] = true;
      if (!alreadySeen) {
        u.open = true;
        u.role = r;
        u.step = 0;
        u.lv = Math.max(1, Math.min(4, ctx.pub.level || 1));
        u.visited = { 0: true };
        markSeen(ctx, r);
      }
    }
  }

  // ───────────────────────────── Interactive Sandboxes (Step 2) ─────────────────────────────
  function evalHousehold(hh) {
    // Fixed baseline for Night (1 home + 1 EV2 @ €10 = €20) + Morning (1 home @ €10 = €10) = €30
    // Old habit: EV1 + Laundry in Evening (€90) -> Aft: 1*€0, Eve: 3*€90 = €270 => Total €300
    const aftBase = 1 + (hh.ev1 === 'aft' ? 1 : 0) + (hh.wash === 'aft' ? 1 : 0);
    const eveBase = 1 + (hh.ev1 === 'eve' ? 1 : 0) + (hh.wash === 'eve' ? 1 : 0);
    const batAft = hh.bat === 'chg' ? 1 : 0;
    const batEve = hh.bat === 'use' ? -1 : 0;
    const aftShed = batAft > 0 && aftBase >= 3;
    const aftEffBat = aftShed ? 0 : batAft;
    const aftGrid = aftBase + aftEffBat;
    const aftAttempt = aftBase + batAft;
    const eveGrid = Math.max(0, eveBase + batEve);
    const bill = 30 + aftGrid * 0 + eveGrid * 90;
    const naive = 300;
    const saved = Math.round(((naive - bill) / naive) * 100);
    const stars = saved >= 60 ? 3 : saved >= 30 ? 2 : saved >= 10 ? 1 : 0;
    return { aftBase, eveBase, aftGrid, aftAttempt, eveGrid, aftShed, bill, naive, saved, stars };
  }

  function renderHouseholdSandbox(u) {
    const ev = evalHousehold(u.hh);
    const goalOk = ev.stars === 3 && !ev.aftShed;
    const brickStack = (n, kind) => (n > 0 ? A().bricks(kind, n, { size: 'xs', decorative: true }) : '');
    const slotCard = (which, title, priceTxt, isSun, baseN, gridN, attemptN, shed) => {
      const tokens = [];
      tokens.push('<span class="tut-tok-base" aria-label="Base home load">🏠 Home</span>');
      if (u.hh.ev1 === which) tokens.push('<button type="button" class="tut-tok" data-act="tut:hh-move" data-item="ev1">🚗 EV <span>→</span></button>');
      if (u.hh.wash === which) tokens.push('<button type="button" class="tut-tok" data-act="tut:hh-move" data-item="wash">🧺 Wash <span>→</span></button>');
      const bricksHtml = which === 'aft'
        ? brickStack(Math.min(gridN, 3), 'solar') + (shed ? A().brick('cracked', { size: 'xs', decorative: true }) : '')
        : brickStack(gridN, 'gas');
      return `<div class="tut-hh-slot${shed ? ' is-trip' : ''}">
        <div class="tut-hh-top"><span>${title}</span><span class="tut-hh-price ${isSun ? 'is-sun' : 'is-gas'}">${priceTxt}</span></div>
        <div class="tut-hh-tokens">${tokens.join('')}</div>
        <div>${bricksHtml || '<span style="font-size:.8rem;opacity:.7">0 bricks from grid</span>'}</div>
        <div class="tut-hh-fuse${shed ? ' is-trip' : ''}">
          <span>Meterkast: ${shed ? attemptN + '/3 ⚡ CLACK!' : gridN + '/3 bricks'}</span>
        </div>
      </div>`;
    };
    return `<div class="tut-box">
      <div class="tut-box-h"><b>Practice: Smart Scheduler</b><button type="button" class="tut-reset" data-act="tut:hh-reset">Reset</button></div>
      <div class="tut-goal-banner${goalOk ? ' is-done' : ''}">
        <span>${goalOk ? '✓' : '🎯'}</span>
        <span>${goalOk ? 'Awesome! 3 stars unlocked with a safe Meterkast.' : 'Tap 🚗 EV or 🧺 Wash to move them to Sunny Afternoon (watch the 3/3 fuse limit!).'}</span>
      </div>
      <div class="tut-hh-grid">
        ${slotCard('aft', '☀️ Afternoon', '€0 sun', true, ev.aftBase, ev.aftGrid, ev.aftAttempt, ev.aftShed)}
        ${slotCard('eve', '🌆 Evening', '€90 gas', false, ev.eveBase, ev.eveGrid, ev.eveGrid, false)}
      </div>
      <div class="tut-hh-batrow" role="group" aria-label="Home battery practice">
        <button type="button" class="tut-batbtn${u.hh.bat === 'chg' ? ' is-on' : ''}" data-act="tut:hh-bat" data-mode="chg">🔋 Charge<br>in Afternoon</button>
        <button type="button" class="tut-batbtn${u.hh.bat === 'idle' ? ' is-on' : ''}" data-act="tut:hh-bat" data-mode="idle">🔋 Leave<br>Idle</button>
        <button type="button" class="tut-batbtn${u.hh.bat === 'use' ? ' is-on' : ''}" data-act="tut:hh-bat" data-mode="use">🔋 Discharge<br>in Evening</button>
      </div>
      ${ev.aftShed ? '<p class="tut-lead" style="color:var(--cm-bad);font-size:.86rem;margin:0">⚡ <b>Fuse tripped (4/3)!</b> Your Afternoon battery charge was cancelled because the slot already had 3 bricks.</p>' : ''}
      <div class="tut-kpis">
        <span>Bill: <b>€${ev.bill}</b> (old habit €${ev.naive})</span>
        <span class="${ev.saved >= 60 ? 'tut-kpi-good' : ''}">Saved ${ev.saved}% · ${'★'.repeat(ev.stars) || '0 stars'}</span>
      </div>
    </div>`;
  }

  function renderProducerSandbox(u) {
    const demand = 6;
    const solar = 2;
    const wind = 1;
    const gas = u.pr.gas;
    const avail = solar + wind + gas;
    const shortImport = Math.max(0, demand - avail);
    const accGas = Math.min(gas, demand - solar - wind);
    const idleGas = Math.max(0, gas - accGas);
    const price = shortImport > 0 ? 100 : gas > 0 ? 90 : 10;
    const rev = (solar + wind + accGas) * price;
    const cost = wind * 10 + accGas * 90 + idleGas * 20;
    const stormHole = u.pr.storm && !u.pr.repaired ? 1 : 0;
    const bzFee = price + 100;
    const profit = rev - cost - (u.pr.storm ? (u.pr.repaired ? 70 : bzFee) : 0);
    const coveredClean = shortImport === 0 && idleGas === 0 && stormHole === 0;

    return `<div class="tut-box">
      <div class="tut-box-h"><b>Practice: Gas Lever & Cracks</b><button type="button" class="tut-reset" data-act="tut:pr-reset">Reset</button></div>
      <div class="tut-goal-banner${coveredClean ? ' is-done' : ''}">
        <span>${coveredClean ? '✓' : '🎯'}</span>
        <span>${coveredClean ? 'Cleanly covered! 0 imports and 0 wasted standby gas.' : stormHole ? 'Storm cracked 1 solar brick! Buy a repair brick below before delivery.' : shortImport > 0 ? 'Market short by ' + shortImport + ' brick(s)! Pull Gas + to stop €100 imports.' : 'Idle gas costs €20 each! Pull Gas − to trim waste.'}</span>
      </div>
      <div class="tut-pr-row">
        <div>
          <small style="display:block;font-weight:800;color:var(--gl-panel-mute)">Demand: ${demand} bricks</small>
          <div class="tut-pr-bricks">
            ${A().bricks('solar', Math.max(0, solar - stormHole), { size: 's', decorative: true })}
            ${stormHole ? A().brick('cracked', { size: 's', decorative: true }) : ''}
            ${u.pr.storm && u.pr.repaired ? A().brick('battery', { size: 's', decorative: true }) : ''}
            ${A().bricks('wind', wind, { size: 's', decorative: true })}
            ${A().bricks('gas', accGas, { size: 's', decorative: true })}
            ${A().bricks('import', shortImport, { size: 's', decorative: true })}
          </div>
        </div>
        <div class="tut-stepper" role="group" aria-label="Gas bricks">
          <button type="button" class="tut-step-btn" data-act="tut:pr-gas" data-d="-1" ${gas <= 0 ? 'disabled' : ''} aria-label="Decrease gas">−</button>
          <span class="tut-step-val">🔥 ${gas}/5</span>
          <button type="button" class="tut-step-btn" data-act="tut:pr-gas" data-d="1" ${gas >= 5 ? 'disabled' : ''} aria-label="Increase gas">+</button>
        </div>
      </div>
      <div class="tut-pr-row">
        <button type="button" class="tut-act-sm" data-act="tut:pr-fit">Auto-fit Gas</button>
        <button type="button" class="tut-act-sm is-warn" data-act="tut:pr-storm">${u.pr.storm ? 'Clear Storm Test' : 'Test Storm Crack ⛈️'}</button>
        ${stormHole ? `<button type="button" class="tut-act-sm" data-act="tut:pr-repair">Buy Bazaar Fix €70 (saves €${bzFee - 70})</button>` : ''}
      </div>
      <div class="tut-kpis">
        <span>Price: <b>€${price}</b> · Idle: <b>${idleGas}</b> (€${idleGas * 20})</span>
        <span class="${profit > 0 && shortImport === 0 && stormHole === 0 ? 'tut-kpi-good' : shortImport > 0 || stormHole > 0 ? 'tut-kpi-bad' : ''}">Net: ${profit >= 0 ? '+€' + profit : '−€' + Math.abs(profit)}</span>
      </div>
    </div>`;
  }

  function renderGuardianSandbox(u) {
    const res = u.gd.res;
    const hz = Math.max(49.2, Math.min(50.8, 50 + res * 0.2));
    const safe = res === 0;
    const seesaw = typeof GL.seesaw === 'function'
      ? GL.seesaw(res, 1, hz, { compact: true, demand: 6, supply: Math.max(0, 6 + res), slot: 2, legend: false })
      : `<div class="tut-hero"><div><b>${hz.toFixed(2)} Hz</b><span>${res === 0 ? 'Balanced' : res < 0 ? 'Short ' + Math.abs(res) + ' bricks' : 'Long +' + res + ' bricks'}</span></div></div>`;
    return `<div class="tut-box">
      <div class="tut-box-h"><b>Practice: 50 Hz Seesaw & Vault</b><button type="button" class="tut-reset" data-act="tut:gd-reset">Reset</button></div>
      <div class="tut-goal-banner${safe ? ' is-done' : ''}">
        <span>${safe ? '✓' : '🎯'}</span>
        <span>${safe ? '50.00 Hz restored! Spent €' + u.gd.spent + ' (under €450 goal).' : 'Frequency is in the RED! Fire Reserve crates until the needle hits 50.00 Hz.'}</span>
      </div>
      <div>${seesaw}</div>
      <div class="tut-gd-btns">
        <button type="button" class="tut-gd-btn" data-act="tut:gd-res" data-cost="100" ${safe ? 'disabled' : ''}>📦 Pre-Booked Vault<small>Costs €100 · fixes 1 brick</small></button>
        <button type="button" class="tut-gd-btn" data-act="tut:gd-res" data-cost="150" ${safe ? 'disabled' : ''}>🚨 Emergency Reserve<small>Costs €150 · fixes 1 brick</small></button>
      </div>
      <div class="tut-kpis">
        <span>Test: <button type="button" class="tut-reset" data-act="tut:gd-flip" style="min-height:32px;padding:2px 8px">${u.gd.startRes < 0 ? 'Try Wind Gust (+2)' : 'Try Cloud Drop (−2)'}</button></span>
        <span class="${safe && u.gd.spent <= 450 ? 'tut-kpi-good' : ''}">Spent: €${u.gd.spent} / €450</span>
      </div>
    </div>`;
  }

  // ───────────────────────────── Locate target on live board ─────────────────────────────
  function findLiveTarget(ctx) {
    const ph = ctx.pub && ctx.pub.phase;
    const r = roleKey(ctx);
    if (ph === 'LOBBY') return '.cm-roles';
    if (ph === 'BRIEF') return '.cm-mission';
    if (ph === 'PLAN') {
      if (r === 'HOUSEHOLD') return '.house-tabs, .house-stage';
      if (r === 'PRODUCER') return '.yd-lever, .yd-card';
      return '.ds-slots, .ds-panel';
    }
    if (ph === 'INTRADAY') return r === 'GUARDIAN' ? '.ds-vault' : '.bz-table, .bz-tabs';
    if (ph === 'GOPACS') return r === 'GUARDIAN' ? '.ds-slider, .ds-bounty' : '.bz-gcard';
    if (ph === 'LIVE') return r === 'GUARDIAN' ? '.ds-resbtn, .ds-ss-panel' : '.bz-abtn, .bz-seesaw';
    return null;
  }

  // ───────────────────────────── Main Modal Renderer ─────────────────────────────
  function render(ctx) {
    const u = ctx.ui;
    if (!u || !u.open || !ctx.me || !ctx.pub) return '';
    const r = u.role && ROLE_KEYS.includes(u.role) ? u.role : roleKey(ctx);
    const meta = ROLE_META[r] || ROLE_META.HOUSEHOLD;
    const step = Math.max(0, Math.min(3, u.step | 0));
    const visited = u.visited || {};
    visited[step] = true;

    const meeple = A() && typeof A().meeple === 'function' ? A().meeple(meta.color, { size: 'm', shadow: true }) : '';
    const tabs = STEP_LABELS.map((lbl, i) => {
      const done = visited[i] && i !== step;
      return `<button type="button" class="tut-stab${i === step ? ' is-on' : ''}${done ? ' is-done' : ''}" role="tab" aria-selected="${i === step}" data-act="tut:step" data-step="${i}">
        <span class="tut-stab-n">${done ? '✓' : i + 1}</span><span>${esc(lbl)}</span>
      </button>`;
    }).join('');

    let body = '';
    if (step === 0) {
      body = `
        <div class="tut-hero">${meeple}<div><b>${esc(meta.goalTitle)}</b><span>${esc(meta.goalSub)}</span></div></div>
        <p class="tut-lead">How you earn <b>1 to 3 stars</b> every day:</p>
        <ul class="tut-stars">${meta.stars.map((st) => `
          <li class="tut-star-row">
            <span class="tut-star-badge" aria-label="${st.s} stars">${'★'.repeat(st.s)}</span>
            <div><b>${esc(st.label)}</b><small>${esc(st.sub)}</small></div>
          </li>`).join('')}
        </ul>`;
    } else if (step === 1) {
      body = r === 'HOUSEHOLD' ? renderHouseholdSandbox(u) : r === 'PRODUCER' ? renderProducerSandbox(u) : renderGuardianSandbox(u);
    } else if (step === 2) {
      const targetSel = findLiveTarget(ctx);
      body = `
        <p class="tut-lead">Primary controls on your ${esc(meta.name)} screen:</p>
        <ul class="tut-list">${meta.tools.map((t) => `
          <li class="tut-item"><span class="tut-item-ic" aria-hidden="true">${t.ic}</span><div><b>${esc(t.title)}</b><span>${esc(t.desc)}</span></div></li>`).join('')}
        </ul>
        ${targetSel ? '<button type="button" class="tut-locate" data-act="tut:locate">👆 Highlight this control on my board</button>' : ''}`;
    } else {
      const lv = Math.max(1, Math.min(4, u.lv || 1));
      const curLv = meta.levels.find((x) => x.lv === lv) || meta.levels[0];
      body = `
        <p class="tut-lead">Each level adds one new electricity twist. Tap a level to preview your job:</p>
        <div class="tut-lv-tabs" role="tablist" aria-label="Game levels">${meta.levels.map((x) => `
          <button type="button" class="tut-lv-tab${x.lv === lv ? ' is-on' : ''}" role="tab" aria-selected="${x.lv === lv}" data-act="tut:lv" data-lv="${x.lv}">Level ${x.lv}</button>`).join('')}
        </div>
        <div class="tut-lv-card"><b>${esc(curLv.name)}</b><p>${esc(curLv.body)}</p></div>
        <div class="tut-hero">${meeple}<div><b>Tie-breaker & Final Podium</b><span>Players are ranked across all 4 levels by total <b>Stars</b> first, then total <b>Euros (€)</b>!</span></div></div>`;
    }

    const isLast = step === 3;
    return `<div class="tut-wrap" data-key="tut-modal" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <button type="button" class="tut-scrim" data-act="tut:close" aria-label="Close tutorial overlay" tabindex="-1"></button>
      <div class="tut-card">
        <header class="tut-head">
          ${meeple}
          <div class="tut-head-t">
            <span class="tut-role-kicker">Interactive Role Guide</span>
            <h2 class="tut-title" id="tut-title">${esc(meta.name)}</h2>
          </div>
          <button type="button" class="tut-x" data-act="tut:close" aria-label="Close guide">✕</button>
        </header>
        <div class="tut-steps" role="tablist" aria-label="Tutorial steps">${tabs}</div>
        <div class="tut-body">${body}</div>
        <footer class="tut-foot">
          <button type="button" class="tut-btn-sec" data-act="${step === 0 ? 'tut:close' : 'tut:prev'}">${step === 0 ? 'Skip guide' : '← Back'}</button>
          <button type="button" class="tut-btn-pri" data-act="${isLast ? 'tut:close' : 'tut:next'}">${isLast ? 'Got it, play!' : 'Next →'}</button>
        </footer>
      </div>
    </div>`;
  }

  // ───────────────────────────── Actions ─────────────────────────────
  const acts = (GL.actions = GL.actions || {});
  let spotTimer = null;

  Object.assign(acts, {
    'tut:open'(d, ctx) {
      const u = defaultState(ctx.ui);
      const r = d.role && ROLE_KEYS.includes(d.role) ? d.role : roleKey(ctx);
      u.open = true;
      u.role = r;
      u.step = d.step != null ? Math.max(0, Math.min(3, +d.step | 0)) : 0;
      u.lv = Math.max(1, Math.min(4, (ctx.pub && ctx.pub.level) || u.lv || 1));
      u.visited = { [u.step]: true };
      markSeen(ctx, r);
      playSfx('click');
      haptic('tap');
    },
    'tut:close'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.open = false;
      markSeen(ctx, u.role || roleKey(ctx));
      playSfx('click');
    },
    'tut:step'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.step = Math.max(0, Math.min(3, +d.step | 0));
      u.visited[u.step] = true;
      playSfx('click');
    },
    'tut:prev'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.step = Math.max(0, (u.step | 0) - 1);
      u.visited[u.step] = true;
      playSfx('click');
    },
    'tut:next'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.step = Math.min(3, (u.step | 0) + 1);
      u.visited[u.step] = true;
      playSfx('click');
    },
    'tut:lv'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.lv = Math.max(1, Math.min(4, +d.lv | 0));
      playSfx('click');
    },
    // Household sandbox actions
    'tut:hh-move'(d, ctx) {
      const u = defaultState(ctx.ui);
      const k = d.item === 'wash' ? 'wash' : 'ev1';
      u.hh[k] = u.hh[k] === 'eve' ? 'aft' : 'eve';
      const ev = evalHousehold(u.hh);
      playSfx(ev.aftShed ? 'clack' : 'click');
      haptic(ev.aftShed ? 'clack' : 'tap');
    },
    'tut:hh-bat'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.hh.bat = ['chg', 'idle', 'use'].includes(d.mode) ? d.mode : 'idle';
      const ev = evalHousehold(u.hh);
      playSfx(ev.aftShed ? 'clack' : 'click');
      haptic(ev.aftShed ? 'clack' : 'tap');
    },
    'tut:hh-reset'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.hh = { ev1: 'eve', wash: 'eve', bat: 'idle' };
      playSfx('click');
    },
    // Producer sandbox actions
    'tut:pr-gas'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.pr.gas = Math.max(0, Math.min(5, (u.pr.gas | 0) + (+d.d | 0)));
      playSfx('click');
      haptic('tap');
    },
    'tut:pr-fit'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.pr.gas = 3;
      playSfx('ding');
    },
    'tut:pr-storm'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.pr.storm = !u.pr.storm;
      u.pr.repaired = false;
      playSfx(u.pr.storm ? 'alarm' : 'click');
    },
    'tut:pr-repair'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.pr.repaired = true;
      playSfx('coin');
    },
    'tut:pr-reset'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.pr = { gas: 1, storm: false, repaired: false };
      playSfx('click');
    },
    // Guardian sandbox actions
    'tut:gd-res'(d, ctx) {
      const u = defaultState(ctx.ui);
      if (u.gd.res === 0) return;
      const cost = +d.cost || 100;
      u.gd.res += u.gd.res < 0 ? 1 : -1;
      u.gd.spent += cost;
      playSfx(u.gd.res === 0 ? 'ding' : 'clack');
      haptic('clack');
    },
    'tut:gd-flip'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.gd.startRes = u.gd.startRes < 0 ? 2 : -2;
      u.gd.res = u.gd.startRes;
      u.gd.spent = 0;
      playSfx('click');
    },
    'tut:gd-reset'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.gd.res = u.gd.startRes;
      u.gd.spent = 0;
      playSfx('click');
    },
    // Spotlight highlight on live board
    'tut:locate'(d, ctx) {
      const u = defaultState(ctx.ui);
      u.open = false;
      markSeen(ctx, u.role || roleKey(ctx));
      playSfx('click');
      const sel = findLiveTarget(ctx);
      if (!sel) return;
      setTimeout(() => {
        try {
          const prev = document.querySelectorAll('.tut-spotlight');
          prev.forEach((n) => n.classList.remove('tut-spotlight'));
          const target = document.querySelector(sel);
          if (!target) return;
          target.classList.add('tut-spotlight');
          if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          clearTimeout(spotTimer);
          spotTimer = setTimeout(() => {
            target.classList.remove('tut-spotlight');
          }, 3600);
        } catch (e) { /* cosmetic */ }
      }, 60);
    },
  });

  // Escape key closes open tutorial modal
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const modal = document.querySelector('.tut-wrap');
      if (!modal) return;
      const closeBtn = modal.querySelector('.tut-x');
      if (closeBtn) closeBtn.click();
    });
  }

  GL.tutorial = { sync, render, ROLE_META };
})();
