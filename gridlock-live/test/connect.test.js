// The line between a phone and the server (GL.connect in public/js/common.js), with a clock and a network that this test controls: phones that
// are locked, walk to another Wi-Fi point or lose the server must never keep showing an old game.
import fs from 'node:fs';
import vm from 'node:vm';
import { check, assert } from './kit.js';

const CODE = fs.readFileSync(new URL('../public/js/common.js', import.meta.url), 'utf8');

/** A page with one line to a server. net = { up: the server answers, reach: new lines work, slow: how long a question and its answer take }. */
function page() {
  const w = { now: 1e6, timers: new Map(), lines: [], net: { up: true, reach: true }, log: [], on: {} };
  let id = 0;
  const later = (fn, ms, every) => { w.timers.set(++id, { at: w.now + Math.max(1, ms || 0), fn, every }); return id; };
  class Line {
    constructor() {
      Object.assign(this, { readyState: 0, dead: false, sent: [] });
      w.lines.push(this);
      if (w.net.reach) later(() => { if (this.readyState === 0) { this.readyState = 1; this.onopen(); } }, 20);
    }

    send(text) {
      this.sent.push(JSON.parse(text));
      if (w.net.up && !this.dead) later(() => this.say({ t: 'pong', now: w.now }), w.net.slow || 30);
    }

    say(m) { this.onmessage({ data: JSON.stringify(m) }); }

    close() { this.readyState = 3; }
  }
  const document = { hidden: false, body: null, addEventListener: (type, fn) => (w.on[type] = w.on[type] || []).push(fn) };
  const window = { addEventListener: document.addEventListener };
  const sandbox = {
    window, document, location: { search: '', protocol: 'http:', host: 'x' }, navigator: {}, URLSearchParams, WebSocket: Line, console,
    Date: { now: () => w.now }, setTimeout: (fn, ms) => later(fn, ms), clearTimeout: (t) => void w.timers.delete(t), setInterval: (fn, ms) => later(fn, ms, ms), clearInterval: (t) => void w.timers.delete(t),
  };
  vm.runInContext(CODE, vm.createContext(sandbox));
  w.got = [];
  w.api = window.GL.connect({ onStatus: (s) => w.log.push(s), onOpen: () => w.log.push('hello'), onMessage: (m) => { w.log.push(m.t); w.got.push(m); if (w.onMessage) w.onMessage(m); } });
  /** Time goes by. */
  w.wait = (ms) => {
    const end = w.now + ms;
    for (let n = 0; n < 1e5; n++) {
      const next = [...w.timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [key, t] = next;
      w.now = Math.max(w.now, t.at);
      if (t.every) t.at += t.every;
      else w.timers.delete(key);
      t.fn();
    }
    w.now = end;
    return w;
  };
  /** The page stands still, like the page of a locked phone, and then everything that was due happens at once. */
  w.sleep = (ms) => { w.now += ms; return w; };
  w.fire = (type) => { for (const fn of w.on[type] || []) fn(); return w; };
  Object.defineProperty(w, 'open', { get: () => w.lines.filter((l) => l.readyState < 2).length });
  Object.defineProperty(w, 'line', { get: () => w.lines[w.lines.length - 1] });
  w.wait(100);
  return w;
}

console.log('the line between a phone and the server');
await check('a good line stays as it is for an hour', () => {
  const w = page().wait(3600000);
  assert.equal(w.lines.length, 1);
  assert.equal(w.log.filter((x) => x === 'offline').length, 0);
});
await check('a line that dies without a goodbye: a new one within a quarter of a minute, and the phone says that it is reconnecting', () => {
  const w = page().wait(3000);
  w.line.dead = true;
  w.wait(15000);
  assert.equal(w.lines.length, 2);
  assert.deepEqual(w.log.filter((x) => x !== 'pong'), ['online', 'hello', 'offline', 'online', 'hello']);
  assert.equal(w.open, 1, 'the old line is hung up');
});
await check('a very slow line is not a dead line: six seconds for a question and its answer', () => {
  const w = page();
  w.net.slow = 6000;
  w.wait(3600000);
  assert.equal(w.lines.length, 1);
});
await check('a phone that was locked finds out within three seconds after somebody unlocks it, or when the network is back', () => {
  for (const type of ['visibilitychange', 'online', 'pageshow']) {
    for (const locked of [0, 3000, 60000, 600000]) { // after a few seconds the ordinary question of the page is late as well
      const w = page().wait(5000);
      w.line.dead = true;
      w.sleep(locked).fire(type).wait(3200);
      assert.equal(w.lines.length, 2, `${type}, locked for ${locked / 1000} s`);
      assert.equal(w.log.pop(), 'hello', type);
    }
  }
});
await check('waking up with a good line changes nothing, also when the page itself stood still for ten minutes', () => {
  const w = page().wait(8000); // a question is on its way
  w.sleep(600000).fire('visibilitychange').wait(20000);
  assert.equal(w.lines.length, 1);
  assert.ok(!w.log.includes('offline'));
});
await check('a line that the phone closed while it was locked: the new one does not wait', () => {
  const w = page().wait(1000);
  w.net.reach = false;
  w.line.readyState = 3;
  w.line.onclose();
  w.wait(60000); // trying again and again, with more and more time in between
  const before = w.lines.length;
  assert.ok(before > 5 && before < 14, `${before} lines in a minute`);
  assert.equal(w.open <= 1, true, 'never two at the same time');
  assert.equal(w.api.send({ t: 'lock' }), false, 'nothing goes away now, and the page can say so');
  w.net.reach = true;
  w.line.readyState = 3;
  w.fire('visibilitychange').wait(50);
  assert.equal(w.log.pop(), 'hello');
  assert.ok(w.api.send({ t: 'lock' }));
});
await check('every message of the page has a number, and the page knows which of them are in the state on the screen, also after a new line', () => {
  const w = page();
  const state = (n, did) => w.line.say({ t: 'state', n, did, all: n === 1, pub: { serverNow: n }, me: {} });
  const [first, second] = [w.api.send({ t: 'gas', n: 1 }), w.api.send({ t: 'gas', n: 2 })];
  assert.deepEqual(w.line.sent.filter((x) => x.t === 'gas').map((x) => [x.n, x.k]), [[1, first], [2, second]]);
  const done = () => [w.api.done(first), w.api.done(second)];
  assert.deepEqual(done(), [false, false]);
  state(1, 0);
  assert.deepEqual(done(), [false, false], 'news about somebody else');
  state(2, first);
  assert.deepEqual(done(), [true, false]);
  w.wait(60000); // however long it takes
  assert.deepEqual(done(), [true, false]);
  w.line.dead = true;
  w.fire('online').wait(3200);
  assert.equal(w.lines.length, 2);
  assert.deepEqual(done(), [true, false], 'the old state is still on the screen');
  const third = w.api.send({ t: 'gas', n: 3 });
  assert.ok(third > second, 'the page counts on');
  state(1, 0); // the first state on the new line has the second message, or that message is lost
  assert.deepEqual([...done(), w.api.done(third)], [true, true, false]);
  state(2, third);
  assert.equal(w.api.done(third), true);
});
await check('what an old line still says does not count, and it never opens a second line', () => {
  const w = page().wait(1000);
  const old = w.line;
  old.dead = true;
  w.fire('online').wait(3200);
  const { length } = w.log;
  old.say({ t: 'state' });
  old.onopen();
  old.onclose();
  w.wait(5000);
  assert.deepEqual(w.log.slice(length).filter((x) => x !== 'pong'), []);
  assert.equal(w.open, 1);
});
await check('the page puts the changes in the state that it has, says which number it has, and starts again on a new line', () => {
  const w = page();
  const last = () => JSON.parse(JSON.stringify(w.got.filter((m) => m.t === 'state').pop()));
  const answers = () => w.line.sent.filter((x) => typeof x === 'number');
  w.line.say({ t: 'state', n: 1, all: true, pub: { serverNow: 1, level: 'market', day: { slot: 0 } }, me: { bank: 1000 } });
  assert.deepEqual(last(), { t: 'state', pub: { serverNow: 1, level: 'market', day: { slot: 0 } }, me: { bank: 1000 } });
  w.got.pop().pub.day.slot = 3; // whatever a page does with its state...
  w.line.say({ t: 'state', n: 2, all: false, pub: { serverNow: 2 }, me: { bank: 1200 } });
  assert.deepEqual(last(), { t: 'state', pub: { serverNow: 2, level: 'market', day: { slot: 0 } }, me: { bank: 1200 } }, '... it does not come back');
  w.line.say({ t: 'state', n: 3, all: true, pub: { serverNow: 3, level: 'market' }, me: { bank: 1200 } });
  assert.deepEqual(last(), { t: 'state', pub: { serverNow: 3, level: 'market' }, me: { bank: 1200 } }, 'a part that is gone is gone');
  assert.deepEqual(answers(), [1, 2, 3]);
  w.onMessage = () => { throw new Error('a page that can not draw'); };
  assert.throws(() => w.line.say({ t: 'state', n: 4, all: false, pub: { serverNow: 4 }, me: {} }), /can not draw/);
  w.onMessage = null;
  assert.deepEqual(answers(), [1, 2, 3, 4], 'also then the server hears that it may go on');
  w.line.say({ t: 'state', pub: { serverNow: 5 } }); // without a number: this is all
  assert.deepEqual([last(), answers().length], [{ t: 'state', pub: { serverNow: 5 } }, 4]);
  w.line.dead = true;
  w.wait(100).fire('online').wait(3200);
  assert.equal(w.lines.length, 2);
  w.line.say({ t: 'state', n: 1, all: true, pub: { serverNow: 9 }, me: {} });
  assert.deepEqual([last().pub, answers()], [{ serverNow: 9 }, [1]]);
});
await check('after close() nothing opens any more', () => {
  const w = page();
  w.api.close();
  w.fire('visibilitychange').fire('online').wait(60000);
  assert.equal(w.lines.length, 1);
  assert.equal(w.open, 0);
});
