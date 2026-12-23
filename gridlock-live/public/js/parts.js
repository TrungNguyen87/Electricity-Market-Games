// Pieces that the phones AND the host screen draw: the 50 Hz dial, the tray with missing bricks, the help ladder, the East-West cable, the
// four parts of the day, timer bars, "who does what" and "when does this happen". Styles: css/parts.css (all .pt-*). Every function
// returns an HTML string.
//
//   GL.parts.hzDial(day, size)            Broken Promise: brass frequency dial (day = pub.day)
//   GL.parts.tray(day, size, max)         Broken Promise: one place per brick that is missing (or too many); solved bricks are filled in
//   GL.parts.ladder(day, { mine, alone, cls })   Broken Promise: the four prices, how many homes have each price tag and how many of them joined
//   GL.parts.cable(day, { cls })          Full Cable: the cable between East and West with what is on it
//   GL.parts.days(fn, cls)                four sky tiles; fn(s) -> { cls, top, bottom, badge, act, disabled, aria }
//   GL.parts.steps(labels, index, cls)    the steps of a round, with the current one lit
//   GL.parts.bar(from, to, label, mark)   a bar that runs empty; to = null means "no clock, the host decides"; mark = a moment to point out
//   GL.parts.who(level, cls)              responsible / can help / pays
//   GL.parts.when(level, cls)             the four problems in the order of a real day, with this one lit
//   GL.parts.weather(pub, extra)          day and weather of The Sunny Bargain
(function () {
  const GL = window.GL;
  const { esc, SLOTS } = GL;
  const A = GL.art;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const bricks = (n) => `${n} ${n === 1 ? 'brick' : 'bricks'}`;

  // ───────────── sprite: the East-West landscape, a flag, a crown, a lock and an envelope ─────────────
  const win = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#pt-win)"/>`;
  const SPRITE = `<svg id="pt-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <linearGradient id="pt-sky-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb0f8"/><stop offset=".62" stop-color="#bfe6ff"/><stop offset="1" stop-color="#ffeaa0"/></linearGradient>
    <linearGradient id="pt-sky-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a4c8c"/><stop offset=".6" stop-color="#7fa8d8"/><stop offset="1" stop-color="#e8a878"/></linearGradient>
    <linearGradient id="pt-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f88c8"/><stop offset="1" stop-color="#1c4f86"/></linearGradient>
    <linearGradient id="pt-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".4" stop-color="#d9b45a"/><stop offset=".75" stop-color="#9a7424"/><stop offset="1" stop-color="#5e4410"/></linearGradient>
    <pattern id="pt-win" width="6" height="7" patternUnits="userSpaceOnUse"><rect x="1.4" y="1.6" width="2.6" height="3" fill="#ffd36a" opacity=".92"/></pattern>
    <g id="pt-turb"><path d="M0 0V30" stroke="#f4f7fb" stroke-width="2.2" stroke-linecap="round"/><g fill="#fff" stroke="#9fb0c8" stroke-width=".5"><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(120)"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(240)"/></g><circle r="2.6" fill="#e8eef7" stroke="#8a9ab0" stroke-width=".6"/></g>
    <g id="pt-pv"><path d="M0 8L5-1L19-1L14 8Z" fill="#2a66c8" stroke="#cfe6ff" stroke-width=".8"/><path d="M7.5 3.5H12M10-1V8" stroke="#8fbaf0" stroke-width=".5" fill="none"/></g>
  </defs>
  <symbol id="pt-scene" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid slice">
    <rect width="160" height="110" style="fill: var(--sky-w, url(#pt-sky-w))"/>
    <path d="M0 62H64V110H0Z" fill="url(#pt-sea)"/><path d="M4 74q6-4 12 0t12 0M22 90q6-4 12 0t12 0" stroke="#bfe0ff" stroke-width="1.6" fill="none" opacity=".7"/>
    <use href="#pt-turb" transform="translate(16 38) scale(.9)"/><use href="#pt-turb" transform="translate(40 44) scale(.75)"/><use href="#pt-turb" transform="translate(58 36) scale(.6)"/>
    <g fill="#24386a"><rect x="66" y="62" width="17" height="48"/><rect x="85" y="42" width="15" height="68"/><rect x="102" y="70" width="17" height="40"/><rect x="121" y="30" width="16" height="80"/><rect x="139" y="58" width="21" height="52"/></g>
    ${win(66, 62, 17, 48)}${win(85, 42, 15, 68)}${win(102, 70, 17, 40)}${win(121, 30, 16, 80)}${win(139, 58, 21, 52)}
    <rect x="160" width="160" height="110" style="fill: var(--sky-e, url(#pt-sky-e))"/>
    <g fill="#fff8d8" style="display: var(--moon, none)"><path d="M292 13a12 12 0 1 0 8 20a10 10 0 0 1-8-20Z"/><circle cx="176" cy="14" r="1.3"/><circle cx="204" cy="30" r="1.1"/><circle cx="238" cy="12" r="1.4"/><circle cx="262" cy="34" r="1.1"/><circle cx="92" cy="14" r="1.3"/><circle cx="150" cy="22" r="1.2"/><circle cx="28" cy="10" r="1.2"/></g>
    <g style="display: var(--sun)"><circle cx="286" cy="24" r="11" fill="#ffe45a"/><path d="M286 5V9M286 39V43M267 24H271M301 24H305M272.5 10.500L275 13M297 35L299.5 37.500M299.5 10.500L297 13M275 35L272.5 37.5" stroke="#ffd43a" stroke-width="2.2" stroke-linecap="round"/></g>
    <path d="M160 72C186 58 218 68 248 60S298 58 320 62V110H160Z" fill="#8bd45e"/><path d="M160 88C186 78 216 86 244 80S300 76 320 82V110H160Z" fill="#5db443"/>
    <use href="#pt-pv" transform="translate(176 92)"/><use href="#pt-pv" transform="translate(200 90)"/><use href="#pt-pv" transform="translate(224 94)"/><use href="#pt-pv" transform="translate(248 91)"/><use href="#pt-pv" transform="translate(272 95)"/>
    <path d="M196 74V60l12-9 12 9V74Z" fill="#d8644a" stroke="#5a2414" stroke-width="1.4"/><path d="M260 70V52H282V70M266 52V42H270V52" fill="#8a93a6" stroke="#3a4250" stroke-width="1.4"/>
    <path d="M160 0V110" stroke="#fff" stroke-width="2" stroke-dasharray="5 5" opacity=".85"/>
  </symbol>
  <symbol id="pt-flag" viewBox="0 0 30 46"><path d="M5 4V44" stroke="#8a6a22" stroke-width="3.2" stroke-linecap="round"/><path d="M6.5 5L27 11.500L6.5 19Z" fill="#e0344a" stroke="#7a0c1c" stroke-width="1.2" stroke-linejoin="round"/><circle cx="5" cy="4" r="2.6" fill="url(#pt-brass)"/></symbol>
  <symbol id="pt-env" viewBox="0 0 48 34"><rect x="1.5" y="1.5" width="45" height="31" rx="4" fill="#f6e8c8" stroke="#7a5a1c" stroke-width="2"/><path d="M2 4L24 20L46 4" fill="none" stroke="#7a5a1c" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="20" r="6" fill="#d23a3a" stroke="#7a1010" stroke-width="1.4"/></symbol>
  <symbol id="pt-envopen" viewBox="0 0 48 34"><path d="M1.5 12L24 1.500L46.5 12V32.500H1.500Z" fill="#e0cc9c" stroke="#7a5a1c" stroke-width="2" stroke-linejoin="round"/><rect x="7" y="7" width="34" height="19" rx="2" fill="#fffdf4" stroke="#b9a26a" stroke-width="1.2"/><path d="M1.5 14L24 27L46.5 14V32.500H1.500Z" fill="#f6e8c8" stroke="#7a5a1c" stroke-width="2" stroke-linejoin="round"/></symbol>
  </svg>`;
  const inject = () => {
    if (!document.getElementById('pt-sprite') && document.body) document.body.insertAdjacentHTML('afterbegin', SPRITE);
  };
  inject();
  if (!document.body) document.addEventListener('DOMContentLoaded', inject);

  const sym = (id, viewBox, cls = '') => `<svg class="${cls}" viewBox="${viewBox}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const skyArt = (s) => `<svg class="pt-sky-art" viewBox="194 0 66 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#gl-sky-${s}" width="300" height="60"/></svg>`;

  // ───────────── the four parts of the day ─────────────
  function days(fn, cls = '') {
    return `<div class="pt-days ${cls}" role="group" aria-label="Parts of the day">${[0, 1, 2, 3].map((s) => {
      const d = fn(s) || {};
      const tag = d.act ? 'button' : 'div';
      return `<${tag}${d.act ? ` type="button" data-act="${d.act}" data-slot="${s}"${d.disabled ? ' disabled' : ''}` : ''} class="pt-day sk-${s} ${d.cls || ''}" data-key="d${s}"${d.aria ? ` aria-label="${esc(d.aria)}"` : ''}>${skyArt(s)}<b class="pt-day-n">${SLOTS[s]}</b>${d.top ? `<span class="pt-day-t">${d.top}</span>` : ''}${d.bottom ? `<span class="pt-day-b">${d.bottom}</span>` : ''}${d.badge ? `<i class="pt-day-x">${d.badge}</i>` : ''}</${tag}>`;
    }).join('')}</div>`;
  }

  const steps = (labels, at, cls = '') => `<ol class="pt-steps ${cls}">${labels.map((x, i) => `<li class="${i < at ? 'is-done' : i === at ? 'is-now' : ''}"${i === at ? ' aria-current="step"' : ''}><i>${i < at ? '✓' : i + 1}</i>${esc(x)}</li>`).join('')}</ol>`;

  // ───────────── timer bars: updated by one interval, so the HTML does not change while a clock runs ─────────────
  function bar(from, to, label = '', mark = null) {
    if (!to) return `<div class="pt-bar is-free"><i></i><span>${esc(label || 'No clock: the host decides when to go on')}</span></div>`;
    return `<div class="pt-bar" data-from="${Math.round(from)}" data-to="${Math.round(to)}"><i></i>${mark ? `<u style="left:${(((to - mark) / (to - from)) * 100).toFixed(1)}%" aria-hidden="true"></u>` : ''}<span>${esc(label)}<b></b></span></div>`;
  }
  function tickBars() {
    const S = GL.player ? GL.player.S : GL.hostState;
    const pub = S && S.pub;
    const now = pub && pub.paused ? pub.pausedAt : GL.now();
    document.querySelectorAll('.pt-bar[data-to]').forEach((el) => {
      const to = Number(el.dataset.to);
      const total = Math.max(1, to - Number(el.dataset.from));
      const left = clamp(to - now, 0, total);
      el.style.setProperty('--left', `${((left / total) * 100).toFixed(1)}%`);
      el.classList.toggle('is-low', left < 6000);
      const b = el.querySelector('b');
      if (b) b.textContent = `${Math.ceil(left / 1000)} s`;
    });
    document.querySelectorAll('[data-count]').forEach((el) => {
      const left = Math.max(0, Number(el.dataset.count) - now);
      el.textContent = GL.clock(Math.ceil(left / 1000));
      el.classList.toggle('is-low', left < 10000);
    });
  }
  setInterval(tickBars, 200);
  GL.onRender(tickBars); // a new drawing has empty clocks: fill them in before anybody sees it
  GL.onHostRender(tickBars);

  // ───────────── The Broken Promise: the dial, the tray and the ladder ─────────────
  const hzText = (hz) => `${hz.toFixed(2)} Hz`;
  function hzDial(day, size) {
    const word = day.dark ? 'Lights out' : !day.gap ? 'In balance' : day.dir < 0 ? `${bricks(day.gap)} too few` : `${bricks(day.gap)} too many`;
    return A.dial({
      min: 49.5, max: 50.5, value: day.hz, face: 'parch', size, label: '', valueText: hzText(day.hz), sublabel: word, cls: 'pt-hz',
      zones: [{ from: 49.5, to: 49.7, cls: 'bad' }, { from: 49.7, to: 49.95, cls: 'warn' }, { from: 49.95, to: 50.05, cls: 'ok' }, { from: 50.05, to: 50.3, cls: 'warn' }, { from: 50.3, to: 50.5, cls: 'bad' }],
      ticks: [{ v: 49.5, label: '49.5' }, { v: 50, label: '50' }, { v: 50.5, label: '50.5' }],
    });
  }

  /** What was wrong at the start, one place per brick. First what the producers solved, then the helpers in the order in which they joined. */
  function tray(day, size = 's', max = 40) {
    if (!day.need) return '<p class="pt-tray-none">✓ Nothing is missing</p>';
    const short = day.dir < 0;
    const fill = [];
    for (let i = 0; i < Math.min(day.need, day.started || 0); i++) fill.push({ kind: 'gas', by: 'p', who: short ? 'Started by a producer' : 'Switched off by a producer' });
    for (const h of day.helps) fill.push({ kind: 'battery', by: 'h', who: h.name });
    for (let i = 0; i < day.emergency; i++) fill.push({ kind: 'import', by: 'e', who: short ? 'Emergency power' : 'Switched off by force' });
    const places = [];
    for (let i = 0; i < Math.min(day.need, max); i++) {
      const f = fill[i];
      places.push(f ? `<span class="pt-place is-full by-${f.by}" data-key="f${i}" title="${esc(f.who)}">${A.brick(short ? f.kind : 'ghost', { size, decorative: true })}<em aria-hidden="true">${f.by === 'p' ? '⚡' : f.by === 'h' ? '🏠' : '🚨'}</em></span>`
        : `<span class="pt-place is-open" data-key="o${i}">${A.brick(short ? 'cracked' : 'solar', { size, decorative: true, glow: !short })}</span>`);
    }
    const done = Math.min(day.need, fill.length);
    return `<div class="pt-tray ${short ? 'is-short' : 'is-long'}" role="img" aria-label="${done} of ${day.need} bricks solved">${places.join('')}${day.need > max ? `<span class="pt-more">+${day.need - max}</span>` : ''}</div>`;
  }

  /** The help ladder as a staircase. `mine` = the price tag of this home; `alone` = in step 1, mark where the price ends when nobody starts gas. */
  function ladder(day, o = {}) {
    if (!day.ladder.length) return '';
    const asking = day.stage !== 'own';
    return `<ol class="pt-ladder ${day.dir < 0 ? 'is-short' : 'is-long'} ${o.cls || ''}" aria-label="What helpers want for one brick">${day.ladder.map((x, i) => {
      const state = !asking ? (o.alone && day.alone === x.price ? 'is-alone' : '') : x.price === day.price ? 'is-now' : x.price < day.price ? 'is-past' : 'is-next';
      const pips = Array.from({ length: Math.min(x.homes, 8) }, (_, k) => `<i class="${k < x.joined ? 'on' : ''}"></i>`).join('');
      return `<li class="${state}${o.mine === x.price ? ' is-mine' : ''}" style="--n:${i}" data-key="l${i}"><b>€${x.price}</b><span class="pt-pips" aria-hidden="true">${pips}</span><small>${x.homes} ${x.homes === 1 ? 'home' : 'homes'}${asking && x.joined ? `<span class="gl-sr">, ${x.joined} joined</span>` : ''}</small>${o.mine === x.price ? '<em>your tag</em>' : ''}</li>`;
    }).join('')}</ol>`;
  }

  // ───────────── The Full Cable: the cable ─────────────
  function cable(day, o = {}) {
    const out = day.outcome;
    const bought = out ? out.bought : 0;
    const over = out ? out.actual - out.bought : day.need;
    const state = out ? (out.trip ? 'trip' : 'ok') : 'over';
    const dir = day.from === 'E' ? 'from-e' : 'from-w';
    const label = state === 'trip' ? '🌑 Too full: the cable switched off' : state === 'ok' ? '✓ The cable holds' : `▲ ${bricks(over)} too full`;
    const load = Array.from({ length: Math.min(10, 3 + (out ? Math.max(0, over) : day.need)) }, (_, i) => `<i class="${i < 3 ? 'fits' : 'over'}"></i>`).join('');
    const night = day.slot === 0 || day.slot === 3; // no sun in the Evening and the Night
    return `<div class="pt-cable is-${state} ${dir}${night ? ' is-night' : ''} ${o.cls || ''}" role="img" aria-label="${esc(`Cable from ${day.from === 'E' ? 'East to West' : 'West to East'}: ${label}`)}">
      ${sym('pt-scene', '0 0 320 110', 'pt-scene')}
      <span class="pt-side w${day.from === 'W' ? ' is-full' : ''}"><b>WEST</b><small>${day.from === 'W' ? 'too much power' : 'needs power'}</small></span>
      <span class="pt-side e${day.from === 'E' ? ' is-full' : ''}"><b>EAST</b><small>${day.from === 'E' ? 'too much power' : 'needs power'}</small></span>
      <span class="pt-tube"><span class="pt-load">${load}</span><em aria-hidden="true">${day.from === 'E' ? '◀ ◀ ◀' : '▶ ▶ ▶'}</em></span>
      <span class="pt-cable-l">${label}${bought && state === 'ok' ? ` with ${bought} ${bought === 1 ? 'pair' : 'pairs'}` : ''}</span>
    </div>`;
  }

  // ───────────── who does what ─────────────
  function who(level, cls = '') {
    const rows = GL.WHO[level] || [];
    return `<ul class="pt-who ${cls}" aria-label="Who does what">${rows.map((r) => `<li class="k-${r.k}"><i aria-hidden="true">${r.icon}</i><span><b>${esc(r.label)}</b><small>${esc(r.text)}</small></span></li>`).join('')}</ul>`;
  }

  /** The order of a real day. The levels are played in another order, so every level shows where it belongs. */
  function when(level, cls = '') {
    return `<ol class="pt-when ${cls}" aria-label="When does this happen in real life?">${GL.WHEN.map((x) => `<li class="${x.level === level ? 'is-now' : ''}"${x.level === level ? ' aria-current="step"' : ''}><i aria-hidden="true">${x.icon}</i><b>${esc(x.when)}</b><small>${esc(x.what)}</small><em>Level ${GL.levelNo(x.level)}</em></li>`).join('')}</ol>`;
  }

  function weather(pub, extra = '') {
    if (!pub.weather) return '';
    return `<div class="pt-weather"><b>Day ${pub.dayNo + 1} of 2</b><span>${pub.weather.icon} ${esc(pub.weather.name)}</span>${extra}</div>`;
  }

  GL.parts = { days, steps, bar, tickBars, hzDial, tray, ladder, cable, who, when, weather, skyArt, bricks, sym };
})();
