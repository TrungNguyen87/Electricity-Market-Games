// The separate screen of the game master (/control): which device gets it, what it may do, what only it can see, and what stands on it.
import { check, assert, Table, ORDER } from './kit.js';
import { startServer, openRoom, until, sleep } from './net.js';
import { People } from './people.js';
import { BigScreen, ControlScreen } from './screens.js';
import { PAGES } from '../server/engine.js';

const plain = (x) => JSON.parse(JSON.stringify(x));
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

// ───────────────────────── over the wire, with a real server ─────────────────────────
const server = await startServer();
try {
  const host = await openRoom(server);
  const { code } = host;
  const sit = (name, role) => server.client(name).join(code, role);
  const phones = await Promise.all([sit('Alice', 'HOUSEHOLD'), sit('Bob', 'HOUSEHOLD'), sit('Pam', 'PRODUCER'), sit('Gus', 'GUARDIAN')]);
  const [A] = phones;
  const ask = async (room = code) => {
    const c = await server.client('device').open();
    c.send({ t: 'control:ask', code: room });
    await until(() => c.number || c.errors.length, 'a number');
    return c;
  };
  const gone = (c) => until(() => c.errors.some((e) => e.gone), 'the end');
  const remote = (x) => until(() => host.pub.remote === x, `the big screen to know: ${x}`);

  console.log('which device gets the buttons');
  const desk = await ask(code.toLowerCase());
  await check('a device that opens /control has a number and nothing else: it sees nothing, and it can do nothing', async () => {
    assert.match(desk.number, /^\d{4}$/);
    for (const c of [desk, A]) { // not that device, and not a phone of a student who can read the number
      for (const m of [{ t: 'h:connect', number: desk.number }, { t: 'h:next' }, { t: 'h:skip' }, { t: 'h:page', page: 1 }, { t: 'h:setting', key: 'auto', value: true }, { t: 'h:kick', id: phones[1].id }, { t: 'h:disconnect' }]) c.send(m);
    }
    desk.send({ t: 'role', role: 'GUARDIAN' });
    await sleep(400);
    assert.deepEqual([desk.pub, desk.me, desk.key], [null, null, undefined]);
    assert.deepEqual([host.pub.phase, host.pub.settings.auto, host.pub.players.length, host.pub.remote], ['LOBBY', false, 4, null]);
    assert.ok(![host, ...phones].some((c) => c.raw.some((x) => x.includes('"number"'))), 'only the device itself shows its number');
  });
  await check('a wrong number: the big screen says so. The right number: that device has the buttons, and the big screen knows it', async () => {
    host.send({ t: 'h:connect', number: desk.number === '1234' ? '4321' : '1234' });
    host.send({ t: 'h:connect', number: '' });
    host.send({ t: 'h:connect' });
    await until(() => host.errors.filter((e) => /No device shows that number/.test(e.msg)).length === 3, 'the answer');
    assert.equal(desk.key, undefined);
    host.send({ t: 'h:connect', number: ` ${desk.number.slice(0, 2)} ${desk.number.slice(2)}` });
    await until(() => desk.key && desk.me && desk.pub, 'the desk');
    await remote('on');
    assert.equal(desk.me.screens, 1);
    assert.ok(!desk.raw.some((x) => x.includes(host.hostToken)), 'it never gets the key of the room');
    await sleep(200);
    assert.ok(phones.every((c) => !('remote' in c.pub) && !('busy' in c.me)), 'the phones hear nothing about it');
  });
  await check('it cannot let another device in: only the big screen can', async () => {
    const second = await ask();
    desk.send({ t: 'h:connect', number: second.number });
    await until(() => desk.errors.length, 'the answer');
    assert.equal(second.key, undefined);
    second.ws.close();
  });
  await check('its buttons do the same as the buttons of the big screen, and a double tap is one step', async () => {
    desk.send({ t: 'h:setting', key: 'pace', value: 0.5 });
    await until(() => host.pub.settings.pace === 0.5, 'the setting');
    const { stepKey: seen } = desk.pub;
    for (let i = 0; i < 3; i++) desk.send({ t: 'h:next', seen });
    host.send({ t: 'h:next', seen }); // and somebody at the big screen, at the same moment
    await until(() => desk.pub.phase === 'BRIEF', 'the briefing');
    await sleep(250);
    assert.equal(host.pub.phase, 'BRIEF');
    desk.send({ t: 'h:pause', v: true });
    await until(() => A.pub.paused, 'the pause');
    desk.send({ t: 'h:pause', v: false });
    await until(() => !A.pub.paused, 'the end of the pause');
  });

  console.log('what only the game master can see');
  await check('the closed envelopes: on the desk, and nowhere else', async () => {
    const watcher = await server.client('second projector').open();
    watcher.send({ t: 'watch', code });
    desk.send({ t: 'h:level', level: 'auction' });
    await until(() => host.pub.level === 'auction' && desk.pub.level === 'auction', 'the auction');
    desk.send({ t: 'h:next', seen: desk.pub.stepKey });
    await until(() => A.pub.phase === 'BID' && watcher.pub.phase === 'BID', 'the first evening');
    for (const c of [host, watcher, ...phones]) c.raw.length = 0;
    const price = A.me.day.worth - 5;
    A.send({ t: 'act', kind: 'write', price });
    const mine = await until(() => desk.me.sealed.find((x) => x.id === A.id && x.env), 'the envelope');
    assert.deepEqual([mine.env.price, mine.own], [price, price + 5]);
    assert.ok(!desk.me.busy.includes(A.id) && desk.me.busy.includes(phones[1].id));
    await until(() => [host, watcher, ...phones.slice(1)].every((c) => c.pub.day.ready.includes(A.id)), 'everybody to know that it is closed');
    for (const c of [host, watcher, ...phones.slice(1)]) for (const x of c.raw) { // what else could tell it: see "changes nothing on any other page" in level-auction.test.js
      const { pub, me } = JSON.parse(x);
      assert.ok(!/"(price|car|worth|own|sealed)":/.test(JSON.stringify([pub && pub.day, me && me.sealed])), `${c.name} got it: ${x.slice(0, 200)}`);
    }
    watcher.ws.close();
  });

  console.log('the device falls asleep, and comes back');
  let again;
  await check('a phone that locks its screen is still the game master when it wakes up, and the big screen keeps waiting for it', async () => {
    desk.ws.terminate();
    await remote('asleep');
    again = await server.client('device').open();
    again.send({ t: 'control:resume', code, key: desk.key });
    await remote('on');
    assert.equal(again.key, desk.key);
    await until(() => again.me, 'the desk');
  });
  await check('somebody closes the page: the buttons are on the big screen again, and the device can still come back', async () => {
    again.ws.close(1001);
    await remote(null);
    again = await server.client('device').open();
    again.send({ t: 'control:resume', code, key: desk.key });
    await remote('on');
    const thief = await server.client('thief').open();
    for (const key of ['nope', '', null, 7, { length: 32 }]) thief.send({ t: 'control:resume', code, key });
    await until(() => thief.errors.filter((e) => e.gone).length === 5, 'five times no');
    assert.equal(thief.pub, null);
  });
  await check('in the browser of the big screen no number is needed, because it has the key of the room', async () => {
    const window2 = await server.client('second window').open();
    window2.send({ t: 'host:resume', code, hostToken: 'wrong', as: 'control' });
    await gone(window2);
    assert.equal(window2.key, undefined);
    window2.send({ t: 'host:resume', code, hostToken: host.hostToken, as: 'control' });
    await until(() => window2.key && window2.me, 'the desk');
    assert.notEqual(window2.key, desk.key, 'every device has its own key');
    window2.send({ t: 'h:disconnect' }); // one of two devices stops
    await until(() => window2.errors.length === 2, 'the end');
    await sleep(200);
    assert.deepEqual([host.pub.remote, again.errors], ['on', []], 'the other one goes on');
  });
  await check('the big screen takes the buttons back: the key of that device is worth nothing any more', async () => {
    host.send({ t: 'h:disconnect' });
    await gone(again);
    await remote(null);
    again.send({ t: 'h:next', seen: host.pub.stepKey });
    again.send({ t: 'control:resume', code, key: desk.key });
    await until(() => again.errors.filter((e) => e.gone).length === 2, 'no');
    assert.equal(host.pub.phase, 'BID');
  });
  await check('a room that does not exist, and a student who opens the page 45 times: the game master still gets in', async () => {
    const lost = await ask('QQQQ');
    assert.match(lost.errors[0].msg, /No room "QQQQ"/);
    const crowd = await Promise.all(Array.from({ length: 45 }, () => ask()));
    const mine = await ask();
    await sleep(100);
    assert.equal(crowd.filter((c) => c.errors.length).length, 6, 'the oldest pages have to go: at most 40 of them wait');
    host.send({ t: 'h:connect', number: mine.number });
    await until(() => mine.key, 'the desk');
    assert.ok(crowd.every((c) => !c.key));
    for (const c of crowd) c.ws.terminate();
    host.send({ t: 'h:disconnect' });
    await gone(mine);
  });

  console.log('a screen that only looks, and the pages about real life');
  await check('/screen/CODE sees what the big screen sees, and has no buttons. The page of the results is the same on all screens', async () => {
    const watcher = await server.client('second projector').open();
    watcher.send({ t: 'watch', code });
    const master = await server.client('second window').open();
    master.send({ t: 'host:resume', code, hostToken: host.hostToken, as: 'control' });
    await until(() => watcher.pub && master.pub, 'both screens');
    assert.deepEqual([watcher.me, 'remote' in watcher.pub], [undefined, false]);
    for (const m of [{ t: 'h:next' }, { t: 'h:skip' }, { t: 'h:reset' }, { t: 'h:connect', number: '1' }]) watcher.send(m);
    await sleep(250);
    assert.equal(host.pub.phase, 'BID');
    while (host.pub.phase !== 'RESULTS') {
      const { stepKey: seen } = host.pub;
      host.send({ t: 'h:skip', seen });
      await until(() => host.pub.stepKey !== seen, 'the next step');
    }
    const page = (n) => until(() => [host, watcher, master].every((c) => c.pub.page === n), `page ${n} on every screen`);
    assert.equal(host.pub.page, null);
    for (let i = 0; i < PAGES; i++) {
      (i % 2 ? host : master).send({ t: 'h:next', seen: host.pub.stepKey });
      await page(i);
    }
    master.send({ t: 'h:page', by: -1 });
    master.send({ t: 'h:page', by: -1 });
    await page(PAGES - 3);
    for (const m of [{ page: 99 }, { page: 'x' }, { page: null }, { page: {} }, { by: 'x' }, { by: null, page: 1.5 }, {}]) master.send({ t: 'h:page', ...m });
    master.send({ t: 'h:who', id: 'nobody' });
    await sleep(250);
    assert.deepEqual([host.pub.page, host.pub.who, server.errors], [PAGES - 3, null, ''], 'nonsense changes nothing');
    master.send({ t: 'h:who', id: A.id });
    await until(() => [host, watcher, master].every((c) => c.pub.who === A.id && c.pub.page === null), 'the results of Alice for everybody');
    master.send({ t: 'h:skip', seen: master.pub.stepKey });
    await until(() => watcher.pub.phase === 'BRIEF' && watcher.pub.level === ORDER[ORDER.indexOf('auction') + 1], 'the next level');
    assert.deepEqual([host.pub.page, host.pub.who], [null, null]);
  });
  await check('the addresses /control, /control/CODE, /screen and /screen/CODE', async () => {
    for (const [path, bundle] of [['/control', 'control'], [`/control/${code}`, 'control'], ['/screen', 'host'], [`/screen/${code}`, 'host'], ['/host', 'host']]) {
      const r = await server.get(path);
      assert.equal(r.status, 200, path);
      const html = await r.text();
      for (const [src] of html.matchAll(/(?<=(?:src|href)=")\/bundle\/[^"]+/g)) assert.equal((await server.get(src)).status, 200, src);
      assert.ok(html.includes(`/bundle/${bundle}.js`), path);
    }
    assert.equal(server.errors, '');
  });
} finally {
  server.stop();
}

// ───────────────────────── the page itself ─────────────────────────
console.log('how the page finds its room');
const HOST = { 'gl.host': JSON.stringify({ code: 'TEST', token: 'secret' }) };
const OWN = { 'gl.control': JSON.stringify({ code: 'TEST', key: 'mine' }) };
const no = { t: 'err', fatal: true, gone: true, msg: 'No room "TEST". Check the code on the big screen.' };
const start = (world) => {
  const c = new ControlScreen({ in: false, ...world });
  c.asked = () => plain(c.GL.sent.splice(0));
  c.open();
  return c;
};
await check('the browser of the big screen gets in with the key of the room, and another device with its own key. Then it asks for a number', () => {
  const c = start({ stored: { ...HOST, ...OWN } });
  assert.deepEqual(c.asked(), [{ t: 'host:resume', code: 'TEST', hostToken: 'secret', as: 'control' }]);
  c.server(no);
  assert.deepEqual(c.asked(), [{ t: 'control:resume', code: 'TEST', key: 'mine' }]);
  c.server(no);
  assert.deepEqual(c.asked(), [{ t: 'control:ask', code: 'TEST' }]);
  c.server({ t: 'control:number', code: 'TEST', number: '8170' });
  assert.match(text(c.door), /Type this number on the big screen of room TEST : 8 1 7 0/);
  assert.equal(c.find('next'), undefined);
});
await check('the address has the code of another room: the keys of the old room are not used', () => {
  assert.deepEqual(start({ code: 'WATT', stored: { ...HOST, ...OWN } }).asked(), [{ t: 'control:ask', code: 'WATT' }]);
});
await check('no code and no key: the page asks which room. A wrong code: it says so', () => {
  const c = start({ pathname: '/control' });
  assert.deepEqual(c.asked(), []);
  assert.match(c.door, /<input id="ct-code"/);
  c.$('ct-code').value = ' watt ';
  c.tap(c.find('desk:enter'));
  assert.deepEqual(c.asked(), [{ t: 'control:ask', code: 'WATT' }]);
  c.server({ ...no, msg: 'No room "WATT". Check the code on the big screen.' });
  assert.match(text(c.door), /No room WATT|No room &quot;WATT&quot;/);
});
await check('after a break of the line it comes back by itself. When the big screen took the buttons back it does not ask again until somebody wants that', () => {
  const t = new Table().start('market');
  const c = start({});
  c.server({ t: 'control:number', code: 'TEST', number: '8170' });
  c.server({ t: 'control:ok', code: 'TEST', key: 'fresh' });
  c.show(t.pub(), t.desk());
  assert.ok(c.find('next'));
  assert.deepEqual(JSON.parse(c.stored.getItem('gl.control')), { code: 'TEST', key: 'fresh' });
  c.asked();
  c.open();
  assert.deepEqual(c.asked(), [{ t: 'control:resume', code: 'TEST', key: 'fresh' }]);
  c.server({ t: 'control:ok', code: 'TEST', key: 'fresh' });
  c.show(t.pub(), t.desk());
  c.server({ ...no, msg: 'This device does not control the game any more' });
  assert.match(text(c.door), /Not connected This device does not control the game any more/);
  assert.equal(c.stored.getItem('gl.control'), null);
  c.open();
  assert.deepEqual(c.asked(), []);
  c.tap(c.find('desk:again'));
  assert.deepEqual(c.asked(), [{ t: 'control:ask', code: 'TEST' }]);
});

console.log('what stands on it');
const big = await BigScreen.open();
const golden = (screen) => screen.buttons().find((b) => /hb-go/.test(b.cls));
await check('a complete game: what to say, the same big button as on the big screen, who is busy, and whom to ask, in every step', () => {
  for (const [n, seed] of [[4, 1], [13, 2]]) {
    const t = new Table({ homes: n === 4 ? 2 : 7, producers: n === 4 ? 1 : 4, guardians: n === 4 ? 1 : 2, seed });
    const people = new People(t.g, { seed, cards: { dirty: 0.4, generator: 0.1 } });
    const c = new ControlScreen();
    const says = new Set();
    let [asked, waited, minutes, steps, last] = [0, 0, Infinity, 0, ''];
    const all = [...t.homes, ...t.plants, ...t.guards];
    t.g.players.get(all[1].id).connected = false; // this one just left the room
    t.start();
    for (let i = 0; ; i++) {
      assert.ok(i < 9000, `stuck in ${t.g.phase}`);
      if (i % 5 === 4) t.press();
      if (t.g.phase === 'FINAL') break;
      for (let k = 0; k < 8; k++) { t.now += 150; people.step(t.now); t.g.tick(t.now); }
      const [pub, me] = [t.pub(), t.desk()];
      const where = `${pub.level} ${pub.phase} ${pub.day ? pub.day.stage : ''} ${pub.stepKey}`;
      const { stage, foot, top } = c.show(pub, me);
      assert.deepEqual(c.errors, [], where);
      big.show(pub);
      if (pub.phase === 'CLEARING') { // there the prices come one by one, and the big screen tells nothing before they are all there. The game master knows it at once
        big.wait(20000);
        big.show(pub);
      }
      if (pub.stepKey !== last) steps++;
      last = pub.stepKey;
      // the big button. A race cannot wait: there Pause is the big one
      const [mine, theirs] = [c.find('next'), golden(big)];
      assert.deepEqual([mine.act, mine.text], [theirs.act, theirs.text], where);
      const race = pub.phase === 'RACE' && pub.day.stage === 'race';
      assert.equal(/is-go/.test(mine.cls), !race, where);
      if (race) assert.match(c.find('pause').cls, /is-go/);
      // what to say: the same card
      const card = (html, cls) => new RegExp(`<section class="[^"]*${cls}[^]*?</section>`).exec(html)[0];
      const lines = [...card(stage, 'is-say').matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map((x) => text(x[1].replace(/<i.*?<\/i>/, '')));
      const there = text(card(big.html.side, 'hb-gm'));
      assert.ok(lines.length > 1, where);
      for (const line of lines) assert.ok(there.includes(line), `${where}: "${line}" is not on the big screen`);
      says.add(lines.join());
      // who is busy: people who are here, and nobody else
      const busy = [...stage.matchAll(/<p class="ct-busy">.*?<\/p>/g)].flatMap(([p]) => [...p.matchAll(/<b>(.*?)<\/b>/g)].map((x) => x[1]));
      const humans = new Map(pub.players.filter((p) => p.connected).map((p) => [p.name, p]));
      for (const name of busy) assert.ok(humans.has(name), `${where}: waiting for ${name}`);
      if (me.busy && me.busy.length <= 8) assert.equal(busy.length, me.busy.length, where);
      waited += busy.length;
      // whom to ask: at most four people who are here, each one once
      const names = [...stage.matchAll(/<li data-key="n-([^"]*)">.*?<\/li>/gs)].map((x) => x[1]);
      assert.ok(names.length <= 4 && new Set(names).size === names.length, where);
      for (const id of names) assert.ok([...humans.values()].some((p) => p.id === id), `${where}: ${id} is not a person who is here`);
      asked += names.length;
      assert.match(stage, new RegExp(`No connection: <b>${all[1].name}</b>`), where);
      // about how long it still takes: never more than before
      const left = Number((/about (\d+) min left/.exec(top) || [])[1] || 0);
      assert.ok(left <= minutes && left >= 5, `${where}: ${left} minutes after ${minutes}`);
      minutes = left;
      assert.ok(foot.includes('ct-note'));
    }
    assert.ok(steps > 60 && asked > 60 && waited > 60 && says.size > 30, [steps, asked, waited, says.size].join());
    const { stage, top } = c.show(t.pub(), t.desk());
    assert.match(top, /The podium/);
    assert.match(stage, /won, with €/);
  }
});
await check('the screen never tells who plays dirty, also not to the game master', () => {
  const t = new Table({ homes: 7, producers: 4, guardians: 2, seed: 4 }).start('auction').to('BID');
  const c = new ControlScreen();
  const [cheat, , fair] = t.homes;
  assert.equal(t.say(cheat, { t: 'card', card: 'dirty' }), null);
  assert.equal(t.say(fair, { t: 'card', card: 'fair' }), null);
  t.next().next(); // the second evening: now tricks count
  assert.equal(t.say(cheat, { t: 'use', on: true }), null);
  const me = t.desk();
  assert.ok(!/dirty|armed|generator|trick/.test(JSON.stringify(me)), JSON.stringify(me).slice(0, 300));
  const all = Object.values(c.show(t.pub(), me)).join('');
  for (const p of [cheat, fair]) assert.equal((all.match(new RegExp(p.name, 'g')) || []).length > 0, true);
  while (t.g.phase !== 'HUNT') t.next();
  assert.ok(!/dirty|armed|generator/.test(JSON.stringify(t.desk())));
  assert.doesNotMatch(c.show(t.pub(), t.desk()).stage, new RegExp(`<b>${cheat.name}</b> (played|was the)`));
});
await check('too many dirty tricks: the card tells it with the result of that round, and the next round has its own text again', () => {
  for (const level of ORDER) {
    const t = new Table({ homes: 6, producers: 4, guardians: 1, seed: 3 }).start(level);
    const c = new ControlScreen();
    const crowd = [...t.homes, ...t.plants];
    const seen = [];
    for (let i = 0; t.g.phase !== 'HUNT'; i++) {
      assert.ok(i < 200, `stuck in ${t.g.phase}`);
      for (const p of crowd) { t.say(p, { t: 'card', card: 'dirty' }); t.say(p, { t: 'use', on: true }); }
      const pub = t.pub();
      const dark = c.show(pub, t.desk()).stage.includes('The lights went out!');
      const result = { market: 'CLEARING', trade: 'TRADE' }[level] === pub.phase || ['open', 'bill', 'result'].includes(pub.day && pub.day.stage);
      assert.ok(!dark || result, `${level} ${pub.phase} ${pub.day && pub.day.stage}: the text of this step is not there`);
      seen.push(dark);
      t.next();
    }
    assert.ok(seen.includes(true) && seen.includes(false), level);
  }
});
await check('the envelopes: closed until you ask, open for 8 seconds, with what a brick is really worth next to every number', () => {
  const t = new Table({ homes: 4, producers: 2, guardians: 1, seed: 6 }).start('auction').to('BID');
  const c = new ControlScreen();
  const worth = (p) => t.me(p).day.worth;
  const [low, high] = t.homes.slice(0, 2).sort((x, y) => worth(x) - worth(y));
  assert.equal(t.say(low, { t: 'act', kind: 'write', price: worth(low) - 20 }), null);
  assert.equal(t.say(high, { t: 'act', kind: 'write', price: worth(high) + 50 }), null); // more than it is worth to you: that is never possible
  let { stage } = c.show(t.pub(), t.desk());
  assert.ok(!stage.includes('class="ct-look"') && !stage.includes(`€${worth(high)}`));
  c.tap(c.find('desk:look'));
  ({ stage } = c.html);
  const list = [.../<ul class="ct-look">(.*?)<\/ul>/s.exec(stage)[1].matchAll(/<li class="(.*?)">(.*?)<\/li>/gs)].map(([, , x]) => text(x).replace(/^\S+ /, ''));
  assert.equal(list.length, t.day.all.length);
  const own = list.filter((x) => x.startsWith(`${low.name} `) || x.startsWith(`${high.name} `));
  assert.deepEqual(own, [`${high.name} €${worth(high)} worth €${worth(high)}`, `${low.name} €${worth(low) - 20} worth €${worth(low)}`], 'the best numbers first');
  assert.match(list[list.length - 1], /still writes/);
  c.wait(7000);
  c.show(t.pub(), t.desk());
  assert.ok(c.html.stage.includes('class="ct-look"'));
  c.wait(1500);
  c.show(t.pub(), t.desk());
  assert.ok(!c.html.stage.includes('class="ct-look"'), 'they close by themselves');
  c.tap(c.find('desk:look'));
  while (t.day.stage === 'write') t.next();
  c.show(t.pub(), t.desk());
  assert.equal(c.find('desk:look'), undefined, 'and when the envelopes are really open the button is gone');
});
await check('everybody is ready: the number is complete, and nobody is on the list', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
  const c = new ControlScreen();
  const people = [...t.homes, ...t.plants];
  people.forEach((p, i) => {
    const { stage } = c.show(t.pub(), t.desk());
    assert.match(stage, new RegExp(`<b>${i}<small> of 5</small></b> are ready`));
    for (const [k, q] of people.entries()) assert.equal(stage.includes(`<b>${q.name}</b>`), k >= i, `${q.name} after ${i}`);
    assert.equal(t.say(p, { t: 'lock', v: true }), null);
  });
  const { stage } = c.show(t.pub(), t.desk());
  assert.match(stage, /is-full"><b>5<small> of 5/);
  assert.ok(!stage.includes('ct-busy'));
});
await check('the big screen is not there: the desk says it at once', () => {
  const t = new Table().start('market');
  const c = new ControlScreen();
  assert.doesNotMatch(c.show(t.pub(), t.desk()).stage, /not connected/);
  assert.match(c.show(t.pub(), t.desk(0)).stage, /The big screen is not connected/);
});

console.log('the big screen without buttons');
await check('with a screen of the game master the class sees only the question. One press brings the buttons back, and they go away again', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 });
  const see = (remote) => { big.show({ ...t.pub(), remote }); return new Set(big.buttons().map((b) => b.act)); };
  const only = ['remote:here', 'demo:open', 'host:address', 'sound', 'mute'];
  for (const to of [() => {}, () => t.start(), () => t.next(), () => t.to('RESULTS'), () => t.press()]) {
    to();
    const [with_, without] = [see(null), see('on')];
    assert.ok(with_.has('next') && !with_.has('remote:here'), t.g.phase);
    for (const act of ['next', 'skip', 'pause', 'time', 'cycle', 'kick', 'setting', 'set', 'step', 'levels', 'robots', 'level', 'restart', 'reset', 'note', 'remote:stop']) assert.ok(!without.has(act), `${t.g.phase}: ${act} (allowed: ${only})`);
    assert.match(big.html.side, /is-ask/, 'the question for the class stays');
    big.tap(big.buttons().find((b) => b.act === 'remote:here'));
    assert.ok(big.buttons().some((b) => b.act === 'next'), 'the device is asleep, or its battery is empty');
    big.tap(big.buttons().find((b) => b.act === 'remote:here'));
    assert.ok(!big.buttons().some((b) => b.act === 'next'));
  }
  see(null);
});
await check('/screen/CODE asks to look, and never has a button of the game master', async () => {
  const eye = await BigScreen.open({ pathname: '/screen/TEST' });
  eye.GL.sent.length = 0;
  eye.GL.wire.onOpen();
  assert.deepEqual(plain(eye.GL.sent), [{ t: 'watch', code: 'TEST' }]);
  const t = new Table({ homes: 3, producers: 2, guardians: 1 });
  for (const to of [() => {}, () => t.start(), () => t.next(), () => t.to('RESULTS'), () => t.press()]) {
    to();
    eye.show(t.pub());
    assert.deepEqual(eye.errors, []);
    const acts = eye.buttons().map((b) => b.act).filter((a) => !/sound|mute|^floor:qr$/.test(a)); // a click on the QR code makes it bigger, only here
    assert.deepEqual(acts, [], t.g.phase);
  }
});
await check('the server and the screens know the same number of pages', () => {
  assert.equal(PAGES, big.GL.host.reveal.PAGES.length);
});
process.exit(process.exitCode || 0);
