// The screen of the game master (/control): a phone, a tablet, or a second window. With it nobody has to look at the big screen: it tells what to say, what
// the class sees, who is still busy and whom to ask something, and it has the same buttons (js/host/buttons.js). What the class must not see, like the
// closed envelopes, is only here.
//
// How a device gets in (server: "who may do what"):
//   - in the browser of the big screen: that one keeps the secret of the room in localStorage('gl.host'), so it works at once. That is the second window
//     on one computer (js/host/windows.js). It may also open first: then it waits until the big screen has made a room
//   - another device: it shows a number, and somebody types that number on the big screen. After that it has a key of its own, localStorage('gl.control'):
//     so it comes back by itself after a reload, and when the phone wakes up.
(function () {
  const GL = window.GL;
  const { esc, eur, ROLE } = GL;
  const root = document.getElementById('root');
  const connEl = document.getElementById('conn');
  const H = { pub: null, me: null, restUntil: 0, send: (o) => api && api.send(o), render };
  GL.hostState = H;
  GL.sfx.muted = true; // the big screen makes the sounds. Not setMuted(): that would also change the big screen in this browser
  const S = { page: 'wait', code: null, key: null, number: null, text: '', tries: [], look: 0, live: false, busy: 0, stepKey: null, at: 0, slow: false };
  const { dialog, toast, rest } = GL.hostButtons(root, H);
  let api;

  const LOOK_MS = 8000; // how long the envelopes stay open
  const FEW = 8; // so many names fit under "Waiting for". More people than this: only the number
  const SLOW_MS = 20000; // so long everybody may read and think. Who has not touched the phone after that, may be lost
  const store = {
    get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del: (k) => { try { localStorage.removeItem(k); } catch {} },
  };
  const wide = () => !!(window.matchMedia && window.matchMedia('(min-width: 900px)').matches);
  const inPath = () => (location.pathname.split('/')[2] || '').toUpperCase().slice(0, 4);

  // ───────────── getting in ─────────────
  /** Every way in, the best one first. When the server says "that room is gone", the next one gets its turn. */
  function enter(code = inPath()) {
    const host = store.get('gl.host');
    const own = store.get('gl.control');
    const good = (x) => x && x.code && (!code || x.code === code);
    S.tries = [
      S.key && { t: 'control:resume', code: S.code, key: S.key },
      good(host) && { t: 'host:resume', code: host.code, hostToken: host.token, as: 'control' },
      good(own) && own.key !== S.key && { t: 'control:resume', code: own.code, key: own.key },
      code && { t: 'control:ask', code },
    ].filter(Boolean);
    tryNext('');
  }
  function tryNext(text) {
    const next = S.tries.shift();
    if (next) api.send(next);
    else page('form', { text });
  }
  function page(name, more = {}) {
    Object.assign(S, { text: '' }, more, { page: name });
    if (name !== 'desk') H.pub = H.me = null;
    render();
  }

  function onMessage(m) {
    if (m.t === 'control:ok') {
      Object.assign(S, { code: m.code, key: m.key, tries: [] });
      if (inPath() && inPath() !== m.code) history.replaceState(null, '', `/control/${m.code}`); // another class came in: the room has another code
      store.set('gl.control', { code: m.code, key: m.key });
      GL.stayAwake();
    } else if (m.t === 'control:number') {
      Object.assign(S, { code: m.code });
      page('number', { number: m.number });
    } else if (m.t === 'state') {
      const { pub, me } = m;
      if (S.stepKey !== pub.stepKey) {
        if (S.stepKey) rest();
        Object.assign(S, { look: 0, at: Date.now(), slow: false });
      } else if (S.busy && me.busy && !me.busy.length && navigator.vibrate) navigator.vibrate(80); // everybody is ready: you can feel it
      Object.assign(S, { stepKey: pub.stepKey, busy: (me.busy || []).length });
      Object.assign(H, { pub, me });
      page('desk');
    } else if (m.t === 'err') {
      if (!m.gone) return void (m.fatal ? page('stop', { text: m.msg }) : toast(m.msg));
      const wasIn = S.page === 'desk';
      if (S.key) store.del('gl.control');
      S.key = null;
      if (wasIn && !S.tries.length) page('stop', { text: m.msg }); // the big screen took the buttons back. Do not ask again by itself
      else tryNext(m.msg);
    }
  }

  // ───────────── before you are in ─────────────
  const card = (key, title, inner, cls = '') => `<section class="ct-card ${cls}" data-key="${key}"><h2>${title}</h2>${inner}</section>`;
  const bigButton = (text) => `<button type="button" class="ct-btn" data-act="windows:big">${text}</button>`;
  const DOOR = {
    wait: () => '<p class="ct-door-p">Looking for the room…</p>',
    form: () => `<h1>🎛️ The screen of the game master</h1><p class="ct-door-p">Which room? The code is at the top of the big screen.</p>
      <input id="ct-code" class="ct-code" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Room code" data-keep>
      <button type="button" class="ct-btn is-go" data-act="desk:enter">Go on ▶</button>${S.text ? `<p class="ct-door-err" role="alert">${esc(S.text)}</p>` : ''}
      ${GL.windows.computer() ? `<p class="ct-door-p">Is there no big screen yet?</p>${bigButton('🖥️ Open the big screen')}` : ''}`,
    number: () => `<h1>🎛️ Lead the game from this screen</h1><p class="ct-door-p">Type this number on the big screen of room <b>${esc(S.code)}</b>:</p>
      <p class="ct-number" aria-label="Number ${esc(S.number.split('').join(' '))}">${S.number.split('').map((c) => `<b>${c}</b>`).join('')}</p>
      <p class="ct-door-p is-small">On the big screen, press <b>🎛️ Lead the game from my phone</b>. During the game you find it in <b>⚙️ More controls</b>. No buttons there? Then first press <b>🎛️</b> at the top.</p>
      <p class="ct-door-p is-small">Do you play along? <a href="/join/${esc(S.code)}">Then join as a player</a></p>`,
    stop: () => `<h1>🎛️ Not connected</h1><p class="ct-door-p">${esc(S.text)}</p><button type="button" class="ct-btn is-go" data-act="desk:again">Connect again</button>`,
  };

  // ───────────── the desk ─────────────
  function top(pub) {
    const lobby = pub.phase === 'LOBBY';
    const left = lobby ? GL.minutes(pub.levels, pub.settings.pace) : GL.host.minutesLeft(pub);
    const title = lobby ? 'Lobby' : pub.phase === 'FINAL' ? 'The podium' : `<i>${GL.levelNo(pub.level)}</i><span>${esc(GL.LEVELS[pub.level].name)}</span>`;
    const steps = lobby || pub.phase === 'FINAL' ? '' : `<ol class="ct-steps" aria-hidden="true">${pub.phases.map((p, i) => `<li class="${i < pub.step ? 'is-past' : i === pub.step ? 'is-on' : ''}"></li>`).join('')}</ol>`;
    const phase = steps ? `<span class="ct-phase">${esc(GL.PHASE_SHORT[pub.phase] || GL.PHASE[pub.phase])}</span>` : ''; // the lobby and the podium have it in the title
    return `<div class="ct-top-1"><span class="ct-room" aria-label="Room ${esc(pub.code)}">${esc(pub.code)}</span><h1>${title}</h1><b class="ct-clock" id="tmr" data-keep></b></div>
      <div class="ct-top-2">${steps}${phase}${left ? `<span class="ct-left">about ${left} min ${lobby ? '' : 'left'}</span>` : ''}</div>`;
  }

  function now(pub, me) {
    const m = GL.host.monitor(pub, me);
    const { count: c, busy } = m;
    const idle = S.slow ? m.idle : [];
    const bar = c && c.of ? `<div class="ct-bar" role="img" aria-label="${c.n} of ${c.of}"><i style="width:${Math.min(100, Math.round((c.n / c.of) * 100))}%"></i></div>` : '';
    return card('now', m.title, `${c ? `<p class="ct-count${c.of && c.n >= c.of ? ' is-full' : ''}"><b>${c.n}${c.of ? `<small> of ${c.of}</small>` : ''}</b> ${c.text}</p>${bar}` : ''}
      ${busy.length && busy.length <= FEW ? `<p class="ct-busy"><span>⏳ Waiting for</span>${busy.map((n) => `<b>${esc(n)}</b>`).join('')}</p>` : ''}
      ${idle.length ? `<p class="ct-idle">🚶 Walk to ${GL.names(idle.map((n) => `<b>${esc(n)}</b>`))}: no tap on ${idle.length === 1 ? 'that phone' : 'those phones'} yet.</p>` : ''}
      ${me.screens === 0 && GL.windows.computer() ? bigButton('🖥️ Open the big screen again') : ''}
      ${m.facts.length ? `<ul class="ct-facts">${m.facts.map((f) => `<li class="${f.tone ? `is-${f.tone}` : ''}"><i aria-hidden="true">${f.icon}</i><span>${f.text}</span></li>`).join('')}</ul>` : ''}`, 'is-now');
  }

  function say(pub) {
    const { script: s, cards } = GL.host.desk(pub);
    if (!s) return '';
    return card('say', `<small>Say this</small>${esc(s.title)}`, `${s.say.map((t) => `<p>${esc(t)}</p>`).join('')}
      ${cards ? `<p class="ct-cards"><i aria-hidden="true">${pub.cards.open ? '🃏' : '🕵️'}</i> ${esc(cards)}</p>` : ''}
      ${s.ask ? `<p class="ct-ask"><i aria-hidden="true">❓</i> ${esc(s.ask)}</p>` : ''}${s.tip ? `<p class="ct-tip"><i aria-hidden="true">💡</i> ${esc(s.tip)}</p>` : ''}`, 'is-say');
  }

  /** What the class looks at now, in words: so the game master can talk about it without turning around. */
  function wall(pub) {
    const html = GL.host.wall(pub);
    if (pub.qr) return card('wall', '🖥️ On the big screen now', `<p>📱 The QR code, as big as the screen. It goes away with your next step.</p><button type="button" class="ct-btn" data-act="qr">📱 Close the QR code</button>`, 'is-wall');
    return html && card('wall', '🖥️ On the big screen now', html, 'is-wall');
  }

  function names(pub, me) {
    const list = GL.host.ask(pub, me);
    if (!list.length) return '';
    const show = pub.phase === 'RESULTS' && pub.page === null; // on the first page of the results everybody can see how somebody got the points
    return card('names', '🙋 Ask one of these', `<ul class="ct-names">${list.map((x) => `<li data-key="n-${esc(x.id)}"><i aria-hidden="true">${ROLE[x.role].icon}</i><span><b>${esc(x.name)}</b> ${x.text}</span>
      ${show ? `<button type="button" class="ct-btn is-small" data-act="desk:who" data-id="${pub.who === x.id ? '' : esc(x.id)}" aria-pressed="${pub.who === x.id}">${pub.who === x.id ? 'Close' : 'Show'}</button>` : ''}</li>`).join('')}</ul>`);
  }

  /** The closed envelopes. They are open for a few seconds only: a phone lies on a table, and people walk by. */
  function envelopes(pub, me) {
    if (!me.sealed) return '';
    const open = S.look > Date.now();
    const list = open ? GL.host.look(pub, me) : [];
    return card('look', '✉️ The closed envelopes', `<button type="button" class="ct-btn" data-act="desk:look" aria-expanded="${open}">${open ? 'Close them' : '👁️ Have a quick look'}</button>
      ${open ? `<ul class="ct-look">${list.map((x) => `<li class="${x.ready ? '' : 'is-open'}"><i aria-hidden="true">${ROLE[x.role].icon}</i><b>${esc(x.name)}</b><span>${x.text}${x.own ? `<small>${x.own}</small>` : ''}</span></li>`).join('')}</ul>` : '<p class="ct-mute">For yourself. They close again by themselves.</p>'}`);
  }

  // ───────────── the players ─────────────
  function players(pub, me) {
    const busy = new Set(me.busy || []);
    const idle = new Set(S.slow ? me.idle : []);
    const lobby = pub.phase === 'LOBBY';
    const list = pub.players.slice().sort((a, b) => (lobby ? 0 : b.bank - a.bank));
    const row = (p) => {
      const next = !lobby && p.nextRole !== p.role ? ` → ${ROLE[p.nextRole].icon}` : '';
      return `<li data-key="p-${esc(p.id)}" class="${p.connected ? '' : 'is-off'}"><span class="ct-p-n"><b>${esc(p.name)}</b><small>${!p.connected ? '📵 no connection' : p.pending ? 'plays from the next level' : lobby ? ROLE[p.role].name : `${idle.has(p.id) ? '🚶 no tap yet · ' : busy.has(p.id) ? '⏳ busy · ' : busy.size && p.role !== 'GUARDIAN' ? '✓ ready · ' : ''}${eur(p.bank)}`}</small></span>
        <button type="button" class="ct-btn is-small" data-act="cycle" data-step="1" data-id="${esc(p.id)}" aria-label="${esc(p.name)} is a ${esc(ROLE[p.nextRole].name)}${next ? ' from the next level' : ''}. Tap for another role">${ROLE[p.role].icon}${next}</button>
        <button type="button" class="ct-btn is-small" data-act="kick" data-id="${esc(p.id)}" data-name="${esc(p.name)}" aria-label="Remove ${esc(p.name)}">✕</button></li>`;
    };
    const inner = list.length ? `<ul class="ct-players">${list.map(row).join('')}</ul>${lobby ? '' : `<p class="ct-mute">Another role counts from the next level.${pub.masked ? ' The money is without the secret cards.' : ''}</p>`}` : '<p class="ct-mute">Nobody yet. The code and the QR code are on the big screen.</p>';
    return lobby ? card('players', `👥 Players <small class="ct-n">${list.length}</small>`, inner) : `<details class="ct-card" data-key="players"${wide() ? ' open' : ''}><summary>👥 Players and roles <small class="ct-n">${list.length}</small></summary><div class="ct-in">${inner}</div></details>`;
  }

  // ───────────── the lobby, and the rest of the buttons ─────────────
  const seg = (list) => `<div class="ct-seg">${list.map(([text, attrs, on]) => `<button type="button" ${attrs} aria-pressed="${!!on}" class="${on ? 'is-on' : ''}">${text}</button>`).join('')}</div>`;
  const check = (pub, [key, title, text]) => `<label class="ct-check"><input type="checkbox" data-act="setting" data-key="${key}"${pub.settings[key] ? ' checked' : ''}><span><b>${title}</b><small>${text}</small></span></label>`;
  const speed = ({ settings: { pace } }) => `<div class="ct-row"><span><b>Speed</b><small>How long the clocks run</small></span>${seg(GL.SETTINGS.speeds.map(([v, name]) => [name, `data-act="set" data-key="pace" data-value="${v}"`, pace === v]))}</div>`;
  const stepper = (key, v, lo, hi, label) => `<span class="ct-stepper"><button type="button" class="ct-btn is-small" data-act="step" data-key="${key}" data-step="-1" aria-label="${label}: less"${v <= lo ? ' disabled' : ''}>−</button><output>${v}</output><button type="button" class="ct-btn is-small" data-act="step" data-key="${key}" data-step="1" aria-label="${label}: more"${v >= hi ? ' disabled' : ''}>+</button></span>`;

  function chairs(pub) {
    const off = GL.host.before(pub);
    return (off ? `<p class="ct-need"><span>📵 <b>${off} phones are off.</b> Does another class come in?</span><button type="button" class="ct-btn" data-act="class">👋 Another class</button></p>` : '') + need(pub);
  }
  function need(pub) {
    return pub.missing ? `<p class="ct-need"><span>👥 <b>${pub.missing} more ${pub.missing === 1 ? 'player' : 'players'} needed.</b></span><button type="button" class="ct-btn" data-act="robots" data-v="1">🤖 Robots take the empty chairs</button></p>`
      : pub.players.length < 4 ? '<p class="ct-need"><span>🤖 Robots take the empty chairs.</span><button type="button" class="ct-btn" data-act="robots" data-v="0">Wait for more people</button></p>' : '';
  }

  function settings(pub) {
    const st = pub.settings;
    const { lessons, levels } = GL.host.today(pub);
    return `${card('today', `📅 Today: ${GL.minutes(pub.levels, st.pace)} minutes`, `${seg(lessons.map((x) => [x.name, `data-act="levels" data-v="${x.to}"`, x.on]))}
        <ul class="ct-levels">${levels.map((x) => `<li><button type="button" data-act="levels" data-v="${x.to}" aria-pressed="${x.on}"${x.off ? ' disabled' : ''}><i>${GL.levelNo(x.level)}</i><span>${esc(GL.LEVELS[x.level].name)}</span><b>${x.on ? '✓' : 'not today'}</b></button></li>`).join('')}</ul>`)}
      <details class="ct-card" data-key="set"><summary>⚙️ Settings</summary><div class="ct-in">${GL.SETTINGS.checks.filter(([, , , level]) => !level || pub.levels.includes(level)).map((c) => check(pub, c)).join('')}${speed(pub)}
        <div class="ct-row"><span><b>Most players</b></span>${stepper('maxPlayers', st.maxPlayers, 4, 30, 'Most players')}</div>
        ${Object.entries(GL.SETTINGS.robots).map(([role, [key, most]]) => `<div class="ct-row"><span><b>${ROLE[role].icon} Extra robots</b><small>${ROLE[role].name}</small></span>${stepper(key, st[key], 0, most, `Extra robots, ${ROLE[role].name}`)}</div>`).join('')}</div></details>`;
  }

  function more(pub) {
    const over = pub.phase === 'FINAL';
    const b = (act, text, attrs = '') => `<button type="button" class="ct-btn" data-act="${act}" ${attrs}>${text}</button>`;
    return `<details class="ct-card" data-key="more"><summary>⚙️ More controls</summary><div class="ct-in">
      ${over ? '' : `${b('finish', '🏁 To the podium', GL.played(pub).length ? '' : 'disabled')}
      <div class="ct-grid">${b('note', '📣 Announce')}${b('qr', pub.qr ? '📱 Close the QR code' : '📱 Show the QR code')}${b('restart', '↺ Replay')}${b('replayRoles', '🎭 New roles', `data-level="${pub.level}"`)}${b('reset', '🚪 Back to the lobby')}</div>`}
      <h3>${over ? 'Time left? Play one more level. The money is kept' : 'Jump to a level'}</h3>${seg(GL.ORDER.map((l) => [`L${GL.levelNo(l)}`, `data-act="level" data-level="${l}" aria-label="Level ${GL.levelNo(l)}, ${esc(GL.LEVELS[l].name)}"`, !over && l === pub.level]))}
      ${over ? '' : `${check(pub, GL.SETTINGS.checks.find(([key]) => key === 'auto'))}${speed(pub)}`}
      ${b('desk:leave', '🎛️ Stop leading from this screen')}</div></details>`;
  }

  /** The buttons at the bottom. While a race runs, Pause is the big one: a race cannot wait. */
  function buttons(pub) {
    const { go } = GL.host.desk(pub);
    const running = !['LOBBY', 'FINAL'].includes(pub.phase);
    const race = pub.phase === 'RACE' && pub.day.stage === 'race';
    const small = (act, text, attrs = '') => `<button type="button" class="ct-btn" data-act="${act}" ${attrs}>${text}</button>`;
    const pause = (cls, on, off) => `<button type="button" class="ct-btn ${cls}" data-act="pause" data-v="${pub.paused ? 0 : 1}">${pub.paused ? on : off}</button>`;
    const time = (sec, text) => small('time', text, `data-step="${sec}"${pub.deadline ? '' : ' disabled'}`);
    return `<p class="ct-note${go.calm ? ' is-warn' : ''}">${pub.paused ? '⏸ The game is paused' : go.note || ''}</p>
      ${race ? pause('is-go', '▶ Go on with the race', '⏸ Pause the race') : `<button type="button" class="ct-btn is-go hb-go${go.calm ? ' is-calm' : ''}" data-act="${go.act}"${go.off ? ' disabled' : ''}>${go.text}</button>`}
      ${running ? `<div class="ct-small">${go.skip && !pub.deadline && !pub.paused ? '' : `${race ? small('next', go.text) : pause('', '▶ Go on', '⏸ Pause')}${time(30, '+30 s')}${time(-10, '−10 s')}`}${go.skip ? small('skip', go.skip) : ''}</div>` : ''}`;
  }

  // ───────────── drawing ─────────────
  const last = {};
  function patch(id, html) {
    if (last[id] === html) return;
    last[id] = html;
    GL.morph(document.getElementById(id), html);
  }

  function render() {
    const { pub, me } = H;
    const door = S.page !== 'desk' || !pub;
    if (root.dataset.page !== (door ? 'door' : 'desk')) {
      root.dataset.page = door ? 'door' : 'desk';
      for (const k of Object.keys(last)) delete last[k];
      S.live = false;
      root.innerHTML = door ? '<main class="ct-door" id="door"></main>'
        : `<header class="ct-top" id="top"></header><main class="ct-main"><div class="ct-col" id="stage"></div><div class="ct-col"><div class="ct-col" id="side"></div>
            <section class="ct-card ct-live"><button type="button" class="ct-btn" data-act="desk:live" id="live"></button><div id="view"></div><div class="ct-col" id="window"></div></section><div class="ct-col" id="more"></div></div></main><footer class="ct-foot" id="foot"></footer>`;
    }
    if (door) return patch('door', DOOR[S.page === 'desk' ? 'wait' : S.page]());
    const lobby = pub.phase === 'LOBBY';
    patch('top', top(pub));
    const seen = lobby ? '' : wall(pub); // on a phone it comes after the words to say, on a laptop next to them
    patch('stage', lobby ? now(pub, me) + chairs(pub) + settings(pub) : now(pub, me) + envelopes(pub, me) + say(pub) + (wide() ? '' : seen) + names(pub, me));
    patch('side', lobby ? say(pub) : (wide() ? seen : '') + players(pub, me));
    patch('live', S.live ? '🖥️ Close the picture' : '🖥️ Show the big screen as a picture');
    patch('window', !GL.windows.computer() ? '' : bigButton(me.screens ? '🖥️ Open a copy on this computer' : '🖥️ Open the big screen in a window'));
    patch('more', lobby ? `${players(pub, me)}<button type="button" class="ct-btn" data-act="desk:leave">🎛️ Stop leading from this screen</button>` : more(pub)); // in the lobby the players come last: that list grows
    patch('foot', buttons(pub));
    showClock();
  }

  function showClock() {
    const el = document.getElementById('tmr');
    if (!el || !H.pub) return;
    const s = GL.secsLeft(H.pub);
    el.textContent = H.pub.paused ? `⏸ ${s === null ? '' : GL.clock(s)}` : s === null ? '' : GL.clock(s);
    el.classList.toggle('is-low', s !== null && s <= 10 && !H.pub.paused);
  }
  setInterval(() => {
    if (S.look && S.look <= Date.now()) { S.look = 0; render(); }
    if (!S.slow && S.page === 'desk' && Date.now() - S.at >= SLOW_MS) { S.slow = true; render(); }
    showClock();
  }, 250);

  // ───────────── the buttons that only this screen has ─────────────
  /** The picture of the big screen: the same page, only to look at. It is loaded when somebody asks for it. */
  function live() {
    S.live = !S.live;
    const view = document.getElementById('view');
    view.innerHTML = S.live ? `<div class="ct-view"><iframe title="The big screen" tabindex="-1" src="/screen/${esc(H.pub.code)}?embed=1"></iframe></div>` : '';
    fit();
  }
  function fit() {
    const box = document.querySelector('.ct-view');
    if (box) box.style.setProperty('--k', box.clientWidth / 1920);
  }
  window.addEventListener('resize', fit);
  // The big screen has made a room in this browser, and this page still waits at the door: go in
  window.addEventListener('storage', (e) => { if (e.key === 'gl.host' && e.newValue && ['form', 'number'].includes(S.page)) enter(); });

  Object.assign(GL.host.actions, {
    'desk:enter': { click: () => {
      const code = document.getElementById('ct-code').value.trim().toUpperCase();
      if (code) enter(code);
    } },
    'desk:again': { click: () => enter(S.code || inPath()) },
    'desk:look': { click: () => void (S.look = S.look ? 0 : Date.now() + LOOK_MS) },
    'desk:who': { click: (d) => void H.send({ t: 'h:who', id: d.id || null }) },
    'desk:live': { click: live },
    'desk:leave': { click: () => void dialog({ title: 'Stop leading from this screen?', message: 'The buttons come back on the big screen. The game goes on.', confirmLabel: 'Stop', onConfirm: () => H.send({ t: 'h:disconnect' }) }) },
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'ct-code') enter(e.target.value.trim().toUpperCase());
  });

  render();
  api = GL.connect({ onStatus: (s) => connEl.classList.toggle('hide', s === 'online'), onOpen: () => S.page !== 'stop' && enter(), onMessage });
  GL.controlApp = { H, S, render }; // for the tests and the tools
})();
