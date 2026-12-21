// Phone SHELL. It owns the connection, the store (S), join/rejoin, ctx building, rendering (via GL.morph),
// delegated events, timers and side-effects (vibration, coin float). Everything the player SEES lives in js/views/*.js.
//
//   GL.views.<household|producer|guardian>.<plan|clearing|intraday|gopacs|live>(ctx) -> html
//   GL.views.common.<join|lobby|brief|pending|results|final|header|coach>(ctx)        -> html   (+ optional paused(ctx))
//   GL.views.bazaar[roleKey][phase] | GL.views.bazaar[phase]   take precedence for intraday / gopacs / live (not guardian shared)
//
//   ctx = { S, pub, me, role:'household'|'producer'|'guardian', ROLE, phase, level, ui, send, toast, store, rerender,
//           esc, eur, signed, SLOTS, SLOT_ICON, sfx, fx, art, now }
//   ctx.ui is the persistent per-view object S.ui[viewName] (keep selected tab / drag / draft there, never in the DOM).
//
// Actions: elements carry data-act="ns:name" (+ data-*). click / input / change / pointerdown / pointerup are delegated to
//   GL.actions[act](dataset, ctx, ev)        bare function = a TAP: fires on click (and on input/change for form controls only)
//   or GL.actions[act] = { click(d, ctx, ev), input(...), pointerdown(...) }   (explicit per-event form, for drag/long-press)
// After a handler returns the shell re-renders (return false to skip). Acts without a registered handler fall through
// to the legacy click switch below (join, role, coachoff, tok, place, gas, autofit, predict, lock, unlock, sellslot,
// list, cancel, buy, prebuy, bounty, gop, assist, reserve). Namespaces map to a ctx.ui view: house -> household,
// yard -> producer, desk -> guardian, bazaar -> bazaar, common -> common; anything else -> the player's role view.
(function () {
  const { signed } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');

  const IS_SIM = GL.params.get('sim') === '1';

  const S = { pub: null, me: null, id: null, code: null, sel: null, sellSlot: 2, moved: false, coachOff: null, lastHtml: '', prevNet: null, prevSlot: null, error: null, joined: false, ui: {} };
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

  const NS_VIEW = { house: 'household', yard: 'producer', desk: 'guardian', bazaar: 'bazaar', common: 'common', tut: 'tutorial' };
  const uiFor = (name) => S.ui[name] || (S.ui[name] = {});

  function join(name, code, role) {
    S.code = code.toUpperCase();
    store.set('gl.code', S.code);
    store.set('gl.name', name);
    const token = store.get('gl.token.' + S.code);
    api.send({ t: 'join', code: S.code, name, token, role });
  }

  if (IS_SIM) {
    connEl.classList.add('hide');
    api = {
      send(msg) {
        try { window.parent.postMessage({ glSim: 'act', msg }, '*'); } catch {}
      },
    };
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.glSim === 'state') {
        S.pub = d.pub;
        S.me = d.me;
        S.id = d.me && d.me.id;
        S.code = (d.pub && d.pub.code) || 'DEMO';
        S.joined = true;
        S.error = null;
        sideEffects();
        render();
      } else if (d.glSim === 'resetUi') {
        S.ui = {};
        S.sel = null;
        S.coachOff = null;
        S.lastHtml = '';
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
        if (token || S.joined) join(store.get('gl.name') || 'Player', S.code);
        else render();
      },
      onMessage: (m) => {
        if (m.t === 'welcome') {
          S.id = m.id;
          S.joined = true;
          store.set('gl.token.' + m.code, m.token);
          store.set('gl.code', m.code);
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
            if (m.gone) store.del('gl.token.' + S.code);
            render();
          } else toast(m.msg);
        }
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
      send, toast, store, rerender,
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

  // intraday / gopacs / live: bazaar views win, then the role's own view
  function pickView(role, phase) {
    const key = phase.toLowerCase();
    const bz = GL.views.bazaar;
    if (bz && (key === 'intraday' || key === 'gopacs' || key === 'live')) {
      const f = (bz[role] && bz[role][key]) || (role !== 'guardian' && bz[key]);
      if (typeof f === 'function') return { name: 'bazaar', fn: f };
    }
    const rv = GL.views[role];
    return { name: role, fn: rv && rv[key] };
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
    else if (pub.phase === 'PLAN' && pub.level === 2) {
      body = '<div class="card center"><h2>Day prepared automatically</h2><p>HEMS has scheduled the homes and reserved battery power. Producers have spare gas ready.</p><p>The host will clear the market. Your challenge begins on the Live Grid.</p></div>';
    }
    else if (['PLAN', 'CLEARING', 'INTRADAY', 'GOPACS', 'LIVE'].includes(pub.phase)) {
      const v = pickView(ctx.role, pub.phase);
      body = v.fn ? run(ctx, v.name, v.fn, v.name + '.' + pub.phase.toLowerCase()) : '<div class="card center mute">…</div>';
    } else if (pub.phase === 'RESULTS') body = run(ctx, 'common', C.results, 'common.results');
    else body = run(ctx, 'common', C.final, 'common.final');
    if (GL.tutorial && typeof GL.tutorial.sync === 'function') {
      run(ctx, 'tutorial', GL.tutorial.sync, 'tutorial.sync');
    }
    const paused = pub.paused ? (C.paused ? run(ctx, 'common', C.paused, 'common.paused') : '<div class="card center warnc"><b>⏸ Paused by host</b></div>') : '';
    const tutModal = GL.tutorial && typeof GL.tutorial.render === 'function' ? run(ctx, 'tutorial', GL.tutorial.render, 'tutorial.render') : '';
    const coach = me.pending || pub.phase === 'LOBBY' ? '' : run(ctx, 'common', C.coach, 'common.coach');
    return run(ctx, 'common', C.header, 'common.header') + `<div class="ph-main">${paused}${coach}${body}</div>` + tutModal;
  }

  let l2Screen = '';
  function render() {
    const ctx = makeCtx('common');
    const html = build(ctx);
    if (html === S.lastHtml) return;
    GL.morph(root, html); // in place: keeps focus, scroll, running animations and an input that is being dragged
    S.lastHtml = html;
    const screen = S.pub && S.pub.level === 2 ? `${S.pub.phase}:${S.pub.live ? S.pub.live.slot : ''}` : '';
    if (screen && screen !== l2Screen) window.scrollTo(0, 0);
    l2Screen = screen;
    GL.animateSeesaw(root);
    ctx.ui = uiFor('common');
    GL.hooks.render.forEach((fn) => {
      try { fn(root, ctx); } catch (err) { console.error('[onRender]', err); }
    });
  }

  const planningCountdown = GL.planningCountdown();
  setInterval(() => {
    GL.updateDispatch();
    const el = document.getElementById('tmr');
    if (!IS_SIM) planningCountdown(S.pub);
    if (el && S.pub) {
      const s = GL.secsLeft(S.pub);
      el.textContent = s != null ? GL.clock(s) : '';
      el.classList.toggle('low', s != null && s <= (S.pub.phase === 'PLAN' ? 15 : 5) && !S.pub.paused);
    }
  }, 250);

  // ───────────────────────── actions ─────────────────────────
  function legacyClick(b) {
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
      case 'coachoff': S.coachOff = S.pub.phase + ':' + S.pub.level; rerender(); break;
      case 'tok': S.sel = S.sel === d.id ? null : d.id; rerender(); break;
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
      case 'sellslot': S.sellSlot = Number(d.slot); rerender(); break;
      case 'list': send({ t: 'list', slot: Number(d.slot), price: Number(d.price) }); break;
      case 'cancel': send({ t: 'cancel', id: d.id }); break;
      case 'buy': send({ t: 'buy', id: d.id }); break;
      case 'prebuy': send({ t: 'prebuy', slot: Number(d.slot) }); break;
      case 'bounty': send({ t: 'bounty', v: Number(d.v) }); break;
      case 'gop': send({ t: 'gop', slot: Number(d.slot) }); break;
      case 'assist': send({ t: 'assist' }); break;
      case 'reserve': send({ t: 'reserve' }); break;
    }
  }

  function dispatch(e) {
    const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b || b.disabled || !root.contains(b)) return;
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
    if (e.type === 'click') legacyClick(b);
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
  GL.player = { S, send, get api() { return api; }, ctx: makeCtx, render, rerender };
  if (IS_SIM) try { window.parent.postMessage({ glSim: 'ready' }, '*'); } catch {}
})();
