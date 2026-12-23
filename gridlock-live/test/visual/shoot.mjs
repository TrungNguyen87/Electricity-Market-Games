#!/usr/bin/env node
// Pictures of every screen of the game, with an automatic look at what is wrong with them. See README.md in this folder.
//
//   npm run shoot                                   all phone screens and the big screen, into test/visual/out/
//   npm run shoot -- phones --only "trade.*home"       only these phone screens
//   npm run shoot -- phones --size 320x640,390x844  small and normal phones
//   npm run shoot -- screen --class 18+9+3          the big screen with 18 homes, 9 producers and 3 guardians
//   npm run shoot -- screen --class all             the big screen for every class from 4 to 30 people: after every change of a layout
//   npm run shoot -- control --control 390x844,1280x800     the screen of the game master, on a phone and on a laptop
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../net.js';
import { longNames, peopleOf } from '../kit.js';
import { launchBrowser } from './lib.mjs';
import { phones, bigScreen } from './states.mjs';
import { openPhone, openScreen, openControl, lookAtPhone, lookAtScreen } from './draw.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HELP = `
npm run shoot -- [phones] [screen] [control] [options]

  phones | screen | control   only the phones, the big screen, or the screen of the game master (default: all three)
  --only REGEX          only the pictures with this in their name, for example "balance.*guardian"
  --size WxH[,WxH]      size of the phone (default 390x844)
  --screen WxH[,WxH]    size of the big screen (default 1920x1080)
  --control WxH[,WxH]   size of the screen of the game master (default 390x844)
  --class H+P+G         class on the big screen: homes, producers, guardians (default 11+5+2). More than one: 2+1+1,18+9+3. Or all: 4 to 30 people
  --seed N              another game on the big screen (default 5)
  --names long          every name has 16 letters, the most that the game allows
  --theme light|dark    colours of the phone (default light)
  --address URL         the address on the big screen (default http://192.168.1.20:3000)
  --scale 1|2           sharpness: 2 for pictures that people will see (default 1)
  --out DIR             folder (default test/visual/out)
  --list                only the names
`;
const args = process.argv.slice(2);
const option = (name, standard) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : standard);
if (args.includes('--help')) {
  console.log(HELP);
  process.exit(0);
}
const all = !['phones', 'screen', 'control'].some((x) => args.includes(x));
const only = new RegExp(option('only', '.'));
const out = path.resolve(option('out', path.join(HERE, 'out')));
const scale = Number(option('scale', 1));
if (option('names') === 'long') longNames();
const EVERY = [...Array.from({ length: 27 }, (_, i) => peopleOf(i + 4).join('+')), '26+2+2']; // every size, and a class where nearly everybody wants a home
const classes = option('class', '11+5+2') === 'all' ? EVERY : option('class', '11+5+2').split(',');
const sizes = (name, standard) => option(name, standard).split(',').map((s) => s.split('x').map(Number));

const jobs = [];
if (all || args.includes('phones')) for (const [w, h] of sizes('size', '390x844')) jobs.push(...phones().map((s) => ({ ...s, kind: 'phone', w, h })));
/** One game for every class. With more than one class every class has its own folder. */
const game = () => classes.flatMap((c) => {
  const [homes, producers, guardians] = c.split('+').map(Number);
  return bigScreen({ homes, producers, guardians, seed: Number(option('seed', 5)) }).map((s) => ({ ...s, group: classes.length > 1 ? c : '' }));
});
if (all || args.includes('screen')) for (const [w, h] of sizes('screen', '1920x1080')) jobs.push(...game().map((s) => ({ ...s, kind: 'screen', w, h })));
if (all || args.includes('control')) {
  // every moment twice: what is on the screen at once, and the whole page with everything open
  const moments = game().filter((s) => !(s.ui && s.ui.act) && !s.more && !/no-buttons/.test(s.name));
  for (const [w, h] of sizes('control', '390x844')) jobs.push(...moments.flatMap((s) => [{ ...s, kind: 'control', w, h }, { ...s, name: `${s.name}-open`, open: true, kind: 'control', w, h }]));
}
const list = jobs.filter((s) => only.test(s.name));
if (args.includes('--list') || !list.length) {
  console.log(list.map((s) => s.name).join('\n') || 'no picture has that name');
  process.exit(list.length ? 0 : 1);
}

const server = await startServer({ PUBLIC_URL: option('address', 'http://192.168.1.20:3000') }); // the address on the big screen looks like the one in a classroom
const browser = await launchBrowser();
const problems = [];
let done = 0;
try {
  // several pages at the same time; every page draws one kind and size
  const groups = Object.values(list.reduce((m, s) => ((m[`${s.kind} ${s.w}x${s.h} ${s.group || ''}`] ||= []).push(s), m), {}));
  const parts = groups.flatMap((g) => {
    const n = Math.max(1, Math.min(3, Math.ceil(g.length / 25)));
    return Array.from({ length: n }, (_, i) => g.slice(Math.floor((i * g.length) / n), Math.floor(((i + 1) * g.length) / n)));
  });
  const work = parts.slice();
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let part = work.shift(); part; part = work.shift()) {
      const { kind, w, h, group = '' } = part[0];
      const dir = path.join(out, `${kind}-${w}x${h}`, group);
      fs.mkdirSync(dir, { recursive: true });
      const open = { phone: openPhone, screen: openScreen, control: openControl }[kind];
      const page = await open(browser, server.port, { width: w, height: h, scale, theme: option('theme', 'light') });
      for (const s of part) {
        await page.draw(s);
        const wrong = await page.evaluate(kind === 'screen' ? lookAtScreen : lookAtPhone);
        wrong.push(...(await page.crowded()), ...page.errors.splice(0));
        await page.screenshot({ path: path.join(dir, `${s.name}.png`), fullPage: kind === 'phone' || !!s.open });
        await page.after(s);
        if (wrong.length) problems.push(`${kind} ${w}x${h} ${group && `${group} `}${s.name}\n      ${wrong.slice(0, 8).join('\n      ')}`);
        done++;
      }
      await page.context().close();
    }
  }));
} finally {
  await browser.close();
  server.stop();
}
for (const p of problems) console.log(`  ✗ ${p}`);
console.log(`\n${done} pictures in ${path.relative(process.cwd(), out) || out}. ${problems.length ? `${problems.length} with something to look at` : 'Nothing cut, too small or outside the screen'}`);
process.exit(problems.length ? 1 : 0);
