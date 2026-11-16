// Host / projector screen: shows the shared market and gives the facilitator controls + a script.
(function () {
  const { esc, eur, signed, SLOTS, SLOT_ICON, ROLE, PHASE } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');
  const H = { pub: null, code: null, info: null, last: { stage: '', side: '', top: '' }, joinBase: null };
  let api;

  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

  const isEmbed = new URLSearchParams(location.search).get('embed') === '1';

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }

  function hostDialog({ title, message, inputDefault, confirmLabel = 'Confirm', onConfirm }) {
    const existing = document.getElementById('gl-modal');
    if (existing) existing.remove();
    const wrap = document.createElement('div');
    wrap.id = 'gl-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:100;background:rgba(4,8,20,.78);display:flex;align-items:center;justify-content:center;padding:16px;';
    wrap.innerHTML = `<div class="card col" style="max-width:440px;width:100%;border-color:var(--blue)">
      <h3>${esc(title)}</h3>
      ${message ? `<p class="mute" style="margin:0">${esc(message)}</p>` : ''}
      ${inputDefault !== undefined ? `<input id="gl-modal-in" value="${esc(inputDefault)}" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:1rem">` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:6px">
        <button class="btn small" id="gl-modal-cancel">Cancel</button>
        <button class="btn small primary" id="gl-modal-ok">${esc(confirmLabel)}</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('#gl-modal-in');
    if (inp) { inp.focus(); inp.select(); }
    const close = () => wrap.remove();
    wrap.querySelector('#gl-modal-cancel').onclick = close;
    wrap.querySelector('#gl-modal-ok').onclick = () => {
      const val = inp ? inp.value : true;
      close();
      onConfirm(val);
    };
    if (inp) {
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') wrap.querySelector('#gl-modal-ok').click();
        if (ev.key === 'Escape') close();
      });
    }
  }

  function hostKey() {
    const q = new URLSearchParams(location.search).get('key');
    if (q) { store.set('gl.hostkey', q); history.replaceState(null, '', location.pathname); }
    return store.get('gl.hostkey') || '';
  }

  async function loadInfo() {
    try { H.info = await (await fetch('/api/info')).json(); } catch { H.info = { lan: [], needsKey: false }; }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    H.joinBase = store.get('gl.base') || H.info.publicUrl || (local && H.info.lan[0]) || location.origin;
  }

  function startSession() {
    const saved = store.get('gl.host');
    if (saved) {
      try {
        const s = JSON.parse(saved);
        return api.send({ t: 'host:resume', code: s.code, hostToken: s.token });
      } catch {}
    }
    createRoom();
  }
  function createRoom() {
    const key = hostKey();
    if (H.info.needsKey && !key) {
      hostDialog({
        title: 'Host key required',
        message: 'This server is protected. Enter the host key to create a room:',
        inputDefault: '',
        confirmLabel: 'Create Room',
        onConfirm: (val) => {
          store.set('gl.hostkey', val || '');
          api.send({ t: 'host:create', key: val || '' });
        },
      });
      return;
    }
    api.send({ t: 'host:create', key });
  }

  loadInfo().then(() => {
    api = GL.connect({
      onStatus: (s) => connEl.classList.toggle('hide', s === 'online'),
      onOpen: startSession,
      onMessage: (m) => {
        if (m.t === 'host:ok') {
          H.code = m.code;
          store.set('gl.host', JSON.stringify({ code: m.code, token: m.hostToken }));
        } else if (m.t === 'state') {
          H.pub = m.pub;
          render();
        } else if (m.t === 'err') {
          if (m.gone) { store.del('gl.host'); createRoom(); }
          else if (m.fatal) { store.del('gl.hostkey'); root.innerHTML = `<div class="card" style="margin:40px"><h2>${esc(m.msg)}</h2><p>Reload the page to try again.</p></div>`; }
          else toast(m.msg);
        }
      },
    });
  });

  const joinUrl = () => `${H.joinBase.replace(/\/+$/, '')}/join/${H.code}`;
  const priceChip = (p) => `<span class="chip ${GL.priceClass(p)}">${GL.priceArrow(p)} €${p}</span>`;

  // ───────────────────────── stage views ─────────────────────────
  function lobby(pub) {
    const url = joinUrl();
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    pub.players.forEach((p) => counts[p.role]++);
    const st = pub.settings;
    const setRow = (label, key, step, unit) => `<div class="row"><span class="grow">${label}</span><button class="btn small" data-act="set" data-key="${key}" data-v="${st[key] - step}">−</button><b style="min-width:64px;text-align:center">${st[key]}${unit}</b><button class="btn small" data-act="set" data-key="${key}" data-v="${st[key] + step}">+</button></div>`;
    return `
    <div class="row wrap" style="align-items:flex-start;gap:24px">
      <div class="col" style="align-items:center">
        <div class="qr"><img alt="QR code to join" src="/api/qr?text=${encodeURIComponent(url)}"></div>
        <div class="mute">Scan with your phone camera</div>
      </div>
      <div class="col grow" style="min-width:300px">
        <div class="mute">Or open this page on your phone and type the code</div>
        <div class="bigcode" aria-label="Room code ${H.code}">${H.code}</div>
        <div style="font-size:1.3rem;font-weight:700;word-break:break-all">${esc(url.replace(/\/join\/.*/, ''))}</div>
        <div class="row wrap">${Object.entries(ROLE).map(([k, r]) => `<span class="pill" style="border-color:${r.color}">${r.icon} ${r.name}s: <b>${counts[k]}</b></span>`).join('')}</div>
        <button class="btn small" data-act="editurl" style="align-self:flex-start">🔧 Phones can't connect? Change the address</button>
      </div>
    </div>
    <div class="card col"><h3>Players (${pub.players.length}) <span class="mute" style="font-weight:400">· tap a role to change it</span></h3>
      <div class="pl-grid">${pub.players.map((p) => `<div class="pl"><div class="nm"><span class="dot ${p.connected ? 'on' : ''}"></span>${esc(p.name)}<button class="btn small" style="margin-left:auto;min-height:26px;padding:0 6px" data-act="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button></div>
        <button class="btn small" data-act="cycle" data-id="${p.id}" data-role="${p.role}" style="border-color:${ROLE[p.role].color}">${ROLE[p.role].icon} ${ROLE[p.role].name}</button></div>`).join('') || '<div class="mute">Waiting for players to scan the code…</div>'}</div>
      <div class="mute">Missing roles are played by robots 🤖, so even one phone works. Best with ~3 Households : 3 Producers : 1 Guardian.</div></div>
    <div class="card col"><h3>⏱ Timings</h3>
      ${setRow('Planning phase', 'planSec', 10, 's')}${setRow('Intraday phase', 'intradaySec', 10, 's')}${setRow('Grid congestion phase', 'gopacsSec', 10, 's')}${setRow('Live delivery per slot', 'liveSlotSec', 3, 's')}
      <label class="row"><input type="checkbox" data-act="auto" ${st.auto ? 'checked' : ''} style="width:22px;height:22px"> <span>Auto-advance when the timer ends or everyone is ready (turn off to step manually)</span></label></div>`;
  }

  function brief(pub) {
    const feats = {
      1: ['⚖️ Day-ahead auction (merit order)', '🌤 Perfect forecast'],
      2: ['⚖️ Day-ahead auction', '⚡ Live imbalance & 50 Hz', '⛈ Weather surprises'],
      3: ['⚖️ Day-ahead auction', '🛒 Intraday market', '⚡ Live imbalance', '📡 Weather radar'],
      4: ['⚖️ Day-ahead auction', '🛒 Intraday market', '⚡ Live imbalance', '🔌 Grid congestion & GOPACS'],
    }[pub.level];
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    pub.actors.forEach((a) => { if (!a.co) counts[a.role]++; });
    return `<div class="card col center" style="padding:30px"><div class="mute" style="font-size:1.2rem">LEVEL ${pub.level} OF 4</div><h1 style="font-size:3.2rem">${esc(pub.levelName)}</h1>
      <div class="row wrap" style="justify-content:center">${feats.map((f) => `<span class="pill" style="font-size:1.1rem">${f}</span>`).join('')}</div></div>
      <div class="buckets" style="grid-template-columns:repeat(3,1fr)">${Object.entries(ROLE).map(([k, r]) => `<div class="card col"><div style="font-size:2.4rem">${r.icon}</div><h3 style="color:${r.color}">${r.name}</h3><div class="mute">${esc(GL.COACH[k].BRIEF)}</div><b>${counts[k]} seat(s) · ${pub.actors.filter((a) => a.role === k && !a.human && !a.co).length} robot</b></div>`).join('')}</div>`;
  }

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

  function planStage(pub) {
    const pending = pub.players.filter((p) => !p.pending);
    return `${buckets(pub, false)}
      <div class="card"><h3 style="margin-bottom:8px">Who is ready? ${pending.filter((p) => p.locked).length}/${pending.length}</h3>
      <div class="pl-grid">${pending.map((p) => `<div class="pl ${p.locked ? 'locked' : ''}"><div class="nm">${p.locked ? '🔒' : '✏️'} ${esc(p.name)}</div><div class="mute">${ROLE[p.role].icon} ${ROLE[p.role].name}</div></div>`).join('')}</div></div>`;
  }

  function clearingStage(pub) {
    const g = pub.guardian;
    return `${buckets(pub, true)}${pub.level === 1 ? '<div class="card">🔮 Guardian predictions are scored on these prices.</div>' : ''}`;
  }

  function intradayStage(pub) {
    const ev = pub.events.map((e) => `<span class="pill" style="font-size:1.1rem;border-color:var(--amber)">📡 ${e.icon} ${SLOTS[e.slot]}: ${esc(e.label)}</span>`).join('');
    const cols = [0, 1, 2, 3].map((s) => {
      const hl = pub.holes ? pub.holes[s] : 0;
      const ls = pub.listings.filter((l) => l.slot === s).sort((a, b) => a.price - b.price);
      return `<div class="bucket">
        <div class="hd">${SLOT_ICON[s]} ${SLOTS[s]}</div>
        <div class="${hl > 0 ? 'hole' : 'solid'}" style="width:100%;text-align:center"><b>${hl > 0 ? '🚨 ' + hl + ' brick' + (hl > 1 ? 's' : '') + ' missing' : '✅ Balanced'}</b></div>
        <div class="col" style="width:100%">${ls.map((l) => `<div class="listing"><span>${esc(l.seller)}</span><div class="grow"></div><b>€${l.price}</b></div>`).join('') || '<div class="mute center">No offers</div>'}</div>
      </div>`;
    }).join('');
    const g = pub.guardian;
    return `<div class="row wrap">${ev || '<span class="pill">No radar warnings</span>'}</div><div class="buckets">${cols}</div>
      <div class="card"><b>Who is done trading?</b> ${pub.players.filter((p) => !p.pending).map((p) => `<span class="pill">${p.locked ? '🔒' : '✏️'} ${esc(p.name)}</span>`).join(' ')}</div>`;
  }

  function gopStage(pub) {
    const g = pub.gop;
    const rows = g.slots.map((x, s) => {
      const pct = Math.min(100, (Math.abs(x.flow) / (g.cap * 2)) * 100);
      const over = x.overload > 0 && x.relief < x.overload;
      return `<div class="card col"><div class="row"><b style="font-size:1.3rem">${SLOT_ICON[s]} ${SLOTS[s]}</b><div class="grow"></div>
        <span class="${over ? 'badc' : 'ok'}" style="font-weight:800">${over ? '🚨 ' + Math.abs(x.flow) + ' / ' + g.cap + ' BRICKS - PIPE OVERLOAD' : x.overload > 0 ? '✅ Solved' : '✔ ' + Math.abs(x.flow) + ' / ' + g.cap}</span></div>
        <div class="row mute"><span>🌅 East</span><div class="grow"></div><span>${x.flow >= 0 ? 'flow East → West ➜' : '⬅ flow West → East'}</span><div class="grow"></div><span>West 🌆</span></div>
        <div class="pipe ${over ? 'over' : ''}"><div class="fill" style="width:${pct}%"></div><div class="cap" style="left:50%"></div><div class="lbl">${Math.abs(x.flow)} / ${g.cap}</div></div>
        ${x.overload > 0 ? `<div class="row"><span>🧽 Soaked ${x.sponge}</span><span>💉 Injected ${x.inject}</span><span>Paired relief <b>${x.relief}/${x.overload}</b></span></div>` : ''}</div>`;
    }).join('');
    return `<div class="card row"><span style="font-size:1.4rem">💰 Guardian bounty <b>${eur(g.bounty)}</b> per brick</span><div class="grow"></div><span class="mute">Spent ${eur(pub.guardian.spent)}</span></div>${rows}`;
  }

  function liveStage(pub) {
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
      <div class="row wrap" style="justify-content:center">${ev}${lv.active ? `<span class="pill" style="font-size:1.2rem">Imbalance ${lv.startRes} → <b>${lv.res}</b></span>` : ''}</div>`;
  }

  function resultsStage(pub, final) {
    const res = pub.results || {};
    const byRole = (role) => Object.entries(res).filter(([, r]) => r.role === role && !(pub.actors.find((a) => a.id === r.id) || {}).co);
    const cols = Object.keys(ROLE).map((role) => {
      const list = Object.entries(res).map(([id, r]) => ({ id, ...r })).filter((r) => r.role === role && !(pub.actors.find((a) => a.id === r.id) || {}).co).sort((a, b) => b.stars - a.stars || b.net - a.net);
      return `<div class="card col"><h3 style="color:${ROLE[role].color}">${ROLE[role].icon} ${ROLE[role].name}s</h3>${list.map((r, i) => {
        const pl = pub.players.find((p) => p.id === r.id);
        return `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span class="grow">${esc(r.name)}</span><span class="stars" style="font-size:1.2rem;letter-spacing:0">${'⭐'.repeat(r.stars) || '–'}</span><b class="${r.net < 0 ? 'p-high' : 'p-low'}">${signed(r.net)}</b>${pl ? `<span class="mute">Σ ${signed(pl.total)}</span>` : ''}</div><div class="mute" style="font-size:.85rem">${esc(r.headline)}</div>`;
      }).join('') || '<div class="mute">–</div>'}</div>`;
    }).join('');
    const all = pub.players.filter((p) => !p.pending).slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const podium = `<div class="card"><h3>🏆 Overall (stars, then €)</h3><table class="board"><tbody>${all.map((p, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${ROLE[p.role].icon} ${esc(p.name)}</td><td class="num">⭐ ${p.stars}</td><td class="num">${signed(p.total)}</td></tr>`).join('')}</tbody></table></div>`;
    const grid = pub.level >= 2 ? `<div class="card row wrap"><b>🌍 Grid health</b><span class="pill">Blackouts: ${pub.guardian.blackouts}</span><span class="pill">Reserve & bounty spend: ${eur(pub.guardian.spent)}</span></div>` : '';
    return `${final ? '<div class="card center"><h1 style="font-size:3rem">🏁 Final results</h1></div>' : ''}<div class="buckets" style="grid-template-columns:repeat(3,1fr)">${cols}</div>${grid}${podium}${final || pub.phase !== 'RESULTS' ? '' : buckets(pub, true)}`;
  }

  function stage(pub) {
    switch (pub.phase) {
      case 'LOBBY': return lobby(pub);
      case 'BRIEF': return brief(pub);
      case 'PLAN': return planStage(pub);
      case 'CLEARING': return clearingStage(pub);
      case 'INTRADAY': return intradayStage(pub);
      case 'GOPACS': return gopStage(pub);
      case 'LIVE': return liveStage(pub);
      case 'RESULTS': return resultsStage(pub, false);
      default: return resultsStage(pub, true);
    }
  }

  // ───────────────────────── side panel ─────────────────────────
  function side(pub) {
    const sc = pub.phase === 'LOBBY' ? GL.SCRIPT.LOBBY : pub.phase === 'FINAL' ? GL.SCRIPT.FINAL : (GL.SCRIPT[pub.level] || {})[pub.phase];
    const nextLabel = { LOBBY: '▶ START GAME', BRIEF: '▶ Start level', PLAN: '⏭ Close planning & clear market', CLEARING: 'Continue ▶', INTRADAY: '⏭ Close intraday', GOPACS: '⏭ Settle the grid', LIVE: '⏭ Skip this slot', RESULTS: pub.level >= 4 ? 'Final podium ▶' : `▶ Level ${pub.level + 1}`, FINAL: '↺ Back to lobby' }[pub.phase];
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

  function top(pub) {
    const secs = GL.secsLeft(pub);
    return `<div class="logo">⚡ GridLock Live</div>
      ${H.code ? `<div class="pill">Room <b style="letter-spacing:.2em;font-size:1.1rem">${H.code}</b></div><div class="pill mute" id="topurl">${esc(joinUrl().replace(/^https?:\/\//, ''))}</div>` : ''}
      <div class="lv">${[1, 2, 3, 4].map((l) => `<span class="${pub.level === l ? 'on' : pub.level > l || pub.phase === 'FINAL' ? 'done' : ''}">L${l}</span>`).join('')}</div>
      <div class="steps">${(pub.phases || []).map((p, i) => { const idx = pub.phases.indexOf(pub.phase); return `<span class="${p === pub.phase ? 'on' : i < idx ? 'past' : ''}">${PHASE[p]}</span>`; }).join('')}</div>
      <div class="grow"></div>
      ${isEmbed ? '' : `<a class="btn small" href="/" style="text-decoration:none">📱 Player Join</a><a class="btn small" href="/demo" style="text-decoration:none">🧪 Split Preview</a>`}
      <div class="timer ${secs != null && secs <= 5 && !pub.paused ? 'low' : ''}" id="tmr" style="font-size:2.2rem">${pub.paused ? '⏸ ' : ''}${secs != null ? GL.clock(secs) : ''}</div>`;
  }

  function render() {
    const pub = H.pub;
    if (!pub) return;
    if (!document.getElementById('stage')) {
      root.innerHTML = `<div class="h-wrap"><div class="h-top" id="top"></div><div class="h-body"><div class="h-stage" id="stage"></div><div class="h-side" id="side"></div></div></div>`;
      H.last = { stage: '', side: '', top: '' };
    }
    const parts = { top: top(pub), stage: stage(pub), side: side(pub) };
    for (const k of ['top', 'stage', 'side']) {
      if (parts[k] !== H.last[k]) {
        const el = document.getElementById(k);
        const sy = el.scrollTop;
        el.innerHTML = parts[k];
        el.scrollTop = sy;
        H.last[k] = parts[k];
        if (k === 'stage') GL.animateSeesaw(el);
      }
    }
  }

  setInterval(() => {
    const el = document.getElementById('tmr');
    if (el && H.pub) {
      const s = GL.secsLeft(H.pub);
      el.textContent = (H.pub.paused ? '⏸ ' : '') + (s != null ? GL.clock(s) : '');
      el.classList.toggle('low', s != null && s <= 5 && !H.pub.paused);
    }
  }, 250);

  // ───────────────────────── actions ─────────────────────────
  root.addEventListener('change', (e) => {
    if (e.target.dataset.act === 'auto') api.send({ t: 'h:setting', key: 'auto', value: e.target.checked });
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT') return;
    const d = b.dataset;
    switch (d.act) {
      case 'next': api.send({ t: 'h:next' }); break;
      case 'reset':
        hostDialog({
          title: 'Back to lobby?',
          message: 'Go back to the lobby and clear all scores?',
          confirmLabel: 'Reset to Lobby',
          onConfirm: () => api.send({ t: 'h:reset' }),
        });
        break;
      case 'pause': api.send({ t: 'h:pause', v: d.v === '1' }); break;
      case 'time': api.send({ t: 'h:time', sec: Number(d.sec) }); break;
      case 'level':
        hostDialog({
          title: `Jump to Level ${d.level}?`,
          message: 'Scores of the current level are kept.',
          confirmLabel: `Start Level ${d.level}`,
          onConfirm: () => api.send({ t: 'h:level', level: Number(d.level) }),
        });
        break;
      case 'restart':
        hostDialog({
          title: 'Replay this level?',
          message: 'Replay this level from the briefing?',
          confirmLabel: 'Replay Level',
          onConfirm: () => api.send({ t: 'h:restart' }),
        });
        break;
      case 'set': api.send({ t: 'h:setting', key: d.key, value: Number(d.v) }); break;
      case 'kick':
        hostDialog({
          title: 'Remove player?',
          message: 'Remove this player from the room? A bot will take over their seat.',
          confirmLabel: 'Remove',
          onConfirm: () => api.send({ t: 'h:kick', id: d.id }),
        });
        break;
      case 'cycle': {
        const order = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
        api.send({ t: 'h:role', id: d.id, role: order[(order.indexOf(d.role) + 1) % 3] });
        break;
      }
      case 'note':
        hostDialog({
          title: 'Announce to players',
          message: 'Send a message to the live cause & effect ticker:',
          inputDefault: '',
          confirmLabel: 'Send',
          onConfirm: (t) => { if (t && t.trim()) api.send({ t: 'h:note', text: t.trim() }); },
        });
        break;
      case 'editurl':
        hostDialog({
          title: 'Change public join address',
          message: 'Address phones should use (no trailing slash), e.g. http://192.168.1.20:3000',
          inputDefault: H.joinBase || '',
          confirmLabel: 'Update URL',
          onConfirm: (v) => {
            if (v && v.trim()) {
              H.joinBase = v.trim();
              store.set('gl.base', H.joinBase);
              H.last.stage = '';
              H.last.top = '';
              render();
            }
          },
        });
        break;
    }
  });
})();
