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

  /** [Ann, Bob, Eve] -> "Ann, Bob and Eve" */
  GL.names = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '');
  GL.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  GL.eur = (n) => {
    n = Math.round(n || 0);
    return (n < 0 ? '−' : '') + '€' + Math.abs(n).toLocaleString('en-US');
  };
  /** A text with amounts, as html: a plus or a minus sign stays on the line of its amount. */
  GL.withEuros = (text) => GL.esc(text).replace(/[−+]€[\d,]*\d/g, '<span class="nb">$&</span>');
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
  // In ms. every = how often the page asks "are you there?", answer = how long it waits for an answer (always less than `every`: a new question
  // starts the waiting again), awake = the same when the phone just woke up, open = how long a new line may take.
  const LINE = { every: 8000, answer: 7000, awake: 2500, open: 8000 };
  GL.connect = function ({ onOpen, onMessage, onStatus }) {
    let ws = null;
    let retry = 0;
    let heard = 0; // when the server last said something
    let state = {}; // the last state on this line: the server sends only the parts that changed
    let said = 0; // the number of the last message of this page, over all its lines together
    let older = 0; // up to here they went over an older line: the first state of the new line has them, or they are lost
    let known = 0; // up to here the state on the screen has them
    let pinger, waiter, again;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const api = {
      /** The number of this message. false: there is no line now, so nothing was sent. */
      send: (o) => {
        if (!ws || ws.readyState !== 1) return false;
        ws.send(JSON.stringify({ ...o, k: ++said }));
        return said;
      },
      /** Has the server done what message number k asked? Then it is in the state on the screen. */
      done: (k) => k <= known,
      close: () => {
        api.closed = true;
        lost();
        if (ws) ws.close();
      },
    };
    function open() {
      clearTimeout(again);
      const line = (ws = new WebSocket(`${proto}//${location.host}/ws`));
      state = {};
      older = said;
      waiter = setTimeout(hangUp, LINE.open);
      line.onopen = () => {
        if (line !== ws) return;
        clearTimeout(waiter);
        retry = 0;
        onStatus && onStatus('online');
        onOpen && onOpen(api);
        askAgain();
      };
      line.onmessage = (e) => {
        if (line !== ws) return; // an old line that wakes up again
        heard = Date.now();
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        const { n } = m;
        if (n) m = complete(m);
        if (m.t === 'state' && m.pub) GL.offset = m.pub.serverNow - Date.now();
        if (m.t === 'pong') GL.offset = m.now - Date.now();
        try {
          onMessage && onMessage(m, api);
        } finally {
          if (n && line.readyState === 1) line.send(String(n)); // "I have number n": now the server may send the next one
        }
      };
      line.onclose = () => {
        if (line === ws) lost();
      };
    }
    /** A numbered message has only the parts of the state that changed. This puts them in the state that is here already. */
    function complete(m) {
      if (m.all) state = {};
      known = Math.max(older, m.did || 0);
      for (const view of ['pub', 'me']) if (m[view]) state[view] = { ...state[view], ...m[view] };
      return JSON.parse(JSON.stringify({ t: m.t, ...state })); // a copy: what the page does with it can not spoil the next one
    }
    /** The line is gone: say so, and try again after a moment. */
    function lost() {
      clearInterval(pinger);
      clearTimeout(waiter);
      clearTimeout(again);
      if (api.closed) return;
      onStatus && onStatus('offline');
      retry = Math.min(retry + 1, 6);
      again = setTimeout(open, 500 * retry);
    }
    function hangUp() {
      const old = ws;
      ws = null; // whatever the old line still says does not count any more
      old.close();
      lost();
    }
    /**
     * Is the server still there? A line can die without a goodbye: a phone that was locked, or that walked to another Wi-Fi point. The browser
     * says nothing about that for minutes, and the phone shows an old game. So ask, and when nobody answers: a new line.
     */
    function ask(ms) {
      const asked = Date.now();
      api.send({ t: 'ping' });
      clearTimeout(waiter);
      waiter = setTimeout(() => {
        if (heard >= asked) return;
        if (Date.now() - asked > ms + 1500) ask(LINE.awake); // this page was asleep itself: maybe the answer is still on its way
        else hangUp();
      }, ms);
    }
    /** From now on a question every few seconds. */
    function askAgain() {
      clearInterval(pinger);
      pinger = setInterval(() => ask(LINE.answer), LINE.every);
    }
    /** Awake again, or a network again: find out now, not at the next question. */
    function wake() {
      if (document.hidden || api.closed) return;
      if (ws && ws.readyState === 1) {
        askAgain(); // the question that was due while the phone slept comes right after this one, and would make the waiting longer
        ask(LINE.awake);
      } else if (!ws || ws.readyState > 1) {
        clearTimeout(waiter);
        open();
      }
    }
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);
    open();
    return api;
  };

  /** Keep this screen on. Browsers allow that only on https and on the computer of the server, and they stop it when the page is hidden: ask again. */
  let awake = false;
  GL.stayAwake = () => {
    const please = () => {
      if (!document.hidden && navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
    };
    please();
    if (!awake) document.addEventListener('visibilitychange', please);
    awake = true;
  };

  // ── fingers ──
  GL.FINGER_MS = 400; // the two taps of a double tap are not further apart, and nobody stops a finger faster than this
  /** Which button is this? */
  GL.buttonId = (b) => JSON.stringify(b.dataset);
  /**
   * A double tap is one tap, everywhere on the page: a switch does not jump back, one brick is not two bricks, and closing a message does not press
   * the button behind it. This listener hears a tap before any button does.
   * Only on a stepper every tap counts: five quick taps on + are five. A stepper is a button with data-step = how much one tap adds. It never holds
   * the new number: on a slow line that is an old number, and then two quick taps would be one.
   */
  let last = null; // the last tap that counted
  document.addEventListener('click', (e) => {
    if (!e.detail || !e.target.closest || e.target.closest('input, label, select, textarea')) return; // the keyboard, and what the browser does itself
    const b = e.target.closest('[data-step]');
    const tap = { step: b ? GL.buttonId(b) : '', at: Date.now(), x: e.clientX, y: e.clientY };
    const again = !!last && tap.at - last.at < GL.FINGER_MS && Math.hypot(tap.x - last.x, tap.y - last.y) < 30;
    if (again && !(tap.step && tap.step === last.step)) {
      e.stopPropagation();
      e.preventDefault();
    } else last = tap;
  }, true);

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
