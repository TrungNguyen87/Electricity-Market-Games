// The texts on the screens against the rules: every amount is right, every screen has its words, and every file that a browser asks for exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, assert, Table, LEVELS, ORDER } from './kit.js';
import { Phone, BigScreen } from './screens.js';
import { BUNDLES, ENGINE } from '../server/bundles.js';
import { COST, GAS_FUEL, STANDBY, FUSE_MAX, FLAG_FEE, QUIET_MS, BATTERY_VALUE, EMERGENCY_PRICE, LIGHTS_OUT, BANK, CARDS, BALANCE, TRADE, AUCTION, RACE, GRADES } from '../server/rules.js';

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

await check('The Sunny Bargain', () => {
  says(L('market', 'HOUSEHOLD'), `more than ${FUSE_MAX} bricks`, `€${FLAG_FEE} per brick`);
  says(L('market', 'PRODUCER'), `earns you €${COST.gas - GAS_FUEL} or more`, `nobody needs costs you €${STANDBY}`, `comes from abroad for €${COST.import}`);
  says(L('market', 'GUARDIAN'), `€${FLAG_FEE} extra`);
  assert.deepEqual({ ...GL.COST }, { solar: COST.solar, wind: COST.wind, gas: COST.gas, import: COST.import });
  says(S('market'), `last ${QUIET_MS / 1000} seconds`, `one more brick costs everybody €${COST.gas}`);
});
await check('The Broken Promise', () => {
  says(L('balance', 'PRODUCER'), `€${BALANCE.gas} per brick`, `€${BALANCE.prices.short[0]}, or €${BALANCE.prices.short.at(-1)}`);
  says(L('balance', 'GUARDIAN'), `€${EMERGENCY_PRICE} per brick`, `everybody loses €${LIGHTS_OUT}`, `minus ${GRADES.balance.guardian.perEuro} for every euro per brick`, 'minus 30 when the lights go out');
  says(L('balance', 'HOUSEHOLD'), `€${BALANCE.bet}`);
  says(S('balance'), `€${BALANCE.gas} per brick`);
  says(GL.SCRIPT.balance.LIVE.many.say.join(' '), `€${BALANCE.off} per brick`);
  for (const words of ['short', 'long']) says(GL.SCRIPT.balance.LIVE.later[words], `brings €${BALANCE.bet}`);
});
await check('Rush Hour: the card says when the game waits', () => {
  says(GL.SCRIPT.race.RACE.forecast[2][0].tip, 'the second one follows by itself', 'Then the game waits for you'); // like `forecast` and `next` in server/race.js
});
await check('The Fix-It Shop', () => {
  says(L('trade', 'HOUSEHOLD'), `worth €${BATTERY_VALUE} per brick`);
  says(L('trade', 'PRODUCER'), `in time for €${GAS_FUEL}`, `€${TRADE.fee} per brick`, `a brick for €${TRADE.shop}`);
  says(L('trade', 'GUARDIAN'), '0, 1, 2 and 3 bricks', `costs €${TRADE.emergency}`);
});
await check('The Blind Auction', () => {
  says(L('auction', 'HOUSEHOLD'), `worth €${AUCTION.hungry} more`);
  says(L('auction', 'PRODUCER'), `costs you €${AUCTION.cold} more`);
  says(L('auction', 'GUARDIAN'), `only €${AUCTION.abroad} per brick`, `One brick too many costs €${AUCTION.tooMany}`);
  says(JSON.stringify(GL.SCRIPT.auction.BID.write[2]), `makes 0, 1 or ${AUCTION.windMax} bricks`, `do not have costs you €${AUCTION.missing}`);
  says(JSON.stringify(GL.SCRIPT.auction.BID.wind), `pays €${AUCTION.missing} for every missing brick`, `gets €${AUCTION.spare} for every brick that is left`);
});
await check('Rush Hour', () => {
  const words = ['zero', 'one', 'two', 'three', 'four'];
  for (const role of ['HOUSEHOLD', 'PRODUCER']) says(L('race', role), `${RACE.start} bricks in your battery`);
  says(L('race', 'GUARDIAN'), `the big factory, for €${RACE.factory} per brick`);
  says(GL.fresh({ level: 'race', day: { round: 2 } }), `there are ${words[RACE.rounds[2].calls.length]} races`);
  const evening = GL.SCRIPT.race.RACE.forecast[2];
  says(evening[0].say.join(' '), `After ${words[RACE.news]} races you hear which one`);
  says(evening[RACE.news - 1].say.join(' '), 'After this race everybody hears it');
  says(evening[3].say.join(' '), `is worth only €${RACE.keep}`);
  assert.equal(RACE.rounds[2].calls[2].kind, 'wind');
  says(evening[2].title, 'wind');
});
await check('how you get points: every sentence has the numbers of the rules', () => {
  const [a1, a2, a3] = [GRADES.market.home.at, GRADES.market.guardian.at, GRADES.trade.home.at];
  says(L('market', 'HOUSEHOLD'), `${a1[0]}% = 40 points, ${a1[1]}% = 60, ${a1[2]}% = 80`);
  says(L('market', 'GUARDIAN'), `${a2[0]}% of the time = 40 points, ${a2[1]}% = 60, ${a2[2]}% = 80`);
  says(L('balance', 'PRODUCER'), `100, minus ${GRADES.balance.producer.perEuro} for every euro`);
  says(L('balance', 'GUARDIAN'), `minus ${GRADES.balance.guardian.perEuro} for every euro`, `minus ${GRADES.balance.guardian.slow} when you were too slow`, `minus ${GRADES.balance.guardian.blackout} when the lights go out`);
  says(L('trade', 'HOUSEHOLD'), `€${a3[0]} = 40 points, €${a3[1]} = 60, €${a3[2]} = 80`);
  says(L('trade', 'PRODUCER'), 'doing it alone = 40', `${GRADES.trade.producer.at[1]}% cheaper = 60, ${GRADES.trade.producer.at[2]}% cheaper = 80`);
  const g3 = GRADES.trade.guardian.at;
  says(L('trade', 'GUARDIAN'), `€${g3[0]} = 40 points, €${g3[1]} = 60, €${g3[2]} = 80`);
  for (const [role, k] of [['HOUSEHOLD', 'home'], ['PRODUCER', 'producer']]) says(L('auction', role), `100, minus ${GRADES.auction[k].perEuro} for every euro per evening`);
  says(L('auction', 'GUARDIAN'), `100, minus ${GRADES.auction.guardian.off} for every step`);
  const { average } = GRADES.race.player;
  for (const role of ['HOUSEHOLD', 'PRODUCER']) says(L('race', role), `As much as the average player = ${average}, half as much = ${average / 2}`);
  says(L('race', 'GUARDIAN'), `every time the lights go out costs ${GRADES.race.guardian.dark}`);
});
await check('the bank, the cards and the hunt', () => {
  assert.deepEqual({ ...GL.MONEY }, BANK);
  says(JSON.stringify(GL.SCRIPT.HUNT), `a fine of €${CARDS.fine}`);
  says(JSON.stringify(GL.SCRIPT.COLLAPSE), `everybody lost €${LIGHTS_OUT}`);
});
await check('no other amounts are hidden in the texts', () => {
  const rules = new Set([0, BANK.start, FLAG_FEE, STANDBY, GAS_FUEL, BATTERY_VALUE, EMERGENCY_PRICE, LIGHTS_OUT, CARDS.fine, BALANCE.gas, BALANCE.off, BALANCE.bet, ...GRADES.trade.home.at, ...GRADES.trade.guardian.at, TRADE.shop, TRADE.fee, AUCTION.hungry, AUCTION.cold, AUCTION.abroad, AUCTION.tooMany, AUCTION.missing, AUCTION.spare, RACE.factory, ...Object.values(COST), ...BALANCE.prices.short, ...BALANCE.prices.long]);
  const real = new Set([150000, 200000, 175000, 5]); // the true stories in the debrief (5 = €5 million)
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
  says(src, `const own = ${BALANCE.gas};`, `['Own gas, in time', ${GAS_FUEL}, '€${GAS_FUEL}', '']`, `['The robot shop', ${TRADE.shop}, '€${TRADE.shop}', '']`, `for €${EMERGENCY_PRICE}\${GL.each(x.needed)}`);
});

console.log('texts: nothing is missing');
await check('every phase has a name, on the phone and for the game master', () => {
  for (const g of [GL, host]) for (const p of ['LOBBY', 'BRIEF', 'PLAN', 'CLEARING', 'BID', 'LIVE', 'TRADE', 'RACE', 'HUNT', 'RESULTS', 'FINAL']) assert.ok(g.PHASE[p], p);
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
  assert.equal(new Set(ORDER.flatMap((level) => talk.ask[level])).size, 4 * ORDER.length, 'every page of the debrief has its own question');
  for (const level of ORDER) for (const k of ['BRIEF', 'RESULTS']) full(s[level][k], `${level} ${k}`);
  for (const day of [0, 1]) for (const k of ['PLAN', 'CLEARING']) full(s.market[k][day], `market ${k} ${day}`);
  full(s.market.CLEARING[0].full, 'market: too many bricks in a cheap part of day 1');
  for (const k of ['own', 'many', 'help', 'bill', 'calm']) full(s.balance.LIVE[k], `balance ${k}`);
  full(s.trade.TRADE, 'trade TRADE');
  for (const round of [0, 1, 2]) for (const k of ['write', 'open']) full(s.auction.BID[k][round], `auction ${k} ${round}`);
  full(s.auction.BID.wind, 'auction wind');
  assert.equal(String(s.race.RACE.forecast.map((x) => x.length)), String(RACE.rounds.map((x) => x.calls.length)), 'a text before every race');
  s.race.RACE.forecast.forEach((x, round) => x.forEach((race, i) => full(race, `race forecast ${round} ${i}`)));
  for (const k of ['race', 'result']) full(s.race.RACE[k], `race ${k}`);
  assert.ok(s.LAST.length > 50);
});
await check('the levels on the screens are the levels of the engine, in the same order and with the same names', () => {
  assert.deepEqual([...GL.ORDER], ORDER);
  for (const id of ORDER) assert.equal(GL.LEVELS[id].name, LEVELS[id].name);
  assert.deepEqual(ORDER.map(GL.levelNo), ORDER.map((_, i) => i + 1));
  assert.equal(GL.levelNo(null), 0);
});
await check('every role knows its goal, its steps, its points and its rivals in every level', () => {
  for (const level of ORDER) {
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
await check('every level says what comes before it, also when the host left a level out, and every new round says what is new', () => {
  const base = { promise: { perSlot: 6, price: 40 }, repair: { balance: { bricks: 4, eur: 360 } } };
  for (const level of ORDER.slice(1)) for (const before of ORDER.slice(0, ORDER.indexOf(level))) {
    const text = GL.before({ ...base, level, levels: [before, level] });
    if (level === 'auction' || before) assert.ok(text.length > 40 && !/undefined|NaN/.test(text), `${before} → ${level}: ${text}`);
  }
  assert.match(GL.before({ ...base, level: 'trade', levels: ['balance', 'trade'] }), /cost €90 per brick/);
  assert.equal(GL.before({ ...base, level: 'market', levels: [...ORDER] }), '', 'nothing comes before the first one');
  for (const round of [1, 2]) for (const level of ['auction', 'race']) assert.ok(GL.fresh({ level, day: { round } }).length > 30);
  for (const level of ['auction', 'race']) assert.equal(GL.fresh({ level, day: { round: 0 } }), '', 'the first round has nothing extra');
});
await check('level 3 and then level 4, in a real game: every screen says what a repair at the last minute cost', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 4 }).start('balance').to('RESULTS');
  const { eur, bricks } = t.pub().repair.balance;
  t.g.jumpToLevel('trade', t.now);
  assert.equal(t.pub().phase, 'BRIEF');
  assert.match(GL.before(t.pub()), new RegExp(`cost €${Math.round(eur / bricks)} per brick`));
});
await check('a problem has its place on a real day, and the clock of the game master knows how long a lesson is', () => {
  assert.deepEqual([...GL.WHEN].map((w) => w.level).sort(), [...ORDER].sort());
  const min = (...n) => GL.minutes(n.map((i) => ORDER[i - 1]));
  assert.ok(min(1, 2, 5) <= 45, `${min(1, 2, 5)} minutes for levels 1, 2 and 5`);
  assert.ok(min(1, 2, 4, 5) <= 60, `${min(1, 2, 4, 5)} minutes for levels 1, 2, 4 and 5`);
  assert.ok(GL.minutes(ORDER, 1.5) > GL.minutes(ORDER, 1) && GL.minutes(ORDER, 0.7) < GL.minutes(ORDER, 1));
  for (const levels of [ORDER, ORDER.slice(0, 1), ORDER.slice(0, 3)]) for (const text of [GL.SCRIPT.LOBBY.say[1], GL.SCRIPT.FINAL.say[1]]) assert.ok(!/[{}]|undefined/.test(GL.fill(text, { levels })), text);
});
await check('it is called HEMS everywhere, never "autopilot"', () => {
  assert.match(L('market', 'HOUSEHOLD'), /HEMS can help you: your Home Energy Management System/);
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
await check('the big screen is one picture of 1920 × 1080 that gets smaller: no size in it follows the window. Only the page for an upright tablet may do that', () => {
  let rules = 0;
  for (const f of BUNDLES['/bundle/host.css']) {
    const css = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8').replace(/\/\*[^]*?\*\//g, '');
    const media = (css.match(/@media[^{]*(width|height)[^{]*/g) || []).filter((m) => !/^@media \(max-width: 3\d\dpx\) $/.test(m)); // that is for small phones
    assert.deepEqual(media, [], f);
    for (const [, where, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      rules++;
      if (/is-narrow/.test(where)) continue;
      const follows = body.split(';').map((d) => d.trim()).filter((d) => /\d(vw|vh|vmin|vmax)\b/.test(d) && !/^max-(width|height):/.test(d) && d !== 'height: 100vh');
      assert.deepEqual(follows, [], `${f}: ${where.trim()}`);
    }
  }
  assert.ok(rules > 500, `${rules} rules`);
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
