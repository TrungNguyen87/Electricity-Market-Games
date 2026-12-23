// The separate screen of the game master (/control): which device gets it, what it may do, what only it can see, and what stands on it.
import { check, assert, Table, ORDER } from './kit.js';
import { startServer, openRoom, until, sleep } from './net.js';
import { People } from './people.js';
import { BigScreen, ControlScreen, Phone, problems } from './screens.js';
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
  await check('the bell rings: the button to the podium works from this screen too, and before the first result it says why not', async () => {
    const room = await openRoom(server);
    const master = await server.client('laptop').open();
    master.send({ t: 'host:resume', code: room.code, hostToken: room.hostToken, as: 'control' });
    await until(() => master.pub, 'the desk');
    const pupils = await Promise.all(['Ann', 'Ben', 'Cas', 'Dee'].map((name) => server.client(name).join(room.code)));
    pupils[0].send({ t: 'h:finish' }); // a student cannot do that
    master.send({ t: 'h:next', seen: master.pub.stepKey });
    await until(() => master.pub.phase === 'BRIEF', 'the first level');
    master.send({ t: 'h:finish' });
    await until(() => master.errors.some((e) => /First finish one level/.test(e.msg)), 'the answer');
    while (master.pub.phase !== 'RESULTS') {
      const { stepKey: seen } = master.pub;
      master.send({ t: 'h:skip', seen });
      await until(() => master.pub.stepKey !== seen, 'the next step');
    }
    master.send({ t: 'h:skip', seen: master.pub.stepKey });
    await until(() => master.pub.level === ORDER[1], 'the second level');
    pupils[0].send({ t: 'h:finish' });
    await sleep(200);
    assert.equal(master.pub.phase, 'BRIEF');
    master.send({ t: 'h:finish' });
    room.send({ t: 'h:finish' }); // both screens at the same moment: the second one is not a mistake
    await until(() => [room, master, ...pupils].every((c) => c.pub.phase === 'FINAL'), 'the podium on every screen');
    await sleep(150);
    assert.deepEqual([room.errors, master.errors.length, server.errors], [[], 1, '']);
    for (const c of [room, master, ...pupils]) c.ws.terminate();
  });
  await check('another class comes in: an empty table and a new code. All screens of the game master go along, and with the old code nobody can come in', async () => {
    const wall = await openRoom(server);
    const old = wall.code;
    const [laptop, tablet, eye] = await Promise.all(['laptop', 'tablet', 'second projector'].map((name) => server.client(name).open()));
    for (const c of [laptop, tablet]) c.send({ t: 'host:resume', code: old, hostToken: wall.hostToken, as: 'control' });
    eye.send({ t: 'watch', code: old });
    await until(() => laptop.pub && tablet.pub && eye.pub, 'all screens');
    const pupils = await Promise.all(['Ann', 'Ben', 'Cas', 'Dee'].map((name) => server.client(name).join(old)));
    for (const [key, value] of [['pace', 1.5], ['levels', ['market', 'race']]]) laptop.send({ t: 'h:setting', key, value });
    laptop.send({ t: 'h:next', seen: laptop.pub.stepKey });
    await until(() => pupils.every((c) => c.pub.phase === 'BRIEF'), 'the first level');
    pupils[3].ws.terminate(); // this phone is asleep, and so is the tablet
    tablet.ws.terminate();
    pupils[0].send({ t: 'h:class', code: old }); // a student cannot do that
    eye.send({ t: 'h:class', code: old });
    await sleep(200);
    assert.equal(wall.code, old);
    for (const c of [laptop, wall]) c.send({ t: 'h:class', code: old }); // both screens at the same moment
    await until(() => [wall, laptop, eye].every((c) => c.code !== old && c.pub.code === c.code && c.pub.phase === 'LOBBY'), 'the new room');
    await sleep(250);
    const { code: fresh } = wall;
    assert.deepEqual([laptop.code, eye.code, wall.pub.players, wall.pub.remote], [fresh, fresh, [], 'on'], 'one new code, and an empty table');
    assert.deepEqual([wall.pub.settings.pace, wall.pub.levels], [1.5, ['market', 'race']], 'the settings stay');
    for (const c of pupils.slice(0, 3)) assert.deepEqual(c.errors.map((e) => [e.title, e.over, e.gone, e.fatal]), [['The game is over', true, true, true]], c.name);
    // the phones of the class before: one that is still open, one that wakes up, and somebody who types the old code
    pupils[0].send({ t: 'role', role: 'GUARDIAN' });
    const late = await server.client('Dee').open();
    late.send({ t: 'join', code: old, name: 'Dee', token: pupils[3].token });
    await until(() => late.errors.length, 'the answer');
    assert.match(late.errors[0].msg, new RegExp(`No room "${old}"`));
    assert.deepEqual(wall.pub.players, []);
    // the tablet wakes up with the old code, and so does the computer of the big screen: their keys still fit
    const awake = await server.client('tablet').open();
    awake.send({ t: 'control:resume', code: old, key: tablet.key });
    const [second, stranger] = [await server.client('big screen').open(), await server.client('stranger').open()];
    second.send({ t: 'host:resume', code: old, hostToken: wall.hostToken });
    stranger.send({ t: 'host:resume', code: old, hostToken: 'x'.repeat(32) });
    stranger.send({ t: 'control:resume', code: old, key: 'x'.repeat(32) });
    stranger.send({ t: 'control:resume', code: fresh, key: '' });
    await until(() => awake.pub && second.pub && stranger.errors.length === 3, 'the answers');
    assert.deepEqual([awake.code, second.code, stranger.pub], [fresh, fresh, null]);
    // the new class plays, and the same screen leads the game
    const next = await Promise.all(['Eva', 'Fay', 'Gijs', 'Hugo'].map((name) => server.client(name).join(fresh)));
    await until(() => laptop.pub.players.length === 4, 'the new class');
    laptop.send({ t: 'h:next', seen: laptop.pub.stepKey });
    await until(() => next.every((c) => c.pub.phase === 'BRIEF' && c.me.bank === 1000), 'their first level');
    assert.equal(server.errors, '');
    for (const c of [wall, laptop, eye, awake, second, stranger, late, ...pupils.slice(0, 3), ...next]) c.ws.terminate();
  });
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

await check('another class: the page goes along to the new code, also in the address, so it finds the room again when somebody loads it once more', async () => {
  const c = start({ stored: OWN });
  c.server({ t: 'control:ok', code: 'TEST', key: 'mine' });
  c.server({ t: 'control:ok', code: 'WATT', key: 'mine' });
  assert.deepEqual([c.location.pathname, JSON.parse(c.stored.getItem('gl.control'))], ['/control/WATT', { code: 'WATT', key: 'mine' }]);
  const eye = await BigScreen.open({ pathname: '/screen/TEST', search: '?embed=1' });
  eye.GL.wire.onMessage({ t: 'watch:ok', code: 'WATT' });
  assert.deepEqual([eye.location.pathname + eye.location.search, eye.GL.hostApp.H.code], ['/screen/WATT?embed=1', 'WATT']);
  // the big screen keeps the address that the host chose for the phones
  const wall = await BigScreen.open({ stored: { 'gl.base': JSON.stringify({ code: 'TEST', url: 'https://power.example.com', own: false }) } });
  assert.equal(wall.GL.hostApp.H.joinUrl(), 'https://power.example.com/join/TEST');
  wall.GL.wire.onMessage({ t: 'host:ok', code: 'WATT', hostToken: 'x' });
  assert.equal(wall.GL.hostApp.H.joinUrl(), 'https://power.example.com/join/WATT');
  assert.deepEqual(JSON.parse(wall.stored.getItem('gl.host')), { code: 'WATT', token: 'x' });
});
await check('the practice room of /demo is not the room of /host', async () => {
  const demo = await BigScreen.open({ search: '?embed=1' });
  assert.deepEqual([demo.stored.getItem('gl.host'), JSON.parse(demo.stored.getItem('gl.host.demo'))], [null, { code: 'TEST', token: 'x' }]);
  const wall = await BigScreen.open({ in: false, stored: { 'gl.host.demo': JSON.stringify({ code: 'TEST', token: 'x' }) } });
  wall.GL.sent.length = 0;
  wall.GL.wire.onOpen();
  assert.deepEqual(plain(wall.GL.sent).map((m) => m.t), ['host:create']);
});

console.log('what stands on it');
const big = await BigScreen.open();
/** The question that lies on top of this page. */
const question = (screen) => screen.document.body.children.find((x) => x.id === 'gl-modal');
/** One card of the control screen. */
const part = (html, key) => (new RegExp(`<section class="[^"]*" data-key="${key}">[^]*?</section>`).exec(html) || [''])[0];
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
await check('one phone without a line has a name. All of them is the Wi-Fi, and the screen says what to do', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 4 }).start('auction').to('BID');
  const c = new ControlScreen();
  const says = () => text(c.show(t.pub(), t.desk()).stage);
  const people = [...t.g.players.values()];
  people[2].connected = false;
  assert.match(says(), new RegExp(`No connection: ${people[2].name}`));
  assert.doesNotMatch(says(), /Wi-Fi/);
  people.forEach((p) => { p.connected = false; });
  assert.match(says(), /Not one phone has a connection\. Look at the Wi-Fi\./);
  assert.doesNotMatch(says(), /The clock goes on|No connection:/, 'the first evening has no clock');
  t.next().next();
  assert.match(says(), /The clock goes on, so press Pause/);
  t.g.pause(true, t.now);
  assert.doesNotMatch(says(), /The clock goes on/);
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
    const now = part(stage, 'now');
    for (const [k, q] of people.entries()) assert.equal(now.includes(`<b>${q.name}</b>`), k >= i, `${q.name} after ${i}`);
    assert.equal(t.say(p, { t: 'lock', v: true }), null);
  });
  const { stage } = c.show(t.pub(), t.desk());
  assert.match(stage, /is-full"><b>5<small> of 5/);
  assert.ok(!stage.includes('ct-busy'));
});
await check('what the class sees stands on this screen too, in every step of every level: the game master never has to turn around', async () => {
  const wall = await BigScreen.open();
  const seen = {};
  const tipped = new Set();
  for (const seed of [1, 2]) {
    const t = new Table({ homes: 7, producers: 4, guardians: 2, seed });
    const people = new People(t.g, { seed, cards: { dirty: 0.5, generator: 0.1 } });
    const c = new ControlScreen();
    t.start();
    for (let i = 0; t.g.phase !== 'FINAL'; i++) {
      assert.ok(i < 9000, `stuck in ${t.g.phase}`);
      if (i % 5 === 4) t.press();
      for (let k = 0; k < 8; k++) { t.now += 150; people.step(t.now); t.g.tick(t.now); }
      const pub = t.pub();
      const { phase, page, day } = pub;
      const card = part(c.show(pub, t.desk()).stage, 'wall');
      const where = `${pub.level} ${phase} ${day ? day.stage : ''} ${page ?? ''}`;
      assert.deepEqual(c.errors, [], where);
      assert.deepEqual(problems(card, c.acts), [], where);
      wall.show(pub);
      wall.wait(20000); // the prices come one by one
      const there = text(Object.values(wall.show(pub)).join(' ')).replace(/\s+([.,:?!)])/g, '$1');
      const flat = text(card).replace(/\s+([.,:?!)])/g, '$1');
      const key = phase === 'RESULTS' ? `page ${page}` : `${phase} ${day && day.stage ? day.stage : ''}`.trim();
      const lines = [...card.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map((x) => text(x[1]).replace(/\s+([.,:?!)])/g, '$1'));
      if (['PLAN', 'CLEARING'].includes(phase)) for (const s of [0, 1, 2, 3]) assert.ok(flat.includes(`${c.GL.SLOTS[s]} €${pub.market.price[s]}`), `${where}: ${flat}`);
      if (phase === 'LIVE') { const [hz] = /[\d.]+ Hz/.exec(flat); assert.ok(there.includes(hz), `${where}: ${hz}`); }
      if (phase === 'HUNT') for (const x of pub.cards.tips) for (const n of x.names) assert.ok(flat.includes(n) && there.includes(n), `${where}: ${n}`);
      const last = pub.cards && pub.cards.rounds[pub.cards.rounds.length - 1];
      const tip = last && !['HUNT', 'RESULTS', 'FINAL'].includes(phase) && pub.cards.tips.find((x) => x.round === last.round);
      if (tip) {
        for (const n of tip.names) assert.ok(flat.includes(n), `${where}: the tip about ${n}`);
        assert.equal(flat.split('at least one of').length, 2, `${where}: the tip stands there once`);
        tipped.add(`${pub.level} ${phase}`);
      }
      if (phase === 'BID') assert.equal(day.stage === 'write', /dark/.test(flat), where);
      if (phase === 'RESULTS' && page !== null) { // the text to read aloud: word for word the same
        assert.ok(lines.length > 1, where);
        for (const line of lines) assert.ok(there.includes(line), `${where}: "${line}" is not on the big screen`);
      }
      seen[key] = Math.max(seen[key] || 0, flat.length);
    }
  }
  for (const key of ['BRIEF', 'PLAN', 'CLEARING', 'BID write', 'BID open', 'LIVE own', 'LIVE help', 'LIVE bill', 'TRADE', 'RACE forecast', 'RACE race', 'RACE result', 'HUNT', 'page 0', 'page 1', 'page 2', 'page 3']) {
    assert.ok(Object.entries(seen).some(([k, n]) => k.startsWith(key) && n > 40), `${key}: nothing about it (${Object.keys(seen).join(', ')})`);
  }
  for (const key of ['market CLEARING', 'auction BID', 'balance LIVE', 'trade TRADE', 'race RACE']) assert.ok(tipped.has(key), `${key}: no tip in this game (${[...tipped].join(', ')})`);
});
await check('somebody has not touched the phone for 20 seconds: the name is on the desk. Not at the start of a step, and not when it is half of the class', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 1 }).start('market').to('PLAN');
  const c = new ControlScreen({ beat: true });
  const people = [...t.homes, ...t.plants];
  const show = () => part(c.show(t.pub(), t.desk()).stage, 'now');
  const walk = () => text((/<p class="ct-idle">(.*?)<\/p>/.exec(show()) || ['', ''])[1]).replace(' :', ':');
  const [first, second, ...others] = people;
  for (const p of others) assert.equal(t.say(p, { t: 'lock', v: true }), null);
  assert.equal(walk(), '', 'everybody may read first');
  c.wait(21000);
  assert.equal(walk(), `🚶 Walk to ${first.name} and ${second.name}: no tap on those phones yet.`);
  assert.match(c.html.side, /no tap yet/);
  t.say(first, { t: 'lock', v: true });
  t.say(first, { t: 'lock', v: false }); // not ready, but busy with it
  assert.equal(walk(), `🚶 Walk to ${second.name}: no tap on that phone yet.`);
  t.next();
  assert.equal(walk(), '', 'a new step');
  const slow = new Table({ homes: 5, producers: 3, guardians: 1 }).start('market').to('PLAN');
  const d = new ControlScreen({ beat: true });
  d.show(slow.pub(), slow.desk());
  d.wait(60000);
  assert.ok(!d.show(slow.pub(), slow.desk()).stage.includes('ct-idle'), 'nobody has started: then it is not about one student');
});
await check('the lights go out in Rush Hour: the desk says that the cable was too hot, and not that it is cold again', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 2 }).start('race').to('RACE');
  while (t.day.round === 0) t.next();
  const c = new ControlScreen();
  while (t.day.stage !== 'race') t.next();
  t.day.heat = t.day.limit;
  while (t.day.stage === 'race') t.next(); // nobody helps
  assert.equal(t.day.stage, 'result');
  assert.ok(t.pub().day.result.dark);
  const now = text(part(c.show(t.pub(), t.desk()).stage, 'now'));
  assert.match(now, /The cable got too hot, and switched itself off/);
  assert.doesNotMatch(now, /The cable is at/);
});
await check('the class did not play The Broken Promise: then the briefing of The Fix-It Shop does not talk about it', () => {
  const c = new ControlScreen();
  const brief = (first) => {
    const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 4 }).start(first).to('RESULTS');
    t.g.jumpToLevel('trade', t.now);
    const say = text(part(c.show(t.pub(), t.desk()).stage, 'say'));
    assert.ok(text(big.show(t.pub()).side).includes(say.slice(20, 120)), 'the same text on the big screen');
    return say;
  };
  assert.match(brief('balance'), /Same promises, same problem/);
  assert.match(brief('auction'), /Yesterday the producers sold their power\. That is a promise/);
  assert.doesNotMatch(brief('auction'), /[Ss]ame problem/);
});
await check('Monday, and by chance everybody paid the same: no "from €90 to €90", and the card asks another question', () => {
  for (const same of [true, false]) {
    const t = new Table({ homes: 6, producers: 3 }).start('auction').to('BID');
    const write = (p, more) => assert.equal(t.say(p, { t: 'act', kind: 'write', ...more }), null);
    const worth = t.homes.map((p) => t.me(p).day.worth); // nobody can write more than that
    t.homes.forEach((p, i) => write(p, { price: same ? Math.min(...worth) : worth[i] }));
    t.plants.forEach((p) => write(p, { price: 40 }));
    t.guards.forEach((p) => write(p, { room: 1 }));
    t.next();
    const [r] = t.pub().day.rounds;
    assert.deepEqual([r.deals > 1, r.low === r.high], [true, same]);
    const { stage } = new ControlScreen().show(t.pub(), t.desk());
    assert.equal(/<b>€\d+<\/b> for every brick/.test(stage), same);
    assert.equal(/From <b>€\d+<\/b> to <b>€\d+<\/b>/.test(stage), !same);
    assert.match(stage, same ? /Who wrote too little\? And who would have paid more\?/ : /Who paid the most, and who the least/);
  }
});
await check('the button to the podium: grey until a level is ready, on both screens, and it asks first', () => {
  const t = new Table().start();
  const c = new ControlScreen();
  for (const [screen, show] of [[c, () => c.show(t.pub(), t.desk())], [big, () => big.show(t.pub())]]) {
    const button = () => screen.buttons().find((b) => b.act === 'finish');
    const t0 = t.g.level;
    show();
    assert.equal(!!button(), t.g.players.get(t.homes[0].id).scores.market !== undefined, t0);
  }
  t.to('RESULTS').next().to('BID');
  c.show(t.pub(), t.desk());
  assert.deepEqual(c.tap(c.find('finish')), [], 'first a question');
  assert.match(question(c).html, /Level 2 is not ready, so it does not count/);
  question(c).querySelector('#gl-modal-ok').onclick();
  assert.deepEqual(plain(c.GL.sent), [{ t: 'h:finish' }]);
  big.show(t.pub());
  assert.ok(big.buttons().some((b) => b.act === 'finish'));
  assert.ok(t.g.finish());
  const { stage } = big.show(t.pub());
  assert.deepEqual([...big.errors, ...problems(stage, big.acts)], []);
  assert.match(text(big.html.top), /L1 L2/);
  assert.equal((big.html.top.match(/class="done"/g) || []).length, 1, 'only Level 1 is done');
  assert.deepEqual(problems(Object.values(c.show(t.pub(), t.desk())).join(''), c.acts), []);
  for (const p of [...t.homes, ...t.plants, ...t.guards]) {
    const phone = new Phone();
    const html = phone.show(t.pub(), t.me(p));
    assert.deepEqual([...phone.errors, ...problems(html, phone.acts)], []);
    assert.match(text(html), / of 3 stars/, 'one level, three stars');
  }
});
await check('after the podium: one more level with the same money, or a new game with the same class, or with another one. On both screens', () => {
  const t = new Table().start();
  t.to('RESULTS').g.finish();
  const c = new ControlScreen();
  for (const [screen, show] of [[c, () => c.show(t.pub(), t.desk())], [big, () => big.show(t.pub())]]) {
    show();
    const levels = screen.buttons().filter((b) => b.act === 'level');
    assert.deepEqual(levels.map((b) => b.data.level), ORDER);
    assert.ok(levels.every((b) => !/is-on/.test(b.cls)), 'no level is on now');
    const answer = (value) => { question(screen).querySelectorAll('[data-choice]').find((b) => b.dataset.choice === value).onclick(); return plain(screen.GL.sent); };
    assert.deepEqual(screen.tap(levels[1]), [], 'first a question');
    assert.match(question(screen).html, /Jump to Level 2\?[^]*The money of finished levels is kept/);
    question(screen).querySelector('#gl-modal-cancel').onclick();
    screen.tap(levels[0]);
    assert.match(question(screen).html, /Play Level 1 again\?[^]*What everybody earned in this level is gone then/);
    question(screen).querySelector('#gl-modal-ok').onclick();
    assert.deepEqual(plain(screen.GL.sent), [{ t: 'h:level', level: 'market' }]);
    for (const [value, words] of [['h:reset', /The same class/], ['h:class', /Another class[^]*An empty table and a new code/]]) {
      assert.deepEqual(screen.tap(screen.buttons().find((b) => b.act === 'reset')), [], 'first a question');
      assert.match(question(screen).html, words);
      assert.equal(question(screen).querySelector('#gl-modal-ok'), null, 'only the two answers');
      assert.deepEqual(answer(value), [{ t: value, code: 'TEST' }]);
      assert.equal(question(screen), undefined);
    }
  }
  // everybody goes home: no alarm about phones and Wi-Fi any more
  for (const p of t.g.players.values()) p.connected = false;
  assert.doesNotMatch(c.show(t.pub(), t.desk()).stage, /connection/);
  t.g.jumpToLevel('race');
  assert.equal(t.me(t.homes[0]).bank, t.g.bankOf(t.g.players.get(t.homes[0].id)));
  assert.ok(Object.keys(t.g.players.get(t.homes[0].id).scores).length === 1, 'the money of Level 1 is still there');
});
await check('the lobby: most phones of the list are off, so another class comes in? Then there is a button for that', () => {
  const t = new Table({ homes: 4, producers: 3, guardians: 1 });
  const c = new ControlScreen();
  const off = (n) => [...t.g.players.values()].forEach((p, i) => { p.connected = i >= n; });
  const seen = () => { c.show(t.pub(), t.desk()); big.show(t.pub()); return [c, big].map((x) => !!x.buttons().find((b) => b.act === 'class')); };
  for (const [n, want] of [[0, false], [1, false], [3, false], [4, true], [8, true]]) {
    off(n);
    assert.deepEqual(seen(), [want, want], `${n} of 8 phones are off`);
  }
  for (const screen of [c, big]) {
    assert.deepEqual(screen.tap(screen.buttons().find((b) => b.act === 'class')), [], 'first a question');
    assert.match(question(screen).html, /Another class\?[^]*An? empty table|You get an empty table/);
    question(screen).querySelector('#gl-modal-ok').onclick();
    assert.deepEqual(plain(screen.GL.sent), [{ t: 'h:class', code: 'TEST' }]);
  }
  big.show({ ...t.pub(), remote: 'on' });
  assert.equal(big.buttons().find((b) => b.act === 'class'), undefined, 'the class does not have to read that');
  t.start();
  assert.deepEqual(seen(), [false, false], 'not during a game');
});
await check('the QR code as big as the screen, for who comes in late: from both screens, and the next step closes it', () => {
  const t = new Table().start().to('PLAN');
  const c = new ControlScreen();
  const code = () => /class="gl-modal hf-qr-ov"/.test(big.show(t.pub()).code);
  assert.equal(code(), false);
  for (const screen of [c, big]) {
    c.show(t.pub(), t.desk());
    const button = screen.buttons().find((b) => b.act === 'qr');
    assert.ok(button, 'on the big screen it is the address at the top');
    assert.deepEqual(plain(screen.tap(button)), [{ t: 'h:qr', v: true }]);
  }
  assert.match(c.html.more, /Show the QR code/);
  t.g.showCode(true);
  assert.equal(code(), true);
  assert.match(big.html.code, /src="\/api\/qr\?text=[^"]*TEST"/);
  assert.doesNotMatch(big.html.code, /new address/);
  c.show(t.pub(), t.desk());
  assert.match(c.html.stage, /On the big screen now[^]*The QR code, as big as the screen/);
  for (const b of c.buttons().filter((x) => x.act === 'qr')) assert.deepEqual([b.text, plain(c.tap(b))], ['📱 Close the QR code', [{ t: 'h:qr', v: false }]]);
  assert.deepEqual(plain(big.tap(big.buttons().find((b) => b.act === 'floor:qr'))), [{ t: 'h:qr', v: false }], 'or a click on the code itself');
  t.next();
  assert.equal(code(), false);
});
await check('the phones have a new address: the game waits, both screens say what everybody has to do, and who is back has the own seat', () => {
  const t = new Table({ homes: 4, producers: 3, guardians: 1 }).start('auction').to('BID').next().next().wait(500);
  const c = new ControlScreen();
  const people = [...t.g.players.values()];
  assert.ok(t.g.deadline, 'a clock runs');
  people[0].connected = false;
  t.g.newAddress(t.now);
  assert.deepEqual([t.g.paused, t.pub().qr, t.pub().moved], [false, false, 1], 'one phone was off: nobody else has to do anything');
  people.forEach((p, i) => (p.connected = i > 5));
  t.g.newAddress(t.now);
  assert.deepEqual([t.g.paused, t.pub().qr, t.pub().moved], [true, true, 6]);
  assert.match(big.show(t.pub()).code, /hf-qr-zoom is-moved[^]*The phones have a new address[^]*the same name/);
  assert.match(c.show(t.pub(), t.desk()).stage, /The phones have a new address[^]*the same name[^]*The game waits: press <b>Go on<\/b>/);
  assert.doesNotMatch(c.html.stage, /Look at the Wi-Fi/);
  assert.equal(t.g.lostSeat(` ${people[2].name.toUpperCase()}`), people[2]);
  assert.equal(t.g.lostSeat(people[7].name), undefined, 'nobody takes the seat of a phone that is on');
  assert.equal(t.g.lostSeat('Somebody else'), undefined);
  t.g.pause(false, t.now);
  assert.deepEqual([t.pub().qr, t.pub().moved], [false, 6], 'the game goes on, and who comes later still has a seat');
  // in the lobby these phones do not mean that another class comes in
  const l = new Table({ homes: 4, producers: 3, guardians: 1 });
  for (const p of l.g.players.values()) p.connected = false;
  const asks = () => [c, big].map((x) => (x === c ? c.show(l.pub(), l.desk()) : big.show(l.pub()), x.buttons().some((b) => b.act === 'class')));
  assert.deepEqual(asks(), [true, true]);
  l.g.newAddress(l.now);
  assert.deepEqual([l.pub().qr, ...asks()], [true, false, false]);
});
await check('a pause of a step without a clock: there is no time to change, on both screens', () => {
  const t = new Table().start('balance').to('LIVE').wait(300);
  const c = new ControlScreen();
  const see = () => { c.show(t.pub(), t.desk()); big.show(t.pub()); return [c, big].map((x) => x.buttons().filter((b) => b.act === 'time').length); };
  assert.equal(t.g.deadline, null);
  assert.deepEqual(see(), [0, 0]);
  t.g.pause(true, t.now);
  assert.deepEqual(see(), [0, 0]);
  t.g.pause(false, t.now);
  while (t.day.slot === 0) t.next();
  t.wait(300);
  assert.deepEqual([!!t.g.deadline, ...see()], [true, 2, 2]);
  t.g.pause(true, t.now);
  assert.deepEqual(see(), [2, 2], 'with a clock the time can change in a pause too');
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
    const phone = big.buttons().find((b) => b.act === 'demo:open'); // the game master explains with it in the lobby and in a briefing: there it has words
    assert.equal(/Show a phone/.test(phone.text), ['LOBBY', 'BRIEF'].includes(t.g.phase), t.g.phase);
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
