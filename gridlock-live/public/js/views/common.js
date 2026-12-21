// Phone views shared by every role: join, lobby, brief, pending, results, final + the header, coach bubble and paused banner.
// Registered as GL.views.common (owner: common). Each renderer takes ctx (see player.js) and returns an HTML string.
// Look: the "player table" (docs/art/01 wood table, 08 banners + coins, 03 illustrated toys, 06 brass). Styles: css/phone-common.css (all .cm-*).
//
//   GL.views.common = { join, lobby, brief, pending, results, final, header, coach, paused }
//   GL.actions['common:sound']      tap  -> GL.sfx.toggle()                       (header speaker button)
//   GL.actions.role                 tap  -> send({t:'role'}) once; same role again is a no-op (lobby cards, data-act="role")
//   data-act="join" / "coachoff" are the shell's legacy acts (kept as they are: one WebSocket frame per tap).
//
// Every legacy renderer is kept below (legacy*) and used ONLY as a fallback when a new one throws (the error is logged to the console).
(function () {
  const GL = window.GL;
  const { esc, signed, ROLE } = GL;

  // ───────────────────────────── tiny helpers ─────────────────────────────
  const art = (name, ...args) => (GL.art && typeof GL.art[name] === 'function' ? GL.art[name](...args) : '');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const reduced = () => {
    try {
      return !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
    } catch (e) {
      return false;
    }
  };
  const ROLE_SHORT = { HOUSEHOLD: 'Household', PRODUCER: 'Producer', GUARDIAN: 'Guardian' };
  const ROLE_PLURAL = { HOUSEHOLD: 'Smart Households', PRODUCER: 'Power Producers', GUARDIAN: 'Grid Guardians' };
  const ROLE_TOY = { HOUSEHOLD: 'house', PRODUCER: 'pylon', GUARDIAN: 'shield' };
  const roleOf = (k) => ROLE[k] || ROLE.HOUSEHOLD;
  const rcol = (k) => roleOf(k).color;
  const ordinal = (n) => {
    const m = n % 100;
    if (m >= 11 && m <= 13) return n + 'th';
    return n + (['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  };
  // money without the euro sign for the coin disc: +45 / −320 / ±0
  const sgn = (n) => {
    n = Math.round(Number(n) || 0);
    return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US');
  };
  const coinKind = (n) => (n > 0 ? 'plus' : n < 0 ? 'minus' : 'plain');
  const coin = (n, size) => art('coin', sgn(n), { kind: coinKind(Math.round(n || 0)), size: size || 'm' });
  const svgUse = (id, cls, label) => `<svg class="${cls || ''}" width="22" height="22" viewBox="${VB[id] || '0 0 24 24'}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'} focusable="false"><use href="#cm-${id}"/></svg>`;

  // ───────────────────────────── the sprite (own symbols, ids cm-*) ─────────────────────────────
  // Outline colour #2b1d05 = the "thick cartoon outline" of docs/art/03. Bricks are re-used from the art sprite (#gl-b-*).
  const OUT = '#2b1d05';
  const VB = { spark: '0 0 52 58', house: '0 0 64 64', pylon: '0 0 64 64', shield: '0 0 64 64', lv1: '0 0 64 64', lv2: '0 0 64 64', lv3: '0 0 64 64', lv4: '0 0 64 64', medalon: '0 0 64 78', medaloff: '0 0 64 78', star: '0 0 24 24', sndon: '0 0 24 24', sndoff: '0 0 24 24', east: '0 0 24 24', west: '0 0 24 24', trophy: '0 0 36 36', crown: '0 0 32 22', glass: '0 0 40 52', pause: '0 0 24 24', warn: '0 0 24 24', check: '0 0 24 24', arrow: '0 0 24 24', coins: '0 0 24 24', x: '0 0 24 24', fuse: '0 0 32 32', dial: '0 0 36 26', lever: '0 0 32 32' };

  const bucketsSvg = (() => {
    const layers = [[['wind', 15]], [['solar', 9], ['wind', 7]], [['solar', 25]], [['wind', 9], ['gas', 14]]];
    const col = { solar: '#c6e03a', wind: '#6ccbff', gas: '#ffa31a' };
    return layers
      .map((ls, i) => {
        const x = 4 + i * 15;
        let y = 53.4;
        let fill = '';
        ls.forEach(([k, h]) => {
          y -= h;
          fill += `<rect x="${x + 1.5}" y="${y}" width="8" height="${h}" fill="${col[k]}"/><path d="M${x + 1.5} ${y}h8" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>`;
        });
        return `<g>${fill}<rect x="${x}" y="21.5" width="11" height="33" rx="4" fill="url(#cm-g-glass)" stroke="${OUT}" stroke-width="2"/><rect x="${x - 1.6}" y="18.5" width="14.2" height="4.8" rx="1.8" fill="#9a6a3a" stroke="${OUT}" stroke-width="1.6"/></g>`;
      })
      .join('');
  })();
  const awning = (() => {
    let s = '';
    for (let i = 0; i < 6; i++) {
      const c = i % 2 ? '#fff3d6' : '#d8423a';
      const t0 = 10 + 7.333 * i;
      const b0 = 5 + 9 * i;
      s += `<path d="M${t0} 9.5H${t0 + 7.333}L${b0 + 9} 22H${b0}Z" fill="${c}" stroke="${OUT}" stroke-width="1.3" stroke-linejoin="round"/><path d="M${b0} 22a4.5 4.5 0 0 0 9 0Z" fill="${c}" stroke="${OUT}" stroke-width="1.3" stroke-linejoin="round"/>`;
    }
    return s;
  })();

  const SPRITE = `<svg id="cm-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">
<defs>
  <linearGradient id="cm-g-bolt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6a8"/><stop offset=".5" stop-color="#ffcb2e"/><stop offset="1" stop-color="#ff9a1a"/></linearGradient>
  <linearGradient id="cm-g-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".45" stop-color="#f2c230"/><stop offset="1" stop-color="#b9861f"/></linearGradient>
  <linearGradient id="cm-g-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dc8e"/><stop offset=".3" stop-color="#c9a24a"/><stop offset=".6" stop-color="#8a6a22"/><stop offset=".85" stop-color="#d9b65c"/><stop offset="1" stop-color="#7a5a1c"/></linearGradient>
  <linearGradient id="cm-g-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6a7284"/><stop offset="1" stop-color="#262b34"/></linearGradient>
  <linearGradient id="cm-g-brick" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dd6c4e"/><stop offset="1" stop-color="#a63d2b"/></linearGradient>
  <linearGradient id="cm-g-navy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34487f"/><stop offset="1" stop-color="#14203a"/></linearGradient>
  <linearGradient id="cm-g-glass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".35" stop-color="#d8eeff" stop-opacity=".22"/><stop offset="1" stop-color="#9ac4ee" stop-opacity=".32"/></linearGradient>
  <linearGradient id="cm-g-steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d4dae6"/><stop offset="1" stop-color="#8c95a6"/></linearGradient>
</defs>
<symbol id="cm-spark" viewBox="${VB.spark}">
  <path d="M2.5 14.5l5 2.6M1.5 25h5.5M9 5.5l3 4.4" stroke="#ffb020" stroke-width="2.4" stroke-linecap="round" fill="none"/>
  <path d="M18 2.5H44.5L33.5 21H47L14 56.5L22.5 32H6.5Z" fill="url(#cm-g-bolt)" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="M21.5 6.2H39.6L31.4 19.6" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <ellipse cx="22.3" cy="14.6" rx="3.3" ry="4" fill="#fff" stroke="${OUT}" stroke-width="1.3"/><ellipse cx="30.5" cy="14.6" rx="3.3" ry="4" fill="#fff" stroke="${OUT}" stroke-width="1.3"/>
  <circle cx="23.1" cy="15.4" r="1.8" fill="${OUT}"/><circle cx="31.3" cy="15.4" r="1.8" fill="${OUT}"/><circle cx="23.7" cy="14.5" r=".6" fill="#fff"/><circle cx="31.9" cy="14.5" r=".6" fill="#fff"/>
  <circle cx="17.6" cy="21.4" r="2.3" fill="#ff7a6a" opacity=".55"/><circle cx="35.2" cy="21.4" r="2.3" fill="#ff7a6a" opacity=".55"/>
  <path d="M23 21.6Q26.6 26 30.2 21.6" fill="none" stroke="${OUT}" stroke-width="1.9" stroke-linecap="round"/>
</symbol>
<symbol id="cm-house" viewBox="${VB.house}">
  <ellipse cx="32" cy="58.6" rx="27" ry="3.4" fill="#000" opacity=".2"/>
  <path d="M11 57V23H17V18H23V12H41V18H47V23H53V57Z" fill="url(#cm-g-brick)" stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M11.8 31H52.2M11.8 39H52.2M11.8 47H52.2M20 31V39M32 31V39M44 31V39M26 39V47M38 39V47M20 47V56M44 47V56" stroke="#000" stroke-opacity=".16" stroke-width="1.2" fill="none"/>
  <path d="M22.5 12H41.5" stroke="#f6e3b4" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M26 13.8H38V17.6H26Z" fill="#2f5fb8" stroke="#15275a" stroke-width="1.2"/><path d="M30 13.8V17.6M34 13.8V17.6" stroke="#8fb4ff" stroke-width=".8"/>
  <rect x="16" y="26" width="11" height="12" rx="1.6" fill="#ffe9a2" stroke="${OUT}" stroke-width="2"/><path d="M21.5 26V38M16 32H27" stroke="${OUT}" stroke-width="1.4"/>
  <rect x="37" y="26" width="11" height="12" rx="1.6" fill="#ffe9a2" stroke="${OUT}" stroke-width="2"/><path d="M42.5 26V38M37 32H48" stroke="${OUT}" stroke-width="1.4"/>
  <path d="M26.5 57V45.5a5.5 5.5 0 0 1 11 0V57Z" fill="#2f7d4a" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="34.4" cy="51.5" r="1.1" fill="#ffe27a"/>
  <path d="M3 57.5H61" stroke="#3a8a3a" stroke-width="3" stroke-linecap="round"/>
</symbol>
<symbol id="cm-pylon" viewBox="${VB.pylon}">
  <ellipse cx="32" cy="59" rx="20" ry="2.8" fill="#000" opacity=".2"/>
  <path d="M14 20Q8 29 1.5 27M50 20Q56 29 62.5 27M19 30Q12 38 1.5 36M45 30Q52 38 62.5 36" fill="none" stroke="${OUT}" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M25 58.5L30 15H34L39 58.5" fill="none" stroke="${OUT}" stroke-width="6.2" stroke-linejoin="round"/>
  <path d="M14 20H50M19 30H45" stroke="${OUT}" stroke-width="6.2" stroke-linecap="round"/>
  <path d="M25 58.5L30 15H34L39 58.5" fill="none" stroke="url(#cm-g-steel)" stroke-width="3" stroke-linejoin="round"/>
  <path d="M14 20H50M19 30H45" stroke="url(#cm-g-steel)" stroke-width="3" stroke-linecap="round"/>
  <path d="M26.8 50L37.2 38M37.2 50L26.8 38M28.8 36L35.2 27.5M35.2 36L28.8 27.5M30.4 26L33.6 20" stroke="#6f7a8e" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  <circle cx="14" cy="23.6" r="2.3" fill="#f6e3b4" stroke="${OUT}" stroke-width="1.4"/><circle cx="50" cy="23.6" r="2.3" fill="#f6e3b4" stroke="${OUT}" stroke-width="1.4"/><circle cx="19" cy="33.6" r="2.3" fill="#f6e3b4" stroke="${OUT}" stroke-width="1.4"/><circle cx="45" cy="33.6" r="2.3" fill="#f6e3b4" stroke="${OUT}" stroke-width="1.4"/>
  <path d="M33.4 1.5L27.6 11H32L30.6 16.2L37.4 7H33Z" fill="#ffd23a" stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"/>
</symbol>
<symbol id="cm-shield" viewBox="${VB.shield}">
  <path d="M32 3.5L55.5 11.5V31C55.5 46.5 45 55.5 32 61.5C19 55.5 8.5 46.5 8.5 31V11.5Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="2.6" stroke-linejoin="round"/>
  <path d="M32 8.8L50.6 15.2V31C50.6 43.4 42.4 51.2 32 56.2C21.6 51.2 13.4 43.4 13.4 31V15.2Z" fill="url(#cm-g-navy)" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M33.4 14.5L25.6 28H31.2L29.6 37.5L38.8 23.6H33Z" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M17.5 44Q22.5 36.6 27.5 44T37.5 44T46.5 44" fill="none" stroke="#6bf2a0" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="14.5" cy="14" r="1.6" fill="#f6e3b4"/><circle cx="49.5" cy="14" r="1.6" fill="#f6e3b4"/>
</symbol>
<symbol id="cm-lv1" viewBox="${VB.lv1}">
  <circle cx="51" cy="12" r="7" fill="#ffd93a" stroke="${OUT}" stroke-width="2"/>
  <path d="M51 1.5V4M51 20V22.5M40.5 12H43M59 12H61.5M43.6 4.6l1.8 1.8M58.4 4.6l-1.8 1.8" stroke="#ffb020" stroke-width="2" stroke-linecap="round"/>
  ${bucketsSvg}
  <path d="M2 56.5H62" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
</symbol>
<symbol id="cm-lv2" viewBox="${VB.lv2}">
  <path d="M17.5 27A14.5 14.5 0 0 1 46.5 27Z" fill="#f6ebc9" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M20 26.4A12 12 0 0 1 24.6 17.8" stroke="#ff5a5f" stroke-width="3" fill="none"/><path d="M25.6 17A12 12 0 0 1 38.4 17" stroke="#35d07f" stroke-width="3" fill="none"/><path d="M39.4 17.8A12 12 0 0 1 44 26.4" stroke="#ff5a5f" stroke-width="3" fill="none"/>
  <path d="M32 27L32.6 16.2" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/>
  <path d="M25 59L32 39L39 59Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="2.2" stroke-linejoin="round"/>
  <g transform="rotate(-9 32 40)">
    <rect x="5" y="38" width="54" height="5.4" rx="2.7" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="2"/>
    <use href="#gl-b-solar" x="6.5" y="24" width="14" height="16.6"/><use href="#gl-b-gas" x="43.5" y="24" width="14" height="16.6"/>
  </g>
  <circle cx="32" cy="40.7" r="3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.6"/>
</symbol>
<symbol id="cm-lv3" viewBox="${VB.lv3}">
  <path d="M8.2 22V54M55.8 22V54" stroke="${OUT}" stroke-width="5.4" stroke-linecap="round"/><path d="M8.2 22V54M55.8 22V54" stroke="#b9814a" stroke-width="2.6" stroke-linecap="round"/>
  ${awning}
  <use href="#gl-b-cracked" x="11" y="27.5" width="15.5" height="18.4"/><use href="#gl-b-battery" x="38" y="27.5" width="15.5" height="18.4"/>
  <circle cx="32" cy="39" r="5.3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.6"/><path d="M33.8 36.6a3.3 3.3 0 1 0 0 4.9M29.2 38.2H33.6M29.2 40H33" stroke="#7a5410" fill="none" stroke-width="1.1" stroke-linecap="round"/>
  <rect x="3.5" y="44.5" width="57" height="11" rx="2.4" fill="#b9814a" stroke="${OUT}" stroke-width="2.2"/><path d="M3.8 50H60.2" stroke="${OUT}" stroke-opacity=".35" stroke-width="1.2"/>
</symbol>
<symbol id="cm-lv4" viewBox="${VB.lv4}">
  <path d="M0 50Q10 35 25 42L31 50V60H0Z" fill="#6fb84a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="10" cy="14" r="6" fill="#ffd93a" stroke="${OUT}" stroke-width="2"/>
  <path d="M10 3.6V5.6M10 22.4V24.4M-0.4 14H1.6M18.4 14H20.4" stroke="#ffb020" stroke-width="2" stroke-linecap="round"/>
  <path d="M21 41V27" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M21 27L18 17M21 27L28.5 22M21 27L14.5 30" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M21 27L18 17M21 27L28.5 22M21 27L14.5 30" stroke="${OUT}" stroke-opacity=".55" stroke-width=".8" stroke-linecap="round"/>
  <path d="M36 60V32H44V22H50V34H54V60Z" fill="#4a5a8a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M52 60V26H62V60Z" fill="#35457a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  <path d="M39 37h2M39 42h2M39 47h2M45 29h2M45 36h2M45 43h2M56 31h2M56 37h2M56 43h2M56 49h2" stroke="#ffd36a" stroke-width="2" stroke-linecap="round"/>
  <path d="M2 53.5H62" stroke="${OUT}" stroke-width="9.4" stroke-linecap="round"/><path d="M2 53.5H62" stroke="#e8543a" stroke-width="6" stroke-linecap="round"/><path d="M2 52H62" stroke="#ffb59a" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M33 38L27.4 49H32L30 58.6L38.4 46.6H33.8Z" fill="#ffd23a" stroke="${OUT}" stroke-width="1.5" stroke-linejoin="round"/>
</symbol>
<symbol id="cm-medalon" viewBox="${VB.medalon}">
  <path d="M13 2H28L41 36H26Z" fill="#d8423a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M51 2H36L23 36H38Z" fill="#2f6fd0" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="32" cy="47" r="26" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="2.4"/><circle cx="32" cy="47" r="20.5" fill="url(#cm-g-gold)" stroke="#7a5410" stroke-width="1.6"/>
  <circle cx="32" cy="47" r="17" fill="none" stroke="#fff6c8" stroke-opacity=".7" stroke-width="1" stroke-dasharray="1.2 3"/>
  <path d="M32 33.5L35.5 42.2L44.8 42.8L37.6 48.7L40 57.8L32 52.6L24 57.8L26.4 48.7L19.2 42.8L28.5 42.2Z" fill="#fff9d6" stroke="#8a5a0a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M20 36A17 17 0 0 1 32 30" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2.4" stroke-linecap="round"/>
</symbol>
<symbol id="cm-medaloff" viewBox="${VB.medaloff}">
  <path d="M13 2H28L41 36H26Z" fill="#6a7284" stroke="${OUT}" stroke-width="2" stroke-linejoin="round" opacity=".75"/><path d="M51 2H36L23 36H38Z" fill="#555d6c" stroke="${OUT}" stroke-width="2" stroke-linejoin="round" opacity=".75"/>
  <circle cx="32" cy="47" r="26" fill="#3a414d" stroke="${OUT}" stroke-width="2.4" stroke-dasharray="5 3.4"/><circle cx="32" cy="47" r="20.5" fill="url(#cm-g-iron)" stroke="#12161d" stroke-width="2"/>
  <path d="M32 33.5L35.5 42.2L44.8 42.8L37.6 48.7L40 57.8L32 52.6L24 57.8L26.4 48.7L19.2 42.8L28.5 42.2Z" fill="none" stroke="#9aa4b8" stroke-width="2" stroke-dasharray="3 3" stroke-linejoin="round"/>
</symbol>
<symbol id="cm-star" viewBox="${VB.star}"><path d="M12 2.2L14.9 8.9L22 9.6L16.6 14.3L18.2 21.4L12 17.7L5.8 21.4L7.4 14.3L2 9.6L9.1 8.9Z" fill="url(#cm-g-gold)" stroke="#7a5410" stroke-width="1.6" stroke-linejoin="round"/></symbol>
<symbol id="cm-sndon" viewBox="${VB.sndon}"><path d="M3.5 9.2V14.8H7.6L13 19.2V4.8L7.6 9.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.2 8.6a4.6 4.6 0 0 1 0 6.8M18.8 6a8.4 8.4 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
<symbol id="cm-sndoff" viewBox="${VB.sndoff}"><path d="M3.5 9.2V14.8H7.6L13 19.2V4.8L7.6 9.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.4 9.4L21.6 14.6M21.6 9.4L16.4 14.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></symbol>
<symbol id="cm-east" viewBox="${VB.east}"><circle cx="8" cy="8" r="3.6" fill="#ffd93a" stroke="${OUT}" stroke-width="1.3"/><path d="M8 1.6V3M8 13V14.4M1.6 8H3M13 8H14.4M3.5 3.5l1 1M12.5 3.5l-1 1" stroke="#ffb020" stroke-width="1.4" stroke-linecap="round"/><path d="M1 21V17Q8 12 14 16.5Q19 13 23 16V21Z" fill="#6fb84a" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/><path d="M19 15.4V8M19 8L17.2 4.6M19 8L22 6.4M19 8L16.8 9.4" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></symbol>
<symbol id="cm-west" viewBox="${VB.west}"><path d="M2 21V10H8V5H13V12H17V8H22V21Z" fill="#4a5a8a" stroke="${OUT}" stroke-width="1.4" stroke-linejoin="round"/><path d="M5 13H6.4M5 16.6H6.4M9.4 9H10.8M9.4 12.6H10.8M9.4 16.2H10.8M18.6 12H20M18.6 15.6H20" stroke="#ffd36a" stroke-width="1.5" stroke-linecap="round"/></symbol>
<symbol id="cm-trophy" viewBox="${VB.trophy}"><path d="M9 3.5H27V14A9 9 0 0 1 9 14Z" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M9 6H4.5V9Q4.5 14 10 15M27 6H31.5V9Q31.5 14 26 15" fill="none" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/><path d="M15 22H21V27H15Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/><path d="M10 27H26V32H10Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 6.5V13" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="cm-crown" viewBox="${VB.crown}"><path d="M2.5 19.5L4 5L11 11.5L16 2L21 11.5L28 5L29.5 19.5Z" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="16" cy="14.5" r="1.9" fill="#e0344a" stroke="${OUT}" stroke-width="1"/><circle cx="8.5" cy="15.5" r="1.4" fill="#6ccbff" stroke="${OUT}" stroke-width=".9"/><circle cx="23.5" cy="15.5" r="1.4" fill="#6ccbff" stroke="${OUT}" stroke-width=".9"/></symbol>
<symbol id="cm-glass" viewBox="${VB.glass}"><path d="M9 6C9 18 18 22 20 26C18 30 9 34 9 46H31C31 34 22 30 20 26C22 22 31 18 31 6Z" fill="url(#cm-g-glass)" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M12.5 44H27.5C27 38 23 34.5 20 31.5C17 34.5 13 38 12.5 44Z" fill="#f2c230"/><path d="M20 24.5V32" stroke="#f2c230" stroke-width="1.6" stroke-linecap="round"/><path d="M12.5 8H27.5C27 12.5 24 15.5 20 18.5C16 15.5 13 12.5 12.5 8Z" fill="#f2c230" opacity=".35"/><rect x="5.5" y="2" width="29" height="5" rx="2" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="1.8"/><rect x="5.5" y="45" width="29" height="5" rx="2" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="1.8"/></symbol>
<symbol id="cm-coins" viewBox="${VB.coins}"><ellipse cx="9" cy="17.5" rx="7" ry="3.3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.5"/><path d="M2 14.5V17.5A7 3.3 0 0 0 16 17.5V14.5" fill="#d9a82a" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="9" cy="14.5" rx="7" ry="3.3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="15.5" cy="9.2" rx="7" ry="3.3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.5"/><path d="M8.5 9.2V12M22.5 9.2V12" stroke="${OUT}" stroke-width="1.5" fill="none"/><path d="M17.4 7.6a2.2 1.4 0 1 0 0 3.2M13.7 8.7H17M13.7 9.7H16.6" fill="none" stroke="#7a5410" stroke-width="1" stroke-linecap="round"/></symbol>
<symbol id="cm-fuse" viewBox="${VB.fuse}"><rect x="4" y="3" width="24" height="26" rx="4" fill="#ece7d6" stroke="${OUT}" stroke-width="2"/><rect x="9" y="8" width="14" height="16" rx="2" fill="#2b2f38" stroke="${OUT}" stroke-width="1.4"/><rect x="11" y="10" width="10" height="6" rx="1.2" fill="#ff5a4d"/><rect x="11" y="16.5" width="10" height="5.5" rx="1.2" fill="#8a93a6"/><circle cx="25" cy="6.6" r="1.5" fill="#35d07f"/></symbol>
<symbol id="cm-dial" viewBox="${VB.dial}"><path d="M3 23A15 15 0 0 1 33 23Z" fill="#f6ebc9" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M6.2 21.6A12 12 0 0 1 10 13.6" stroke="#ff5a5f" stroke-width="3" fill="none"/><path d="M12.2 11.6A12 12 0 0 1 23.8 11.6" stroke="#35d07f" stroke-width="3" fill="none"/><path d="M26 13.6A12 12 0 0 1 29.8 21.6" stroke="#ff5a5f" stroke-width="3" fill="none"/><path d="M18 23L19.2 11.6" stroke="${OUT}" stroke-width="2" stroke-linecap="round"/><circle cx="18" cy="23" r="2.5" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.2"/></symbol>
<symbol id="cm-lever" viewBox="${VB.lever}"><path d="M4 29A12 6.5 0 0 1 28 29Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M16 26L22.4 7" stroke="${OUT}" stroke-width="5.4" stroke-linecap="round"/><path d="M16 26L22.4 7" stroke="#eef1f6" stroke-width="2.4" stroke-linecap="round"/><circle cx="22.8" cy="5.8" r="3.8" fill="#e8412f" stroke="${OUT}" stroke-width="1.6"/><circle cx="16" cy="26" r="2.5" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.2"/></symbol>
<symbol id="cm-pause" viewBox="${VB.pause}"><rect x="5" y="4" width="5.2" height="16" rx="1.6" fill="currentColor"/><rect x="13.8" y="4" width="5.2" height="16" rx="1.6" fill="currentColor"/></symbol>
<symbol id="cm-warn" viewBox="${VB.warn}"><path d="M12 2.6L22.4 20.6H1.6Z" fill="#ffc83d" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9V14.4" stroke="${OUT}" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.3" fill="${OUT}"/></symbol>
<symbol id="cm-check" viewBox="${VB.check}"><path d="M4.5 12.8L9.6 18L19.6 6.4" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="cm-arrow" viewBox="${VB.arrow}"><path d="M4 12H19M13 5.5L19.5 12L13 18.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></symbol>
<symbol id="cm-x" viewBox="${VB.x}"><path d="M6 6L18 18M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></symbol>
</svg>`;

  function injectSprite() {
    try {
      if (document.getElementById('cm-sprite')) return;
      (document.body || document.documentElement).insertAdjacentHTML('afterbegin', SPRITE);
    } catch (e) {
      console.error('[common sprite]', e);
    }
  }
  if (document.body) injectSprite();
  else document.addEventListener('DOMContentLoaded', injectSprite);

  // ───────────────────────────── building blocks ─────────────────────────────
  // every screen is a keyed root, so a change of screen creates fresh nodes (one-shot CSS animations run once, on arrival)
  const screen = (cls, key, bg, inner) => `<section class="cm-screen ${cls}" data-key="${esc(key)}"><div class="cm-bg ${bg}" aria-hidden="true"></div>${inner}</section>`;
  const ribbon = (text, tone) => `<div class="cm-ribbon-wrap"><div class="cm-ribbon cm-ribbon-${tone || 'red'}">${esc(text)}</div></div>`;
  const toyArt = (role, size) => `<span class="cm-toyart ${size || ''}" style="--rc:${rcol(role)}">${svgUse(ROLE_TOY[role] || 'house')}</span>`;
  const meepleOf = (role, size, extra) => art('meeple', rcol(role), Object.assign({ size: size || 'm', shadow: true }, extra || {}));
  const waiting = (text) => `<p class="cm-sign cm-wait" role="status"><span class="cm-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(text)}</span></p>`;
  const players = (pub) => (pub.players || []).filter((p) => !p.pending);

  // ───────────────────────────── 1. JOIN ─────────────────────────────
  function join(ctx) {
    const { S } = ctx;
    const saved = ctx.store.get('gl.name') || GL.params.get('name') || '';
    const code = String(S.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const err = S.error
      ? `<div class="cm-alert" role="alert">${svgUse('warn', 'cm-alert-ic')}<div><b>That did not work</b><span>${esc(S.error)}</span></div></div>`
      : '';
    return `<main class="cm-screen cm-join" data-key="join"><div class="cm-bg cm-bg-hero" aria-hidden="true"></div>
      <div class="cm-join-in">
        <div class="cm-logo">
          <div class="cm-logo-plate">${svgUse('spark', 'cm-logo-spark')}<h1 class="cm-logo-t"><span class="gl-brass-text cm-logo-a">GridLock</span> <span class="cm-logo-b">Live</span></h1></div>
          <p class="cm-sign cm-logo-sub">The electricity board game</p>
        </div>
        <div class="cm-card gl-panel cm-join-card">
          ${err}
          <label class="cm-lab" for="code"><span class="gl-plaque cm-plq">Room code</span></label>
          <div class="cm-code${S.error ? ' is-bad' : ''}">
            <span class="cm-code-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <input id="code" class="code cm-code-in" maxlength="4" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next" value="${esc(code)}" placeholder="ABCD" aria-describedby="cm-code-hint">
          </div>
          <p id="cm-code-hint" class="cm-hint">The 4 letters are on the big screen.</p>
          <label class="cm-lab" for="name"><span class="gl-plaque cm-plq">Your name</span></label>
          <input id="name" class="cm-name-in" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" value="${esc(saved)}" placeholder="e.g. Sanne">
          <button class="cm-btn cm-btn-go" data-act="join"><span>Join game →</span></button>
        </div>
        ${GL.embed ? '' : `<nav class="cm-fac gl-panel" aria-label="Facilitator shortcuts">
          <p class="cm-hint">Facilitator, or testing on one screen?</p>
          <div class="cm-fac-row"><a class="cm-fac-a" href="/host">🖥️ Open host screen</a><a class="cm-fac-a is-demo" href="/demo">🧪 Split view: host + 2 phones</a></div>
        </nav>`}
      </div></main>`;
  }

  // ───────────────────────────── 2. HEADER (sticky, <= 64 px) ─────────────────────────────
  function summaryText(ctx) {
    const { pub, me } = ctx;
    const ph = GL.PHASE[pub.phase] || pub.phase;
    if (pub.paused) return 'The game is paused by the host.';
    if (pub.phase === 'LOBBY') return 'You are in the lobby. Pick your role.';
    if (me.pending) return 'You are at the table. You will join at the start of the next level.';
    if (pub.phase === 'BRIEF') return `Level ${pub.level}: ${pub.levelName}. Briefing.`;
    if (pub.phase === 'RESULTS') {
      const r = pub.results && pub.results[me.id];
      return r ? `Level ${pub.level} is over. ${r.stars} of 3 stars. This level ${signed(r.net)}.` : `Level ${pub.level} is over. Waiting for results.`;
    }
    if (pub.phase === 'FINAL') return 'The game is over. Final standings are on screen.';
    return `Level ${pub.level}. ${ph}.`;
  }

  function header(ctx) {
    const { pub, me } = ctx;
    const k = me.role;
    const lvl = pub.level || 0;
    const playing = !me.pending && lvl > 0 && pub.phase !== 'LOBBY';
    const net = Math.round(me.net || 0);
    const total = Math.round(me.total || 0);
    const secs = GL.secsLeft(pub);
    const muted = !!(GL.sfx && GL.sfx.muted);
    const reg = lvl >= 4 && (k === 'HOUSEHOLD' || k === 'PRODUCER') && (me.region === 'E' || me.region === 'W') ? me.region : null;
    const phaseName = GL.PHASE[pub.phase] || pub.phase || '';
    let tab = '';
    if (pub.phase === 'FINAL') tab = `<b class="cm-lv cm-lv-ic">${svgUse('trophy')}</b>`;
    else if (lvl > 0 && pub.phase !== 'LOBBY') tab = `<b class="cm-lv" aria-hidden="true">L${lvl}</b>`;
    const pillLabel = lvl > 0 && pub.phase !== 'LOBBY' && pub.phase !== 'FINAL' ? `Level ${lvl}, ${phaseName}` : phaseName;
    const tmr = secs != null ? `<b id="tmr" class="cm-tmr${pub.paused ? ' is-paused' : ''}${secs <= 5 && !pub.paused ? ' low' : ''}" role="timer" aria-label="Time left">${GL.clock(secs)}</b>` : '';
    const marketMe = lvl === 2 && (pub.marketRanks || []).find((p) => p.id === me.id);
    const marketRank = marketMe ? `<span class="cm-market-rank" title="Euro rank within your role">🏆 € #${GL.marketRank(pub.marketRanks, marketMe)}</span>` : '';
    return `<div class="ph-top cm-head" data-key="head">
      <span class="cm-av" role="img" aria-label="${esc(me.name)}, ${esc(roleOf(k).name)}" style="--rc:${rcol(k)}"><span class="cm-av-disc">${meepleOf(k, 'm', { shadow: false })}</span>${svgUse(ROLE_TOY[k] || 'house', 'cm-av-toy')}<i class="cm-dot" aria-hidden="true"></i></span>
      <div class="cm-name"><b class="who" title="${esc(me.name)}">${esc(me.name)}</b><span class="cm-role-w">${esc(ROLE_SHORT[k] || '')}</span>${reg ? `<span class="cm-reg cm-reg-${reg === 'E' ? 'e' : 'w'}">${svgUse(reg === 'E' ? 'east' : 'west')}<span class="cm-reg-t">${reg === 'E' ? 'East' : 'West'}</span></span>` : ''}</div>
      ${playing ? `<div class="wallet cm-wallet" role="group" aria-label="This level ${esc(signed(net))}"><span class="cm-net" data-v="${net}">${coin(net, 'm')}</span></div>` : '<div class="wallet cm-wallet cm-wallet-off"></div>'}
      <div class="cm-row2"><span class="cm-pill" aria-label="${esc(pillLabel)}">${tab}<span class="cm-ph">${esc(phaseName)}</span></span>${tmr}${marketRank}${playing && total !== 0 ? `<span class="cm-total" role="group" aria-label="Running total ${esc(signed(total))}">${svgUse('coins', 'cm-total-ic')}<b>${esc(signed(total))}</b></span>` : ''}</div>
      <button type="button" class="cm-help" data-act="tut:open" aria-label="Open interactive role tutorial">?</button>
      <button class="cm-snd${muted ? ' is-muted' : ''}" data-act="common:sound" aria-label="${muted ? 'Sound is off. Tap to turn it on' : 'Sound is on. Tap to mute'}">${svgUse(muted ? 'sndoff' : 'sndon')}</button>
      <div class="gl-sr" role="status" aria-live="polite">${esc(summaryText(ctx))}</div>
    </div>`;
  }

  // ───────────────────────────── 3. COACH (Spark) ─────────────────────────────
  function coach(ctx) {
    const { S, pub, me } = ctx;
    const key = pub.phase + ':' + pub.level;
    if (S.coachOff === key) return '';
    if (pub.phase === 'BRIEF' || pub.phase === 'RESULTS') return ''; // the mission card / the medals already say it
    let txt = (GL.COACH[me.role] || {})[pub.phase];
    if (pub.level === 2 && pub.phase === 'PLAN' && me.role !== 'GUARDIAN') txt = 'The day is prepared for you. Get ready to help balance the live grid.';
    if (pub.level === 2 && pub.phase === 'LIVE' && me.role === 'HOUSEHOLD') txt = 'Use your battery or move a flexible load to help the grid.';
    if (me.role === 'GUARDIAN' && pub.level > 1) {
      if (pub.phase === 'PLAN') txt = 'Get ready: your job is to keep the grid steady when delivery starts.';
      if (pub.phase === 'CLEARING') txt = 'Prices are set. Get ready to balance the grid during delivery.';
    }
    if (!txt) return '';
    return `<aside class="coach cm-coach" role="note" data-key="coach" aria-label="Tip from Spark">
      ${svgUse('spark', 'cm-spark')}
      <div class="cm-coach-txt"><span>${esc(txt)}</span></div>
      <button class="cm-coach-x" data-act="coachoff" aria-label="Hide tip">${svgUse('x')}</button>
    </aside>`;
  }

  // ───────────────────────────── 4. PAUSED banner (the shell injects it above the screen) ─────────────────────────────
  function paused() {
    return `<div class="cm-paused" role="status" data-key="paused"><span class="cm-paused-ic">${svgUse('pause')}</span><div><b>Game paused</b><span>The host will press play in a moment.</span></div></div>`;
  }

  // ───────────────────────────── 5. LOBBY ─────────────────────────────
  const ROLE_CARD = {
    HOUSEHOLD: { pitch: 'Shift your car and laundry to the cheap hours.', toy: 'Meterkast + battery' },
    PRODUCER: { pitch: 'Pull the gas lever, fix gaps, trade bricks.', toy: 'Brass lever + bricks' },
    GUARDIAN: { pitch: 'Keep the needle at 50 Hz and guard the vault.', toy: 'Frequency dial + vault' },
  };

  function roster(pub) {
    const list = players(pub);
    const shown = list.slice(0, 14);
    const more = list.length - shown.length;
    return `<div class="cm-roster" aria-hidden="true">${shown.map((p) => `<span class="cm-rp${p.connected === false ? ' is-off' : ''}" data-key="rp-${esc(p.id)}">${art('meeple', rcol(p.role), { size: 'm', shadow: true })}</span>`).join('')}${more > 0 ? `<b class="cm-more">+${more}</b>` : ''}</div>`;
  }

  function lobby(ctx) {
    const { pub, me } = ctx;
    const all = (pub.players || []).filter((p) => p.connected !== false);
    const n = Math.max(1, all.length);
    const per = {};
    (pub.players || []).forEach((p) => (per[p.role] = (per[p.role] || 0) + 1));
    const cards = Object.keys(ROLE)
      .map((k) => {
        const r = ROLE[k];
        const c = ROLE_CARD[k] || { pitch: '', toy: '' };
        const sel = me.role === k;
        return `<button class="cm-role${sel ? ' is-sel' : ''}" role="radio" aria-checked="${sel}" data-act="role" data-role="${k}" data-key="role-${k}" style="--rc:${r.color}">
          <span class="cm-role-art"><span class="cm-art-bg"></span>${toyArt(k)}<span class="cm-role-pawn">${meepleOf(k, 'm')}</span></span>
          <span class="cm-role-body"><span class="cm-role-top"><b class="cm-role-name">${esc(r.name)}</b><span class="cm-here">${per[k] || 0} here</span></span>
            <span class="cm-role-pitch">${esc(c.pitch)}</span>
            <span class="cm-role-toy"><span class="cm-toy-lab">Toy</span><span>${esc(c.toy)}</span></span>${k === 'GUARDIAN' ? `<span class="cm-role-l1">${(pub.settings && pub.settings.disableL1Guardian) ? '🚫 Disabled in L1 · Active L2–L4' : '👀 L1: Forecast only · L2–L4: Active'}</span>` : ''}</span>
          <span class="cm-role-tag">${sel ? `${svgUse('check')} Your role` : 'Tap to pick'}</span>
        </button>`;
      })
      .join('');
    return screen(
      'cm-lobby',
      'lobby',
      'cm-bg-wood',
      `<div class="cm-welcome">${svgUse('spark', 'cm-welcome-spark')}<div class="cm-welcome-t"><span class="gl-plaque cm-plq cm-plq-l">Welcome, ${esc(me.name)}!</span><p class="cm-sign">Pick your character. The host can still balance the teams.</p></div></div>
      <div class="cm-roles" role="radiogroup" aria-label="Choose your role">${cards}</div>
      <div class="tut-cta-row"><button type="button" class="tut-open-btn" data-act="tut:open"><span class="tut-open-btn-ic" aria-hidden="true">?</span><span>How to play as ${esc(roleOf(me.role).name)}</span></button></div>
      <div class="cm-table-foot">${roster(pub)}<p class="cm-sign cm-wait" role="status"><span class="cm-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${n} ${n === 1 ? 'player' : 'players'} connected · waiting for the host</span></p></div>`
    );
  }

  // ───────────────────────────── 6. BRIEF (the level card) ─────────────────────────────
  const LEVEL_CARD = {
    1: { intro: 'Plan the whole day before it starts. The forecast is perfect.', toy: 'Four glass buckets', desc: 'Night, morning, afternoon, evening. Sunny hours are cheap!', art: 'lv1' },
    2: { intro: 'The weather can surprise you. Keep the grid steady while the day plays out.', toy: 'The 50 Hz seesaw', desc: 'Too few bricks and it tips down, too many and it tips up. Keep the needle in the green.', art: 'lv2' },
    3: { intro: 'A radar warns you about trouble hours ahead. Fix it before it hits.', toy: 'The Fix-It Bazaar', desc: 'Swap bricks with other players to repair your plan before delivery.', art: 'lv3' },
    4: { intro: 'Power cannot teleport. The cable between East and West has a limit.', toy: 'The east–west cable', desc: 'It carries only a few bricks at once. Ease the squeeze and earn the bounty.', art: 'lv4' },
  };
  // the toys of each role, as little chips: bricks where the toy is made of bricks, a tiny drawing where it is a machine
  const ROLE_TOYS = {
    HOUSEHOLD: [{ icon: 'fuse', t: 'Meterkast fuse' }, { brick: 'battery', t: 'Home battery' }, { brick: 'solar', t: 'Sunny hours' }],
    PRODUCER: [{ icon: 'lever', t: 'Gas lever' }, { brick: 'solar', t: 'Solar' }, { brick: 'wind', t: 'Wind' }],
    GUARDIAN: [{ icon: 'dial', t: '50 Hz dial' }, { brick: 'import', t: 'Reserve vault' }],
  };
  const toyChips = (k) =>
    `<ul class="cm-chips" aria-label="Your toys">${(ROLE_TOYS[k] || [])
      .map((c) => `<li class="cm-chip">${c.brick ? art('brick', c.brick, { size: 'xs', decorative: true }) : svgUse(c.icon, 'cm-chip-ic')}<span>${esc(c.t)}</span></li>`)
      .join('')}</ul>`;

  function track(level) {
    return `<ol class="cm-track" aria-label="Level ${level} of 4">${[1, 2, 3, 4]
      .map((i) => `<li class="${i < level ? 'is-done' : i === level ? 'is-now' : ''}"${i === level ? ' aria-current="step"' : ''}><b>${i < level ? svgUse('check') : i}</b><span class="gl-sr">${i < level ? 'done' : i === level ? 'now' : 'later'}</span></li>`)
      .join('')}</ol>`;
  }

  function brief(ctx) {
    const { pub, me } = ctx;
    const k = me.role;
    const L = LEVEL_CARD[pub.level] || LEVEL_CARD[1];
    const reg = pub.level >= 4 && (k === 'HOUSEHOLD' || k === 'PRODUCER') && (me.region === 'E' || me.region === 'W') ? me.region : null;
    const quick = {
      HOUSEHOLD: ['Goal: lead the Household € ranking and keep the grid safe.', 'Tools: battery, EV charging and laundry.', 'Help: inject in a shortage or absorb/move load in a surplus.', 'Gamble: save battery for later; your choice can affect the grid.'],
      PRODUCER: ['Goal: lead the Producer € ranking and keep the grid safe.', 'Tools: committed spare gas and surplus generation.', 'Help: ramp gas in a shortage or curtail your surplus.', 'Gamble: wait for others, but missing delivery and fuel cost money.'],
      GUARDIAN: ['Goal: keep the grid safe and limit reserve spending.', 'Tools: upward and downward backup reserve.', 'Help: use the appropriate reserve before a blackout.', 'Gamble: wait for players or spend backup early.'],
    };
    const quickCard = pub.level === 2 ? `<div class="cm-l2quick"><b>Round ${pub.settings.l2Round || 'Custom'} · Your quick start</b><ul>${(quick[k] || []).map((line) => `<li>${esc(line)}</li>`).join('')}</ul><small>Safety stars and € ranks are separate. € ranks compare players in the same role.</small></div>` : '';
    const mission = `<div class="cm-mission-top">${meepleOf(k, 'l')}<div><div class="cm-mission-you">You are the</div><b class="cm-mission-name">${esc(roleOf(k).name)}</b></div>${toyArt(k, 'is-sm')}</div>
      <p class="cm-mission-txt">${esc((pub.level === 2 && GL.LEVEL2_BRIEF[k]) || (GL.COACH[k] || {}).BRIEF || '')}</p>
      ${quickCard}
      ${toyChips(k)}
      ${pub.level === 1 && k === 'GUARDIAN' ? `<div class="cm-l1-switch"><p>${(pub.settings && pub.settings.disableL1Guardian) ? '🚫 Grid Guardian is disabled in Level 1. Pick Household or Producer to play this round!' : '👀 In Level 1, Guardian is an observer (forecast only). Want to play actively right away?'}</p><div class="cm-l1-btns"><button type="button" class="btn small" data-act="role" data-role="HOUSEHOLD">🏠 Switch to Household</button><button type="button" class="btn small" data-act="role" data-role="PRODUCER">⚡ Switch to Producer</button></div></div>` : ''}
      ${reg ? `<p class="cm-mission-reg cm-reg cm-reg-${reg === 'E' ? 'e' : 'w'}">${svgUse(reg === 'E' ? 'east' : 'west')}${reg === 'E' ? 'You live in the East: sunny countryside.' : 'You live in the West: the busy city.'}</p>` : ''}`;
    return screen(
      'cm-brief',
      'brief:' + pub.level,
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-level">
        ${ribbon('Level ' + pub.level, 'red')}
        <h2 class="cm-level-name">${esc(pub.levelName)}</h2>
        <p class="cm-level-intro">${esc(L.intro)}</p>
        <div class="cm-toy" data-lv="${esc(pub.level)}"><span class="cm-toy-ic">${svgUse(L.art, '', '')}</span><div class="cm-toy-body"><span class="cm-toy-tag">New toy</span><b class="cm-toy-name">${esc(L.toy)}</b><span class="cm-toy-d">${esc(L.desc)}</span></div></div>
        ${track(pub.level)}
      </article>
      ${art('panel', mission, { cls: 'cm-mission', title: 'Your mission' })}
      <div class="tut-cta-row"><button type="button" class="tut-open-btn" data-act="tut:open"><span class="tut-open-btn-ic" aria-hidden="true">?</span><span>Interactive ${esc(roleOf(k).name)} guide</span></button></div>
      ${waiting('Waiting for the host to start the level…')}`
    );
  }

  // ───────────────────────────── 7. PENDING (late joiner) ─────────────────────────────
  function pending(ctx) {
    const { me } = ctx;
    const k = me.role;
    return screen(
      'cm-pending',
      'pending',
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-pend">
        ${ribbon('You are in!', 'teal')}
        <div class="cm-pend-scene" aria-hidden="true"><span class="cm-pend-stool"></span><span class="cm-pend-pawn">${meepleOf(k, 'l')}</span><span class="cm-pend-glass">${svgUse('glass')}</span></div>
        <h2 class="cm-pend-t">Pull up a chair</h2>
        <p class="cm-pend-p">The game is already running. You will join as the <b>${esc(roleOf(k).name)}</b> at the start of the next level.</p>
        <p class="cm-pend-p cm-pend-s">Watch the big screen meanwhile.</p>
      </article>`
    );
  }

  // ───────────────────────────── 8. RESULTS ─────────────────────────────
  const RE = {
    habit: /^Naive habit bill: €(-?\d+)$/,
    bill: /^Your bill: €(-?\d+)$/,
    saved: /^Saved (-?\d+)%$/,
    bat: /^Battery: charged (\d+)x, used (\d+)x \((saved|cost) €(-?\d+) compared with leaving it idle\)$/,
    idle: /^Battery: left idle$/,
    fuse: /^Fuse trips: (\d+)/,
    imp: /^Imports needed: (\d+)$/,
    standby: /^Idle standby gas: (\d+) brick/,
    fees: /^Imbalance fees: €(-?\d+)$/,
    black: /^Blackouts: (\d+)$/,
    dev: /^Worst frequency deviation: ([\d.]+) Hz$/,
    spend: /^Reserve \+ bounty spend: €(-?\d+)$/,
    pipe: /^(?:Pipe|Cable) trips: (\d+)$/,
    help: /^Live help actions: (\d+)$/,
    sharedReserve: /^Shared reserve cost: €(\d+)$/,
    guess: /^You predicted (\w+) - the peak price was in (\w+)/,
  };
  const eurChip = (n, kind) => art('coin', '€' + Math.abs(n).toLocaleString('en-US') + (n < 0 ? '' : ''), { kind: kind || 'plain', size: 's' });
  const brk = (kind) => art('brick', kind, { size: 'xs', decorative: true });
  const cnt = (n) => `<b class="cm-nv">${n}</b>`;
  // One server note -> { ic: html, t: text, v: html }. Unknown notes fall back to a plain row, the text is always escaped.
  function noteRow(note) {
    const s = String(note == null ? '' : note);
    let m;
    const row = (ic, t, v, sub) => ({ ic, t, v: v || '', sub: sub || '' });
    if ((m = RE.habit.exec(s))) return row(svgUse('coins', 'cm-ni'), 'Your old habit would cost', eurChip(+m[1]));
    if ((m = RE.bill.exec(s))) return row(svgUse('coins', 'cm-ni'), 'Your bill today', eurChip(+m[1]));
    if ((m = RE.saved.exec(s))) return row(svgUse('star', 'cm-ni'), 'You saved', `<b class="cm-pct${+m[1] > 0 ? ' is-good' : ''}">${+m[1]}%</b>`);
    if ((m = RE.bat.exec(s))) {
      const g = m[3] === 'saved' ? +m[4] : -+m[4];
      return row(brk('battery'), `Battery: charged ${m[1]}×, used ${m[2]}×`, art('coin', (g > 0 ? '+€' : g < 0 ? '−€' : '€') + Math.abs(g), { kind: coinKind(g), size: 's' }), 'compared with leaving it idle');
    }
    if (RE.idle.test(s)) return row(brk('battery'), 'Battery sat idle', '');
    if ((m = RE.fuse.exec(s))) return row(brk('cracked'), `Fuse tripped ${m[1]}×`, '', 'An overloaded change was cancelled.');
    if ((m = RE.imp.exec(s))) return row(brk('import'), 'Bricks we had to import', +m[1] === 0 ? '<b class="cm-pct is-good">None</b>' : cnt(m[1]));
    if ((m = RE.standby.exec(s))) return row(brk('gas'), 'Gas kept warm but unused', cnt(m[1]));
    if ((m = RE.fees.exec(s))) return row(brk('cracked'), 'Fines for missing bricks', +m[1] > 0 ? art('coin', '−€' + m[1], { kind: 'minus', size: 's' }) : eurChip(0));
    if ((m = RE.black.exec(s))) return row(svgUse('warn', 'cm-ni'), 'Blackouts', +m[1] === 0 ? '<b class="cm-pct is-good">None</b>' : cnt(m[1]));
    if ((m = RE.help.exec(s))) return row(svgUse('star', 'cm-ni'), 'Live help actions', cnt(m[1]));
    if ((m = RE.sharedReserve.exec(s))) return row(svgUse('coins', 'cm-ni'), 'Your share of reserve costs', art('coin', '−€' + m[1], { kind: 'minus', size: 's' }));
    if ((m = RE.dev.exec(s))) return row(svgUse('star', 'cm-ni'), 'Biggest wobble', `<b class="cm-nv">${esc(m[1])} Hz</b>`);
    if ((m = RE.spend.exec(s))) return row(svgUse('coins', 'cm-ni'), 'Reserve and bounty spend', +m[1] > 0 ? art('coin', '−€' + m[1], { kind: 'minus', size: 's' }) : eurChip(0));
    if ((m = RE.pipe.exec(s))) return row(brk('cracked'), 'Cable trips', +m[1] === 0 ? '<b class="cm-pct is-good">None</b>' : cnt(m[1]));
    if ((m = RE.guess.exec(s))) return row(svgUse('star', 'cm-ni'), `You guessed ${esc(m[1])}`, '', `The peak price was in ${m[2]}`);
    return row(svgUse('arrow', 'cm-ni'), esc(s), '');
  }

  function results(ctx) {
    const { pub, me } = ctx;
    const r = pub.results && pub.results[me.id];
    if (!r) return screen('cm-results', 'res-wait', 'cm-bg-wood', `<article class="cm-card gl-panel cm-pend">${ribbon('Day over', 'teal')}<div class="cm-pend-scene" aria-hidden="true"><span class="cm-pend-stool"></span><span class="cm-pend-pawn">${meepleOf(me.role, 'l')}</span><span class="cm-pend-glass">${svgUse('glass')}</span></div><p class="cm-pend-p">Counting the bricks…</p></article>`);
    const stars = clamp(Math.round(r.stars || 0), 0, 3);
    const net = Math.round(r.net || 0);
    const total = Math.round(me.total || 0);
    const peers = Object.entries(pub.results || {}).map(([id, result]) => ({ id, ...result }))
      .filter((p) => p.role === me.role && (pub.level === 2 || !(pub.actors || []).some((a) => a.id === p.id && a.co)));
    const mine = peers.find((p) => p.id === me.id);
    const rank = mine ? (pub.level === 2 ? GL.marketRank(peers, mine) : GL.scoreRank(peers, mine, 'net')) : 0;
    const medals = [0, 1, 2]
      .map((i) => `<span class="cm-medal ${i < stars ? 'is-on' : 'is-off'}" style="--i:${i}" data-medal="${i}">${svgUse(i < stars ? 'medalon' : 'medaloff')}</span>`)
      .join('');
    const notes = (Array.isArray(r.notes) ? r.notes : [])
      .slice(0, 8)
      .map(noteRow)
      .map((n, i) => `<li class="cm-note" data-key="n${i}"><span class="cm-note-ic">${n.ic}</span><span class="cm-note-t">${n.t}${n.sub ? `<small>${esc(n.sub)}</small>` : ''}</span><span class="cm-note-v">${n.v}</span></li>`)
      .join('');
    const lastLevel = pub.level >= 4;
    return screen(
      'cm-results',
      'res:' + pub.level,
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-res" data-stars="${stars}">
        ${ribbon('Level ' + pub.level + ' · day over', 'teal')}
        ${pub.level === 2 && pub.drama ? `<div class="cm-l2quick"><b>What just happened?</b><ul>${pub.drama.map((line) => `<li>${esc(line)}</li>`).join('')}</ul></div>` : ''}
        <div class="cm-medals" role="img" aria-label="${stars} of 3 stars">${medals}</div>
        <p class="cm-star-line"><b>${stars}</b> of 3 ${pub.level === 2 ? 'safety and participation stars' : 'stars'}</p>
        ${r.headline ? `<h2 class="cm-res-h">${esc(r.headline)}</h2>` : ''}
        ${notes ? `<ul class="cm-notes">${notes}</ul>` : ''}
        <div class="cm-coins">
          <div class="cm-coinbox"><span class="cm-coin-lab">This level</span><span class="cm-countup" data-countup="${net}">${coin(net, 'l')}</span></div>
          <div class="cm-coinbox"><span class="cm-coin-lab">Running total</span><span>${coin(total, 'l')}</span><span class="cm-starsum">${svgUse('star', 'cm-ni')}<b>${Math.round(me.stars || 0)}</b> ${Math.round(me.stars || 0) === 1 ? 'star' : 'stars'} so far</span></div>
        </div>
        ${mine ? `<div class="cm-rank"><span class="cm-rank-n${rank === 1 ? ' is-first' : ''}">${rank}</span><div><b>${peers.length === 1 ? `You are the only ${esc(roleOf(me.role).name)}` : `${ordinal(rank)} of ${peers.length}`}</b><span>${peers.length === 1 ? 'Nobody to race this time' : `among the ${esc(ROLE_PLURAL[me.role] || 'players')}`}</span></div>${meepleOf(me.role, 'm')}</div>` : ''}
      </article>
      ${waiting(lastLevel ? 'Waiting for the host to show the podium…' : 'Waiting for the host to continue…')}`
    );
  }

  // ───────────────────────────── 9. FINAL (podium) ─────────────────────────────
  function standing(pub, me) {
    const all = players(pub).slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const m = all.find((p) => p.id === me.id) || { id: me.id, stars: me.stars || 0, total: me.total || 0, role: me.role, name: me.name };
    const rank = GL.scoreRank(all, m, 'total');
    return { all, mine: m, rank };
  }
  const PLACE = ['first', 'second', 'third'];

  function podiumStep(p, i, meId, rank) {
    const place = PLACE[i];
    if (!p) return `<div class="cm-pod-col is-${place} is-empty"><div class="cm-pod-top"></div><div class="cm-pod-step"><b class="cm-pod-n">${i + 1}</b><span class="cm-pod-nm">—</span></div></div>`;
    const you = p.id === meId;
    return `<div class="cm-pod-col is-${place}${you ? ' is-me' : ''}" data-key="pod-${esc(p.id)}">
      <div class="cm-pod-top">${i === 0 ? svgUse('crown', 'cm-pod-crown') : ''}${art('meeple', rcol(p.role), { size: 'l', shadow: true })}${you ? '<span class="cm-you">You</span>' : ''}</div>
      <div class="cm-pod-step"><b class="cm-pod-n">${rank}</b><span class="cm-pod-nm" title="${esc(p.name)}">${esc(p.name)}</span><span class="cm-pod-st">${svgUse('star', 'cm-ni')}<b>${Number(p.stars) || 0}</b></span><span class="cm-pod-co">${coin(p.total, 's')}</span></div>
    </div>`;
  }

  function final(ctx) {
    const { pub, me } = ctx;
    const { all, mine, rank } = standing(pub, me);
    const top = [all[1], all[0], all[2]]; // 2nd | 1st | 3rd
    const idx = [1, 0, 2];
    const board = all
      .slice(0, 6)
      .map((p) => { const place = GL.scoreRank(all, p, 'total'); return `<li class="cm-row${p.id === me.id ? ' is-me' : ''}" data-key="b-${esc(p.id)}"${p.id === me.id ? ' aria-current="true"' : ''}><b class="cm-rk r${place}">${place}</b>${art('meeple', rcol(p.role), { size: 's' })}<span class="cm-row-nm" title="${esc(p.name)}">${esc(p.name)}${p.id === me.id ? ' <i class="cm-you">You</i>' : ''}</span><span class="cm-row-st">${svgUse('star', 'cm-ni')}<b>${Number(p.stars) || 0}</b></span><span class="cm-row-co">${coin(p.total, 's')}</span></li>`; })
      .join('');
    const onPodium = rank <= 3;
    return screen(
      'cm-final',
      'final',
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-fin">
        ${ribbon('Game over', 'red')}
        <div class="cm-pod" role="group" aria-label="First three players, with shared ranks for ties">${top.map((p, j) => podiumStep(p, idx[j], me.id, p ? GL.scoreRank(all, p, 'total') : idx[j] + 1)).join('')}</div>
      </article>
      <article class="cm-card gl-panel cm-me ${onPodium ? 'is-podium' : ''}">
        <div class="cm-me-rank"><span class="cm-me-n">${rank}</span><small>${esc(ordinal(rank).replace(/^\d+/, ''))}</small></div>
        <div class="cm-me-body"><b>${onPodium ? 'Top-three rank!' : 'Great game!'}</b><span>You finished ${ordinal(rank)} of ${Math.max(1, all.length)} ${all.length === 1 ? 'player' : 'players'}.</span>
          <span class="cm-me-st">${svgUse('star', 'cm-ni')}<b>${Number(mine.stars) || 0}</b> ${Number(mine.stars) === 1 ? 'star' : 'stars'} ${coin(mine.total, 'm')}</span></div>
        ${meepleOf(me.role, 'l')}
      </article>
      <article class="cm-card gl-panel cm-board"><h2 class="cm-board-h">Top ${Math.min(6, all.length)}</h2><ol class="cm-rows">${board}</ol></article>`
    );
  }

  // ───────────────────────────── actions ─────────────────────────────
  Object.assign(GL.actions, {
    'common:sound'() {
      try {
        GL.sfx.toggle();
      } catch (e) { /* no audio: the icon still flips below */ }
    },
    // lobby cards keep data-act="role" (the harness relies on it); registering the act here only skips the no-op "same role again"
    role(d, ctx) {
      if (!d.role || (ctx.me && ctx.me.role === d.role)) return false;
      ctx.send({ t: 'role', role: d.role });
      return false;
    },
  });

  // ───────────────────────────── document-level helpers (join form) ─────────────────────────────
  let lastJoin = 0;
  // room code: letters only, upper case (the visible tiles are CSS; the value is the real thing)
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t && (t.id === 'code' || t.id === 'name')) lastJoin = 0; // new input = new intent
    if (t && t.id === 'code' && t.classList && t.classList.contains('cm-code-in')) {
      const v = t.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4);
      if (v !== t.value) t.value = v;
    }
  });
  // a double tap on "Join game" must not create two players: swallow a repeat while the first join is in flight
  document.addEventListener(
    'click',
    (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-act="join"]') : null;
      if (!b) return;
      const code = ((document.getElementById('code') || {}).value || '').trim();
      const name = ((document.getElementById('name') || {}).value || '').trim();
      if (code.length !== 4 || !name) return; // the shell shows its own hint
      const now = Date.now();
      // a repeat within 2.5 s is a double tap - unless the first attempt already came back with an error (then it is a retry)
      if (now - lastJoin < 2500 && !document.querySelector('.cm-alert')) {
        e.stopImmediatePropagation();
        e.preventDefault();
        return;
      }
      lastJoin = now;
    },
    true
  );
  window.addEventListener('gl:sfx', () => {
    try {
      GL.player && GL.player.rerender && GL.player.rerender();
    } catch (e) { /* cosmetic */ }
  });

  // ───────────────────────────── post-render: counting coins + one-shot results/final flourishes ─────────────────────────────
  const rafs = new WeakMap();
  function countTo(el, from, to, ms) {
    try {
      const b = el.querySelector('.gl-coin > b') || el;
      const prev = rafs.get(b);
      if (prev) cancelAnimationFrame(prev);
      const t0 = performance.now();
      const step = (t) => {
        const p = clamp((t - t0) / ms, 0, 1);
        const e = 1 - Math.pow(1 - p, 3);
        const v = Math.round(from + (to - from) * e);
        if (b.isConnected) b.textContent = sgn(v);
        if (p < 1 && b.isConnected) rafs.set(b, requestAnimationFrame(step));
        else if (b.isConnected) b.textContent = sgn(to);
      };
      b.textContent = sgn(from);
      rafs.set(b, requestAnimationFrame(step));
    } catch (e) { /* cosmetic */ }
  }
  const counted = new WeakSet();

  function post(root, ctx) {
    const ui = ctx.ui || (ctx.ui = {});
    // wallet in the header: bump + count only on a real change (never on the first draw)
    const net = root.querySelector('.cm-net');
    if (net) {
      const v = Number(net.getAttribute('data-v'));
      if (ui.walletNet != null && ui.walletNet !== v && !reduced()) {
        countTo(net, ui.walletNet, v, 650);
        try {
          net.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
        } catch (e) { /* no WAAPI */ }
      }
      ui.walletNet = v;
    } else ui.walletNet = null;

    // results: count the level coin up once, ding + sparks once per level
    const cu = root.querySelector('.cm-countup');
    if (cu && !counted.has(cu)) {
      counted.add(cu);
      if (!reduced()) countTo(cu, 0, Number(cu.getAttribute('data-countup')) || 0, 900);
    }
    const res = root.querySelector('.cm-res');
    if (res && ctx.pub && ctx.pub.phase === 'RESULTS') {
      const key = 'res:' + ctx.pub.level;
      if (ui.celebrated !== key) {
        ui.celebrated = key;
        const stars = Number(res.getAttribute('data-stars')) || 0;
        if (stars > 0) {
          setTimeout(() => {
            try {
              GL.sfx && GL.sfx.play('ding');
              GL.fx && GL.fx.haptic && GL.fx.haptic('win');
            } catch (e) { /* cosmetic */ }
          }, reduced() ? 0 : 280);
          for (let i = 0; i < stars; i++) {
            setTimeout(() => {
              const m = document.querySelector(`.cm-medal.is-on[data-medal="${i}"]`);
              if (m && GL.fx) GL.fx.burst(m, 'good');
            }, 260 + i * 420 + 120);
          }
        }
      }
    }
    const fin = root.querySelector('.cm-fin');
    if (fin && ctx.pub && ctx.pub.phase === 'FINAL' && ui.celebrated !== 'final') {
      ui.celebrated = 'final';
      setTimeout(() => {
        try {
          GL.sfx && GL.sfx.play('bell');
          const mine = fin.querySelector('.cm-pod-col.is-me .cm-pod-top');
          if (mine && GL.fx) {
            GL.fx.burst(mine, 'good');
            GL.fx.haptic && GL.fx.haptic('win');
          }
        } catch (e) { /* cosmetic */ }
      }, reduced() ? 0 : 700);
    }
  }
  if (typeof GL.onRender === 'function') {
    GL.onRender((root, ctx) => {
      try {
        post(root, ctx);
      } catch (err) {
        console.error('[common post-render]', err);
      }
    });
  }

  // ───────────────────────────── legacy renderers (fallback only) ─────────────────────────────
  function legacyJoin(ctx) {
    const { S } = ctx;
    const saved = ctx.store.get('gl.name') || GL.params.get('name') || '';
    return `<div class="ph-main"><div class="card join-card col">
      <h1>⚡ GridLock Live</h1>
      <p class="mute">Join the electricity market game. Enter the 4-letter code from the big screen.</p>
      ${S.error ? `<div class="badc" role="alert"><b>${esc(S.error)}</b></div>` : ''}
      <label class="mute" for="code">Room code</label>
      <input id="code" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" value="${esc(S.code)}" placeholder="ABCD">
      <label class="mute" for="name">Your name</label>
      <input id="name" maxlength="16" autocomplete="off" value="${esc(saved)}" placeholder="e.g. Sanne">
      <button class="btn primary big" data-act="join">Join game →</button>
    </div></div>`;
  }
  function legacyHeader(ctx) {
    const { pub, me } = ctx;
    const r = ROLE[me.role];
    const secs = GL.secsLeft(pub);
    return `<div class="ph-top">
      <div style="font-size:1.8rem">${r.icon}</div>
      <div><div class="who">${esc(me.name)}</div><div class="mute" style="font-size:.8rem">${r.name}${me.region ? ' · ' + (me.region === 'E' ? 'East' : 'West') : ''}</div></div>
      <div class="wallet"><div class="mute" style="font-size:.7rem">${pub.level ? 'Level ' + pub.level + ' · ' + esc(GL.PHASE[pub.phase]) : esc(GL.PHASE[pub.phase])}</div>
      <b class="${(me.net || 0) < 0 ? 'p-high' : 'p-low'}">${pub.level ? signed(me.net || 0) : ''}</b>
      <div id="tmr" class="timer ${secs != null && secs <= 5 ? 'low' : ''}" style="font-size:1rem">${secs != null ? GL.clock(secs) : ''}</div></div>
    </div>`;
  }
  function legacyCoach(ctx) {
    const { S, pub, me } = ctx;
    const key = pub.phase + ':' + pub.level;
    if (S.coachOff === key) return '';
    const txt = (GL.COACH[me.role] || {})[pub.phase];
    if (!txt) return '';
    return `<div class="coach" role="note"><span class="bubble-icon">💡</span><div>${esc(txt)}</div><button data-act="coachoff" aria-label="Hide tip">✕</button></div>`;
  }
  function legacyLobby(ctx) {
    const { pub, me } = ctx;
    return `<div class="card col"><h2>You're in, ${esc(me.name)}! 🎉</h2><p class="mute">Pick your role. The host may re-balance the team.</p>
      <div class="role-pick">${Object.entries(ROLE).map(([k, r]) => `<button class="btn ${me.role === k ? 'sel' : ''}" data-act="role" data-role="${k}"><span style="font-size:1.8rem">${r.icon}</span><span><b>${r.name}</b></span></button>`).join('')}</div>
      <div class="center mute">${pub.players.length} player(s) connected · waiting for the host to start</div></div>`;
  }
  function legacyBrief(ctx) {
    const { pub, me } = ctx;
    return `<div class="card col center"><div class="mute">LEVEL ${pub.level}</div><h1>${esc(pub.levelName)}</h1></div>
      <div class="card col"><b>${ROLE[me.role].icon} You are the ${ROLE[me.role].name}</b><div>${esc(GL.COACH[me.role].BRIEF)}</div></div>
      <div class="center mute">Waiting for the host to start the level…</div>`;
  }
  function legacyPending(ctx) {
    return `<div class="card col center"><h2>👋 You're in!</h2><p>The game is already running. You'll join as <b>${ROLE[ctx.me.role].name}</b> at the start of the next level.</p><p class="mute">Watch the big screen meanwhile.</p></div>`;
  }
  function legacyResults(ctx) {
    const { pub, me } = ctx;
    const r = pub.results && pub.results[me.id];
    if (!r) return '<div class="card center">Waiting for results…</div>';
    const peers = pub.players.filter((p) => p.role === me.role).sort((a, b) => b.total - a.total);
    const rank = peers.findIndex((p) => p.id === me.id) + 1;
    return `<div class="card col center"><div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= r.stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <h2>${esc(r.headline)}</h2>${r.notes.map((n) => `<div class="mute">${esc(n)}</div>`).join('')}
      <div>This level <b class="${r.net < 0 ? 'p-high' : 'p-low'}">${signed(r.net)}</b></div>
      <div>Running total <b>${signed(me.total)}</b> · ⭐ ${me.stars}</div>
      <div class="pill">${ROLE[me.role].icon} Rank ${rank}/${peers.length} among ${ROLE[me.role].name}s</div></div>
      <div class="center mute">Waiting for the host to continue…</div>`;
  }
  function legacyFinal(ctx) {
    const { pub, me } = ctx;
    const all = pub.players.slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const rank = all.findIndex((p) => p.id === me.id) + 1;
    return `<div class="card col center"><h1>🏁 Game over</h1><div class="stars">⭐ ${me.stars}</div><div>Total <b>${signed(me.total)}</b></div><div class="pill">Overall rank ${rank}/${all.length}</div></div>
      <div class="card col">${all.slice(0, 6).map((p, i) => `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span>${ROLE[p.role].icon} ${esc(p.name)}</span><div class="grow"></div><span>⭐ ${p.stars}</span></div>`).join('')}</div>`;
  }
  const safe = (name, fn, legacy) =>
    function (ctx) {
      try {
        return fn(ctx);
      } catch (err) {
        console.error('[common.' + name + ']', err);
        return legacy ? legacy(ctx) : '';
      }
    };

  GL.views.common = Object.assign(GL.views.common || {}, {
    join: safe('join', join, legacyJoin),
    lobby: safe('lobby', lobby, legacyLobby),
    brief: safe('brief', brief, legacyBrief),
    pending: safe('pending', pending, legacyPending),
    results: safe('results', results, legacyResults),
    final: safe('final', final, legacyFinal),
    header: safe('header', header, legacyHeader),
    coach: safe('coach', coach, legacyCoach),
    paused: safe('paused', paused, () => '<div class="card center warnc"><b>⏸ Paused by host</b></div>'),
  });
})();
