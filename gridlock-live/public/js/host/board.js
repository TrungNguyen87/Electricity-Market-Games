// Host "tabletop" stages: PLAN, CLEARING, LIVE + the buckets (glass towers), the top bar and the side panel.
// Registered into GL.host.stages / GL.host.top / GL.host.side (owner: host-board). Legacy renderers moved verbatim
// from host.js; every stage is (pub, H) -> html string. H = { pub, code, info, joinBase, joinUrl(), phaseEnteredAt, phaseSeq }.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;

  // the four glass buckets (also reused by RESULTS and the clearing screen)
  function buckets(pub, focusPeak) {
    const m = pub.market;
    const total = (st) => st.solar.off + st.wind.off + st.gas.off;
    const yMax = Math.max(6, ...m.stacks.map((st, s) => Math.max(m.demand[s], total(st) + st.import))) * 1.1;
    const pct = (n) => (n / yMax) * 100;
    const peak = Math.max(...m.price);
    const cols = [0, 1, 2, 3].map((s) => {
      const st = m.stacks[s];
      const ghost = (t) => st[t].off - st[t].acc;
      return `<div class="bucket ${focusPeak && m.price[s] === peak ? 'focus' : ''}">
        <div class="hd">${SLOT_ICON[s]} ${SLOTS[s]}</div>
        <div class="price ${GL.priceClass(m.price[s])}">${GL.priceArrow(m.price[s])} €${m.price[s]}</div>
        <div class="glass" role="img" aria-label="${SLOTS[s]} supply stack">
          <div class="b solar" style="height:${pct(st.solar.acc)}%"></div><div class="b wind" style="height:${pct(st.wind.acc)}%"></div>
          <div class="b gas" style="height:${pct(st.gas.acc)}%"></div><div class="b import" style="height:${pct(st.import)}%"></div>
          ${['solar', 'wind', 'gas'].map((t) => `<div class="b ghost" style="height:${pct(ghost(t))}%;${ghost(t) ? '' : 'border:0'}"></div>`).join('')}
          <div class="demand" style="bottom:${pct(m.demand[s])}%"><span>Demand ${m.demand[s]}</span></div>
        </div>
        <div class="need ${m.gasNeed[s] > 0 ? 'warnc' : 'ok'}">${m.stacks[s].import > 0 ? `🚢 ${m.stacks[s].import} imported!` : m.gasNeed[s] > 0 ? `⚠ needs +${m.gasNeed[s]} gas` : '✔ covered'}</div>
        ${focusPeak && m.price[s] === peak ? '<div class="pill">👑 Peak price</div>' : ''}
      </div>`;
    }).join('');
    return `<div class="buckets">${cols}</div>
      <div class="legend"><span><i style="background:var(--green)"></i>Solar €0</span><span><i style="background:var(--teal)"></i>Wind €10</span><span><i style="background:var(--orange)"></i>Gas €90</span><span><i style="background:var(--red)"></i>Import €100</span><span><i style="border:2px dashed var(--mute);background:none"></i>Offered, not needed</span><span>┄ Demand line</span></div>`;
  }
  GL.host.buckets = buckets;

  function plan(pub) {
    const pending = pub.players.filter((p) => !p.pending);
    return `${buckets(pub, false)}
      <div class="card"><h3 style="margin-bottom:8px">Who is ready? ${pending.filter((p) => p.locked).length}/${pending.length}</h3>
      <div class="pl-grid">${pending.map((p) => `<div class="pl ${p.locked ? 'locked' : ''}"><div class="nm">${p.locked ? '🔒' : '✏️'} ${esc(p.name)}</div><div class="mute">${ROLE[p.role].icon} ${ROLE[p.role].name}</div></div>`).join('')}</div></div>`;
  }

  function clearing(pub) {
    return `${buckets(pub, true)}${pub.level === 1 ? '<div class="card">🔮 Guardian predictions are scored on these prices.</div>' : ''}`;
  }

  function live(pub) {
    const lv = pub.live;
    const log = pub.slotLog;
    const ribbon = [0, 1, 2, 3].map((s) => {
      const l = log.find((x) => x.slot === s);
      const cur = lv.slot === s && lv.active;
      return `<div class="bucket ${cur ? 'focus' : ''}" style="min-height:0"><div class="hd">${SLOT_ICON[s]} ${SLOTS[s]}</div>
        ${l ? `<div class="${l.blackout ? 'badc' : Math.abs(l.hz - 50) > 0.15 ? 'warnc' : 'ok'}"><b>${l.blackout ? '🌑 BLACKOUT' : l.hz.toFixed(2) + ' Hz'}</b></div><div class="mute">fixes: ${l.assistUp + l.assistDown + l.reserve}</div>` : cur ? '<b class="warnc">LIVE</b>' : '<span class="mute">upcoming</span>'}</div>`;
    }).join('');
    const ev = pub.events.filter((e) => e.revealed && e.slot === lv.slot).map((e) => `<div class="pill" style="font-size:1.4rem;border-color:var(--amber)">${e.icon} ${esc(e.label)}</div>`).join('');
    return `<div class="buckets">${ribbon}</div>
      <div class="card" style="max-width:820px;margin:0 auto;width:100%">${GL.seesaw(lv.res, pub.counts.hh, lv.hz)}</div>
      <div class="row wrap" style="justify-content:center">${ev}${lv.active ? `<span class="pill" style="font-size:1.2rem">Out of balance ${lv.startRes} → <b>${lv.res}</b></span>` : ''}</div>`;
  }

  // ───────────────────────── side panel ─────────────────────────
  // facilitator script + controls + players + ticker. Shown on the projector: keep it jargon-free (js/content.js).
  function side(pub, H) {
    const sc = pub.phase === 'LOBBY' ? GL.SCRIPT.LOBBY : pub.phase === 'FINAL' ? GL.SCRIPT.FINAL : (GL.SCRIPT[pub.level] || {})[pub.phase];
    const nextLabel = { LOBBY: '▶ START GAME', BRIEF: '▶ Start level', PLAN: '⏭ Close planning & clear market', CLEARING: 'Continue ▶', INTRADAY: '⏭ Close the Fix-It Bazaar', GOPACS: '⏭ Settle the grid', LIVE: '⏭ Skip this slot', RESULTS: pub.level >= 4 ? 'Final podium ▶' : `▶ Level ${pub.level + 1}`, FINAL: '↺ Back to lobby' }[pub.phase];
    const fac = sc ? `<div class="card fac"><h3>🎙 Facilitator · ${esc(sc.title)}</h3>${(sc.say || []).map((t) => `<p>${esc(t)}</p>`).join('')}${sc.ask ? `<p class="ask">❓ ${esc(sc.ask)}</p>` : ''}${sc.tip ? `<div class="tip">💡 ${esc(sc.tip)}</div>` : ''}</div>` : '';
    const ctl = `<div class="card col">
      <button class="btn primary big" data-act="${pub.phase === 'FINAL' ? 'reset' : 'next'}">${nextLabel}</button>
      ${pub.phase !== 'LOBBY' && pub.phase !== 'FINAL' ? `<div class="ctl">
        <button class="btn small" data-act="pause" data-v="${pub.paused ? 0 : 1}">${pub.paused ? '▶ Resume' : '⏸ Pause'}</button>
        <button class="btn small" data-act="time" data-sec="30">+30 s</button><button class="btn small" data-act="time" data-sec="-10">−10 s</button>
        <button class="btn small" data-act="note">📣 Announce</button>
        <button class="btn small" data-act="restart">↺ Replay level</button></div>
        <div class="ctl">${[1, 2, 3, 4].map((l) => `<button class="btn small ${pub.level === l ? 'primary' : ''}" data-act="level" data-level="${l}">Level ${l}</button>`).join('')}</div>
        <label class="row mute"><input type="checkbox" data-act="auto" ${pub.settings.auto ? 'checked' : ''}> Auto-advance</label>` : ''}
    </div>`;
    const players = pub.phase === 'LOBBY' ? '' : `<div class="card col"><h3>Players (${pub.players.length})</h3><div class="ticker" style="max-height:170px">${pub.players.map((p) => `<div class="row"><span class="dot ${p.connected ? 'on' : ''}"></span>${ROLE[p.role].icon} ${esc(p.name)}${p.pending ? ' <span class="mute">(next level)</span>' : ''}<div class="grow"></div>${p.locked ? '🔒' : ''}<b>⭐${p.stars}</b></div>`).join('')}</div></div>`;
    const tick = `<div class="card col"><h3>📜 Cause &amp; effect</h3><div class="ticker">${pub.ticker.map((t) => `<div class="${t.sev}"><time>${t.t}</time>${t.icon} <b>${esc(t.actor)}</b> ${esc(t.text)}</div>`).join('') || '<span class="mute">Nothing yet</span>'}</div></div>`;
    return fac + ctl + players + tick;
  }

  // ───────────────────────── top bar ─────────────────────────
  function top(pub, H) {
    const secs = GL.secsLeft(pub);
    return `<div class="logo">⚡ GridLock Live</div>
      ${H.code ? `<div class="pill">Room <b style="letter-spacing:.2em;font-size:1.1rem">${H.code}</b></div><div class="pill mute" id="topurl">${esc(H.joinUrl().replace(/^https?:\/\//, ''))}</div>` : ''}
      <div class="lv">${[1, 2, 3, 4].map((l) => `<span class="${pub.level === l ? 'on' : pub.level > l || pub.phase === 'FINAL' ? 'done' : ''}">L${l}</span>`).join('')}</div>
      <div class="steps">${(pub.phases || []).map((p, i) => { const idx = pub.phases.indexOf(pub.phase); return `<span class="${p === pub.phase ? 'on' : i < idx ? 'past' : ''}">${GL.PHASE[p]}</span>`; }).join('')}</div>
      <div class="grow"></div><div class="timer ${secs != null && secs <= 5 && !pub.paused ? 'low' : ''}" id="tmr" style="font-size:2.2rem">${pub.paused ? '⏸ ' : ''}${secs != null ? GL.clock(secs) : ''}</div>`;
  }

  GL.host.stages.PLAN = plan;
  GL.host.stages.CLEARING = clearing;
  GL.host.stages.LIVE = live;
  GL.host.top = top;
  GL.host.side = side;
})();
