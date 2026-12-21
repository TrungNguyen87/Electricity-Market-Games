// Grid Guardian phone views = THE CONTROL DESK (owner: desk).   Look: docs/art/06-guardian-control-desk.jpg (+ 09 cable, 07 dial zones).
//
//   GL.views.guardian = { plan, clearing, intraday, gopacs, live }          (merged into the registry, never replaced)
//   GL.seesaw(res, Hc, hz, opts)        SHARED brass seesaw + frequency dial (every role's LIVE view).  Beam angle = inline CSS var
//                                       (style="--angle:Ndeg" on the root) so GL.morph + a CSS transition swing it - no JS animation.
//                                       opts: {compact, supply, demand, idle, plates:false, legend:false, slot}   GL.animateSeesaw = no-op.
//   GL.widgets.cable(ctx,{slot,compact}) SHARED East-West cable (full card, or a one-line pill for other roles); '' when there is no cable.
//   GL.actions['desk:*']                predict, prebuy, reserve, bounty (detent label), bounty-slide {input, change}
//   ctx.ui (S.ui.guardian) keeps: draft (the bounty slider position until the server echoes it)
//
// Live data only from pub / me (contract 2.4b): pub.live{slot,active,res,hz,reserveLeft}, pub.market{price,demand,stacks}, pub.events,
// pub.slotLog, pub.gop{slots,cap,bounty,total}, me{predict,reserve[4],bounty,spent,locked}.  Nothing authoritative is computed here:
// the engine decides which way "reserve" pushes; the UI only shows the matching button and says why the other one is locked.
(function () {
  const GL = window.GL;
  const { eur, SLOTS, SLOT_ICON, esc } = GL;
  const ui = GL.ui;
  const A = GL.art;

  const HZ_WARN = 0.15; // amber zone starts at +-0.15 Hz
  const HZ_BLACK = 0.4; // red zone / blackout at +-0.40 Hz
  const PRE = 100; // pre-book price per brick (Fix-It Bazaar time)
  const LIVE_PRICE = 150; // live emergency price per brick
  const FINE = 100; // everybody's blackout fine
  const MAX_PRE = 2; // engine: max 2 pre-booked bricks per slot
  const DETENTS = [30, 60, 80, 100, 120]; // bounty slider notches
  const SLOT_KEY = ['night', 'morning', 'afternoon', 'evening'];

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const num = (v, d) => (Number.isFinite(+v) && v != null && v !== '' ? +v : d);
  const sgn = (n) => (n > 0 ? 1 : n < 0 ? -1 : 0);

  // ───────────────────────────── own sprite (scene art, crate, lock, flag, crown, gear ...) ─────────────────────────────
  function gearPath(teeth, rOut, rIn, cx, cy) {
    let d = '';
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      const pts = [[rIn, a0], [rOut, a0 + step * 0.18], [rOut, a0 + step * 0.42], [rIn, a0 + step * 0.6]];
      pts.forEach((p, j) => {
        const x = (cx + p[0] * Math.cos(p[1])).toFixed(2);
        const y = (cy + p[0] * Math.sin(p[1])).toFixed(2);
        d += (i === 0 && j === 0 ? 'M' : 'L') + x + ' ' + y;
      });
    }
    return d + 'Z';
  }
  const win = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#ds-win)"/>`;
  const SPRITE = `<svg id="ds-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <linearGradient id="ds-sky-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb0f8"/><stop offset=".62" stop-color="#bfe6ff"/><stop offset="1" stop-color="#ffeaa0"/></linearGradient>
    <linearGradient id="ds-sky-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080d2c"/><stop offset=".6" stop-color="#232c66"/><stop offset="1" stop-color="#c8603e"/></linearGradient>
    <linearGradient id="ds-wood-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0b070"/><stop offset=".5" stop-color="#b07a3e"/><stop offset="1" stop-color="#7a4c24"/></linearGradient>
    <linearGradient id="ds-brass-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".4" stop-color="#d9b45a"/><stop offset=".75" stop-color="#9a7424"/><stop offset="1" stop-color="#5e4410"/></linearGradient>
    <radialGradient id="ds-wax" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff8a7a"/><stop offset=".55" stop-color="#d23a3a"/><stop offset="1" stop-color="#7a1010"/></radialGradient>
    <pattern id="ds-win" width="6" height="7" patternUnits="userSpaceOnUse"><rect width="6" height="7" fill="none"/><rect x="1.4" y="1.6" width="2.6" height="3" fill="#ffd36a" opacity=".92"/></pattern>
    <g id="ds-turb"><path d="M0 0V30" stroke="#f4f7fb" stroke-width="2.2" stroke-linecap="round"/><g fill="#fff" stroke="#9fb0c8" stroke-width=".5"><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(120)"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(240)"/></g><circle r="2.6" fill="#e8eef7" stroke="#8a9ab0" stroke-width=".6"/></g>
    <g id="ds-panel"><path d="M0 8L5-1L19-1L14 8Z" fill="#2a66c8" stroke="#cfe6ff" stroke-width=".8"/><path d="M7.5 3.5H12M10 -1V8" stroke="#8fbaf0" stroke-width=".5" fill="none"/></g>
  </defs>
  <symbol id="ds-scene" viewBox="0 0 272 120">
    <rect width="136" height="120" fill="url(#ds-sky-e)"/>
    <g stroke="#ffd43a" stroke-width="2.2" stroke-linecap="round"><path d="M28 6V10M28 42V46M8 26H12M44 26H48M14 12L17 15M39 37L42 40M42 12L39 15M17 37L14 40"/></g><circle cx="28" cy="26" r="11" fill="#ffe45a"/>
    <ellipse cx="86" cy="22" rx="14" ry="4.5" fill="#fff" opacity=".85"/><ellipse cx="96" cy="19" rx="8" ry="5" fill="#fff" opacity=".85"/>
    <path d="M0 76C26 62 58 72 88 64S124 62 136 66V120H0Z" fill="#8bd45e"/>
    <path d="M0 92C26 82 56 90 84 84S120 80 136 86V120H0Z" fill="#5db443"/>
    <path d="M0 104L136 97M0 113L136 108" stroke="#4aa03a" stroke-width="2.4" fill="none"/>
    <use href="#ds-turb" transform="translate(74 48) scale(.95)"/><use href="#ds-turb" transform="translate(108 58) scale(.7)"/><use href="#ds-turb" transform="translate(44 60) scale(.6)"/>
    <use href="#ds-panel" transform="translate(6 94)"/><use href="#ds-panel" transform="translate(30 92)"/><use href="#ds-panel" transform="translate(54 96)"/><use href="#ds-panel" transform="translate(18 104)"/><use href="#ds-panel" transform="translate(44 106)"/>
    <rect x="136" width="136" height="120" fill="url(#ds-sky-w)"/>
    <g fill="#fff" opacity=".9"><circle cx="150" cy="10" r="1"/><circle cx="176" cy="20" r="1.2"/><circle cx="204" cy="8" r="1"/><circle cx="236" cy="16" r="1.1"/><circle cx="260" cy="9" r="1"/><circle cx="188" cy="32" r=".9"/></g>
    <g fill="#1a2046"><rect x="138" y="72" width="17" height="48"/><rect x="157" y="50" width="15" height="70"/><rect x="174" y="80" width="19" height="40"/><rect x="195" y="36" width="16" height="84"/><rect x="213" y="66" width="17" height="54"/><rect x="232" y="46" width="15" height="74"/><rect x="249" y="76" width="15" height="44"/><rect x="262" y="58" width="12" height="62"/></g>
    ${win(138, 72, 17, 48)}${win(157, 50, 15, 70)}${win(174, 80, 19, 40)}${win(195, 36, 16, 84)}${win(213, 66, 17, 54)}${win(232, 46, 15, 74)}${win(249, 76, 15, 44)}${win(262, 58, 12, 62)}
    <path d="M203 36V26M232 46V38" stroke="#6a7298" stroke-width="1.4"/>
    <path d="M136 0V120" stroke="#3a2a08" stroke-width="1.6" opacity=".7"/>
  </symbol>
  <symbol id="ds-gear" viewBox="0 0 48 48"><path d="${gearPath(12, 23, 17.5, 24, 24)}" fill="url(#ds-brass-g)" stroke="#3a2a08" stroke-width="1.3" stroke-linejoin="round"/><circle cx="24" cy="24" r="10" fill="#2a2008" stroke="#3a2a08" stroke-width="1"/><circle cx="24" cy="24" r="6" fill="url(#ds-brass-g)"/><circle cx="24" cy="24" r="2" fill="#3a2a08"/></symbol>
  <symbol id="ds-crate" viewBox="0 0 40 36"><rect x="1.5" y="9" width="37" height="25" rx="2" fill="url(#ds-wood-g)" stroke="#3a2008" stroke-width="1.6"/><path d="M1.5 17.5H38.5M1.5 26H38.5" stroke="#5a3414" stroke-width="1.2" opacity=".7"/><rect x="0.8" y="3.5" width="38.4" height="7.5" rx="2" fill="url(#ds-wood-g)" stroke="#3a2008" stroke-width="1.6"/><rect x="5" y="9" width="4.6" height="25" fill="url(#ds-brass-g)" stroke="#3a2a08" stroke-width=".8"/><rect x="30.4" y="9" width="4.6" height="25" fill="url(#ds-brass-g)" stroke="#3a2a08" stroke-width=".8"/><circle cx="20" cy="22" r="6.4" fill="url(#ds-wax)" stroke="#5a0c0c" stroke-width="1"/><path d="M21.6 17.8L17.6 23.2h3l-1.2 4.2 4.2-5.6h-3z" fill="#fff3b4"/></symbol>
  <symbol id="ds-crate-empty" viewBox="0 0 40 36"><rect x="2" y="9" width="36" height="24" rx="2" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><rect x="2" y="4" width="36" height="6" rx="2" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/></symbol>
  <symbol id="ds-lock" viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="4.5" y="11" width="15" height="11" rx="2.4" fill="currentColor"/><circle cx="12" cy="16.2" r="1.7" fill="#1b1e24"/></symbol>
  <symbol id="ds-flag" viewBox="0 0 30 46"><path d="M5 4V44" stroke="#8a6a22" stroke-width="3.2" stroke-linecap="round"/><path d="M6.5 5L27 11.5L6.5 19Z" fill="#e0344a" stroke="#7a0c1c" stroke-width="1.2" stroke-linejoin="round"/><circle cx="5" cy="4" r="2.6" fill="url(#ds-brass-g)"/></symbol>
  <symbol id="ds-crown" viewBox="0 0 32 24"><path d="M3 21L5 6L11 13L16 3L21 13L27 6L29 21Z" fill="#f6cf4a" stroke="#7a5410" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 21H29" stroke="#7a5410" stroke-width="2.2" stroke-linecap="round"/><circle cx="5" cy="5.5" r="2" fill="#fff3b4"/><circle cx="16" cy="3" r="2" fill="#fff3b4"/><circle cx="27" cy="5.5" r="2" fill="#fff3b4"/></symbol>
  <symbol id="ds-star" viewBox="0 0 24 24"><path d="M12 2.2L14.9 8.6L21.8 9.3L16.6 14L18.2 20.8L12 17.3L5.8 20.8L7.4 14L2.2 9.3L9.1 8.6Z" fill="currentColor" stroke="#6a4a08" stroke-width="1.2" stroke-linejoin="round"/></symbol>
  <symbol id="ds-city" viewBox="0 0 24 24"><g fill="currentColor"><rect x="2" y="11" width="6" height="11" rx="1"/><rect x="9" y="3" width="7" height="19" rx="1"/><rect x="17" y="8" width="5" height="14" rx="1"/></g><g fill="#12182c"><rect x="4" y="14" width="2" height="2"/><rect x="11" y="6" width="3" height="2"/><rect x="11" y="11" width="3" height="2"/><rect x="11" y="16" width="3" height="2"/><rect x="18.8" y="11" width="1.6" height="2"/></g></symbol>
  <symbol id="ds-robot" viewBox="0 0 24 24"><g fill="currentColor"><rect x="4" y="8" width="16" height="12" rx="3"/><rect x="11" y="3" width="2" height="5"/><circle cx="12" cy="3" r="1.8"/><rect x="1.5" y="12" width="2" height="4" rx="1"/><rect x="20.5" y="12" width="2" height="4" rx="1"/></g><g fill="#12182c"><circle cx="9" cy="13" r="2"/><circle cx="15" cy="13" r="2"/><rect x="8.5" y="16.5" width="7" height="1.6" rx=".8"/></g></symbol>
  <symbol id="ds-home" viewBox="0 0 24 24"><path d="M3 12L12 3L21 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 11V21H18.5V11" fill="currentColor"/><rect x="10" y="14" width="4" height="7" fill="#12182c"/></symbol>
  </svg>`;
  function injectSprite() {
    if (document.getElementById('ds-sprite')) return;
    const host = document.body || document.documentElement;
    if (host) host.insertAdjacentHTML('afterbegin', SPRITE);
  }
  injectSprite();
  if (!document.getElementById('ds-sprite')) document.addEventListener('DOMContentLoaded', injectSprite);

  const sym = (id, cls, extra) => `<svg class="${cls || ''}" viewBox="${extra || '0 0 24 24'}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const bolt = (px) => (A.icon ? A.icon('bolt', { size: px || 16 }) : '⚡');

  // ───────────────────────────── frequency helpers ─────────────────────────────
  function zoneOf(hz) {
    const dev = Math.abs(num(hz, 50) - 50);
    return dev >= HZ_BLACK - 1e-9 ? 'bad' : dev >= HZ_WARN - 1e-9 ? 'warn' : 'ok';
  }
  const ZONE_WORD = { ok: 'Safe', warn: 'Warning', bad: 'Blackout' };
  const ZONE_MARK = { ok: '●', warn: '▲', bad: '■' }; // never colour alone: circle / triangle / square
  function angleOf(res, Hc) {
    if (!res) return 0;
    const a = clamp((-res / Math.max(1, Hc)) * 11, -14, 14); // short (res < 0) -> the demand pan (right) goes down
    return Math.abs(a) < 4 ? sgn(a) * 4 : Math.round(a * 10) / 10; // a non-zero imbalance always tilts visibly
  }
  function livePub() {
    try {
      return (GL.player && GL.player.S && GL.player.S.pub) || null;
    } catch (e) {
      return null;
    }
  }
  // cubes for the supply pan: the accepted mix of the slot (solar at the bottom, then wind, gas, import), sampled to n cubes
  function supplyKinds(pub, slot, n) {
    const st = pub && pub.market && pub.market.stacks && pub.market.stacks[slot];
    let list = [];
    if (st) {
      ['solar', 'wind', 'gas'].forEach((k) => {
        for (let i = 0; i < num(st[k] && st[k].acc, 0); i++) list.push(k);
      });
      for (let i = 0; i < num(st.import, 0); i++) list.push('import');
    }
    if (!list.length) list = ['solar', 'wind', 'wind', 'gas'];
    const shown = Math.min(n, 9);
    const out = [];
    for (let i = 0; i < shown; i++) out.push(list[Math.min(list.length - 1, Math.floor(((i + 0.5) * list.length) / shown))]);
    return out;
  }

  const CAP_CUBES = 9;
  function panHtml(side, kinds, total) {
    const rows = [];
    for (let i = 0; i < kinds.length; i += 3) rows.push(kinds.slice(i, i + 3));
    const cubes = rows.map((r) => `<span class="ds-row">${r.map((k) => A.brick(k, { size: 'xs', decorative: true })).join('')}</span>`).join('');
    const more = total > CAP_CUBES ? `<span class="ds-more">+${total - CAP_CUBES}</span>` : '';
    return `<span class="ds-pan ${side}"><span class="ds-pan-in"><svg class="ds-chain" viewBox="0 0 56 40" preserveAspectRatio="none" aria-hidden="true"><path d="M28 0L3 40M28 0L53 40"/></svg>${more}<span class="ds-cubes">${cubes}</span><i class="ds-dish"></i></span></span>`;
  }

  // ───────────────────────────── GL.seesaw ─────────────────────────────
  // The brass frequency dial (art 06 / 07) over a brass balance with supply cubes left, demand cubes right.
  function seesaw(res, Hc, hz, opts) {
    opts = opts || {};
    res = num(res, 0);
    Hc = Math.max(1, num(Hc, 1));
    hz = num(hz, 50);
    const compact = !!opts.compact;
    const idle = !!opts.idle;
    const zone = idle ? 'ok' : zoneOf(hz);
    const angle = idle ? 0 : angleOf(res, Hc);
    const pub = livePub();
    const slot = opts.slot != null ? opts.slot : pub && pub.live ? pub.live.slot : -1;
    let demand = opts.demand;
    if (demand == null) demand = pub && pub.market && pub.market.demand && slot >= 0 ? num(pub.market.demand[slot], null) : null;
    if (demand == null) demand = Math.max(6, Math.abs(res) + 4);
    const supply = opts.supply != null ? num(opts.supply, 0) : Math.max(0, demand + res);
    const state = idle ? 'Standby' : ZONE_WORD[zone];
    const hzTxt = idle ? '50.00 Hz' : hz.toFixed(2) + ' Hz';
    const ε = 0.0001;
    const dial = A.dial({
      min: 49.5,
      max: 50.5,
      value: idle ? 50 : hz,
      face: 'parch',
      size: compact ? 's' : 'm',
      label: '',
      valueText: hzTxt,
      sublabel: state,
      ghostValue: opts.ghostHz,
      cls: 'ds-dial',
      zones: [
        { from: 49.5, to: 49.6 + ε, cls: 'bad' },
        { from: 49.6 + ε, to: 49.85 + ε, cls: 'warn' },
        { from: 49.85 + ε, to: 50.15 - ε, cls: 'ok' },
        { from: 50.15 - ε, to: 50.4 - ε, cls: 'warn' },
        { from: 50.4 - ε, to: 50.5, cls: 'bad' },
      ],
      ticks: [{ v: 49.6, label: '49.60' }, { v: 50, label: '' }, { v: 50.4, label: '50.40' }],
    });
    const sup = idle ? ['ghost', 'ghost', 'ghost'] : supplyKinds(pub, slot, supply);
    const dem = idle ? ['ghost', 'ghost', 'ghost'] : new Array(Math.min(demand, CAP_CUBES)).fill('wind');
    const legend = opts.legend === true
      ? `<div class="ds-legend" aria-hidden="true"><span class="lg ok"><i>${ZONE_MARK.ok}</i>Safe <small>±${HZ_WARN.toFixed(2)}</small></span><span class="lg warn"><i>${ZONE_MARK.warn}</i>Warning</span><span class="lg bad"><i>${ZONE_MARK.bad}</i>Blackout <small>±${HZ_BLACK.toFixed(2)}</small></span></div>`
      : '';
    const brickWord = (n) => (n === 1 ? 'brick' : 'bricks');
    const plates = opts.plates === false || idle
      ? ''
      : `<div class="ds-plates"><div class="ds-plate sup${supply >= 100 ? ' is-long' : ''}" aria-label="Supply: ${supply} ${brickWord(supply)}"><small>Supply:</small><b>${supply}</b><i>${brickWord(supply)}</i></div><div class="ds-plate dem${demand >= 100 ? ' is-long' : ''}" aria-label="Demand: ${demand} ${brickWord(demand)}"><small>Demand:</small><b>${demand}</b><i>${brickWord(demand)}</i></div></div>`;
    const verdict = idle
      ? 'Standby: the grid is calm at 50.00 hertz.'
      : res === 0
        ? `The grid is balanced at ${hz.toFixed(2)} hertz.`
        : `The grid is ${res < 0 ? 'short' : 'long'} by ${Math.abs(res)} ${Math.abs(res) === 1 ? 'brick' : 'bricks'}: ${hz.toFixed(2)} hertz, ${state.toLowerCase()} zone. Supply ${supply}, demand ${demand}.`;
    const scale = `<div class="ds-scale">
        <div class="ds-beam" aria-hidden="true"><i class="ds-beam-bar"></i>${panHtml('sup', sup, idle ? 0 : supply)}${panHtml('dem', dem, idle ? 0 : demand)}</div>
        <i class="ds-pillar"></i><i class="ds-base"></i><span class="ds-hub">${sym('ds-gear', '', '0 0 48 48')}</span>${plates}
      </div>`;
    const inner = `${dial}${legend}${scale}<p class="gl-sr">${esc(verdict)}</p>`;
    return `<div class="ds-ss zn-${zone}${compact ? ' is-compact' : ''}${idle ? ' is-idle' : ''}" style="--angle:${angle}deg" data-zone="${zone}" role="group" aria-label="Grid balance seesaw and frequency dial">${A.panel(inner, { cls: 'navy ds-ss-panel', title: 'SYSTEM FREQUENCY (Hz)' })}</div>`;
  }
  GL.seesaw = seesaw;
  GL.animateSeesaw = function () {}; // the beam is driven by a CSS custom property: nothing to animate from JS

  // ───────────────────────────── GL.widgets.cable ─────────────────────────────
  function cableModel(ctx, slot) {
    const pub = ctx.pub;
    const g = pub && pub.gop;
    if (!g || !g.slots || !g.slots[slot]) return null;
    const x = g.slots[slot];
    const cap = Math.max(1, num(g.cap, 3));
    const load = Math.abs(num(x.flow, 0));
    const over = num(x.overload, 0);
    const relief = num(x.relief, 0);
    const burst = num(x.burst, 0);
    const pct = Math.round((load / cap) * 100);
    let st = 'ok';
    if (over > 0) st = burst > 0 ? 'trip' : relief >= over ? 'solved' : 'over';
    return { g, x, cap, load, over, relief, burst, pct, st, from: x.exporter === 'W' ? 'W' : 'E', slot };
  }
  const CABLE_WORD = { ok: 'Cable fine', over: 'OVERLOAD', solved: 'FIXED', trip: 'TRIPPED' };
  function cable(ctx, o) {
    o = o || {};
    const pub = ctx.pub;
    const g = pub && pub.gop;
    if (!g || !g.slots) return '';
    let slot = o.slot;
    if (slot == null) slot = pub.live && pub.live.slot >= 0 ? pub.live.slot : Math.max(0, g.slots.findIndex((s) => s.overload > 0));
    slot = clamp(Math.floor(num(slot, 0)), 0, 3);
    const c = cableModel(ctx, slot);
    if (!c) return '';
    const pctTxt = `${c.pct}%${c.st === 'over' || c.st === 'trip' ? '!' : ''}`;
    const dir = c.from === 'E' ? 'East to West' : 'West to East';
    const aria = `${SLOTS[slot]} cable, ${dir}: ${c.load} of ${c.cap} bricks, ${pctTxt}. ${CABLE_WORD[c.st]}${c.over ? `. Paired relief ${c.relief} of ${c.over}` : ''}${c.burst ? `. ${c.burst} bricks cut off` : ''}`;
    const fillP = clamp(c.load / (c.cap * 2), 0, 1);
    if (o.compact) {
      return `<div class="ds-pill st-${c.st} from-${c.from}" data-key="cable-${slot}" role="img" aria-label="${esc(aria)}">
        <span class="ds-pill-slot">${A.icon(SLOT_KEY[slot], { size: 20 })}</span>
        <span class="ds-pill-ends">${A.icon('sun', { size: 18 })}${sym('ds-city', 'ds-ic-city')}</span>
        <span class="ds-pill-tube"><i style="--p:${(fillP * 100).toFixed(0)}%"></i><b class="ds-pill-dir">${c.from === 'E' ? '→' : '←'}</b></span>
        <span class="ds-pill-load"><b>${c.load}/${c.cap}</b> ${c.load === 1 ? 'brick' : 'bricks'}</span><em>${CABLE_WORD[c.st]}</em></div>`;
    }
    const pips = c.over > 0
      ? `<div class="ds-relief"><span class="ds-relief-t">Paired relief ${c.relief}/${c.over}</span><span class="ds-pips" aria-hidden="true">${Array.from({ length: Math.min(c.over, 8) }, (_, i) => `<i class="${i < c.relief ? 'on' : ''}"></i>`).join('')}</span></div>`
      : `<div class="ds-relief"><span class="ds-relief-t">${c.st === 'ok' ? 'Room to spare on this cable' : ''}</span></div>`;
    const sides = c.over > 0
      ? `<div class="ds-sides"><span class="sp">${c.from === 'E' ? 'East soaks up' : 'West soaks up'} <b>${num(c.x.sponge, 0)}/${c.over}</b></span><span class="ij">${c.from === 'E' ? 'West injects' : 'East injects'} <b>${num(c.x.inject, 0)}/${c.over}</b></span></div>`
      : '';
    const loadTxt = c.st === 'trip' ? `TRIPPED: ${c.burst} ${c.burst === 1 ? 'brick' : 'bricks'} cut off` : `LOAD: ${c.load}/${c.cap} BRICKS (${pctTxt})`;
    const mark = { ok: '●', over: '▲', solved: '✔', trip: '■' }[c.st];
    return `<div class="ds-cable st-${c.st} from-${c.from}" data-key="cable-${slot}" role="group" aria-label="${esc(aria)}">
      <div class="ds-cable-head"><span class="ds-ch-slot">${A.icon(SLOT_KEY[slot], { size: 20 })}${SLOTS[slot]}</span><span class="ds-ch-state"><i aria-hidden="true">${mark}</i>${CABLE_WORD[c.st]}</span></div>
      <div class="ds-cable-scene">
        <svg class="ds-cable-bg" viewBox="0 0 272 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#ds-scene"/></svg>
        <span class="ds-tag east">${A.icon('sun', { size: 18 })}EAST</span><span class="ds-tag west">WEST${sym('ds-city', 'ds-ic-city')}</span>
        <span class="ds-tube" style="--p:${(fillP * 100).toFixed(0)}%" aria-hidden="true"><i class="ds-tube-fill"><i class="ds-chev"></i></i><i class="ds-capmark"></i><i class="ds-spark a"></i><i class="ds-spark b"></i><i class="ds-spark c"></i></span>
        <span class="ds-flow" aria-hidden="true">${c.from === 'E' ? 'East ➜ West' : 'West ➜ East'}</span>
      </div>
      <div class="ds-loadbar"><b class="ds-state">${c.st === 'solved' ? '✔' : c.st === 'ok' ? '●' : '▲'}</b><span>${loadTxt}</span></div>
      ${pips}${sides}</div>`;
  }
  GL.widgets = GL.widgets || {};
  GL.widgets.cable = cable;

  // ───────────────────────────── small shared pieces ─────────────────────────────
  function chassis(inner, cls, hz) {
    return `<div class="desk ${cls || ''}"${hz ? ` data-zone="${hz}"` : ''}><div class="ds-hazard gl-hazard" aria-hidden="true"></div><i class="ds-knob" aria-hidden="true"></i><i class="ds-lamp" aria-hidden="true"></i>${inner}</div>`;
  }
  const coach = (html) => `<p class="ds-coach" role="note"><span class="ds-coach-ic" aria-hidden="true">${bolt(18)}</span><span>${html}</span></p>`;
  const priceTile = (ctx, s, extra) => {
    const m = ctx.pub.market;
    return `<div class="ds-tile ${extra || ''}" data-key="tile${s}">${A.sky(s)}<span class="ds-tile-p">${ui.priceChip(m.price[s])}</span>${m.stacks && m.stacks[s] && m.stacks[s].import ? `<span class="ds-tile-imp">${A.brick('import', { size: 'xs', decorative: true })}<span>import</span></span>` : ''}</div>`;
  };
  function crates(n, max, slot) {
    let h = '';
    for (let i = 0; i < max; i++) h += i < n ? `<svg class="ds-crate is-full" viewBox="0 0 40 36" aria-hidden="true"><use href="#ds-crate"/></svg>` : `<svg class="ds-crate is-empty" viewBox="0 0 40 36" aria-hidden="true"><use href="#ds-crate-empty"/></svg>`;
    return `<span class="ds-crates" data-crate-slot="${slot == null ? '' : slot}" role="img" aria-label="${n} of ${max} backup crates sealed">${h}</span>`;
  }
  const spentChip = (me) => `<div class="ds-treasury"><span>Treasury spent</span>${A.coin(eur(me.spent || 0), { kind: (me.spent || 0) > 0 ? 'minus' : 'plain', size: 'm' })}</div>`;
  const lockBox = (ctx, label) => `<div class="ds-lock">${ui.lockBtn(ctx, label)}</div>`;

  function vaultPreview(ctx) {
    const l3 = ctx.level >= 3;
    return A.panel(`<div class="ds-vault-door"><i class="ds-hinge a"></i><i class="ds-hinge b"></i>
        <span class="ds-wheel big">${sym('ds-gear', '', '0 0 48 48')}</span>
        <div class="ds-vault-txt">
          <span class="ds-vault-line">${sym('ds-lock', 'ds-lockic')}<b>Opens when delivery starts.</b></span>
          <span class="ds-vault-line">${l3 ? `Pre-book backup for <b>${eur(PRE)}</b> in the Fix-It Bazaar. Live emergency: <b>${eur(LIVE_PRICE)}</b>.` : `Backup bricks cost <b>${eur(LIVE_PRICE)}</b> each, only when needed.`}</span></div>
      </div>`, { cls: 'iron ds-vault is-closed', title: 'Spinning Reserve Vault' });
  }

  // ───────────────────────────── PLAN ─────────────────────────────
  function plan(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    if (pub.level === 1) {
      if (pub.settings && pub.settings.disableL1Guardian) {
        return chassis(`<div class="cm-l1-switch"><p>🚫 Grid Guardian is disabled in Level 1 by the host. Switch to Household or Producer to play this round, or wait for Level 2!</p><div class="cm-l1-btns"><button type="button" class="btn small" data-act="role" data-role="HOUSEHOLD">🏠 Switch to Household</button><button type="button" class="btn small" data-act="role" data-role="PRODUCER">⚡ Switch to Producer</button></div></div>
          <p class="ds-wait">You will be active as Grid Guardian starting in Level 2…</p>`, 'is-standby');
      }
      const sel = me.predict;
      const locked = !!me.locked;
      const cards = [0, 1, 2, 3].map((s) => {
        const on = sel === s;
        return `<button type="button" class="ds-pick${on ? ' is-on' : ''}" role="radio" aria-checked="${on}" ${locked ? 'disabled' : ''} data-act="desk:predict" data-slot="${s}" data-key="pick${s}" aria-label="${SLOTS[s]}, price estimate €${m.price[s]}${on ? ', your pick' : ''}">
          ${A.sky(s)}<span class="ds-pick-p">${ui.priceChip(m.price[s])}</span>
          <span class="ds-pick-foot">${on ? `${sym('ds-crown', 'ds-crown-s', '0 0 32 24')}<b>Your pick</b>` : locked ? '<span>Locked</span>' : '<span>Tap to pick</span>'}</span>
          ${on ? `<span class="ds-flag" data-key="flag${s}">${sym('ds-flag', '', '0 0 30 46')}</span>` : ''}
        </button>`;
      }).join('');
      return chassis(`<div class="cm-l1-switch"><p>👀 In Level 1, Guardian only guesses the peak price. Want to play actively?</p><div class="cm-l1-btns"><button type="button" class="btn small" data-act="role" data-role="HOUSEHOLD">🏠 Switch to Household</button><button type="button" class="btn small" data-act="role" data-role="PRODUCER">⚡ Switch to Producer</button></div></div>
        ${A.panel(`<div class="ds-forecast-head">${coach('Which part of the day will cost the most? <b>Plant your flag.</b>')}</div>
          <div class="ds-picks" role="radiogroup" aria-label="Which time of day will be the most expensive?">${cards}</div>
          <p class="ds-foot">Prices move while others plan. You score on the final prices.</p>`, { cls: 'navy ds-forecast', title: 'Peak Price Forecaster' })}
        ${lockBox(ctx, '🔒 Lock my forecast')}`, 'is-forecast');
    }
    // levels 2-4: the control desk on standby
    return chassis(`${coach('Your shift starts when delivery begins.')}
      ${seesaw(0, pub.counts.hh, 50, { compact: true, idle: true, legend: true })}
      <div class="ds-board" role="list" aria-label="Price of each time of day">${[0, 1, 2, 3].map((s) => `<div role="listitem">${priceTile(ctx, s)}</div>`).join('')}</div>
      ${vaultPreview(ctx)}
      ${lockBox(ctx, '👍 Ready')}`, 'is-standby');
  }

  // ───────────────────────────── CLEARING ─────────────────────────────
  function clearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const strip = `<div class="ds-board" role="list" aria-label="Final price of each time of day">${[0, 1, 2, 3].map((s) => `<div role="listitem">${priceTile(ctx, s)}</div>`).join('')}</div>`;
    if (pub.level === 1) {
      if (pub.settings && pub.settings.disableL1Guardian) {
        return chassis(`<div class="cm-l1-switch"><p>🚫 Grid Guardian is disabled in Level 1 by the host. Switch to Household or Producer to play this round, or wait for Level 2!</p><div class="cm-l1-btns"><button type="button" class="btn small" data-act="role" data-role="HOUSEHOLD">🏠 Switch to Household</button><button type="button" class="btn small" data-act="role" data-role="PRODUCER">⚡ Switch to Producer</button></div></div>
          <p class="ds-wait">You will be active as Grid Guardian starting in Level 2…</p>`, 'is-standby');
      }
      const peak = Math.max(...m.price);
      const peaks = [0, 1, 2, 3].filter((s) => m.price[s] === peak);
      const pick = me.predict;
      const hit = pick != null && m.price[pick] === peak;
      const stars = pick == null ? 0 : hit ? 3 : 1; // the same rule the engine scores at the end of the level
      const head = pick == null ? 'You skipped the forecast.' : hit ? 'Spot on! You found the peak.' : 'Not this time.';
      const tiles = [0, 1, 2, 3].map((s) => {
        const isPeak = peaks.includes(s);
        const isPick = pick === s;
        return `<div class="ds-res${isPeak ? ' is-peak' : ''}${isPick ? ' is-pick' : ''}" data-key="res${s}" role="listitem" aria-label="${SLOTS[s]}, €${m.price[s]}${isPeak ? ', the peak' : ''}${isPick ? ', your pick' : ''}">
          ${A.sky(s)}<span class="ds-tile-p">${ui.priceChip(m.price[s])}</span>
          <span class="ds-res-tags">${isPeak ? `<span class="tg peak">${sym('ds-crown', 'ds-crown-s', '0 0 32 24')}Peak</span>` : ''}${isPick ? `<span class="tg pick">${sym('ds-flag', 'ds-flag-s', '0 0 30 46')}You</span>` : ''}</span></div>`;
      }).join('');
      const starRow = [1, 2, 3].map((i) => `<span class="ds-star${i <= stars ? ' on' : ''}">${sym('ds-star')}</span>`).join('');
      return chassis(`${A.panel(`<div class="ds-verdict ${hit ? 'is-hit' : pick == null ? 'is-none' : 'is-miss'}" role="status" aria-live="polite" data-hit="${hit ? 1 : 0}">
          <div class="ds-stars" aria-label="${stars} of 3 stars">${starRow}</div>
          <b class="ds-verdict-t">${head}</b>
          <span class="ds-verdict-s">${peaks.length === 1 ? `The peak was ${SLOT_ICON[peaks[0]]} ${SLOTS[peaks[0]]}` : `Peak: ${peaks.map((s) => SLOT_ICON[s] + ' ' + SLOTS[s]).join(' and ')}`} at ${eur(peak)}.</span></div>
          <div class="ds-board is-res" role="list" aria-label="Final price of each time of day">${tiles}</div>`, { cls: 'navy ds-forecast', title: 'Forecast result' })}
        <p class="ds-wait">Waiting for the host…</p>`, 'is-forecast');
    }
    return chassis(`${coach('Prices are set. <b>Next: real-world delivery.</b>')}${strip}
      ${seesaw(0, pub.counts.hh, 50, { compact: true, idle: true })}<p class="ds-wait">Waiting for the host…</p>`, 'is-standby');
  }

  // ───────────────────────────── INTRADAY ─────────────────────────────
  function intraday(ctx) {
    const { pub, me } = ctx;
    const locked = !!me.locked;
    const evBySlot = {};
    (pub.events || []).forEach((e) => (evBySlot[e.slot] = e));
    const booked = (me.reserve || [0, 0, 0, 0]).reduce((a, b) => a + b, 0);
    const radar = ui.eventsList(ctx);
    const rows = [0, 1, 2, 3].map((s) => {
      const n = (me.reserve && me.reserve[s]) || 0;
      const full = n >= MAX_PRE;
      const e = evBySlot[s];
      return `<li class="ds-drawer${n ? ' has-crates' : ''}" data-key="dr${s}">
        <span class="ds-dr-sky">${A.sky(s)}${e ? `<span class="ds-dr-ev" title="${esc(e.label)}" aria-label="${esc(e.label)}">${esc(e.icon)}</span>` : ''}</span>
        ${crates(n, MAX_PRE, s)}
        <button type="button" class="ds-book${full ? ' is-full' : ''}" data-act="desk:prebuy" data-slot="${s}" ${full || locked ? 'disabled' : ''} aria-label="${full ? SLOTS[s] + ': two backup bricks booked, full' : 'Pre-book one backup brick for ' + SLOTS[s] + ' for €' + PRE}">${full ? '<b>Full</b>' : `<b>+ Book</b><em>${eur(PRE)}</em>`}</button>
      </li>`;
    }).join('');
    const vault = A.panel(`<div class="ds-prices"><span class="ds-price pre"><small>Pre-book (Intraday)</small><b>${eur(PRE)}</b></span><span class="ds-price live"><small>Live emergency</small><b>${eur(LIVE_PRICE)}</b></span></div>
        <p class="ds-save"><b>Save ${eur(LIVE_PRICE - PRE)}</b> on every backup brick you use.</p>
        <ul class="ds-drawers" aria-label="Pre-book backup bricks for each time of day">${rows}</ul>
        <p class="ds-foot">${locked ? 'Locked in. Tap the button below to book more.' : booked ? `${booked} crate${booked === 1 ? '' : 's'} sealed. Unused crates are not refunded.` : 'Crates are sealed in the vault until delivery.'}</p>`, { cls: 'iron ds-vault', title: 'Spinning Reserve Vault' });
    return chassis(`${coach('Book backup now. It costs <b>less</b> than in live delivery.')}
      ${radar ? `<div class="ds-radar">${radar}</div>` : ''}
      ${vault}${spentChip(me)}${lockBox(ctx, '✅ Done')}`, 'is-intraday');
  }

  // ───────────────────────────── the cable bounty phase (level 4) ─────────────────────────────
  const tierOf = (v) => (v < 50 ? { k: 'none', t: 'No helper robots join. The cable may trip!' } : v < 80 ? { k: 'half', t: 'Half of the helper robots join.' } : { k: 'all', t: 'All helper robots join!' });
  function gopacs(ctx) {
    const { pub, me, ui: u } = ctx;
    const g = pub.gop;
    const locked = !!me.locked;
    if (u.draft && (me.bounty === u.draft.v || Date.now() - u.draft.at > 2500)) u.draft = null;
    const v = u.draft ? u.draft.v : num(me.bounty, num(g && g.bounty, 60));
    let idx = DETENTS.indexOf(v);
    if (idx < 0) idx = DETENTS.reduce((best, d, i) => (Math.abs(d - v) < Math.abs(DETENTS[best] - v) ? i : best), 0);
    const tier = tierOf(v);
    const over = g.slots.map((x, s) => ({ x, s })).filter((o) => o.x.overload > 0);
    const cables = over.length ? over.map((o) => cable(ctx, { slot: o.s })).join('') : '<p class="ds-foot">Every cable is fine. Nothing to fix.</p>';
    const total = num(g.total, over.reduce((a, o) => a + o.x.overload, 0));
    const labels = DETENTS.map((d, i) => `<button type="button" class="ds-dl${i === idx ? ' is-on' : ''}" style="--i:${i}" data-act="desk:bounty" data-v="${d}" ${locked ? 'disabled' : ''} aria-label="Set the bounty to €${d}" aria-pressed="${i === idx}">${eur(d)}</button>`).join('');
    const slider = `<div class="ds-bounty">
        <div class="ds-b-read" aria-hidden="true">${A.coin(eur(v), { kind: 'plain', size: 'l' })}<span>for each brick a helper moves</span></div>
        <div class="ds-slide"><div class="ds-notches" aria-hidden="true">${DETENTS.map((_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
          <input class="ds-range" type="range" min="0" max="4" step="1" value="${idx}" ${locked ? 'disabled' : ''} data-act="desk:bounty-slide" aria-label="Cable bounty per brick" aria-valuetext="${eur(v)} per brick"></div>
        <div class="ds-dls">${labels}</div>
        <p class="ds-tier t-${tier.k}" role="status" aria-live="polite"><span class="ic" aria-hidden="true">${tier.k === 'none' ? '✖' : tier.k === 'half' ? '◐' : '✔'}</span>${sym('ds-robot', 'ds-robot-i')}<span>${tier.t}</span></p>
        <p class="ds-hint">Low = nobody helps and the cable trips. High = burns your budget.</p>
        <p class="ds-cost">Each fixed pair costs you <b>${eur(2 * v)}</b>. All ${total} fixed: <b>${eur(2 * v * total)}</b>.</p>
      </div>`;
    return chassis(`${coach('Pick a bounty. <b>Helpers earn it</b> by fixing the cable.')}
      <div class="ds-cables">${cables}</div>
      ${A.panel(slider, { cls: 'parch ds-bounty-panel', title: 'Cable bounty' })}
      ${spentChip(me)}${lockBox(ctx, '✅ Done')}`, 'is-cable');
  }

  // ───────────────────────────── LIVE: the control desk ─────────────────────────────
  function ribbon(ctx) {
    const { pub } = ctx;
    const lv = pub.live || {};
    const log = pub.slotLog || [];
    const evBy = {};
    (pub.events || []).forEach((e) => {
      if (e.revealed || e.known) evBy[e.slot] = e;
    });
    return `<ol class="ds-ribbon" aria-label="The day, slot by slot">${[0, 1, 2, 3].map((s) => {
      const done = log.find((x) => x.slot === s);
      const now = lv.slot === s;
      const cls = now ? 'is-now' : done ? 'is-done' : 'is-next';
      const mark = done ? (done.blackout ? `<span class="ds-rb-badge bad" aria-hidden="true">■</span>` : `<span class="ds-rb-badge ok" aria-hidden="true">✓</span>`) : '';
      const ev = evBy[s] ? `<span class="ds-rb-ev" aria-hidden="true">${esc(evBy[s].icon)}</span>` : '';
      const txt = now ? 'live now' : done ? (done.blackout ? 'blackout' : 'settled at ' + num(done.hz, 50).toFixed(2) + ' hertz') : 'coming up';
      return `<li class="ds-rb ${cls}" data-key="rb${s}" ${now ? 'aria-current="step"' : ''} aria-label="${SLOTS[s]}, ${txt}">${A.sky(s)}${mark}${ev}</li>`;
    }).join('')}</ol>`;
  }

  function resBtn(kind, st) {
    const up = kind === 'up';
    const label = up ? 'Upward reserve' : 'Downward absorb';
    const main = up ? `UPWARD<br>RESERVE <i>(+1${bolt(15)})</i>` : `DOWNWARD<br>ABSORB <i>(−1${bolt(15)})</i>`;
    let sub;
    if (st.ready) sub = st.free ? `<b class="free">FREE</b> <span>pre-booked</span>` : `<span>${st.shared ? 'Shared cost' : 'Live emergency'}</span> <b>${eur(LIVE_PRICE)}</b>`;
    else sub = `${sym('ds-lock', 'ds-lockic')}<span>${esc(st.why)}</span>`;
    const aria = st.ready ? `${label}. ${st.free ? 'Free, pre-booked.' : (st.shared ? 'Shared cost, €' : 'Live emergency, €') + LIVE_PRICE + '.'} ${st.preview || ''}` : `${label}. Locked. ${st.why}`;
    return `<button type="button" class="ds-resbtn ${kind} ${st.ready ? 'is-ready' : 'is-locked'}" data-act="desk:reserve" data-dir="${kind}" ${st.ready ? '' : 'disabled'} aria-label="${esc(aria)}"><span class="ds-rb-main">${main}</span><span class="ds-rb-sub">${sub}</span>${st.ready && st.preview ? `<small>${esc(st.preview)}</small>${GL.frequencyPreview(st.hz, st.nextHz)}` : ''}</button>`;
  }

  function live(ctx) {
    const { pub, me } = ctx;
    const lv = pub.live || { slot: -1, active: false, res: 0, hz: 50, reserveLeft: 0 };
    const Hc = (pub.counts && pub.counts.hh) || 1;
    const slot = lv.slot;
    const active = !!lv.active && slot >= 0;
    const res = num(lv.res, 0);
    const hz = num(lv.hz, 50);
    const zone = zoneOf(hz);
    const short = res < 0;
    const long = res > 0;
    const balanced = Math.abs(res) < 1;
    const left = num(lv.reserveLeft, 0);
    const entry = (pub.slotLog || []).find((x) => x.slot === slot);
    const pre = slot >= 0 && me.reserve ? num(me.reserve[slot], 0) : 0;
    const paused = !!pub.paused;
    const queued = pub.level === 2 && me.dispatchQueued;
    const nextHz = (delta) => Math.max(49.2, Math.min(50.8, 50 + 0.2 * (res + delta) / Hc));

    // which reserve button is the relevant one, and why the other is locked
    const why = (dir) => {
      if (paused) return 'Paused by the host';
      if (queued) return 'Your action is already queued';
      if (slot < 0) return 'Waiting for delivery to start';
      if (!active) return 'This time of day is over';
      if (balanced) return 'Nothing to fix: balanced';
      if (left < 1) return 'Reserve used up for now';
      return dir === 'up' ? 'Locked: too much power' : 'Locked: not enough power';
    };
    const upReady = active && !paused && !queued && short && left >= 1;
    const downReady = active && !paused && !queued && long && left >= 1;
    const shared = pub.level === 2 && pub.settings && pub.settings.l2Reserve;
    const upSt = { ready: upReady, free: pre > 0, shared, hz, nextHz: nextHz(1), why: why('up'), preview: pub.level === 2 ? `Grid: ${hz.toFixed(2)} → ${nextHz(1).toFixed(2)} Hz; ${shared ? `your share €${me.reserveShare}` : 'cost €150'}.` : '' };
    const downSt = { ready: downReady, free: pre > 0, shared, hz, nextHz: nextHz(-1), why: why('down'), preview: pub.level === 2 ? `Grid: ${hz.toFixed(2)} → ${nextHz(-1).toFixed(2)} Hz; ${shared ? `your share €${me.reserveShare}` : 'cost €150'}.` : '' };

    // status banner (one polite live region): what is going on, in one short sentence
    let banner;
    const bricks = `${Math.abs(res)}`;
    if (slot < 0) banner = { k: 'info', ic: '◆', t: 'Getting the desk ready…' };
    else if (!active && entry && entry.blackout) banner = { k: 'bad', ic: '■', t: `BLACKOUT! Everybody pays ${eur(FINE)}.` };
    else if (!active) banner = { k: 'ok', ic: '✔', t: `Settled at ${hz.toFixed(2)} Hz.` };
    else if (zone === 'bad') banner = { k: 'bad', ic: '■', t: 'BLACKOUT ALARM! Act now!' };
    else if (zone === 'warn') banner = { k: 'warn', ic: '▲', t: `Warning! Use ${short ? 'UPWARD RESERVE' : 'DOWNWARD ABSORB'}.` };
    else if (balanced) banner = { k: 'ok', ic: '✔', t: `${hz.toFixed(2)} Hz: nothing to do.` };
    else banner = { k: 'info', ic: '◆', t: `${short ? 'Short' : 'Long'} by ${bricks}. Still safe.` };
    if (pub.level === 2 && active && !balanced) banner = { k: zone === 'bad' ? 'bad' : 'warn', ic: zone === 'bad' ? '■' : '▲', t: `${zone === 'bad' ? 'BLACKOUT DANGER' : short ? 'SHORTAGE' : 'SURPLUS'} (${hz.toFixed(2)} Hz) — ${left} backup brick(s) left${shared ? `; your share €${me.reserveShare} each` : ''}. ${left ? 'Wait for players or act now.' : 'Ask players to act.'}` };
    if (pub.level === 2 && slot === 1 && balanced && lv.startRes === 0) banner = { k: 'ok', ic: '☀', t: 'Morning balanced! Check your € rank and backup before Afternoon.' };

    const ev = (pub.events || []).filter((e) => e.slot === slot && e.revealed);
    const evCard = ev.map((e) => `<div class="ds-event" data-key="ev${e.id}"><span class="ds-event-ic" aria-hidden="true">${esc(e.icon)}</span><span><small>Weather radar</small><b>${esc(e.label)}</b></span></div>`).join('');

    const gopLine = ctx.level >= 4 && pub.gop && slot >= 0 && pub.gop.slots[slot] && pub.gop.slots[slot].overload > 0 ? `<div class="ds-cable-live">${cable(ctx, { slot, compact: true })}</div>` : '';

    const foot = `<div class="ds-vfoot">
        <span class="ds-vf-pre">${crates(pre, MAX_PRE, slot)}<span>${pre ? `${pre} pre-booked` : 'none pre-booked'}</span></span>
        <span class="ds-vf-left"><b>${left}</b> <span>${shared ? 'reserve left for the day · €150 shared by all players' : 'reserve left'}</span></span></div>
      ${ctx.level >= 3 ? `<p class="ds-compare">Pre-booked <b>${eur(PRE)}</b> · Live emergency <b>${eur(LIVE_PRICE)}</b></p>` : ''}`;

    const bannerHtml = `<div class="ds-banner k-${banner.k}" role="status" aria-live="polite"><span class="ds-banner-ic" aria-hidden="true">${banner.ic}</span><span>${esc(banner.t)}</span></div>`;
    const vault = A.panel(`${bannerHtml}<div class="ds-vault-door"><i class="ds-hinge a"></i><i class="ds-hinge b"></i>
        ${resBtn('up', upSt)}<span class="ds-wheel">${sym('ds-gear', '', '0 0 48 48')}</span>${resBtn('down', downSt)}</div>
        ${foot}`, { cls: 'iron ds-vault', title: 'Spinning Reserve Vault' });

    const prev = slot > 0 ? (pub.slotLog || []).find((x) => x.slot === slot - 1) : null;
    const lastRes = prev && prev.blackout ? `<div class="ds-lastres" role="status"><span class="ic" aria-hidden="true">■</span><span>Blackout in ${SLOTS[prev.slot]}. Everybody paid ${eur(FINE)}.</span></div>` : '';
    const panelState = !active ? '' : zone;
    return chassis(`${ribbon(ctx)}${lastRes}
      ${pub.level === 2 ? GL.dispatchBanner(pub, me) : ''}
      ${pub.level === 2 && me.dispatchResult && !queued ? `<div class="gl-dispatch" role="status">${esc(me.dispatchResult.text)}</div>` : ''}
      ${seesaw(res, Hc, hz, { slot, ghostHz: pub.level === 2 && active && !balanced && left > 0 ? nextHz(short ? 1 : -1) : undefined })}
      ${evCard}${gopLine}
      ${vault}
      ${pub.level === 2 && active ? `<div class="gl-dispatch"><b>✋ WAIT / DO NOTHING · GAMBLE</b><p>Save backup and let others act. If the grid ends in the blackout zone, everyone pays €${FINE}.</p></div>${GL.marketBoard(pub, me.role, me.id)}` : ''}
      ${spentChip(me)}`, `is-live zn-${panelState || 'ok'}`, panelState || 'ok');
  }

  // ───────────────────────────── actions ─────────────────────────────
  const A_ = (GL.actions = GL.actions || {});
  const FX = { slot: -2, zone: 'ok', spent: null, left: null, black: -1, fresh: true, dir: 'up', res: null, clear: '' };
  A_['desk:predict'] = (d, ctx) => {
    ctx.send({ t: 'predict', slot: Number(d.slot) });
    if (GL.sfx) GL.sfx.play('click');
    if (GL.fx) GL.fx.haptic('tap');
  };
  A_['desk:prebuy'] = (d, ctx) => {
    ctx.send({ t: 'prebuy', slot: Number(d.slot) });
    if (GL.fx) GL.fx.haptic('tap');
  };
  A_['desk:reserve'] = (d, ctx, ev) => {
    FX.dir = d.dir === 'down' ? 'down' : 'up';
    ctx.send({ t: 'reserve' });
    if (GL.sfx) GL.sfx.play('clack');
    if (GL.fx) GL.fx.haptic('clack');
    // instant "the lever went down" feedback (Web Animations: survives the morph that follows the server echo)
    try {
      const el = ev && ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (el && el.animate && !(GL.fx && GL.fx.reduced && GL.fx.reduced())) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 280, easing: 'ease-out' });
    } catch (e) { /* cosmetic */ }
    return false; // the server echo re-renders
  };
  A_['desk:bounty'] = (d, ctx) => {
    const v = Number(d.v);
    ctx.ui.draft = { v, at: Date.now() };
    ctx.send({ t: 'bounty', v });
    if (GL.sfx) GL.sfx.play('click');
  };
  // the slider: `input` only moves the notch + label (no message); the ONE message goes out on `change` (release / key step)
  A_['desk:bounty-slide'] = {
    input(d, ctx, ev) {
      const i = clamp(Math.round(num(ev.target.value, 1)), 0, 4);
      if (!ctx.ui.draft || ctx.ui.draft.v !== DETENTS[i]) {
        ctx.ui.draft = { v: DETENTS[i], at: Date.now() };
        if (GL.sfx) GL.sfx.play('click');
        if (GL.fx) GL.fx.haptic('tap');
      }
    },
    change(d, ctx, ev) {
      const i = clamp(Math.round(num(ev.target.value, 1)), 0, 4);
      ctx.ui.draft = { v: DETENTS[i], at: Date.now() };
      ctx.send({ t: 'bounty', v: DETENTS[i] });
    },
  };

  // ───────────────────────────── one-shot effects (after the DOM patch; keyed on transitions, never per broadcast) ─────────────────────────────
  GL.onRender((root, ctx) => {
    try {
      if (!ctx || ctx.role !== 'guardian' || !ctx.pub || !ctx.me) return;
      const { pub, me } = ctx;
      const fxl = GL.fx;
      const sfx = GL.sfx;
      if (pub.phase === 'LIVE' && pub.live && pub.live.slot >= 0) {
        const lv = pub.live;
        if (FX.slot !== lv.slot) {
          FX.slot = lv.slot; FX.zone = 'ok'; FX.spent = me.spent; FX.left = lv.reserveLeft;
        }
        const zone = zoneOf(lv.hz);
        const panel = root.querySelector('.ds-ss-panel');
        if (lv.active) {
          if (zone !== 'ok' && (FX.zone === 'ok' || (zone === 'bad' && FX.zone === 'warn'))) {
            if (sfx) sfx.play('alarm');
            if (fxl) { fxl.haptic('alarm'); if (panel) fxl.shake(panel, { kind: zone === 'bad' ? 'trip' : 'clack' }); }
          }
          FX.zone = zone;
        }
        const lastLog = (pub.slotLog || []).filter((x) => x.blackout).map((x) => x.slot);
        const lastBlack = lastLog.length ? lastLog[lastLog.length - 1] : -1;
        if (FX.fresh) FX.black = lastBlack; // first render of this screen: no alarm for old news
        else if (lastBlack > FX.black) {
          FX.black = lastBlack;
          if (sfx) sfx.play('alarm');
          if (fxl) { fxl.haptic('alarm'); if (panel) fxl.shake(panel, { kind: 'trip' }); }
        }
        FX.fresh = false;
        const btn = root.querySelector(`.ds-resbtn.${FX.dir}`) || root.querySelector('.ds-vault');
        if (FX.spent != null && num(me.spent, 0) > FX.spent) {
          // paid use: the shell already floats the -€ coin (money moved); here come the sparks + the till sound
          if (fxl && btn) fxl.burst(btn, 'coin');
          if (sfx) sfx.play('coin');
        } else if (FX.left != null && lv.reserveLeft < FX.left) {
          if (fxl && btn) fxl.coin(btn, 'FREE', true);
          if (sfx) sfx.play('ding');
        }
        FX.spent = num(me.spent, 0);
        FX.left = lv.reserveLeft;
      } else {
        FX.slot = -2;
        FX.spent = num(me.spent, 0);
      }
      // INTRADAY: a crate was sealed
      if (pub.phase === 'INTRADAY' && me.reserve) {
        if (FX.res) {
          for (let s = 0; s < 4; s++) {
            if (me.reserve[s] > FX.res[s]) {
              const el = root.querySelector(`[data-crate-slot="${s}"]`);
              if (fxl && el) fxl.burst(el, 'spark');
              if (sfx) sfx.play('clack');
            }
          }
        }
        FX.res = me.reserve.slice();
      } else FX.res = null;
      // level 1 CLEARING: celebrate a correct forecast once
      if (pub.phase === 'CLEARING' && pub.level === 1) {
        const v = root.querySelector('.ds-verdict');
        const key = pub.level + ':' + (me.predict == null ? 'n' : me.predict);
        if (v && FX.clear !== key) {
          FX.clear = key;
          if (v.dataset.hit === '1') {
            if (fxl) { fxl.burst(v.querySelector('.ds-stars') || v, 'good'); fxl.haptic('win'); }
            if (sfx) sfx.play('ding');
          }
        }
      } else if (pub.phase !== 'CLEARING') FX.clear = '';
    } catch (err) {
      console.error('[desk fx]', err);
    }
  });

  GL.views.guardian = Object.assign(GL.views.guardian || {}, { plan, clearing, intraday, gopacs, live });
})();
