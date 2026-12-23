// Phone views shared by every role: join, lobby, brief, pending, results, final + the header, coach bubble and paused banner.
// Registered as GL.views.common (owner: common). Each renderer takes ctx (see player.js) and returns an HTML string.
// Look: the "player table" (docs/art/01 wood table, 08 banners + coins, 03 illustrated toys, 06 brass). Styles: css/phone-common.css (all .cm-*).
//
//   GL.views.common = { join, lobby, brief, pending, results, final, header, coach, paused }
//   GL.actions['common:sound']      tap  -> GL.sfx.toggle()                       (header speaker button)
//   GL.actions.role                 tap  -> send({t:'role'}) once; same role again is a no-op (lobby cards, data-act="role")
//   data-act="join" / "coachoff" are handled by the shell (one WebSocket frame per tap).
//   GL.kit                          the helpers below, for the other views (screen, ribbon, svgUse, coin, waiting, ...)
//
// All wording about the rules comes from js/content.js; results come from server/results.js.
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
  const VB = { spark: '0 0 52 58', house: '0 0 64 64', pylon: '0 0 64 64', shield: '0 0 64 64', lv_market: '0 0 64 64', lv_auction: '0 0 64 64', lv_balance: '0 0 64 64', lv_trade: '0 0 64 64', lv_race: '0 0 64 64', medalon: '0 0 64 78', medaloff: '0 0 64 78', star: '0 0 24 24', sndon: '0 0 24 24', sndoff: '0 0 24 24', trophy: '0 0 36 36', crown: '0 0 32 22', glass: '0 0 40 52', pause: '0 0 24 24', warn: '0 0 24 24', check: '0 0 24 24', arrow: '0 0 24 24', coins: '0 0 24 24', x: '0 0 24 24', fuse: '0 0 32 32', dial: '0 0 36 26', lever: '0 0 32 32' };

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
<symbol id="cm-lv_market" viewBox="${VB.lv_market}">
  <circle cx="51" cy="12" r="7" fill="#ffd93a" stroke="${OUT}" stroke-width="2"/>
  <path d="M51 1.5V4M51 20V22.5M40.5 12H43M59 12H61.5M43.6 4.6l1.8 1.8M58.4 4.6l-1.8 1.8" stroke="#ffb020" stroke-width="2" stroke-linecap="round"/>
  ${bucketsSvg}
  <path d="M2 56.5H62" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>
</symbol>
<symbol id="cm-lv_balance" viewBox="${VB.lv_balance}">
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
<symbol id="cm-lv_trade" viewBox="${VB.lv_trade}">
  <path d="M8.2 22V54M55.8 22V54" stroke="${OUT}" stroke-width="5.4" stroke-linecap="round"/><path d="M8.2 22V54M55.8 22V54" stroke="#b9814a" stroke-width="2.6" stroke-linecap="round"/>
  ${awning}
  <use href="#gl-b-cracked" x="11" y="27.5" width="15.5" height="18.4"/><use href="#gl-b-battery" x="38" y="27.5" width="15.5" height="18.4"/>
  <circle cx="32" cy="39" r="5.3" fill="url(#cm-g-gold)" stroke="${OUT}" stroke-width="1.6"/><path d="M33.8 36.6a3.3 3.3 0 1 0 0 4.9M29.2 38.2H33.6M29.2 40H33" stroke="#7a5410" fill="none" stroke-width="1.1" stroke-linecap="round"/>
  <rect x="3.5" y="44.5" width="57" height="11" rx="2.4" fill="#b9814a" stroke="${OUT}" stroke-width="2.2"/><path d="M3.8 50H60.2" stroke="${OUT}" stroke-opacity=".35" stroke-width="1.2"/>
</symbol>
<symbol id="cm-lv_auction" viewBox="${VB.lv_auction}">
  <g stroke="${OUT}" stroke-width="2" stroke-linejoin="round">
    <g transform="rotate(-16 22 26)"><rect x="5" y="9" width="34" height="23" rx="2.5" fill="#7fc4ff"/><path d="M5.600 11L22 24L38.400 11" fill="none"/></g>
    <g transform="rotate(15 44 26)"><rect x="26" y="8" width="34" height="23" rx="2.5" fill="#ffc46a"/><path d="M26.600 10L43 23L59.400 10" fill="none"/></g>
    <rect x="8" y="25" width="48" height="32" rx="3" fill="#fff6dc"/><path d="M9 27L32 45L55 27M9.500 55.500L26 41M54.500 55.500L38 41" fill="none"/>
    <circle cx="32" cy="43.500" r="8" fill="#e0344a"/>
  </g>
  <path d="M33.200 38L28 44.600H31.600L30.600 49.400L36 42.400H32.600Z" fill="#ffd23a"/>
</symbol>
<symbol id="cm-lv_race" viewBox="${VB.lv_race}">
  <path d="M0 48Q16 41 32 46T64 45V61H0Z" fill="#6fb84a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/>
  <path d="M4 53L10.500 15L17 53M6.500 39H14.500M0.500 23H20.500M2.500 30H18.500" fill="none" stroke="${OUT}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M43 56V37L53 28L63 37V56Z" fill="#d8644a" stroke="${OUT}" stroke-width="2" stroke-linejoin="round"/><path d="M48 41h4v5h-4zM55 41h4v5h-4z" fill="#ffd36a" stroke="${OUT}" stroke-width="1.200"/>
  <path d="M19 24Q34 58 44 40" fill="none" stroke="${OUT}" stroke-width="6.400" stroke-linecap="round"/><path d="M19 24Q34 58 44 40" fill="none" stroke="#ff5a3a" stroke-width="3.400" stroke-linecap="round"/>
  <path d="M29 1.800H37V6H29Z" fill="url(#cm-g-brass)" stroke="${OUT}" stroke-width="1.800" stroke-linejoin="round"/><path d="M43.500 9L46.500 6" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>
  <circle cx="33" cy="19" r="13.500" fill="#f6ebc9" stroke="${OUT}" stroke-width="2.600"/><path d="M33 19V8.600A10.400 10.400 0 0 1 42.600 23Z" fill="#ff9a8a"/>
  <path d="M33 8.500V10.500M43.500 19H41.500M33 29.500V27.500M22.500 19H24.500" stroke="${OUT}" stroke-width="1.600" stroke-linecap="round"/><path d="M33 19L40.200 22.400" stroke="#d8322a" stroke-width="2.600" stroke-linecap="round"/><circle cx="33" cy="19" r="2.200" fill="${OUT}"/>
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
  /** Under every bill: what are these euros for? `first` = a sentence in front of it. */
  const moneyNote = (first = '') => `<p class="cm-moneynote">${first}These euros decide your <b>points</b>. Your bank 🏦 changes when the level is over.</p>`;
  const waiting = (text) => `<p class="cm-sign cm-wait" role="status"><span class="cm-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(text)}</span></p>`;
  const players = (pub) => (pub.players || []).filter((p) => !p.pending);

  // ───────────────────────────── 1. JOIN ─────────────────────────────
  function join(ctx) {
    const { S } = ctx;
    const saved = ctx.store.get('gl.name') || GL.params.get('name') || '';
    const code = String(S.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const err = S.error
      ? `<div class="cm-alert${S.errorTitle ? ' is-kind' : ''}" role="alert">${svgUse(S.errorTitle ? 'star' : 'warn', 'cm-alert-ic')}<div><b>${esc(S.errorTitle || 'That did not work')}</b><span>${esc(S.error)}</span></div></div>`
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
          <div class="cm-code${S.error && !S.errorTitle ? ' is-bad' : ''}">
            <span class="cm-code-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <input id="code" class="code cm-code-in" maxlength="4" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next" value="${esc(code)}" placeholder="ABCD" aria-describedby="cm-code-hint">
          </div>
          <p id="cm-code-hint" class="cm-hint">The 4 letters are on the big screen.</p>
          <label class="cm-lab" for="name"><span class="gl-plaque cm-plq">Your name</span></label>
          <input id="name" class="cm-name-in" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" value="${esc(saved)}" placeholder="e.g. Sanne">
          <button class="cm-btn cm-btn-go" data-act="join"><span>${S.asked ? 'One moment…' : 'Join game →'}</span></button>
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
    if (me.pending) return pub.todo ? 'You are at the table. You will join at the start of the next level.' : 'You are at the table. This game is almost over.';
    if (pub.phase === 'BRIEF') return `Level ${GL.levelNo(pub.level)}: ${pub.levelName}. Briefing.`;
    if (pub.phase === 'RESULTS') {
      const r = pub.results && pub.results[me.id];
      return `Level ${GL.levelNo(pub.level)} is over. ${r ? `${r.stars} of 3 stars, ${r.points} points.` : 'Waiting for results.'}`;
    }
    if (pub.phase === 'FINAL') return 'The game is over. Final standings are on screen.';
    return `Level ${GL.levelNo(pub.level)}. ${ph}.`;
  }

  function header(ctx) {
    const { pub, me } = ctx;
    const k = me.role;
    const no = pub.level ? GL.levelNo(pub.level) : 0;
    const running = no > 0 && pub.phase !== 'LOBBY' && pub.phase !== 'FINAL';
    // The only money up here is your bank: that is what the game is about. The euros of a level become points, and they are on the page itself.
    const bank = Math.round(me.bank == null ? GL.MONEY.start : me.bank);
    const secs = GL.secsLeft(pub);
    const muted = !!(GL.sfx && GL.sfx.muted);
    const phaseName = GL.PHASE_SHORT[pub.phase] || GL.PHASE[pub.phase] || pub.phase || '';
    let tab = '';
    if (pub.phase === 'FINAL') tab = `<b class="cm-lv cm-lv-ic">${svgUse('trophy')}</b>`;
    else if (running) tab = `<b class="cm-lv" aria-hidden="true">L${no}</b>`;
    const tmr = secs != null ? `<b id="tmr" class="cm-tmr${pub.paused ? ' is-paused' : ''}${secs <= 5 && !pub.paused ? ' low' : ''}" role="timer" aria-label="Time left">${GL.clock(secs)}</b>` : '';
    return `<div class="ph-top cm-head" data-key="head">
      <span class="cm-av" role="img" aria-label="${esc(me.name)}, ${esc(roleOf(k).name)}" style="--rc:${rcol(k)}"><span class="cm-av-disc">${meepleOf(k, 'm', { shadow: false })}</span>${svgUse(ROLE_TOY[k] || 'house', 'cm-av-toy')}<i class="cm-dot" aria-hidden="true"></i></span>
      <div class="cm-name"><b class="who" title="${esc(me.name)}">${esc(me.name)}</b><span class="cm-role-w">${esc(ROLE_SHORT[k] || '')}</span></div>
      <div class="wallet cm-wallet" role="group" aria-label="Your bank: ${esc(GL.eur(bank))}"><span class="cm-net" data-v="${bank}">${art('coin', GL.eur(bank), { kind: bank < 0 ? 'minus' : 'plain', size: 'm' })}</span></div>
      <div class="cm-row2"><span class="cm-pill" aria-label="${esc(running ? `Level ${no}, ${phaseName}` : phaseName)}">${tab}<span class="cm-ph">${esc(phaseName)}</span></span>${tmr}</div>
      <button type="button" class="cm-help" data-act="tut:open" aria-label="Open the guide of your role">?</button>
      <button class="cm-snd${muted ? ' is-muted' : ''}" data-act="common:sound" aria-label="${muted ? 'Sound is off. Tap to turn it on' : 'Sound is on. Tap to mute'}">${svgUse(muted ? 'sndoff' : 'sndon')}</button>
      <div class="gl-sr" role="status" aria-live="polite">${esc(summaryText(ctx))}</div>
    </div>`;
  }

  // ───────────────────────────── 3. COACH (Spark) ─────────────────────────────
  /** It stays until you close it. When it goes away by itself, everything jumps up, and the next tap lands on another button. */
  function coach(ctx) {
    const { S, pub, me } = ctx;
    if (S.coachOff === `${pub.phase}:${pub.level}:${pub.dayNo}`) return '';
    const tips = ((GL.COACH[pub.level] || {})[me.role] || {})[pub.phase];
    const txt = Array.isArray(tips) ? tips[pub.dayNo || 0] : tips; // The Sunny Bargain has another tip for every day
    if (!txt) return '';
    return `<aside class="coach cm-coach" role="note" data-key="coach" aria-label="Tip from Spark">
      ${svgUse('spark', 'cm-spark')}
      <div class="cm-coach-txt"><span>${pub.dayNo ? '<b class="pt-new">NEW</b> ' : ''}${esc(txt)}</span></div>
      <button class="cm-coach-x" data-act="coachoff" aria-label="Hide tip">${svgUse('x')}</button>
    </aside>`;
  }

  // ───────────────────────────── 4. PAUSED banner (the shell injects it above the screen) ─────────────────────────────
  function paused() {
    return `<div class="cm-paused" role="status" data-key="paused"><span class="cm-paused-ic">${svgUse('pause')}</span><div><b>Game paused</b><span>The host will press play in a moment.</span></div></div>`;
  }

  // ───────────────────────────── 5. LOBBY ─────────────────────────────
  const ROLE_CARD = {
    HOUSEHOLD: { pitch: 'You choose when you use power, and your battery can help the whole country.', duty: 'your own bill' },
    PRODUCER: { pitch: 'You sell sun, wind and gas. What you promise, you have to deliver.', duty: 'your promise' },
    GUARDIAN: { pitch: 'You keep the grid in balance. You have no power plant, so you need others.', duty: 'the balance and the cables' },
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
        const c = ROLE_CARD[k];
        const sel = me.role === k;
        return `<button class="cm-role${sel ? ' is-sel' : ''}" role="radio" aria-checked="${sel}" data-act="role" data-role="${k}" data-key="role-${k}" style="--rc:${r.color}">
          <span class="cm-role-art"><span class="cm-art-bg"></span>${toyArt(k)}<span class="cm-role-pawn">${meepleOf(k, 'm')}</span></span>
          <span class="cm-role-body"><span class="cm-role-top"><b class="cm-role-name">${esc(r.name)}</b><span class="cm-here">${per[k] || 0} here</span></span>
            <span class="cm-role-pitch">${esc(c.pitch)}</span>
            <span class="cm-role-duty">Responsible for <b>${esc(c.duty)}</b></span></span>
          <span class="cm-role-tag">${sel ? `${svgUse('check')} Your role` : 'Tap to pick'}</span>
        </button>`;
      })
      .join('');
    return screen(
      'cm-lobby',
      'lobby',
      'cm-bg-wood',
      `<div class="cm-welcome">${svgUse('spark', 'cm-welcome-spark')}<div class="cm-welcome-t"><span class="gl-plaque cm-plq cm-plq-l">Welcome, ${esc(me.name)}!</span><p class="cm-sign">Everybody starts with ${GL.eur(GL.MONEY.start)}. After ${GL.fill('{levels}', pub)} the richest player wins. Pick your role!</p></div></div>
      <div class="cm-roles" role="radiogroup" aria-label="Choose your role">${cards}</div>
      <div class="tut-cta-row"><button type="button" class="tut-open-btn" data-act="tut:open"><span class="tut-open-btn-ic" aria-hidden="true">?</span><span>How to play as ${esc(roleOf(me.role).name)}</span></button></div>
      <div class="cm-table-foot">${roster(pub)}<p class="cm-sign cm-wait" role="status"><span class="cm-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${n} ${n === 1 ? 'player' : 'players'} connected · waiting for the host</span></p></div>`
    );
  }

  // ───────────────────────────── 6. BRIEF (the level card, your mission, who does what, and when this happens) ─────────────────────────────
  /** The levels of today. The host can leave some out, and then their number is missing here too. */
  function track(pub) {
    const level = GL.levelNo(pub.level);
    return `<ol class="cm-track" aria-label="The levels of today">${GL.ORDER.filter((l) => l === pub.level || pub.levels.includes(l)).map(GL.levelNo)
      .map((i) => `<li class="${i < level ? 'is-done' : i === level ? 'is-now' : ''}"${i === level ? ' aria-current="step"' : ''}><b>${i < level ? svgUse('check') : i}</b><span class="gl-sr">${i < level ? 'done' : i === level ? 'now' : 'later'}</span></li>`)
      .join('')}</ol>`;
  }

  function brief(ctx) {
    const { pub, me } = ctx;
    const k = me.role;
    const L = GL.LEVELS[pub.level];
    const M = L[k];
    const before = GL.before(pub);
    const mission = `<div class="cm-mission-top">${meepleOf(k, 'l')}<div><div class="cm-mission-you">You are the</div><b class="cm-mission-name">${esc(roleOf(k).name)}</b></div>${toyArt(k, 'is-sm')}</div>
      <p class="cm-goal"><span>Goal</span>${esc(M.goal)}</p>
      <ol class="cm-steps">${M.steps.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
      <p class="cm-goal cm-rival"><span>Against you</span>${esc(GL.RIVALS[pub.level][k])}</p>
      <p class="cm-pts">${svgUse('star', 'cm-ni')}<span>${esc(M.points)} Every point is worth ${GL.eur(GL.MONEY.perPoint)}.</span></p>`;
    return screen(
      'cm-brief',
      `brief:${pub.level}:${k}`,
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-level">
        ${ribbon(`Level ${GL.levelNo(pub.level)}`, 'red')}
        <h2 class="cm-level-name">${esc(L.name)}</h2>
        <p class="cm-level-intro">${esc(L.intro)}</p>
        <div class="cm-toy" data-lv="${esc(pub.level)}"><span class="cm-toy-ic">${svgUse(`lv_${pub.level}`, '', '')}</span><div class="cm-toy-body"><span class="cm-toy-tag">New</span><b class="cm-toy-name">${esc(L.toy)}</b><span class="cm-toy-d">${esc(L.toyText)}</span></div></div>
        ${before ? `<p class="cm-before"><b>Before this</b><span>${esc(before)}</span></p>` : ''}
        ${track(pub)}
      </article>
      ${art('panel', mission, { cls: 'cm-mission', title: 'Your mission' })}
      ${art('panel', GL.parts.who(pub.level), { cls: 'cm-extra', title: 'Who does what?' })}
      ${art('panel', GL.parts.when(pub.level), { cls: 'cm-extra', title: 'When in real life?' })}
      ${waiting('Waiting for the host to start the level…')}`
    );
  }

  // ───────────────────────────── 7. PENDING (late joiner) ─────────────────────────────
  function pending(ctx) {
    const { pub, me } = ctx;
    const k = me.role;
    return screen(
      'cm-pending',
      'pending',
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-pend">
        ${ribbon('You are in!', 'teal')}
        <div class="cm-pend-scene" aria-hidden="true"><span class="cm-pend-stool"></span><span class="cm-pend-pawn">${meepleOf(k, 'l')}</span><span class="cm-pend-glass">${svgUse('glass')}</span></div>
        <h2 class="cm-pend-t">Pull up a chair</h2>
        <p class="cm-pend-p">${pub.todo ? `The game is already running. You will join as the <b>${esc(roleOf(k).name)}</b> at the start of the next level.` : `You came in at the end of the game. Does the class play on after this? Then you join as the <b>${esc(roleOf(k).name)}</b>.`}</p>
        <p class="cm-pend-p">A level that you missed brings you <b>${GL.eur(GL.MONEY.missed * GL.MONEY.perPoint)}</b>. Now you have <b>${GL.eur(me.bank)}</b>.</p>
        <p class="cm-pend-p cm-pend-s">Watch the big screen meanwhile.</p>
      </article>`
    );
  }

  // ───────────────────────────── 8. RESULTS ─────────────────────────────
  const eurCoin = (n) => art('coin', `${n > 0 ? '+' : n < 0 ? '−' : ''}€${Math.abs(n).toLocaleString('en-US')}`, { kind: coinKind(n), size: 's' });
  const resultRow = (r, i) => `<li class="cm-note${r.tone ? ' is-' + r.tone : ''}" data-key="n${i}"><span class="cm-note-ic" aria-hidden="true">${esc(r.icon)}</span><span class="cm-note-t">${esc(r.text)}${r.note ? `<small>${GL.withEuros(r.note)}</small>` : ''}</span><span class="cm-note-v">${r.eur != null ? eurCoin(r.eur) : r.value ? `<b class="cm-nv">${esc(r.value)}</b>` : ''}</span></li>`;

  /** Other role for the next level? The seat of this level is not touched. Not shown after the last level. */
  function nextRole(ctx) {
    const { pub, me } = ctx;
    if (!pub.todo && !pub.replayLevel) return '';
    const pick = me.nextRole || me.role;
    return `<article class="cm-card gl-panel cm-next"><b class="cm-next-t">${pub.replayLevel ? 'Your role when you play again' : `Your role in Level ${GL.levelNo(pub.todo)}`}</b>
      <div class="cm-next-r" role="radiogroup" aria-label="Your next role">${Object.keys(ROLE).map((k) => `<button type="button" role="radio" aria-checked="${pick === k}" class="cm-next-b${pick === k ? ' is-sel' : ''}" data-act="role" data-role="${k}" style="--rc:${rcol(k)}">${meepleOf(k, 's')}<span>${esc(ROLE_SHORT[k])}</span></button>`).join('')}</div></article>`;
  }

  function results(ctx) {
    const { pub, me } = ctx;
    const r = pub.results && pub.results[me.id];
    if (!r) return screen('cm-results', 'res-wait', 'cm-bg-wood', `<article class="cm-card gl-panel cm-pend">${ribbon('Level over', 'teal')}<div class="cm-pend-scene" aria-hidden="true"><span class="cm-pend-stool"></span><span class="cm-pend-pawn">${meepleOf(me.role, 'l')}</span><span class="cm-pend-glass">${svgUse('glass')}</span></div><p class="cm-pend-p">Counting the bricks…</p></article>`);
    const stars = clamp(Math.round(r.stars || 0), 0, 3);
    const medals = [0, 1, 2]
      .map((i) => `<span class="cm-medal ${i < stars ? 'is-on' : 'is-off'}" style="--i:${i}" data-medal="${i}">${svgUse(i < stars ? 'medalon' : 'medaloff')}</span>`)
      .join('');
    return screen(
      'cm-results',
      'res:' + pub.level,
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-res" data-stars="${stars}">
        ${ribbon(`Level ${GL.levelNo(pub.level)} · your result`, 'teal')}
        <div class="cm-medals" role="img" aria-label="${stars} of 3 stars">${medals}</div>
        <p class="cm-star-line"><b class="cm-pts-up" data-countup="${r.points}">${r.points}</b> points · ${esc(r.score)}</p>
        <h2 class="cm-res-h">${esc(r.headline)}</h2>
        <ul class="cm-notes">${r.rows.map(resultRow).join('')}</ul>
        <p class="cm-tip">${svgUse('spark', 'cm-tip-ic')}<span>${esc(r.tip)}</span></p>
        <p class="cm-how">${esc(r.how).replace(/ = /g, '\u00a0=\u00a0')}.</p>
      </article>
      ${GL.views.cards.money(ctx)}
      ${nextRole(ctx)}
      ${waiting(!pub.todo ? 'Waiting for the host to show the podium…' : 'Look at the big screen: how does this work in real life?')}`
    );
  }

  // ───────────────────────────── 9. FINAL (podium) ─────────────────────────────
  function standing(pub, me) {
    const all = players(pub).slice().sort((a, b) => b.bank - a.bank || b.stars - a.stars);
    const mine = all.find((p) => p.id === me.id) || { id: me.id, stars: me.stars || 0, bank: me.bank || 0, role: me.role, name: me.name };
    return { all, mine, rank: GL.rankOf(all, me.id) || all.length, unmasked: GL.placeWithout(all, me.id) };
  }
  const PLACE = ['first', 'second', 'third'];

  /** What you did in every level: role, secret card, stars and money. */
  function journey(me) {
    const done = GL.ORDER.filter((l) => me.scores && me.scores[l]);
    if (!done.length) return '';
    return `<article class="cm-card gl-panel cm-board"><h2 class="cm-board-h">Your game</h2><ul class="cm-rows">${done.map((l) => {
      const x = me.scores[l];
      return `<li class="cm-row"><b class="cm-rk">${GL.levelNo(l)}</b>${art('meeple', rcol(x.role), { size: 's', label: roleOf(x.role).name })}<span class="cm-row-nm is-wrap">${esc(GL.LEVELS[l].name)} ${x.missed ? '<small>you were not here yet</small>' : x.card && x.card.id ? `<span title="${esc(GL.CARDS[x.card.id].name)}">${GL.CARDS[x.card.id].icon}</span>` : ''}</span><span class="cm-row-st">${svgUse('star', 'cm-ni')}<b>${x.stars}</b></span><b class="cm-row-pt ${x.bank.eur < 0 ? 't-bad' : ''}">${signed(x.bank.eur)}</b></li>`;
    }).join('')}</ul></article>`;
  }

  function podiumStep(p, i, meId, rank) {
    const place = PLACE[i];
    if (!p) return `<div class="cm-pod-col is-${place} is-empty"><div class="cm-pod-top"></div><div class="cm-pod-step"><b class="cm-pod-n">${i + 1}</b><span class="cm-pod-nm">—</span></div></div>`;
    const you = p.id === meId;
    return `<div class="cm-pod-col is-${place}${you ? ' is-me' : ''}" data-key="pod-${esc(p.id)}">
      <div class="cm-pod-top">${i === 0 ? svgUse('crown', 'cm-pod-crown') : ''}${art('meeple', rcol(p.role), { size: 'l', shadow: true })}${you ? '<span class="cm-you">You</span>' : ''}</div>
      <div class="cm-pod-step"><b class="cm-pod-n">${rank}</b><span class="cm-pod-nm" title="${esc(p.name)}">${esc(p.name)}</span><span class="cm-pod-pt"><b>${GL.eur(p.bank)}</b></span><span class="cm-pod-st">${svgUse('star', 'cm-ni')}<b>${Number(p.stars) || 0}</b></span></div>
    </div>`;
  }

  function final(ctx) {
    const { pub, me } = ctx;
    const { all, mine, rank, unmasked } = standing(pub, me);
    const top = [all[1], all[0], all[2]]; // 2nd | 1st | 3rd
    const idx = [1, 0, 2];
    const board = all
      .slice(0, 6)
      .map((p) => { const place = GL.rankOf(all, p.id); return `<li class="cm-row${p.id === me.id ? ' is-me' : ''}" data-key="b-${esc(p.id)}"${p.id === me.id ? ' aria-current="true"' : ''}><b class="cm-rk r${place}">${place}</b>${art('meeple', rcol(p.role), { size: 's' })}<span class="cm-row-nm" title="${esc(p.name)}">${esc(p.name)}${p.id === me.id ? ' <i class="cm-you">You</i>' : ''}</span><span class="cm-row-st">${svgUse('star', 'cm-ni')}<b>${Number(p.stars) || 0}</b></span><b class="cm-row-pt">${GL.eur(p.bank)}</b></li>`; })
      .join('');
    const onPodium = rank <= 3;
    return screen(
      'cm-final',
      'final',
      'cm-bg-wood',
      `<article class="cm-card gl-panel cm-fin">
        ${ribbon('Game over', 'red')}
        <div class="cm-pod" role="group" aria-label="First three players, with shared ranks for ties">${top.map((p, j) => podiumStep(p, idx[j], me.id, p ? GL.rankOf(all, p.id) : idx[j] + 1)).join('')}</div>
      </article>
      <article class="cm-card gl-panel cm-me ${onPodium ? 'is-podium' : ''}">
        <div class="cm-me-rank"><span class="cm-me-n">${rank}</span><small>${esc(ordinal(rank).replace(/^\d+/, ''))}</small></div>
        <div class="cm-me-body"><b>${onPodium ? 'On the podium!' : 'Great game!'}</b><span>You finished ${ordinal(rank)} of ${Math.max(1, all.length)} ${all.length === 1 ? 'player' : 'players'}.${unmasked && unmasked !== rank ? ` Without the secret cards: ${ordinal(unmasked)}.` : ''}</span>
          <span class="cm-me-st"><b>${GL.eur(mine.bank)}</b> and ${svgUse('star', 'cm-ni')}<b>${Number(mine.stars) || 0}</b> of ${3 * GL.played(pub).length} stars</span></div>
        ${meepleOf(me.role, 'l')}
      </article>
      <article class="cm-card gl-panel cm-board"><h2 class="cm-board-h">Top ${Math.min(6, all.length)}</h2><ol class="cm-rows">${board}</ol></article>
      ${journey(me)}`
    );
  }

  // ───────────────────────────── actions ─────────────────────────────
  Object.assign(GL.actions, {
    'common:sound'() {
      try {
        GL.sfx.toggle();
      } catch (e) { /* no audio: the icon still flips below */ }
    },
    // a tap on the role that is already chosen sends nothing
    role(d, ctx) {
      if (!d.role || (ctx.me && (ctx.me.nextRole || ctx.me.role) === d.role)) return false;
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
  function countTo(el, from, to, ms, show = sgn) {
    try {
      const b = el.querySelector('.gl-coin > b') || el;
      const prev = rafs.get(b);
      if (prev) cancelAnimationFrame(prev);
      const t0 = performance.now();
      const step = (t) => {
        const p = clamp((t - t0) / ms, 0, 1);
        const e = 1 - Math.pow(1 - p, 3);
        const v = Math.round(from + (to - from) * e);
        if (b.isConnected) b.textContent = show(v);
        if (p < 1 && b.isConnected) rafs.set(b, requestAnimationFrame(step));
        else if (b.isConnected) b.textContent = show(to);
      };
      b.textContent = show(from);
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
        countTo(net, ui.walletNet, v, 650, GL.eur);
        try {
          net.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' });
        } catch (e) { /* no WAAPI */ }
      }
      ui.walletNet = v;
    } else ui.walletNet = null;

    // results: count the points up once, ding + sparks once per level
    const cu = root.querySelector('.cm-pts-up');
    if (cu && !counted.has(cu)) {
      counted.add(cu);
      if (!reduced()) countTo(cu, 0, Number(cu.getAttribute('data-countup')) || 0, 900, String);
    }
    const res = root.querySelector('.cm-res');
    if (res && ctx.pub && ctx.pub.phase === 'RESULTS') {
      const key = `res:${ctx.pub.level}:${ctx.pub.phaseStarted}`;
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

  // helpers for the other views
  /** Draw this phone again at time `at` (server clock): for buttons that open by themselves. Too early? Then the new drawing asks for it again. */
  let laterAt = 0;
  const later = (ctx, at) => {
    if (at === laterAt) return;
    laterAt = at;
    setTimeout(() => {
      if (laterAt === at) laterAt = 0;
      ctx.rerender();
    }, Math.max(0, at - GL.now()) + 30);
  };

  GL.kit = { screen, ribbon, svgUse, waiting, moneyNote, later, coin, eurCoin, toyArt, meepleOf, ordinal, track };
  GL.views.common = Object.assign(GL.views.common || {}, { join, lobby, brief, pending, results, final, header, coach, paused });
})();
