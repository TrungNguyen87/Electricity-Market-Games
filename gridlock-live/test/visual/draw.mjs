// Draws one situation (see states.mjs) in a real browser page, without a game on the server: the page gets the state from this script.
// Used by shoot.mjs and by the pictures of the tutorials (guide.mjs).

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs inside the page: which texts lie on top of each other, and which ones run out of the card that they belong to?
 * What a box with a scroll bar or a soft edge hides does not count, and neither does a stamp or a label with its own background.
 * A button that floats over the page may cover a text, but only if the text does not shine through.
 */
function crowded(boxes) {
  const out = [];
  const range = document.createRange();
  const texts = [];
  const walk = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    const el = node.parentElement;
    if (!node.textContent.trim() || el.closest('.gl-sr,[aria-hidden="true"],svg,.hf-toy')) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    const css = getComputedStyle(el);
    if (css.visibility === 'hidden' || css.opacity === '0') continue;
    range.selectNodeContents(node);
    let clip = { l: -1e5, t: -1e5, r: 1e5, b: 1e5 };
    let label = false; // a stamp or a label that lies on something on purpose
    for (let a = el; a && a.id !== 'root'; a = a.parentElement) {
      const c = getComputedStyle(a);
      if (c.position === 'fixed' || (c.position === 'absolute' && (c.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(c.backgroundColor)))) label = true;
      if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
        const b = a.getBoundingClientRect();
        clip = { l: Math.max(clip.l, b.left), t: Math.max(clip.t, b.top), r: Math.min(clip.r, b.right), b: Math.min(clip.b, b.bottom) };
      }
    }
    for (const q of range.getClientRects()) {
      const x = { l: Math.max(q.left, clip.l), t: Math.max(q.top, clip.t), r: Math.min(q.right, clip.r), b: Math.min(q.bottom, clip.b) };
      if (x.r - x.l < 3 || x.b - x.t < 3) continue;
      const trim = (x.b - x.t) * 0.14; // a line of text has some air above and below its letters
      texts.push({ el, label, l: x.l, r: x.r, t: x.t + trim, b: x.b - trim, say: node.textContent.trim().slice(0, 28) });
    }
  }
  const solid = (el) => {
    const c = getComputedStyle(el);
    return c.opacity === '1' && (el.classList.contains('gl-panel') || /^rgb\(/.test(c.backgroundColor) || (/gradient/.test(c.backgroundImage) && !/rgba|transparent/.test(c.backgroundImage)));
  };
  const covered = (a, b) => {
    const pile = document.elementsFromPoint((Math.max(a.l, b.l) + Math.min(a.r, b.r)) / 2, (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2);
    const [top, low] = [pile.indexOf(a.el), pile.indexOf(b.el)].sort((x, y) => x - y);
    return top >= 0 && pile.slice(top, low).some(solid);
  };
  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1)) {
      if (a.el === b.el || a.label !== b.label) continue;
      if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 3 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 3 && !covered(a, b)) out.push(`text on text: "${a.say}" and "${b.say}"`);
    }
    if (a.label) return;
    const box = a.el.closest(boxes);
    if (!box) return;
    const r = box.getBoundingClientRect();
    const far = Math.max(r.left - a.l, a.r - r.right, r.top - a.t - 8, a.b - r.bottom); // the title of a card may stand a little above its edge
    if (far > 1) out.push(`leaves its card by ${Math.round(far)} px: .${box.className} "${a.say}"`);
  });
  return [...new Set(out)];
}
const CARDS = '.ct-card,.ct-foot,.hf-card,.hf-job,.hf-role,.hf-plate,.hf-today,.hf-hero,.hl-rule,.hl-side,.hl-map,.hl-facts p,.hl-main,.hl-now,.pt-when li,.pt-who li,.rv-body,.gl-panel,.lv-card,.gl-btn,button';

async function page(browser, { width, height, scale = 1, theme = 'light', phone }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', colorScheme: theme, isMobile: phone, hasTouch: phone, locale: 'en-US', timezoneId: 'Europe/Amsterdam' });
  await context.addInitScript(`window.crowded = ${crowded}`);
  const p = await context.newPage();
  p.errors = [];
  p.crowded = () => p.evaluate((cards) => window.crowded(cards), CARDS);
  p.on('pageerror', (e) => p.errors.push(`page error: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(`console: ${m.text().slice(0, 300)}`));
  return p;
}

/** A phone in simulation mode: draw({ pub, me, ui }) shows exactly that state. */
export async function openPhone(browser, port, options = {}) {
  const p = await page(browser, { width: 390, height: 844, ...options, phone: true });
  await p.goto(`http://127.0.0.1:${port}/?sim=1`);
  await p.waitForFunction(() => window.GL && GL.player);
  p.draw = async ({ pub, me, ui }) => {
    await p.evaluate((s) => {
      window.postMessage({ glSim: 'resetUi' }, '*');
      window.postMessage({ glSim: 'state', pub: s.pub, me: s.me }, '*');
    }, { pub, me });
    if (ui) {
      await wait(30);
      await p.evaluate((u) => {
        for (const k of Object.keys(u)) Object.assign((GL.player.S.ui[k] ||= {}), u[k]);
        GL.player.rerender();
      }, ui);
    }
    await wait(140);
    await p.evaluate(() => window.scrollTo(0, 0)); // some screens move to what is new
  };
  p.after = () => p.evaluate(() => document.querySelectorAll('.cd-dark').forEach((e) => e.remove()));
  return p;
}

/** The big screen. It thinks that it talks to the server, so every state arrives in the normal way. */
/** Press a button of the game master, also one that is not on the page now. */
const press = (p, ui) => p.evaluate(({ act, data }) => {
  const b = document.createElement('button');
  b.dataset.act = act;
  for (const [k, v] of Object.entries(data || {})) b.dataset[k] = String(v);
  document.getElementById('root').append(b);
  b.click();
  b.remove();
}, ui);
/** ui.ask = this button, and then the question that it asks is in the picture. */
const ask = async (p, ui) => {
  if (!ui || !ui.ask) return;
  await press(p, { act: ui.ask, data: ui.data });
  await wait(130);
};
const answered = (p) => p.evaluate(() => { const box = document.getElementById('gl-modal'); if (box) box.remove(); });

export async function openScreen(browser, port, options = {}) {
  const p = await page(browser, { width: 1920, height: 1080, ...options, phone: false });
  let socket = null;
  await p.routeWebSocket(/\/ws/, (ws) => {
    socket = ws;
    ws.onMessage((m) => /host:(create|resume)/.test(m) && ws.send(JSON.stringify({ t: 'host:ok', code: 'WATT', hostToken: 'x' })));
  });
  await p.goto(`http://127.0.0.1:${port}/host`);
  await p.waitForFunction(() => window.GL && GL.hostApp && GL.hostApp.H.code, null, { timeout: 8000 });
  await p.evaluate(() => void (GL.sfx.muted = true));
  p.draw = async ({ pub, ui, more }) => {
    socket.send(JSON.stringify({ t: 'state', pub }));
    await wait(130);
    await p.evaluate((open) => document.querySelectorAll('.hb-more').forEach((d) => (d.open = open)), !!more);
    if (ui && ui.act) {
      await press(p, ui);
      await wait(130);
    }
    await ask(p, ui);
    if (ui && ui.dark) return wait(1000); // a picture of "lights out" itself
    await p.evaluate(() => document.querySelectorAll('.hl-dark, .toast').forEach((e) => e.remove())); // it covers everything for a few seconds
  };
  p.after = async ({ ui }) => {
    await p.evaluate(() => document.querySelectorAll('.hl-dark').forEach((e) => e.remove()));
    if (ui && ui.act === 'floor:qr') await press(p, ui); // a second press closes the big code again
    await answered(p);
  };
  return p;
}

/** The screen of the game master, with the key in its pocket already. open = everything that can be opened is open: the players, more controls, the envelopes. */
export async function openControl(browser, port, options = {}) {
  const p = await page(browser, { width: 390, height: 844, ...options, phone: (options.width || 390) < 700 });
  let socket = null;
  await p.routeWebSocket(/\/ws/, (ws) => {
    socket = ws;
    ws.onMessage((m) => /control:(ask|resume)/.test(m) && ws.send(JSON.stringify({ t: 'control:ok', code: 'WATT', key: 'x' })));
  });
  await p.goto(`http://127.0.0.1:${port}/control/WATT`);
  await p.waitForFunction(() => window.GL && GL.controlApp && GL.controlApp.S.key, null, { timeout: 8000 });
  await p.addStyleTag({ content: '.is-long .ct-foot { position: static } .is-long .ct-main { padding-bottom: 12px }' }); // a picture of the whole page, with the buttons at its end
  p.draw = async ({ pub, desk, open, ui }) => {
    await p.evaluate((o) => document.body.classList.toggle('is-long', o), !!open);
    socket.send(JSON.stringify({ t: 'state', pub: { ...pub, code: 'WATT' }, me: desk }));
    await wait(90);
    await p.evaluate((o) => {
      const { S, render } = GL.controlApp;
      S.look = o && document.querySelector('[data-act="desk:look"]') ? Date.now() + 60000 : 0;
      for (const d of document.querySelectorAll('details')) { // `open` = everything. Else as the page opens by itself
        if (d.first === undefined) d.first = d.open;
        d.open = !!o || d.first;
      }
      render();
    }, !!open);
    await wait(60);
    await ask(p, ui);
  };
  p.after = () => answered(p);
  return p;
}

/**
 * Runs inside the page of a phone: text below 14 pixels, buttons below 44 (42 on the smallest phones), and text that is cut, outside the screen
 * or sticks out of its button.
 */
export function lookAtPhone() {
  const out = [];
  const range = document.createRange();
  const W = document.documentElement.clientWidth; // not innerWidth: a phone zooms out when a page is too wide, and then that one grows too
  const least = W < 350 ? 41.5 : 43.5;
  if (document.documentElement.scrollWidth > W) out.push(`the page is wider than the screen: ${document.documentElement.scrollWidth}`);
  for (const el of document.querySelectorAll('#root *, #gl-modal *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const css = getComputedStyle(el);
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !el.closest('.gl-sr,svg,[aria-hidden="true"]');
    const say = `.${el.className} "${el.textContent.trim().slice(0, 24)}"`;
    if (text && parseFloat(css.fontSize) < 13.9) out.push(`small text ${css.fontSize} ${say}`);
    const target = el.matches('button,a,input,select') && (el.closest('label') || el).getBoundingClientRect(); // the text next to a check box is part of the button
    if (target && (target.height < least || target.width < least) && !el.closest('.gl-lever')) out.push(`small button ${Math.round(r.width)}x${Math.round(r.height)} ${say}`);
    if (text && css.position !== 'absolute' && el.scrollWidth > el.clientWidth + 2 && css.overflow !== 'visible' && css.display !== 'inline' && css.textOverflow !== 'ellipsis') out.push(`cut ${say}`);
    if (text && r.right > W + 1) out.push(`outside the screen ${say}`);
    const button = text && r.width > 2 && el.closest('button'); // narrower: only for screen readers
    if (button) {
      const b = button.getBoundingClientRect();
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        range.selectNode(n);
        const far = Math.max(...[...range.getClientRects()].filter((t) => t.width).map((t) => Math.max(b.left - t.left, t.right - b.right, t.bottom - b.bottom - 2)));
        if (far > 0.5) out.push(`sticks out of its button (${far.toFixed(1)} px) ${say}`);
      }
    }
  }
  return [...new Set(out)];
}

/** The same for the big screen: everything has to fit without scrolling, and be readable from the back of the room. */
export function lookAtScreen() {
  const out = [];
  const W = document.documentElement.clientWidth; // not innerWidth: a phone zooms out when a page is too wide, and then that one grows too
  const H = innerHeight;
  const page = document.documentElement;
  const scrolls = page.classList.contains('is-narrow'); // a phone or an upright tablet: one column, and there you may scroll down
  if (page.scrollWidth > W) out.push(`the page is too wide: ${page.scrollWidth}`);
  if (page.scrollHeight > H + 1 && !scrolls) out.push(`the page is too high: ${page.scrollHeight}`);
  for (const el of document.querySelectorAll('#root *, #gl-modal *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.closest('.gl-sr,[aria-hidden="true"],.hb-roster-list,.hb-cause-list,.hf-roster,.hf-toy,svg')) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue; // closed: nobody sees it
    const css = getComputedStyle(el);
    if (css.visibility === 'hidden' || css.opacity === '0') continue;
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const say = `.${el.className} "${el.textContent.trim().slice(0, 34)}"`;
    if (text && parseFloat(css.fontSize) < (17.4 * Math.min(W, 1920)) / 1920) out.push(`small text ${css.fontSize} ${say}`);
    if (text && css.display !== 'inline' && el.scrollWidth > el.clientWidth + 2 && css.overflowX !== 'visible' && css.textOverflow !== 'ellipsis') out.push(`cut ${say}`);
    if (/hidden|auto/.test(css.overflowY) && css.textOverflow !== 'ellipsis' && el.scrollHeight > el.clientHeight + 3 && el.clientHeight > 20) out.push(`${css.overflowY === 'auto' ? 'scrolls' : 'cut'} .${el.className} ${el.scrollHeight} > ${el.clientHeight}`);
    if (text && (r.right > W + 1 || r.left < -1 || r.top < -1 || (r.bottom > H + 1 && !scrolls))) out.push(`outside the screen ${say}`);
  }
  for (const kind of ['.hb-tag', '.hb-cover', '.hl-tag', '.hf-award']) { // things in a row that may not lie on top of each other
    const boxes = [...document.querySelectorAll(kind)].map((el) => ({ el, r: el.getBoundingClientRect() })).filter((x) => x.r.width);
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) out.push(`on top of each other ${kind} "${a.el.textContent.trim().slice(0, 20)}" and "${b.el.textContent.trim().slice(0, 20)}"`);
    });
  }
  return [...new Set(out)];
}
