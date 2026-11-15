// Host / projector SHELL. It owns the connection, room create/resume, join URL, rendering (#top / #stage / #side through
// GL.morph), timers, delegated actions (incl. the confirm()/prompt() ones), phase-entry tracking and the ticker event bus.
// What is drawn lives in js/host/*.js:
//   GL.host.stages[PHASE](pub, H) -> html for #stage      GL.host.top(pub, H) -> #top      GL.host.side(pub, H) -> #side
//   GL.onHostRender(fn(stageEl, pub, H))   runs after any #top/#stage/#side patch
//   GL.host.events.on('ticker', fn(entry)) fires ONCE for every new ticker entry (by id; fallback: time + text hash)
//   GL.host.actions['ns:name'](dataset, H, ev)  optional extra data-act handlers (click / input / change), tried first
// H = { pub, code, info, joinBase, joinUrl(), phaseEnteredAt, phaseSeq, prevPhase, send(msg) }
//   phaseEnteredAt = GL.now() when the current level+phase was first seen; phaseSeq increments on every phase entry,
//   so "start the clearing animation once per phase entry" = compare H.phaseSeq with the last value you handled.
(function () {
  const { esc } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');
  const H = { pub: null, code: null, info: null, last: { stage: '', side: '', top: '' }, joinBase: null, phaseEnteredAt: 0, phaseSeq: 0, prevPhase: null };
  let api;

  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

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
    let key = hostKey();
    if (H.info.needsKey && !key) {
      key = prompt('This server is protected. Enter the host key:') || '';
      store.set('gl.hostkey', key);
    }
    api.send({ t: 'host:create', key });
  }

  H.joinUrl = () => `${H.joinBase.replace(/\/+$/, '')}/join/${H.code}`;
  H.send = (o) => api && api.send(o);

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
          trackPhase(m.pub);
          render();
          emitTicker(m.pub);
        } else if (m.t === 'err') {
          if (m.gone) { store.del('gl.host'); createRoom(); }
          else if (m.fatal) { store.del('gl.hostkey'); root.innerHTML = `<div class="card" style="margin:40px"><h2>${esc(m.msg)}</h2><p>Reload the page to try again.</p></div>`; }
          else alert(m.msg);
        }
      },
    });
  });

  // ───────────────────────── phase entry + ticker events ─────────────────────────
  function trackPhase(pub) {
    const key = pub.level + ':' + pub.phase;
    if (key !== H.phaseKey) {
      H.prevPhase = H.phaseKey ? H.phaseKey.split(':')[1] : null;
      H.phaseKey = key;
      H.phaseEnteredAt = GL.now();
      H.phaseSeq++;
    }
  }

  const hash = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  };
  const tickKey = (t) => (t.id != null ? 'i' + t.id : 't' + t.t + '|' + hash(String(t.actor) + String(t.text)));
  let tickSeen = null; // keys of the ticker window of the previous state; null until the first state arrives
  function emitTicker(pub) {
    const list = pub.ticker || [];
    const cur = new Set(list.map(tickKey));
    if (tickSeen === null) { tickSeen = cur; return; } // first state (page load / host resume): history is not "news"
    const fresh = list.filter((t) => !tickSeen.has(tickKey(t)));
    tickSeen = cur;
    if (!fresh.length) return;
    // oldest first; the server lists newest first
    if (fresh.every((t) => t.id != null)) fresh.sort((a, b) => a.id - b.id);
    else fresh.reverse();
    fresh.forEach((t) => GL.host.events.emit('ticker', t));
  }

  // ───────────────────────── render ─────────────────────────
  function stageHtml(pub) {
    const st = GL.host.stages;
    const fn = st[pub.phase] || st.FINAL; // unknown phase -> the final screen (as before)
    return part('stage ' + pub.phase, fn, pub);
  }
  // a stage that throws must not blank the projector
  function part(label, fn, pub) {
    if (typeof fn !== 'function') return '';
    try {
      return fn(pub, H);
    } catch (err) {
      console.error('[host ' + label + ']', err);
      return `<div class="card badc" role="alert"><b>⚠ This screen could not be drawn.</b><div class="mute">${esc(label)}</div></div>`;
    }
  }

  function render() {
    const pub = H.pub;
    if (!pub) return;
    if (!document.getElementById('stage')) {
      root.innerHTML = `<div class="h-wrap"><div class="h-top" id="top"></div><div class="h-body"><div class="h-stage" id="stage"></div><div class="h-side" id="side"></div></div></div>`;
      H.last = { stage: '', side: '', top: '' };
    }
    const parts = { top: part('top', GL.host.top, pub), stage: stageHtml(pub), side: part('side', GL.host.side, pub) };
    let changed = false;
    for (const k of ['top', 'stage', 'side']) {
      if (parts[k] !== H.last[k]) {
        const el = document.getElementById(k);
        GL.morph(el, parts[k]); // in place: keeps scroll, focus, running animations
        H.last[k] = parts[k];
        changed = true;
        if (k === 'stage') GL.animateSeesaw(el);
      }
    }
    if (changed) {
      const stageEl = document.getElementById('stage');
      GL.hooks.hostRender.forEach((fn) => {
        try { fn(stageEl, pub, H); } catch (err) { console.error('[onHostRender]', err); }
      });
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
  function extra(e) {
    const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return false;
    const h = GL.host.actions[b.dataset.act];
    const fn = typeof h === 'function' ? h : h && typeof h[e.type] === 'function' ? h[e.type] : null;
    if (!fn) return false;
    try { if (fn.call(h, b.dataset, H, e) !== false) render(); } catch (err) { console.error('[host action ' + b.dataset.act + ']', err); }
    return true;
  }
  ['input', 'pointerdown', 'pointerup'].forEach((type) => root.addEventListener(type, extra));

  root.addEventListener('change', (e) => {
    if (extra(e)) return;
    if (e.target.dataset.act === 'auto') api.send({ t: 'h:setting', key: 'auto', value: e.target.checked });
  });
  root.addEventListener('click', (e) => {
    if (extra(e)) return;
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'INPUT') return;
    const d = b.dataset;
    switch (d.act) {
      case 'next': api.send({ t: 'h:next' }); break;
      case 'reset': if (confirm('Go back to the lobby and clear all scores?')) api.send({ t: 'h:reset' }); break;
      case 'pause': api.send({ t: 'h:pause', v: d.v === '1' }); break;
      case 'time': api.send({ t: 'h:time', sec: Number(d.sec) }); break;
      case 'level': if (confirm(`Jump to Level ${d.level}? Scores of the current level are kept.`)) api.send({ t: 'h:level', level: Number(d.level) }); break;
      case 'restart': if (confirm('Replay this level from the briefing?')) api.send({ t: 'h:restart' }); break;
      case 'set': api.send({ t: 'h:setting', key: d.key, value: Number(d.v) }); break;
      case 'kick': if (confirm('Remove this player?')) api.send({ t: 'h:kick', id: d.id }); break;
      case 'cycle': {
        const order = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
        api.send({ t: 'h:role', id: d.id, role: order[(order.indexOf(d.role) + 1) % 3] });
        break;
      }
      case 'note': { const t = prompt('Message for the ticker:'); if (t) api.send({ t: 'h:note', text: t }); break; }
      case 'editurl': {
        const v = prompt('Address phones should use (no trailing slash), e.g. http://192.168.1.20:3000', H.joinBase);
        if (v) { H.joinBase = v.trim(); store.set('gl.base', H.joinBase); H.last.stage = ''; H.last.top = ''; render(); }
        break;
      }
    }
  });

  // test hooks / other files: GL.hostApp.H, .send, .api, .render()
  GL.hostApp = { H, send: (o) => H.send(o), render, get api() { return api; } };
})();
