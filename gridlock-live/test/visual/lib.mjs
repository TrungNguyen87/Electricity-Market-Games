// The game in a real browser: start Chromium, open the big screen, let a phone join. Used by all tools in this folder and by the video tool.
import { createRequire } from 'node:module';
import fs from 'node:fs';

export const PHONE = { width: 390, height: 844 };
export const SCREEN = { width: 1920, height: 1080 };

/** Playwright, wherever it is installed on this computer. */
export function loadPlaywright() {
  const load = createRequire(import.meta.url);
  const places = [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].filter(Boolean);
  for (const place of places) {
    try {
      const found = load(place);
      if (found && found.chromium) return found;
    } catch {
      /* try the next place */
    }
  }
  throw new Error(`Playwright is not installed (looked for ${places.join(', ')}). Install it with: npm install --no-save playwright && npx playwright install chromium`);
}

export async function launchBrowser(options = {}) {
  const windows = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
  const executablePath = process.env.CHROME_PATH || windows;
  return loadPlaywright().chromium.launch({ args: ['--force-color-profile=srgb', '--font-render-hinting=none'], ...(executablePath ? { executablePath } : {}), ...options });
}

/** Everything that goes wrong in a page ends up in page.wrong: errors of scripts, on the console, in the network. */
export function listen(page) {
  page.wrong = [];
  const say = (what, text) => page.wrong.push(`${what}: ${String(text).slice(0, 300)}`);
  page.on('pageerror', (e) => say('error', (e && (e.stack || e.message)) || e));
  page.on('console', (m) => m.type() === 'error' && say('console', m.text()));
  page.on('response', (r) => r.status() >= 400 && say('http', `${r.status()} ${r.url()}`));
  page.on('requestfailed', (r) => {
    const why = (r.failure() && r.failure().errorText) || 'failed';
    if (!/ERR_ABORTED/.test(why)) say('request', `${r.url()} ${why}`);
  });
  page.on('websocket', (ws) => ws.on('socketerror', (e) => say('websocket', e)));
}

/** A new page with its own memory: one device of one person. */
export async function newPage(browser, { size = SCREEN, touch = false, scale = 1, theme = 'light' } = {}) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch, colorScheme: theme, locale: 'en-US', timezoneId: 'Europe/Amsterdam', serviceWorkers: 'block' });
  const page = await context.newPage();
  listen(page);
  return page;
}

/** The big screen, with a new room. */
export async function openHost(browser, url, { size = SCREEN, ...rest } = {}) {
  const page = await newPage(browser, { size, ...rest });
  await page.goto(`${url}/host`);
  await page.waitForFunction(() => window.GL && GL.hostApp && GL.hostApp.H.pub && GL.hostApp.H.code, null, { timeout: 15000 });
  return page;
}
export const getRoomCode = (host) => host.evaluate(() => GL.hostApp.H.code);

/** The phone of the game master (/control): it shows a number, and that number is typed on the big screen. */
export async function openControl(browser, url, host, { size = PHONE, touch = true, ...rest } = {}) {
  const page = await newPage(browser, { size, touch, ...rest });
  await page.goto(`${url}/control/${await getRoomCode(host)}`);
  const number = (await page.textContent('.ct-number', { timeout: 15000 })).trim();
  const open = host.locator('[data-act="remote:open"]').first();
  if (!(await open.isVisible())) await host.click('summary:has-text("More controls")'); // in the lobby it is there at once
  await open.click();
  await host.fill('#gl-modal-in', number);
  await host.click('#gl-modal-ok');
  await page.waitForFunction(() => window.GL && GL.controlApp && GL.controlApp.H.pub, null, { timeout: 15000 });
  await host.waitForFunction(() => GL.hostApp.H.pub.remote === 'on', null, { timeout: 5000 });
  await page.waitForTimeout(700); // the big button rests a moment on a new page
  return page;
}

/** A phone that joins with the form, and chooses its role in the lobby. */
export async function joinPhone(browser, url, code, { name, role, size = PHONE, ...rest }) {
  const page = await newPage(browser, { size, touch: true, ...rest });
  await page.goto(`${url}/join/${code}`);
  await page.fill('#code', code);
  await page.fill('#name', name);
  await page.click('[data-act="join"]');
  if (role) {
    await page.waitForSelector('[data-act="role"]', { timeout: 15000 });
    await page.waitForTimeout(500); // the phone ignores a tap on a button that has only just appeared (GL.FINGER_MS)
    await page.tap(`[data-act="role"][data-role="${role}"]`);
    await page.waitForFunction((r) => GL.player.S.me && GL.player.S.me.role === r, role, { timeout: 5000 });
  }
  return page;
}
