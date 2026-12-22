// GL.art - the shared board-game primitives (owner: art).  Contract: docs/UI_V2_ARCHITECTURE.md section 3.3.  Style guide: /lab.html
//
// Every function returns an HTML STRING (for GL.morph / template literals).  String arguments that are *text* (coin text,
// plaque text, labels, aria labels, rocker labels ...) are escaped HERE - pass raw text, do not pre-escape.  Only
// GL.art.panel(innerHtml) takes HTML: escape player-controlled strings with GL.esc() before putting them in.
//
//   GL.art.brick(kind,{size,label,cls,glow,anim,decorative})   ONE iso cube.  kind: solar|wind|gas|import|cracked|battery|ghost
//                                                              size: xs|s|m|l (18/26/38/60 px high).  2 DOM elements per brick
//                                                              (<svg role=img aria-label> + <use> of the sprite).
//   GL.art.bricks(kind,n,opts)                                 n cubes inline (opts.anim:'pour'|'pop' staggers them)
//   GL.art.coin(text,{kind:'plus'|'minus'|'plain',size,round}) euro-coin chip.  text '+45' gets a coin disc, text '+€45' is the pill itself
//   GL.art.dial({min,max,value,zones,ticks,label,sublabel,valueText,unit,size,face,format,cls})
//        zones: [{from,to,cls:'ok|warn|bad|cool',label,short}]   face:'dark'(default, Meterkast)|'parch' (frequency gauge)
//        The needle is a persistent node whose CSS transform changes -> GL.morph keeps the swing smooth.
//   GL.art.rocker({on,label,onLabel,offLabel,act,data,style:'pill',disabled,aria})   <button aria-pressed data-act>
//   GL.art.lever({value,max,act,data,label,size,disabled})     brass stepped lever.  Each stop is a <button data-act data-value="n">
//                                                              (+ every key of `data`), so GL.actions[act](d) reads d.value
//   GL.art.panel(innerHtml,{cls,title})   GL.art.plaque(text,{cls,size})   GL.art.meeple(color,{size,label})
//   GL.art.sky(slot,{label})   HTML for a sky tile; the returned object ALSO has {name,icon,cls,gradient,...} (see slotSky)
//   GL.art.slotSky(slot)       DATA: {i,key,name,icon,ic,cls,color,gradient,hours}   slot = 0..3 | 'Night'|'Morning'|...
//   GL.art.icon(name,{size,cls})   tech line icons: sun|turbine|flame|battery|bolt   slot icons: night|morning|afternoon|evening
//   GL.art.palette (token values)  GL.art.token(name) (live CSS value)  GL.art.sprite() (sprite markup)  GL.art.KINDS
(function () {
  const GL = (window.GL = window.GL || {});
  const art = (GL.art = GL.art || {});

  const esc = GL.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : isFinite(+v) && v !== '' && v != null ? +v : d);
  const r2 = (n) => Math.round(n * 100) / 100;

  // ── palette: the same values as the CSS custom properties in css/art.css ──────────────────────────────────────
  const TOKENS = {
    'brick-solar': '#c6e03a', 'brick-wind': '#6ccbff', 'brick-gas': '#ffa31a', 'brick-import': '#e0344a', 'brick-cracked': '#5a0f12', 'crack-glow': '#ff4a2a', 'brick-battery': '#b266ff',
    brass: '#c9a24a', 'brass-dark': '#8a6a22', copper: '#b4642f', wood: '#8a5a32', navy: '#14203a', parchment: '#f2e6c9',
    'sky-night': '#1d2350', 'sky-morning': '#f4a259', 'sky-afternoon': '#58b4f0', 'sky-evening': '#6b3fa0',
    'zone-safe': '#35d07f', 'zone-warn': '#ffc83d', 'zone-bad': '#ff4d4d', 'zone-cool': '#4aa3ff',
  };
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const palette = { tokens: TOKENS };
  Object.keys(TOKENS).forEach((k) => (palette[camel(k)] = TOKENS[k]));
  palette.solar = TOKENS['brick-solar']; palette.wind = TOKENS['brick-wind']; palette.gas = TOKENS['brick-gas']; palette.import = TOKENS['brick-import'];
  palette.cracked = TOKENS['brick-cracked']; palette.battery = TOKENS['brick-battery']; palette.crackGlow = TOKENS['crack-glow'];

  // ── colour helpers (sprite generation) ──────────────────────────────────────────────────────────────────────────
  const h2r = (h) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const r2h = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = h2r(a), B = h2r(b); return r2h(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };

  // ── the SVG sprite ──────────────────────────────────────────────────────────────────────────────────────────────
  // Cube geometry: viewBox 0 0 54 64, isometric hexagon, centre vertex (27,32).  T=top, L=left, R=right face.
  const H = 'M27 2L53 17V47L27 62L1 47V17Z', T = 'M27 2L53 17L27 32L1 17Z', L = 'M1 17L27 32V62L1 47Z', R = 'M27 32L53 17V47L27 62Z';
  // icon space is a 100x100 box mapped onto a face
  const ML = 'matrix(.26 .15 0 .30 1 17)', MR = 'matrix(.26 -.15 0 .30 27 32)', MT = 'matrix(.26 -.15 .26 .15 1 17)';

  const BR = {
    solar: { c: '#c6e03a', ink: '#46560a', hi: '#f7ffc0', icon: 'sun', core: '#2a3300', lift: 0.5 },
    wind: { c: '#6ccbff', ink: '#08507f', hi: '#f2fbff', icon: 'turbine', core: '#0a3552', lift: 0.72 },
    gas: { c: '#ffa31a', ink: '#5a2400', hi: '#ffe7ac', icon: 'flame', core: '#3a1600', lift: 0.3 },
    import: { c: '#e0344a', ink: '#ffffff', hi: '#ffffff', icon: 'hazard', core: '#4a0612', lift: 0.38 },
    battery: { c: '#b266ff', ink: '#ffffff', hi: '#f3e3ff', icon: 'battery', core: '#240a44', lift: 0.28 },
    cracked: { c: '#5a0f12', ink: '#ff4a2a', hi: '#ffd9a0', icon: 'crack', core: '#1a0304', lift: 0.1 },
  };
  const KINDS = ['solar', 'wind', 'gas', 'import', 'cracked', 'battery', 'ghost'];
  const KIND_NAME = { solar: 'Solar brick', wind: 'Wind brick', gas: 'Gas brick', import: 'Import brick', cracked: 'Cracked brick', battery: 'Battery brick', ghost: 'Empty brick slot' };

  function kindDefs(k, c) {
    const lift = BR[k].lift;
    const f = (id, x2, y2, a, b) => `<linearGradient id="gl-g${id}-${k}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    const glowC = k === 'cracked' ? '#ff6a3a' : mix(c, '#ffffff', 0.68);
    return (
      f('t', 1, 1, mix(c, '#ffffff', lift + 0.12), mix(c, '#ffffff', lift * 0.45)) +
      f('l', 0, 1, mix(c, '#000000', 0.12), mix(c, '#ffffff', lift * 0.6)) +
      f('r', 0, 1, mix(c, '#000000', 0.36), mix(c, '#000000', 0.06)) +
      `<radialGradient id="gl-gg-${k}" cx=".5" cy=".8" r=".6"><stop offset="0" stop-color="${glowC}" stop-opacity="${k === 'cracked' ? 0.55 : 0.8}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
    );
  }

  // 100-box icons (stroke icons use currentColor/stroke from the wrapper; filled parts use fill="currentColor")
  const ICONS = {
    sun: '<circle cx="50" cy="50" r="17"/><path d="M50 9v15M50 76v15M9 50h15M76 50h15M21 21l11 11M68 68l11 11M79 21L68 32M32 68L21 79"/>',
    turbine: '<path d="M50 54V92M36 92h28"/><g fill="currentColor" stroke="none"><circle cx="50" cy="47" r="7"/><path d="M50 47L44 8Q50 2 56 8Z"/><path d="M50 47L44 8Q50 2 56 8Z" transform="rotate(120 50 47)"/><path d="M50 47L44 8Q50 2 56 8Z" transform="rotate(240 50 47)"/></g>',
    flame: '<path d="M50 6C58 27 79 38 77 62C76 81 64 93 50 93C36 93 23 81 23 62C23 49 31 43 36 32C39 40 42 43 46 43C44 31 46 19 50 6Z"/><path d="M50 55C55 64 63 68 62 77C61 85 56 89 50 89C44 89 38 85 38 78C38 70 46 66 50 55Z" fill="#fff3b4" stroke="none"/>',
    battery: '<rect x="27" y="23" width="46" height="70" rx="8"/><path d="M41 10h18v13H41z" fill="currentColor" stroke="none"/><path d="M55 38L38 62h12l-5 24 19-28H52z" fill="currentColor" stroke="none"/>',
    bolt: '<path d="M58 6L26 56h22l-6 38 34-52H54z" fill="currentColor" stroke="none"/>',
    hazard: (() => { let d = ''; for (let c = -20; c <= 200; c += 36) d += `M${c + 24} -24L-24 ${c + 24}`; return `<path d="${d}"/>`; })(),
    crack: '<path d="M-2 40L17 44L29 30L46 41L58 24L73 37L102 31M29 30L25 8L35 -2M58 24L65 3M46 41L40 63L53 75L48 102M40 63L18 71L7 92M53 75L75 70L85 90M73 37L85 55L102 59"/>',
  };

  function engrave(k) {
    const s = BR[k];
    const fg = (m) => `<g transform="${m}">`;
    const base = `fill="none" style="stroke-width:var(--iw,9)" stroke-linecap="round" stroke-linejoin="round"`;
    if (s.icon === 'hazard') {
      const one = (m) => `${fg(m)}<g clip-path="url(#gl-cp-box)" stroke="#fff" stroke-opacity=".82" stroke-width="15" fill="none"><use href="#gl-i-hazard"/></g></g>`;
      return one(ML) + one(MR);
    }
    if (s.icon === 'crack') {
      const one = (m) =>
        `${fg(m)}<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#ff4a2a" stroke-opacity=".4" stroke-width="12"><use href="#gl-i-crack"/></g><g stroke="#ff4a2a" stroke-width="5.5"><use href="#gl-i-crack"/></g><g stroke="#ffd9a0" stroke-width="2"><use href="#gl-i-crack"/></g></g></g>`;
      return one(ML) + one(MR) + `${fg(MT)}<g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(90 50 50)"><g stroke="#ff4a2a" stroke-opacity=".4" stroke-width="12"><use href="#gl-i-crack"/></g><g stroke="#ff4a2a" stroke-width="5.5"><use href="#gl-i-crack"/></g><g stroke="#ffd9a0" stroke-width="2"><use href="#gl-i-crack"/></g></g></g>`;
    }
    const one = (m) =>
      `${fg(m)}<g ${base} transform="translate(0 0) scale(.86) translate(7 7)"><g transform="translate(1.6 3.4)" color="${s.hi}" stroke="${s.hi}" stroke-opacity=".55"><use href="#gl-i-${s.icon}"/></g><g color="${s.ink}" stroke="${s.ink}" stroke-opacity=".88"><use href="#gl-i-${s.icon}"/></g></g></g>`;
    return one(ML) + one(MR);
  }

  function brickSym(k) {
    const s = BR[k];
    let g = `<path d="${H}" fill="${s.core}"/>`;
    g += `<path d="${T}" fill="url(#gl-gt-${k})" fill-opacity=".93"/><path d="${L}" fill="url(#gl-gl-${k})" fill-opacity=".93"/><path d="${R}" fill="url(#gl-gr-${k})" fill-opacity=".93"/>`;
    g += `<path d="${H}" fill="url(#gl-gg-${k})"/>`;
    g += `<path d="M27 6.2L45.7 17L27 27.8L8.3 17Z" fill="#fff" fill-opacity=".07" stroke="#fff" stroke-opacity=".3" stroke-width=".8" stroke-linejoin="round"/>`;
    g += `<path d="M4 16.2L24.5 4.4L27 5.9L7 17.4Z" fill="#fff" fill-opacity=".34"/>`;
    g += `<path d="M3 20.4L6.2 22.2V44.6L3 42.8Z M51 20.4L47.8 22.2V44.6L51 42.8Z" fill="#fff" fill-opacity=".2"/>`;
    g += '<g clip-path="url(#gl-cp-hex)">';
    if (k === 'gas') {
      const sp = [[13, 38, 1.5, 1], [19, 50, 1.1, 0.9], [34, 43, 1.4, 1], [42, 52, 1.6, 1], [21, 27, 1.2, 0.95], [31, 55, 1, 0.9], [45, 38, 1.1, 0.95], [8, 29, 1, 0.8], [27, 21, 1.4, 0.9], [36, 11, 1, 0.8], [18, 13, 1, 0.8], [47, 27, 1, 0.85], [24, 40, 0.8, 0.8], [38, 30, 0.9, 0.8]];
      g += `<g fill="#fff6c8">${sp.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}" opacity="${p[3]}"/>`).join('')}</g><g fill="#ffd25a" opacity=".55">${sp.map((p) => `<circle cx="${p[0] + 0.4}" cy="${p[1] + 0.4}" r="${p[2] * 2.1}"/>`).join('')}</g>`;
    }
    g += engrave(k);
    g += '</g>';
    g += `<path d="M27 32V62M27 32L1 17M27 32L53 17" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-linecap="round"/>`;
    g += `<path d="${H}" fill="none" stroke="url(#gl-g-rim)" stroke-width="1.8" stroke-linejoin="round"/>`;
    return `<symbol id="gl-b-${k}" viewBox="0 0 54 64">${g}</symbol>`;
  }
  const ghostSym = `<symbol id="gl-b-ghost" viewBox="0 0 54 64"><path d="${H}" fill="currentColor" fill-opacity=".07" stroke="currentColor" stroke-opacity=".8" stroke-width="1.8" stroke-dasharray="4.2 3.2" stroke-linejoin="round"/><path d="M27 32V62M27 32L1 17M27 32L53 17" fill="none" stroke="currentColor" stroke-opacity=".38" stroke-width="1.2" stroke-dasharray="3 3" stroke-linecap="round"/></symbol>`;

  // meeple (40x44)
  const MEEPLE_D = 'M20 15C24 15 28 16 31 18.5C34 21 38 22 38.6 25C39 27.2 37 27.6 35 27.6L29.2 27.2C30.6 31 33 35 35.6 39.6C36.6 41.6 35.6 43 33 43H25.6C23 43 21.8 41.6 20 39.6C18.2 41.6 17 43 14.4 43H7C4.4 43 3.4 41.6 4.4 39.6C7 35 9.4 31 10.8 27.2L5 27.6C3 27.6 1 27.2 1.4 25C2 22 6 21 9 18.5C12 16 16 15 20 15Z';
  const meepleSym = `<symbol id="gl-meeple" viewBox="0 0 40 44"><g id="gl-mp-s"><circle cx="20" cy="8.2" r="7.2"/><path d="${MEEPLE_D}"/></g>
    <use href="#gl-mp-s" fill="currentColor" stroke="rgba(0,0,0,.55)" stroke-width="1.2" stroke-linejoin="round"/>
    <use href="#gl-mp-s" fill="url(#gl-g-mp)"/>
    <ellipse cx="17.6" cy="5.6" rx="3" ry="2" fill="#fff" fill-opacity=".38" transform="rotate(-25 17.6 5.6)"/></symbol>`;

  // time-slot scenes + icons
  const stars = (pts) => pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${p[2]}"/>`).join('');
  function rays(cx, cy, a, b, n, off, from, to) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const deg = from != null ? from + ((to - from) * i) / (n - 1) : (i / n) * 360 + (off || 0);
      const t = (deg * Math.PI) / 180;
      d += `M${r2(cx + a * Math.cos(t))} ${r2(cy + a * Math.sin(t))}L${r2(cx + b * Math.cos(t))} ${r2(cy + b * Math.sin(t))}`;
    }
    return d;
  }
  // 300x60 scenes (drawn for wide, short banner tiles; the label sits in the middle, the hero element right of centre)
  const skyScenes = [
    // 0 night
    `<symbol id="gl-sky-0" viewBox="0 0 300 60"><g fill="#fff" opacity=".9">${stars([[12, 10, 1], [30, 24, 0.8], [58, 8, 1.1], [92, 16, 0.8], [118, 7, 1], [150, 14, 0.8], [176, 9, 1], [196, 30, 0.7], [262, 12, 0.9], [284, 28, 0.8], [276, 6, 0.8], [76, 30, 0.7], [20, 40, 0.7], [140, 36, 0.7], [244, 40, 0.7]])}</g>
      <g transform="translate(99 0)"><path d="M118 10A14 14 0 1 0 128 36A11 11 0 1 1 118 10Z" fill="#f6efb6"/></g>
      <path d="M0 60V47C40 40 80 50 130 45S220 38 300 47V60Z" fill="#12173f"/><path d="M0 60V53C50 48 110 56 170 52S260 50 300 54V60Z" fill="#0b0f2e"/></symbol>`,
    // 1 morning
    `<symbol id="gl-sky-1" viewBox="0 0 300 60"><g stroke="#ffe9a8" stroke-width="2" stroke-linecap="round" opacity=".85"><path d="${rays(222, 46, 19, 28, 9, 0, 190, 350)}"/></g>
      <circle cx="222" cy="46" r="14" fill="#fff0a8"/><g fill="#fff" opacity=".35"><ellipse cx="60" cy="22" rx="22" ry="4"/><ellipse cx="270" cy="16" rx="18" ry="3.5"/></g>
      <path d="M0 60V46C40 41 80 51 140 47S240 41 300 48V60Z" fill="#c2623a" opacity=".92"/><path d="M0 60V53C60 49 120 57 180 53S260 51 300 55V60Z" fill="#8f3f2a"/></symbol>`,
    // 2 afternoon
    `<symbol id="gl-sky-2" viewBox="0 0 300 60"><g stroke="#fff3a0" stroke-width="2.2" stroke-linecap="round"><path d="${rays(226, 22, 14, 21, 12, 0)}"/></g><circle cx="226" cy="22" r="10.5" fill="#ffe45a"/>
      <g fill="#fff" fill-opacity=".95"><ellipse cx="56" cy="30" rx="20" ry="7"/><ellipse cx="68" cy="25" rx="11" ry="8"/><ellipse cx="44" cy="27" rx="10" ry="6"/><ellipse cx="150" cy="50" rx="16" ry="5.5"/><ellipse cx="160" cy="46" rx="9" ry="6"/><ellipse cx="278" cy="44" rx="14" ry="5.5"/><ellipse cx="286" cy="40" rx="8" ry="6"/><ellipse cx="116" cy="12" rx="13" ry="4.5"/></g></symbol>`,
    // 3 evening
    `<symbol id="gl-sky-3" viewBox="0 0 300 60"><circle cx="232" cy="44" r="13" fill="#ffb25a" opacity=".85"/>
      <path d="M0 60V42h14V30h16v14h10V36h14V46h16V26h18v20h12V38h16V48h14V30h18v16h12V40h16V50h14V34h18v14h12V42h16V60Z" fill="#1d1040"/>
      <g fill="#ffd36a" opacity=".85">${[[18, 38], [18, 46], [34, 44], [64, 34], [64, 42], [88, 36], [88, 44], [112, 40], [136, 38], [158, 36], [158, 44], [180, 42], [206, 40], [228, 44], [252, 42], [274, 46]].map((p) => `<rect x="${p[0]}" y="${p[1]}" width="2.4" height="2.8"/>`).join('')}</g></symbol>`,
    // clouds that cover the sun of the morning and the afternoon
    `<symbol id="gl-sky-cloud" viewBox="0 0 300 60"><rect width="300" height="60" fill="#5d6b80" opacity=".42"/><g fill="#8b97a8"><ellipse cx="236" cy="36" rx="42" ry="13"/><ellipse cx="216" cy="28" rx="20" ry="14"/><ellipse cx="243" cy="23" rx="22" ry="15"/><ellipse cx="60" cy="26" rx="34" ry="9"/><ellipse cx="52" cy="20" rx="16" ry="10"/><ellipse cx="74" cy="21" rx="14" ry="8"/></g>
      <g fill="#c3ccd8"><ellipse cx="232" cy="39" rx="34" ry="9"/><ellipse cx="250" cy="31" rx="18" ry="9"/><ellipse cx="62" cy="29" rx="26" ry="6"/></g></symbol>`,
  ];
  const slotIcons = `<symbol id="gl-ic-night" viewBox="0 0 24 24"><path d="M15 3a9 9 0 1 0 6 13a7.2 7.2 0 0 1-6-13Z" fill="#f6efb6" stroke="#b8a95a" stroke-width="1"/></symbol>
    <symbol id="gl-ic-morning" viewBox="0 0 24 24"><g stroke="#ffb13a" stroke-width="2" stroke-linecap="round"><path d="M12 3v3M4.2 8l2.1 2.1M19.8 8l-2.1 2.1M2 15h3M19 15h3"/></g><path d="M6 15a6 6 0 0 1 12 0Z" fill="#ffd25a" stroke="#e8902a" stroke-width="1"/><path d="M3 18.5h18" stroke="#ffb13a" stroke-width="2" stroke-linecap="round"/></symbol>
    <symbol id="gl-ic-afternoon" viewBox="0 0 24 24"><g stroke="#ffd23a" stroke-width="2" stroke-linecap="round"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></g><circle cx="12" cy="12" r="5" fill="#ffe45a" stroke="#e8b02a" stroke-width="1"/></symbol>
    <symbol id="gl-ic-evening" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="18" rx="3" fill="#6b3fa0" stroke="#3a1f6a" stroke-width="1"/><circle cx="16" cy="11" r="3.2" fill="#ffb25a"/><path d="M3 21V15h3v-3h3v5h2v-6h3v7h2v-4h3v5Z" fill="#241048"/></symbol>`;

  function buildSprite() {
    let defs = '';
    // shared brass / dial / rim gradients
    defs += `<linearGradient id="gl-g-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>
      <linearGradient id="gl-g-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dc8e"/><stop offset=".28" stop-color="#c9a24a"/><stop offset=".55" stop-color="#8a6a22"/><stop offset=".8" stop-color="#d9b65c"/><stop offset="1" stop-color="#7a5a1c"/></linearGradient>
      <radialGradient id="gl-g-face-dark" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#26335a"/><stop offset=".6" stop-color="#121b34"/><stop offset="1" stop-color="#0a1022"/></radialGradient>
      <radialGradient id="gl-g-face-parch" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#fffaea"/><stop offset=".65" stop-color="#f4e8c6"/><stop offset="1" stop-color="#e2cf9c"/></radialGradient>
      <linearGradient id="gl-g-plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f12"/><stop offset=".5" stop-color="#241b08"/><stop offset="1" stop-color="#171106"/></linearGradient>
      <radialGradient id="gl-g-hub" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff4c4"/><stop offset=".35" stop-color="#d9b45a"/><stop offset=".75" stop-color="#8a6a22"/><stop offset="1" stop-color="#4a3608"/></radialGradient>
      <linearGradient id="gl-g-mp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
      <clipPath id="gl-cp-box"><rect width="100" height="100"/></clipPath><clipPath id="gl-cp-hex"><path d="${H}"/></clipPath>`;
    Object.keys(BR).forEach((k) => (defs += kindDefs(k, BR[k].c)));
    Object.keys(ICONS).forEach((n) => (defs += `<g id="gl-i-${n}">${ICONS[n]}</g>`));
    let syms = Object.keys(BR).map(brickSym).join('') + ghostSym + meepleSym + skyScenes.join('') + slotIcons;
    return `<svg id="gl-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${defs}</defs>${syms}</svg>`;
  }
  let SPRITE = '';
  art.sprite = () => SPRITE || (SPRITE = buildSprite());
  function inject() {
    if (document.getElementById('gl-sprite')) return;
    const host = document.body || document.documentElement;
    if (!host) return;
    host.insertAdjacentHTML('afterbegin', art.sprite());
  }
  if (document.body) inject();
  else document.addEventListener('DOMContentLoaded', inject);

  // ── helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────
  const SIZES = ['xs', 's', 'm', 'l'];
  const sizeOf = (s, d) => (SIZES.indexOf(s) >= 0 ? s : d || 'm');
  const clsAttr = (c) => (c ? ' ' + esc(c) : '');
  function dataAttrs(act, data) {
    let s = '';
    if (act) s += ` data-act="${esc(act)}"`;
    if (data && typeof data === 'object') {
      Object.keys(data).forEach((k) => {
        if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(k) || data[k] == null) return;
        s += ` data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${esc(data[k])}"`;
      });
    }
    return s;
  }
  const fmtNum = (n) => String(r2(n));

  // ── brick / bricks ──────────────────────────────────────────────────────────────────────────────────────────────
  function brick(kind, o) {
    o = o || {};
    kind = KINDS.indexOf(kind) >= 0 ? kind : 'ghost';
    const size = sizeOf(o.size, 'm');
    let cls = `gl-brick k-${kind} s-${size}`;
    if (o.glow) cls += ' glow';
    if (o.anim === 'pour' || o.anim === 'pop') cls += ' ' + o.anim;
    cls += clsAttr(o.cls);
    const aria = o.decorative ? ' aria-hidden="true"' : ` role="img" aria-label="${esc(o.label != null ? o.label : KIND_NAME[kind])}"`;
    const st = o.i != null ? ` style="--i:${Math.max(0, Math.floor(+o.i) || 0)}"` : '';
    return `<svg class="${cls}" viewBox="0 0 54 64"${aria}${st} focusable="false"><use href="#gl-b-${kind}"/></svg>`;
  }
  function bricks(kind, n, o) {
    n = clamp(Math.floor(+n || 0), 0, 200);
    o = o || {};
    let s = '';
    for (let i = 0; i < n; i++) s += brick(kind, o.anim ? Object.assign({}, o, { i: o.i != null ? o.i + i : i }) : o);
    return s;
  }

  // ── coin ────────────────────────────────────────────────────────────────────────────────────────────────────────
  function coin(text, o) {
    o = o || {};
    const kind = o.kind === 'plus' || o.kind === 'minus' ? o.kind : 'plain';
    const size = o.size === 's' || o.size === 'l' ? o.size : 'm';
    const t = text == null ? '' : String(text);
    const cls = `gl-coin k-${kind} s-${size}${o.round ? ' round' : ''}${o.round && t.length > 2 ? ' long' : ''}${!o.round && t.indexOf('€') >= 0 ? ' is-text' : ''}${clsAttr(o.cls)}`;
    if (o.round) return `<span class="${cls}"><b>${esc(t || '€')}</b></span>`;
    return `<span class="${cls}">${t.indexOf('€') >= 0 ? '' : '<i class="gl-coin-d" aria-hidden="true">€</i>'}<b>${esc(t)}</b></span>`;
  }

  // ── meeple ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const MCOL = { red: '#e0463c', blue: '#3b86e6', green: '#35b45a', yellow: '#f2c230', purple: '#8e4fd0', orange: '#f08a24', pink: '#ee6fa8', teal: '#22b8b0', white: '#f2f2ee', black: '#2b2d33', brown: '#8a5a32', grey: '#8c95a6' };
  function colorOf(c) {
    c = String(c == null ? '' : c).trim();
    const lc = c.toLowerCase();
    if (MCOL[lc]) return MCOL[lc];
    if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
    if (/^(rgb|hsl)a?\(\s*[0-9.,%\s/-]+\)$/i.test(c)) return c;
    return '#4aa3ff';
  }
  function meeple(color, o) {
    o = o || {};
    const aria = o.label ? ` role="img" aria-label="${esc(o.label)}"` : ' aria-hidden="true"';
    return `<svg class="gl-meeple s-${sizeOf(o.size, 'm')}${o.shadow ? ' shadow' : ''}${clsAttr(o.cls)}" viewBox="0 0 40 44" style="--mp:${colorOf(color)}"${aria} focusable="false"><use href="#gl-meeple"/></svg>`;
  }

  // ── panel / plaque ────────────────────────────────────────────────────────────────────────────────────────────────
  function plaque(text, o) {
    o = o || {};
    const sz = o.size === 's' || o.size === 'l' ? ' s-' + o.size : '';
    return `<span class="gl-plaque${sz}${clsAttr(o.cls)}">${esc(text)}</span>`;
  }
  function panel(inner, o) {
    o = o || {};
    const head = o.title ? `<div class="gl-panel-head">${plaque(o.title)}</div>` : '';
    const aria = o.title ? ` role="group" aria-label="${esc(o.title)}"` : '';
    return `<div class="gl-panel${clsAttr(o.cls)}"${aria}>${head}<div class="gl-panel-body">${inner == null ? '' : inner}</div></div>`;
  }

  // ── rocker switch ─────────────────────────────────────────────────────────────────────────────────────────────────
  function rocker(o) {
    o = o || {};
    const on = !!o.on;
    const pill = o.style === 'pill' || o.variant === 'pill';
    const onL = o.onLabel != null ? o.onLabel : 'ON';
    const offL = o.offLabel != null ? o.offLabel : 'OFF';
    const st = on ? onL : offL;
    const name = o.aria || o.label;
    const lab = o.label ? `<span class="gl-rk-lab">${esc(o.label)}</span>` : '';
    const frame = pill
      ? `<span class="gl-rk-frame"><b class="gl-rk-st">${esc(st)}</b><span class="gl-rk-cap"></span></span>`
      : `<span class="gl-rk-frame"><i class="gl-rk-led"></i><span class="gl-rk-cap"><b>${esc(st)}</b></span></span>`;
    return `<button type="button" class="gl-rocker ${on ? 'is-on' : 'is-off'}${pill ? ' pill' : ''}${clsAttr(o.cls)}" aria-pressed="${on}"${name ? ` aria-label="${esc(name)}"` : ''}${dataAttrs(o.act, o.data)}${o.disabled ? ' disabled' : ''}>${lab}${frame}</button>`;
  }

  // ── lever ───────────────────────────────────────────────────────────────────────────────────────────────────────
  function lever(o) {
    o = o || {};
    const max = clamp(Math.floor(num(o.max, 3)), 1, 8);
    const v = clamp(Math.round(num(o.value, 0)), 0, max);
    const SW = 43; // sweep: +-43deg
    const RAD = 43, PIV = 12, HH = 66; // stop radius / pivot height / plate height, all in % of width
    let stops = '';
    for (let i = 0; i <= max; i++) {
      const a = ((-SW + (2 * SW * i) / max) * Math.PI) / 180;
      const left = 50 + RAD * Math.sin(a);
      const bottom = ((PIV + RAD * Math.cos(a)) / HH) * 100;
      stops += `<button type="button" class="gl-lv-stop" style="left:${r2(left)}%;bottom:${r2(bottom)}%" aria-pressed="${i === v}" aria-label="${i}"${dataAttrs(o.act, Object.assign({}, o.data, { value: i }))}${o.disabled ? ' disabled' : ''}>${i}</button>`;
    }
    const sz = o.size === 's' || o.size === 'l' ? ' s-' + o.size : '';
    return `<div class="gl-lever${sz}${clsAttr(o.cls)}" style="--v:${v};--max:${max}" role="group"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${stops}<span class="gl-lv-arm"><i class="gl-lv-knob"></i></span></div>`;
  }

  // ── dial ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const zcls = (c) => {
    c = String(c || '').toLowerCase();
    if (/bad|over|danger|red|black|crit|alarm/.test(c)) return 'bad';
    if (/warn|max|amber|yellow|mid|caution/.test(c)) return 'warn';
    if (/cool|info|blue|low|under/.test(c)) return 'cool';
    return 'ok';
  };
  function dial(o) {
    o = o || {};
    const min = num(o.min, 0);
    let max = num(o.max, min + 1);
    if (max <= min) max = min + 1;
    const span = max - min;
    const val = clamp(num(o.value, min), min, max);
    const fmt = typeof o.format === 'function' ? o.format : fmtNum;
    const CX = 120, CY = 120;
    const A = (v) => -90 + 180 * clamp((v - min) / span, 0, 1);
    const P = (r, deg) => { const a = (deg * Math.PI) / 180; return [r2(CX + r * Math.sin(a)), r2(CY - r * Math.cos(a))]; };
    const face = o.face === 'parch' ? 'parch' : 'dark';
    const size = typeof o.size === 'number' ? null : sizeOf(o.size, 'm');

    let zones = (Array.isArray(o.zones) && o.zones.length ? o.zones : [{ from: min, to: max, cls: 'ok' }])
      .map((z) => ({ from: clamp(num(z.from, min), min, max), to: clamp(num(z.to, max), min, max), c: zcls(z.cls), cls: z.cls, label: z.label, short: z.short }))
      .filter((z) => z.to > z.from)
      .sort((a, b) => a.from - b.from);
    let cur = zones[0];
    zones.forEach((z) => { if (val >= z.from) cur = z; });

    let rim = '', bands = '', zlab = '', tk = '', tkm = '', tl = '';
    const RB = 91; // band radius
    const arcPath = (r, a0, a1) => { const p0 = P(r, a0), p1 = P(r, a1); return `M${p0[0]} ${p0[1]}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p1[0]} ${p1[1]}`; };
    rim = `<path class="gl-zrim" d="${arcPath(RB, -90, 90)}"/>`;
    zones.forEach((z) => {
      const a0 = A(z.from) + (z.from > min ? 0.5 : 0), a1 = A(z.to) - (z.to < max ? 0.5 : 0);
      if (a1 <= a0) return;
      bands += `<path class="gl-z z-${z.c}" d="${arcPath(RB, a0, a1)}"/>`;
      const cands = [z.label, z.short].filter(Boolean).map(String);
      const arcLen = ((A(z.to) - A(z.from)) * Math.PI / 180) * 41;
      for (const txt of cands) {
        if (arcLen >= txt.length * 6.2 + 4) {
          const mid = A((z.from + z.to) / 2), p = P(41, mid);
          zlab += `<text class="zl z-${z.c}" transform="translate(${p[0]} ${p[1]}) rotate(${r2(mid)})" dy=".35em">${esc(txt)}</text>`;
          break;
        }
      }
    });
    // ticks
    let majors = [];
    if (Array.isArray(o.ticks)) majors = o.ticks.map((t) => (typeof t === 'object' ? { v: num(t.v, min), label: t.label } : { v: num(t, min) }));
    else {
      const set = {};
      [min, max].concat(...zones.map((z) => [z.from, z.to])).forEach((v) => (set[r2(v)] = 1));
      majors = Object.keys(set).map(Number).sort((a, b) => a - b).map((v) => ({ v }));
    }
    const step = num(o.step, Number.isInteger(span) && span <= 12 ? 1 : span / 20);
    if (step > 0 && span / step <= 80) {
      for (let v = min; v <= max + 1e-9; v += step) {
        const a = A(v), p0 = P(79.5, a), p1 = P(75, a);
        tkm += `M${p0[0]} ${p0[1]}L${p1[0]} ${p1[1]}`;
      }
    }
    majors.forEach((m) => {
      if (m.v < min - 1e-9 || m.v > max + 1e-9) return;
      const a = A(m.v), p0 = P(80, a), p1 = P(70, a), pl = P(60, a);
      tk += `M${p0[0]} ${p0[1]}L${p1[0]} ${p1[1]}`;
      tl += `<text class="tl" x="${pl[0]}" y="${pl[1]}" dy="${Math.abs(a) > 80 ? '-.55em' : '.35em'}">${esc(m.label != null ? m.label : fmt(m.v))}</text>`;
    });
    const ang = r2(A(val));
    const ghost = Number.isFinite(o.ghostValue) ? `<g class="gl-ghost-needle" style="transform:rotate(${r2(A(o.ghostValue))}deg)"><path d="M-2.5 6L0 -86L2.5 6Z" fill="#35b8e9" fill-opacity=".72" stroke="#fff" stroke-width="1"/></g>` : '';
    const vt = o.valueText != null ? String(o.valueText) : fmt(val) + (o.unit ? ' ' + o.unit : '');
    const sub = o.sublabel != null ? o.sublabel : cur && cur.label ? cur.label : '';
    const aria = `${o.label || 'Gauge'}: ${vt}${sub ? ', ' + sub : ''}`;
    const svg = `<svg viewBox="0 0 240 138" aria-hidden="true" focusable="false">
      <path class="bz" d="M4 120A116 116 0 0 1 236 120V128Q236 136 228 136H12Q4 136 4 128Z"/>
      <path class="bz2" d="M9 120A111 111 0 0 1 231 120"/>
      <path class="face" d="M14 120A106 106 0 0 1 226 120Z"/>
      ${rim}${bands}<path d="${tkm}" class="tk mn" fill="none"/><path d="${tk}" class="tk" fill="none"/>${tl}${zlab}
      <circle class="screw" cx="32" cy="128" r="3.4"/><circle class="screw" cx="208" cy="128" r="3.4"/><path class="screwslot" d="M29.4 126.6l5.2 2.8M205.4 126.6l5.2 2.8"/>
      <g transform="translate(${CX} ${CY})">${ghost}<g class="gl-nshake"><g class="gl-needle" style="transform:rotate(${ang}deg)"><path class="nd" d="M-3.6 8L0 -92L3.6 8Z"/><path class="nd2" d="M-4.4 0h8.8v9h-8.8z"/></g></g><circle class="hub" r="13.5"/><circle class="hubdot" r="4.6"/></g></svg>`;
    const cap = o.label || o.readout !== false || sub
      ? `<div class="gl-dial-cap"><span class="gl-dial-label">${esc(o.label || '')}</span>${o.readout === false ? '' : `<b class="gl-dial-val">${esc(vt)}</b>`}<span class="gl-dial-sub">${esc(sub)}</span></div>`
      : '';
    return `<div class="gl-dial face-${face}${size ? ' s-' + size : ''}${clsAttr(o.cls)}"${size ? '' : ` style="--dw:${num(o.size, 280)}px"`} role="meter" aria-label="${esc(aria)}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${r2(val)}" aria-valuetext="${esc(vt + (sub ? ', ' + sub : ''))}" data-zone="${cur ? cur.c : 'ok'}">${svg}${cap}</div>`;
  }

  // ── time-slot skies ─────────────────────────────────────────────────────────────────────────────────────────────
  const SKY = [
    { key: 'night', name: 'Night', icon: '🌙', ic: 'night', color: '#1d2350', hours: '00:00-06:00', gradient: 'linear-gradient(180deg, #0f1438 0%, #1d2350 60%, #2d3a7c 100%)' },
    { key: 'morning', name: 'Morning', icon: '🌅', ic: 'morning', color: '#f4a259', hours: '06:00-12:00', gradient: 'linear-gradient(180deg, #7a5aa8 0%, #f4a259 62%, #ffd890 100%)' },
    { key: 'afternoon', name: 'Afternoon', icon: '☀️', ic: 'afternoon', color: '#58b4f0', hours: '12:00-18:00', gradient: 'linear-gradient(180deg, #2f86d6 0%, #58b4f0 60%, #bfe6ff 100%)' },
    { key: 'evening', name: 'Evening', icon: '🌆', ic: 'evening', color: '#6b3fa0', hours: '18:00-24:00', gradient: 'linear-gradient(180deg, #2c1b5c 0%, #6b3fa0 55%, #e8745a 100%)' },
  ];
  function slotIndex(slot) {
    if (typeof slot === 'number' && isFinite(slot)) return clamp(Math.floor(slot), 0, 3);
    const s = String(slot == null ? '' : slot).trim().toLowerCase();
    const i = SKY.findIndex((k) => k.key === s || k.name.toLowerCase() === s);
    if (i >= 0) return i;
    return /^\d+$/.test(s) ? clamp(+s, 0, 3) : 0;
  }
  function slotSky(slot) {
    const i = slotIndex(slot);
    return Object.assign({ i, cls: 'sky-' + i }, SKY[i]);
  }
  function skyHtml(d, o) { // o.grey = a cloudy day: clouds in front of the sun
    o = o || {};
    const label = o.label === false ? '' : `<b>${esc(o.name || d.name)}</b>`;
    return `<span class="gl-sky sky-${d.i}${clsAttr(o.cls)}" data-slot="${d.i}"><svg class="gl-sky-art" viewBox="0 0 300 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#gl-sky-${d.i}"/>${o.grey && (d.i === 1 || d.i === 2) ? '<use href="#gl-sky-cloud"/>' : ''}</svg><span class="gl-sky-t"><svg class="gl-sky-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#gl-ic-${d.ic}"/></svg>${label}</span></span>`;
  }
  function sky(slot, o) {
    const d = slotSky(slot);
    const html = skyHtml(d, o);
    const out = Object.assign({}, d, { html });
    Object.defineProperty(out, 'toString', { value: () => html });
    Object.defineProperty(out, Symbol.toPrimitive, { value: () => html });
    return out;
  }

  // ── icons ───────────────────────────────────────────────────────────────────────────────────────────────────────
  function icon(name, o) {
    o = o || {};
    const px = num(o.size, 24);
    const slot = SKY.find((k) => k.key === name || k.ic === name);
    if (slot) return `<svg class="gl-ic${clsAttr(o.cls)}" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true" focusable="false"><use href="#gl-ic-${slot.ic}"/></svg>`;
    if (!ICONS[name] || name === 'hazard' || name === 'crack') name = 'bolt';
    return `<svg class="gl-ic${clsAttr(o.cls)}" viewBox="0 0 100 100" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><use href="#gl-i-${name}"/></svg>`;
  }

  art.palette = palette;
  art.token = (n) => { try { return getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim() || TOKENS[n] || ''; } catch (e) { return TOKENS[n] || ''; } };
  art.KINDS = KINDS;
  art.brick = brick;
  art.bricks = bricks;
  art.coin = coin;
  art.dial = dial;
  art.rocker = rocker;
  art.lever = lever;
  art.panel = panel;
  art.plaque = plaque;
  art.meeple = meeple;
  art.sky = sky;
  art.slotSky = slotSky;
  art.icon = icon;
})();
