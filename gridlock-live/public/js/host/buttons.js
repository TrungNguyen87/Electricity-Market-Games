// The buttons of the game master. The big screen (js/host.js) and the screen of the game master (js/control.js) use the same ones.
// One press is one step, and what cannot be taken back asks first.
//
//   GL.hostButtons(root, H) -> { dialog, toast, rest }        H = { pub, send(message), render(), restUntil }, and it gets dialog and toast too
//     a button in `root`: data-act="next|skip|pause|time|level|..."      see PRESS below
//     GL.host.actions['ns:name'](dataset, H, event)                      an action of another file (click / input / change), tried first
//   GL.hostButtons.names                                                 the names of all these buttons
(function () {
  const GL = window.GL;
  const { esc } = GL;

  // ── dialogs in the page itself, instead of confirm() and prompt(): they can be read on the projector, filmed and tested ──
  function toast(msg, good) {
    const t = document.createElement('div');
    t.className = `toast${good ? ' is-good' : ''}`;
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2800);
  }

  /**
   * dialog({ title, message, choices, body, inputDefault, input, confirmLabel, onConfirm(value) }). choices = buttons that answer at once: a text, or
   * { value, title, text } for a big one. body = html, inputDefault !== undefined adds a text field, and `input` its attributes. confirmLabel null = only
   * the choices are an answer.
   */
  function dialog({ title, message, choices = [], body = '', inputDefault, input = '', confirmLabel = 'Confirm', onConfirm }) {
    const old = document.getElementById('gl-modal');
    if (old) old.remove();
    const opener = document.activeElement;
    const wrap = document.createElement('div');
    wrap.id = 'gl-modal';
    wrap.className = 'gl-modal';
    wrap.innerHTML = `<div class="card col gl-modal-card" role="dialog" aria-modal="true" aria-labelledby="gl-modal-t">
      <h3 id="gl-modal-t">${esc(title)}</h3>
      ${message ? `<p class="mute gl-modal-msg">${esc(message)}</p>` : ''}
      ${choices.length ? `<div class="row gl-modal-list">${choices.map((c) => (c.text ? `<button type="button" class="btn is-choice" data-choice="${esc(c.value)}"><b>${esc(c.title)}</b><small>${esc(c.text)}</small></button>` : `<button type="button" class="btn small" data-choice="${esc(c)}">${esc(c)}</button>`)).join('')}</div>` : ''}
      ${body}
      ${inputDefault !== undefined ? `<input id="gl-modal-in" class="gl-modal-in" value="${esc(inputDefault)}" aria-label="${esc(title)}" autocomplete="off" ${input}>` : ''}
      <div class="row gl-modal-btns"><button type="button" class="btn small" id="gl-modal-cancel">Cancel</button>${confirmLabel === null ? '' : `<button type="button" class="btn small primary" id="gl-modal-ok">${esc(confirmLabel)}</button>`}</div>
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
    if (ok) {
      ok.onclick = () => {
        const val = inp ? inp.value : true;
        close();
        onConfirm(val);
      };
    }
    for (const b of wrap.querySelectorAll('[data-choice]')) b.onclick = () => { close(); onConfirm(b.dataset.choice); };
    wrap.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.repeat) ev.preventDefault(); // the key that opened this window is still down: that is not a yes
      else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
      else if (ev.key === 'Enter' && ok && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); ok.click(); }
      else if (ev.key === 'Tab') {
        // keep keyboard focus inside the dialog
        const f = [...wrap.querySelectorAll('input,button')];
        const i = f.indexOf(document.activeElement);
        if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
        else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
      }
    });
    if (inp) { inp.focus(); inp.select(); } else (ok || cancel).focus();
    return wrap;
  }

  // ── what every button says to the server ──
  const step = (H) => H.pub && H.pub.stepKey; // the step that somebody was looking at: a press never counts for the next one
  const PRESS = {
    next: (d, H) => H.send({ t: 'h:next', seen: step(H) }),
    skip: (d, H) => H.send({ t: 'h:skip', seen: step(H) }),
    qr: (d, H) => H.send({ t: 'h:qr', v: !H.pub.qr }),
    pause: (d, H) => H.send({ t: 'h:pause', v: d.v === '1' }),
    time: (d, H) => H.send({ t: 'h:time', sec: Number(d.step) }),
    set: (d, H) => H.send({ t: 'h:setting', key: d.key, value: Number(d.value) }),
    step: (d, H) => H.send({ t: 'h:setting', key: d.key, by: Number(d.step) }),
    levels: (d, H) => H.send({ t: 'h:setting', key: 'levels', value: d.v.split(',') }),
    robots: (d, H) => H.send({ t: 'h:setting', key: 'robots', value: d.v === '1' }),
    cycle: (d, H) => H.send({ t: 'h:role', id: d.id }),
    reset: (d, H) => dialog({
      title: 'Back to the lobby', message: `Who plays the next game? Everybody starts again with ${GL.eur(GL.MONEY.start)}.`, confirmLabel: null,
      choices: [
        { value: 'h:reset', title: '👥 The same class', text: 'Everybody stays at the table.' },
        { value: 'h:class', title: '👋 Another class', text: 'An empty table and a new code. The phones of this class go out.' },
      ],
      onConfirm: (t) => H.send({ t, code: H.pub.code }),
    }),
    class: (d, H) => dialog({
      title: 'Another class?', message: 'You get an empty table and a new code. The phones that are in now go out. Your settings stay.',
      confirmLabel: '👋 Another class', onConfirm: () => H.send({ t: 'h:class', code: H.pub.code }),
    }),
    level: (d, H) => {
      const again = GL.played(H.pub).includes(d.level);
      dialog({
        title: `${again ? 'Play' : 'Jump to'} Level ${GL.levelNo(d.level)}${again ? ' again' : ''}?`, confirmLabel: `Start Level ${GL.levelNo(d.level)}`, onConfirm: () => H.send({ t: 'h:level', level: d.level }),
        message: `${GL.LEVELS[d.level].name}. ${again ? 'What everybody earned in this level is gone then, and only the new game counts. The money of the other levels is kept.' : 'The money of finished levels is kept.'}`,
      });
    },
    finish: (d, H) => dialog({
      title: 'To the podium?', confirmLabel: 'To the podium', onConfirm: () => H.send({ t: 'h:finish' }),
      message: `The game ends here, and everybody sees who has won. ${H.pub.phase === 'RESULTS' ? 'All levels that you played count.' : `Level ${GL.levelNo(H.pub.level)} is not ready, so it does not count. The levels before it do.`}`,
    }),
    restart: (d, H) => dialog({ title: 'Replay this level?', message: 'Play this level again from the briefing? The money of the other levels is kept.', confirmLabel: 'Replay level', onConfirm: () => H.send({ t: 'h:restart' }) }),
    replayRoles: (d, H) => dialog({
      title: 'Back to the lobby to change roles?',
      message: 'Players can take another role, and new players can join. After that you play this level again. The money from the other levels is kept.',
      confirmLabel: 'Open role lobby',
      onConfirm: () => H.send({ t: 'h:replayRoles', level: d.level }),
    }),
    kick: (d, H) => dialog({ title: `Remove ${d.name || 'this player'}?`, message: 'This player leaves the room, and a robot takes over the seat.', confirmLabel: 'Remove', onConfirm: () => H.send({ t: 'h:kick', id: d.id }) }),
    note: (d, H) => dialog({ title: 'Announce to the players', message: 'This message appears in the news on the big screen and on every phone (up to 140 characters).', inputDefault: '', confirmLabel: 'Send',
      onConfirm: (t) => { if (t && String(t).trim()) H.send({ t: 'h:note', text: String(t).trim().slice(0, 140) }); } }),
  };

  GL.hostButtons = function hostButtons(root, H) {
    /**
     * After every press and after every new step the big button rests for a moment. Otherwise the second press of a double click, or a press just
     * after a step ended by itself, takes away the next step before anybody saw it. The server checks it too (`seen`).
     */
    const rest = () => void (H.restUntil = Date.now() + 600);
    let held = false; // a key that somebody keeps down presses the button again and again
    document.addEventListener('keydown', (e) => void (held = e.repeat), true);

    function extra(e) {
      const b = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return false;
      const h = GL.host.actions[b.dataset.act];
      const fn = typeof h === 'function' ? h : h && typeof h[e.type] === 'function' ? h[e.type] : null;
      if (!fn) return false;
      try { if (fn.call(h, b.dataset, H, e) !== false) H.render(); } catch (err) { console.error('[host action ' + b.dataset.act + ']', err); }
      return true;
    }
    ['input', 'pointerdown', 'pointerup'].forEach((type) => root.addEventListener(type, extra));
    root.addEventListener('change', (e) => {
      if (extra(e)) return;
      if (e.target.dataset.act === 'setting') H.send({ t: 'h:setting', key: e.target.dataset.key, value: e.target.checked });
    });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.matches('.hb-go, [data-act="next"], [data-act="skip"]')) {
        const early = Date.now() < H.restUntil;
        if (!early || (held && !e.detail)) rest(); // a key (detail 0) that is held down is one long press: every press of it makes the rest longer
        if (early) return;
      }
      if (extra(e) || b.tagName === 'INPUT') return;
      if (Object.hasOwn(PRESS, b.dataset.act)) PRESS[b.dataset.act](b.dataset, H);
    });
    Object.assign(H, { dialog, toast }); // for the files with more actions
    return { dialog, toast, rest };
  };
  GL.hostButtons.names = [...Object.keys(PRESS), 'setting'];
})();
