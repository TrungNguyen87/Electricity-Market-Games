// The big screen: the SHELL. It owns the connection, room create/resume, join URL, rendering (#top / #stage / #side through GL.morph), timers,
// phase-entry tracking and the ticker event bus. The buttons and the dialogs are in js/host/buttons.js. The same page at /screen/CODE is only there
// to look at (GL.watching): a second projector, an online class, or a copy (small, or in a window) for the game master.
// What is drawn lives in js/host/*.js:
//   GL.host.stages[PHASE](pub, H) -> html for #stage      GL.host.top(pub, H) -> #top      GL.host.side(pub, H) -> #side
//   GL.onHostRender(fn(stageEl, pub, H))   runs after any #top/#stage/#side patch
//   GL.host.events.on('ticker', fn(entry)) fires ONCE for every new line in the news, the oldest one first
//   GL.host.actions['ns:name'](dataset, H, ev)  optional extra data-act handlers (click / input / change), tried first
// H = { pub, code, info, joinBase, joinUrl(), phaseEnteredAt, phaseSeq, prevPhase, send(msg), render(), here }
//   here = show the buttons on this screen, also when the game master has a screen of their own
//   phaseEnteredAt = GL.now() when the current level+phase was first seen; phaseSeq increments on every phase entry,
//   so "start the clearing animation once per phase entry" = compare H.phaseSeq with the last value you handled.
(function () {
  const { esc } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');
  const H = { pub: null, code: null, info: null, last: { stage: '', side: '', top: '' }, joinBase: null, phaseEnteredAt: 0, phaseSeq: 0, prevPhase: null, restUntil: 0, here: false };
  GL.hostState = H; // the timer bars of js/parts.js read the clock from here
  GL.watching = /^\/screen(\/|$)/.test(location.pathname);
  document.body.classList.toggle('is-watching', GL.watching);
  if (GL.watching && (GL.embed || window.name === GL.windows.COPY)) GL.sfx.muted = true; // the copy of the game master has no sound of its own. Not setMuted(): that also changes the big screen in this browser
  let api;
  H.joinUrl = () => `${H.joinBase || ''}/join/${H.code}`;
  H.send = (o) => api && api.send(o);
  H.render = render;
  const { dialog, toast, rest } = GL.hostButtons(root, H);

  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };

  const ROOM = GL.embed ? 'gl.host.demo' : 'gl.host'; // the room of this browser. The one of /demo is only for practice: /host must not open that one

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
  /** Another class came in, so the room has another code. The address that the host chose is still the right one. */
  function newCode(code) {
    let kept = null;
    try { kept = JSON.parse(store.get('gl.base')); } catch {}
    if (kept && kept.code === H.code) store.set('gl.base', JSON.stringify({ ...kept, code }));
    if (GL.watching) history.replaceState(null, '', `/screen/${code}${location.search}`);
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
    let saved = null;
    try { saved = JSON.parse(store.get(ROOM)); } catch {}
    if (GL.watching) return watch(H.code || (location.pathname.split('/')[2] || '').toUpperCase() || (saved && saved.code));
    if (saved) return void api.send({ t: 'host:resume', code: saved.code, hostToken: saved.token });
    createRoom();
  }
  /** Only look at a room. The address has the code (/screen/ABCD), or somebody types it. */
  function watch(code) {
    if (code) return void api.send({ t: 'watch', code });
    dialog({ title: 'Which room do you want to see?', message: 'The code of the room is at the top of the big screen.', inputDefault: '', input: 'maxlength="4" autocapitalize="characters"', confirmLabel: 'Show it', onConfirm: (c) => watch(c.trim().toUpperCase()) });
  }
  function createRoom() {
    const key = hostKey();
    if (H.info.needsKey && !key) {
      dialog({
        title: 'Host key required',
        message: 'This server is protected. Enter the host key to create a room:',
        inputDefault: '',
        confirmLabel: 'Create room',
        onConfirm: (val) => {
          store.set('gl.hostkey', val || '');
          api.send({ t: 'host:create', key: val || '', robots: GL.embed });
        },
      });
      return;
    }
    api.send({ t: 'host:create', key, robots: GL.embed });
  }

  root.innerHTML = `<div class="h-wrap"><div class="hb-top"><div class="hb-logo"><span class="hb-logo-t">⚡ GridLock Live</span></div><div class="grow"></div>${GL.embed ? '' : '<nav class="hb-nav"><a class="hb-nav-a" href="/join">📱 Player join</a><a class="hb-nav-a" href="/demo">🧪 Split preview</a></nav>'}</div><div class="h-body"><div class="h-stage"><div class="card col center" style="padding:32px"><h2>Connecting to GridLock Live host room…</h2><p class="mute">Setting up live WebSocket market engine</p></div></div><div class="h-side"></div></div></div>`;

  loadInfo().then(() => {
    api = GL.connect({
      onStatus: (s) => connEl.classList.toggle('hide', s === 'online'),
      onOpen: startSession,
      onMessage: (m) => {
        if (m.t === 'host:ok' || m.t === 'watch:ok') {
          if (H.code && H.code !== m.code) newCode(m.code);
          H.code = m.code;
          pickAddress();
          if (!GL.embed) GL.stayAwake();
          if (GL.watching) return;
          store.set(ROOM, JSON.stringify({ code: m.code, token: m.hostToken }));
          if (GL.embed && window.parent !== window) {
            window.parent.postMessage({ type: 'gl:room', code: m.code }, '*');
          }
        } else if (m.t === 'state') {
          if (H.pub && H.pub.stepKey !== m.pub.stepKey) rest();
          if (H.pub && !H.pub.remote !== !m.pub.remote) {
            H.here = false;
            toast(m.pub.remote ? '🎛️ Connected. You find the buttons on your own screen now' : '🎛️ The buttons are here again', true);
          }
          const moved = m.pub.moved && !(H.pub && H.pub.moved);
          H.pub = m.pub;
          if (moved) loadInfo().then(newAddress); // the phones have a new address: it has to be in the QR code at once
          trackPhase(m.pub);
          render();
          emitTicker(m.pub);
          if (GL.embed && H.code && window.parent !== window) {
            window.parent.postMessage({ type: 'gl:room', code: H.code }, '*');
          }
        } else if (m.t === 'err') {
          if (GL.watching && m.gone) { H.code = null; if (GL.embed) message(m.msg); else { toast(m.msg); watch(); } }
          else if (m.gone) { store.del(ROOM); createRoom(); }
          else if (m.fatal) { store.del('gl.hostkey'); message(m.msg); }
          else toast(m.msg);
        }
      },
    });
  });

  function message(text) {
    H.pub = null; // nothing is drawn over it
    root.innerHTML = `<div class="card" style="margin:40px"><h2>${esc(text)}</h2><p>Reload the page to try again.</p></div>`;
  }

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

  let newest = null; // the number of the newest line that was here already. null = the first state: what happened before this page was open is not news
  function emitTicker(pub) {
    const [top] = pub.ticker; // the newest line is in front
    const id = top ? top.id : 0;
    const last = newest;
    newest = id; // lower than before = a new room
    if (last !== null && id > last) for (const t of pub.ticker.filter((x) => x.id > last).reverse()) GL.host.events.emit('ticker', t);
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
      root.innerHTML = `<div class="h-wrap"><div class="h-top" id="top"></div><div class="h-body"><div class="h-stage" id="stage"></div><div class="h-side" id="side"></div></div><div id="code"></div></div>`;
      H.last = { stage: '', side: '', top: '', code: '' };
    }
    const parts = { top: part('top', GL.host.top, pub), stage: stageHtml(pub), side: part('side', GL.host.side, pub), code: part('code', GL.host.bigCode, pub) };
    let changed = false;
    for (const k of ['top', 'stage', 'side', 'code']) {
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

  GL.host.actions['host:address'] = {
    click: () => void dialog({ title: 'Which address for the phones?', choices: H.info.lan, inputDefault: H.joinBase || '', confirmLabel: 'Use this address', onConfirm: setAddress,
      message: `The phones have to be on the same network as this computer. ${H.info.lan.length > 1 ? 'It has these addresses, the most likely one first. Click on one, or type another.' : 'It has this address. Click on it, or type another.'} Does nothing work? Then the network keeps devices apart: use another Wi-Fi, or start the game with npm run start:public.` }),
  };

  // test hooks / other files: GL.hostApp.H, .send, .api, .render()
  GL.hostApp = { H, send: (o) => H.send(o), render, dialog, toast, setAddress, get api() { return api; } };
})();
