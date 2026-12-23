// The big screen before and after the levels: LOBBY (who plays what?), BRIEF (what is this level about?) and FINAL (the podium, masks off).
// Styles: css/host-floor.css (all .hf-*). Every stage is a pure function (pub, H) -> html, GL.morph patches it into #stage.
// Names of players always go through GL.esc().
(function () {
  const GL = window.GL;
  const A = GL.art;
  const P = GL.parts;
  const { esc, eur, ROLE } = GL;
  const SKY = ['night', 'morning', 'afternoon', 'evening'];
  const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const GREY = '#8c95a6';
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const color = (role) => (ROLE[role] || ROLE.HOUSEHOLD).color;
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const meeple = (role, size) => A.meeple(role ? color(role) : GREY, { size, shadow: true });
  const wrap = (key, inner, cls = '') => `<div class="hf-root ${key} ${cls}" data-key="${key}"><div class="hf-in">${inner}</div></div>`;

  // two drawings of our own: the corner of the level card and the crown
  const SPRITE = `<svg id="hf-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
    <symbol id="hf-orn" viewBox="0 0 80 80"><g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 58V14Q5 5 14 5H58" stroke="#5a4210" stroke-width="5"/><path d="M5 58V14Q5 5 14 5H58" stroke="#f3dc8e" stroke-width="2.2"/>
      <path d="M17 17h30M17 17v30" stroke="#8a6a22" stroke-width="2"/>
      <path d="M22 22c10 0 18-6 16-16M22 22c0 10-6 18-16 16" stroke="#8a6a22" stroke-width="2.4"/>
      <path d="M22 11l11 11-11 11-11-11Z" fill="#e8b93e" stroke="#5a4210" stroke-width="2.4"/><circle cx="22" cy="22" r="3.2" fill="#5a4210" stroke="none"/>
      <path d="M44 16c5 4 9 4 12 0M16 44c4 5 4 9 0 12" stroke="#c9a24a" stroke-width="2.2"/></g></symbol>
    <symbol id="hf-crown" viewBox="0 0 48 34"><path d="M4 30L1 8l12 10L24 2l11 16L47 8l-3 22Z" fill="#f4d27a" stroke="#5a4210" stroke-width="2.4" stroke-linejoin="round"/><path d="M6 30h36" stroke="#5a4210" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="12" r="2.6" fill="#e0344a" stroke="#5a4210" stroke-width="1.2"/></symbol>
  </defs></svg>`;
  const addSprite = () => document.getElementById('hf-sprite') || document.body.insertAdjacentHTML('afterbegin', SPRITE);
  if (document.body) addSprite();
  else document.addEventListener('DOMContentLoaded', addSprite);
  const orn = (cls) => `<svg class="hf-orn ${cls}" viewBox="0 0 80 80" aria-hidden="true" focusable="false"><use href="#hf-orn"/></svg>`;

  // ───────────── LOBBY ─────────────
  const CPU = { HOUSEHOLD: 'cpuHousehold', PRODUCER: 'cpuProducer', GUARDIAN: 'cpuGuardian' };
  const ROLE_IS = { HOUSEHOLD: 'A car, a washer and a battery', PRODUCER: 'Sun, wind and gas', GUARDIAN: 'Nothing but the grid' };
  let zoom = false; // the big QR code
  /** An address that only works inside one network: then the phones have to be on that network too. */
  const NOWHERE = /^(localhost|127\.|\[::1\])/i; // an address that only works on this computer itself
  const isLocal = (host) => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[|[\w-]+(:\d+)?$|[\w.-]+\.local\b)/i.test(host);

  const knob = (key, step, label, off) => `<button type="button" class="hf-knob" data-act="step" data-key="${key}" data-step="${step}" aria-label="${label}"${off ? ' disabled' : ''}>${step > 0 ? '+' : '−'}</button>`;
  /** A setting with two round buttons. */
  const stepper = (key, v, [lo, hi], label) => `<span class="hf-step2">${knob(key, -1, `${label}: less`, v <= lo)}<output>${v}</output>${knob(key, 1, `${label}: more`, v >= hi)}</span>`;
  const check = (st, key, title, text) => `<label class="hf-check"><input type="checkbox" data-act="setting" data-key="${key}"${st[key] ? ' checked' : ''}><span><b>${title}</b><small>${text}</small></span></label>`;

  function lobby(pub, H) {
    const url = H.joinUrl();
    const code = String(H.code || '····').toUpperCase();
    const st = pub.settings;
    const { players } = pub;
    const addr = esc(url.replace(/^https?:\/\//, '').replace(/\/join\/.*/, ''));
    const tiles = code.split('').map((c, i) => `<span class="hf-tile" style="--i:${i}">${esc(c)}</span>`).join('');
    const qr = (alt) => `<img alt="${alt}" src="/api/qr?text=${encodeURIComponent(url)}">`;
    const hero = `<header class="hf-hero">
      <div class="hf-hero-t"><h1 class="hf-title gl-brass-text">GridLock Live</h1>
        <p class="hf-sub">${pub.replayLevel ? `Level ${GL.levelNo(pub.replayLevel)} once more. You can change roles now.` : 'Four levels, one electricity grid. The richest player wins. If the lights stay on…'}</p>
        <div class="hf-hero-join"><div class="hf-code" role="img" aria-label="Room code ${esc(code.split('').join(' '))}">${tiles}</div>
          <div class="hf-addr"><span>On your phone, go to</span><b>${addr}</b><button type="button" class="hf-link" data-act="editurl">🔧 Other address</button>${NOWHERE.test(addr) ? '<small>⚠️ This computer has <b>no network</b> now. Phones can only come in when it is on the Wi-Fi.</small>' : isLocal(addr) ? '<small>📶 Phones need the <b>same Wi-Fi</b> as this computer, not 4G or 5G. The page does not open? Try “Other address”.</small>' : ''}</div></div></div>
      <button type="button" class="hf-qrcard" data-act="floor:qr" aria-label="Show the QR code big"><span class="hf-qr">${qr('QR code to join')}</span><b>Scan me 🔍</b></button></header>`;

    const roles = ROLES.map((k) => {
      const humans = players.filter((p) => p.role === k).length;
      const robots = st[CPU[k]];
      const shown = Math.min(humans, 9);
      const stack = Array.from({ length: shown }, () => meeple(k, 'm')).join('') + Array.from({ length: Math.min(robots, 9 - shown) }, () => meeple(null, 'm')).join('');
      return `<article class="hf-role" style="--rc:${color(k)}"><header><i aria-hidden="true">${ROLE[k].icon}</i><div><h3>${ROLE[k].name}</h3><p>${ROLE_IS[k]}</p></div><b>${humans}</b></header>
        <footer><div class="hf-stack" aria-hidden="true">${stack}</div><span title="Extra robots">+ 🤖</span>${stepper(CPU[k], robots, [0, k === 'GUARDIAN' ? 3 : 10], `Extra robots, ${ROLE[k].name}`)}</footer></article>`;
    }).join('');

    const seats = players.map((p) => `<li class="hf-seat${p.connected ? '' : ' is-off'}" data-key="seat-${esc(p.id)}" style="--rc:${color(p.role)}">${meeple(p.role, 's')}<b title="${esc(p.name)}">${esc(p.name)}</b>
        <button type="button" class="hf-chip" data-act="cycle" data-step="1" data-id="${esc(p.id)}" aria-label="${esc(p.name)} is a ${esc(ROLE[p.role].name)}. Click for another role">${ROLE[p.role].icon}</button>
        <button type="button" class="hf-x" data-act="kick" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button></li>`).join('');
    const pace = [[1.5, 'Calm'], [1, 'Normal'], [0.7, 'Fast']].map(([v, name]) => `<button type="button" data-act="set" data-key="pace" data-value="${v}" aria-pressed="${st.pace === v}" class="${st.pace === v ? 'is-on' : ''}">${name}</button>`).join('');
    const plate = `<aside class="hf-plate" aria-label="Settings"><h2>Settings</h2>
      <div class="hf-row"><span><b>Speed</b><small>Normal: about 50 minutes with talking</small></span><span class="hf-seg">${pace}</span></div>
      ${check(st, 'cards', '🃏 Secret cards', 'Play fair, play dirty, or bet on the dark')}
      ${check(st, 'allHomes', '🏠 Level 1: everybody has a home', 'Robots run the plants, so all learn the prices first')}
      ${check(st, 'auto', '⏩ Go on by itself', 'Off: the clock runs while players choose, and every result waits for you')}
      <div class="hf-row"><span><b>Most players</b></span>${stepper('maxPlayers', st.maxPlayers, [1, 30], 'Most players')}</div></aside>`;
    const big = zoom ? `<div class="gl-modal hf-qr-ov" role="dialog" aria-modal="true" aria-label="QR code" data-act="floor:qr"><div class="hf-qr-zoom"><span class="hf-qr">${qr('Large QR code to join')}</span><div class="hf-code">${tiles}</div><b>${addr}</b></div></div>` : '';
    return wrap('hf-lobby', `${hero}<section class="hf-roles" aria-label="Roles">${roles}</section>
      <div class="hf-lobby-b"><section class="hf-roster" aria-label="Players"><h2><span>Players <b>${players.length}</b></span><small>Click a role to change it</small></h2>
        ${players.length ? `<ul class="hf-seats">${seats}</ul>` : '<p class="hf-wait">Waiting for the first player…</p>'}</section>${plate}</div>${big}`, players.length > 21 ? 'is-full' : '');
  }

  // ───────────── BRIEF: small scenes made of the art pieces (in em, so they grow with the card) ─────────────
  function marketToy() {
    const col = (s, gas, wind, solar, wl) => `<div class="hf-market-col"><div class="hf-market-cyl"><div class="hf-market-bricks">${A.bricks('gas', gas, { size: 'xs', decorative: true })}${A.bricks('wind', wind, { size: 'xs', decorative: true })}${A.bricks('solar', solar, { size: 'xs', decorative: true })}</div><i class="hf-market-wl" style="bottom:${wl}em"></i></div>${A.icon(SKY[s], { size: 26 })}</div>`;
    return `<div class="hf-toy hf-market" role="img" aria-label="Four glass buckets filling with bricks">${col(0, 4, 2, 0, 9.6)}${col(1, 0, 2, 4, 8.4)}${col(2, 0, 2, 6, 10.4)}${col(3, 4, 2, 0, 9.6)}</div>`;
  }

  function balanceToy() {
    const cube = (k, x, y, s) => `<use href="#gl-b-${k}" x="${x}" y="${y}" width="${s * 0.84375}" height="${s}"/>`;
    return `<div class="hf-toy hf-balance" role="img" aria-label="A brass seesaw with bricks on both sides"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <ellipse cx="220" cy="296" rx="190" ry="20" fill="rgba(0,0,0,.28)"/>
      <path d="M140 292L168 252H272L300 292Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>
      <path d="M200 252V120H240V252Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>
      <g class="hf-balance-dial"><path d="M168 170A52 52 0 0 1 272 170Z" fill="#14203a" stroke="#4a3608" stroke-width="5"/><path d="M178 170A42 42 0 0 1 262 170" fill="none" stroke="#ff4d4d" stroke-width="8"/><path d="M190 170A30 30 0 0 1 250 170" fill="none" stroke="#ffc83d" stroke-width="8"/><path d="M203 170A17 17 0 0 1 237 170" fill="none" stroke="#35d07f" stroke-width="8"/><g class="hf-balance-needle"><path d="M217 170L220 126L223 170Z" fill="#f6e6b6" stroke="#2a1d05" stroke-width="1.4"/></g><circle cx="220" cy="170" r="9" fill="url(#gl-g-hub)" stroke="#4a3608" stroke-width="2"/></g>
      <g class="hf-balance-beam"><rect x="36" y="84" width="368" height="16" rx="8" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3"/><circle cx="220" cy="92" r="17" fill="url(#gl-g-hub)" stroke="#4a3608" stroke-width="3"/>
        <g class="hf-balance-pan l"><path d="M52 100L74 190M96 100L74 190" stroke="#c9a24a" stroke-width="3" fill="none"/><path d="M28 190H120Q116 214 74 214Q32 214 28 190Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/>${cube('solar', 38, 146, 44)}${cube('wind', 72, 148, 44)}${cube('solar', 54, 120, 44)}</g>
        <g class="hf-balance-pan r"><path d="M344 100L366 190M388 100L366 190" stroke="#c9a24a" stroke-width="3" fill="none"/><path d="M320 190H412Q408 214 366 214Q324 214 320 190Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="3" stroke-linejoin="round"/><g class="hf-dark">${cube('solar', 330, 146, 44)}${cube('solar', 364, 148, 44)}${cube('solar', 346, 120, 44)}</g></g></g></svg>
      <span class="hf-balance-hz">50 Hz</span></div>`;
  }

  function tradeToy() {
    const stripes = Array.from({ length: 8 }, (_, i) => `<path d="M${52 + i * 42} 52h42l${i < 4 ? -3 : 3} 56h-42Z" fill="${i % 2 ? '#f6ead0' : '#d8483d'}" stroke="#7a1f18" stroke-width="2" stroke-linejoin="round"/>`).join('');
    const scallops = Array.from({ length: 8 }, (_, i) => `<path d="M${49 + i * 42 + (i < 4 ? 0 : 6)} 108a21 21 0 0 0 42 0Z" fill="${i % 2 ? '#f6ead0' : '#d8483d'}" stroke="#7a1f18" stroke-width="2" stroke-linejoin="round"/>`).join('');
    const cube = (k, x, y, s) => `<use href="#gl-b-${k}" x="${x}" y="${y}" width="${s * 0.84375}" height="${s}"/>`;
    return `<div class="hf-toy hf-trade" role="img" aria-label="A market stall with a purple battery brick for sale and a cracked brick to repair"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <path d="M44 150V288M396 150V288" stroke="#5e3a1c" stroke-width="12" stroke-linecap="round"/>
      <rect x="64" y="124" width="312" height="100" fill="rgba(20,10,4,.55)"/>
      ${stripes}${scallops}<path d="M50 52H390" stroke="#7a1f18" stroke-width="5" stroke-linecap="round"/>
      <path d="M60 28L80 52M140 28L160 52M220 28L240 52M300 28L320 52M380 28L360 52" stroke="#c9a24a" stroke-width="2" fill="none"/>
      <g class="hf-trade-sign"><path d="M180 108V132M260 108V132" stroke="#c9a24a" stroke-width="3"/><rect x="170" y="128" width="100" height="36" rx="6" fill="#d5a86a" stroke="#5e3a1c" stroke-width="3"/></g>
      <rect x="28" y="230" width="384" height="26" rx="6" fill="#a8723f" stroke="#4c2e14" stroke-width="3"/><path d="M40 243h360" stroke="#74482a" stroke-width="2"/>
      <rect x="40" y="256" width="360" height="46" fill="#8a5a32" stroke="#4c2e14" stroke-width="3"/><path d="M130 256v46M220 256v46M310 256v46" stroke="#5e3a1c" stroke-width="2"/>
      <use href="#gl-meeple" x="186" y="168" width="40" height="44" style="color:#ffb020"/>
      <g class="hf-trade-on">${cube('battery', 62, 176, 54)}${cube('battery', 106, 190, 44)}${cube('battery', 84, 150, 44)}</g>
      <g class="hf-trade-off">${cube('cracked', 292, 178, 54)}${cube('cracked', 338, 190, 44)}</g>
      <g><ellipse cx="236" cy="226" rx="18" ry="6" fill="#b98621" stroke="#7a5410" stroke-width="2"/><ellipse cx="236" cy="219" rx="18" ry="6" fill="#e8c25c" stroke="#7a5410" stroke-width="2"/><ellipse cx="236" cy="212" rx="18" ry="6" fill="#f6d675" stroke="#7a5410" stroke-width="2"/></g></svg>
      <span class="hf-trade-t">FIX-IT</span></div>`;
  }

  function cableToy() {
    const bld = [[34, 112, 26, 70], [64, 96, 30, 86], [98, 118, 24, 64], [126, 104, 28, 78], [154, 124, 22, 58]]
      .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#7a5a4a" stroke="#2f2018" stroke-width="2.4"/>` + Array.from({ length: Math.floor(h / 16) }, (_, r) => `<rect x="${x + 5}" y="${y + 7 + r * 16}" width="5" height="6" fill="#ffd36a"/><rect x="${x + w - 11}" y="${y + 7 + r * 16}" width="5" height="6" fill="#ffd36a"/>`).join('')).join('');
    const turb = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V64" stroke="#f2f4f8" stroke-width="4" stroke-linecap="round"/><g class="gl-spin"><g stroke="#f2f4f8" stroke-width="4" stroke-linecap="round"><path d="M0 0L0-26M0 0L22 13M0 0L-22 13"/></g></g></g>`;
    const solar = [[318, 206], [350, 212], [334, 232]].map(([x, y]) => `<path d="M${x} ${y}l22-4 8 14-22 4Z" fill="#2f6fd0" stroke="#e8f0ff" stroke-width="1.6" stroke-linejoin="round"/>`).join('');
    return `<div class="hf-toy hf-cable" role="img" aria-label="A map: a busy city in the west, countryside with solar and wind in the east, one cable between them"><svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
      <path d="M0 214C60 196 130 236 190 220S300 190 440 214V330H0Z" fill="rgba(255,255,255,.1)"/>
      <path d="M12 270C10 200 24 130 40 98L180 86C196 110 206 168 200 214C190 250 150 282 100 288Z" fill="#a99f94" stroke="#2f2018" stroke-width="3" stroke-linejoin="round"/>${bld}
      <path d="M262 238C262 160 292 96 350 80C398 70 430 104 430 150V258C400 296 296 300 262 238Z" fill="#7cc04a" stroke="#2f5a1a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M284 262C316 250 340 258 372 246M276 210C310 196 346 202 380 186" stroke="#5a9a30" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${turb(318, 128, 1.1)}${turb(372, 112, .9)}${solar}
      <path d="M182 168C204 160 226 178 262 164" stroke="rgba(0,0,0,.5)" stroke-width="12" fill="none" stroke-linecap="round"/>
      <path class="hf-cable-cab" d="M182 168C204 160 226 178 262 164" stroke="#ff4a2a" stroke-width="8" fill="none" stroke-linecap="round"/><path class="gl-flow" d="M182 168C204 160 226 178 262 164" stroke="#fff3b0" stroke-width="4"/>
      <path d="M222 168V138M214 150h16" stroke="#2f2018" stroke-width="4" stroke-linecap="round"/>
      <path class="hf-cable-arc" d="M200 120C216 62 252 62 262 112" stroke="#ffd23a" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="6 9"/></svg>
      <span class="hf-cable-w">West</span><span class="hf-cable-e">East</span></div>`;
  }
  const TOYS = { market: marketToy, balance: balanceToy, trade: tradeToy, cable: cableToy };

  function brief(pub) {
    const lv = pub.level;
    const L = GL.LEVELS[lv];
    const no = `Level ${GL.levelNo(lv)} of ${GL.ORDER.length}`;
    const cards = ROLES.map((k) => {
      const here = pub.actors.filter((a) => a.role === k);
      const humans = here.filter((a) => a.human).length;
      const seats = [humans ? plural(humans, 'player') : '', here.length - humans ? plural(here.length - humans, 'robot') : ''].filter(Boolean).join(' + ');
      return `<article class="hf-job" style="--rc:${color(k)}"><header>${meeple(k, 'm')}<h3>${ROLE[k].name}</h3><small>${seats}</small></header>
        <p>${esc(L[k].goal)}</p><p class="hf-rival"><b>⚔️ Against you:</b> ${esc(GL.RIVALS[lv][k])}</p></article>`;
    }).join('');
    return wrap('hf-brief', `<section class="hf-card" aria-label="${no}: ${esc(L.name)}">${orn('tl')}${orn('tr')}${orn('bl')}${orn('br')}
        <div class="hf-card-art"><div class="hf-frame">${TOYS[lv]()}</div><p><b>${esc(L.toy)}</b> ${esc(L.toyText)}</p></div>
        <div class="hf-card-txt"><span class="hf-ribbon">${no}</span><h1>${esc(L.name)}</h1><p class="hf-blurb">${esc(L.intro)}</p>${P.who(lv)}</div></section>
      <section class="hf-jobs" aria-label="Who plays what">${cards}</section>${P.when(lv, 'is-row')}`);
  }

  // ───────────── FINAL: the richest player wins, and all masks come off ─────────────
  const CONFETTI = ['#e0344a', '#ffd23a', '#35b45a', '#3b86e6', '#f08a24', '#8e4fd0', '#ee6fa8', '#22b8b0'];
  const confetti = () => `<div class="hf-confetti" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => `<i style="--x:${(i * 29 + 7) % 100}%;--d:${(((i * 7) % 11) * 0.22).toFixed(2)}s;--t:${(3.4 + ((i * 5) % 7) * 0.35).toFixed(2)}s;--c:${CONFETTI[i % CONFETTI.length]};--r:${(i * 47) % 360}deg;--w:${6 + (i % 4) * 2}px"></i>`).join('')}</div>`;
  const levelsOf = (p) => GL.ORDER.filter((l) => p.byLevel[l]).map((l) => ({ no: GL.levelNo(l), ...p.byLevel[l] }));
  /** Which card did somebody play in every level? 🚨 = caught. */
  const masks = (p) => {
    const l = levelsOf(p).filter((x) => x.card && x.card.id);
    return l.length ? `<span class="hf-masks" role="img" aria-label="${esc(l.map((x) => `Level ${x.no}: ${GL.CARDS[x.card.id].name}${x.card.caught ? ', caught' : ''}`).join('. '))}">${l.map((x) => `<i class="${x.card.caught ? 'is-caught' : ''}">${GL.CARDS[x.card.id].icon}</i>`).join('')}</span>` : '';
  };

  function finalStage(pub) {
    const all = pub.players.filter((p) => !p.pending).sort((a, b) => b.bank - a.bank);
    const rank = (p) => GL.rankOf(all, p.id);
    const step = (p, i) => (p ? `<div class="hf-step r${i + 1}" data-key="st-${esc(p.id)}"><div class="hf-who">${i ? '' : '<svg class="hf-crown" viewBox="0 0 48 34" aria-hidden="true" focusable="false"><use href="#hf-crown"/></svg>'}${meeple(p.role, 'l')}<b title="${esc(p.name)}">${esc(p.name)}</b>${masks(p)}<strong>${eur(p.bank)}</strong>${p.secret ? `<small>${GL.signed(p.secret)} from cards</small>` : ''}</div><div class="hf-block"><b>${rank(p)}</b></div></div>` : `<div class="hf-step r${i + 1} is-empty"><div class="hf-block"><b>${i + 1}</b></div></div>`);

    const played = all.flatMap((p) => levelsOf(p).map((x) => ({ ...x, p })));
    const cards = played.filter((x) => x.card && x.card.id);
    const best = (list, value) => list.slice().sort((a, b) => value(b) - value(a))[0];
    const award = (icon, title, p, text) => (p ? `<article class="hf-award" style="--rc:${color(p.role)}"><i aria-hidden="true">${icon}</i><p><small>${title}</small><b>${esc(p.name)}</b><span>${text}</span></p></article>` : '');
    const ofRole = ROLES.map((k) => {
      const x = best(played.filter((y) => y.role === k), (y) => y.points);
      return x ? award(ROLE[k].icon, `Best ${ROLE[k].name}`, x.p, `${x.points} points in Level ${x.no}`) : '';
    });
    const honest = all.filter((p) => cards.some((x) => x.p === p) && cards.filter((x) => x.p === p).every((x) => x.card.id === 'fair'))[0];
    const free = all.map((p) => ({ p, n: sum(cards.filter((x) => x.p === p && !x.card.caught).map((x) => x.card.tricks)) }));
    const crook = best(free.filter((x) => x.n), (x) => x.n);
    const quiet = played.find((x) => x.card && x.card.hush && x.card.hush.length); // a Guardian with the dirty card: nobody could know this until now
    // the place in the list of the whole evening, and the place now that the money of the cards is counted
    const jump = best(all.map((p) => ({ p, from: GL.placeWithout(all, p.id), to: rank(p) })).filter((x) => x.from > x.to), (x) => x.from - x.to);
    const awards = [...ofRole, jump ? award('🎭', 'Biggest surprise', jump.p, `from place ${jump.from} to place ${jump.to}`) : '', quiet ? award('🤫', 'The secret of the hunt', quiet.p, `kept quiet about ${esc(quiet.card.hush[0])} in Level ${quiet.no}`) : '', honest ? award('😇', 'Richest honest player', honest, `always fair, ${eur(honest.bank)}`) : '', crook ? award('😈', 'Never got caught', crook.p, `${plural(crook.n, 'dirty trick')}. Really!`) : ''].join('');

    const kinds = Object.entries(pub.paid || {}).map(([id, x]) => ({ id, ...x })).filter((x) => x.n);
    const top = Math.max(...kinds.map((x) => x.avg));
    const paid = kinds.length > 1 ? `<section class="hf-paid" aria-label="What did every card pay?"><h2>What paid best?</h2>${kinds.map((x) => `<p class="${x.avg === top ? 'is-best' : ''}"><i aria-hidden="true">${GL.CARDS[x.id].icon}</i><span>${GL.CARDS[x.id].name}<small>${plural(x.n, 'time')}</small></span><b>${x.avg ? GL.signed(x.avg) : '€0'}</b></p>`).join('')}<small>Only the card, on average per level</small></section>` : '';
    const rest = all.slice(3);
    return wrap('hf-fin', `<header class="hf-fhero"><div class="hf-fttl"><h1 class="hf-title gl-brass-text">The podium</h1><p class="hf-sub">The richest player wins. And now the masks come off: all secret cards, and the money they brought.</p>${paid}</div>
        <section class="hf-podium" aria-label="Podium">${all.length ? [1, 0, 2].map((i) => step(all[i], i)).join('') : '<p class="hf-wait">Nobody played this time.</p>'}</section>${confetti()}</header>
      <section class="hf-awards" aria-label="Prizes">${awards}</section>
      ${rest.length ? `<section class="hf-rest" aria-label="Everybody else"><ol>${rest.map((p) => `<li data-key="rk-${esc(p.id)}"><b>${rank(p)}</b>${meeple(p.role, 'xs')}<span title="${esc(p.name)}">${esc(p.name)}</span>${masks(p)}<strong>${eur(p.bank)}</strong></li>`).join('')}</ol></section>` : ''}`, rest.length > 27 ? 'is-full is-over' : rest.length > 12 ? 'is-full' : '');
  }

  Object.assign(GL.host.stages, { LOBBY: lobby, BRIEF: brief, FINAL: finalStage });
  GL.host.actions['floor:qr'] = { click: () => void (zoom = !zoom) };
})();
