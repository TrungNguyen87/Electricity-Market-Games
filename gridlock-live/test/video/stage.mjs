// The "stage": ONE page (1920x1080) that every tutorial video is recorded from.
//
//   * a dark branded backdrop, the chip (top-left) and the caption bar (bottom, 150 px)
//   * <iframe>s that show the REAL app: the host screen and one or more phones, scaled with a CSS transform
//   * helpers the director calls through page.evaluate: window.__stage.*  (layout, captions, cards, panels, terminal, cursor)
//
// Nothing here knows about the game. The director (director.mjs) drives it; scenes (scenes/*.mjs) never touch this file.

export const CAPTION_H = 150; // px reserved at the bottom of the 1920x1080 stage: keep the UI above y = 1080 - CAPTION_H - 8

export const STAGE_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>GridLock Live tutorial stage</title>
<style>
:root{--navy:#0b1020;--navy2:#14203a;--brass:#e0b84e;--brass-d:#8a6a22;--parch:#f2e6c9;--ink:#eef2ff;--mute:#a9b6dc;--green:#35d07f;--amber:#ffb020}
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:1920px;height:1080px;overflow:hidden;background:#0b1020;color:var(--ink);font-family:Inter,"Segoe UI",system-ui,"DejaVu Sans",sans-serif}
#bg{position:absolute;inset:0;background:
  radial-gradient(1100px 640px at 14% 6%,#22346a 0,transparent 62%),
  radial-gradient(900px 560px at 92% 96%,#3a2255 0,transparent 58%),
  linear-gradient(180deg,#0b1020,#0d1630)}
#bg::after{content:"";position:absolute;inset:0;opacity:.07;background-image:linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px);background-size:48px 48px}
#chip{position:absolute;left:26px;top:14px;height:46px;padding:0 22px 0 14px;border-radius:23px;background:rgba(224,184,78,.14);border:2px solid var(--brass);display:flex;align-items:center;gap:12px;font-weight:800;font-size:22px;letter-spacing:.2px;z-index:30;white-space:nowrap}
#chip .bolt{width:28px;height:28px;border-radius:50%;background:var(--brass);color:#2a1d00;display:grid;place-items:center;font-size:18px;line-height:1}
#chip .sep{opacity:.5;font-weight:600}
#chip .mute{color:var(--mute);font-weight:700}

/* devices (host screen / phones) */
.dev{position:absolute;z-index:5;transition:opacity .45s ease,left .75s ease,top .75s ease}
.dev .bez{transition:width .75s ease}
.dev .scr{transition:width .75s ease,height .75s ease}
.dev iframe{transition:width .75s ease,height .75s ease,transform .75s ease}
.dev.off{opacity:0;pointer-events:none}
.dev .tag{display:inline-flex;align-items:center;gap:10px;height:34px;padding:0 16px;margin-bottom:8px;border-radius:17px;background:#1b2447;border:2px solid #34437f;font-weight:800;font-size:19px;white-space:nowrap}
.dev .tag i{width:12px;height:12px;border-radius:50%;background:var(--green);box-shadow:0 0 10px var(--green)}
.dev .tag.hostt{background:#3a2d0c;border-color:var(--brass);color:#ffe9a8}
.dev .tag.hostt i{background:var(--brass);box-shadow:0 0 10px var(--brass)}
.dev .bez{position:relative;border-radius:30px;background:#05070f;border:3px solid #3a4777;box-shadow:0 18px 50px rgba(0,0,0,.55),0 0 0 2px #000;padding:10px 10px 12px}
.dev.hostd .bez{border-radius:14px;border:4px solid var(--brass-d);box-shadow:0 18px 50px rgba(0,0,0,.55),0 0 0 2px #000,inset 0 0 0 2px #000;padding:6px}
.dev .url{height:36px;margin:0 0 8px;border-radius:18px;background:#1a2140;border:1px solid #38467f;display:flex;align-items:center;gap:8px;padding:0 14px;font-size:19px;font-weight:700;color:#dfe7ff;white-space:nowrap;overflow:hidden}
.dev .url b{color:#7fe3a4;font-weight:800}
.dev .scr{position:relative;overflow:hidden;border-radius:20px;background:#0b1020}
.dev.hostd .scr{border-radius:6px}
.dev iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;background:#0b1020}

/* caption bar */
#cap{position:absolute;left:0;right:0;bottom:0;height:150px;z-index:40;background:rgba(7,10,22,.93);border-top:3px solid var(--brass);display:flex;align-items:center;gap:30px;padding:0 56px 0 40px;transition:opacity .3s}
#cap.off{opacity:0}
#capstep{flex:none;min-width:150px;text-align:center;padding:10px 16px;border-radius:16px;background:rgba(224,184,78,.16);border:2px solid var(--brass);color:#ffe9a8;font-weight:800;font-size:26px;line-height:1.1}
#capstep small{display:block;font-size:15px;letter-spacing:2px;color:var(--mute);font-weight:700;margin-bottom:3px}
#capstep.none{visibility:hidden}
#captext{flex:1;font-size:43px;line-height:1.22;font-weight:650;color:#fff;letter-spacing:.1px;text-shadow:0 2px 6px rgba(0,0,0,.6)}
#captext b{color:#ffd966;font-weight:800}
#captext em{font-style:normal;color:#7fe3a4;font-weight:800}

/* title / end cards */
#card{position:absolute;inset:0;z-index:60;display:grid;place-items:center;background:radial-gradient(1000px 600px at 50% 40%,#1f2f63 0,#0b1020 70%);opacity:0;pointer-events:none;transition:opacity .55s ease}
#card.on{opacity:1}
#card .in{text-align:center;max-width:1500px;padding:0 60px}
#card .logo{display:inline-flex;align-items:center;gap:16px;font-weight:900;font-size:40px;color:var(--brass);letter-spacing:1px;margin-bottom:26px}
#card .logo i{width:56px;height:56px;border-radius:50%;background:var(--brass);color:#2a1d00;display:grid;place-items:center;font-style:normal;font-size:34px}
#card .kick{font-size:30px;letter-spacing:6px;text-transform:uppercase;color:var(--mute);font-weight:800;margin-bottom:22px}
#card h1{margin:0;font-size:108px;line-height:1.04;font-weight:900;letter-spacing:-1px;color:#fff;text-shadow:0 4px 30px rgba(224,184,78,.35)}
#card .sub{margin-top:30px;font-size:44px;line-height:1.3;color:#d6def7;font-weight:600}
#card .next{margin-top:56px;display:inline-block;padding:16px 38px;border-radius:40px;border:3px solid var(--brass);background:rgba(224,184,78,.14);color:#ffe9a8;font-size:38px;font-weight:800}
#card .dots{margin-top:40px;display:flex;gap:14px;justify-content:center}
#card .dots i{width:20px;height:20px;border-radius:50%;background:#2d3a6c}
#card .dots i.me{background:var(--brass);box-shadow:0 0 14px var(--brass)}
#card .dots i.done{background:#7fe3a4}

/* free panels (scene-specific callouts / info cards) */
.panel{position:absolute;z-index:12;border-radius:18px;background:rgba(18,26,56,.94);border:2px solid #3a4a8a;box-shadow:0 14px 40px rgba(0,0,0,.5);padding:22px 26px;font-size:26px;line-height:1.35;transition:opacity .4s ease,transform .4s ease}
.panel.off{opacity:0;transform:translateY(10px);pointer-events:none}
.panel h3{margin:0 0 10px;font-size:30px;color:#ffe9a8;font-weight:900}
.panel .kv{display:flex;gap:12px;align-items:baseline;margin:8px 0}
.panel .kv small{flex:none;min-width:150px;font-size:18px;letter-spacing:2px;text-transform:uppercase;color:var(--mute);font-weight:800}
.panel .kv span{font-weight:650}
.panel b{color:#ffd966}
.panel.brass{border-color:var(--brass);background:rgba(58,45,12,.94)}
.panel ul{margin:8px 0 0 0;padding-left:26px}
.panel li{margin:8px 0}

/* terminal */
.term{position:absolute;z-index:14;border-radius:16px;background:#0a0f1d;border:2px solid #34437f;box-shadow:0 16px 46px rgba(0,0,0,.6);overflow:hidden;transition:opacity .4s ease}
.term.off{opacity:0;pointer-events:none}
.term .bar{height:44px;background:#1a2342;display:flex;align-items:center;gap:9px;padding:0 16px;font-size:19px;font-weight:700;color:#b9c6ee}
.term .bar i{width:14px;height:14px;border-radius:50%;background:#ff5f57}
.term .bar i:nth-child(2){background:#febc2e}.term .bar i:nth-child(3){background:#28c840}
.term .bar span{margin-left:10px}
.term pre{margin:0;padding:20px 26px;font:600 30px/1.5 "DejaVu Sans Mono","Liberation Mono",monospace;color:#d7e3ff;white-space:pre-wrap;height:calc(100% - 44px);overflow:hidden}
.term .ps{color:#7fe3a4}.term .cmd{color:#fff}.term .cm{color:#8a97c0}.term .ok{color:#ffd966}.term .url{color:#7fc4ff;text-decoration:underline}
.term .cur{display:inline-block;width:14px;height:28px;background:#d7e3ff;vertical-align:-5px;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}

/* mission briefing card (shown right after title card: Goal, Role, Actions, Why) */
#mission{position:absolute;left:0;right:0;top:72px;bottom:158px;z-index:35;display:grid;place-items:center;background:rgba(11,16,32,.92);backdrop-filter:blur(6px);opacity:0;pointer-events:none;transition:opacity .45s ease}
#mission.on{opacity:1}
#mission .mc-box{width:1620px;max-width:94vw;border-radius:24px;background:linear-gradient(160deg,#162144,#0f1733);border:3px solid var(--brass);box-shadow:0 24px 70px rgba(0,0,0,.7);padding:34px 44px}
#mission .mc-hd{display:flex;align-items:baseline;justify-content:space-between;gap:24px;border-bottom:2px solid rgba(224,184,78,.28);padding-bottom:18px;margin-bottom:26px}
#mission .mc-kick{font-size:21px;letter-spacing:3.5px;text-transform:uppercase;color:var(--brass);font-weight:800}
#mission h2{margin:6px 0 0;font-size:48px;line-height:1.1;font-weight:900;color:#fff}
#mission .mc-grid{display:grid;grid-template-columns:1fr 1fr;gap:22px}
#mission .mc-cell{border-radius:18px;background:rgba(11,16,32,.68);border:2px solid #33437d;padding:22px 26px}
#mission .mc-cell.g{border-color:#e0b84e}
#mission .mc-cell.r{border-color:#5ea8ff}
#mission .mc-cell.a{border-color:#35d07f}
#mission .mc-cell.w{border-color:#ff8a4c}
#mission .mc-lbl{font-size:20px;letter-spacing:2px;text-transform:uppercase;font-weight:900;margin-bottom:10px;display:flex;align-items:center;gap:10px}
#mission .mc-cell.g .mc-lbl{color:#ffd966}
#mission .mc-cell.r .mc-lbl{color:#8ec5ff}
#mission .mc-cell.a .mc-lbl{color:#7fe3a4}
#mission .mc-cell.w .mc-lbl{color:#ffb07a}
#mission .mc-txt{font-size:29px;line-height:1.34;color:#eef2ff;font-weight:600}
#mission .mc-txt b{color:#ffd966;font-weight:800}
#mission .mc-txt em{font-style:normal;color:#7fe3a4;font-weight:800}

/* finger cursor */
#cursor{position:absolute;left:0;top:0;z-index:50;width:64px;height:64px;pointer-events:none;opacity:0;transition:transform .6s cubic-bezier(.3,.8,.3,1),opacity .25s}
#cursor svg{width:64px;height:64px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.6))}
#cursor.on{opacity:1}

/* in-stage spotlight ring (same look as the one injected into the app frames) */
</style></head>
<body>
<div id="bg"></div>
<div id="chip"><span class="bolt">&#9889;</span><span id="chip-a">GridLock Live</span><span class="sep">&middot;</span><span id="chip-b" class="mute"></span></div>
<div id="devs"></div>
<div id="panels"></div>
<div id="terms"></div>
<div id="cursor"><svg viewBox="0 0 64 64"><path d="M22 6c-3 0-5 2-5 5v26l-5-5c-2-2-5-1-6 1s0 4 1 5l15 17c3 3 6 4 10 4h8c7 0 12-5 12-12V32c0-2-2-4-4-4s-4 2-4 4v-3c0-2-2-4-4-4s-4 2-4 4v-3c0-2-2-4-4-4s-4 2-4 4V11c0-3-2-5-5-5z" fill="#fff" stroke="#111" stroke-width="3" stroke-linejoin="round"/></svg></div>
<div id="cap" class="off"><div id="capstep" class="none"><small>STEP</small><span></span></div><div id="captext"></div></div>
<div id="mission"></div>
<div id="card"><div class="in"><div class="logo"><i>&#9889;</i>GRIDLOCK LIVE</div><div class="kick"></div><h1></h1><div class="sub"></div><div class="next"></div><div class="dots"></div></div></div>
<script>
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // **bold** -> <b>, ==green== -> <em>   (captions are authored in plain text with these two marks)
  const mark = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/==(.+?)==/g, '<em>$1</em>');
  const devs = new Map();
  const S = (window.__stage = {
    chip(a, b) { $('#chip-a').textContent = a; $('#chip-b').textContent = b || ''; $('#chip .sep').style.display = b ? '' : 'none'; },
    // cfg: [{id, kind:'host'|'phone', x, y, vw, vh, scale, label, bar}]
    layout(cfg) {
      for (const c of cfg) {
        let d = devs.get(c.id);
        if (!d) {
          const el = document.createElement('div');
          el.className = 'dev ' + (c.kind === 'host' ? 'hostd' : 'phoned') + (c.hidden ? ' off' : '');
          el.id = 'dev-' + c.id;
          el.innerHTML = '<div class="tag"><i></i><span class="tt"></span></div><div class="bez">' + (c.bar ? '<div class="url"></div>' : '') + '<div class="scr"><iframe name="' + c.id + '" allow="autoplay; screen-wake-lock; vibrate" src="about:blank"></iframe></div></div>';
          $('#devs').appendChild(el);
          d = { el, iframe: $('iframe', el), c };
          devs.set(c.id, d);
        }
        Object.assign(d.c, c);
        const sw = Math.round(c.vw * c.scale), sh = Math.round(c.vh * c.scale);
        d.el.style.left = c.x + 'px'; d.el.style.top = c.y + 'px';
        d.el.classList.toggle('off', !!c.hidden);
        const tag = $('.tag', d.el);
        tag.className = 'tag' + (c.kind === 'host' ? ' hostt' : '');
        $('.tt', d.el).textContent = c.label || '';
        tag.style.display = c.label ? '' : 'none';
        const scr = $('.scr', d.el);
        scr.style.width = sw + 'px'; scr.style.height = sh + 'px';
        d.iframe.style.width = c.vw + 'px'; d.iframe.style.height = c.vh + 'px';
        d.iframe.style.transform = 'scale(' + c.scale + ')';
        const bar = $('.url', d.el);
        if (bar && c.bar != null) bar.innerHTML = c.bar;
        $('.bez', d.el).style.width = (sw + (c.kind === 'host' ? 12 + 8 : 26)) + 'px';
      }
    },
    src(id, url) { const d = devs.get(id); if (d && d.iframe.getAttribute('src') !== url) d.iframe.setAttribute('src', url); },
    show(id, on) { const d = devs.get(id); if (d) d.el.classList.toggle('off', on === false); },
    tag(id, text) { const d = devs.get(id); if (d) { $('.tt', d.el).textContent = text; $('.tag', d.el).style.display = text ? '' : 'none'; } },
    box(id) {
      const d = devs.get(id); if (!d) return null;
      const r = d.iframe.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, scale: r.width / d.iframe.offsetWidth };
    },
    caption(text, step, total) {
      const cap = $('#cap');
      $('#captext').innerHTML = mark(text);
      const st = $('#capstep');
      if (step) { st.classList.remove('none'); $('span', st).textContent = step + ' / ' + total; } else st.classList.add('none');
      cap.classList.remove('off');
    },
    captionOff() { $('#cap').classList.add('off'); },
    // kind: 'title' | 'end'
    card(o) {
      const c = $('#card');
      $('.kick', c).textContent = o.kicker || '';
      $('h1', c).textContent = o.title || '';
      $('.sub', c).innerHTML = o.sub ? mark(o.sub) : '';
      const nx = $('.next', c); nx.textContent = o.next || ''; nx.style.display = o.next ? '' : 'none';
      const dots = $('.dots', c); dots.innerHTML = '';
      if (o.total) for (let i = 1; i <= o.total; i++) { const e = document.createElement('i'); if (i === o.n) e.className = 'me'; else if (i < o.n) e.className = 'done'; dots.appendChild(e); }
      c.classList.add('on');
    },
    cardOff() { $('#card').classList.remove('on'); },
    mission(o) {
      const m = $('#mission');
      const cell = (cls, lbl, txt) => '<div class="mc-cell ' + cls + '"><div class="mc-lbl">' + lbl + '</div><div class="mc-txt">' + mark(txt || '') + '</div></div>';
      m.innerHTML = '<div class="mc-box"><div class="mc-hd"><div><div class="mc-kick">' + esc(o.kicker || 'Mission Briefing') + '</div><h2>' + esc(o.title || '') + '</h2></div></div><div class="mc-grid">' + cell('g', '🎯 Goal', o.goal) + cell('r', '🎭 Role &amp; Responsibility', o.role) + cell('a', '⚡ What You Can Do', o.actions) + cell('w', '💡 Why It Matters', o.why) + '</div></div>';
      m.classList.add('on');
    },
    missionOff() { $('#mission').classList.remove('on'); },
    // free-standing info panel: html is trusted (authored in scenes)
    panel(id, html, o = {}) {
      let p = document.getElementById('pn-' + id);
      if (!p) { p = document.createElement('div'); p.id = 'pn-' + id; p.className = 'panel off'; $('#panels').appendChild(p); }
      p.className = 'panel off' + (o.cls ? ' ' + o.cls : '');
      Object.assign(p.style, { left: o.x + 'px', top: o.y + 'px', width: o.w ? o.w + 'px' : 'auto', height: o.h ? o.h + 'px' : 'auto' });
      p.innerHTML = html;
      requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove('off')));
    },
    panelOff(id) { const p = document.getElementById('pn-' + id); if (p) p.classList.add('off'); },
    // terminal panel
    term: {
      open(id, o) {
        let t = document.getElementById('tm-' + id);
        if (!t) { t = document.createElement('div'); t.id = 'tm-' + id; t.className = 'term off'; t.innerHTML = '<div class="bar"><i></i><i></i><i></i><span></span></div><pre></pre>'; $('#terms').appendChild(t); }
        Object.assign(t.style, { left: o.x + 'px', top: o.y + 'px', width: o.w + 'px', height: o.h + 'px' });
        $('.bar span', t).textContent = o.title || 'Terminal';
        $('pre', t).innerHTML = '';
        requestAnimationFrame(() => requestAnimationFrame(() => t.classList.remove('off')));
      },
      close(id) { const t = document.getElementById('tm-' + id); if (t) t.classList.add('off'); },
      _pre(id) { return $('pre', document.getElementById('tm-' + id)); },
      prompt(id, cwd) { const p = S.term._pre(id); this.dropCursor(id); p.insertAdjacentHTML('beforeend', '<span class="ps">' + esc(cwd || '~') + ' $ </span><span class="cmd"></span><span class="cur"></span>'); },
      dropCursor(id) { S.term._pre(id).querySelectorAll('.cur').forEach((c) => c.remove()); },
      async type(id, text, ms) {
        const p = S.term._pre(id); const cmds = p.querySelectorAll('.cmd'); const el = cmds[cmds.length - 1];
        for (const ch of text) { el.textContent += ch; await new Promise((r) => setTimeout(r, ms)); }
      },
      line(id, text, cls) {
        const p = S.term._pre(id); this.dropCursor(id);
        const h = text.replace(/(https?:\/\/[^\s]+)/g, '\u0001$1\u0002');
        const html = esc(h).replace(/\u0001/g, '<span class="url">').replace(/\u0002/g, '</span>');
        p.insertAdjacentHTML('beforeend', (cls ? '<span class="' + cls + '">' + html + '</span>' : html) + '\n');
        p.scrollTop = p.scrollHeight;
      },
      enter(id) { S.term._pre(id).insertAdjacentHTML('beforeend', '\n'); },
    },
    cursor(x, y) { const c = $('#cursor'); c.style.transform = 'translate(' + (x - 6) + 'px,' + (y + 4) + 'px)'; c.classList.add('on'); },
    cursorOff() { $('#cursor').classList.remove('on'); },
  });
})();
</script></body></html>`;
