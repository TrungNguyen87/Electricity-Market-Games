// "The Full Cable": the country is in balance, but one cable is too small for the plan.
//
// Three rounds. Everybody lives East or West. On the side with too much power players can use more or make less ("down"), on the other
// side they can use less or make more ("up"). One "down" and one "up" together take one brick off the cable and leave the country in balance.
//   offer   everybody writes a secret price for one brick of help
//   buy     the Guardian buys pairs, cheapest first, or says "Too expensive!" once
//   lower   (only then) everybody may lower the offer
//   test    the power flows: enough pairs, or the cable switches itself off (a "trip")
// There is also a big factory with a contract: it always helps with as many pairs as needed, for a fixed (high) price. So nobody can ask
// whatever they like, also not in a small class, and a cable never trips because there were no offers.
// Chosen players get exactly what they asked (pay as bid). The bill goes to everybody as a grid fee. In one of the three rounds one brick
// more than forecast wants to use the cable. A tripped cable costs everybody.
//
// Time comes in as `now` (milliseconds), money goes out through actor.ledger. No rooms, no web.
import { CABLE, SLOT_NAMES } from './rules.js';
import { clamp, int, sum } from './market.js';

export const SIDE_NAME = { E: 'East', W: 'West' };

// slot, side with too much power, and the reason
const ROUNDS = [
  { slot: 2, from: 'E', why: 'The sun shines on the big solar fields in the East. The cities in the West want that power.' },
  { slot: 0, from: 'W', why: 'A stormy night at sea: the wind farms land their power in the West, but the factories in the East need it.' },
  { slot: 3, from: 'W', why: 'Everybody in the East comes home, cooks and plugs in the car. All that power has to come from the wind farms in the West.' },
];

// What the help is, and why it costs what it costs: [cheap, medium, expensive]
const JOBS = {
  HOUSEHOLD: {
    up: { icon: '🔋', what: 'Give one brick from your battery', why: ['Your battery is full, this is easy', 'Your battery is half full', 'You wanted this brick for tonight'] },
    down: { icon: '🚗', what: 'Charge your car now', why: ['The car is at home and empty', 'You have to change your plans', 'You planned to drive soon'] },
  },
  PRODUCER: {
    up: { icon: '🔥', what: 'Start extra gas power', why: ['Your gas plant is still warm', 'Your gas plant has to start up', 'You have to call in extra people'] },
    down: { icon: '✂️', what: 'Switch off a wind turbine or solar field', why: ['An old turbine, easy to stop', 'You lose the income of a small field', 'You lose the income of your best field'] },
  },
};

export class CableDay {
  constructor({ homes, producers, guards, rng, log = () => {}, onRound = () => {}, now, pace = 1, handheld = false }) {
    Object.assign(this, { homes, producers, guards, rng, log, onRound, handheld });
    this.ms = { offer: CABLE.offerMs * pace, buy: CABLE.buyMs * pace, lower: CABLE.lowerMs * pace, test: CABLE.testMs * pace };
    this.players = [...homes, ...producers];
    // both groups are spread over East and West, starting at opposite sides
    this.side = new Map([...homes.map((a, i) => [a.id, i % 2 ? 'W' : 'E']), ...producers.map((a, i) => [a.id, i % 2 ? 'E' : 'W'])]);
    // fair by design: everybody gets a cheap, a medium and an expensive round
    this.costs = new Map(this.players.map((a) => [a.id, rng.shuffle([0, 1, 2]).map((k) => ({ k, cost: CABLE.costs[k] + rng.int(-1, 1) * CABLE.spread }))]));
    const n = Math.min(this.on('E').length, this.on('W').length);
    this.need = clamp(Math.round(n * CABLE.share), 1, Math.max(1, n - 1));
    this.extraIn = rng.int(0, 2); // the round with one brick more than forecast (secret)
    this.shoutLeft = CABLE.shouts;
    this.rounds = []; // finished rounds
    this.st = new Map(this.players.map((a) => [a.id, { won: 0, earned: 0, rounds: [] }]));
    this.trips = 0;
    this.feeTotal = 0; // what everybody pays for the help in this level
    this.decisions = 0; // how often a Guardian pressed something
    this.done = false;
    this.startRound(0, now);
  }

  /** The first round waits for the host. After that the clock runs while people choose; a result always waits for the host. */
  get noClock() {
    return this.handheld && this.round === 0;
  }

  /** The round of the secret cards; null while the power flows. */
  get roundNow() {
    return this.done || this.stage === 'test' ? null : this.round;
  }

  /** What a pair that was never needed brings: the average price of a pair, as far as it is known. */
  get trickPrice() {
    if (this.stage === 'offer') return this.outcomeBefore() || CABLE.contract / 2;
    return sum(this.cheapest(this.need).map((p) => p.price)) / this.need;
  }

  outcomeBefore() {
    const last = this.rounds[this.rounds.length - 1];
    return last && last.bought ? last.cost / last.bought : null;
  }

  /** Several Guardians work in shifts, one round each. */
  onDuty(round = this.round) {
    return this.guards[round % this.guards.length];
  }

  on(side) {
    return this.players.filter((a) => this.side.get(a.id) === side);
  }

  /** What one player can do in the current round. */
  job(a, r = this.round) {
    if (!this.side.has(a.id)) return null;
    const dir = this.side.get(a.id) === ROUNDS[r].from ? 'down' : 'up';
    const { k, cost } = this.costs.get(a.id)[r];
    const j = JOBS[a.role][dir];
    return { dir, icon: j.icon, what: j.what, why: j.why[k], cost };
  }

  // ───────────── the steps of a round ─────────────
  startRound(r, now) {
    this.round = r;
    this.offers = new Map(); // id -> { price, at, dir, name, role }
    this.bots = new Map(this.players.map((a) => [a.id, now + this.rng.int(3000, 12000)]));
    this.buyWish = this.need;
    this.shouted = false;
    this.outcome = null;
    this.setStage('offer', now);
    const { slot, from } = ROUNDS[r];
    this.log('🔌', SLOT_NAMES[slot], `the cable from ${SIDE_NAME[from]} to ${SIDE_NAME[from === 'E' ? 'W' : 'E']} is ${this.need} ${this.need === 1 ? 'brick' : 'bricks'} too full`, 'warn', { kind: 'weather', slot, amount: this.need });
  }

  /** The host changed "go on by itself" during the level. */
  auto(on, now) {
    this.handheld = !on;
    if (!this.done) this.setStage(this.stage, now);
  }

  setStage(stage, now) {
    this.stage = stage;
    this.stageAt = now;
    this.stageEnd = (this.noClock && stage !== 'lower') || (this.handheld && stage === 'test') ? null : now + this.ms[stage];
  }

  /** Offers of one direction, cheapest first; at the same price the earliest offer goes first. */
  list(dir) {
    return [...this.offers].map(([id, o]) => ({ id, ...o })).filter((o) => o.dir === dir).sort((x, y) => x.price - y.price || x.at - y.at);
  }

  /** The pairs of the players, cheapest first. */
  pairs() {
    const up = this.list('up');
    const down = this.list('down');
    return up.slice(0, down.length).map((u, i) => ({ up: u, down: down[i], price: u.price + down[i].price }));
  }

  /** The cheapest `n` pairs: players first, and the contract as soon as it is cheaper (or nobody is left). */
  cheapest(n) {
    const pairs = this.pairs().filter((p) => p.price <= CABLE.contract).slice(0, n);
    while (pairs.length < n) pairs.push({ up: null, down: null, price: CABLE.contract });
    return pairs;
  }

  buy(n, now) {
    const pairs = this.cheapest(n);
    const cost = sum(pairs.map((p) => p.price));
    for (const p of pairs) for (const o of [p.up, p.down]) {
      if (!o) continue; // the factory
      const a = this.players.find((x) => x.id === o.id);
      const c = this.job(a).cost;
      a.ledger.help += o.price;
      a.ledger.work -= c;
      const st = this.st.get(a.id);
      st.won++;
      st.earned += o.price - c;
    }
    const everybody = [...this.players, ...this.guards];
    const fee = Math.round(cost / everybody.length); // the Guardian has no money of its own: all grid users pay together
    const actual = this.need + (this.round === this.extraIn ? 1 : 0);
    const trip = pairs.length < actual;
    if (trip) this.trips++;
    this.feeTotal += fee;
    const { slot, from } = ROUNDS[this.round];
    this.outcome = { round: this.round, slot, from, need: this.need, actual, bought: pairs.length, cost, fee, trip, spare: Math.max(0, pairs.length - actual), shouted: this.shouted, duty: this.onDuty().name,
      contract: pairs.filter((p) => !p.up).length, pairs: pairs.map((p) => ({ up: p.up && p.up.id, down: p.down && p.down.id, price: p.price })) };
    for (const a of this.players) {
      const o = this.offers.get(a.id);
      this.st.get(a.id).rounds.push({ ...this.job(a), offer: o ? o.price : null, won: pairs.some((p) => p.up && (p.up.id === a.id || p.down.id === a.id)), fee, trip });
    }
    this.rounds.push(this.outcome);
    this.log(trip ? '💥' : '✅', this.onDuty().name, trip ? `bought ${pairs.length} ${pairs.length === 1 ? 'pair' : 'pairs'}, but ${actual} were needed: the cable switched itself off` : `bought ${pairs.length} ${pairs.length === 1 ? 'pair' : 'pairs'} for €${cost.toLocaleString('en-US')}: the cable holds`, trip ? 'bad' : 'good', { kind: trip ? 'burst' : 'restore', slot, amount: cost });
    this.setStage('test', now);
    this.onRound({ round: this.round, slot, price: pairs.length ? cost / pairs.length : 0, dark: trip ? 'cable' : null, missing: Math.max(0, actual - pairs.length) });
  }

  /** Extra lines for the bank: the help is paid by all users of the grid together. */
  bankLines() {
    return this.feeTotal ? [{ k: 'fee', icon: '🧾', text: 'Grid fee: everybody pays the help together', eur: -this.feeTotal }] : [];
  }

  // ───────────── time ─────────────
  stamp() {
    return `${this.round}${this.stage}${this.offers.size}|${this.buyWish}|${sum([...this.offers.values()].map((o) => o.price))}`;
  }

  tick(now) {
    if (this.done) return false;
    const before = this.stamp();
    this.robots(now);
    this.move(now);
    return before !== this.stamp();
  }

  move(now) {
    const over = this.stageEnd !== null && now >= this.stageEnd;
    if (this.stage === 'offer' && (over || this.everybodyReady())) this.setStage('buy', now);
    else if (this.stage === 'lower' && over) this.setStage('buy', now);
    else if (this.stage === 'buy' && over) this.buy(this.buyWish, now); // no decision: what the wheel shows is bought
    else if (this.stage === 'test' && over) this.nextRound(now);
  }

  nextRound(now) {
    if (this.round < 2) this.startRound(this.round + 1, now);
    else this.done = true;
  }

  everybodyReady() {
    return this.players.every((a) => this.offers.has(a.id) || a.away);
  }

  /** The host pressed "next": finish the current step right now. */
  next(now) {
    if (this.stage === 'offer' || this.stage === 'lower') this.setStage('buy', now);
    else if (this.stage === 'buy') this.buy(this.buyWish, now);
    else this.nextRound(now);
  }

  /** After a pause: everything happens `ms` later. */
  shift(ms) {
    this.stageAt += ms;
    if (this.stageEnd !== null) this.stageEnd += ms;
    for (const [id, at] of this.bots) this.bots.set(id, at + ms);
  }

  extend(ms) {
    if (this.stageEnd !== null) this.stageEnd += ms;
  }

  get deadline() {
    return this.stageEnd;
  }

  // ───────────── what players can do ─────────────
  /** Every tap of a player ends up here. Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now) {
    if (m.kind === 'offer') return this.offer(a, m.price, now);
    if (a.role !== 'GUARDIAN') return 'You cannot do that';
    if (a !== this.onDuty() && !this.onDuty().away) return `${this.onDuty().name} is on duty now`;
    const err = m.kind === 'wish' ? this.wish(m.by === undefined ? int(m.n) : this.buyWish + int(m.by)) : m.kind === 'buy' ? this.confirm(now) : m.kind === 'shout' ? this.shout(a, now) : 'You cannot do that';
    if (!err) this.decisions++;
    return err;
  }

  offer(a, price, now) {
    if (!this.side.has(a.id)) return 'You cannot do that';
    if (this.stage !== 'offer' && this.stage !== 'lower') return 'The envelopes are closed';
    price = clamp(Math.round(int(price) / CABLE.step) * CABLE.step, 0, CABLE.maxOffer);
    const old = this.offers.get(a.id);
    if (this.stage === 'lower' && old && price > old.price) return 'You can only go lower now';
    this.offers.set(a.id, { price, at: old && old.price === price ? old.at : now, dir: this.job(a).dir, name: a.name, role: a.role });
    this.move(now);
    return null;
  }

  wish(n) {
    if (this.stage === 'test') return 'This round is over';
    this.buyWish = clamp(n, 0, this.need + 2);
    return null;
  }

  confirm(now) {
    if (this.stage !== 'buy') return 'Wait for the envelopes';
    this.buy(this.buyWish, now);
    return null;
  }

  shout(a, now) {
    if (this.stage !== 'buy') return 'Wait for the envelopes';
    if (!this.shoutLeft) return 'You can only do that once';
    this.shoutLeft--;
    this.shouted = true;
    this.setStage('lower', now);
    this.bots = new Map(this.players.map((x) => [x.id, now + this.rng.int(1500, 7000)]));
    this.log('😤', a.name, 'says: TOO EXPENSIVE! Everybody may lower the offer', 'warn', { kind: 'info', slot: ROUNDS[this.round].slot });
    return null;
  }

  // ───────────── robots ─────────────
  robots(now) {
    for (const a of this.players) {
      if (a.human || now < this.bots.get(a.id)) continue;
      if (this.stage === 'offer' && !this.offers.has(a.id)) this.offer(a, this.job(a).cost + this.rng.int(1, 5) * 10, now);
      else if (this.stage === 'lower') {
        const o = this.offers.get(a.id);
        const cost = this.job(a).cost;
        if (o && !o.lowered && o.price > cost + 10) this.offer(a, Math.max(cost + 5, o.price - this.rng.int(1, 3) * 10), now);
        if (this.offers.get(a.id)) this.offers.get(a.id).lowered = true;
      }
    }
    const g = this.onDuty();
    if ((!g.human || g.away) && this.stage === 'buy' && now - this.stageAt > 5000) {
      const pairs = this.cheapest(this.need + 1);
      const avg = sum(pairs.slice(0, this.need).map((p) => p.price)) / this.need;
      const people = this.players.length + this.guards.length;
      if (this.shoutLeft && avg > 130) this.shout(g, now);
      else this.buy(this.need + (pairs[this.need].price < this.risk() * CABLE.trip * people ? 1 : 0), now); // a spare pair is worth it when it costs less than chance x damage
    }
  }

  /** Chance that this round is the one with an extra brick: 1 in 3, then 1 in 2, then certain; 0 once it has happened. */
  risk() {
    return this.rounds.some((r) => r.actual > r.need) ? 0 : 1 / (3 - this.round);
  }

  // ───────────── what the screens show ─────────────
  view() {
    const r = ROUNDS[this.round];
    const g = this.onDuty();
    const open = this.stage !== 'offer'; // the envelopes stay closed until the Guardian buys
    const show = ({ id, name, role, price }) => ({ id, name, role, price });
    return {
      kind: 'cable', round: this.round, stage: this.stage, stageAt: this.stageAt, stageEnd: this.stageEnd, noClock: this.noClock, slot: r.slot, from: r.from, to: r.from === 'E' ? 'W' : 'E', why: r.why, need: this.need, risk: this.risk(),
      ready: this.players.filter((a) => this.offers.has(a.id)).map((a) => a.id), sides: this.players.map((a) => ({ id: a.id, name: a.name, role: a.role, human: a.human, side: this.side.get(a.id) })),
      up: open ? this.list('up').map(show) : null, down: open ? this.list('down').map(show) : null, wish: this.buyWish, shoutLeft: this.shoutLeft, shouted: this.shouted, outcome: this.outcome, duty: { id: g.id, name: g.name, human: g.human },
      rounds: this.rounds.map(({ round, slot, from, need, actual, bought, contract, cost, fee, trip, spare }) => ({ round, slot, from, need, actual, bought, contract, cost, fee, trip, spare })), contract: CABLE.contract, tripCost: CABLE.trip, trips: this.trips,
    };
  }

  viewFor(a) {
    if (!this.side.has(a.id)) return { onDuty: a === this.onDuty(), shifts: [0, 1, 2].filter((r) => this.onDuty(r) === a) };
    const o = this.offers.get(a.id);
    const st = this.st.get(a.id);
    return { side: this.side.get(a.id), job: this.job(a), offer: o ? o.price : null, rounds: st.rounds, won: st.won, earned: st.earned, maxOffer: CABLE.maxOffer, step: CABLE.step };
  }
}

export const roundInfo = (r) => ROUNDS[r];
