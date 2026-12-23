// GridLock Live - the game: players, roles, levels, phases and points. No network and no files in here, so it can be unit-tested,
// and the Demo on the host screen can run this same engine in the browser.
//
// The rules of the levels live in their own files:
//   market   The Sunny Bargain    market.js (the daily auction) + hems.js, played by this file
//   auction  The Blind Auction    auction.js
//   balance  The Broken Promise   balance.js
//   trade    The Fix-It Shop      trade.js
//   race     Rush Hour            race.js
//   the secret cards on top of all levels (fair, dirty, generator, and the hunt): cards.js
//   points and the itemised results: results.js                every number: rules.js   (explained in docs/ALGORITHMS.md)
//
// One brick = one unit of energy in one part of the day. A day has four parts. All money is whole euros.

import { SLOT_NAMES, SLOT_ICONS, TECHS, COST, GAS_FUEL, STANDBY, SOC_CAP, FUSE_MAX, NAIVE, SMART, WEATHER, HEMS, FLAG_FEE, QUIET_MS, OFF_MS, NORMAL_PRICE, GRADES, BANK, CARDS, MIN_PLAYERS, scaleOf, minHomes, minProducers } from './rules.js';
import { clamp, int, sum, zeros, SLOTS4, normBat, householdPlan, fitBattery, fleetFor, clearSlot, priceFor } from './market.js';
import { STRATEGIES, bestDay, requiredGain, describeMove } from './hems.js';
import { randomHex, randomSeed, makeRng } from './random.js';
import { AuctionDay } from './auction.js';
import { PromiseDay } from './balance.js';
import { TradingDay } from './trade.js';
import { RaceDay } from './race.js';
import { CARD_IDS, SecretCards, paidBy, worthOf } from './cards.js';
import { results, netOf, habitOf, repairCost, starsOf } from './results.js';

export * from './rules.js';
export { householdPlan, fleetFor, clearSlot, priceFor, bestDay, requiredGain };

/**
 * The levels, in the order in which they are played: name, phases, and `dice` = its own number for the dice, so another order of the levels never
 * changes a day. With the secret cards on, every level has a hunt before the results.
 */
export const LEVELS = {
  market: { name: 'The Sunny Bargain', dice: 1, phases: ['BRIEF', 'PLAN', 'CLEARING', 'PLAN', 'CLEARING', 'RESULTS'] }, // two days
  auction: { name: 'The Blind Auction', dice: 5, phases: ['BRIEF', 'BID', 'RESULTS'] },
  balance: { name: 'The Broken Promise', dice: 2, phases: ['BRIEF', 'LIVE', 'RESULTS'] },
  trade: { name: 'The Fix-It Shop', dice: 3, phases: ['BRIEF', 'TRADE', 'RESULTS'] },
  race: { name: 'Rush Hour', dice: 4, phases: ['BRIEF', 'RACE', 'RESULTS'] },
};
export const ORDER = Object.keys(LEVELS);
const isLevel = (id) => typeof id === 'string' && Object.hasOwn(LEVELS, id);
/** "Level 2", as everybody calls it. */
export const levelNo = (id) => `Level ${ORDER.indexOf(id) + 1}`;
const DAY = { BID: AuctionDay, LIVE: PromiseDay, TRADE: TradingDay, RACE: RaceDay }; // these phases are played by a level module

// What kind of thing a ticker entry reports (the host screen uses it for sounds and flying badges).
export const TICKER_KINDS = ['clear', 'weather', 'assist-up', 'assist-down', 'reserve', 'list', 'trade', 'blackout', 'restore', 'burst', 'overload', 'fuse', 'hems', 'flag', 'trick', 'tip', 'caught', 'host', 'info'];

const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
const ROLE_WEIGHT = { HOUSEHOLD: 6, PRODUCER: 3, GUARDIAN: 1 }; // a class of 30 becomes 18 homes, 9 producers and 3 Guardians
const ROLE_LABEL = { HOUSEHOLD: 'Household', PRODUCER: 'Producer', GUARDIAN: 'Grid Guardian' };

export const PLAN_SEC = [90, 60]; // planning time of the two days in The Sunny Bargain, at normal pace
export const PAGES = 4; // after every level: four pages about real life on the big screen (GL.host.reveal.PAGES)
const BILL_MS = 25000; // The Sunny Bargain: how long the bill stays on the screens in a game that moves by itself
export const DEFAULTS = {
  pace: 1, // 1.5 = more time for everything, 0.7 = less
  auto: false, // everything moves on by itself when the time is up. Otherwise the first round of a level and every bill or result wait for the host
  cards: true, // the secret cards: play fair, play dirty or bet on a blackout
  allHomes: false, // The Sunny Bargain: everybody runs a home, robots run the power plants
  levels: ORDER, // the levels of today, for a short lesson. The host chooses in the lobby
  robots: false, // start with fewer than MIN_PLAYERS people: robots take their chairs
  maxPlayers: 30, cpuHousehold: 0, cpuProducer: 0, cpuGuardian: 0, // extra robots, on top of the ones that every small group gets
};

/** A name as the screens can show it. */
const cleaned = (name) => String(name || 'Player').replace(/[<>&"'`]/g, '').trim().slice(0, 16).trim() || 'Player';

export class Game {
  constructor(code, hostToken, seed = randomSeed()) {
    this.code = code;
    this.hostToken = hostToken;
    this.created = Date.now();
    this.touched = Date.now();
    this.seed = seed;
    this.players = new Map();
    this.phase = 'LOBBY';
    this.step = 0; // position in the phases of the level
    this.level = null; // 'market', 'balance', ... or null in the lobby
    this.deadline = null;
    this.paused = false;
    this.pausedLeft = null;
    this.settings = { ...DEFAULTS };
    this.replayLevel = null;
    this.hunts = 0; // hunts in this game so far: the first one has no clock
    this.page = null; // after a level: which of the four pages is on the big screen? null = the list of results
    this.who = null; // and whose results are open? (an id)
    this.startedAt = null; // when this lesson began
    this.plays = {}; // level -> how often its day was played, so a replay brings a different day
    this.repair = {}; // balance and trade -> { bricks, eur }: what the class paid to repair its broken promises
    this.cardPay = {}; // level -> what every secret card brought on average, for the podium
    this.ticker = [];
    this.tickerSeq = 0; // ticker ids only go up, also after a reset, so the host never sees one twice
    this.L = null;
    this.version = 0;
    this.phaseStarted = Date.now();
  }

  // ───────────────────────── players ─────────────────────────
  autoRole() {
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    for (const p of this.players.values()) counts[p.role]++;
    let best = ROLES[0];
    let bestRatio = Infinity;
    for (const r of ROLES) {
      const ratio = counts[r] / ROLE_WEIGHT[r];
      if (ratio < bestRatio - 1e-9) {
        best = r;
        bestRatio = ratio;
      }
    }
    return best;
  }

  addPlayer(name, role) {
    const cleanName = cleaned(name);
    const p = {
      id: randomHex(6),
      token: randomHex(16),
      name: this.uniqueName(cleanName),
      role: ROLES.includes(role) ? role : this.autoRole(),
      connected: true,
      pending: this.phase !== 'LOBBY',
      kicked: false,
      scores: {}, // level -> result; playing a level again replaces its result
    };
    for (const l of ORDER) if ([...this.players.values()].some((x) => x.scores[l])) p.scores[l] = this.missedLevel(p);
    this.players.set(p.id, p);
    this.touch();
    if (p.pending) this.log('👋', p.name, `joined and will play from the next level as ${this.roleLabel(p.role)}`);
    return p;
  }

  /**
   * The phones have another address now (start-public.mjs opened a new tunnel). For the browser of a phone that is another website, so it does not know its seat
   * any more. Who comes in with the same name gets the own seat back (lostSeat). Is it most of the class? Then the game waits, and the big screen shows the code.
   */
  newAddress(now = Date.now()) {
    for (const p of this.players.values()) p.lost = !p.connected;
    if (this.noSeat && this.noSeat * 2 >= this.players.size) {
      if (this.deadline) this.pause(true, now);
      this.showCode(true);
    }
    this.touch();
  }

  /** How many people did not find their seat again after a new address? */
  get noSeat() {
    return [...this.players.values()].filter((p) => p.lost).length;
  }

  lostSeat(name) {
    const same = (x) => cleaned(x).toLowerCase() === cleaned(name).toLowerCase();
    const seats = [...this.players.values()].filter((p) => p.lost);
    return seats.find((p) => same(p.name)) || seats.find((p) => same(p.asked)); // the second Anna is "Anna 2" on her phone, and she can type both
  }

  /** The code for the phones, as big as the screen: also for who comes in late. It closes by itself: at the next step, after a pause, or when nobody looks for a seat any more. */
  showCode(on) {
    this.qr = on ? this.stepKey : '';
    this.touch();
  }

  /** The result of a level that the others played, and this player came later. A little money, or who comes in late could never win any more. */
  missedLevel(p) {
    const eur = BANK.missed * BANK.perPoint;
    const line = { k: 'missed', icon: '🪑', text: `You were not here yet: ${BANK.missed} points × €${BANK.perPoint}`, eur };
    return { points: BANK.missed, stars: starsOf(BANK.missed), missed: true, role: p.role, bank: { lines: [line], eur, secret: 0 }, card: { id: null, eur: 0, tricks: 0, caught: false, hush: [] } };
  }

  pointsOf(p) {
    return sum(Object.values(p.scores).map((s) => s.points));
  }

  /** Money in the bank after all finished levels, also what the secret cards brought. Only the player knows this, until the podium. */
  bankOf(p) {
    return BANK.start + sum(Object.values(p.scores).map((s) => s.bank.eur));
  }

  /** The money that everybody can see during the game. Few points next to a lot of money would tell who played dirty, so the money of the cards stays out. */
  openBankOf(p) {
    return BANK.start + sum(Object.values(p.scores).map((s) => s.bank.eur - s.bank.secret));
  }

  starsOf(p) {
    return sum(Object.values(p.scores).map((s) => s.stars));
  }

  uniqueName(n) {
    const names = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (!names.has(n.toLowerCase())) return n;
    for (let i = 2; i < 99; i++) {
      const c = `${n.slice(0, 13).trim()} ${i}`;
      if (!names.has(c.toLowerCase())) return c;
    }
    return n;
  }

  roleLabel(r) {
    return ROLE_LABEL[r] || r;
  }

  setRole(playerId, role) {
    const p = this.players.get(playerId);
    if (!p || !ROLES.includes(role)) return false;
    p.role = role;
    this.touch();
    return true;
  }

  /** The host taps on the role of a player: the next one of the three. */
  nextRole(playerId) {
    const p = this.players.get(playerId);
    return !!p && this.setRole(playerId, ROLES[(ROLES.indexOf(p.role) + 1) % ROLES.length]);
  }

  kick(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.kicked = true;
    this.players.delete(playerId);
    const a = this.actorOf(playerId);
    if (a) {
      a.human = false; // a robot takes over the seat with its current plan
      a.locked = true;
      a.fuseTrip = null;
      if (a.hems) a.hems.on = true;
      if (a.role === 'GUARDIAN') this.L.cards.card.set(a.id, 'fair');
    }
    this.touch();
  }

  touch() {
    this.touched = Date.now();
    this.version++;
  }

  /** The step that is on the screens. The host sends it back with the big button, so a press never counts for the next step. */
  get stepKey() {
    const d = this.L && this.L.day;
    return [this.level, this.phase, this.step, d ? [d.at ?? d.slot ?? d.round ?? d.open, d.stage] : '', this.L ? this.L.cards.stage : '', this.page].join();
  }

  /** meta = { kind, slot?, amount? }; kind is one of TICKER_KINDS (default 'info'). */
  log(icon, actor, text, sev = 'info', meta = {}) {
    const e = { id: ++this.tickerSeq, icon, actor, text, sev, kind: (meta && meta.kind) || 'info' };
    if (Number.isFinite(meta.slot)) e.slot = meta.slot;
    if (Number.isFinite(meta.amount)) e.amount = meta.amount;
    this.ticker.unshift(e);
    if (this.ticker.length > 40) this.ticker.length = 40;
  }

  // ───────────────────────── level setup ─────────────────────────
  setupLevel(level) {
    this.level = level;
    this.dropScores(level); // played before? This time counts
    const { name, dice } = LEVELS[level];
    this.rng = makeRng(this.seed + dice * 7919 + (this.plays[level] || 0) * 104729);
    const humans = [...this.players.values()].filter((p) => !p.kicked);
    humans.forEach((p) => (p.pending = false));
    const allHomes = level === 'market' && !!this.settings.allHomes;
    const of = (role) => (allHomes ? (role === 'HOUSEHOLD' ? humans : []) : humans.filter((p) => p.role === role));
    const seats = this.seatsFor({ HOUSEHOLD: of('HOUSEHOLD').length, PRODUCER: of('PRODUCER').length, GUARDIAN: of('GUARDIAN').length });
    const table = (role) => [...of(role), ...Array(seats[role].robots).fill(null)].map((p, i) => this.seat(role, i, p));
    const [hh, prod, guards] = [table('HOUSEHOLD'), table('PRODUCER'), table('GUARDIAN')]; // several Guardians work in shifts

    this.L = {
      hh, prod, guards, actors: new Map([...hh, ...prod, ...guards].map((a) => [a.id, a])),
      scale: scaleOf(hh.length, prod.length), day: null, results: null, days: [], market: null, flag: null,
    };
    this.L.cards = new SecretCards({
      players: [...hh, ...prod], guards, on: !!this.settings.cards, log: (...args) => this.log(...args),
      rng: makeRng(this.seed + dice * 1009 + (this.plays[level] || 0) * 7907 + 13), // its own dice: the cards never change the day itself
      paid: [...this.players.values()].flatMap((p) => Object.values(p.scores).flatMap((s) => s.card.hush.map((x) => paidBy(p.id, x.id)))),
    });
    if (level === 'market') this.newDay(0);
    this.phase = 'BRIEF';
    this.step = 0;
    this.phaseStarted = Date.now();
    this.deadline = null;
    this.paused = false;
    this.page = this.who = null;
    this.log('🎬', 'Host', `${levelNo(level)}: ${name}`);
  }

  /**
   * The table for this group: { role: { people, robots } }. Robots keep the groups in proportion: nobody has to carry a whole role alone, and a
   * town always has enough homes for real prices. On top of that come the extra robots of the host.
   */
  seatsFor(people) {
    const extra = (key) => Math.max(0, int(this.settings[key], 0));
    const producers = Math.max(people.PRODUCER + extra('cpuProducer'), minProducers(people.HOUSEHOLD + extra('cpuHousehold')));
    const homes = Math.max(people.HOUSEHOLD + extra('cpuHousehold'), minHomes(producers));
    const guards = Math.max(1, people.GUARDIAN + extra('cpuGuardian'));
    return Object.fromEntries([['HOUSEHOLD', homes], ['PRODUCER', producers], ['GUARDIAN', guards]].map(([role, n]) => [role, { people: people[role], robots: n - people[role] }]));
  }

  /** One chair at the table: a player, or a robot when `p` is missing. */
  seat(role, idx, p = null) {
    const robot = { HOUSEHOLD: `🤖 Home ${idx + 1}`, PRODUCER: `🤖 Producer ${idx + 1}`, GUARDIAN: idx ? `🤖 Grid Bot ${idx + 1}` : '🤖 Grid Bot' }[role];
    const a = {
      id: p ? p.id : `bot-${role.toLowerCase()}-${idx}`, human: !!p, role, idx, locked: !p, away: false, name: p ? p.name : robot,
      rounds: new Map(), // the rounds in which a robot plays for this seat when the phone is off: was the phone on? See whoIsThere
      ledger: { da: 0, fuel: 0, standby: 0, auction: 0, promise: 0, help: 0, work: 0, trade: 0, battery: 0, reserve: 0, fee: 0, blackout: 0 },
    };
    if (role === 'HOUSEHOLD') {
      a.sched = { ...structuredClone(p ? NAIVE : SMART), bat: zeros() };
      a.hems = { on: !p, strategy: 'bill', moves: 0, last: null };
    }
    if (role === 'PRODUCER') a.gas = zeros();
    return a;
  }

  // ───────────────────────── The Sunny Bargain: the market ─────────────────────────
  /** A new day with its own weather: new sun and wind, and a full battery. All the rest starts as yesterday stopped: the plan of a home, the gas of a producer and the flag of the Guardian. */
  newDay(n) {
    const L = this.L;
    Object.assign(L, { dayNo: n, weather: n, market: null, flag: n ? L.flag : null, quiet: false, hurry: null, watch: { right: 0, total: 0 } });
    L.fleet = fleetFor(L.hh.length, n);
    const owners = { solar: L.prod.filter((_, i) => i % 2 === 0), wind: L.prod.filter((_, i) => i % 2 === 1), gas: L.prod };
    if (!owners.wind.length) owners.wind = [L.prod[0]];
    for (const p of L.prod) p.fleet = { solar: zeros(), wind: zeros(), gas: zeros() };
    for (const tech of TECHS) {
      const os = owners[tech];
      for (const s of SLOTS4) os.forEach((o, i) => (o.fleet[tech][s] = Math.floor(L.fleet[tech][s] / os.length) + (i < L.fleet[tech][s] % os.length ? 1 : 0)));
    }
    for (const h of L.hh) {
      h.fuseTrip = null;
      Object.assign(h.hems, { on: !h.human, moves: 0, last: null });
    }
    L.habit = habitOf(L.hh.length, (s, d) => priceFor(L.fleet, s, d));
    L.before = SLOTS4.map((s) => this.demandOf(s));
  }

  /**
   * Bricks a home takes from the street in one part of the day (home + car + laundry +/- battery). A tripped fuse changes nothing here: the
   * plan of before still counts. Otherwise the neighbours would see room in a bucket that is gone again when the market closes.
   */
  loadOf(h, s) {
    return householdPlan(h.sched).grid[s];
  }

  demandOf(s) {
    return sum(this.L.hh.map((h) => this.loadOf(h, s)));
  }

  renewFleet(s) {
    return this.L.fleet.solar[s] + this.L.fleet.wind[s];
  }

  /** The market as it would clear with the plans of this moment: live while planning, and once for real. */
  computeMarket() {
    const L = this.L;
    const out = { demand: [], price: [], stacks: [], gasNeed: [], acc: Object.fromEntries(L.prod.map((p) => [p.id, { solar: zeros(), wind: zeros(), gas: zeros() }])) };
    for (const s of SLOTS4) {
      const demand = this.demandOf(s);
      const offers = this.turns(s).flatMap((p) => [
        { pid: p.id, tech: 'solar', units: p.fleet.solar[s] },
        { pid: p.id, tech: 'wind', units: p.fleet.wind[s] },
        { pid: p.id, tech: 'gas', units: p.gas[s] },
      ]);
      const r = clearSlot(demand, offers);
      out.demand.push(demand);
      out.price.push(r.price);
      out.stacks.push(r.stack);
      out.gasNeed.push(Math.max(0, demand - this.renewFleet(s) - sum(L.prod.map((p) => p.gas[s]))));
      for (const [pid, techs] of Object.entries(r.acc)) for (const [t, n] of Object.entries(techs)) out.acc[pid][t][s] = n;
    }
    return out;
  }

  // ───────────────────────── phases ─────────────────────────
  phasesForLevel() {
    const list = this.level ? LEVELS[this.level].phases : [];
    return this.L && this.L.cards.on ? [...list.slice(0, -1), 'HUNT', 'RESULTS'] : list;
  }

  humanActors() {
    return this.L ? [...this.L.actors.values()].filter((a) => a.human) : [];
  }

  /** How many players are missing before the game can start. The host can also say: robots take the empty chairs. */
  get missing() {
    return this.settings.robots ? 0 : Math.max(0, MIN_PLAYERS - this.players.size);
  }

  start() {
    if (this.phase !== 'LOBBY' || this.missing) return false;
    if (!this.replayLevel) this.ticker = [];
    this.startedAt = this.startedAt || Date.now();
    const target = this.replayLevel || this.levels[0];
    this.replayLevel = null;
    this.setupLevel(target);
    this.touch();
    return true;
  }

  /** Back to the lobby so players can pick another role before `level` is played again. Results of the other levels stay. */
  replayWithRoles(level) {
    const again = isLevel(level) ? level : this.level || this.levels[0];
    this.dropScores(again);
    this.replayLevel = again;
    this.toLobby();
    this.log('🎭', 'Host', `Back in the lobby to replay ${levelNo(again)}: pick your role!`);
    this.touch();
    return true;
  }

  toLobby() {
    this.phase = 'LOBBY';
    this.level = null;
    this.L = null;
    this.deadline = null;
    this.paused = false;
    this.page = this.who = null;
    for (const p of this.players.values()) p.pending = false;
  }

  restartLevel() {
    if (!this.level) return;
    this.setupLevel(this.level);
    this.touch();
  }

  /** Forget the results of a level that will be played again. */
  dropScores(level) {
    for (const p of this.players.values()) delete p.scores[level];
    delete this.repair[level];
    delete this.cardPay[level];
  }

  /** Back to the lobby with the same players and no scores. */
  reset() {
    this.toLobby();
    this.replayLevel = null;
    this.ticker = [];
    this.repair = {};
    this.cardPay = {};
    this.hunts = 0;
    this.startedAt = null;
    for (const p of this.players.values()) p.scores = {};
    this.touch();
  }

  jumpToLevel(level) {
    if (!isLevel(level)) return;
    this.setupLevel(level);
    this.touch();
  }

  /** The host pressed the big button. After a level it first turns the pages about real life, one by one. After the last one the game goes on. */
  press(now = Date.now()) {
    if (this.phase !== 'RESULTS' || this.page === PAGES - 1) return this.advance(now);
    this.turn(this.pageNo + 1);
    return true;
  }

  /** The page about real life that is open: 0 to 3, and -1 = the list of results. */
  get pageNo() {
    return this.page === null ? -1 : this.page;
  }

  turn(no) {
    if (this.phase !== 'RESULTS' || !Number.isInteger(no) || no >= PAGES) return;
    this.page = no < 0 ? null : no;
    this.who = null;
    this.touch();
  }

  /** Open the results of one player for everybody, or close them (null). */
  openResults(id) {
    if (this.phase !== 'RESULTS') return;
    this.who = Object.hasOwn(this.L.results, String(id)) ? String(id) : null;
    if (this.who) this.page = null;
    this.touch();
  }

  /** Finish what is going on and continue. */
  advance(now = Date.now()) {
    if (this.phase === 'LOBBY') return this.start();
    if (this.phase === 'FINAL') return false;
    if (this.paused) this.pause(false, now);
    if (DAY[this.phase]) {
      this.L.day.next(now);
      this.afterDay(now);
    } else if (this.phase === 'HUNT' && this.L.cards.stage === 'point') {
      this.L.cards.endHunt();
      this.afterHunt(now);
    } else if (this.step + 1 < this.phasesForLevel().length) this.nextPhase(now);
    else if (this.todo) this.setupLevel(this.todo);
    else this.podium();
    this.touch();
    return true;
  }

  podium() {
    Object.assign(this, { phase: 'FINAL', page: null, who: null, deadline: null, paused: false });
    this.log('🏁', 'Host', 'The game is over: here is the podium!', 'good');
  }

  /** The bell rings: the podium, now. Every level with a result counts, a level that is still going on does not. No result yet: then there is no podium. */
  finish() {
    if (!this.L || this.phase === 'FINAL' || ![...this.players.values()].some((p) => Object.keys(p.scores).length)) return false;
    this.podium();
    this.touch();
    return true;
  }

  /** The levels of today, in the order of play. */
  get levels() {
    const { levels } = this.settings;
    const list = ORDER.filter((l) => Array.isArray(levels) && levels.includes(l));
    return list.length ? list : ORDER;
  }

  /** The next level without a result; none: the podium. So after a replay the results of the later levels stay. */
  get todo() {
    return this.levels.filter((l) => ORDER.indexOf(l) > ORDER.indexOf(this.level)).find((l) => ![...this.players.values()].some((p) => p.scores[l]));
  }

  nextPhase(now) {
    const L = this.L;
    this.step++;
    this.phase = this.phasesForLevel()[this.step];
    this.phaseStarted = now;
    this.paused = false;
    this.deadline = null;
    for (const a of L.actors.values()) a.locked = !a.human;
    if (this.phase === 'PLAN') {
      if (L.market) this.newDay(L.dayNo + 1);
      else this.plays.market = (this.plays.market || 0) + 1;
      L.hemsAt = now + 3500; // robots wait a moment, so the first move belongs to the players
      L.flagAt = now + 9000;
      L.watchAt = now + GRADES.market.guardian.graceMs * Math.min(1, this.pace());
      L.hemsTurn = 0;
      this.recomputeBotGas();
      this.deadline = now + PLAN_SEC[L.dayNo] * 1000 * this.pace();
    } else if (this.phase === 'CLEARING') {
      for (const h of L.hh) h.fuseTrip = null;
      this.finalizeMarket(); // the bill stays on the screens until the host goes on; see tick() for a game that moves by itself
    } else if (DAY[this.phase]) this.startLevelDay(now);
    else if (this.phase === 'HUNT') {
      if (!L.cards.trickCount) this.nextPhase(now); // nobody played dirty: there is nobody to hunt
      else {
        L.cards.startHunt();
        // the first hunt waits for the host, who has to explain it; after that there is a clock
        const dark = L.day && L.cards.rounds[L.cards.rounds.length - 1].dark;
        if (this.hunts++ || this.settings.auto) this.deadline = now + CARDS.huntMs * this.pace() + (dark ? CARDS.darkMs : 0);
      }
    } else if (this.phase === 'RESULTS') this.bankResults();
  }

  pace() {
    return clamp(Number(this.settings.pace) || 1, 0.02, 3);
  }

  startLevelDay(now) {
    const L = this.L;
    const variant = this.plays[this.level] || 0;
    this.plays[this.level] = variant + 1;
    L.day = new DAY[this.phase]({
      homes: L.hh, producers: L.prod, guards: L.guards, scale: L.scale, variant, rng: this.rng, now, pace: this.pace(), handheld: !this.settings.auto,
      log: (...args) => this.log(...args), onRound: (r) => L.cards.endRound(r),
    });
    if (L.day.promise) for (const p of L.prod) p.ledger.da = L.day.promise * 4 * NORMAL_PRICE; // sold in yesterday's auction
    this.deadline = L.day.deadline;
  }

  afterDay(now) {
    if (this.L.day.done) this.nextPhase(now);
    else this.deadline = this.L.day.deadline;
  }

  /** One message from the phone of seat `a`. Returns null when it worked, or a short friendly reason why not. */
  play(a, m, now = Date.now()) {
    a.touched = this.stepKey; // this player is not lost, see deskView
    if (this.paused && m.t !== 'card') return 'The game is paused';
    switch (m.t) {
      // The Sunny Bargain
      case 'sched': return this.setSched(a, { ev: [m.ev0, m.ev1], laundry: m.laundry, bat: m.bat });
      case 'fuse:reset': return this.resetFuse(a);
      case 'hems': return this.setHems(a, m.on !== false, m.strategy);
      case 'gas': return this.setGas(a, m.slot, m.n);
      case 'autofit': return this.autoFit(a);
      case 'flag': return this.setFlag(a, m.slot, m.on);
      case 'lock': return this.setLock(a, m.v !== false);
      // the secret cards, in every level
      case 'card': return this.chooseCard(a, m.card);
      case 'use': return this.useCard(a, m.on !== false);
      case 'point': return this.pointAt(a, m.id, now);
      case 'inspect': return this.inspect(a, m.id, now);
      // all other levels: { t: 'act', kind, ... }, see the module of the level
      case 'act': return this.act(a, m, now);
      default: return null;
    }
  }

  /** Everything a player does in a level with its own module. Returns null when it worked, or a short friendly reason why not. */
  act(a, m, now = Date.now()) {
    if (!DAY[this.phase] || !this.L.day) return 'Not now';
    if (this.paused) return 'The game is paused';
    const err = this.L.day.act(a, m && typeof m === 'object' ? m : {}, now);
    if (!err) this.afterDay(now);
    return err;
  }

  // ───────────────────────── the secret cards ─────────────────────────
  /** The Sunny Bargain starts with a day without cards. In the other levels you choose during the briefing and the first round, which is clean. */
  cardsOpen() {
    const c = this.L && this.L.cards;
    if (!c || !c.on) return false;
    if (this.level === 'market') return (this.phase === 'CLEARING' && this.L.dayNo === 0) || (this.phase === 'PLAN' && this.L.dayNo === 1);
    return this.phase === 'BRIEF' || (!!DAY[this.phase] && !c.rounds.length);
  }

  /** The round in which a card can be used now, or null. */
  trickRound() {
    if (!this.L || !this.L.cards.on || this.L.cards.over) return null;
    const { day, dayNo } = this.L;
    const r = this.phase === 'PLAN' ? dayNo : DAY[this.phase] && day ? day.roundNow : null;
    return r !== null && r >= CARDS.fromRound ? r : null;
  }

  /** What a trick would bring at the prices of this moment; null = nobody knows the price yet. */
  trickWorth() {
    if (this.trickRound() === null) return null;
    const price = this.level === 'market' ? CARDS.bricks * Math.max(...(this.L.market || this.computeMarket()).price) : this.L.day.trickPrice;
    return price === null ? null : worthOf(price);
  }

  chooseCard(a, card) {
    return this.cardsOpen() ? this.L.cards.choose(a, card) : 'Too late to change your card in this level';
  }

  useCard(a, on) {
    if (this.paused) return 'The game is paused';
    const c = this.L && this.L.cards;
    return !c || (!c.over && this.trickRound() === null) ? 'Not now' : c.use(a, !!on);
  }

  pointAt(a, id, now = Date.now()) {
    if (this.phase !== 'HUNT' || this.L.cards.stage !== 'point') return 'The hunt is over';
    const err = this.L.cards.point(a, String(id));
    this.afterHunt(now);
    return err;
  }

  /** When may the Guardians inspect? First they see who the others point at. */
  get inspectAt() {
    return this.phase !== 'HUNT' || this.L.cards.allPointed ? 0 : this.phaseStarted + CARDS.listenMs * this.pace();
  }

  inspect(g, id, now = Date.now()) {
    if (this.phase !== 'HUNT' || this.L.cards.stage !== 'point') return 'The hunt is over';
    if (now < this.inspectAt) return 'Wait a moment: first see who the others point at';
    const err = this.L.cards.inspect(g, String(id));
    if (!err) this.timeForClass(now);
    this.afterHunt(now);
    return err;
  }

  /** The Guardians are ready. Now the class has a moment to point (again), because it can force one inspection itself. */
  timeForClass(now) {
    if (this.deadline && !this.L.cards.left) this.deadline = Math.max(this.deadline, now + CARDS.classMs * this.pace());
  }

  /**
   * After every finger and every inspection: can anything happen yet? If not, it is time to look at who was caught. Without a clock the class is
   * talking, and a phone that is off may only be asleep. So then the hunt waits for every finger, or for the game master.
   */
  afterHunt(now) {
    const c = this.L.cards;
    if (c.stage === 'point' && c.settled && (this.deadline || c.everyFinger)) c.endHunt();
    if (c.stage === 'verdict') this.deadline = this.settings.auto ? now + CARDS.verdictMs * this.pace() : null;
  }

  huntTick(now) {
    const c = this.L.cards;
    if (c.stage === 'verdict' && !!this.settings.auto !== !!this.deadline) {
      this.deadline = this.settings.auto ? now + CARDS.verdictMs * this.pace() : null;
      return true;
    }
    if (c.stage === 'verdict') return this.deadline && now >= this.deadline ? this.advance(now) : false;
    if (this.settings.auto && !this.deadline) this.deadline = now + CARDS.huntMs * this.pace();
    const mayInspect = now >= this.inspectAt;
    let changed = mayInspect !== this.L.mayInspect; // the button of the Guardians comes on
    this.L.mayInspect = mayInspect;
    // robot Guardians take their time, so that people can talk and point at somebody first
    const slow = this.deadline ? CARDS.huntMs * 0.6 : CARDS.huntMs;
    if ((now >= this.phaseStarted + slow * this.pace() || (c.allPointed && now >= this.phaseStarted + CARDS.listenMs * this.pace())) && c.robotInspects()) {
      this.timeForClass(now);
      changed = true;
    }
    if (this.deadline && now >= this.deadline) c.endHunt();
    this.afterHunt(now);
    return changed || c.stage === 'verdict';
  }

  // ───────────────────────── The Sunny Bargain: robots and the HEMS ─────────────────────────
  /** Bricks all other homes use, per part of the day. */
  othersOf(h) {
    return SLOTS4.map((s) => this.demandOf(s) - this.loadOf(h, s));
  }

  /** Robot producers offer their equal share of the gas that the plans of this moment need: not more, and not less. */
  recomputeBotGas() {
    for (const b of this.L.prod.filter((p) => !p.human)) for (const s of SLOTS4) b.gas[s] = this.shareOf(b, s);
  }

  /** On the first day robot homes only move the car and the laundry, like most homes. On the second day they have a HEMS too. */
  strategyOf(h) {
    return h.human || this.L.dayNo >= HEMS.fromDay ? h.hems.strategy : 'loads';
  }

  /** The last seconds of the planning (and everything after them, while the host has not closed the market yet). */
  isQuiet(now = Date.now()) {
    return this.phase === 'PLAN' && !!this.deadline && this.deadline - this.clock(now) < QUIET_MS;
  }

  /**
   * A home gets a new plan. In the last seconds a plan that makes power more expensive in any part of the day is refused: one brick too many
   * would change the price for the whole town, and nobody could react any more. Returns false when it was refused.
   */
  changePlan(h, sched) {
    const old = h.sched;
    const before = this.L.quiet ? this.computeMarket().price : null;
    h.sched = sched;
    this.recomputeBotGas();
    if (!before || this.computeMarket().price.every((p, s) => p <= before[s])) return true;
    h.sched = old;
    this.recomputeBotGas();
    return false;
  }

  /** One smart home looks again. It only moves when that saves enough (see hems.js), and says what it did. */
  hemsMove(h, first = false) {
    if (h.fuseTrip) return false;
    const b = bestDay({ others: this.othersOf(h), fleet: this.L.fleet, sched: h.sched, strategy: this.strategyOf(h), flag: this.L.flag });
    b.from = h.sched;
    const gain = b.now - b.bill;
    if (gain < (first ? 1 : requiredGain(h.hems.moves))) {
      if (first) h.hems.last = { text: 'Your plan is already the cheapest one. I keep watching.', from: b.now, to: b.now };
      return false;
    }
    if (!this.changePlan(h, b.sched)) return false;
    h.hems.last = { text: describeMove(b.from, b.sched), from: b.now, to: b.bill };
    if (!first) h.hems.moves++;
    return true;
  }

  hemsTick(now) {
    const L = this.L;
    if (now < L.hemsAt || (this.deadline && this.deadline - now < HEMS.freezeMs)) return false;
    const list = L.hh.filter((h) => h.hems.on);
    if (!list.length) return false;
    L.hemsAt = now + HEMS.everyMs * Math.min(1, this.pace());
    for (let k = 0; k < list.length; k++) {
      const h = list[L.hemsTurn++ % list.length];
      if (!this.hemsMove(h)) continue; // nothing to gain for this home, let the next one look
      if (h.human) this.log('🤖', `HEMS of ${h.name}`, `${h.hems.last.text.charAt(0).toLowerCase()}${h.hems.last.text.slice(1)}`, 'info', { kind: 'hems' });
      return true;
    }
    return false;
  }

  setHems(a, on, strategy) {
    if (this.phase !== 'PLAN' || a.role !== 'HOUSEHOLD') return 'Not now';
    if (!on) {
      a.hems.on = false;
      return null;
    }
    if (this.L.dayNo < HEMS.fromDay) return 'Your HEMS arrives tomorrow. Today you plan by hand';
    if (a.fuseTrip) return 'First switch the power on again';
    a.hems = { ...a.hems, on: true, moves: 0, strategy: STRATEGIES.includes(strategy) ? strategy : a.hems.strategy };
    a.locked = false;
    this.hemsMove(a, true);
    this.log('🤖', a.name, 'switched on the HEMS', 'info', { kind: 'hems' });
    return null;
  }

  finalizeMarket() {
    const L = this.L;
    this.recomputeBotGas();
    const mk = (L.market = this.computeMarket());
    const day = { weather: L.weather, habit: L.habit, before: L.before, market: mk, flag: L.flag, watch: { ...L.watch }, homes: new Map(), prod: new Map() };
    for (const h of L.hh) {
      const plan = householdPlan(h.sched);
      const fee = this.feeOf(plan.grid);
      const bill = sum(SLOTS4.map((s) => plan.grid[s] * mk.price[s])) + fee;
      h.ledger.da -= bill - fee;
      h.ledger.fee -= fee;
      day.homes.set(h.id, { plan, bill, fee, hems: h.hems.on, sched: structuredClone(h.sched) });
    }
    for (const p of L.prod) {
      const acc = mk.acc[p.id];
      const idle = sum(SLOTS4.map((s) => p.gas[s] - acc.gas[s]));
      const income = sum(SLOTS4.map((s) => (acc.solar[s] + acc.wind[s] + acc.gas[s]) * mk.price[s]));
      const fuel = sum(SLOTS4.map((s) => acc.wind[s] * COST.wind + acc.gas[s] * GAS_FUEL));
      p.ledger.da += income;
      p.ledger.fuel -= fuel;
      p.ledger.standby -= idle * STANDBY;
      day.prod.set(p.id, { idle, gas: p.gas.slice(), eur: income - fuel - idle * STANDBY });
    }
    L.days.push(day);
    const top = mk.price.indexOf(Math.max(...mk.price));
    L.cards.endRound({ round: L.dayNo, name: `Day ${L.dayNo + 1}`, slot: top, price: CARDS.bricks * mk.price[top] });
    this.log('⚖️', 'Market', `day ${L.dayNo + 1} cleared. Prices: ${mk.price.map((p, i) => `${SLOT_ICONS[i]} €${p}`).join('  ')}`, 'info', { kind: 'clear', slot: top, amount: mk.price[top] });
    const imports = sum(mk.stacks.map((x) => x.import));
    if (imports) this.log('🚢', 'Market', `${imports} ${imports === 1 ? 'brick' : 'bricks'} came from abroad, for €${COST.import} each: not enough gas was offered!`, 'warn', { kind: 'clear', slot: mk.stacks.findIndex((x) => x.import > 0), amount: imports });
  }

  /** Grid fee for one home: the Guardian's flag makes every brick in that part of the day more expensive. */
  feeOf(grid) {
    return this.L.flag === null ? 0 : grid[this.L.flag] * FLAG_FEE;
  }

  // ───────────────────────── The Sunny Bargain: what players can do ─────────────────────────
  actorOf(playerId) {
    return this.L ? this.L.actors.get(playerId) : null;
  }

  /** The Guardian of this day (several Guardians work in shifts). */
  onDuty() {
    const { guards, dayNo } = this.L;
    return guards[dayNo % guards.length];
  }

  /**
   * A new plan for one home. It is always complete: what is not in the message stays where it was. The last change always counts: when the battery cannot do everything any more, it does less in another part
   * of the day. Too much at once: the fuse switches the power off, and the previous safe plan stays.
   */
  setSched(a, sched) {
    if (this.phase !== 'PLAN' || a.role !== 'HOUSEHOLD') return 'Not now';
    if (a.fuseTrip) return 'First switch the power on again';
    if (!sched || typeof sched !== 'object') return 'Not a valid plan';
    const at = (x, old) => (x === null || x === undefined ? old : clamp(int(x, old), 0, 3));
    const ev = Array.isArray(sched.ev) ? sched.ev : [];
    const next = { ev: a.sched.ev.map((old, i) => at(ev[i], old)), laundry: at(sched.laundry, a.sched.laundry), bat: normBat(sched.bat) };
    const touched = SLOTS4.filter((s) => next.bat[s] !== a.sched.bat[s]);
    const [last] = touched;
    const bat = fitBattery(next, touched.length === 1 ? last : -1);
    if (!bat) return next.bat[last] > 0 ? 'Your battery is too full for that. Use it earlier in the day first' : `Your home does not use that much in the ${SLOT_NAMES[last]}`;
    next.bat = bat;
    const plan = householdPlan(next);
    const slot = plan.shed.findIndex(Boolean);
    a.locked = false;
    if (slot >= 0) {
      a.fuseTrip = { slot, attempt: plan.attempt[slot] };
      a.hems.on = false;
      a.fuseTrips = (a.fuseTrips || 0) + 1;
      this.log('⚡', a.name, `wanted ${plan.attempt[slot]} bricks at once in the ${SLOT_NAMES[slot]}: the fuse switched the power off`, 'warn', { kind: 'fuse', slot, amount: 1 });
      this.recomputeBotGas();
      return `Too much at once: your fuse can take ${FUSE_MAX} bricks. Your last change was cancelled.`;
    }
    if (!this.changePlan(a, next)) return 'Too late: this would make power more expensive for everybody';
    if (a.hems.on) {
      // with "battery only" the player keeps planning the car and the laundry; every other change by hand takes over the controls
      if (a.hems.strategy === 'battery' && !touched.length) this.hemsMove(a, true);
      else a.hems.on = false;
    }
    return null;
  }

  resetFuse(a) {
    if (this.phase !== 'PLAN' || a.role !== 'HOUSEHOLD') return 'Not now';
    if (!a.fuseTrip) return 'The power is already on';
    a.fuseTrip = null;
    this.recomputeBotGas();
    return null;
  }

  setGas(a, slot, n) {
    if (this.phase !== 'PLAN' || a.role !== 'PRODUCER') return 'Not now';
    slot = clamp(int(slot), 0, 3);
    a.gas[slot] = clamp(int(n), 0, a.fleet.gas[slot]);
    a.locked = false;
    a.acted = true;
    return null;
  }

  /**
   * The producers in the order in which they get a brick that is left over: first who sold the least gas on the days before, and then every
   * part of the day starts with somebody else. The dice say who is the first one: a town that plans well needs one brick of gas in two days,
   * and that one must not always go to the same chair.
   */
  turns(s) {
    const { prod, days, dayNo } = this.L;
    const n = prod.length;
    const first = this.seed + (this.plays[this.level] || 0) + Math.floor((s * n) / 4);
    const sold = (a) => sum(days.slice(0, dayNo).map((d) => sum(d.market.acc[a.id].gas)));
    return prod.map((a, i) => ({ a, sold: sold(a), turn: (i + n - (first % n)) % n })).sort((x, y) => x.sold - y.sold || x.turn - y.turn).map((x) => x.a);
  }

  /** An equal share of the gas that the plans of this moment need; `turns` tells who takes the rest. When everybody does this it is exactly enough. */
  shareOf(a, s) {
    const need = Math.max(0, this.demandOf(s) - this.renewFleet(s));
    const n = this.L.prod.length;
    return clamp(Math.floor(need / n) + (this.turns(s).indexOf(a) < need % n ? 1 : 0), 0, a.fleet.gas[s]);
  }

  autoFit(a) {
    if (this.phase !== 'PLAN' || a.role !== 'PRODUCER') return 'Not now';
    for (const s of SLOTS4) a.gas[s] = this.shareOf(a, s);
    a.locked = false;
    a.acted = true;
    return null;
  }

  /** The Guardian's flag: a grid fee for the part of the day that gets too busy. on = plant it there, or take it away. Not said: the other way round. */
  setFlag(a, slot, on) {
    if (this.phase !== 'PLAN' || a.role !== 'GUARDIAN') return 'Not now';
    const duty = this.onDuty();
    if (duty !== a && !duty.away) return `${duty.name} is on duty today`;
    if (this.L.quiet) return 'Too late: people need time to react';
    slot = clamp(int(slot), 0, 3);
    const here = this.L.flag === slot;
    if (typeof on === 'boolean' && on === here) return null; // the second tap of a double tap
    this.L.flag = here ? null : slot;
    if (!here) this.log('🚩', a.name, `plants the flag: €${FLAG_FEE} extra per brick in the ${SLOT_NAMES[slot]}`, 'warn', { kind: 'flag', slot, amount: FLAG_FEE });
    return null;
  }

  /** How much of the planning time is the flag on the busiest part of the day (or on one that is nearly as busy)? */
  watchFlag(now) {
    const L = this.L;
    const ms = clamp(now - L.watchAt, 0, 1000);
    if (now > L.watchAt) L.watchAt = now;
    if (!ms || L.quiet) return;
    const demand = SLOTS4.map((s) => this.demandOf(s));
    L.watch.total += ms;
    if (L.flag !== null && demand[L.flag] >= Math.max(...demand) * GRADES.market.guardian.near) L.watch.right += ms;
  }

  /** A robot Guardian keeps the flag on the busiest part of the day, and moves it when the crowd has really moved. */
  robotFlag(now) {
    const L = this.L;
    const g = this.onDuty();
    if ((g.human && !g.away) || L.quiet || now < L.flagAt) return false;
    L.flagAt = now + 12000;
    const demand = SLOTS4.map((s) => this.demandOf(s));
    const top = demand.indexOf(Math.max(...demand));
    if (L.flag === top || (L.flag !== null && demand[top] < demand[L.flag] * 1.1)) return false;
    return !this.setFlag(g, top);
  }

  setLock(a, v) {
    if (this.phase !== 'PLAN') return 'Not now';
    if (a.fuseTrip && v) return 'First switch the power on again';
    a.locked = !!v;
    if (v) a.acted = true; // "nothing is needed" is a decision too
    return null;
  }

  // ───────────────────────── results ─────────────────────────
  bankResults() {
    const L = this.L;
    L.results = results(this.level, L);
    if (this.level === 'balance' || this.level === 'trade') this.repair[this.level] = repairCost(this.level, L); // last minute or in advance: what does the class pay?
    for (const [id, r] of Object.entries(L.results)) {
      const a = L.actors.get(id);
      const lines = [{ k: 'pay', icon: '💼', text: `Your work: ${r.points} points × €${BANK.perPoint}`, eur: r.points * BANK.perPoint }];
      if (L.day && L.day.bankLines) lines.push(...L.day.bankLines(a));
      const extra = L.cards.lines(a).map((l) => ({ ...l, secret: L.cards.on })); // without the secret cards there is nothing to hide
      lines.push(...extra);
      r.bank = { lines, eur: sum(lines.map((l) => l.eur)), secret: sum(extra.filter((l) => l.secret).map((l) => l.eur)) };
      // open on the podium only: the card, and for a Guardian who kept quiet about somebody: about whom
      r.card = { id: L.cards.card.get(id), eur: sum(extra.map((l) => l.eur)), tricks: L.cards.tricksOf(id).length, caught: L.cards.caught(id), hush: L.cards.picks.filter((x) => x.by === id && x.hush).map((x) => ({ id: x.id, name: L.cards.actor(x.id).name })) };
      const p = this.players.get(id);
      if (p) p.scores[this.level] = { ...r, role: L.actors.get(id).role };
    }
    for (const p of this.players.values()) if (!L.results[p.id]) p.scores[this.level] = this.missedLevel(p); // came in during this level
    if (L.cards.on) this.cardPay[this.level] = L.cards.stats().by;
    this.log('🏆', 'Host', 'Level complete: the results are in!', 'good');
  }

  /** What every card brought in all levels together: { id: { n, avg } }. The same money as on the results page of every level. */
  cardsPaid() {
    const all = Object.values(this.cardPay);
    if (!all.length) return null;
    return Object.fromEntries(CARD_IDS.map((id) => {
      const n = sum(all.map((by) => by[id].n));
      return [id, { n, avg: n ? Math.round(sum(all.map((by) => by[id].n * (by[id].avg || 0))) / n) : null }];
    }));
  }

  // ───────────────────────── time ─────────────────────────
  /**
   * Whose phone is off (`away`)? A robot plays for it, so that nobody has to wait. But its good work is not yours: see `absent` in results.js. A line that
   * is gone for a moment is not a phone that is off, so this takes OFF_MS. Every clock that starts gives that time too: phones fall asleep while the class is
   * talking. And when not one phone has a line, it is the Wi-Fi: then the game waits for all of them.
   */
  whoIsThere(now) {
    const { L } = this;
    const day = DAY[this.phase] ? L.day : null;
    const noWifi = ![...this.players.values()].some((p) => p.connected);
    if (!this.deadline) this.clockAt = null;
    else if (!this.clockAt) this.clockAt = now;
    for (const a of L.actors.values()) {
      if (!a.human) continue;
      const on = this.hasLine(a);
      if (on || noWifi || !a.offAt) a.offAt = on ? null : now;
      a.away = !on && now - Math.max(a.offAt, this.clockAt || 0) >= OFF_MS;
      if (this.phase !== 'PLAN' && !day) continue; // a briefing, a bill or a hunt: nobody plays
      a.here = a.here || on; // at least one moment in this level
      const round = day ? (day.standIn ? day.standIn(a) : null) : a === this.onDuty() ? L.dayNo : null;
      if (round !== null) a.rounds.set(round, a.rounds.get(round) || on);
    }
  }

  hasLine(a) {
    return !!(this.players.get(a.id) || {}).connected;
  }

  tick(now = Date.now()) {
    if (this.paused || !this.L) return false;
    const L = this.L;
    let changed = false;
    this.whoIsThere(now);
    if (DAY[this.phase]) {
      if (L.day.handheld === !!this.settings.auto) L.day.auto(!!this.settings.auto, now); // the host changed the checkbox during the level
      changed = L.day.tick(now);
      if (changed || L.day.done || this.deadline !== L.day.deadline) {
        changed = true;
        this.afterDay(now);
      }
    } else if (this.phase === 'HUNT') changed = this.huntTick(now);
    else {
      if (this.phase === 'PLAN') {
        const quiet = this.isQuiet(now);
        changed = quiet !== !!L.quiet;
        L.quiet = quiet;
        this.watchFlag(now);
        changed = this.robotFlag(now) || this.hemsTick(now) || changed;
      }
      if (this.phase === 'CLEARING' && !!this.settings.auto !== !!this.deadline) {
        this.deadline = this.settings.auto ? now + BILL_MS * this.pace() : null;
        changed = true;
      }
      if (this.settings.auto && this.deadline) {
        const people = this.humanActors().filter((a) => a.role !== 'GUARDIAN' && !a.away);
        const ready = this.phase === 'PLAN' && people.length > 0 && people.every((a) => a.locked);
        if (now >= this.deadline) return this.advance(now);
        if (ready && !L.hurry && this.deadline - now > 6000) {
          L.hurry = this.deadline; // everybody is ready: a last look, then the market closes
          this.deadline = now + 6000;
          changed = true;
        } else if (!ready && L.hurry) {
          this.deadline = L.hurry; // somebody changed their mind: the old time is back
          L.hurry = null;
          changed = true;
        }
      }
    }
    if (changed) this.touch();
    return changed;
  }

  /** The clock of the game: in a pause it stands still. */
  clock(now) {
    return this.paused ? this.pausedAt : now;
  }

  pause(v, now = Date.now()) {
    if (!this.L || !!v === this.paused) return;
    this.paused = !!v;
    if (v) {
      this.pausedAt = now;
      this.pausedLeft = this.deadline ? Math.max(0, this.deadline - now) : null; // null: this step has no clock
    } else {
      const gone = now - this.pausedAt;
      this.clockAt = null; // a pause is a talk too
      this.qr = '';
      this.phaseStarted += gone;
      for (const k of ['hemsAt', 'flagAt', 'watchAt', 'hurry']) if (this.L[k]) this.L[k] += gone;
      if (DAY[this.phase]) {
        this.L.day.shift(gone);
        this.deadline = this.L.day.deadline;
      } else if (this.deadline) this.deadline += gone;
    }
    this.touch();
  }

  addTime(sec, now = Date.now()) {
    if (!this.deadline) return;
    if (DAY[this.phase]) {
      this.L.day.extend(sec * 1000);
      this.deadline = this.L.day.deadline;
    } else {
      if (sec > 0) this.deadline = Math.max(this.deadline, this.clock(now)); // the time was already up: count from now
      this.deadline += sec * 1000;
      if (this.L.hurry) this.L.hurry += sec * 1000;
    }
    if (this.paused) this.pausedLeft = Math.max(0, this.pausedLeft + sec * 1000);
    this.touch();
  }

  // ───────────────────────── what the screens show ─────────────────────────
  /** For everybody. `plans` is only for the host; the server takes it out for players. */
  publicView(now = Date.now()) {
    const L = this.L;
    const podium = this.phase === 'FINAL'; // who had which card, and what it brought, stays a secret until the podium
    const v = {
      code: this.code, phase: this.phase, step: this.step, phases: this.phasesForLevel(), level: this.level, levelName: this.level ? LEVELS[this.level].name : '', replayLevel: this.replayLevel,
      deadline: this.deadline, paused: this.paused, pausedAt: this.paused ? this.pausedAt : null, pausedLeft: this.paused ? this.pausedLeft : null, serverNow: now, phaseStarted: this.phaseStarted,
      settings: this.settings, levels: this.levels, missing: this.missing, stepKey: this.stepKey, todo: this.todo || null, page: this.page, who: this.who,
      qr: !!this.qr && this.qr === this.stepKey, moved: this.noSeat,
      masked: !podium && Object.keys(this.cardPay).length > 0, // `bank` below is without the money of the secret cards
      players: [...this.players.values()].map((p) => {
        const a = this.actorOf(p.id);
        return {
          id: p.id, name: p.name, role: a ? a.role : p.role, nextRole: p.role, connected: p.connected, pending: p.pending, locked: !!(a && a.locked),
          bank: podium ? this.bankOf(p) : this.openBankOf(p), points: this.pointsOf(p), stars: this.starsOf(p),
          ...(podium ? { secret: this.bankOf(p) - this.openBankOf(p) } : {}),
          byLevel: Object.fromEntries(Object.entries(p.scores).map(([l, s]) => [l, { points: s.points, stars: s.stars, role: s.role, ...(s.missed ? { missed: true } : {}), ...(podium ? { eur: s.bank.eur, card: s.card } : { eur: s.bank.eur - s.bank.secret }) }])),
        };
      }),
      ticker: this.ticker.slice(0, 25),
    };
    if (this.phase === 'LOBBY') v.seats = this.seatsFor(Object.fromEntries(ROLES.map((r) => [r, v.players.filter((p) => p.role === r).length])));
    if (!L) return v;
    v.counts = { hh: L.hh.length, prod: L.prod.length, bots: [...L.actors.values()].filter((a) => !a.human).length };
    v.actors = [...L.actors.values()].map((a) => ({ id: a.id, name: a.name, role: a.role, human: a.human, locked: a.locked, away: a.away }));
    if (this.level === 'market') this.marketView(v);
    else {
      v.promise = { perSlot: L.scale.promise, price: NORMAL_PRICE, plant: L.scale.plant };
      if (L.day) v.day = L.day.view(now);
    }
    if (L.cards.on) v.cards = { ...L.cards.view(), inspectAt: this.inspectAt > this.clock(now) ? this.inspectAt : 0, open: this.cardsOpen(), round: this.trickRound(), ...(L.results ? { stats: L.cards.stats() } : {}) };
    if (this.phase === 'BRIEF') v.repair = this.repair; // "Before this": what a repair at the last minute cost
    if (this.phase === 'RESULTS' || this.phase === 'FINAL') {
      v.repair = this.repair;
      if (this.phase === 'FINAL') v.paid = this.cardsPaid();
      v.results = Object.fromEntries(Object.entries(L.results || {}).map(([id, { bank, card, ...r }]) => [id, { ...r, name: L.actors.get(id).name, role: L.actors.get(id).role, human: L.actors.get(id).human }]));
    }
    return v;
  }

  marketView(v) {
    const L = this.L;
    const mk = L.market || this.computeMarket();
    const gas = (fn) => SLOTS4.map((s) => sum(L.prod.map((p) => fn(p)[s])));
    const weather = (n) => ({ id: WEATHER[n].id, icon: WEATHER[n].icon, name: WEATHER[n].name });
    v.dayNo = L.dayNo;
    v.weather = weather(L.weather);
    v.market = { final: !!L.market, demand: mk.demand, price: mk.price, stacks: mk.stacks, gasNeed: mk.gasNeed, renew: SLOTS4.map((s) => this.renewFleet(s)), fleet: L.fleet, gasCommitted: gas((p) => p.gas), gasFleet: gas((p) => p.fleet.gas) };
    v.flag = L.flag;
    v.fee = FLAG_FEE;
    v.quiet = !!L.quiet;
    v.duty = { id: this.onDuty().id, name: this.onDuty().name, human: this.onDuty().human };
    v.habit = L.habit;
    v.hems = { on: L.hh.filter((h) => h.hems.on).length, total: L.hh.length, allowed: L.dayNo >= HEMS.fromDay };
    const mean = (list) => (list.length ? Math.round(sum(list.map((x) => x.bill)) / list.length) : null);
    v.days = L.days.map((d) => {
      const homes = [...d.homes.values()];
      const by = (on) => homes.filter((x) => x.hems === on);
      return { weather: weather(d.weather), habit: d.habit, before: d.before, flag: d.flag, demand: d.market.demand, price: d.market.price, stacks: d.market.stacks, hems: { n: by(true).length, bill: mean(by(true)) }, hand: { n: by(false).length, bill: mean(by(false)) } };
    });
    v.plans = {
      hh: L.hh.map((h) => {
        const plan = householdPlan(h.sched);
        return { id: h.id, name: h.name, human: h.human, sched: h.sched, hems: h.hems, bat: plan.bat, grid: plan.grid, fuseTrip: h.fuseTrip || null, fuseTrips: h.fuseTrips || 0 };
      }),
      prod: L.prod.map((p) => ({ id: p.id, name: p.name, human: p.human, gas: p.gas, fleet: p.fleet, acc: mk.acc[p.id] })),
    };
  }

  /**
   * For the screen of the game master only (public/control.html): who is still busy, who of them has not touched the phone in this step (`idle`: maybe
   * lost, or slow), and what a level keeps secret from the class. Never who plays dirty: a face can give that away.
   */
  deskView() {
    const day = this.L && this.L.day;
    const waiting = this.waiting();
    const busy = waiting && waiting.filter((a) => a.human && this.hasLine(a)); // who has no line has an own list on that screen
    const ids = (list) => list && list.map((a) => a.id);
    return { startedAt: this.startedAt, busy: ids(busy), idle: ids(busy && busy.filter((a) => a.touched !== this.stepKey)), ...(day && day.forHost ? day.forHost() : {}) };
  }

  /** The seats that still have something to do in this step, or null when nobody has to do anything. */
  waiting() {
    const L = this.L;
    if (!L) return null;
    const c = L.cards;
    if (this.phase === 'HUNT') return c.stage === 'point' ? [...c.pointers.filter((a) => !c.points.has(a.id)), ...c.guards.filter((g) => c.picksLeft(g))] : null;
    if (this.phase === 'PLAN') return [...L.hh, ...L.prod].filter((a) => !a.locked);
    if (DAY[this.phase]) return L.day.waiting();
    return this.cardsOpen() ? [...L.actors.values()].filter((a) => !c.chosen.has(a.id)) : null;
  }

  /** For one player only. */
  privateView(playerId, now = Date.now()) {
    const L = this.L;
    const p = this.players.get(playerId);
    if (!p) return null;
    const a = this.actorOf(playerId);
    // The bank stands still until the level is over. It is in big letters at the top of the phone: a coin that already counts the money of the secret
    // card would tell everybody at the table who has which card. The card itself shows what it did so far.
    const me = { id: p.id, name: p.name, role: a ? a.role : p.role, nextRole: p.role, bank: this.bankOf(p), points: this.pointsOf(p), stars: this.starsOf(p), pending: p.pending, scores: p.scores };
    if (!a) return me;
    Object.assign(me, { locked: a.locked, ledger: a.ledger, net: netOf(a) });
    if (L.cards.on) me.cards = { ...L.cards.viewFor(a), open: this.cardsOpen(), canUse: this.trickRound() !== null, worth: this.trickWorth() };
    if (this.level !== 'market') {
      if (L.day) me.day = L.day.viewFor(a, now);
      return me;
    }
    const mk = L.market || this.computeMarket();
    me.past = L.days.map((d) => (a.role === 'HOUSEHOLD' ? { bill: d.homes.get(a.id).bill, fee: d.homes.get(a.id).fee, habit: d.habit.bill, grid: d.homes.get(a.id).plan.grid, hems: d.homes.get(a.id).hems } : a.role === 'PRODUCER' ? { ...d.prod.get(a.id), acc: d.market.acc[a.id] } : { flag: d.flag }));
    if (a.role === 'HOUSEHOLD') {
      const plan = householdPlan(a.sched);
      Object.assign(me, {
        sched: a.sched, plan, fuseTrip: a.fuseTrip || null, fuseMax: FUSE_MAX, socMax: SOC_CAP,
        est: sum(plan.grid.map((l, s) => l * mk.price[s])) + this.feeOf(plan.grid), habit: L.habit.bill,
        hems: { on: a.hems.on, strategy: a.hems.strategy, last: a.hems.last, moves: a.hems.moves, allowed: L.dayNo >= HEMS.fromDay },
      });
    } else if (a.role === 'PRODUCER') {
      const acc = mk.acc[a.id];
      const est = sum(SLOTS4.map((s) => (acc.solar[s] + acc.wind[s] + acc.gas[s]) * mk.price[s] - acc.wind[s] * COST.wind - acc.gas[s] * GAS_FUEL - (a.gas[s] - acc.gas[s]) * STANDBY));
      Object.assign(me, { fleet: a.fleet, gas: a.gas, share: SLOTS4.map((s) => this.shareOf(a, s)), prov: { acc, est } });
    } else Object.assign(me, { onDuty: this.onDuty() === a, peak: Math.max(...mk.demand) / L.hh.length, watch: L.watch.total ? Math.round((100 * L.watch.right) / L.watch.total) : null });
    return me;
  }
}
