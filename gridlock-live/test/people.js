// A scripted class for tests: people with different habits who play at human speed, straight on the engine (no browser, no network).
// Used by game.test.js (complete games on a fake clock) and visual/ (screens with a realistic situation).
//
//   const class1 = new People(game, { seed: 5 });
//   for (;;) { now += 150; class1.step(now); game.tick(now); }
//
// Everybody does one thing, and then waits 1.5 to 5 seconds. Habits:
//   homes      simple (moves one thing at a time to the cheapest moment), smart (calculates), lazy (does nothing), greedy (waits for more money)
//   producers  fair (makes its share, and repairs all it can), clever (looks at the prices first), waiter (hopes that the others solve it), lazy
//   guardians  calm (one decision at a time), lazy
import { unitOf } from '../server/balance.js';
import { bestDay } from '../server/hems.js';
import { paidBy } from '../server/cards.js';
import { makeRng } from '../server/random.js';
import { FLAG_FEE, TRADE } from '../server/rules.js';

const S4 = [0, 1, 2, 3];
const HOMES = ['simple', 'smart', 'simple', 'greedy', 'simple', 'lazy'];
const PLANTS = ['fair', 'clever', 'waiter', 'fair', 'clever', 'lazy'];
export const HABITS = { HOUSEHOLD: HOMES, PRODUCER: PLANTS, GUARDIAN: ['calm'] };

export class People {
  /** cards = share of the people who take the dirty card and the generator. */
  constructor(game, { seed = 1, habits = {}, cards = { dirty: 0.2, generator: 0.1 } } = {}) {
    this.g = game;
    this.rng = makeRng(seed * 7919 + 3);
    this.habits = { ...HABITS, ...habits };
    this.cards = cards;
    this.next = new Map();
    this.refused = []; // [who, message, answer]: a sensible person should hardly ever get a "no"
  }

  habit(a) {
    const same = [...this.g.L.actors.values()].filter((x) => x.human && x.role === a.role);
    const list = this.habits[a.role];
    return list[same.indexOf(a) % list.length];
  }

  /** Everybody whose turn it is does one thing. */
  step(now) {
    const { g, rng } = this;
    if (!g.L || g.paused) return;
    for (const a of rng.shuffle(g.humanActors())) {
      if (a.away) continue; // the phone is off
      if (!this.next.has(a.id)) this.next.set(a.id, now + 2000 + rng() * 5000);
      if (now < this.next.get(a.id)) continue;
      this.next.set(a.id, now + 1500 + rng() * 3500);
      const m = this.secret(a, now) || this.play(a, now);
      const answer = m && m();
      if (answer) this.refused.push([a.name, g.phase, answer]);
    }
  }

  // ───────────── the secret cards ─────────────
  secret(a, now) {
    const { g, rng, cards } = this;
    const c = g.L.cards;
    if (!c.on) return null;
    if (g.cardsOpen() && !c.chosen.has(a.id)) {
      const u = rng();
      const card = u < cards.dirty ? 'dirty' : u < cards.dirty + cards.generator && a.role !== 'GUARDIAN' ? 'generator' : 'fair';
      return () => g.chooseCard(a, card);
    }
    if (g.phase === 'HUNT' && c.stage === 'point') {
      const list = c.suspects().filter((x) => x.id !== a.id && !c.picks.some((p) => p.id === x.id) && !(c.card.get(a.id) === 'dirty' && c.paid.has(paidBy(a.id, x.id))));
      if (a.role === 'GUARDIAN') return list.length && c.picksLeft(a) && now > Math.max(g.phaseStarted + 7000, g.inspectAt) ? () => g.inspect(a, list[0].id, now) : null;
      if (!list.length || c.points.has(a.id)) return null;
      // most people follow the tips, and the crowd when that is a draw; some have their own idea
      const votes = (id) => [...c.points.values()].filter((x) => x === id).length;
      const best = list.sort((x, y) => y.tips - x.tips || votes(y.id) - votes(x.id));
      return () => g.pointAt(a, (rng() < 0.6 ? best[0] : rng.pick(best.slice(0, 5))).id, now);
    }
    const card = c.card.get(a.id);
    const round = g.trickRound();
    if (round === null || card === 'fair' || a.role === 'GUARDIAN' || c.armed.has(a.id)) return null;
    const last = c.rounds[c.rounds.length - 1];
    const wants = card === 'generator' ? last.count >= c.limit || rng() < 0.3 : last.count < c.limit || rng() < 0.3;
    return wants && rng() < 0.5 ? () => g.useCard(a, true) : null;
  }

  // ───────────── the real work ─────────────
  play(a, now) {
    const { g } = this;
    const how = this.habit(a);
    if (how === 'lazy') return null;
    if (g.phase === 'PLAN') return this.plan(a, how);
    const d = g.L.day;
    if (!d || d.done) return null;
    const act = (m) => () => g.act(a, m, now);
    if (g.phase === 'LIVE') return this.repair(a, how, d, act, now);
    if (g.phase === 'TRADE') return this.trade(a, how, d, act, now);
    if (g.phase === 'BID') return this.bid(a, how, d, act);
    if (g.phase === 'RACE') return this.race(a, how, d, act, now);
    return null;
  }

  /** The Sunny Bargain. */
  plan(a, how) {
    const { g, rng } = this;
    const L = g.L;
    if (L.quiet) return null;
    if (a.role === 'GUARDIAN') {
      if (g.onDuty() !== a) return null;
      const use = S4.map((s) => g.demandOf(s));
      const top = use.indexOf(Math.max(...use));
      return L.flag === null || use[top] > use[L.flag] * 1.1 ? () => g.setFlag(a, top) : null;
    }
    if (a.role === 'PRODUCER') return how === 'waiter' && a.acted ? null : () => g.autoFit(a);
    if (a.fuseTrip) return () => g.resetFuse(a);
    if (a.hems.on || a.locked) return null;
    if (L.dayNo > 0 && how !== 'greedy') return () => g.setHems(a, true, how === 'smart' ? 'bill' : 'loads');
    if (how === 'smart') {
      const b = bestDay({ others: g.othersOf(a), fleet: L.fleet, sched: a.sched, flag: L.flag });
      return b.now - b.bill >= 10 ? () => g.setSched(a, b.sched) : () => g.setLock(a, true);
    }
    const mk = g.computeMarket();
    const price = S4.map((s) => mk.price[s] + (L.flag === s ? FLAG_FEE : 0));
    const cheap = price.indexOf(Math.min(...price));
    const dear = price.lastIndexOf(Math.max(...price));
    const next = structuredClone(a.sched);
    const what = rng.pick(['car', 'car', 'laundry', 'battery']);
    if (what === 'battery') next.bat = S4.map((s) => (s === dear ? -1 : 0));
    else if (what === 'laundry') next.laundry = cheap;
    else next.ev[next.ev.findIndex((s) => s === null) >= 0 ? next.ev.findIndex((s) => s === null) : 0] = cheap;
    return JSON.stringify(next) === JSON.stringify(a.sched) ? null : () => g.setSched(a, next);
  }

  /** The Broken Promise. */
  repair(a, how, d, act, now) {
    if (d.noClock === undefined || !d.dir || now - d.stageAt < 2500) return null;
    if (a.role === 'PRODUCER' && d.stage === 'own' && !d.choice.has(a.id)) {
      const cheap = d.homes.filter((h) => d.tagOf(h) < unitOf(d.dir)).length; // so many homes help for less than my own gas costs
      const chance = (d.need - cheap) / (d.producers.length * d.max); // the producers together should repair the rest
      const some = Array.from({ length: d.max }, () => this.rng() < chance).filter(Boolean).length;
      return act({ kind: 'choose', n: { fair: d.max, clever: some }[how] || 0 });
    }
    if (d.stage === 'own' && d.canBet(a) && !d.bets.has(a.id)) return act({ kind: 'bet', price: this.rng.pick([0, ...d.prices.slice(0, 3)]) }); // almost never right at the end of the ladder
    if (d.stage !== 'help') return null;
    if (a.role === 'HOUSEHOLD' && !d.helps.some((h) => h.id === a.id)) return d.price - d.tagOf(a) >= (how === 'greedy' ? 20 : 0) ? act({ kind: 'help' }) : null;
    if (a.role === 'GUARDIAN' && d.onDuty() === a && now - d.priceAt > 3500 && !d.atLimit) return act({ kind: 'price' });
    return null;
  }

  /** The Fix-It Shop: one part of the day at a time, the first one first. */
  trade(a, how, d, act, now) {
    const { rng } = this;
    for (let s = d.open; s <= d.last; s++) {
      const left = d.left(s, now);
      const buy = d.best(s, 'buy', a.id);
      const sell = d.best(s, 'sell', a.id);
      const take = (side, o) => act({ kind: 'take', slot: s, side, price: o.price });
      const offer = (side, price) => (d.mine(a, s, side).length || d.whyNot(a, s, side) ? null : act({ kind: 'offer', slot: s, side, price }));
      let m = null;
      if (a.role === 'PRODUCER') {
        const pos = d.pos(a, s);
        if (pos < 0) {
          if (buy && buy.price <= 60) m = take('buy', buy);
          else if (left < 16000 || how === 'waiter') m = d.gasLeft(a, s) > 0 ? act({ kind: 'gas', slot: s }) : buy && take('buy', buy);
          else m = offer('buy', 60);
        } else if (pos > 0) m = sell && sell.price >= (left < 12000 ? 20 : 60) ? take('sell', sell) : offer('sell', 60);
      } else if (a.role === 'HOUSEHOLD') {
        if (sell && sell.price >= (how === 'greedy' ? 80 : 60) && !d.whyNot(a, s, 'sell', false)) m = take('sell', sell);
        else if (buy && buy.price <= 40 && s < 3 && !d.whyNot(a, s, 'buy', false)) m = take('buy', buy);
        else if (rng() < 0.5) m = offer('sell', 80) || (s < 3 && offer('buy', 20));
      } else if (d.onDuty(s) === a) {
        const worth = d.chance(d.booked[s]) * TRADE.emergency;
        if (buy && buy.price <= worth - 20 && !d.whyNot(a, s, 'buy', false)) m = take('buy', buy);
        else if (worth > 80) m = offer('buy', 60);
      }
      if (m) return m;
    }
    return null;
  }

  /** The Blind Auction: a bargain on the first evening. After that most people have learned what one price for everybody means. */
  bid(a, how, d, act) {
    if (d.stage !== 'write' || d.env.has(a.id)) return null;
    const { rng, round } = { rng: this.rng, round: d.round };
    if (a.role === 'GUARDIAN') return act({ kind: 'write', room: d.cables.get(a.id).evenings[round].windy ? 2 : 0 });
    const learned = round > 0 && rng() < 0.7;
    if (a.role === 'HOUSEHOLD') {
      const part = { simple: learned ? 1 : 0.8, smart: round ? 1 : 0.7, greedy: 0.6 }[how];
      return act({ kind: 'write', price: d.worth(a) * part, car: d.worth(a, 'car') * part });
    }
    const more = { fair: learned ? 0 : 10, clever: round ? 0 : 25, waiter: 40 }[how];
    return act({ kind: 'write', price: d.costOf(a) + more, wind: { fair: 1, clever: rng.pick([1, 2]), waiter: 0 }[how] });
  }

  /** Rush Hour: everybody has an own idea of a good price, and is quicker in the last call. */
  race(a, how, d, act, now) {
    const { rng } = this;
    if (a.role === 'GUARDIAN') {
      if (d.onDuty() !== a) return null;
      const { mid } = d.forecast();
      const want = mid + (d.more ? 1 : -1) * Math.max(1, Math.round(d.call.width / 2));
      if (d.stage === 'forecast' && !this.looked?.has(`${a.id}${d.at}`)) {
        this.looked = (this.looked || new Set()).add(`${a.id}${d.at}`);
        return act({ kind: 'places', n: want });
      }
      return d.stage === 'race' && d.step >= 3 && d.heat + d.free > d.limit && d.factoryLeft.get(a.id) ? act({ kind: 'factory' }) : null;
    }
    if (!d.canTap(a, now)) return null;
    const goal = { simple: 1 + ((a.idx + d.at) % 3), smart: 2, greedy: 4, fair: 1, clever: 2 + (d.at % 2), waiter: 5 }[how];
    const last = d.at === d.calls.length - 1;
    return d.step >= (last ? Math.min(goal, 1) : goal) || rng() < 0.03 ? act({ kind: 'help' }) : null;
  }
}
