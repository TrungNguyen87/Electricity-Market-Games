// Clients that try to break the game, over real connections with a real server: nobody can crash it, cheat outside the rules, or see a secret.
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { check, assert, ORDER } from './kit.js';
import { startServer, openRoom, until, sleep } from './net.js';
import { BigScreen } from './screens.js';

const server = await startServer();
try {
  const host = await openRoom(server);
  const { code } = host;
  const sit = (name, role) => server.client(name).join(code, role);
  const [A, B, P, G] = await Promise.all([sit('Alice', 'HOUSEHOLD'), sit('Bob', 'HOUSEHOLD'), sit('Pam', 'PRODUCER'), sit('Gus', 'GUARDIAN')]);
  const phones = [A, B, P, G];
  const refused = (c, re) => until(() => c.errors.find((e) => re.test(e.msg)), `${c.name} to be refused with ${re}`);

  console.log('hostile clients: the lobby');
  await check('a very long name with html in it is cut to 16 letters without < > & " \' `', async () => {
    const X = await sit('<img src=x onerror=alert(1)>'.repeat(30), 'HOUSEHOLD');
    await until(() => host.pub.players.length === 5, 'the player');
    assert.ok(host.pub.players.every((p) => p.name.length <= 16 && !/[<>&"'`]/.test(p.name)));
    host.send({ t: 'h:kick', id: X.id });
    await until(() => X.errors.some((e) => e.fatal && e.gone), 'the kick');
  });
  await check('settings: only the ones that exist, and only sensible values', async () => {
    for (const key of ['constructor', '__proto__', 'toString', 'planSec']) host.send({ t: 'h:setting', key, value: 50 });
    host.send({ t: 'h:setting', key: 'pace', value: 99 });
    host.send({ t: 'h:setting', key: 'maxPlayers', value: 'ten' });
    host.send({ t: 'h:setting', key: 'cpuHousehold', value: 7.4 });
    await until(() => host.pub.settings.cpuHousehold === 7, 'the settings');
    assert.deepEqual(Object.keys(host.pub.settings).sort(), ['allHomes', 'auto', 'cards', 'cpuGuardian', 'cpuHousehold', 'cpuProducer', 'levels', 'maxPlayers', 'pace', 'robots']);
    assert.equal(host.pub.settings.pace, 2);
    assert.equal(host.pub.settings.maxPlayers, 4, 'the smallest room has four chairs');
    // + and − send a step. Ten quick clicks are ten, also when the big screen has not seen an answer yet, and they stop at the border
    for (let i = 0; i < 10; i++) host.send({ t: 'h:setting', key: 'cpuHousehold', by: -1 });
    for (let i = 0; i < 5; i++) host.send({ t: 'h:setting', key: 'cpuProducer', by: 1 });
    await until(() => host.pub.settings.cpuHousehold === 0 && host.pub.settings.cpuProducer === 5, 'the clicks');
    for (const [key, value] of [['pace', 1], ['maxPlayers', 30], ['cpuProducer', 0]]) host.send({ t: 'h:setting', key, value });
    await until(() => host.pub.settings.cpuProducer === 0 && host.pub.settings.maxPlayers === 30, 'the old settings');
  });
  await check('the levels of today: only levels that exist, always in the order of play, and never none', async () => {
    const levels = (value) => host.send({ t: 'h:setting', key: 'levels', value });
    levels(['race', 'market', 'race', 'cable', '__proto__', 7]);
    await until(() => host.pub.levels.length === 2, 'two levels');
    assert.deepEqual([host.pub.levels, host.pub.settings.levels], [['market', 'race'], ['market', 'race']]);
    for (const x of [[], null, 'race', { 0: 'race' }, ['x'], 7]) levels(x);
    await sleep(300);
    assert.deepEqual(host.pub.levels, ['market', 'race'], 'nonsense changes nothing');
    levels(ORDER);
    await until(() => host.pub.levels.length === ORDER.length, 'all levels');
  });
  await check('with fewer than four people the game does not start, until the host fills the empty chairs with robots', async () => {
    const room = await openRoom(server);
    room.send({ t: 'h:next' });
    await until(() => room.errors.some((e) => /^4 more players needed/.test(e.msg)), 'the answer');
    for (const name of ['Ali', 'Bea', 'Cas']) await server.client(name).join(room.code);
    await until(() => room.pub.missing === 1, 'three people');
    room.send({ t: 'h:next' });
    await until(() => room.errors.some((e) => /^1 more player needed/.test(e.msg)), 'the answer');
    assert.equal(room.pub.phase, 'LOBBY');
    room.send({ t: 'h:setting', key: 'robots', value: true });
    room.send({ t: 'h:next' });
    await until(() => room.pub.phase === 'BRIEF', 'the first level');
    assert.ok(room.pub.actors.filter((a) => !a.human).length >= 3);
  });
  await check('a room that does not exist, and a host with the wrong key', async () => {
    const stray = await server.client('stray').open();
    stray.send({ t: 'join', code: 'ZZZZ', name: 'x' });
    await until(() => stray.errors.some((e) => e.fatal), 'the refusal');
    const thief = await server.client('thief').open();
    thief.send({ t: 'host:resume', code, hostToken: 'nope' });
    await until(() => thief.errors.some((e) => e.fatal), 'the refusal');
    assert.equal(thief.pub, null);
  });

  await check('tapping Join twice gives one seat, and the seat is empty when that phone leaves', async () => {
    const J = await server.client('Joy').open();
    for (let i = 0; i < 3; i++) J.send({ t: 'join', code, name: 'Joy' });
    const joys = () => host.pub.players.filter((p) => /^Joy/.test(p.name));
    await until(() => joys().length, 'Joy');
    await sleep(200);
    assert.deepEqual(joys().map((p) => [p.name, p.connected]), [['Joy', true]]);
    J.send('1'); // "I have state number 1"
    J.ws.close();
    await until(() => joys()[0].connected === false, 'the empty seat');
    host.send({ t: 'h:kick', id: J.id });
    await until(() => !joys().length, 'the kick');
  });
  await check('the answer to Join never arrives: the phone asks again on a new line and gets the same seat, also in a full room', async () => {
    const full = host.pub.players.length + 1;
    host.send({ t: 'h:setting', key: 'maxPlayers', value: full });
    await until(() => host.pub.settings.maxPlayers === full, 'the setting');
    const zoes = () => host.pub.players.filter((p) => /^Zoe/.test(p.name));
    const ask = { t: 'join', code, name: 'Zoe', role: 'HOUSEHOLD', page: 'the page of Zoe' }; // without a token: that was in the answer
    const old = await server.client('Zoe').open();
    old.send(ask);
    await until(() => zoes().length, 'the seat');
    const line = await server.client('Zoe').open();
    line.send(ask);
    await until(() => line.me, 'the answer');
    assert.equal(line.token, old.token);
    assert.deepEqual(zoes().map((p) => [p.name, p.connected]), [['Zoe', true]]);
    line.send({ t: 'role', role: 'PRODUCER' });
    await until(() => zoes()[0].role === 'PRODUCER', 'the other role');
    old.send({ t: 'role', role: 'GUARDIAN' }); // a tap from before, that comes in now
    await sleep(300);
    assert.equal(zoes()[0].role, 'PRODUCER', 'what the old line still says is too late');
    old.ws.close();
    await sleep(300);
    assert.equal(zoes()[0].connected, true, 'and the old line takes nothing away');
    const other = await server.client('Yan').open();
    for (const page of ['another page', undefined, '', 'short', 7]) other.send({ ...ask, name: 'Yan', page });
    await until(() => other.errors.filter((e) => /full/.test(e.msg)).length === 5, 'nobody else gets this seat');
    assert.ok(![...A.raw, ...line.raw, ...host.raw].some((text) => text.includes(ask.page)), 'only the page itself knows its number');
    host.send({ t: 'h:setting', key: 'maxPlayers', value: 30 });
    host.send({ t: 'h:kick', id: line.id });
    await until(() => !zoes().length && host.pub.settings.maxPlayers === 30, 'the kick');
  });
  await check('a "Join" that stood still on the old line, and comes in when the phone is on a new line: the new line keeps the seat', async () => {
    const ask = { t: 'join', code, name: 'Uma', role: 'HOUSEHOLD', page: 'the page of Uma' };
    const [old, older] = [await server.client('Uma').open(), await server.client('Uma').open()];
    const line = await server.client('Uma').open();
    line.send(ask);
    await until(() => line.me, 'the seat');
    old.send(ask);
    old.ws.close();
    older.send({ ...ask, token: line.token });
    await sleep(300);
    line.send({ t: 'role', role: 'PRODUCER' });
    await until(() => line.me.role === 'PRODUCER', 'the phone to hear the answer');
    assert.deepEqual(host.pub.players.filter((p) => /^Uma/.test(p.name)).map((p) => [p.name, p.connected]), [['Uma', true]]);
    host.send({ t: 'h:kick', id: line.id });
    await until(() => line.errors.some((e) => e.gone), 'the kick');
  });
  await check('loading the page again while "Join" hangs gives no second seat, also when the level has started in between', async () => {
    const room = await openRoom(server);
    const seats = () => room.pub.players.map((p) => [p.name, p.connected, p.pending]);
    const hangs = async (page) => {
      const phone = await server.client('Kim').open();
      phone.send({ t: 'join', code: room.code, name: 'Kim', page }); // it never says that it has an answer
      await until(() => seats().length && phone.id, 'the seat');
      return phone;
    };
    (await hangs('page one of Kim')).ws.close();
    await until(() => !seats().length, 'an empty lobby');
    const phone = await hangs('page two of Kim');
    room.send({ t: 'h:setting', key: 'robots', value: true });
    room.send({ t: 'h:next' });
    await until(() => room.pub.phase === 'BRIEF', 'the first level');
    phone.ws.close();
    await until(() => !seats()[0][1], 'the empty seat');
    const stranger = await server.client('Kim 3').join(room.code);
    assert.notEqual(stranger.id, phone.id, 'somebody with another name gets another seat');
    const again = await server.client('Kim').join(room.code);
    assert.equal(again.id, phone.id);
    assert.deepEqual(seats(), [['Kim', true, false], ['Kim 3', true, true]], 'and plays right away');
    again.send('1');
    again.ws.close();
    await until(() => !seats()[0][1], 'the empty seat');
    const thief = await server.client('Kim').join(room.code);
    assert.notEqual(thief.id, phone.id, 'a seat that a phone has shown belongs to that phone');
    // removed by the host, and then again on the same line: this phone has answered before, but it never showed the new seat
    const lou = await server.client('Lou').join(room.code);
    lou.send('1');
    const seen = lou.id;
    room.send({ t: 'h:kick', id: seen });
    await until(() => lou.errors.some((e) => e.gone), 'the kick');
    lou.send({ t: 'join', code: room.code, name: 'Lou' });
    await until(() => lou.id !== seen && seats().some(([name]) => name === 'Lou'), 'the new seat');
    lou.ws.close();
    await until(() => !seats().some(([name]) => name === 'Lou'), 'the seat to go away');
  });
  await check('a phone that opens its own room leaves this one, and hears nothing more from it', async () => {
    const X = await sit('Xavi', 'HOUSEHOLD');
    X.send('1');
    X.send({ t: 'host:create' });
    await until(() => X.code && X.code !== code, 'the other room');
    await until(() => host.pub.players.find((p) => p.id === X.id).connected === false, 'the empty seat');
    X.raw.length = 0;
    host.send({ t: 'h:kick', id: X.id });
    await until(() => !host.pub.players.some((p) => p.id === X.id), 'the kick');
    await sleep(200);
    assert.ok(!X.raw.some((text) => text.includes(`"code":"${code}"`)), 'news from the old room');
  });
  await check('the page for one person (/demo) needs only two phones: robots take the empty chairs', async () => {
    const [, address] = /<iframe id="f-host" src="([^"]+)"/.exec(fs.readFileSync(new URL('../public/demo.html', import.meta.url), 'utf8'));
    for (const [search, robots, missing] of [['', false, 3], [address.slice(address.indexOf('?')), true, 0]]) {
      const page = await BigScreen.open({ search, in: false });
      page.GL.wire.onOpen();
      const ask = page.GL.sent.find((m) => m.t === 'host:create');
      assert.equal(ask.robots, robots, search);
      const alone = await server.client('alone').open();
      alone.send(ask);
      await until(() => alone.code && alone.pub, 'the room');
      await server.client('Sanne').join(alone.code, 'HOUSEHOLD');
      await until(() => alone.pub.players.length === 1, 'the first phone');
      assert.equal(alone.pub.missing, missing);
      alone.send({ t: 'h:next', seen: alone.pub.stepKey });
      await until(() => (missing ? alone.errors.length : alone.pub.phase === 'BRIEF'), 'the answer');
    }
  });
  await check('a double click on the big button is one step', async () => {
    const seen = host.pub.stepKey;
    for (let i = 0; i < 3; i++) host.send({ t: 'h:next', seen });
    await until(() => host.pub.phase !== 'LOBBY', 'the briefing');
    await sleep(200);
    assert.equal(host.pub.phase, 'BRIEF');
  });
  host.send({ t: 'h:next' });
  await until(() => phones.every((c) => c.pub.phase === 'PLAN'), 'the first day');

  console.log('hostile clients: during the game');
  await check('a phone cannot press the buttons of the host', async () => {
    for (const m of [{ t: 'h:next' }, { t: 'h:reset' }, { t: 'h:pause', v: true }, { t: 'h:level', level: 'race' }, { t: 'h:kick', id: B.id }, { t: 'h:note', text: 'HACK' }, { t: 'h:setting', key: 'auto', value: true }, { t: 'h:role', id: B.id, role: 'GUARDIAN' }]) A.send(m);
    await sleep(350);
    assert.equal(host.pub.phase, 'PLAN');
    assert.equal(host.pub.level, 'market');
    assert.equal(host.pub.paused, false);
    assert.equal(host.pub.settings.auto, false);
    assert.ok(host.pub.players.some((p) => p.id === B.id && p.role === 'HOUSEHOLD'));
    assert.ok(!host.pub.ticker.some((e) => e.text === 'HACK'));
  });
  await check('a message that is far too big closes only that one connection', async () => {
    const C = await sit('Carl', 'HOUSEHOLD');
    C.send(JSON.stringify({ t: 'sched', ev0: 1, ev1: 2, laundry: 0, bat: new Array(5000).fill(1) }));
    await until(() => C.closed !== null, 'the connection to close');
    assert.equal(C.closed, 1009);
    assert.ok(await server.alive(), server.errors);
    assert.ok([host, ...phones].every((c) => c.closed === null));
  });
  await check('a connection that keeps asking "are you there?" and never reads the answers is closed, before the answers fill the memory', async () => {
    const line = net.connect(server.port, '127.0.0.1');
    let closed = false;
    line.on('error', () => {}).on('close', () => (closed = true));
    line.write('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
    await new Promise((done) => line.once('data', done));
    line.pause();
    const pings = Buffer.concat(Array(2000).fill(Buffer.from([0x89, 0xfd, 0, 0, 0, 0, ...Array(125).fill(65)])));
    for (let i = 0; i < 50 && !closed; i++) {
      line.write(pings);
      await sleep(20);
    }
    line.destroy();
    assert.ok(closed, 'the installed package "ws" is too old (before 8.23.0): run npm install');
    assert.ok(await server.alive(), server.errors);
    assert.ok([host, ...phones].every((c) => c.closed === null));
  });
  await check('nonsense in every message: no server error, and the plan stays a real plan', async () => {
    const bat = ['1111', { 0: 1, length: 4 }, [null, null, null, null], [[1], [1], [1], [1]], ['1', '-1', '1', '-1'], [1, 1, 1], [-1e9, 1e9, 0.4, -0.4]];
    const list = [
      ...bat.map((x) => ({ t: 'sched', ev0: 2, ev1: 0, laundry: 3, bat: x })), { t: 'sched', ev0: [1], ev1: {}, laundry: { a: 1 } }, { t: 'sched', ev0: null, ev1: null, laundry: null }, { t: 'sched' },
      { t: 'hems', on: 'yes', strategy: '__proto__' }, { t: 'gas', slot: 9, n: -4 }, { t: 'flag', slot: 'x' }, { t: 'act' }, { t: 'act', kind: 'constructor' }, { t: 'card', card: 'joker' }, { t: 'use', on: 1 }, { t: 'point', id: { a: 1 } }, { t: 'inspect', id: null }, { t: 'toString' }, { t: 'role', role: 'KING' },
      '{"t":"sched","ev0":1e999,"ev1":-1e999,"laundry":1e999,"bat":[1e999,-1e999,1e999,-1e999]}', `{"t":"sched","ev0":1,"ev1":2,"laundry":0,"bat":${'['.repeat(400)}${']'.repeat(400)}}`,
      '{"t":"sched","ev0":1,"ev1":2,"laundry":0,"__proto__":{"bat":[1,1,1,1]}}', 'not json', '[1,2,3]', 'null', '{"t":{"a":1}}', Buffer.from([0, 1, 2, 3, 255]),
    ];
    for (const m of list) {
      B.send(m);
      await sleep(12); // slower than the flood protection
    }
    await sleep(300);
    assert.ok(await server.alive(), server.errors);
    assert.equal(server.errors, '');
    assert.equal(B.closed, null, 'small nonsense does not cost you your seat');
    assert.ok(!B.errors.some((e) => /Server error/.test(e.msg)));
    assert.ok(B.me.plan.grid.every((x) => Number.isInteger(x) && x >= 0 && x <= 3) && B.me.plan.soc.every((x) => x >= 0 && x <= 2), JSON.stringify(B.me.plan));
    assert.equal(B.me.role, 'HOUSEHOLD');
  });
  await check('a flood of messages is thrown away, and nobody else notices', async () => {
    for (let i = 0; i < 600; i++) B.send({ t: 'sched', ev0: i % 4, ev1: 0, laundry: 1 });
    A.send({ t: 'sched', ev0: 1, ev1: 2, laundry: 0, bat: [0, 0, 0, -1] });
    await until(() => A.me.sched.laundry === 0, 'the plan of Alice', 1500);
    assert.ok(await server.alive());
    await sleep(500);
  });
  await check('messages of the host: at most 140 letters', async () => {
    host.send({ t: 'h:note', text: 'x'.repeat(500) });
    await until(() => host.pub.ticker.some((e) => e.kind === 'host'), 'the message');
    assert.ok(host.pub.ticker.filter((e) => e.kind === 'host').every((e) => e.text.length <= 140));
  });

  console.log('secrets');
  await check('no phone gets the plan or the key of somebody else', async () => {
    const plan = JSON.stringify(A.me.sched);
    for (const c of phones) {
      assert.equal(c.pub.plans, undefined, `${c.name} got the plans of all homes`);
      for (const text of c.raw) {
        for (const o of phones) if (o !== c) assert.ok(!text.includes(o.token), `${c.name} got the key of ${o.name}`);
        if (c !== A) assert.ok(!text.includes(plan), `${c.name} got the plan of Alice`);
      }
    }
    assert.ok(host.pub.plans.hh.some((h) => h.id === A.id), 'the big screen shows all plans');
  });
  await check('nobody can see who has which secret card: not on another phone, and not on the big screen', async () => {
    host.send({ t: 'h:next' });
    await until(() => host.pub.phase === 'CLEARING', 'the bill of day 1');
    A.send({ t: 'card', card: 'dirty' });
    await until(() => A.me.cards.card === 'dirty' && host.pub.cards.chosen >= 1, 'the card');
    host.send({ t: 'h:next' });
    await until(() => A.pub.phase === 'PLAN' && A.pub.dayNo === 1, 'day 2');
    for (const c of [host, B, P, G]) c.raw.length = 0;
    A.send({ t: 'use', on: true });
    await until(() => A.me.cards.armed, 'the trick');
    B.send({ t: 'sched', ev0: 1, ev1: 0, laundry: 1 }); // something else happens, so everybody gets news
    await sleep(500);
    for (const c of [host, B, P, G]) {
      assert.ok(c.raw.length, `${c.name} got no news`);
      for (const text of c.raw) {
        assert.ok(!text.includes('"dirty"') && !text.includes('"armed":true'), `${c.name} can see a dirty card: ${text.slice(0, 300)}`);
        const { pub } = JSON.parse(text);
        if (pub) assert.deepEqual(Object.keys(pub.players.find((p) => p.id === A.id)).filter((k) => /card|trick/.test(k)), []);
      }
    }
  });

  console.log('people who come and go');
  await check('a late player waits for the next level, and a removed player is out', async () => {
    const late = await sit('Late', 'HOUSEHOLD');
    assert.equal(late.me.pending, true);
    late.send({ t: 'sched', ev0: 1, ev1: 2, laundry: 0 });
    await refused(late, /next level/);
    host.send({ t: 'h:kick', id: P.id });
    await until(() => P.errors.some((e) => e.fatal && e.gone), 'the kick');
    await until(() => host.pub.actors.find((a) => a.id === P.id).human === false, 'a robot in the empty seat');
    P.send({ t: 'gas', slot: 1, n: 1 });
    await sleep(150);
    assert.ok(await server.alive());
  });
  await check('after the bill the plan cannot change any more, and the news has rising numbers', async () => {
    host.send({ t: 'h:next' });
    await until(() => A.pub.phase === 'CLEARING', 'the bill of day 2');
    const before = JSON.stringify(A.me.sched);
    A.send({ t: 'sched', ev0: 0, ev1: 1, laundry: 2 });
    await refused(A, /^Not now$/);
    assert.equal(JSON.stringify(A.me.sched), before);
    const ids = host.pub.ticker.map((e) => e.id);
    assert.ok(ids.every((x, i) => Number.isInteger(x) && (i === 0 || x < ids[i - 1])), ids.join());
  });
  await check('back to the lobby for other roles, and the same level again', async () => {
    host.send({ t: 'h:replayRoles', level: 'market' });
    await until(() => host.pub.phase === 'LOBBY' && host.pub.replayLevel === 'market', 'the lobby');
    G.send({ t: 'role', role: 'HOUSEHOLD' });
    await until(() => G.me.role === 'HOUSEHOLD', 'the other role');
    host.send({ t: 'h:next' });
    await until(() => host.pub.phase === 'BRIEF' && host.pub.level === 'market', 'the briefing');
  });
  await check('and the server never complained', async () => {
    assert.ok(await server.alive());
    assert.equal(server.errors, '');
  });
} catch (e) {
  process.exitCode = 1;
  console.error(`  ✗ ${e.stack}\n${server.errors.slice(0, 800)}`);
} finally {
  server.stop();
}

// server.ts in the root of the repository: `npm run dev` over there, and Google AI Studio. Node runs TypeScript by itself since version 22.18.
const start = fileURLToPath(new URL('../../server.ts', import.meta.url));
if (fs.existsSync(start) && process.features.typescript) {
  console.log('the start in the root of the repository');
  await check('it is the same game, and on a computer / opens the demo page', async () => {
    const root = await startServer({}, start);
    try {
      const { code } = await openRoom(root);
      const P = await root.client('Pia').join(code, 'PRODUCER');
      assert.equal(P.me.role, 'PRODUCER');
      const file = (name) => fs.readFileSync(new URL(`../public/${name}.html`, import.meta.url), 'utf8');
      const page = async (url, device) => (await root.get(url, { headers: { 'user-agent': device } })).text();
      assert.equal(await page('/', 'Windows NT 10.0'), file('demo'));
      for (const url of ['/?sim=1&embed=1', '/?room=ABCD', '/join/ABCD']) assert.equal(await page(url, 'Windows NT 10.0'), file('index'), url);
      assert.equal(await page('/', 'iPhone'), file('index'));
      assert.equal(await page('/host', 'Windows NT 10.0'), file('host'));
      for (const url of ['/bundle/host.js', '/bundle/player.css', '/engine/engine.js']) assert.equal((await root.get(url)).status, 200, url);
      assert.equal((await root.get('//')).status, 500, 'a crazy address does not stop the server');
      assert.ok(await root.alive(), root.errors);
    } finally {
      root.stop();
    }
  });
}
