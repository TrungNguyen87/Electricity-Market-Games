// Host "floor" stages (owner: host-floor): LOBBY, BRIEF, INTRADAY (the Fix-It Bazaar floor), GOPACS (the East-West map), FINAL (podium).
// Look: docs/art/01 (lobby / final mood), 08 (bazaar), 09 (map), 07 (sky tiles), 02 (bricks), 10 (ornate level card).
// CSS: css/host-floor.css (everything scoped under .hf-*, sizes in "design pixels at 1920x1080" x --u so the stage scales with the projector).
//
// Registers (merge, never replace):  GL.host.stages.{LOBBY,BRIEF,INTRADAY,GOPACS,FINAL}   GL.host.actions['floor:focus']
// Uses:  GL.art.*  GL.fx  GL.sfx  GL.host.events.on('ticker')  GL.onHostRender  GL.hostApp.{H,render}  GL.host.reveal.cards (optional)
//
// Rendering model: every stage is a pure function (pub, H) -> html; GL.morph patches it into #stage.  One-shot effects (trade coin + SOLD
// stamp, the paired-relief arc, confetti) are keyed on ticker ids / relief increases / H.phaseSeq and are drawn into overlay layers that carry
// data-keep (never overwritten by morph), so a state broadcast never replays them.  Player-controlled strings always go through GL.esc().
(function () {
  const GL = window.GL;
  const A = GL.art;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;

  // ───────────────────────── tiny helpers ─────────────────────────
  const num = (v, d = 0) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const reduced = () => !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
  const SK = ['night', 'morning', 'afternoon', 'evening'];
  const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const ROLE_SHORT = { HOUSEHOLD: 'Household', PRODUCER: 'Producer', GUARDIAN: 'Guardian' };
  const ROLE_TAG = { HOUSEHOLD: 'Car, laundry and a battery', PRODUCER: 'Solar, wind and gas plants', GUARDIAN: 'Keeps the lights on' };
  const roleColor = (r) => (ROLE[r] || ROLE.HOUSEHOLD).color;
  const slotIc = (s, px) => A.icon(SK[s], { size: px || 28 });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const bricksTxt = (n) => plural(n, 'brick', 'bricks');
  const meeple = (role, size, extra) => A.meeple(roleColor(role), Object.assign({ size, shadow: true }, extra || {}));
  const cleanName = (s) => String(s == null ? '' : s).replace(/^[^\p{L}\p{N}]+/u, '').trim() || String(s || '');
  const wrap = (key, cls, inner) => `<div class="hf-root ${cls}" data-key="${key}"><div class="hf-in">${inner}</div></div>`;
  const rerender = () => {
    try { GL.hostApp && GL.hostApp.render(); } catch (e) { console.error('[floor rerender]', e); }
  };

  // one small sprite of our own (ornate corner, crown, satellite dish, star); ids are hf-*
  const SPRITE = `<svg id="hf-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <symbol id="hf-orn" viewBox="0 0 80 80"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 58V14Q5 5 14 5H58" stroke="#5a4210" stroke-width="5"/><path d="M5 58V14Q5 5 14 5H58" stroke="#f3dc8e" stroke-width="2.2"/>
      <path d="M17 17h30M17 17v30" stroke="#8a6a22" stroke-width="2"/>
      <path d="M22 22c10 0 18-6 16-16M22 22c0 10-6 18-16 16" stroke="#8a6a22" stroke-width="2.4"/>
      <path d="M22 11l11 11-11 11-11-11Z" fill="#e8b93e" stroke="#5a4210" stroke-width="2.4"/><circle cx="22" cy="22" r="3.2" fill="#5a4210" stroke="none"/>
      <path d="M44 16c5 4 9 4 12 0M16 44c4 5 4 9 0 12" stroke="#c9a24a" stroke-width="2.2"/></g></symbol>
    <symbol id="hf-crown" viewBox="0 0 48 34"><path d="M4 30L1 8l12 10L24 2l11 16L47 8l-3 22Z" fill="#f4d27a" stroke="#5a4210" stroke-width="2.4" stroke-linejoin="round"/><path d="M6 30h36" stroke="#5a4210" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="12" r="2.6" fill="#e0344a" stroke="#5a4210" stroke-width="1.2"/></symbol>
    <symbol id="hf-star" viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8Z" fill="#ffd23a" stroke="#8a5a00" stroke-width="1.4" stroke-linejoin="round"/></symbol>
    <symbol id="hf-dish" viewBox="0 0 48 48"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20a18 18 0 0 0 20 20Z" fill="#cfd8ec" stroke="#2b3550" stroke-width="2.6"/><path d="M18 30l14-14" stroke="#2b3550" stroke-width="2.6"/><circle cx="34" cy="14" r="3.4" fill="#ffd23a" stroke="#2b3550" stroke-width="2"/><path d="M30 6a14 14 0 0 1 12 12M28 11a8 8 0 0 1 7 7" stroke="#5fe27a" stroke-width="2.4"/></g></symbol>
  </defs></svg>`;
  function injectSprite() {
    const host = document.body || document.documentElement;
    if (host && !document.getElementById('hf-sprite')) host.insertAdjacentHTML('afterbegin', SPRITE);
  }
  if (document.body) injectSprite();
  else document.addEventListener('DOMContentLoaded', injectSprite);
  const orn = (cls) => `<svg class="hf-orn ${cls}" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><use href="#hf-orn"/></svg>`;
  const star = (cls) => `<svg class="hf-star${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#hf-star"/></svg>`;

  // ───────────────────────── one-shot state (all keyed by phase entry / ticker id) ─────────────────────────
  const S = {
    seq: -1, // H.phaseSeq the per-phase memory below belongs to
    bz: { open: [0, 0, 0, 0], fixed: [0, 0, 0, 0], pub: null, ids: null, seen: null, gone: [], maxSecs: 0, pops: new Set(), fixedSeen: null },
    gop: { rel: null, pin: -1, seq: -1 },
    fin: { seq: -1 },
  };
  function sync(H) {
    if (S.seq === H.phaseSeq) return;
    S.seq = H.phaseSeq;
    S.bz = { open: [0, 0, 0, 0], fixed: [0, 0, 0, 0], pub: null, ids: null, seen: null, gone: [], maxSecs: 0, pops: new Set(), fixedSeen: null };
    S.gop = { rel: null, pin: -1, seq: H.phaseSeq };
  }

  // ═════════════════════════════════════════════════ LOBBY ═════════════════════════════════════════════════
  const LIM = { planSec: [20, 600, 10], intradaySec: [15, 300, 10], gopacsSec: [15, 300, 10], liveSlotSec: [6, 60, 3], maxPlayers: [0, 30, 1], cpuHousehold: [0, 10, 1], cpuProducer: [0, 10, 1], cpuGuardian: [0, 3, 1] };
  const SHORT = { planSec: 'Planning', intradaySec: 'Bazaar', gopacsSec: 'Cable', liveSlotSec: 'Live slot', maxPlayers: 'Max players' };
  const CPU_KEY = { HOUSEHOLD: 'cpuHousehold', PRODUCER: 'cpuProducer', GUARDIAN: 'cpuGuardian' };
  const L2_RULES = [
    ['l2Overshoot', 'Competing actions can overshoot'],
    ['l2Scarcity', 'Payout rises with frequency deviation'],
    ['l2Reserve', 'Two shared-cost reserves per day'],
    ['l2Hidden', 'Hide other players’ reserves'],
    ['l2Evening', 'Night penalties and evening battery'],
  ];

  function level2Rules(settings) {
    const enabled = L2_RULES.filter(([key]) => settings[key]).length;
    const rounds = [['Safe vs. Selfish', 'Spend now or save for later'], ['The Cash Grab', 'Race for pay; risk overshoot'], ['Blind Poker', 'Bluff about hidden reserves']];
    return `<section class="hf-l2select"><b>Level 2 rounds</b><div class="hf-l2presets">${rounds.map(([name, desc], i) => `<button type="button" class="hf-l2preset${settings.l2Round === i + 1 ? ' is-on' : ''}" data-act="l2round" data-round="${i + 1}" aria-pressed="${settings.l2Round === i + 1}"><b>Round ${i + 1}: ${name}</b><small>${desc}</small></button>`).join('')}</div>
      <details class="hf-l2rules"><summary>⚙️ Advanced / Custom (${enabled}/5 enabled${settings.l2Round === 0 ? ' · custom' : ''})</summary>
      <div>${L2_RULES.map(([key, label]) => `<label><input type="checkbox" data-act="l2rule" data-key="${key}"${settings[key] ? ' checked' : ''}> ${label}</label>`).join('')}</div>
      <small>Choose before starting Level 2. Changes apply for the whole round.</small></details></section>`;
  }

  function setRow(st, label, key, ic, unit = 's') {
    const [lo, hi, step] = LIM[key];
    const v = clamp(num(st[key], lo), lo, hi);
    const dn = Math.max(lo, v - step);
    const up = Math.min(hi, v + step);
    return `<div class="hf-set"><span class="hf-set-ic" aria-hidden="true">${ic}</span><span class="hf-set-l"><span class="lg">${label}</span><span class="sh" aria-hidden="true">${SHORT[key]}</span></span>
      <button type="button" class="hf-knob" data-act="set" data-key="${key}" data-v="${dn}" aria-label="${label}: less (now ${v}${unit ? ' ' + unit : ''})"${v <= lo ? ' disabled' : ''}>−</button>
      <output class="hf-set-v" aria-label="${v}${unit ? ' ' + unit : ''}">${v}${unit ? `<small>${unit}</small>` : ''}</output>
      <button type="button" class="hf-knob" data-act="set" data-key="${key}" data-v="${up}" aria-label="${label}: more (now ${v}${unit ? ' ' + unit : ''})"${v >= hi ? ' disabled' : ''}>+</button></div>`;
  }

  function lobby(pub, H) {
    const url = H.joinUrl ? H.joinUrl() : '';
    const code = String(H.code || '').toUpperCase();
    const players = pub.players || [];
    const n = players.length;
    const dens = n > 20 ? 'xl' : n > 12 ? 'l' : 'm';
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    players.forEach((p) => { if (counts[p.role] != null) counts[p.role]++; });
    const st = pub.settings || {};
    const maxP = clamp(num(st.maxPlayers, 30), 0, 30);
    const cpuTotal = ROLES.reduce((acc, k) => acc + clamp(num(st[CPU_KEY[k]], 0), 0, LIM[CPU_KEY[k]][1]), 0);
    const addr = esc(url.replace(/\/join\/.*/, ''));

    const tiles = (code || '····').split('').map((c, i) => `<span class="hf-tile" style="--i:${i}">${esc(c)}</span>`).join('');
    const replayBanner = pub.replayLevel
      ? `<div class="hf-replay-banner" role="status">↺ Replaying <b>Level ${pub.replayLevel}</b> · Players can switch roles now</div>`
      : '';
    const hero = `<header class="hf-hero">
      <div class="hf-hero-t">
        <div class="hf-kicker">Welcome to the market</div>
        <h1 class="hf-title gl-brass-text">GridLock Live</h1>
        <p class="hf-sub">Four short rounds. One electricity grid. Everybody plays.</p>
        ${replayBanner}
        <div class="hf-hero-join">
          <div class="hf-codebox"><span class="hf-codelab">Room code</span><div class="hf-code" role="img" aria-label="Room code ${esc(code.split('').join(' '))}">${tiles}</div></div>
          <div class="hf-hero-addr">
            <div class="hf-addr"><span>Open on your phone</span><b>${addr}</b></div>
            <div class="hf-hero-acts">
              <button type="button" class="hf-link" data-act="editurl">🔧 Change address</button>
              <button type="button" class="hf-link is-demo" data-act="sim:open">🎭 Demo Roles</button>
            </div>
          </div>
        </div>
      </div>
      <button type="button" class="hf-qrcard" data-act="floor:qrZoom" title="Click to zoom QR code" aria-label="Zoom QR code to scan from the back of the room"><div class="hf-qr"><img alt="QR code to join" src="/api/qr?text=${encodeURIComponent(url)}"></div><b class="hf-qrcap">🔍 Scan / Zoom</b></button>
    </header>`;

    const roleCards = ROLES.map((k) => {
      const c = counts[k];
      const cpuKey = CPU_KEY[k];
      const [lo, hi, step] = LIM[cpuKey];
      const cpu = clamp(num(st[cpuKey], 0), lo, hi);
      const totalRole = c + cpu;
      const shown = Math.min(c, 5);
      const shownCpu = Math.min(cpu, 6 - shown);
      const stack = (c || cpu)
        ? Array.from({ length: shown }, (_, i) => `<span class="hf-stk" style="--i:${i}">${meeple(k, 'l')}</span>`).join('')
          + Array.from({ length: shownCpu }, (_, i) => `<span class="hf-stk cpu" style="--i:${shown + i}" title="CPU player">${A.meeple('#8c95a6', { size: 'l' })}</span>`).join('')
          + (totalRole > shown + shownCpu ? `<b class="hf-stk-more">+${totalRole - shown - shownCpu}</b>` : '')
        : `<span class="hf-stk ghost" aria-hidden="true">${A.meeple('#8c95a6', { size: 'l' })}</span>`;
      const tag = totalRole ? `${c} human · ${cpu} CPU` : 'Auto-filled by 1 CPU if empty';
      const obsPill = k === 'GUARDIAN' && (!pub.replayLevel || pub.replayLevel === 1)
        ? `<span class="hf-rc-obs">${st.disableL1Guardian ? '🚫 Disabled in L1 · Active L2–L4' : '👀 L1 Observer · L2–L4 Active'}</span>`
        : '';
      return `<div class="hf-rolecard" style="--rc:${roleColor(k)}" role="group" aria-label="${ROLE[k].name}: ${plural(c, 'human', 'humans')}, ${plural(cpu, 'CPU', 'CPUs')}">
        <div class="hf-rc-top">
          <div class="hf-rc-hd"><span class="hf-rc-ic" aria-hidden="true">${ROLE[k].icon}</span><b>${ROLE[k].name}</b></div>
          <b class="hf-rc-count" aria-hidden="true">${totalRole}</b>
        </div>
        <div class="hf-rc-mid">
          <div class="hf-rc-stack" aria-hidden="true">${stack}</div>
          <div class="hf-rc-meta"><small class="hf-rc-tag">${tag}</small>${obsPill}</div>
        </div>
        <div class="hf-rc-cpu" aria-label="CPU count for ${ROLE[k].name}">
          <span>🤖 CPU</span>
          <button type="button" class="hf-knob sm" data-act="set" data-key="${cpuKey}" data-v="${Math.max(lo, cpu - step)}" aria-label="Remove CPU ${ROLE[k].name}"${cpu <= lo ? ' disabled' : ''}>−</button>
          <output aria-label="${cpu} CPUs">${cpu}</output>
          <button type="button" class="hf-knob sm" data-act="set" data-key="${cpuKey}" data-v="${Math.min(hi, cpu + step)}" aria-label="Add CPU ${ROLE[k].name}"${cpu >= hi ? ' disabled' : ''}>+</button>
        </div>
      </div>`;
    }).join('');

    const seats = players.map((p) => {
      const col = roleColor(p.role);
      const r = ROLE[p.role] || ROLE.HOUSEHOLD;
      return `<li class="hf-seat${p.connected ? '' : ' is-off'}${p.pending ? ' is-pending' : ''}" data-key="seat-${esc(p.id)}" style="--rc:${col}">
        <span class="hf-seat-m">${A.meeple(col, { size: dens === 'xl' ? 's' : 'm', shadow: true })}<i class="hf-dot${p.connected ? ' on' : ''}" role="img" aria-label="${p.connected ? 'connected' : 'offline'}"></i></span>
        <span class="hf-seat-n" title="${esc(p.name)}">${esc(p.name)}</span>
        <button type="button" class="hf-chip" data-act="cycle" data-id="${esc(p.id)}" data-role="${esc(p.role)}" aria-label="${esc(p.name)} is a ${esc(r.name)}. Tap to change the role"><span aria-hidden="true">${r.icon}</span><b>${ROLE_SHORT[p.role] || ''}</b></button>
        <button type="button" class="hf-x" data-act="kick" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button></li>`;
    }).join('');

    const roster = `<section class="hf-roster" aria-label="Players">
      <h2 class="hf-roster-h"><span>Players <b>${n}/${maxP}</b> · CPUs <b>${cpuTotal}</b></span><span class="hf-rcounts" aria-hidden="true">${ROLES.map((k) => `<i style="--rc:${roleColor(k)}">${ROLE[k].icon} ${counts[k]}+${clamp(num(st[CPU_KEY[k]], 0), 0, LIM[CPU_KEY[k]][1])}🤖</i>`).join('')}</span><small>Tap a role to change it</small></h2>
      ${n ? `<ul class="hf-seats">${seats}</ul>` : `<div class="hf-wait"><span class="hf-wait-m" aria-hidden="true">${A.meeple('#8c95a6', { size: 'l' })}</span><b>${cpuTotal ? `${cpuTotal} CPU ${cpuTotal === 1 ? 'player' : 'players'} ready` : 'Waiting for players…'}</b><small>${cpuTotal ? 'Scan the QR code to add human players, or press START GAME to play with CPUs.' : 'Scan the code with your phone camera to take a seat, or add CPUs above.'}</small></div>`}
      ${n <= 12 ? '<p class="hf-roster-f">Add CPUs to each role above, or leave empty seats to auto-fill with robots 🤖. Best with about 3 Households, 3 Producers and 1 Guardian.</p>' : ''}</section>`;

    const plate = `<aside class="hf-plate gl-panel iron" aria-label="Game setup and timings"><div class="gl-panel-head"><span class="gl-plaque">Setup &amp; Timings</span></div>
      <div class="hf-set-grid">
        ${setRow(st, 'Max players', 'maxPlayers', '👥', '')}${setRow(st, 'Planning', 'planSec', '📝')}${setRow(st, 'Bazaar', 'intradaySec', '🛒')}${setRow(st, 'Cable', 'gopacsSec', '🔌')}${setRow(st, 'Live slot', 'liveSlotSec', '⚡')}
      </div>
      <div class="hf-toggles">
        <label class="hf-auto" title="Moves on when the timer ends or all are ready. Turn off to step by hand."><input type="checkbox" data-act="auto"${st.auto ? ' checked' : ''}> <span>Auto-advance</span></label>
        <label class="hf-auto" title="Hide Guardian forecast in Level 1; Guardian starts active in Level 2."><input type="checkbox" data-act="disableL1Guardian"${st.disableL1Guardian ? ' checked' : ''}> <span>Disable L1 Guardian</span></label>
      </div>${level2Rules(st)}</aside>`;

    const qrModal = S.qrZoom
      ? `<div id="hf-qr-modal" class="gl-modal hf-qr-ov" role="dialog" aria-modal="true" aria-label="Zoomed QR code" data-act="floor:qrClose">
          <div class="hf-qr-zoom" data-act="floor:qrStay">
            <div class="hf-qr-zimg"><img alt="Large QR code to join" src="/api/qr?text=${encodeURIComponent(url)}"></div>
            <div class="hf-qr-zmeta">
              <div class="hf-code">${tiles}</div>
              <b>${addr}</b>
            </div>
            <button type="button" class="btn small bad" data-act="floor:qrClose">✕ Close</button>
          </div>
        </div>`
      : '';

    return wrap('hf-lobby', `hf-lobby hf-d-${dens}`, `${hero}<section class="hf-roles" aria-label="Seats by role">${roleCards}</section><div class="hf-lobby-b">${roster}${plate}</div>${qrModal}`);
  }

  // ═════════════════════════════════════════════════ BRIEF ═════════════════════════════════════════════════
  // The toys ("learn one toy per round"): small scenes built from the art primitives.  Sizes are in em (1em = 10 design px x --u).
  function toy1() {
    const col = (s, gas, wind, solar, wl) => `<div class="hf-t1-col"><div class="hf-t1-cyl"><div class="hf-t1-bricks">${A.bricks('gas', gas, { size: 'xs', decorative: true })}${A.bricks('wind', wind, { size: 'xs', decorative: true })}${A.bricks('solar', solar, { size: 'xs', decorative: true })}</div><i class="hf-t1-wl" style="bottom:${wl}em"></i></div>${slotIc(s, 26)}</div>`;
    return `<div class="hf-toy hf-t1" role="img" aria-label="Four glass buckets filling with bricks">${col(0, 4, 2, 0, 9.6)}${col(1, 0, 2, 4, 8.4)}${col(2, 0, 2, 6, 10.4)}${col(3, 4, 2, 0, 9.6)}</div>`;
  }

  function toy2() {
    const cube = (k, x, y, s) => `<use href="#gl-b-${k}" x="${x}" y="${y}" width="${s * 0.84375}" height="${s}"/>`;
    return `<div class="hf-toy hf-t2" role="img" aria-label="A brass seesaw with bricks on both sides"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <ellipse cx="220" cy="296" rx="190" ry="20" fill="rgba(0,0,0,.28)"/>
      <path d="M140 292L168 252H272L300 292Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>
      <path d="M200 252V120H240V252Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>
      <g class="hf-t2-dial"><path d="M168 170A52 52 0 0 1 272 170Z" fill="#14203a" stroke="#4a3608" stroke-width="5"/><path d="M178 170A42 42 0 0 1 262 170" fill="none" stroke="#ff4d4d" stroke-width="8"/><path d="M190 170A30 30 0 0 1 250 170" fill="none" stroke="#ffc83d" stroke-width="8"/><path d="M203 170A17 17 0 0 1 237 170" fill="none" stroke="#35d07f" stroke-width="8"/><g class="hf-t2-needle"><path d="M217 170L220 126L223 170Z" fill="#f6e6b6" stroke="#2a1d05" stroke-width="1.4"/></g><circle cx="220" cy="170" r="9" fill="url(#gl-g-hub)" stroke="#4a3608" stroke-width="2"/></g>
      <g class="hf-t2-beam"><rect x="36" y="84" width="368" height="16" rx="8" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3"/><circle cx="220" cy="92" r="17" fill="url(#gl-g-hub)" stroke="#4a3608" stroke-width="3"/>
        <g class="hf-t2-pan l"><path d="M52 100L74 190M96 100L74 190" stroke="#c9a24a" stroke-width="3" fill="none"/><path d="M28 190H120Q116 214 74 214Q32 214 28 190Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>${cube('solar', 38, 146, 44)}${cube('wind', 72, 148, 44)}${cube('solar', 54, 120, 44)}</g>
        <g class="hf-t2-pan r"><path d="M344 100L366 190M388 100L366 190" stroke="#c9a24a" stroke-width="3" fill="none"/><path d="M320 190H412Q408 214 366 214Q324 214 320 190Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/><g class="hf-dark">${cube('solar', 330, 146, 44)}${cube('solar', 364, 148, 44)}${cube('solar', 346, 120, 44)}</g></g></g></svg>
      <span class="hf-t2-hz">50 Hz</span></div>`;
  }

  function toy3() {
    const stripes = Array.from({ length: 8 }, (_, i) => `<path d="M${52 + i * 42} 52h42l${i < 4 ? -3 : 3} 56h-42Z" fill="${i % 2 ? '#f6ead0' : '#d8483d'}" stroke="#7a1f18" stroke-width="2" stroke-linejoin="round"/>`).join('');
    const scallops = Array.from({ length: 8 }, (_, i) => `<path d="M${49 + i * 42 + (i < 4 ? 0 : 6)} 108a21 21 0 0 0 42 0Z" fill="${i % 2 ? '#f6ead0' : '#d8483d'}" stroke="#7a1f18" stroke-width="2" stroke-linejoin="round"/>`).join('');
    const cube = (k, x, y, s) => `<use href="#gl-b-${k}" x="${x}" y="${y}" width="${s * 0.84375}" height="${s}"/>`;
    return `<div class="hf-toy hf-t3" role="img" aria-label="A market stall with a purple battery brick for sale and a cracked brick to repair"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <path d="M44 150V288M396 150V288" stroke="#5e3a1c" stroke-width="12" stroke-linecap="round"/>
      <rect x="64" y="124" width="312" height="100" fill="rgba(20,10,4,.55)"/>
      ${stripes}${scallops}<path d="M50 52H390" stroke="#7a1f18" stroke-width="5" stroke-linecap="round"/>
      <path d="M60 28L80 52M140 28L160 52M220 28L240 52M300 28L320 52M380 28L360 52" stroke="#c9a24a" stroke-width="2" fill="none"/>
      <g class="hf-t3-sign"><path d="M180 108V132M260 108V132" stroke="#c9a24a" stroke-width="3"/><rect x="170" y="128" width="100" height="36" rx="6" fill="#d5a86a" stroke="#5e3a1c" stroke-width="3"/></g>
      <rect x="28" y="230" width="384" height="26" rx="6" fill="#a8723f" stroke="#4c2e14" stroke-width="3"/><path d="M40 243h360" stroke="#74482a" stroke-width="2"/>
      <rect x="40" y="256" width="360" height="46" fill="#8a5a32" stroke="#4c2e14" stroke-width="3"/><path d="M130 256v46M220 256v46M310 256v46" stroke="#5e3a1c" stroke-width="2"/>
      <use href="#gl-meeple" x="186" y="168" width="40" height="44" style="color:#ffb020"/>
      <g class="hf-t3-on">${cube('battery', 62, 176, 54)}${cube('battery', 106, 190, 44)}${cube('battery', 84, 150, 44)}</g>
      <g class="hf-t3-off">${cube('cracked', 292, 178, 54)}${cube('cracked', 338, 190, 44)}</g>
      <g><ellipse cx="236" cy="226" rx="18" ry="6" fill="#b98621" stroke="#7a5410" stroke-width="2"/><ellipse cx="236" cy="219" rx="18" ry="6" fill="#e8c25c" stroke="#7a5410" stroke-width="2"/><ellipse cx="236" cy="212" rx="18" ry="6" fill="#f6d675" stroke="#7a5410" stroke-width="2"/></g></svg>
      <span class="hf-t3-t">FIX-IT</span></div>`;
  }

  function toy4() {
    const bld = [[34, 112, 26, 70], [64, 96, 30, 86], [98, 118, 24, 64], [126, 104, 28, 78], [154, 124, 22, 58]]
      .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#7a5a4a" stroke="#2f2018" stroke-width="2.4"/>` + Array.from({ length: Math.floor(h / 16) }, (_, r) => `<rect x="${x + 5}" y="${y + 7 + r * 16}" width="5" height="6" fill="#ffd36a"/><rect x="${x + w - 11}" y="${y + 7 + r * 16}" width="5" height="6" fill="#ffd36a"/>`).join('')).join('');
    const turb = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V64" stroke="#f2f4f8" stroke-width="4" stroke-linecap="round"/><g class="gl-spin"><g stroke="#f2f4f8" stroke-width="4" stroke-linecap="round"><path d="M0 0L0-26M0 0L22 13M0 0L-22 13"/></g></g></g>`;
    const solar = [[318, 206], [350, 212], [334, 232]].map(([x, y]) => `<path d="M${x} ${y}l22-4 8 14-22 4Z" fill="#2f6fd0" stroke="#e8f0ff" stroke-width="1.6" stroke-linejoin="round"/>`).join('');
    return `<div class="hf-toy hf-t4" role="img" aria-label="A map: a busy city in the west, countryside with solar and wind in the east, one cable between them"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <path d="M0 214C60 196 130 236 190 220S300 190 440 214V330H0Z" fill="rgba(255,255,255,.1)"/>
      <path d="M12 270C10 200 24 130 40 98L180 86C196 110 206 168 200 214C190 250 150 282 100 288Z" fill="#a99f94" stroke="#2f2018" stroke-width="3" stroke-linejoin="round"/>${bld}
      <path d="M262 238C262 160 292 96 350 80C398 70 430 104 430 150V258C400 296 296 300 262 238Z" fill="#7cc04a" stroke="#2f5a1a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M284 262C316 250 340 258 372 246M276 210C310 196 346 202 380 186" stroke="#5a9a30" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${turb(318, 128, 1.1)}${turb(372, 112, .9)}${solar}
      <path d="M182 168C204 160 226 178 262 164" stroke="rgba(0,0,0,.5)" stroke-width="12" fill="none" stroke-linecap="round"/>
      <path class="hf-t4-cab" d="M182 168C204 160 226 178 262 164" stroke="#ff4a2a" stroke-width="8" fill="none" stroke-linecap="round"/><path class="gl-flow" d="M182 168C204 160 226 178 262 164" stroke="#fff3b0" stroke-width="4"/>
      <path d="M222 168V138M214 150h16" stroke="#2f2018" stroke-width="4" stroke-linecap="round"/>
      <path class="hf-t4-arc" d="M200 120C216 62 252 62 262 112" stroke="#ffd23a" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="6 9"/></svg>
      <span class="hf-t4-w">West</span><span class="hf-t4-e">East</span></div>`;
  }

  const LEVELS = {
    1: { toy: 'The Glass Buckets', line: 'Fill the buckets with bricks. The last brick you need sets the price for everybody.', art: toy1, nw: ['⚖️ One price for everybody', '🌤 Perfect forecast'], old: [] },
    2: { toy: 'The Brass Seesaw', line: 'The weather can surprise you. Keep the seesaw level at 50 Hz!', art: toy2, nw: ['⚡ Live 50 Hz grid', '⛈ Weather surprises'], old: ['⚖️ One price for everybody'] },
    3: { toy: 'The Fix-It Bazaar', line: 'A promise cracked? Swap bricks with your neighbours before the gates close.', art: toy3, nw: ['🛒 Fix-It Bazaar', '📡 Weather radar'], old: ['⚖️ One price for everybody', '⚡ Live 50 Hz grid'] },
    4: { toy: 'The East–West Cable', line: 'One cable, too many bricks. Team up across the map and earn the cable bounty.', art: toy4, nw: ['🔌 Cable bounty', '🧭 East and West'], old: ['⚖️ One price for everybody', '⚡ Live 50 Hz grid', '🛒 Fix-It Bazaar'] },
  };

  function brief(pub) {
    const lv = clamp(num(pub.level, 1), 1, 4);
    const L = LEVELS[lv];
    const actors = pub.actors || [];
    const seatCards = ROLES.map((k) => {
      const list = actors.filter((a) => a.role === k && !a.co);
      const humans = list.filter((a) => a.human).length;
      const robots = list.length - humans;
      const shown = list.slice(0, 10);
      const meeples = shown.map((a, i) => `<span class="hf-stk${a.human ? '' : ' bot'}" style="--i:${i}">${a.human ? meeple(k, 'm') : A.meeple('#8c95a6', { size: 'm', shadow: true })}</span>`).join('') + (list.length > shown.length ? `<b class="hf-stk-more">+${list.length - shown.length}</b>` : '');
      return `<article class="hf-seatcard gl-panel parch" style="--rc:${roleColor(k)}" aria-label="${ROLE[k].name}: ${plural(list.length, 'seat', 'seats')}, ${plural(humans, 'player', 'players')}, ${plural(robots, 'robot', 'robots')}">
        <div class="hf-sc-hd"><span class="hf-rc-ic" aria-hidden="true">${ROLE[k].icon}</span><h3>${ROLE[k].name}</h3></div>
        <div class="hf-rc-stack" aria-hidden="true">${meeples || `<span class="hf-stk ghost">${A.meeple('#8c95a6', { size: 'm' })}</span>`}</div>
        <p class="hf-sc-goal">${esc((pub.level === 2 && GL.LEVEL2_BRIEF && GL.LEVEL2_BRIEF[k]) || (GL.COACH && GL.COACH[k] && GL.COACH[k].BRIEF) || '')}</p>
        <div class="hf-sc-n"><b>${plural(list.length, 'seat', 'seats')}</b><span>${plural(humans, 'player', 'players')} · ${plural(robots, 'robot', 'robots')} <span aria-hidden="true">🤖</span></span></div></article>`;
    }).join('');
    const dots = [1, 2, 3, 4].map((l) => `<li class="${l < lv ? 'done' : l === lv ? 'on' : ''}"${l === lv ? ' aria-current="step"' : ''}><span class="gl-sr">Level </span>${l}</li>`).join('');
    const pills = L.nw.map((t) => `<li class="hf-fp new"><b class="hf-newb">NEW</b>${esc(t)}</li>`).concat(L.old.map((t) => `<li class="hf-fp">${esc(t)}</li>`)).join('');
    const card = `<section class="hf-card" aria-label="Level ${lv} of 4: ${esc(pub.levelName)}">
      ${orn('tl')}${orn('tr')}${orn('bl')}${orn('br')}
      <div class="hf-card-art"><div class="hf-frame">${L.art()}</div><div class="hf-toycap"><span class="hf-newtag">New toy</span><b>${esc(L.toy)}</b></div></div>
      <div class="hf-card-txt">
        <div class="hf-ribbon"><span>Level <b>${lv}</b> of 4</span></div>
        <h1 class="hf-lvname">${esc(pub.levelName)}</h1>
        <p class="hf-blurb">${esc(L.line)}</p>
        <ul class="hf-fps" aria-label="What is on the table this level">${pills}</ul>
        ${lv === 2 ? level2Rules(pub.settings || {}) : ''}
        <ol class="hf-lvdots" aria-label="Level progress">${dots}</ol>
      </div></section>`;
    return wrap('hf-brief', 'hf-brief', `${card}<section class="hf-seatrow" aria-label="Seats">${seatCards}</section>`);
  }

  // ═════════════════════════════════════════════════ INTRADAY: the Fix-It Bazaar floor ═════════════════════════════════════════════════
  const SW_C = 2 * Math.PI * 86; // circumference of the stopwatch ring

  function stopwatch(pub) {
    const secs = GL.secsLeft(pub);
    S.bz.maxSecs = Math.max(S.bz.maxSecs, secs || 0, 1);
    const total = Math.max(S.bz.maxSecs, num(pub.settings && pub.settings.intradaySec, 60));
    const prog = secs == null ? 1 : clamp(secs / total, 0, 1);
    const low = secs != null && secs <= 10 && !pub.paused;
    const label = pub.paused ? 'PAUSED' : secs == null ? 'GATES OPEN' : low ? 'GATES CLOSING!' : 'GATES CLOSING';
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = (i * 6 * Math.PI) / 180, r1 = i % 5 ? 79 : 74, r2 = 83; return `M${(100 + r1 * Math.sin(a)).toFixed(1)} ${(100 - r1 * Math.cos(a)).toFixed(1)}L${(100 + r2 * Math.sin(a)).toFixed(1)} ${(100 - r2 * Math.cos(a)).toFixed(1)}`; }).join('');
    const hand = secs == null ? 0 : (total - secs) * 6;
    return `<div class="hf-sw${low ? ' is-low' : ''}${pub.paused ? ' is-paused' : ''}" data-sw role="timer" aria-label="Gates close in ${secs == null ? 'no set time' : GL.clock(secs)}">
      <svg viewBox="0 0 200 224" aria-hidden="true" focusable="false">
        <rect x="88" y="2" width="24" height="16" rx="4" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="2"/><rect x="82" y="14" width="36" height="9" rx="3" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="2"/>
        <g transform="rotate(42 100 116)"><rect x="92" y="2" width="16" height="22" rx="4" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="2"/></g><g transform="rotate(-42 100 116)"><rect x="92" y="2" width="16" height="22" rx="4" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="2"/></g>
        <circle cx="100" cy="116" r="98" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3"/><circle cx="100" cy="116" r="90" fill="#2a1d08" stroke="#4a3608" stroke-width="2"/>
        <circle cx="100" cy="116" r="86" fill="url(#gl-g-face-parch)"/>
        <g transform="translate(0 16)"><path d="${ticks}" stroke="#4a3714" stroke-width="2" stroke-linecap="round" fill="none"/>
          <circle class="hf-sw-ring" cx="100" cy="100" r="86" fill="none" stroke-width="7" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="${SW_C.toFixed(1)}" stroke-dashoffset="${(SW_C * (1 - prog)).toFixed(1)}"/>
          <g class="hf-gears"><circle class="gear g1" cx="74" cy="92" r="21"/><circle class="gear g2" cx="124" cy="84" r="15"/><circle class="gear g3" cx="106" cy="118" r="11"/><circle class="gear-hub" cx="74" cy="92" r="5"/><circle class="gear-hub" cx="124" cy="84" r="4"/></g></g>
        <g class="hf-hand" data-hand style="transform:rotate(${hand.toFixed(1)}deg)"><path d="M100 116L100 36" stroke="#c4232f" stroke-width="3.2" stroke-linecap="round"/><path d="M100 116V132" stroke="#c4232f" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="116" r="7" fill="url(#gl-g-hub)" stroke="#4a3608" stroke-width="1.6"/></g>
      </svg>
      <span class="hf-sw-t" data-sw-t>${pub.paused ? '⏸ ' : ''}${secs == null ? '–:––' : GL.clock(secs)}</span>
      <span class="hf-sw-lab">${label}</span></div>`;
  }

  // radar warnings as satellite strips: the slot's sky tile + what is coming
  function radar(pub) {
    const ev = pub.events || [];
    const items = ev.slice(0, 3).map((e) => `<li class="hf-rd${e.revealed ? ' hit' : ''}" data-key="rd-${esc(e.id)}"><span class="hf-rd-sky">${A.sky(e.slot)}</span><span class="hf-rd-t"><i aria-hidden="true">${esc(e.icon || '📡')}</i><span>${esc(e.label)}</span></span></li>`).join('');
    const more = ev.length > 3 ? `<li class="hf-rd more">+ ${ev.length - 3} more warnings</li>` : '';
    const dish = '<span class="hf-dish" aria-hidden="true"><svg viewBox="0 0 48 48" focusable="false"><use href="#hf-dish"/></svg></span>';
    return `<section class="hf-radar" aria-label="Weather radar"><h3 class="hf-h">${dish}<span>Weather radar</span></h3>${ev.length ? `<ul>${items}${more}</ul>` : '<div class="hf-rd calm"><b>All clear</b><span>No weather warnings</span></div>'}</section>`;
  }

  function doneRow(pub) {
    const pls = (pub.players || []).filter((p) => !p.pending);
    const dn = pls.filter((p) => p.locked).length;
    const names = pls.length <= 10;
    const msz = pls.length <= 8 ? 'l' : pls.length <= 18 ? 'm' : 's';
    const items = pls.map((p) => `<li class="hf-dn${p.locked ? ' on' : ''}${p.connected ? '' : ' off'}" data-key="dn-${esc(p.id)}" title="${esc(p.name)}"><span class="hf-dn-m">${meeple(p.role, msz)}${p.locked ? '<i class="hf-lockb" aria-hidden="true">🔒</i>' : ''}</span>${names ? `<span class="hf-dn-n">${esc(p.name)}</span>` : ''}<span class="gl-sr">${esc(p.name)}: ${p.locked ? 'done trading' : 'still trading'}</span></li>`).join('');
    return `<section class="hf-done" aria-label="Who is done trading"><h3 class="hf-h"><span>Done trading</span><b>${dn}/${pls.length}</b></h3>${pls.length ? `<ul class="sz-${msz}">${items}</ul>` : '<div class="hf-dn-none">Waiting for players</div>'}</section>`;
  }

  // listings -> groups per slot; a seller's kind of cube: battery (household), the producer's own tech (solar / wind / gas), robot stall (FlexCo)
  function sellerKind(pub, l, s) {
    if (l.sellerId === 'flexco') return 'flex';
    // the engine publishes exactly what the brick is (battery | solar | wind | gas); fall back to a fleet-based guess for older servers
    if (l.tech === 'battery' || l.tech === 'solar' || l.tech === 'wind' || l.tech === 'gas') return l.tech;
    const a = (pub.actors || []).find((x) => x.id === l.sellerId);
    if (!a || a.role !== 'PRODUCER') return 'battery';
    const pr = ((pub.plans && pub.plans.prod) || []).find((x) => x.id === a.id);
    const f = pr && pr.fleet;
    if (f && num(f.solar && f.solar[s]) > 0) return 'solar';
    if (f && num(f.wind && f.wind[s]) > 0) return 'wind';
    return 'gas';
  }
  function roleOf(pub, id) {
    const a = (pub.actors || []).find((x) => x.id === id);
    return a ? a.role : 'PRODUCER';
  }
  const fixTech = (pub, s) => {
    const e = (pub.events || []).find((x) => x.slot === s && (x.tech === 'solar' || x.tech === 'wind'));
    return e ? e.tech : 'solar';
  };

  function offerGroups(pub, s) {
    const ls = (pub.listings || []).filter((l) => l.slot === s).sort((a, b) => a.price - b.price || String(a.seller).localeCompare(String(b.seller)));
    const groups = [];
    ls.forEach((l) => {
      const key = l.sellerId + '|' + l.price;
      let g = groups.find((x) => x.key === key);
      if (!g) { g = { key, id: l.sellerId, seller: l.seller, price: l.price, n: 0, kind: sellerKind(pub, l, s), ids: [] }; groups.push(g); }
      g.n++;
      g.ids.push(l.id);
    });
    return groups;
  }

  // one "stall" on the offers side: who sells it (meeple / robot), the cubes for sale, the price on a coin
  function offerRow(pub, g, isNew, big) {
    const flex = g.kind === 'flex';
    const who = flex ? '<span class="hf-robot" aria-hidden="true">🤖</span>' : meeple(roleOf(pub, g.id), big ? 'm' : 's');
    const nm = flex ? 'FlexCo' : cleanName(g.seller);
    const shown = Math.min(g.n, big ? 1 : 2);
    return `<li class="hf-of${isNew ? ' is-new' : ''}${flex ? ' is-flex' : ''}" data-key="of-${esc(g.key)}" role="group" aria-label="${esc(nm)} offers ${bricksTxt(g.n)} for €${g.price} each">
      <span class="hf-of-n" title="${esc(nm)}">${esc(nm)}</span><span class="hf-of-r"><span class="hf-of-who">${who}</span><span class="hf-of-c">${A.bricks(flex ? 'battery' : g.kind, shown, { size: 'm', decorative: true })}${g.n > shown ? `<b class="hf-x2">×${g.n}</b>` : ''}</span>${A.coin(g.price, { size: 'm', cls: 'hf-pc' })}</span></li>`;
  }

  function pileSize(total) {
    return total <= 2 ? 'xl' : total <= 4 ? 'l' : total <= 8 ? 'm' : total <= 14 ? 's' : 'xs';
  }

  function slotCol(pub, s, hl, isNewId) {
    const groups = offerGroups(pub, s);
    const MAXR = 4;
    const shown = groups.slice(0, MAXR);
    const hidden = groups.slice(MAXR).reduce((n, g) => n + g.n, 0);
    const open = Math.max(S.bz.open[s], hl);
    const fixed = Math.max(0, open - hl);
    const total = hl + fixed;
    const calm = hl > 10 ? 'calm' : '';
    const cap = 24;
    const crk = Math.min(hl, cap);
    const fx = Math.min(fixed, Math.max(0, cap - crk));
    const over = total - crk - fx;
    const tech = fixTech(pub, s);
    const cubes = A.bricks('cracked', crk, { size: 'l', decorative: true, cls: calm }) + Array.from({ length: fx }, (_, i) => {
      const pk = s + ':' + i;
      if (S.bz.fixedSeen && i >= S.bz.fixedSeen[s]) S.bz.pops.add(pk); // a cube that turned solid after this phase began: pop once, keep the class so a broadcast never cuts it short
      return A.brick(tech, { size: 'l', decorative: true, cls: 'hf-fixed' + (S.bz.pops.has(pk) ? ' hf-pop' : '') });
    }).join('');
    const stamp = hl > 0 ? `<span class="hf-stamp bad"><i aria-hidden="true">⚠</i>${hl} cracked</span>` : open > 0 ? '<span class="hf-stamp ok"><i aria-hidden="true">✓</i>All fixed</span>' : '<span class="hf-stamp ok"><i aria-hidden="true">✓</i>All good</span>';
    const status = hl > 0 ? `${bricksTxt(hl)} cracked` : open > 0 ? 'all fixed' : 'all good';
    const evs = (pub.events || []).filter((e) => e.slot === s);
    const ping = evs.length ? `<span class="hf-ping" role="img" aria-label="Radar warning: ${esc(evs.map((e) => e.label).join('; '))}"><i aria-hidden="true">${esc(evs[0].icon || '📡')}</i></span>` : '';
    const offN = groups.reduce((n, g) => n + g.n, 0);
    return `<div class="hf-col${hl > 0 ? ' has-holes' : ''}" data-key="col-${s}" data-hf-col="${s}" role="group" aria-label="${SLOTS[s]}: ${plural(offN, 'offer', 'offers')}, ${status}">
      <div class="hf-sky">${A.sky(s)}${ping}</div>
      <div class="hf-halves">
        <div class="hf-off"><span class="hf-sign plus"><b aria-hidden="true">+€</b><span>Offer</span></span>
          ${shown.length ? `<ul class="hf-offs sz-${shown.length <= 2 ? 'l' : shown.length === 3 ? 'm' : 's'}">${shown.map((g) => offerRow(pub, g, g.ids.some((id) => isNewId(id)), shown.length <= 2)).join('')}</ul>${hidden ? `<div class="hf-more">+ ${hidden} more</div>` : ''}` : `<div class="hf-empty">${A.brick('ghost', { size: 'l', decorative: true })}<span>No offers</span></div>`}</div>
        <div class="hf-rep"><span class="hf-sign minus"><b aria-hidden="true">−€</b><span>Needs repair</span></span>
          <div class="hf-pile sz-${pileSize(crk + fx)}${total ? '' : ' none'}" aria-hidden="true">${total ? cubes : '<span class="hf-okmark">✓</span>'}${over > 0 ? `<b class="hf-x2">+${over}</b>` : ''}</div></div>
      </div>
      <div class="hf-stampw">${stamp}</div></div>`;
  }

  function intraday(pub, H) {
    sync(H);
    const bz = S.bz;
    const holes = (pub.holes || [0, 0, 0, 0]).map((v) => num(v));
    // listing diff (once per pub object): which listings vanished = trades / cancellations; which are new = pop-in
    const cur = new Set((pub.listings || []).map((l) => l.id));
    if (bz.pub !== pub) {
      if (bz.ids) {
        (bz.prevList || []).forEach((l) => { if (!cur.has(l.id)) { bz.gone.push({ slot: l.slot, price: l.price, seller: l.seller, sellerId: l.sellerId, kind: sellerKind(bz.prevPub, l, l.slot), at: Date.now() }); } });
        bz.gone = bz.gone.slice(-20);
      }
      bz.newSet = new Set();
      if (bz.seen) (pub.listings || []).forEach((l) => { if (!bz.seen.has(l.id)) bz.newSet.add(l.id); });
      bz.seen = new Set([...(bz.seen || []), ...cur]);
      bz.ids = cur;
      bz.prevList = (pub.listings || []).slice();
      bz.prevPub = pub;
      bz.pub = pub;
      for (let s = 0; s < 4; s++) bz.open[s] = Math.max(bz.open[s], holes[s] + bz.fixed[s]);
    }
    const isNewId = (id) => !!(bz.newSet && bz.newSet.has(id));
    if (!bz.fixedSeen) bz.fixedSeen = [0, 1, 2, 3].map((s) => Math.max(0, bz.open[s] - holes[s])); // first render of this phase: nothing "just got fixed"
    const cols = [0, 1, 2, 3].map((s) => slotCol(pub, s, holes[s], isNewId)).join('');
    bz.fixedSeen = [0, 1, 2, 3].map((s) => Math.max(bz.fixedSeen[s], Math.max(0, bz.open[s] - holes[s])));
    const totalHoles = holes.reduce((a, b) => a + b, 0);
    const coach = totalHoles > 0 ? 'Red cracks are broken promises. Buy a purple brick to mend them!' : 'Nothing is cracked right now. Spare bricks can still be sold for coins.';
    return wrap('hf-bazaar', 'hf-bz', `
      <div class="hf-ribbonbar"><div class="hf-banner" aria-live="polite" aria-atomic="true"><b>Fix-It Bazaar</b><span>${esc(coach)}</span></div></div>
      <div class="hf-band">${radar(pub)}${stopwatch(pub)}${doneRow(pub)}</div>
      <div class="hf-table gl-wood" aria-label="The bazaar table">${cols}<div class="hf-fxl" data-keep data-key="bz-fxl" aria-hidden="true"></div></div>`);
  }

  // trade: a coin flies from the buyer's side (needs repair, right) to the seller's side (offers, left), a SOLD! stamp slams down,
  // the sold cube hops across.  The cubes themselves update through the normal state render (the offer is gone, a cracked cube turns solid).
  function tradeFx(e, pub) {
    if (e.slot == null) return;
    const s = clamp(num(e.slot, 0), 0, 3);
    S.bz.fixed[s]++;
    S.bz.open[s] = Math.max(S.bz.open[s], num((pub.holes || [])[s]) + S.bz.fixed[s]);
    const col = document.querySelector(`#stage [data-hf-col="${s}"]`);
    const layer = document.querySelector('#stage .hf-fxl');
    if (!col || !layer) return;
    const gi = S.bz.gone.map((g, i) => ({ g, i })).filter((x) => x.g.slot === s && x.g.price === e.amount).pop();
    const gone = gi ? gi.g : null;
    const off = col.querySelector('.hf-off');
    const rep = col.querySelector('.hf-rep');
    const lr = layer.getBoundingClientRect();
    const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 120) }; };
    const po = off ? mid(off) : { x: lr.left + lr.width / 2, y: lr.top + lr.height / 2 };
    const pr = rep ? mid(rep) : po;
    const amt = num(e.amount, 0);
    try { GL.sfx.play('coin'); } catch (err) { /* sound is optional */ }
    if (GL.fx && GL.fx.coin) GL.fx.coin(pr, '€' + amt, null, { to: po });
    // the SOLD! stamp over the offers half
    const st = document.createElement('div');
    st.className = 'hf-sold';
    st.style.left = po.x - lr.left + 'px';
    st.style.top = po.y - lr.top + 'px';
    st.innerHTML = '<b>SOLD!</b><span></span>';
    st.lastChild.textContent = '€' + amt;
    layer.appendChild(st);
    setTimeout(() => st.remove(), 2200);
    // the cube hops from the offers side to the repair side
    if (gone && A.brick) {
      const fc = document.createElement('div');
      fc.className = 'hf-fly';
      fc.innerHTML = A.brick(gone.kind === 'flex' ? 'battery' : gone.kind, { size: 'm', decorative: true });
      fc.style.left = po.x - lr.left + 'px';
      fc.style.top = po.y - lr.top + 'px';
      fc.style.setProperty('--dx', pr.x - po.x + 'px');
      fc.style.setProperty('--dy', pr.y - po.y + 'px');
      layer.appendChild(fc);
      setTimeout(() => fc.remove(), 1400);
    }
    if (!reduced() && GL.fx && GL.fx.burst) GL.fx.burst(pr, 'good');
  }
  GL.host.events.on('ticker', (e) => {
    try {
      const H = GL.hostApp && GL.hostApp.H;
      const pub = H && H.pub;
      if (!e || e.kind !== 'trade' || !pub || pub.phase !== 'INTRADAY') return;
      tradeFx(e, pub);
    } catch (err) {
      console.error('[floor trade]', err);
    }
  });

  // the stopwatch digits + ring tick between state broadcasts (4x per second, 3 nodes; the shell does the same for the top bar)
  setInterval(() => {
    const H = GL.hostApp && GL.hostApp.H;
    const pub = H && H.pub;
    if (!pub || pub.phase !== 'INTRADAY') return;
    const sw = document.querySelector('#stage [data-sw]');
    if (!sw) return;
    const secs = GL.secsLeft(pub);
    const t = sw.querySelector('[data-sw-t]');
    const txt = (pub.paused ? '⏸ ' : '') + (secs == null ? '–:––' : GL.clock(secs));
    if (t && t.textContent !== txt) t.textContent = txt;
    const ring = sw.querySelector('.hf-sw-ring');
    const tot = Math.max(S.bz.maxSecs, num(pub.settings && pub.settings.intradaySec, 60), 1);
    if (ring && secs != null) ring.style.strokeDashoffset = (SW_C * (1 - clamp(secs / tot, 0, 1))).toFixed(1);
    const hand = sw.querySelector('[data-hand]');
    if (hand && secs != null) hand.style.transform = `rotate(${((tot - secs) * 6).toFixed(1)}deg)`;
  }, 250);

  // ═════════════════════════════════════════════════ GOPACS: the East-West map ═════════════════════════════════════════════════
  function cableState(x, cap) {
    const f = Math.abs(num(x.flow));
    const ov = num(x.overload);
    const rel = Math.min(num(x.relief), ov);
    const left = Math.max(0, ov - num(x.relief));
    const tripped = num(x.burst) > 0;
    return { f, ov, rel, left, cap, tripped, burst: num(x.burst), st: tripped ? 'tripped' : left > 0 ? 'over' : ov > 0 ? 'solved' : 'calm', west: num(x.flow) >= 0 };
  }
  function cells(c, mini) {
    const N = Math.max(c.cap, c.f, 1);
    let out = '';
    for (let i = 0; i < N; i++) {
      let k = 'free';
      if (i < Math.min(c.cap, c.f)) k = 'ok';
      else if (i >= c.cap && i < c.cap + c.rel) k = 'cool';
      else if (i >= c.cap + c.rel && i < c.f) k = 'hot';
      out += `<i class="c ${k}"></i>`;
    }
    return `<span class="hf-cells${mini ? ' mini' : ''}" style="--n:${N}">${out}</span>`;
  }

  function focusSlot(cs, pin) {
    if (pin >= 0 && pin < 4) return pin;
    let best = 0;
    const score = (c) => c.left * 1e6 + (c.tripped ? 5e5 : 0) + c.ov * 1e3 + c.f;
    cs.forEach((c, i) => { if (score(c) > score(cs[best])) best = i; });
    return best;
  }

  function gopacs(pub, H) {
    sync(H);
    const g = pub.gop || { slots: [], bounty: 0, total: 0, cap: 0 };
    const cap = num(g.cap);
    const cs = [0, 1, 2, 3].map((s) => cableState(g.slots[s] || {}, cap));
    const fs = focusSlot(cs, S.gop.pin);
    const c = cs[fs];
    const x = g.slots[fs] || {};
    const overAll = cs.filter((k) => k.st === 'over' || k.st === 'tripped');
    const solvedAll = cs.filter((k) => k.st === 'solved');
    const tooMany = overAll.reduce((n, k) => n + k.left, 0);
    const cut = cs.reduce((n, k) => n + k.burst, 0);
    const head = cs.some((k) => k.tripped)
      ? `<div class="hf-warn is-bad"><span class="hf-warn-ic" aria-hidden="true">💥</span><b>The cable tripped!</b><span>${plural(cut, 'brick was', 'bricks were')} cut off.</span></div>`
      : overAll.length
        ? `<div class="hf-warn is-bad"><span class="hf-warn-ic" aria-hidden="true">🔥</span><b>The cable will trip!</b><span>${plural(tooMany, 'brick is', 'bricks are')} too many. Pair up to cool it down.</span></div>`
        : solvedAll.length
          ? '<div class="hf-warn is-ok"><span class="hf-warn-ic" aria-hidden="true">✓</span><b>Cable cooled down</b><span>Every overload found its partner.</span></div>'
          : '<div class="hf-warn is-ok"><span class="hf-warn-ic" aria-hidden="true">✓</span><b>The cable is calm</b><span>Nothing to fix this time.</span></div>';
    const expLab = x.exporter === 'W' ? 'West' : 'East';
    const othLab = x.exporter === 'W' ? 'East' : 'West';
    const stWord = { over: 'OVERLOAD', solved: 'SOLVED', calm: 'CALM', tripped: 'TRIPPED' }[c.st];
    const stIc = { over: '🔥', solved: '✓', calm: '✓', tripped: '💥' }[c.st];
    const carry = Math.max(0, c.f - c.rel);
    const dirTxt = c.west ? 'East → West' : 'West → East';
    const bounty = eur(num(g.bounty));
    const spent = eur(num(pub.guardian && pub.guardian.spent));
    const pct = (c.cap / Math.max(c.cap, c.f, 1)) * 100;
    const hot = c.st === 'over' || c.st === 'tripped';
    const tube = `<div class="hf-cable st-${c.st} ${c.west ? 'to-w' : 'to-e'}" role="img" aria-label="${SLOTS[fs]} cable: carrying ${c.f} bricks, limit ${cap}, ${stWord.toLowerCase()}">
      <span class="hf-end w"><b aria-hidden="true">🏙️</b><span>West</span></span>
      <div class="hf-tubewrap">
        <div class="hf-fl" aria-hidden="true"><span class="hf-capflag" style="--p:${pct.toFixed(1)}%"><b>Limit ${c.cap}</b></span>${hot ? `<span class="hf-sparks" style="--p:${pct.toFixed(1)}%"><i></i><i></i><i></i></span>` : ''}</div>
        <div class="hf-tube"><div class="hf-tin">${cells(c, false)}</div><span class="hf-chev" aria-hidden="true"></span></div>
      </div>
      <span class="hf-end e"><b aria-hidden="true">🌅</b><span>East</span></span></div>`;
    const info = `<section class="hf-info st-${c.st}" aria-label="${SLOTS[fs]} in detail">
      <span class="hf-info-slot">${A.sky(fs)}</span>
      <div class="hf-hud-n" aria-hidden="true"><b>${c.st === 'solved' ? carry : c.f}</b><i>/</i><span>${cap}</span><small>bricks</small></div>
      <span class="hf-state st-${c.st}"><i aria-hidden="true">${stIc}</i>${stWord}${c.left > 0 ? ` +${c.left}` : ''}</span>
      <span class="hf-dir"><b aria-hidden="true">${c.west ? '⬅' : '➡'}</b> ${dirTxt}</span>
      <div class="hf-chips">${c.ov > 0 ? `<span class="hf-fchip"><b aria-hidden="true">🧽</b> ${expLab} soaked <b>${num(x.sponge)}</b></span><span class="hf-fchip"><b aria-hidden="true">💉</b> ${othLab} injected <b>${num(x.inject)}</b></span><span class="hf-fchip pair"><b aria-hidden="true">🤝</b> Pairs <b>${c.rel}/${c.ov}</b></span>` : '<span class="hf-fchip ok">Nothing to pair here</span>'}</div></section>`;
    const pills = cs.map((k, s) => {
      const w = { over: 'overloaded', solved: 'solved', calm: 'calm', tripped: 'tripped' }[k.st];
      return `<button type="button" class="hf-pill st-${k.st}${s === fs ? ' is-focus' : ''}" data-act="floor:focus" data-slot="${s}" aria-pressed="${s === fs}" aria-label="${SLOTS[s]}: ${k.f} of ${cap} bricks, ${w}. Show this slot">
        ${slotIc(s, 28)}<b class="hf-pill-n">${SLOTS[s]}</b>${cells(k, true)}<span class="hf-pill-v">${k.f}/${cap}</span><i class="hf-pill-g" aria-hidden="true">${k.st === 'over' ? '🔥' : k.st === 'tripped' ? '💥' : '✓'}</i></button>`;
    }).join('');
    const plates = `<div class="hf-plates"><div class="hf-plate2" role="group" aria-label="Cable bounty ${bounty} per brick"><span class="hf-pl-l">Cable bounty</span><span class="hf-pl-c">${A.coin(num(g.bounty), { size: 'l', cls: 'hf-bc' })}<span class="hf-pl-u">per brick</span></span></div>
      <div class="hf-plate2 spent" role="group" aria-label="Treasury spent ${spent}"><span class="hf-pl-l">Treasury spent</span><b>${spent}</b></div></div>`;
    return wrap('hf-map', 'hf-gp', `
      <div class="hf-gp-head">${plates}<div class="hf-live" aria-live="polite" aria-atomic="true">${head}</div></div>
      <div class="hf-map${tooMany ? ' is-hot' : ''}" role="group" aria-label="Map: West city and East countryside joined by one cable">
        <div class="hf-map-shade" aria-hidden="true"></div>
        <span class="hf-corner w" aria-hidden="true"><b>West</b><small>Randstad</small></span><span class="hf-corner e" aria-hidden="true"><b>East</b><small>Countryside</small></span>
        <div class="hf-fxl" data-keep data-key="gp-fxl" aria-hidden="true"><span class="hf-dot-e"></span><span class="hf-dot-w"></span><svg class="hf-arcs" viewBox="0 0 1000 560" preserveAspectRatio="none" focusable="false"></svg><div class="hf-toasts"></div></div>
        ${tube}
        <div class="hf-tray">${info}<div class="hf-pills" role="group" aria-label="Time of day">${pills}</div></div>
      </div>`);
  }
  GL.host.actions['floor:focus'] = { click(d) { const s = Number(d.slot); S.gop.pin = S.gop.pin === s ? -1 : clamp(s, 0, 3); } };
  GL.host.actions['floor:qrZoom'] = { click() { S.qrZoom = true; } };
  GL.host.actions['floor:qrClose'] = { click(d, H, e) { if (e && e.target && e.target.closest && e.target.closest('[data-act="floor:qrStay"]') && !e.target.closest('[data-act="floor:qrClose"]')) return false; S.qrZoom = false; } };
  GL.host.actions['floor:qrStay'] = { click() { return false; } };

  // paired relief: the golden arc between an East dot and a West dot, a toast, ding + coin (once per relief increase, never per broadcast)
  function pairFx(pub, s, d) {
    const layer = document.querySelector('#stage .hf-gp .hf-fxl');
    if (!layer) return;
    const g = pub.gop;
    const x = g.slots[s] || {};
    const svg = layer.querySelector('.hf-arcs');
    const toasts = layer.querySelector('.hf-toasts');
    try { GL.sfx.play('ding'); } catch (e) { /* optional */ }
    if (svg) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const k = 20 + s * 26; // each slot arches a little differently, so two pairs at once stay readable
      p.setAttribute('d', `M770 151C720 ${k} 280 ${k} 230 151`); // from the East dot to the West dot (both at 27 % of the map height)
      p.setAttribute('class', 'hf-arc' + (reduced() ? ' static' : ''));
      p.setAttribute('pathLength', '100');
      svg.appendChild(p);
      setTimeout(() => p.remove(), 2800);
    }
    if (toasts) {
      const t = document.createElement('div');
      t.className = 'hf-toast';
      const expLab = x.exporter === 'W' ? 'West' : 'East';
      const othLab = x.exporter === 'W' ? 'East' : 'West';
      t.innerHTML = `<b>Matched pair!</b><span class="r1"></span><span class="r2"></span>`;
      t.querySelector('.r1').textContent = `${SLOTS[s]}: ${plural(d, 'brick', 'bricks')} off the cable`;
      t.querySelector('.r2').textContent = `${expLab} soaked ${num(x.sponge)} · ${othLab} injected ${num(x.inject)}`;
      t.insertAdjacentHTML('afterbegin', A.coin('+' + eur(num(g.bounty)), { kind: 'plus', size: 'l', cls: 'hf-tc' }));
      toasts.appendChild(t);
      while (toasts.children.length > 2) toasts.removeChild(toasts.firstChild); // two at a time keeps the map and the info panel visible
      setTimeout(() => t.remove(), 3400);
    }
    if (GL.fx && GL.fx.coin && layer.getBoundingClientRect) {
      const r = layer.getBoundingClientRect();
      GL.fx.coin({ x: r.left + r.width * 0.5, y: r.top + r.height * 0.3 }, '+' + eur(num(g.bounty)), true);
    }
  }
  GL.onHostRender((stageEl, pub) => {
    try {
      if (pub.phase !== 'GOPACS' || !pub.gop || !stageEl || !stageEl.querySelector('.hf-gp')) return;
      const rel = (pub.gop.slots || []).map((x) => num(x.relief));
      if (!S.gop.rel || S.gop.seq !== S.seq) { S.gop.rel = rel.slice(); S.gop.seq = S.seq; return; } // first render of the phase: history is not news
      rel.forEach((v, s) => { if (v > S.gop.rel[s]) pairFx(pub, s, v - S.gop.rel[s]); });
      S.gop.rel = rel.slice();
    } catch (err) {
      console.error('[floor pair]', err);
    }
  });

  // ═════════════════════════════════════════════════ FINAL: podium ═════════════════════════════════════════════════
  const CF = ['#e0344a', '#ffd23a', '#35b45a', '#3b86e6', '#f08a24', '#8e4fd0', '#ee6fa8', '#22b8b0'];
  const confetti = () => `<div class="hf-confetti" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => `<i style="--x:${(i * 29 + 7) % 100}%;--d:${(((i * 7) % 11) * 0.22).toFixed(2)}s;--t:${(3.4 + ((i * 5) % 7) * 0.35).toFixed(2)}s;--c:${CF[i % CF.length]};--r:${(i * 47) % 360}deg;--w:${6 + (i % 4) * 2}px"></i>`).join('')}</div>`;
  const byRank = (a, b) => b.stars - a.stars || b.total - a.total;

  function finalStage(pub, H) {
    sync(H);
    const all = (pub.players || []).filter((p) => !p.pending).slice().sort(byRank);
    const n = all.length;
    const dens = n > 20 ? 'xl' : n > 9 ? 'l' : 'm';
    const stepOf = (p, i) => {
      if (!p) return `<div class="hf-step r${i + 1} empty"><div class="hf-who"><span class="hf-gm" aria-hidden="true">${A.meeple('#8c95a6', { size: 'l' })}</span><b class="hf-pn">—</b></div><div class="hf-block"><b aria-hidden="true">${i + 1}</b></div></div>`;
      const col = roleColor(p.role);
      const rank = GL.scoreRank(all, p, 'total');
      return `<div class="hf-step r${i + 1} is-click" role="button" tabindex="0" data-act="reveal:inspect" data-id="${esc(p.id)}" title="Inspect ${esc(p.name)}'s screen" data-key="st-${esc(p.id)}" aria-label="Place ${rank}: ${esc(p.name)}, ${p.stars} stars, ${esc(GL.signed(p.total))}">
        <div class="hf-who">${i === 0 ? '<svg class="hf-crown" viewBox="0 0 48 34" aria-hidden="true" focusable="false"><use href="#hf-crown"/></svg>' : ''}<span class="hf-gm" style="--rc:${col}">${A.meeple(col, { size: 'l', shadow: true })}</span>
          <b class="hf-pn" title="${esc(p.name)}">${esc(p.name)}</b><span class="hf-role" style="--rc:${col}">${(ROLE[p.role] || {}).icon || ''} ${ROLE_SHORT[p.role] || ''}</span>
          <span class="hf-ps">${star()}<b>${p.stars}</b></span>${A.coin(GL.signed(p.total), { kind: p.total < 0 ? 'minus' : 'plus', size: 'm', cls: 'hf-pc2' })}</div>
        <div class="hf-block"><b aria-hidden="true">${rank}</b></div></div>`;
    };
    const podium = `<section class="hf-podium" aria-label="Podium">${[1, 0, 2].map((i) => stepOf(all[i], i)).join('')}</section>`;
    const winners = ROLES.map((k) => {
      const w = all.filter((p) => p.role === k)[0];
      const col = roleColor(k);
      return `<article class="hf-win${w ? ' is-click' : ''}" ${w ? `role="button" tabindex="0" data-act="reveal:inspect" data-id="${esc(w.id)}" title="Inspect ${esc(w.name)}'s screen"` : ''} style="--rc:${col}" aria-label="Best ${esc(ROLE[k].name)}: ${w ? esc(w.name) : 'nobody'}"><span class="hf-win-m" aria-hidden="true">${w ? A.meeple(col, { size: 'm', shadow: true }) : A.meeple('#8c95a6', { size: 'm' })}</span>
        <div class="hf-win-t"><small>${ROLE[k].icon} Best ${ROLE_SHORT[k]}</small><b>${w ? esc(w.name) : 'A robot took this seat'}</b></div>
        ${w ? `<span class="hf-ps">${star()}<b>${w.stars}</b></span>` : ''}</article>`;
    }).join('');
    const rest = all.slice(3);
    const CAP = 12, CAPC = 8; // projector: ranks 4..15 (4..11 on a short screen); everybody is listed with stars in the side panel
    const chips = rest.slice(0, CAP).map((p, i) => `<li class="hf-rk is-click${i >= CAPC ? ' late' : ''}" role="button" tabindex="0" data-act="reveal:inspect" data-id="${esc(p.id)}" title="Inspect ${esc(p.name)}'s screen" data-key="rk-${esc(p.id)}"><b class="hf-rk-n">${GL.scoreRank(all, p, 'total')}</b>${meeple(p.role, 's')}<span class="hf-rk-t" title="${esc(p.name)}">${esc(p.name)}</span><span class="hf-rk-s">${star()}${p.stars}</span><span class="hf-rk-e">${esc(GL.signed(p.total))}</span></li>`).join('')
      + (rest.length > CAP ? `<li class="hf-rk-more big">+ ${rest.length - CAP} more players</li>` : '') + (rest.length > CAPC ? `<li class="hf-rk-more c">+ ${rest.length - CAPC} more players</li>` : '');
    const shelf = GL.host.reveal && typeof GL.host.reveal.cards === 'function' ? GL.host.reveal.cards(pub, H, { size: 's' }) : '';
    const pm = GL.host.reveal && typeof GL.host.reveal.playerModal === 'function' ? GL.host.reveal.playerModal(pub, H) : '';
    return wrap('hf-final', `hf-fin hf-d-${dens}${rest.length ? ' has-rest' : ''}${shelf ? ' has-shelf' : ''}`, `
      <header class="hf-fhero"><div class="hf-fttl"><span class="hf-kicker">The day is over</span><h1 class="hf-title gl-brass-text">The Podium</h1><p class="hf-sub">Stars first, then euros. Equal scores share a rank; the first three players are shown.</p>${all.length ? `<button type="button" class="btn sm" data-act="reveal:inspect" data-id="${esc(all[0].id)}" style="margin-top:8px">👤 Inspect Players</button>` : ''}</div>
        ${n ? podium : `<div class="hf-nopl"><b>Nobody played this time.</b><span>Press “Back to lobby” to start again.</span></div>`}${confetti()}</header>
      <div class="hf-fb"><section class="hf-wins" aria-label="Best of each role">${winners}</section>
        ${rest.length ? `<section class="hf-rest" aria-label="Everybody else"><h2 class="hf-h"><span>Everybody else</span><b>${rest.length}</b></h2><ol>${chips}</ol></section>` : ''}
        ${shelf ? `<div class="hf-shelf">${shelf}</div>` : ''}</div>${pm}`);
  }

  // ───────────────────────── registrations (merge, never replace) ─────────────────────────
  Object.assign(GL.host.stages, { LOBBY: lobby, BRIEF: brief, INTRADAY: intraday, GOPACS: gopacs, FINAL: finalStage });
})();
