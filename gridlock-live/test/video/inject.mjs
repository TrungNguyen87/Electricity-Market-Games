// Director helpers, injected into EVERY frame (stage page + the app iframes) with context.addInitScript(injectHelpers).
//
//   window.__dir.spot(elOrSelector, ms)  scrolls nothing, draws a pulsing ring around the element for `ms`, resolves when `ms` elapsed
//                                        (the ring then fades out by itself ~0.6 s later, so a click that follows is still "inside" it)
//   window.__dir.rect(elOrSelector)      {x,y,w,h,cx,cy} of the element in this frame's viewport
//   window.__dir.ring(rect, ms)          the same ring around a plain rectangle (used for areas, not buttons)
//   window.__dir.clear()                 remove every ring now
//   pointerdown anywhere                 -> an expanding "tap ripple" at the pointer
//   window.__dir.watch()                 -> the app's own trouble signs ("Reconnecting...", an error card) found right now
//
// Inside the app frames this also hides the scrollbars (a phone has none), keeps scrolled-to content out from under the sticky phone header
// (scroll-padding-top), sets the dark theme and never lets a native
// dialog freeze the page (the director answers them from Playwright).
export function injectHelpers() {
  if (window.__dir) return;
  const top = window.top === window;
  const css = `
  .__ring{position:fixed;z-index:2147483646;pointer-events:none;border:5px solid #ffd54a;border-radius:16px;
    box-shadow:0 0 0 3px rgba(0,0,0,.55),0 0 28px 8px rgba(255,213,74,.85),inset 0 0 18px 2px rgba(255,213,74,.55);
    animation:__pulse .62s ease-in-out infinite alternate;transition:opacity .5s ease;opacity:1}
  .__ring.out{opacity:0}
  @keyframes __pulse{from{transform:scale(1);filter:brightness(1)}to{transform:scale(1.07);filter:brightness(1.35)}}
  .__rip{position:fixed;z-index:2147483647;pointer-events:none;border-radius:50%;width:28px;height:28px;margin:-14px 0 0 -14px;
    border:6px solid rgba(255,236,150,.96);box-shadow:0 0 0 2px rgba(0,0,0,.45),0 0 16px 3px rgba(255,214,74,.8);
    background:rgba(255,226,120,.28);animation:__rip .7s ease-out forwards}
  @keyframes __rip{from{transform:scale(.4);opacity:1}to{transform:scale(4.2);opacity:0}}
  ${top ? '' : '*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}html{scrollbar-width:none!important;scroll-padding-top:64px}'}
  `;
  const addCss = () => {
    if (document.getElementById('__dir-css')) return;
    const s = document.createElement('style');
    s.id = '__dir-css';
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  };
  const root = () => document.documentElement;
  const pick = (t) => (typeof t === 'string' ? document.querySelector(t) : t);
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let rings = [];
  const dir = (window.__dir = {
    rect: (t) => { const el = pick(t); return el ? rectOf(el) : null; },
    clear() { rings.forEach((r) => r.el.remove()); rings = []; },
    // ring that FOLLOWS the element (it may still be scrolling / animating) for ms, then fades out
    async spot(t, ms = 700, pad = 8) {
      const el = pick(t);
      if (!el) return false;
      addCss();
      const ring = document.createElement('div');
      ring.className = '__ring';
      root().appendChild(ring);
      const rec = { el: ring };
      rings.push(rec);
      let alive = true;
      const place = () => {
        if (!alive) return;
        const r = el.getBoundingClientRect();
        const p = Math.max(pad, Math.min(14, Math.min(r.width, r.height) * 0.12));
        ring.style.left = r.left - p + 'px';
        ring.style.top = r.top - p + 'px';
        ring.style.width = r.width + 2 * p + 'px';
        ring.style.height = r.height + 2 * p + 'px';
        requestAnimationFrame(place);
      };
      place();
      await sleep(ms);
      setTimeout(() => {
        ring.classList.add('out');
        setTimeout(() => { alive = false; ring.remove(); rings = rings.filter((x) => x !== rec); }, 520);
      }, 450);
      return true;
    },
    async ring(r, ms = 1500) {
      addCss();
      const ring = document.createElement('div');
      ring.className = '__ring';
      Object.assign(ring.style, { left: r.x - 8 + 'px', top: r.y - 8 + 'px', width: r.w + 16 + 'px', height: r.h + 16 + 'px' });
      root().appendChild(ring);
      await sleep(ms);
      ring.classList.add('out');
      setTimeout(() => ring.remove(), 520);
    },
    ripple(x, y) {
      addCss();
      const e = document.createElement('div');
      e.className = '__rip';
      e.style.left = x + 'px';
      e.style.top = y + 'px';
      root().appendChild(e);
      setTimeout(() => e.remove(), 800);
    },
    watch() {
      const out = [];
      const conn = document.getElementById('conn');
      if (conn && !conn.classList.contains('hide') && getComputedStyle(conn).display !== 'none') out.push('Reconnecting banner is visible');
      for (const a of document.querySelectorAll('[role="alert"]')) {
        const t = (a.textContent || '').trim().slice(0, 90);
        if (t && a.getBoundingClientRect().width > 0 && /could not be drawn|went wrong|error|failed|exception|undefined|NaN/i.test(t)) out.push('alert: ' + t);
      }
      return out;
    },
  });
  document.addEventListener('pointerdown', (e) => dir.ripple(e.clientX, e.clientY), true);
  if (!top) {
    const dark = () => { try { if (root().getAttribute('data-theme') !== 'dark') root().setAttribute('data-theme', 'dark'); } catch (e) {} };
    dark();
    document.addEventListener('DOMContentLoaded', () => { dark(); addCss(); });
    window.__GL_HARNESS = true;
    // KNOWN GAME-SIDE NAME LEAKS, worked around for the videos only: server/engine.js writes real market words into the news tape and the
    // cause-and-effect list (older servers wrote "Day-ahead cleared." and "TenneT" as the speaker of live-grid lines; the engine now says "cleared." / "Grid desk", so this is only a safety net), which the in-play jargon lint (client
    // string literals only) cannot see. The tutorials promise "no market jargon until the curtain-pull card", so the frames show neutral words.
    // The reveal card (#rv-ov) is left alone: it is the one place the real names belong. A MutationObserver callback runs before the next paint, so
    // the original word is never filmed. When the engine stops saying these words, this is a no-op.
    const SCRUB = [[/Day-ahead cleared\./g, 'cleared.'], [/\bTenneT\b/g, 'Grid desk']];
    const scrub = () => {
      try {
        if (!document.body) return;
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const hits = [];
        for (let n = w.nextNode(); n; n = w.nextNode()) if (/Day-ahead|TenneT/.test(n.nodeValue)) hits.push(n);
        for (const t of hits) {
          if (t.parentElement && t.parentElement.closest('#rv-ov, [class*="rv-"]')) continue;
          let v = t.nodeValue;
          for (const [re, to] of SCRUB) v = v.replace(re, to);
          if (v !== t.nodeValue) t.nodeValue = v;
        }
      } catch (e) {}
    };
    new MutationObserver(scrub).observe(document, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState !== 'loading') addCss();
  else document.addEventListener('DOMContentLoaded', addCss);
}
