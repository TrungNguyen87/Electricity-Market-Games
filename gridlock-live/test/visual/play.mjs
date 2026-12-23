#!/usr/bin/env node
// A complete game in real browsers: one big screen, some phones and the phone of the game master, on a real server. The phones join with the form,
// and every action is a real tap on a real button that has to be visible, enabled and not covered (fingers.mjs knows what every person taps).
// The first two levels are led from the big screen. Then the game master takes the own phone (/control) and leads the rest of the game with it.
// First it tries the page for one person: /demo, on a laptop.
//
//   npm run play                       the whole game (about three minutes), pictures of every phase in test/visual/out/play
//   npm run play -- --class 2+1+1      with two homes, one producer and one Guardian: the smallest class (standard 3+2+1)
//   npm run play -- --level trade      only this level (less than a minute); its number is good too
//   npm run play -- --master phone     the whole game is led from the phone (or: --master screen)
//   npm run play -- --pictures no      without pictures      --out DIR
//
// It fails on: a page error, a console error, a button that cannot be tapped, a button that moves away from under the finger, a phase that never
// comes, a server error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORDER } from '../../server/engine.js';
import { startServer, sleep } from '../net.js';
import { launchBrowser, openHost, openControl, joinPhone, getRoomCode } from './lib.mjs';
import { classOf, choose, look } from './fingers.mjs';

const args = process.argv.slice(2);
const option = (name, standard) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : standard);
const out = path.resolve(option('out', path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'play')));
const pictures = option('pictures', 'yes') !== 'no';
const people = classOf(...option('class', '3+2+1').split('+').map(Number));
const wanted = option('level', null); // null = the whole game
const only = wanted && (ORDER.includes(wanted) ? wanted : ORDER[wanted - 1]);
if (wanted && !only) throw new Error(`there is no level ${wanted}: ${ORDER.join(', ')}`);
const master = option('master', only ? 'screen' : 'both'); // who presses the big button
if (!['screen', 'phone', 'both'].includes(master)) throw new Error('--master screen, phone or both');
fs.mkdirSync(out, { recursive: true });

const issues = [];
const taps = new Map(); // button -> how often

/** Remember where every button was at the moment of the tap. Without the help of Chrome: Safari does not keep the page in place by itself. */
const watchTaps = async (page) => {
  await page.addStyleTag({ content: '* { overflow-anchor: none !important }' });
  await page.evaluate(() => document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    window.lastTap = b && { b, act: b.dataset.act, top: b.getBoundingClientRect().top, step: GL.player.S.pub.stepKey };
  }, true));
};
/** How far did the button move since the tap, in pixels? A short page cannot scroll along, so there it does not count. */
const moved = (p) => p.page.evaluate(() => {
  const t = window.lastTap;
  if (!t || !t.b.isConnected || !t.b.offsetParent || t.step !== GL.player.S.pub.stepKey) return null;
  const px = Math.round(t.b.getBoundingClientRect().top - t.top);
  const room = px < 0 ? window.scrollY : document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
  return Math.abs(px) > 8 && room > Math.abs(px) ? `${t.act}: the button moved ${px} px away from under the finger` : null;
}).catch(() => null);

/** The page to try the game alone: on a small laptop, both phones join, and the big button has to be in sight. */
async function tryAlone(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => issues.push(`/demo: ${e.message}`));
  try {
    await page.goto(`${url}/demo`);
    for (const [i, name] of ['Sanne', 'Bram'].entries()) {
      await page.click(`.demo-tabs button:has-text("${name}")`, { timeout: 4000 });
      await page.frameLocator(`#f-p${i + 1}`).locator('button:has-text("Join game")').click({ timeout: 4000 });
    }
    const go = page.frameLocator('#f-host').locator('.hb-go');
    for (const phase of ['LOBBY', 'BRIEF', 'PLAN']) {
      await page.frameLocator('#f-p2').locator('body').evaluate((_, x) => new Promise((yes, no) => { const t = setInterval(() => GL.player.S.pub && GL.player.S.pub.phase === x && (clearInterval(t), yes()), 50); setTimeout(() => no(new Error(`the phone does not come to ${x}`)), 5000); }), phase);
      await sleep(700); // the big button rests a moment after a new step
      if (!(await go.evaluate((b) => b.getBoundingClientRect().top >= 0 && b.getBoundingClientRect().bottom <= innerHeight))) issues.push(`/demo: the big button is out of sight (${phase})`);
      if (phase !== 'PLAN') await go.click({ timeout: 4000 });
    }
  } catch (e) {
    issues.push(`/demo: ${e.message.split('\n')[0]}`);
  }
  await page.close();
}

const server = await startServer({ PUBLIC_URL: 'http://192.168.1.20:3000' });
const url = `http://127.0.0.1:${server.port}`;
const browser = await launchBrowser();
const started = Date.now();
const time = () => `${((Date.now() - started) / 1000).toFixed(0)}s`;
let stop = false;
try {
  if (!only) await tryAlone(browser, url);
  const host = await openHost(browser, url);
  const code = await getRoomCode(host);
  const phones = await Promise.all(people.map(async (who) => ({ ...who, page: await joinPhone(browser, url, code, who), idle: 0 })));
  await Promise.all(phones.map((p) => watchTaps(p.page)));
  let desk = null; // the phone of the game master, as soon as it is connected
  const state = () => host.evaluate(() => { const { phase, level, step, dayNo, day, cards, page } = GL.hostApp.H.pub; return { phase, level, step, dayNo, stage: day && [day.slot, day.at, day.stage, day.round, day.open].join(), now: day && day.stage, hunt: cards && cards.hunt && cards.hunt.stage, page }; });
  const seen = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((role) => phones.find((p) => p.role === role)).filter(Boolean);
  const picture = async (name) => {
    if (!pictures) return;
    await Promise.all([['screen', host], ...(desk ? [['master', desk]] : []), ...seen.map((p) => [p.role.toLowerCase(), p.page])].map(([who, page]) => page.screenshot({ path: path.join(out, `${name}-${who}.jpg`), quality: 80, type: 'jpeg' })));
  };

  // every phone has its own finger
  const finger = async (p) => {
    while (!stop) {
      const s = await look(p.page).catch(() => null);
      const target = s && choose(p, s);
      if (!target) {
        p.idle++;
        await sleep(220);
        continue;
      }
      p.idle = 0;
      const key = target.replace(/\[data-(id|n|slot|price|d)="[^"]*"\]/g, '');
      try {
        await p.page.tap(target, { timeout: 2500 });
        taps.set(key, (taps.get(key) || 0) + 1);
      } catch (e) {
        const still = await look(p.page).catch(() => null);
        if (!stop && still && choose(p, still) === target) issues.push(`${p.name} (${s.pub.level} ${s.pub.phase}): cannot tap ${target}: ${e.message.split('\n').slice(0, 1).join()} ${(/<[^>]+>.*intercepts pointer events/.exec(e.message) || [''])[0].slice(0, 160)}`);
      }
      await sleep(260);
      const jump = await moved(p);
      if (jump) issues.push(`${p.name} (${s.pub.level} ${s.pub.phase}): ${jump}`);
    }
  };
  const fingers = phones.map(finger);

  await picture('lobby');
  const press = async (selector = '.hb-go') => { // the big button of the game master
    if (desk) return desk.tap(selector, { timeout: 4000 });
    if (await host.$('.hl-dark')) await host.click('.hl-dark'); // "lights out" fills the screen for a few seconds, a click closes it
    return host.click(selector, { timeout: 4000 });
  };
  if (only && only !== ORDER[0]) {
    await press();
    await press('summary:has-text("More controls")');
    await press(`[data-act="level"][data-level="${only}"]`);
    await host.click('#gl-modal-ok', { timeout: 3000 });
  }
  /** The game master takes the own phone: from now on the big screen has no buttons any more. */
  const takePhone = async () => {
    desk = await openControl(browser, url, host);
    if (await host.locator('.hb-ctl, .hb-go').count()) issues.push('the big screen still has buttons, but the game master has a phone');
  };
  if (master === 'phone') await takePhone();
  const over = (s) => s.phase === 'FINAL' || (only && s.level === only && s.phase === 'RESULTS');
  let last = '';
  let since = Date.now();
  while (Date.now() - started < 6 * 60000) {
    const s = await state();
    if (over(s)) break;
    const key = JSON.stringify(s);
    if (key !== last) {
      last = key;
      since = Date.now();
      phones.forEach((p) => (p.idle = 0));
    }
    const race = s.phase === 'RACE' && s.now === 'race'; // a race ends by itself: here the game master only watches
    // wait until nobody has anything left to do, then make a picture and press the button
    if ((!race && phones.every((p) => p.idle > 3)) || Date.now() - since > 25000) {
      const name = `${s.level || 'lobby'}-${s.phase.toLowerCase()}${s.phase === 'PLAN' || s.phase === 'CLEARING' ? s.dayNo + 1 : ''}${s.stage && ['LIVE', 'TRADE', 'BID', 'RACE'].includes(s.phase) ? `-${s.stage.replace(/[^\w]+/g, '')}` : ''}${s.hunt ? `-${s.hunt}` : ''}${s.page === null ? '' : `-page${s.page + 1}`}`;
      if (Date.now() - since > 25000) issues.push(`${name}: still busy after 25 seconds`);
      if (JSON.stringify(await state()) !== key) continue;
      await picture(name);
      if (master === 'both' && !desk && s.phase === 'RESULTS' && s.level === ORDER[1]) await takePhone();
      if (JSON.stringify(await state()) === key) {
        await press().catch(async (e) => { // did the step end by itself in the same moment? Then there was nothing left to press
          if (JSON.stringify(await state()) === key) throw e;
        });
      }
      await sleep(250);
    } else await sleep(120);
  }
  const end = await state();
  if (!over(end)) issues.push(`the game stopped at ${end.level} ${end.phase}`);
  await sleep(1500);
  await picture(only ? `${only}-results` : 'final');
  stop = true;
  await Promise.all(fingers);
  const banks = await host.evaluate(() => GL.hostApp.H.pub.players.map((p) => `${p.name} ${GL.eur(p.bank)}`));
  console.log(`after ${time()}: ${banks.join(', ')}`);
  if (only) console.log(await host.evaluate(() => { const { players, results } = GL.hostApp.H.pub; return players.map((p) => `  ${p.name}: ${results[p.id].points} points. ${results[p.id].how}`).join('\n'); }));
  for (const [name, page] of [['the big screen', host], ...(desk ? [['the phone of the game master', desk]] : []), ...phones.map((p) => [p.name, p.page])]) for (const e of page.wrong) issues.push(`${name}: ${e}`);
} catch (e) {
  issues.push(`the script stopped: ${e.stack.split('\n').slice(0, 4).join(' ')}`);
} finally {
  stop = true;
  await browser.close();
  server.stop();
}
if (server.errors) issues.push(`server: ${server.errors.slice(0, 400)}`);
console.log(`tapped: ${[...taps].map(([k, n]) => `${k} ${n}×`).join(', ')}`);
for (const i of [...new Set(issues)]) console.log(`  ✗ ${i}`);
console.log(issues.length ? `\n${issues.length} problems` : `\n${only ? `"${only}"` : 'The whole game'} works in real browsers with ${people.length} people (${time()})`);
process.exit(issues.length ? 1 : 0);
