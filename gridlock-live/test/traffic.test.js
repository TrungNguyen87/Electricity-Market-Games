// What goes from the server to the pages. A message holds only the parts of the state that changed, the page says which message it has, and a page
// that is slow gets the newest state instead of a queue of old ones. The pages in this test use the connection of the real pages.
import { check, assert } from './kit.js';
import { startServer, openRoom, until, sleep } from './net.js';

const server = await startServer();
const pages = [];
try {
  const host = await openRoom(server);
  const { code } = host;
  const roles = { Ann: 'HOUSEHOLD', Bob: 'HOUSEHOLD', Pam: 'PRODUCER', Gus: 'GUARDIAN' };
  const phones = await Promise.all(Object.entries(roles).map(([name, role]) => server.client(name).join(code, role)));
  // everybody has a second screen, with the connection of the real pages
  const second = [server.page('host 2'), ...phones.map((c) => server.page(c.name))];
  pages.push(...second);
  await Promise.all(second.map((p) => p.open()));
  second[0].send({ t: 'host:resume', code, hostToken: host.hostToken });
  await Promise.all(phones.map((c, i) => second[i + 1].join(code, roles[c.name], c.token)));
  await until(() => second.every((p) => p.pub), 'the second screens');

  // every state that somebody gets: when the server made it, and what was in it
  const pairs = [host, ...phones].map((plain, i) => {
    const pair = { plain, page: second[i], whole: new Map(), parts: new Map(), bytes: 0 };
    plain.onState = (pub, me) => pair.whole.set(pub.serverNow, { pub, me });
    pair.page.onState = (pub, me) => pair.parts.set(pub.serverNow, { pub, me });
    plain.ws.on('message', (data) => (pair.bytes += data.length));
    pair.page.bytes = 0;
    return pair;
  });
  /** Both screens of everybody had the same. A screen may have skipped a state, but not many. */
  const same = () => {
    for (const { plain, page, whole, parts } of pairs) {
      const both = [...parts].filter(([t]) => whole.has(t));
      for (const [t, state] of both) assert.deepEqual(state, whole.get(t), `${plain.name} sees something else on the second screen`);
      assert.ok(both.length >= whole.size * 0.8, `${plain.name}: ${both.length} of ${whole.size} states on the second screen`);
      assert.deepEqual([page.pub.stepKey, page.pub.phase, page.pub.players], [plain.pub.stepKey, plain.pub.phase, plain.pub.players]);
    }
  };
  const press = async () => {
    const seen = host.pub.stepKey;
    host.send({ t: 'h:next', seen });
    await until(() => host.pub.stepKey !== seen, `something new after ${seen}`);
  };
  const everybodyDoesSomething = (i) => {
    const slot = i % 4;
    for (const c of phones) {
      for (const m of [
        { t: 'card', card: ['fair', 'dirty', 'generator'][i % 3] }, { t: 'use', on: true }, { t: 'sched', ev0: slot, ev1: 1, laundry: slot }, { t: 'gas', slot, n: 1 }, { t: 'flag', slot },
        { t: 'act', kind: 'choose', n: 1 }, { t: 'act', kind: 'help', on: true }, { t: 'act', kind: 'write', price: 60 + i }, { t: 'act', kind: 'places', n: i },
      ]) c.send(m);
    }
  };

  console.log('from the server to the pages');
  await check('a whole game: a page that gets only what changed always has the same state as a page that gets everything', async () => {
    const seen = new Set();
    for (let i = 0; i < 110 && host.pub.phase !== 'FINAL'; i++) {
      seen.add(`${host.pub.level} ${host.pub.phase}`);
      if (host.pub.phase === 'RESULTS') {
        await until(() => phones.every((c) => c.pub.results), 'the results');
        for (const c of phones) assert.deepEqual(c.pub.results, { [c.id]: host.pub.results[c.id] }, 'a phone gets its own result');
      }
      everybodyDoesSomething(i);
      await press();
    }
    assert.equal(host.pub.phase, 'FINAL');
    assert.ok(seen.size >= 17, [...seen].join());
    await sleep(300);
    same();
  });
  await check('and that is less than half of the data for a phone, although here every state is a new step', () => {
    for (const { plain, page, bytes } of pairs.slice(1)) assert.ok(page.bytes < bytes / 2, `${plain.name}: ${page.bytes} instead of ${bytes}`);
  });
  await check('also after another level, the lobby, and a player who was removed and sits down again', async () => {
    host.send({ t: 'h:level', level: 'trade' });
    await until(() => host.pub.level === 'trade', 'the Fix-It Shop');
    await press(); // the day starts
    await until(() => second[1].pub.day, 'the day of the Fix-It Shop');
    host.send({ t: 'h:level', level: 'market' });
    await until(() => second[1].pub.level === 'market', 'the first level');
    assert.equal(second[1].pub.day, undefined, 'the day of the Fix-It Shop is gone');
    host.send({ t: 'h:replayRoles', level: 'balance' });
    await until(() => host.pub.phase === 'LOBBY', 'the lobby');
    host.send({ t: 'h:kick', id: phones[1].id });
    await until(() => second[2].errors.some((e) => e.gone), 'the kick');
    const old = second[2].id;
    second[2].send({ t: 'join', code, name: 'Bob', role: 'PRODUCER' }); // on the same line
    await until(() => second[2].id !== old && second[2].pub.players.some((p) => p.id === second[2].id && p.connected), 'Bob again');
    assert.equal(second[2].me.id, second[2].id);
    pairs.splice(2, 1);
    await sleep(300);
    same();
  });

  // one phone with a line that this test holds in its hand
  const slow = await server.client('Slo').open();
  const got = [];
  slow.ws.on('message', (data) => { const m = JSON.parse(data); if (m.t === 'state') got.push(m); });
  let robots = 0;
  const news = async (n) => { for (let i = 0; i < n; i++) { host.send({ t: 'h:setting', key: 'cpuHousehold', value: ++robots % 7 }); await sleep(170); } };
  await check('a client that never answers gets the whole state every time', async () => {
    await slow.join(code, 'HOUSEHOLD');
    await news(4);
    assert.ok(got.length >= 4);
    assert.ok(got.every((m, i) => m.all && m.n === i + 1 && m.pub.players && m.me.id === slow.id));
  });
  await check('a phone that stops answering has at most two states on their way, and then it gets the newest one', async () => {
    slow.send(String(got.length));
    await news(1);
    const before = got.length;
    slow.send(String(before));
    await news(6);
    assert.equal(got.length, before + 2, 'two on their way');
    assert.deepEqual(got.slice(-2).map((m) => [m.all, Object.keys(m.pub), Object.keys(m.me)]), Array(2).fill([false, ['serverNow', 'settings', 'seats'], []]), 'and only what changed');
    host.send({ t: 'h:setting', key: 'cpuHousehold', value: 7 });
    await sleep(200);
    slow.send(String(before + 1));
    await until(() => got.length === before + 3, 'the next state');
    assert.equal(got.at(-1).pub.settings.cpuHousehold, 7, 'the newest, and nothing in between');
    await sleep(300);
    assert.equal(got.length, before + 3);
  });
  await check('but the answer to what somebody does on that phone does not wait, and it says which message it answers', async () => {
    await news(2);
    const before = got.length;
    slow.send({ t: 'role', role: 'PRODUCER', k: 41 });
    await until(() => got.length === before + 1, 'the answer');
    assert.equal(got.at(-1).did, 41);
    assert.equal(got.at(-1).pub.players.find((p) => p.id === slow.id).role, 'PRODUCER');
    await news(3);
    assert.equal(got.length, before + 1, 'the news about others waits again');
    slow.send({ t: 'ping', k: 42 });
    await news(1);
    assert.equal(got.length, before + 1, 'also after a question that only tests the line');
    assert.ok(got.slice(0, 4).every((m) => m.did === 0));
  });
  await check('strange answers change nothing for anybody else', async () => {
    for (const x of ['999999999', '0', '-4', '1e9', ' 7', '', '7.5']) slow.send(x);
    await news(2);
    assert.ok(await server.alive());
    assert.equal(server.errors, '');
    assert.ok(second[1].pub.players.some((p) => p.name === 'Slo'));
  });
  await check('the phones get only the news that they show: the messages of the host', async () => {
    host.send({ t: 'h:note', text: 'Two more minutes' });
    await until(() => phones[0].pub.ticker.length && second[1].pub.ticker.length, 'the message');
    for (const c of [...phones.filter((x) => x !== phones[1]), second[1]]) assert.ok(c.pub.ticker.every((e) => e.kind === 'host'), c.name);
    assert.ok(host.pub.ticker.some((e) => e.kind !== 'host'), 'the big screen shows all of it');
  });
} catch (e) {
  process.exitCode = 1;
  console.error(`  ✗ ${e.stack}\n${server.errors.slice(0, 800)}`);
} finally {
  for (const p of pages) p.close();
  server.stop();
}
