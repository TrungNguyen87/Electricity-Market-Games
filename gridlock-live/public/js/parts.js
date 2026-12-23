// Pieces that the phones AND the host screen draw: the 50 Hz dial, the tray with missing bricks, the help ladder, the two staircases of the
// auction, the cable to our region, the four parts of the day, timer bars, "who does what" and "when does this happen". Styles: css/parts.css
// (all .pt-*). Every function returns an HTML string.
//
//   GL.parts.hzDial(day, size)            Broken Promise: brass frequency dial (day = pub.day)
//   GL.parts.tray(day, size, max)         Broken Promise: one place per brick that is missing (or too many); solved bricks are filled in
//   GL.parts.ladder(day, { mine, alone, cls })   Broken Promise: the four prices, how many homes have each price tag and how many of them joined
//   GL.parts.stairs(day, { me, names, cls })     Blind Auction: the open envelopes, bids from high to low and asks from low to high
//   GL.parts.region(day, { cls })         Rush Hour: the cable between the country and our region, and how hot it is
//   GL.parts.heat(day, cls)               Rush Hour: how many missing bricks the cable has to forget, and how many it can take
//   GL.parts.rungs(day, cls)              Rush Hour: the six prices, and the chance that the peak comes there
//   GL.parts.plan(day, cls)               Rush Hour: all races of the day
//   GL.parts.fresh(pub, cls)              what is new in this round (texts: GL.fresh in js/content.js)
//   GL.parts.days(fn, cls)                four sky tiles; fn(s) -> { cls, top, bottom, badge, act, disabled, aria }
//   GL.parts.steps(labels, index, cls)    the steps of a round, with the current one lit
//   GL.parts.bar(from, to, label, mark)   a bar that runs empty; to = null means "no clock, the host decides"; mark = a moment to point out
//   GL.parts.who(level, cls)              responsible / can help / pays
//   GL.parts.when(level, cls)             the problems of all levels in the order of a real day, with this one lit
//   GL.parts.weather(pub, extra)          day and weather of The Sunny Bargain
(function () {
  const GL = window.GL;
  const { esc, SLOTS } = GL;
  const A = GL.art;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const bricks = (n) => `${n} ${n === 1 ? 'brick' : 'bricks'}`;

  // ───────────── sprite: our region at the end of its cable, a flag and an envelope ─────────────
  const SPRITE = `<svg id="pt-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <linearGradient id="pt-sky-1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6fc0"/><stop offset=".55" stop-color="#f2b49a"/><stop offset="1" stop-color="#ffe2a8"/></linearGradient>
    <linearGradient id="pt-sky-2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fa2f2"/><stop offset=".62" stop-color="#bfe6ff"/><stop offset="1" stop-color="#ffeaa0"/></linearGradient>
    <linearGradient id="pt-sky-3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101a44"/><stop offset=".6" stop-color="#3a3f86"/><stop offset="1" stop-color="#a0567e"/></linearGradient>
    <linearGradient id="pt-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f88c8"/><stop offset="1" stop-color="#1c4f86"/></linearGradient>
    <linearGradient id="pt-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".4" stop-color="#d9b45a"/><stop offset=".75" stop-color="#9a7424"/><stop offset="1" stop-color="#5e4410"/></linearGradient>
    <g id="pt-turb"><path d="M0 0V30" stroke="#f4f7fb" stroke-width="2.2" stroke-linecap="round"/><g fill="#fff" stroke="#9fb0c8" stroke-width=".5"><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(120)"/><path d="M0 0L-1.8-19Q0-21.5 1.8-19Z" transform="rotate(240)"/></g><circle r="2.6" fill="#e8eef7" stroke="#8a9ab0" stroke-width=".6"/></g>
    <g id="pt-pv"><path d="M0 8L5-1L19-1L14 8Z" fill="#2a66c8" stroke="#cfe6ff" stroke-width=".8"/><path d="M7.5 3.5H12M10-1V8" stroke="#8fbaf0" stroke-width=".5" fill="none"/></g>
  </defs>
  <symbol id="pt-region" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="110" style="fill: var(--sky, url(#pt-sky-2))"/>
    <g fill="#fff8d8" style="display: var(--moon, none)"><path d="M150 10a11 11 0 1 0 7.500 18.500a9 9 0 0 1-7.500-18.500Z"/><circle cx="36" cy="12" r="1.2"/><circle cx="88" cy="20" r="1.1"/><circle cx="120" cy="8" r="1.3"/><circle cx="196" cy="16" r="1.2"/><circle cx="238" cy="8" r="1.1"/><circle cx="292" cy="14" r="1.3"/></g>
    <g style="display: var(--sun, none)"><circle cx="262" cy="19" r="10" fill="#ffe45a"/><path d="M262 2V6M262 32V36M245 19H249M275 19H279M250 7L253 10M271 28L274 31M274 7L271 10M253 28L250 31" stroke="#ffd43a" stroke-width="2.2" stroke-linecap="round"/></g>
    <path d="M0 66H70V110H0Z" fill="url(#pt-sea)"/><path d="M6 78q5-4 10 0t10 0M28 94q5-4 10 0t10 0" stroke="#bfe0ff" stroke-width="1.6" fill="none" opacity=".7"/>
    <use href="#pt-turb" transform="translate(15 42) scale(.85)"/><use href="#pt-turb" transform="translate(36 47) scale(.7)"/><use href="#pt-turb" transform="translate(54 40) scale(.6)"/>
    <path d="M62 72C96 60 130 70 168 64S262 62 320 66V110H62Z" fill="#79c653"/><path d="M58 90C100 80 150 88 200 82S290 80 320 84V110H58Z" fill="#54a83e"/>
    <path d="M66 74V60H72V52H78V60H88V74Z" fill="#8a93a6" stroke="#3a4250" stroke-width="1.3"/>
    <g fill="none" stroke="#39445c" stroke-width="1.9" stroke-linejoin="round"><path d="M98 84L104 42L110 84M99.500 72H108.500M101 60H107M92 50H116M94 56H114"/><path d="M200 84L205 48L210 84M201.500 74H208.500M195 55H215M197 60.500H213"/></g>
    <path d="M94 54Q150 78 197 58M114 54Q160 74 213 58" fill="none" stroke-linecap="round" style="stroke: var(--wire, #2f7fd0); stroke-width: var(--wire-w, 3)"/>
    <g stroke="#3a2a22" stroke-width="1.2"><rect x="222" y="42" width="17" height="46" fill="#32477c"/><rect x="241" y="54" width="16" height="34" fill="#3d5590"/><path d="M258 88V68L271 57L284 68V88Z" fill="#d8644a"/><path d="M286 90V71L298 60L310 71V90Z" fill="#c98a3c"/></g>
    <g style="fill: var(--lit, #ffd36a)"><rect x="225" y="46" width="4" height="5"/><rect x="232" y="46" width="4" height="5"/><rect x="225" y="55" width="4" height="5"/><rect x="232" y="55" width="4" height="5"/><rect x="225" y="64" width="4" height="5"/><rect x="232" y="64" width="4" height="5"/><rect x="225" y="73" width="4" height="5"/><rect x="232" y="73" width="4" height="5"/><rect x="244" y="58" width="4" height="5"/><rect x="250" y="58" width="4" height="5"/><rect x="244" y="67" width="4" height="5"/><rect x="250" y="67" width="4" height="5"/><rect x="244" y="76" width="4" height="5"/><rect x="250" y="76" width="4" height="5"/><rect x="263" y="72" width="6" height="7"/><rect x="273" y="72" width="6" height="7"/><rect x="291" y="75" width="5" height="7"/><rect x="300" y="75" width="5" height="7"/></g>
    <use href="#pt-pv" transform="translate(259 95)"/><use href="#pt-pv" transform="translate(283 97)"/><use href="#pt-pv" transform="translate(228 97)"/>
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

  // ───────────── The Blind Auction: the two staircases ─────────────
  const WHAT = { dinner: '🍲', car: '🚗', gas: '🔥', wind: '💨', cable: '🔌' };
  /**
   * One column per brick: how much the buyer wrote (the column) and how much the seller asked (the line). Everything left of the crossing is a deal.
   * On the first evening the part between the two is the money for the trader, after that one line shows the price for everybody.
   * me = the own columns and lines light up; names = who is who: only on the big screen, where a column has about 1390 / n pixels.
   */
  function stairs(day, o = {}) {
    const { bids, asks } = day.lists;
    const { deals, price } = day.rounds[day.round];
    const n = Math.min(44, Math.max(bids.length, asks.length)); // the last ones are far away from any deal
    const cell = 1390 / n;
    // on the big screen the legend is in the picture, at the top right: no line may run through it
    const corner = o.cls === 'is-big' ? [...bids, ...asks].filter((x) => Math.max(bids.indexOf(x), asks.indexOf(x)) >= n - Math.ceil(430 / cell)).concat(day.round && price ? { price } : []) : [];
    const top = Math.ceil(Math.max(100, ...bids.concat(asks).map((x) => x.price), ...corner.map((x) => x.price / 0.86)) / 20) * 20;
    const h = (p) => `${((p / top) * 100).toFixed(1)}%`;
    const thin = cell < 56; // too narrow for three digits: numbers and names lie on their side
    const euro = (p) => `${cell > 76 ? '€' : ''}${p}`;
    const px = (p) => (p / top) * 300; // the picture is at least this high on the big screen
    /** The texts in a column stay clear of the lines: above a line at the bottom, and under a line that is close to the top. */
    const between = (b, s) => {
      const name = (cell > 110 ? 24 : b.name.length * 11) + 12;
      const lines = [s && s.price, day.round ? price : null].filter((p) => p && p <= b.price);
      const lo = Math.max(0, ...lines.filter((p) => px(p) < 40));
      const hi = Math.min(b.price, ...lines.filter((p) => p > lo && px(b.price - p) < (thin ? 44 : 30)));
      return px(hi - lo) > name ? { lo, hi, room: px(hi - lo) - name } : { lo: 0, hi: b.price, room: px(b.price) - name };
    };
    const col = (_, i) => {
      const [b, s] = [bids[i], asks[i]];
      const deal = i < deals;
      const { lo, hi, room } = b ? between(b, s) : {}; // a low column has room for the name only
      const car = b && b.what === 'car' && room > 24;
      return `<li class="${deal ? 'is-in' : 'is-out'}" data-key="st${i}">${b ? `<i class="pt-bid${b.id === o.me ? ' is-me' : ''}" style="--h:${h(b.price)}"></i>` : ''}${deal && !day.round ? `<i class="pt-gap" style="--lo:${h(s.price)};--h:${h(b.price - s.price)}"></i>` : ''}${s ? `<i class="pt-ask k-${s.what}${s.id === o.me ? ' is-me' : ''}" style="--h:${h(s.price)}"></i>` : ''}${b && o.names ? `<span class="pt-who-bid" style="--lo:${h(lo)};--h:${h(hi - lo)}">${room - (car ? 24 : 0) > (thin ? 40 : 22) ? `<b>${euro(b.price)}</b>` : ''}<em>${esc(b.name)}</em>${car ? '<u>🚗</u>' : ''}</span>` : ''}</li>`;
    };
    // bricks of the same seller lie next to each other: one label for all of them, on its side when it is narrow
    const groups = [];
    for (const s of asks.slice(0, n)) {
      const g = groups[groups.length - 1];
      if (g && g.id === s.id && g.what === s.what && g.in === s.in) g.n++;
      else groups.push({ ...s, n: 1 });
    }
    const flat = groups.every((g) => g.n * cell > 112);
    const sellers = !o.names ? '' : `<ol class="pt-stairs-s${flat ? '' : ' is-up'}" aria-label="Who wants to sell">${groups.map((g) => `<li class="k-${g.what} ${g.in ? 'is-in' : 'is-out'}${!flat && g.n * cell < 112 ? ' is-thin' : ''}" style="--n:${g.n}"><span>${flat ? `${WHAT[g.what]} ` : ''}${esc(g.name)}</span><b>${euro(g.price)}</b></li>`).join('')}</ol>`;
    const mark = price === null || !day.round ? '' : `<p class="pt-one${price > top * 0.86 ? ' is-top' : ''}" style="--h:${h(price)}"><b>€${price}</b></p>`;
    return `<div class="pt-stairs ${o.cls || ''}${thin ? ' is-thin' : cell > 110 ? ' is-wide' : ''}" style="--cols:${n}" role="img" aria-label="${esc(`${bricks(bids.length)} asked for, ${bricks(asks.length)} offered, ${deals} sold`)}"><div class="pt-stairs-c"><ol>${Array.from({ length: n }, col).join('')}</ol>${mark}</div>${sellers}${legend(day)}</div>`;
  }
  /** What the colours in the staircases mean. */
  const legend = ({ lists }) => `<p class="pt-legend"><span class="k-bid">bids</span>${[['wind', 'wind'], ['cable', 'from abroad'], ['gas', 'gas']].filter(([what]) => lists.asks.some((x) => x.what === what)).map(([what, name]) => `<span class="k-${what}">${name}</span>`).join('')}</p>`;

  // ───────────── Rush Hour: the cable to our region ─────────────
  const share = (day) => day.heat / day.limit;
  function region(day, o = {}) {
    const r = day.result;
    const dark = !!(r && r.dark);
    const rush = day.call.kind === 'rush';
    const hot = dark ? 'is-dark' : !day.counts || share(day) < 0.34 ? 'is-cool' : share(day) < 0.75 ? 'is-warm' : 'is-hot';
    const text = dark ? '🌑 Too hot: the cable switched itself off' : !day.counts ? 'This round the cable stays cool' : day.heat ? `🌡️ The cable is ${share(day) < 0.34 ? 'a little warm' : share(day) < 0.75 ? 'warm' : 'very hot'}` : '❄️ The cable is cool';
    return `<div class="pt-region ${hot} s${day.slot} ${o.cls || ''}" role="img" aria-label="${esc(`Our region ${rush ? 'needs too much power' : `has ${GL.TROUBLE[day.call.kind].name}`}. ${text}`)}">${sym('pt-region', '0 0 320 110', 'pt-region-a')}
      <span class="pt-side w"><b>THE COUNTRY</b><small>enough power ✓</small></span><span class="pt-side e is-full"><b>OUR REGION</b><small>${dark ? 'no power' : rush ? 'uses too much' : GL.TROUBLE[day.call.kind].name}</small></span>
      <span class="pt-region-l">${text}</span></div>`;
  }

  /** One place for every missing brick that the cable can take. After the last one the lights go out. */
  function heat(day, cls = '') {
    const now = day.result && day.result.dark ? day.result.heat : day.heat; // after a blackout the cable starts cool again
    const n = Math.min(now, day.limit + 1);
    const left = day.limit - now;
    const text = !day.counts ? `From the next round on: ${day.limit} missing bricks at most` : left < 0 ? 'Too hot: lights out' : left ? `${bricks(left)} more can be missing` : 'Not one brick may be missing now!';
    return `<p class="pt-heat ${left < 1 && day.counts ? 'is-full' : ''} ${cls}" role="img" aria-label="${esc(`Heat of the cable: ${now} of ${day.limit}. ${text}`)}"><b>🌡️ Heat</b><span>${Array.from({ length: day.limit }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<i class="end${n > day.limit ? ' on' : ''}">🌑</i></span><small>${text}</small></p>`;
  }

  /** What you get at every step: below zero you have to pay. */
  const atPrice = (p) => (p ? priceText(p) : '€0'); // in a sentence: "at €0", and not "at free"
  /** Rush Hour: more hands than places at the last price. l = { price, hands, places }. */
  const lots = (l) => `At ${atPrice(l.price)} there were <b>${l.hands} hands for ${l.places} ${l.places === 1 ? 'place' : 'places'}</b>`;
  const priceText = (p) => (p < 0 ? `−€${-p}` : p ? `€${p}` : 'free');
  /** Under every price: the chance that it comes, seen from now, if there are still places. day.risk = the chance that the peak comes at the end of a step. */
  function rungs(day, cls = '') {
    const at = day.step === null ? -1 : day.step;
    let sure = 1;
    return `<ol class="pt-rungs is-${day.call.kind === 'rush' ? 'rush' : 'sun'} ${cls}" aria-label="The price goes up step by step. Under every price: the chance that it comes, if there are still places">${day.prices.map((p, i) => {
      if (i > Math.max(0, at)) sure *= 1 - day.risk[i - 1];
      const text = i < at ? 'over' : i === at ? 'now' : sure > 0.99 ? 'sure' : `${Math.round(sure * 100)}%`;
      return `<li class="${i === at ? 'is-now' : i < at ? 'is-past' : ''}" data-key="ru${i}"><b>${priceText(p)}</b><small class="${i > at && sure < 0.5 ? 'is-end' : i > at && sure < 0.99 ? 'is-risk' : ''}">${text}</small></li>`;
    }).join('')}</ol>`;
  }

  /** All races of the day: what kind, about how many bricks, and how it went. */
  function plan(day, cls = '') {
    const done = new Map(day.results.map((r) => [r.at, r]));
    const over = (x, i) => i < day.at && !done.has(i); // the lights went out before this race
    return `<ol class="pt-plan ${cls}" aria-label="The races of this day">${[...new Set(day.plan.map((x) => x.round))].map((round) => {
      const list = day.plan.map((x, i) => ({ ...x, i })).filter((x) => x.round === round);
      return `<li class="sk-${list[0].slot}${round === day.round ? ' is-now' : ''}" data-key="pl${round}" style="--n:${list.length}">${skyArt(list[0].slot)}<b>${SLOTS[list[0].slot]}</b><span>${list.map((x) => {
        const r = done.get(x.i);
        const now = x.i === day.at;
        return `<em class="${r ? (r.dark ? 'is-dark' : r.missing ? 'is-bad' : 'is-ok') : now ? 'is-now' : over(x, x.i) ? 'is-off' : ''}" aria-label="${GL.TROUBLE[x.kind].name}, ${r ? (r.missing ? `${r.missing} missing` : 'enough help') : `about ${bricks(x.size)}`}">${GL.TROUBLE[x.kind].icon}<u>${r ? (r.dark ? '🌑' : r.missing ? `−${r.missing}` : '✓') : over(x, x.i) ? '–' : x.size}</u></em>`;
      }).join('')}</span></li>`;
    }).join('')}</ol>`;
  }

  /** The Broken Promise: who waited pays more than the help price when not enough homes helped. All bricks on the wrong side share that: the sum. */
  function shared({ pay, price, emergency, dark, dir, producers }, { emergencyPrice }) {
    const forced = emergency + dark;
    const rest = producers.reduce((n, p) => n + Math.max(0, p.pos * dir), 0) - forced;
    return `${rest > 0 ? `${rest} × €${price} and ${forced} × €${emergencyPrice}, shared` : `${forced} × €${emergencyPrice}`}: <b>€${pay} per brick</b>.`;
  }

  /** What is new in this round. Nothing new: nothing on the screen. */
  function fresh(pub, cls = '') {
    const text = GL.fresh(pub);
    return text ? `<p class="pt-fresh ${cls}"><b>NEW</b><span>${esc(text)}</span></p>` : '';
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

  GL.parts = { days, steps, bar, tickBars, hz: hzText, hzDial, tray, ladder, stairs, region, heat, rungs, plan, shared, fresh, priceText, atPrice, lots, who, when, weather, skyArt, bricks, sym };
})();
