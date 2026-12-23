#!/usr/bin/env node
// Makes the pictures of the tutorials (docs/tutorials): real situations of the game, with numbers next to the things that the text explains.
// And the pictures of the two README files (docs/screenshots), without numbers.
//
//   npm run guide                         all pictures
//   npm run guide -- --only level-2       only the pictures with this in their name
//   npm run guide -- --only screenshots   only the pictures of the README files
//   npm run guide -- --list               the names of all pictures, and makes nothing
//
// Run it again after a change of a screen. A mark that is no longer on the screen is an error, so a picture can never point at nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../net.js';
import { launchBrowser } from './lib.mjs';
import { phones, bigScreen } from './states.mjs';
import { openPhone, openScreen } from './draw.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DOCS = path.resolve(HERE, '../../../docs');
const args = process.argv.slice(2);
const list = args.includes('--list');
const at = args.indexOf('--only');
const only = new RegExp((at >= 0 && args[at + 1]) || '.');
if (args.some((a, i) => a !== '--list' && a !== '--only' && (at < 0 || i !== at + 1)) || (at >= 0 && !args[at + 1])) {
  console.log('npm run guide -- [--only NAME] [--list]     NAME = a part of the name of the picture, for example level-2 or screenshots');
  process.exit(args.includes('--help') ? 0 : 1);
}

// to     the file: level-1/home-plan becomes docs/tutorials/level-1/img/home-plan.webp, and screenshots/x becomes docs/screenshots/x.webp
// of     a situation of states.mjs
// marks  what gets a number, in the order of the text. On a phone picture the number stands in the margin next to it. { on } = the number stands on it.
// until  the phone picture ends below this
// hide   what is left out
// dark   with the "Lights out" that covers the screen for a few seconds, just after this other situation
const COACH = '.cm-coach';
const LAST_CARD = '.lvl > .lv-card';
const PHONE = [
  { to: 'level-1/home-plan', of: 'market-day1-busy-home', until: '.house-bat-card', hide: [COACH], marks: ['.house-bill', '.house-tabs', '.house-sum', '.house-stage', '.house-dock', '.house-bat-card'] },
  { to: 'level-1/home-hems', of: 'market-day2-hems-home', until: '.house-tabs', hide: [COACH], marks: [{ on: '.house-hems .gl-rocker' }, '.hh-chips', '.hh-status', '.house-herd', '.house-tabs', '.cd-bar'] },
  { to: 'level-1/home-bill', of: 'market-day1-bill-home', until: '.hc-bat', marks: ['.hc-hero', '.hc-rows', '.hc-total'] },
  { to: 'level-1/producer-plan', of: 'market-day1-busy-producer', until: '.yd-plaque.wide', hide: [COACH], marks: ['.yd-top', '.yd-tabs', '.yd-need', '.yd-stepper', '[data-act="yard:autofit"]', '.yd-plaque.wide'] },
  { to: 'level-1/guardian-plan', of: 'market-day1-busy-guardian', until: '.ds-coach', hide: [COACH], marks: ['.ds-status', '.ds-town', '.ds-coach'] },

  { to: 'level-2/producer-choose', of: 'balance-2morning-own-producer', until: LAST_CARD, marks: ['.pt-days', '.lv-clock', '.lv-country', '.lv-promise', '.lv-opts', '.pt-ladder'] },
  { to: 'level-2/producer-bill', of: 'balance-5well-bill-producer', until: LAST_CARD, marks: ['.lv-rows', '.lv-what', '.lv-verdict'] },
  { to: 'level-2/home-bet', of: 'balance-2morning-own-home', until: LAST_CARD, marks: ['.lv-country', '.lv-opts', '.lv-tag', '.pt-ladder'] },
  { to: 'level-2/home-help', of: 'balance-4evening-good-price-home', until: LAST_CARD, marks: ['.lv-country', '.lv-price', '.lv-go', '.lv-tag', '.pt-ladder'] },
  { to: 'level-2/guardian-help', of: 'balance-2morning-help-guardian', until: LAST_CARD, marks: ['.lv-country', '.lv-price', '.lv-go', '.pt-ladder', '.lv-card .lv-mute'] },

  { to: 'level-3/producer-board', of: 'trade-2morning-board-producer', until: LAST_CARD, marks: ['.lv-clock', '.pt-days', '.lv-promise', '.lv-go[data-act="trade:take"]', '.lv-prices', '.lv-go.is-gas', '.lv-board'] },
  { to: 'level-3/home-board', of: 'trade-2morning-board-home', until: LAST_CARD, marks: ['.pt-days', '.lv-bat', '.lv-two', '.lv-board'] },
  { to: 'level-3/guardian-board', of: 'trade-2morning-board-guardian', until: LAST_CARD, marks: ['.lv-envs', '.lv-math', '.lv-go', '.lv-prices', '.lv-board'] },

  { to: 'level-4/helper-offer', of: 'cable-1offer-start-home', until: LAST_CARD, marks: ['.lv-cable', '.lv-job', '.lv-wheel', '.lv-math', '.lv-go'] },
  { to: 'level-4/helper-result', of: 'cable-1test-chosen-home', until: LAST_CARD, marks: ['.lv-cable', '.lv-verdict', '.lv-rows', '.lv-pairs'] },
  { to: 'level-4/guardian-buy', of: 'cable-1buy-guardian', until: LAST_CARD, marks: ['.lv-cable', '.lv-pairs', '.lv-wheel', '.lv-go', '.lv-shout', '.lv-card:last-child .lv-math'] },

  { to: 'cards-choose', of: 'C4-must-choose', hide: [COACH], marks: ['.cd-opt.is-fair', '.cd-opt.is-dirty', '.cd-opt.is-generator', '.cd-danger'] },
  { to: 'cards-dirty', of: 'C4-dirty', hide: [COACH], marks: ['.cd-act .cd-lead', '.cd-use', '.cd-last', '.cd-swap', '.cd-bar'] },
  { to: 'cards-lights-out', of: 'C5-lights-out-home', dark: 'C4-dirty', marks: [] },
  { to: 'cards-hunt-home', of: 'C6-hunt-home', until: LAST_CARD, marks: ['.cd-lead', '.cd-tips', '.cd-whos'] },
  { to: 'cards-hunt-guardian', of: 'C6-pick-guardian', until: '.cd-go-wrap', marks: ['.cd-lead', '.cd-tips', '.cd-whos', '.cd-go-wrap'] },
  { to: 'cards-verdict', of: 'C7-verdict-home', until: LAST_CARD, marks: [] },

  { to: 'screenshots/phone-home', of: 'market-day1-busy-home', hide: [COACH], marks: [] },
  { to: 'screenshots/phone-producer', of: 'market-day1-busy-producer', hide: [COACH], marks: [] },
  { to: 'screenshots/phone-guardian', of: 'balance-2morning-help-guardian', hide: [COACH], marks: [] },
  { to: 'screenshots/phone-secret-card', of: 'C4-must-choose', hide: [COACH], marks: [] },
];
const SCREEN = [
  { to: 'screen-lobby', of: 'lobby', marks: ['.hf-hero-join', '.hf-qrcard', '.hf-roles', '.hf-roster', '.hf-plate', '.hb-gm', '.hb-go', '[data-act="demo:open"]'] },
  { to: 'screen-hunt', of: 'balance-hunt', marks: ['.hl-clues', '.hl-board-s', '.pt-bar', '.hb-go'] },
  { to: 'screen-podium', of: 'final', marks: ['.hf-podium', '.hf-paid', '.hf-awards', '.hf-rest'] },

  { to: 'level-1/screen-briefing', of: 'market-brief', marks: ['.hf-card-art', '.pt-who', '.hf-jobs', '.pt-when', '.hb-gm', '.hb-go'] },
  { to: 'level-1/screen-plan', of: 'market-day1-busy', marks: ['.hb-skystrip', '.hb-towers', '.hb-town', '.hb-why', '.hb-gm', '.hb-ctl', '.hb-cause', '.hb-watch'] },
  { to: 'level-1/screen-bill', of: 'market-day1-bill', marks: ['.hb-towers', '.hb-bars', '.hb-bests', '.hb-why', '.hl-grid', '.hb-go'] },
  { to: 'level-1/screen-results', of: 'market-results', marks: ['.rv-cols', '.hb-go', '.rv-paid', '.hb-roster'] },
  { to: 'level-1/screen-real-life', of: 'market-results-page2', marks: ['.rv-tabs', '.rv-real', '.rv-diff', '.rv-who', '.pt-when'] },

  { to: 'level-2/screen-choose', of: 'balance-4evening-own', marks: ['.pt-steps', '.hl-dial', '.hl-side .hl-list', '.hl-duel', '.pt-days', '.hb-go'] },
  { to: 'level-2/screen-help', of: 'balance-4evening-help', marks: ['.hl-dial', '.hl-side .pt-ladder', '.hl-side .hl-list', '.hl-side .hl-note', '.hb-go'] },
  { to: 'level-2/screen-bill', of: 'balance-4evening-bill', marks: ['.hl-dial', '.hl-duel', '.hl-side .hl-list', '.hl-side .hl-note', '.hb-go'] },
  { to: 'level-2/screen-chicken', of: 'balance-results-page3', marks: [] },

  { to: 'level-3/screen-board', of: 'trade-2morning-board', marks: ['.hl-board > .pt-bar', '.hl-col.is-now .hl-need', '.hl-col.is-now .hl-book.is-sell', '.hl-col.is-now .hl-book.is-buy', '.hl-col.is-now .hl-env', '.hl-deals', '.hb-go'] },
  { to: 'level-3/screen-gate', of: 'trade-2morning-gate', marks: ['.hl-now', '.hl-col.is-shut:nth-of-type(2)', '.hl-col.is-now', '.hl-col:nth-of-type(4)'] },
  { to: 'level-3/screen-numbers', of: 'trade-results-page1', marks: [] },

  { to: 'level-4/screen-offers', of: 'cable-1afternoon-offer', marks: ['.pt-steps', '.pt-cable', '.hl-facts', '.hl-halves', '.hl-rounds', '.hb-go'] },
  { to: 'level-4/screen-buy', of: 'cable-1afternoon-buy', marks: ['.hl-pairs', '.hl-pair.is-factory', '.hl-facts', '.hb-go'] },
  { to: 'level-4/screen-test', of: 'cable-1afternoon-test', marks: ['.pt-cable', '.hl-pairs', '.hl-side .hl-note', '.hl-rounds'] },

  { to: 'screenshots/screen-lobby', of: 'lobby', marks: [] },
  { to: 'screenshots/screen-level-1', of: 'market-day1-busy', marks: [] },
  { to: 'screenshots/screen-level-2', of: 'balance-4evening-help', marks: [] },
  { to: 'screenshots/screen-level-3', of: 'trade-2morning-board', marks: [] },
  { to: 'screenshots/screen-level-4', of: 'cable-1afternoon-buy', marks: [] },
  { to: 'screenshots/screen-real-life', of: 'market-results-page2', marks: [] },
  { to: 'screenshots/screen-podium', of: 'final', marks: [] },
];

// ───────────── the pages ─────────────
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const marksOf = (list) => list.map((m) => (typeof m === 'string' ? { at: m } : { at: m.on, on: true }));

/** Where are the marks? Runs inside the page. */
function find(list) {
  return list.map(({ at, on }) => {
    const el = [...document.querySelectorAll(at)].find((e) => e.getClientRects().length);
    if (!el) return { at, missing: true };
    const r = el.getBoundingClientRect();
    return { at, on, x: r.x, y: r.y, w: r.width, h: r.height };
  });
}

async function shootPhone(page, job, state) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.draw(state);
  // no money that flies through the picture, and nothing that moves
  await page.evaluate((list) => {
    const style = document.getElementById('guide-hide') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'guide-hide' }));
    style.textContent = `${list.join(',')}{display:none!important}`;
  }, ['.gl-fx-layer', '.house-finger', ...(job.dark ? [] : ['.cd-dark']), ...(job.hide || [])]);
  if (job.dark) await page.waitForSelector('.cd-dark', { timeout: 9000 }).then(() => wait(700)); // in The Sunny Bargain it waits until the bricks have fallen on the big screen
  const end = !job.until ? 844 : await page.evaluate((sel) => {
    const last = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).pop();
    const bar = document.querySelector('.cd-dock .cd-bar'); // the bar of the secret card is always at the bottom of the phone
    return last ? Math.ceil(last.getBoundingClientRect().bottom + scrollY) + (bar ? 84 : 8) : 0;
  }, job.until);
  if (!end) throw new Error(`${job.to}: ${job.until} is not on the screen`);
  await page.setViewportSize({ width: 390, height: end });
  await wait(120);
  return { width: 390, height: end, marks: await page.evaluate(find, marksOf(job.marks)), png: await page.screenshot({ animations: 'disabled' }) };
}

async function shootScreen(page, job, state) {
  await page.draw(state);
  await wait(60);
  const shot = { width: 1920, height: 1080, marks: await page.evaluate(find, marksOf(job.marks)), png: await page.screenshot({ animations: 'disabled' }) };
  await page.after(state);
  return shot;
}

/** The picture with the numbers. A phone gets a margin with brackets, the big screen gets the numbers on top of it. */
function compose({ width, height, marks, png }, phone) {
  const margin = phone && marks.some((m) => !m.on) ? 46 : 0;
  const size = phone ? 30 : 46;
  let last = -99;
  const items = marks.map((m, i) => {
    const n = `<b class="n" style="left:%x;top:%y">${i + 1}</b>`;
    if (m.on || !phone) {
      const x = Math.max(4, Math.min(width - size - 4, m.x - size * (phone ? 0.45 : 0.62)));
      const y = Math.max(4, Math.min(height - size - 4, m.y - size * (phone ? 0.45 : 0.62)));
      return `${phone ? '' : `<i class="box" style="left:${m.x - 5}px;top:${m.y - 5}px;width:${m.w + 10}px;height:${m.h + 10}px"></i>`}${n.replace('%x', `${margin + x}px`).replace('%y', `${y}px`)}`;
    }
    const y = Math.max(last + size + 4, Math.min(height - size - 2, m.y + m.h / 2 - size / 2));
    last = y;
    return `<i class="bracket" style="left:${margin - 7}px;top:${m.y + 2}px;height:${m.h - 4}px"></i>${n.replace('%x', '5px').replace('%y', `${y}px`)}`;
  });
  return `<!doctype html><style>
    *{box-sizing:border-box}body{margin:0;background:#fff;position:relative;width:${width + margin}px;height:${height}px;overflow:hidden}
    img{position:absolute;left:${margin}px;top:0;width:${width}px;height:${height}px;${phone ? 'border-radius:22px;box-shadow:inset 0 0 0 1px #c9cfdb' : ''}}
    .n{position:absolute;width:${size}px;height:${size}px;border-radius:50%;background:#d32f45;color:#fff;font:800 ${size * 0.58}px/${size - 4}px Arial,sans-serif;text-align:center;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.55)}
    .bracket{position:absolute;width:6px;border:3px solid #d32f45;border-right:0;border-radius:4px 0 0 4px}
    .box{position:absolute;border:4px solid #d32f45;border-radius:12px;box-shadow:0 0 0 1px rgba(255,255,255,.6)}
  </style><img src="data:image/png;base64,${png.toString('base64')}">${items.join('')}`;
}

/** WebP is about a third of the size of a PNG. */
const toWebp = async (page, png, quality) => Buffer.from(await page.evaluate(async ({ data, q }) => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext('2d').drawImage(image, 0, 0);
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}, { data: png.toString('base64'), q: quality }), 'base64');

// ───────────── go ─────────────
if (list) {
  for (const j of [...PHONE, ...SCREEN]) if (only.test(j.to)) console.log(`${j.to.padEnd(32)} ${j.of}`);
  process.exit(0);
}
const server = await startServer({ PUBLIC_URL: 'http://192.168.1.20:3000' }); // the address on the big screen looks like the one in a classroom
const browser = await launchBrowser();
const problems = [];
let made = 0;

async function run(list, states, phone) {
  const jobs = list.filter((j) => only.test(j.to));
  if (!jobs.length) return;
  const all = new Map(states().map((s) => [s.name, s]));
  const scale = phone ? 2 : 1;
  const page = await (phone ? openPhone : openScreen)(browser, server.port, { scale });
  const desk = await (await browser.newContext({ deviceScaleFactor: scale })).newPage();
  for (const job of jobs) {
    const state = all.get(job.of);
    if (!state) {
      problems.push(`${job.to}: there is no situation ${job.of}`);
      continue;
    }
    if (job.dark) await page.draw(all.get(job.dark));
    const shot = await (phone ? shootPhone : shootScreen)(page, job, state);
    for (const m of shot.marks.filter((x) => x.missing)) problems.push(`${job.to}: ${m.at} is not on the screen`);
    if (shot.marks.some((m) => m.missing)) continue;
    await desk.setContent(compose(shot, phone));
    await desk.waitForFunction(() => document.images[0].complete);
    const png = await desk.locator('body').screenshot();
    const file = path.join(DOCS, job.to.startsWith('screenshots/') ? '' : 'tutorials', path.dirname(job.to), job.to.startsWith('screenshots/') ? '' : 'img', `${path.basename(job.to)}.webp`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, await toWebp(desk, png, 0.86));
    made++;
  }
  problems.push(...page.errors);
  await page.context().close();
}

try {
  await run(PHONE, phones, true);
  await run(SCREEN, () => bigScreen(), false);
} finally {
  await browser.close();
  server.stop();
}
for (const p of problems) console.log(`  ✗ ${p}`);
console.log(`${made} pictures in ${path.relative(process.cwd(), DOCS)}`);
process.exit(problems.length ? 1 : 0);
