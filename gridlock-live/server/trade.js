// "The Fix-It Shop": non-stop trading until the gate closes.
//
// The four parts of the day close one after the other. The Night comes first, on its own; after that there are always two parts
// open: the one that closes next, and the one after it. Everybody can put up offers ("I sell one brick for ...") and requests ("I pay ...
// for one brick"), or take what is on the board. An offer and a request that fit together become a deal at the price that was on the board
// first. Best price first, and at the same price: first come, first served.
//   Producers  repair their promise: missing bricks have to be bought, spare bricks can be sold
//   Homes      have a battery: buy when it is cheap, sell in a later part of the day
//   Guardians  buy emergency bricks on the same board, against the surprises in the sealed envelopes
// A gas plant needs time to start: shortly before the gate it is too late for own gas, and only the board and the robot shop are left. So
// waiting for a better price is a real risk.
//
// Time comes in as `now` (milliseconds), money goes out through actor.ledger. No rooms, no web.
import { TRADE, NORMAL_PRICE, GAS_FUEL, BATTERY_VALUE, SOC_CAP, SLOT_NAMES, CARDS } from './rules.js';
import { int, sum, zeros, SLOTS4, dealSurprises } from './market.js';
import { newsFor } from './balance.js';

export const SHOP = { id: 'shop', name: 'Robot shop', role: 'SHOP' };
const AN = ['a', 'a', 'an', 'an']; // a Night, a Morning, an Afternoon, an Evening
// The country per part of the day, in bricks per producer and scale unit: a windy night with too much, a short morning, a sunny afternoon with
// too much, and a big hole in the evening. Up and down, so a battery has something to do in every part of the day.
const TARGET = [1.1, -1.5, 1.5, -2.1];
const nearest = (price) => TRADE.prices.reduce((best, x) => (Math.abs(x - price) < Math.abs(best - price) ? x : best));

/**
 * Forecast and reality for every producer. The first forecast of the Afternoon and the Evening is wrong: one of them turns out better, the
 * other one worse, for every producer the same amount. Night and Morning are certain from the moment they open.
 */
export function forecasts(producers, scale, rng) {
  const c = Math.max(1, scale.plant);
  const later = rng.shuffle(Array.from({ length: producers }, (_, i) => i % 2)); // who has the good news first? Not always the same seats
  return dealSurprises(producers, scale.trade, scale.k, TARGET, rng).map((final, i) => {
    const change = later[i] ? [0, 0, c, -c] : [0, 0, -c, c];
    return { final, change, first: final.map((x, s) => x - change[s]) };
  });
}

/** What the same day would have cost without any trading: own gas first, the robot shop for the rest. */
export const aloneCost = (final, gas) => sum(final.map((x) => (x < 0 ? Math.min(gas, -x) * GAS_FUEL + Math.max(0, -x - gas) * TRADE.shop : 0)));

export class TradingDay {
  constructor({ homes, producers, guards, scale, rng, log = () => {}, onRound = () => {}, now, pace = 1, handheld = false }) {
    Object.assign(this, { homes, producers, guards, scale, rng, log, onRound, handheld });
    this.desk = guards[0]; // several Guardians share one purse
    this.ms = { first: TRADE.firstMs * pace, gate: TRADE.gateMs * pace, gas: TRADE.gasMs * pace };
    this.promise = scale.promise;
    const fc = forecasts(producers.length, scale, rng);
    this.pr = new Map(producers.map((a, i) => [a.id, { ...fc[i], delta: fc[i].first.slice(), bought: zeros(), sold: zeros(), gas: zeros(), buyEur: zeros(), sellEur: zeros(), missing: zeros(), spare: zeros() }]));
    this.hm = new Map(homes.map((a) => [a.id, { bought: zeros(), sold: zeros(), eur: 0, deals: 0 }]));
    this.orders = []; // { id, slot, side: 'sell'|'buy', pid, name, role, price, at }
    this.active = new Set(); // who did anything at all: the host waits for these people before the first gate closes
    this.deals = []; // { id, slot, price, buyer, seller, buyerId, sellerId, at }
    this.nextId = 1;
    this.open = 0; // the part of the day whose gate closes next; everything before it is closed
    this.outage = rng.shuffle([0, 1, 2, 3]); // the sealed envelopes: bricks that the country loses after the gate
    this.booked = zeros(); // emergency bricks bought in advance
    this.bookEur = zeros();
    this.needed = zeros(); // emergency bricks that had not been bought in advance
    this.news = null;
    this.gasShut = false; // too late for own gas in the part of the day that closes next
    this.done = false;
    this.openedAt = now;
    this.gateAt = this.noClock ? null : now + this.ms.first;
    this.bots = new Map([...homes, ...producers, ...guards].map((a) => [a.id, { at: now + rng.int(5000, 11000), buy: rng.pick([20, 20, 40]), sell: rng.pick([60, 60, 80]) }]));
  }

  /** The host changed "go on by itself" during the level. */
  auto(on, now) {
    this.handheld = !on;
    this.gateAt = this.noClock ? null : this.gateAt ?? now + this.ms.first;
    if (this.noClock) this.gasShut = false; // no clock any more, so it is not too late either
  }

  /** The gate of the Night waits for the host. */
  get noClock() {
    return this.handheld && this.open === 0;
  }

  /** The part of the day whose gate closes next: the round of the secret cards. */
  get roundNow() {
    return this.done ? null : this.open;
  }

  /** What a brick that does not exist brings now: the average price of the deals between players. */
  get trickPrice() {
    return CARDS.bricks * this.averagePrice(Math.min(3, this.open));
  }

  averagePrice(slot) {
    const deals = this.deals.filter((d) => d.slot === slot && d.sellerId !== SHOP.id);
    return deals.length ? Math.round(sum(deals.map((d) => d.price)) / deals.length) : NORMAL_PRICE * 1.5;
  }

  /** The last part of the day that can be traded now. */
  get last() {
    return this.open === 0 ? 0 : Math.min(3, this.open + 1);
  }

  /** Several Guardians work in shifts: each one is responsible for the emergency bricks of some parts of the day. */
  onDuty(slot = this.open) {
    return this.guards[slot % this.guards.length];
  }

  // ───────────── positions ─────────────
  /** How long one part of the day stays open, in ms (a large number while the gate waits for the host). */
  left(slot, now) {
    return this.gateAt === null ? 45000 : this.gateAt - now + (slot - this.open) * this.ms.gate;
  }

  isProducer(a) {
    return this.pr.has(a.id);
  }

  mine(a, slot, side) {
    return this.orders.filter((o) => o.pid === a.id && o.slot === slot && o.side === side);
  }

  /** Producer: bricks missing (-) or spare (+) in one part of the day, after all deals and own gas. */
  pos(a, s) {
    const p = this.pr.get(a.id);
    return p.delta[s] + p.bought[s] - p.sold[s] + p.gas[s];
  }

  /** Own gas that can still be started. */
  gasLeft(a, s) {
    return this.gasShut && s === this.open ? 0 : this.scale.plant - this.pr.get(a.id).gas[s];
  }

  /** Home: battery level at the end of every part of the day, after all deals. */
  battery(a) {
    const h = this.hm.get(a.id);
    let soc = 1;
    return SLOTS4.map((s) => (soc += h.bought[s] - h.sold[s]));
  }

  /**
   * null = yes, otherwise the reason. With `onBoard` the bricks this player already has on the board count as given away (or bought).
   * Taking a price directly ignores them: the deal comes first, and orders that are no longer needed leave the board (see tidy).
   */
  whyNot(a, s, side, onBoard = true) {
    if (this.done || s < this.open) return `${SLOT_NAMES[s]} is closed`;
    if (s > this.last) return `${SLOT_NAMES[s]} is not open yet`;
    const waitingIn = (t) => (onBoard ? this.mine(a, t, side).length : 0);
    if (this.isProducer(a)) {
      const waiting = waitingIn(s);
      if (side === 'buy') return this.pos(a, s) + waiting < 0 ? null : waiting ? 'You already asked for every missing brick' : 'You are not missing any brick here';
      return this.pos(a, s) - waiting + this.gasLeft(a, s) >= 1 ? null : 'You have nothing left to sell here';
    }
    if (a.role === 'GUARDIAN') {
      if (side !== 'buy') return 'You only buy';
      if (this.onDuty(s) !== a && !this.onDuty(s).away) return `${this.onDuty(s).name} looks after the ${SLOT_NAMES[s]}`;
      return this.booked[s] + waitingIn(s) < TRADE.reserveMax ? null : 'Three is the most that can go wrong';
    }
    if (!this.hm.has(a.id)) return 'You cannot do that';
    const level = this.battery(a);
    let waiting = 0;
    for (const t of SLOTS4) {
      waiting += waitingIn(t);
      if (t < s) continue;
      if (side === 'buy' && level[t] + waiting + 1 > SOC_CAP) return level[s] >= SOC_CAP ? 'Your battery is full' : 'Your battery would be too full later';
      if (side === 'sell' && level[t] - waiting - 1 < 0) return level[s] < 1 ? 'Your battery is empty' : 'You already promised that brick';
    }
    return null;
  }

  /** The same for a new card on the board: there is only room for a few cards of one player. */
  whyNotCard(a, s, side) {
    return this.whyNot(a, s, side) || (this.mine(a, s, side).length >= TRADE.boardMax ? 'Three at a time is enough' : null);
  }

  // ───────────── the board ─────────────
  /** Best counter-order for somebody who wants to `side` in slot s. The robot shop is always there to buy from. */
  best(s, side, notPid) {
    const other = side === 'buy' ? 'sell' : 'buy';
    let b = null;
    for (const o of this.orders) {
      if (o.slot !== s || o.side !== other || o.pid === notPid) continue;
      if (!b || (side === 'buy' ? o.price < b.price : o.price > b.price)) b = o; // orders are in time order, so the first one wins ties
    }
    if (side === 'buy' && !b) return { id: 0, slot: s, side: 'sell', pid: SHOP.id, name: SHOP.name, role: SHOP.role, price: TRADE.shop, at: 0 };
    return b;
  }

  /** Put one brick on the board. When somebody on the other side already accepts that price there is a deal right away. */
  place(a, slot, side, price, now) {
    slot = int(slot, -1);
    if (slot < 0 || slot > 3 || (side !== 'buy' && side !== 'sell')) return 'Pick a part of the day';
    price = nearest(int(price, NORMAL_PRICE));
    const no = this.whyNot(a, slot, side);
    if (no) return no;
    const b = this.best(slot, side, a.id);
    if (b && (side === 'buy' ? b.price <= price : b.price >= price)) return this.deal(a, b, now);
    const full = this.whyNotCard(a, slot, side);
    if (full) return full;
    this.orders.push({ id: this.nextId++, slot, side, pid: a.id, name: a.name, role: a.role, price, at: now });
    this.log(side === 'sell' ? '🏷️' : '🙋', a.name, `${side === 'sell' ? 'sells' : 'asks for'} ${AN[slot]} ${SLOT_NAMES[slot]} brick at €${price}`, 'info', { kind: 'list', slot, amount: price });
    return null;
  }

  /** Take the best price on the board now, but never a worse one than the player saw. */
  take(a, slot, side, seen, now) {
    slot = int(slot, -1);
    if (slot < 0 || slot > 3 || (side !== 'buy' && side !== 'sell')) return 'Pick a part of the day';
    const no = this.whyNot(a, slot, side, false);
    if (no) return no;
    const b = this.best(slot, side, a.id);
    if (!b) return 'Somebody was faster';
    if (Number.isFinite(Number(seen)) && (side === 'buy' ? b.price > Number(seen) : b.price < Number(seen))) return 'Somebody was faster';
    return this.deal(a, b, now);
  }

  deal(a, order, now) {
    const { slot, price } = order;
    const other = order.pid === SHOP.id ? SHOP : this.actor(order.pid);
    const buyer = order.side === 'sell' ? a : other;
    const seller = order.side === 'sell' ? other : a;
    if (order.id) this.orders = this.orders.filter((o) => o.id !== order.id);
    if (seller !== SHOP) this.book(seller, slot, -1, price);
    this.book(buyer, slot, 1, price);
    this.deals.push({ id: this.nextId++, slot, price, buyer: buyer.name, seller: seller.name, buyerId: buyer.id, sellerId: seller.id, buyerRole: buyer.role, sellerRole: seller.role, at: now });
    this.log('🤝', buyer.name, `buys ${AN[slot]} ${SLOT_NAMES[slot]} brick from ${seller.name} for €${price}`, 'good', { kind: 'trade', slot, amount: price });
    this.tidy();
    return null;
  }

  book(a, slot, dir, price) {
    if (a.role === 'GUARDIAN') {
      this.booked[slot]++;
      this.bookEur[slot] += price;
      this.desk.ledger.reserve -= price;
      return;
    }
    const st = this.pr.get(a.id) || this.hm.get(a.id);
    a.ledger.trade -= dir * price;
    if (this.isProducer(a)) {
      if (dir < 0 && this.pos(a, slot) < 1) this.burn(a, slot); // sold without a spare brick: the own gas plant makes it
      st[dir > 0 ? 'bought' : 'sold'][slot]++;
      st[dir > 0 ? 'buyEur' : 'sellEur'][slot] += price;
    } else {
      st[dir > 0 ? 'bought' : 'sold'][slot]++;
      st.eur -= dir * price;
      st.deals++;
    }
  }

  burn(a, slot) {
    this.pr.get(a.id).gas[slot]++;
    a.ledger.fuel -= GAS_FUEL;
  }

  startGas(a, slot) {
    slot = int(slot, -1);
    if (!this.isProducer(a) || slot < 0 || slot > 3) return 'You cannot do that';
    if (this.done || slot < this.open || slot > this.last) return `${SLOT_NAMES[slot]} is not open`;
    if (this.pos(a, slot) >= 0) return 'You are not missing any brick here';
    if (this.gasShut && slot === this.open) return 'Too late: a gas plant needs time to start';
    if (this.gasLeft(a, slot) < 1) return 'Your gas plant is already at full power';
    this.burn(a, slot);
    this.log('🔥', a.name, `repairs the ${SLOT_NAMES[slot]} with its own gas`, 'good', { kind: 'assist-up', slot });
    this.tidy();
    return null;
  }

  cancel(a, id) {
    const n = this.orders.length;
    this.orders = this.orders.filter((o) => !(o.id === int(id, -1) && o.pid === a.id));
    return this.orders.length < n ? null : 'That one is already gone';
  }

  /** Orders that their owner can no longer honour (news, own gas, another deal) disappear, newest first. */
  tidy() {
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const o = this.orders[i];
      this.orders.splice(i, 1);
      if (!this.whyNot(this.actor(o.pid), o.slot, o.side)) this.orders.splice(i, 0, o);
    }
  }

  actor(id) {
    return this.homes.find((a) => a.id === id) || this.producers.find((a) => a.id === id) || this.guards.find((a) => a.id === id);
  }

  // ───────────── time ─────────────
  stamp() {
    return `${this.open}|${this.gasShut}|${this.nextId}|${this.orders.length}|${this.desk.ledger.reserve}`;
  }

  tick(now) {
    if (this.done) return false;
    const before = this.stamp();
    this.robots(now);
    if (!this.gasShut && this.gateAt !== null && now >= this.gateAt - this.ms.gas) {
      this.gasShut = true;
      this.log('⏳', SLOT_NAMES[this.open], 'too late to start a gas plant: only the board and the robot shop are left', 'warn', { kind: 'info', slot: this.open });
      this.tidy(); // offers that needed own gas disappear
    }
    if (this.gateAt !== null && now >= this.gateAt) this.closeGate(now);
    return before !== this.stamp();
  }

  closeGate(now) {
    const s = this.open;
    this.orders = this.orders.filter((o) => o.slot !== s);
    let missing = 0;
    for (const a of this.producers) {
      const p = this.pr.get(a.id);
      const left = this.pos(a, s);
      p.missing[s] = Math.max(0, -left);
      p.spare[s] = Math.max(0, left);
      a.ledger.promise -= p.missing[s] * TRADE.fee;
      missing += p.missing[s];
    }
    const lost = this.outage[s];
    this.needed[s] = Math.max(0, lost - this.booked[s]);
    this.desk.ledger.reserve -= this.needed[s] * TRADE.emergency;
    this.onRound({ round: s, slot: s, price: CARDS.bricks * this.averagePrice(s) });
    this.log('🚪', SLOT_NAMES[s], missing ? `closed with ${missing} ${missing === 1 ? 'brick' : 'bricks'} still missing` : 'closed, every promise is kept', missing ? 'bad' : 'good', { kind: 'restore', slot: s, amount: missing });
    if (lost) this.log('✉️', this.onDuty(s).name, `the envelope says ${lost} lost. ${this.needed[s] ? `${this.needed[s]} not booked: €${TRADE.emergency} each` : 'All of them were booked'}`, this.needed[s] ? 'bad' : 'good', { kind: 'reserve', slot: s, amount: this.needed[s] * TRADE.emergency });
    if (s === 3) {
      this.finish();
      return;
    }
    this.open = s + 1;
    this.gasShut = false;
    this.openedAt = now;
    this.gateAt = now + this.ms.gate + (s === 0 ? 10000 : 0); // a little extra time for the first real gate
    this.bringNews(s + 1, now);
  }

  /** The forecast for the next part of the day becomes final. */
  bringNews(slot, now) {
    const lines = [];
    for (const a of this.producers) {
      const p = this.pr.get(a.id);
      const change = p.change[slot];
      p.delta[slot] = p.final[slot];
      if (change) lines.push({ id: a.id, name: a.name, change, ...newsFor(slot, change) });
    }
    this.news = lines.length ? { slot, at: now, lines } : null;
    if (lines.length) this.log('📰', 'Weather update', `new forecast for the ${SLOT_NAMES[slot]}`, 'warn', { kind: 'weather', slot });
    this.tidy();
  }

  finish() {
    this.done = true;
    this.open = 4;
    this.orders = [];
    for (const a of this.homes) a.ledger.battery += (this.battery(a)[3] - 1) * BATTERY_VALUE;
  }

  /** The host pressed "next": close the next gate right now. */
  next(now) {
    this.closeGate(now);
  }

  /** After a pause: everything happens `ms` later. */
  shift(ms) {
    if (this.gateAt !== null) this.gateAt += ms;
    this.openedAt += ms;
    for (const b of this.bots.values()) b.at += ms;
    for (const o of this.orders) o.at += ms;
  }

  extend(ms) {
    if (this.gateAt === null) return;
    this.gateAt += ms;
    if (ms > 0) this.gasShut = false; // tick() closes it again when it really is too late
  }

  get deadline() {
    return this.gateAt;
  }

  /** Every tap of a player ends up here. Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now) {
    const err = this.doIt(a, m, now);
    if (!err) this.active.add(a.id);
    return err;
  }

  doIt(a, m, now) {
    if (m.kind === 'offer') return this.place(a, m.slot, m.side, m.price, now);
    if (m.kind === 'take') return this.take(a, m.slot, m.side, m.price, now);
    if (m.kind === 'cancel') return this.cancel(a, m.id);
    if (m.kind === 'gas') return this.startGas(a, m.slot);
    return 'You cannot do that';
  }

  /** Open holes and spare bricks per part of the day, for the board on the big screen. */
  totals() {
    return SLOTS4.map((s) => {
      const left = this.producers.map((a) => this.pos(a, s));
      return { missing: -sum(left.filter((x) => x < 0)), spare: sum(left.filter((x) => x > 0)) };
    });
  }

  // ───────────── the sealed envelopes ─────────────
  /** Numbers in the envelopes that are still closed. */
  envelopes() {
    return this.outage.slice(this.open).sort((x, y) => x - y);
  }

  /** Chance that one more emergency brick is needed on top of `have`. */
  chance(have) {
    const left = this.envelopes();
    return left.length ? left.filter((x) => x > have).length / left.length : 0;
  }

  // ───────────── robots ─────────────
  robots(now) {
    for (const a of [...this.producers, ...this.homes, ...this.guards]) {
      if (this.done) return;
      const b = this.bots.get(a.id);
      if ((a.human && !(a.role === 'GUARDIAN' && a.away && !this.noClock)) || now < b.at) continue; // no clock: the class is talking, and the phone may only be asleep
      const acted = this.isProducer(a) ? this.robotProducer(a, now) : a.role === 'GUARDIAN' ? this.robotGuardian(a, now) : this.robotHome(a, b, now);
      b.at = now + (acted ? this.rng.int(1800, 4200) : this.rng.int(900, 1800));
    }
  }

  /** The round in which a robot plays now for this seat when the phone is off: only the Guardian who looks after the open gate. */
  standIn(a) {
    return !this.done && a === this.onDuty() ? this.open : null;
  }

  /** People first: a robot only takes something that has been on the board for a while. */
  ripe(o, now) {
    return o && (o.pid === SHOP.id || now - o.at >= 2500);
  }

  robotProducer(a, now) {
    for (let s = this.open; s <= this.last; s++) {
      const left = this.left(s, now);
      const pos = this.pos(a, s);
      if (pos < 0) {
        const pay = left > 40000 ? 40 : left > 25000 ? 60 : left > 14000 ? 80 : TRADE.shop;
        const b = this.best(s, 'buy', a.id);
        if (b.price <= Math.min(pay, 80) && this.ripe(b, now)) return !this.take(a, s, 'buy', b.price, now);
        if (left < this.ms.gas + 3000 && this.gasLeft(a, s) > 0) return !this.startGas(a, s);
        if (left < 9000) return !this.take(a, s, 'buy', b.price, now);
        const bid = Math.max(20, pay - 20);
        const old = this.mine(a, s, 'buy').find((o) => o.price < bid);
        if (old) this.cancel(a, old.id);
        if (!this.whyNot(a, s, 'buy') && this.mine(a, s, 'buy').length < TRADE.boardMax) return !this.place(a, s, 'buy', bid, now);
      } else if (pos > 0) {
        const ask = left > 40000 ? 80 : left > 25000 ? 60 : left > 12000 ? 40 : 20;
        const b = this.best(s, 'sell', a.id);
        if (b && b.price >= ask && this.ripe(b, now)) return !this.take(a, s, 'sell', b.price, now);
        const old = this.mine(a, s, 'sell').find((o) => o.price > ask);
        if (old) this.cancel(a, old.id);
        if (this.mine(a, s, 'sell').length < Math.min(TRADE.boardMax, pos) && !this.whyNot(a, s, 'sell')) return !this.place(a, s, 'sell', ask, now);
      } else if (left < 25000) {
        // no spare brick, but gas that is cheaper than what somebody pays
        const b = this.best(s, 'sell', a.id);
        if (b && b.price > GAS_FUEL + 5 && this.ripe(b, now) && !this.whyNot(a, s, 'sell', false)) return !this.take(a, s, 'sell', b.price, now);
      }
    }
    return false;
  }

  robotHome(a, b, now) {
    for (let s = this.open; s <= this.last; s++) {
      const left = this.left(s, now);
      const sell = this.best(s, 'sell', a.id);
      if (sell && sell.price >= b.sell - (left < 12000 && s === 3 ? 20 : 0) && this.ripe(sell, now) && !this.whyNot(a, s, 'sell', false)) return !this.take(a, s, 'sell', sell.price, now);
      const buy = s < 3 ? this.best(s, 'buy', a.id) : null;
      if (buy && buy.price <= b.buy && this.ripe(buy, now) && !this.whyNot(a, s, 'buy', false)) return !this.take(a, s, 'buy', buy.price, now);
      if (left < 34000 && left > 9000) {
        if (!this.mine(a, s, 'sell').length && !this.whyNot(a, s, 'sell') && this.rng() < 0.25) return !this.place(a, s, 'sell', b.sell, now);
        if (s < 3 && !this.mine(a, s, 'buy').length && !this.whyNot(a, s, 'buy') && this.rng() < 0.2) return !this.place(a, s, 'buy', b.buy, now);
      }
    }
    return false;
  }

  /** Worth of one more emergency brick = chance that it is needed x what it costs when it was not booked. */
  robotGuardian(a, now) {
    const s = this.open;
    if (this.onDuty(s) !== a) return false;
    const left = this.left(s, now);
    const worth = this.chance(this.booked[s]) * TRADE.emergency;
    const b = this.best(s, 'buy', a.id);
    if (b.price < worth && (b.price <= 80 || left < 10000) && this.ripe(b, now) && !this.whyNot(a, s, 'buy', false)) return !this.take(a, s, 'buy', b.price, now);
    const bid = left > 24000 ? 40 : 60;
    if (bid >= worth || this.whyNot(a, s, 'buy')) return false;
    const old = this.mine(a, s, 'buy').find((o) => o.price < bid);
    if (old) this.cancel(a, old.id);
    return this.mine(a, s, 'buy').length ? false : !this.place(a, s, 'buy', bid, now);
  }

  // ───────────── what the screens show ─────────────
  /** Who has not made an offer or a deal yet? */
  waiting() {
    return [...this.producers, ...this.homes, ...this.guards].filter((a) => !this.active.has(a.id));
  }

  view() {
    const g = this.onDuty(Math.min(3, this.open));
    const traded = this.deals.filter((d) => d.sellerId !== SHOP.id); // between players: the robot shop always asks the same
    return {
      kind: 'trade', open: this.open, last: this.last, noClock: this.noClock, openedAt: this.openedAt, gateAt: this.gateAt, gasAt: this.gateAt === null ? null : this.gateAt - this.ms.gas, gasShut: this.gasShut, promise: this.promise, gas: GAS_FUEL, brickLeft: BATTERY_VALUE, shop: TRADE.shop, fee: TRADE.fee, tags: TRADE.prices,
      orders: this.orders.map(({ id, slot, side, pid, name, role, price }) => ({ id, slot, side, pid, name, role, price })),
      deals: this.deals.slice(-14).reverse().map(({ id, slot, price, buyer, seller, buyerRole, sellerRole }) => ({ id, slot, price, buyer, seller, buyerRole, sellerRole })),
      prices: SLOTS4.map((s) => traded.filter((d) => d.slot === s).slice(-24).map((d) => d.price)),
      traded: { n: traded.length, price: traded.length ? Math.round(sum(traded.map((d) => d.price)) / traded.length) : null },
      totals: this.totals(), news: this.news ? { slot: this.news.slot, lines: this.news.lines } : null, dealCount: this.deals.length, active: this.active.size, people: [...this.producers, ...this.homes, ...this.guards].filter((a) => a.human).length, duty: { id: g.id, name: g.name, human: g.human },
      seen: SLOTS4.map((s) => (s < this.open ? { lost: this.outage[s], booked: this.booked[s], needed: this.needed[s] } : null)), envelopes: this.envelopes(),
      producers: this.producers.map((a) => ({ id: a.id, name: a.name, human: a.human, pos: SLOTS4.map((s) => this.pos(a, s)), missing: this.pr.get(a.id).missing, spare: this.pr.get(a.id).spare })),
    };
  }

  viewFor(a) {
    const mine = this.orders.filter((o) => o.pid === a.id).map(({ id, slot, side, price }) => ({ id, slot, side, price }));
    const can = (s) => ({ whyBuy: this.whyNot(a, s, 'buy', false), whySell: this.whyNot(a, s, 'sell', false), whyAsk: this.whyNotCard(a, s, 'buy'), whyOffer: this.whyNotCard(a, s, 'sell') });
    if (this.isProducer(a)) {
      const p = this.pr.get(a.id);
      return { mine, slots: SLOTS4.map((s) => ({ delta: p.delta[s], first: p.first[s], pos: this.pos(a, s), gasLeft: this.gasLeft(a, s), gas: p.gas[s], bought: p.bought[s], sold: p.sold[s], buyEur: p.buyEur[s], sellEur: p.sellEur[s], missing: p.missing[s], spare: p.spare[s], ...can(s) })) };
    }
    if (this.hm.has(a.id)) {
      const h = this.hm.get(a.id);
      return { mine, battery: this.battery(a), eur: h.eur, deals: h.deals, slots: SLOTS4.map((s) => ({ bought: h.bought[s], sold: h.sold[s], ...can(s) })) };
    }
    return { mine, booked: this.booked, bookEur: this.bookEur, needed: this.needed, shifts: SLOTS4.filter((s) => this.onDuty(s) === a), emergency: TRADE.emergency, slots: SLOTS4.map((s) => ({ chance: this.chance(this.booked[s]), ...can(s) })) };
  }
}
