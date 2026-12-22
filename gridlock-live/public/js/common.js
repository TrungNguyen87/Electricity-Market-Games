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
  // The richest player wins (key 'bank'); inside one level the points count. Equal = shared place.
  GL.rankOf = (players, id, key = 'bank') => {
    const me = players.find((p) => p.id === id);
    return me ? 1 + players.filter((p) => p[key] > me[key]).length : 0;
  };
  // "€100 each", but only when there is more than one.
  GL.each = (n) => (n === 1 ? '' : ' each');
  // On the podium: the place somebody would have without the money of the secret cards.
  GL.placeWithout = (players, id) => GL.rankOf(players.map((p) => ({ id: p.id, bank: p.bank - (p.secret || 0) })), id);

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
      const key = pub && pub.phase === 'PLAN' ? `${pub.code}:${pub.level}:${pub.step}` : null;
      if (key !== phase) { phase = key; last = null; }
      if (!key || pub.paused) return;
      const seconds = GL.secsLeft(pub);
      if (seconds !== last) {
        last = seconds;
        if (seconds !== null && seconds > 0 && seconds <= 15 && GL.sfx) GL.sfx.play('click', { vol: 0.5 });
      }
    };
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

  // ── GL.ui: small helpers the phone views share ──
  GL.ui = GL.ui || {};
  Object.assign(GL.ui, {
    // ▼ ◆ ▲ + €number (never colour alone)
    priceChip: (p, extra = '') => `<span class="chip ${GL.priceClass(p)}">${GL.priceArrow(p)} €${p}${extra}</span>`,

    // "I'm done" / "Locked in" compact floating pill button
    lockBtn(ctx, label) {
      const done = !!(ctx.me && ctx.me.locked);
      return `<div class="cm-lock-bar"><button type="button" class="cm-lock-btn${done ? ' is-done' : ''}" data-act="${done ? 'unlock' : 'lock'}">${done ? '✅ Done · Tap to change' : (label || '✓ I\'m done')}</button></div>`;
    },
  });
})();
