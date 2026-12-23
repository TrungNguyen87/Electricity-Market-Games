// Host / projector SHELL. It owns the connection, room create/resume, join URL, rendering (#top / #stage / #side through
// GL.morph), timers, delegated actions (incl. the in-page confirm / text dialogs), phase-entry tracking and the ticker event bus.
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
  const H = { pub: null, code: null, info: null, last: { stage: '', side: '', top: '' }, joinBase: null, phaseEnteredAt: 0, phaseSeq: 0, prevPhase: null, restUntil: 0 };
  GL.hostState = H; // the timer bars of js/parts.js read the clock from here
  let api;

  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

  // ── in-page dialogs (replace the native confirm()/prompt()/alert(): they render on the projector, can be filmed and tested) ──
  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }

  /** hostDialog({title, message, choices, inputDefault, confirmLabel, onConfirm(value)}). choices = buttons that answer at once. inputDefault !== undefined adds a text field. */
  function hostDialog({ title, message, choices = [], inputDefault, confirmLabel = 'Confirm', onConfirm }) {
    const old = document.getElementById('gl-modal');
    if (old) old.remove();
    const opener = document.activeElement;
    const wrap = document.createElement('div');
    wrap.id = 'gl-modal';
    wrap.className = 'gl-modal';
    wrap.innerHTML = `<div class="card col gl-modal-card" role="dialog" aria-modal="true" aria-labelledby="gl-modal-t">
      <h3 id="gl-modal-t">${esc(title)}</h3>
      ${message ? `<p class="mute gl-modal-msg">${esc(message)}</p>` : ''}
      ${choices.length ? `<div class="row gl-modal-list">${choices.map((c) => `<button type="button" class="btn small" data-choice="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      ${inputDefault !== undefined ? `<input id="gl-modal-in" class="gl-modal-in" value="${esc(inputDefault)}" aria-label="${esc(title)}" autocomplete="off">` : ''}
      <div class="row gl-modal-btns"><button type="button" class="btn small" id="gl-modal-cancel">Cancel</button><button type="button" class="btn small primary" id="gl-modal-ok">${esc(confirmLabel)}</button></div>
    </div>`;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('#gl-modal-in');
    const ok = wrap.querySelector('#gl-modal-ok');
    const cancel = wrap.querySelector('#gl-modal-cancel');
    const close = () => {
      wrap.remove();
      try { if (opener && opener.focus && document.body.contains(opener)) opener.focus(); } catch {}
    };
    cancel.onclick = close;
    ok.onclick = () => {
      const val = inp ? inp.value : true;
      close();
      onConfirm(val);
    };
    for (const b of wrap.querySelectorAll('[data-choice]')) b.onclick = () => { close(); onConfirm(b.dataset.choice); };
    wrap.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.repeat) ev.preventDefault(); // the key that opened this window is still down: that is not a yes
      else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
      else if (ev.key === 'Enter' && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); ok.click(); }
      else if (ev.key === 'Tab') {
        // keep keyboard focus inside the dialog
        const f = [...wrap.querySelectorAll('input,button')];
        const i = f.indexOf(document.activeElement);
        if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
        else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
      }
    });
    if (inp) { inp.focus(); inp.select(); } else ok.focus();
    return wrap;
  }

  function hostKey() {
    const q = new URLSearchParams(location.search).get('key');
    if (q) { store.set('gl.hostkey', q); history.replaceState(null, '', location.pathname); }
    return store.get('gl.hostkey') || '';
  }

  async function loadInfo() {
    try { H.info = await (await fetch('/api/info')).json(); } catch { H.info = H.info || { lan: [], needsKey: false }; }
  }

  // ── the address for the phones, in the QR code ──
  /**
   * What the host chose in this room. Otherwise PUBLIC_URL, or the address in this browser, or when that is only "localhost": the most likely
   * address of this computer. An address of the computer that was chosen in an earlier room is still good, as long as the computer has it.
   */
  function pickAddress() {
    const { publicUrl, lan } = H.info;
    const here = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    let kept = null;
    try { kept = JSON.parse(store.get('gl.base')); } catch {}
    const good = kept && (!kept.own || lan.includes(kept.url)) && (kept.code === H.code || (kept.own && here && !publicUrl));
    H.joinBase = (good && kept.url) || publicUrl || (here && lan[0]) || location.origin;
  }
  /** What somebody typed, as an address: also without http://, with /host behind it, or without the port. '' = that can not be an address. */
  function toAddress(text) {
    try {
      const u = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`);
      if (!/^[\w.-]+$|^\[[\da-f:.]+\]$/i.test(u.hostname)) return ''; // Chrome also takes "hello world"
      return (!u.port && H.info.lan.find((x) => new URL(x).hostname === u.hostname)) || u.origin;
    } catch { return ''; }
  }
  function setAddress(text) {
    const url = toAddress(text.trim());
    if (!url) return void toast('That is not an address. It looks like http://192.168.1.20:3000');
    store.set('gl.base', JSON.stringify({ code: H.code, url, own: H.info.lan.includes(url) }));
    newAddress();
  }
  function newAddress() {
    const old = H.joinBase;
    pickAddress();
    if (H.joinBase === old || !H.pub) return;
    H.last.stage = H.last.top = '';
    render();
  }
  // A laptop gets another address when it goes to another room, or when the hotspot is switched on
  setInterval(() => void loadInfo().then(newAddress), 10000);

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
        confirmLabel: 'Create room',
        onConfirm: (val) => {
          store.set('gl.hostkey', val || '');
          api.send({ t: 'host:create', key: val || '' });
        },
      });
      return;
    }
    api.send({ t: 'host:create', key });
  }

  H.joinUrl = () => `${H.joinBase || ''}/join/${H.code}`;
  H.send = (o) => api && api.send(o);

  root.innerHTML = `<div class="h-wrap"><div class="hb-top"><div class="hb-logo"><span class="hb-logo-t">⚡ GridLock Live</span></div><div class="grow"></div>${GL.embed ? '' : '<nav class="hb-nav"><a class="hb-nav-a" href="/join">📱 Player join</a><a class="hb-nav-a" href="/demo">🧪 Split preview</a></nav>'}</div><div class="h-body"><div class="h-stage"><div class="card col center" style="padding:32px"><h2>Connecting to GridLock Live host room…</h2><p class="mute">Setting up live WebSocket market engine</p></div></div><div class="h-side"></div></div></div>`;

  loadInfo().then(() => {
    api = GL.connect({
      onStatus: (s) => connEl.classList.toggle('hide', s === 'online'),
      onOpen: startSession,
      onMessage: (m) => {
        if (m.t === 'host:ok') {
          H.code = m.code;
          pickAddress();
          GL.stayAwake();
          store.set('gl.host', JSON.stringify({ code: m.code, token: m.hostToken }));
          if (GL.embed && window.parent !== window) {
            window.parent.postMessage({ type: 'gl:room', code: m.code }, '*');
          }
        } else if (m.t === 'state') {
          if (H.pub && H.pub.stepKey !== m.pub.stepKey) rest();
          H.pub = m.pub;
          trackPhase(m.pub);
          render();
          emitTicker(m.pub);
          if (GL.embed && H.code && window.parent !== window) {
            window.parent.postMessage({ type: 'gl:room', code: H.code }, '*');
          }
        } else if (m.t === 'err') {
          if (m.gone) { store.del('gl.host'); createRoom(); }
          else if (m.fatal) { store.del('gl.hostkey'); root.innerHTML = `<div class="card" style="margin:40px"><h2>${esc(m.msg)}</h2><p>Reload the page to try again.</p></div>`; }
          else toast(m.msg);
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
      }
    }
    showClock();
    if (changed) {
      const stageEl = document.getElementById('stage');
      GL.hooks.hostRender.forEach((fn) => {
        try { fn(stageEl, pub, H); } catch (err) { console.error('[onHostRender]', err); }
      });
    }
  }

  const planningCountdown = GL.planningCountdown();
  function showClock() {
    const el = document.getElementById('tmr');
    if (!el || !H.pub) return;
    const s = GL.secsLeft(H.pub);
    el.textContent = (H.pub.paused ? '⏸ ' : '') + (s != null ? GL.clock(s) : '');
    el.classList.toggle('low', s != null && s <= (H.pub.phase === 'PLAN' ? 15 : 5) && !H.pub.paused);
  }
  setInterval(() => {
    planningCountdown(H.pub);
    showClock();
  }, 250);

  // ───────────────────────── actions ─────────────────────────
  /**
   * One press, one step. After every press and after every new step the big button rests for a moment. Otherwise the second press of a double
   * click, or a press just after a step ended by itself, takes away the next step before anybody saw it. The server checks it too (`seen`).
   */
  function rest() {
    H.restUntil = Date.now() + 600;
  }
  let held = false; // a key that somebody keeps down presses the button again and again
  document.addEventListener('keydown', (e) => void (held = e.repeat), true);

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
    if (e.target.dataset.act === 'setting') api.send({ t: 'h:setting', key: e.target.dataset.key, value: e.target.checked });
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.matches('.hb-go, [data-act="next"]')) {
      const early = Date.now() < H.restUntil;
      if (!early || (held && !e.detail)) rest(); // a key (detail 0) that is held down is one long press: every press of it makes the rest longer
      if (early) return;
    }
    if (extra(e) || b.tagName === 'INPUT') return;
    const d = b.dataset;
    switch (d.act) {
      case 'next': api.send({ t: 'h:next', seen: H.pub && H.pub.stepKey }); break;
      case 'reset':
        hostDialog({ title: 'Back to lobby?', message: 'Go back to the lobby and start again? Everybody begins with the same money.', confirmLabel: 'Back to lobby', onConfirm: () => api.send({ t: 'h:reset' }) });
        break;
      case 'pause': api.send({ t: 'h:pause', v: d.v === '1' }); break;
      case 'time': api.send({ t: 'h:time', sec: Number(d.step) }); break;
      case 'level':
        hostDialog({ title: `Jump to Level ${GL.levelNo(d.level)}?`, message: `${GL.LEVELS[d.level].name}. The money of finished levels is kept.`, confirmLabel: `Start Level ${GL.levelNo(d.level)}`, onConfirm: () => api.send({ t: 'h:level', level: d.level }) });
        break;
      case 'restart':
        hostDialog({ title: 'Replay this level?', message: 'Play this level again from the briefing? The money of the other levels is kept.', confirmLabel: 'Replay level', onConfirm: () => api.send({ t: 'h:restart' }) });
        break;
      case 'replayRoles':
        hostDialog({
          title: 'Back to the lobby to change roles?',
          message: 'Players can take another role, and new players can join. After that you play this level again. The money from the other levels is kept.',
          confirmLabel: 'Open role lobby',
          onConfirm: () => api.send({ t: 'h:replayRoles', level: d.level }),
        });
        break;
      case 'set': api.send({ t: 'h:setting', key: d.key, value: Number(d.value) }); break;
      case 'step': api.send({ t: 'h:setting', key: d.key, by: Number(d.step) }); break;
      case 'levels': api.send({ t: 'h:setting', key: 'levels', value: d.v.split(',') }); break;
      case 'robots': api.send({ t: 'h:setting', key: 'robots', value: d.v === '1' }); break;
      case 'kick':
        hostDialog({ title: 'Remove player?', message: 'Remove this player from the room? A robot takes over the seat.', confirmLabel: 'Remove', onConfirm: () => api.send({ t: 'h:kick', id: d.id }) });
        break;
      case 'cycle': api.send({ t: 'h:role', id: d.id }); break;
      case 'note':
        hostDialog({ title: 'Announce to the players', message: 'This message appears in the news on the big screen and on every phone (up to 140 characters).', inputDefault: '', confirmLabel: 'Send',
          onConfirm: (t) => { if (t && String(t).trim()) api.send({ t: 'h:note', text: String(t).trim().slice(0, 140) }); } });
        break;
      case 'editurl':
        hostDialog({ title: 'Which address for the phones?', choices: H.info.lan, inputDefault: H.joinBase || '', confirmLabel: 'Use this address', onConfirm: setAddress,
          message: `The phones have to be on the same network as this computer. ${H.info.lan.length > 1 ? 'It has these addresses, the most likely one first. Click on one, or type another.' : 'It has this address. Click on it, or type another.'} Does nothing work? Then the network keeps devices apart: use another Wi-Fi, or start the game with npm run start:public.` });
        break;
    }
  });

  // test hooks / other files: GL.hostApp.H, .send, .api, .render()
  GL.hostApp = { H, send: (o) => H.send(o), render, dialog: hostDialog, toast, setAddress, get api() { return api; } };
})();
