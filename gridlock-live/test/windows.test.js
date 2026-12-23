// Two screens on the computer of the game master (public/js/host/windows.js): the big screen on the projector, the control screen on the laptop.
// Here on a pretended computer, with every kind of browser and every answer. `npm run windows` does the same in a real browser with two displays.
import { check, assert, Table } from './kit.js';
import { BigScreen, ControlScreen, problems } from './screens.js';

const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (x) => JSON.parse(JSON.stringify(x));
const display = (label, left, width, height, more = {}) => ({ label, width, height, availLeft: left, availTop: 0, availWidth: width, availHeight: height - 40, isInternal: false, isPrimary: false, ...more });
const LAPTOP = display('laptop', 0, 1440, 900, { isInternal: true, isPrimary: true });
const PROJECTOR = display('projector', 1440, 1920, 1080);
const ON_LAPTOP = 'popup,left=0,top=0,width=1440,height=860';
const ON_PROJECTOR = 'popup,left=1440,top=0,width=1920,height=1040';
const HOST = { 'gl.host': JSON.stringify({ code: 'TEST', token: 'secret' }) };

/**
 * A computer. displays: the first one is where the page is. `ask` = what the browser says when a page wants to know the displays: 'granted', 'denied',
 * 'prompt' (it asks, and somebody gives the `answer`), or null = Firefox and Safari, that cannot tell. Like in a real browser one click is good for one
 * window or for one question. mouse: false = a phone or a tablet.
 */
function computer({ displays = [LAPTOP, PROJECTOR], ask = 'granted', answer = 'granted', popups = true, mouse = true, name = '' } = {}) {
  const pc = { displays, ask, popups, click: false, opened: [], dialogs: [], now: { innerHTML: '' }, box: { isConnected: true, querySelector: () => pc.now } };
  const use = () => {
    const had = pc.click;
    pc.click = false;
    return had;
  };
  const refused = () => Object.assign(new Error('not allowed'), { name: 'NotAllowedError' });
  const screen = {};
  for (const k of ['availLeft', 'availTop', 'availWidth', 'availHeight']) Object.defineProperty(screen, k, { get: () => pc.displays[0][k] });
  if (ask) Object.defineProperty(screen, 'isExtended', { get: () => pc.displays.length > 1 });
  pc.window = {
    name, screen,
    matchMedia: (q) => ({ matches: mouse && /pointer: fine/.test(q), addEventListener() {} }),
    open(url, to, where) {
      if (!pc.popups || !use()) return null;
      const w = { url, to, where, closed: false, focus() {} };
      pc.opened.push(w);
      return w;
    },
    ...(ask && { async getScreenDetails() {
      if (pc.ask === 'prompt') {
        if (!use()) throw refused();
        pc.ask = answer;
      }
      if (pc.ask !== 'granted') throw refused();
      return { screens: pc.displays, currentScreen: pc.displays[0] };
    } }),
  };
  pc.navigator = ask ? { permissions: { query: async (x) => ({ state: x.name === 'window-management' ? pc.ask : 'denied' }) } } : {};
  return pc;
}
/** Somebody clicks: `fn` runs inside the click. Everything that the browser still has to find out comes after it. */
async function click(pc, fn) {
  pc.click = true;
  fn();
  for (let i = 0; i < 20; i++) await null;
  pc.click = false;
}
const seen = (pc) => pc.opened.map((w) => [w.url, w.to, w.where]);

/** The page of the big screen on that computer, in the lobby. */
async function bigOn(pc, { frame = false, table = new Table(), ...world } = {}) {
  const b = await BigScreen.open({ computer: pc, beat: true, ...world });
  if (!frame) b.window.parent = b.window;
  b.GL.hostState.dialog = (o) => (pc.dialogs.push(o), pc.box);
  b.show(table.pub());
  b.act = (act) => b.buttons().find((x) => x.act === act);
  b.press = (act) => click(pc, () => b.tap(b.act(act)));
  b.hint = () => b.over('hb-hint').join();
  return b;
}
const yes = (pc) => click(pc, () => pc.dialogs[pc.dialogs.length - 1].onConfirm());

console.log('from the big screen');
await check('the button is in the lobby, and during the game in "More controls". Not on the page where one person tries everything', async () => {
  const t = new Table();
  const b = await bigOn(computer(), { table: t });
  assert.match(b.act('windows:two').text, /Two screens on this computer/);
  assert.match(b.act('remote:open').text, /Lead the game from my phone/);
  b.show({ ...t.pub(), remote: 'on' });
  assert.ok(!b.act('windows:two') && !b.act('remote:open'), 'there is a control screen already');
  t.start('auction').to('BID');
  b.show(t.pub());
  const more = /<details[^]*?<\/details>/.exec(b.html.side)[0];
  for (const act of ['windows:two', 'remote:open']) assert.ok(more.includes(`data-act="${act}"`), act);
  const one = await bigOn(computer(), { search: '?embed=1' });
  assert.ok(!one.act('windows:two') && !one.act('remote:open'));
});
await check('laptop and projector show different pictures: one click. The big screen fills the projector, and this window becomes the control screen', async () => {
  const pc = computer();
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', ON_PROJECTOR]]);
  assert.equal(b.location.href, '/control/TEST');
  assert.deepEqual(pc.dialogs, []);
});
await check('the big screen is on the projector already: it stays there, and the control screen opens on the laptop', async () => {
  const pc = computer({ displays: [PROJECTOR, LAPTOP] });
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.deepEqual(seen(pc), [['/control/TEST', 'gridlock-control', ON_LAPTOP]]);
  assert.equal(b.location.href, undefined);
  assert.match(b.hint(), /This window is for the class\. Put it on the projector\./);
});
await check('a desktop computer with two monitors and a projector: the big screen goes to the biggest other one, and the main one is for the game master', async () => {
  const [main, second] = [display('main', 0, 1920, 1200, { isPrimary: true }), display('second', 1920, 1280, 1024)];
  const beamer = display('beamer', 3200, 1920, 1080);
  const pc = computer({ displays: [main, second, beamer] });
  await (await bigOn(pc)).press('windows:two');
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', 'popup,left=3200,top=0,width=1920,height=1040']]);
  const other = computer({ displays: [beamer, second, main] });
  await (await bigOn(other)).press('windows:two');
  assert.deepEqual(seen(other), [['/control/TEST', 'gridlock-control', 'popup,left=0,top=0,width=1920,height=1160']]);
});
await check('the browser still has to ask: the page tells first which answer is the good one. The question uses up the click, so the page asks for one more', async () => {
  const pc = computer({ ask: 'prompt' });
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.deepEqual([pc.opened.length, pc.ask], [0, 'prompt']);
  assert.match(text(pc.dialogs[0].body), /Your browser asks .* Choose Allow/);
  await yes(pc);
  assert.deepEqual([pc.opened.length, pc.ask, pc.dialogs[1].title], [0, 'granted', 'One more click']);
  await yes(pc);
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', ON_PROJECTOR]]);
  assert.equal(b.location.href, '/control/TEST');
});
await check('somebody says no: the control screen opens here, as small as a phone and at the right side. The game master drags one window away', async () => {
  for (const world of [{ ask: 'denied' }, { ask: 'prompt', answer: 'denied' }]) {
    const pc = computer(world);
    const b = await bigOn(pc);
    await b.press('windows:two');
    while (!pc.opened.length) {
      assert.ok(pc.dialogs.length < 3, 'it keeps asking');
      await yes(pc);
    }
    assert.deepEqual(seen(pc), [['/control/TEST', 'gridlock-control', 'popup,left=960,top=0,width=480,height=860']]);
    assert.equal(b.location.href, undefined, 'the big screen stays where it is');
    assert.match(b.hint(), /This window is for the class/);
  }
});
await check('Firefox and Safari cannot tell the displays: first the help, and then the window opens inside the click itself, because Safari wants that', async () => {
  const pc = computer({ ask: null });
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.match(text(pc.dialogs[0].body), /Windows key \+ P , and choose Extend .* switch mirroring off After that, drag the big screen to the projector\. Is that not possible here\? .* choose 🎛️ Lead the game from my phone/);
  pc.click = true;
  pc.dialogs[0].onConfirm();
  assert.deepEqual(seen(pc), [['/control/TEST', 'gridlock-control', 'popup,left=960,top=0,width=480,height=860']], 'at once');
});
await check('laptop and projector show the same picture: the page tells how to change that, and sees it when it is done', async () => {
  const pc = computer({ displays: [LAPTOP] });
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.match(text(pc.dialogs[0].body), /Windows key \+ P , and choose Extend .* Now there is only one picture/);
  b.wait(1000);
  assert.equal(pc.now.innerHTML, '');
  pc.displays = [LAPTOP, PROJECTOR];
  b.wait(1000);
  assert.match(text(pc.now.innerHTML), /Very good: two different pictures/);
  await yes(pc);
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', ON_PROJECTOR]]);
});
await check('the browser keeps every new window closed: then the page tells what to do, with the address, and trying again works', async () => {
  const pc = computer({ popups: false });
  const b = await bigOn(pc);
  await b.press('windows:two');
  assert.equal(pc.dialogs[0].title, 'One more click');
  await yes(pc);
  assert.match(pc.dialogs[1].title, /keeps the window closed/);
  assert.match(pc.dialogs[1].message, /http:\/\/localhost\/control\/TEST/);
  assert.equal(b.location.href, undefined, 'the big screen is still there');
  pc.popups = true;
  await yes(pc);
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', ON_PROJECTOR]]);
});
await check('inside another page (Google AI Studio) the new window has no key and shows a number: it goes in by itself, and only once', async () => {
  const pc = computer();
  const b = await bigOn(pc, { frame: true });
  await b.press('windows:two');
  assert.deepEqual(seen(pc), [['/control/TEST', 'gridlock-control', ON_LAPTOP]], 'this page is a part of another one: it cannot become the control screen');
  const sent = () => plain(b.GL.sent.splice(0));
  b.wait(1000); // the new page is still loading
  pc.opened[0].GL = { controlApp: { S: { page: 'wait' } } };
  b.wait(1000);
  assert.deepEqual(sent(), []);
  pc.opened[0].GL.controlApp.S = { page: 'number', number: '8170' };
  b.wait(5000);
  assert.deepEqual(sent(), [{ t: 'h:connect', number: '8170' }]);
});
await check('the window for the class says that it is for the class, until it fills the screen', async () => {
  const b = await bigOn(computer({ name: 'gridlock-big' }));
  assert.match(b.hint(), /This window is for the class/);
  b.document.fullscreenElement = {};
  for (const fn of b.listeners.resize) fn();
  assert.equal(b.hint(), '');
  assert.equal((await bigOn(computer())).hint(), '', 'only there');
});
await check('the button for full screen: on, and off again. A browser without full screen has no button', async () => {
  const t = new Table();
  const b = await bigOn(computer(), { table: t });
  assert.equal(b.act('windows:full'), undefined);
  b.document.fullscreenEnabled = true;
  b.show(t.pub());
  const log = [];
  b.document.documentElement.requestFullscreen = async () => { log.push('on'); b.document.fullscreenElement = {}; };
  b.document.exitFullscreen = async () => { log.push('off'); b.document.fullscreenElement = null; };
  for (let i = 0; i < 3; i++) await b.press('windows:full');
  assert.deepEqual(log, ['on', 'off', 'on']);
  assert.deepEqual(problems(b.html.top, b.acts), []);
});
await check('the top bar: the whole address in the lobby, and a short one during the game, so that everything stays on one line', async () => {
  const t = new Table();
  const b = await bigOn(computer(), { table: t, info: { publicUrl: 'https://a-very-long-name-of-a-tunnel.example.com' } });
  const pill = () => /class="hb-url pill"[^>]*>📱 (.*?)<\/button>/.exec(b.html.top)[1];
  assert.equal(pill(), 'a-very-long-name-of-a-tunnel.example.com/join/TEST');
  assert.ok(!b.html.top.includes('is-long'));
  t.start('market');
  b.show(t.pub());
  assert.equal(pill(), 'a-very-long-name-of-a-tunnel.example.com');
  assert.ok(b.html.top.includes('is-long'));
});

console.log('from the control screen');
/** The control screen on that computer. */
function deskOn(pc, world = {}) {
  const c = new ControlScreen({ computer: pc, ...world });
  c.GL.hostState.dialog = (o) => (pc.dialogs.push(o), pc.box);
  c.press = (act) => click(pc, () => c.tap(c.find(act)));
  return c;
}
await check('it opens the big screen: the real one with the key of this room, else one that only shows the game. On the projector, or here', async () => {
  const t = new Table().start('market');
  for (const [world, stored, url, where] of [
    [{}, HOST, '/host', ON_PROJECTOR],
    [{}, {}, '/screen/TEST', ON_PROJECTOR],
    [{}, { 'gl.host': JSON.stringify({ code: 'WATT', token: 'old' }) }, '/screen/TEST', ON_PROJECTOR],
    [{ displays: [LAPTOP] }, HOST, '/host', 'popup,left=160,top=0,width=1280,height=760'],
    [{ ask: null }, HOST, '/host', 'popup,left=160,top=0,width=1280,height=760'],
  ]) {
    const pc = computer(world);
    const c = deskOn(pc, { stored });
    c.show(t.pub(), t.desk(0));
    await c.press('windows:big');
    assert.deepEqual(seen(pc), [[url, 'gridlock-big', where]]);
  }
});
await check('the class is looking at a big screen already: that window stays as it is, and a copy without buttons and without sound opens on the laptop', async () => {
  const t = new Table().start('market');
  for (const [world, stored] of [[{}, HOST], [{ ask: 'prompt' }, HOST], [{ ask: null }, {}]]) {
    const pc = computer(world);
    const c = deskOn(pc, { stored });
    c.show(t.pub(), t.desk(1));
    assert.match(c.find('windows:big').text, /Open a copy on this computer/);
    await c.press('windows:big');
    assert.deepEqual([seen(pc), pc.dialogs.length], [[['/screen/TEST', 'gridlock-copy', 'popup,left=160,top=0,width=1280,height=760']], 0]);
  }
  const sound = async (name) => (await BigScreen.open({ pathname: '/screen/TEST', computer: computer({ name }) })).GL.sfx.muted;
  assert.deepEqual([await sound('gridlock-copy'), await sound('')], [true, false], 'a second projector does have sound');
});
await check('the big screen is closed: a button to open it again. On a phone there is no such button, because a phone has no projector', () => {
  const t = new Table().start('market');
  const again = (c, screens) => /Open the big screen again/.test(c.show(t.pub(), t.desk(screens)).stage);
  const c = deskOn(computer());
  assert.deepEqual([again(c, 1), again(c, 0)], [false, true]);
  const phone = deskOn(computer({ mouse: false, ask: null }));
  assert.equal(again(phone, 0), false);
  assert.match(phone.html.stage, /The big screen is not connected/);
  assert.equal(phone.find('windows:big'), undefined);
});
await check('the control screen is first: it opens the big screen, and when that one has made a room it goes in without a number', async () => {
  const pc = computer();
  const c = deskOn(pc, { in: false, pathname: '/control' });
  c.open();
  assert.match(text(c.door), /Is there no big screen yet\? 🖥️ Open the big screen/);
  await c.press('windows:big');
  assert.deepEqual(seen(pc), [['/host', 'gridlock-big', ON_PROJECTOR]]);
  c.stored.setItem('gl.host', HOST['gl.host']);
  c.GL.sent.length = 0;
  for (const fn of c.listeners.storage) fn({ key: 'gl.sound', newValue: '1' });
  assert.deepEqual(plain(c.GL.sent), []);
  for (const fn of c.listeners.storage) fn({ key: 'gl.host', newValue: HOST['gl.host'] });
  assert.deepEqual(plain(c.GL.sent), [{ t: 'host:resume', code: 'TEST', hostToken: 'secret', as: 'control' }]);
});
await check('every page in front of the desk is good html, and every button on it does something', () => {
  for (const mouse of [true, false]) {
    const c = deskOn(computer({ mouse }), { in: false, pathname: '/control' });
    c.open();
    assert.deepEqual(problems(c.door, c.acts), []);
    c.$('ct-code').value = 'test';
    c.tap(c.find('desk:enter'));
    c.server({ t: 'control:number', code: 'TEST', number: '8170' });
    assert.deepEqual(problems(c.door, c.acts), []);
  }
});
