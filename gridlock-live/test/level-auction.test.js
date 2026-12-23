// "The Blind Auction": secret envelopes, two ways to make a price, and wind that may not come (server/auction.js).
import { check, assert, total, range, Table, seatsOf } from './kit.js';
import { AUCTION, GRADES, MIN_PLAYERS } from '../server/rules.js';
import { AuctionDay, EVENINGS, meet } from '../server/auction.js';
import { makeRng } from '../server/random.js';
import { Phone, BigScreen } from './screens.js';

const act = (kind, more = {}) => ({ t: 'act', kind, ...more });
const write = (more) => act('write', more);
const auction = (size = {}) => new Table({ homes: 4, producers: 2, guardians: 1, ...size }).start('auction').to('BID');
const everybody = (t) => [...t.homes, ...t.plants, ...t.guards];
const purse = (t, p) => total(Object.values(t.seat(p).ledger));
/** The honest envelope: what it is really worth, what it really costs, and what the sign on the cable says. */
const honest = (t, p) => {
  const { worth, car, cost, windy } = t.me(p).day;
  return worth !== undefined ? { price: worth, car } : cost !== undefined ? { price: cost, wind: 1 } : { room: windy ? 2 : 0 };
};
/** Everybody closes an envelope: the honest one, or what `other(p)` says. */
const writeAll = (t, other = () => null) => everybody(t).forEach((p) => assert.equal(t.say(p, write(other(p) || honest(t, p))), null));
/** Close all envelopes and open them. */
const evening = (t, other) => {
  writeAll(t, other);
  if (t.day.stage === 'write') t.next(); // on Monday only the host opens them
  assert.equal(t.day.stage, 'open');
  return t;
};
const tomorrow = (t) => { const { round } = t.day; while (t.day.round === round) t.next(); return t; };
/** The rules without a room, for many classes in a short time: everybody human, and `env(a, day)` writes the envelope. */
const day = ([homes, producers, guards], seed = 1) => {
  const seat = (role) => (i) => ({ id: `${role}${i}`, name: `${role}${i}`, role, human: true, ledger: { auction: 0 } });
  const sit = (role, n) => range(n).map(seat(role));
  return new AuctionDay({ homes: sit('HOUSEHOLD', homes), producers: sit('PRODUCER', producers), guards: sit('GUARDIAN', guards), rng: makeRng(seed), now: 0 });
};
const play = (d, env) => {
  d.all.forEach((a, i) => d.act(a, { kind: 'write', ...env(a) }, i));
  d.next(99);
  return d.results.at(-1);
};
const truth = (d) => (a) => (a.role === 'HOUSEHOLD' ? { price: d.worth(a), car: d.worth(a, 'car') } : a.role === 'PRODUCER' ? { price: d.costOf(a), wind: 1 } : { room: d.cables.get(a.id).evenings[d.round].windy ? 2 : 0 });
const SIZES = range(27).map((i) => seatsOf(MIN_PLAYERS + i)); // 4 to 30 people

console.log('The Blind Auction: the numbers');
await check('from 4 to 30 people: everybody has a seat, and there are always enough homes and producers for a real price', () => {
  SIZES.forEach(([h, p, g], i) => {
    assert.ok(h + p + g >= i + MIN_PLAYERS);
    assert.ok(h >= 4 && p >= 2 && g >= 1, `${h} ${p} ${g}`);
  });
});
await check('every home has another secret number, from low to high, in every class size', () => {
  for (const size of SIZES) {
    const d = day(size, size[0]);
    const values = d.homes.map((h) => d.worth(h)).sort((a, b) => a - b);
    assert.ok(values.every((v) => v % AUCTION.step === 0 && v >= AUCTION.dinner[0] - 5 && v <= AUCTION.dinner[1] + 5), values.join());
    assert.ok(values.at(-1) - values[0] >= (AUCTION.dinner[1] - AUCTION.dinner[0]) * 0.4, `everybody nearly the same: ${values}`);
    for (const p of d.producers) assert.ok(d.costOf(p) >= AUCTION.gas[0] - 5 && d.costOf(p) <= AUCTION.gas[1] + 5);
  }
});
await check('there are about 8 bricks for 10 homes in every class size, so nobody can be sure of a dinner', () => {
  for (const size of SIZES) {
    const d = day(size);
    const bricks = d.plant * d.producers.length + total([...d.cables.values()].map((c) => c.rooms[1]));
    assert.ok(bricks / d.homes.length > 0.7 && bricks / d.homes.length < 0.9, `${size}: ${bricks} bricks`);
    for (const { rooms } of d.cables.values()) assert.ok(rooms[0] >= 0 && rooms[0] < rooms[1] && rooms[1] < rooms[2], rooms.join());
  }
});
await check('the same tension in every class: people who look for a bargain on Monday often stay hungry, and that gets better', () => {
  for (const size of SIZES) {
    const share = [0, 0, 0];
    for (const seed of range(40)) {
      const d = day(size, seed);
      const rng = makeRng(seed + 5);
      for (const r of range(3)) {
        const part = () => (r ? rng.pick([1, 1, 0.8]) : rng.pick([0.6, 0.7, 0.8, 0.9]));
        share[r] += play(d, (x) => (x.role === 'HOUSEHOLD' ? { price: d.worth(x) * part(), car: d.worth(x, 'car') * part() } : x.role === 'PRODUCER' ? { price: d.costOf(x) / part(), wind: 1 } : truth(d)(x))).dinners / d.homes.length / 40;
        if (r < 2) d.next(100);
      }
    }
    const [mon, tue, wed] = share;
    assert.ok(mon > 0.42 && mon < 0.66 && tue > 0.64 && tue < 0.9 && tue > mon && wed > 0.8, `${size}: ${share.map((x) => Math.round(x * 100)).join(', ')}%`);
  }
});

console.log('The Blind Auction: nobody sees anything');
await check('before the envelopes open, the big screen and the phones only know who is ready', () => {
  const t = auction();
  const [a, b] = t.homes;
  assert.equal(t.say(a, write({ price: 85 })), null);
  const pub = t.pub().day;
  assert.deepEqual(pub.ready, [a.id]);
  assert.deepEqual([pub.lists, pub.cables, pub.rounds], [null, null, []]);
  for (const text of [JSON.stringify(t.pub()), JSON.stringify(t.me(b))]) assert.ok(!/"price":85|"worth":\d+,"hungry".*85/.test(text), 'the number is somewhere');
  assert.ok(!JSON.stringify(t.pub()).includes(`"worth"`) && !JSON.stringify(t.pub()).includes('sealed'));
  assert.equal(t.me(a).day.mine.price, 85, 'on the own phone it is there');
});
await check('the number in an envelope changes nothing on any other page: the same game twice, with only that number different', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const [one, two] = [5, 40].map((less) => {
      const t = new Table({ homes: 2 + (seed % 5), producers: 1 + (seed % 3), guardians: 1, seed });
      t.now = 1.8e12; // the same clock for both
      t.start('auction').to('BID');
      const [a, ...rest] = everybody(t);
      if (seed % 2) writeAll(t, (p) => (p === a ? { price: 5 } : null)); // the others have closed theirs too, or not
      assert.equal(t.say(a, write({ price: t.me(a).day.worth - less })), null);
      t.wait(400);
      const names = [...t.g.players.keys()]; // the keys of the players are dice of their own
      return names.reduce((text, id, i) => text.replaceAll(id, `player${i}`), JSON.stringify([t.pub(), ...rest.map((p) => t.me(p))]));
    });
    assert.equal(one, two, `seed ${seed}`);
  }
});
await check('only the desk of the game master can look into the envelopes, with the own number next to it', () => {
  const t = auction();
  const [a] = t.homes;
  t.say(a, write({ price: 85 }));
  const list = t.desk().sealed;
  assert.equal(list.length, t.day.all.length);
  assert.deepEqual(list.find((x) => x.id === a.id), { id: a.id, name: a.name, role: 'HOUSEHOLD', human: true, own: t.me(a).day.worth, env: { price: 85, car: list.find((x) => x.id === a.id).env.car } });
  assert.equal(list.find((x) => x.id === t.homes[1].id).env, null);
  while (t.day.stage === 'write') t.next();
  assert.equal(t.desk().sealed, undefined, 'after that everybody can see them');
});
await check('on Monday the envelopes wait for the host, also when everybody is ready. After that they open by themselves', () => {
  const t = auction();
  writeAll(t);
  t.wait(200000);
  assert.equal(t.day.stage, 'write');
  assert.equal(t.pub().day.stageEnd, null, 'no clock');
  t.next();
  assert.equal(t.day.stage, 'open');
  t.wait(200000);
  assert.equal(t.day.stage, 'open', 'and the class can talk about them');
  t.next();
  assert.equal(t.day.round, 1);
  assert.ok(t.pub().day.stageEnd > t.now, 'now there is a clock');
  writeAll(t);
  t.wait(150);
  assert.equal(t.day.stage, 'open');
});
await check('nobody waits for a phone that is gone, and at the end of the time the dial counts as it stands', () => {
  const t = tomorrow(evening(auction()));
  const [a, b, c] = t.homes;
  a.connected = false;
  t.wait(20000); // for a moment somebody can be away
  t.say(b, act('dial', { price: 70 }));
  everybody(t).filter((p) => ![a, b, c].includes(p)).forEach((p) => t.say(p, write(honest(t, p))));
  assert.equal(t.day.stage, 'write', 'two people are still busy');
  t.say(c, write(honest(t, c)));
  t.wait(300);
  assert.equal(t.day.stage, 'write', 'one is still turning the dial');
  t.until(() => t.day.stage === 'open', AUCTION.writeMs[1] + 1000);
  assert.equal(t.me(b).day.evenings[1].price, 70);
  assert.equal(t.me(b).day.evenings[1].auto, false, 'who turned the dial did decide');
  assert.equal(t.me(a).day.evenings[1].auto, true);
});

console.log('The Blind Auction: the envelope');
await check('a number is in steps of €5, never above what it is worth to you, and never below your own cost', () => {
  const t = auction();
  const [h] = t.homes;
  const [p] = t.plants;
  const { worth } = t.me(h).day;
  const { cost } = t.me(p).day;
  for (const [who, price, want] of [[h, 73, 75], [h, 9999, worth], [h, -50, 0], [h, 'x', t.me(h).day.start.price], [p, 0, cost], [p, 9999, AUCTION.max], [p, cost + 12, cost + 10]]) {
    t.say(who, write({ price }));
    if (price !== 'x') assert.equal(t.me(who).day.mine.price, want, `${price}`);
  }
  const [g] = t.guards;
  t.say(g, write({ room: 7 }));
  assert.equal(t.me(g).day.mine.room, 2);
});
await check('you can open your envelope again and write another number, until all envelopes open', () => {
  const t = auction();
  const [h] = t.homes;
  t.say(h, write({ price: 60 }));
  t.say(h, act('back'));
  assert.equal(t.me(h).day.mine, null);
  assert.equal(t.me(h).day.start.price, 60, 'the dial still stands there');
  assert.ok(!t.pub().day.ready.includes(h.id));
  t.say(h, write({ price: 80 }));
  t.next();
  assert.equal(t.me(h).day.evenings[0].price, 80);
  for (const kind of ['write', 'dial', 'back']) assert.match(t.say(h, act(kind, { price: 5 })), /open already/);
  assert.match(t.say(h, act('help')), /cannot do that/);
});

console.log('The Blind Auction: the price');
await check('Monday: you pay what you wrote, and you get what you asked', () => {
  const t = auction();
  const cash = new Map(everybody(t).map((p) => [p.id, purse(t, p)]));
  evening(t);
  const { lists, rounds } = t.pub().day;
  for (const p of [...t.homes, ...t.plants]) {
    const e = t.me(p).day.evenings[0];
    const mine = [...lists.bids, ...lists.asks].filter((x) => x.id === p.id && x.in);
    if (p.role === 'HOUSEHOLD') {
      assert.equal(e.paid, mine.length ? e.price : null);
      assert.equal(purse(t, p) - cash.get(p.id), mine.length ? e.worth - e.price : 0);
    } else {
      assert.equal(e.sold, mine.length);
      assert.equal(purse(t, p) - cash.get(p.id), e.sold * (e.price - e.cost));
    }
  }
  const paid = total(lists.bids.filter((x) => x.in).map((x) => x.price));
  const got = total(lists.asks.filter((x) => x.in).map((x) => x.price));
  assert.equal(rounds[0].gap, paid - got, 'what nobody at the table gets');
});
await check('from Tuesday on there is one price for everybody, and nobody pays more than the own number', () => {
  const t = tomorrow(evening(auction({ homes: 9, producers: 4, guardians: 1 })));
  evening(t);
  const { price } = t.pub().day.rounds[1];
  for (const h of t.homes) {
    const e = t.me(h).day.evenings[1];
    if (e.paid !== null) assert.ok(e.paid === price && e.price >= price);
    else assert.ok(e.price <= price, `${e.price} is more than the price ${price}, and still no brick`);
  }
  for (const p of t.plants) {
    const e = t.me(p).day.evenings[1];
    if (e.sold) assert.ok(e.each === price && e.price <= price);
    if (e.sold < e.plant) assert.ok(e.price >= price);
  }
  assert.equal(t.pub().day.rounds[1].gap, 0, 'nothing is lost in between');
});
await check('the place where the two staircases cross fits everybody, whatever people write', () => {
  const rng = makeRng(5);
  for (const n of range(400)) {
    const list = (max) => range(1 + (n % max)).map((i) => ({ price: rng.int(0, 40) * 5, at: i }));
    const bids = list(18).sort((a, b) => b.price - a.price);
    const asks = list(23).sort((a, b) => a.price - b.price);
    const { deals, price } = meet(bids, asks);
    if (!deals) { assert.ok(bids[0].price < asks[0].price); continue; }
    assert.ok(bids.slice(0, deals).every((b) => b.price >= price) && asks.slice(0, deals).every((x) => x.price <= price), 'who is in, wants it for this price');
    const more = bids[deals] && asks[deals];
    assert.ok(!more || bids[deals].price < asks[deals].price, 'no deal is forgotten');
    assert.ok(!bids[deals] || bids[deals].price <= price, 'nobody wrote more and still has nothing');
    assert.ok(!asks[deals] || asks[deals].price >= price, 'nobody asked less and still has everything');
  }
});
await check('nothing for you: the phone says why, also when your number is exactly the price', () => {
  let same = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const t = auction({ homes: 7, producers: 3, seed });
    for (const r of [0, 1, 2]) {
      evening(t);
      const { price } = t.pub().day.rounds[r];
      for (const p of [...t.homes, ...t.plants]) {
        const html = new Phone().show(t.pub(), t.me(p));
        for (const [text, no, number, why] of html.matchAll(/No (dinner|car|gas sold): you (?:wrote|asked) €(\d+)(.*?)</g)) {
          const [mine, late] = [Number(number), no === 'gas sold' ? Number(number) <= price : Number(number) >= price];
          if (!r) assert.equal(why, '', 'on Monday there is no price for everybody');
          else if (late) assert.match(why, no === 'gas sold' ? /^, but nobody wanted one more brick for that price$/ : /^, but there was no brick left for that price$/, text);
          else assert.equal(why, `, the price was €${price}`);
          if (r && mine === price) same++;
        }
      }
      if (r < 2) tomorrow(t);
    }
  }
  assert.ok(same > 5, `only ${same} times the own number was the price`);
});
await check('no brick, and still no better number: the phone says what stood in the way, and there was really nothing to win', () => {
  const seen = { home: 0, producer: 0 };
  for (const [seed, [homes, producers, guardians]] of [[1, [4, 2, 1]], [2, [7, 4, 1]], [3, [3, 2, 1]], [4, [12, 6, 2]]]) {
    const t = auction({ homes, producers, guardians, seed });
    const odd = makeRng(seed);
    for (const round of range(3)) {
      evening(t, (p) => { const { worth, cost } = t.me(p).day; return p.role === 'HOUSEHOLD' ? { price: worth - 5 * odd.int(0, 4), car: 40 } : p.role === 'PRODUCER' ? { price: cost + 5 * odd.int(0, 4), wind: 1 } : null; });
      for (const p of [...t.homes, ...t.plants]) {
        const e = t.me(p).day.evenings[round];
        const text = new Phone().show(t.pub(), t.me(p)).replace(/<[^>]+>/g, '');
        const m = /No other number was better for you tonight: (.*?) So there was nothing to win/.exec(text);
        const none = e.lost !== null && e.lost < 1 && (p.role === 'HOUSEHOLD' ? e.paid === null : !e.sold && !e.wind);
        assert.equal(!!m, none, `${EVENINGS[round]}, ${p.name}: ${JSON.stringify(e)}`);
        if (!m) continue;
        const [mine, wall] = [...m[1].matchAll(/€(\d+)/g)].map((x) => Number(x[1]));
        const home = p.role === 'HOUSEHOLD';
        assert.equal(mine, home ? e.worth : e.cost);
        assert.ok(home ? mine <= wall + 5 : mine >= wall - 5, `${p.name}: ${m[1]}`); // one step above the wall you pay exactly what it is worth: also nothing to win
        seen[home ? 'home' : 'producer']++;
      }
      if (round === 2) t.next();
      t.next();
    }
  }
  assert.ok(seen.home > 5 && seen.producer > 2, JSON.stringify(seen));
});
await check('the big screen: no line runs through the legend at the top right of the staircase', async () => {
  const screen = await BigScreen.open();
  let high = 0;
  for (const [homes, producers] of [[2, 1], [4, 2], [7, 4], [11, 5], [18, 9], [26, 2]]) for (const seed of range(8)) {
    const t = new Table({ homes, producers, guardians: 1, seed: seed * 7 + homes }).start('auction').to('BID');
    const all = [...t.homes, ...t.plants];
    for (let i = 0; t.g.phase === 'BID'; i++) {
      // some of them write very high numbers
      if (t.day.stage === 'write') all.forEach((p, k) => (k + seed + i) % 4 === 0 && t.say(p, { t: 'act', kind: 'write', price: 200 - (k % 5) * 10 }));
      t.next();
      if (t.g.phase !== 'BID' || t.day.stage !== 'open') continue;
      const { stage } = screen.show(t.pub());
      const [, cols, picture] = /class="pt-stairs is-big[^"]*" style="--cols:(\d+)".*?<ol>(.*?)<\/ol>/s.exec(stage);
      const places = picture.split('<li').slice(1);
      assert.equal(places.length, Number(cols));
      const under = Math.ceil(430 / (1390 / cols)); // so many columns are under the legend
      const h = (html) => Math.max(0, ...[...html.matchAll(/--h:([\d.]+)%/g)].map((m) => Number(m[1])));
      const corner = places.slice(-under).map((x) => h(x.replace(/<i class="pt-gap".*?<\/i>/, '').replace(/class="pt-who-bid".*$/s, '')));
      assert.ok(Math.max(...corner) <= 86, `${homes}+${producers} homes and producers, seed ${seed}, evening ${t.day.round}: ${corner}`);
      const mark = /class="pt-one[^"]*" style="--h:([\d.]+)%"/.exec(stage);
      assert.ok(!mark || Number(mark[1]) <= 86, 'and also not the price of the evening');
      high = Math.max(high, ...corner);
    }
  }
  assert.ok(high > 70, `the picture is not too small either: ${high}`);
});
await check('one price for everybody: the big screen says who made it, and that is true', async () => {
  const screen = await BigScreen.open();
  const seen = { late: 0, last: 0 };
  for (const seed of range(14)) {
    const t = tomorrow(evening(auction({ homes: 5, producers: 3, guardians: 1, seed })));
    evening(t, (p) => (p.role === 'HOUSEHOLD' ? { price: t.me(p).day.worth - 5 * (seed % 5) } : p.role === 'PRODUCER' ? { price: t.me(p).day.cost + 5 * (seed % 4) } : null));
    const { lists, rounds } = t.pub().day;
    const text = screen.show(t.pub()).stage.replace(/<[^>]+>/g, '');
    const [, name, late] = /everybody: €\d+\. (.*?) (wrote €\d+ and is just out|sold the last brick)/.exec(text) || [];
    if (!name) { assert.match(text, /The last brick (was wind|came from \w+), for €\d+: that makes the price/); continue; }
    const out = late.startsWith('wrote');
    const x = out ? lists.bids.find((b) => !b.in) : lists.asks.filter((a) => a.in).pop();
    assert.deepEqual([x.name, x.price], [name, rounds[1].price]);
    seen[out ? 'late' : 'last']++;
  }
  assert.ok(seen.late && seen.last, JSON.stringify(seen));
});
await check('Tuesday: writing what it is worth to you is the best plan for a home, whatever the others write', () => {
  for (const size of [[2, 1, 1], [5, 2, 1], [12, 6, 2], [18, 9, 3]]) for (const seed of range(6)) {
    const d = day(size, seed);
    const rng = makeRng(seed + 90);
    play(d, truth(d));
    d.next(3);
    const [me] = d.homes;
    play(d, (a) => (a === me ? { price: d.worth(a) } : a.role === 'GUARDIAN' ? { room: rng.int(0, 2) } : { price: rng.int(0, 40) * 5 }));
    assert.equal(d.st.get(me.id).evenings[1].lost, 0, `${size}, game ${seed}`);
  }
});
await check('Monday: the same honest number is not the best plan. A bargain was possible', () => {
  const lost = range(40).flatMap((seed) => { const d = day([12, 6, 2], seed); play(d, truth(d)); return d.homes.map((h) => d.st.get(h.id).evenings[0].lost); });
  assert.ok(total(lost) / lost.length > 15, `${total(lost) / lost.length} euros`);
});
await check('no other envelope would have been better than the one that the game calls the best', () => {
  const rng = makeRng(8);
  for (const round of [0, 1, 2]) for (const seed of range(3)) {
    const d = day([5, 3, 1], seed);
    const some = (a) => (a.role === 'GUARDIAN' ? { room: 1 } : { price: rng.int(8, 26) * 5, car: rng.int(8, 20) * 5, wind: rng.int(0, 2) });
    for (let r = 0; r < round; r++) { play(d, some); d.next(3); }
    const env = new Map(d.all.map((a) => [a.id, some(a)]));
    d.all.forEach((a, i) => d.act(a, { kind: 'write', ...env.get(a.id) }, i));
    for (const a of [d.homes[0], d.homes[3], d.producers[0], d.producers[2]]) {
      const top = d.best(a, d.lists());
      const mine = d.env.get(a.id);
      const values = [];
      for (let price = 0; price <= AUCTION.max; price += 15) for (const more of round === 2 ? [0, 1, 2] : [0]) {
        d.env.set(a.id, { ...d.read(a, { price, car: more * 45, wind: more }), at: mine.at });
        const { bids, asks } = d.lists();
        values.push(d.value(a, d.outcome(a, bids, asks)));
      }
      d.env.set(a.id, mine);
      assert.ok(Math.max(...values) <= top.eur + 0.01, `${a.id} on evening ${round + 1}: ${Math.max(...values)} is more than ${top.eur}`);
    }
  }
});

console.log('The Blind Auction: what an evening leaves behind');
await check('no dinner: tomorrow it is worth €30 more to you. After a dinner you are not hungry any more', () => {
  const t = auction();
  const [h, other] = t.homes;
  const { worth } = t.me(h).day;
  const before = t.me(other).day.worth;
  evening(t, (p) => (p === h ? { price: 0 } : p === other ? { price: t.me(p).day.worth } : null));
  tomorrow(t);
  assert.deepEqual([t.me(h).day.worth, t.me(h).day.hungry], [worth + AUCTION.hungry, AUCTION.hungry]);
  evening(t, (p) => (p === h ? { price: 0 } : null));
  tomorrow(t);
  assert.equal(t.me(h).day.worth, worth + 2 * AUCTION.hungry);
  if (t.me(other).day.evenings[0].paid !== null) assert.equal(t.me(other).day.evenings[1].worth, before);
  evening(t);
  assert.notEqual(t.me(h).day.evenings[2].paid, null, 'who is that hungry gets a brick');
});
await check('a plant that did not run is cold: it costs €10 more, once', () => {
  const t = auction();
  const [p] = t.plants;
  const { cost } = t.me(p).day;
  for (const _ of [1, 2]) {
    evening(t, (x) => (x === p ? { price: AUCTION.max } : null));
    assert.equal(t.me(p).day.evenings.at(-1).sold, 0);
    tomorrow(t);
    assert.deepEqual([t.me(p).day.cost, t.me(p).day.cold], [cost + AUCTION.cold, AUCTION.cold]);
  }
});
await check('the dial starts at your own number of yesterday, and it is on the screen', () => {
  const t = auction();
  const [h] = t.homes;
  assert.equal(t.me(h).day.last, null);
  t.say(h, write({ price: 65 }));
  t.next();
  tomorrow(t);
  assert.deepEqual([t.me(h).day.start.price, t.me(h).day.last], [65, { price: 65 }]);
});

console.log('The Blind Auction: the border cable');
await check('the sign on the cable is always true: wind means the middle or more, no wind the middle or less', () => {
  for (const seed of range(60)) for (const c of day([6, 3, 3], seed).cables.values()) for (const e of c.evenings) assert.ok(e.windy ? e.real >= 1 : e.real <= 1);
  assert.equal(new Set([...day([18, 9, 5]).cables.values()].map((c) => c.to)).size, 5, 'every Guardian has a cable to another country');
});
await check('more bricks than the cable can carry: €100 for each, and the whole class pays it together', () => {
  const t = range(50).map((seed) => auction({ seed })).find((x) => x.day.cables.get(x.guards[0].id).evenings[0].real === 0);
  evening(t, (p) => (p.role === 'GUARDIAN' ? { room: 2 } : p.role === 'PRODUCER' ? { price: AUCTION.max } : { price: 999 }));
  const [cable] = t.pub().day.cables;
  assert.ok(cable.over > 0 && cable.over === Math.min(cable.gave, t.homes.length) - cable.real, JSON.stringify(cable));
  assert.equal(t.day.repair, cable.over * AUCTION.tooMany);
  for (const p of everybody(t)) assert.deepEqual(t.day.bankLines(t.seat(p)).map((l) => l.eur), [-Math.round((cable.over * AUCTION.tooMany) / t.day.all.length)]);
});
await check('room that nobody used costs nothing', () => {
  const t = auction();
  evening(t, (p) => (p.role === 'GUARDIAN' ? { room: 2 } : p.role === 'HOUSEHOLD' ? { price: 0 } : null));
  assert.equal(t.day.repair, 0);
});

console.log('The Blind Auction: the wind of Wednesday');
await check('wind is only there on the third evening, and nobody knows it before it blows: also not the big screen', () => {
  const t = auction();
  assert.equal(t.me(t.plants[0]).day.windMax, null);
  tomorrow(evening(t));
  tomorrow(evening(t));
  const [p] = t.plants;
  assert.equal(t.me(p).day.windMax, AUCTION.windMax);
  assert.ok(t.me(t.homes[0]).day.car >= AUCTION.car[0] - 5, 'and homes also want a brick for the car');
  evening(t);
  assert.deepEqual([t.me(p).day.evenings[2].eur, t.me(p).day.evenings[2].lost], [null, null], 'the money waits for the wind');
  assert.equal(t.pub().day.rounds[2].wind, null);
  t.next();
  assert.equal(t.day.stage, 'wind');
  assert.equal(t.pub().day.rounds[2].wind, t.day.wind);
  assert.equal(typeof t.me(p).day.evenings[2].eur, 'number');
});
await check('sold and not there: €100 per brick. There and not sold: €20. And every brick of wind costs €10 to make', () => {
  const d = day([5, 2, 1]);
  assert.equal(d.windEur(2, 0), -200);
  assert.equal(d.windEur(2, 1), -10 - 100);
  assert.equal(d.windEur(1, 1), -10);
  assert.equal(d.windEur(0, 2), -20 + 40);
  for (const seed of range(12)) {
    const t = auction({ seed });
    tomorrow(evening(t));
    tomorrow(evening(t));
    const [p] = t.plants;
    evening(t, (x) => (x === p ? { price: AUCTION.max, wind: 2 } : null));
    const cash = purse(t, p);
    const { sold } = t.me(p).day.evenings[2].wind;
    t.next();
    assert.equal(purse(t, p) - cash, t.day.windEur(sold, t.day.wind));
  }
});
await check('the bill with the wind says that bad luck costs no points, and it is true: the wind that comes changes the euros, but never the points', () => {
  const plan = { plans: 0, unlucky: 0 };
  for (const seed of range(8)) for (const wind of [0, 1, 2]) {
    const t = auction({ seed });
    tomorrow(evening(t));
    tomorrow(evening(t));
    evening(t, (x) => (x.role === 'PRODUCER' ? { ...honest(t, x), wind: 2 } : null));
    const note = (p) => (new Phone().show(t.pub(), t.me(p)).match(/<p class="cm-moneynote">.*?<\/p>/) || [''])[0].replace(/<[^>]+>/g, '');
    assert.equal(note(t.plants[0]), '', 'the wind still has to come: nothing is decided');
    assert.match(note(t.homes[0]), /These euros decide your points/);
    t.day.wind = wind;
    t.next();
    assert.match(note(t.plants[0]), /all kinds of wind, so bad luck costs you no points/);
    const [p] = t.plants;
    const { eur, lost } = t.me(p).day.evenings[2];
    t.to('RESULTS');
    const now = [lost, t.pub().results[p.id].points];
    if (wind) {
      assert.deepEqual(now, plan.points, 'other wind, the same points');
      plan.unlucky += eur > plan.eur;
    } else Object.assign(plan, { points: now, eur });
    plan.plans++;
  }
  assert.ok(plan.unlucky > 8, `more wind brought more euros ${plan.unlucky} times`);
});
await check('all winds have the same chance', () => {
  const seen = [0, 0, 0];
  for (const seed of range(300)) seen[day([3, 1, 1], seed).wind]++;
  assert.ok(seen.every((n) => n > 70), seen.join());
});

console.log('The Blind Auction: points');
await check('the best envelope every evening gives 100 points, and who never touches the dial gets 30 at most', () => {
  const t = auction({ homes: 5, producers: 3, guardians: 1 });
  const [h, lazy] = t.homes;
  for (const _ of range(3)) {
    everybody(t).filter((p) => p !== lazy).forEach((p) => t.say(p, write(honest(t, p))));
    if (t.day.round) t.until(() => t.day.stage === 'open', 70000);
    else t.next();
    if (t.day.round === 2) t.next();
    t.next();
  }
  t.to('RESULTS');
  const { points } = t.me(lazy).scores.auction;
  assert.ok(points <= GRADES.auction.home.passive, `${points} points`);
  const e = t.me(h).scores.auction;
  const lost = total(t.day.st.get(h.id).evenings.map((x) => x.lost)) / 3;
  assert.equal(e.points, Math.max(0, 100 - Math.round(2 * lost)));
  for (const p of everybody(t)) assert.equal(total(t.me(p).scores.auction.rows.filter((r) => r.eur !== undefined).map((r) => r.eur)), t.me(p).scores.auction.net, `${p.name}: the rows add up`);
});
await check('a Guardian who follows the sign does better than one who always opens everything', () => {
  const points = (room) => total(range(12).map((seed) => {
    const t = auction({ seed });
    for (const _ of range(3)) {
      evening(t, (p) => (p.role === 'GUARDIAN' && room !== null ? { room } : null));
      if (t.day.round === 2) t.next();
      t.next();
    }
    return t.to('RESULTS').me(t.guards[0]).scores.auction.points;
  })) / 12;
  const [sign, all] = [points(null), points(2)];
  assert.ok(sign > all + 10, `${sign} against ${all}`);
});
await check('a pause stops the clock, and the host can give more time', () => {
  const t = tomorrow(evening(auction()));
  const end = t.day.stageEnd;
  t.g.pause(true, t.now);
  t.wait(30000);
  t.g.pause(false, t.now);
  assert.ok(t.day.stageEnd >= end + 29000);
  const now = t.day.stageEnd;
  t.g.addTime(30, t.now);
  assert.equal(t.day.stageEnd, now + 30000);
});
