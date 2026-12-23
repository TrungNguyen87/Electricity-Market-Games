// The edges of the screens: fingers that tap twice or too late, a seat that is gone, a line that comes and goes, messages of the host, a pause.
// Drawn by the real client code in a fake page, with a clock that stands still until the test says so (see screens.js).
import fs from 'node:fs';
import { check, assert, Table } from './kit.js';
import { Phone, BigScreen } from './screens.js';
import { BUNDLES } from '../server/bundles.js';
import { lanUrls } from '../server/lan.js';

const HERE = { at: [120, 300] }; // a finger, always on the same place
const big = await BigScreen.open();

/** A player with a phone in the hand: every tap goes to the table, and then the phone shows the answer. */
class Hand {
  constructor(t, player, options) {
    Object.assign(this, { t, player, phone: new Phone(options) });
    this.look();
    this.phone.wait(1000); // the finger has seen this screen
  }

  look() {
    this.phone.show(this.t.pub(), this.t.me(this.player));
    assert.deepEqual(this.phone.errors, []);
    return this.phone.html;
  }

  /** Tap on the button with this action that is there now. Returns the messages that went to the server. */
  tap(act, data) {
    const b = this.phone.find(act, data);
    assert.ok(b, `no button ${act} ${JSON.stringify(data || {})}`);
    const sent = this.phone.tap(b, HERE);
    for (const m of sent) assert.equal(this.t.say(this.player, m), null, JSON.stringify(m));
    this.look();
    return sent;
  }

  /** A double tap: the second one lands on whatever the same button does now. */
  twice(act, data, ms = 180, then = act) {
    const first = this.tap(act, data);
    this.phone.wait(ms);
    return [...first, ...this.tap(then, data)];
  }
}

console.log('fingers');
await check('a double tap on a switch is one tap: done stays done, the flag stays, the HEMS and the trick stay on', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('market');
  while (!(t.g.phase === 'PLAN' && t.g.L.dayNo === 1)) t.next();
  const home = new Hand(t, t.homes[0]);
  const guard = new Hand(t, t.guards[0]);
  for (const ms of [0, 120, 250, 390]) {
    assert.deepEqual(home.twice('lock', undefined, ms, 'unlock'), [{ t: 'lock', v: true }], `${ms} ms`);
    home.phone.wait(500);
    assert.deepEqual(home.tap('unlock'), [{ t: 'lock', v: false }], 'a moment later the same place opens the plan again');
    home.phone.wait(500);
  }
  assert.equal(guard.twice('desk:flag', { slot: 3 }).length, 1);
  assert.equal(t.pub().flag, 3);
  assert.equal(home.twice('house:hemsToggle').length, 1);
  assert.equal(t.me(t.homes[0]).hems.on, true);

  t.g.jumpToLevel('balance');
  t.say(t.homes[0], { t: 'card', card: 'dirty' });
  t.until(() => t.me(t.homes[0]).cards.canUse || !t.next(), 400000);
  home.look();
  home.phone.wait(500);
  home.tap('card:toggle');
  home.phone.wait(500);
  assert.deepEqual(home.twice('card:use'), [{ t: 'use', on: true }]);
  assert.equal(t.me(t.homes[0]).cards.armed, true);
});
await check('a double tap opens the choices of the car, the meter box and the sheet of the card, and does not close them again', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('market').to('PLAN');
  const home = new Hand(t, t.homes[0]);
  home.twice('house:meter');
  assert.match(home.phone.html, /data-act="house:meter" data-on="0">Close/);
  home.phone.wait(500);
  home.tap('house:meter');
  assert.doesNotMatch(home.phone.html, /data-act="house:meter" data-on="0">Close/);
  const evening = home.phone.find('house:slot', { slot: 3 }); // the car comes home in the Evening
  home.phone.tap(evening, HERE);
  home.look();
  home.phone.wait(500);
  home.phone.tap(home.phone.find('house:ev'), HERE);
  assert.equal(home.phone.find('house:ev').data.on, '0', 'the choices are open');
  home.phone.wait(200);
  home.phone.tap(home.phone.find('house:ev'), HERE);
  assert.equal(home.phone.find('house:ev').data.on, '0', 'and they stay open');
  t.g.jumpToLevel('balance');
  home.look();
  home.phone.wait(500);
  home.phone.tap(home.phone.find('card:toggle'), HERE);
  home.phone.wait(200);
  home.phone.tap(home.phone.find('card:toggle'), HERE);
  assert.equal(home.phone.find('card:toggle').data.on, '0');
});
await check('a double tap is one tap for everything that costs or brings money: one brick, one card on the board, one shout', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('trade').to('TRADE');
  const buyer = new Hand(t, t.homes[0]);
  const { phone } = buyer;
  const bricks = () => t.day.deals.filter((d) => d.buyerId === t.homes[0].id).length;
  const twice = (act, data) => {
    const sent = buyer.tap(act, data);
    phone.wait(150);
    const again = phone.find(act, data); // it may be gone, or it may be the same button for the next brick
    if (again) sent.push(...phone.tap(again, HERE));
    buyer.look();
    phone.wait(1000);
    return sent.length;
  };
  assert.equal(twice('trade:take', { side: 'buy' }), 1);
  assert.equal(bricks(), 1);
  assert.equal(twice('trade:offer', { side: 'sell' }), 1);
  assert.equal(twice('trade:cancel'), 1);
  assert.deepEqual(phone.over('toast'), [], 'and nothing complains');
  // who goes on tapping means it: only the second half of a double tap does not count
  const sent = [0, 420, 420].map((ms) => {
    phone.wait(ms);
    return phone.tap(phone.find('trade:offer', { side: 'sell' }), HERE).length;
  });
  assert.deepEqual(sent, [1, 1, 1]);
});
await check('every stepper counts every tap: gas, the battery, a bid, the places of the Guardian, and the + of the lobby and the clock', () => {
  const quick = (n, hand, act, data) => {
    hand.phone.wait(1000);
    let sent = 0;
    for (let i = 0; i < n; i++) {
      sent += hand.tap(act, data).length;
      hand.phone.wait(90);
    }
    assert.equal(sent, n, act);
  };
  const fourOnTheBigScreen = (act, text, answer) => {
    big.wait(1000);
    const sent = [];
    for (let i = 0; i < 4; i++) {
      sent.push(...big.tap(big.buttons().find((b) => b.act === act && b.text === text), HERE)); // without an answer of the server in between
      big.wait(90);
    }
    assert.deepEqual(sent, [answer, answer, answer, answer], act);
  };
  const t = new Table({ homes: 8, producers: 1, guardians: 1, seed: 3 });
  big.show(t.pub());
  fourOnTheBigScreen('step', '+', { t: 'h:setting', key: 'cpuHousehold', by: 1 });
  fourOnTheBigScreen('cycle', '🏠', { t: 'h:role', id: t.homes[0].id });
  t.start('market').to('PLAN');
  big.show(t.pub());
  fourOnTheBigScreen('time', '+30 s', { t: 'h:time', sec: 30 });
  quick(4, new Hand(t, t.plants[0]), 'yard:gas', { step: 1 }); // one producer has many gas plants, so there is a + and a −
  assert.equal(t.me(t.plants[0]).gas[3], 4);
  quick(4, new Hand(t, t.homes[0]), 'house:batCycle');
  t.to('BID', 'auction');
  const home = new Hand(t, t.homes[0]);
  const { price } = t.me(t.homes[0]).day.start;
  quick(3, home, 'auction:dial', { what: 'price', step: 5 });
  assert.equal(t.me(t.homes[0]).day.start.price, price + 15);
  t.to('RACE', 'race');
  assert.equal(t.day.stage, 'forecast');
  assert.equal(t.day.places, 4);
  quick(3, new Hand(t, t.guards[0]), 'race:places', { step: -1 });
  assert.equal(t.pub().day.places, 1);
});
/** A phone on a slow line: the server hears every tap at once, but the phone hears the answers one by one, and only when the test says so. */
class SlowHand extends Hand {
  late = [];

  /** Every button of a stepper has its own place, like on a real screen. */
  tapNow(act, data, ms = 110) {
    const b = this.phone.find(act, data);
    assert.ok(b, `no button ${act} ${JSON.stringify(data || {})}`);
    for (const m of this.phone.tap(b, { at: [180 + (data && data.step ? Math.sign(data.step) * (Math.abs(data.step) > 5 ? 140 : 75) : 0), 300] })) assert.equal(this.t.say(this.player, m), null, JSON.stringify(m));
    this.late.push([this.t.pub(), this.t.me(this.player), this.phone.said]);
    this.phone.wait(ms);
  }

  hear() { this.phone.show(...this.late.shift()); }

  hearAll() { while (this.late.length) this.hear(); }
}
await check('a slow line loses no tap on a stepper: the answer to the first tap comes after the third one, or after five seconds', () => {
  const t = new Table({ homes: 8, producers: 1, guardians: 1, seed: 3 }).start('market').to('PLAN');
  const yard = new SlowHand(t, t.plants[0]);
  const { phone } = yard;
  const shown = () => Number(/yd-sp-val"[^>]*><b>(\d+)/.exec(phone.html)[1]);
  const tap = (step, ms) => yard.tapNow('yard:gas', { step }, ms);
  tap(1);
  tap(1);
  assert.equal(shown(), 2, 'the phone counts on by itself');
  yard.hear();
  assert.equal(shown(), 2, 'and an old answer does not push it back');
  tap(1);
  yard.hear();
  tap(-1);
  tap(1, 5000);
  assert.equal(shown(), 3);
  tap(-1);
  assert.equal(shown(), 2, 'also when the server says nothing for five seconds');
  // the other parts of the day have a number of their own
  phone.tap(phone.find('yard:slot', { slot: 2 }), { at: [180, 160] });
  phone.wait(1000);
  tap(1);
  phone.tap(phone.find('yard:slot', { slot: 3 }), { at: [250, 160] });
  phone.wait(1000);
  assert.equal(shown(), 2);
  tap(-1);
  yard.hearAll();
  assert.deepEqual([shown(), t.me(yard.player).gas], [1, [0, 0, 1, 1]]);
  phone.wait(1500);
  assert.equal(shown(), 1);
});
await check('a slow line: the second change of a home keeps the first one, also when the answer to that one takes five seconds', () => {
  const t = new Table({ homes: 4, producers: 2, guardians: 1, seed: 3 }).start('market').to('PLAN');
  const home = new SlowHand(t, t.homes[0]);
  const { phone } = home;
  const at = (slot) => {
    phone.tap(phone.find('house:slot', { slot }), { at: [180, 160] });
    phone.wait(1000);
  };
  const mine = () => t.me(home.player).sched;
  assert.notEqual(mine().laundry, 0);
  at(0);
  home.tapNow('house:laundry', undefined, 5000);
  assert.equal(mine().laundry, 0);
  home.tapNow('house:batCycle', undefined, 5000);
  home.tapNow('house:batCycle');
  assert.deepEqual([mine().laundry, mine().bat[0]], [0, -2], 'the laundry stays where it was put, and the battery counts both taps');
  home.hearAll();
  assert.deepEqual(phone.over('toast'), []);
});
await check('a slow line: the number of the Guardian moves at once, so from one + + − is two', () => {
  const t = new Table({ homes: 8, producers: 1, guardians: 1, seed: 3 }).to('RACE', 'race');
  const guard = new SlowHand(t, t.guards[0]);
  const shown = () => Number(/<b data-key="n\d+">(\d+)/.exec(guard.phone.html)[1]);
  for (let n = t.day.places; n > 1; n--) guard.tapNow('race:places', { step: -1 }, 900);
  assert.deepEqual([shown(), guard.phone.find('race:places', { step: -1 })], [1, undefined]);
  guard.hear();
  assert.equal(shown(), 1, 'an old answer does not push it back');
  for (const step of [1, 1, -1]) guard.tapNow('race:places', { step });
  assert.deepEqual([shown(), t.pub().day.places], [2, 2]);
  guard.hearAll();
  assert.equal(shown(), 2);
});
await check('a slow line: the number on the dial of an envelope moves at once, and the envelope holds the last one', () => {
  const t = new Table({ homes: 8, producers: 2, guardians: 1, seed: 3 }).to('BID', 'auction');
  const home = new SlowHand(t, t.homes[0]);
  const shown = () => Number(/<b data-key="price\d+">€(\d+)/.exec(home.phone.html)[1]);
  const from = shown();
  for (const step of [-20, -5, -5, 5]) home.tapNow('auction:dial', { what: 'price', step });
  assert.equal(shown(), from - 25);
  home.hear();
  assert.equal(shown(), from - 25, 'an old answer does not push it back');
  home.phone.wait(1000);
  home.tapNow('auction:write');
  home.hearAll();
  assert.equal(t.me(t.homes[0]).day.mine.price, from - 25);
  assert.match(home.phone.html, /Your envelope is closed/);
});
await check('five quick taps on + are five steps, and a tap that closes something does not press what was behind it', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('auction').to('BID');
  const home = new Hand(t, t.homes[0]);
  const price = () => Number(/data-key="price(\d+)"/.exec(home.phone.html)[1]);
  const start = price();
  for (let i = 0; i < 5; i++) {
    home.tap('auction:dial', { what: 'price', step: 5 });
    home.phone.wait(90);
  }
  assert.equal(price(), start + 25);
  home.phone.wait(500);
  home.phone.tap(home.phone.find('card:toggle'), HERE);
  home.phone.wait(500);
  home.phone.tap(home.phone.find('card:close'), HERE);
  home.phone.wait(150);
  assert.deepEqual(home.phone.tap(home.phone.find('auction:write'), HERE), [], 'the second tap lands on "Close my envelope"');
  home.phone.wait(150);
  assert.deepEqual(home.phone.tap(home.phone.find('auction:write'), HERE), [], 'and so does the third');
  assert.equal(home.phone.tap(home.phone.find('auction:write'), { at: [120, 400] }).length, 1, 'a tap on another place is another tap');
});
await check('a tap that was on its way when a new step came does not press a new button', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('race').to('RACE');
  const guard = new Hand(t, t.guards[0]);
  t.next();
  assert.equal(t.day.stage, 'race');
  guard.look();
  const factory = guard.phone.find('race:factory');
  assert.deepEqual(guard.phone.tap(factory, HERE), [], 'the factory costs a lot, and this button was not there a moment ago');
  guard.phone.wait(450);
  assert.equal(guard.phone.tap(factory, HERE).length, 1);
  assert.equal(guard.phone.tap(factory).length, 1, 'and a keyboard never taps by accident');
});
await check('Rush Hour: the button was on the screen before the start, asleep. So the first tap counts, also right after the start', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('race').to('RACE');
  const [home, plant] = [new Hand(t, t.homes[0]), new Hand(t, t.plants[0])];
  assert.equal(home.phone.find('race:help'), undefined, 'asleep');
  assert.match(home.phone.html, /data-act="race:help"[^>]* disabled/);
  t.next();
  for (const hand of [home, plant]) {
    hand.look();
    assert.deepEqual(hand.phone.tap(hand.phone.find('race:help'), HERE), [{ t: 'act', kind: 'help' }]);
  }
});
await check('the Fix-It Shop: a tap on a price that has just gone does not buy for the new price, and the phone tells why', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('trade').to('TRADE');
  const [seller, fast, slow] = t.homes;
  const hand = new Hand(t, slow);
  const button = () => hand.phone.find('trade:take', { side: 'buy' });
  const { slot } = button().data;
  assert.equal(t.say(seller, { t: 'act', kind: 'offer', slot: Number(slot), side: 'sell', price: 20 }), null);
  hand.look();
  assert.match(button().text, /€20/);
  hand.phone.wait(3000);
  assert.equal(t.say(fast, { t: 'act', kind: 'take', slot: Number(slot), side: 'buy', price: 20 }), null, 'somebody else was faster');
  hand.look();
  assert.doesNotMatch(button().text, /€20/);
  hand.phone.wait(300);
  assert.deepEqual(hand.phone.tap(button(), HERE), []);
  assert.deepEqual(hand.phone.over('toast'), ['The price just changed. Look again.']);
  hand.phone.wait(800);
  assert.equal(hand.phone.tap(button(), HERE).length, 1, 'after a look it works');
  // a better price never stops a finger
  assert.equal(t.say(t.homes[3], { t: 'act', kind: 'offer', slot: Number(slot), side: 'sell', price: 20 }), null);
  hand.look();
  hand.phone.wait(450);
  assert.equal(hand.phone.tap(button(), HERE).length, 1);
});
await check('the Fix-It Shop: when a gate closes, a tap that was meant for the old part of the day does nothing in the next one', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('trade').to('TRADE');
  const hand = new Hand(t, t.homes[0]);
  const before = hand.phone.find('trade:take').data.slot;
  t.next();
  hand.look();
  const b = hand.phone.find('trade:take');
  assert.notEqual(b.data.slot, before);
  hand.phone.wait(450);
  assert.deepEqual(hand.phone.tap(b, HERE), []);
  assert.deepEqual(hand.phone.over('toast'), ['The next part of the day is here. Look again.']);
  hand.phone.wait(400);
  assert.equal(hand.phone.tap(hand.phone.find('trade:take'), HERE).length, 1);
  // choosing another part of the day yourself is not a surprise
  const later = hand.phone.buttons().filter((x) => x.act === 'trade:slot').pop();
  hand.phone.wait(1000);
  hand.phone.tap(later, { at: [30, 80] });
  assert.equal(hand.phone.tap(hand.phone.find('trade:take'), HERE).length, 1);
});
await check('the big button: a key that is held down is one press, and separate presses go on', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market');
  const go = () => big.buttons().find((x) => /hb-go/.test(x.cls));
  big.show(t.pub());
  let sent = big.tap(go()).length;
  for (let i = 0; i < 60; i++) { // three seconds, with a new step every time that it worked
    big.wait(50);
    const n = big.tap(go(), { tired: true, held: true }).length;
    sent += n;
    if (n) t.next();
    big.show(t.pub());
  }
  assert.equal(sent, 1);
  big.wait(700);
  assert.equal(big.tap(go(), { tired: true }).length, 1, 'let go, and press again');
  t.next();
  big.show(t.pub());
  let steps = 0;
  for (let i = 0; i < 10; i++) { // three seconds of somebody who can not wait
    big.wait(300);
    if (!big.tap(go(), { tired: true }).length) continue;
    steps++;
    t.next();
    big.show(t.pub());
  }
  assert.ok(steps >= 3 && steps <= 5, `${steps} steps`);
});
await check('the big button: a host who keeps clicking with the mouse goes on, one step at a time', () => {
  for (const ms of [400, 500, 650]) {
    const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('balance');
    const go = () => big.buttons().find((x) => /hb-go/.test(x.cls));
    big.show(t.pub());
    big.wait(1000);
    let steps = 0;
    for (let i = 0; i < 5000 / ms; i++) {
      if (big.tap(go(), { tired: true, at: [1700, 1000] }).length) {
        steps++;
        t.next();
        big.wait(50);
        big.show(t.pub());
        big.wait(ms - 50);
      } else big.wait(ms);
    }
    assert.ok(steps >= 4 && steps <= 8, `one click every ${ms} ms, for five seconds: ${steps} steps`);
  }
});
await check('the button "Back" in the debrief: three quick clicks are three pages', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('balance').to('RESULTS').press();
  big.show(t.pub());
  const click = (act, data) => big.tap(big.buttons().find((x) => x.act === act && Object.entries(data).every(([k, v]) => x.data[k] === String(v))), { at: [220, 860] });
  const goes = (list) => { // what server.js does with these messages
    for (const m of list) t.g.turn(m.by === undefined ? m.page : t.g.pageNo + m.by);
    big.show(t.pub());
    return t.pub().page;
  };
  big.wait(1000);
  assert.equal(goes(click('reveal:go', { i: 3 })), 3);
  big.wait(1000);
  const quick = [click('reveal:go', { step: -1 })];
  for (let i = 0; i < 2; i++) { // on a slow line: the page has not turned yet
    big.wait(150);
    quick.push(click('reveal:go', { step: -1 }));
  }
  assert.deepEqual(quick.flat(), Array(3).fill({ t: 'h:page', by: -1 }));
  assert.equal(goes(quick.flat()), 0);
  big.wait(1000);
  assert.equal(goes(click('reveal:go', { step: -1 })), null, 'and from the first page back to the results');
});
await check('a double click on Pause pauses the game, and does not start it again', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
  const button = () => big.buttons().find((x) => x.act === 'pause');
  big.wait(1000);
  big.show(t.pub());
  assert.deepEqual(big.tap(button(), HERE), [{ t: 'h:pause', v: true }]);
  t.g.pause(true, t.now);
  big.wait(200);
  big.show(t.pub());
  assert.equal(button().data.v, '0');
  assert.deepEqual(big.tap(button(), HERE), []);
  big.wait(600);
  assert.deepEqual(big.tap(button(), HERE), [{ t: 'h:pause', v: false }]);
});

console.log('a seat and a line');
await check('a phone without a seat (removed, or the room is gone) shows the join form and the reason, and never the old game', () => {
  for (const [msg, gone] of [['The host removed you from the room', true], ['No room "TEST". Check the code on the big screen.', false]]) {
    const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
    const { phone } = new Hand(t, t.homes[0], { line: true });
    assert.match(phone.html, /house-stage/);
    phone.tap(phone.find('house:meter'), HERE); // something of the old game is open
    phone.server({ t: 'err', msg, fatal: true, gone });
    assert.match(phone.html, /data-act="join"/);
    assert.ok(phone.html.includes(msg.replace(/"/g, '&quot;')) || phone.html.includes(msg), msg);
    assert.doesNotMatch(phone.html, /house-stage|ph-top/);
    const { S } = phone.GL.player;
    assert.deepEqual([S.pub, S.me, S.joined, Object.keys(S.ui).filter((k) => k === 'household').length], [null, null, false, 0]);
  }
});
await check('"Join game" before the line is there: the phone is busy, and takes the seat as soon as it can. A new line takes the same seat', () => {
  const phone = new Phone({ line: true });
  phone.wait(10);
  const { wire } = phone.GL;
  assert.match(phone.find('join').text, /Join game/);
  phone.$('code').value = 'test';
  phone.$('name').value = 'Ann';
  phone.tap(phone.find('join'), HERE); // there is no line yet: this goes nowhere
  assert.match(phone.find('join').text, /One moment/);
  phone.GL.sent.length = 0;
  wire.onOpen();
  assert.deepEqual(phone.GL.sent.map((m) => [m.t, m.code, m.name]), [['join', 'TEST', 'Ann']]);
  phone.server({ t: 'welcome', id: 'p1', code: 'TEST', token: 'secret' });
  phone.GL.sent.length = 0;
  wire.onOpen();
  assert.deepEqual(phone.GL.sent.map((m) => [m.t, m.code, m.name, m.token]), [['join', 'TEST', 'Ann', 'secret']]);
  // the server does not know that somebody sits here: the phone says it again, instead of waiting for news that never comes
  phone.GL.sent.length = 0;
  phone.server({ t: 'pong', now: 1, seat: true });
  assert.equal(phone.GL.sent.length, 0);
  phone.server({ t: 'pong', now: 1, seat: false });
  assert.deepEqual(phone.GL.sent.map((m) => [m.t, m.token]), [['join', 'secret']]);
  // no room with this code: the form is ready for another try
  const other = new Phone({ line: true });
  other.wait(10);
  other.$('code').value = 'ABCD';
  other.$('name').value = 'Bob';
  other.tap(other.find('join'), HERE);
  other.server({ t: 'err', msg: 'No room "ABCD". Check the code on the big screen.', fatal: true });
  assert.match(other.find('join').text, /Join game/);
});
await check('a tap while there is no line: the phone says that it did not arrive, and shows what the server knows', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
  const { phone } = new Hand(t, t.homes[0], { line: true });
  phone.GL.noLine = true;
  assert.deepEqual(phone.tap(phone.find('lock'), HERE), []);
  assert.deepEqual(phone.over('toast'), ['No connection now. Tap again in a moment.']);
  assert.ok(phone.find('lock'), 'the button does not say "Done"');
  phone.GL.noLine = false;
  phone.wait(1000);
  assert.deepEqual(phone.tap(phone.find('lock'), HERE), [{ t: 'lock', v: true }]);
});
await check('a message of the host comes up on every phone once, also after a new line, but not when it is older than your seat', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
  const say = (text) => t.g.log('📣', 'Host', text, 'info', { kind: 'host' });
  say('Old news');
  const hand = new Hand(t, t.homes[0], { line: true });
  const { phone } = hand;
  assert.deepEqual(phone.over('ph-news'), []);
  say('Phones down, <b>eyes up</b>');
  hand.look();
  assert.equal(phone.over('ph-news').length, 1);
  assert.match(phone.over('ph-news')[0], /Message from the host Phones down, &lt;b&gt;eyes up/);
  phone.document.querySelectorAll('.ph-news')[0].on.click[0](); // tap it away
  hand.look();
  t.wait(3000);
  hand.look();
  assert.deepEqual(phone.over('ph-news'), [], 'once');
  phone.GL.wire.onStatus('offline');
  say('First');
  say('Second');
  phone.GL.wire.onStatus('online');
  phone.GL.wire.onOpen();
  hand.look();
  assert.equal(phone.over('ph-news').length, 1, 'one at a time: the newest');
  assert.match(phone.over('ph-news')[0], /Second/);
  phone.wait(21000);
  assert.deepEqual(phone.over('ph-news'), [], 'and it goes away by itself');
});
await check('somebody who comes in during the last level is not promised a next one', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1 }).start('market').to('PLAN');
  const early = new Hand(t, t.g.addPlayer('Early', 'PRODUCER'));
  assert.match(early.phone.html, /at the start of the next level/);
  t.to('RACE', 'race');
  const late = new Hand(t, t.g.addPlayer('Late', 'PRODUCER'));
  assert.doesNotMatch(late.phone.html, /next level/);
  assert.match(late.phone.html, /You came in at the end of the game/);
  t.to('FINAL');
  assert.match(late.look(), /You came in at the end of the game/);
});
await check('old browsers: nothing in the phone needs one from after 2019', () => {
  for (const file of BUNDLES['/bundle/player.js']) {
    const code = fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');
    const line = code.split('\n').find((l) => /\?\?|\?\.(?!\d)|\|\|=|&&=|\.at\(|\.replaceAll\(|Object\.hasOwn|structuredClone/.test(l));
    assert.equal(line, undefined, `${file}: ${line}`);
  }
});

console.log('the address in the QR code');
await check('Wi-Fi comes first. A network that only exists inside the laptop, or a VPN, comes last', () => {
  const net = (address, internal = false) => [{ family: 'IPv6', address: 'fe80::1', internal }, { family: 'IPv4', address, internal }];
  const first = (networks) => lanUrls(3000, networks)[0];
  const windows = { 'vEthernet (WSL (Hyper-V firewall))': net('172.24.80.1'), 'Ethernet 2': net('192.168.56.1'), 'Ethernet 3': net('169.254.10.9'), Ethernet: net('10.20.1.5'), 'Wi-Fi': net('10.30.4.7'), 'Loopback Pseudo-Interface 1': net('127.0.0.1', true) };
  assert.deepEqual(lanUrls(3000, windows), ['10.30.4.7', '10.20.1.5', '172.24.80.1', '192.168.56.1', '169.254.10.9'].map((x) => `http://${x}:3000`));
  assert.equal(first({ ...windows, 'Local Area Connection* 10': net('192.168.137.1') }), 'http://192.168.137.1:3000', 'the hotspot of the laptop is on');
  assert.equal(first({ lo0: net('127.0.0.1', true), utun4: net('10.8.0.2'), bridge100: net('192.168.64.1'), en0: net('192.168.1.20') }), 'http://192.168.1.20:3000', 'a Mac with a VPN');
  assert.equal(first({ lo: net('127.0.0.1', true), docker0: net('172.17.0.1'), enp3s0: net('145.74.1.2'), wlp2s0: net('145.74.9.9') }), 'http://145.74.9.9:3000', 'Linux with Docker');
  assert.equal(first({ docker0: net('172.17.0.1'), eth0: net('10.0.0.4') }), 'http://10.0.0.4:3000', 'no Wi-Fi: the cable');
  assert.deepEqual(lanUrls(3000, { lo: net('127.0.0.1', true), wlan0: undefined }), [], 'no network at all');
});
await check('the big screen remembers which address you chose, but not longer than it can be right', async () => {
  const [home, office, tunnel] = ['http://192.168.1.20:3000', 'http://10.30.4.7:3000', 'https://abc.ngrok.app'];
  const screen = async (kept, world = {}) => {
    const b = await BigScreen.open({ info: { lan: [office, home] }, stored: kept ? { 'gl.base': typeof kept === 'string' ? kept : JSON.stringify(kept) } : {}, ...world });
    return Object.assign(b, { url: b.GL.hostState.joinBase });
  };
  const b = await screen();
  assert.equal(b.url, office, 'the most likely one');
  for (const [text, url] of [[home, home], ['192.168.1.20', home], [`${home}/host`, home], [' 10.30.4.7:3000 ', office], ['laptop.local:3000', 'http://laptop.local:3000'], [`${tunnel}/`, tunnel]]) {
    b.GL.hostApp.setAddress(text);
    assert.equal(b.GL.hostState.joinBase, url, text);
    assert.equal(b.GL.hostState.joinUrl(), `${url}/join/TEST`);
  }
  for (const text of ['', 'hello world', 'http://']) b.GL.hostApp.setAddress(text);
  assert.equal(b.GL.hostState.joinBase, tunnel, 'nonsense changes nothing');
  const kept = JSON.parse(b.stored.getItem('gl.base'));
  assert.equal((await screen(kept)).url, tunnel, 'reload the page: the same room');
  assert.equal((await screen(kept, { code: 'NEXT' })).url, office, 'a tunnel of last week is gone');
  b.GL.hostApp.setAddress(home);
  const own = JSON.parse(b.stored.getItem('gl.base'));
  assert.equal((await screen(own, { code: 'NEXT' })).url, home, 'the next lesson in the same place');
  for (const code of ['TEST', 'NEXT']) assert.equal((await screen(own, { code, info: { lan: [office] } })).url, office, 'the laptop is in another place');
  assert.equal((await screen(own, { code: 'NEXT', info: { lan: [office, home], publicUrl: tunnel } })).url, tunnel, 'PUBLIC_URL');
  assert.equal((await screen(own, { code: 'NEXT', hostname: 'game.example.com' })).url, 'http://game.example.com', 'a server somewhere else');
  assert.equal((await screen(home)).url, office, 'the way in which older versions kept it');
  const table = new Table({ homes: 1, producers: 0, guardians: 0 });
  assert.match(b.show(table.pub()).stage, /same Wi-Fi/);
  assert.match((await screen(null, { info: { lan: [] } })).show(table.pub()).stage, /no network/);
});
console.log('what stays, and what goes');
await check('the sheet of the card and your suspect do not come back in the next level', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 5 }).start('balance');
  const cheat = () => {
    t.say(t.homes[1], { t: 'card', card: 'dirty' });
    while (t.g.phase !== 'HUNT') {
      t.say(t.homes[1], { t: 'use', on: true });
      t.next();
    }
  };
  const hand = new Hand(t, t.guards[0]);
  const { phone } = hand;
  const look = () => { // when the others have pointed
    t.wait(13000);
    hand.look();
    phone.wait(500);
  };
  phone.tap(phone.find('card:toggle'), HERE);
  assert.equal(phone.find('card:toggle').data.on, '0', 'the sheet is open');
  cheat();
  look();
  assert.equal(phone.find('card:inspect'), undefined, 'nobody is chosen yet');
  phone.tap(phone.find('card:point', { id: t.homes[2].id }), HERE);
  assert.ok(phone.find('card:inspect'));
  t.to('BRIEF', 'trade');
  hand.look();
  phone.wait(500);
  assert.equal(phone.find('card:toggle').data.on, '1', 'the sheet is closed');
  cheat();
  look();
  assert.ok(phone.find('card:point'), 'the hunt of the Fix-It Shop');
  assert.equal(phone.find('card:inspect'), undefined, 'nobody is chosen yet');
});
await check('The Blind Auction: the number on the dial counts when the time is up, also when nobody closed the envelope', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('auction').to('BID');
  t.next().next();
  assert.deepEqual([t.day.round, t.day.stage, t.g.deadline > t.now], [1, 'write', true], 'the second evening has a clock');
  const home = new Hand(t, t.homes[0]);
  home.tap('auction:dial', { what: 'price', step: 20 });
  const { price } = t.me(t.homes[0]).day.start;
  t.wait(t.g.deadline - t.now + 300);
  const evening = t.me(t.homes[0]).day.evenings[1];
  assert.deepEqual([evening.price, evening.auto], [price, false]);
  assert.equal(t.me(t.homes[1]).day.evenings[1].auto, true, 'this one never touched the dial');
});
await check('a button that opens by itself opens, also when one message was slower than the others', () => {
  const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('balance').to('LIVE');
  t.until(() => (t.day.stage === 'help' && t.day.dir < 0) || !t.next(), 9e5);
  const guard = t.guards[0];
  const phone = new Phone();
  for (const slower of [0, 60, 200]) phone.show({ ...t.pub(), serverNow: t.now - slower }, t.me(guard));
  assert.equal(phone.find('balance:price'), undefined, 'give people a moment');
  phone.wait(6000);
  assert.ok(phone.find('balance:price'));
});
await check('"x of y are ready" counts only the people who have something to finish', () => {
  const t = new Table({ homes: 2, producers: 1, guardians: 1 }).start('market').to('PLAN');
  for (const p of [...t.homes, ...t.plants]) t.say(p, { t: 'lock', v: true });
  assert.match(big.show(t.pub()).stage, /3 of 3 ready/);
});
await check('The Sunny Bargain: the lights go out after the bricks have landed. Does the host go on earlier? Then at once, and never over the hunt', () => {
  for (const hurry of [false, true]) {
    const t = new Table({ homes: 6, producers: 3, guardians: 1, seed: 3 }).start('market');
    while (!(t.g.phase === 'PLAN' && t.g.L.dayNo === 1)) t.next();
    const hand = new Hand(t, t.homes[0]);
    big.show(t.pub());
    for (const p of [...t.homes, ...t.plants]) {
      t.say(p, { t: 'card', card: 'dirty' });
      t.say(p, { t: 'use', on: true });
    }
    t.next();
    assert.equal(t.g.phase, 'CLEARING');
    big.show(t.pub());
    hand.look();
    big.wait(1000);
    hand.phone.wait(1000);
    assert.deepEqual([big.over('hl-dark').length, hand.phone.over('cd-dark').length], [0, 0], 'the bricks are still falling');
    if (hurry) {
      t.next();
      big.show(t.pub());
      hand.look();
      assert.deepEqual([big.over('hl-dark').length, hand.phone.over('cd-dark').length], [1, 1], 'at once');
    }
    big.wait(8000);
    hand.phone.wait(4500);
    if (!hurry) assert.deepEqual([big.over('hl-dark').length, hand.phone.over('cd-dark').length], [1, 1], 'after the bricks');
    big.wait(20000);
    hand.phone.wait(20000);
    assert.deepEqual([big.over('hl-dark').length, hand.phone.over('cd-dark').length], [0, 0], 'once');
  }
});
