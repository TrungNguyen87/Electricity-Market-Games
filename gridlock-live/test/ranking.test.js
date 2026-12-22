// Who wins? The richest player. The same order on the big screen and on every phone, and equal money is a shared place.
import { check, assert, Table } from './kit.js';
import { Phone, BigScreen } from './screens.js';

const phone = new Phone();
const big = await BigScreen.open();
const { GL } = phone;

console.log('who wins?');
await check('equal money shares a place, and the next one is not moved up', () => {
  const list = [900, 1500, 1500, 1200, 1200, 300].map((bank, i) => ({ id: `p${i}`, bank, points: i }));
  assert.deepEqual(list.map((p) => GL.rankOf(list, p.id)), [5, 1, 1, 3, 3, 6]);
  assert.equal(GL.rankOf(list, 'nobody'), 0);
  assert.equal(GL.rankOf(list, 'p5', 'points'), 1, 'inside one level the points count');
});
await check('the podium on the big screen and on every phone: the same three people, richest first, stars do not matter', () => {
  const t = new Table({ homes: 5, producers: 3, guardians: 1, seed: 4 }).start();
  while (t.g.phase !== 'FINAL') t.next().wait(2000);
  const pub = t.pub();
  pub.players.forEach((p, i) => {
    p.bank = 1000 + ((i * 377) % 1000);
    p.secret = p.bank - 1500 - i; // without the cards the last one would win
    p.stars = 12 - i;
  });
  const order = pub.players.slice().sort((a, b) => b.bank - a.bank);
  const html = big.show(pub).stage;
  const steps = [...html.matchAll(/data-key="st-([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(steps, [order[1], order[0], order[2]].map((p) => p.id), 'second, first, third');
  const rest = [...html.matchAll(/data-key="rk-([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(rest, order.slice(3).map((p) => p.id));
  order.forEach((p, i) => {
    const own = phone.show(pub, { ...t.me(t.g.players.get(p.id)), bank: p.bank });
    const board = [...own.matchAll(/class="cm-row[^"]*" data-key="b-([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(board, order.slice(0, 6).map((x) => x.id));
    assert.match(own, new RegExp(`You finished ${i + 1}(st|nd|rd|th) of 9 players`));
    const without = 9 - pub.players.indexOf(p);
    if (without === i + 1) assert.doesNotMatch(own, /Without the secret cards/);
    else assert.match(own, new RegExp(`Without the secret cards: ${without}(st|nd|rd|th)\\.`));
  });
  const jumps = order.map((p, i) => ({ p, from: 9 - pub.players.indexOf(p), to: i + 1 })).sort((a, b) => b.from - b.to - (a.from - a.to));
  assert.match(html, new RegExp(`Biggest surprise</small><b>${jumps[0].p.name}</b><span>from place ${jumps[0].from} to place ${jumps[0].to}`));
});
