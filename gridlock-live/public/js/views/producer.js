// Producer, Level 1: how much gas stands ready (PLAN) and what was sold (CLEARING). The "Generation Fleet Control Yard".
// The screens of Levels 2, 3 and 4 are in level2.js, level3.js and level4.js.
//
//   GL.views.producer = { plan, clearing }
//   GL.actions['yard:slot' | 'yard:gas' | 'yard:autofit']      tap handlers (one WebSocket message per tap, never auto-resent)
//   ctx.ui (S.ui.producer) keeps slot, slotKey and opt (optimistic gas lever while the server echo is in flight) - never in the DOM
//
// Every number comes from the server: me.fleet, me.gas, me.share (an equal share of the gas that is needed now), me.prov.acc (what
// would be sold now), pub.market{price, demand, renew, gasCommitted, stacks}.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const ui = GL.ui;
  const A = () => GL.art;

  const SHORT = ['Night', 'Morn', 'Aft', 'Eve'];
  const STANDBY = 20; // € per lit-but-unused gas brick (printed on the plaque; the server charges it)
  const WIND_RUN = 10;
  const IMPORT = 100;
  const GAS_RUN = 70; // fuel of one gas brick
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const slotOf = (v, d) => (Number.isInteger(+v) && v !== '' && v != null ? clamp(+v, 0, 3) : d == null ? 2 : d);
  const OPT_MS = 1300; // how long an optimistic lever position may outlive a missing server echo

  // ═════════════════════════════════════ shared SVG defs (own sprite, injected once like art.js does) ═════════════════════════════════════
  const DEFS = `<svg id="yd-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <linearGradient id="yd-g-grass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a6dc58"/><stop offset=".55" stop-color="#6fb73a"/><stop offset="1" stop-color="#4a8f2a"/></linearGradient>
    <linearGradient id="yd-g-soil-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5526"/><stop offset="1" stop-color="#4e2c12"/></linearGradient>
    <linearGradient id="yd-g-soil-r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a4020"/><stop offset="1" stop-color="#37200d"/></linearGradient>
    <linearGradient id="yd-g-panel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4aa0ff"/><stop offset=".6" stop-color="#1f5fc4"/><stop offset="1" stop-color="#143c8c"/></linearGradient>
    <linearGradient id="yd-g-panel-off" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a3a68"/><stop offset="1" stop-color="#111a3a"/></linearGradient>
    <linearGradient id="yd-g-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".42" stop-color="#fff" stop-opacity=".12"/><stop offset=".43" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <pattern id="yd-cells" width="8.67" height="8.67" patternUnits="userSpaceOnUse"><path d="M8.67 0H0V8.67" fill="none" stroke="#d6e8ff" stroke-opacity=".62" stroke-width=".7"/></pattern>
    <linearGradient id="yd-g-tower" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9c6d8"/></linearGradient>
    <linearGradient id="yd-g-boiler" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1c2028"/><stop offset=".3" stop-color="#7a8494"/><stop offset=".55" stop-color="#3a414d"/><stop offset="1" stop-color="#14171d"/></linearGradient>
    <linearGradient id="yd-g-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8d97a8"/><stop offset="1" stop-color="#454c59"/></linearGradient>
    <linearGradient id="yd-g-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dc8e"/><stop offset=".5" stop-color="#c9a24a"/><stop offset="1" stop-color="#7a5a1c"/></linearGradient>
    <linearGradient id="yd-g-flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe46a"/><stop offset=".5" stop-color="#ff9a1f"/><stop offset="1" stop-color="#e8431a"/></linearGradient>
    <radialGradient id="yd-g-glow" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#ffd27a" stop-opacity=".95"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
    <radialGradient id="yd-g-halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb347" stop-opacity=".85"/><stop offset=".6" stop-color="#ff7a1a" stop-opacity=".4"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
    <radialGradient id="yd-g-moon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#cfdcff" stop-opacity=".4"/><stop offset="1" stop-color="#9fb4ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="yd-g-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3a8" stop-opacity=".95"/><stop offset=".45" stop-color="#ffd23a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd23a" stop-opacity="0"/></radialGradient>
    <pattern id="yd-brick" width="14" height="9" patternUnits="userSpaceOnUse"><rect width="14" height="9" fill="#b5532e"/><path d="M0 4.5H14M7 0V4.5M0 4.5V9M14 4.5V9" stroke="#5e2a16" stroke-width="1.1" fill="none"/><rect width="14" height="2" fill="#fff" opacity=".07"/></pattern>
    <symbol id="yd-flame" viewBox="0 0 20 28"><path d="M10 1C12 8 18 11 17 18C16.5 23 13.5 27 10 27C6.5 27 3.5 23 3 18C2.5 14 5 11.5 6.5 8C7.5 10 8.5 11 10 11C9 7 9 4 10 1Z" fill="url(#yd-g-flame)"/><path d="M10 15C12 18 14 19 13.5 22C13 24.5 11.5 26 10 26C8.5 26 7 24.5 6.8 22.5C6.5 19.5 9 18 10 15Z" fill="#fff3b4"/></symbol>
    <symbol id="yd-i-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M6.5 12.6l3.7 3.7 7.3-8" fill="none" stroke="#06210f" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></symbol>
    <symbol id="yd-i-warn" viewBox="0 0 24 24"><path d="M12 2.4L23 21.2H1Z" fill="currentColor" stroke="#2b1d05" stroke-width="1.2" stroke-linejoin="round"/><path d="M12 9v6" stroke="#2b1d05" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18" r="1.5" fill="#2b1d05"/></symbol>
    <symbol id="yd-i-idle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><path d="M7 7.5h6l-6 6h6M14.5 13h4l-4 4.2h4" fill="none" stroke="#1b1204" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  </defs></svg>`;
  function inject() {
    if (document.getElementById('yd-sprite')) return;
    const host = document.body || document.documentElement;
    if (host) host.insertAdjacentHTML('afterbegin', DEFS);
  }
  inject();
  if (!document.getElementById('yd-sprite')) document.addEventListener('DOMContentLoaded', inject);

  // tiny inline icons (decorative: the words next to them carry the meaning)
  const ico = (name, cls) => `<svg class="yd-i ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#yd-i-${name}"/></svg>`;
  const tech = (name, px) => A().icon(name, { size: px || 16, cls: 'yd-t t-' + name });

  // ═════════════════════════════════════ data model (everything from pub / me) ═════════════════════════════════════
  function model(ctx) {
    const { pub, me, ui: u } = ctx;
    const m = pub.market;
    const final = !!m.final;
    const opt = u.opt;
    if (opt && (Date.now() - opt.at > OPT_MS || !opt.from.includes(me.gas[opt.slot]))) u.opt = null; // the server has caught up with the last tap, or never will
    const acc = me.prov.acc;
    const slots = [0, 1, 2, 3].map((s) => {
      const fl = { solar: me.fleet.solar[s] | 0, wind: me.fleet.wind[s] | 0, gas: me.fleet.gas[s] | 0 };
      const gasSrv = me.gas[s] | 0;
      const need = Math.max(0, m.demand[s] - m.renew[s]); // what sun and wind cannot do, for the whole town
      const offered = m.gasCommitted[s];
      const sold = { solar: acc.solar[s] | 0, wind: acc.wind[s] | 0, gas: acc.gas[s] | 0 };
      return {
        s, fl, gasSrv, sold, need, offered,
        gas: u.opt && u.opt.slot === s ? u.opt.n : gasSrv,
        missing: Math.max(0, need - offered), extra: Math.max(0, offered - need),
        imp: m.stacks[s].import | 0, idle: Math.max(0, gasSrv - sold.gas), share: me.share[s],
        price: m.price[s], demand: m.demand[s], renew: m.renew[s],
      };
    });
    const gasEur = sum(slots.map((t) => t.sold.gas * (t.price - GAS_RUN) - t.idle * STANDBY));
    return { slots, final, gasEur, tot: { solar: sum(me.fleet.solar), wind: sum(me.fleet.wind), gas: sum(me.fleet.gas) } };
  }

  // the part of the day that the player looks at: once per day pick the one that needs attention, then it is theirs
  function pickSlot(ctx, M) {
    const u = ctx.ui;
    const key = `${ctx.level}:${ctx.pub.dayNo}:${ctx.phase}`;
    if (u.slot == null || u.slotKey !== key) {
      const score = (t) => (M.final ? t.imp + t.idle : t.missing) * 4 + (t.idle ? 2 : 0);
      const best = M.slots.slice().sort((a, b) => score(b) - score(a))[0];
      u.slot = score(best) > 0 ? best.s : 3;
      u.slotKey = key;
    }
    return (u.slot = slotOf(u.slot));
  }

  // one line per part of the day: gas is missing / gas for nobody / exactly enough
  function statusOf(t, final) {
    if (t.missing) return { k: 'need', ic: 'warn', text: final ? `${plural(t.missing, 'brick')} came from abroad, for €${IMPORT}` : `Still ${plural(t.missing, 'brick')} of gas missing. From abroad it costs €${IMPORT}` };
    if (t.extra) return { k: 'idle', ic: 'idle', text: final ? `${plural(t.extra, 'gas brick')} stood ready for nobody` : `${plural(t.extra, 'gas brick')} too many. Nobody buys those` };
    return { k: 'ok', ic: 'check', text: t.need ? 'Exactly enough gas' : 'Sun and wind are enough. No gas needed' };
  }

  // ═════════════════════════════════════ little builders ═════════════════════════════════════
  // up to `cap` cubes, then "+n" so a 30-brick fleet never explodes the DOM; the real number is always in the aria-label
  function run(kind, n, o) {
    o = o || {};
    n = Math.max(0, n | 0);
    const cap = o.cap || 5;
    const size = o.size || 's';
    const shown = Math.min(n, cap);
    const label = o.label || `${n} ${kind} brick${n === 1 ? '' : 's'}`;
    let h = '';
    for (let i = 0; i < shown; i++) h += A().brick(kind, { size, decorative: true, cls: o.cls, anim: o.anim });
    if (n > shown) h += `<b class="yd-more">+${n - shown}</b>`;
    return `<span class="yd-run" role="img" aria-label="${esc(label)}">${h}</span>`;
  }
  // green + / red − / plain gold for exactly zero (a green "±€0" would look like a win)
  const money = (n, size) => (Math.round(n || 0) === 0 ? A().coin(eur(0), { kind: 'plain', size }) : A().coin(signed(n), { kind: n < 0 ? 'minus' : 'plus', size }));
  const ghosts = (n, size) => `<span class="yd-run" aria-hidden="true">${A().bricks('ghost', n, { size: size || 's', decorative: true })}</span>`;

  // ═════════════════════════════════════ the diorama scenes (inline SVG, 2:1 isometric) ═════════════════════════════════════
  // iso helpers for the park island: (u,v) ground coordinates -> screen.  N(180,52) E(352,138) S(180,224) W(8,138)
  const ISO = 'matrix(1 .5 -1 .5 180 52)';
  const ISLAND = `<ellipse cx="180" cy="196" rx="176" ry="58" fill="#02060f" opacity=".5"/><path d="M8 138L180 224V238L8 152Z" fill="url(#yd-g-soil-l)"/><path d="M352 138L180 224V238L352 152Z" fill="url(#yd-g-soil-r)"/>
    <path d="M180 52L352 138L180 224L8 138Z" fill="url(#yd-g-grass)"/>
    <path d="M180 52L352 138L180 224L8 138Z" fill="none" stroke="#e2f8a8" stroke-opacity=".6" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M26 138L180 215L334 138" fill="none" stroke="#2f6a1a" stroke-opacity=".28" stroke-width="10" stroke-linejoin="round" stroke-linecap="round" transform="translate(0 -3)"/>
    <g fill="#2f7a1f" opacity=".7"><ellipse cx="214" cy="74" rx="14" ry="6"/><ellipse cx="236" cy="68" rx="9" ry="4.5"/><ellipse cx="100" cy="150" rx="0" ry="0"/><ellipse cx="46" cy="150" rx="10" ry="4.5"/><ellipse cx="318" cy="150" rx="12" ry="5"/><ellipse cx="300" cy="162" rx="7" ry="3"/></g>
    <g fill="#3f9a28" opacity=".8"><ellipse cx="210" cy="72" rx="9" ry="4"/><ellipse cx="238" cy="66" rx="6" ry="3"/><ellipse cx="316" cy="148" rx="8" ry="3.4"/><ellipse cx="44" cy="148" rx="6" ry="3"/></g>`;

  function skyDecor(slot, dark) {
    // sun / moon above the left of the park: tells the time of day at a glance (everything stays inside the viewBox, so no clipped glow)
    if (slot === 0) return `<g><circle cx="74" cy="64" r="56" fill="url(#yd-g-moon)"/><path transform="translate(48 36) scale(2.5)" d="M15 3a9 9 0 1 0 6 13a7.2 7.2 0 0 1-6-13Z" fill="#f6efb6"/><g fill="#fff"><circle cx="124" cy="26" r="1.7"/><circle cx="150" cy="52" r="1.3"/><circle cx="106" cy="14" r="1.2"/><circle cx="188" cy="22" r="1.5"/><circle cx="300" cy="34" r="1.5"/><circle cx="330" cy="64" r="1.2"/><circle cx="268" cy="18" r="1.2"/><circle cx="24" cy="30" r="1.3"/></g></g>`;
    const low = slot === 1 || slot === 3;
    const col = slot === 3 ? '#ff9a5a' : slot === 1 ? '#ffcf6a' : '#ffe45a';
    const cy = low ? 72 : 60;
    return `<circle cx="70" cy="${cy}" r="${low ? 62 : 66}" fill="url(#yd-g-sun)" opacity="${dark ? 0.55 : 1}"/><circle cx="70" cy="${cy}" r="${low ? 16 : 15}" fill="${col}"/>`;
  }

  function panel(u, v, o) {
    const dark = !o.on;
    const ghost = o.none;
    return `<g transform="translate(${u} ${v})"><rect x="3.5" y="3.5" width="30" height="27" rx="2" fill="#04101f" opacity=".6"/>
      <rect width="30" height="27" rx="2" fill="${ghost ? 'none' : `url(#${dark ? 'yd-g-panel-off' : 'yd-g-panel'})`}" stroke="${ghost ? '#c7d3ec' : '#eaf2ff'}" stroke-width="1.2"${ghost ? ' stroke-dasharray="3.4 2.6" stroke-opacity=".8"' : ''}/>
      ${ghost ? '' : `<rect width="30" height="27" rx="2" fill="url(#yd-cells)" opacity="${dark ? 0.32 : 1}"/><rect width="30" height="27" rx="2" fill="url(#yd-g-sheen)" opacity="${dark ? 0.1 : 1}"/>`}</g>`;
  }

  function turbine(cx, by, h, L, dur, still, idx) {
    const blade = `M-2.4 -1.6C-1.8 ${-L * 0.4} -1.1 ${-L * 0.8} 0 ${-L}C1.1 ${-L * 0.8} 1.8 ${-L * 0.4} 2.4 -1.6Z`;
    const hy = by - h;
    const b = (rot) => `<path d="${blade}" fill="#fff" stroke="#9eacc2" stroke-width=".7"${rot ? ` transform="rotate(${rot})"` : ''}/>`;
    return `<g><ellipse cx="${cx}" cy="${by + 1}" rx="${h * 0.12}" ry="${h * 0.035}" fill="#1d3a12" opacity=".4"/>
      <path d="M${cx - 3.4} ${by}L${cx - 1.3} ${hy}H${cx + 1.3}L${cx + 3.4} ${by}Z" fill="url(#yd-g-tower)" stroke="#8e9db4" stroke-width=".7"/>
      <g transform="translate(${cx} ${hy})"><g class="yd-rot${still ? ' is-still' : ''}" style="--dur:${dur}s;--ph:${idx * 0.9}s">${b(0)}${b(120)}${b(240)}</g>
      <circle r="3.8" fill="#eef2f9" stroke="#7d8aa6" stroke-width=".8"/></g></g>`;
  }

  // two little brass dials on the wall above the turbines (decor from docs/art/05, but live): left = how much of the town's demand is covered, right = how much of my gas is lit
  function gauge(cx, cy, v) {
    const pt = (a, r) => `${(cx + r * Math.sin((a * Math.PI) / 180)).toFixed(1)} ${(cy - r * Math.cos((a * Math.PI) / 180)).toFixed(1)}`;
    const arc = (a0, a1, col) => `<path d="M${pt(a0, 10.5)}A10.5 10.5 0 0 1 ${pt(a1, 10.5)}" fill="none" stroke="${col}" stroke-width="3.2"/>`;
    const ang = (-62 + 124 * clamp(v, 0, 1)).toFixed(1);
    return `<g><circle cx="${cx}" cy="${cy}" r="16.5" fill="#161d30" stroke="url(#yd-g-brass)" stroke-width="3"/>${arc(-62, -21, '#ff5a4d')}${arc(-19, 19, '#ffc83d')}${arc(21, 62, '#35d07f')}
      <g transform="translate(${cx} ${cy})"><g class="yd-gn" style="transform:rotate(${ang}deg)"><path d="M-1.6 3L0-10.5L1.6 3Z" fill="#fff" stroke="#0b0f1a" stroke-width=".5"/></g></g><circle cx="${cx}" cy="${cy}" r="2.6" fill="#c9a24a" stroke="#4a3608" stroke-width=".6"/></g>`;
  }

  // ONE shared island for sun + wind (docs/art/05): panels left, turbines right, the two plaques overlay its front edge
  function parkScene(o) {
    // o: {slot, sunOn, solarNone, windN, windNone, cover, lit}
    const sun = { on: o.sunOn, none: o.solarNone };
    const PN = [[10, 37], [10, 75], [10, 113], [48, 37], [48, 75], [48, 113]];
    const panels = `<g transform="${ISO}">${PN.map(([u, v]) => panel(u, v, sun)).join('')}</g>`;
    const spark = o.sunOn
      ? [[118, 100, 0], [150, 92, 0.8], [96, 118, 1.4], [132, 126, 0.4], [166, 110, 1.1], [112, 90, 1.9]].map(([x, y, d]) => `<g transform="translate(${x} ${y})"><path class="yd-sp" style="animation-delay:${d}s" d="M0-5.4L1.7-1.7L5.4 0L1.7 1.7L0 5.4L-1.7 1.7L-5.4 0L-1.7-1.7Z" fill="#fff7b8"/></g>`).join('')
      : '';
    const still = o.windN < 1;
    const dur = still ? 6 : clamp(7.6 - 1.25 * Math.min(o.windN, 5), 1.3, 7.6);
    const T = [[252, 98, 76, 36, 1], [300, 124, 64, 31, 1.14], [234, 142, 56, 27, 0.9]];
    const calm = still ? '#6d8199' : '#35b6ff';
    const cab = (d) => `<path d="${d}" stroke="#0b2f52" stroke-width="5"/><path d="${d}" stroke="${calm}" stroke-width="2.4"/>`;
    const wcab = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${cab('M252 98Q256 150 266 182')}${cab('M300 124Q296 158 272 182')}${cab('M234 142Q246 168 262 182')}${cab('M266 182V230')}</g>`;
    const scab = `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M98 150Q92 176 90 198V230" stroke="#4a3a08" stroke-width="5"/><path d="M98 150Q92 176 90 198V230" stroke="${o.sunOn ? '#ffd23a' : '#6d7385'}" stroke-width="2.4"/></g>`;
    const swirl = still || o.windNone ? '' : `<g class="yd-swirl" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.8" stroke-linecap="round"><path d="M150 18q14-8 28 0t28-3"/><path d="M196 52q10-5 20 0"/></g>`;
    return `<svg class="yd-scene" viewBox="0 0 360 312" aria-hidden="true" focusable="false">${skyDecor(o.slot, !o.sunOn)}${swirl}${gauge(300, 32, o.cover)}${gauge(338, 32, o.lit)}<g transform="translate(0 40)">${ISLAND}${scab}${wcab}${panels}${spark}<g${o.windNone ? ' opacity=".3"' : ''}>${T.map(([x, y, h, L, k], i) => turbine(x, y, h, L, +(dur * k).toFixed(2), still || o.windNone, i)).join('')}</g></g></svg>`;
  }

  // gas plant: a brick boiler house with three furnace doors (one per lever level) + two chimneys.  fleet 0 = all doors bricked up
  function gasScene(o) {
    // o: {fleet, lit}
    const cold = o.fleet <= 0;
    const hot = o.lit > 3;
    const xs = [36, 65, 94];
    const doors = xs
      .map((x, i) => {
        const usable = !cold && i < Math.min(o.fleet, 3);
        const lit = usable && o.lit > i;
        const arch = `M${x - 11.5} 134V106Q${x - 11.5} 86 ${x} 86Q${x + 11.5} 86 ${x + 11.5} 106V134Z`;
        return `<g class="yd-boiler${lit ? ' is-lit' : ''}${hot && lit ? ' is-hot' : ''}${usable ? '' : ' is-shut'}">
          <path d="${arch}" fill="#150a05" stroke="#d9b45a" stroke-width="2"/>
          ${usable ? `<path class="yd-glow" d="${arch}" fill="url(#yd-g-glow)"/><g transform="translate(${x - 11} 96)"><use class="yd-fl" href="#yd-flame" width="22" height="36"/></g>` : `<path d="${arch}" fill="url(#yd-brick)" stroke="#d9b45a" stroke-width="2"/><path d="${arch}" fill="#000" opacity=".25"/>`}
        </g>`;
      })
      .join('');
    const chim = [34, 98]
      .map((x, i) => `<g class="yd-boiler${o.lit > i && !cold ? ' is-lit' : ''}"><g transform="translate(${x - 8} -14)"><use class="yd-fl yd-flare" href="#yd-flame" width="16" height="26"/></g><rect x="${x - 7}" y="14" width="14" height="42" fill="url(#yd-g-boiler)" stroke="#0c0f14" stroke-width=".8"/><rect x="${x - 9}" y="10" width="18" height="6" rx="1.5" fill="url(#yd-g-brass)" stroke="#3a2a08" stroke-width=".8"/>
        <g fill="#c9d1dd"><circle class="yd-sm" cx="${x}" cy="-12" r="5"/><circle class="yd-sm" style="animation-delay:${1.2 + i * 0.5}s" cx="${x + 3}" cy="-14" r="4"/></g></g>`)
      .join('');
    return `<svg class="yd-scene" viewBox="0 -18 140 183" aria-hidden="true" focusable="false">
      <ellipse class="yd-halo" cx="68" cy="108" rx="66" ry="56" fill="url(#yd-g-halo)"/>
      <path d="M6 134L20 126H136L122 134Z" fill="url(#yd-g-steel)"/><path d="M6 134H122V160H6Z" fill="url(#yd-brick)"/><path d="M122 134L136 126V152L122 160Z" fill="url(#yd-brick)"/><path d="M122 134L136 126V152L122 160Z" fill="#000" opacity=".4"/><path d="M6 134H122V160H6Z" fill="#000" opacity=".1"/>
      ${chim}
      <path d="M118 62L130 54V126L118 134Z" fill="url(#yd-brick)"/><path d="M118 62L130 54V126L118 134Z" fill="#000" opacity=".42"/>
      <path d="M12 62L24 54H130L118 62Z" fill="url(#yd-g-steel)" stroke="#d9b45a" stroke-width="1.1"/>
      <rect x="12" y="62" width="106" height="72" fill="url(#yd-brick)"/><ellipse class="yd-wglow" cx="65" cy="108" rx="64" ry="50" fill="url(#yd-g-halo)"/><rect x="12" y="62" width="106" height="7" fill="#232a35"/><rect x="12" y="69" width="106" height="3" fill="url(#yd-g-brass)"/>
      <circle cx="65" cy="79" r="5.6" fill="#f4ecd0" stroke="#8a6a22" stroke-width="1.6"/><path class="yd-ndl" d="M65 79L68.4 75.4" stroke="#b3261e" stroke-width="1.3" stroke-linecap="round"/>
      ${doors}</svg>`;
  }

  // ═════════════════════════════════════ cables (SVG, stretched to the width, strokes stay crisp) ═════════════════════════════════════
  function cable(d, kind, state) {
    return `<path class="yd-cab-g k-${kind} s-${state}" d="${d}"/><path class="yd-cab-c" d="${d}"/><path class="yd-cab-b k-${kind} s-${state}" d="${d}"/><path class="yd-cab-f s-${state}" d="${d}"/>`;
  }
  const cabState = (n) => (n > 0 ? 'live' : 'dead');
  // gas cable: from the gas plant, behind the park island, to the town (the island hides the middle part)
  function wiresUp(t) {
    return `<svg class="yd-wup" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">${cable('M50 0V20', 'gas', cabState(t.gas))}</svg>`;
  }
  function wiresDown(t) {
    return `<svg class="yd-wdn" viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true" focusable="false">${cable('M26 0C26 22 16 20 16 46', 'solar', cabState(t.fl.solar))}${cable('M50 0V46', 'gas', cabState(t.gas))}${cable('M74 0C74 22 84 20 84 46', 'wind', cabState(t.fl.wind))}</svg>`;
  }

  // ═════════════════════════════════════ PLAN: pieces ═════════════════════════════════════
  function tabs(M, sel) {
    const list = M.slots.map((t) => {
      const on = t.s === sel;
      const st = statusOf(t, M.final);
      const aria = `${SLOTS[t.s]}: your ${t.fl.solar} sun, ${t.fl.wind} wind, gas ${t.gasSrv} of ${t.fl.gas}. ${st.text}.`;
      return `<button type="button" role="tab" id="yd-tab-${t.s}" class="yd-tab${on ? ' is-sel' : ''} st-${st.k}" aria-selected="${on}" aria-controls="yd-panel" data-act="yard:slot" data-slot="${t.s}" data-key="tab${t.s}" aria-label="${esc(aria)}">
          ${A().sky(t.s, { label: false })}
          <b class="yd-nm"><span class="n-l">${SLOTS[t.s]}</span><span class="n-s">${SHORT[t.s]}</span></b>
          <span class="yd-cnt"><i class="c-sun">${tech('sun', 15)}${t.fl.solar}</i><i class="c-wind">${tech('turbine', 15)}${t.fl.wind}</i></span>
          <span class="yd-gl st-${st.k}">${tech('flame', 14)}<span>${t.gasSrv}/${t.fl.gas}</span>${ico(st.ic, 'yd-st-i')}</span>
          <span class="yd-miss st-${st.k}">${t.missing ? `${t.missing} missing` : t.extra ? `${t.extra} too many` : 'enough'}</span>
        </button>`;
    }).join('');
    return A().panel(`<div class="yd-tabs" role="tablist" aria-label="Part of the day">${list}</div>`, { cls: 'navy yd-wx', title: 'Your plants today' });
  }

  /** The gas that the whole town needs now, as bricks: offered, still missing, too many. */
  function townBar(t) {
    const cap = 14;
    const total = Math.max(t.need, t.offered);
    if (!total) return '';
    const full = Math.min(t.need, t.offered);
    const f = total > cap ? cap / total : 1;
    const n = [full, t.missing, t.extra].map((x) => (x ? Math.max(1, Math.round(x * f)) : 0));
    return `<span class="yd-town" role="img" aria-label="${esc(`The town needs ${t.need} gas bricks, ${t.offered} are offered`)}">${A().bricks('gas', n[0], { size: 'xs', decorative: true })}${A().bricks('cracked', n[1], { size: 'xs', decorative: true, cls: 'calm' })}${n[2] ? `<span class="yd-extra">${A().bricks('gas', n[2], { size: 'xs', decorative: true })}</span>` : ''}</span>`;
  }

  function statusPlate(ctx, M, t) {
    const st = statusOf(t, M.final);
    return `<section class="yd-status is-${st.k}" data-key="yd-status" aria-label="${SLOTS[t.s]}">
      <div class="yd-st-top"><span class="yd-st-slot">${A().icon(['night', 'morning', 'afternoon', 'evening'][t.s], { size: 22 })}<b>${SLOTS[t.s]}</b></span><span class="yd-st-price"><span class="yd-mut">Brick price</span> ${ui.priceChip(t.price)}</span></div>
      <p class="yd-need"><span>The town needs <b>${t.need}</b> gas</span><span>all producers offer <b>${t.offered}</b></span></p>
      ${townBar(t)}
      ${controls(M, t)}
      <p class="yd-st-msg">${ico(st.ic, 'yd-st-i')}<span>${esc(st.text)}.</span></p>
      ${M.tot.gas ? `<button type="button" class="yd-btn" data-act="yard:autofit" data-key="autofit"${M.slots.every((x) => x.gasSrv === x.share) ? ' disabled' : ''}>My share in all four parts</button>` : ''}
      </section>`;
  }

  function topStrip(ctx, M) {
    const done = !!ctx.me.locked;
    const sold = sum(M.slots.map((t) => t.sold.gas));
    const idle = sum(M.slots.map((t) => t.idle));
    return `<section class="yd-top" aria-label="Your gas today"><div class="yd-top-m"><span class="yd-mut">Your gas now: ${sold} sold, ${idle} not used</span>${money(M.gasEur, 'l')}</div>
      <button type="button" class="cm-lock-btn${done ? ' is-done' : ''}" data-act="${done ? 'unlock' : 'lock'}">${done ? '✅ Done' : '✓ I’m done'}</button></section>`;
  }

  function facilityPlaque(o) {
    // o: {name, cost (html), body (html), cls}
    return `<div class="yd-plaque ${o.cls || ''}"><h3>${o.name}</h3><p class="yd-cost">${o.cost}</p>${o.body}</div>`;
  }

  // sun and wind are always offered, and always sold first: nothing to decide here
  function skyCard(M, t, k) {
    const sun = k === 'solar';
    const none = M.tot[k] === 0;
    const n = t.fl[k];
    const body = none ? `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Not in your yard</span></div>`
      : n ? `<div class="yd-bricks">${run(k, n, { cap: 4, label: `${n} ${sun ? 'sun' : 'wind'} bricks` })}</div>`
        : `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">${sun ? 'No sun now' : 'No wind now'}</span></div>`;
    return `<article class="yd-fac yd-${sun ? 'sun' : 'wind'}${none ? ' is-none' : n ? ' is-on' : sun ? ' is-asleep' : ' is-calm'}" data-key="fac-${k}" aria-label="${sun ? 'Solar park' : 'Wind farm'}, ${SLOTS[t.s]}: ${n} bricks">
      ${facilityPlaque({ name: sun ? 'SOLAR PARK' : 'WIND FARM', cost: `<span>Costs <b class="${sun ? 'c-free' : 'c-wind'}">€${sun ? 0 : WIND_RUN}</b>, always sold first</span>`, body })}</article>`;
  }
  function park(M, t) {
    const cover = t.demand > 0 ? (t.renew + t.offered) / t.demand : 1;
    return `<div class="yd-park" data-key="yd-park">${parkScene({ slot: t.s, sunOn: t.fl.solar > 0, solarNone: M.tot.solar === 0, windN: t.fl.wind, windNone: M.tot.wind === 0, cover, lit: t.fl.gas > 0 ? t.gas / t.fl.gas : 0 })}<div class="yd-plaques">${skyCard(M, t, 'solar')}${skyCard(M, t, 'wind')}</div></div>`;
  }

  // the lever (fleet 1..4) or the compact stepper (fleet > 4: a lever with that many stops cannot hold 44 px targets)
  function controls(M, t) {
    const max = t.fl.gas;
    const n = clamp(t.gas, 0, max);
    const gap = M.final ? null : clamp(t.share, 0, max);
    const lab = `Gas bricks for ${SLOTS[t.s]}`;
    if (max <= 0) return `<div class="yd-nogas"><b>You have no gas plant</b><span>Other producers offer the gas for the ${SLOTS[t.s]}.</span></div>`;
    if (max <= 4) {
      let lv = A().lever({ value: n, max, act: 'yard:gas', data: { slot: t.s }, label: lab, size: max <= 2 ? 's' : max === 3 ? undefined : 'l' });
      lv = lv.replace(/class="gl-lv-stop"([^>]*?)aria-label="(\d+)"([^>]*?)data-value="(\d+)"/g, (m, a, v, b, dv) => `class="gl-lv-stop"${a}aria-label="${v === '0' ? 'Gas off' : `Light ${v} gas ${v === '1' ? 'brick' : 'bricks'}${gap != null && +v === gap ? ', your share' : ''}`}"${b}data-value="${dv}"${gap != null && +dv === gap && n !== gap ? ' data-hint="1"' : ''}`);
      return `<div class="yd-lever lv-${max}">${lv}<p class="yd-lv-read"><b>${n}</b> of ${max} ready${gap != null ? ` <span class="yd-lv-gap">· your share: <b>${gap}</b></span>` : ''}</p></div>`;
    }
    const button = (data, txt, aria, dis, cls) => `<button type="button" class="yd-sb${cls ? ' ' + cls : ''}" data-act="yard:gas" data-slot="${t.s}" ${data} aria-label="${esc(aria)}"${dis ? ' disabled' : ''}>${txt}</button>`;
    const b = (val, ...rest) => button(`data-value="${val}"`, ...rest);
    const step = (by, aria) => button(`data-step="${by}"`, `${by > 0 ? '+' : '−'}${Math.abs(by) > 1 ? Math.abs(by) : ''}`, aria, by > 0 ? n >= max : n <= 0);
    const chips = [b(0, 'Off', 'Turn gas off', n <= 0)];
    // it stays when you are there: otherwise "Max" moves into its place, right under the finger
    if (gap != null) chips.push(b(gap, n === gap ? 'My share ✓' : `My share (${gap})`, `Your share of what the town needs: ${gap} gas bricks`, n === gap, n === gap ? 'is-done' : 'is-gap'));
    if (max >= 10) chips.push(step(-5, 'Five gas bricks less'), step(5, 'Five gas bricks more'));
    chips.push(b(max, 'Max', 'All gas bricks on', n >= max));
    return `<div class="yd-stepper" role="group" aria-label="${esc(lab)}">
      <div class="yd-sp-main">${step(-1, 'One gas brick less')}<output class="yd-sp-val" aria-live="off"><b>${n}</b><small>of ${max} ready</small></output>${step(1, 'One gas brick more')}</div>
      <div class="yd-sp-q c${chips.length}">${chips.join('')}</div></div>`;
  }

  function gasCard(M, t) {
    const max = t.fl.gas;
    const n = clamp(t.gas, 0, max);
    const bricks = max <= 0 ? `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Nothing to light</span></div>` : `<div class="yd-bricks">${n > 0 ? run('gas', n, { cap: 4, label: `${n} gas bricks lit`, anim: 'pop' }) : ''}${n < Math.min(max, 4) ? ghosts(Math.min(max, 4) - Math.max(n, 0)) : ''}${max > 4 ? `<span class="yd-note">${n} of ${max}</span>` : ''}</div>`;
    return `<article class="yd-fac yd-gas${n > 0 ? ' is-lit' : ''}${max <= 0 ? ' is-none' : ''}" data-key="fac-gas" aria-label="Gas plant, ${SLOTS[t.s]}: ${n} of ${max} lit">
      ${gasScene({ fleet: max, lit: n })}
      ${facilityPlaque({ name: 'GAS PLANT', cost: `<span>Sold: <b class="c-ok">+€${Math.max(t.price, 90) - GAS_RUN}</b> each</span> <span>Not used: <b class="c-sb">−€${STANDBY}</b> each</span>`, body: bricks, cls: 'wide' })}</article>`;
  }

  // ═════════════════════════════════════ PLAN ═════════════════════════════════════
  function plan(ctx) {
    const { pub } = ctx;
    const M = model(ctx);
    const sel = pickSlot(ctx, M);
    const t = M.slots[sel];
    return `<div class="yard yd-plan sk-${sel}" data-slot="${sel}">
      <p class="gl-sr" role="status" aria-live="polite" aria-atomic="true">${esc(`${SLOTS[sel]}: gas ${t.gasSrv} of ${t.fl.gas}. ${statusOf(t, M.final).text}.`)}</p>
      ${GL.parts.weather(pub, pub.quiet ? '<span>⏳ last seconds: check your gas</span>' : '')}
      ${topStrip(ctx, M)}
      ${tabs(M, sel)}
      <div class="yd-panel" id="yd-panel" role="tabpanel" aria-labelledby="yd-tab-${sel}">
        ${statusPlate(ctx, M, t)}
        ${gasCard(M, t)}
        ${wiresUp(t)}
        ${park(M, t)}
        ${wiresDown(t)}
        <p class="yd-townsign">🏘️ ${plural(pub.counts.hh, 'home')} use ${plural(t.demand, 'brick')} in the ${SLOTS[sel]}</p>
      </div>
    </div>`;
  }

  // ═════════════════════════════════════ CLEARING: what did I sell? ═════════════════════════════════════
  function clearing(ctx) {
    const { pub, me } = ctx;
    const M = model(ctx);
    const day = me.past[me.past.length - 1];
    const rows = M.slots.map((t) => {
      const a = t.sold;
      const n = a.solar + a.wind + a.gas;
      const cubes = n ? ['solar', 'wind', 'gas'].map((k) => (a[k] ? run(k, a[k], { cap: 3, size: n > 6 ? 'xs' : 's', label: `${a[k]} ${k} bricks` }) : '')).join('') : '<span class="yd-sold-none">Nothing sold</span>';
      const chips = [];
      if (a.gas) chips.push(`<span class="yd-bp-chip">${tech('flame', 15)}Gas: ${a.gas} × (€${t.price} − €${GAS_RUN} fuel)</span>`);
      if (t.imp) chips.push(`<span class="yd-bp-chip imp">${A().brick('import', { size: 'xs', decorative: true })}Not enough gas: ${plural(t.imp, 'brick')} came from abroad, for €${IMPORT}</span>`);
      if (t.idle) chips.push(`<span class="yd-bp-chip idle">${ico('idle')}Ready but not needed: ${t.idle} × €${STANDBY}</span>`);
      return `<div class="yd-bp-row" data-key="bp${t.s}" aria-label="${esc(`${SLOTS[t.s]}: ${n} bricks sold at €${t.price}${t.idle ? `, ${t.idle} not used` : ''}`)}">
          <span class="yd-bp-sky">${A().sky(t.s, { label: false })}<b>${SLOTS[t.s]}</b></span>
          <span class="yd-bp-cubes">${cubes}</span>
          <span class="yd-bp-x">${n ? `<b>${n}</b> × ` : ''}${ui.priceChip(t.price)}</span>
          ${chips.length ? `<span class="yd-bp-chips">${chips.join('')}</span>` : ''}
        </div>`;
    }).join('');
    const sold = sum(M.slots.map((t) => (t.sold.solar + t.sold.wind + t.sold.gas) * t.price));
    const idle = sum(M.slots.map((t) => t.idle));
    return `<div class="yard yd-clear">
      ${GL.parts.weather(pub)}
      <section class="yd-bp" aria-label="What you sold"><h2 class="yd-bp-title"><span>WHAT YOU SOLD</span><small>Every brick gets the price of the last brick that was needed</small></h2>
        <div class="yd-bp-rows">${rows}</div>
        <div class="yd-bp-total">
          <div class="yd-bp-line"><span>Sold</span>${money(sold, 's')}</div>
          <div class="yd-bp-line"><span>Fuel for gas (€${GAS_RUN}) and wind (€${WIND_RUN})</span>${money(day.eur + idle * STANDBY - sold, 's')}</div>
          ${idle ? `<div class="yd-bp-line"><span>Gas that nobody needed</span>${money(-idle * STANDBY, 's')}</div>` : ''}
          <div class="yd-bp-day"><b>Day ${pub.dayNo + 1}</b>${money(day.eur, 'l')}</div>
        </div>${GL.kit.moneyNote()}</section>
      ${GL.kit.waiting(pub.dayNo === 0 ? 'Next: day 2, with other weather…' : 'Next: your result…')}
    </div>`;
  }

  // ═════════════════════════════════════ actions: one message per tap ═════════════════════════════════════
  const act = (GL.actions = GL.actions || {});
  act['yard:slot'] = (d, ctx) => {
    ctx.ui.slot = slotOf(d.slot);
    if (ctx.sfx) ctx.sfx.play('click');
  };
  act['yard:gas'] = (d, ctx, ev) => {
    const me = ctx.me;
    if (!me || !me.fleet || !me.gas || ctx.phase !== 'PLAN') return false;
    const s = slotOf(d.slot, -1);
    if (s < 0) return false;
    const max = me.fleet.gas[s] | 0;
    const { opt } = ctx.ui;
    const mine = opt && opt.slot === s; // the server does not know my last tap yet
    const cur = mine ? opt.n : me.gas[s] | 0;
    const next = clamp(d.step ? cur + Number(d.step) : Math.round(Number(d.value)), 0, max);
    if (!Number.isFinite(next) || next === cur) return false; // tapping the current stop is not an action
    ctx.send({ t: 'gas', slot: s, n: next });
    ctx.ui.opt = { slot: s, n: next, from: mine ? [...opt.from, opt.n] : [me.gas[s] | 0], at: Date.now() };
    setTimeout(() => ctx.rerender && ctx.rerender(), OPT_MS + 60);
    try {
      if (next > cur) {
        if (ctx.sfx) ctx.sfx.play('clack');
        if (GL.fx && GL.fx.haptic) GL.fx.haptic('clack');
      } else {
        if (ctx.sfx) ctx.sfx.play('click');
        if (GL.fx && GL.fx.haptic) GL.fx.haptic('tap');
      }
    } catch (e) {
      /* effects are cosmetic */
    }
  };
  act['yard:autofit'] = (d, ctx) => {
    if (ctx.phase !== 'PLAN') return false;
    ctx.ui.opt = null;
    ctx.send({ t: 'autofit' });
    if (ctx.sfx) ctx.sfx.play('click');
  };

  // role=tablist arrow-key navigation (the shell delegates click/input/change/pointer events only)
  document.addEventListener('keydown', (e) => {
    const tab = e.target && e.target.closest ? e.target.closest('.yd-tabs [role="tab"]') : null;
    if (!tab || !/^Arrow(Left|Right)$|^(Home|End)$/.test(e.key)) return;
    const all = [...tab.parentElement.querySelectorAll('[role="tab"]')];
    let i = all.indexOf(tab);
    i = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    e.preventDefault();
    all[i].focus();
    all[i].click();
    const again = document.getElementById(all[i].id); // the click re-rendered in place; keep the focus on the same tab
    if (again) again.focus();
  });

  GL.views.producer = { plan, clearing };
})();
