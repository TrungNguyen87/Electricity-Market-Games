// Producer phone views (owner: yard).  PLAN + CLEARING are the "Generation Fleet Control Yard" (docs/art/05 + spec 3.2 A/B, Level 1).
// INTRADAY / GOPACS / LIVE for producers are owned by the 'bazaar' engineer (GL.views.bazaar overrides them); the legacy
// renderers stay in this file, untouched, as the fallback.
//
//   GL.views.producer = { plan, clearing, intraday, gopacs, live }        (merged into the registry, never replaced)
//   GL.widgets.substation(ctx,{slot}) -> html     the high-voltage substation meter (Committed / Actual + glass tray of bricks +
//                                                 cracked-brick deficit).  Works standalone in any phase (PLAN: preview from me.prov,
//                                                 after clearing: me.accTotal / me.pos / me.holes).  Used by the Fix-It Bazaar.
//   GL.actions['yard:slot' | 'yard:gas' | 'yard:autofit']               tap handlers (one WebSocket message per tap, never auto-resent)
//   ctx.ui (S.ui.producer) keeps: slot, slotKey, opt (optimistic gas lever while the server echo is in flight)  - never in the DOM
//
// Live data only from pub / me (contract 2.4b): me.fleet{solar,wind,gas}[4], me.gas[4], me.prov{acc,est}, me.acc, me.accTotal, me.pos,
// me.holes, me.gasSpare, me.net, me.ledger, pub.market{price,demand,gasNeed,stacks,final}, pub.events.  The server stays authoritative:
// the meter preview in PLAN only applies the radar factors that pub.events already announces.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const ui = GL.ui;
  const A = () => GL.art;

  const SHORT = ['Night', 'Morn', 'Aft', 'Eve'];
  const STANDBY = 20; // € per lit-but-unused gas brick (printed on the plaque; the server charges it)
  const WIND_RUN = 10;
  const IMPORT = 100;
  const Z4 = [0, 0, 0, 0];
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const floorEps = (x) => Math.floor(x + 1e-9);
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
    <symbol id="yd-i-cloud" viewBox="0 0 24 24"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.6 4.2 4.2 0 0 1 17.5 18Z" fill="currentColor" stroke="#2b3a55" stroke-width="1.2" stroke-linejoin="round"/></symbol>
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
  const evFactor = (events, tcn, s) => events.reduce((f, e) => (e.slot === s && e.tech === tcn ? f * (+e.factor || 0) : f), 1);

  // meter model for slot s: committed / actual + which bricks fill the glass tray.  PLAN = preview, afterwards = authoritative numbers.
  function meterModel(ctx, s) {
    const { pub, me } = ctx;
    const events = pub.events || [];
    const final = !!(me.acc && me.accTotal);
    const src = final ? me.acc : me.prov && me.prov.acc;
    const acc = { solar: src ? src.solar[s] | 0 : 0, wind: src ? src.wind[s] | 0 : 0, gas: src ? src.gas[s] | 0 : 0 };
    const f = { solar: evFactor(events, 'solar', s), wind: evFactor(events, 'wind', s) };
    const del = { solar: Math.min(acc.solar, floorEps(acc.solar * f.solar)), wind: Math.min(acc.wind, floorEps(acc.wind * f.wind)), gas: acc.gas };
    const gain = floorEps(acc.solar * f.solar) - del.solar + (floorEps(acc.wind * f.wind) - del.wind);
    const lost = acc.solar - del.solar + (acc.wind - del.wind);
    const committed = final ? me.accTotal[s] | 0 : acc.solar + acc.wind + acc.gas;
    const actual = final ? committed + (me.pos ? me.pos[s] | 0 : 0) : sum([del.solar, del.wind, del.gas]) + gain;
    const cracked = final ? (me.holes ? me.holes[s] | 0 : Math.max(0, committed - actual)) : lost;
    const shown = Math.max(0, Math.min(actual, committed));
    const extra = Math.max(0, actual - committed);
    // fill the tray: delivered renewables, then gas, then "repair" bricks bought at the bazaar (purple), then cracked ones
    let left = shown;
    const parts = [];
    ['solar', 'wind', 'gas'].forEach((k) => {
      const n = Math.min(left, del[k]);
      if (n > 0) parts.push({ k, n });
      left -= n;
    });
    const repaired = left;
    if (repaired > 0) parts.push({ k: 'battery', n: repaired });
    return { s, final, acc, del, f, committed, actual, cracked, extra, repaired, parts, lost, gain, events: events.filter((e) => e.slot === s) };
  }

  function model(ctx) {
    const { pub, me, ui: u } = ctx;
    const m = pub.market || {};
    const fleet = me.fleet || { solar: Z4, wind: Z4, gas: Z4 };
    const final = !!(me.acc && me.accTotal);
    const events = pub.events || [];
    const opt = u.opt;
    if (opt && (Date.now() - opt.at > OPT_MS || (me.gas && me.gas[opt.slot] !== opt.from))) u.opt = null; // the server answered (echo, or another action such as auto-fit moved it) or never will
    const slots = [0, 1, 2, 3].map((s) => {
      const mm = meterModel(ctx, s);
      const gasSrv = me.gas ? me.gas[s] | 0 : 0;
      const gas = u.opt && u.opt.slot === s ? u.opt.n : gasSrv;
      const fl = { solar: fleet.solar[s] | 0, wind: fleet.wind[s] | 0, gas: fleet.gas[s] | 0 };
      const need = m.gasNeed ? m.gasNeed[s] | 0 : 0;
      const imp = m.stacks && m.stacks[s] ? m.stacks[s].import | 0 : 0;
      const idle = final ? (me.gasSpare ? me.gasSpare[s] | 0 : Math.max(0, gasSrv - mm.acc.gas)) : Math.max(0, gasSrv - mm.acc.gas);
      const windNow = floorEps(fl.wind * mm.f.wind); // what the turbines can really do (radar-known)
      const sunNow = floorEps(fl.solar * mm.f.solar);
      return { s, fl, gas, gasSrv, need, imp, idle, price: m.price ? m.price[s] : 0, demand: m.demand ? m.demand[s] : 0, renew: m.renew ? m.renew[s] : 0, gasCommitted: m.gasCommitted ? m.gasCommitted[s] : 0, mm, windNow, sunNow, evs: mm.events, cracked: mm.cracked };
    });
    return { slots, final, fleet, tot: { solar: sum(fleet.solar), wind: sum(fleet.wind), gas: sum(fleet.gas) } };
  }

  // the slot the player looks at: once per level+phase pick the one that needs attention (else the sunny afternoon), then it is theirs
  function pickSlot(ctx, M) {
    const u = ctx.ui;
    const key = ctx.level + ':' + ctx.phase;
    if (u.slot == null || u.slotKey !== key) {
      let best = -1;
      let bs = 0;
      M.slots.forEach((t) => {
        const sc = (M.final ? t.imp + t.idle : t.need) * 4 + t.cracked * 5 + (t.idle > 0 ? 2 : 0) + (t.evs.length ? 1 : 0);
        if (sc > bs) { bs = sc; best = t.s; }
      });
      u.slot = best >= 0 ? best : 2;
      u.slotKey = key;
    }
    u.slot = slotOf(u.slot);
    return u.slot;
  }

  // one line per slot: what the market is missing / what is wasted / all good
  function statusOf(t, final) {
    if (!final && t.need > 0) return { k: 'need', ic: 'warn', html: `Market still needs <b>+${t.need}</b> gas → imports at ${ui.priceChip(IMPORT)}`, text: `Market still needs ${t.need} more gas, imports at €${IMPORT}` };
    if (final && t.imp > 0) return { k: 'need', ic: 'warn', html: `Market ran short: <b>${plural(t.imp, 'brick')}</b> imported at ${ui.priceChip(IMPORT)}`, text: `The market ran short, ${plural(t.imp, 'brick')} imported at €${IMPORT}` };
    if (t.idle > 0) return { k: 'idle', ic: 'idle', html: `Idle standby: <b>${t.idle} × €${STANDBY}</b>`, text: `Idle standby: ${t.idle} times €${STANDBY}` };
    return { k: 'ok', ic: 'check', html: 'Covered', text: 'Covered' };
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
    // o: {slot, sunOn, solarNone, rainCloud, windN, windNone, cover, lit}
    const sun = { on: o.sunOn, none: o.solarNone };
    const PN = [[10, 37], [10, 75], [10, 113], [48, 37], [48, 75], [48, 113]];
    const panels = `<g transform="${ISO}">${PN.map(([u, v]) => panel(u, v, sun)).join('')}</g>`;
    const spark = o.sunOn
      ? [[118, 100, 0], [150, 92, 0.8], [96, 118, 1.4], [132, 126, 0.4], [166, 110, 1.1], [112, 90, 1.9]].map(([x, y, d]) => `<g transform="translate(${x} ${y})"><path class="yd-sp" style="animation-delay:${d}s" d="M0-5.4L1.7-1.7L5.4 0L1.7 1.7L0 5.4L-1.7 1.7L-5.4 0L-1.7-1.7Z" fill="#fff7b8"/></g>`).join('')
      : '';
    const rain = o.rainCloud
      ? `<g class="yd-cloud"><g fill="#d9e1ee" stroke="#6f7d99" stroke-width="1.2"><ellipse cx="128" cy="52" rx="42" ry="13"/><ellipse cx="104" cy="42" rx="20" ry="12"/><ellipse cx="148" cy="40" rx="18" ry="11"/></g><g stroke="#9fd2ff" stroke-width="2.4" stroke-linecap="round"><path class="yd-rain" d="M100 70v10"/><path class="yd-rain" style="animation-delay:.3s" d="M118 72v10"/><path class="yd-rain" style="animation-delay:.6s" d="M136 70v10"/><path class="yd-rain" style="animation-delay:.15s" d="M154 72v10"/><path class="yd-rain" style="animation-delay:.45s" d="M170 70v10"/></g></g>`
      : '';
    const still = o.windN < 1;
    const dur = still ? 6 : clamp(7.6 - 1.25 * Math.min(o.windN, 5), 1.3, 7.6);
    const T = [[252, 98, 76, 36, 1], [300, 124, 64, 31, 1.14], [234, 142, 56, 27, 0.9]];
    const calm = still ? '#6d8199' : '#35b6ff';
    const cab = (d) => `<path d="${d}" stroke="#0b2f52" stroke-width="5"/><path d="${d}" stroke="${calm}" stroke-width="2.4"/>`;
    const wcab = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${cab('M252 98Q256 150 266 182')}${cab('M300 124Q296 158 272 182')}${cab('M234 142Q246 168 262 182')}${cab('M266 182V230')}</g>`;
    const scab = `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M98 150Q92 176 90 198V230" stroke="#4a3a08" stroke-width="5"/><path d="M98 150Q92 176 90 198V230" stroke="${o.sunOn ? '#ffd23a' : '#6d7385'}" stroke-width="2.4"/></g>`;
    const swirl = still || o.windNone ? '' : `<g class="yd-swirl" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.8" stroke-linecap="round"><path d="M150 18q14-8 28 0t28-3"/><path d="M196 52q10-5 20 0"/></g>`;
    return `<svg class="yd-scene" viewBox="0 0 360 312" aria-hidden="true" focusable="false">${skyDecor(o.slot, !o.sunOn)}${swirl}${gauge(300, 32, o.cover)}${gauge(338, 32, o.lit)}<g transform="translate(0 40)">${ISLAND}${scab}${wcab}${panels}${spark}${rain}<g${o.windNone ? ' opacity=".3"' : ''}>${T.map(([x, y, h, L, k], i) => turbine(x, y, h, L, +(dur * k).toFixed(2), still || o.windNone, i)).join('')}</g></g></svg>`;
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
  const cabState = (n, bad) => (bad ? 'bad' : n > 0 ? 'live' : 'dead');
  // gas cable: from the gas plant, behind the park island, to the substation (the island hides the middle part)
  function wiresUp(t) {
    return `<svg class="yd-wup" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">${cable('M50 0V20', 'gas', cabState(t.gas, false))}</svg>`;
  }
  function wiresDown(t) {
    const sBad = t.mm.f.solar < 1 && t.mm.lost > 0;
    const wBad = t.mm.f.wind < 1 && t.mm.lost > 0;
    return `<svg class="yd-wdn" viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true" focusable="false">${cable('M26 0C26 22 16 20 16 46', 'solar', cabState(t.sunNow, sBad))}${cable('M50 0V46', 'gas', cabState(t.gas, false))}${cable('M74 0C74 22 84 20 84 46', 'wind', cabState(t.windNow, wBad))}</svg>`;
  }

  // ═════════════════════════════════════ substation meter (exported widget) ═════════════════════════════════════
  const BOLT = () => A().icon('bolt', { size: 18, cls: 'yd-bolt' });
  function trayBricks(M) {
    const total = sum(M.parts.map((p) => p.n)) + M.cracked + M.extra;
    if (total === 0) return `<span class="yd-tray-empty">${ghosts(3, 'm')}</span>`;
    const size = total <= 4 ? 'l' : total <= 8 ? 'm' : total <= 13 ? 's' : 'xs';
    // beyond ~16 cubes: one cube per kind with a count, so the tray stays a tray
    if (total > 16) {
      const chip = (k, n, cls) => (n > 0 ? `<span class="yd-grp k-${k}" role="img" aria-label="${n} ${k} brick${n === 1 ? '' : 's'}">${A().brick(k, { size: 's', decorative: true, cls })}<b>×${n}</b></span>` : '');
      return M.parts.map((p) => chip(p.k, p.n)).join('') + chip('cracked', M.cracked, 'calm') + (M.extra ? chip(M.parts.length ? M.parts[0].k : 'wind', M.extra, 'glow') : '');
    }
    let h = '';
    M.parts.forEach((p) => {
      h += A().bricks(p.k, p.n, { size, decorative: true });
    });
    h += A().bricks('cracked', M.cracked, { size, decorative: true, cls: M.cracked > 6 ? 'calm' : '' });
    if (M.extra) h += `<span class="yd-extra">${A().bricks(M.parts.length ? M.parts[0].k : 'wind', M.extra, { size, decorative: true, glow: true })}</span>`;
    return h;
  }

  function substation(ctx, o) {
    o = o || {};
    const s = slotOf(o.slot, ctx.ui && ctx.ui.slot != null ? ctx.ui.slot : 2);
    const M = meterModel(ctx, s);
    const state = M.cracked > 0 ? 'def' : M.committed === 0 ? 'empty' : M.extra > 0 ? 'extra' : 'ok';
    const alert =
      state === 'def'
        ? `${ico('warn')}<b>${M.cracked} CRACKED BRICK${M.cracked === 1 ? '' : 'S'} DEFICIT!</b>`
        : state === 'empty'
          ? `<b>NOTHING PROMISED YET</b>`
          : state === 'extra'
            ? `${ico('check')}<b>+${M.extra} EXTRA BRICK${M.extra === 1 ? '' : 'S'} TO SPARE</b>`
            : `${ico('check')}<b>ALL BRICKS COVERED</b>`;
    const say =
      state === 'def'
        ? `${M.cracked} cracked ${M.cracked === 1 ? 'brick' : 'bricks'} deficit`
        : state === 'empty'
          ? 'nothing promised'
          : state === 'extra'
            ? `${M.extra} extra`
            : 'all bricks covered';
    const aria = `Substation meter, ${SLOTS[s]}: committed ${M.committed}, actual ${M.actual}, ${say}`;
    const cap = M.final ? `Your promise for ${SLOTS[s]}` : `${SLOTS[s]} · your promise so far`;
    const inner = `<div class="yd-lcd">
        <div class="yd-lcd-row"><span class="yd-lcd-c">Committed: <b>${M.committed}</b>${BOLT()}</span><i class="yd-lcd-bar"></i><span class="yd-lcd-a${M.actual < M.committed ? ' low' : ''}">Actual: <b>${M.actual}</b>${BOLT()}</span></div>
        <div class="yd-alert is-${state}">${alert}</div>
      </div>
      <div class="yd-tray${M.cracked ? ' has-def' : ''}${M.parts.length + M.cracked + M.extra > 0 && sum(M.parts.map((p) => p.n)) + M.cracked + M.extra <= 4 ? ' big' : ''}"><div class="yd-tray-in">${trayBricks(M)}</div></div>
      <p class="yd-sub-cap">${A().icon(['night', 'morning', 'afternoon', 'evening'][s], { size: 18 })}<span>${esc(cap)}</span></p>`;
    return `<section class="yd-sub is-${state}" data-key="yd-sub" data-slot="${s}" data-def="${M.cracked}" role="group" aria-label="${esc(aria)}">
      <i class="yd-in a" aria-hidden="true"></i><i class="yd-in b" aria-hidden="true"></i><i class="yd-in c" aria-hidden="true"></i>
      <div aria-hidden="true">${A().panel(inner, { cls: 'iron yd-sub-panel', title: 'High-voltage substation meter' })}</div>
    </section>`;
  }
  substation.model = meterModel;

  // ═════════════════════════════════════ PLAN: pieces ═════════════════════════════════════
  function weather(M, sel) {
    const tabs = M.slots
      .map((t) => {
        const on = t.s === sel;
        const st = statusOf(t, M.final);
        const radar = t.evs.length > 0;
        const aria = `${SLOTS[t.s]}: ${t.fl.solar} sun, ${t.fl.wind} wind, gas ${t.gasSrv} of ${t.fl.gas}. ${st.text}.${radar ? ' Radar warning.' : ''}`;
        return `<button type="button" role="tab" id="yd-tab-${t.s}" class="yd-tab${on ? ' is-sel' : ''}${radar ? ' has-ev' : ''} st-${st.k}" aria-selected="${on}" aria-controls="yd-panel" data-act="yard:slot" data-slot="${t.s}" data-key="tab${t.s}" aria-label="${esc(aria)}">
          ${A().sky(t.s, { label: false })}
          <b class="yd-nm"><span class="n-l">${SLOTS[t.s]}</span><span class="n-s">${SHORT[t.s]}</span></b>
          <span class="yd-cnt"><i class="c-sun">${tech('sun', 15)}${t.fl.solar}</i><i class="c-wind">${tech('turbine', 15)}${t.fl.wind}</i></span>
          <span class="yd-gl st-${st.k}">${tech('flame', 14)}<span>${t.gasSrv}/${t.fl.gas}</span>${ico(st.ic, 'yd-st-i')}${st.k === 'need' && !M.final ? `<em>+${t.need}</em>` : ''}</span>
          ${radar ? `<span class="yd-ev-dot" aria-hidden="true">${ico('warn')}</span>` : ''}
        </button>`;
      })
      .join('');
    return A().panel(`<div class="yd-tabs" role="tablist" aria-label="Time of day">${tabs}</div>`, { cls: 'navy yd-wx', title: 'Satellite weather forecast' });
  }

  function radarChips(M) {
    const seen = {};
    const chips = [];
    M.slots.forEach((t) =>
      t.evs.forEach((e) => {
        if (seen[e.id]) return;
        seen[e.id] = 1;
        const pct = Math.round((e.factor - 1) * 100);
        chips.push(`<button type="button" class="yd-chip" data-act="yard:slot" data-slot="${e.slot}" data-key="ev-${esc(e.id)}-${e.slot}">${ico('warn')}<span><b>${SLOTS[e.slot]}:</b> ${esc(e.label)} <em>${tech(e.tech === 'solar' ? 'sun' : 'turbine', 15)}${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%</em></span></button>`);
      }),
    );
    return chips.length ? `<div class="yd-chips" role="group" aria-label="Weather radar warnings">${chips.join('')}</div>` : '';
  }

  function statusPlate(ctx, M, t) {
    const st = statusOf(t, M.final);
    const est = ctx.me.prov ? ctx.me.prov.est : null;
    return `<section class="yd-status is-${st.k}" data-key="yd-status" aria-label="Status for ${SLOTS[t.s]}">
      <div class="yd-st-top"><span class="yd-st-slot">${A().icon(['night', 'morning', 'afternoon', 'evening'][t.s], { size: 22 })}<b>${SLOTS[t.s]}</b></span><span class="yd-st-price"><span class="yd-mut">Brick price</span> ${ui.priceChip(t.price)}</span></div>
      <p class="yd-st-msg">${ico(st.ic, 'yd-st-i')}<span>${st.html}</span></p>
      <div class="yd-st-foot">
        <span class="yd-st-est">${est == null ? '' : `<span class="yd-mut">Est. profit</span> ${money(est, 's')}`}</span>
        <button type="button" class="yd-btn" data-act="yard:autofit" data-key="autofit"><svg class="yd-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM19.4 13a7.7 7.7 0 0 0 0-2l2-1.5-2-3.5-2.3.9a7.6 7.6 0 0 0-1.7-1L15 3.4h-4l-.4 2.5a7.6 7.6 0 0 0-1.7 1l-2.3-.9-2 3.5 2 1.5a7.7 7.7 0 0 0 0 2l-2 1.5 2 3.5 2.3-.9a7.6 7.6 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 1.7-1l2.3.9 2-3.5Z" fill="currentColor"/></svg>Auto-fit gas</button>
      </div></section>`;
  }

  function facilityPlaque(o) {
    // o: {name, cost (html), body (html), cls}
    return `<div class="yd-plaque ${o.cls || ''}"><h3>${o.name}</h3><p class="yd-cost">${o.cost}</p>${o.body}</div>`;
  }

  function solarCard(M, t) {
    const none = M.tot.solar === 0;
    const on = t.sunNow > 0;
    const rad = t.mm.f.solar < 1 && t.fl.solar > 0;
    const body = none
      ? `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Not in your yard</span></div>`
      : on
        ? `<div class="yd-bricks">${run('solar', t.fl.solar, { cap: 4, label: `${t.fl.solar} sun bricks` })}</div>`
        : `<div class="yd-bricks">${ghosts(2)}<span class="yd-note"><i class="yd-zz">zz</i> Asleep: no sun</span></div>`;
    const radar = rad ? `<span class="yd-rad">${ico('warn')}Radar ${tech('sun', 15)}${Math.round((t.mm.f.solar - 1) * 100)}%</span>` : '';
    return `<article class="yd-fac yd-solar${none ? ' is-none' : on ? ' is-on' : ' is-asleep'}" data-key="fac-solar" aria-label="Solar park, ${SLOTS[t.s]}: ${none ? 'none in your fleet' : on ? t.fl.solar + ' bricks' : 'asleep'}">
      ${facilityPlaque({ name: 'SOLAR PARK', cost: `<span>Cost: <b class="c-free">€0</b></span> <span>(Must-Run)</span>`, body: body + radar })}</article>`;
  }
  function windCard(M, t) {
    const none = M.tot.wind === 0;
    const rad = t.mm.f.wind < 1 && t.fl.wind > 0;
    const body = none
      ? `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Not in your yard</span></div>`
      : t.fl.wind > 0
        ? `<div class="yd-bricks">${run('wind', t.fl.wind, { cap: 4, label: `${t.fl.wind} wind bricks` })}</div>`
        : `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Calm: no wind</span></div>`;
    const radar = rad ? `<span class="yd-rad">${ico('warn')}Radar ${tech('turbine', 15)}${Math.round((t.mm.f.wind - 1) * 100)}%</span>` : '';
    return `<article class="yd-fac yd-wind${none ? ' is-none' : t.windNow > 0 ? ' is-on' : ' is-calm'}" data-key="fac-wind" aria-label="Wind farm, ${SLOTS[t.s]}: ${none ? 'none in your fleet' : t.fl.wind + ' bricks'}">
      ${facilityPlaque({ name: 'WIND FARM', cost: `<span>Cost: <b class="c-wind">€${WIND_RUN}</b></span> <span>(Must-Run)</span>`, body: body + radar })}</article>`;
  }
  function park(M, t) {
    const sunOn = t.sunNow > 0;
    const rainCloud = t.mm.f.solar < 1 && t.fl.solar > 0;
    const cover = t.demand > 0 ? (t.renew + t.gasCommitted) / t.demand : 1;
    return `<div class="yd-park" data-key="yd-park">${parkScene({ slot: t.s, sunOn, solarNone: M.tot.solar === 0, rainCloud, windN: t.windNow, windNone: M.tot.wind === 0, cover, lit: t.fl.gas > 0 ? t.gas / t.fl.gas : 0 })}<div class="yd-plaques">${solarCard(M, t)}${windCard(M, t)}</div></div>`;
  }

  // where Auto-fit would put the lever: today's gas + what the market still misses (null when nothing to suggest)
  function gapTarget(M, t) {
    if (M.final || t.need <= 0 || t.gasSrv >= t.fl.gas) return null;
    const g = clamp(t.gasSrv + t.need, 0, t.fl.gas);
    return g > t.gasSrv ? g : null;
  }

  // the lever (fleet 1..4) or the compact stepper (fleet > 4: a lever with that many stops cannot hold 44 px targets)
  function controls(M, t) {
    const max = t.fl.gas;
    const n = clamp(t.gas, 0, max);
    const gap = gapTarget(M, t);
    const lab = `Gas bricks for ${SLOTS[t.s]}`;
    if (max <= 0) return `<div class="yd-nogas"><b>No gas unit in this slot</b><span>Other producers run the gas plant for ${SLOTS[t.s]}.</span></div>`;
    if (max <= 4) {
      let lv = A().lever({ value: n, max, act: 'yard:gas', data: { slot: t.s }, label: lab, size: max <= 2 ? 's' : max === 3 ? undefined : 'l' });
      lv = lv.replace(/class="gl-lv-stop"([^>]*?)aria-label="(\d+)"([^>]*?)data-value="(\d+)"/g, (m, a, v, b, dv) => `class="gl-lv-stop"${a}aria-label="${v === '0' ? 'Gas off' : `Light ${v} gas ${v === '1' ? 'brick' : 'bricks'}${gap != null && +v === gap ? ', fills the gap' : ''}`}"${b}data-value="${dv}"${gap != null && +dv === gap && n !== gap ? ' data-hint="1"' : ''}`);
      return `<div class="yd-lever lv-${max}">${lv}<p class="yd-lv-read"><b>${n}</b> of ${max} lit${gap != null && n !== gap ? ` <span class="yd-lv-gap">· pull to <b>${gap}</b></span>` : ''}</p></div>`;
    }
    const b = (val, txt, aria, dis, cls) => `<button type="button" class="yd-sb${cls ? ' ' + cls : ''}" data-act="yard:gas" data-slot="${t.s}" data-value="${clamp(val, 0, max)}" aria-label="${esc(aria)}"${dis ? ' disabled' : ''}>${txt}</button>`;
    const chips = [b(0, 'Off', 'Turn gas off', n <= 0)];
    if (gap != null && n !== gap) chips.push(b(gap, `Fill gap`, `Fill the gap: light ${gap} gas bricks`, false, 'is-gap'));
    if (max >= 10) chips.push(b(n - 5, '−5', 'Five gas bricks less', n <= 0), b(n + 5, '+5', 'Five gas bricks more', n >= max));
    chips.push(b(max, 'Max', 'All gas bricks on', n >= max));
    return `<div class="yd-stepper" role="group" aria-label="${esc(lab)}">
      <div class="yd-sp-main">${b(n - 1, '−', 'One gas brick less', n <= 0)}<output class="yd-sp-val" aria-live="off"><b>${n}</b><small>of ${max} lit</small></output>${b(n + 1, '+', 'One gas brick more', n >= max)}</div>
      <div class="yd-sp-q c${chips.length}">${chips.join('')}</div></div>`;
  }

  function gasCard(M, t, fuel) {
    const max = t.fl.gas;
    const n = clamp(t.gas, 0, max);
    const bricks = max <= 0 ? `<div class="yd-bricks">${ghosts(2)}<span class="yd-note">Nothing to light</span></div>` : `<div class="yd-bricks">${n > 0 ? run('gas', n, { cap: 4, label: `${n} gas bricks lit`, anim: 'pop' }) : ''}${n < Math.min(max, 4) ? ghosts(Math.min(max, 4) - Math.max(n, 0)) : ''}${max > 4 ? `<span class="yd-note">${n} of ${max}</span>` : ''}</div>`;
    const v = max >= 1 && max <= 3 ? 'side' : 'stack';
    return `<article class="yd-fac yd-gas${n > 0 ? ' is-lit' : ''}${max <= 0 ? ' is-none' : ''}" data-key="fac-gas" data-v="${v}" aria-label="Gas plant, ${SLOTS[t.s]}: ${n} of ${max} lit">
      ${gasScene({ fleet: max, lit: n })}${controls(M, t)}
      ${facilityPlaque({ name: 'GAS PLANT', cost: `<span>Run: <b class="c-gas">${Number.isFinite(fuel) ? '€' + fuel : 'fuel cost applies'}</b></span> / <span>Standby: <b class="c-sb">€${STANDBY}</b></span>`, body: bricks, cls: 'wide' })}</article>`;
  }

  function summary(M, t) {
    const st = statusOf(t, M.final);
    return `${SLOTS[t.s]}: gas ${t.gasSrv} of ${t.fl.gas}. ${st.text}.`;
  }

  // ═════════════════════════════════════ PLAN ═════════════════════════════════════
  function planView(ctx) {
    const M = model(ctx);
    const sel = pickSlot(ctx, M);
    const t = M.slots[sel];
    return `<div class="yard yd-plan sk-${sel}" data-slot="${sel}">
      <p class="gl-sr" role="status" aria-live="polite" aria-atomic="true">${esc(summary(M, t))}</p>
      ${ui.lockBtn(ctx, '🔒 Lock in my plan')}
      ${weather(M, sel)}
      ${radarChips(M)}
      <div class="yd-panel" id="yd-panel" role="tabpanel" aria-labelledby="yd-tab-${sel}">
        ${statusPlate(ctx, M, t)}
        ${gasCard(M, t, ctx.pub.rules && ctx.pub.rules.gasFuel)}
        ${wiresUp(t)}
        ${park(M, t)}
        ${wiresDown(t)}
        ${substation(ctx, { slot: sel })}
      </div>
    </div>`;
  }

  // ═════════════════════════════════════ CLEARING: "your promise" blueprint ═════════════════════════════════════
  function clearingView(ctx) {
    const { me } = ctx;
    const M = model(ctx);
    const sel = pickSlot(ctx, M);
    const led = me.ledger || {};
    const net = me.net || 0;
    const idleTot = sum(M.slots.map((t) => t.idle));
    const rows = M.slots
      .map((t) => {
        const a = t.mm.acc;
        const n = a.solar + a.wind + a.gas;
        const on = t.s === sel;
        const cubes = n
          ? ['solar', 'wind', 'gas'].map((k) => (a[k] ? run(k, a[k], { cap: 3, size: n > 6 ? 'xs' : 's', label: `${a[k]} ${k} bricks` }) : '')).join('')
          : `<span class="yd-sold-none">Nothing sold</span>`;
        const chips = [];
        if (t.imp > 0) chips.push(`<span class="yd-bp-chip imp">${A().brick('import', { size: 'xs', decorative: true })}Market ran short: ${plural(t.imp, 'brick')} imported at €${IMPORT}</span>`);
        if (t.cracked > 0) chips.push(`<span class="yd-bp-chip def">${A().brick('cracked', { size: 'xs', decorative: true, cls: 'calm' })}${plural(t.cracked, 'brick')} will be missing</span>`);
        if (t.idle > 0) chips.push(`<span class="yd-bp-chip idle">${ico('idle')}Idle standby: ${t.idle} × €${STANDBY}</span>`);
        const aria = `${SLOTS[t.s]}: ${n} bricks sold at €${t.price}${t.imp ? `, ${t.imp} imported` : ''}${t.cracked ? `, ${t.cracked} missing` : ''}${t.idle ? `, idle standby ${t.idle}` : ''}. Show its meter.`;
        return `<button type="button" class="yd-bp-row${on ? ' is-sel' : ''}" data-act="yard:slot" data-slot="${t.s}" data-key="bp${t.s}" aria-pressed="${on}" aria-label="${esc(aria)}">
          <span class="yd-bp-sky">${A().sky(t.s, { label: false })}<b>${SLOTS[t.s]}</b></span>
          <span class="yd-bp-cubes">${cubes}</span>
          <span class="yd-bp-x">${n ? `<b>${n}</b> × ` : ''}${ui.priceChip(t.price)}</span>
          ${chips.length ? `<span class="yd-bp-chips">${chips.join('')}</span>` : ''}
        </button>`;
      })
      .join('');
    const t = M.slots[sel];
    const sold = led.da != null ? led.da : null;
    const fuel = led.fuel != null ? led.fuel : null;
    return `<div class="yard yd-clear sk-${sel}" data-slot="${sel}">
      <p class="gl-sr" role="status" aria-live="polite" aria-atomic="true">${esc(`Your promise. Day total ${eur(net)}.${idleTot ? ` Idle standby still to pay: ${idleTot} times €${STANDBY}.` : ''}`)}</p>
      <section class="yd-bp" aria-label="Your promise"><h2 class="yd-bp-title"><span>YOUR PROMISE</span><small>What you will deliver, brick by brick</small></h2>
        <div class="yd-bp-rows">${rows}</div>
        <p class="yd-hint">Tap a time of day to check its meter below.</p>
        <div class="yd-bp-total">
          ${sold != null ? `<div class="yd-bp-line"><span>Sold</span>${money(sold, 's')}</div>` : ''}
          ${fuel != null && fuel !== 0 ? `<div class="yd-bp-line"><span>Fuel</span>${money(fuel, 's')}</div>` : ''}
          ${idleTot > 0 ? `<div class="yd-bp-line"><span>Idle standby, paid at day's end</span>${money(-idleTot * STANDBY, 's')}</div>` : ''}
          <div class="yd-bp-day"><b>Day total</b>${money(net, 'l')}</div>
        </div></section>
      ${radarChips(M)}
      ${substation(ctx, { slot: sel })}
      <p class="yd-wait">Waiting for the host…</p>
    </div>`;
  }

  function plan(ctx) {
    try {
      return planView(ctx);
    } catch (err) {
      console.error('[yard.plan]', err);
      return legacyPlan(ctx);
    }
  }
  function clearing(ctx) {
    try {
      return clearingView(ctx);
    } catch (err) {
      console.error('[yard.clearing]', err);
      return legacyClearing(ctx);
    }
  }

  // ═════════════════════════════════════ actions: one message per tap ═════════════════════════════════════
  const act = (GL.actions = GL.actions || {});
  act['yard:slot'] = (d, ctx) => {
    ctx.ui.slot = slotOf(d.slot);
    ctx.ui.slotKey = ctx.level + ':' + ctx.phase; // the player chose: stop auto-picking
    if (ctx.sfx) ctx.sfx.play('click');
  };
  act['yard:gas'] = (d, ctx, ev) => {
    const me = ctx.me;
    if (!me || !me.fleet || !me.gas || ctx.phase !== 'PLAN') return false;
    const s = slotOf(d.slot, -1);
    if (s < 0) return false;
    const max = me.fleet.gas[s] | 0;
    const next = clamp(Math.round(Number(d.value)), 0, max);
    const cur = ctx.ui.opt && ctx.ui.opt.slot === s ? ctx.ui.opt.n : me.gas[s] | 0;
    if (!Number.isFinite(next) || next === cur) return false; // tapping the current stop is not an action
    ctx.send({ t: 'gas', slot: s, n: next });
    ctx.ui.opt = { slot: s, n: next, from: me.gas[s] | 0, at: Date.now() };
    setTimeout(() => ctx.rerender && ctx.rerender(), OPT_MS + 60);
    try {
      if (next > cur) {
        // pulling the lever up: a "-€20 standby" coin drops into the burner (visual cue; the server bills real standby only for unused gas)
        const from = ev && ev.target && ev.target.closest ? ev.target.closest('button') : null;
        const to = document.querySelector('.yd-gas .yd-scene');
        if (GL.fx && from) GL.fx.coin(from, `−€${STANDBY * (next - cur)} standby`, false, to ? { to } : undefined);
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

  // one-shot reaction when cracked bricks APPEAR in the meter (clearing / radar / bazaar), never on every state broadcast:
  // keyed by level:phase:slot, fires again only when the deficit grows.  In PLAN, merely switching to a slot that already has a hole stays quiet.
  const seenDef = {};
  GL.onRender((root, ctx) => {
    try {
      if (ctx.role !== 'producer') return;
      const el = root.querySelector('.yd-sub');
      if (!el) return;
      const d = +el.dataset.def || 0;
      const key = `${ctx.level}:${ctx.phase}:${el.dataset.slot}`;
      const prev = seenDef[key];
      seenDef[key] = d;
      if (d > 0 && ((prev === undefined && ctx.phase !== 'PLAN') || (prev !== undefined && d > prev))) {
        if (GL.fx) {
          GL.fx.shake(el, { kind: 'clack' });
          GL.fx.burst(el.querySelector('.yd-tray') || el, 'crack');
          if (GL.fx.haptic) GL.fx.haptic('trip');
        }
        if (ctx.sfx) ctx.sfx.play('zap');
      }
    } catch (e) {
      /* cosmetic */
    }
  });

  GL.widgets = GL.widgets || {};
  GL.widgets.substation = substation;

  // ═════════════════════════════════════ legacy renderers (verbatim fallback; intraday / gopacs / live stay legacy for the bazaar) ═════════════════════════════════════
  function legacyPlan(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const cards = [0, 1, 2, 3].map((s) => {
      const need = m.gasNeed[s];
      const acc = me.prov ? me.prov.acc.gas[s] : 0;
      const idle = Math.max(0, me.gas[s] - acc);
      const st = need > 0 ? `<span class="warnc">⚠ Market still needs +${need} gas → import ${ui.priceChip(100)}</span>` : idle > 0 ? `<span class="badc">Idle standby: ${idle} × €20</span>` : `<span class="ok">✔ Covered</span>`;
      return `<div class="card col">
        <div class="row"><b>${GL.SLOT_ICON[s]} ${SLOTS[s]}</b><div class="grow"></div>${ui.priceChip(m.price[s])}</div>
        <div class="row wrap"><span>☀️ ${me.fleet.solar[s]}</span><span>🍃 ${me.fleet.wind[s]}</span><span class="mute">(always offered)</span><div class="grow"></div><span class="mute">Demand ${m.demand[s]}</span></div>
        <div class="row"><span>🔥 Gas</span><div class="grow"></div>
          <div class="stepper"><button data-act="gas" data-slot="${s}" data-d="-1" aria-label="Less gas">−</button><div class="val">${me.gas[s]}<span class="mute" style="font-size:.8rem">/${me.fleet.gas[s]}</span></div><button data-act="gas" data-slot="${s}" data-d="1" aria-label="More gas">+</button></div></div>
        <div class="statusline">${st}</div>
      </div>`;
    }).join('');
    return `
      <div class="row wrap"><span class="pill">Estimated profit <b class="${me.prov && me.prov.est < 0 ? 'p-high' : 'p-low'}">${eur(me.prov ? me.prov.est : 0)}</b></span><button class="btn small" data-act="autofit">⚙️ Auto-fit gas</button></div>
      ${cards}${ui.lockBtn(ctx)}`;
  }

  function legacyClearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const body = `<div class="card col"><b>Your promise (blueprint)</b>${[0, 1, 2, 3].map((s) => `<div class="row"><span>${GL.SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span>${GL.brick('solar', me.acc.solar[s])}${GL.brick('wind', me.acc.wind[s])}${GL.brick('gas', me.acc.gas[s])} <b>${me.accTotal[s]}</b> × €${m.price[s]}</span></div>`).join('')}
        <div class="row"><b>Day total</b><div class="grow"></div><b>${eur(me.net)}</b></div></div>`;
    return ui.priceStrip(ctx) + body + `<div class="center mute">Waiting for the host…</div>`;
  }

  function intraday(ctx) {
    const { pub, me } = ctx;
    const L = pub.listings;
    let h = ui.eventsList(ctx);
    h += [0, 1, 2, 3].map((s) => {
      const hole = me.holes[s];
      const mine = L.filter((l) => l.sellerId === me.id && l.slot === s);
      const buyable = L.filter((l) => l.slot === s && l.sellerId !== me.id).sort((a, b) => a.price - b.price);
      const top = hole > 0
        ? `<div class="hole"><b>🚨 ${hole} brick${hole > 1 ? 's' : ''} missing</b> · unfixed fee ≈ ${eur(hole * (pub.market.price[s] + 100))}</div>`
        : `<div class="solid"><b>✅ Balanced</b></div>`;
      const buy = hole > 0 ? (buyable.length ? buyable.map((l) => `<button class="btn warn" data-act="buy" data-id="${l.id}">Buy for €${l.price} <span style="font-weight:400">(${esc(l.seller)})</span></button>`).join('') : '<div class="mute">No offers yet…</div>') : '';
      const sell = me.spare[s] > 0 ? `<div class="mute">Spare: ${me.spare[s]} brick(s). Sell for:</div><div class="row wrap">${[30, 50, 70, 90, 110].map((p) => `<button class="btn small" data-act="list" data-slot="${s}" data-price="${p}">€${p}</button>`).join('')}</div>` : '';
      return `<div class="card col"><b>${GL.SLOT_ICON[s]} ${SLOTS[s]}</b>${top}${buy}${sell}${mine.map((l) => `<div class="listing">Your offer €${l.price}<div class="grow"></div><button class="btn small bad" data-act="cancel" data-id="${l.id}">✕</button></div>`).join('')}</div>`;
    }).join('');
    return h + ui.lockBtn(ctx, '✅ Done trading');
  }

  function gopacs(ctx) {
    const { pub, me } = ctx;
    const g = pub.gop;
    let h = ui.cable(ctx);
    h += g.slots.map((x, s) => {
      if (x.overload <= 0) return '';
      const c = me.gopCaps[s];
      const label = c.side === 'sponge' ? '🧽 Soak up 1 brick' : '💉 Inject 1 brick';
      const why = c.side === 'sponge' ? 'curtail your renewables' : 'run committed spare gas';
      return `<div class="card col"><b>${GL.SLOT_ICON[s]} ${SLOTS[s]} · you are in the ${me.region === 'E' ? 'East' : 'West'}</b><div class="mute">${why}</div>
          <button class="btn warn big" ${c.cap < 1 ? 'disabled' : ''} data-act="gop" data-slot="${s}">${label} → +${eur(g.bounty)}</button>
          ${c.cap < 1 ? '<div class="mute">Nothing available (or that side is already full).</div>' : ''}</div>`;
    }).join('');
    return h + ui.lockBtn(ctx, '✅ Done');
  }

  function live(ctx) {
    const { pub, me } = ctx;
    const lv = pub.live;
    let h = ui.liveHeader(ctx);
    const up = lv.res < 0;
    if (!lv.active) h += `<div class="card center mute">Settling…</div>`;
    else if (Math.abs(lv.res) < 1) h += `<div class="card center ok"><b>🟢 Balanced - nothing to do.</b></div>`;
    else {
      const price = pub.market.price[lv.slot];
      const fuel = pub.rules && pub.rules.gasFuel;
      const label = up ? `🔥 Ramp up gas +1<br><span style="font-size:.9rem;font-weight:500">Earn €${price + 100} (${Number.isFinite(fuel) ? 'fuel −€' + fuel : 'fuel cost applies'})</span>` : `✂️ Curtail surplus −1<br><span style="font-size:.9rem;font-weight:500">Earn €40</span>`;
      const cap = me.assistCap || 0;
      h += `<button class="btn ${up ? 'warn' : 'primary'} big" ${cap < 1 ? 'disabled' : ''} data-act="assist">${label}</button>`;
      if (cap < 1) h += `<div class="center mute">${up ? 'No committed spare gas left.' : 'You have no surplus to curtail.'}</div>`;
    }
    return h;
  }

  GL.views.producer = Object.assign(GL.views.producer || {}, { plan, clearing, intraday, gopacs, live });
})();
