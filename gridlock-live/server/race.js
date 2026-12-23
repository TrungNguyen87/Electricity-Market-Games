// "Rush Hour": the country is in balance, but the cable to our region is full. Everybody has a few bricks in the battery, and every brick can be
// used only once.
//
// Three rounds: Morning, Afternoon and Evening, with one, two and four calls for help:
//   rush   too much demand for our cable: give a brick from your battery
//   sun, wind   too much power for our cable: take a brick into your battery, and sell it later
// The stages of a call:
//   forecast   about how many bricks are needed? The Guardian opens a number of places
//   race       every few seconds the price for your help gets better, like an auctioneer: he calls a price, who wants it taps (a hand goes up),
//              he gives the places, and then he calls the next price. More hands than places? Then the dice decide, so what counts is when
//              you tap, not how fast. All places taken: the race is over. But the peak comes at an unknown moment, and ends the race too
//   result     from the second round on every missing brick heats the cable. Too hot: the lights go out, and this round is over
// What a round leaves behind: the bricks in the batteries, and the heat of the cable. A calm or a cold evening: nobody knows that before the
// evening is halfway.
//
// Time comes in as `now` (milliseconds), money goes out through actor.ledger. No rooms, no web.
import { RACE, CARDS, SLOT_NAMES } from './rules.js';
import { clamp, int, sum } from './market.js';

const TROUBLE = { rush: ['🔌', 'demand'], sun: ['☀️', 'sun'], wind: ['💨', 'wind'] };

export class RaceDay {
  constructor({ homes, producers, guards, rng, log = () => {}, onRound = () => {}, now, pace = 1, handheld = false }) {
    Object.assign(this, { homes, producers, guards, rng, log, onRound, handheld });
    this.ms = { forecast: RACE.forecastMs * pace, result: RACE.resultMs * pace, step: RACE.stepMs.map((x) => x * Math.min(1.5, pace)), tap: RACE.tapMs.map((x) => x * Math.min(1.5, pace)) };
    this.players = [...homes, ...producers];
    const n = this.players.length;
    this.stock = new Map(this.players.map((a) => [a.id, RACE.start]));
    this.st = new Map(this.players.map((a) => [a.id, { eur: 0, helps: [] }]));
    // all calls of the day: `size` bricks are the usual number, `width` is how far the forecast can be wrong
    this.calls = RACE.rounds.flatMap(({ slot, calls }, round) => calls.map(({ kind, share }, i) => {
      const size = Math.max(1, Math.round(share * n));
      return { round, slot, i, last: i === calls.length - 1, kind, size, width: Math.max(1, Math.round(size * RACE.width)) };
    }));
    this.cold = rng.int(0, 1); // a calm (0) or a cold (1) evening, secret until RACE.news
    this.limit = Math.round(RACE.heat * n) + 1; // so many missing bricks the cable can take
    this.heat = 0;
    this.factoryLeft = new Map(guards.map((g) => [g.id, Math.ceil(RACE.factoryCalls / guards.length)]));
    this.factorySize = Math.max(1, Math.round(n / RACE.factorySize));
    this.bill = 0; // all help together: everybody pays it as a grid fee
    this.acted = new Set(); // Guardians who decided something
    this.results = []; // finished calls
    this.done = false;
    this.startCall(0, now);
  }

  get call() {
    return this.calls[this.at];
  }

  get round() {
    return this.call.round;
  }

  /** Every part of the day brings something new. So before its first race the clock stands still: the host talks about it, and starts the race. */
  get noClock() {
    return this.handheld && !this.call.i;
  }

  /** The secret cards: only in the quiet moments before a race. When the cable is nearly too hot, a bet on a blackout would be too easy. */
  get roundNow() {
    return this.done || this.stage !== 'forecast' ? null : this.round;
  }

  /** A trick pays the best price of this part of the day, and nobody knows that price before its last race. */
  get trickPrice() {
    return null;
  }

  get deadline() {
    return this.stageEnd;
  }

  /** Does everybody know what kind of evening it is? */
  get news() {
    return this.round === 2 && (this.call.i >= RACE.news || (this.call.i === RACE.news - 1 && this.stage === 'result'));
  }

  /** Several Guardians work in shifts, one call each. */
  onDuty(at = this.at) {
    return this.guards[at % this.guards.length];
  }

  // ───────────── the steps of a call ─────────────
  /** The forecast of a call: { lo, mid, hi } bricks. In the evening it is wide, until everybody knows if it is calm or cold. */
  forecast(c = this.call) {
    const evening = c.round === 2 && c.kind === 'rush';
    const known = this.round === 2 && this.news;
    const [low, high] = !evening ? [1, 1] : known ? [RACE.evening[this.cold], RACE.evening[this.cold]] : RACE.evening;
    return { lo: Math.max(0, Math.round(c.size * low) - c.width), mid: Math.max(1, Math.round(c.size * (known || !evening ? low : 1))), hi: Math.round(c.size * high) + c.width };
  }

  startCall(at, now) {
    this.at = at;
    this.stage = 'forecast'; // first of all: the forecast below depends on it (after the result of the race before, everybody may know more)
    const { rng, call: c } = this;
    const usual = Math.round(c.size * (c.round === 2 && c.kind === 'rush' ? RACE.evening[this.cold] : 1));
    this.need = Math.max(0, usual + rng.int(-c.width, c.width)); // secret until the race is over
    const { mid } = this.forecast();
    this.more = this.need === mid ? rng() < 0.5 : this.need > mid; // what the Guardian sees on the weather station: it is always right
    this.places = mid;
    this.taken = []; // { id, name, role, step, price }; id null = the factory
    this.hands = []; // who tapped at this price
    this.lots = null; // more hands than places: { price, hands, places, lost: [ids] }. After that the race is over
    this.caller = null; // the Guardian who called the factory at this price: it comes after the hands
    this.step = 0;
    this.open = false; // time to tap for this price?
    this.peak = RACE.peak.findIndex((chance) => rng() < chance); // the last step before the peak (secret)
    // when does every robot jump in? The last call of the day is the last chance, so then nobody waits long
    const lastChance = at === this.calls.length - 1;
    this.bots = new Map(this.players.map((a) => [a.id, { step: rng.pick(lastChance ? [0, 1, 1, 2, 2, 3] : c.kind !== 'rush' ? [1, 2, 2, 3, 3] : this.stock.get(a.id) === RACE.max ? [0, 1, 2, 2, 3] : [1, 2, 2, 3, 3, 4]), wait: rng.int(300, 1800) }]));
    this.setStage('forecast', now);
    const f = this.forecast();
    const [icon, what] = TROUBLE[c.kind];
    this.log(icon, SLOT_NAMES[c.slot], `too much ${what} for our cable: ${f.lo} to ${f.hi} bricks of help are needed`, 'warn', { kind: 'weather', slot: c.slot, amount: c.size });
  }

  setStage(stage, now) {
    this.stage = stage;
    this.stageAt = now;
    if (stage === 'race') this.stageEnd = null; // nobody knows when it ends: the clock on the screens is the price
    else if (stage === 'forecast') this.stageEnd = this.noClock ? null : now + this.ms.forecast * (this.call.i ? 1 : 2);
    else this.stageEnd = this.handheld && this.waits ? null : now + this.ms.result;
    if (stage === 'race') this.callPrice(0, now);
  }

  callPrice(step, now) {
    this.step = step;
    this.stepAt = now;
    this.open = true;
  }

  /** After this result the host goes on: the end of a round, the weather news, or a dark region. The other calls follow each other quickly. */
  get waits() {
    const r = this.results[this.results.length - 1];
    return this.call.last || r.dark || (this.round === 2 && this.call.i === RACE.news - 1);
  }

  /** The host changed "go on by itself" during the level. */
  auto(on, now) {
    this.handheld = !on;
    if (!this.done && this.stage !== 'race') this.setStage(this.stage, now);
  }

  get stepMs() {
    return this.ms.step[this.round];
  }

  get tapMs() {
    return this.ms.tap[this.round];
  }

  /** What you get for your help at this moment. */
  get price() {
    return RACE.prices[this.call.kind][this.step];
  }

  get free() {
    return this.places - this.taken.length;
  }

  /** Is the time to tap over? Then the places are given first, also when somebody taps before the next tick of the clock. */
  settle(now) {
    if (this.stage === 'race' && this.open && now >= this.stepAt + this.tapMs) this.give(now);
  }

  /** Who put a hand up gets a place, and the dice choose when there are too many. The factory takes what is left. */
  give(now) {
    const hands = this.rng.shuffle(this.hands);
    this.open = false;
    this.hands = [];
    const { free: places, price } = this;
    if (hands.length > places) this.lots = { price, hands: hands.length, places, lost: hands.slice(places).map((a) => a.id) };
    for (const a of hands.slice(0, places)) this.join(a, now);
    if (this.caller && this.stage === 'race') this.factoryComes(this.caller, now);
    this.caller = null;
  }

  /** The race is over: all places are taken, or the peak is here. */
  finish(now) {
    const c = this.call;
    const got = this.taken.length;
    const missing = Math.max(0, this.need - got);
    const counts = c.round > 0; // the first round is there to learn it
    if (counts) this.heat += missing;
    const dark = this.heat > this.limit;
    const cost = sum(this.taken.map((x) => x.price));
    const paid = this.taken.filter((x) => x.id).map((x) => x.price); // what players got: the factory is no player
    this.bill += cost;
    this.results.push({
      at: this.at, round: c.round, slot: c.slot, kind: c.kind, places: this.places, need: this.need, got, missing, spare: Math.max(0, got - this.need), full: !this.free, cost, step: this.step, duty: this.onDuty().id,
      price: paid.length ? Math.max(...paid) : 0, off: Math.abs(this.places - this.need) / this.edge, factory: this.taken.filter((x) => !x.id).length, heat: this.heat, dark, taken: this.taken, lots: this.lots,
    });
    this.log(dark ? '🌑' : missing ? '🌡️' : '✅', SLOT_NAMES[c.slot], dark ? 'the cable is too hot and switches off!' : missing ? `${missing} ${missing === 1 ? 'brick' : 'bricks'} missing${counts ? ': the cable gets hotter' : ''}` : 'enough help: the cable is safe', dark ? 'bad' : missing ? 'warn' : 'good', { kind: dark ? 'burst' : missing ? 'info' : 'restore', slot: c.slot, amount: missing });
    const over = c.last || dark;
    this.setStage('result', now);
    if (over) this.onRound({ round: c.round, slot: c.slot, price: CARDS.bricks * Math.max(0, ...this.results.filter((r) => r.round === c.round).map((r) => r.price)), dark: dark ? 'cable' : null, missing });
    if (dark) this.heat = 0; // it had time to cool down
  }

  /** How far the edge of the forecast is away from the middle. */
  get edge() {
    const { mid, hi } = this.forecast();
    return Math.max(1, hi - mid);
  }

  goOn(now) {
    const r = this.results[this.results.length - 1];
    const next = r.dark ? this.calls.findIndex((c) => c.round > r.round) : this.at + 1;
    if (next > 0 && next < this.calls.length) return this.startCall(next, now);
    for (const a of this.players) a.ledger.battery += this.stock.get(a.id) * RACE.keep; // what is left is worth something too
    this.done = true;
  }

  /** The host pressed "next": finish the current step right now. */
  next(now) {
    if (this.stage === 'forecast') this.setStage('race', now);
    else if (this.stage === 'race') {
      this.give(now); // whose hand is up is still in
      if (this.stage === 'race') this.finish(now);
    } else this.goOn(now);
  }

  /** Extra lines for the bank. */
  bankLines() {
    const eur = Math.round(this.bill / (this.players.length + this.guards.length));
    return eur > 0 ? [{ k: 'fee', icon: '🧾', text: 'Grid fee: everybody pays the help together', eur: -eur }] : [];
  }

  // ───────────── time ─────────────
  tick(now) {
    if (this.done) return false;
    const stamp = () => [this.at, this.stage, this.step, this.open, this.taken.length, this.places].join();
    const before = stamp();
    if (this.stage === 'race') {
      this.settle(now);
      this.robots(now);
      if (this.stage === 'race' && now >= this.stepAt + this.stepMs) {
        if (this.step === this.peak) this.finish(now);
        else this.callPrice(this.step + 1, now);
      }
    } else {
      this.robotGuard(now);
      if (this.stageEnd !== null && now >= this.stageEnd) this.next(now);
    }
    return before !== stamp();
  }

  /** After a pause: everything happens `ms` later. */
  shift(ms) {
    this.stageAt += ms;
    if (this.stepAt) this.stepAt += ms;
    if (this.stageEnd !== null) this.stageEnd += ms;
  }

  extend(ms) {
    if (this.stageEnd !== null) this.stageEnd += ms;
  }

  // ───────────── what players can do ─────────────
  /** Every tap of a player ends up here. Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now) {
    if (m.kind === 'help') return this.help(a, now);
    if (a.role !== 'GUARDIAN') return 'You cannot do that';
    if (a !== this.onDuty() && !this.onDuty().away) return `${this.onDuty().name} is on duty now`;
    const err = m.kind === 'places' ? this.setPlaces(int(m.n)) : m.kind === 'factory' ? this.callFactory(a, now) : 'You cannot do that';
    if (!err) this.acted.add(a.id);
    return err;
  }

  /** Why can this player not help in this race? null = it is possible. */
  whyNot(a) {
    if (!this.stock.has(a.id)) return 'You cannot do that';
    if (this.taken.some((x) => x.id === a.id)) return 'You have a place already';
    if (this.hands.includes(a)) return 'Your hand is up already';
    if (this.call.kind === 'rush' && !this.stock.get(a.id)) return 'Your battery is empty';
    if (this.call.kind !== 'rush' && this.stock.get(a.id) >= RACE.max) return 'Your battery is full';
    return null;
  }

  /** Is this the moment to tap for this player? */
  canTap(a, now = this.stepAt) {
    return this.stage === 'race' && this.open && now < this.stepAt + this.tapMs && !this.whyNot(a);
  }

  help(a, now) {
    this.settle(now);
    if (this.stage !== 'race') return this.stage === 'forecast' ? 'Wait for the start' : 'Too late: this race is over';
    const no = this.whyNot(a);
    if (no) return no;
    if (!this.open) return RACE.peak[this.step] < 1 ? 'Too late for this price. Wait for the next one' : 'Too late: that was the last price';
    this.hands.push(a);
    return null;
  }

  /** A place, for the price of this moment. */
  join(a, now) {
    const { price } = this;
    this.stock.set(a.id, this.stock.get(a.id) + (this.call.kind === 'rush' ? -1 : 1));
    a.ledger.help += price;
    const st = this.st.get(a.id);
    st.eur += price;
    st.helps.push({ at: this.at, price });
    this.take({ id: a.id, name: a.name, role: a.role, human: a.human }, price, now);
  }

  take(who, price, now) {
    this.taken.push({ ...who, step: this.step, price });
    if (!this.free) this.finish(now);
  }

  setPlaces(n) {
    if (this.stage !== 'forecast') return 'Too late: the race is on';
    const { hi } = this.forecast();
    this.places = clamp(n, 1, hi);
    return null;
  }

  /** The big factory switches off a machine: expensive, and it works only a few times. */
  callFactory(a, now) {
    this.settle(now);
    if (this.stage !== 'race') return 'You can only do that during a race';
    if (!this.factoryLeft.get(a.id)) return 'The factory already helped as often as it can';
    if (this.caller) return 'The factory is coming already';
    if (this.open) this.caller = a; // first the hands that are up
    else this.factoryComes(a, now);
    return null;
  }

  factoryComes(a, now) {
    this.factoryLeft.set(a.id, this.factoryLeft.get(a.id) - 1);
    const n = Math.min(this.factorySize, this.free);
    this.log('🏭', a.name, `calls the big factory: ${n} ${n === 1 ? 'brick' : 'bricks'} for €${RACE.factory} each`, 'warn', { kind: 'reserve', slot: this.call.slot, amount: n });
    for (let i = 0; i < n; i++) this.take({ id: null, name: 'Factory', role: null }, RACE.factory, now);
  }

  // ───────────── robots ─────────────
  robots(now) {
    for (const a of this.players) {
      if (this.stage !== 'race') return;
      const plan = this.bots.get(a.id);
      if (!a.human && (this.step > plan.step || (this.step === plan.step && now >= this.stepAt + plan.wait)) && this.canTap(a, now)) this.help(a, now);
    }
    // a robot Guardian calls the factory when the price is high, places are empty, and the cable would get too hot
    const g = this.onDuty();
    if (this.stage === 'race' && !this.open && (!g.human || g.away) && this.step >= 3 && this.round > 0 && this.heat + this.free > this.limit && this.factoryLeft.get(g.id)) this.callFactory(g, now);
  }

  /** The round (here: the race) in which a robot plays now for this seat when the phone is off: only the Guardian on duty. */
  standIn(a) {
    return !this.done && ['forecast', 'race'].includes(this.stage) && a === this.onDuty() ? this.at : null;
  }

  /** A robot Guardian trusts the weather station. */
  robotGuard(now) {
    const g = this.onDuty();
    if (this.stage !== 'forecast' || (g.human && !g.away) || this.looked === this.at || now < this.stageAt + 3000) return;
    this.looked = this.at;
    this.setPlaces(this.forecast().mid + (this.more ? 1 : -1) * Math.max(1, Math.round(this.call.width / 2)));
  }

  // ───────────── what the screens show ─────────────
  /** Nobody has to do anything in a race: waiting is a choice too. */
  waiting() {
    return null;
  }

  /** For the screen of the game master only: how many bricks does everybody have left (the class only knows how many there are together), and who had no luck? */
  forHost() {
    return { stock: this.players.map((a) => ({ id: a.id, n: this.stock.get(a.id) })), lost: this.stage === 'result' && this.lots ? this.lots.lost : [] };
  }

  view() {
    const c = this.call;
    const g = this.onDuty();
    const race = this.stage === 'race';
    const last = this.results[this.results.length - 1];
    return {
      kind: 'race', round: c.round, at: this.at, stage: this.stage, stageAt: this.stageAt, stageEnd: this.stageEnd, noClock: this.noClock, slot: c.slot, call: { kind: c.kind, i: c.i, last: c.last }, forecast: this.forecast(), places: this.places, waits: this.stage === 'result' && this.waits,
      taken: this.taken.map(({ id, name, role, human, price }) => ({ id, name, role, human, price })), prices: RACE.prices[c.kind], step: race ? this.step : null, stepAt: race ? this.stepAt : null, stepMs: this.stepMs, tapMs: this.tapMs, open: race && this.open, risk: RACE.peak,
      plan: this.calls.map((x) => ({ round: x.round, slot: x.slot, kind: x.kind, size: this.forecast(x).mid })), news: this.news ? (this.cold ? 'cold' : 'calm') : null,
      heat: this.heat, limit: this.limit, counts: c.round > 0, town: sum([...this.stock.values()]), empty: this.players.filter((a) => !this.stock.get(a.id)).length, full: this.players.filter((a) => this.stock.get(a.id) >= RACE.max).length, people: this.players.length, max: RACE.max, keep: RACE.keep,
      duty: { id: g.id, name: g.name, human: g.human }, factory: { price: RACE.factory, size: this.factorySize, left: this.factoryLeft.get(g.id) }, bill: this.bill, limitHit: this.results.filter((r) => r.dark).length,
      result: this.stage === 'result' ? { ...last, taken: undefined, lots: last.lots && { ...last.lots, lost: undefined } } : null, results: this.results.map(({ at, round, slot, kind, places, need, got, missing, spare, full, cost, price, heat, dark, factory }) => ({ at, round, slot, kind, places, need, got, missing, spare, full, cost, price, heat, dark, factory })),
    };
  }

  viewFor(a) {
    if (!this.stock.has(a.id)) {
      const duty = a === this.onDuty();
      return { onDuty: duty, more: duty && this.stage === 'forecast' ? this.more : null, factoryLeft: this.factoryLeft.get(a.id), coming: this.caller === a, shifts: this.calls.map((_, i) => i).filter((i) => this.onDuty(i) === a) };
    }
    const st = this.st.get(a.id);
    // hand = your hand is up, and nobody knows yet if you get a place. lost = the dice chose others, in the race that is over now
    return { stock: this.stock.get(a.id), eur: st.eur, helps: st.helps, in: this.taken.some((x) => x.id === a.id), hand: this.hands.includes(a), lost: this.stage === 'result' && !!this.lots && this.lots.lost.includes(a.id), no: this.whyNot(a) };
  }
}
