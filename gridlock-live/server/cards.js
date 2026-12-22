// The secret cards: every player chooses in every level how to earn money. This lies on top of the four levels and never changes their rules.
//
//   fair       play by the rules, and share the fines of everybody who gets caught
//   dirty      every round you may play one trick: you earn `worth`, all other players pay it together. The trick is different in every level
//   generator  every round you may rent a generator. When the lights go out it earns money, while everybody else loses money
//
// The grid can take only so many tricks in one round. One more, and the lights go out: nobody earns anything with a trick, and everybody
// pays. Nobody can see who plays what, but the more tricks in one round, the bigger the chance that somebody saw something: a tip is a few
// names, and at least one of them did it. When the level is over everybody can point at a suspect, and the Guardians inspect. A Guardian with
// the dirty card keeps quiet for money.
//
// In game theory: the tricks are a game of chicken for many players, the inspection is an inspection game, and the generator is a bet
// against the group. docs/ALGORITHMS.md has the numbers, and shows by simulation that no card is always the best.
//
// Pure: no rooms, no web. Money goes out as lines (see `lines`), the engine puts them in the bank.
import { BANK, CARDS, LIGHTS_OUT, SLOT_NAMES } from './rules.js';
import { clamp, sum } from './market.js';

export const CARD_IDS = ['fair', 'dirty', 'generator'];
/** Why the lights went out: too many tricks, not enough power (Level 2), or the cable switched itself off (Level 4). */
const DARK = { tricks: 'too many tricks', power: 'not enough power', cable: 'the cable switched off' };
/** The amounts that the screens show in their texts. */
const EUR = { rent: CARDS.generator, win: CARDS.generatorWin, loss: LIGHTS_OUT, fine: CARDS.fine, reward: CARDS.reward, wrong: CARDS.wrong, finder: CARDS.finder, clean: CARDS.clean, hush: CARDS.hush, scandal: CARDS.scandal, perPoint: BANK.perPoint };

/** How many tricks per round the grid can take in a group of `n` homes and producers. One more, and the lights go out. */
export const limitFor = (n) => Math.max(CARDS.limitMin, Math.round(n * CARDS.limitShare));

/** What one trick brings at the price of the moment. */
export const worthOf = (price) => Math.round(clamp(price, CARDS.worthMin, CARDS.worthMax));

export class SecretCards {
  constructor({ players, guards, rng, log = () => {}, on = true }) {
    Object.assign(this, { players, guards, rng, log, on });
    this.all = [...players, ...guards];
    this.limit = limitFor(players.length);
    this.card = new Map(this.all.map((a) => [a.id, 'fair']));
    this.chosen = new Set(); // people who made up their mind
    this.armed = new Set(); // who plays the trick, or runs the generator, in this round
    this.tricks = new Map(); // id -> money per trick of this level (0 = the lights went out)
    this.runs = new Map(); // id -> numbers of the rounds in which the generator ran
    this.rounds = []; // { round, slot, count, worth, dark, missing }: dark = null (the lights stayed on) or the reason, see DARK
    this.tips = []; // { slot, ids }
    this.points = new Map(); // id -> the suspect somebody points at
    this.picks = []; // { by, id, guilty, caught, eur }
    this.stage = null; // 'point' | 'verdict' while the hunt is on
    this.scandal = false;
    if (on) this.dealRobots();
  }

  isGuard(a) {
    return a.role === 'GUARDIAN';
  }

  actor(id) {
    return this.all.find((a) => a.id === id);
  }

  tricksOf(id) {
    return this.tricks.get(id) || [];
  }

  /** The rounds in which this player's generator ran: true = the lights went out, so it earned money. */
  runsOf(id) {
    return (this.runs.get(id) || []).map((n) => !!this.rounds.find((r) => r.round === n).dark);
  }

  /** The reasons of all dark rounds that hurt this player: a running generator protects its owner. */
  darkFor(id) {
    const ran = this.runs.get(id) || [];
    return this.rounds.filter((r) => r.dark && !ran.includes(r.round)).map((r) => r.dark);
  }

  caught(id) {
    return this.picks.some((p) => p.id === id && p.caught);
  }

  /** Robots play cards too, so a small group also has something to hunt. A robot Guardian is always honest. */
  dealRobots() {
    const bots = this.rng.shuffle(this.players.filter((a) => !a.human));
    const dirty = Math.max(bots.length >= 4 ? 1 : 0, Math.round(bots.length * CARDS.robots.dirty));
    const gens = Math.round(bots.length * CARDS.robots.generator);
    bots.forEach((a, i) => this.card.set(a.id, i < dirty ? 'dirty' : i < dirty + gens ? 'generator' : 'fair'));
  }

  // ───────────── choosing and playing ─────────────
  choose(a, card) {
    if (!CARD_IDS.includes(card)) return 'Pick one of the three cards';
    this.card.set(a.id, card);
    this.chosen.add(a.id);
    this.armed.delete(a.id);
    return null;
  }

  /** Use your card in this round (or take it back): play the trick, or start the generator. */
  use(a, on) {
    if (this.card.get(a.id) === 'fair') return 'You play fair: there is nothing to use';
    if (this.isGuard(a) && this.card.get(a.id) === 'dirty') return 'Your card works during the hunt';
    if (on) this.armed.add(a.id);
    else this.armed.delete(a.id);
    return null;
  }

  /**
   * The end of a round. `price` = what one trick is worth in this round, `dark` = the reason why the lights went out without any trick
   * (Levels 2 and 4 can do that), `missing` = how many bricks nobody could deliver. The first round of a level is clean.
   */
  endRound({ round, slot = round, price, dark = null, missing = 0 }) {
    const open = this.on && round >= CARDS.fromRound;
    if (open) for (const a of this.players) if (!a.human && this.robotPlays(a)) this.armed.add(a.id);
    const using = open ? [...this.armed] : [];
    const by = using.filter((id) => this.card.get(id) === 'dirty');
    this.armed.clear();
    const why = by.length > this.limit ? 'tricks' : dark;
    const worth = why ? 0 : worthOf(price);
    for (const id of by) this.tricks.set(id, [...this.tricksOf(id), worth]);
    for (const id of using) if (this.card.get(id) === 'generator') this.runs.set(id, [...(this.runs.get(id) || []), round]);
    const r = { round, slot, count: by.length, worth, dark: why, missing };
    this.rounds.push(r);
    const n = `${by.length} dirty ${by.length === 1 ? 'trick' : 'tricks'}`;
    if (why === 'tricks') this.log('🌑', SLOT_NAMES[slot], `LIGHTS OUT! ${n}, and the grid can take only ${this.limit}`, 'bad', { kind: 'blackout', slot, amount: LIGHTS_OUT });
    else if (by.length) this.log('😈', SLOT_NAMES[slot], `${n} in secret. The grid can take ${this.limit}`, 'warn', { kind: 'trick', slot, amount: by.length });
    this.tip(slot, by);
    return r;
  }

  robotPlays(a) {
    const card = this.card.get(a.id);
    const last = this.rounds[this.rounds.length - 1];
    const danger = last && (last.dark || last.count >= this.limit);
    const R = CARDS.robots;
    return this.rng() < (card === 'fair' ? 0 : card === 'generator' ? (danger ? 1 : R.start) : danger ? R.afraid : R.play);
  }

  /** A few names, and at least one of them played a trick in this round. The more tricks, the bigger the chance that somebody saw it. */
  tip(slot, by, sure = false) {
    if (!by.length || (!sure && this.rng() >= by.length / this.limit)) return;
    const guilty = this.rng.pick(by);
    const names = clamp(Math.round(this.players.length / 5), ...CARDS.tipNames);
    const others = this.rng.shuffle(this.players.filter((a) => a.id !== guilty).map((a) => a.id)).slice(0, names - 1);
    const ids = this.rng.shuffle([guilty, ...others]);
    this.tips.push({ slot, ids });
    this.log('👀', 'Tip', `at least one of them did it: ${ids.map((id) => this.actor(id).name).join(', ')}`, 'info', { kind: 'tip', slot });
  }

  // ───────────── the hunt ─────────────
  get trickCount() {
    return sum(this.rounds.map((r) => r.count));
  }

  /** All homes and producers, who was named in the most tips first. */
  suspects() {
    const tips = (id) => this.tips.filter((t) => t.ids.includes(id)).length;
    return this.players.map((a) => ({ id: a.id, tips: tips(a.id) })).sort((x, y) => y.tips - x.tips);
  }

  /** How often one Guardian may inspect. */
  get perGuard() {
    const n = Math.max(1, Math.round(this.players.length / CARDS.peoplePerPick / this.guards.length));
    return this.collapses ? n * CARDS.afterCollapse : n;
  }

  picksLeft(g) {
    return this.perGuard - this.picks.filter((p) => p.by === g.id).length;
  }

  startHunt() {
    this.stage = 'point';
    if (this.tips.length) return; // nobody saw anything the whole level: one late tip, so there is something to go on
    const last = this.rounds.filter((r) => r.count).pop();
    this.tip(last.slot, this.players.filter((a) => this.tricksOf(a.id).length).map((a) => a.id), true);
  }

  /** Everybody except the Guardians can point at one suspect. It costs nothing, and it pays when that one is caught. */
  point(a, id) {
    if (this.stage !== 'point') return 'The hunt is over';
    if (this.isGuard(a)) return 'You inspect, the others point';
    if (id === a.id) return 'You cannot point at yourself';
    if (!this.players.some((x) => x.id === id)) return 'Pick a home or a producer';
    if (this.caught(this.points.get(a.id))) return 'Your suspect is caught already. Well done!';
    if (this.picks.some((p) => p.id === id)) return 'That one is inspected already: point at somebody else';
    this.points.set(a.id, id);
    return null;
  }

  /** Everybody who can point has pointed at somebody. */
  get allPointed() {
    return this.all.every((a) => !a.human || a.away || this.isGuard(a) || this.points.has(a.id));
  }

  inspect(g, id) {
    if (this.stage !== 'point') return 'The hunt is over';
    if (!this.isGuard(g)) return 'Only a Guardian can inspect';
    if (!this.picksLeft(g)) return 'You have no inspection left';
    if (!this.players.some((x) => x.id === id)) return 'Pick a home or a producer';
    if (this.picks.some((p) => p.id === id)) return 'Somebody was there already';
    const earned = this.tricksOf(id);
    const guilty = earned.length > 0;
    const hush = guilty && this.card.get(g.id) === 'dirty';
    const caught = guilty && !hush;
    this.picks.push({ by: g.id, id, guilty, hush, caught, eur: caught ? sum(earned) + CARDS.fine : 0 });
    const name = this.actor(id).name;
    if (caught) this.log('🚨', name, `CAUGHT: ${earned.length} dirty ${earned.length === 1 ? 'trick' : 'tricks'}. All that money back, and a fine of €${CARDS.fine}`, 'good', { kind: 'caught', amount: sum(earned) + CARDS.fine });
    else this.log('🔎', g.name, `inspected ${name}: nothing found`, 'info', { kind: 'info' });
    if (this.guards.every((x) => !this.picksLeft(x))) this.endHunt();
    return null;
  }

  /** A robot Guardian (or one who is away) takes the suspect with the most tips; the crowd decides when that is a draw. */
  robotInspects() {
    for (const g of this.guards) {
      if (this.stage !== 'point' || (g.human && !g.away) || !this.picksLeft(g)) continue;
      const votes = (id) => [...this.points.values()].filter((x) => x === id).length;
      const list = this.suspects().filter((s) => !this.picks.some((p) => p.id === s.id));
      if (!list.length) return false;
      const best = this.rng.shuffle(list).sort((x, y) => y.tips - x.tips || votes(y.id) - votes(x.id))[0];
      return !this.inspect(g, best.id);
    }
    return false;
  }

  /** The time is up, or the host ends the hunt. Robot Guardians who did not inspect yet do it now. */
  endHunt() {
    while (this.stage === 'point' && this.robotInspects());
    if (this.stage === 'verdict') return;
    this.stage = 'verdict';
    if (this.picks.some((p) => p.hush) && this.rng() < CARDS.scandalChance) {
      this.scandal = true;
      this.log('📰', 'Newspaper', `the Guardian took hush money! That costs €${CARDS.scandal}`, 'bad', { kind: 'caught', amount: CARDS.scandal });
    }
  }

  // ───────────── the money ─────────────
  get darkCount() {
    return this.rounds.filter((r) => r.dark).length;
  }

  /** How often dirty tricks made the lights go out. */
  get collapses() {
    return this.rounds.filter((r) => r.dark === 'tricks').length;
  }

  /** What the tricks of all others cost somebody: everybody else pays a trick together. */
  costOf(id) {
    const own = sum(this.tricksOf(id));
    const total = sum(this.rounds.map((r) => r.count * r.worth));
    return Math.round((total - own) / Math.max(1, this.all.length - 1));
  }

  /** Fines are shared by everybody who played fair. */
  get share() {
    const pot = sum(this.picks.map((p) => p.eur));
    const fair = this.all.filter((a) => this.card.get(a.id) === 'fair').length;
    return fair ? Math.round(pot / fair) : 0;
  }

  /** Everything that the cards did to the money of one player, line by line: { k, icon, text, eur }. `over` = the level is over. */
  lines(a, over = true) {
    const { id } = a;
    const card = this.card.get(id);
    const own = this.tricksOf(id);
    const mine = this.picks.find((p) => p.id === id);
    const done = this.picks.filter((p) => p.by === id);
    const runs = this.runsOf(id);
    const saved = runs.filter(Boolean).length;
    const dark = this.darkFor(id);
    const x = (n) => (n > 1 ? ` (${n}×)` : '');
    const out = [];
    const add = (k, icon, text, eur) => eur && out.push({ k, icon, text, eur });
    add('tricks', '😈', `${own.length} dirty ${own.length === 1 ? 'trick' : 'tricks'}`, sum(own));
    add('others', '💸', 'Dirty tricks of others', -this.costOf(id));
    add('rent', '🛢️', `Rent for your generator${x(runs.length)}`, -runs.length * CARDS.generator);
    add('runs', '🛢️', `Lights out, and your generator runs${x(saved)}`, saved * CARDS.generatorWin);
    for (const why of Object.keys(DARK)) {
      const n = dark.filter((d) => d === why).length;
      add('dark', '🌑', `Lights out: ${DARK[why]}${x(n)}`, -n * LIGHTS_OUT);
    }
    if (mine && mine.caught) add('caught', '🚨', `Caught: trick money back, and a fine of €${CARDS.fine}`, -mine.eur);
    if (mine && mine.hush) add('hush', '🤫', 'Hush money for the Guardian', -CARDS.hush);
    if (mine && !mine.guilty) add('innocent', '😇', 'Inspected, but innocent', CARDS.wrong);
    if (this.isGuard(a)) {
      const caught = done.filter((p) => p.caught).length;
      const wrong = done.filter((p) => !p.guilty).length;
      const hush = done.filter((p) => p.hush).length;
      add('reward', '🕵️', `Caught ${caught === 1 ? 'a cheat' : `${caught} cheats`}`, caught * CARDS.reward);
      add('wrong', '🙈', `Inspected ${wrong === 1 ? 'an innocent player' : `${wrong} innocent players`}`, -wrong * CARDS.wrong);
      add('hush', '🤫', 'Hush money', hush * CARDS.hush);
      if (this.scandal && hush) add('scandal', '📰', 'It was in the newspaper', -CARDS.scandal);
    }
    if (this.points.has(id) && this.caught(this.points.get(id))) add('finder', '👉', 'You pointed at a cheat', CARDS.finder);
    if (card === 'fair') add('share', '⚖️', 'Your share of the fines', this.share);
    if (over && this.on && this.rounds.length && !this.trickCount) add('clean', '🕊️', 'Nobody played dirty', CARDS.clean);
    return out;
  }

  // ───────────── what the screens show ─────────────
  /** For everybody: never who has which card. Names only appear in tips and after an inspection. */
  view() {
    const name = (id) => this.actor(id).name;
    const humans = this.all.filter((a) => a.human);
    const votes = (id) => [...this.points.values()].filter((x) => x === id).length;
    return {
      eur: EUR, limit: this.limit, chosen: humans.filter((a) => this.chosen.has(a.id)).length, people: humans.length,
      rounds: this.rounds.map(({ round, slot, count, worth, dark, missing }) => ({ round, slot, count, worth, dark, missing })),
      tips: this.tips.map((t) => ({ slot: t.slot, names: t.ids.map(name) })),
      hunt: this.stage && {
        stage: this.stage, suspects: this.suspects().map((s) => ({ ...s, name: name(s.id), role: this.actor(s.id).role, human: this.actor(s.id).human, votes: votes(s.id) })),
        pointed: this.points.size, left: sum(this.guards.map((g) => this.picksLeft(g))), guards: this.guards.map((g) => ({ id: g.id, name: g.name, human: g.human, left: this.picksLeft(g) })),
        // "nothing found" can also be hush money: nobody can tell
        picks: this.picks.map((p) => ({ by: name(p.by), id: p.id, name: name(p.id), caught: p.caught, tricks: p.caught ? this.tricksOf(p.id).length : 0, eur: p.eur })), scandal: this.scandal,
      },
    };
  }

  viewFor(a) {
    const mine = this.picks.find((p) => p.id === a.id);
    return {
      card: this.card.get(a.id), chosen: this.chosen.has(a.id), armed: this.armed.has(a.id), tricks: this.tricksOf(a.id), runs: this.runsOf(a.id), cost: this.costOf(a.id),
      pointed: this.points.get(a.id) || null, left: this.isGuard(a) ? this.picksLeft(a) : 0, inspected: mine ? (mine.caught ? 'caught' : mine.hush ? 'hush' : 'innocent') : null,
      picks: this.picks.filter((p) => p.by === a.id).map((p) => ({ id: p.id, name: this.actor(p.id).name, result: p.caught ? 'caught' : p.hush ? 'hush' : 'innocent' })),
    };
  }

  /** After the level: how many players had which card, and what the cards brought on average. */
  stats() {
    const by = Object.fromEntries(CARD_IDS.map((c) => {
      const list = this.players.filter((a) => this.card.get(a.id) === c);
      const eur = list.map((a) => sum(this.lines(a).map((l) => l.eur)));
      return [c, { n: list.length, avg: list.length ? Math.round(sum(eur) / list.length) : null, best: list.length ? Math.max(...eur) : null, worst: list.length ? Math.min(...eur) : null }];
    }));
    const damage = sum(this.rounds.map((r) => r.count * r.worth));
    return {
      by, tricks: this.trickCount, dark: this.darkCount, collapses: this.collapses, caught: this.picks.filter((p) => p.caught).length, damage,
      // what all tricks together cost somebody who never played one: the bill of the tricks, and the lights that went out because of them
      honest: Math.round(damage / Math.max(1, this.all.length - 1)) + this.collapses * LIGHTS_OUT,
    };
  }
}
