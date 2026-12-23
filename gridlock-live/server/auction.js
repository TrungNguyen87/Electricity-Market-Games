// "The Blind Auction": everybody writes a secret number, nobody sees anything, and then all envelopes open together.
//
// Three evenings. Every home wants to buy one brick for its dinner, every producer wants to sell gas power, and every Guardian says how many
// bricks may come in over a border cable. The highest bids and the lowest asks find each other, as long as a bid is not below the ask.
//   evening 1   you pay what you wrote, and you get what you asked
//   evening 2   one price for everybody: where the two staircases cross. Who wrote more gets a brick, who asked less sells one
//   evening 3   nobody knows the wind: producers can also sell wind that may not come, and homes also want a brick for the car
// The stages of an evening: `write` (the envelopes), `open` (the staircases), and on the third evening `wind`.
// What an evening leaves behind: a home without dinner is hungrier tomorrow, and a plant that did not run is cold.
//
// Every player is compared with the best envelope against the same envelopes of all the others (`lost` = euros that were left on the table).
// Time comes in as `now` (milliseconds), money goes out through actor.ledger. No rooms, no web.
import { AUCTION, COST, CARDS } from './rules.js';
import { clamp, int, sum } from './market.js';

export const EVENINGS = ['Monday', 'Tuesday', 'Wednesday'];
const EVENING = 3; // the part of the day
const ABROAD = ['Germany', 'Norway', 'Britain', 'Belgium', 'Denmark']; // the Netherlands have a cable to all of them
const WINDS = [0, 1, 2];

const round5 = (x) => Math.round(x / AUCTION.step) * AUCTION.step;

/** Where two sorted lists meet: { deals, price }. The price fits everybody: no bid above it and no ask below it is left out. */
export function meet(bids, asks) {
  let deals = 0;
  while (deals < bids.length && deals < asks.length && bids[deals].price >= asks[deals].price) deals++;
  return { deals, price: deals ? Math.max(asks[deals - 1].price, bids[deals] ? bids[deals].price : 0) : null };
}

const dearFirst = (x, y) => y.price - x.price || x.at - y.at; // at the same price the first envelope goes first
const cheapFirst = (x, y) => x.price - y.price || x.at - y.at;

export class AuctionDay {
  constructor({ homes, producers, guards, rng, log = () => {}, onRound = () => {}, now, pace = 1, handheld = false }) {
    Object.assign(this, { homes, producers, guards, rng, log, onRound, handheld });
    this.ms = { write: AUCTION.writeMs.map((x) => x * pace), open: AUCTION.openMs * pace, wind: AUCTION.windMs * pace };
    this.all = [...homes, ...producers, ...guards];
    const even = (list, [lo, hi]) => new Map(rng.shuffle(list).map((a, i) => [a.id, round5(lo + ((hi - lo) * (i + 0.5)) / list.length + rng.int(-3, 3))]));
    this.dinner = even(homes, AUCTION.dinner);
    this.car = even(homes, AUCTION.car);
    this.gas = even(producers, AUCTION.gas);
    // Gas and the border cables together: never enough for all homes. The plants make most of it, and the cables bring the rest, one cable per Guardian
    this.plant = Math.max(1, Math.round(((AUCTION.supply - AUCTION.room) * homes.length) / producers.length)); // gas bricks of every producer
    const abroad = Math.max(guards.length, Math.round(AUCTION.supply * homes.length) - this.plant * producers.length);
    this.cables = new Map(guards.map((g, i) => {
      const mid = Math.floor((abroad + i) / guards.length);
      const step = Math.max(1, Math.round(AUCTION.roomStep * mid));
      return [g.id, {
        to: ABROAD[i % ABROAD.length],
        rooms: [mid - step, mid, mid + step], // the low, the middle and the high forecast, in bricks
        evenings: EVENINGS.map(() => { // what the cable can really carry
          const real = rng.int(0, 2);
          return { real, windy: real === 1 ? rng() < 0.5 : real === 2 }; // wind cools a cable, so it can carry more. This sign is always true
        }),
      }];
    }));
    this.wind = rng.int(0, AUCTION.windMax); // of the third evening (secret)
    this.st = new Map(this.all.map((a) => [a.id, { extra: 0, last: null, evenings: [] }])); // extra = hungry or cold: added to the own secret number
    this.results = []; // the open envelopes of every evening
    this.repair = 0; // what everybody pays together for border cables that got too full
    this.done = false;
    this.startRound(0, now);
  }

  /** The first evening waits for the host. After that the clock runs while people write; open envelopes always wait for the host. */
  get noClock() {
    return this.handheld && this.round === 0;
  }

  /** The round of the secret cards; null when the envelopes are open. */
  get roundNow() {
    return this.done || this.stage !== 'write' ? null : this.round;
  }

  /** Nobody knows the price of tonight. A trick is about as good as it was yesterday. */
  get trickPrice() {
    const last = this.results[this.results.length - 1];
    return last ? CARDS.bricks * last.price : null;
  }

  get deadline() {
    return this.stageEnd;
  }

  // ───────────── the secret numbers ─────────────
  /** What a brick is worth to a home tonight. */
  worth(a, what = 'dinner') {
    return what === 'car' ? this.car.get(a.id) : this.dinner.get(a.id) + this.st.get(a.id).extra;
  }

  /** What one brick of gas power costs a producer tonight. */
  costOf(a) {
    return this.gas.get(a.id) + this.st.get(a.id).extra;
  }

  /** Where the dial stands: as somebody left it, else at the own number of yesterday, and on the first evening halfway. */
  start(a) {
    const { last } = this.st.get(a.id);
    if (this.dials.has(a.id)) return this.dials.get(a.id);
    if (a.role === 'HOUSEHOLD') return { price: last ? last.price : round5(this.worth(a) / 2), car: round5(this.worth(a, 'car') / 2) };
    if (a.role === 'PRODUCER') return { price: last ? Math.max(this.costOf(a), last.price) : round5(this.costOf(a) * 1.5), wind: 0 };
    return { room: 1 };
  }

  // ───────────── the steps of an evening ─────────────
  startRound(r, now) {
    this.round = r;
    this.env = new Map(); // id -> { price, car, wind, room, at, auto }: the closed envelopes
    this.dials = new Map(); // id -> the same, for who is still turning the dial
    this.bots = new Map(this.all.map((a) => [a.id, now + this.rng.int(3000, 14000)]));
    this.setStage('write', now);
  }

  setStage(stage, now) {
    this.stage = stage;
    this.stageAt = now;
    const ms = stage === 'write' ? this.ms.write[this.round] : this.ms[stage];
    this.stageEnd = (stage === 'write' ? this.noClock : this.handheld) ? null : now + ms;
  }

  /** The host changed "go on by itself" during the level. */
  auto(on, now) {
    this.handheld = !on;
    if (!this.done) this.setStage(this.stage, now);
  }

  /** All bricks that people want (dearest first) and all bricks on offer (cheapest first), of the envelopes that are in. */
  lists() {
    const bids = [];
    const asks = [];
    for (const a of this.all) {
      const e = this.env.get(a.id);
      if (!e) continue;
      const add = (list, what, price, n = 1) => { for (let i = 0; i < n; i++) list.push({ id: a.id, what, price, at: e.at }); };
      if (a.role === 'HOUSEHOLD') {
        add(bids, 'dinner', e.price);
        if (this.round === 2) add(bids, 'car', e.car);
      } else if (a.role === 'PRODUCER') {
        add(asks, 'gas', e.price, this.plant);
        if (this.round === 2) add(asks, 'wind', COST.wind, e.wind);
      } else add(asks, 'cable', AUCTION.abroad, this.cables.get(a.id).rooms[e.room]);
    }
    return { bids: bids.sort(dearFirst), asks: asks.sort(cheapFirst) };
  }

  /** What these lists mean for one player: { eur, got, sold, wind }. Wind counts separately: `wind` = bricks of wind that were sold, and `eur` has their price. */
  outcome(a, bids, asks) {
    const { deals, price } = meet(bids, asks);
    const out = { eur: 0, got: [], sold: 0, wind: 0 };
    for (let i = 0; i < deals; i++) {
      const [b, s] = [bids[i], asks[i]];
      if (b.id === a.id) {
        const paid = this.round ? price : b.price;
        out.got.push({ what: b.what, paid });
        out.eur += this.worth(a, b.what) - paid;
      }
      if (s.id !== a.id || s.what === 'cable') continue;
      const paid = this.round ? price : s.price;
      if (s.what === 'wind') out.wind++;
      else out.sold++;
      out.eur += paid - (s.what === 'wind' ? 0 : this.costOf(a));
    }
    return out;
  }

  /** The wind of the third evening in euros, for somebody who sold `sold` bricks of it, when `came` bricks came. */
  windEur(sold, came) {
    return -COST.wind * came - AUCTION.missing * Math.max(0, sold - came) + AUCTION.spare * Math.max(0, came - sold);
  }

  /** What an envelope is worth before anybody knows the wind: the average of all winds. */
  value(a, o) {
    return o.eur + (a.role === 'PRODUCER' && this.round === 2 ? sum(WINDS.map((w) => this.windEur(o.wind, w))) / WINDS.length : 0);
  }

  /** The best envelope that was possible against all the others: { eur, price, car, wind }. The honest one, when nothing is better. */
  best(a, { bids, asks }) {
    const { at } = this.env.get(a.id);
    const home = a.role === 'HOUSEHOLD';
    const others = (home ? bids : asks).filter((x) => x.id !== a.id);
    const put = (list, item, first) => { // one more brick, in its place in a sorted list
      const i = list.findIndex((x) => first(item, x) < 0);
      return i < 0 ? [...list, item] : [...list.slice(0, i), item, ...list.slice(i)];
    };
    let top = null;
    const look = (list, e) => {
      const eur = this.value(a, home ? this.outcome(a, list, asks) : this.outcome(a, bids, list));
      if (!top || eur > top.eur + 0.01) top = { eur, ...e };
    };
    const steps = (from, to) => Array.from({ length: Math.floor((to - from) / AUCTION.step) + 1 }, (_, i) => from + i * AUCTION.step);
    if (home) {
      const [dinner, car] = [this.worth(a), this.worth(a, 'car')];
      for (const c of this.round === 2 ? steps(0, car).reverse() : [null]) {
        const list = c === null ? others : put(others, { id: a.id, what: 'car', price: c, at }, dearFirst);
        for (const p of steps(0, dinner).reverse()) look(put(list, { id: a.id, what: 'dinner', price: p, at }, dearFirst), { price: p, car: c });
      }
    } else {
      for (const w of this.round === 2 ? WINDS : [0]) for (const p of steps(this.costOf(a), AUCTION.max)) {
        let list = others;
        for (let i = 0; i < this.plant; i++) list = put(list, { id: a.id, what: 'gas', price: p, at }, cheapFirst);
        for (let i = 0; i < w; i++) list = put(list, { id: a.id, what: 'wind', price: COST.wind, at }, cheapFirst);
        look(list, { price: p, wind: w });
      }
    }
    return top;
  }

  /** All envelopes open at the same moment. */
  open(now) {
    // not closed in time: the dial counts as it stands. `auto` = somebody who never touched it
    for (const a of this.all) if (!this.env.has(a.id)) this.env.set(a.id, { ...this.start(a), at: now, auto: !this.dials.has(a.id) });
    const lists = this.lists();
    const { bids, asks } = lists;
    const { deals, price } = meet(bids, asks);
    const over = new Map();
    for (const a of this.all) {
      const st = this.st.get(a.id);
      const e = this.env.get(a.id);
      st.last = e;
      if (a.role === 'GUARDIAN') {
        const { rooms, evenings } = this.cables.get(a.id);
        const { real, windy } = evenings[this.round];
        const used = asks.slice(0, deals).filter((x) => x.id === a.id).length;
        const many = Math.max(0, used - rooms[real]);
        over.set(a.id, many);
        st.evenings.push({ round: this.round, auto: !!e.auto, room: e.room, real, windy, used, over: many, off: Math.abs(e.room - real) });
        continue;
      }
      const o = this.outcome(a, bids, asks);
      const best = this.best(a, lists);
      const lost = Math.max(0, best.eur - this.value(a, o));
      const evening = { round: this.round, auto: !!e.auto, price: e.price, eur: o.eur, best, lost };
      a.ledger.auction += o.eur;
      if (a.role === 'HOUSEHOLD') {
        const dinner = o.got.find((g) => g.what === 'dinner');
        const car = o.got.find((g) => g.what === 'car');
        Object.assign(evening, { worth: this.worth(a), hungry: st.extra, paid: dinner ? dinner.paid : null, ...(this.round === 2 ? { car: { worth: this.worth(a, 'car'), price: e.car, paid: car ? car.paid : null } } : {}) });
        st.extra = dinner ? 0 : st.extra + AUCTION.hungry;
      } else {
        Object.assign(evening, { cost: this.costOf(a), cold: st.extra, plant: this.plant, sold: o.sold, each: this.round ? price : e.price, ...(this.round === 2 ? { wind: { chose: e.wind, sold: o.wind } } : {}) });
        st.extra = o.sold ? 0 : AUCTION.cold;
      }
      st.evenings.push(evening);
    }
    const tooMany = sum([...over.values()]);
    this.repair += tooMany * AUCTION.tooMany;
    const inside = (list) => list.slice(0, deals);
    const homesIn = inside(bids).filter((b) => b.what === 'dinner').length;
    this.results.push({ round: this.round, bids, asks, deals, price, high: deals ? (this.round ? price : bids[0].price) : null, low: deals ? (this.round ? price : bids[deals - 1].price) : null, dinners: homesIn, gap: this.round ? 0 : sum(inside(bids).map((b) => b.price)) - sum(inside(asks).map((x) => x.price)), over: tooMany, wind: null });
    this.log('✉️', 'Auction', deals ? `${deals} ${deals === 1 ? 'brick' : 'bricks'} sold${this.round ? ` for €${price} each` : ''}, ${homesIn} of ${this.homes.length} homes have dinner` : 'no deals: all asks were higher than all bids', 'info', { kind: 'clear', slot: EVENING, amount: price || 0 });
    if (tooMany) this.log('🔌', 'Border cable', `${tooMany} ${tooMany === 1 ? 'brick' : 'bricks'} too many: everybody pays €${tooMany * AUCTION.tooMany} together`, 'bad', { kind: 'overload', slot: EVENING, amount: tooMany });
    this.setStage('open', now);
    this.onRound({ round: this.round, name: EVENINGS[this.round], slot: EVENING, price: CARDS.bricks * (price || 0) });
  }

  /** The third evening: the wind blows, and the producers see what their promises are worth. */
  blow(now) {
    const w = this.wind;
    this.results[2].wind = w;
    for (const a of this.producers) {
      const e = this.st.get(a.id).evenings[2];
      const eur = this.windEur(e.wind.sold, w);
      e.eur += eur;
      a.ledger.auction += eur;
      Object.assign(e.wind, { came: w, eur });
    }
    this.log('💨', 'Wind', w ? `${w} ${w === 1 ? 'brick' : 'bricks'} of wind for every producer` : 'no wind at all tonight', w ? 'info' : 'warn', { kind: 'weather', slot: EVENING, amount: w });
    this.setStage('wind', now);
  }

  /** The host pressed "next": finish the current step right now. */
  next(now) {
    if (this.stage === 'write') this.open(now);
    else if (this.stage === 'open' && this.round === 2) this.blow(now);
    else if (this.round < 2) this.startRound(this.round + 1, now);
    else this.done = true;
  }

  /** Extra lines for the bank. */
  bankLines() {
    const eur = Math.round(this.repair / this.all.length);
    return eur ? [{ k: 'fee', icon: '🔌', text: 'Border cable too full: everybody pays the repair together', eur: -eur }] : [];
  }

  // ───────────── time ─────────────
  tick(now) {
    if (this.done) return false;
    const before = `${this.stage}${this.env.size}`;
    for (const a of this.all) if (this.stage === 'write' && !a.human && !this.env.has(a.id) && now >= this.bots.get(a.id)) this.write(a, this.robotEnvelope(a), now);
    if (this.stage === 'write' ? (this.stageEnd !== null && now >= this.stageEnd) || (!this.noClock && this.everybodyReady()) : this.stageEnd !== null && now >= this.stageEnd) this.next(now);
    return before !== `${this.stage}${this.env.size}`;
  }

  everybodyReady() {
    return this.all.every((a) => this.env.has(a.id) || a.away);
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

  // ───────────── what players can do ─────────────
  /** Every tap of a player ends up here: turn the dial, close the envelope, open it again. Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now) {
    if (!['dial', 'write', 'back'].includes(m.kind)) return 'You cannot do that';
    if (this.stage !== 'write') return 'The envelopes are open already';
    if (m.kind === 'write') this.write(a, m, now);
    else if (m.kind === 'dial') this.dials.set(a.id, this.read(a, m));
    else if (this.env.has(a.id)) {
      const { at, ...e } = this.env.get(a.id);
      this.dials.set(a.id, e);
      this.env.delete(a.id);
    }
    return null;
  }

  /** The numbers of a message, in whole steps and inside the limits of this player. */
  read(a, m) {
    const from = this.start(a);
    const at = (x, d, lo, hi) => clamp(round5(int(x, d)), lo, hi);
    return a.role === 'HOUSEHOLD' ? { price: at(m.price, from.price, 0, this.worth(a)), car: at(m.car, from.car, 0, this.worth(a, 'car')) }
      : a.role === 'PRODUCER' ? { price: at(m.price, from.price, this.costOf(a), AUCTION.max), wind: clamp(int(m.wind, from.wind), 0, AUCTION.windMax) }
        : { room: clamp(int(m.room, from.room), 0, 2) };
  }

  /** An envelope goes in, or replaces the last one. */
  write(a, m, now) {
    const old = this.env.get(a.id);
    const e = this.read(a, m);
    this.env.set(a.id, { ...e, at: old && old.price === e.price ? old.at : now });
  }

  // ───────────── robots ─────────────
  /** On the first evening robots try to get a bargain. After that most of them write what a brick is really worth to them. */
  robotEnvelope(a) {
    const { rng } = this;
    const wise = this.round > 0 && rng() < 0.6;
    if (a.role === 'HOUSEHOLD') {
      const part = wise ? 1 : rng.pick([0.6, 0.7, 0.8, 0.9]);
      return { price: this.worth(a) * part, car: this.worth(a, 'car') * part };
    }
    if (a.role === 'PRODUCER') return { price: this.costOf(a) * (wise ? 1 : rng.pick([1.1, 1.2, 1.3, 1.5])), wind: rng.pick([0, 1, 1, 2]) };
    return { room: this.cables.get(a.id).evenings[this.round].windy ? rng.pick([1, 2]) : rng.pick([0, 1]) };
  }

  // ───────────── what the screens show ─────────────
  /** For everybody. While people write there is only the number of envelopes: nobody may see what is inside. */
  view() {
    const name = (id) => this.all.find((a) => a.id === id);
    const show = (deals) => (x, i) => {
      const a = name(x.id);
      return { id: x.id, name: a.role === 'GUARDIAN' ? this.cables.get(a.id).to : a.name, role: a.role, what: x.what, price: x.price, in: i < deals };
    };
    const last = this.results[this.results.length - 1] || null;
    const open = this.stage !== 'write';
    return {
      kind: 'auction', round: this.round, stage: this.stage, stageAt: this.stageAt, stageEnd: this.stageEnd, noClock: this.noClock, slot: EVENING, evening: EVENINGS[this.round],
      ready: this.all.filter((a) => this.env.has(a.id)).map((a) => a.id), people: this.all.length, homes: this.homes.length,
      lists: open ? { bids: last.bids.map(show(last.deals)), asks: last.asks.map(show(last.deals)) } : null,
      cables: open ? this.guards.map((g) => { const e = this.st.get(g.id).evenings[this.round]; const { to, rooms } = this.cables.get(g.id); return { id: g.id, name: g.name, to, gave: rooms[e.room], real: rooms[e.real], over: e.over }; }) : null,
      rounds: this.results.map(({ round, deals, price, high, low, dinners, gap, over, wind }) => ({ round, deals, price, high, low, dinners, gap, over, wind })), // high, low = what homes paid for a brick
      eur: { missing: AUCTION.missing, spare: AUCTION.spare, abroad: AUCTION.abroad, tooMany: AUCTION.tooMany, hungry: AUCTION.hungry, cold: AUCTION.cold },
    };
  }

  /** For one player only. */
  viewFor(a) {
    const { last, extra, evenings } = this.st.get(a.id);
    const e = this.env.get(a.id);
    const mine = e && !e.auto ? { price: e.price, car: e.car, wind: e.wind, room: e.room } : null;
    // on the third evening the money of a producer is only known when the wind has blown
    const past = evenings.map((x) => (x.wind && x.wind.came === undefined ? { ...x, eur: null, best: null, lost: null } : x));
    const same = { mine, start: this.start(a), last: last && last !== e ? { price: last.price } : null, evenings: past, step: AUCTION.step };
    if (a.role === 'HOUSEHOLD') return { ...same, worth: this.worth(a), hungry: extra, car: this.round === 2 ? this.worth(a, 'car') : null };
    if (a.role === 'PRODUCER') return { ...same, cost: this.costOf(a), cold: extra, plant: this.plant, max: AUCTION.max, windMax: this.round === 2 ? AUCTION.windMax : null };
    const others = this.lists();
    const { to, rooms, evenings: signs } = this.cables.get(a.id);
    return { ...same, to, rooms, windy: signs[this.round].windy, asked: others.bids.length, offered: others.asks.filter((x) => x.id !== a.id).length };
  }

  /** Whose envelope is not closed yet? */
  waiting() {
    return this.stage === 'write' ? this.all.filter((a) => !this.env.has(a.id)) : null;
  }

  /** For the screen of the game master only: what is in the envelopes, and the secret number next to it. */
  forHost() {
    if (this.stage !== 'write') return {};
    return { sealed: this.all.map((a) => {
      const e = this.env.get(a.id);
      return { id: a.id, name: a.name, role: a.role, human: a.human, ...(a.role === 'GUARDIAN' ? {} : { own: a.role === 'HOUSEHOLD' ? this.worth(a) : this.costOf(a) }), env: e ? { price: e.price, car: e.car, wind: e.wind, room: e.room === undefined ? undefined : this.cables.get(a.id).rooms[e.room] } : null };
    }) };
  }
}
