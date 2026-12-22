// Every screen of the game, drawn by the real client code (see screens.js). Random fingers tap on everything during complete games:
// no screen may show "undefined", no button may do nothing, and no phone may send a message that the server does not understand.
import { check, assert, Table } from './kit.js';
import { Phone, BigScreen, problems } from './screens.js';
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
  acts = acts || phones.get(all[0]).acts;
  t.start(1);
  for (let n = 0; t.g.phase !== 'FINAL'; n++) {
    assert.ok(n < 4000, `stuck in ${t.g.phase}`);
    if ((['BRIEF', 'RESULTS'].includes(t.g.phase) && rng() < 0.15) || (t.g.L.day && t.g.L.day.noClock && rng() < 0.1)) t.next();
    t.wait(900 + rng() * 2100);
    const at = `L${t.g.level} ${t.g.phase}`;
    let pub = t.pub();
    for (const [part, html] of Object.entries(big.show(pub))) look(`big screen ${at} ${part}`, html, big.acts);
    crash(`big screen ${at}`, big.errors);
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
  const rare = new Set(['join', 'house:swipe', 'tut:move', 'tut:gas', 'tut:stage', 'tut:flag', 'l4:shout', 'l2:price', 'coachoff', 'unlock']); // too rare for random fingers (the toys of the guide: see below)
  assert.deepEqual([...acts].filter((a) => !tapped.has(a) && !rare.has(a)), []);
});

console.log('screens that random fingers do not reach');
const big = await BigScreen.open();
for (const level of [1, 2, 3, 4]) {
  await check(`the debrief of Level ${level}: four pages, and the card of every player`, () => {
    const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 20 + level }).start(level);
    while (t.g.phase !== 'RESULTS') t.next().wait(3000);
    big.show(t.pub());
    const html = () => big.html.stage;
    const texts = new Set();
    const tap = (act, data = {}) => {
      const b = big.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v)));
      assert.ok(b, `no button ${act} ${JSON.stringify(data)}`);
      big.errors.length = 0;
      big.tap(b);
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
    for (const i of [0, 1, 2, 3]) tap('reveal:go', { i });
    tap('reveal:go', { i: -1 });
    assert.equal(texts.size, people.length + 1 + 4, 'every page is a different one');
  });
}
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
  t.start(1).to('PLAN');
  const late = t.g.addPlayer('Late', 'PRODUCER');
  assert.equal(t.me(late).pending, true);
  both(late);
  t.g.pause(true, t.now);
  both(t.homes[0]);
  assert.match(phone.html, /[Pp]aused/);
});
await check('the guide on the phone: every tab, and the toy of every role can be solved', () => {
  const t = new Table({ homes: 1, producers: 1, guardians: 1, seed: 4 }).start(1).to('PLAN');
  const play = {
    HOUSEHOLD: [['tut:move', { i: 0 }], ['tut:move', { i: 0 }], ['tut:move', { i: 1 }], ['tut:move', { i: 1 }], ['tut:move', { i: 1 }], ['tut:move', { i: 2 }]], // both car bricks to the Afternoon, the laundry to the Night
    PRODUCER: [...Array(3).fill(['tut:gas', { d: 1 }]), ['tut:stage', {}], ['tut:gas', { d: -1 }]],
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
await check('a phone that is not in a room yet shows the join form', () => {
  const phone = new Phone();
  phone.GL.player.render();
  assert.match(phone.html, /data-act="join"/);
  assert.deepEqual(problems(phone.html, phone.acts), []);
});
