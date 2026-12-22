// Home, Level 1: planning the day (PLAN) and the bill (CLEARING). The "Cutaway Dutch Home": tap the car, the washing machine and the battery.
// The screens of Levels 2, 3 and 4 are in level2.js, level3.js and level4.js.
//
//   GL.views.household = { plan, clearing }
//   GL.actions['house:*']      tap handlers (parts of the day, appliances, battery switch, HEMS, main switch)
//   ctx.ui (S.ui.household)    keeps slot, bubble, pend, fb, trip, moved, lvl - never in the DOM
//
// Every number comes from the server (pub.market, me.plan, me.est, me.habit, me.hems). The HEMS (Home Energy Management System) also runs on the
// server (server/hems.js): the phone only switches it on, and shows what it did.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON } = GL;
  const ui = GL.ui;
  const A = () => GL.art; // art.js is loaded before this file, but stay lazy-safe

  const FUSE = 3;
  const SOC_CAP = 2;
  const SLOT_NAME = SLOTS; // Night, Morning, Afternoon, Evening
  const plural = (n, one, many) => (n === 1 ? one : many);
  const clampSlot = (s) => (Number.isInteger(+s) ? Math.max(0, Math.min(3, +s)) : 2);

  // price tier -> brick kind / wire colour / word (the brick colours are the same everywhere in the game)
  function tier(p) {
    p = +p || 0;
    if (p <= 0) return { k: 'solar', color: '#ffd23a', word: 'sun power' };
    if (p <= 10) return { k: 'wind', color: '#2dd4bf', word: 'wind power' };
    if (p < 100) return { k: 'gas', color: '#ff9f1c', word: 'gas power' };
    return { k: 'import', color: '#ff4d5e', word: 'power from abroad' };
  }

  const sameSched = (a, b) => {
    if (!a || !b) return false;
    const ea = (a.ev || []).slice().sort();
    const eb = (b.ev || []).slice().sort();
    const ba = (a.bat || [0, 0, 0, 0]).map((x) => x | 0);
    const bb = (b.bat || [0, 0, 0, 0]).map((x) => x | 0);
    return ea.length === 2 && ea[0] === eb[0] && ea[1] === eb[1] && a.laundry === b.laundry && ba.every((x, i) => x === bb[i]);
  };
  const copySched = (s) => ({ ev: (s.ev || [0, 1]).slice(), laundry: s.laundry === null ? null : s.laundry | 0, bat: (s.bat && s.bat.length === 4 ? s.bat : [0, 0, 0, 0]).map((x) => x | 0) });

  // ───────────────────────────── view model ─────────────────────────────
  function model(ctx) {
    const { pub, me, ui: u } = ctx;
    const { sched, plan } = me;
    const slot = clampSlot(u.slot == null ? 2 : u.slot);
    const stacks = pub.market.stacks || [];
    return {
      ctx, pub, me, u, slot, plan, sched,
      fuse: me.fuseMax || FUSE,
      price: pub.market.price,
      flag: pub.flag,
      fee: pub.fee,
      ev: (sched.ev || []).slice().sort((a, b) => a - b),
      bat: plan.bat,
      grid: plan.grid,
      soc: plan.soc,
      over: [0, 1, 2, 3].map((s) => !!me.fuseTrip && me.fuseTrip.slot === s), // too much at once in this part of the day: the fuse tripped
      sun: stacks.map((st) => !!(st && st.solar && st.solar.acc > 0)),
      left: pub.market.renew.map((n, s) => n - pub.market.demand[s]), // sun and wind that nobody uses yet: 0 = full, the next brick needs gas
      paused: !!pub.paused,
      locked: !!me.locked,
      tripped: !!me.fuseTrip,
    };
  }
  const evHere = (m, s) => m.ev.indexOf(s) >= 0;
  const evCount = (m, s) => m.ev.filter((x) => x === s).length;
  const socBefore = (m, s) => (s === 0 ? SOC_CAP : m.soc[s - 1]);

  function summaryText(m) {
    const s = m.slot;
    const g = m.grid[s];
    let t = `${SLOT_NAME[s]}: ` + (g === 0 ? 'no bricks from the street' : `${g} ${plural(g, 'brick', 'bricks')} from the street at ${eur(m.price[s])}${m.flag === s ? ` + ${eur(m.fee)} for the flag` : ''}`);
    if (m.left[s] > 0) return `${t}. Room for ${m.left[s]} more cheap ${plural(m.left[s], 'brick', 'bricks')}.`;
    if (m.left[s] === 0) return `${t}. Full: one more brick makes it ${eur(GL.COST.gas)} for everybody!`;
    return `${t}. ${m.price[s] > GL.COST.gas ? 'Not enough gas is offered yet, so power comes from abroad.' : 'Sun and wind are used up, so gas sets the price.'}`;
  }

  // ───────────────────────────── slot tabs ─────────────────────────────
  function pipsHtml(g, over) {
    let h = '';
    for (let i = 0; i < FUSE; i++) h += `<i class="${i < Math.min(g, FUSE) ? 'on' : ''}"></i>`;
    return `<span class="ht-pips ${over ? 'bad' : g >= FUSE ? 'warn' : 'ok'}" aria-hidden="true">${h}</span>`;
  }
  function loadsHtml(m, s) {
    const bits = [];
    if (evHere(m, s)) bits.push('<span class="lb ev">🚗</span>');
    if (m.sched.laundry === s) bits.push('<span class="lb wash">🧺</span>');
    if (m.bat[s] > 0) bits.push('<span class="lb bat">🔋<b>↓</b></span>');
    else if (m.bat[s] < 0) bits.push('<span class="lb bat">🔋<b>↑</b></span>');
    return `<span class="ht-loads" aria-hidden="true">${bits.join('') || '<span class="lb none">·</span>'}</span>`;
  }
  /** How many cheap places are left in this part of the day? It is a race: when it is full, the next brick needs gas. */
  function placesLeft(m, s) {
    const n = m.left[s];
    return n > 0 ? ['free', `${n} left`, `${n} cheap ${plural(n, 'brick', 'bricks')} left`] : n === 0 ? ['full', 'full', `full: one more brick makes it ${eur(GL.COST.gas)}`] : m.price[s] > GL.COST.gas ? ['gas', 'abroad', 'not enough gas, so power comes from abroad'] : ['gas', 'gas', 'gas sets the price'];
  }
  function tab(m, s) {
    const sel = s === m.slot;
    const sk = A().slotSky(s);
    const g = m.grid[s];
    const over = m.over[s];
    const [kind, word, long] = placesLeft(m, s);
    const label = `${SLOT_NAME[s]}, price ${eur(m.price[s])}, ${long}, ${g} of ${m.fuse} bricks${over ? ', too much at once' : ''}${m.flag === s ? `, red flag: ${eur(m.fee)} extra per brick` : ''}${m.sun[s] ? ', sun power on the street' : ''}`;
    return `<button type="button" role="tab" id="house-tab-${s}" aria-selected="${sel}" aria-controls="house-panel" tabindex="${sel ? 0 : -1}" class="house-tab sk-${s}${sel ? ' is-sel' : ''}${over ? ' is-over' : ''}" data-key="tab${s}" data-act="house:slot" data-slot="${s}" aria-label="${esc(label)}">
      <svg class="ht-art" viewBox="194 0 66 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#gl-sky-${s}" width="300" height="60"/></svg>
      <span class="ht-name"><svg class="ht-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#gl-ic-${sk.ic}"/></svg><b>${SLOT_NAME[s]}</b></span>
      <span class="ht-chip">${ui.priceChip(m.price[s])}<i class="ht-room is-${kind}">${word}</i></span>
      ${pipsHtml(g, over)}
      ${loadsHtml(m, s)}
      ${over ? '<i class="ht-warn" aria-hidden="true">!</i>' : ''}
      ${m.flag === s ? `<i class="ht-flag" aria-hidden="true">🚩+€${m.fee}</i>` : ''}
    </button>`;
  }
  const tabsHtml = (m) => `<div class="house-tabs" role="tablist" aria-label="Time of the day">${[0, 1, 2, 3].map((s) => tab(m, s)).join('')}</div>`;

  // ───────────────────────────── the cutaway house (one inline SVG + button overlays) ─────────────────────────────
  // viewBox 390 x 480.  Static art is a constant string (cheap to morph); everything that changes is a class / attribute / style.
  const DEFS = `<defs>
    <linearGradient id="hs-g0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1438"/><stop offset=".6" stop-color="#1d2350"/><stop offset="1" stop-color="#34428a"/></linearGradient>
    <linearGradient id="hs-g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a5aa8"/><stop offset=".6" stop-color="#f4a259"/><stop offset="1" stop-color="#ffd890"/></linearGradient>
    <linearGradient id="hs-g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f86d6"/><stop offset=".6" stop-color="#58b4f0"/><stop offset="1" stop-color="#bfe6ff"/></linearGradient>
    <linearGradient id="hs-g3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c1b5c"/><stop offset=".55" stop-color="#6b3fa0"/><stop offset="1" stop-color="#e8745a"/></linearGradient>
    <radialGradient id="hs-sunglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c0" stop-opacity=".95"/><stop offset=".4" stop-color="#ffe680" stop-opacity=".45"/><stop offset="1" stop-color="#ffe680" stop-opacity="0"/></radialGradient>
    <radialGradient id="hs-lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd36a" stop-opacity="0"/></radialGradient>
    <pattern id="hs-brick" width="24" height="14" patternUnits="userSpaceOnUse"><rect width="24" height="14" fill="#b9553c"/><path d="M0 0H24M0 7H24M0 14H24M12 0V7M0 7V14M24 7V14" stroke="#8e3d2c" stroke-width="1.5" fill="none"/><path d="M1 1.5H11M13 8.5H23" stroke="#d27a5c" stroke-width="1" opacity=".55"/></pattern>
    <pattern id="hs-slate" width="18" height="11" patternUnits="userSpaceOnUse"><rect width="18" height="11" fill="#454a5e"/><path d="M0 5.5H18M9 0V5.5M0 5.5V11M18 5.5V11" stroke="#2c3040" stroke-width="1.3" fill="none"/></pattern>
    <pattern id="hs-pave" width="14" height="8" patternUnits="userSpaceOnUse"><rect width="14" height="8" fill="#c97a58"/><path d="M0 4H14M7 0V4M0 4V8M14 4V8" stroke="#a85f43" stroke-width="1" fill="none"/></pattern>
    <pattern id="hs-tile" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#eef3f4"/><rect width="6" height="6" fill="#d9e3e6"/><rect x="6" y="6" width="6" height="6" fill="#d9e3e6"/></pattern>
    <linearGradient id="hs-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b5233"/><stop offset="1" stop-color="#4a301d"/></linearGradient>
    <linearGradient id="hs-attic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9c796"/><stop offset="1" stop-color="#d3a870"/></linearGradient>
    <linearGradient id="hs-pv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d63b8"/><stop offset=".55" stop-color="#1c3a7c"/><stop offset="1" stop-color="#12285a"/></linearGradient>
    <linearGradient id="hs-car" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b7dcf5"/><stop offset=".55" stop-color="#7fb9e6"/><stop offset="1" stop-color="#5b96c9"/></linearGradient>
    <linearGradient id="hs-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e5f5ff"/><stop offset="1" stop-color="#8fc3ea"/></linearGradient>
    <linearGradient id="hs-batt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b414e"/><stop offset=".5" stop-color="#20242d"/><stop offset="1" stop-color="#14171e"/></linearGradient>
    <linearGradient id="hs-bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8ff7a"/><stop offset="1" stop-color="#36c84a"/></linearGradient>
  </defs>`;

  const BRICK = 'url(#hs-brick)';
  const OUT = '#3a2320'; // cartoon outline
  const STARS = [[24, 20, 1.6], [48, 78, 1.2], [96, 28, 1.4], [132, 70, 1.1], [160, 22, 1.6], [214, 36, 1.2], [246, 14, 1.4], [290, 58, 1.2], [330, 24, 1.6], [362, 66, 1.2], [354, 108, 1.1], [30, 124, 1.1], [112, 108, 1.2], [270, 96, 1.2]];
  const star = (p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}"/>`;
  const rays = (n, a, b) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      d += `M${(Math.cos(t) * a).toFixed(1)} ${(Math.sin(t) * a).toFixed(1)}L${(Math.cos(t) * b).toFixed(1)} ${(Math.sin(t) * b).toFixed(1)}`;
    }
    return d;
  };

  // static back layer: sky, sun / moon / stars / clouds, neighbours, ground, house shell, rooms and everything in them
  const BACK = `
    <g class="hs-skies"><rect class="hs-sk0" width="390" height="466" fill="url(#hs-g0)"/><rect class="hs-sk hs-sk1" width="390" height="466" fill="url(#hs-g1)"/><rect class="hs-sk hs-sk2" width="390" height="466" fill="url(#hs-g2)"/><rect class="hs-sk hs-sk3" width="390" height="466" fill="url(#hs-g3)"/></g>
    <g class="hs-stars" fill="#fff">${STARS.map(star).join('')}</g>
    <g class="hs-moon"><path d="M60 34A24 24 0 1 0 84 70A19 19 0 1 1 60 34Z" fill="#f6efb6"/></g>
    <g class="hs-sunwrap"><g class="hs-sun"><circle r="74" fill="url(#hs-sunglow)"/><path d="${rays(14, 33, 47)}" stroke="#fff3a0" stroke-width="4" stroke-linecap="round" fill="none" class="hs-rays"/><circle r="25" class="hs-core"/></g></g>
    <g class="hs-clouds"><g class="hs-cloud" transform="translate(112 36)"><ellipse rx="26" ry="9"/><ellipse cx="13" cy="-7" rx="15" ry="10"/><ellipse cx="-12" cy="-4" rx="12" ry="8"/></g>
      <g class="hs-cloud" transform="translate(318 58)"><ellipse rx="24" ry="8"/><ellipse cx="12" cy="-6" rx="13" ry="9"/><ellipse cx="-11" cy="-3" rx="11" ry="7"/></g></g>
    <g class="hs-far"><path d="M-14 418V176l26-18 26 18V418Z" fill="#9a4a37" stroke="#5e2a22" stroke-width="2.5" stroke-linejoin="round"/><rect x="-2" y="196" width="18" height="26" rx="2" class="hs-win"/><rect x="-2" y="246" width="18" height="26" rx="2" class="hs-win"/>
      <path d="M346 418V196l20-16 30 16V418Z" fill="#a85441" stroke="#5e2a22" stroke-width="2.5" stroke-linejoin="round"/><rect x="356" y="214" width="16" height="26" rx="2" class="hs-win"/><rect x="356" y="266" width="16" height="26" rx="2" class="hs-win"/><rect x="376" y="214" width="14" height="26" rx="2" class="hs-win"/></g>
    <rect x="0" y="408" width="390" height="14" fill="#6fb552"/><path d="M0 410Q40 405 80 410T160 410T240 410T320 410T390 410" stroke="#8ccf6a" stroke-width="3" fill="none"/>
    <rect x="0" y="420" width="390" height="32" fill="url(#hs-pave)"/><path d="M0 421H390" stroke="#7f4a38" stroke-width="3"/><rect x="0" y="450" width="390" height="16" fill="url(#hs-soil)"/><path d="M0 451H390" stroke="#3a2416" stroke-width="2.5"/>
    <g fill="#5d3f26" opacity=".7"><circle cx="30" cy="458" r="3"/><circle cx="92" cy="461" r="2.2"/><circle cx="262" cy="459" r="3"/><circle cx="330" cy="462" r="2.4"/><circle cx="372" cy="456" r="2.6"/></g>
    <rect class="hs-dim" x="0" y="140" width="390" height="326" fill="#0a1030"/>
    <!-- roof, attic -->
    <path d="M2 131L177 6L185 17.4L10 142Z" fill="url(#hs-slate)" stroke="#2a2430" stroke-width="3" stroke-linejoin="round"/>
    <path d="M177 6L352 131L332 159L157 34Z" fill="url(#hs-slate)" stroke="#2a2430" stroke-width="3" stroke-linejoin="round"/>
    <path d="M34 135V125L160 35.5L298 135Z" fill="url(#hs-attic)" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M160 36V134M92 100H252" stroke="#9a6a3a" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M160 36L96 134M160 36L226 134" stroke="#b98550" stroke-width="3" fill="none" opacity=".55"/>
    <!-- walls and floors -->
    <rect x="14" y="131" width="20" height="285" fill="${BRICK}" stroke="${OUT}" stroke-width="3"/>
    <rect x="308" y="131" width="34" height="285" fill="${BRICK}" stroke="${OUT}" stroke-width="3"/>
    <rect x="34" y="136" width="274" height="126" fill="#f6e3b6"/>
    <rect x="34" y="270" width="100" height="142" fill="#cfe6ee"/>
    <rect x="140" y="270" width="168" height="142" fill="#dbd4c7"/>
    <rect x="134" y="270" width="6" height="142" fill="#f1ece2" stroke="${OUT}" stroke-width="2"/>
    <rect x="34" y="132" width="274" height="6" fill="#8a5a32" stroke="${OUT}" stroke-width="2.5"/>
    <rect x="34" y="258" width="274" height="12" fill="#b98550" stroke="${OUT}" stroke-width="2.5"/><path d="M52 264H300" stroke="#8a5a32" stroke-width="1.5" stroke-dasharray="24 14"/>
    <rect x="34" y="396" width="100" height="16" fill="url(#hs-tile)"/><rect x="140" y="396" width="168" height="16" fill="#9b9ca6"/>
    <rect x="10" y="408" width="336" height="12" rx="2" fill="#5b4a46" stroke="${OUT}" stroke-width="3"/>
    <!-- outside windows in the brick -->
    <g class="hs-winfr"><rect x="316" y="158" width="18" height="52" rx="2" fill="#fff" stroke="${OUT}" stroke-width="2.5"/><rect x="319" y="161" width="12" height="46" class="hs-win"/><path d="M319 184H331" stroke="#fff" stroke-width="2"/>
      <rect x="316" y="294" width="18" height="52" rx="2" fill="#fff" stroke="${OUT}" stroke-width="2.5"/><rect x="319" y="297" width="12" height="46" class="hs-win"/><path d="M319 320H331" stroke="#fff" stroke-width="2"/></g>
    <!-- kitchen -->
    <g class="hs-kitchen">
      <rect x="42" y="196" width="72" height="14" fill="#bfe5ea"/><path d="M42 203H114M60 196V210M78 196V210M96 196V210" stroke="#a3cfd6" stroke-width="1.2"/>
      <path d="M46 174L108 174L99 154L55 154Z" fill="#7a8492" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/><rect x="70" y="138" width="14" height="16" fill="#939cab" stroke="${OUT}" stroke-width="2"/>
      <rect x="38" y="212" width="78" height="44" rx="2" fill="#f4f4ee" stroke="${OUT}" stroke-width="2.5"/><rect x="34" y="208" width="86" height="6" rx="2" fill="#3d4552" stroke="${OUT}" stroke-width="2"/>
      <rect x="50" y="222" width="36" height="28" rx="2" fill="#2b2a31" stroke="${OUT}" stroke-width="2"/><rect x="55" y="228" width="26" height="16" rx="1" fill="#ff8a3a" opacity=".85" class="hs-oven"/>
      <path d="M92 226H110M92 238H110" stroke="#b9b9b0" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="58" y="205" width="22" height="4" rx="1" fill="#555d6a"/><rect x="63" y="190" width="14" height="15" rx="2" fill="#d6483a" stroke="${OUT}" stroke-width="2"/><path d="M60 190H80M58 196H63M77 196H82" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>
      <path class="hs-steam" d="M66 184c-3-4 3-6 0-10M74 184c-3-4 3-6 0-10" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>
      <rect x="122" y="170" width="30" height="86" rx="3" fill="#d7dde6" stroke="${OUT}" stroke-width="2.5"/><path d="M122 198H152" stroke="#8e98a8" stroke-width="2"/><path d="M128 178V190M128 204V224" stroke="#8e98a8" stroke-width="3" stroke-linecap="round"/>
      <circle cx="186" cy="172" r="40" fill="url(#hs-lamp)" class="hs-lampglow"/><path d="M186 138V160" stroke="${OUT}" stroke-width="2"/><path d="M172 178H200L194 160H178Z" fill="#ffd36a" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="186" cy="181" r="4" fill="#fff6c0"/>
      <rect x="214" y="222" width="72" height="7" rx="2" fill="#9a6a3a" stroke="${OUT}" stroke-width="2.5"/><path d="M220 229V256M280 229V256" stroke="#7a5230" stroke-width="5" stroke-linecap="round"/>
      <path d="M204 206V238H220V244M198 238H220" stroke="#3a9aa6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M296 206V238H280V244M302 238H280" stroke="#3a9aa6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M246 222v-7h12v7" fill="#c9683a" stroke="${OUT}" stroke-width="2"/><path d="M252 214c-8-4-10-12-4-16c2 5 6 6 4 16zM252 214c8-4 10-12 4-16c-2 5-6 6-4 16z" fill="#5fb94e" stroke="${OUT}" stroke-width="1.5"/>
    </g>
    <!-- laundry -->
    <g class="hs-laundry">
      <rect x="42" y="292" width="34" height="42" rx="2" fill="#fff" stroke="${OUT}" stroke-width="2.5"/><rect x="45" y="295" width="28" height="36" class="hs-win" fill="#8fc6e6"/><path d="M45 301H73M45 307H73M45 313H73" stroke="#e8f4fb" stroke-width="2.2"/>
      <circle cx="106" cy="300" r="12" fill="#fff" stroke="${OUT}" stroke-width="2.5"/><path d="M106 300V292M106 300L112 303" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>
      <rect x="56" y="321" width="30" height="9" rx="2" fill="#ef7b9a" stroke="${OUT}" stroke-width="1.8"/><rect x="60" y="314" width="24" height="8" rx="2" fill="#ffd34a" stroke="${OUT}" stroke-width="1.8"/><rect x="58" y="308" width="26" height="7" rx="2" fill="#6fb6e8" stroke="${OUT}" stroke-width="1.8"/>
      <rect x="48" y="330" width="72" height="70" rx="6" fill="#f4f6f8" stroke="${OUT}" stroke-width="3"/><rect x="48" y="330" width="72" height="15" rx="5" fill="#dfe5ec" stroke="${OUT}" stroke-width="2"/>
      <circle cx="60" cy="338" r="4" fill="#8a93a0"/><circle cx="72" cy="338" r="3" fill="#8a93a0"/><rect x="96" y="334" width="16" height="8" rx="2" fill="#2d5a6a"/><rect x="98" y="336" width="6" height="4" fill="#7dffb0" class="hs-led"/>
      <circle cx="84" cy="372" r="24" fill="#cbd3dc" stroke="${OUT}" stroke-width="3"/><circle cx="84" cy="372" r="19" fill="#6fb7e8" stroke="#5b6572" stroke-width="2"/>
      <g class="hs-drum"><circle cx="76" cy="368" r="6" fill="#ef7b9a"/><circle cx="92" cy="376" r="7" fill="#ffd34a"/><circle cx="82" cy="381" r="5" fill="#fff"/><circle cx="91" cy="364" r="4" fill="#6fd29a"/></g>
      <path d="M72 362Q80 356 90 360" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".75"/>
      <g class="hs-bubs" fill="#fff" stroke="#7fb7e6" stroke-width="1" opacity="0"><circle cx="76" cy="366" r="3"/><circle cx="90" cy="370" r="2.4"/><circle cx="84" cy="378" r="2"/></g>
      <path d="M38 392L66 392L62 410H42Z" fill="#c89a5a" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/><path d="M40 399H64M41 405H63" stroke="#a87a3a" stroke-width="1.5"/><path d="M42 392Q52 380 62 392" fill="#ef7b9a" stroke="${OUT}" stroke-width="2"/>
    </g>
    <!-- garage -->
    <g class="hs-garage">
      <rect x="146" y="296" width="38" height="60" rx="2" fill="#e8e3d8" stroke="${OUT}" stroke-width="2.5"/><path d="M146 316H184M146 336H184" stroke="#bdb6a6" stroke-width="2"/><rect x="170" y="318" width="8" height="4" rx="1" fill="#8a93a0"/>
      <rect x="200" y="288" width="50" height="64" rx="7" fill="url(#hs-batt)" stroke="${OUT}" stroke-width="3"/><rect x="216" y="283" width="18" height="6" rx="2" fill="#4a5060" stroke="${OUT}" stroke-width="2"/>
      <path d="M229 294L218 308H226L222 318L234 303H226Z" fill="#ffd23a" stroke="#6a4a00" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="241" cy="296" r="3" class="hs-battled"/>
      <rect class="hs-barbg" x="209" y="322" width="32" height="10" rx="2.5"/><rect class="hs-barbg" x="209" y="336" width="32" height="10" rx="2.5"/>
    </g>
    <!-- charging post (EV) -->
    <g class="hs-post"><rect x="184" y="404" width="12" height="40" rx="3" fill="#4a5568" stroke="${OUT}" stroke-width="2.5"/><rect x="186" y="408" width="8" height="10" rx="1.5" fill="#1d2330"/><circle cx="190" cy="413" r="2.4" class="hs-postled"/></g>`;

  // wires: [class, d, extra class]
  const WIRES = {
    base: 'M160 466V404H137V140H186',
    wash: 'M137 368H122',
    hp: 'M186 140V128H160V122',
    bat: 'M137 282H225V290',
    evf: 'M160 460H190V446',
    evc: 'M190 416C192 430 204 432 213 425',
    pv: 'M338 126V408V461H168',
  };
  const wire = (key, on, cls) =>
    `<g class="hs-wire w-${key}${on ? ' on' : ''}${cls ? ' ' + cls : ''}"><path class="cas" d="${WIRES[key]}"/><path class="glo" d="${WIRES[key]}"/><path class="gl-flow dots" d="${WIRES[key]}"/></g>`;

  function carHtml(m) {
    const s = m.slot;
    const here = evHere(m, s);
    // two windscreen panes = the car's two charges; each carries the icon of the slot it is plugged in (the pane of the selected slot lights up)
    const pane = (i, d, cx) => {
      const act = m.ev[i] === s;
      return `<g class="hs-pane${act ? ' act' : ''}"><path d="${d}" class="pn"/>${m.ev[i] === null ? '' : `<svg x="${cx - 9}" y="395" width="18" height="18" viewBox="0 0 24 24"><use href="#gl-ic-${A().slotSky(m.ev[i]).ic}"/></svg>`}</g>`;
    };
    return `<g class="hs-car${here ? ' charging' : ''}"><ellipse cx="302" cy="456" rx="90" ry="6" fill="#000" opacity=".22"/>
      <g transform="translate(-51 -55.8) scale(1.12)">
      <path d="M238 444C233 440 233 430 242 427L286 416L308 393C310 390 313 389 318 389H364C370 389 374 392 377 398L388 420C393 424 393 436 390 444Z" fill="url(#hs-car)" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M296 413L310 392H370L384 413Z" fill="#35577a" stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round"/>
      ${pane(0, 'M300 412L313 394H338V412Z', 320)}${pane(1, 'M342 412V394H365L379 412Z', 358)}
      <path d="M240 430H292M262 416L258 444M352 420L350 444M380 426H392" stroke="#4f86b8" stroke-width="1.4" opacity=".55" fill="none"/>
      <path d="M270 429h8" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="236" y="430" width="12" height="7" rx="2.5" fill="#ffe27a" stroke="${OUT}" stroke-width="1.8"/>
      <rect x="382" y="428" width="8" height="8" rx="2" fill="#e0344a" stroke="${OUT}" stroke-width="1.5"/>
      <circle cx="266" cy="444" r="13" fill="#2a2d36" stroke="${OUT}" stroke-width="3"/><circle cx="266" cy="444" r="6" fill="#aeb6c4"/>
      <circle cx="362" cy="444" r="13" fill="#2a2d36" stroke="${OUT}" stroke-width="3"/><circle cx="362" cy="444" r="6" fill="#aeb6c4"/>
      <path class="hs-bolt" transform="translate(300 424) scale(.22)" d="M58 6L26 56h22l-6 38 34-52H54z" fill="#ffd23a" stroke="#6a4a00" stroke-width="5" stroke-linejoin="round"/>
      </g><circle cx="213" cy="424" r="3.2" class="hs-port"/></g>`;
  }

  function pvHtml(m) {
    // 4 panels along the right roof slope; rotate(34.4) = atan(125/175)
    let cells = '';
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 4; i++) {
        const x = 26 + i * 44;
        const y = 2 + r * 16;
        cells += `<rect x="${x}" y="${y}" width="41" height="14" rx="1.5" fill="url(#hs-pv)" stroke="#9db4e0" stroke-width="1.2"/><path d="M${x + 14} ${y}V${y + 14}M${x + 27} ${y}V${y + 14}M${x} ${y + 7}H${x + 41}" stroke="#7f98cf" stroke-width=".7"/>`;
      }
    return `<g class="hs-pv${m.sun[m.slot] ? ' sunny' : ''}"><g transform="translate(177 6) rotate(35.5)">${cells}<g class="hs-glint"><path d="M30 3L52 3L46 35L24 35Z" fill="#fff" opacity="0"/></g></g>
      <g class="hs-sparks" fill="#fff6a0"><path d="M240 60l2-6 2 6 6 2-6 2-2 6-2-6-6-2z"/><path d="M286 88l1.6-5 1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6z"/><path d="M212 40l1.4-4 1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4z"/><path d="M318 108l1.4-4 1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4z"/></g></g>`;
  }

  function heatPumpHtml() {
    return `<g class="hs-hp"><rect x="128" y="72" width="62" height="52" rx="6" fill="#eef1f5" stroke="${OUT}" stroke-width="3"/><rect x="134" y="78" width="50" height="40" rx="4" fill="#cfd6df" stroke="#8a93a0" stroke-width="1.5"/>
      <circle cx="159" cy="98" r="17" fill="#6d7684" stroke="${OUT}" stroke-width="2"/>
      <g class="hs-fan"><path d="M159 98L159 82Q166 86 164 94ZM159 98L175 98Q171 105 163 102ZM159 98L159 114Q152 110 154 102ZM159 98L143 98Q147 91 155 94Z" fill="#dfe6ee" stroke="#3a4250" stroke-width="1"/></g><circle cx="159" cy="98" r="3.2" fill="#3a4250"/>
      <rect x="176" y="112" width="8" height="5" rx="1" fill="#4aa8ff"/></g>
      <g class="hs-hum" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"><path d="M198 84q6-4 0-8M204 90q8-6 0-12"/></g>`;
  }

  // the SVG itself
  function houseSvg(m) {
    const s = m.slot;
    const g = m.grid[s];
    const t = tier(m.price[s]);
    const chargingEv = evHere(m, s);
    const washing = m.sched.laundry === s;
    const bat = m.bat[s];
    const after = m.soc[s];
    const spd = Math.max(0.5, g || 0.5);
    return `<svg class="house-svg" viewBox="0 0 390 466" role="img" aria-label="Cutaway of your home. ${esc(summaryText(m))}" focusable="false"
        data-slot="${s}" data-bat="${bat}" data-ev="${chargingEv ? 1 : 0}" data-wash="${washing ? 1 : 0}" data-shed="${m.tripped ? 1 : 0}" style="--wire:${t.color};--spd:${spd}">${DEFS}${BACK}
      <g class="hs-bars"><rect class="hs-bar b2${after >= 2 ? ' on' : ''}" x="209" y="322" width="32" height="10" rx="2.5"/><rect class="hs-bar b1${after >= 1 ? ' on' : ''}" x="209" y="336" width="32" height="10" rx="2.5"/></g>
      ${heatPumpHtml()}
      ${wire('base', g > 0)}${wire('hp', !m.tripped && g > 0)}${wire('wash', !m.tripped && washing)}${wire('bat', !m.tripped && bat !== 0, bat < 0 ? 'dis' : '')}${wire('evf', !m.tripped && chargingEv)}${wire('evc', !m.tripped && chargingEv)}${wire('pv', !m.tripped && m.sun[s], 'solar')}
      ${pvHtml(m)}
      ${carHtml(m)}
      <g class="hs-trip-dark" aria-hidden="true">
        <rect x="42" y="294" width="128" height="106" rx="6"/>
        <rect x="200" y="294" width="174" height="148" rx="6"/>
        <rect x="42" y="138" width="150" height="72" rx="6" opacity=".45"/>
        <path class="hs-trip-bolt" d="M108 394l-14 22h11l-7 20 18-24h-11z"/>
      </g>
    </svg>`;
  }

  // ───────────────────────────── overlays (HTML buttons positioned over the SVG) ─────────────────────────────
  const W = 390;
  const Hh = 466;
  // overlay boxes are centre-anchored (translate -50%/-50%) so a min 44 px hit area grows around the node, not away from it
  const at = (x, y) => `left:${((x / W) * 100).toFixed(2)}%;top:${((y / Hh) * 100).toFixed(2)}%`;
  const pos = (x, y, w, h) => `${at(x, y)};width:${((w / W) * 100).toFixed(2)}%;height:${((h / Hh) * 100).toFixed(2)}%`;
  const node = (key, act, x, y, w, h, label, extra, inner, data) =>
    `<button type="button" class="hn hn-${key}${extra ? ' ' + extra : ''}" data-key="n-${key}" data-node="${key}" data-act="${act}"${data || ''} style="${pos(x, y, w, h)}" aria-label="${esc(label)}">${inner || ''}</button>`;

  function nodes(m) {
    const s = m.slot;
    const t = tier(m.price[s]);
    const brick = (kind) => A().brick(kind, { size: 's', decorative: true });
    const ghost = '<i class="plus" aria-hidden="true">+</i>';
    const evActive = evHere(m, s);
    const evBricks = evCount(m, s);
    const washing = m.sched.laundry === s;
    const slotWord = SLOT_NAME[s];
    const evOther = m.ev.filter((x) => x !== s).map((x) => x === null ? 'unassigned' : SLOT_NAME[x]).join(' and ');
    const evLabel = evActive
      ? `Electric car: ${evBricks} charging ${plural(evBricks, 'brick', 'bricks')} in the ${slotWord}. Tap to move another charge here.`
      : `Electric car: not charging in the ${slotWord}. Other charges: ${evOther}. Tap to move a charge here.`;
    const lbl = washing ? `Washing machine: the laundry runs in the ${slotWord}.` : `Washing machine: not running in the ${slotWord}. Tap to wash in the ${slotWord}.`;
    const batLabel = `Battery: ${m.soc[s]} of ${SOC_CAP} bricks after the ${slotWord}.`;
    const homeLabel = 'Home: kitchen, lights and heat pump always use 1 brick.';
    const pvLabel = m.sun[s] ? `Roof panels: sun power is on the street in the ${slotWord}.` : `Roof panels: no sun power on the street in the ${slotWord}.`;
    const hpLabel = 'Heat pump: keeps your home warm, a part of the 1 brick that your home always uses.';
    let h = '';
    h += node('pv', 'house:tip', 268, 83, 70, 52, pvLabel, m.sun[s] ? 'on' : '', '', ' data-tip="pv"');
    h += node('hp', 'house:tip', 160, 98, 70, 60, hpLabel, 'on', '', ' data-tip="hp"');
    h += node('home', 'house:tip', 184, 202, 120, 60, homeLabel, 'on', `<span class="hn-chip">${brick(t.k)}<b>Home 1</b></span>`, ' data-tip="home"');
    h += node('wash', 'house:laundry', 84, 366, 80, 84, lbl, washing ? 'on' : '', `<span class="hn-mark">${washing ? brick(t.k) : ghost}</span>`);
    h += node('bat', 'house:tip', 225, 320, 54, 70, batLabel, '', '', ' data-tip="bat"');
    h += node('ev', 'house:ev', 304, 422, 176, 76, evLabel, evActive ? 'on' : '', `<span class="hn-mark">${evActive ? `${brick(t.k)}${evBricks > 1 ? '<b>×2</b>' : ''}` : ghost}</span>`);
    const gs = m.tripped ? m.me.fuseTrip.attempt : m.grid[s];
    const fz = m.tripped ? 'bad' : gs >= m.fuse ? 'warn' : 'ok';
    h += node('cable', 'house:meter', 104, 438, 92, 46, `Street cable: ${gs} of ${m.fuse} bricks${m.tripped ? ', too much at once' : ''}. Tap to ${m.u.meter ? 'close' : 'open'} your meter box`, '',
      `<span class="hn-fuse ${fz}"><b aria-hidden="true">⚡</b>${gs}/${m.fuse}</span>`);
    return h;
  }

  /** How much the battery can take and give in this part of the day. It starts full, so it can only take what it gave before. */
  function room(m, s) {
    const gave = m.bat.slice(0, s).reduce((n, x) => n + Math.max(0, -x), 0);
    return { take: Math.min(SOC_CAP, gave), give: Math.min(SOC_CAP, 1 + evCount(m, s) + (m.sched.laundry === s ? 1 : 0)) };
  }
  const canBat = (m, s, v) => (v > 0 ? v <= room(m, s).take : -v <= room(m, s).give);

  // battery rocker: dedicated card below the house so it never overlaps the EV or washer on small phones
  function rockerHtml(m) {
    const s = m.slot;
    const now = m.bat[s];
    const after = m.soc[s];
    const dis = m.paused || m.tripped ? ' disabled' : '';
    const defs = [
      [2, 'Charge 2', '↓', 'Charge the battery by two bricks'],
      [1, 'Charge 1', '↓', 'Charge the battery by one brick'],
      [0, 'Off', '–', 'Do not use the battery'],
      [-1, 'Use 1', '↑', 'Use one battery brick'],
      [-2, 'Use 2', '↑', 'Use two battery bricks'],
    ];
    const seg = defs.map(([v, name, ic, aria]) => {
      const on = v === now;
      const no = !canBat(m, s, v); // still a button: a tap tells why not
      return `<button type="button" role="radio" aria-checked="${on}"${no ? ' aria-disabled="true"' : ''} class="hr-seg v${v < 0 ? 'n' : v > 0 ? '1' : '0'}${on ? ' is-on' : ''}${no ? ' is-no' : ''}" data-act="house:bat" data-v="${v}" data-key="bat${v}"${dis} aria-label="${esc(aria + (on ? ', selected' : '') + (no ? ', not possible now' : ''))}"><span class="ic" aria-hidden="true">${ic}</span><span>${name}</span></button>`;
    }).join('');
    const state = now > 0 ? 'Charging' : now < 0 ? 'Gives power' : 'Not used here';
    const bricks = [0, 1].map((i) => A().brick(i < after ? 'battery' : 'ghost', { size: 'xs', decorative: true })).join('');
    return `<div class="house-bat-card">
      <div class="hb-top">
        <span class="hb-ttl">🔋 Battery</span>
        <span class="house-soc-inline" role="img" aria-label="Battery holds ${after} of ${SOC_CAP} bricks after the ${esc(SLOT_NAME[s])}"><span class="bk">${bricks}</span><b>${after}/${SOC_CAP}</b></span>
        <span class="hr-cap" aria-hidden="true">${now > 0 ? '↓' : now < 0 ? '↑' : '–'} ${state}</span>
      </div>
      <div class="house-rocker" role="radiogroup" aria-label="Battery in the ${esc(SLOT_NAME[s])}: ${state}"><div class="hr-segs">${seg}</div></div>
    </div>`;
  }

  // battery state-of-charge: battery bricks (the unit of energy) next to the wall unit
  function batteryHud(m) {
    const s = m.slot;
    const after = m.soc[s];
    const bricks = [0, 1].map((i) => A().brick(i < after ? 'battery' : 'ghost', { size: 'xs', decorative: true })).join('');
    return `<div class="house-soc" style="${at(274, 318)}" role="img" aria-label="Battery holds ${after} of ${SOC_CAP} bricks after the ${esc(SLOT_NAME[s])}"><span class="bk">${bricks}</span><b>${after}/${SOC_CAP}</b></div>`;
  }

  function bubbleHtml(m) {
    const b = m.u.bubble;
    if (!b) return '';
    const place = { ev: [338, 388], wash: [96, 322], bat: [226, 270], pv: [250, 52], hp: [150, 62], home: [190, 170], meter: [178, 420] }[b.at] || [190, 200];
    const side = place[0] > 220 ? 'r' : place[0] < 130 ? 'l' : 'c';
    let chips = '';
    if (b.chips) {
      chips = `<div class="bub-chips">${b.chips.map((c) => (c.out
        ? `<button type="button" class="bub-chip is-out" data-act="house:takeOut" data-what="${c.out}" data-key="out">Take it out</button>`
        : `<button type="button" class="bub-chip" data-act="house:evMove" data-from="${c.from === null ? -1 : c.from}" data-key="c${c.from}" aria-label="Move the ${esc(c.from === null ? 'loose' : SLOT_NAME[c.from])} charge to the ${esc(SLOT_NAME[m.slot])}">${c.from === null ? '' : `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#gl-ic-${A().slotSky(c.from).ic}"/></svg>`}<b>${esc(c.from === null ? 'Not placed' : SLOT_NAME[c.from])}</b></button>`)).join('')}</div>`;
    }
    const close = b.chips ? '<button type="button" class="bub-x" data-act="house:closeTip" aria-label="Close">✕</button>' : '';
    return `<div class="house-bubble side-${side}" style="${at(place[0], place[1])}" role="status" data-key="bubble"><div class="bub-t">${esc(b.text)}</div>${chips}${close}</div>`;
  }

  function hintHtml(m) {
    const show = m.pub.level === 1 && !m.u.moved && !m.u.bubble && !m.paused && !m.locked;
    return show ? `<div class="house-finger" style="${at(318, 430)}" aria-hidden="true">👆</div>` : '';
  }

  function hemsPill(m) {
    const { on, allowed } = m.me.hems;
    if (!allowed) return '';
    return `<button type="button" class="house-pill${on ? ' is-on' : ''}" data-act="house:toHems" data-key="pill" aria-label="${on ? 'Your HEMS is on' : 'Your HEMS, the Home Energy Management System, is off. Tap to go to it'}">
      ${robot('rb-s')}<b>HEMS</b><em>${on ? 'ON' : 'OFF'}</em></button>`;
  }

  // little robot head: the HEMS
  function robot(cls) {
    return `<svg class="robot ${cls || ''}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 3v4" stroke="#3a4660" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="3" r="2" fill="#ff7a6a"/><rect x="5" y="7" width="22" height="18" rx="6" fill="#d7e2f4" stroke="#3a4660" stroke-width="2"/><rect x="2" y="13" width="3" height="6" rx="1.5" fill="#8ea6d2"/><rect x="27" y="13" width="3" height="6" rx="1.5" fill="#8ea6d2"/><g class="eyes" fill="#2a6bd6"><rect x="10" y="13" width="4" height="5" rx="1.5"/><rect x="18" y="13" width="4" height="5" rx="1.5"/></g><rect x="11" y="21" width="10" height="2" rx="1" fill="#3a4660"/></svg>`;
  }

  function stageHtml(m) {
    const s = m.slot;
    const cls = `house-stage${m.paused ? ' is-paused' : ''}${m.tripped ? ' is-tripped' : ''}${m.sun[s] ? ' is-sunny' : ''}`;
    return `<div class="${cls}" data-act="house:swipe" data-slot="${s}">
      ${houseSvg(m)}
      ${hemsPill(m)}
      ${m.sun[s] ? `<div class="house-sunnote" style="${at(10, 12)}" aria-hidden="true">☀ Sun power is<br>on the street</div>` : ''}
      ${nodes(m)}
      ${bubbleHtml(m)}
      ${hintHtml(m)}
      ${m.paused ? '<div class="house-paused" role="status">⏸ Paused</div>' : ''}
    </div>`;
  }

  // ───────────────────────────── summary strip (aria-live) ─────────────────────────────
  function summaryHtml(m) {
    const s = m.slot;
    const g = m.grid[s];
    const t = tier(m.price[s]);
    const bricks = g > 0 ? A().bricks(t.k, g, { size: 'xs', decorative: true }) : A().brick('ghost', { size: 'xs', decorative: true });
    return `<div class="house-sum"><span class="hsm-bricks" aria-hidden="true">${bricks}</span><span class="hsm-t" aria-live="polite" aria-atomic="true">${esc(summaryText(m))}${m.sun[s] ? '<span class="gl-sr">. Sun power is on the street</span>' : ''}</span></div>`;
  }

  // ───────────────────────────── the meter box (art 04) ─────────────────────────────
  function meterHtml(m) {
    const s = m.slot;
    const off = m.tripped;
    const g = m.grid[s];
    const val = off ? m.me.fuseTrip.attempt : g;
    const state = off ? 'TOO MUCH' : val >= m.fuse ? 'MAX' : 'SAFE';
    const dial = A().dial({
      min: 0, max: 4, value: val,
      label: off ? 'You wanted' : 'You use now',
      valueText: `${val}/${m.fuse}`,
      sublabel: state,
      size: 224,
      zones: [{ from: 0, to: 2.5, cls: 'ok', label: 'SAFE' }, { from: 2.5, to: 3.5, cls: 'warn', label: 'MAX' }, { from: 3.5, to: 4, cls: 'bad', label: 'TOO MUCH', short: 'OVER' }],
      ticks: [0, 1, 2, 3, 4],
    });
    const hasEv = evHere(m, s);
    const wash = m.sched.laundry === s;
    const dis = m.paused;
    const rk = (o) => A().rocker(Object.assign({ onLabel: 'ON', offLabel: 'OFF', disabled: dis }, o));
    const t = tier(m.price[s]);
    const flow = g > 0 ? `${A().bricks(t.k, g, { size: 's', decorative: true })}<span>${g} ${plural(g, 'brick', 'bricks')} at ${eur(m.price[s])}</span>` : `${A().brick('ghost', { size: 's', decorative: true })}<span>No bricks from the street</span>`;
    const inner = `
      <div class="hm-dial">${dial}</div>
      <div class="hm-groups">
        ${rk({ on: !off, label: 'Main switch', aria: `Main switch: ${off ? 'off' : 'on'}`, act: 'house:grp', data: { g: 0 }, cls: 'main' })}
        ${rk({ on: !off, label: 'Group 1: kitchen', aria: `Group 1, kitchen: ${off ? 'off' : 'on'}`, act: 'house:grp', data: { g: 1 } })}
        ${rk({ on: !off && hasEv, label: 'Group 2: car', aria: `Group 2, car charger: ${!off && hasEv ? 'on' : 'off'} in the ${SLOT_NAME[s]}`, act: 'house:grp', data: { g: 2 } })}
        ${rk({ on: !off && wash, label: 'Group 3: washing machine', aria: `Group 3, washing machine: ${!off && wash ? 'on' : 'off'} in the ${SLOT_NAME[s]}`, act: 'house:grp', data: { g: 3 } })}
      </div>
      <div class="hm-cable"><span class="gl-plaque dark s-s">Street cable</span><div class="hm-flow"><svg class="hm-wire" viewBox="0 0 120 10" aria-hidden="true" focusable="false"><path class="gl-flow" d="M2 5H118" style="stroke:${t.color};--spd:${Math.max(0.5, g || 0.5)}"/></svg><div class="hm-bricks">${flow}</div></div></div>
      <button type="button" class="btn hm-close" data-act="house:meter">Close</button>`;
    return A().panel(inner, { title: 'Your meter box', cls: `parch house-meter${off ? ' is-tripped' : ''}` });
  }

  // too much at once: the message stays until the main switch is on again (the one-shot effects fire from the render hook, once)
  function tripHtml(m) {
    if (!m.tripped) return '';
    return `<div class="house-coach is-bad" role="alert"><span class="hc-ic" aria-hidden="true">⚡</span><div><b>Too much at once in the ${esc(SLOT_NAME[m.me.fuseTrip.slot])}!</b> You wanted ${m.me.fuseTrip.attempt} bricks, and your fuse can take ${m.fuse}. So the power in your home went off. Your last change is cancelled.
      <button type="button" class="btn" data-act="house:resetFuse"${m.paused ? ' disabled' : ''}>Switch the power on again</button></div></div>`;
  }

  // ───────────────────────────── HEMS panel (art 04 bottom) ─────────────────────────────
  const HEMS_PLANS = [
    { id: 'bill', cls: 'p-price', title: 'Lowest bill', sub: 'Moves everything', quote: 'Lowest bill',
      icon: '<svg viewBox="0 0 40 32" aria-hidden="true" focusable="false"><rect x="3" y="7" width="26" height="16" rx="2" fill="#7ad07a" stroke="#1e5a2a" stroke-width="2"/><circle cx="16" cy="15" r="4" fill="#d9f5d4" stroke="#1e5a2a" stroke-width="1.5"/><circle cx="29" cy="21" r="9" fill="#f6d052" stroke="#7a5410" stroke-width="2"/><path d="M33.6 17.4A5 5 0 1 0 33.6 24.6M24.6 20H31.4M24.6 22.2H31.4" fill="none" stroke="#7a5410" stroke-width="1.9" stroke-linecap="round"/></svg>' },
    { id: 'battery', cls: 'p-self', title: 'Battery only', sub: 'Car and laundry stay', quote: 'Battery only',
      icon: '<svg viewBox="0 0 40 32" aria-hidden="true" focusable="false"><rect x="12" y="6" width="16" height="24" rx="3.5" fill="#fff" stroke="#17306a" stroke-width="2.2"/><rect x="16.5" y="2.5" width="7" height="4" rx="1.2" fill="#17306a"/><rect x="15" y="20" width="10" height="7" rx="1.5" fill="#36c84a"/><rect x="15" y="11" width="10" height="7" rx="1.5" fill="#36c84a"/></svg>' },
  ];

  /** A part of the day that looks cheaper than where the car or the laundry is now, but that is full. Without a word about it the HEMS looks stupid. */
  function fullAndCheaper(m) {
    if (m.me.hems.strategy === 'battery') return null;
    const cost = (s) => m.price[s] + (m.flag === s ? m.fee : 0);
    const mine = Math.max(...[...m.ev, m.sched.laundry].filter((s) => s !== null).map(cost));
    const cheaper = [0, 1, 2, 3].filter((s) => cost(s) < mine && m.left[s] === 0).sort((a, b) => cost(a) - cost(b));
    return cheaper.length ? cheaper[0] : null;
  }
  /** Every home has the same HEMS, so everybody likes the same hour. */
  function herdHtml(m) {
    const { on, total } = m.pub.hems;
    const s = m.me.hems.on ? fullAndCheaper(m) : null;
    if (s === null && on < 3) return '';
    const others = on >= 3 ? ` ${on} of ${total} homes let their HEMS choose, and they all like the same cheap hour.` : '';
    const text = s !== null ? `<b>Why not the ${SLOT_NAME[s]} at ${eur(m.price[s])}?</b> It is full: one more brick there makes it ${eur(GL.COST.gas)}.${others}`
      : `${on} of ${total} homes let their HEMS choose. They all like the same cheap hour, so it gets more expensive when they arrive!`;
    return `<div class="house-herd" role="note" data-key="herd">${robot('rb-m')}<p>${text}</p></div>`;
  }

  function hemsHtml(m) {
    const { on, strategy, last, allowed } = m.me.hems;
    if (!allowed) return `<div class="house-tomorrow">${robot('rb-m')}<span><b>Your HEMS arrives tomorrow,</b> the Home Energy Management System. Today you do it by hand.</span></div>`;
    const dis = m.paused || m.tripped;
    const cur = HEMS_PLANS.find((p) => p.id === strategy) || HEMS_PLANS[0];
    const did = last && on ? `<b>It chose:</b> ${esc(last.text)} <span class="hh-eur">${eur(last.from)} → ${eur(last.to)}</span>` : '';
    const status = on ? did || `“${esc(cur.quote)}” is on. It keeps looking, and moves only when that is really cheaper.` : 'It looks at every part of the day and also counts what your own bricks do to the price.';
    const chips = HEMS_PLANS.map((p) => `<button type="button" class="hm-preset ${p.cls}${on && strategy === p.id ? ' is-on' : ''}" data-act="house:hems" data-strategy="${p.id}" data-key="pre-${p.id}" aria-pressed="${on && strategy === p.id}"${dis ? ' disabled' : ''}>
        <span class="pi">${p.icon}</span><span class="pt"><b>${esc(p.title)}</b><small>${esc(p.sub)}</small></span></button>`).join('');
    return `<section class="house-hems" id="house-hems" aria-label="HEMS, your Home Energy Management System">
      <div class="hh-head"><span class="hh-bot">${robot('rb-l')}</span>
        <div class="hh-ttl"><b>HEMS</b><span>Home Energy Management System</span></div>
        ${A().rocker({ on, style: 'pill', label: '', aria: on ? 'HEMS: on. Tap to switch it off and keep this plan' : 'HEMS: off. Tap to switch it on', act: 'house:hemsToggle', disabled: dis, cls: 'hh-rk' })}</div>
      <div class="hh-chips" role="group" aria-label="What should your HEMS do?">${chips}</div>
      <p class="hh-status" aria-live="polite">${status}</p>
      ${herdHtml(m)}</section>`;
  }

  // ───────────────────────────── what your power costs: always on top, with the "I'm done" button ─────────────────────────────
  function savings(me) {
    const est = Math.round(me.est || 0);
    const habit = Math.round(me.habit || 0);
    const saved = habit > 0 ? Math.round(((habit - est) / habit) * 100) : 0;
    return { est, habit, saved, badge: `<span class="hb-badge ${saved > 0 ? 'good' : saved < 0 ? 'bad' : ''}">${saved > 0 ? '−' + saved : saved < 0 ? '+' + -saved : '±0'}%</span>` };
  }
  function billHtml(m) {
    const { est, habit, saved, badge } = savings(m.me);
    const done = m.locked;
    const short = [0, 1, 2, 3].filter((s) => m.grid[s] && m.price[s] > GL.COST.gas).map((s) => SLOT_NAME[s]); // not my fault: the producers still have to offer gas
    const why = m.tripped || !short.length ? '' : `<p class="hb-why">Not enough gas for the ${short.join(' and ')} yet: ${eur(GL.COST.import)} per brick.</p>`;
    const now = m.tripped ? '<span class="hb-cap">Your fuse is off</span><b class="hb-off">No power</b>'
      : `<span class="hb-cap">Costs you now <em>· habit ${eur(habit)}</em></span><span class="hb-now">${A().coin(String(est), { size: 'l' })}${badge}</span>`;
    return `<section class="house-bill" aria-label="What your power costs today">
      <div class="hb-row">
        <div class="hb-main">${now}</div>
        <button type="button" class="cm-lock-btn${done ? ' is-done' : ''}" data-act="${done ? 'unlock' : 'lock'}"${m.tripped ? ' disabled' : ''}>${done ? '✅ Done' : '✓ I’m done'}</button>
      </div>
      <div class="hb-meter" role="img" aria-label="${saved >= 0 ? `${saved} percent cheaper` : `${-saved} percent more expensive`} than the old habit"><i style="width:${m.tripped ? 0 : Math.max(0, Math.min(100, saved))}%"></i></div>${why}
    </section>`;
  }

  // ───────────────────────────── PLAN ─────────────────────────────
  function resetUi(u, lvl) {
    Object.keys(u).forEach((k) => delete u[k]);
    u.lvl = lvl;
    u.slot = 2;
    u.trip = null;
  }

  function dockHtml(m) {
    const s = m.slot;
    const evOn = evHere(m, s);
    const washOn = m.sched.laundry === s;
    const eff = m.bat[s];
    const batTxt = eff > 0 ? 'Charging' : eff < 0 ? 'Gives' : 'Off';
    return `<div class="house-dock" role="group" aria-label="Quick appliance controls for ${SLOT_NAME[s]}">
      <button type="button" class="house-dock-btn${evOn ? ' is-on' : ''}" data-act="house:ev"><span>🚗 Car</span><small>${evOn ? 'On' : 'Move'}</small></button>
      <button type="button" class="house-dock-btn${washOn ? ' is-on' : ''}" data-act="house:laundry"><span>🧺 Wash</span><small>${washOn ? 'On' : 'Move'}</small></button>
      <button type="button" class="house-dock-btn${eff !== 0 ? ' is-on' : ''}" data-act="house:batCycle"><span>🔋 Battery</span><small>${batTxt}</small></button>
      <button type="button" class="house-dock-btn" data-act="house:meter" aria-expanded="${!!m.u.meter}"><span>⚡ Fuse</span><small>${m.grid[s]} of ${m.fuse}</small></button>
    </div>`;
  }

  function plan(ctx) {
    const { pub, me } = ctx;
    const u = ctx.ui;
    if (u.lvl !== `${pub.level}:${pub.dayNo}`) resetUi(u, `${pub.level}:${pub.dayNo}`);
    if (u.pend && !waiting(u, me)) { // the server has answered
      if (u.fb && !sameSched(u.pend.from[0], me.sched)) u.fb.ready = true;
      const less = [0, 1, 2, 3].filter((s) => Math.abs(me.sched.bat[s]) < Math.abs(u.pend.sched.bat[s]));
      if (less.length && !me.hems.on && !me.fuseTrip) say(ctx, 'bat', `The battery holds ${SOC_CAP} bricks, so it does less in the ${less.map((s) => SLOT_NAME[s]).join(' and ')} now.`, 5000);
      u.pend = null;
    }
    const m = model(ctx);
    const loose = m.ev.includes(null) || m.sched.laundry === null;
    const auto = m.me.hems.allowed ? hemsHtml(m) : '';
    return `<section class="house" data-slot="${m.slot}" aria-label="Your home">
      ${GL.parts.weather(pub, pub.flag == null ? '' : `<span>🚩 ${esc(SLOTS[pub.flag])} +€${pub.fee} per brick</span>`)}
      ${pub.quiet ? '<div class="house-quiet" role="status">⏳ Now you can only make changes that keep the price low.</div>' : ''}
      ${tripHtml(m)}
      ${billHtml(m)}
      ${auto}
      ${loose ? '<div class="house-coach" role="status">Something has no place yet. When the time is up it gets the cheapest safe place.</div>' : me.autoAllocated ? '<div class="house-coach" role="status">Something was placed for you.</div>' : ''}
      ${tabsHtml(m)}
      <div role="tabpanel" id="house-panel" aria-labelledby="house-tab-${m.slot}" class="house-panel">
        ${m.tripped ? '' : summaryHtml(m)}
        ${stageHtml(m)}
        ${m.tripped ? '' : dockHtml(m)}
        ${m.u.meter ? meterHtml(m) : ''}
        ${rockerHtml(m)}
      </div>
      ${auto ? '' : hemsHtml(m)}
    </section>`;
  }

  // ───────────────────────────── CLEARING ─────────────────────────────
  function clearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const p = me.plan;
    const { est, habit, saved, badge } = savings(me);
    const rows = [0, 1, 2, 3].map((s) => {
      const g = p.grid[s];
      const each = m.price[s] + (pub.flag === s ? pub.fee : 0);
      const sk = A().slotSky(s);
      const bricks = g > 0 ? A().bricks(tier(m.price[s]).k, g, { size: 's', decorative: true }) : A().brick('ghost', { size: 's', decorative: true });
      return `<div class="hc-row" data-key="r${s}">
        <span class="hc-sky sk-${s}" role="img" aria-label="${SLOTS[s]}"><svg viewBox="194 0 66 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#gl-sky-${s}" width="300" height="60"/></svg><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#gl-ic-${sk.ic}"/></svg><b>${SLOTS[s]}</b></span>
        <span class="hc-calc" aria-label="${g} ${plural(g, 'brick', 'bricks')} times ${eur(each)}"><span class="hc-bricks">${bricks}</span><i aria-hidden="true">×</i>${ui.priceChip(m.price[s])}${pub.flag === s && g ? `<span class="hc-fee">🚩 +€${pub.fee}</span>` : ''}</span>
        <span class="hc-sum"><i aria-hidden="true">=</i>${A().coin(String(g * each), { size: 'm' })}</span>
      </div>`;
    }).join('');
    const used = -p.bat.filter((x) => x < 0).reduce((a, x) => a + x, 0);
    const bat = used ? `Your battery gave ${used} ${plural(used, 'brick', 'bricks')} back to your home.` : 'You did not use your battery. It can help in an expensive part of the day!';
    const yesterday = me.past && me.past.length > 1 ? me.past[0] : null;
    const y = yesterday && Math.round(((yesterday.habit - yesterday.bill) / yesterday.habit) * 100);
    const hero = saved > 0 ? ['good', '🎉', `${saved}% cheaper than the old habit!`] : saved < 0 ? ['bad', '🤔', `${-saved}% more expensive than the old habit.`] : ['', '🏠', 'Just as expensive as the old habit.'];
    return `<section class="house house-clear" aria-label="What your power cost">
      ${GL.parts.weather(pub)}
      <div class="hc-hero ${hero[0]}" role="status"><span class="hc-medal" aria-hidden="true">${hero[1]}</span><div><b>${hero[2]}</b><span>Old habit: ${eur(habit)}${yesterday ? `. Yesterday, with other weather: ${y >= 0 ? `${y}% cheaper` : `${-y}% more expensive`}` : ''}</span></div></div>
      <div class="hc-card"><div class="hc-head">${A().plaque('Your power today')}</div>
        <div class="hc-rows">${rows}</div>
        <div class="hc-total"><b>Total</b><span class="hc-tot">${A().coin(String(est), { size: 'l' })}</span>${badge}</div>
        ${GL.kit.moneyNote()}
      </div>
      <div class="hc-bat"><span class="bk">${[0, 1].map((i) => A().brick(i < used ? 'battery' : 'ghost', { size: 's', decorative: true })).join('')}</span><div><b>${esc(bat)}</b>${me.hems.on ? '<span>Your HEMS planned this day.</span>' : ''}</div></div>
      ${GL.kit.waiting(pub.dayNo === 0 ? 'Next: day 2, with other weather…' : 'Next: your result…')}
    </section>`;
  }

  // ───────────────────────────── actions ─────────────────────────────
  const FEEDBACK_MS = 3000;
  // A change is on its way to the server. The screen always shows what the server knows; the plan on its way (u.pend.sched) is only used to
  // build the next message, so two quick taps do not undo each other. A "no" of the server throws it away (player.js).
  const waiting = (u, me) => !!u.pend && Date.now() < u.pend.until && !sameSched(u.pend.sched, me.sched) && u.pend.from.some((x) => sameSched(x, me.sched));
  const curSched = (ctx) => copySched(waiting(ctx.ui, ctx.me) ? ctx.ui.pend.sched : ctx.me.sched);
  // THE one place a plan leaves the phone: exactly one 'sched' message per intended change
  function sendSched(ctx, next, node) {
    const u = ctx.ui;
    next = copySched(next);
    ctx.send({ t: 'sched', ev0: next.ev[0], ev1: next.ev[1], laundry: next.laundry, bat: next.bat.slice() });
    u.pend = { sched: next, from: waiting(u, ctx.me) ? [...u.pend.from, u.pend.sched] : [copySched(ctx.me.sched)], until: Date.now() + 2500 };
    u.moved = true;
    u.fb = { est0: ctx.me.est, node: node || null, at: Date.now(), ready: false };
    ctx.S.coachOff = `${ctx.pub.phase}:${ctx.pub.level}:${ctx.pub.dayNo}`; // the first tip has done its job
    if (GL.sfx) GL.sfx.play('click');
    if (GL.fx) GL.fx.haptic('tap');
  }
  function say(ctx, at, text, ms, chips) {
    const u = ctx.ui;
    const id = Date.now();
    u.bubble = { at, text, chips: chips || null, id };
    if (!chips) setTimeout(() => { if (u.bubble && u.bubble.id === id) { u.bubble = null; ctx.rerender(); } }, ms || 3600);
  }
  const phaseOk = (ctx) => ctx.pub && ctx.pub.phase === 'PLAN' && ctx.me && ctx.me.sched && !ctx.me.fuseTrip && !ctx.pub.paused;

  const TIPS = {
    pv: (m) => (m.sun[m.slot] ? `Sun power is on the street in the ${SLOT_NAME[m.slot]}. That is why it is cheap.` : `No sun power on the street in the ${SLOT_NAME[m.slot]}.`),
    hp: () => 'The heat pump keeps your home warm. It is a part of the 1 brick that your home always uses.',
    home: () => 'Your home always needs 1 brick: lights, fridge and cooking.',
    bat: (m) => `Your battery holds ${m.soc[m.slot]} of ${SOC_CAP} bricks after the ${SLOT_NAME[m.slot]}. Use the switch below it.`,
  };

  Object.assign(GL.actions, {
    'house:slot'(d, ctx) {
      const u = ctx.ui;
      u.slot = clampSlot(d.slot);
      u.bubble = null;
      if (GL.sfx) GL.sfx.play('click');
    },
    'house:tip'(d, ctx) {
      const f = TIPS[d.tip];
      if (!f) return false;
      say(ctx, d.tip, f(model(ctx)), 3800);
    },
    'house:closeTip'(d, ctx) { ctx.ui.bubble = null; },
    'house:resetFuse'(d, ctx) {
      if (ctx.pub.phase === 'PLAN' && !ctx.pub.paused && ctx.me.fuseTrip) ctx.send({ t: 'fuse:reset' });
    },
    // the meter box is a big picture: it opens when you ask for it
    'house:meter'(d, ctx) {
      ctx.ui.meter = !ctx.ui.meter;
      if (GL.sfx) GL.sfx.play('click');
      if (ctx.ui.meter) setTimeout(() => {
        const el = document.querySelector('.house-meter');
        if (el) el.scrollIntoView({ behavior: GL.fx && GL.fx.reduced() ? 'auto' : 'smooth', block: 'center' });
      }, 60);
    },
    'house:toHems'() {
      const el = document.getElementById('house-hems');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: GL.fx && GL.fx.reduced() ? 'auto' : 'smooth', block: 'center' });
      return false;
    },
    'house:laundry'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const u = ctx.ui;
      const s = clampSlot(u.slot);
      const cur = curSched(ctx);
      if (cur.laundry === s) {
        if (u.bubble && u.bubble.chips) { u.bubble = null; return; }
        say(ctx, 'wash', 'The laundry is here. Pick another part of the day to move it.', 0, [{ out: 'wash' }]);
        return;
      }
      u.bubble = null;
      cur.laundry = s;
      sendSched(ctx, cur, 'wash');
    },
    'house:ev'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const u = ctx.ui;
      const s = clampSlot(u.slot);
      const cur = curSched(ctx);
      if (u.bubble && u.bubble.chips) { u.bubble = null; return; } // tap the car again = close the chooser
      const chips = [...new Set(cur.ev.filter((x) => x !== s))].sort((a, b) => a - b).map((x) => ({ from: x }));
      const here = cur.ev.includes(s);
      say(ctx, 'ev', chips.length ? (here ? 'One brick charges here. Move the other one here too?' : 'Which charge do you move here?') : 'Both charges are here. Pick another part of the day to move them.', 0, here ? [...chips, { out: 'ev' }] : chips);
    },
    'house:evMove'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const u = ctx.ui;
      const s = clampSlot(u.slot);
      const from = Number(d.from) === -1 ? null : clampSlot(d.from);
      const cur = curSched(ctx);
      const i = cur.ev.indexOf(from);
      u.bubble = null;
      if (i < 0 || from === s) return;
      cur.ev[i] = s;
      sendSched(ctx, cur, 'ev');
    },
    // a load without a place gets the cheapest safe one when the time is up
    'house:takeOut'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const s = clampSlot(ctx.ui.slot);
      const cur = curSched(ctx);
      ctx.ui.bubble = null;
      if (d.what === 'wash' && cur.laundry === s) cur.laundry = null;
      else if (d.what === 'ev' && cur.ev.includes(s)) cur.ev[cur.ev.indexOf(s)] = null;
      else return;
      sendSched(ctx, cur, d.what);
    },
    'house:bat'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const u = ctx.ui;
      const s = clampSlot(u.slot);
      const v = Math.max(-2, Math.min(2, Number(d.v) | 0));
      const cur = curSched(ctx);
      if (cur.bat[s] === v) {
        say(ctx, 'bat', v === 0 ? 'The battery is already off here.' : v > 0 ? 'Already charging here.' : 'Already powering the house here.', 2600);
        return;
      }
      const m = model(ctx);
      if (!canBat(m, s, v)) {
        say(ctx, 'bat', v < 0 ? `Your home uses only ${m.grid[s] - m.bat[s]} brick in the ${SLOT_NAME[s]}.` : room(m, s).take ? 'There is only room for one brick here.' : 'The battery is still full here. Use it earlier in the day first.', 3600);
        return;
      }
      u.bubble = null;
      cur.bat[s] = v;
      sendSched(ctx, cur, 'bat');
    },
    'house:batCycle'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const u = ctx.ui;
      const s = clampSlot(u.slot);
      const cur = curSched(ctx);
      const order = [0, -1, -2, 1, 2].filter((v) => canBat(model(ctx), s, v));
      const next = order[(order.indexOf(cur.bat[s]) + 1) % order.length];
      u.bubble = null;
      cur.bat[s] = next;
      sendSched(ctx, cur, 'bat');
    },
    'house:grp'(d, ctx) {
      // the switches of the meter box are shortcuts to the same actions
      const g = Number(d.g);
      if (g === 0 && ctx.me.fuseTrip) return GL.actions['house:resetFuse'](d, ctx);
      if (g === 2) return GL.actions['house:ev'](d, ctx);
      if (g === 3) return GL.actions['house:laundry'](d, ctx);
      const m = model(ctx);
      say(ctx, 'meter', g === 1 ? 'Kitchen and home always need 1 brick.' : `The main switch is on. With more than ${m.fuse} bricks at once it goes off.`, 3800);
    },
    'house:hemsToggle'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      setHems(ctx, !ctx.me.hems.on, ctx.me.hems.strategy);
    },
    'house:hems'(d, ctx) {
      if (!phaseOk(ctx)) return false;
      const { on, strategy } = ctx.me.hems;
      if (on && strategy === d.strategy) return false;
      setHems(ctx, true, d.strategy);
    },
    // swipe left / right on the house = next / previous time slot (object form: pointer events, never a click)
    'house:swipe': {
      pointerdown(d, ctx, ev) {
        ctx.ui.sw = { x: ev.clientX, y: ev.clientY, t: Date.now() };
        return false;
      },
      pointerup(d, ctx, ev) {
        const u = ctx.ui;
        const sw = u.sw;
        u.sw = null;
        if (!sw) return false;
        const dx = ev.clientX - sw.x;
        const dy = ev.clientY - sw.y;
        if (Math.abs(dx) < 56 || Math.abs(dy) > 44 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - sw.t > 900) return false;
        const next = clampSlot((u.slot == null ? 2 : u.slot) + (dx < 0 ? 1 : -1));
        if (next === u.slot) return false;
        u.slot = next;
        u.bubble = null;
        if (GL.sfx) GL.sfx.play('click');
      },
    },
  });

  /** The HEMS runs on the server. The phone switches it, and shows how much its first move saved. */
  function setHems(ctx, on, strategy) {
    ctx.send({ t: 'hems', on, strategy });
    ctx.S.coachOff = `${ctx.pub.phase}:${ctx.pub.level}:${ctx.pub.dayNo}`;
    ctx.ui.bubble = null;
    ctx.ui.moved = true;
    if (on) ctx.ui.fb = { est0: ctx.me.est, node: null, at: Date.now(), hems: ctx.me.hems.on ? -1 : 0 };
    if (GL.sfx) GL.sfx.play(on ? 'ding' : 'click');
    if (GL.fx) GL.fx.haptic('tap');
  }

  // ───────────────────────────── post-render effects (once per transition, never per broadcast) ─────────────────────────────
  function mine() {
    const S = GL.player && GL.player.S;
    return S ? S.ui.household || (S.ui.household = {}) : null;
  }
  GL.onRender((rootEl, ctx) => {
    try {
      const S = GL.player && GL.player.S;
      if (!S || !S.pub || !S.me || S.me.role !== 'HOUSEHOLD' || S.pub.phase !== 'PLAN' || !S.me.plan) return;
      const u = mine();
      if (!u) return;
      // keyboard: roving tabindex + arrow keys on the slot tabs (installed once)
      const tabs = rootEl.querySelector('.house-tabs');
      if (tabs && !tabs.dataset.kb) {
        tabs.dataset.kb = '1';
        tabs.addEventListener('keydown', (e) => {
          const keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'h', End: 'e' };
          if (!(e.key in keys)) return;
          const cur = Number(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.slot);
          let n = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : clampSlot((Number.isFinite(cur) ? cur : 2) + keys[e.key]);
          const b = tabs.querySelector(`[data-slot="${n}"]`);
          if (b) { e.preventDefault(); b.click(); setTimeout(() => { const nb = rootEl.querySelector(`#house-tab-${n}`); if (nb) nb.focus(); }, 0); }
        });
      }
      // coin feedback: how much my own tap moved the bill (fires once, only for my own action)
      if (u.fb && u.fb.hems != null && S.me.hems.on && S.me.est !== u.fb.est0) u.fb.ready = true;
      if (u.fb && u.fb.ready) {
        const fb = u.fb;
        u.fb = null;
        const d = Math.round((fb.est0 || 0) - (S.me.est || 0));
        if (Math.abs(d) >= 1 && Date.now() - fb.at < FEEDBACK_MS) {
          const anchor = (fb.node && rootEl.querySelector(`[data-node="${fb.node}"]`)) || rootEl.querySelector('.house-bill');
          if (GL.fx && anchor) GL.fx.coin(anchor, GL.signed(d), d > 0, { sound: true });
        }
      } else if (u.fb && Date.now() - u.fb.at > FEEDBACK_MS) u.fb = null;
      // too much at once: fires once, at that moment
      if (S.me.fuseTrip) u.pend = null;
      const trip = S.me.fuseTrip ? S.me.fuseTrip.slot : null;
      const fresh = trip !== null && u.trip === null;
      u.trip = trip;
      if (fresh) tripFx(rootEl, u, trip);
    } catch (err) {
      console.error('[house onRender]', err);
    }
  });

  function tripFx(rootEl, u, slot) {
    if (u.slot !== slot) {
      u.slot = slot; // show the part of the day with too many bricks
      if (GL.player) GL.player.rerender();
      setTimeout(() => tripFx(rootEl, Object.assign(u, { slot }), slot), 60); // run the effects on the new drawing
      return;
    }
    const panel = rootEl.querySelector('.house-meter');
    const stage = rootEl.querySelector('.house-stage');
    if (GL.sfx) GL.sfx.play('zap');
    if (GL.fx) {
      if (stage) GL.fx.shake(stage, { kind: 'trip' });
      if (panel) GL.fx.shake(panel, { kind: 'trip' });
      const cable = rootEl.querySelector('.hn-cable') || (panel && (panel.querySelector('.gl-dial svg') || panel));
      if (cable) GL.fx.burst(cable, 'fuse');
      GL.fx.haptic('trip');
    }
    if (panel) {
      panel.classList.remove('hm-trip-now');
      void panel.offsetWidth;
      panel.classList.add('hm-trip-now');
    }
    const first = rootEl.querySelector('.house-coach.is-bad');
    if (first) first.scrollIntoView({ behavior: GL.fx && GL.fx.reduced() ? 'auto' : 'smooth', block: 'center' }); // the message has the only button that helps
  }

  GL.views.household = { plan, clearing };
})();
