// Who wins? The richest player. The same order on the big screen and on every phone, and equal money is a shared place.
import { check, assert, Table } from './kit.js';
import { Phone, BigScreen, ControlScreen } from './screens.js';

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
await check('the control screen gives the same places as the podium: shared ones too, and also when the winner is not there any more', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 4 }).start();
  while (t.g.phase !== 'FINAL') t.next().wait(2000);
  const desk = new ControlScreen();
  const asked = (banks, off = -1) => {
    const pub = t.pub();
    pub.players.forEach((p, i) => { p.bank = banks[i]; p.connected = i !== off; });
    const names = Object.fromEntries(pub.players.map((p) => [p.name, p.bank]));
    const list = [...desk.show(pub, t.desk()).stage.matchAll(/<li data-key="n-[^"]*">(.*?)<\/li>/gs)].map((m) => m[1].replace(/<[^>]*>/g, '').trim());
    return list.map((x) => { const who = Object.keys(names).find((n) => x.includes(n)); return x.slice(x.indexOf(who) + who.length).trim().replace(/^[,:]\s*/, ''); });
  };
  assert.deepEqual(asked([1500, 1400, 1400, 1300, 1200, 1100]), ['won, with €1,500', 'second, with €1,400', 'second, with €1,400']);
  assert.deepEqual(asked([1500, 1500, 1400, 1300, 1200, 1100]), ['won, with €1,500', 'won, with €1,500', 'third, with €1,400']);
  assert.deepEqual(asked([1500, 1400, 1300, 1200, 1100, 1000], 0), ['second, with €1,400', 'third, with €1,300', 'place 4, with €1,200']);
});
await check('nobody gets a prize for 0 points', () => {
  const t = new Table({ homes: 3, producers: 2, guardians: 1, seed: 4 }).start();
  while (t.g.phase !== 'FINAL') t.next().wait(2000);
  const pub = t.pub();
  const prizes = () => [...big.show(pub).stage.matchAll(/<small>(Best [^<]*)<\/small><b>[^<]*<\/b><span>(\d+) points/g)].map((m) => [m[1], Number(m[2])]);
  pub.players.forEach((p) => Object.values(p.byLevel).forEach((x) => { x.points = 50; }));
  assert.deepEqual(prizes(), [['Best Smart Household', 50], ['Best Power Producer', 50], ['Best Grid Guardian', 50]]);
  pub.players.filter((p) => p.role === 'GUARDIAN').forEach((p) => Object.values(p.byLevel).forEach((x) => { x.points = 0; }));
  assert.deepEqual(prizes(), [['Best Smart Household', 50], ['Best Power Producer', 50]]);
});
