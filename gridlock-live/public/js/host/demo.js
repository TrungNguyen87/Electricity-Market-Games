// "Show a phone": the teacher shows on the big screen what the phone of one role looks like, and clicks through it.
//
// The phone in the frame is the real phone page (/?sim=1&embed=1). Behind it runs a practice game of its own, with the real rules in this
// browser (/engine/*.js, see ENGINE in server/server.js) and robots in all other seats. So the class can see and try every step of every level,
// nobody in the real game notices it, and nothing is saved. The clock of the real game stands still while the window is open.
//
//   GL.host.demo = { open(H, role?, level?), close(), state }      the button is in the top bar (js/host/board.js), data-act="demo:open"
//   frame -> here   { glSim: 'ready' } | { glSim: 'act', msg }                       (js/player.js)
//   here -> frame   { glSim: 'state', did, pub, me } | { glSim: 'toast', msg } | { glSim: 'resetUi' }
(function () {
  const GL = window.GL;
  const { esc, ROLE } = GL;
  const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const D = { box: null, frame: null, ready: false, Game: null, game: null, id: null, role: 'HOUSEHOLD', level: GL.ORDER[0], sent: -1, timer: null, resume: null, html: '' };

  // ───────────── the practice game ─────────────
  function fresh() {
    const g = new D.Game('DEMO', '');
    g.settings.pace = 2; // time to talk
    D.id = g.addPlayer('Sam', D.role).id;
    g.jumpToLevel(D.level);
    Object.assign(D, { game: g, sent: -1 });
    post({ glSim: 'resetUi' });
    push();
  }

  function post(msg) {
    if (D.ready && D.frame.contentWindow) D.frame.contentWindow.postMessage(msg, location.origin);
  }

  function push() {
    const g = D.game;
    if (!g || !D.box) return;
    const { plans, ...pub } = g.publicView(); // plans are only for the big screen
    post({ glSim: 'state', did: D.did, pub, me: g.privateView(D.id) });
    D.sent = g.version;
    if (pub.level) D.level = pub.level;
    text(pub);
  }

  function loop() {
    const g = D.game;
    if (!g) return;
    g.tick(Date.now());
    if (g.version !== D.sent) push();
  }

  function onMessage(ev) {
    if (!D.frame || ev.source !== D.frame.contentWindow || !ev.data) return;
    if (ev.data.glSim === 'ready') {
      D.ready = true;
      D.did = 0; // the number of the last message from this phone
      push();
    } else if (ev.data.glSim === 'act' && D.game) {
      const g = D.game;
      const seat = g.actorOf(D.id);
      const msg = ev.data.msg || {};
      D.did = msg.k;
      const err = seat && g.play(seat, msg);
      if (err) post({ glSim: 'toast', msg: err });
      g.touch();
      push();
    }
  }

  // ───────────── the window ─────────────
  function text(pub) {
    const L = GL.LEVELS[D.level];
    const job = L[D.role];
    const last = pub.phase === 'RESULTS' && D.level === GL.ORDER[GL.ORDER.length - 1];
    const phase = (p, i) => `<li class="${i === pub.step ? 'is-on' : i < pub.step ? 'is-past' : ''}"${i === pub.step ? ' aria-current="step"' : ''}>${esc(GL.PHASE[p])}</li>`;
    const html = `<header><h2>🎭 The phone of a ${esc(ROLE[D.role].name)}</h2><button type="button" class="btn small hb-btn" data-dm="close">✕ Close</button></header>
      <p>A practice game with robots. Click on the phone, just like you will do on your own.</p>
      <div class="dm-tabs" role="group" aria-label="Role">${ROLES.map((r) => `<button type="button" data-dm="role" data-v="${r}" aria-pressed="${r === D.role}" style="--rc:${ROLE[r].color}"><i aria-hidden="true">${ROLE[r].icon}</i>${esc(ROLE[r].name)}</button>`).join('')}</div>
      <div class="dm-tabs is-levels" role="group" aria-label="Level">${GL.ORDER.map((l) => `<button type="button" data-dm="level" data-v="${l}" aria-pressed="${l === D.level}"><i>${GL.levelNo(l)}</i>${esc(GL.LEVELS[l].name)}</button>`).join('')}</div>
      <section class="dm-job"><h3>${esc(job.goal)}</h3><ol>${job.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><p>${esc(job.points)}</p></section>
      <ol class="dm-steps" aria-label="Steps of this level">${pub.phases.map(phase).join('')}</ol>
      <footer><button type="button" class="btn primary hb-btn" data-dm="next" data-step="1"${last ? ' disabled' : ''}>Next step ▶</button><button type="button" class="btn small hb-btn" data-dm="again">↺ Start this level again</button></footer>`;
    if (html === D.html) return;
    D.html = html;
    GL.morph(D.box.querySelector('.dm-text'), html);
  }

  function onClick(e) {
    if (e.target === D.box) return close();
    const b = e.target.closest('[data-dm]');
    if (!b) return undefined;
    const { dm, v } = b.dataset;
    if (dm === 'close') return close();
    if (!D.game) return undefined;
    if (dm === 'next') D.game.advance();
    else {
      if (dm === 'role') D.role = v;
      if (dm === 'level') D.level = v;
      const { step } = D.game;
      const same = dm === 'role' && step > 0; // another role in the same level: go on where we were
      fresh();
      for (let i = 0; same && i < 12 && D.game.step < step && D.game.level === D.level; i++) D.game.advance();
    }
    push();
    return undefined;
  }

  async function open(H, role = D.role, level = null) {
    if (D.box) return;
    const { pub } = H;
    Object.assign(D, { role, level: level || pub.level || GL.ORDER[0], ready: false, html: '', opener: document.activeElement });
    if (pub.deadline && !pub.paused) {
      H.send({ t: 'h:pause', v: true });
      D.resume = () => H.send({ t: 'h:pause', v: false });
    }
    const box = document.createElement('div');
    box.className = 'gl-modal dm-ov';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Show a phone');
    box.innerHTML = '<div class="dm-box gl-panel parch"><div class="dm-text"><p>One moment…</p></div><div class="dm-phone"><iframe title="The phone of a player" src="/?sim=1&embed=1"></iframe></div></div>';
    box.addEventListener('click', onClick);
    Object.assign(D, { box, frame: box.querySelector('iframe') });
    window.addEventListener('message', onMessage);
    document.body.appendChild(box);
    try {
      if (!D.Game) D.Game = (await import('/engine/engine.js')).Game;
      if (!D.box) return; // closed while it was loading
      fresh();
      D.timer = setInterval(loop, 150);
      box.querySelector('[data-dm="close"]').focus();
    } catch (err) {
      console.error('[demo]', err);
      close();
      GL.hostApp.toast('The practice phone could not be started');
    }
  }

  function close() {
    if (!D.box) return;
    clearInterval(D.timer);
    window.removeEventListener('message', onMessage);
    D.box.remove();
    if (D.resume) D.resume();
    if (D.opener && D.opener.isConnected) D.opener.focus();
    Object.assign(D, { box: null, frame: null, game: null, timer: null, resume: null });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  GL.host.demo = { open, close, state: D };
  GL.host.actions['demo:open'] = { click: (d, H) => { open(H); return false; } };
})();
