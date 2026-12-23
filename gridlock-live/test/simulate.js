// A complete game over the wire: a real server, one host and seven phones on real connections, all levels, cards and the hunt.
// The phones only know what the server tells them, just like in class. On the way one phone loses its connection, somebody comes in late,
// and the host reloads the page.
import { check, assert, total } from './kit.js';
import { startServer, openRoom, until } from './net.js';

const server = await startServer();
const S4 = [0, 1, 2, 3];
try {
  let host = await openRoom(server);
  const { code } = host;
  const PEOPLE = [['Sanne', 'HOUSEHOLD', 'fair'], ['Daan', 'HOUSEHOLD', 'dirty'], ['Noor', 'HOUSEHOLD', 'fair'], ['Bram', 'PRODUCER', 'generator'], ['Fatima', 'PRODUCER', 'fair'], ['Yusuf', 'PRODUCER', 'dirty'], ['Lotte', 'GUARDIAN', 'fair']];
  const phones = await Promise.all(PEOPLE.map(([name, role]) => server.client(name).join(code, role)));
  const cardOf = new Map(PEOPLE.map(([name, , card]) => [name, card]));
  await until(() => host.pub.players.length === 7, 'seven players');

  /** What does this player do now? One message, or nothing. Based only on what is on the phone. */
  function think(pub, me, name) {
    if (!me || me.pending) return null;
    const { cards, day } = me;
    if (cards) {
      if (cards.open && !cards.chosen) return { t: 'card', card: cardOf.get(name) || 'fair' };
      if (cards.canUse && !cards.armed && cards.card !== 'fair') return { t: 'use', on: true };
      const hunt = pub.cards.hunt;
      if (pub.phase === 'HUNT' && hunt && hunt.stage === 'point') {
        const suspects = hunt.suspects.filter((x) => x.id !== me.id && !hunt.picks.some((p) => p.id === x.id));
        if (me.role === 'GUARDIAN') return cards.left && suspects.length && !pub.cards.inspectAt ? { t: 'inspect', id: suspects[0].id } : null;
        return cards.pointed || !suspects.length ? null : { t: 'point', id: suspects[0].id };
      }
    }
    if (pub.phase === 'PLAN') {
      if (me.locked) return null;
      if (me.role === 'PRODUCER') return S4.some((s) => me.gas[s] !== me.share[s]) ? { t: 'autofit' } : { t: 'lock', v: true };
      if (me.role === 'GUARDIAN') {
        const top = pub.market.demand.indexOf(Math.max(...pub.market.demand));
        return pub.flag === top ? { t: 'lock', v: true } : { t: 'flag', slot: top };
      }
      if (me.fuseTrip) return { t: 'fuse:reset' };
      if (pub.dayNo === 1) return me.hems.on ? { t: 'lock', v: true } : { t: 'hems', on: true, strategy: 'bill' };
      return me.sched.bat[3] === -2 ? { t: 'lock', v: true } : { t: 'sched', ev0: 2, ev1: 0, laundry: 3, bat: [0, 0, 0, -2] };
    }
    const act = (kind, more) => ({ t: 'act', kind, ...more });
    const now = pub.day;
    if (!now || !day) return null;
    if (pub.phase === 'LIVE' && now.dir) {
      if (now.stage === 'own' && me.role === 'PRODUCER' && day.n === null) return act('choose', { n: name === 'Bram' ? 0 : 1 });
      if (now.stage === 'help' && me.role === 'HOUSEHOLD' && !day.helped && now.price >= day.tag) return act('help');
      if (now.stage === 'help' && day.onDuty && now.left > now.helps.length && !now.atLimit && Date.now() - now.priceAt > day.raiseMs + 200) return act('price');
    }
    if (pub.phase === 'TRADE' && now.open < 4) {
      const s = now.open;
      const x = day.slots[s];
      if (me.role === 'PRODUCER' && x.pos < 0) return x.gasLeft ? act('gas', { slot: s }) : act('take', { slot: s, side: 'buy', price: 120 });
      if (me.role === 'PRODUCER' && x.pos > 0 && !x.whyOffer) return act('offer', { slot: s, side: 'sell', price: 40 });
      if (me.role === 'HOUSEHOLD' && !x.whyBuy && s < 3 && now.orders.some((o) => o.slot === s && o.side === 'sell' && o.price <= 40 && o.pid !== me.id)) return act('take', { slot: s, side: 'buy', price: 40 });
      if (me.role === 'GUARDIAN' && !x.whyBuy && x.chance * 200 > 60 && now.orders.some((o) => o.slot === s && o.side === 'sell' && o.price <= 60)) return act('take', { slot: s, side: 'buy', price: 60 });
    }
    if (pub.phase === 'BID' && now.stage === 'write' && !day.mine) {
      const part = now.round ? 1 : 0.8; // a bargain on Monday, the real number after that
      if (me.role === 'HOUSEHOLD') return act('write', { price: day.worth * part, car: day.car });
      if (me.role === 'PRODUCER') return act('write', { price: day.cost / part, wind: name === 'Bram' ? 2 : 1 });
      return act('write', { room: day.windy ? 2 : 0 });
    }
    if (pub.phase === 'RACE') {
      if (now.stage === 'forecast' && day.onDuty) {
        const n = Math.max(1, now.forecast.mid + (day.more ? 1 : -1));
        return now.places === n ? null : act('places', { n });
      }
      if (now.stage === 'race' && now.open && me.role !== 'GUARDIAN' && !day.no && now.step >= (name === 'Daan' ? 2 : 1)) return act('help');
    }
    return null;
  }
  const last = new Map(); // nobody sends the same thing twice in a row for the same screen
  let sentAt = 0;
  /** The next message of this phone, or null when it has nothing to do (any more) on this screen. */
  const wish = (c) => {
    const { pub, me } = c;
    const m = think(pub, me, c.name);
    const key = m && JSON.stringify([m, pub.phase, pub.dayNo, pub.day && [pub.day.slot, pub.day.stage, pub.day.round, pub.day.open, pub.day.at], me.day]);
    return m && last.get(c.name) !== key ? { m, key } : null;
  };
  const wake = (c) => {
    c.onState = () => {
      const w = wish(c);
      if (!w) return;
      last.set(c.name, w.key);
      sentAt = Date.now();
      c.send(w.m);
    };
    if (c.pub) c.onState();
  };
  phones.forEach(wake);
  const press = () => host.send({ t: 'h:skip' }); // the big button. After a level: go on, without the pages about real life
  const online = () => phones.filter((c) => c.closed === null);
  /** The host presses the big button as soon as nobody has anything left to do, until this phase. */
  async function on(level, phase) {
    const there = (c) => c.pub.phase === phase && c.pub.level === level;
    let pressed = 0;
    await until(() => {
      if (there(host)) return online().every(there);
      const now = Date.now();
      if (host.pub.day && host.pub.day.stage === 'race') return false; // a race ends by itself
      if (now - sentAt > 320 && now - pressed > 320) { // two rounds of news later
        press();
        pressed = now;
      }
      return false;
    }, `${phase} of level ${level}`, 60000);
  }

  console.log('a complete game over the wire');
  host.send({ t: 'h:setting', key: 'pace', value: 0.5 });
  await until(() => host.pub.settings.pace === 0.5, 'the pace');
  press();

  await check('The Sunny Bargain: two days, the HEMS on day 2, and everybody saves money', async () => {
    await on('market', 'RESULTS');
    const homes = phones.filter((c) => c.me.role === 'HOUSEHOLD');
    assert.equal(homes.length, 3);
    for (const c of homes) assert.ok(c.me.scores.market.points > 20, `${c.name}: ${c.me.scores.market.points} points`);
    assert.ok(host.pub.days.length === 2 && host.pub.days.every((d) => d.price.every((p) => [0, 10, 90, 100].includes(p))));
    assert.ok(homes.every((c) => c.me.hems.on), 'every home let the HEMS plan day 2');
  });
  await check('The Blind Auction: nobody but the game master could know what is in an envelope before they all open', async () => {
    await on('auction', 'BID');
    await until(() => phones.every((c) => c.me.day.mine), 'seven envelopes');
    assert.equal(host.pub.day.stage, 'write', 'Monday waits for the host');
    for (const c of [host, ...phones]) assert.equal(c.pub.day.lists, null, `${c.name || 'the big screen'} sees no numbers`);
    await on('auction', 'RESULTS');
    const { rounds, homes } = host.pub.day;
    assert.deepEqual(rounds.map((r) => r.round), [0, 1, 2]);
    assert.ok(rounds[1].dinners > homes / 2 && rounds[2].wind !== null, JSON.stringify(rounds));
    const points = phones.slice(0, 6).map((c) => c.me.scores.auction.points);
    assert.ok(total(points) / 6 > 45, `honest people earn ${points.join(', ')} points`);
  });
  await check('The Broken Promise: a phone loses its connection, and comes back in the same seat', async () => {
    await on('balance', 'LIVE');
    const lost = phones[1];
    lost.ws.terminate();
    await until(() => host.pub.players.find((p) => p.id === lost.id).connected === false, 'the empty seat');
    const back = await server.client(lost.name).join(code, 'GUARDIAN', lost.token);
    assert.equal(back.id, lost.id);
    assert.equal(back.me.role, 'HOUSEHOLD', 'the seat keeps its role');
    phones[1] = back;
    wake(back);
    await on('balance', 'RESULTS');
    const { day } = host.pub;
    assert.equal(day.days.length, 4);
    for (const d of day.days.filter((x) => x.dir)) assert.equal(d.started + d.helps + d.emergency + d.dark, d.need, 'every problem got solved, or the lights went out');
    assert.ok(day.days.some((d) => d.helps > 0) && day.days.some((d) => d.started > 0));
  });
  let late;
  await check('The Fix-It Shop: people trade, and somebody who comes in late waits for the next level', async () => {
    await on('trade', 'TRADE');
    late = await server.client('Late').join(code, 'PRODUCER');
    assert.equal(late.me.pending, true);
    wake(late);
    await on('trade', 'RESULTS');
    assert.ok(host.pub.day.traded.n > 3, `${host.pub.day.traded.n} deals`);
    assert.ok(host.pub.day.seen.every(Boolean), 'all four envelopes were opened');
    assert.ok(host.pub.repair.trade.eur / host.pub.repair.trade.bricks < 200);
  });
  await check('the host reloads the page, and is back in the same room', async () => {
    const again = await server.client('host').open();
    again.send({ t: 'host:resume', code, hostToken: host.hostToken });
    await until(() => again.pub && again.pub.phase === 'RESULTS', 'the same screen');
    host.ws.close();
    again.hostToken = host.hostToken;
    host = again;
  });
  await check('Rush Hour: seven races, everybody pays the grid fee, and the late player plays along', async () => {
    await on('race', 'RESULTS');
    assert.equal(late.me.pending, false);
    const { results, bill } = host.pub.day;
    assert.ok(results.length === 7 || results.some((r) => r.dark), `${results.length} races, and the lights stayed on`); // a cable that is too hot ends the races of that part of the day
    assert.ok(results.every((r) => r.got <= r.places && r.missing === Math.max(0, r.need - r.got)));
    const fee = Math.round(bill / host.pub.actors.length);
    for (const c of phones) assert.equal(total(c.me.scores.race.bank.lines.filter((l) => l.k === 'fee').map((l) => l.eur)) + fee, 0, c.name);
    assert.ok(phones.slice(0, 6).filter((c) => c.me.day.helps.length).length >= 4, 'most people helped');
  });
  await check('the winner is the richest player, and every bank statement adds up', async () => {
    await on('race', 'FINAL');
    await until(() => phones.every((c) => c.pub.phase === 'FINAL'), 'the podium on every phone');
    for (const c of phones) {
      assert.equal(c.me.bank, 1000 + total(Object.values(c.me.scores).flatMap((s) => s.bank.lines.map((l) => l.eur))), c.name);
      assert.equal(host.pub.players.find((p) => p.id === c.id).bank, c.me.bank);
    }
    const cards = (c) => Object.values(c.me.scores).map((s) => s.card.id);
    assert.ok(cards(phones[1]).every((x) => x === 'dirty') && cards(phones[0]).every((x) => x === 'fair'));
    assert.ok(Object.values(phones[1].me.scores).some((s) => s.card.tricks > 0), 'the cheat did use a trick');
  });
  await check('nobody was refused for a strange reason', () => {
    const odd = phones.concat(late).flatMap((c) => c.errors.map((e) => `${c.name}: ${e.msg}`)).filter((m) => !/faster|Too late|Not now|nothing left|not missing|full power|gate|closed|Give people|settled|The hunt is over/.test(m));
    assert.deepEqual(odd, []);
  });
  await check('back to the lobby: same people, a new game', async () => {
    host.send({ t: 'h:reset' });
    await until(() => host.pub.phase === 'LOBBY', 'the lobby');
    assert.equal(host.pub.players.length, 8);
    assert.ok(host.pub.players.every((p) => p.bank === 1000));
    assert.equal(server.errors, '');
  });
} catch (e) {
  process.exitCode = 1;
  console.error(`  ✗ ${e.stack}\n${server.errors.slice(0, 800)}`);
} finally {
  server.stop();
}
