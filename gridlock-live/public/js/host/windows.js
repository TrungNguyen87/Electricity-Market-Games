// Two windows on one computer: the big screen for the class, on the projector, and the screen of the game master, on the laptop.
// Both pages have this file: /host opens the screen of the game master, and /control opens the big screen. Nobody types a number, because it is the same
// browser: it has the key of the room. (A phone or a tablet as the screen of the game master: js/host/remote.js.)
//
// Where is the projector? Chrome and Edge know it, after they have asked "Allow this page to manage windows on all your displays?". Then every window
// opens at the right place. In another browser, or when somebody says no, the new window opens here, and the game master drags one to the projector.
//
// A browser opens a window only right after a click, and one click is good for one window or for one question. So the question comes first, and when
// that used the click, the page asks for one more. Safari wants the window inside the click itself: without a question nothing waits here.
(function () {
  const GL = window.GL;
  const BIG = 'gridlock-big'; // the names of the windows: a second press uses the same window again
  const DESK = 'gridlock-control';
  const COPY = 'gridlock-copy';

  /** Do the laptop and the projector show different pictures? null = this browser does not tell. */
  const extended = () => (window.screen && typeof window.screen.isExtended === 'boolean' ? window.screen.isExtended : null);
  /** A laptop or a desktop computer: on a phone a second window makes no sense. */
  const computer = () => !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const isFull = () => !!document.fullscreenElement || !!(window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches);

  /**
   * found({ here, mine, other }): the display of this window, the one of the game master (the laptop itself, else the main one), and the biggest one
   * that is not `here`. found(null) = one display, no permission, or a browser that cannot tell.
   */
  function displays(found) {
    if (!window.getScreenDetails || extended() === false) return void found(null);
    window.getScreenDetails().then(({ screens, currentScreen: here }) => {
      const [other] = [...screens].filter((s) => s !== here).sort((a, b) => b.width * b.height - a.width * a.height);
      found(other ? { here, mine: screens.find((s) => s.isInternal) || screens.find((s) => s.isPrimary) || here, other } : null);
    }, () => found(null));
  }

  const place = (left, top, width, height) => `popup,left=${left},top=${top},width=${width},height=${height}`;
  const fill = (s) => place(s.availLeft, s.availTop, s.availWidth, s.availHeight);
  /** On this display, at the right side. The control screen is as small as a phone there: so you see both windows, until you drag one away. */
  function here(width, height) {
    const s = window.screen || {};
    const w = Math.min(width, s.availWidth || width);
    return place((s.availLeft || 0) + (s.availWidth || w) - w, s.availTop || 0, w, Math.min(height, s.availHeight || height));
  }
  function open(url, name, where) {
    const w = window.open(url, name, where);
    if (w) w.focus();
    return w;
  }

  /** The window did not open. The first time the click was used up, or the browser does not like new windows at all: then there is the address. */
  function blocked(H, url, again, second) {
    if (!second) return void H.dialog({ title: 'One more click', message: 'A browser opens a window only right after a click.', confirmLabel: 'Open the window', onConfirm: () => again(H, true) });
    H.dialog({
      title: 'Your browser keeps the window closed', confirmLabel: 'Try again', onConfirm: () => again(H, true),
      message: `Allow pop-up windows for this page: look for a small icon in the address bar. Or open this address in a new window yourself: ${location.origin}${url}`,
    });
  }

  // ───────────── from the big screen: a screen for the game master ─────────────
  function desk(H, second = false) {
    const url = `/control/${H.code}`;
    displays((d) => {
      const swap = d && d.here === d.mine && window.parent === window;
      if (swap && open('/host', BIG, fill(d.other))) return void (location.href = url); // the big screen goes to the projector, and this window becomes yours
      const w = !swap && open(url, DESK, d ? fill(d.mine) : here(480, 1400));
      if (!w) return void blocked(H, url, desk, second);
      letIn(w, H);
      hint();
    });
  }

  /**
   * Inside another page (like the preview of Google AI Studio) the browser keeps things apart: the new window does not have the key of the room, and shows
   * a number. Then nobody has to type it. This page opened that window, so it can read it.
   */
  function letIn(w, H) {
    let times = 100;
    const look = setInterval(() => {
      let s = null;
      try { s = w.closed ? { page: 'closed' } : w.GL.controlApp.S; } catch {} // it is still loading
      if (s && s.page === 'number') H.send({ t: 'h:connect', number: s.number });
      if ((s && s.page !== 'wait') || !--times) clearInterval(look);
    }, 300);
  }

  const DIFFERENT = `<p><b>Laptop and projector have to show different pictures:</b></p>
    <ul><li>Windows: press the <b>Windows key + P</b>, and choose <b>Extend</b></li><li>Mac: open <b>System Settings → Displays</b>, and switch mirroring off</li></ul>`;
  const NOT_HERE = '<p>Is that not possible here? Then the class sees your control screen too. Press <b>Cancel</b>, and choose <b>🎛️ Lead the game from my phone</b>.</p>';
  const ALLOW = 'Your browser asks if this page may manage windows on all your displays. Choose <b>Allow</b>: then every window opens at the right place.';
  /** The button. Two displays, and the browser has nothing to ask: then both windows are there at once. Else it first tells what is going to happen. */
  function two(H) {
    const explain = (help, now) => H.dialog({
      title: '🖥️ Two screens on this computer', confirmLabel: 'Open my control screen', onConfirm: () => desk(H),
      body: `<div class="hb-two"><p>The class looks at the big screen, on the projector. You look at your own control screen, on the laptop.</p>${help}<p class="hb-two-now" role="status">${now}</p>${help && NOT_HERE}</div>`,
    });
    if (extended()) {
      navigator.permissions.query({ name: 'window-management' }).then((x) => (x.state === 'prompt' ? explain('', ALLOW) : desk(H)), () => desk(H));
      return;
    }
    const now = () => (extended() === null ? 'After that, drag the big screen to the projector.' : extended() ? `✅ Very good: two different pictures. ${ALLOW}` : '⏳ Now there is only one picture.');
    const box = explain(DIFFERENT, now());
    let shown = now();
    const look = setInterval(() => {
      if (!box.isConnected) return void clearInterval(look); // somebody closed it
      if (shown !== now()) box.querySelector('.hb-two-now').innerHTML = shown = now();
    }, 400);
  }

  // ───────────── from the screen of the game master: the big screen ─────────────
  /**
   * With the key of this room it is the real big screen. On a second computer, without that key, it is one that only shows the game. Is there a big screen
   * already? Then the class is looking at it: that window stays as it is, and a copy without sound opens here.
   */
  function big(H, second = false) {
    let mine = null;
    try { mine = JSON.parse(localStorage.getItem('gl.host')); } catch {}
    const copy = !!(H.me && H.me.screens);
    const url = !copy && (!H.pub || (mine && mine.code === H.pub.code)) ? '/host' : `/screen/${H.pub.code}`;
    const go = (d) => { if (!open(url, copy ? COPY : BIG, d ? fill(d.other) : here(1280, 760))) blocked(H, url, big, second); };
    if (copy) go(null);
    else displays(go);
  }

  // ───────────── full screen ─────────────
  function full() {
    const page = document.documentElement;
    const go = isFull() && document.exitFullscreen ? document.exitFullscreen() : (page.requestFullscreen || page.webkitRequestFullscreen || (() => null)).call(page);
    if (go && go.catch) go.catch(() => {}); // F11 is another kind of full screen: a page cannot end that one
  }
  /** What to do with the window that the class sees. It goes away with full screen. That click also switches the sound on: a browser wants one for that. */
  function hint() {
    if (isFull() || document.querySelector('.hb-hint')) return;
    const el = document.createElement('div');
    el.className = 'hb-hint';
    el.innerHTML = `<span>🖥️ <b>This window is for the class.</b> Put it on the projector.</span><button type="button" class="btn small hb-btn" data-full="1">${GL.windows.corners} Full screen</button><button type="button" class="btn small hb-btn" aria-label="Close this message">✕</button>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) el.remove();
      if (b && b.dataset.full) full();
    });
    document.body.appendChild(el);
  }
  window.addEventListener('resize', () => { if (isFull()) for (const el of document.querySelectorAll('.hb-hint')) el.remove(); }); // also after F11

  GL.windows = {
    COPY, computer, hint,
    corners: '<svg class="hb-corners" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
    canFull: () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
  };
  Object.assign(GL.host.actions, {
    'windows:two': { click: (d, H) => two(H) },
    'windows:big': { click: (d, H) => big(H) },
    'windows:full': { click: () => full() },
  });
  if (window.name === BIG && !/^\/control/.test(location.pathname)) hint(); // the screen of the game master opened this window
})();
