#!/usr/bin/env node
// A complete game in real browsers: one big screen and six phones on a real server. The phones join with the form, and every action is a
// real tap on a real button that has to be visible, enabled and not covered. The host really presses the big button.
// First it tries the page for one person: /demo, on a laptop.
//
//   npm run play                     the whole game (about two minutes), pictures of every phase in test/visual/out/play
//   npm run play -- --level trade    only this level (less than a minute); its number is good too
//   npm run play -- --pictures no    without pictures      --out DIR
//
// It fails on: a page error, a console error, a button that cannot be tapped, a button that moves away from under the finger, a phase that never
// comes, a server error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORDER } from '../../server/engine.js';
import { startServer, sleep } from '../net.js';
import { launchBrowser, openHost, joinPhone, getRoomCode } from './lib.mjs';

const args = process.argv.slice(2);
const option = (name, standard) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : standard);
const out = path.resolve(option('out', path.join(path.dirname(fileURLToPath(import.meta.url)), 'out', 'play')));
const pictures = option('pictures', 'yes') !== 'no';
const wanted = option('level', null); // null = the whole game
const only = wanted && (ORDER.includes(wanted) ? wanted : ORDER[wanted - 1]);
if (wanted && !only) throw new Error(`there is no level ${wanted}: ${ORDER.join(', ')}`);
fs.mkdirSync(out, { recursive: true });

const PEOPLE = [
  { name: 'Sanne', role: 'HOUSEHOLD', card: 'fair' },
  { name: 'Daan', role: 'HOUSEHOLD', card: 'dirty' },
  { name: 'Noor', role: 'HOUSEHOLD', card: 'fair' },
  { name: 'Bram', role: 'PRODUCER', card: 'generator' },
  { name: 'Fatima', role: 'PRODUCER', card: 'dirty' },
  { name: 'Lotte', role: 'GUARDIAN', card: 'fair' },
];
const issues = [];
const taps = new Map(); // button -> how often
const S4 = [0, 1, 2, 3];
const on = (act, data = {}) => `[data-act="${act}"]${Object.entries(data).map(([k, v]) => `[data-${k}="${v}"]`).join('')}`;

/** What would this person tap now? One selector, or null. Only based on what the phone knows. */
function choose(p, { pub, me, ui }) {
  if (!me || me.pending || pub.paused) return null;
  const { cards, day } = me;
  const sheet = !!(ui.cards && ui.cards.open);
  if (ui.dark) return '.cd-dark'; // "lights out": a tap closes it
  if (cards) {
    if (cards.open && !cards.chosen) return sheet ? on('card:pick', { card: p.card }) : on('card:toggle');
    if (cards.canUse && !cards.armed && cards.card !== 'fair' && !(me.role === 'GUARDIAN')) return sheet ? on('card:use') : on('card:toggle');
    if (sheet) return '.cd-sheet ' + on('card:close');
    const { hunt } = pub.cards;
    if (pub.phase === 'HUNT' && hunt && hunt.stage === 'point') {
      const list = hunt.suspects.filter((x) => x.id !== me.id && !hunt.picks.some((y) => y.id === x.id));
      if (!list.length) return null;
      if (me.role === 'GUARDIAN') return cards.left ? (ui.cards && list.some((x) => x.id === ui.cards.pick) ? on('card:inspect') : on('card:point', { id: list[0].id })) : null;
      return cards.pointed ? null : on('card:point', { id: list[0].id });
    }
  }
  if (pub.phase === 'PLAN') {
    if (me.fuseTrip) return '.house ' + on('house:resetFuse');
    if (me.role === 'GUARDIAN') {
      const top = pub.market.demand.indexOf(Math.max(...pub.market.demand));
      return pub.flag === top || pub.quiet ? null : on('desk:flag', { slot: top });
    }
    if (me.locked) return null;
    if (me.role === 'PRODUCER') return S4.some((s) => me.gas[s] !== me.share[s]) ? on('yard:autofit') : on('lock');
    if (pub.dayNo === 1) return me.hems.on ? on('lock') : on('house:hems', { strategy: p.name === 'Daan' ? 'battery' : 'bill' });
    const { ev, laundry, bat } = me.sched;
    const go = (s) => (ui.household && (ui.household.slot ?? 2) === s ? null : on('house:slot', { slot: s }));
    if (ui.carMenu) return on('house:evMove', { from: 3 });
    if (ev.includes(3)) return go(2) || '.house-dock ' + on('house:ev');
    if (laundry !== 1) return go(1) || '.house-dock ' + on('house:laundry');
    if (bat[3] >= 0) return go(3) || on('house:bat', { v: -1 });
    return on('lock');
  }
  const now = pub.day;
  if (!now || !day) return null;
  if (pub.phase === 'LIVE' && now.dir) {
    if (now.stage === 'own' && me.role === 'PRODUCER' && day.n === null) return on('balance:choose', { n: p.name === 'Bram' ? 0 : 1 });
    if (now.stage === 'own' && day.bet && day.bet.can && day.bet.bet === null) return on('balance:bet', { price: p.name === 'Sanne' ? 0 : now.prices[1] });
    if (now.stage === 'help' && me.role === 'HOUSEHOLD' && !day.helped && now.price >= day.tag) return on('balance:help');
    if (now.stage === 'help' && day.onDuty && now.left > now.helps.length && !now.atLimit && ui.now - now.priceAt > 2600) return on('balance:price');
  }
  if (pub.phase === 'TRADE' && now.open < 4) {
    const s = now.open;
    const x = day.slots[s];
    if (ui.trade && ui.trade.sel !== undefined && ui.trade.sel !== s) return on('trade:slot', { slot: s });
    if (me.role === 'PRODUCER' && x.pos < 0) return x.gasLeft && !now.gasShut ? on('trade:gas', { slot: s }) : on('trade:take', { slot: s, side: 'buy' });
    if (me.role === 'PRODUCER' && x.pos > 0 && !x.whyOffer) return on('trade:offer', { slot: s, side: 'sell', price: 40 });
    if (me.role === 'HOUSEHOLD' && !x.whyBuy && s < 3 && now.orders.some((o) => o.slot === s && o.side === 'sell' && o.price <= 40 && o.pid !== me.id)) return on('trade:take', { slot: s, side: 'buy' });
    if (me.role === 'HOUSEHOLD' && !x.whyOffer && !day.mine.length) return on('trade:offer', { slot: s, side: 'sell', price: 80 });
    if (me.role === 'GUARDIAN' && !x.whyBuy && x.chance * 200 > 60 && now.orders.some((o) => o.slot === s && o.side === 'sell' && o.price <= 60)) return on('trade:take', { slot: s, side: 'buy' });
  }
  if (pub.phase === 'CABLE') {
    if (now.stage === 'offer' && day.job && !day.offer) return (p.up = (p.up || 0) + 1) % 5 ? on('cable:price', { step: 5 }) : on('cable:offer');
    if (now.stage === 'buy' && day.onDuty) return now.wish > now.need ? on('cable:buy') : on('cable:wish', { step: 1 });
  }
  return null;
}

/** What the phone knows, as plain data. */
const look = (p) => p.page.evaluate(() => {
  const { S } = GL.player;
  return S.pub && S.me ? JSON.parse(JSON.stringify({ pub: { ...S.pub, ticker: undefined }, me: { ...S.me, scores: undefined }, ui: { ...S.ui, now: GL.now(), carMenu: !!document.querySelector('[data-act="house:evMove"][data-from="3"]'), dark: !!document.querySelector('.cd-dark') } })) : null;
});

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
  await tryAlone(browser, url);
  const host = await openHost(browser, url);
  const code = await getRoomCode(host);
  const phones = [];
  for (const who of PEOPLE) phones.push({ ...who, page: await joinPhone(browser, url, code, who), idle: 0 });
  for (const p of phones) await watchTaps(p.page);
  const state = () => host.evaluate(() => { const { phase, level, step, dayNo, day, cards } = GL.hostApp.H.pub; return { phase, level, step, dayNo, stage: day && [day.slot, day.stage, day.round, day.open].join(), hunt: cards && cards.hunt && cards.hunt.stage, page: phase === 'RESULTS' ? GL.host.reveal.state.page : null }; });
  const picture = async (name) => {
    if (!pictures) return;
    await Promise.all([host.screenshot({ path: path.join(out, `${name}-screen.jpg`), quality: 80, type: 'jpeg' }), ...[0, 3, 5].map((i) => phones[i].page.screenshot({ path: path.join(out, `${name}-${phones[i].role.toLowerCase()}.jpg`), quality: 80, type: 'jpeg' }))]);
  };

  // every phone has its own finger
  const finger = async (p) => {
    while (!stop) {
      const s = await look(p).catch(() => null);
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
        const still = await look(p).catch(() => null);
        if (!stop && still && choose(p, still) === target) issues.push(`${p.name} (${s.pub.level} ${s.pub.phase}): cannot tap ${target}: ${e.message.split('\n').slice(0, 1).join()} ${(/<[^>]+>.*intercepts pointer events/.exec(e.message) || [''])[0].slice(0, 160)}`);
      }
      await sleep(260);
      const jump = await moved(p);
      if (jump) issues.push(`${p.name} (${s.pub.level} ${s.pub.phase}): ${jump}`);
    }
  };
  const fingers = phones.map(finger);

  await picture('lobby');
  const press = async (selector = '.hb-go') => { // the big button of the host
    if (await host.$('.hl-dark')) await host.click('.hl-dark'); // "lights out" fills the screen for a few seconds, a click closes it
    await host.click(selector, { timeout: 4000 });
  };
  if (only && only !== ORDER[0]) {
    await press();
    await press('summary:has-text("More controls")');
    await press(`[data-act="level"][data-level="${only}"]`);
    await host.click('#gl-modal-ok', { timeout: 3000 });
  }
  const over = (s) => s.phase === 'FINAL' || (only && s.level === only && s.phase === 'RESULTS');
  let last = '';
  let since = Date.now();
  while (Date.now() - started < 5 * 60000) {
    const s = await state();
    if (over(s)) break;
    const key = JSON.stringify(s);
    if (key !== last) {
      last = key;
      since = Date.now();
      phones.forEach((p) => (p.idle = 0));
    }
    // wait until nobody has anything left to do, then make a picture and press the button
    if (phones.every((p) => p.idle > 3) || Date.now() - since > 25000) {
      const name = `${s.level || 'lobby'}-${s.phase.toLowerCase()}${s.phase === 'PLAN' || s.phase === 'CLEARING' ? s.dayNo + 1 : ''}${s.stage && ['LIVE', 'TRADE', 'CABLE'].includes(s.phase) ? `-${s.stage.replace(/[^\w]+/g, '')}` : ''}${s.hunt ? `-${s.hunt}` : ''}${s.page === null ? '' : `-page${s.page + 1}`}`;
      if (Date.now() - since > 25000) issues.push(`${name}: still busy after 25 seconds`);
      if (JSON.stringify(await state()) !== key) continue;
      await picture(name);
      if (JSON.stringify(await state()) === key) await press();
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
  for (const [name, page] of [['the big screen', host], ...phones.map((p) => [p.name, p.page])]) for (const e of page.wrong) issues.push(`${name}: ${e}`);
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
console.log(issues.length ? `\n${issues.length} problems` : `\n${only ? `"${only}"` : 'The whole game'} works in real browsers (${time()})`);
process.exit(issues.length ? 1 : 0);
