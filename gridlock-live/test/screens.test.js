// Every screen of the game, drawn by the real client code (see screens.js). Random fingers tap on everything during complete games:
// no screen may show "undefined", no button may do nothing, and no phone may send a message that the server does not understand.
import { check, assert, Table, ORDER } from './kit.js';
import { Phone, BigScreen, ControlScreen, problems } from './screens.js';
import { makeRng } from '../server/random.js';

const wrong = new Set();
const refused = new Map(); // answer -> example
const tapped = new Set();
const seen = new Set(); // screens that were checked already
let acts = null;
const look = (where, html, known) => {
  if (seen.has(html)) return;
  seen.add(html);
  for (const p of problems(html, known)) wrong.add(`${where}: ${p}`);
};
const crash = (where, errors) => {
  for (const e of errors) wrong.add(`${where}: ${e.slice(0, 400)}`);
};

/** One complete game with players who tap on anything. */
async function monkeys({ homes, producers, guardians, seed }) {
  const rng = makeRng(seed * 31 + 5);
  const t = new Table({ homes, producers, guardians, seed, settings: { auto: true } });
  const all = [...t.homes, ...t.plants, ...t.guards];
  const phones = new Map(all.map((p) => [p, new Phone()]));
  const big = await BigScreen.open();
  const desk = new ControlScreen();
  acts = acts || phones.get(all[0]).acts;
  t.start('market');
  for (let n = 0; t.g.phase !== 'FINAL'; n++) {
    assert.ok(n < 4000, `stuck in ${t.g.phase}`);
    if ((['BRIEF', 'RESULTS'].includes(t.g.phase) && rng() < 0.15) || (t.g.L.day && t.g.L.day.noClock && rng() < 0.1)) t.next();
    t.wait(900 + rng() * 2100);
    const at = `L${t.g.level} ${t.g.phase}`;
    let pub = t.pub();
    for (const [part, html] of Object.entries(big.show(pub))) look(`big screen ${at} ${part}`, html, big.acts);
    crash(`big screen ${at}`, big.errors);
    for (const [part, html] of Object.entries(desk.show(pub, t.desk()))) look(`game master ${at} ${part}`, html, desk.acts);
    if (desk.find('desk:look') && rng() < 0.2) {
      desk.tap(desk.find('desk:look'));
      look(`game master ${at} envelopes`, desk.html.stage, desk.acts);
    }
    crash(`game master ${at}`, desk.errors);
    if (t.g.phase === 'RESULTS' && rng() < 0.3) t.g.turn(rng.int(-1, 3));
    for (const [p, phone] of phones) {
      const who = `phone ${at} ${p.role}`;
      const draw = () => {
        look(who, phone.show(pub, t.me(p)), phone.acts);
        crash(who, phone.errors);
      };
      draw();
      for (let k = rng() < 0.4 ? 1 : 3; k > 0; k--) {
        const list = phone.buttons().filter((b) => !/^(tut|common):/.test(b.act) || rng() < 0.04);
        if (!list.length) break;
        const b = rng.pick(list);
        phone.errors.length = 0;
        const messages = phone.tap(b);
        tapped.add(b.act);
        crash(`${who}, tap on ${b.act}`, phone.errors);
        look(`${who} after ${b.act}`, phone.html, phone.acts);
        for (const m of messages) {
          const no = t.say(p, m);
          if (!no) continue;
          refused.set(no, `${who}: ${b.act} ${JSON.stringify(m)}`);
          for (const fn of phone.listeners.message) fn({ data: { glSim: 'toast', msg: no } });
        }
        if (messages.length) {
          pub = t.pub();
          draw();
        }
      }
    }
  }
  look('big screen FINAL', big.show(t.pub()).stage, big.acts);
  for (const html of Object.values(desk.show(t.pub(), t.desk()))) look('game master FINAL', html, desk.acts);
  for (const [p, phone] of phones) look('phone FINAL', phone.show(t.pub(), t.me(p)), phone.acts);
}

console.log('random fingers on every phone');
await check('three complete games, from one player to a small class', async () => {
  await monkeys({ homes: 1, producers: 0, guardians: 0, seed: 1 });
  await monkeys({ homes: 2, producers: 2, guardians: 1, seed: 2 });
  await monkeys({ homes: 4, producers: 2, guardians: 2, seed: 3 });
  assert.ok(seen.size > 2000, `${seen.size} different screens`);
});
await check('every screen is complete: no "undefined", no broken html, no crash, no button that does nothing', () => {
  assert.deepEqual([...wrong].slice(0, 8), []);
});
await check('a button never asks for something that is not possible: only the rules of the game say no', () => {
  const rules = /^Too much at once: your fuse|^Too late: this would|^Somebody was faster|^Somebody was there already/;
  assert.deepEqual([...refused].filter(([no]) => !rules.test(no)), []);
});
await check('every action of the phone has a button somewhere', () => {
  const rare = new Set(['join', 'house:swipe', 'tut:move', 'tut:gas', 'tut:stage', 'tut:flag', 'race:factory', 'balance:price', 'coachoff', 'unlock']); // too rare for random fingers (the toys of the guide: see below)
  assert.deepEqual([...acts].filter((a) => !tapped.has(a) && !rare.has(a)), []);
});

console.log('screens that random fingers do not reach');
await check('the HEMS tells what it did, and the last amount in its story is the bill at the top of the phone', () => {
  const seen = { chose: 0, changed: 0, kept: 0 };
  for (const seed of [1, 2, 3, 4]) {
    const t = new Table({ homes: 6, producers: 2, guardians: 1, seed }).start('market');
    while (!(t.g.phase === 'PLAN' && t.g.L.dayNo === 1)) t.next().wait(400);
    const phones = new Map(t.homes.map((p) => [p, new Phone()]));
    for (const p of [...t.homes, t.guards[0]]) {
      // first every home switches its HEMS on, then the Guardian puts the flag in the Night, where the cars are
      assert.equal(t.say(p, p === t.guards[0] ? { t: 'flag', slot: 0 } : { t: 'hems', on: true, strategy: 'bill' }), null);
      for (const [q, phone] of phones) {
        const me = t.me(q);
        if (!me.hems.on) continue;
        const [, story] = /<p class="hh-status"[^>]*>([^]*?)<\/p>/.exec(phone.show(t.pub(), me));
        const euros = [...story.matchAll(/€([\d,]+)/g)].map((x) => Number(x[1].replace(',', '')));
        seen[/Then the prices changed/.test(story) ? 'changed' : euros.length ? 'chose' : 'kept']++;
        if (euros.length) assert.equal(euros.pop(), me.est, story);
        else assert.equal(me.hems.last.to, me.est, story);
      }
      t.wait(1300);
    }
  }
  assert.ok(seen.chose > 5 && seen.changed > 5, JSON.stringify(seen));
});
const big = await BigScreen.open();
for (const [i, level] of ORDER.entries()) {
  await check(`the debrief of "${level}": four pages, and the card of every player`, () => {
    const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 21 + i }).start(level);
    while (t.g.phase !== 'RESULTS') t.next().wait(3000);
    big.show(t.pub());
    const html = () => big.html.stage;
    const texts = new Set();
    const server = { 'h:next': () => t.press(), 'h:page': (m) => t.g.turn(m.page), 'h:who': (m) => t.g.openResults(m.id) }; // what server.js does
    const tap = (act, data = {}) => {
      const b = big.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v)));
      assert.ok(b, `no button ${act} ${JSON.stringify(data)}`);
      const sent = big.tap(b);
      assert.equal(sent.length, 1);
      server[sent[0].t](sent[0]);
      big.show(t.pub());
      assert.deepEqual(big.errors, []);
      assert.deepEqual(problems(html(), big.acts), []);
      texts.add(html());
    };
    const people = big.buttons().filter((x) => x.act === 'reveal:who').map((x) => x.data.id);
    assert.equal(people.length, Object.keys(t.pub().results).length);
    for (const id of people) {
      tap('reveal:who', { id });
      tap('reveal:who', { id: '' });
    }
    for (let i = 0; i < 4; i++) tap('next'); // the big button
    for (const i of [0, 1, 2, 3]) tap('reveal:go', { i }); // the tabs
    tap('reveal:go', { i: -1 });
    assert.equal(texts.size, people.length + 1 + 4, 'every page is a different one');
    for (let i = 0; i < 5; i++) t.press();
    assert.notEqual(t.g.phase, 'RESULTS', 'after the last page the game goes on');
  });
}
await check('the big button tells who goes on, the clock or the host, and names the hunt before it starts', () => {
  for (const [auto, cheat] of [[false, true], [false, false], [true, true]]) {
    const t = new Table({ homes: 5, producers: 3, guardians: 1, seed: 9, settings: { auto } }).start('market');
    const says = new Set();
    for (let n = 0; t.g.phase !== 'FINAL'; n++) {
      assert.ok(n < 400, 'stuck');
      if (cheat && t.g.level !== 'trade') for (const p of t.homes) if (t.me(p).cards.open) t.say(p, { t: 'card', card: p === t.homes[0] ? 'dirty' : 'fair' });
      if (cheat && t.me(t.homes[0]).cards.canUse) t.say(t.homes[0], { t: 'use' });
      const pub = t.pub();
      const { side } = big.show(pub);
      const b = big.buttons().find((x) => /hb-go/.test(x.cls));
      const [, note = ''] = /hb-go-note[^>]*>([^<]*)/.exec(side) || [];
      const where = `Level ${pub.level} ${pub.phase} ${pub.day ? pub.day.stage : ''}: "${b.text}" "${note}"`;
      const card = /<section class="hb-gm[^]*?<\/section>/.exec(side);
      assert.ok(card && /hb-gm-ask/.test(card[0]) && card[0].length > 300, `${where}: the game master has nothing to say`);
      assert.equal(/Next is the hunt/.test(card[0]), /Start the hunt/.test(b.text) || (pub.phase === 'TRADE' && pub.day.open === 3 && pub.cards.rounds.some((r) => r.count)), where);
      if (pub.phase !== 'LOBBY') {
        assert.ok(note, where);
        if (!/^⚠️|^⏳|^✍️/.test(note) && !(pub.phase === 'PLAN' && !auto) && b.act === 'next') assert.equal(/by itself/.test(note), !!pub.deadline, where);
        says.add(note.split(' ')[0]);
      }
      const before = pub.phase;
      if (pub.phase === 'RESULTS') { // four pages, and then the next level
        const texts = [];
        const nr = ORDER.indexOf(pub.level) + 1;
        const nextLevel = nr < ORDER.length ? new RegExp(`^Level ${nr + 1}`) : /^The podium/;
        for (let i = 0; i <= 4; i++) {
          const { stepKey } = t.pub();
          const go = big.buttons().find((x) => /hb-go/.test(x.cls));
          assert[i < 4 ? 'doesNotMatch' : 'match'](go.text, nextLevel, where);
          assert.deepEqual(big.tap(go), [{ t: 'h:next', seen: stepKey }], 'with the step that the host was looking at');
          if (i === 4) break;
          assert.deepEqual(big.tap(big.buttons().find((x) => x.act === 'skip')), [{ t: 'h:skip', seen: stepKey }], 'or right away to the next level');
          t.press();
          big.show(t.pub());
          texts.push(/hb-gm-ask">.*?<\/span>([^<]*)/.exec(big.html.side)[1]);
          assert.deepEqual(problems(big.html.stage, big.acts), []);
        }
        assert.equal(new Set(texts).size, 4, 'every page has its own question');
        assert.equal(t.g.phase, 'RESULTS');
      }
      t.next();
      if (/Start the hunt/.test(b.text)) assert.equal(t.g.phase, 'HUNT', where);
      if (/^Results/.test(b.text) && before !== 'HUNT') assert.equal(t.g.phase, 'RESULTS', where);
      if (!cheat && before === 'RESULTS') assert.equal(t.cards.trickCount, 0);
      t.wait(400);
    }
    assert.ok(says.has('🖐') && says.has('⏱'), [...says].join());
  }
});
await check('a double click is one press, and a press just after a new step does nothing: nobody misses a page or a bill', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('balance').to('LIVE');
  const go = () => big.buttons().find((x) => /hb-go/.test(x.cls));
  big.show(t.pub());
  assert.equal(big.tap(go()).length, 1);
  assert.equal(big.tap(go(), { tired: true }).length, 0, 'the second press of a double click');
  big.GL.hostState.restUntil = 0;
  t.next();
  big.show(t.pub());
  assert.equal(big.tap(go(), { tired: true }).length, 0, 'the step had just ended by itself');
  assert.equal(big.tap(go()).length, 1, 'a moment later it works');
  t.to('RESULTS');
  big.show(t.pub());
  assert.equal(big.tap(go()).length, 1);
  assert.equal(big.tap(go(), { tired: true }).length, 0, 'one page at a time in the debrief too');
});
await check('after a replay the big button and the phones name the level that really comes next', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start();
  for (const [i, level] of ORDER.slice(0, -1).entries()) t.to('RESULTS', level).to('BRIEF', ORDER[i + 1]);
  const last = `Level ${ORDER.length}`;
  t.g.jumpToLevel('market');
  t.to('RESULTS');
  const phone = new Phone();
  assert.match(big.show(t.pub()).side, new RegExp(`and then ${last}[^]*Skip to ${last}`));
  assert.match(phone.show(t.pub(), t.me(t.homes[0])), new RegExp(`Your role in ${last}`));
  t.next().to('RESULTS');
  t.g.jumpToLevel('trade');
  t.to('RESULTS');
  assert.match(big.show(t.pub()).side, /and then the podium[^]*Skip to the podium/);
  const html = phone.show(t.pub(), t.me(t.homes[0]));
  assert.doesNotMatch(html, /Your role in/);
  assert.match(html, /show the podium/);
});
await check('the big screen shows a clue only with the round that it is about, and in the hunt every round has its own name', () => {
  for (const [level, names] of [['auction', ['Tuesday', 'Wednesday']], ['trade', ['Morning', 'Afternoon', 'Evening']], ['race', ['Afternoon', 'Evening']]]) {
    const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 5 }).start(level);
    for (const [id] of t.cards.card) t.cards.card.set(id, 'fair'); // no robot plays a trick, only this home, and only in the first round that counts
    const cheater = t.homes[0];
    assert.equal(t.say(cheater, { t: 'card', card: 'dirty' }), null);
    const strips = new Map(); // number of the last round -> what the big screen says about it
    while (t.g.phase !== 'HUNT') {
      if (t.cards.rounds.length === 1) t.say(cheater, { t: 'use', on: true });
      t.next();
      if (t.g.phase !== 'HUNT') strips.set(t.cards.rounds.length, big.show(t.pub()).stage.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));
    }
    assert.doesNotMatch(strips.get(1), /At least one of them/, level);
    assert.match(strips.get(2), /Last round: 1 dirty trick ?\. The grid can take 2\. .* At least one of them did it/, level);
    assert.match(strips.get(3) || 'Last round: 0 dirty tricks', /Last round: 0 dirty tricks(?!.*At least one of them)/, level);
    const hunt = big.show(t.pub()).stage;
    names.forEach((name, i) => assert.ok(hunt.includes(`<b>${name}:</b> ${i ? '0 dirty tricks' : '1 dirty trick'}`), `${level}: ${name}`));
    assert.ok(hunt.includes(`<b>${names[0]},</b> at least one of:`), level);
    assert.ok(new Phone().show(t.pub(), t.me(t.homes[1])).includes(`👀 ${names[0]}</b>`), `${level}, on the phone`);
  }
});
await check('the money of the cards is a secret between you and your phone, until the podium', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 5 }).start('balance').to('LIVE');
  const cheater = t.homes[0];
  t.say(cheater, { t: 'card', card: 'dirty' });
  while (t.g.phase !== 'RESULTS') {
    t.say(cheater, { t: 'use', on: true });
    t.next();
  }
  const phone = new Phone();
  const open = t.pub().players.find((p) => p.id === cheater.id).bank;
  const me = t.me(cheater);
  assert.notEqual(open, me.bank);
  const own = phone.show(t.pub(), me);
  assert.ok(own.includes(`You have ${big.GL.eur(me.bank)}`) && own.includes(`The others see ${big.GL.eur(open)}`) && own.includes('stays secret until the podium'), own.slice(own.indexOf('You have'), own.indexOf('You have') + 300));
  const { side } = big.show(t.pub());
  assert.match(side, /Without the money of the secret cards/);
  assert.ok(side.includes(big.GL.eur(open)));
  t.g.jumpToLevel('race');
  t.to('RESULTS').next();
  const { side: end, stage } = big.show(t.pub());
  assert.doesNotMatch(end, /Without the money/);
  assert.match(stage, /from cards</);
});
await check('three Guardians and two days in The Sunny Bargain: one has the flag, the next one gets ready, and nobody promises a turn to the third one', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 3 }).start('market').to('PLAN');
  const says = () => t.guards.map((p) => new Phone().show(t.pub(), t.me(p)));
  const [one, two, three] = says();
  assert.match(two, /tomorrow it is your turn/);
  for (const html of [one, three]) assert.doesNotMatch(html, /tomorrow it is your turn/);
  assert.match(three, /Give advice/);
  t.next().to('PLAN');
  while (t.g.L.dayNo === 0) t.next();
  t.to('PLAN');
  for (const html of says()) assert.doesNotMatch(html, /tomorrow it is your turn/);
});
await check('day 1 went wrong, because too many bricks were in a cheap part of the day: then the game master gets another question, but not before the bricks have landed', () => {
  for (const crowd of [false, true]) {
    const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('market').to('PLAN');
    // all cars in the afternoon, or one part in the morning
    for (const h of t.homes) t.say(h, { t: 'sched', ...(crowd ? { ev0: 2, ev1: 2, laundry: 1 } : { ev0: 1, ev1: 2, laundry: 3 }), bat: [0, 0, 0, -1] });
    big.show(t.pub());
    t.next();
    assert.equal(t.g.phase, 'CLEARING');
    assert.equal(t.pub().market.price.slice(0, 3).some((p) => p >= 90), crowd, String(t.pub().market.price));
    const title = (pub) => big.show(pub).side.match(/Day 1 is sold(: one too many)?/)[1] || '';
    assert.equal(title(t.pub()), '', 'the bricks are still falling');
    big.wait(9000);
    assert.equal(title(t.pub()), crowd ? ': one too many' : '');
  }
});
await check('the call for help: while bricks are missing the big button is not golden, and tells what stopping costs', () => {
  const t = new Table({ homes: 6, producers: 4, guardians: 1, seed: 3 }).start('balance').to('LIVE');
  t.until(() => t.day.stage === 'own' && t.day.dir < 0, 400000);
  t.next();
  assert.equal(t.day.stage, 'help');
  const { gap, emergencyLeft } = t.pub().day;
  assert.ok(gap > 0);
  const { side } = big.show(t.pub());
  assert.match(big.buttons().find((x) => /hb-go/.test(x.cls)).cls, /is-calm/);
  if (gap <= emergencyLeft) assert.match(side, new RegExp(`If you stop now: ${gap} bricks? of emergency power, €200${gap > 1 ? ' each' : ''}`));
  else assert.match(side, /and the lights go out/);
});
await check('the call for help without a clock: at the highest price the big screen tells the host to end it, so a class never waits for nothing', () => {
  const t = new Table({ homes: 4, producers: 2, guardians: 1, seed: 2 });
  t.start('balance').next(); // the Night of a class that plays by hand
  const d = () => t.g.L.day;
  assert.ok(d().noClock && d().dir, 'the Night has something to repair');
  for (const p of t.plants) assert.equal(t.say(p, { t: 'act', kind: 'choose', n: 0 }), null);
  if (d().stage === 'own') t.next();
  assert.equal(d().stage, 'help');
  const press = () => big.buttons().find((x) => /hb-go/.test(x.cls));
  for (let n = 0; n < 20 && !d().atLimit; n++) {
    big.show(t.pub());
    assert.match(press().cls, /is-calm/);
    t.wait(5000);
    assert.equal(t.say(t.guards[0], { t: 'act', kind: 'price' }), null);
  }
  const { side } = big.show(t.pub());
  assert.doesNotMatch(press().cls, /is-calm/);
  assert.match(side, /This is the highest price. Nobody any more\? Then stop: /);
  t.wait(600000);
  assert.equal(d().stage, 'help', 'nothing happens by itself');
  t.next();
  assert.equal(d().stage, 'bill');
});

await check('the trading board: the big screen calls a part of the day open only when you can trade there', () => {
  const t = new Table({ homes: 6, producers: 4, guardians: 1, seed: 3 }).start('trade').to('TRADE');
  for (let gate = 0; gate < 4; gate++) {
    const { stage } = big.show(t.pub());
    const words = [...stage.matchAll(/<header class="sk-\d">.*?<small>(.*?)<\/small>/gs)].map((x) => x[1]);
    const closed = [0, 1, 2, 3].map((s) => (t.day.whyNot(t.homes[0], s, 'buy') || t.day.whyNot(t.homes[0], s, 'sell') || '').replace(/^\w+ is /, ''));
    assert.deepEqual(words, closed.map((why, s) => (why === 'closed' ? 'closed' : why === 'not open yet' ? 'opens later' : s === gate ? 'closes next' : 'open')), `gate ${gate}`);
    assert.equal((stage.match(/Trading starts when/g) || []).length, words.filter((w) => w === 'opens later').length);
    t.next();
  }
});
await check('the lobby: too few people, then the big button sleeps and tells how many are missing. Robots or more people wake it up', () => {
  const t = new Table({ homes: 1, producers: 1, guardians: 0, settings: { robots: false } });
  const go = () => /<button[^>]*hb-go[^>]*>/.exec(big.show(t.pub()).side)[0];
  assert.match(go(), / disabled/);
  assert.match(big.html.side, /2 more players needed/);
  const robots = () => big.buttons().find((b) => b.act === 'robots');
  assert.deepEqual(big.tap(robots()), [{ t: 'h:setting', key: 'robots', value: true }]);
  t.g.settings.robots = true;
  assert.doesNotMatch(go(), / disabled/);
  assert.deepEqual(big.tap(robots()), [{ t: 'h:setting', key: 'robots', value: false }], 'and it can be switched off again');
  t.g.settings.robots = false;
  t.g.addPlayer('Third');
  assert.match(go(), / disabled/);
  assert.match(big.html.side, /1 more player needed/);
  t.g.addPlayer('Fourth');
  assert.doesNotMatch(go(), / disabled/);
  assert.equal(robots(), undefined, 'with four people the question is gone');
});
await check('the lobby: the host picks the levels of today, one by one or with one press for 45 or 60 minutes, and never none', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 });
  const pick = () => { big.show(t.pub()); return big.buttons().filter((b) => b.act === 'levels'); };
  const press = (b) => { const [m] = big.tap(b); assert.deepEqual([m.t, m.key], ['h:setting', 'levels']); t.g.settings.levels = m.value; };
  for (const b of pick()) assert.ok(b.data.v.split(',').every((l) => ORDER.includes(l)), b.data.v);
  for (const text of ['45', '60', 'All']) {
    press(pick().find((b) => b.text.startsWith(text)));
    const want = { 45: 3, 60: 4, All: 5 }[text];
    assert.equal(t.g.levels.length, want, text);
  }
  // switch them off one by one: the last one stays on
  for (let n = 0; n < 12 && t.g.levels.length > 1; n++) press(pick().find((b) => b.data.v.split(',').length < t.g.levels.length && !/min|All/.test(b.text)));
  assert.equal(t.g.levels.length, 1);
  assert.deepEqual(pick().filter((b) => !b.data.v), []);
});
await check('the lobby, a late player, and a pause', () => {
  const t = new Table({ homes: 1, producers: 1, guardians: 0 });
  const phone = new Phone();
  const both = (p) => {
    assert.deepEqual(problems(phone.show(t.pub(), t.me(p)), phone.acts), []);
    assert.deepEqual(phone.errors, []);
    for (const html of Object.values(big.show(t.pub()))) assert.deepEqual(problems(html, big.acts), []);
    assert.deepEqual(big.errors, []);
  };
  both(t.homes[0]);
  t.start('market').to('PLAN');
  const late = t.g.addPlayer('Late', 'PRODUCER');
  assert.equal(t.me(late).pending, true);
  both(late);
  const chair = () => phone.show(t.pub(), t.me(late)).replace(/<[^>]+>/g, '');
  assert.match(chair(), /A level that you missed brings you €150\. Now you have €1,000\./);
  t.g.pause(true, t.now);
  both(t.homes[0]);
  assert.match(phone.html, /[Pp]aused/);
  t.g.pause(false, t.now);
  t.to('RESULTS');
  both(late);
  assert.match(chair(), /Now you have €1,150\./);
  // the podium: the own list says why there is money, and nobody is "the best" in a level that was missed
  t.next().to('RESULTS').g.finish();
  both(late);
  assert.match(chair(), /The Sunny Bargain you were not here yet0\+€150/);
  assert.ok(!/>30 points in Level 1</.test(big.show(t.pub()).stage));
});
await check('the guide on the phone: every tab, and the toy of every role can be solved', () => {
  const t = new Table({ homes: 1, producers: 1, guardians: 1, seed: 4 }).start('market').to('PLAN');
  const play = {
    HOUSEHOLD: [['tut:move', { i: 0 }], ['tut:move', { i: 0 }], ['tut:move', { i: 1 }], ['tut:move', { i: 1 }], ['tut:move', { i: 1 }], ['tut:move', { i: 2 }]], // both car bricks to the Afternoon, the laundry to the Night
    PRODUCER: [...Array(3).fill(['tut:gas', { step: 1 }]), ['tut:stage', {}], ['tut:gas', { step: -1 }]],
    GUARDIAN: [['tut:flag', { slot: 0 }], ['tut:flag', { slot: 3 }], ['tut:flag', { slot: 2 }], ['tut:flag', { slot: 0 }]],
  };
  for (const p of [t.homes[0], t.plants[0], t.guards[0]]) {
    const phone = new Phone();
    phone.show(t.pub(), t.me(p));
    const tap = (act, data = {}) => {
      const b = phone.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v)));
      assert.ok(b, `${p.role}: no button ${act} ${JSON.stringify(data)}`);
      phone.errors.length = 0;
      assert.deepEqual(phone.tap(b), [], 'the guide never sends anything to the game');
      assert.deepEqual([...phone.errors, ...problems(phone.html, phone.acts)], []);
    };
    tap('tut:open');
    for (const tab of ['money', 'who', 'goal', 'try']) tap('tut:tab', { tab });
    for (const [act, data] of play[p.role]) tap(act, data);
    assert.match(phone.html, /tut-say is-good/, `${p.role}: the toy is solved`);
    tap('tut:close');
    assert.doesNotMatch(phone.html, /tut-card/);
  }
});
await check('another class comes in: the phone says thank you, and forgets the old code. Somebody whom the host removed can still see it', () => {
  const t = new Table().start();
  for (const [message, code, words] of [
    [{ title: 'The game is over', msg: 'Thank you for playing! The next game has a new code. It is on the big screen.', over: true }, '', /The game is over ?Thank you for playing!/],
    [{ msg: 'The host removed you from the room' }, 'TEST', /That did not work ?The host removed you/],
  ]) {
    const phone = new Phone({ line: true });
    phone.server({ t: 'welcome', id: t.homes[0].id, token: 'secret', code: 'TEST' });
    phone.show(t.pub(), t.me(t.homes[0]));
    assert.equal(phone.stored.getItem('gl.token.TEST'), 'secret');
    phone.server({ t: 'err', fatal: true, gone: true, ...message });
    assert.match(phone.html.replace(/<svg[^]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), words);
    assert.equal(/id="code"[^>]* value="([^"]*)"/.exec(phone.html)[1], code);
    assert.equal(phone.stored.getItem('gl.token.TEST'), null);
    assert.deepEqual([phone.stored.getItem('gl.code') || '', phone.location.pathname], [code, code ? '/' : '/join']);
    assert.deepEqual([...phone.errors, ...problems(phone.html, phone.acts)], []);
  }
});
await check('a phone that is not in a room yet shows the join form', () => {
  const phone = new Phone();
  phone.GL.player.render();
  assert.match(phone.html, /data-act="join"/);
  assert.deepEqual(problems(phone.html, phone.acts), []);
});
