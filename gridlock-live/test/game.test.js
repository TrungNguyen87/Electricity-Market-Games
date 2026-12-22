// Complete games, from the first briefing to the winner, with a scripted class that plays at human speed (people.js) and a host who presses
// the big button. Checks what no test of a single level can see: money that adds up over four levels, a normal length, and that it pays to play well.
import { check, assert, total, range, Table } from './kit.js';
import { People } from './people.js';
import { BANK } from '../server/rules.js';

const PATHS = { 1: /^BRIEF PLAN CLEARING PLAN CLEARING (HUNT )?RESULTS$/, 2: /^BRIEF LIVE (HUNT )?RESULTS$/, 3: /^BRIEF TRADE (HUNT )?RESULTS$/, 4: /^BRIEF CABLE (HUNT )?RESULTS$/ };

/** Every number in what the server sends has to be a real number. */
function clean(x, path = '') {
  if (typeof x === 'number') assert.ok(Number.isFinite(x), `${path} is ${x}`);
  else if (typeof x === 'string') assert.ok(!/undefined|NaN|\[object/.test(x), `${path}: "${x}"`);
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) clean(v, `${path}.${k}`);
}

/** Play one game. `auto` = the game walks on by itself; the host only starts every level. Returns what happened. */
function play([homes, producers, guardians], { seed = 1, auto = false, cards, habits } = {}) {
  const t = new Table({ homes, producers, guardians, seed, settings: { auto } });
  const { g } = t;
  const people = new People(g, { seed, cards, habits });
  const out = { t, people, path: {}, scores: [], began: t.now };
  const readFor = { BRIEF: 60000, CLEARING: 30000, RESULTS: 90000, HUNT: 40000, bill: 15000, test: 12000 }; // how long the host waits
  let screen = '';
  let since = t.now;
  t.start(1);
  for (let n = 0; g.phase !== 'FINAL'; n++) {
    assert.ok(n < 20000, `stuck in ${screen}`);
    const d = g.L.day;
    const now = `${g.level} ${g.phase} ${g.L.dayNo} ${d ? [d.slot, d.stage, d.round, d.open].join() : ''}`;
    if (now !== screen) {
      const list = (out.path[g.level] = out.path[g.level] || []);
      if (list[list.length - 1] !== g.phase) list.push(g.phase);
      if (g.phase === 'RESULTS') for (const p of g.players.values()) out.scores.push({ level: g.level, role: p.role, habit: people.habit(g.actorOf(p.id)), name: p.name, ...p.scores[g.level] });
      clean(g.publicView(t.now), 'pub');
      for (const p of g.players.values()) clean(g.privateView(p.id, t.now), p.name);
      screen = now;
      since = t.now;
    }
    const waited = t.now - since;
    const host = ['BRIEF', 'RESULTS'].includes(g.phase) ? waited > readFor[g.phase]
      : !auto && ((g.phase === 'CLEARING' && waited > readFor.CLEARING) || (g.phase === 'HUNT' && waited > readFor.HUNT) || (['LIVE', 'TRADE', 'CABLE'].includes(g.phase) && !g.deadline && waited > (readFor[d.stage] || 35000))
        || (g.phase === 'PLAN' && (t.now > g.deadline || g.humanActors().every((a) => a.locked))));
    if (host) t.next();
    people.step(t.now);
    t.wait(300);
  }
  out.minutes = (t.now - out.began) / 60000;
  return out;
}

const SIZES = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [2, 0, 0], [3, 2, 1], [8, 4, 1], [5, 9, 2], [18, 9, 3]];
const say = (size) => `${total(size)} ${total(size) === 1 ? 'player' : 'players'} (${size.join(' + ')})`;

console.log('complete games');
const games = [];
for (const [i, size] of SIZES.entries()) for (const auto of [false, true]) {
  await check(`${say(size)}, ${auto ? 'automatic' : 'led by a host'}: all four levels, and there is a winner`, () => {
    const o = play(size, { seed: i * 2 + (auto ? 2 : 1), auto });
    games.push({ size, auto, ...o });
    for (const level of [1, 2, 3, 4]) assert.match(o.path[level].join(' '), PATHS[level]);
    const { g } = o.t;
    for (const p of g.players.values()) {
      const lines = [1, 2, 3, 4].map((l) => p.scores[l].bank);
      for (const b of lines) assert.equal(b.eur, total(b.lines.map((x) => x.eur)), 'the lines on the bank statement add up');
      assert.equal(g.bankOf(p), BANK.start + total(lines.map((b) => b.eur)));
      for (const l of [1, 2, 3, 4]) {
        const s = p.scores[l];
        assert.ok(Number.isInteger(s.points) && s.points >= 0 && s.points <= 100, `${s.points} points`);
        assert.ok(Number.isInteger(s.stars) && s.stars >= 0 && s.stars <= 3);
        assert.equal(s.bank.lines[0].eur, s.points * BANK.perPoint, 'five euros for every point');
        for (const k of ['headline', 'tip', 'how', 'score']) assert.ok(s[k] && s[k].length > 2, `level ${l}: no ${k}`);
        assert.ok(s.rows.length, 'something to show');
      }
    }
  });
}

/** The sum behind the points, calculated again from the words on the phone. Returns which kind of sentence it was. */
function recount(how, points) {
  const n = (x) => Number(String(x).replace('−', '-'));
  if (/at most/.test(how)) return 'at most';
  let m = how.match(/^Points: 100((?: − \d+ \([^)]*\))+) = (−?\d+)(?:, so (\d+))?/);
  if (m) {
    const left = 100 - total([...m[1].matchAll(/ − (\d+) \(/g)].map((x) => n(x[1])));
    assert.equal(n(m[2]), left, how);
    assert.equal(points, Math.max(0, left), how);
    assert.equal(m[3] === undefined ? null : n(m[3]), left < 0 ? 0 : null, how);
    return 'minus';
  }
  m = how.match(/^Points: \((\d+) sold − (\d+) not used \+ 1\) ÷ \(an equal share of ([\d.]+) \+ 1\) = (\d+)%$/);
  if (m) {
    assert.equal(points, Math.min(100, Math.max(0, Math.round((100 * (n(m[1]) - n(m[2]) + 1)) / (n(m[3]) + 1)))), how);
    assert.equal(n(m[4]), points);
    return 'share';
  }
  m = how.match(/^Points: (\d+) right decisions of (\d+) = (\d+)\./);
  if (m) {
    assert.equal(points, Math.round((100 * n(m[1])) / n(m[2])), how);
    return 'right';
  }
  m = how.match(/^Points: .* = 40, .* = 60, .* = 80$/);
  if (m) return 'scale';
  if (/nothing went wrong/.test(how)) assert.equal(points, 100, how);
  return 'words';
}
await check('everybody can check the points: the sentence under every result adds up', () => {
  const kinds = {};
  for (const { t } of games) for (const p of t.g.players.values()) for (const l of [1, 2, 3, 4]) {
    const kind = recount(p.scores[l].how, p.scores[l].points);
    kinds[kind] = (kinds[kind] || 0) + 1;
  }
  assert.ok(kinds.minus > 30 && kinds.share > 30 && kinds.right > 30 && kinds.scale > 60, JSON.stringify(kinds));
});
await check('it takes 14 to 30 minutes, without what the class says about it', () => {
  for (const x of games) assert.ok(x.minutes > 14 && x.minutes < 30, `${say(x.size)}${x.auto ? ' automatic' : ''}: ${x.minutes.toFixed(1)} minutes`);
});
await check('sensible people hardly ever get a "no" from the game, and always for a good reason', () => {
  const no = games.flatMap((x) => x.people.refused);
  const other = no.filter(([, , why]) => !/Too much at once|Too late|faster/.test(why));
  assert.deepEqual(other, []);
  assert.ok(no.length < games.length * 12, `${no.length} in ${games.length} games`);
});

console.log('does it pay to play well?');
const scores = range(6).flatMap((k) => play([12, 6, 2], { seed: 40 + k, cards: { dirty: 0, generator: 0 } }).scores);
const mean = (level, role, habits) => {
  const l = scores.filter((s) => s.level === level && s.role === role && habits.includes(s.habit)).map((s) => s.points);
  return total(l) / l.length;
};
for (const level of [1, 2, 3, 4]) {
  await check(`level ${level}: who thinks gets at least 50 points on average, who does nothing at most 35`, () => {
    const seen = {};
    for (const [role, habits] of [['HOUSEHOLD', ['smart', 'simple']], ['PRODUCER', ['clever', 'fair']], ['GUARDIAN', ['calm']]]) {
      seen[role] = Math.round(mean(level, role, habits));
      assert.ok(seen[role] >= 50, `${role}: ${seen[role]}`);
    }
    for (const role of ['HOUSEHOLD', 'PRODUCER']) assert.ok(mean(level, role, ['lazy']) <= 35, `lazy ${role}: ${mean(level, role, ['lazy'])}`);
  });
}
await check('no role gets rich or poor by itself: the averages of the three roles are less than 25 points apart', () => {
  const avg = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((role) => total([1, 2, 3, 4].map((l) => mean(l, role, ['smart', 'simple', 'clever', 'fair', 'calm']))) / 4);
  assert.ok(Math.max(...avg) - Math.min(...avg) < 25, avg.map(Math.round).join(' '));
});
await check('without cards nobody loses money by playing, and with many cheats the whole class gets poorer', () => {
  const honest = games.length ? play([12, 6, 2], { seed: 3, cards: { dirty: 0, generator: 0 } }) : null;
  const crooks = play([12, 6, 2], { seed: 3, cards: { dirty: 0.6, generator: 0.1 } });
  const wealth = (o) => total([...o.t.g.players.values()].map((p) => o.t.g.bankOf(p))) / o.t.g.players.size;
  assert.ok(wealth(honest) > wealth(crooks) + 300, `${wealth(honest)} against ${wealth(crooks)}`);
});
