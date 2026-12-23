#!/usr/bin/env node
// Two screens on one computer, in a real browser with a pretended laptop display (1440 × 900) and a pretended projector (1920 × 1080) next to it.
// It presses the buttons of js/host/windows.js, looks where every window really opens, leads a game from the laptop, and closes windows like people do.
//
//   npm run windows                  about half a minute      --pictures DIR   also pictures of the windows      --only REGEX   only these cases
//
// It fails when a window does not open, opens on the wrong display, asks for a number, or when the game master has no buttons any more.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { startServer, sleep } from '../net.js';
import { joinPhone, launchBrowser, listen } from './lib.mjs';

const args = process.argv.slice(2);
const pictures = args.includes('--pictures') ? path.resolve(args[args.indexOf('--pictures') + 1]) : null;
if (pictures) fs.mkdirSync(pictures, { recursive: true });
const only = new RegExp(args.includes('--only') ? args[args.indexOf('--only') + 1] : '.');

const LAPTOP = '{0,0 1440x900 label=laptop isInternal=1}';
const PROJECTOR = '{1440,0 1920x1080 label=projector}';
const server = await startServer();
const origin = `http://localhost:${server.port}`;
const wrong = [];
let good = 0;

/** One computer: its displays, and the answer to "Allow this page to manage windows on all your displays?" (granted, denied, or null = a browser without that question). */
async function computer(displays, answer) {
  const browser = await launchBrowser({ args: [`--screen-info=${displays}`], ignoreDefaultArgs: ['--disable-popup-blocking'] }); // so a window needs a click, like at home
  const context = await browser.newContext({ viewport: null });
  if (answer) {
    const cdp = await browser.newBrowserCDPSession();
    const { browserContextIds } = await cdp.send('Target.getBrowserContexts');
    for (const id of browserContextIds) await cdp.send('Browser.setPermission', { permission: { name: 'window-management' }, setting: answer, origin, browserContextId: id });
  } else {
    await context.addInitScript(() => { delete window.getScreenDetails; delete Screen.prototype.isExtended; }); // like Firefox and Safari
  }
  context.on('page', listen);
  return { browser, context };
}

/** Clicks, and gives the window that opens. */
async function opens(page, selector) {
  const [popup] = await Promise.all([page.waitForEvent('popup', { timeout: 6000 }), page.click(selector, { timeout: 4000 })]);
  await popup.waitForLoadState();
  return popup;
}
const isDesk = (p) => p.waitForFunction(() => window.GL && GL.controlApp && GL.controlApp.H.pub, null, { timeout: 8000 });
const isBig = (p) => p.waitForFunction(() => window.GL && GL.hostApp && GL.hostApp.H.pub, null, { timeout: 8000 });
const at = (p) => p.evaluate(() => (screenX >= 1440 ? 'projector' : 'laptop'));
const buttons = (p) => p.locator('.hb-go').count();
const phase = (p, x) => p.waitForFunction((x) => (GL.hostState.pub || {}).phase === x, x, { timeout: 5000 });
const TWO = '[data-act="windows:two"]';

async function check(name, fn) {
  if (!only.test(name)) return;
  const all = [];
  const go = (displays, answer) => computer(displays, answer).then((c) => (all.push(c), c.context));
  try {
    await fn(go);
    for (const { context } of all) for (const p of context.pages()) if (p.wrong && p.wrong.length) throw new Error(`${p.url()}: ${p.wrong[0]}`);
    good++;
    console.log(`  ok    ${name}`);
  } catch (e) {
    wrong.push(name);
    console.log(`  WRONG ${name}\n        ${e.message.split('\n').slice(0, 3).join('\n        ')}\n        open windows: ${all.flatMap(({ context }) => context.pages()).map((p) => p.url()).join(', ')}`);
    if (pictures) for (const [i, p] of all.flatMap(({ context }) => context.pages()).entries()) await p.screenshot({ path: path.join(pictures, `wrong-${wrong.length}-${i}.png`) }).catch(() => {});
  } finally {
    for (const { browser } of all) await browser.close();
  }
}
const same = (is, wanted, what) => { if (is !== wanted) throw new Error(`${what}: ${is}, and not ${wanted}`); };
const picture = async (page, name) => { if (pictures) await page.screenshot({ path: path.join(pictures, `${name}.png`) }); };
const newRoom = async (context) => {
  const page = await context.newPage();
  await page.goto(`${origin}/host`);
  await isBig(page);
  return page;
};

console.log('two screens on one computer');
await check('Chrome or Edge, and this window is on the laptop: the big screen opens on the projector, and this window becomes the control screen', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'granted');
  const mine = await newRoom(context);
  await picture(mine, '1-lobby');
  const big = await opens(mine, TWO);
  await Promise.all([isDesk(mine), isBig(big)]);
  await big.waitForFunction(() => GL.hostApp.H.pub.remote === 'on', null, { timeout: 5000 });
  same(await at(big), 'projector', 'the big screen');
  same(await at(mine), 'laptop', 'the control screen');
  same(await buttons(big), 0, 'buttons on the big screen');
  await big.click('.hb-hint button:has-text("Full screen")');
  same(await big.locator('.hb-hint').count(), 0, 'the message on the big screen after a click');
  await big.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 3000 });
  await mine.click('[data-act="robots"][data-v="1"]');
  await mine.waitForSelector('.hb-go:not([disabled])');
  await sleep(700);
  await mine.click('.hb-go');
  await Promise.all([phase(big, 'BRIEF'), phase(mine, 'BRIEF')]);
  await picture(mine, '2-laptop');
  await picture(big, '2-projector');

  // somebody closes the big screen: the game goes on, and one press brings it back to the projector
  await big.close();
  await mine.waitForSelector('text=The big screen is not connected');
  const again = await opens(mine, '.is-now [data-act="windows:big"]');
  await isBig(again);
  same(await at(again), 'projector', 'the big screen that came back');
  await phase(again, 'BRIEF');
  await mine.waitForFunction(() => GL.controlApp.H.me.screens === 1, null, { timeout: 4000 });

  // somebody closes the control screen: the buttons are on the big screen. From there it opens on the laptop
  await mine.close({ runBeforeUnload: true });
  await again.waitForSelector('.hb-go', { timeout: 5000 });
  await again.click('.hb-more summary');
  const desk = await opens(again, TWO);
  await isDesk(desk);
  same(await at(desk), 'laptop', 'the control screen that came back');
  same(await at(again), 'projector', 'the big screen after that');
  await again.waitForFunction(() => !document.querySelector('.hb-go'), null, { timeout: 4000 });
});
await check('a copy of the big screen on the laptop: the class keeps its picture. And a phone can lead the game next to the laptop', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'granted');
  const mine = await newRoom(context);
  const big = await opens(mine, TWO);
  await Promise.all([isDesk(mine), isBig(big)]);
  await big.click('.hb-hint button:has-text("Full screen")');
  await big.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 3000 });
  const still = () => big.evaluate(() => (window.still = window.still || 0) + (document.fullscreenElement ? 1 : 100)); // a page that loads again starts at 0
  same(await still(), 1, 'the big screen before');
  await mine.waitForFunction(() => GL.controlApp.H.me.screens === 1, null, { timeout: 4000 });
  const copy = await opens(mine, '#window [data-act="windows:big"]');
  await isBig(copy);
  same(new URL(copy.url()).pathname, `/screen/${await mine.evaluate(() => GL.controlApp.H.pub.code)}`, 'the address of the copy');
  same(await at(copy), 'laptop', 'the copy');
  same(await buttons(copy), 0, 'buttons on the copy');
  await big.evaluate(() => { window.still = 1; });
  same(await still(), 2, 'the big screen after that: still there, and full');
  const count = context.pages().length;
  await mine.click('#window [data-act="windows:big"]');
  await sleep(900);
  same(context.pages().length, count, 'windows after a second press');
  await picture(mine, '8-laptop');
  await copy.close();

  // the phone: the buttons come back on the big screen for a moment, to type its number
  const phone = await (await context.browser().newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await phone.goto(`${origin}/control/${await mine.evaluate(() => GL.controlApp.H.pub.code)}`);
  const number = (await phone.textContent('.ct-number')).trim();
  await big.click('[data-act="remote:here"]');
  await big.click('[data-act="remote:open"]');
  await big.fill('#gl-modal input', number);
  await big.click('#gl-modal-ok');
  await Promise.all([isDesk(phone), isDesk(mine)]);
  for (const p of [phone, mine]) same(await p.locator('.hb-go').count(), 1, 'the big button on both');
  await phone.context().close();
});
await check('a browser that cannot place windows: it explains what to do, the control screen opens next to the big screen, and nobody types a number', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, null);
  const big = await newRoom(context);
  await big.click(TWO);
  await big.waitForSelector('.hb-two:has-text("Extend")');
  await picture(big, '3-help');
  const desk = await opens(big, '#gl-modal-ok');
  await isDesk(desk);
  await big.waitForSelector('.hb-hint');
  same(await buttons(big), 0, 'buttons on the big screen');
  const width = await desk.evaluate(() => innerWidth);
  if (width > 520) throw new Error(`the control screen is ${width} pixels wide: it hides the big screen`);
  await picture(desk, '3-control');
  await picture(big, '3-big');
});
await check('somebody says no to the question of the browser: the same, with a window here', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'denied');
  const big = await newRoom(context);
  const desk = await opens(big, TWO);
  await isDesk(desk);
  await isBig(big);
  same(await at(desk), 'laptop', 'the control screen');
  same(await buttons(big), 0, 'buttons on the big screen');
});
await check('the browser still has to ask: the page tells what to choose. And when the question used the click, one more click is enough', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'granted');
  // Nobody can press "Allow" in a test. So: the browser says that it did not ask yet, and after the first question it keeps the next window closed
  await context.addInitScript(() => {
    if (!window.getScreenDetails) return; // the empty window
    const [query, ask] = [navigator.permissions.query.bind(navigator.permissions), window.getScreenDetails.bind(window)];
    let asked = false;
    navigator.permissions.query = async (x) => (x.name === 'window-management' && !asked ? { state: 'prompt' } : query(x));
    window.getScreenDetails = async () => {
      const { open } = window;
      if (!asked) window.open = () => { window.open = open; return null; }; // the click is used up
      asked = true;
      return ask();
    };
  });
  const mine = await newRoom(context);
  await mine.click(TWO);
  await mine.waitForSelector('.hb-two-now:has-text("Choose Allow")');
  await picture(mine, '6-allow');
  await mine.click('#gl-modal-ok');
  await mine.waitForSelector('#gl-modal:has-text("One more click")');
  const big = await opens(mine, '#gl-modal-ok');
  await Promise.all([isDesk(mine), isBig(big)]);
  same(await at(big), 'projector', 'the big screen');
});
await check('a browser that keeps every new window closed: it tells the address, and with that address nobody needs a number', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'denied');
  await context.addInitScript(() => { window.open = () => null; });
  const big = await newRoom(context);
  await big.click(TWO);
  await big.click('#gl-modal-ok'); // one more click
  const text = await big.textContent('#gl-modal:has-text("keeps the window closed")', { timeout: 4000 });
  const [address] = /http:\/\/localhost:\d+\/control\/[A-Z]{4}/.exec(text) || [];
  await picture(big, '7-closed');
  await big.click('#gl-modal-cancel');
  same(await buttons(big), 1, 'the big button on the big screen');
  const desk = await context.newPage();
  await desk.goto(address);
  await isDesk(desk);
});
await check('laptop and projector show the same picture: it says so, and it sees it when that changes', async (go) => {
  const context = await go(LAPTOP, 'granted');
  const big = await newRoom(context);
  await big.click(TWO);
  await big.waitForSelector('.hb-two-now:has-text("only one picture")');
  await picture(big, '5-one-picture');
  await big.evaluate(() => Object.defineProperty(window.screen, 'isExtended', { get: () => true, configurable: true }));
  await big.waitForSelector('.hb-two-now:has-text("two different pictures")');
  await big.evaluate(() => delete window.screen.isExtended);
  const desk = await opens(big, '#gl-modal-ok');
  await isDesk(desk);
});
await check('the control screen first: it opens the big screen on the projector, that one makes a room, and the control screen goes in by itself', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'granted');
  const mine = await context.newPage();
  await mine.goto(`${origin}/control`);
  const big = await opens(mine, '[data-act="windows:big"]');
  await Promise.all([isBig(big), isDesk(mine)]);
  same(await at(big), 'projector', 'the big screen');
  same(await mine.evaluate(() => GL.controlApp.H.pub.code), await big.evaluate(() => GL.hostApp.H.code), 'the room');
  await picture(mine, '4-control');
});
await check('somebody comes in late, and then the next class comes in: all from the laptop. Both windows go along to the new code, also when you load them again', async (go) => {
  const context = await go(LAPTOP + PROJECTOR, 'granted');
  const mine = await newRoom(context);
  const big = await opens(mine, TWO);
  await Promise.all([isDesk(mine), isBig(big)]);
  const code = await mine.evaluate(() => GL.controlApp.H.pub.code);
  const pupils = [];
  for (const name of ['Anna', 'Bram', 'Cas', 'Dee']) pupils.push(await joinPhone(context.browser(), origin, code, { name, role: 'HOUSEHOLD' }));
  await mine.waitForSelector('.hb-go:not([disabled])');
  await sleep(700);
  await mine.click('.hb-go');
  await phase(big, 'BRIEF');
  // the QR code, as big as the screen. The next press closes it
  await mine.click('summary:has-text("More controls")');
  await mine.click('#more [data-act="qr"]');
  await big.waitForSelector('.hf-qr-zoom img');
  await picture(big, '9-late');
  await sleep(700);
  await mine.click('.hb-go');
  await phase(big, 'PLAN');
  same(await big.locator('.hf-qr-zoom').count(), 0, 'the QR code after the next press');
  // the bell rings: another class
  await mine.click('#more [data-act="reset"]');
  await picture(mine, '10-who-plays');
  await mine.click('#gl-modal [data-choice="h:class"]');
  const fresh = (p) => p.waitForFunction((old) => { const { pub } = (GL.controlApp || GL.hostApp).H; return pub.code !== old && pub.phase === 'LOBBY' && !pub.players.length && pub.code; }, code, { timeout: 5000 }).then((x) => x.jsonValue());
  const next = await fresh(mine);
  same(await fresh(big), next, 'the code on the big screen');
  same(new URL(mine.url()).pathname, `/control/${next}`, 'the address of the control screen');
  await pupils[0].waitForSelector('text=The game is over');
  if (pictures) await pupils[0].screenshot({ path: path.join(pictures, '10-phone.png') });
  await Promise.all([mine.reload(), big.reload()]);
  await Promise.all([isDesk(mine), isBig(big)]);
  same(await fresh(big), next, 'the code after loading the page again');
  await joinPhone(context.browser(), origin, next, { name: 'Eva', role: 'PRODUCER' });
  await mine.waitForFunction(() => GL.controlApp.H.pub.players.length === 1, null, { timeout: 4000 });
  await picture(mine, '10-laptop');
  for (const p of pupils) await p.context().close();
});
await check('the game inside another website, where the browser keeps the windows apart: the number goes in by itself', async (go) => {
  const outside = http.createServer((q, r) => r.setHeader('content-type', 'text/html').end(`<iframe src="${origin}/host" style="width:1200px;height:700px" allow="fullscreen; screen-wake-lock"></iframe>`)).listen(0);
  try {
    const context = await go(LAPTOP + PROJECTOR, null);
    // Playwright switches the wall between websites off. So: the new window does not find the key that the page inside the other website has
    await context.addInitScript(() => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return k === 'gl.host' && location.pathname.startsWith('/control') ? null : get.call(this, k); }; });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${outside.address().port}/`);
    const big = page.frames().find((f) => f.url().startsWith(origin));
    await isBig(big);
    await big.click(TWO);
    const [desk] = await Promise.all([page.waitForEvent('popup', { timeout: 6000 }), big.click('#gl-modal-ok')]);
    await isDesk(desk);
    same(await desk.evaluate(() => localStorage.getItem('gl.host')), null, 'the key of the room in the new window');
    await big.waitForFunction(() => GL.hostApp.H.pub.remote === 'on', null, { timeout: 5000 });
  } finally {
    outside.close();
  }
});
if (server.errors) wrong.push(`the server: ${server.errors}`);
server.stop();
console.log(wrong.length ? `\n${wrong.length} wrong` : `\n${good} ok`);
process.exit(wrong.length ? 1 : 0);
