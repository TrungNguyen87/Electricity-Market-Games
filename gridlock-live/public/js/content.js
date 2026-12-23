// All in-play wording lives here: friendly phase names, the mission of every role per level, the coach tips and the host's script.
// POLICY: no jargon while playing. The real-world names of the mechanisms are revealed AFTER the level, in js/host/reveal.js.
// test/jargon.test.js enforces this. The script is shown on the projector to the whole room, so it follows the same rule.
// Every amount in these texts is checked against server/rules.js by test/content.test.js.
(function () {
  const GL = (window.GL = window.GL || {});

  // phase key -> friendly label (keys are protocol values, labels are what players see)
  GL.PHASE = {
    LOBBY: 'Lobby',
    BRIEF: 'Briefing',
    PLAN: 'Plan the day',
    CLEARING: 'The bill',
    BID: 'Secret bids',
    LIVE: 'Keep the balance',
    TRADE: 'Fix-It Shop',
    RACE: 'Rush Hour',
    HUNT: 'The hunt',
    RESULTS: 'Level over',
    FINAL: 'Final',
  };

  // the same for the small label next to the clock
  GL.PHASE_SHORT = { PLAN: 'Plan', BID: 'Bids', LIVE: 'Balance', TRADE: 'Trade', RACE: 'Race' };

  // ── The levels in the order in which they are played (server: LEVELS in server/engine.js). Everything about a level is stored by its name ──
  GL.ORDER = ['market', 'auction', 'balance', 'trade', 'race'];
  GL.levelNo = (level) => GL.ORDER.indexOf(level) + 1; // the number that people see

  // ── The level card and the mission of every role: { goal, steps[], points } ──
  const helper = {
    goal: 'Use your few bricks at the moment when they bring you the most.',
    steps: [
      'You have 2 bricks in your battery, for the whole day. What you give now, you do not have tonight.',
      'There are only a few places. The price for your help goes up step by step: tap when it is good enough for you. Too many hands at one price? Then the dice decide.',
      'Do not wait too long: all places can be taken. And nobody knows when the peak comes. Then the race is over, and you get nothing.',
    ],
    points: 'Points: what you earn, compared with the others. As much as the average player = 70, half as much = 35.',
  };
  GL.LEVELS = {
    market: {
      name: 'The Sunny Bargain', about: 'the cheap hours', minutes: 12,
      intro: 'Every day, everybody plans the next day. You plan two days: a sunny one and a windy one.',
      toy: 'Four glass buckets',
      toyText: 'Night, Morning, Afternoon, Evening. The last brick that is needed sets the price for everybody.',
      HOUSEHOLD: {
        goal: 'Pay as little as possible for your power.',
        steps: ['Move your car, your laundry and your battery to the cheap parts of the day (green ▼), before those are full.', 'Never use more than 3 bricks at once, or the fuse switches your power off. A red flag 🚩 makes a part of the day €20 per brick more expensive.', 'Day 2 has other weather. Then your HEMS can help you: your Home Energy Management System.'],
        points: 'Points: how much you save compared with the old evening habit. 25% = 40 points, 55% = 60, 80% = 80.',
      },
      PRODUCER: {
        goal: 'Have your gas plant ready when the town needs it, and only then.',
        steps: ['Your sun and wind are always sold first. You decide how much gas stands ready.', 'A gas brick that is sold earns you €20 or more. A gas brick that nobody needs costs you €20.', 'Too little gas? Then power comes from abroad for €100. The homes keep changing their plans, so keep watching.'],
        points: 'Points: your good gas bricks (sold minus not used), compared with an equal share for every producer.',
      },
      GUARDIAN: {
        goal: 'Keep your flag on the busiest part of the day.',
        steps: ['You cannot switch anybody off. But where your flag stands, every brick costs €20 extra.', 'Look for the part of the day where the town uses the most power, and plant your flag there.', 'The crowd moves in seconds. Move your flag after it, again and again.'],
        points: 'Points: how long your flag was in the right place. 40% of the time = 40 points, 65% = 60, 90% = 80.',
        third: {
          goal: 'Help the two other Guardians to keep the flag on the busiest part of the day.',
          steps: ['There are two days, and every day one Guardian has the flag. So you have no flag in this level. From the next level on you have your own job.', 'Look for the part of the day where the town uses the most power, and tell it to the Guardian with the flag. All Guardians get the same points.', 'Watch who does strange things on day 2. In the hunt you can inspect somebody, just like the others.'],
        },
      },
    },
    auction: {
      name: 'The Blind Auction', about: 'secret bids', minutes: 12,
      intro: 'Three evenings. Everybody writes one number, in secret. The big screen shows nothing. Then all envelopes open together.',
      toy: 'The closed envelopes',
      toyText: 'The highest bids and the lowest prices find each other. Everybody else gets nothing.',
      HOUSEHOLD: {
        goal: 'Get a brick for your dinner, without paying more than you have to.',
        steps: ['Your phone shows a secret number: so much is dinner worth to you tonight. Show it to nobody.', 'Write how much you want to pay. Too low? Then another home gets the brick, and you stay hungry.', 'Who misses dinner needs it more the next evening: then it is worth €30 more to you.'],
        points: 'Points: 100, minus 2 for every euro per evening that you missed, compared with the best number.',
      },
      PRODUCER: {
        goal: 'Sell your gas power for a good price, without being too expensive.',
        steps: ['Your phone shows a secret number: so much does one brick cost you. Show it to nobody.', 'Write the lowest price that you want. Too high? Then another producer sells, and your plant stands still.', 'A plant that stood still is cold: the next evening every brick costs you €10 more.'],
        points: 'Points: 100, minus 2 for every euro per evening that you missed, compared with the best number.',
      },
      GUARDIAN: {
        goal: 'Let in as much cheap power from abroad as your cable can carry.',
        steps: ['You look after a cable to another country. There is much wind there this week, so power costs only €60 per brick.', 'How much can your cable carry tonight? Choose low, middle or high. Your weather station gives you a hint.', 'One brick too many costs €100, and everybody pays that together. Too few, and more homes stay hungry.'],
        points: 'Points: 100, minus 75 for every step that you were beside the right number, on average.',
      },
    },
    balance: {
      name: 'The Broken Promise', about: 'help, right now', minutes: 12,
      intro: 'A sale is a promise: this many bricks, in every part of the day. But today the weather does something else.',
      toy: 'The 50 Hz scale',
      toyText: 'What is made and what is used must be equal, every second. Too little: the needle drops. Too much: it rises.',
      HOUSEHOLD: {
        goal: 'Help the country, for a price that is good enough for you.',
        steps: ['Your phone shows your own price tag: so much does it cost you to give or to take one brick.', 'The help price goes up, step by step. Is it higher than your price tag? Then help! Everybody who helps gets the last price, so you lose nothing by joining early.', 'From the second part of the day you can also bet: where will the help price end? Right? Then you win €25.'],
        points: 'Points: how often you made the right choice. Who never helps gets no points.',
      },
      PRODUCER: {
        goal: 'Repair your broken promise in the cheapest way.',
        steps: ['First you choose, in secret: start your own gas for €90 per brick, or wait for help.', 'If you wait, you pay the help price for every brick that is still missing. That can be €60, or €120, and in an emergency more.', 'Your bill shows exactly what you pay for, and what every other choice would have cost.'],
        points: 'Points: 100, minus 1.5 for every euro per brick that the best choice was cheaper. Bad weather costs money, but no points.',
      },
      GUARDIAN: {
        goal: 'Get back to 50 Hz with the cheapest help.',
        steps: ['You have no power plant. You call for help, and every step you ask more expensive helpers.', 'Too fast: the help becomes expensive. Too slow: you need emergency power for €200 per brick.', 'No emergency power left? Then the lights go out, and everybody loses €100.'],
        points: 'Points: 100, minus 3 for every euro per brick that the help was too expensive, minus 10 when you were too slow, and minus 30 when the lights go out.',
      },
    },
    trade: {
      name: 'The Fix-It Shop', about: 'trade in time', minutes: 10,
      intro: 'The weather of today is different. But this time you see it coming, and you can repair a promise before it is urgent.',
      toy: 'The trading board',
      toyText: 'Put up what you want to sell or to buy. When two prices fit, there is a deal at once.',
      HOUSEHOLD: {
        goal: 'Buy cheap and sell expensive with your battery.',
        steps: ['Your battery holds 1 brick now, and has room for 1 more.', 'Buy when producers have too much, sell when they miss something.', 'What is in your battery at the end of the day is worth €40 per brick.'],
        points: 'Points: the money you earn. €10 = 40 points, €40 = 60, €80 = 80.',
      },
      PRODUCER: {
        goal: 'Repair your promise before the gate closes, cheaper than alone.',
        steps: ['Missing bricks? Buy them on the board, or start your own gas in time for €70.', 'Spare bricks? Sell them. When the gate is closed they are worth nothing.', 'Still missing when the gate closes: €200 per brick. The robot shop always has a brick for €120.'],
        points: 'Points: as expensive as doing it alone = 40, 25% cheaper = 60, 50% cheaper = 80.',
      },
      GUARDIAN: {
        goal: 'Be ready for surprises, for as little money as possible.',
        steps: ['Four sealed envelopes: 0, 1, 2 and 3 bricks will break down today. You do not know when.', 'Buy emergency bricks on the board before the gate closes. A brick that you need and do not have costs €200.', 'Every opened envelope tells you what can still come.'],
        points: 'Points: spend as little as you can. €900 = 40 points, €770 = 60, €650 = 80.',
      },
    },
    race: {
      name: 'Rush Hour', about: 'race for the cable', minutes: 11,
      intro: 'There is enough power in the country. But all power for our region goes through one cable, and that cable is full.',
      toy: 'The cable to our region',
      toyText: 'Too much demand, or too much sun and wind. A few of you can help. But who goes first?',
      HOUSEHOLD: helper,
      PRODUCER: helper,
      GUARDIAN: {
        goal: 'Get exactly enough help, so the cable stays cool.',
        steps: ['Before every race you see a forecast. You choose how many places you open. Your weather station tells you: more than the middle, or less. (It can also be exactly the middle.)', 'Every brick that is missing makes the cable hotter. Too hot? Then it switches itself off, and the lights go out.', 'Nobody comes? Then you can call the big factory, for €200 per brick. All help together is paid by everybody.'],
        points: 'Points: 100 when you always open exactly the right number of places. Every place too many or too few costs points, and every time the lights go out costs 20.',
      },
    },
  };

  // ── Money (BANK in server/rules.js): everybody starts with the same, and the richest player wins ──
  GL.MONEY = { start: 1000, perPoint: 5, missed: 30 };
  // What a brick costs, from cheap to expensive (The Sunny Bargain). Every price that somebody pays comes from the server.
  GL.COST = { solar: 0, wind: 10, gas: 90, import: 100 };

  // ── Who works against you? Every level has its own conflict: one line on the briefing ──
  const runner = 'Everybody who still has a brick. If you wait, the price goes up. If you wait too long, the places are gone.';
  GL.RIVALS = {
    market: {
      HOUSEHOLD: 'The other homes. If everybody picks the same cheap hour, it is not cheap any more.',
      PRODUCER: 'The other producers. The town needs only so much gas, and who starts too much cannot sell it.',
      GUARDIAN: 'The crowd. Wherever you plant your flag, it runs to the next cheap hour.',
    },
    auction: {
      HOUSEHOLD: 'The other homes. There is not enough for everybody, and you do not know what they write.',
      PRODUCER: 'The other producers. Who asks the least sells first, and you do not know what they ask.',
      GUARDIAN: 'The weather. It decides how much your cable can carry, and it does not tell you exactly.',
    },
    balance: {
      HOUSEHOLD: 'The other homes. As soon as enough bricks are found, the call stops. Who waited gets nothing.',
      PRODUCER: 'The other producers. If only you wait, help is cheap. If they all wait, it is very expensive.',
      GUARDIAN: 'Homes want a high price, producers want a low price, and the clock does not wait.',
    },
    trade: {
      HOUSEHOLD: 'The other batteries. One tap too late, and the best deal is gone.',
      PRODUCER: 'The other producers. When the weather is bad, all of you need the same bricks.',
      GUARDIAN: 'The producers. You buy your emergency bricks on the same board as they do.',
    },
    race: { HOUSEHOLD: runner, PRODUCER: runner, GUARDIAN: 'The helpers. They hope for a higher price, so they wait. And your cable gets hot.' },
  };

  // ── The secret cards (server/cards.js). E = pub.cards.eur, the amounts of the rules, so the texts are always right ──
  const air = { icon: '💨', name: 'Sell air', text: 'Sell 2 bricks that do not exist.' };
  const jam = { icon: '🚧', name: 'Fake traffic jam', text: 'Plan extra power for the full cable. Then get paid for taking it away again, at the best price of this part of the day.' };
  GL.TRICKS = {
    market: {
      HOUSEHOLD: { icon: '🪛', name: 'Turn back the meter', text: 'Your meter “forgets” 2 bricks at the highest price of the day.' },
      PRODUCER: { icon: '🔧', name: 'The “broken” plant', text: 'Say that your plant is broken, and secretly sell 2 bricks abroad for the highest price.' },
    },
    auction: {
      HOUSEHOLD: { icon: '🕶️', name: 'A look in the envelopes', text: 'Somebody at the auction tells you what the others wrote. That is worth the price of 2 bricks.' },
      PRODUCER: { icon: '🤝', name: 'The secret deal', text: 'Agree with another producer to keep a plant switched off, so the price goes up. That is worth the price of 2 bricks.' },
    },
    balance: {
      HOUSEHOLD: { icon: '👻', name: 'Ghost help', text: 'Get paid for 2 bricks of help that you never give.' },
      PRODUCER: { icon: '👻', name: 'Ghost bricks', text: 'Report 2 bricks more than you made, and get paid for them.' },
    },
    trade: { HOUSEHOLD: air, PRODUCER: air },
    race: { HOUSEHOLD: jam, PRODUCER: jam },
    GUARDIAN: { icon: '🤫', name: 'Hush money', text: 'You find a cheat? Then you keep quiet, for money.' },
  };
  /** A trick is worth two bricks. For which price, in a level where nobody knows it yet when you press the button? */
  GL.TRICK_PRICE = { auction: 'tonight’s price', balance: 'the help price', race: 'the best price' };
  GL.CARDS = {
    fair: { icon: '😇', name: 'Play fair', text: () => 'No tricks, no fine.', plus: (E) => `You share the fines of all cheats. Nobody plays dirty at all? Then everybody gets €${E.clean}.`, guard: (E) => `Every cheat you catch brings you €${E.reward}, and you share the fines.` },
    dirty: {
      icon: '😈', name: 'Play dirty',
      text: (E, trick) => trick.text,
      plus: (E) => `Caught? All that money back, and a fine of €${E.fine}.`,
      guard: (E) => `A cheat pays you €${E.hush}. It comes out one time in three, when the class looks there too, or when the same cheat pays you again. Then you pay €${E.scandal}.`,
    },
    generator: { icon: '🛢️', name: 'Bet on the dark', text: (E) => `Rent a generator, €${E.rent} per round.`, plus: (E) => `Lights out? You earn €${E.win}, and everybody else loses €${E.loss}.` },
  };

  // ── Why did the lights go out? r = the round (server/cards.js), limit = how many tricks the grid can take ──
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  GL.DARK = {
    tricks: { title: 'Too many dirty tricks', text: (r, limit) => `${many(r.count, 'dirty trick')} in one round. The grid can take ${limit}.` },
    power: { title: 'Not enough power', text: (r) => `${many(r.missing, 'brick')} missing. Too few homes helped, and the emergency power was used up.` },
    cable: { title: 'The cable got too hot', text: (r) => `${many(r.missing, 'brick')} of help missing in the last race. That was too much for our cable, and it switched itself off.` },
  };
  const LAST_ROUND = { market: 1, auction: 2, balance: 3, trade: 3, race: 2 }; // the first round is number 0
  /** After too many tricks the cards are over. What everybody has to know about that, or '' when this was the last round of the level anyway. */
  GL.afterDark = (pub, r) => (r.dark === 'tricks' && r.round < LAST_ROUND[pub.level] ? 'Now everybody watches: no more cards in this level.' : '');
  /** The rounds in which somebody could use a card: not the first one, which is clean, and none after too many tricks. */
  GL.cardRounds = (pub) => {
    const list = pub.cards.rounds.filter((r) => r.round > 0);
    const end = list.findIndex((r) => r.dark === 'tricks');
    return end < 0 ? list : list.slice(0, end + 1);
  };

  // ── Who does what: { k, icon, label, text }, on every briefing and next to the host's stage ──
  GL.WHO = {
    market: [
      { k: 'does', icon: '🏠', label: 'Choose when', text: 'Homes decide when they use power.' },
      { k: 'does', icon: '⚡', label: 'Make enough', text: 'Producers offer sun, wind and gas.' },
      { k: 'help', icon: '🛡️', label: 'Spreads the crowd', text: 'The Guardian makes busy hours more expensive.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody pays the price of the last brick.' },
    ],
    auction: [
      { k: 'does', icon: '🏠', label: 'Buy', text: 'Every home writes in secret what it wants to pay.' },
      { k: 'does', icon: '⚡', label: 'Sell', text: 'Every producer writes in secret what it asks.' },
      { k: 'resp', icon: '🛡️', label: 'Responsible', text: 'The Guardian, for the cables to other countries.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Only who gets a brick.' },
    ],
    balance: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Every producer, for its own promise.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes that shift their power, and gas plants.' },
      { k: 'does', icon: '🛡️', label: 'Keeps the balance', text: 'The Guardian finds the helpers.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'The producer who broke the promise.' },
    ],
    trade: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Every producer, until the gate closes.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes with a battery, and producers with spare bricks.' },
      { k: 'does', icon: '🛡️', label: 'Prepares', text: 'The Guardian buys emergency bricks in advance.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Who is short pays the seller, at a price they both like.' },
    ],
    race: [
      { k: 'resp', icon: '🛡️', label: 'Responsible', text: 'The Guardian, for the cable to our region.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Everybody in our region with a brick, or with room for one.' },
      { k: 'does', icon: '🏭', label: 'The last way out', text: 'A big factory that switches off a machine.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody together, with a grid fee.' },
    ],
  };

  // ── When does this happen? The problems in the order of a real day (the levels are in the order of learning) ──
  GL.WHEN = [
    { level: 'auction', icon: '✉️', when: 'Yesterday, 12:00', what: 'Buy and sell the power of today' },
    { level: 'market', icon: '🗓️', when: 'Yesterday, 13:00', what: 'The prices are known: make a plan' },
    { level: 'race', icon: '🔌', when: 'From then on', what: 'Does it fit through the cables?' },
    { level: 'trade', icon: '🤝', when: 'Until just before', what: 'Trade, and repair the plan' },
    { level: 'balance', icon: '⚖️', when: 'Right now', what: 'Keep the balance' },
  ];

  // ── Every level starts simple, and every round adds something. What is new in this round (never more than two things)? pub = the public state ──
  const first = (d, dir) => !d.days.slice(0, d.slot).some((x) => x && x.dir === dir); // The Broken Promise: this kind of trouble was not there yet
  const FRESH = {
    market: (pub) => (pub.dayNo && pub.phase === 'PLAN' ? 'Every home has a HEMS' : ''),
    auction: (pub, d) => ['', 'One price for everybody. And now there is a clock.', 'Nobody knows how hard the wind will blow. And homes also want a brick for the car.'][d.round],
    balance: (pub, d) => [d.slot === 1 && 'Homes can bet on the help price now.', d.slot && d.dir && first(d, d.dir) && (d.dir > 0 ? 'Now there is too much power.' : 'Now there is too little power.'), d.slot === 1 && d.max > 1 && `Every producer can repair up to ${bricksOf(d.max)} now.`,
      d.slot > 1 && !first(d, d.dir) && d.days.every((x) => x.need < d.need) && `The biggest problem of today, and ${d.emergencyLeft ? `only ${bricksOf(d.emergencyLeft)} of` : 'no'} emergency power${d.emergencyLeft < d.emergencyMax ? ' left' : ''}.`].filter(Boolean).slice(0, 2).join(' '),
    trade: (pub, d) => (d.open === 1 ? 'Two parts of the day are open now. And the forecast for the later one can still change.' : ''),
    race: (pub, d) => ['', 'The other way round: too much sun. And every missing brick makes the cable hotter.', 'A calm or a cold evening? Nobody knows. And there are four races.'][d.round],
  };
  const bricksOf = (n) => `${n} ${n === 1 ? 'brick' : 'bricks'}`;
  /** The Sunny Bargain: what day 1 leaves behind. One line for both screens; the phones say it in the tip of Spark. */
  GL.stays = (pub) => (pub.level === 'market' && pub.phase === 'PLAN' && pub.dayNo ? 'Day 2 starts where day 1 stopped: the plans, the gas and the flag.' : '');
  GL.fresh = (pub) => (FRESH[pub.level] && (pub.day || pub.level === 'market') ? FRESH[pub.level](pub, pub.day) : '');
  /** The Broken Promise: what the last part of the day left in the batteries, so what the homes want now. '' = nobody helped. short = one line for the big screen. */
  GL.carry = ({ carry: c, dir }, short = false) => {
    if (!c) return '';
    const [gave, one] = [c.dir < 0, c.homes === 1];
    const now = c.dir === dir ? `${one ? 'it wants' : 'they want'} more money` : `${one ? 'it helps' : 'they help'} for less money`;
    return `${c.homes} ${one ? 'home' : 'homes'} ${gave ? 'gave' : 'took'} a brick in the ${GL.SLOTS[c.slot]}${short ? '' : `. ${one ? 'Its battery is' : 'Their batteries are'} ${gave ? 'emptier' : 'fuller'}`}, so now ${now}.`;
  };
  /** Rush Hour: a cold or a calm evening. When everybody knows it, only the last race is left that feels it. After that, or in the dark, there is nothing to tell. */
  GL.evening = (day) => {
    if (!day.news || (day.stage === 'result' && (day.call.last || day.result.dark))) return null;
    const cold = day.news === 'cold';
    return { cold, icon: cold ? '❄️' : '🌙', title: `A ${cold ? 'cold' : 'calm'} evening!`, text: `${day.call.last ? 'This' : 'The last'} race needs ${cold ? 'more' : 'less'} help than usual.` };
  };

  /** Rush Hour: what is wrong with our cable? `rush` = give a brick. The other two = take one. */
  GL.TROUBLE = {
    rush: { icon: '🔌', face: '🏘️', name: 'too much demand', why: 'Everybody uses power at the same moment.' },
    sun: { icon: '☀️', face: '🌞', name: 'too much sun', why: 'There is more sun than our cable can take away.' },
    wind: { icon: '💨', face: '🌬️', name: 'too much wind', why: 'It is dark, but the wind is strong: more power than our cable can take away.' },
  };

  // ── "Before this": what the level before leaves behind for this one. The host can skip a level, so the text looks at what was really played ──
  const sold = (pub) => (pub.promise ? `${bricksOf(pub.promise.perSlot)} for every part of today, for about €${pub.promise.price} each` : 'power for every part of today');
  const BEFORE = {
    auction: (was) => (was === 'market' ? 'You could see every price while it was made. In a real auction nobody sees the bids of the others.' : ''),
    balance: (was, pub) => (was === 'auction' ? `You played only the evening. But there was an auction for the whole day: every producer has sold ${sold(pub)}.` : `Yesterday every producer sold ${sold(pub)}.`),
    trade: (was, pub) => {
      const r = pub.repair && pub.repair.balance;
      return was === 'balance' && r && r.bricks ? `Repairing a promise at the last minute cost €${Math.round(r.eur / r.bricks)} per brick. Can you do better now?` : `Yesterday every producer sold ${sold(pub)}.`;
    },
    race: (was) => (was === 'balance' || was === 'trade' ? 'The whole country had too little or too much power. Now the problem is only in our own region.' : was ? 'Everybody has bought the power for today. But does it also fit through our cable?' : ''),
  };
  /** The level that was played just before this one (of the levels that the host chose), or null. */
  GL.levelBefore = (pub) => { const l = pub.levels || GL.ORDER; return l[l.indexOf(pub.level) - 1] || null; };
  /** The levels with a result. In a short lesson, or when the bell rings, these are not all levels of today. */
  GL.played = (pub) => GL.ORDER.filter((l) => pub.players.some((p) => p.byLevel && p.byLevel[l]));
  GL.before = (pub) => (BEFORE[pub.level] ? BEFORE[pub.level](GL.levelBefore(pub), pub) : '');

  /**
   * The mission of this player: { goal, steps, points } of GL.LEVELS. The Sunny Bargain has two days and one flag, so a third Guardian never gets
   * the flag there. That one hears it before the level starts, and not in the middle of it.
   */
  GL.mission = (pub, me, level = pub.level) => {
    const M = GL.LEVELS[level][me.role];
    if (level !== 'market' || me.role !== 'GUARDIAN' || !pub.actors) return M;
    return pub.actors.filter((a) => a.role === 'GUARDIAN').findIndex((a) => a.id === me.id) < 2 ? M : { ...M, ...M.third };
  };

  // ── Spark, the coach on the phone: GL.COACH[level][role][phase]: a text, or (pub, me) => text. The other levels explain every step in the view itself. ──
  const ready = (me) => (me.past || []).slice(0, 1).reduce((n, day) => n + day.gas.reduce((a, b) => a + b, 0), 0); // the gas of a producer at the end of day 1
  GL.COACH = {
    market: {
      HOUSEHOLD: { PLAN: ['Pick a part of the day. Then tap the car, the washing machine or the battery switch. Green ▼ is cheap, until it is full!', 'Other weather! Yesterday’s plan is still in place. Change it, or let your HEMS do it.'] },
      PRODUCER: { PLAN: ['Press + where the town still needs gas. Too little: power comes from abroad for €100. Too much: you pay for bricks that nobody buys.',
        (pub, me) => (ready(me) ? `Other weather! Your ${bricksOf(ready(me))} of gas from yesterday still ${ready(me) === 1 ? 'stands' : 'stand'} ready. Take away what nobody needs now, and add gas where it is missing.` : 'Other weather, so the town needs other bricks. Look at all four parts of the day again.')] },
      GUARDIAN: { PLAN: ['Plant your flag on the busiest part of the day. Power costs €20 more per brick there, so the crowd moves away in seconds. Then move your flag after it, again and again.',
        (pub) => `${pub.days[0].flag === null ? 'Nobody planted a flag yesterday.' : `The flag starts where it stood yesterday: in the ${GL.SLOTS[pub.days[0].flag]}.`} Today every home has a HEMS that plans its power. They all like the same cheap hour, so move the flag after them!`] },
    },
  };

  // ── The host's script (side panel of the host screen): GL.SCRIPT[level][phase] ──
  const SOON = 'This race starts by itself in a few seconds. Do you want to talk first? Press Pause.';
  GL.SCRIPT = {
    // an extra line on the card of the game master: while everybody chooses a secret card, and just before the hunt
    CARDS: {
      bill: 'Secret cards! Everybody picks one on the phone: play fair, play dirty, or bet on the dark. Give them a minute. Nobody tells which one.',
      day2: 'No secret card yet? Pick one now. Day 1 was clean, but from now on tricks count.',
      brief: 'Secret cards! Everybody picks one on the phone, and nobody tells which one. The first round is clean.',
      first: 'No secret card yet? Pick one now. This round is still clean. From the next one on, tricks count.',
      hunt: 'Next is the hunt: who played dirty? Everybody needs the phone, and silence first.',
    },
    // instead of the normal text, with the result of a round where dirty tricks made the lights go out
    COLLAPSE: { title: 'The lights went out!', say: ['Too many of you played dirty at the same time. No trick paid, and everybody lost €100.', 'One cheat gets rich. When everybody cheats, everybody is poor.'], ask: 'Who thought: the others will play fair, so I can do it?', tip: 'Do not ask who did it. Ask what you could agree on together, and who would keep that promise.', more: 'From now on everybody watches. No more secret cards in this level.' },
    HUNT: {
      point: {
        title: 'The hunt',
        say: ['Somebody played dirty in this level, and all of you paid for it. Read the tips, and point at your suspect on your phone.', 'Guardians: first listen, then inspect. Who is caught pays back all the trick money, and a fine of €200.', 'One in three of you points at the same player? Then the class inspects that one too, also when a Guardian found “nothing”.'],
        ask: 'Who do you trust, and why?',
        tip: 'Let the suspects defend themselves aloud. They may lie! The hunt ends when all inspections are used and all fingers are up, or when the time is up.',
        free: 'No clock this first time. Let the suspects defend themselves aloud. They may lie! The hunt ends when all inspections are used and all fingers are up, or when you press the big button.',
      },
      verdict: { title: 'The verdict', say: ['Whoever played fair shares the fines.', '“Nothing found” does not always mean innocent: a Guardian can play dirty too, and keep quiet for money.'], ask: 'Was cheating worth it? And what if there were more inspectors?', tip: 'Look at your own phone: it tells you alone what happened to you.' },
    },
    LOBBY: {
      title: 'Open the room',
      say: ['Scan the code, type your name and pick a role. There is no wrong choice.', 'We play {levels}. Every level has its own problem, and somebody who has to solve it.'], // {levels}: see GL.fill
      ask: 'Who knows what one kilowatt-hour costs at home? And who has a contract with another price for every hour?',
      tip: 'The page does not open on a phone? Then the phone is on another network. You need at least four players. For a class of 30: 18 homes, 9 producers, 3 Guardians. Robots take the empty seats.',
    },
    market: {
      BRIEF: { say: ['Every day, everybody plans the next day. Homes choose when they use power. Producers decide how much gas stands ready. The Guardian makes the busiest part of the day more expensive.', 'The last brick that is needed sets the price for everybody.'], ask: 'Which part of a sunny day will be cheapest?', tip: 'Start when everybody has read the card on the phone. Day 1 is by hand. On day 2 the HEMS arrives, the Home Energy Management System.' },
      PLAN: [
        { title: 'Day 1: sunny, plan by hand', say: ['Look at the prices under the buckets. Sun and wind used up? Then a bucket is full, and one more brick costs everybody €90.', 'In the last 12 seconds (after the orange mark on the clock) nobody can make power more expensive any more.'], ask: 'What happens to the price when EVERYBODY goes to the afternoon?', tip: 'Point at a bucket when the price jumps and ask who did that. Time is up? You close the market with the big button.' },
        { title: 'Day 2: grey and windy, with HEMS', say: ['Other weather! Everything still stands as yesterday: the plans of the homes, the gas and the flag. And today that is expensive.', 'Every home may switch on its HEMS now: the Home Energy Management System. It keeps looking for the cheapest plan.'], ask: 'Every HEMS wants the cheapest hour. Is that a problem?', tip: 'Watch the news: the homes move one by one. A HEMS stays away from a bucket that is full, also when that bucket looks cheaper.' },
      ],
      CLEARING: [
        { title: 'Day 1 is sold', say: ['From cheap to expensive: sun, wind, gas, and power from abroad. The last brick sets the price for all bricks.'], ask: 'Who made gas in the evening? Who paid the gas price? Is that the same person?', tip: 'Ask a home that saved a lot what it did. Then go on to day 2.',
          // too many bricks in the night, the morning or the afternoon: that happens in three or four out of ten classes, and then the whole day is expensive
          full: { title: 'Day 1 is sold: one too many', say: ['From cheap to expensive: sun, wind, gas, and power from abroad. The last brick sets the price for all bricks.', 'In a cheap part of the day sun and wind were used up. A few bricks too many, and every brick there was expensive.'], ask: 'Everybody went where it was cheap. Who was one too many, and who paid for it?', tip: 'Nobody did this on purpose: for each home alone it was a good plan. Tomorrow the HEMS looks at the others too.' } },
        { title: 'Day 2 is sold', say: ['Other weather, other cheap hours. Compare with yesterday.'], ask: 'Who had less work today, and who still did it by hand?', tip: 'It was other weather, so you cannot simply compare the two days.' },
      ],
      RESULTS: { say: ['Using power at the right moment is cheaper for you, and it needs less gas.'], ask: 'You saw every price while it was made. What would you do if you could see nothing?', tip: 'Look at the money list together: who is the richest so far? Then the big button opens four short pages about real life.' },
    },
    auction: {
      BRIEF: { say: ['Everybody writes one number, in secret. Homes want a brick for dinner, producers sell bricks. Then we open all envelopes together.', 'Look at your own secret number, and do not show it to your neighbour.'], ask: 'Would you write what dinner is really worth to you? Or less?', tip: 'The first evening has no clock. While people write, the big screen shows no numbers, only who is still busy.' },
      BID: {
        write: [
          { title: 'Monday: everybody writes', say: ['Every pair makes its own price. The highest bid gets the cheapest brick, the next bid the next brick. Homes pay what they wrote, and producers get what they asked.', 'What is left in the middle goes to the trader.'], ask: 'How low do you dare to go?', tip: 'It is quiet now, and that is fine. Everybody ready? Then open the envelopes with the big button.' },
          { title: 'Tuesday: one price for everybody', say: ['A new rule. Everybody pays and gets the same price: the price where the two staircases meet.', 'Look at your number of yesterday. Is it still a good number?'], ask: 'What happens if you just write what it is really worth to you?', tip: 'Now the clock runs. Who missed dinner is hungrier today, and a plant that stood still is cold.' },
          { title: 'Wednesday: the wind', say: ['You sell now, but the wind comes later tonight. Every wind park makes 0, 1 or 2 bricks, and nobody knows which.', 'A brick that you sold and do not have costs you €100. And every home wants a second brick, for the car.'], ask: 'Producers: how much wind do you dare to sell?', tip: 'Give them a minute. The names of who is still writing are on this screen.' },
        ],
        open: [
          { title: 'The envelopes are open', say: ['Look at the two staircases. Inside: a brick. Outside: nothing.', 'The yellow part in the middle is the money for the trader.'], ask: 'Who paid the most, and who the least, for the same brick?', same: 'Who wrote too little? And who would have paid more?', tip: 'Ask somebody who just missed it: how many euros were you short? The phone tells it.' },
          { title: 'One price', say: ['Everybody inside pays the same price, also who wrote much more.', 'So your number only decides if you are in. The last ones decide the price.'], ask: 'You wrote much more than you pay. Was that a mistake?', tip: 'It was not. A home can simply write the real number: it never pays more than the price. Only the last producer who is in can make the price higher.' },
          { title: 'Sold. But will it blow?', say: ['The price is made, with the wind that the producers think they will have.', 'Now we wait for the real wind.'], ask: 'Who sold wind that may not come?', tip: 'Let the class guess first: 0, 1 or 2 bricks? Then press the big button.' },
        ],
        wind: { title: 'The wind has the last word', say: ['Who sold more than the wind brought, pays €100 for every missing brick. Who sold less, gets €20 for every brick that is left.'], ask: 'Would you sell the same amount of wind again tomorrow?', tip: 'Remember this moment: a sale is a promise, and the weather does not know about it.' },
      },
      RESULTS: { say: ['When you pay what you write, you have to guess. When everybody pays the same price, you can simply write what it is worth to you.'], ask: 'The auction is closed. What if the weather changes after that?', tip: 'First the big button shows how this works in real life.' },
    },
    balance: {
      BRIEF: { say: ['Yesterday the producers sold their power. That is a promise. Today the weather is different.', 'First every producer chooses: repair it myself, or wait for help? What is still missing, the Guardian finds with a price.'], ask: 'If the sun does not shine, is that the producer’s fault? And who should pay?', tip: 'The Night has no clock: you decide when it goes on. It counts, like all other parts of the day.' },
      LIVE: {
        own: { title: 'Step 1: repair it yourself, or wait?', say: ['Producers: own gas in a hurry costs €90 per brick, that is certain. Or you wait, and pay the help price. Nobody knows yet how high that will be.', 'Homes: look at your own price tag. So much does one brick of help cost you.'], ask: 'If everybody waits, what happens to the price?', tip: 'In the Night the plants can never solve everything, so there is always work for the homes. All choices are in? Then they are shown at once.' },
        many: { title: 'Step 1: switch off, or wait?', say: ['This time there is too much power. Producers: switching something off costs €50 per brick, that is certain. Or you wait, and pay a home to use it. Nobody knows yet for what price.', 'Homes: look at your own price tag. So much does it cost you to use one brick more now.'], ask: 'Why is too much power also a problem?', tip: 'The producers make too much, or the homes use too little: the needle goes up, and that is just as bad for all machines.' },
        // from the second part of the day on, instead of the line for the homes: too little power now, or too much
        later: { short: 'Homes: your battery remembers the last part of the day. Who gave a brick wants more money for the next one, and who took a brick wants less. And bet where the help price will end: a good bet brings €25.',
          long: 'Homes: your battery remembers the last part of the day. Who gave a brick has room now, and helps for less money. And bet where the help price will end: a good bet brings €25.', ask: 'Look at the price tags of the homes. What has changed since the last part of the day, and why?', tip: 'All choices and all bets are in? Then the choices are shown at once.' },
        help: { title: 'Step 2: the Guardian looks for help', say: ['Every home has its own price tag. The Guardian starts with the cheapest helpers, and goes up until there are enough.'], ask: 'Would you help now, or wait for a better price?', tip: 'Read the needle aloud. This step ends by itself at 50, when the last brick is there. Only press the big button when nobody helps any more.' },
        bill: { title: 'Step 3: the bill', say: ['Who broke the promise pays. Who helped gets the money. Everybody can see for what.'], ask: 'Who made the best choice this time, and why?', tip: 'Let one producer read the bill on the phone aloud, with the line “the best choice”. The game waits for you.' },
        calm: { title: 'In balance', say: ['One producer made too much, another one too little. Together it fits exactly, so nobody has to pay.'], ask: 'Would you rather be lucky together, or repair it alone?', tip: 'Nothing to do here. Go on with the big button.' },
      },
      RESULTS: { say: ['Nobody could do anything about the weather. But every promise had an owner, and every helper got paid.'], ask: 'What if you could have repaired it earlier, before it was urgent?', tip: 'First the big button shows how this works in real life.' },
    },
    trade: {
      BRIEF: { say: ['Same promises, same problem. But now you know it earlier, and you can trade with each other.', 'Every part of the day has a gate. When it closes, it is too late to repair.'],
        first: ['Yesterday the producers sold their power. That is a promise. But the weather has changed: some have too little now, others too much.', 'You know it early, so you can trade with each other. Every part of the day has a gate. When it closes, it is too late to repair.'], // instead of `say`, for a class that did not play The Broken Promise
        ask: 'Why would a spare brick be worth less, the closer the gate is?', tip: 'The Night has no clock. The board counts who has made an offer or a deal: is it nearly everybody? Then close the gate with the big button. It counts, like all other gates.' },
      TRADE: {
        title: 'Trade until the gate closes',
        say: ['Red bricks are missing, green bricks are spare. Find each other!', 'Best price first. At the same price: first come, first served.', 'After the orange mark on the clock it is too late to start a gas plant. Then only the board and the robot shop are left.'],
        ask: 'Who needs a brick, and who has one to spare?',
        news: 'The forecast has just changed. What will the price do now, and why?', // instead of `ask`, when there is news
        tip: 'Read the deals aloud. How many bricks will break down? That is in the envelopes at the bottom, and nobody knows it yet. So the Guardian buys some in advance.',
      },
      RESULTS: { say: ['A trade helps both sides: one gets rid of something, the other one needs it.'], ask: 'We have enough power now. But what if it cannot get to the right place?', tip: 'First the big button shows how this works in real life.' },
    },
    race: {
      BRIEF: { say: ['There is enough power in the country. But everything for our region goes through one cable, and that cable is full.', 'You have a few bricks for the whole day. What you give now, you do not have tonight.'], ask: 'Would you help in the morning, or keep your bricks for the evening?', tip: 'The first round is one race, to learn it. You start it with the big button. After that it goes fast.' },
      RACE: {
        forecast: [ // a text for every race: before the first one of a part of the day the game waits, before the others there are a few seconds
          [{ title: 'Before the race', say: ['The Guardian opens a few places. When the race starts, the price for your help goes up step by step. Is it good enough for you? Then tap, and you are in for that price.', 'Too many hands at one price? Then the dice decide, not the fastest finger.', 'But the peak can come at any moment. Then it is over, and who waited gets nothing.'], ask: 'How long do you dare to wait?', tip: 'Does everybody look at the phone? Then start the race with the big button.' }],
          [{ title: 'Too much sun', say: ['Now it is the other way round. Take a brick into your battery, and sell it this evening. At the first prices you pay for it, then it is free, and at the last prices you even get money.', 'And from now on the cable remembers every brick that is missing: it gets hotter.'], ask: 'How many bricks do we have together? And how many do we need tonight?', tip: 'Take your time: this race waits for the big button. The second one follows by itself.' },
            { title: 'The second race with sun', say: ['The same again, with new places. Is your battery full? Then you can only watch.'], ask: 'Who still has room in the battery?', tip: SOON }],
          [{ title: 'The evening', say: ['Everybody comes home, and everybody wants power. It can be a calm evening or a cold one. After two races you hear which one.', 'Too hot? Then the cable switches off, and the evening is over for everybody.'], ask: 'Who still has bricks? And who has nothing left?', tip: 'You start the first race with the big button, and the second one follows by itself. Then the game waits for you: the news of the evening comes. Do you want to talk in between? Press Pause.' },
            { title: 'The second race of the evening', say: ['New places, and the price starts low again. After this race everybody hears it: a calm evening, or a cold one.'], ask: 'How many bricks did the first race need? What does that tell you about this evening?', tip: SOON },
            { title: 'Suddenly too much wind', say: ['Now there is too much power again. Take a brick into your battery: in the last race you can sell it.'], ask: 'Who has an empty battery? This is your chance.', tip: SOON },
            { title: 'The last race', say: ['The last chance to sell a brick. What you still have after this race is worth only €40.'], ask: 'How hot is the cable? And how many bricks do we have together?', tip: SOON }],
        ],
        race: { title: 'The race is on!', say: ['Is the price good enough for you? Then tap. A moment later the places are given, and then the next price comes.'], ask: 'Who goes first?', tip: 'Say nothing now, and watch the faces.' },
        result: { title: 'Was it enough?', say: ['What was needed, minus what came: so many bricks are missing. From the second round on, every missing brick makes the cable hotter.'], ask: 'Who waited, and got more? Who waited, and got nothing?', tip: 'All places taken, and still not enough? Then ask the Guardian: why not more places? At the end of a round the game waits for you.' },
      },
      RESULTS: { say: ['A brick can be used only once. So the question is not if you help, but when.'], ask: 'When would you charge your car, if the cable in your street was full?', tip: 'First the big button shows how this works in real life.' },
    },
    FINAL: {
      title: 'The podium',
      say: ['Congratulate the winners.', 'Every problem had its own solution: {solved}.'],
      ask: 'Which role would you like to have in real life?',
      // instead of `ask`: which secret card paid best?
      best: {
        fair: 'Playing fair paid best. Why did it work out like that? And would you dare to cheat if we played again tomorrow?',
        dirty: 'Cheating paid best. Who paid for it? Which rule would you change: more inspectors, higher fines, or something else?',
        generator: 'Betting on the dark paid best. Is it all right to earn money when everybody else sits in the dark? Which rule would you change?',
      },
      tip: 'Keep it friendly: every card was part of the game. Is there time left? Then play one more level: everybody keeps the money. The big button starts a new game, with the same class or with another one.',
    },
  };
  // after the last level of today, instead of the normal tip
  GL.SCRIPT.LAST = 'After the four pages comes the podium. It shows the money and all secret cards of everybody. Say it now: cheating was part of the game.';
  /** About how many minutes a lesson with these levels takes: with talking, 5 minutes to come in, and the podium. pace = the speed of the clocks. */
  GL.minutes = (levels, pace = 1) => 5 * Math.round((8 + levels.reduce((n, l) => n + GL.LEVELS[l].minutes, 0) * (0.6 + 0.4 * pace)) / 5);

  // ── What the host can choose, on the big screen and on the screen of the game master ──
  GL.SETTINGS = {
    lessons: [['45 min', ['market', 'auction', 'race']], ['60 min', ['market', 'auction', 'trade', 'race']], ['All', GL.ORDER]], // see docs/tutorials/README.md
    speeds: [[1.5, 'Calm'], [1, 'Normal'], [0.7, 'Fast']],
    checks: [ // key, name, what it does, and only when this level is played today
      ['cards', '🃏 Secret cards', 'Play fair, play dirty, or bet on the dark'],
      ['allHomes', '🏠 Level 1: everybody has a home', 'Robots run the plants, so all learn the prices first', 'market'],
      ['auto', '⏩ Go on by itself', 'Off: every result waits until you go on'],
    ],
    robots: { HOUSEHOLD: ['cpuHousehold', 10], PRODUCER: ['cpuProducer', 10], GUARDIAN: ['cpuGuardian', 3] }, // extra robots, and the most
  };

  /** Fills in what depends on the levels of today: {levels} and {solved}. */
  const SOLVED = { market: 'another price for every part of the day', auction: 'secret bids for tomorrow', balance: 'a price for this moment', trade: 'a trade just before it is urgent', race: 'help for a full cable' };
  GL.fill = (text, pub) => {
    const played = pub.phase === 'FINAL' ? GL.played(pub) : [];
    const l = played.length ? played : pub.levels || GL.ORDER;
    const list = l.map((x) => SOLVED[x]);
    return text.replace('{levels}', l.length === 1 ? 'one short level' : `${['', '', 'two', 'three', 'four', 'five'][l.length]} short levels`).replace('{solved}', list.length > 1 ? `${list.slice(0, -1).join(', ')}, and ${list[list.length - 1]}` : list[0]);
  };
  // the titles with the number of the level
  for (const level of GL.ORDER) {
    const { BRIEF, RESULTS } = GL.SCRIPT[level];
    BRIEF.title = `Level ${GL.levelNo(level)} · ${GL.LEVELS[level].name}`;
    RESULTS.title = `After Level ${GL.levelNo(level)}`;
  }
})();
