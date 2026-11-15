// Phone views shared by every role: join, lobby, brief, pending, results, final + the header and coach bubble.
// Registered as GL.views.common (owner: common). Each renderer takes ctx (see player.js) and returns an HTML string.
// These are the legacy renderers moved verbatim from player.js; they keep working until the common agent replaces them.
(function () {
  const GL = window.GL;
  const { esc, signed, ROLE } = GL;

  function join(ctx) {
    const { S } = ctx;
    const saved = ctx.store.get('gl.name') || '';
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

  function header(ctx) {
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

  function coach(ctx) {
    const { S, pub, me } = ctx;
    const key = pub.phase + ':' + pub.level;
    if (S.coachOff === key) return '';
    const txt = (GL.COACH[me.role] || {})[pub.phase];
    if (!txt) return '';
    return `<div class="coach" role="note"><span class="bubble-icon">💡</span><div>${esc(txt)}</div><button data-act="coachoff" aria-label="Hide tip">✕</button></div>`;
  }

  function lobby(ctx) {
    const { pub, me } = ctx;
    return `<div class="card col"><h2>You're in, ${esc(me.name)}! 🎉</h2><p class="mute">Pick your role. The host may re-balance the team.</p>
      <div class="role-pick">${Object.entries(ROLE).map(([k, r]) => `<button class="btn ${me.role === k ? 'sel' : ''}" data-act="role" data-role="${k}"><span style="font-size:1.8rem">${r.icon}</span><span><b>${r.name}</b><br><span class="mute" style="font-weight:400;font-size:.85rem">${{ HOUSEHOLD: 'Shift your car & laundry to cheap hours', PRODUCER: 'Commit gas, balance the grid, trade bricks', GUARDIAN: 'Keep 50 Hz, set bounties, spend reserves wisely' }[k]}</span></span></button>`).join('')}</div>
      <div class="center mute">${pub.players.length} player(s) connected · waiting for the host to start</div></div>`;
  }

  function brief(ctx) {
    const { pub, me } = ctx;
    const info = {
      1: ['Plan the whole day before it starts. The forecast is perfect.', '☀️ Cheap sun, 🔥 expensive gas'],
      2: ['New: the live grid. Weather can surprise you.', '⛈️ Cloud → short grid → 49.x Hz'],
      3: ['New: the Fix-It Bazaar. Repair holes before delivery.', '📡 Radar + 🛒 buy/sell bricks'],
      4: ['New: the cable crunch. The cable has a limit.', '🔌 East ⇄ West + 💰 cable bounty'],
    }[pub.level];
    return `<div class="card col center"><div class="mute">LEVEL ${pub.level}</div><h1>${esc(pub.levelName)}</h1><p>${info[0]}</p><div class="pill">${info[1]}</div></div>
      <div class="card col"><b>${ROLE[me.role].icon} You are the ${ROLE[me.role].name}</b><div>${esc(GL.COACH[me.role].BRIEF)}</div></div>
      <div class="center mute">Waiting for the host to start the level…</div>`;
  }

  function pending(ctx) {
    return `<div class="card col center"><h2>👋 You're in!</h2><p>The game is already running. You'll join as <b>${ROLE[ctx.me.role].name}</b> at the start of the next level.</p><p class="mute">Watch the big screen meanwhile.</p></div>`;
  }

  function results(ctx) {
    const { pub, me } = ctx;
    const r = pub.results && pub.results[me.id];
    if (!r) return '<div class="card center">Waiting for results…</div>';
    const peers = pub.players.filter((p) => p.role === me.role).sort((a, b) => b.total - a.total);
    const rank = peers.findIndex((p) => p.id === me.id) + 1;
    return `<div class="card col center"><div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= r.stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <h2>${esc(r.headline)}</h2>${r.notes.map((n) => `<div class="mute">${esc(n)}</div>`).join('')}
      <hr style="border-color:var(--line);width:100%"><div>This level <b class="${r.net < 0 ? 'p-high' : 'p-low'}">${signed(r.net)}</b></div>
      <div>Running total <b>${signed(me.total)}</b> · ⭐ ${me.stars}</div>
      <div class="pill">${ROLE[me.role].icon} Rank ${rank}/${peers.length} among ${ROLE[me.role].name}s</div></div>
      <div class="center mute">Waiting for the host to continue…</div>`;
  }

  function final(ctx) {
    const { pub, me } = ctx;
    const all = pub.players.slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const rank = all.findIndex((p) => p.id === me.id) + 1;
    return `<div class="card col center"><h1>🏁 Game over</h1><div class="stars">⭐ ${me.stars}</div><div>Total <b>${signed(me.total)}</b></div><div class="pill">Overall rank ${rank}/${all.length}</div></div>
      <div class="card col">${all.slice(0, 6).map((p, i) => `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span>${ROLE[p.role].icon} ${esc(p.name)}</span><div class="grow"></div><span>⭐ ${p.stars}</span></div>`).join('')}</div>`;
  }

  GL.views.common = Object.assign(GL.views.common || {}, { join, lobby, brief, pending, results, final, header, coach });
})();
