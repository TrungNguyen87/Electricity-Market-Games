// Shared helpers for the host screen and the player phones (GL basics + registries + legacy view helpers).
// Load order: common → content → morph → sfx → fx → art → (views / host stages) → shell.
(function () {
  const GL = (window.GL = window.GL || {});

  // URL flags (several players in one browser / embedding in the split-view demo page):
  //   ?slot=p1   isolate this page's storage (sessionStorage + 'gl.p1.*' keys) so two phones in one browser stay two players
  //   ?embed=1   the page is shown inside /demo: hide the facilitator navigation links
  //   ?name=Ann  pre-fill the join form
  GL.params = new URLSearchParams(location.search);
  GL.slot = (GL.params.get('slot') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  GL.embed = GL.params.get('embed') === '1';

  GL.SLOTS = ['Night', 'Morning', 'Afternoon', 'Evening'];
  GL.SLOT_ICON = ['🌙', '🌅', '☀️', '🌆'];
  GL.ROLE = {
    HOUSEHOLD: { icon: '🏠', name: 'Smart Household', color: '#4aa3ff' },
    PRODUCER: { icon: '⚡', name: 'Power Producer', color: '#ffb020' },
    GUARDIAN: { icon: '🛡️', name: 'Grid Guardian', color: '#35d07f' },
  };
  GL.TECH = {
    solar: { icon: '☀️', color: '#35d07f', name: 'Solar' },
    wind: { icon: '🍃', color: '#2dd4bf', name: 'Wind' },
    gas: { icon: '🔥', color: '#ff9f1c', name: 'Gas' },
    import: { icon: '🚢', color: '#ff5a5f', name: 'Import' },
  };

  GL.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  GL.eur = (n) => {
    n = Math.round(n || 0);
    return (n < 0 ? '−' : '') + '€' + Math.abs(n).toLocaleString('en-US');
  };
  GL.signed = (n) => {
    n = Math.round(n || 0);
    return (n > 0 ? '+' : n < 0 ? '−' : '±') + '€' + Math.abs(n).toLocaleString('en-US');
  };
  GL.priceClass = (p) => (p <= 10 ? 'p-low' : p < 100 ? 'p-mid' : 'p-high');
  GL.priceArrow = (p) => (p <= 10 ? '▼' : p < 100 ? '◆' : '▲');
  GL.scoreRank = (players, player, moneyKey) => 1 + players.filter((p) =>
    p.stars > player.stars || (p.stars === player.stars && p[moneyKey] > player[moneyKey])
  ).length;
  GL.marketRank = (players, player) => 1 + players.filter((p) => p.role === player.role && p.net > player.net).length;
  GL.frequencyPreview = (current, next) => {
    const angle = (hz) => Math.max(-90, Math.min(90, (hz - 50) * 180));
    return `<svg class="gl-frequency-preview" viewBox="0 0 100 60" aria-hidden="true"><path d="M8 50a42 42 0 0 1 84 0" fill="#f2e6c9" stroke="#674817" stroke-width="4"/><path d="M50 50V12" stroke="#21180a" stroke-width="3" transform="rotate(${angle(current)} 50 50)"/><path d="M50 50V12" stroke="#007fae" stroke-width="4" stroke-dasharray="4 2" transform="rotate(${angle(next)} 50 50)"/><circle cx="50" cy="50" r="4" fill="#674817"/><text x="50" y="58" text-anchor="middle" font-size="8" fill="#21180a">50 Hz</text></svg>`;
  };
  GL.marketBoard = (pub, role, mine) => {
    if (!pub || pub.level !== 2 || !Array.isArray(pub.marketRanks)) return '';
    const roles = role ? [role] : ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
    const groups = roles.map((r) => {
      const list = pub.marketRanks.filter((p) => p.role === r).slice().sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
      const shown = list.slice(0, 5);
      if (mine && list.some((p) => p.id === mine) && !shown.some((p) => p.id === mine)) shown.push(list.find((p) => p.id === mine));
      return `<div class="gl-market-group"><b>${GL.esc((GL.ROLE[r] || {}).name || r)}</b>${shown.map((p) => `<span${p.id === mine ? ' class="is-mine"' : ''}>#${GL.marketRank(list, p)} ${GL.esc(p.name)} <strong>${GL.esc(GL.signed(p.net))}</strong></span>`).join('')}</div>`;
    }).join('');
    return `<section class="gl-market-board" aria-label="Market euro rankings by role"><b>🏆 Market € · by role</b><small>Current round; unsettled costs may change</small>${groups}</section>`;
  };
  GL.dispatchBanner = (pub, me) => {
    const wave = pub && pub.live && pub.live.dispatch;
    if (!wave) return '';
    const ms = pub.paused ? wave.pausedLeft : Math.max(0, wave.end - GL.now());
    return `<div class="gl-dispatch" role="status" data-dispatch-end="${wave.end}" data-dispatch-paused="${pub.paused ? ms : ''}"><b>⚡ ${me && me.dispatchQueued ? 'Your action is queued' : 'Someone is acting!'}</b> <span data-dispatch-clock>Dispatching in ${(ms / 1000).toFixed(1)}s</span><progress max="2500" value="${ms}"></progress></div>`;
  };
  GL.updateDispatch = () => {
    document.querySelectorAll('[data-dispatch-end]').forEach((el) => {
      const ms = el.dataset.dispatchPaused !== '' ? Number(el.dataset.dispatchPaused) : Math.max(0, Number(el.dataset.dispatchEnd) - GL.now());
      const clock = el.querySelector('[data-dispatch-clock]');
      if (clock) clock.textContent = `Dispatching in ${(ms / 1000).toFixed(1)}s`;
      const bar = el.querySelector('progress');
      if (bar) bar.value = ms;
    });
  };

  // ── connection with automatic reconnect + server clock offset ──
  GL.offset = 0;
  GL.connect = function ({ onOpen, onMessage, onStatus }) {
    let ws;
    let retry = 0;
    let pinger;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const api = {
      send: (o) => {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
      },
      close: () => {
        api.closed = true;
        if (ws) ws.close();
      },
    };
    function open() {
      ws = new WebSocket(`${proto}//${location.host}/ws`);
      ws.onopen = () => {
        retry = 0;
        onStatus && onStatus('online');
        onOpen && onOpen(api);
        clearInterval(pinger);
        pinger = setInterval(() => api.send({ t: 'ping' }), 8000);
      };
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.t === 'state' && m.pub) GL.offset = m.pub.serverNow - Date.now();
        if (m.t === 'pong') GL.offset = m.now - Date.now();
        onMessage && onMessage(m, api);
      };
      ws.onclose = () => {
        clearInterval(pinger);
        if (api.closed) return;
        onStatus && onStatus('offline');
        retry = Math.min(retry + 1, 6);
        setTimeout(open, 500 * retry);
      };
    }
    open();
    return api;
  };

  GL.now = () => Date.now() + GL.offset;
  GL.secsLeft = (pub) => {
    if (!pub) return null;
    if (pub.paused) return pub.pausedLeft == null ? null : Math.ceil(pub.pausedLeft / 1000);
    if (!pub.deadline) return null;
    return Math.max(0, Math.ceil((pub.deadline - GL.now()) / 1000));
  };
  GL.clock = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

  GL.planningCountdown = () => {
    let phase = null, last = null;
    return (pub) => {
      const key = pub && pub.phase === 'PLAN' && pub.level !== 2 ? `${pub.code}:${pub.level}:${pub.phase}` : null;
      if (key !== phase) { phase = key; last = null; }
      if (!key || pub.paused) return;
      const seconds = GL.secsLeft(pub);
      if (seconds !== last) {
        last = seconds;
        if (seconds !== null && seconds > 0 && seconds <= 15 && GL.sfx) GL.sfx.play('click', { vol: 0.5 });
      }
    };
  };

  // ── brick drawing ──
  GL.brick = (tech, n, cls = '') => {
    let h = '';
    for (let i = 0; i < n; i++) h += `<span class="brk ${tech} ${cls}"></span>`;
    return h;
  };

  // ── seesaw: beam angle follows how far the grid is out of balance ──
  let lastAngle = 0;
  GL.seesaw = function (res, Hc, hz, opts = {}) {
    const target = Math.max(-24, Math.min(24, (-res / Math.max(1, Hc)) * 11));
    const from = lastAngle;
    lastAngle = target;
    const dev = Math.abs(hz - 50);
    const state = dev >= 0.4 ? 'bad' : dev >= 0.15 ? 'warn' : 'ok';
    const label = res === 0 ? 'BALANCED' : res < 0 ? `SHORT ${Math.abs(res)}` : `LONG ${res}`;
    const sup = Math.max(0, 4 + Math.round(res / Math.max(1, Hc)));
    const dem = 4;
    const bricks = (n, side) => {
      let s = '';
      for (let i = 0; i < Math.min(n, 6); i++) s += `<rect x="${side === 'L' ? 40 + i * 0 : 0}" y="${-14 - i * 13}" width="34" height="11" rx="2" fill="${side === 'L' ? '#35d07f' : '#4aa3ff'}"/>`;
      return s;
    };
    const gaugeX = 50 + ((hz - 50) / 0.5) * 50; // 0..100
    return `
    <div class="seesaw ${state} ${opts.compact ? 'compact' : ''}">
      <svg viewBox="0 0 420 230" role="img" aria-label="Grid balance seesaw">
        <g transform="translate(210 170)">
          <g class="beam" data-from="${from}" data-to="${target}" style="transform:rotate(${from}deg)">
            <rect x="-190" y="-5" width="380" height="10" rx="5" fill="#cfd6ee"/>
            <g transform="translate(-170 -4)">${bricks(sup, 'L')}<text x="17" y="22" fill="#9fb0d8" font-size="13" text-anchor="middle">SUPPLY</text></g>
            <g transform="translate(110 -4)">${bricks(dem, 'R')}<text x="17" y="22" fill="#9fb0d8" font-size="13" text-anchor="middle">DEMAND</text></g>
          </g>
          <polygon points="0,0 -26,52 26,52" fill="#56638f"/>
        </g>
        <text x="210" y="34" text-anchor="middle" class="hz-big" font-size="38" font-weight="800">${hz.toFixed(2)} Hz</text>
        <text x="210" y="62" text-anchor="middle" class="hz-sub" font-size="16" font-weight="700">${label}</text>
      </svg>
      <div class="hzbar"><i class="z-bad"></i><i class="z-warn"></i><i class="z-ok"></i><i class="z-warn"></i><i class="z-bad"></i><b style="left:${Math.max(0, Math.min(100, gaugeX))}%"></b></div>
      <div class="hzlab"><span>49.5</span><span>50.0</span><span>50.5</span></div>
    </div>`;
  };
  GL.animateSeesaw = function (root) {
    root.querySelectorAll('.beam').forEach((b) => {
      const to = b.dataset.to;
      requestAnimationFrame(() => requestAnimationFrame(() => (b.style.transform = `rotate(${to}deg)`)));
    });
  };

  // ── floating money text ──
  GL.floatText = function (text, good) {
    const el = document.createElement('div');
    el.className = 'floaty ' + (good ? 'good' : 'bad');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  };

  // ── registries (filled by the other files; "x = x || {}" so load order can never clobber a neighbour) ──
  GL.views = GL.views || {}; // phone view renderers (js/views/*.js)
  GL.actions = GL.actions || {}; // delegated phone actions: GL.actions['ns:name'](dataset, ctx, ev)
  GL.widgets = GL.widgets || {}; // shared phone widgets (e.g. GL.widgets.cable)
  GL.art = GL.art || {}; // art primitives (owned by js/art.js)
  GL.host = GL.host || {}; // host registry (js/host/*.js)
  GL.host.stages = GL.host.stages || {}; // PHASE -> (pub, H) => html for #stage
  GL.host.actions = GL.host.actions || {}; // optional host actions: GL.host.actions['ns:name'](dataset, H, ev)

  // tiny event bus (host ticker events etc.)
  function makeBus() {
    const map = {};
    return {
      on(name, fn) {
        (map[name] = map[name] || []).push(fn);
        return () => this.off(name, fn);
      },
      off(name, fn) {
        map[name] = (map[name] || []).filter((f) => f !== fn);
      },
      emit(name, ...args) {
        (map[name] || []).slice().forEach((fn) => {
          try {
            fn(...args);
          } catch (err) {
            console.error('[GL.events:' + name + ']', err);
          }
        });
      },
    };
  }
  GL.host.events = GL.host.events || makeBus();

  // post-render hooks: GL.onRender(fn(rootEl, ctx)) on phones, GL.onHostRender(fn(stageEl, pub, H)) on the host
  GL.hooks = GL.hooks || { render: [], hostRender: [] };
  GL.onRender = (fn) => void GL.hooks.render.push(fn);
  GL.onHostRender = (fn) => void GL.hooks.hostRender.push(fn);

  // ── GL.ui: the small legacy helpers the phone views share (so views do not depend on each other) ──
  GL.ui = GL.ui || {};
  Object.assign(GL.ui, {
    // ▼ ◆ ▲ + €number (never colour alone)
    priceChip: (p, extra = '') => `<span class="chip ${GL.priceClass(p)}">${GL.priceArrow(p)} €${p}${extra}</span>`,

    // "I'm done" / "Locked in" compact floating pill button
    lockBtn(ctx, label) {
      const done = !!(ctx.me && ctx.me.locked);
      return `<div class="cm-lock-bar"><button type="button" class="cm-lock-btn${done ? ' is-done' : ''}" data-act="${done ? 'unlock' : 'lock'}">${done ? '✅ Locked · Tap to edit' : (label || '✓ I\'m done')}</button></div>`;
    },

    // weather-radar card (empty string when there is no warning)
    eventsList(ctx) {
      const ev = ctx.pub.events || [];
      if (!ev.length) return '';
      return `<div class="card col" style="border-color:var(--amber)"><b>📡 Weather radar</b>${ev.map((e) => `<div>${e.icon} <b>${GL.SLOTS[e.slot]}</b>: ${GL.esc(e.label)}</div>`).join('')}</div>`;
    },

    // icon + name header of one time slot (inside a .slot)
    slotHead: (s) => `<div class="ic">${GL.SLOT_ICON[s]}</div><div class="nm">${GL.SLOTS[s]}</div>`,

    // 4-column strip: fn(s) returns the full HTML of slot s (a .slot div/button); optional inline style for the grid
    slotStrip(ctx, fn, style) {
      return `<div class="slotgrid"${style ? ` style="${style}"` : ''}>${[0, 1, 2, 3].map((s) => fn(s)).join('')}</div>`;
    },

    // the four price tags shown after the market clears
    priceStrip(ctx) {
      const m = ctx.pub.market;
      return GL.ui.slotStrip(ctx, (s) => `<div class="slot" style="min-height:0">${GL.ui.slotHead(s)}${GL.ui.priceChip(m.price[s])}${m.stacks[s].import ? '<div class="badc fuse">🚢 import!</div>' : ''}</div>`);
    },

    // legacy East ⇄ West cable card (the desk agent ships the real GL.widgets.cable)
    cable(ctx) {
      const g = ctx.pub.gop;
      return `<div class="card col"><b>🔌 East ⇄ West cable (max ${g.cap} bricks)</b>${g.slots.map((x, s) => {
        const pct = Math.min(100, (Math.abs(x.flow) / (g.cap * 2)) * 100);
        return `<div><div class="row"><span>${GL.SLOT_ICON[s]} ${GL.SLOTS[s]}</span><div class="grow"></div><span class="${x.overload > 0 ? 'badc' : 'ok'}">${Math.abs(x.flow)}/${g.cap} ${x.overload > 0 ? '🚨 OVERLOAD ' + x.relief + '/' + x.overload + ' fixed' : '✔'}</span></div>
      <div class="pipe ${x.overload > 0 && x.relief < x.overload ? 'over' : ''}" style="height:20px"><div class="fill" style="width:${pct}%"></div><div class="cap" style="left:50%"></div></div></div>`;
      }).join('')}</div>`;
    },

    // top of every legacy LIVE screen: current slot strip + seesaw + revealed events of the slot
    liveHeader(ctx) {
      const { pub } = ctx;
      const lv = pub.live;
      let h = GL.ui.slotStrip(ctx, (s) => `<div class="slot ${lv.slot === s ? 'target' : ''}" style="min-height:0;${lv.slot === s ? 'animation:none' : ''}">${GL.ui.slotHead(s)}</div>`, 'grid-template-columns:repeat(4,1fr)');
      h += `<div class="card">${GL.seesaw(lv.res, pub.counts.hh, lv.hz)}</div>`;
      const ev = (pub.events || []).filter((e) => e.slot === lv.slot && e.revealed);
      h += ev.map((e) => `<div class="card" style="border-color:var(--amber)">${e.icon} <b>${GL.esc(e.label)}</b></div>`).join('');
      return h;
    },
  });
})();
