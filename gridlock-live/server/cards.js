// The secret cards: every player chooses in every level how to earn money. This lies on top of all levels and never changes their rules.
//
//   fair       play by the rules, and share the fines of everybody who gets caught
//   dirty      every round you may play one trick: you earn `worth`, all other players pay it together. The trick is different in every level
//   generator  every round you may rent a generator. When the lights go out it earns money, while everybody else loses money
//
// The grid can take only so many tricks in one round. One more, and the lights go out: nobody earns anything with a trick, everybody pays, and
// from then on everybody watches: no more cards in this level. So a few friends cannot make every round dark for the one with the generator.
// Nobody can see who plays what, but after every round with tricks there is a tip: a few names, and at least one of them did it. When the
// level is over everybody can point at a suspect, and the Guardians inspect. A Guardian with the dirty card keeps quiet for money. When many
// fingers point at the same player the class inspects that one itself, so a Guardian cannot protect a friend. And when the same cheat pays the
// same Guardian for the second time in a game, everything comes out: friends cannot collect their money in one bank.
//
// In game theory: the tricks are a game of chicken for many players, the inspection is an inspection game, and the generator is a bet
// against the group. docs/ALGORITHMS.md has the numbers, and shows by simulation that no card is always the best.
//
// Pure: no rooms, no web. Money goes out as lines (see `lines`), the engine puts them in the bank.
import { BANK, CARDS, LIGHTS_OUT, SLOT_NAMES } from './rules.js';
import { clamp, sum } from './market.js';

export const CARD_IDS = ['fair', 'dirty', 'generator'];
const CLASS = 'class'; // who found it: the id of a Guardian, the class, or the newspaper
const PAPER = 'paper';
/** A Guardian who was paid by a cheat, as one word. */
export const paidBy = (guard, cheat) => `${guard}<${cheat}`;
/** Why the lights went out: too many tricks, not enough power (the Broken Promise), or the cable switched itself off (Rush Hour). */
const DARK = { tricks: 'too many tricks', power: 'not enough power', cable: 'the cable got too hot' };
/** The amounts that the screens show in their texts. */
const EUR = { rent: CARDS.generator, win: CARDS.generatorWin, loss: LIGHTS_OUT, fine: CARDS.fine, reward: CARDS.reward, wrong: CARDS.wrong, finder: CARDS.finder, clean: CARDS.clean, hush: CARDS.hush, scandal: CARDS.scandal, perPoint: BANK.perPoint };

/** How many tricks per round the grid can take in a group of `n` homes and producers. One more, and the lights go out. */
export const limitFor = (n) => Math.max(CARDS.limitMin, Math.round(n * CARDS.limitShare));

/** What one trick brings at the price of the moment. */
export const worthOf = (price) => Math.round(clamp(price, CARDS.worthMin, CARDS.worthMax));

export class SecretCards {
  /** paid = who paid hush money to whom in the other levels of this game (see paidBy). */
  constructor({ players, guards, rng, log = () => {}, on = true, paid = [] }) {
    Object.assign(this, { players, guards, rng, log, on, paid: new Set(paid) });
    this.all = [...players, ...guards];
    this.limit = limitFor(players.length);
    this.card = new Map(this.all.map((a) => [a.id, 'fair']));
    this.chosen = new Set(); // people who made up their mind
    this.armed = new Set(); // who plays the trick, or runs the generator, in this round
    this.tricks = new Map(); // id -> money per trick of this level (0 = the lights went out)
    this.runs = new Map(); // id -> numbers of the rounds in which the generator ran
    this.rounds = []; // { round, name, slot, count, worth, dark, missing }: dark = null (the lights stayed on) or the reason, see DARK
    this.tips = []; // { round, name, ids }
    this.points = new Map(); // id -> the suspect somebody points at
    this.picks = []; // { by, id, guilty, hush, caught, eur, news }: hush = the Guardian took money and kept quiet, news = and that came out
    this.stage = null; // 'point' | 'verdict' while the hunt is on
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
    if (this.over) return 'The lights went out: no more cards in this level';
    if (this.card.get(a.id) === 'fair') return 'You play fair: there is nothing to use';
    if (this.isGuard(a) && this.card.get(a.id) === 'dirty') return 'Your card works during the hunt';
    if (on) this.armed.add(a.id);
    else this.armed.delete(a.id);
    return null;
  }

  /**
   * The end of a round. `name` = what everybody calls this round, `price` = what one trick is worth in it, `dark` = the reason why the lights
   * went out without any trick (the Broken Promise and Rush Hour can do that), `missing` = how many bricks nobody could deliver.
   * The first round of a level is clean, and so are all rounds after a collapse.
   */
  endRound({ round, slot = round, name = SLOT_NAMES[slot], price, dark = null, missing = 0 }) {
    const open = this.on && round >= CARDS.fromRound && !this.over;
    if (open) for (const a of this.players) if (!a.human && this.robotPlays(a)) this.armed.add(a.id);
    const using = open ? [...this.armed] : [];
    const by = using.filter((id) => this.card.get(id) === 'dirty');
    this.armed.clear();
    const why = by.length > this.limit ? 'tricks' : dark;
    const worth = why ? 0 : worthOf(price);
    for (const id of by) this.tricks.set(id, [...this.tricksOf(id), worth]);
    for (const id of using) if (this.card.get(id) === 'generator') this.runs.set(id, [...(this.runs.get(id) || []), round]);
    const r = { round, name, slot, count: by.length, worth, dark: why, missing };
    this.rounds.push(r);
    const n = `${by.length} dirty ${by.length === 1 ? 'trick' : 'tricks'}`;
    if (why === 'tricks') this.log('🌑', name, `LIGHTS OUT! ${n}, and the grid can take only ${this.limit}`, 'bad', { kind: 'blackout', slot, amount: LIGHTS_OUT });
    else if (by.length) this.log('😈', name, `${n} in secret. The grid can take ${this.limit}`, 'warn', { kind: 'trick', slot, amount: by.length });
    this.tip(r, by);
    return r;
  }

  robotPlays(a) {
    const card = this.card.get(a.id);
    const last = this.rounds[this.rounds.length - 1];
    const danger = last && (last.dark || last.count >= this.limit);
    const R = CARDS.robots;
    return this.rng() < (card === 'fair' ? 0 : card === 'generator' ? (danger ? 1 : R.start) : danger ? R.afraid : R.play);
  }

  /** Somebody always sees something: a few names, and at least one of them played a trick in this round. */
  tip({ round, name, slot }, by) {
    if (!by.length) return;
    const guilty = this.rng.pick(by);
    const names = clamp(Math.round(this.players.length / 5), ...CARDS.tipNames);
    const others = this.rng.shuffle(this.players.filter((a) => a.id !== guilty).map((a) => a.id)).slice(0, names - 1);
    const ids = this.rng.shuffle([guilty, ...others]);
    this.tips.push({ round, name, ids });
    this.log('👀', 'Tip', `at least one of them did it: ${ids.map((id) => this.actor(id).name).join(', ')}`, 'info', { kind: 'tip', slot });
  }

  // ───────────── the hunt ─────────────
  get trickCount() {
    return sum(this.rounds.map((r) => r.count));
  }

  /** How many fingers point at this player. */
  votesFor(id) {
    return [...this.points.values()].filter((x) => x === id).length;
  }

  /** All homes and producers, who was named in the most tips first. */
  suspects() {
    const tips = (id) => this.tips.filter((t) => t.ids.includes(id)).length;
    return this.players.map((a) => ({ id: a.id, tips: tips(a.id), votes: this.votesFor(a.id) })).sort((x, y) => y.tips - x.tips);
  }

  /** Everybody who can point: the people who play a home or a producer, and whose phone was on in this level. It may be asleep now: the class is talking. */
  get pointers() {
    return this.players.filter((a) => a.human && a.here !== false);
  }

  /** With so many fingers at one player the class inspects that one itself. */
  get fingers() {
    return Math.max(CARDS.classMin, Math.ceil(this.pointers.length * CARDS.classShare));
  }

  /** How often one Guardian may inspect. */
  get perGuard() {
    const n = Math.max(1, Math.round(this.players.length / CARDS.peoplePerPick / this.guards.length));
    return this.over ? n * CARDS.afterCollapse : n;
  }

  picksLeft(g) {
    return this.perGuard - this.picks.filter((p) => p.by === g.id).length;
  }

  /** All inspections of the Guardians that are left. */
  get left() {
    return sum(this.guards.map((g) => this.picksLeft(g)));
  }

  startHunt() {
    this.stage = 'point';
  }

  /** Everybody except the Guardians can point at one suspect. That pays when this one is caught. */
  point(a, id) {
    if (this.stage !== 'point') return 'The hunt is over';
    if (this.isGuard(a)) return 'You inspect, the others point';
    if (id === a.id) return 'You cannot point at yourself';
    if (!this.players.some((x) => x.id === id)) return 'Pick a home or a producer';
    if (this.caught(this.points.get(a.id))) return 'Your suspect is caught already. Well done!';
    if (this.caught(id)) return 'That one is caught already: point at somebody else';
    this.points.set(a.id, id);
    return null;
  }

  /** Everybody who can point has pointed at somebody. */
  get everyFinger() {
    return this.pointers.every((a) => this.points.has(a.id));
  }

  /** The same, but nobody waits for a phone that is off. */
  get allPointed() {
    return this.pointers.every((a) => this.points.has(a.id) || a.away);
  }

  /** Nothing can happen any more: no inspection is left, and all fingers are up. */
  get settled() {
    return !this.left && this.allPointed;
  }

  inspect(g, id) {
    if (this.stage !== 'point') return 'The hunt is over';
    if (!this.isGuard(g)) return 'Only a Guardian can inspect';
    if (!this.picksLeft(g)) return 'You have no inspection left';
    if (!this.players.some((x) => x.id === id)) return 'Pick a home or a producer';
    if (this.picks.some((p) => p.id === id)) return 'Somebody was there already';
    this.visit(g, id);
    // nothing found: these fingers are free again. Who does not believe the Guardian can point at the same player once more
    if (!this.caught(id)) for (const [who, at] of this.points) if (at === id) this.points.delete(who);
    return null;
  }

  /** An inspection by a Guardian (`g`), by the class or by the newspaper. All tricks come out, unless a Guardian with the dirty card keeps quiet about them. */
  visit(g, id, by = g ? g.id : CLASS) {
    const earned = this.tricksOf(id);
    const guilty = earned.length > 0;
    const hush = guilty && !!g && this.card.get(g.id) === 'dirty';
    const caught = guilty && !hush;
    this.picks.push({ by, id, guilty, hush, caught, eur: caught ? sum(earned) + CARDS.fine : 0, news: false });
    const name = this.actor(id).name;
    if (caught) this.log('🚨', name, `CAUGHT${{ [CLASS]: ' by the class', [PAPER]: ' by the newspaper' }[by] || ''}: ${earned.length} dirty ${earned.length === 1 ? 'trick' : 'tricks'}. All that money back, and a fine of €${CARDS.fine}`, 'good', { kind: 'caught', amount: sum(earned) + CARDS.fine });
    else this.log('🔎', g ? g.name : 'The class', `inspected ${name}: nothing found`, 'info', { kind: 'info' });
  }

  /**
   * One inspection by the class itself, at the end of the hunt: the player with the most fingers, when that are enough fingers. A draw goes
   * to who is in more tips, and is that a draw too, then the class does not agree. Also possible where a Guardian found "nothing", and that
   * is how hush money comes out: the Guardian does not get it, and the newspaper writes about it.
   */
  classInspects() {
    const [top, next] = this.suspects().filter((s) => !this.caught(s.id)).sort((x, y) => y.votes - x.votes || y.tips - x.tips);
    if (!top || top.votes < this.fingers || (next && next.votes === top.votes && next.tips === top.tips)) return;
    const paid = this.picks.find((p) => p.id === top.id && p.hush);
    if (paid) Object.assign(paid, { hush: false, news: true });
    this.visit(null, top.id);
  }

  /** The same cheat paid the same Guardian before, in another level. Now somebody notices: the same as when the class finds it. */
  secondTime() {
    for (const p of this.picks.filter((x) => x.hush && this.paid.has(paidBy(x.by, x.id)))) {
      Object.assign(p, { hush: false, news: true });
      this.visit(null, p.id, PAPER);
    }
  }

  /**
   * A robot Guardian takes the suspect with the most tips; the crowd decides when that is a draw. For a person it only does that when the hunt is over
   * (`last`) and there is no line to the phone: a phone that fell asleep while the class was talking must not cost the inspection.
   */
  robotInspects(last = false) {
    for (const g of this.guards) {
      if (this.stage !== 'point' || (g.human && !(last && g.offAt)) || !this.picksLeft(g)) continue;
      const list = this.suspects().filter((s) => !this.picks.some((p) => p.id === s.id));
      if (!list.length) return false;
      const best = this.rng.shuffle(list).sort((x, y) => y.tips - x.tips || y.votes - x.votes)[0];
      return !this.inspect(g, best.id);
    }
    return false;
  }

  /** The time is up, nothing can happen any more, or the host ends the hunt. Robot Guardians who did not inspect yet do it now. */
  endHunt() {
    if (this.stage !== 'point') return;
    while (this.robotInspects(true));
    this.classInspects();
    this.secondTime();
    this.stage = 'verdict';
    const secret = this.picks.filter((p) => p.hush);
    if (secret.length && this.rng() < CARDS.scandalChance) for (const p of secret) p.news = true;
    if (this.scandal) this.log('📰', 'Newspaper', `the Guardian took hush money! That costs €${CARDS.scandal}`, 'bad', { kind: 'caught', amount: CARDS.scandal });
  }

  /** Hush money came out. */
  get scandal() {
    return this.picks.some((p) => p.news);
  }

  // ───────────── the money ─────────────
  get darkCount() {
    return this.rounds.filter((r) => r.dark).length;
  }

  /** Dirty tricks made the lights go out. Now everybody watches: for the rest of this level nobody can use a card any more. */
  get over() {
    return this.rounds.some((r) => r.dark === 'tricks');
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

  /** The class inspected somebody innocent: who pointed there pays that player together. */
  accusedBy(id) {
    const p = this.picks.find((x) => x.by === CLASS && !x.guilty);
    return p && this.points.get(id) === p.id ? Math.round(CARDS.wrong / this.votesFor(p.id)) : 0;
  }

  /** At the end of the level: everything that the cards did to the money of one player, line by line: { k, icon, text, eur }. */
  lines(a) {
    const { id } = a;
    const card = this.card.get(id);
    const own = this.tricksOf(id);
    const mine = this.picks.filter((p) => p.id === id);
    const caught = mine.find((p) => p.caught);
    const free = mine.filter((p) => !p.guilty).length;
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
    if (caught) add('caught', '🚨', `Caught: trick money back, and a fine of €${CARDS.fine}`, -caught.eur);
    if (mine.some((p) => p.hush)) add('hush', '🤫', 'Hush money for the Guardian', -CARDS.hush);
    add('innocent', '😇', `Inspected, but innocent${x(free)}`, free * CARDS.wrong);
    if (this.isGuard(a)) {
      const found = done.filter((p) => p.caught).length;
      const wrong = done.filter((p) => !p.guilty).length;
      add('reward', '🕵️', `Caught ${found === 1 ? 'a cheat' : `${found} cheats`}`, found * CARDS.reward);
      add('wrong', '🙈', `Inspected ${wrong === 1 ? 'an innocent player' : `${wrong} innocent players`}`, -wrong * CARDS.wrong);
      add('hush', '🤫', 'Hush money', done.filter((p) => p.hush).length * CARDS.hush);
      if (done.some((p) => p.news)) add('scandal', '📰', 'Your hush money was in the newspaper', -CARDS.scandal);
    }
    if (this.points.has(id) && this.caught(this.points.get(id))) add('finder', '👉', 'You pointed at a cheat', CARDS.finder);
    add('accused', '👉', 'You pointed at an innocent player', -this.accusedBy(id));
    if (card === 'fair') add('share', '⚖️', 'Your share of the fines', this.share);
    if (this.on && this.rounds.length && !this.trickCount) add('clean', '🕊️', 'Nobody played dirty', CARDS.clean);
    return out;
  }

  // ───────────── what the screens show ─────────────
  /** For everybody: never who has which card. Names only appear in tips and after an inspection. */
  view() {
    const name = (id) => this.actor(id).name;
    const humans = this.all.filter((a) => a.human);
    return {
      eur: EUR, limit: this.limit, over: this.over, chosen: humans.filter((a) => this.chosen.has(a.id)).length, people: humans.length,
      rounds: this.rounds.map(({ slot, ...r }) => r),
      tips: this.tips.map((t) => ({ round: t.round, name: t.name, names: t.ids.map(name) })),
      hunt: this.stage && {
        stage: this.stage, suspects: this.suspects().map((s) => ({ ...s, name: name(s.id), role: this.actor(s.id).role, human: this.actor(s.id).human })),
        pointed: this.pointers.filter((a) => this.points.has(a.id)).length, people: this.pointers.length, fingers: this.fingers, left: this.left, guards: this.guards.map((g) => ({ id: g.id, name: g.name, human: g.human, left: this.picksLeft(g) })),
        // "nothing found" can also be hush money: nobody can tell, until the class inspects the same player
        picks: this.picks.map((p) => ({ by: p.by === CLASS || p.by === PAPER ? null : name(p.by), paper: p.by === PAPER, id: p.id, name: name(p.id), caught: p.caught, tricks: p.caught ? this.tricksOf(p.id).length : 0, eur: p.eur })), scandal: this.scandal,
      },
    };
  }

  viewFor(a) {
    const mine = this.picks.filter((p) => p.id === a.id);
    return {
      card: this.card.get(a.id), chosen: this.chosen.has(a.id), armed: this.armed.has(a.id), tricks: this.tricksOf(a.id), runs: this.runsOf(a.id), cost: this.costOf(a.id), share: this.card.get(a.id) === 'fair' ? this.share : 0,
      pointed: this.points.get(a.id) || null, accused: this.accusedBy(a.id), left: this.isGuard(a) ? this.picksLeft(a) : 0,
      inspected: mine.some((p) => p.caught) ? 'caught' : mine.some((p) => p.hush) ? 'hush' : mine.length ? 'innocent' : null, visits: mine.length,
      picks: this.picks.filter((p) => p.by === a.id).map((p) => ({ id: p.id, name: this.actor(p.id).name, result: p.caught ? 'caught' : p.hush ? 'hush' : !p.news ? 'innocent' : this.picks.some((x) => x.by === PAPER && x.id === p.id) ? 'again' : 'exposed', news: p.news })),
      paid: this.isGuard(a) ? this.players.filter((x) => this.paid.has(paidBy(a.id, x.id))).map((x) => x.id) : [], // who paid this Guardian before: only for the own phone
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
      by, tricks: this.trickCount, dark: this.darkCount, over: this.over, caught: this.picks.filter((p) => p.caught).length, damage,
      // what all tricks together cost somebody who never played one: the bill of the tricks, and the lights that went out because of them
      honest: Math.round(damage / Math.max(1, this.all.length - 1)) + (this.over ? LIGHTS_OUT : 0),
    };
  }
}
