// GridLock Live - every number of the game in one place. docs/ALGORITHMS.md explains where each one is used.
// One brick = one unit of energy in one part of the day. All money is whole euros, so players can check every sum in their heads.

export const SLOT_NAMES = ['Night', 'Morning', 'Afternoon', 'Evening'];
export const SLOT_ICONS = ['🌙', '🌅', '☀️', '🌆'];
export const TECHS = ['solar', 'wind', 'gas'];

// ── What things cost, the same in every level ──
export const COST = { solar: 0, wind: 10, gas: 90, import: 100 }; // the price each kind of brick asks for in the daily auction
export const GAS_FUEL = 70; // fuel for one gas brick
export const BATTERY_VALUE = 40; // what one brick in a home battery is worth to its owner (in the Fix-It Shop)
export const EMERGENCY_PRICE = 200; // the last way out, per brick: emergency power, or switching off by force
export const OFF_MS = 10000; // a phone without a connection is "off" after this long, not earlier: on a school Wi-Fi a line is often gone for a second

// ── The home ──
export const SOC_CAP = 2; // battery size (bricks)
export const BAT_START = SOC_CAP; // The Sunny Bargain: the battery is full at the beginning of the day
export const FUSE_MAX = 3; // bricks per part of the day through the Meterkast (3 x 25 A)
export const NAIVE = { ev: [3, 0], laundry: 3 }; // the old habit, "everything in the evening": loads [2, 1, 1, 3]
export const SMART = { ev: [2, 0], laundry: 1 }; // spread over the cheap hours of a sunny day: loads [2, 2, 2, 1]
export const CROWD = { ev: [2, 1], laundry: 2 }; // everything into the sunny afternoon: loads [1, 2, 3, 1]

// ── The Sunny Bargain: the daily auction, two days with different weather ──
export const STANDBY = 20; // per gas brick that was promised but not needed
/** Cheap bricks per home and part of the day. A home needs 5 bricks a day from the street (7 minus a full battery). */
export const WEATHER = [
  { id: 'sunny', icon: '☀️', name: 'Sunny', solar: [0, 1.2, 2, 0], wind: [2, 0.8, 0, 0.35] },
  { id: 'windy', icon: '💨', name: 'Grey and windy', solar: [0, 0, 1, 0], wind: [2.4, 1.6, 0, 0.35] },
];
export const GAS_PER_HOME = 3; // gas plants can always serve the full old habit
export const FLAG_FEE = 20; // the Guardian's flag: grid fee per brick in that part of the day, on top of the auction price
export const QUIET_MS = 12000; // in the last seconds of the planning nobody can make power more expensive, and the flag stays where it is
export const HEMS = {
  fromDay: 1, // the HEMS (Home Energy Management System) arrives on the second day (0 = first day)
  minGain: 10, // it only moves something if that saves at least this much ...
  gainPerMove: 5, // ... plus this for every move it already made today, so the town always calms down
  everyMs: 1200, // one home at a time looks again
  freezeMs: 4000, // no moves in the last seconds, so producers can react
};

// ── The promise of every producer, in the levels after the market ──
export const NORMAL_PRICE = 40; // what an average brick costs in the daily auction; also the price when nobody has to help
/**
 * How big promises and surprises are. A class with many homes per producer gets bigger surprises, so about the same share of the homes is
 * needed at every class size.
 *   k        scale: 1 when there are few homes per producer, 1.4 for the normal mix (two homes per producer)
 *   promise  bricks that every producer sold for every part of the day
 *   plant    bricks one producer can start (or switch off) per part of the day; together about as many as there are homes
 *   live / trade   the four surprises that EVERY producer gets in the Broken Promise / the Fix-It Shop, in a different order:
 *                  big surplus, small surplus, shortage, big shortage
 */
export function scaleOf(homes, producers) {
  const k = Math.max(1, (0.7 * homes) / producers);
  const r = Math.round;
  const [small, short, big] = [Math.max(1, r(0.5 * k)), -r(2 * k), -r(3 * k)];
  return { k, promise: Math.max(4, r(4 * k)), plant: r(k / 0.7), live: [Math.max(1, -r(2.86 * k) - small - short - big), small, short, big], trade: [r(3 * k), r(k), short, big] };
}
export const MIN_PLAYERS = 4; // with fewer people the host has to say that robots take the empty chairs
/** At least four homes (one per price tag of the Broken Promise) and two producers, and robots keep the two groups in proportion. */
export const minHomes = (producers) => Math.max(4, Math.ceil((producers * 2) / 3));
export const minProducers = (homes) => Math.max(2, Math.ceil(homes / 5));

// ── Money: the richest player wins ──
export const BANK = {
  start: 1000, // everybody starts with this
  perPoint: 5, // good work pays: €5 for every point, so €0 to €500 per level
  missed: 30, // points for a level that you missed, because you came later or because your phone was off: €150, less than nearly everybody who plays
};
export const LIGHTS_OUT = 100; // everybody loses this when the grid collapses, for whatever reason

// ── The secret cards (cards.js): fair, dirty or generator ──
export const CARDS = {
  fromRound: 1, // the first round of every level is clean
  limitShare: 0.2, // this many tricks per round, as a share of all homes and producers, is what the grid can take
  limitMin: 2,
  bricks: 2, // a trick is about this many bricks, at the price of the moment
  worthMin: 60, // what one trick brings always lies between these two amounts
  worthMax: 200,
  generator: 75, // rent for one round
  generatorWin: 100, // what it earns when the lights go out in that round (and its owner loses nothing)
  fine: 200, // caught: all trick money of this level back, and this on top
  reward: 50, // for the Guardian, per cheat that is caught
  wrong: 25, // an innocent player who gets inspected receives this from the Guardian (or from all who pointed there, when the class inspected). Half the reward: a Guardian finds a cheat about one time in three, and doing the job has to pay
  finder: 25, // for everybody who pointed at a cheat that is caught
  clean: 50, // for everybody, when nobody played a single trick
  hush: 200, // a Guardian with the dirty card asks this for keeping quiet
  scandal: 300, // ... and loses this when it comes out: always when the class inspects the same player, and otherwise by this chance
  scandalChance: 1 / 3,
  tipNames: [4, 5], // names in one tip, at least one of them did it: about one in five players, between these two numbers
  peoplePerPick: 12, // one inspection per level for every so many homes and producers
  afterCollapse: 2, // ... and this many times as many inspections when dirty tricks made the lights go out
  classShare: 1 / 3, // this share of all homes and producers points at the same player? Then the class inspects that one itself
  classMin: 2, // ... with at least this many fingers
  huntMs: 40000, // point at somebody, and inspect. The first hunt of a game has no clock: the host ends it
  listenMs: 12000, // before that a Guardian cannot inspect yet: first see who the others point at (earlier when everybody has pointed)
  classMs: 12000, // after the last inspection of a Guardian everybody has at least this long to point (again)
  darkMs: 5000, // extra time when "LIGHTS OUT!" still fills all screens at the start of the hunt
  verdictMs: 9000,
  robots: { dirty: 0.25, generator: 0.1, play: 0.6, afraid: 0.2, start: 0.5 }, // shares of the robots; chance that a dirty robot plays its trick, also when the last round was close to the limit; chance that a robot starts its generator
};

// ── The Broken Promise: live balance ──
export const BALANCE = {
  ownMs: 25000, // step 1: every producer chooses, the others bet on the help price (ends as soon as everybody is ready)
  betMs: 10000, // ... but when all producers have chosen, the others still get this long for their bet
  helpMs: 20000, // step 2: help wanted
  billMs: 15000, // step 3: the bill
  bet: 25, // for a good bet, straight into the bank
  // The help ladder: what a helper gets per brick, step by step. Every home has one of these as its own price tag. With too much power
  // homes TAKE a brick and get money for it: on the real market that is a price below zero.
  prices: { short: [60, 80, 100, 120], long: [20, 40, 60, 80] },
  gas: 90, // starting your own gas plant in a hurry, per brick (planned in time it is GAS_FUEL). Halfway the ladder, so it is a gamble
  off: 50, // switching off your own plant, per brick (lost income). Halfway the other ladder
  stepMs: 3500, // a robot Guardian moves the price this often
  slowMs: 10000, // ... and when a human Guardian does nothing for this long, the price moves by itself (much too slow for a storm)
  raiseMs: 2000, // every price stands at least this long, so people can react to it
};

// ── The Fix-It Shop: the trading day ──
export const TRADE = {
  firstMs: 50000, // the first gate (Night), when the host does not lead it by hand
  gateMs: 38000, // then one gate after the other
  gasMs: 12000, // a gas plant needs time to start: this long before the gate it is too late
  prices: [20, 40, 60, 80, 100], // what players can ask or offer, one tap each
  shop: 120, // the robot shop always has a brick for this price
  fee: EMERGENCY_PRICE, // per brick that is still missing when the gate closes: nobody can help any more
  emergency: EMERGENCY_PRICE, // per emergency brick that the Guardian did not buy in advance
  reserveMax: 3, // the most a sealed envelope can hold
  boardMax: 3, // orders of one player on the board, per part of the day and side
};

// ── The Blind Auction: three evenings ──
export const AUCTION = {
  writeMs: [60000, 45000, 60000], // time for the envelopes (the first evening has no clock when the host leads the game)
  openMs: 20000, // how long the open envelopes stay on the screens in a game that moves by itself
  windMs: 12000, // ... and the wind of the third evening
  step: 5,
  max: 200, // nobody can ask more
  // Everybody has a secret number. They are spread evenly over the group, so a class of six has the same auction as a class of thirty.
  dinner: [90, 180], // what one brick for dinner is worth to a home
  car: [60, 120], // ... and a brick for the car (third evening)
  gas: [50, 95], // what one brick of gas power costs a producer
  hungry: 30, // no dinner tonight? Then dinner is worth this much more tomorrow
  cold: 10, // the plant did not run? Then starting it costs this much more tomorrow
  supply: 0.8, // gas and the border cables together: this many bricks per home, in every class size
  abroad: 60, // a brick from another country
  room: 0.35, // ... of which about this many come over the border
  roomStep: 0.35, // the low and the high forecast lie this share of the middle away from it, at least one brick
  tooMany: 100, // per brick that was sold but does not fit on the cable. Everybody pays that together
  windMax: 2, // third evening: 0, 1 or 2 bricks of wind for every producer, with the same chance
  missing: COST.import, // per brick of wind that was sold and does not come
  spare: 20, // per brick of wind that comes and was not sold
};

// ── Rush Hour: the race for a place on the cable ──
const TAKE = [-40, -20, 0, 20, 40, 60]; // what you get for taking a brick, step by step. Below zero: you pay
export const RACE = {
  start: 2, // bricks in every battery at the beginning
  max: 3, // more does not fit
  keep: BATTERY_VALUE, // what a brick is worth that is still in the battery at the end
  // The three rounds. A call is RUSH (too much demand: give a brick), SUN or WIND (too much power: take a brick), and `share` = how many bricks, per home and producer.
  rounds: [
    { slot: 1, calls: [{ kind: 'rush', share: 0.4 }] },
    { slot: 2, calls: [{ kind: 'sun', share: 0.25 }, { kind: 'sun', share: 0.25 }] },
    { slot: 3, calls: [{ kind: 'rush', share: 0.6 }, { kind: 'rush', share: 0.6 }, { kind: 'wind', share: 0.25 }, { kind: 'rush', share: 0.6 }] },
  ],
  prices: { rush: [40, 60, 80, 100, 120, 140], sun: TAKE, wind: TAKE },
  peak: [0, 0, 0.2, 0.25, 0.33, 1], // the chance that the peak comes at the end of this step, and then the race is over
  width: 0.3, // how far the forecast can be wrong, as a share of the bricks (at least one)
  evening: [0.67, 1.33], // a calm or a cold evening: so many times the usual bricks in every RUSH of the evening
  news: 2, // after this many calls of the evening everybody knows which one it is
  heat: 0.3, // the cable can take so many missing bricks per home and producer, plus one. They add up from the second round on
  stepMs: [4000, 3000, 3000], // how long one price stands, per round
  tapMs: [2700, 2000, 2000], // ... of which this first part to tap. Then the places are given (more hands than places: the dice decide), and everybody sees who is in
  forecastMs: 13000, // before every race: how much is needed, and how many places does the Guardian open? The first race of every round waits for the host (without a host: twice this time)
  resultMs: 7000, // after a race. At the end of a round the host goes on
  factory: 200, // the big factory helps for this price per brick
  factoryCalls: 3, // ... so many times per level, all Guardians together (at least once each)
  factorySize: 12, // ... with one brick for every so many homes and producers
};

// ── Points: every level gives 0 to 100 points, and 40 / 60 / 80 points are 1 / 2 / 3 stars. `at` = the results that earn exactly
//    40, 60 and 80 points, `zero` = the result that earns nothing (see docs/ALGORITHMS.md for the simulations behind them). ──
export const GRADES = {
  market: {
    home: { zero: 0, at: [25, 55, 80] }, // % saved over both days compared with the old habit
    producer: { base: 1, passive: 30 }, // your gas bricks (sold minus idle) compared with an equal share for every producer; `base` is added on both sides, so a day without gas is not a disaster. Who never touched the plant gets `passive` at most
    guardian: { zero: 0, at: [40, 65, 90], near: 0.9, graceMs: 9000 }, // % of the time that the flag was on the busiest part of the day (90% as busy also counts; the first seconds do not count)
  },
  auction: {
    // 100 points minus the euros per evening that the best envelope would have earned more (with the envelopes of all the others). Who never writes anything gets `passive` at most
    home: { perEuro: 2, passive: 30 },
    producer: { perEuro: 2, passive: 30 },
    guardian: { off: 60, passive: 30 }, // minus 60 for every step away from the right room on the cable. Who follows the wind gets 80 on average: nobody can do better
  },
  balance: {
    producer: { perEuro: 1.5, noChoice: 50 }, // 100 points minus 1.5 per euro per brick that the best choice would have saved; not choosing counts as €50
    home: { lucky: 60 }, // % of right decisions; a home that could not win anything and did not lose anything gets this
    guardian: { perEuro: 3, slow: 10, blackout: 30, passive: 30 }, // 100 points minus 3 per euro per brick above the cheapest possible help, 10 every time the price had to move by itself, and 30 per blackout. Who never moved the price while it had to move gets `passive` at most
  },
  trade: {
    producer: { zero: -40, at: [0, 25, 50] }, // % cheaper than repairing alone (own gas and the robot shop)
    home: { zero: 0, at: [10, 40, 80] }, // euros earned by trading
    guardian: { zero: 1200, at: [900, 770, 650] }, // total spent on safety (lower is better)
  },
  race: {
    player: { average: 70, passive: 30 }, // the average player gets 70 points, who earns half of that gets half as many (100 at most). Who never helped gets `passive` at most
    guardian: { edge: 60, dark: 20, passive: 30 }, // 100 points for the right number of places, `edge` less when it is as far off as the edge of the forecast. 20 less every time the cable gets too hot
  },
};
