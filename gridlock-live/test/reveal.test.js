// The debrief after a level (public/js/host/reveal.js): the numbers on the first page have to be what really happened in this game.
// Everything is counted again here from the engine, not from what the screen got.
import { check, assert, total, range, Table, ORDER } from './kit.js';
import { People } from './people.js';
import { BigScreen } from './screens.js';

const big = await BigScreen.open();
const R = big.GL.host.reveal;
const plain = (x) => JSON.parse(JSON.stringify(x));

/** All levels with a scripted class. Calls `at(level, t, pub)` when the results of a level are on the screen, and returns the podium. */
function game(seed, at, size = { homes: 6, producers: 4, guardians: 1 }) {
  const t = new Table({ ...size, seed, settings: { auto: true } });
  const people = new People(t.g, { seed });
  t.start('market');
  let level = null;
  for (let n = 0; t.g.phase !== 'FINAL' && n < 20000; n++) {
    if (t.g.phase === 'RESULTS' && t.g.level !== level) {
      level = t.g.level;
      at(level, t, t.pub());
    }
    if (['BRIEF', 'RESULTS'].includes(t.g.phase) && t.now > t.g.phaseStarted + 5000) t.next();
    people.step(t.now);
    t.wait(300);
  }
  assert.equal(level, ORDER.at(-1));
  return t.pub();
}
const COUNT = {
  market(t, x) {
    const { days, hh } = t.g.L;
    const paid = days.map((d) => total(d.market.demand.map((n, s) => n * d.market.price[s])) + (d.flag === null ? 0 : 20 * d.market.demand[d.flag]));
    x.bills.forEach((b, i) => assert.ok(Math.abs(b.now - paid[i] / hh.length) <= 0.5, `day ${i + 1}: ${b.now} against ${paid[i] / hh.length}`));
    assert.equal(x.gas, total(days.flatMap((d) => d.market.stacks.map((s) => s.gas.acc + s.import))));
    assert.ok(x.gasHabit >= x.gas - 3, 'the old habit needs about as much gas, or more');
    assert.ok(x.saved > 0 && x.saved < 100, `${x.saved}%`);
    assert.equal(x.hems.total, hh.length);
  },
  balance(t, x) {
    const d = t.g.L.day;
    assert.equal(x.rows.length, 4);
    assert.equal(x.helps, total(d.days.map((r) => r.helps.length)));
    assert.equal(x.own, total(d.days.map((r) => r.started)));
    for (const r of x.rows.filter((y) => y.dir)) assert.equal(r.started + r.helps + r.emergency + (r.dark || 0), r.need, 'every problem is solved by somebody');
    const ledgers = t.g.L.prod.map((p) => p.ledger);
    assert.ok(x.repair.bricks > 0 && x.repair.eur > 0);
    assert.ok(ledgers.every((l) => Number.isFinite(l.promise)));
  },
  trade(t, x) {
    const d = t.g.L.day;
    const people = d.deals.filter((y) => y.seller !== 'Robot shop'); // the shop always asks the same
    assert.equal(x.deals, people.length);
    if (people.length) assert.equal(x.price, Math.round(total(people.map((y) => y.price)) / people.length));
    assert.equal(x.broken, 6, 'zero, one, two and three bricks in the envelopes');
    assert.equal(x.booked, total(d.booked));
    assert.ok(x.early.bricks > 0 && x.late.bricks > 0);
  },
  auction(t, x) {
    const { results, homes, producers, st } = t.g.L.day;
    assert.equal(x.rounds.length, 3);
    const ate = (r) => homes.filter((a) => st.get(a.id).evenings[r].paid !== null).length;
    assert.deepEqual(x.rounds.map((r) => r.dinners), range(3).map(ate));
    assert.equal(x.dinners, total(range(3).map(ate)));
    // on Monday every pair has its own price: what the homes paid minus what the sellers got
    const paid = total(homes.map((a) => st.get(a.id).evenings[0].paid || 0));
    const got = total(producers.map((a) => st.get(a.id).evenings[0]).map((e) => e.sold * e.price)) + 60 * results[0].asks.slice(0, results[0].deals).filter((s) => s.what === 'cable').length;
    assert.equal(x.gap, paid - got);
    const winds = producers.map((a) => st.get(a.id).evenings[2].wind);
    assert.deepEqual(x.wind, { sold: total(winds.map((w) => w.sold)), late: total(winds.map((w) => Math.max(0, w.sold - w.came))) });
  },
  race(t, x) {
    const d = t.g.L.day;
    assert.equal(x.races.length, d.results.length);
    assert.ok(x.races.length === 7 || x.dark, 'only a blackout makes the evening shorter: the rest of that round is not played');
    const helps = total([...d.st.values()].map((s) => s.helps.length));
    assert.equal(x.got, helps + x.factory);
    const given = [...d.st.values()].flatMap((s) => s.helps).filter((h) => d.calls[h.at].kind === 'rush');
    assert.equal(x.price, given.length ? Math.round(total(given.map((h) => h.price)) / given.length) : null, 'only bricks that a player gave: not the free ones from the sun, and not the factory');
    assert.equal(x.bill, total([...d.st.values()].map((s) => s.eur)) + 200 * x.factory);
    assert.equal(x.dark, x.races.filter((r) => r.dark).length);
    assert.equal(x.fee, Math.round(x.bill / t.g.L.actors.size));
    assert.equal(-x.fee, total(t.g.L.results[t.homes[0].id].bank.lines.filter((l) => l.k === 'fee').map((l) => l.eur)) || 0, 'the same as on the bank statement');
  },
};

console.log('the debrief: the numbers of this class');
const seen = Object.fromEntries(ORDER.map((level) => [level, []]));
const failures = Object.fromEntries(ORDER.map((level) => [level, []]));
const paid = [];
const podiums = [];
for (const seed of range(8)) {
  const from = paid.length;
  const end = game(seed + 1, (level, t, pub) => {
    try {
      const x = plain(R.numbers(pub));
      seen[level].push(x);
      COUNT[level](t, x);
    } catch (e) {
      failures[level].push(`game ${seed + 1}: ${e.stack.split('\n').slice(0, 5).join(' | ')}`);
    }
    if (pub.cards) paid.push({ pub, p: plain(R.paid(pub)), stats: t.g.L.cards.stats() });
  });
  podiums.push({ end, levels: paid.slice(from).map((x) => x.p.list) });
}
for (const level of ORDER) await check(`${level}: the same as counted by hand, in 8 games`, () => {
  assert.deepEqual(failures[level], []);
  assert.equal(seen[level].length, 8);
});
await check('the lesson of the numbers comes out: moving power saves gas, and repairing in advance is cheaper than at the last minute', () => {
  const g = seen.market;
  assert.ok(total(g.map((x) => x.gasHabit)) > 1.3 * total(g.map((x) => x.gas)), 'much less gas than with the old habit');
  const per = (list, k) => total(list.map((x) => x[k].eur)) / total(list.map((x) => x[k].bricks));
  assert.ok(per(seen.trade, 'early') < per(seen.trade, 'late') - 10, `€${Math.round(per(seen.trade, 'early'))} in advance, €${Math.round(per(seen.trade, 'late'))} at the last minute`);
});

console.log('the debrief: what did the secret cards pay?');
await check('every card with the number of players and the average, and the best one of the cards that were played', () => {
  assert.ok(paid.length > 20);
  for (const { p, stats } of paid) {
    for (const x of p.list) assert.deepEqual([x.n, x.avg], [stats.by[x.id].n, stats.by[x.id].avg]);
    const played = p.list.filter((x) => x.n);
    assert.equal(p.list.find((x) => x.id === p.best).avg, Math.max(...played.map((x) => x.avg)));
  }
});
await check('the sentence under it never says that cheating paid when it did not', () => {
  for (const { p } of paid) {
    const at = (id) => p.list.find((x) => x.id === id);
    if (/cheating paid/.test(p.verdict)) assert.ok(at('dirty').avg > at('fair').avg);
    if (/did not pay/.test(p.verdict)) assert.ok(at('dirty').avg <= at('fair').avg);
    if (/Nobody cheated/.test(p.verdict)) assert.equal(at('dirty').n, 0);
  }
});

await check('the podium shows the same money as all levels together, and asks about the card that paid best', () => {
  for (const { end, levels } of podiums) {
    assert.equal(levels.length, ORDER.length);
    for (const id of ['fair', 'dirty', 'generator']) {
      const l = levels.map((list) => list.find((x) => x.id === id));
      const n = total(l.map((x) => x.n));
      assert.deepEqual(end.paid[id], { n, avg: n ? Math.round(total(l.map((x) => x.n * (x.avg || 0))) / n) : null });
    }
    const best = Object.entries(end.paid).filter(([, x]) => x.n).sort((a, b) => b[1].avg - a[1].avg)[0][0];
    const { stage, side } = big.show(end);
    assert.ok(side.includes(big.GL.SCRIPT.FINAL.best[best]), best);
    assert.ok(stage.includes('What paid best?'));
  }
});

console.log('the debrief: the real world');
await check('every level has a real name, who does what there, what is different from the game, a theory and a true case with its source', () => {
  for (const level of ORDER) {
    const r = R.REAL[level];
    assert.ok(r.name && r.sub && r.text.length >= 2 && r.diff.length > 80 && r.who.length >= 3, `level ${level}`);
    const c = R.CASES[level];
    assert.ok(c.head && c.text.length > 100 && c.source.length > 15 && c.ask.length === 2, `case ${level}`);
    const th = R.THEORY[level];
    assert.ok(th.name && th.text.length === 2 && th.cheat.length === 2, `theory ${level}`);
  }
});
