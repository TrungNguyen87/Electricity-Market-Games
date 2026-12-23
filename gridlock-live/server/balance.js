// "The Broken Promise": keeping the grid in balance, live.
//
// Every producer promised the same number of bricks for every part of the day. Reality is different. Three steps, four times:
//   own   All producers choose at the same time, in secret: how many gas bricks do I start (too little power), or how many bricks do I
//         switch off (too much power)? That has a sure price. Everything that is still wrong after that gets the help price, and nobody
//         knows yet how high that will be. Meanwhile everybody else can bet on where that price will end.
//   help  The Guardian calls for help and moves the price, step by step. Every home has its own price tag for one brick and joins when the
//         price is good enough.
//   bill  One price: what the last helper got. Who made the problem pays it, who helped (or had luck) receives it. The bill of a producer
//         also shows what every other choice would have cost.
//
// There is one price, and it always means the same: what a helper gets per brick, and what a producer on the wrong side pays per brick. With
// too much power helpers take a brick AND get money: on the real market that is a price below zero.
//
// The first part of the day has no clock when the host leads: the host (or everybody being ready) moves it on. It counts like the others. It is
// also simple: one brick per plant, or wait. That is never enough to solve everything, so the class always sees the call for help once.
//
// What a part of the day leaves behind for the next one: emergency power that is used is gone, and a battery remembers. Who gave a brick has less
// left: giving again is one step harder, and taking a brick is one step easier. Who took a brick: the other way round.
// The class knows nothing about rooms, phones or the web. Time comes in as `now` (milliseconds), money goes out through actor.ledger.
import { BALANCE, EMERGENCY_PRICE, LIGHTS_OUT, CARDS, SLOT_NAMES } from './rules.js';
import { clamp, int, sum, SLOTS4, dealSurprises } from './market.js';
import { makeRng } from './random.js';

// What the four hours of a day look like for the whole country, in bricks per producer and scale unit. In three of them bricks are missing, in
// the sunny one there are too many. They add up to the four surprises of one producer. Measured in homes that can help: mild 60%, medium 95%,
// sunny 90%, storm 135%. Own gas (together about 100%) is a waste in a mild hour, a gamble in the middle ones, and badly needed in a storm.
const HOURS = { mild: -0.86, medium: -1.36, sunny: 1.29, storm: -1.93 };
// Which kind of hour comes when. The first day starts simple and saves the storm for the evening; replays rotate.
const DAYS = [
  { name: 'Sun at noon, storm in the evening', kinds: ['mild', 'medium', 'sunny', 'storm'] },
  { name: 'A windy morning, storm at noon', kinds: ['medium', 'sunny', 'storm', 'mild'] },
  { name: 'A very windy night', kinds: ['sunny', 'mild', 'storm', 'medium'] },
];
const NEWS = [
  { up: ['💨', 'The wind blows harder than forecast'], down: ['🍃', 'The wind drops during the night'] },
  { up: ['🌤️', 'The fog clears early'], down: ['🌫️', 'Thick fog, hardly any sun'] },
  { up: ['☀️', 'More sun than forecast'], down: ['⛈️', 'A storm cloud covers the solar fields'] },
  { up: ['💨', 'An evening breeze picks up'], down: ['🔧', 'A power plant breaks down'] },
];
export const newsFor = (slot, delta) => {
  const [icon, text] = delta > 0 ? NEWS[slot].up : delta < 0 ? NEWS[slot].down : ['✅', 'Exactly as forecast'];
  return { icon, text };
};

// Why one brick of help costs a home what it costs, from easy to hard (same order as BALANCE.prices).
const JOBS = {
  short: [['🔋', 'Your battery is full, this is easy'], ['🍳', 'You wanted to cook with this brick'], ['🚗', 'Your car needs this brick tomorrow'], ['♨️', 'Your house gets cold without it']],
  long: [['🔋', 'Your battery has room, this is easy'], ['🚗', 'You have to plug in the car earlier'], ['🧺', 'You have to do the laundry right now'], ['🏠', 'You have to come home for it']],
};

const STEPS = [-1, 0, 1];
const known = new Map(); // a class of this size always gets the same sizes, so they are looked for only once
/**
 * The four surprises that every producer gets on such a day: a big and a small surplus, a shortage and a big shortage. Sizes are whole bricks, so
 * in some classes one part of the day would be far from its goal: hardly a problem in the Afternoon, or a storm that is not bigger than the
 * Morning. Then other sizes are tried, each of them one brick bigger or smaller, and again from there, as long as the day comes closer to its goal.
 */
function sizesFor(producers, { live, k, promise }, target, least) {
  const key = [producers, k, ...live, ...target].join();
  if (known.has(key)) return known.get(key);
  const goal = target.map((x) => x * k * producers);
  const look = (sizes) => {
    const rows = dealSurprises(producers, sizes, k, target, makeRng(1), least);
    const total = SLOTS4.map((s) => sum(rows.map((r) => r[s])));
    const fits = total.every((x, s) => (s ? x / goal[s] > 0.78 && x / goal[s] < 1.34 : Math.abs(x) >= least));
    return { sizes, fits, miss: sum(total.map((x, s) => (x - goal[s]) ** 2)) + (Math.abs(total[0]) < least ? 500 : 0) };
  };
  const near = (sizes) => STEPS.flatMap((a) => STEPS.flatMap((b) => STEPS.flatMap((c) => STEPS.map((d) => [a, b, c, d].map((x, i) => x + sizes[i])))))
    .filter(([more, some, short, big]) => more >= some && some > 0 && short < 0 && big <= short && -big <= promise); // nobody misses more than was promised
  let best = look(live);
  if (!best.fits) for (let last = null; best !== last; ) {
    last = best;
    best = near(last.sizes).map(look).reduce((a, b) => (b.miss < a.miss - 1e-9 ? b : a), last);
  }
  known.set(key, best.sizes);
  return best.sizes;
}

/** The surprises of a whole day: deltas[producer][part of the day], in bricks. */
export function surprises(producers, scale, variant, rng) {
  const day = DAYS[variant % DAYS.length];
  const least = producers + 1; // the first part of the day: more bricks than there are plants, see `max` in startSlot
  const target = day.kinds.map((x) => HOURS[x]);
  return { name: day.name, deltas: dealSurprises(producers, sizesFor(producers, scale, target, least), scale.k, target, rng, least) };
}

/**
 * Price tags of the homes: tags[home][part of the day] = 0 (easy) .. 3 (hard). Every home gets every tag exactly once, and in every part of
 * the day a quarter of the homes has each tag. So nobody is lucky. What a home did in the last part of the day can move its tag one step: rungOf.
 */
export function dealTags(homes, rng) {
  const out = [];
  for (let i = 0; i < homes; i += 4) {
    const shift = rng.shuffle(SLOTS4);
    out.push(...rng.shuffle(SLOTS4.map((row) => shift.map((x) => (x + row) % 4))));
  }
  return out.slice(0, homes);
}

/** What repairing one brick yourself costs, right now: start gas in a hurry, or switch off. */
export const unitOf = (dir) => (dir < 0 ? BALANCE.gas : BALANCE.off);

/** Money for a producer who is `pos` bricks away from the promise (- missing, + too many) in a country with too little (dir -1) or too much (+1). */
const settleFor = (pos, dir, price, pay) => -dir * pos * (pos * dir > 0 ? pay : price) || 0;

/**
 * How well did the Guardian do? Euros per brick of help above the cheapest possible help, average over the parts of the day where help was
 * needed (null = never). Cheapest possible: every home joins at its own price tag. Emergency power counts for what it costs.
 */
export function overpaid(days, homes) {
  const list = days.filter((d) => d.left > 0).map((d) => {
    const top = (d.dir < 0 ? BALANCE.prices.short : BALANCE.prices.long)[3];
    const real = d.helps.length * d.price + (d.emergency + d.dark) * EMERGENCY_PRICE;
    const fair = Math.min(d.left, homes) * (d.fair === null ? top : d.fair) + Math.max(0, d.left - homes) * EMERGENCY_PRICE;
    return (real - fair) / d.left;
  });
  return list.length ? Math.max(0, sum(list) / list.length) : null;
}

export class PromiseDay {
  /** homes / producers / guards: actor objects (id, name, role, human, away, ledger); log(icon, actor, text, sev, meta) */
  constructor({ homes, producers, guards, scale, variant = 0, rng, log = () => {}, onRound = () => {}, now, pace = 1, handheld = false }) {
    Object.assign(this, { homes, producers, guards, scale, rng, log, onRound, handheld });
    this.ms = { own: BALANCE.ownMs * pace, bet: BALANCE.betMs * pace, help: BALANCE.helpMs * pace, bill: BALANCE.billMs * pace, step: BALANCE.stepMs * pace, slow: BALANCE.slowMs * pace };
    const day = surprises(producers.length, scale, variant, rng);
    const tags = dealTags(homes.length, rng);
    this.dayName = day.name;
    this.promise = scale.promise;
    this.emergencyMax = Math.max(2, Math.round(producers.length * scale.k));
    this.emergencyLeft = this.emergencyMax;
    this.pr = new Map(producers.map((a, i) => [a.id, { delta: day.deltas[i], bills: [] }]));
    this.hm = new Map(homes.map((a, i) => [a.id, { tags: tags[i], shift: 0, bills: [] }]));
    this.days = []; // one bill per finished part of the day
    this.blackouts = 0;
    this.slow = 0; // how often the price had to move by itself, because the human Guardian did nothing
    this.moves = 0; // how often a Guardian moved the price
    this.wins = new Map(); // player -> number of good bets
    this.done = false;
    this.startSlot(0, now);
  }

  /** Several Guardians work in shifts, one part of the day each. */
  onDuty(slot = this.slot) {
    return this.guards[slot % this.guards.length];
  }

  /** The round of the secret cards; null while everybody looks at the bill. */
  get roundNow() {
    return this.done || this.stage === 'bill' ? null : this.slot;
  }

  /** What a brick of help that never comes brings now. Before the call for help nobody knows the price. */
  get trickPrice() {
    return this.stage === 'own' ? null : CARDS.bricks * this.price;
  }

  /** The first part of the day waits for the host. After that the clock runs while people choose; a bill always waits for the host. */
  get noClock() {
    return this.handheld && this.slot === 0;
  }

  /** A robot plays for empty chairs, and also for a player whose phone is off. */
  robotic(a) {
    return !a.human || !!a.away;
  }

  /** ... but what you can choose only once waits for you as long as no clock runs: then the class is talking, and a phone may only be asleep. */
  decides(a) {
    return !a.human || (!!a.away && !this.noClock);
  }

  /** The round in which a robot plays now for this seat when the phone is off, or null when this seat has nothing to do at this moment. */
  standIn(a) {
    const busy = !this.done && this.dir && this.stage === (a.role === 'PRODUCER' ? 'own' : 'help') && (a.role !== 'GUARDIAN' || a === this.onDuty());
    return busy ? this.slot : null;
  }

  // ───────────── the three steps ─────────────
  setStage(stage, now, ms) {
    this.stage = stage;
    this.stageAt = now;
    this.stageMs = ms;
    this.stageEnd = this.noClock || (this.handheld && stage === 'bill') ? null : now + ms;
  }

  /** The host changed "go on by itself" during the level. */
  auto(on, now) {
    this.handheld = !on;
    if (!this.done) this.setStage(this.stage, now, this.stageMs);
  }

  startSlot(slot, now) {
    this.slot = slot;
    this.pos = new Map(this.producers.map((a) => [a.id, this.pr.get(a.id).delta[slot]])); // - missing, + surplus
    const net = sum([...this.pos.values()]);
    this.dir = Math.sign(net); // -1 too little, +1 too much, 0 in balance
    this.need = Math.abs(net); // what is wrong at the start
    this.left = this.need; // what is still wrong after step 1
    // how many bricks one producer can start or switch off. In the first part of the day so few that all plants together can not solve it
    this.max = slot ? this.scale.plant : clamp(Math.floor((this.need - 1) / this.producers.length), 1, this.scale.plant);
    const last = this.days[slot - 1];
    for (const [id, st] of this.hm) st.shift = (last && last.helps.some((h) => h.id === id) && last.dir * this.dir) || 0; // the same again: a step up. The other way round: a step down
    this.carry = last && last.helps.length && this.dir ? { slot: last.slot, dir: last.dir, homes: last.helps.length } : null;
    this.choice = new Map(); // producer -> bricks started or switched off; secret until everybody has chosen
    this.bets = new Map(); // player -> the price where the help will end; 0 = nobody has to help
    this.started = null;
    this.helps = []; // { id, name, price }
    this.emergency = 0;
    this.dark = 0; // bricks that nobody could deliver
    this.price = null;
    this.bill = null;
    this.bots = new Map([...this.homes, ...this.producers].map((a) => [a.id, now + this.rng.int(2500, 7000)]));
    this.setStage('own', now, this.dir === 0 ? Math.min(6000, this.ms.own) : this.ms.own);
    this.log(this.dir < 0 ? '🔻' : this.dir > 0 ? '🔺' : '🟢', SLOT_NAMES[slot], this.dir === 0 ? 'the surprises cancel each other out' : `${this.need} ${this.need === 1 ? 'brick' : 'bricks'} ${this.dir < 0 ? 'missing' : 'too many'}`, this.dir ? 'warn' : 'good', { kind: 'weather', slot, amount: this.need });
  }

  get prices() {
    return this.dir < 0 ? BALANCE.prices.short : BALANCE.prices.long;
  }

  /** Bricks that are still wrong at this moment. */
  gap() {
    return Math.max(0, this.left - this.helps.length - this.emergency);
  }

  /** Step 1 is over: all choices are shown at once. */
  reveal(now) {
    this.started = sum([...this.choice.values()]);
    for (const [id, n] of this.choice) this.pos.set(id, this.pos.get(id) - this.dir * n);
    this.left = Math.max(0, this.need - this.started);
    if (this.dir) this.log(this.dir < 0 ? '🔥' : '✂️', 'Producers', `${this.dir < 0 ? 'start' : 'switch off'} ${this.started} ${this.started === 1 ? 'brick' : 'bricks'}: ${this.left ? `${this.left} still ${this.dir < 0 ? 'missing' : 'too many'}` : 'that is enough!'}`, this.left ? 'info' : 'good', { kind: this.dir < 0 ? 'assist-up' : 'assist-down', slot: this.slot, amount: this.started });
    if (!this.left) return this.settle(now);
    this.setStage('help', now, this.ms.help);
    this.rung = 0;
    this.price = this.prices[0];
    this.priceAt = now;
    this.log('📣', this.onDuty().name, this.dir < 0 ? `calls for help: ${this.left} missing, who has a brick?` : `calls for help: ${this.left} too many, who can use a brick?`, 'warn', { kind: 'info', slot: this.slot });
  }

  get atLimit() {
    return this.rung >= this.prices.length - 1;
  }

  movePrice(now) {
    this.rung = Math.min(this.rung + 1, this.prices.length - 1);
    this.price = this.prices[this.rung];
    this.priceAt = now;
  }

  /** The help time is over: emergency power for whatever is left. When that is used up the lights go out. */
  closeHelp() {
    const gap = this.gap();
    if (!gap) return;
    if (this.dir > 0) {
      this.emergency += gap; // switching something off always works, it is just expensive for the owner
      this.log('✂️', this.onDuty().name, `had to switch off ${gap} ${gap === 1 ? 'brick' : 'bricks'} by force`, 'bad', { kind: 'reserve', slot: this.slot, amount: EMERGENCY_PRICE });
      return;
    }
    const n = Math.min(gap, this.emergencyLeft);
    if (n) {
      this.emergency += n;
      this.emergencyLeft -= n;
      this.log('🚨', this.onDuty().name, `had to use ${n} emergency ${n === 1 ? 'brick' : 'bricks'}`, 'warn', { kind: 'reserve', slot: this.slot, amount: EMERGENCY_PRICE });
    }
    this.dark = this.gap();
    if (this.dark) {
      this.blackouts++;
      this.log('🌑', SLOT_NAMES[this.slot], 'BLACKOUT! Not enough help and no emergency power left', 'bad', { kind: 'blackout', slot: this.slot, amount: LIGHTS_OUT });
    }
  }

  /** The homes in a queue, as prices: first who helped, then who would come next, at the own price tag (the price never goes back). Was the
   *  help not enough? Then there is no next home: everybody who wanted to help is in. */
  queue() {
    const came = this.helps.map((h) => h.price);
    if (this.emergency + this.dark) return came;
    const last = came.length ? came[came.length - 1] : 0;
    return [...came, ...this.homes.filter((a) => !this.helps.some((h) => h.id === a.id)).map((a) => Math.max(this.tagOf(a), last)).sort((x, y) => x - y)];
  }

  /**
   * The bill of one part of the day when producer `a` starts (or switches off) `i` bricks and everybody else does what they did. Without `a` it
   * is what really happened.
   *   price  what the last helper gets; nobody has to help = the first price of the ladder
   *   pay    what the producers on the wrong side pay per brick. The same number, unless emergency power is needed: then it is the average
   *          of all bricks that solve the problem (help, luck of others, and emergency power)
   * So the choice of one producer changes the price for everybody: with one brick more the last helper, or a brick of emergency power, is not
   * needed. With one brick less the next home in the queue has to help too.
   */
  outcome(a = null, i = 0) {
    const { dir } = this;
    const pos = a && this.pr.get(a.id).delta[this.slot] - dir * i;
    const left = Math.max(0, this.need - (this.started || 0) + (a ? (this.choice.get(a.id) || 0) - i : 0));
    const line = this.queue().slice(0, left);
    const price = line.length ? line[line.length - 1] : left ? this.price : this.prices[0];
    const wrong = sum(this.producers.map((p) => Math.max(0, (p === a ? pos : this.pos.get(p.id)) * dir)));
    const pay = wrong ? Math.round(price + ((left - line.length) * (EMERGENCY_PRICE - price)) / wrong) : price;
    return { price, pay, ...(a ? { each: pos * dir > 0 ? pay : price, eur: settleFor(pos, dir, price, pay) - i * unitOf(dir) || 0 } : {}) };
  }

  settle(now) {
    const { dir, slot } = this;
    const { price, pay } = this.outcome();
    const producers = this.producers.map((a) => {
      const st = this.pr.get(a.id);
      const n = this.choice.has(a.id) ? this.choice.get(a.id) : null;
      const pos = this.pos.get(a.id);
      const each = pos * dir > 0 ? pay : price;
      const b = { id: a.id, name: a.name, delta: st.delta[slot], n, pos, each, own: -(n || 0) * unitOf(dir) || 0, settle: settleFor(pos, dir, price, pay) };
      b.total = b.own + b.settle;
      const all = dir ? Array.from({ length: this.max + 1 }, (_, i) => this.outcome(a, i)) : null;
      Object.assign(b, { options: all && all.map((x) => x.eur), prices: all && all.map((x) => x.each), best: all ? Math.max(...all.map((x) => x.eur)) : b.total }); // every other choice, for "What if?"
      a.ledger.fuel += b.own;
      a.ledger.promise += b.settle;
      st.bills.push(b);
      return b;
    });
    const tight = dir < 0 && this.left > 0 && !this.emergencyLeft; // no emergency power left: every brick of help kept the lights on, whatever it cost
    for (const a of this.homes) {
      const st = this.hm.get(a.id);
      const tag = this.tagOf(a);
      const helped = this.helps.some((h) => h.id === a.id);
      const profit = dir ? price - tag : 0; // what one brick of help brought at the final price, own cost taken off
      st.bills.push({ tag, helped, price, total: helped ? profit : 0, could: this.left ? Math.max(0, profit) : 0, dark: this.dark > 0, tight });
      if (!helped) continue;
      a.ledger.help += price;
      a.ledger.work -= tag;
    }
    this.end = dir ? (this.left ? price : 0) : null;
    const winners = [...this.bets].filter(([, x]) => x === this.end).map(([id]) => id);
    for (const id of winners) this.wins.set(id, (this.wins.get(id) || 0) + 1);
    this.bill = { slot, dir, need: this.need, started: this.started || 0, left: this.left, price, pay, fair: this.fairPrice(this.left), helps: this.helps.slice(), emergency: this.emergency, dark: this.dark, producers, duty: this.onDuty().name, end: this.end, bets: this.bets.size, winners: winners.length };
    this.days.push(this.bill);
    this.setStage('bill', now, this.ms.bill);
    this.onRound({ round: slot, slot, price: CARDS.bricks * price, dark: this.dark ? 'power' : null, missing: this.dark });
  }

  /** Extra lines for the bank of one player. */
  bankLines(a) {
    const n = this.wins.get(a.id) || 0;
    return n ? [{ k: 'bet', icon: '🎯', text: `Good bet on the help price${n > 1 ? ` (${n}×)` : ''}`, eur: n * BALANCE.bet }] : [];
  }

  // ───────────── the help ladder ─────────────
  tagOf(a) {
    return this.dir ? this.prices[this.rungOf(a)] : null;
  }

  /** The step of this home on the ladder now, 0 (easy) .. 3 (hard): the tag it was dealt, and what the last part of the day left in its battery. */
  rungOf(a) {
    const { tags, shift } = this.hm.get(a.id);
    return clamp(tags[this.slot] + shift, 0, 3);
  }

  /** How many homes have which price tag now, and how many of them already joined. Who has which tag stays private. */
  ladder() {
    if (!this.dir) return [];
    return this.prices.map((price) => {
      const all = this.homes.filter((a) => this.tagOf(a) === price);
      return { price, homes: all.length, joined: all.filter((a) => this.helps.some((h) => h.id === a.id)).length };
    });
  }

  /** The lowest price that finds `n` helpers when everybody looks at their own price tag; null = there are not enough homes. */
  fairPrice(n) {
    if (!this.dir) return null;
    let have = 0;
    for (const { price, homes } of this.ladder()) {
      have += homes;
      if (have >= n) return price;
    }
    return null;
  }

  // ───────────── time ─────────────
  stamp() {
    return `${this.slot}${this.stage}${this.price}|${this.helps.length}|${this.choice.size}|${this.bets.size}`;
  }

  tick(now) {
    if (this.done) return false;
    const before = this.stamp();
    const g = this.onDuty();
    if (this.stage === 'help' && !this.atLimit && !(this.noClock && !this.robotic(g))) {
      const waited = now - this.priceAt;
      const nobodyLeft = this.ladder().slice(0, this.rung + 1).every((x) => x.joined >= x.homes); // everybody with this tag has joined
      if (waited >= (this.robotic(g) ? (nobodyLeft ? BALANCE.raiseMs : this.ms.step) : this.ms.slow)) {
        if (!this.robotic(g)) this.slow++;
        this.movePrice(now);
      }
    }
    this.robots(now);
    this.move(now);
    return before !== this.stamp();
  }

  move(now) {
    const over = this.stageEnd !== null && now >= this.stageEnd;
    if (this.stage === 'own') {
      if (over || (this.dir !== 0 && !this.undecided().length && this.betsIn(now))) this.reveal(now);
    } else if (this.stage === 'help') {
      const everybody = this.helps.length >= this.homes.length;
      const stuck = !this.noClock && this.atLimit && now - this.priceAt >= this.ms.slow;
      if (over || everybody || stuck) this.closeHelp();
      if (over || everybody || stuck || !this.gap()) this.settle(now);
    } else if (over) this.nextSlot(now);
  }

  nextSlot(now) {
    if (this.slot < 3) this.startSlot(this.slot + 1, now);
    else this.done = true;
  }

  /** The host pressed "next": finish the current step right now. */
  next(now) {
    if (this.stage === 'own') this.reveal(now);
    else if (this.stage === 'help') {
      this.closeHelp();
      this.settle(now);
    } else this.nextSlot(now);
  }

  /** After a pause: everything happens `ms` later. */
  shift(ms) {
    for (const k of ['stageAt', 'stageEnd', 'priceAt']) if (this[k]) this[k] += ms;
    for (const [id, at] of this.bots) this.bots.set(id, at + ms);
  }

  /** The host gives (or takes) time for the current step. */
  extend(ms) {
    if (this.stageEnd !== null) this.stageEnd += ms;
  }

  get deadline() {
    return this.stageEnd;
  }

  undecided() {
    return this.producers.filter((a) => !this.choice.has(a.id));
  }

  /** Who still has to choose? A bet is only for fun, so nobody waits for that. */
  waiting() {
    return this.stage === 'own' && this.dir ? this.undecided() : null;
  }

  /** Everybody who only watches step 1: all homes, and the Guardians who are not on duty. The one on duty moves the price, so no bet.
   *  In the first part of the day nobody bets: first everybody sees once how the help price works. */
  canBet(a) {
    return this.slot > 0 && this.watches(a);
  }
  watches(a) {
    return a.role === 'HOUSEHOLD' || (a.role === 'GUARDIAN' && a !== this.onDuty());
  }

  /** Quick producers do not end step 1 at once: the others get a moment for their bet. */
  betsIn(now) {
    return (!this.noClock && now - this.stageAt >= this.ms.bet) || ![...this.homes, ...this.guards].some((a) => !this.robotic(a) && this.canBet(a) && !this.bets.has(a.id));
  }

  // ───────────── what players can do ─────────────
  /** Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now) {
    if (this.done || this.stage === 'bill') return 'This part of the day is settled';
    if (this.dir === 0) return 'The grid is in balance';
    if (a.role === 'PRODUCER' && m.kind === 'choose') return this.choose(a, m.n, now);
    if (m.kind === 'bet') return this.bet(a, m.price, now);
    if (a.role === 'HOUSEHOLD' && m.kind === 'help') return this.help(a, now);
    if (a.role === 'GUARDIAN' && m.kind === 'price') {
      const g = this.onDuty();
      if (a !== g && !g.away) return `${g.name} is on duty now`;
      if (this.stage !== 'help') return 'Wait until the producers have chosen';
      if (now - this.priceAt < BALANCE.raiseMs) return 'Give people a moment at this price';
      if (this.atLimit) return 'The price cannot go any further';
      this.moves++;
      this.movePrice(now);
      return null;
    }
    return 'You cannot do that';
  }

  /** How many bricks to start (or switch off). Can be changed until everybody has chosen. */
  choose(a, n, now) {
    if (this.stage !== 'own') return 'Too late: a power plant needs time to start';
    if (!Number.isFinite(Number(n))) return 'Pick a number';
    this.choice.set(a.id, clamp(int(n), 0, this.max));
    this.move(now);
    return null;
  }

  /** Where will the help price end? 0 = the producers solve it themselves. Can be changed until the choices are shown. */
  bet(a, price, now) {
    if (!this.watches(a)) return 'You have work to do: the others bet';
    if (!this.canBet(a)) return 'You can bet from the next part of the day';
    if (this.stage !== 'own') return 'Too late to bet: the choices are on the table';
    price = Number(price);
    if (price !== 0 && !this.prices.includes(price)) return 'Pick one of the prices';
    this.bets.set(a.id, price);
    this.move(now);
    return null;
  }

  /** One brick of help from a home. Below the own price tag is possible too: maybe the price still moves. */
  help(a, now) {
    if (this.stage !== 'help') return 'Wait until the Guardian calls for help';
    if (this.helps.some((h) => h.id === a.id)) return 'You already help in this part of the day';
    this.helps.push({ id: a.id, name: a.name, price: this.price });
    this.log(JOBS[this.dir < 0 ? 'short' : 'long'][this.rungOf(a)][0], a.name, `${this.dir < 0 ? 'gives a brick for' : 'takes a brick and gets'} €${this.price}`, 'good', { kind: this.dir < 0 ? 'assist-up' : 'assist-down', slot: this.slot, amount: this.price });
    this.move(now);
    return null;
  }

  // ───────────── robots: sensible, and a little slower than people ─────────────
  robots(now) {
    if (this.dir === 0) return;
    if (this.stage === 'own') {
      // The turning point: with so much own gas the price ends where own gas and waiting cost about the same. Robots aim for that together.
      const half = sum(this.ladder().slice(0, 2).map((x) => x.homes));
      const chance = clamp((this.need - half) / (this.producers.length * this.max), 0, 1);
      for (const a of this.producers) {
        if (!this.decides(a) || this.choice.has(a.id) || now < this.bots.get(a.id)) continue;
        this.choose(a, Array.from({ length: this.max }, () => this.rng() < chance).filter(Boolean).length, now);
        if (this.stage !== 'own') return;
      }
    } else if (this.stage === 'help') {
      for (const a of this.homes) {
        if (!this.decides(a) || this.helps.some((h) => h.id === a.id) || this.price < this.tagOf(a)) continue;
        if (now - this.priceAt < 1900 + ((this.bots.get(a.id) * 7) % 1300)) continue; // people first
        this.help(a, now);
        if (this.stage !== 'help') return;
      }
    }
  }

  // ───────────── what the screens show ─────────────
  /** A needle for the scale: 50 Hz in balance, further away the more bricks per producer are wrong. The end of the dial is a blackout. */
  hz() {
    if (this.dark) return 49.5;
    const gap = this.gap();
    if (!gap) return 50;
    return Math.round((50 + this.dir * clamp((gap / (this.producers.length * this.scale.k)) * 0.24, 0.06, 0.42)) * 100) / 100;
  }

  view() {
    const g = this.onDuty();
    const open = this.stage !== 'own'; // choices stay secret until everybody has chosen
    return {
      kind: 'balance', name: this.dayName, slot: this.slot, stage: this.stage, stageAt: this.stageAt, stageEnd: this.stageEnd, noClock: this.noClock,
      dir: this.dir, need: this.need, started: open ? this.started : null, left: this.left, gap: this.gap(), hz: this.hz(), dark: this.dark,
      price: this.price, prices: this.dir ? this.prices : [], atLimit: this.stage === 'help' && this.atLimit, priceAt: this.priceAt || null, nextMs: this.robotic(g) ? this.ms.step : this.ms.slow,
      ladder: this.ladder(), carry: this.carry, alone: this.dir ? this.fairPrice(this.need) : null, promise: this.promise, unit: unitOf(this.dir), max: this.max,
      emergency: this.emergency, emergencyLeft: this.emergencyLeft, emergencyMax: this.emergencyMax, emergencyPrice: EMERGENCY_PRICE, bet: BALANCE.bet, bets: this.slot > 0 ? this.bets.size : null, blackouts: this.blackouts, slow: this.slow, duty: { id: g.id, name: g.name, human: g.human },
      producers: this.producers.map((a) => {
        const delta = this.pr.get(a.id).delta[this.slot];
        return { id: a.id, name: a.name, human: a.human, delta, chosen: this.choice.has(a.id), n: open ? this.choice.get(a.id) || 0 : null, news: newsFor(this.slot, delta) };
      }),
      helps: this.helps, bill: this.bill,
      days: this.days.map(({ slot, dir, need, started, left, price, pay, fair, helps, emergency, dark, end }) => ({ slot, dir, need, started, left, price, pay, fair, helps: helps.length, emergency, dark, end })),
    };
  }

  /** The bet of one player in this part of the day, and the result once the price is known. */
  betOf(a) {
    const mine = this.bets.has(a.id) ? this.bets.get(a.id) : null;
    return { can: this.canBet(a), bet: mine, won: mine !== null && this.stage === 'bill' ? mine === this.end : null, wins: this.wins.get(a.id) || 0 };
  }

  viewFor(a) {
    if (a.role === 'PRODUCER') {
      const st = this.pr.get(a.id);
      const delta = st.delta[this.slot];
      return { delta, made: this.promise + delta, n: this.choice.has(a.id) ? this.choice.get(a.id) : null, pos: this.pos.get(a.id), bills: st.bills };
    }
    if (a.role === 'HOUSEHOLD') {
      const st = this.hm.get(a.id);
      const [icon, why] = this.dir ? JOBS[this.dir < 0 ? 'short' : 'long'][this.rungOf(a)] : ['🏠', ''];
      return { tag: this.tagOf(a), was: st.shift ? this.prices[st.tags[this.slot]] : null, icon, why, helped: this.helps.some((h) => h.id === a.id), bills: st.bills, bet: this.betOf(a) };
    }
    return { onDuty: a === this.onDuty(), shifts: SLOTS4.filter((s) => this.onDuty(s) === a), raiseMs: BALANCE.raiseMs, bet: this.betOf(a) };
  }
}
