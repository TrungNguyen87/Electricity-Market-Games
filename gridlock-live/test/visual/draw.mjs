// Draws one situation (see states.mjs) in a real browser page, without a game on the server: the page gets the state from this script.
// Used by shoot.mjs and by the pictures of the tutorials (guide.mjs).

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(browser, { width, height, scale = 1, theme = 'light', phone }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce', colorScheme: theme, isMobile: phone, hasTouch: phone, locale: 'en-US', timezoneId: 'Europe/Amsterdam' });
  const p = await context.newPage();
  p.errors = [];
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
  };
  p.after = () => p.evaluate(() => document.querySelectorAll('.cd-dark').forEach((e) => e.remove()));
  return p;
}

/** The big screen. It thinks that it talks to the server, so every state arrives in the normal way. */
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
  const press = (ui) => p.evaluate(({ act, data }) => {
    const b = document.createElement('button');
    b.dataset.act = act;
    for (const [k, v] of Object.entries(data || {})) b.dataset[k] = String(v);
    document.getElementById('root').append(b);
    b.click();
    b.remove();
  }, ui);
  p.draw = async ({ pub, ui }) => {
    socket.send(JSON.stringify({ t: 'state', pub }));
    await wait(130);
    if (ui && ui.act) {
      await press(ui);
      await wait(130);
    }
    await p.evaluate(() => document.querySelectorAll('.hl-dark').forEach((e) => e.remove())); // "lights out" covers everything for a few seconds
  };
  p.after = async ({ ui }) => {
    await p.evaluate(() => document.querySelectorAll('.hl-dark').forEach((e) => e.remove()));
    if (ui && ui.act === 'floor:qr') await press(ui); // a second press closes the big code again
  };
  return p;
}

/**
 * Runs inside the page of a phone: text below 14 pixels, buttons below 44 (42 on the smallest phones), and text that is cut, outside the screen
 * or sticks out of its button.
 */
export function lookAtPhone() {
  const out = [];
  const range = document.createRange();
  const W = innerWidth;
  const least = W < 350 ? 41.5 : 43.5;
  if (document.documentElement.scrollWidth > W) out.push(`the page is wider than the screen: ${document.documentElement.scrollWidth}`);
  for (const el of document.querySelectorAll('#root *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const css = getComputedStyle(el);
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !el.closest('.gl-sr,svg,[aria-hidden="true"]');
    const say = `.${el.className} "${el.textContent.trim().slice(0, 24)}"`;
    if (text && parseFloat(css.fontSize) < 13.9) out.push(`small text ${css.fontSize} ${say}`);
    if (el.matches('button,a,input,select') && (r.height < least || r.width < least) && !el.closest('.gl-lever')) out.push(`small button ${Math.round(r.width)}x${Math.round(r.height)} ${say}`);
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
  const W = innerWidth;
  const H = innerHeight;
  const page = document.documentElement;
  const scrolls = page.classList.contains('is-narrow'); // a phone or an upright tablet: one column, and there you may scroll down
  if (page.scrollWidth > W) out.push(`the page is too wide: ${page.scrollWidth}`);
  if (page.scrollHeight > H + 1 && !scrolls) out.push(`the page is too high: ${page.scrollHeight}`);
  for (const el of document.querySelectorAll('#root *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.closest('.gl-sr,[aria-hidden="true"],.hb-roster-list,.hb-cause-list,.hf-roster,.hf-toy,svg')) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue; // closed: nobody sees it
    const css = getComputedStyle(el);
    if (css.visibility === 'hidden' || css.opacity === '0') continue;
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const say = `.${el.className} "${el.textContent.trim().slice(0, 34)}"`;
    if (text && parseFloat(css.fontSize) < (17.4 * Math.min(W, 1920)) / 1920) out.push(`small text ${css.fontSize} ${say}`);
    if (text && css.display !== 'inline' && el.scrollWidth > el.clientWidth + 2 && css.overflowX !== 'visible' && css.textOverflow !== 'ellipsis') out.push(`cut ${say}`);
    if (/hidden|auto/.test(css.overflowY) && el.scrollHeight > el.clientHeight + 3 && el.clientHeight > 20) out.push(`${css.overflowY === 'auto' ? 'scrolls' : 'cut'} .${el.className} ${el.scrollHeight} > ${el.clientHeight}`);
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
