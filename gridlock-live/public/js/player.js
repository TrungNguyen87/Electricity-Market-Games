// Phone SHELL. It owns the connection, the store (S), join/rejoin, ctx building, rendering (via GL.morph),
// delegated events, timers and side-effects (vibration, coin float). Everything the player SEES lives in js/views/*.js.
//
//   GL.views.<household|producer|guardian>.<plan|clearing>(ctx)                 -> html   The Sunny Bargain
//   GL.views.<auction|balance|trade|race>.<household|producer|guardian>(ctx)    -> html   phase BID, LIVE, TRADE and RACE
//   GL.views.cards.<bar|hunt|money>(ctx)                                        -> html   the secret cards, in every level
//   GL.views.common.<join|lobby|brief|pending|results|final|header|coach>(ctx)  -> html   (+ optional paused(ctx))
//
//   ctx = { S, pub, me, role:'household'|'producer'|'guardian', ROLE, phase, level, ui, send, done, toast, store, rerender,
//           esc, eur, signed, SLOTS, SLOT_ICON, sfx, fx, art, now }
//   k = ctx.send(message), and ctx.done(k) = the state on the screen has it: until then a stepper counts on from what the player tapped.
//   ctx.ui is the persistent per-view object S.ui[viewName] (keep selected tab / drag / draft there, never in the DOM).
//
// Actions: elements carry data-act="ns:name" (+ data-*). click / input / change / pointerdown / pointerup are delegated to
//   GL.actions[act](dataset, ctx, ev)        bare function = a TAP: fires on click (and on input/change for form controls only)
//   or GL.actions[act] = { click(d, ctx, ev), input(...), pointerdown(...) }   (explicit per-event form, for drag/long-press)
// After a handler returns the shell re-renders (return false to skip). The four acts that every screen shares (join, role, lock,
// unlock) and coachoff are handled below. Namespaces map to a ctx.ui view: house -> household, yard -> producer, desk -> guardian,
// auction, balance, trade, race, common -> the same name, card -> cards, tut -> tutorial; anything else -> the player's role view.
(function () {
  const { signed } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');

  const IS_SIM = GL.params.get('sim') === '1';

  // What belongs to one player at one table. A new table, or another player on this screen, starts with a clean page.
  const CLEAN = () => ({ ui: {}, coachOff: null, lastHtml: '', prevNet: null, prevSlot: null, lastNews: null });
  const S = { pub: null, me: null, id: null, code: null, name: '', error: null, joined: false, asked: false, ...CLEAN() };
  let api;

  // With ?slot=p1 the store lives in sessionStorage and 'gl.name' becomes 'gl.p1.name', so several phones can play in ONE browser
  // (split-view demo) without sharing a player identity. Without a slot it is plain localStorage, exactly as before.
  const backing = () => (GL.slot ? sessionStorage : localStorage);
  const keyFor = (k) => (GL.slot ? String(k).replace(/^gl\./, 'gl.' + GL.slot + '.') : k);
  const store = {
    get: (k) => { try { return backing().getItem(keyFor(k)); } catch { return null; } },
    set: (k, v) => { try { backing().setItem(keyFor(k), v); } catch {} },
    del: (k) => { try { backing().removeItem(keyFor(k)); } catch {} },
  };

  // ── room code from URL: /join/ABCD or ?room=ABCD ──
  const urlCode = (() => {
    const m = location.pathname.match(/\/join\/([A-Za-z]{4})/);
    const q = GL.params.get('room');
    return ((m && m[1]) || q || '').toUpperCase();
  })();
  S.code = urlCode || store.get('gl.code') || '';

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
    if (GL.sfx) GL.sfx.play('buzz');
    if (GL.fx && GL.fx.haptic) GL.fx.haptic('err');
    else if (navigator.vibrate) navigator.vibrate(60);
  }

  const NS_VIEW = { house: 'household', yard: 'producer', desk: 'guardian', auction: 'auction', balance: 'balance', trade: 'trade', race: 'race', card: 'cards', common: 'common', tut: 'tutorial' };
  const uiFor = (name) => S.ui[name] || (S.ui[name] = {});

  // This page, until it is loaded again. Does the answer to "Join" never arrive, because the line stands still, then the phone asks again on a new
  // line. With this the server sees that it is the same phone, and gives the same seat.
  const PAGE = [1, 2].map(() => Math.random().toString(36).slice(2)).join('');

  /** Take a seat. Is there no line yet? Then the phone asks again as soon as there is one (`asked`). */
  function join(name, code) {
    S.code = code.toUpperCase();
    S.name = name;
    S.asked = true;
    store.set('gl.code', S.code);
    store.set('gl.name', name);
    const token = store.get('gl.token.' + S.code);
    api.send({ t: 'join', code: S.code, name, token, page: PAGE });
  }

  if (IS_SIM) {
    connEl.classList.add('hide');
    let said = 0;
    let known = 0;
    api = { // the same as GL.connect, but the practice game is in the page around this one
      send(msg) {
        try { window.parent.postMessage({ glSim: 'act', msg: { ...msg, k: ++said } }, '*'); } catch {}
        return said;
      },
      done: (k) => k <= known,
    };
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.glSim === 'state') {
        known = d.did;
        GL.offset = d.pub.serverNow - Date.now();
        S.pub = d.pub;
        S.me = d.me;
        S.id = d.me && d.me.id;
        S.code = (d.pub && d.pub.code) || 'DEMO';
        S.joined = true;
        S.error = null;
        sideEffects();
        render();
      } else if (d.glSim === 'resetUi') {
        Object.assign(S, CLEAN()); // another player on this screen: the difference between the two banks is not money that somebody earned
      } else if (d.glSim === 'toast' && d.msg) {
        toast(d.msg);
      }
    });
  } else {
    api = GL.connect({
      onStatus: (s) => connEl.classList.toggle('hide', s === 'online'),
      onOpen: () => {
        // auto-rejoin after reconnect / reload
        const token = S.code && store.get('gl.token.' + S.code);
        if (S.asked || S.joined || token) join(S.name || store.get('gl.name') || 'Player', S.code);
        else render();
      },
      onMessage: (m) => {
        if (m.t === 'welcome') {
          S.id = m.id;
          S.joined = true;
          S.asked = false;
          store.set('gl.token.' + m.code, m.token);
          store.set('gl.code', m.code);
          S.code = m.code;
          GL.stayAwake();
        } else if (m.t === 'state') {
          S.pub = m.pub;
          S.me = m.me;
          S.error = null;
          sideEffects();
          render();
        } else if (m.t === 'err') {
          if (m.fatal) { // no seat at this table (any more): back to the form, which says why. The old game may not stay on the screen.
            Object.assign(S, { pub: null, me: null, id: null, joined: false, asked: false, error: m.msg, errorTitle: m.title, ...CLEAN() });
            if (m.gone) store.del('gl.token.' + S.code);
            if (m.over) { // another class comes in: with this code nobody can play any more
              store.del('gl.code');
              S.code = '';
              history.replaceState(null, '', `/join${location.search}`);
            }
            render();
          } else toast(m.msg);
        } else if (m.t === 'pong' && m.seat === false && S.joined) join(S.name, S.code); // the server does not know that somebody sits here
      },
    });
  }

  if (GL.embed) {
    window.addEventListener('message', (e) => {
      if (!e.data || e.data.type !== 'gl:prefill-code' || !e.data.code) return;
      if (S.pub || S.joined) return;
      const incoming = String(e.data.code).toUpperCase().slice(0, 4);
      const codeInput = document.getElementById('code');
      if (codeInput && document.activeElement !== codeInput && !codeInput.value) {
        codeInput.value = incoming;
        S.code = incoming;
      } else if (!S.code) {
        S.code = incoming;
        S.lastHtml = '';
        render();
      }
    });
  }

  setTimeout(() => { if (!S.pub) render(); }, 0);

  /** What the host announces comes up on every phone. From before this phone sat down: old news. */
  function news(pub) {
    const [last] = (pub.ticker || []).filter((t) => t.kind === 'host'); // the newest one is in front
    const id = last ? last.id : 0;
    if (S.lastNews !== null && id > S.lastNews) announce(last.text);
    S.lastNews = Math.max(id, S.lastNews || 0);
  }
  function announce(text) {
    document.querySelectorAll('.ph-news').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'ph-news';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<span aria-hidden="true">📣</span><p><b>Message from the host</b>${GL.esc(text)}</p><button type="button" aria-label="Close">✕</button>`;
    el.addEventListener('click', () => el.remove());
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 20000);
    if (GL.sfx) GL.sfx.play('bell');
    if (GL.fx && GL.fx.haptic) GL.fx.haptic('alarm');
  }

  // money floats up when it changes during play: a deal in the Fix-It Shop (the bills of the other levels say it in words). And the phone buzzes when
  // a new problem starts
  const PLAY = ['BID', 'LIVE', 'TRADE', 'RACE'];
  // where a level is now: a new round (the phone buzzes), and a new step of a round (the page starts at the top again)
  const roundOf = (d) => ({ auction: d.round, balance: d.slot, trade: d.open, race: d.at })[d.kind];
  function sideEffects() {
    const { pub, me } = S;
    if (!pub || !me) return;
    news(pub);
    const playing = PLAY.includes(pub.phase);
    if (me.net != null) {
      const d = me.net - S.prevNet;
      if (S.prevNet != null && pub.phase === 'TRADE' && Math.abs(d) >= 1) GL.floatText(signed(d), d > 0);
      S.prevNet = me.net;
    }
    const at = playing && pub.day ? `${pub.phase}:${roundOf(pub.day)}` : null;
    if (at && S.prevSlot && at !== S.prevSlot && GL.fx && GL.fx.haptic) GL.fx.haptic('alarm');
    S.prevSlot = at;
    // Rush Hour: the places are given a moment after your tap. Do you have one?
    const place = pub.phase === 'RACE' && me.day && me.day.in ? pub.day.at : null;
    if (place !== null && S.prevPlace !== undefined && place !== S.prevPlace) {
      if (GL.sfx) GL.sfx.play('coin');
      if (GL.fx && GL.fx.haptic) GL.fx.haptic('coin');
    }
    S.prevPlace = place;
  }

  /** Returns the number of the message, for ctx.done(number). false: there is no connection now, so nothing was sent. */
  const send = (o) => {
    const k = api.send(o);
    if (k === false) toast('No connection now. Tap again in a moment.');
    return k;
  };

  // ───────────────────────── ctx ─────────────────────────
  function rerender() {
    S.lastHtml = '';
    render();
  }
  function makeCtx(viewName) {
    const { pub, me } = S;
    const role = me && me.role ? me.role.toLowerCase() : null;
    return {
      S, pub, me, role, ROLE: GL.ROLE,
      phase: pub && pub.phase, level: pub && pub.level,
      ui: uiFor(viewName || role || 'common'),
      send, done: api.done, toast, store, rerender,
      esc: GL.esc, eur: GL.eur, signed: GL.signed, SLOTS: GL.SLOTS, SLOT_ICON: GL.SLOT_ICON,
      sfx: GL.sfx, fx: GL.fx, art: GL.art, now: GL.now(),
    };
  }

  // ───────────────────────── render ─────────────────────────
  // a view that throws must not blank the phone: show a small card and report to the console
  function run(ctx, viewName, fn, label) {
    if (typeof fn !== 'function') return '';
    ctx.ui = uiFor(viewName);
    try {
      return fn(ctx);
    } catch (err) {
      console.error('[view ' + label + ']', err);
      return `<div class="card badc" role="alert"><b>⚠ This screen could not be drawn.</b><div class="mute">${GL.esc(label)} - ask the host to press next, or reload.</div></div>`;
    }
  }

  // The Sunny Bargain has one screen per role and phase; in the other levels the phase decides which screen a role sees
  const LEVEL_VIEW = { BID: 'auction', LIVE: 'balance', TRADE: 'trade', RACE: 'race' };
  function pickView(role, phase) {
    const lv = LEVEL_VIEW[phase];
    if (lv) return { name: lv, fn: GL.views[lv] && GL.views[lv][role] };
    const rv = GL.views[role];
    return { name: role, fn: rv && rv[phase.toLowerCase()] };
  }

  function build(ctx) {
    const V = GL.views;
    const C = V.common;
    if (!S.pub || !S.me) return run(ctx, 'common', C.join, 'common.join');
    const { pub, me } = S;
    let body;
    if (pub.phase === 'LOBBY') body = run(ctx, 'common', C.lobby, 'common.lobby');
    else if (me.pending) body = run(ctx, 'common', C.pending, 'common.pending');
    else if (pub.phase === 'BRIEF') body = run(ctx, 'common', C.brief, 'common.brief');
    else if (['PLAN', 'CLEARING', ...PLAY].includes(pub.phase)) {
      const v = pickView(ctx.role, pub.phase);
      body = v.fn ? run(ctx, v.name, v.fn, v.name + '.' + pub.phase.toLowerCase()) : '<div class="card center mute">…</div>';
    } else if (pub.phase === 'HUNT') body = run(ctx, 'cards', V.cards.hunt, 'cards.hunt');
    else if (pub.phase === 'RESULTS') body = run(ctx, 'common', C.results, 'common.results');
    else body = run(ctx, 'common', C.final, 'common.final');
    if (GL.tutorial && typeof GL.tutorial.sync === 'function') {
      run(ctx, 'tutorial', GL.tutorial.sync, 'tutorial.sync');
    }
    const paused = pub.paused ? (C.paused ? run(ctx, 'common', C.paused, 'common.paused') : '<div class="card center warnc"><b>⏸ Paused by host</b></div>') : '';
    const tutModal = GL.tutorial && typeof GL.tutorial.render === 'function' ? run(ctx, 'tutorial', GL.tutorial.render, 'tutorial.render') : '';
    const coach = me.pending || pub.phase === 'LOBBY' ? '' : run(ctx, 'common', C.coach, 'common.coach');
    return run(ctx, 'common', C.header, 'common.header') + `<div class="ph-main">${paused}${coach}${body}</div>` + (me.pending ? '' : run(ctx, 'cards', V.cards.bar, 'cards.bar')) + tutModal;
  }

  // a new phase, or a new step of a level, starts at the top of the page; anything else keeps the scroll position
  const screenKey = () => {
    const { pub } = S;
    if (!pub) return '';
    const d = pub.day;
    return `${pub.level}:${pub.step}:${pub.phase}:${d && d.stage ? `${roundOf(d)}${d.stage}` : ''}`; // in the Fix-It Shop everything goes on without steps
  };
  let lastScreen = '';
  let fresh = { until: 0, old: new Set() }; // a new step just came on the screen; old = the buttons that were there before
  /**
   * What you tapped on stays under your finger, also when a text above it gets a line longer: then the page scrolls along. Some browsers do that by
   * themselves, but Safari does not. It stops when you scroll, or when the screen brings you to another place.
   */
  let held = { until: 0 };
  const letGo = () => void (held.until = 0);
  ['touchmove', 'wheel'].forEach((type) => window.addEventListener(type, letGo, { passive: true }));
  /** Does it move with the page? Not when it is gone, or in a sheet or a bar that is fixed to the screen. */
  function scrolls(el) {
    for (; el && el.offsetParent; el = el.offsetParent) if (el.offsetParent === document.body) return true; // "fixed" has no offsetParent
    return false;
  }
  function show(el) {
    letGo();
    if (el) el.scrollIntoView({ behavior: GL.fx.reduced() ? 'auto' : 'smooth', block: 'center' });
  }
  function render() {
    const ctx = makeCtx('common');
    const html = build(ctx);
    if (html === S.lastHtml) return;
    const screen = screenKey();
    if (screen !== lastScreen) fresh = { until: Date.now() + GL.FINGER_MS, old: new Set([...root.querySelectorAll('[data-act]')].map(GL.buttonId)) };
    const finger = Date.now() < held.until && screen === lastScreen && scrolls(held.button) ? held.button : null;
    const top = finger && finger.getBoundingClientRect().top;
    GL.morph(root, html); // in place: keeps focus, scroll, running animations and an input that is being dragged
    S.lastHtml = html;
    document.body.classList.toggle('has-dock', html.includes('class="cd-dock"')); // the bar of the secret card needs room at the bottom
    if (screen !== lastScreen) window.scrollTo(0, 0);
    if (finger && scrolls(finger)) window.scrollBy(0, finger.getBoundingClientRect().top - top);
    lastScreen = screen;
    ctx.ui = uiFor('common');
    GL.hooks.render.forEach((fn) => {
      try { fn(root, ctx); } catch (err) { console.error('[onRender]', err); }
    });
  }

  const planningCountdown = GL.planningCountdown();
  setInterval(() => {
    const el = document.getElementById('tmr');
    if (!IS_SIM) planningCountdown(S.pub);
    if (el && S.pub) {
      const s = GL.secsLeft(S.pub);
      el.textContent = s != null ? GL.clock(s) : '';
      el.classList.toggle('low', s != null && s <= (S.pub.phase === 'PLAN' ? 15 : 5) && !S.pub.paused);
    }
  }, 250);

  // ───────────────────────── actions ─────────────────────────
  function sharedClick(b) {
    const d = b.dataset;
    switch (d.act) {
      case 'join': {
        const code = (document.getElementById('code').value || '').trim().toUpperCase();
        const name = (document.getElementById('name').value || '').trim();
        if (code.length !== 4) return toast('Enter the 4-letter room code');
        if (!name) return toast('Please enter your name');
        S.error = null;
        join(name, code);
        rerender(); // the button says that it is busy
        break;
      }
      case 'role': send({ t: 'role', role: d.role }); break;
      case 'coachoff': S.coachOff = `${S.pub.phase}:${S.pub.level}:${S.pub.dayNo}`; rerender(); break;
      case 'lock': send({ t: 'lock', v: true }); break;
      case 'unlock': send({ t: 'lock', v: false }); break;
    }
  }

  /** A tap just after a new step was on its way to a button of the step before: on a button that was not there yet it does not count. */
  const tooEarly = (e, b) => !!e.detail && Date.now() < fresh.until && !fresh.old.has(GL.buttonId(b));

  function dispatch(e) {
    const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b || b.disabled || !root.contains(b)) return;
    if (e.type === 'click') {
      held = { button: b, until: Date.now() + 1500 };
      if (tooEarly(e, b)) return;
    }
    const act = b.dataset.act;
    const h = GL.actions[act];
    // A bare function means "a tap": it fires on click, or on input/change when the target is a form control
    // (so a slider/checkbox/select works too). It never fires on pointerdown/pointerup (that would triple-send one tap).
    // For pointer-based interactions (drag, long-press) use the explicit object form { pointerdown, pointerup, ... }.
    const isField = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '');
    const fn =
      typeof h === 'function'
        ? e.type === 'click' || ((e.type === 'input' || e.type === 'change') && isField)
          ? h
          : null
        : h && typeof h[e.type] === 'function'
          ? h[e.type]
          : null;
    if (fn) {
      const ns = act.indexOf(':') > 0 ? act.slice(0, act.indexOf(':')) : '';
      let r;
      try {
        r = fn.call(h, b.dataset, makeCtx(NS_VIEW[ns]), e);
      } catch (err) {
        console.error('[action ' + act + ']', err);
        return;
      }
      if (r !== false) render();
      return;
    }
    if (e.type === 'click') sharedClick(b);
  }
  ['click', 'input', 'change', 'pointerdown', 'pointerup'].forEach((type) => root.addEventListener(type, dispatch));

  // Enter submits the join form
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      const b = root.querySelector('[data-act="join"]');
      if (b) b.click();
    }
  });

  // test hooks / other files: GL.player.S, .send, .api, .ctx()
  GL.player = { S, send, get api() { return api; }, ctx: makeCtx, render, rerender, show };
  if (IS_SIM) try { window.parent.postMessage({ glSim: 'ready' }, '*'); } catch {}
})();
