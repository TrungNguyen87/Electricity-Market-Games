// Phone client. Renders whatever the server says; the server is the single source of truth.
(function () {
  const { esc, eur, signed, SLOTS, SLOT_ICON, ROLE, PHASE } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');

  const S = { pub: null, me: null, id: null, code: null, sel: null, sellSlot: 2, moved: false, coachOff: null, lastHtml: '', prevNet: null, prevSlot: null, error: null, joined: false };
  let api;

  const urlParams = new URLSearchParams(location.search);
  const slotParam = urlParams.get('slot');
  const isEmbed = urlParams.get('embed') === '1';
  const keyPrefix = slotParam ? `gl.${slotParam}.` : 'gl.';
  const backingStore = slotParam ? sessionStorage : localStorage;

  const store = {
    get: (k) => { try { return backingStore.getItem(keyPrefix + k); } catch { return null; } },
    set: (k, v) => { try { backingStore.setItem(keyPrefix + k, v); } catch {} },
    del: (k) => { try { backingStore.removeItem(keyPrefix + k); } catch {} },
  };

  // ── room code from URL: /join/ABCD or ?room=ABCD ──
  const urlCode = (() => {
    const m = location.pathname.match(/\/join\/([A-Za-z]{4})/);
    const q = urlParams.get('room');
    return ((m && m[1]) || q || '').toUpperCase();
  })();
  S.code = urlCode || store.get('code') || '';

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
    if (navigator.vibrate) navigator.vibrate(60);
  }

  function join(name, code, role) {
    S.code = code.toUpperCase();
    store.set('code', S.code);
    store.set('name', name);
    const token = store.get('token.' + S.code);
    api.send({ t: 'join', code: S.code, name, token, role });
  }

  api = GL.connect({
    onStatus: (s) => connEl.classList.toggle('hide', s === 'online'),
    onOpen: () => {
      // auto-rejoin after reconnect / reload
      const token = S.code && store.get('token.' + S.code);
      if (token || S.joined) join(store.get('name') || 'Player', S.code);
      else render();
    },
    onMessage: (m) => {
      if (m.t === 'welcome') {
        S.id = m.id;
        S.joined = true;
        store.set('token.' + m.code, m.token);
        store.set('code', m.code);
        S.code = m.code;
        try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
      } else if (m.t === 'state') {
        S.pub = m.pub;
        S.me = m.me;
        S.error = null;
        sideEffects();
        render();
      } else if (m.t === 'err') {
        if (m.fatal) {
          S.error = m.msg;
          S.joined = false;
          if (m.gone) store.del('token.' + S.code);
          render();
        } else toast(m.msg);
      }
    },
  });

  function sideEffects() {
    const me = S.me;
    if (me && me.net != null) {
      if (S.prevNet != null && me.net !== S.prevNet && S.pub && ['INTRADAY', 'GOPACS', 'LIVE'].includes(S.pub.phase)) {
        const d = me.net - S.prevNet;
        if (Math.abs(d) >= 1) GL.floatText(signed(d), d > 0);
      }
      S.prevNet = me.net;
    }
    const lv = S.pub && S.pub.live;
    if (lv && lv.active && lv.slot !== S.prevSlot) {
      S.prevSlot = lv.slot;
      if (Math.abs(lv.res) >= 1 && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    }
    if (S.pub && S.pub.phase !== 'LIVE') S.prevSlot = null;
  }

  const send = (o) => api.send(o);

  // ───────────────────────── views ─────────────────────────
  function joinView() {
    const saved = store.get('name') || urlParams.get('name') || '';
    return `<div class="ph-main"><div class="card join-card col">
      <h1>⚡ GridLock Live</h1>
      <p class="mute">Join the multiplayer Dutch electricity market game. Enter the 4-letter code from the host screen.</p>
      ${S.error ? `<div class="badc" role="alert"><b>${esc(S.error)}</b></div>` : ''}
      <label class="mute" for="code">Room code</label>
      <input id="code" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" value="${esc(S.code)}" placeholder="ABCD">
      <label class="mute" for="name">Your name</label>
      <input id="name" maxlength="16" autocomplete="off" value="${esc(saved)}" placeholder="e.g. Sanne">
      <button class="btn primary big" data-act="join">Join game →</button>
    </div>
    ${isEmbed ? '' : `<div class="card col">
      <div class="mute" style="font-size:.9rem">Facilitator or testing on one screen?</div>
      <div class="row wrap">
        <a class="btn grow center" href="/host" style="text-decoration:none">🖥️ Open Host Screen</a>
        <a class="btn good grow center" href="/demo" style="text-decoration:none">🧪 Split View: Host + 2 Phones</a>
      </div>
    </div>`}
    </div>`;
  }

  function header() {
    const { pub, me } = S;
    const r = ROLE[me.role];
    const secs = GL.secsLeft(pub);
    return `<div class="ph-top">
      <div style="font-size:1.8rem">${r.icon}</div>
      <div><div class="who">${esc(me.name)}</div><div class="mute" style="font-size:.8rem">${r.name}${me.region ? ' · ' + (me.region === 'E' ? 'East' : 'West') : ''}</div></div>
      <div class="wallet"><div class="mute" style="font-size:.7rem">${pub.level ? 'Level ' + pub.level + ' · ' + esc(PHASE[pub.phase]) : esc(PHASE[pub.phase])}</div>
      <b class="${(me.net || 0) < 0 ? 'p-high' : 'p-low'}">${pub.level ? signed(me.net || 0) : ''}</b>
      <div id="tmr" class="timer ${secs != null && secs <= 5 ? 'low' : ''}" style="font-size:1rem">${secs != null ? GL.clock(secs) : ''}</div></div>
    </div>`;
  }

  function coach() {
    const { pub, me } = S;
    const key = pub.phase + ':' + pub.level;
    if (S.coachOff === key) return '';
    let txt = (GL.COACH[me.role] || {})[pub.phase];
    if (!txt) return '';
    return `<div class="coach" role="note"><span class="bubble-icon">💡</span><div>${esc(txt)}</div><button data-act="coachoff" aria-label="Hide tip">✕</button></div>`;
  }

  const priceChip = (p, extra = '') => `<span class="chip ${GL.priceClass(p)}">${GL.priceArrow(p)} €${p}${extra}</span>`;

  function eventsList(onlyKnown) {
    const ev = S.pub.events || [];
    if (!ev.length) return '';
    return `<div class="card col" style="border-color:var(--amber)"><b>📡 Weather radar</b>${ev.map((e) => `<div>${e.icon} <b>${SLOTS[e.slot]}</b>: ${esc(e.label)}</div>`).join('')}</div>`;
  }

  // ── HOUSEHOLD ──
  function hhPlan() {
    const { pub, me } = S;
    const m = pub.market;
    const sched = me.sched;
    const tokens = (s) => {
      let h = '';
      sched.ev.forEach((x, i) => { if (x === s) h += `<button class="token ${S.sel === 'ev' + i ? 'sel' : ''}" data-act="tok" data-id="ev${i}" aria-label="Electric car charge ${i + 1}">🚗</button>`; });
      if (sched.laundry === s) h += `<button class="token ${S.sel === 'laundry' ? 'sel' : ''}" data-act="tok" data-id="laundry" aria-label="Laundry">🧺</button>`;
      return h;
    };
    const hint = pub.level === 1 && !S.moved && !S.sel;
    const saved = me.naive > 0 ? Math.round(((me.naive - me.est) / me.naive) * 100) : 0;
    const slots = [0, 1, 2, 3].map((s) => `
      <div class="slot ${S.sel ? 'target' : ''} ${hint && s === 2 ? 'hint' : ''}" data-act="place" data-slot="${s}" role="button" aria-label="${SLOTS[s]}">
        <div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>
        ${priceChip(m.price[s])}
        <div class="token base" aria-hidden="true">🏠</div>
        ${tokens(s)}
        <div class="meter" style="width:90%"><i style="width:${(me.loads[s] / 3) * 100}%;${me.loads[s] >= 3 ? 'background:var(--amber)' : ''}"></i></div>
        <div class="fuse">${me.loads[s]}/3 🔌</div>
      </div>`).join('');
    return `
      <div class="row wrap"><span class="pill">🚗 EV 2/2 ✓</span><span class="pill">🧺 Laundry 1/1 ✓</span><span class="pill">🔋 Battery ${me.soc}/2</span></div>
      <div class="card col">
        <b>${S.sel ? '👆 Now tap the time you want' : hint ? '👆 Tap the 🚗, then tap the cheap ☀️ slot' : 'Tap an appliance, then a time slot'}</b>
        <div class="slotgrid">${slots}</div>
      </div>
      <div class="card col">
        <div class="row"><div>Your bill today<br><b style="font-size:1.8rem" class="${saved > 0 ? 'p-low' : 'p-high'}">${eur(me.est)}</b></div>
        <div class="grow"></div><div class="center mute">Old habit<br><b>${eur(me.naive)}</b></div>
        <div class="center">${saved >= 0 ? 'Saving' : 'Extra'}<br><b class="${saved > 0 ? 'p-low' : 'p-high'}">${Math.abs(saved)}%</b></div></div>
        <div class="meter"><i style="width:${Math.max(0, Math.min(100, saved))}%"></i></div>
        <div class="mute" style="font-size:.85rem">Prices move live as everybody else changes their plan.</div>
      </div>
      ${lockBtn()}`;
  }

  function lockBtn(label) {
    const { me } = S;
    return me.locked
      ? `<button class="btn big" data-act="unlock">✅ Locked in - tap to change</button>`
      : `<button class="btn good big" data-act="lock">${label || '🔒 I\'m done'}</button>`;
  }

  // ── PRODUCER ──
  function prodPlan() {
    const { pub, me } = S;
    const m = pub.market;
    const cards = [0, 1, 2, 3].map((s) => {
      const need = m.gasNeed[s];
      const acc = me.prov ? me.prov.acc.gas[s] : 0;
      const idle = Math.max(0, me.gas[s] - acc);
      const st = need > 0 ? `<span class="warnc">⚠ Market still needs +${need} gas → import ${priceChip(100)}</span>` : idle > 0 ? `<span class="badc">Idle standby: ${idle} × €20</span>` : `<span class="ok">✔ Covered</span>`;
      return `<div class="card col">
        <div class="row"><b>${SLOT_ICON[s]} ${SLOTS[s]}</b><div class="grow"></div>${priceChip(m.price[s])}</div>
        <div class="row wrap"><span>☀️ ${me.fleet.solar[s]}</span><span>🍃 ${me.fleet.wind[s]}</span><span class="mute">(always offered)</span><div class="grow"></div><span class="mute">Demand ${m.demand[s]}</span></div>
        <div class="row"><span>🔥 Gas</span><div class="grow"></div>
          <div class="stepper"><button data-act="gas" data-slot="${s}" data-d="-1" aria-label="Less gas">−</button><div class="val">${me.gas[s]}<span class="mute" style="font-size:.8rem">/${me.fleet.gas[s]}</span></div><button data-act="gas" data-slot="${s}" data-d="1" aria-label="More gas">+</button></div></div>
        <div class="statusline">${st}</div>
      </div>`;
    }).join('');
    return `
      <div class="row wrap"><span class="pill">Estimated profit <b class="${me.prov && me.prov.est < 0 ? 'p-high' : 'p-low'}">${eur(me.prov ? me.prov.est : 0)}</b></span><button class="btn small" data-act="autofit">⚙️ Auto-fit gas</button></div>
      ${cards}${lockBtn()}`;
  }

  // ── GUARDIAN ──
  function gdPlan() {
    const { pub, me } = S;
    const m = pub.market;
    if (pub.level === 1) {
      return `<div class="card col"><b>🔮 Which time of day will be the most expensive?</b>
        <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<button class="slot ${me.predict === s ? 'target' : ''}" data-act="predict" data-slot="${s}"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>${priceChip(m.price[s])}</button>`).join('')}</div>
        <div class="mute">Prices on the cards are live estimates that change as others plan. You are scored on the FINAL prices.</div></div>${lockBtn()}`;
    }
    return `<div class="card col"><b>🛡️ You are the Grid Guardian</b><p class="mute">Players are planning the day-ahead. Your job starts when delivery begins.</p>
      <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<div class="slot"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>${priceChip(m.price[s])}</div>`).join('')}</div></div>${lockBtn('👍 Ready')}`;
  }

  // ── CLEARING ──
  function clearingView() {
    const { pub, me } = S;
    const m = pub.market;
    const prices = `<div class="slotgrid">${[0, 1, 2, 3].map((s) => `<div class="slot" style="min-height:0"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>${priceChip(m.price[s])}${m.stacks[s].import ? '<div class="badc fuse">🚢 import!</div>' : ''}</div>`).join('')}</div>`;
    let body = '';
    if (me.role === 'HOUSEHOLD') {
      const saved = me.naive > 0 ? Math.round(((me.naive - me.est) / me.naive) * 100) : 0;
      body = `<div class="card col"><b>Your bill</b>${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span>${me.loads[s]} × €${m.price[s]} = <b>${eur(me.loads[s] * m.price[s])}</b></span></div>`).join('')}
        <hr style="border-color:var(--line);width:100%"><div class="row"><b>Total</b><div class="grow"></div><b>${eur(me.est)}</b></div><div class="${saved > 0 ? 'ok' : 'badc'}"><b>${saved > 0 ? '🎉 You saved ' + saved + '% vs your old habit!' : 'Same as your old habit - try shifting next time.'}</b></div></div>`;
    } else if (me.role === 'PRODUCER') {
      body = `<div class="card col"><b>Your promise (blueprint)</b>${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span>${GL.brick('solar', me.acc.solar[s])}${GL.brick('wind', me.acc.wind[s])}${GL.brick('gas', me.acc.gas[s])} <b>${me.accTotal[s]}</b> × €${m.price[s]}</span></div>`).join('')}
        <div class="row"><b>Day-ahead net</b><div class="grow"></div><b>${eur(me.net)}</b></div></div>`;
    } else {
      body = pub.level === 1 ? `<div class="card"><b>${me.predict == null ? 'No prediction made' : 'You predicted ' + SLOT_ICON[me.predict] + ' ' + SLOTS[me.predict]}</b><p class="mute">Peak price was ${priceChip(Math.max(...m.price))}</p></div>` : `<div class="card"><b>Prices are set.</b> Next: real-world delivery.</div>`;
    }
    return prices + body + `<div class="center mute">Waiting for the host…</div>`;
  }

  // ── INTRADAY ──
  function intradayView() {
    const { pub, me } = S;
    let h = eventsList();
    const L = pub.listings;
    if (me.role === 'PRODUCER') {
      h += [0, 1, 2, 3].map((s) => {
        const hole = me.holes[s];
        const mine = L.filter((l) => l.sellerId === me.id && l.slot === s);
        const buyable = L.filter((l) => l.slot === s && l.sellerId !== me.id).sort((a, b) => a.price - b.price);
        let top = hole > 0
          ? `<div class="hole"><b>🚨 ${hole} brick${hole > 1 ? 's' : ''} missing</b> · unfixed fee ≈ ${eur(hole * (pub.market.price[s] + 100))}</div>`
          : `<div class="solid"><b>✅ Balanced</b></div>`;
        const buy = hole > 0 ? (buyable.length ? buyable.map((l) => `<button class="btn warn" data-act="buy" data-id="${l.id}">Buy for €${l.price} <span style="font-weight:400">(${esc(l.seller)})</span></button>`).join('') : '<div class="mute">No offers yet…</div>') : '';
        const sell = me.spare[s] > 0 ? `<div class="mute">Spare: ${me.spare[s]} brick(s). Sell for:</div><div class="row wrap">${[30, 50, 70, 90, 110].map((p) => `<button class="btn small" data-act="list" data-slot="${s}" data-price="${p}">€${p}</button>`).join('')}</div>` : '';
        return `<div class="card col"><b>${SLOT_ICON[s]} ${SLOTS[s]}</b>${top}${buy}${sell}${mine.map((l) => `<div class="listing">Your offer €${l.price}<div class="grow"></div><button class="btn small bad" data-act="cancel" data-id="${l.id}">✕</button></div>`).join('')}</div>`;
      }).join('');
    } else if (me.role === 'HOUSEHOLD') {
      const mine = L.filter((l) => l.sellerId === me.id);
      h += `<div class="card col"><b>🔋 Sell battery power</b><div class="mute">Battery: ${me.soc}/2 bricks. Producers with holes may buy it.</div>
        <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<button class="slot ${S.sellSlot === s ? 'target' : ''}" style="min-height:0" data-act="sellslot" data-slot="${s}"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div></button>`).join('')}</div>
        <div class="row wrap">${[30, 50, 70, 90, 110].map((p) => `<button class="btn" ${me.soc - mine.length < 1 ? 'disabled' : ''} data-act="list" data-slot="${S.sellSlot}" data-price="${p}">€${p}</button>`).join('')}</div>
        ${mine.map((l) => `<div class="listing">${SLOT_ICON[l.slot]} ${SLOTS[l.slot]} · €${l.price}<div class="grow"></div><button class="btn small bad" data-act="cancel" data-id="${l.id}">✕</button></div>`).join('')}</div>`;
    } else {
      h += `<div class="card col"><b>🛡️ Pre-book backup reserve</b><div class="mute">€100 now vs €150 during live delivery. Spent so far: ${eur(me.spent || 0)}</div>
        ${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span class="pill">${me.reserve[s]} booked</span><button class="btn small" data-act="prebuy" data-slot="${s}" ${me.reserve[s] >= 2 ? 'disabled' : ''}>+ Book</button></div>`).join('')}</div>`;
    }
    return h + lockBtn('✅ Done trading');
  }

  // ── GOPACS ──
  function gopView() {
    const { pub, me } = S;
    const g = pub.gop;
    let h = `<div class="card col"><b>🔌 East ⇄ West cable (max ${g.cap} bricks)</b>${g.slots.map((x, s) => {
      const pct = Math.min(100, (Math.abs(x.flow) / (g.cap * 2)) * 100);
      return `<div><div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span class="${x.overload > 0 ? 'badc' : 'ok'}">${Math.abs(x.flow)}/${g.cap} ${x.overload > 0 ? '🚨 OVERLOAD ' + x.relief + '/' + x.overload + ' fixed' : '✔'}</span></div>
      <div class="pipe ${x.overload > 0 && x.relief < x.overload ? 'over' : ''}" style="height:20px"><div class="fill" style="width:${pct}%"></div><div class="cap" style="left:50%"></div></div></div>`;
    }).join('')}</div>`;
    if (me.role === 'GUARDIAN') {
      h += `<div class="card col"><b>💰 Bounty per brick: ${eur(g.bounty)}</b><div class="mute">Spent so far: ${eur(me.spent || 0)}. Aggregator bots join from €50 (half) and €80 (all).</div>
        <div class="row wrap">${[30, 60, 80, 100, 120].map((p) => `<button class="btn ${g.bounty === p ? 'primary' : ''}" data-act="bounty" data-v="${p}">€${p}</button>`).join('')}</div></div>`;
    } else {
      h += g.slots.map((x, s) => {
        if (x.overload <= 0) return '';
        const c = me.gopCaps[s];
        const label = c.side === 'sponge' ? '🧽 Soak up 1 brick' : '💉 Inject 1 brick';
        const why = c.side === 'sponge' ? (me.role === 'PRODUCER' ? 'curtail your renewables' : 'charge your battery') : me.role === 'PRODUCER' ? 'run committed spare gas' : 'discharge your battery';
        return `<div class="card col"><b>${SLOT_ICON[s]} ${SLOTS[s]} · you are in the ${me.region === 'E' ? 'East' : 'West'}</b><div class="mute">${why}</div>
          <button class="btn warn big" ${c.cap < 1 ? 'disabled' : ''} data-act="gop" data-slot="${s}">${label} → +${eur(g.bounty)}</button>
          ${c.cap < 1 ? '<div class="mute">Nothing available (or that side is already full).</div>' : ''}</div>`;
      }).join('');
    }
    return h + lockBtn('✅ Done');
  }

  // ── LIVE ──
  function liveView() {
    const { pub, me } = S;
    const lv = pub.live;
    let h = `<div class="slotgrid" style="grid-template-columns:repeat(4,1fr)">${[0, 1, 2, 3].map((s) => `<div class="slot ${lv.slot === s ? 'target' : ''}" style="min-height:0;${lv.slot === s ? 'animation:none' : ''}"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div></div>`).join('')}</div>`;
    h += `<div class="card">${GL.seesaw(lv.res, pub.counts.hh, lv.hz)}</div>`;
    const ev = (pub.events || []).filter((e) => e.slot === lv.slot && e.revealed);
    h += ev.map((e) => `<div class="card" style="border-color:var(--amber)">${e.icon} <b>${esc(e.label)}</b></div>`).join('');
    const up = lv.res < 0;
    if (!lv.active) h += `<div class="card center mute">Settling…</div>`;
    else if (Math.abs(lv.res) < 1) h += `<div class="card center ok"><b>🟢 Balanced - nothing to do.</b></div>`;
    else if (me.role === 'GUARDIAN') {
      const pre = me.reserve && me.reserve[lv.slot] > 0;
      h += `<button class="btn bad big" ${lv.reserveLeft < 1 ? 'disabled' : ''} data-act="reserve">🚀 Activate backup reserve<br><span style="font-size:.9rem;font-weight:500">${pre ? 'Pre-booked: free now' : 'Costs €150'} · ${lv.reserveLeft} left</span></button>`;
    } else {
      const price = pub.market.price[lv.slot];
      let label;
      if (me.role === 'PRODUCER') label = up ? `🔥 Ramp up gas +1<br><span style="font-size:.9rem;font-weight:500">Earn €${price + 100} (fuel −€90)</span>` : `✂️ Curtail surplus −1<br><span style="font-size:.9rem;font-weight:500">Earn €40</span>`;
      else label = up ? `🔋 Discharge battery +1<br><span style="font-size:.9rem;font-weight:500">Earn €${price + 100}</span>` : `🔌 Charge battery −1<br><span style="font-size:.9rem;font-weight:500">Earn €40</span>`;
      const cap = me.assistCap || 0;
      h += `<button class="btn ${up ? 'warn' : 'primary'} big" ${cap < 1 ? 'disabled' : ''} data-act="assist">${label}</button>`;
      if (cap < 1) h += `<div class="center mute">${me.role === 'PRODUCER' ? (up ? 'No committed spare gas left.' : 'You have no surplus to curtail.') : up ? 'Battery empty.' : 'Battery full.'}</div>`;
    }
    return h;
  }

  // ── RESULTS / FINAL ──
  function resultsView() {
    const { pub, me } = S;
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

  function finalView() {
    const { pub, me } = S;
    const all = pub.players.slice().sort((a, b) => b.stars - a.stars || b.total - a.total);
    const rank = all.findIndex((p) => p.id === me.id) + 1;
    return `<div class="card col center"><h1>🏁 Game over</h1><div class="stars">⭐ ${me.stars}</div><div>Total <b>${signed(me.total)}</b></div><div class="pill">Overall rank ${rank}/${all.length}</div></div>
      <div class="card col">${all.slice(0, 6).map((p, i) => `<div class="row"><b>${['🥇', '🥈', '🥉'][i] || i + 1 + '.'}</b><span>${ROLE[p.role].icon} ${esc(p.name)}</span><div class="grow"></div><span>⭐ ${p.stars}</span></div>`).join('')}</div>`;
  }

  function lobbyView() {
    const { pub, me } = S;
    return `<div class="card col"><h2>You're in, ${esc(me.name)}! 🎉</h2><p class="mute">Pick your role. The host may re-balance the team.</p>
      <div class="role-pick">${Object.entries(ROLE).map(([k, r]) => `<button class="btn ${me.role === k ? 'sel' : ''}" data-act="role" data-role="${k}"><span style="font-size:1.8rem">${r.icon}</span><span><b>${r.name}</b><br><span class="mute" style="font-weight:400;font-size:.85rem">${{ HOUSEHOLD: 'Shift your car & laundry to cheap hours', PRODUCER: 'Commit gas, balance the grid, trade bricks', GUARDIAN: 'Keep 50 Hz, set bounties, spend reserves wisely' }[k]}</span></span></button>`).join('')}</div>
      <div class="center mute">${pub.players.length} player(s) connected · waiting for the host to start</div></div>`;
  }

  function briefView() {
    const { pub, me } = S;
    const info = {
      1: ['Only the day-ahead market. The forecast is perfect.', '☀️ Cheap sun, 🔥 expensive gas'],
      2: ['New: live imbalance. Weather can surprise you.', '⛈️ Cloud → short grid → 49.x Hz'],
      3: ['New: intraday trading. Fix holes before delivery.', '📡 Radar + 🛒 buy/sell bricks'],
      4: ['New: grid congestion. The cable has a limit.', '🔌 East ⇄ West + 💰 GOPACS bounty'],
    }[pub.level];
    return `<div class="card col center"><div class="mute">LEVEL ${pub.level}</div><h1>${esc(pub.levelName)}</h1><p>${info[0]}</p><div class="pill">${info[1]}</div></div>
      <div class="card col"><b>${ROLE[me.role].icon} You are the ${ROLE[me.role].name}</b><div>${esc(GL.COACH[me.role].BRIEF)}</div></div>
      <div class="center mute">Waiting for the host to start the level…</div>`;
  }

  function pendingView() {
    return `<div class="card col center"><h2>👋 You're in!</h2><p>The game is already running. You'll join as <b>${ROLE[S.me.role].name}</b> at the start of the next level.</p><p class="mute">Watch the big screen meanwhile.</p></div>`;
  }

  // ───────────────────────── render ─────────────────────────
  function render() {
    let html;
    if (!S.pub || !S.me) {
      html = joinView();
    } else {
      const { pub, me } = S;
      let body;
      if (pub.phase === 'LOBBY') body = lobbyView();
      else if (me.pending) body = pendingView();
      else if (pub.phase === 'BRIEF') body = briefView();
      else if (pub.phase === 'PLAN') body = me.role === 'HOUSEHOLD' ? hhPlan() : me.role === 'PRODUCER' ? prodPlan() : gdPlan();
      else if (pub.phase === 'CLEARING') body = clearingView();
      else if (pub.phase === 'INTRADAY') body = intradayView();
      else if (pub.phase === 'GOPACS') body = gopView();
      else if (pub.phase === 'LIVE') body = liveView();
      else if (pub.phase === 'RESULTS') body = resultsView();
      else body = finalView();
      html = header() + `<div class="ph-main">${pub.paused ? '<div class="card center warnc"><b>⏸ Paused by host</b></div>' : ''}${body}</div>` + (me.pending || pub.phase === 'LOBBY' ? '' : coach());
    }
    if (html === S.lastHtml) return;
    // keep scroll + keep join inputs from being wiped while typing
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (typing && !S.pub && !S.error) return;
    const y = window.scrollY;
    root.innerHTML = html;
    window.scrollTo(0, y);
    S.lastHtml = html;
    GL.animateSeesaw(root);
  }

  setInterval(() => {
    const el = document.getElementById('tmr');
    if (el && S.pub) {
      const s = GL.secsLeft(S.pub);
      el.textContent = s != null ? GL.clock(s) : '';
      el.classList.toggle('low', s != null && s <= 5 && !S.pub.paused);
    }
  }, 250);

  // ───────────────────────── actions ─────────────────────────
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const d = b.dataset;
    const me = S.me;
    switch (d.act) {
      case 'join': {
        const code = (document.getElementById('code').value || '').trim().toUpperCase();
        const name = (document.getElementById('name').value || '').trim();
        if (code.length !== 4) return toast('Enter the 4-letter room code');
        if (!name) return toast('Please enter your name');
        S.error = null;
        join(name, code);
        break;
      }
      case 'role': send({ t: 'role', role: d.role }); break;
      case 'coachoff': S.coachOff = S.pub.phase + ':' + S.pub.level; S.lastHtml = ''; render(); break;
      case 'tok': S.sel = S.sel === d.id ? null : d.id; S.lastHtml = ''; render(); break;
      case 'place': {
        if (!S.sel || !me.sched) return;
        const s = Number(d.slot);
        let ev = me.sched.ev.slice();
        let laundry = me.sched.laundry;
        if (S.sel === 'laundry') laundry = s;
        else {
          const i = Number(S.sel.slice(2));
          const j = 1 - i;
          if (ev[j] === s) ev[j] = ev[i]; // swap
          ev[i] = s;
        }
        S.sel = null;
        S.moved = true;
        send({ t: 'sched', ev0: ev[0], ev1: ev[1], laundry });
        break;
      }
      case 'gas': send({ t: 'gas', slot: Number(d.slot), n: me.gas[Number(d.slot)] + Number(d.d) }); break;
      case 'autofit': send({ t: 'autofit' }); break;
      case 'predict': send({ t: 'predict', slot: Number(d.slot) }); break;
      case 'lock': send({ t: 'lock', v: true }); break;
      case 'unlock': send({ t: 'lock', v: false }); break;
      case 'sellslot': S.sellSlot = Number(d.slot); S.lastHtml = ''; render(); break;
      case 'list': send({ t: 'list', slot: Number(d.slot), price: Number(d.price) }); break;
      case 'cancel': send({ t: 'cancel', id: d.id }); break;
      case 'buy': send({ t: 'buy', id: d.id }); break;
      case 'prebuy': send({ t: 'prebuy', slot: Number(d.slot) }); break;
      case 'bounty': send({ t: 'bounty', v: Number(d.v) }); break;
      case 'gop': send({ t: 'gop', slot: Number(d.slot) }); break;
      case 'assist': send({ t: 'assist' }); break;
      case 'reserve': send({ t: 'reserve' }); break;
    }
  });

  // Enter submits the join form
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      const b = root.querySelector('[data-act="join"]');
      if (b) b.click();
    }
  });
})();
