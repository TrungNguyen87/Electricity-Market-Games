// GL.fx - one-shot visual feedback (owner: art): floating coins, shake, spark bursts, haptics.
//
//   GL.fx.coin(anchor|{x,y}|selector, text, good, {to, sound})   a euro-coin chip that pops out of `anchor` and floats up (or flies
//                                                               to `opts.to`).  good truthy = green +, falsy = red -, null = plain gold.
//                                                               `text` is plain text (escaped by GL.art.coin).  Coordinates {x,y} are viewport px.
//   GL.fx.shake(el, {kind:'clack'|'trip'})                      short shake of an existing element (Web Animations API, so it survives GL.morph)
//   GL.fx.burst(anchor, kind)                                   sparks: 'spark' (default) | 'fuse' | 'good' | 'crack' | 'coin' | 'pop'
//   GL.fx.haptic(pattern)                                       navigator.vibrate wrapper; number | [ms,...] | 'tap'|'clack'|'alarm'|'win'|'coin'
//   GL.fx.reduced()                                             true when prefers-reduced-motion OR <html data-motion="reduce"> (lab toggle)
//   GL.floatText(text, good[, anchor])                          short for GL.fx.coin(anchor||null, text, good)
//
// Everything lives in ONE fixed overlay appended to <body> (never inside a GL.morph root).  Reduced motion: nothing moves -
// a coin/text is shown in place for ~1.4 s, shake becomes a static ring, bursts are skipped (purely decorative).
(function () {
  const GL = (window.GL = window.GL || {});
  const fx = (GL.fx = GL.fx || {});
  const MAX_ITEMS = 40;
  let layer = null;

  const esc = GL.esc || ((s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const rnd = (a, b) => a + Math.random() * (b - a);

  function reduced() {
    try {
      if (document.documentElement.getAttribute('data-motion') === 'reduce') return true;
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }
  fx.reduced = reduced;

  function getLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement('div');
    layer.className = 'gl-fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    (document.body || document.documentElement).appendChild(layer);
    return layer;
  }
  function trim(L) {
    while (L.childNodes.length > MAX_ITEMS) L.removeChild(L.firstChild);
  }
  // centre of the anchor in the coordinates of the layer (element | selector | {x,y}); falls back to the screen's upper middle
  function pointOf(a) {
    const z = (GL.fit && GL.fit.z) || 1; // the big screen is one scaled canvas (js/host/fit.js), and the layer lies inside it
    try {
      if (typeof a === 'string') a = document.querySelector(a);
      if (a && a.getBoundingClientRect) {
        const r = a.getBoundingClientRect();
        if (r.width || r.height) return { x: (r.left + r.width / 2) / z, y: (r.top + r.height / 2) / z, w: r.width / z, h: r.height / z };
      }
      if (a && typeof a.x === 'number' && typeof a.y === 'number') return { x: a.x / z, y: a.y / z, w: 0, h: 0 };
    } catch (e) { /* fall through */ }
    return { x: window.innerWidth / 2 / z, y: (window.innerHeight * 0.4) / z, w: 0, h: 0 };
  }
  const tf = (x, y, s) => `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%) scale(${s})`;
  function animate(el, frames, opts, done) {
    if (!el.animate) {
      setTimeout(done, opts.duration);
      return;
    }
    const a = el.animate(frames, Object.assign({ fill: 'forwards' }, opts));
    a.onfinish = done;
    a.oncancel = done;
  }

  // ── coin ──
  fx.coin = function (anchor, text, good, opts) {
    try {
      opts = opts || {};
      const L = getLayer();
      const p = pointOf(anchor);
      const kind = good === null ? 'plain' : good ? 'plus' : 'minus';
      const el = document.createElement('div');
      el.className = 'gl-fx-item';
      el.innerHTML = GL.art && GL.art.coin ? GL.art.coin(text, { kind, size: 'l' }) : `<span class="gl-coin k-${kind}"><b>${esc(text)}</b></span>`;
      L.appendChild(el);
      trim(L);
      if (opts.sound && GL.sfx) GL.sfx.play(good === false || !good ? 'click' : 'coin');
      const gone = () => el.remove();
      if (reduced()) {
        el.style.transform = tf(p.x, p.y - 28, 1);
        setTimeout(gone, 1400);
        return el;
      }
      const x0 = p.x + (Math.random() - 0.5) * Math.min(36, (p.w || 36) * 0.6);
      const y0 = p.y;
      let x1 = x0, y1 = y0 - rnd(80, 110), s1 = 1;
      let dur = 1500;
      if (opts.to) {
        const q = pointOf(opts.to);
        x1 = q.x; y1 = q.y; s1 = 0.55; dur = 950;
      }
      el.style.transform = tf(x0, y0, 0.5);
      el.style.opacity = '0';
      animate(
        el,
        [
          { transform: tf(x0, y0, 0.5), opacity: 0 },
          { transform: tf(x0, y0 - 20, 1.18), opacity: 1, offset: 0.13 },
          { transform: tf(x0 + (x1 - x0) * 0.35, y0 + (y1 - y0) * 0.35, 1), opacity: 1, offset: 0.55 },
          { transform: tf(x1, y1, s1), opacity: 0 },
        ],
        { duration: dur, easing: 'cubic-bezier(.25,.7,.3,1)' },
        gone
      );
      return el;
    } catch (e) {
      return null;
    }
  };

  // ── shake ──
  fx.shake = function (el, o) {
    try {
      if (typeof el === 'string') el = document.querySelector(el);
      if (!el || !el.animate) return;
      o = o || {};
      if (reduced()) {
        // no movement: hold a static ring for a moment so the state change is still noticed
        el.animate([{ outline: '3px solid #ff4d4d', outlineOffset: '2px' }, { outline: '3px solid #ff4d4d', outlineOffset: '2px' }], { duration: 900 });
        return;
      }
      const trip = o.kind === 'trip';
      const a = trip ? 8 : 4;
      const frames = trip
        ? [{ transform: 'none' }, { transform: `translate(${-a}px,2px) rotate(-1.2deg)` }, { transform: `translate(${a}px,-2px) rotate(1.2deg)` }, { transform: `translate(${-a * 0.8}px,1px) rotate(-1deg)` }, { transform: `translate(${a * 0.6}px,-1px) rotate(.8deg)` }, { transform: `translate(${-a * 0.35}px,0)` }, { transform: 'none' }]
        : [{ transform: 'none' }, { transform: `translateY(${a + 1}px) rotate(-1.4deg)` }, { transform: `translate(${-a + 1}px,1px) rotate(.9deg)` }, { transform: `translate(${a - 2}px,0) rotate(-.5deg)` }, { transform: 'none' }];
      el.animate(frames, { duration: trip ? 700 : 420, easing: 'ease-out' });
    } catch (e) { /* purely cosmetic */ }
  };

  // ── burst ──
  const BURSTS = {
    spark: { n: 10, colors: ['#fff6b0', '#ffd23a', '#ffffff'], min: 24, max: 56, size: 6, dur: 600, bar: false, grav: 14 },
    fuse: { n: 16, colors: ['#ffffff', '#ffb02e', '#ff6a2a', '#ffe27a'], min: 34, max: 84, size: 7, dur: 700, bar: true, grav: 22 },
    good: { n: 14, colors: ['#8fe06a', '#fff0a0', '#ffffff', '#5fe27a'], min: 28, max: 70, size: 7, dur: 800, bar: false, grav: -10 },
    crack: { n: 10, colors: ['#ff4a2a', '#ff8a4a', '#ffd9a0'], min: 18, max: 46, size: 5, dur: 750, bar: false, grav: 26 },
    coin: { n: 8, colors: ['#f6d675', '#e8b93e', '#fff4c4'], min: 28, max: 64, size: 8, dur: 800, bar: false, grav: 30 },
    pop: { n: 8, colors: ['#ffffff', '#a9dcff', '#d8f0ff'], min: 18, max: 40, size: 6, dur: 450, bar: false, grav: 0 },
  };
  fx.burst = function (anchor, kind) {
    try {
      if (reduced()) return;
      const cfg = BURSTS[kind] || BURSTS.spark;
      const L = getLayer();
      trim(L);
      const p = pointOf(anchor);
      for (let i = 0; i < cfg.n; i++) {
        const el = document.createElement('i');
        el.className = 'gl-fx-p' + (cfg.bar ? ' bar' : '');
        const col = cfg.colors[i % cfg.colors.length];
        el.style.background = col;
        el.style.boxShadow = `0 0 6px 1px ${col}`;
        if (!cfg.bar) { el.style.width = el.style.height = Math.round(cfg.size * rnd(0.7, 1.2)) + 'px'; }
        L.appendChild(el);
        const ang = (i / cfg.n) * Math.PI * 2 + rnd(-0.3, 0.3);
        const d = rnd(cfg.min, cfg.max);
        const dx = Math.cos(ang) * d, dy = Math.sin(ang) * d;
        const rot = (ang * 180) / Math.PI + 90;
        animate(
          el,
          [
            { transform: `translate(${p.x}px, ${p.y}px) rotate(${rot}deg) scale(1)`, opacity: 1 },
            { transform: `translate(${p.x + dx}px, ${p.y + dy + cfg.grav}px) rotate(${rot}deg) scale(.2)`, opacity: 0 },
          ],
          { duration: cfg.dur * rnd(0.8, 1.2), easing: 'cubic-bezier(.1,.7,.3,1)' },
          () => el.remove()
        );
      }
    } catch (e) { /* purely cosmetic */ }
  };

  // ── haptics ──
  const PATTERNS = { tap: 12, clack: [30, 40, 70], alarm: [90, 60, 90, 60, 180], trip: [70, 35, 110, 40, 70], err: [45, 35, 45], win: [25, 40, 25], coin: 14 };
  fx.haptics = true;
  fx.haptic = function (pattern) {
    try {
      if (!fx.haptics || !navigator.vibrate) return false;
      const v = typeof pattern === 'string' ? PATTERNS[pattern] : pattern;
      return v == null ? false : !!navigator.vibrate(v);
    } catch (e) {
      return false;
    }
  };

  // Dots that flow along a wire (.gl-flow in art.css, .yd-cab-f in yard.css): these animations are paused, and get eight small steps per second here. When
  // the browser moves such dots itself, it goes through the whole page 60 times per second, because the graphics chip can not do it. That keeps a slow
  // phone busy with nothing else, and empties its battery.
  setInterval(() => {
    for (const a of document.getAnimations ? document.getAnimations() : []) {
      if (a.playState === 'paused' && /-flow$/.test(a.animationName)) a.currentTime = performance.now();
    }
  }, 125);

  fx.clear = function () {
    if (layer) layer.textContent = '';
  };

  // legacy alias (common.js defines the original; fx.js loads later and replaces it)
  GL.floatText = function (text, good, anchor) {
    return fx.coin(anchor || null, text, good);
  };
})();
