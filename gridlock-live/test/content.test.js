// The texts on the screens against the rules: every amount is right, every screen has its words, and every file that a browser asks for exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, assert } from './kit.js';
import { Phone, BigScreen } from './screens.js';
import { BUNDLES, ENGINE } from '../server/bundles.js';
import { COST, GAS_FUEL, STANDBY, FUSE_MAX, FLAG_FEE, QUIET_MS, BATTERY_VALUE, EMERGENCY_PRICE, LIGHTS_OUT, BANK, CARDS, L2, L3, L4, GRADES } from '../server/rules.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { GL } = new Phone();
const host = (await BigScreen.open()).GL;
const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];

console.log('texts: the amounts');
const L = (level, role) => {
  const x = GL.LEVELS[level][role];
  return [x.goal, ...x.steps, x.points].join(' ');
};
const S = (level) => JSON.stringify(GL.SCRIPT[level]);
const says = (text, ...parts) => parts.forEach((p) => assert.ok(text.includes(p), `"${p}" is not in: ${text}`));

await check('Level 1', () => {
  says(L(1, 'HOUSEHOLD'), `more than ${FUSE_MAX} bricks`, `€${FLAG_FEE} per brick`);
  says(L(1, 'PRODUCER'), `earns you €${COST.gas - GAS_FUEL} or more`, `nobody needs costs you €${STANDBY}`, `comes from abroad for €${COST.import}`);
  says(L(1, 'GUARDIAN'), `€${FLAG_FEE} extra`);
  assert.deepEqual({ ...GL.COST }, { solar: COST.solar, wind: COST.wind, gas: COST.gas, import: COST.import });
  says(S(1), `last ${QUIET_MS / 1000} seconds`, `one more brick costs everybody €${COST.gas}`);
});
await check('Level 2', () => {
  says(L(2, 'PRODUCER'), `€${L2.gas} per brick`, `€${L2.prices.short[0]}, or €${L2.prices.short.at(-1)}`);
  says(L(2, 'GUARDIAN'), `€${EMERGENCY_PRICE} per brick`, `everybody loses €${LIGHTS_OUT}`, 'minus 2 for every euro per brick', 'minus 30 when the lights go out');
  says(L(2, 'HOUSEHOLD'), `€${L2.bet}`);
  says(S(2), `€${L2.gas} per brick`);
  says(GL.SCRIPT[2].LIVE.many.say.join(' '), `€${L2.off} per brick`, `brings €${L2.bet}`);
});
await check('Level 3', () => {
  says(L(3, 'HOUSEHOLD'), `worth €${BATTERY_VALUE} per brick`);
  says(L(3, 'PRODUCER'), `in time for €${GAS_FUEL}`, `€${L3.fee} per brick`, `a brick for €${L3.shop}`);
  says(L(3, 'GUARDIAN'), '0, 1, 2 and 3 bricks', `costs €${L3.emergency}`);
});
await check('Level 4', () => {
  for (const role of ROLES) says(L(4, role), `€${L4.contract} per pair`);
  says(L(4, 'GUARDIAN'), 'minus 50 when the cable switches off', '10 for every pair');
});
await check('how you get points: every sentence has the numbers of the rules', () => {
  const [a1, a2, a3] = [GRADES[1].home.at, GRADES[1].guardian.at, GRADES[3].home.at];
  says(L(1, 'HOUSEHOLD'), `${a1[0]}% = 40 points, ${a1[1]}% = 60, ${a1[2]}% = 80`);
  says(L(1, 'GUARDIAN'), `${a2[0]}% of the time = 40 points, ${a2[1]}% = 60, ${a2[2]}% = 80`);
  says(L(2, 'PRODUCER'), `100, minus ${GRADES[2].producer.perEuro} for every euro`);
  says(L(2, 'GUARDIAN'), `minus ${GRADES[2].guardian.perEuro} for every euro`, `minus ${GRADES[2].guardian.slow} when you were too slow`, `minus ${GRADES[2].guardian.blackout} when the lights go out`);
  says(L(3, 'HOUSEHOLD'), `€${a3[0]} = 40 points, €${a3[1]} = 60, €${a3[2]} = 80`);
  says(L(3, 'PRODUCER'), 'doing it alone = 40', `${GRADES[3].producer.at[1]}% cheaper = 60, ${GRADES[3].producer.at[2]}% cheaper = 80`);
  const g3 = GRADES[3].guardian.at;
  says(L(3, 'GUARDIAN'), `€${g3[0]} = 40 points, €${g3[1]} = 60, €${g3[2]} = 80`);
  for (const role of ['HOUSEHOLD', 'PRODUCER']) says(L(4, role), 'chosen without a loss = 40', `€${GRADES[4].player.at[1]} profit = 60, €${GRADES[4].player.at[2]} profit = 80`);
  says(L(4, 'GUARDIAN'), `minus ${GRADES[4].guardian.trip} when the cable switches off`, `${GRADES[4].guardian.spare} for every pair you did not need`, `above €${GRADES[4].guardian.fair} for an average pair`);
});
await check('the bank, the cards and the hunt', () => {
  assert.deepEqual({ ...GL.MONEY }, { start: BANK.start, perPoint: BANK.perPoint });
  says(JSON.stringify(GL.SCRIPT.HUNT), `a fine of €${CARDS.fine}`);
  says(JSON.stringify(GL.SCRIPT.COLLAPSE), `everybody lost €${LIGHTS_OUT}`);
  says(GL.SCRIPT.FINAL.tip, `€${BANK.start.toLocaleString('en-US')} again`.replace(' again', ''));
});
await check('no other amounts are hidden in the texts', () => {
  const rules = new Set([0, BANK.start, FLAG_FEE, STANDBY, GAS_FUEL, BATTERY_VALUE, EMERGENCY_PRICE, LIGHTS_OUT, CARDS.fine, L2.gas, L2.off, L2.bet, GRADES[4].guardian.fair, ...GRADES[3].home.at, ...GRADES[3].guardian.at, ...GRADES[4].player.at, L3.shop, L3.fee, L4.contract, ...Object.values(COST), ...L2.prices.short, ...L2.prices.long]);
  const real = new Set([150000, 200000, 175000]); // the true stories in the debrief
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(dir, f.name)) : path.join(dir, f.name)));
  for (const file of walk(path.join(ROOT, 'public/js')).filter((f) => f.endsWith('.js'))) {
    const code = fs.readFileSync(file, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    for (const [, n] of code.matchAll(/€(\d[\d,]*)/g)) {
      const x = Number(n.replace(/,/g, ''));
      assert.ok(rules.has(x) || (real.has(x) && file.endsWith('reveal.js')), `${path.basename(file)} says €${n}, and no rule has that amount`);
    }
  }
});
await check('the amounts of the debrief are the ones of the rules', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/host/reveal.js'), 'utf8');
  says(src, `const own = ${L2.gas};`, `['Own gas, in time', ${GAS_FUEL}, '€${GAS_FUEL}', '']`, `['The robot shop', ${L3.shop}, '€${L3.shop}', '']`, `for €${EMERGENCY_PRICE}\${GL.each(x.needed)}`);
});

console.log('texts: nothing is missing');
await check('every phase has a name, on the phone and for the game master', () => {
  for (const g of [GL, host]) for (const p of ['LOBBY', 'BRIEF', 'PLAN', 'CLEARING', 'LIVE', 'TRADE', 'CABLE', 'HUNT', 'RESULTS', 'FINAL']) assert.ok(g.PHASE[p], p);
  const full = (x, where) => {
    assert.ok(x, where);
    for (const k of ['title', 'ask', 'tip']) assert.ok(x[k], `${where}: no ${k}`);
    assert.ok(x.say.length, `${where}: nothing to say`);
  };
  const s = GL.SCRIPT;
  for (const k of ['LOBBY', 'FINAL', 'COLLAPSE']) full(s[k], k);
  for (const k of ['point', 'verdict']) full(s.HUNT[k], `HUNT ${k}`);
  for (const k of ['bill', 'day2', 'brief', 'first', 'hunt']) assert.ok(s.CARDS[k].length > 20, `CARDS ${k}`);
  assert.deepEqual(Object.keys(s.FINAL.best), Object.keys(GL.CARDS), 'a question for every card that can be the best');
  const talk = host.host.reveal.TALK;
  assert.equal(new Set([1, 2, 3, 4].flatMap((level) => talk.ask[level])).size, 16, 'every page of the debrief has its own question');
  for (const level of [1, 2, 3, 4]) for (const k of ['BRIEF', 'RESULTS']) full(s[level][k], `${level} ${k}`);
  for (const day of [0, 1]) for (const k of ['PLAN', 'CLEARING']) full(s[1][k][day], `1 ${k} ${day}`);
  for (const k of ['own', 'many', 'help', 'bill', 'calm']) full(s[2].LIVE[k], `2 ${k}`);
  full(s[3].TRADE, '3 TRADE');
  for (const k of ['offer', 'buy', 'lower', 'test']) full(s[4].CABLE[k], `4 ${k}`);
});
await check('every role knows its goal, its steps, its points and its rivals in every level', () => {
  for (const level of [1, 2, 3, 4]) {
    for (const k of ['name', 'intro', 'toy', 'toyText']) assert.ok(GL.LEVELS[level][k], `${level} ${k}`);
    assert.ok(GL.WHO[level].length >= 3);
    for (const role of ROLES) {
      const x = GL.LEVELS[level][role];
      assert.ok(x.goal && x.points && x.steps.length === 3, `${level} ${role}`);
      assert.ok(GL.RIVALS[level][role], `rivals ${level} ${role}`);
      assert.ok(GRADES[level], `no stars for level ${level}`);
      assert.ok(role === 'GUARDIAN' ? GL.TRICKS.GUARDIAN.text : GL.TRICKS[level][role].text, `trick ${level} ${role}`);
    }
  }
});
await check('it is called HEMS everywhere, never "autopilot"', () => {
  assert.match(L(1, 'HOUSEHOLD'), /HEMS can help you: your Home Energy Management System/);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(dir, f.name)) : path.join(dir, f.name)));
  for (const dir of ['public', 'server']) for (const f of walk(path.join(ROOT, dir)).filter((x) => /\.(js|css|html)$/.test(x))) assert.ok(!/auto-?pilot/i.test(fs.readFileSync(f, 'utf8')), f);
});

console.log('files');
await check('every file of a bundle exists, once, and every script of the game is in a bundle', () => {
  const used = new Set(Object.values(BUNDLES).flat());
  for (const [name, files] of Object.entries(BUNDLES)) {
    assert.equal(new Set(files).size, files.length, name);
    for (const f of files) assert.ok(fs.existsSync(path.join(ROOT, 'public', f)), f);
  }
  const all = (dir, end) => fs.readdirSync(path.join(ROOT, 'public', dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? all(`${dir}/${f.name}`, end) : f.name.endsWith(end) ? [`${dir}/${f.name}`] : []));
  assert.deepEqual([...all('js', '.js'), ...all('css', '.css')].filter((f) => !used.has(f)), []);
});
await check('"Show a phone" gets every module that the engine needs, and nothing else of the server', () => {
  const need = new Set();
  const visit = (f) => {
    if (need.has(f)) return;
    need.add(f);
    for (const [, m] of fs.readFileSync(path.join(ROOT, 'server', f), 'utf8').matchAll(/from '\.\/([\w.]+)'/g)) visit(m);
  };
  visit('engine.js');
  assert.deepEqual([...need].sort(), [...ENGINE].sort());
  for (const f of need) assert.ok(!/from 'node:|process\.|require\(/.test(fs.readFileSync(path.join(ROOT, 'server', f), 'utf8')), `${f} has to run in a browser too`);
});
await check('an endless animation only moves, turns, grows or fades. Anything else keeps a slow phone busy: it goes through the whole page 60 times per second', () => {
  const css = [...new Set(Object.values(BUNDLES).flat())].filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8')).join('\n').replace(/\/\*[^]*?\*\//g, '');
  const changes = new Map([...css.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map(([, name, steps]) => [name, [...steps.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1])]));
  const cheap = ['transform', 'translate', 'rotate', 'scale', 'opacity'];
  let seen = 0;
  for (const [, where, value] of css.matchAll(/([^{};]*)\{[^{}]*?animation:([^;}]*)/g)) {
    const list = value.replace(/\([^()]*\)/g, '').replace(/\([^()]*\)/g, '').split(',').filter((x) => /infinite/.test(x) && !/paused/.test(x)); // paused: js/fx.js winds it on
    for (const x of list) {
      const name = x.trim().split(/\s+/).find((w) => changes.has(w));
      assert.ok(name, `unknown animation: ${x}`);
      seen++;
      assert.deepEqual(changes.get(name).filter((p) => !cheap.includes(p)), [], `${where.trim()}: ${name}`);
    }
  }
  assert.ok(seen > 30, `${seen} endless animations`);
});
await check('every picture that the client asks for exists', () => {
  const src = Object.values(BUNDLES).flat().map((f) => [f, fs.readFileSync(path.join(ROOT, 'public', f), 'utf8')]);
  for (const [f, text] of src) for (const [, url] of text.matchAll(/(\/assets\/[\w./-]+\.(?:svg|png|jpe?g|webp|woff2?|mp3))/g)) assert.ok(fs.existsSync(path.join(ROOT, 'public', url)), `${f}: ${url}`);
});
