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
    LIVE: 'Keep the balance',
    TRADE: 'Fix-It Shop',
    CABLE: 'Full cable',
    HUNT: 'The hunt',
    RESULTS: 'Level over',
    FINAL: 'Final',
  };

  // the same for the small label next to the clock
  GL.PHASE_SHORT = { PLAN: 'Plan', LIVE: 'Balance', TRADE: 'Trade', CABLE: 'Cable' };

  // ── The levels in the order in which they are played (server: LEVELS in server/engine.js). Everything about a level is stored by its name ──
  GL.ORDER = ['market', 'balance', 'trade', 'cable'];
  GL.levelNo = (level) => GL.ORDER.indexOf(level) + 1; // the number that people see

  // ── The level card and the mission of every role: { goal, steps[], points } ──
  const helper = {
    goal: 'Sell your help for a good price, without asking too much.',
    steps: [
      'Your phone shows how you can help on your side of the cable, and what that costs you.',
      'Write a secret price in your envelope. The cheapest offers win, and get exactly what they asked.',
      'Do not ask too much: a big factory always helps for €160 per pair. And everybody pays the bill together.',
    ],
    points: 'Points: chosen without a loss = 40, €25 profit = 60, €50 profit = 80.',
  };
  GL.LEVELS = {
    market: {
      name: 'The Sunny Bargain',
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
        points: 'Points: how long your flag was in the right place. 30% of the time = 40 points, 55% = 60, 80% = 80.',
      },
    },
    balance: {
      name: 'The Broken Promise',
      intro: 'Yesterday every producer sold the same number of bricks for every part of today. But today the weather does something else.',
      toy: 'The 50 Hz scale',
      toyText: 'What is made and what is used must be equal, every second. Too little: the needle drops. Too much: it rises.',
      HOUSEHOLD: {
        goal: 'Help the country, for a price that is good enough for you.',
        steps: ['First you bet: where will the help price end? Right? Then you win €25.', 'Then the help price goes up, step by step. Is it higher than your own price tag? Then help!', 'Everybody who helps gets the last price. So you lose nothing by joining early.'],
        points: 'Points: how often you made the right choice. Who never helps gets no points.',
      },
      PRODUCER: {
        goal: 'Repair your broken promise in the cheapest way.',
        steps: ['First you choose, in secret: start your own gas for €90 per brick, or wait for help.', 'If you wait, you pay the help price for every brick that is still missing. That can be €60, or €120, and in an emergency more.', 'Your bill shows exactly what you pay for, and what every other choice would have cost.'],
        points: 'Points: 100, minus 2 for every euro per brick that the best choice was cheaper. Bad weather costs money, but no points.',
      },
      GUARDIAN: {
        goal: 'Get back to 50 Hz with the cheapest help.',
        steps: ['You have no power plant. You call for help, and every step you ask more expensive helpers.', 'Too fast: the help becomes expensive. Too slow: you need emergency power for €200 per brick.', 'No emergency power left? Then the lights go out, and everybody loses €100.'],
        points: 'Points: 100, minus 2 for every euro per brick that the help was too expensive, minus 10 when you were too slow, and minus 30 when the lights go out.',
      },
    },
    trade: {
      name: 'The Fix-It Shop',
      intro: 'The same promises. But now you see the weather coming, and you can repair everything before it is urgent.',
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
    cable: {
      name: 'The Full Cable',
      intro: 'The country is in balance. But the cable between East and West is too small for all the plans.',
      toy: 'The East–West cable',
      toyText: 'Too full? Then it switches itself off. One player on each side has to change something: always in pairs, so the country stays in balance.',
      HOUSEHOLD: helper,
      PRODUCER: helper,
      GUARDIAN: {
        goal: 'Keep the cable on, for a fair price.',
        steps: ['Everybody gives you a secret offer. You buy pairs: one helper in the East and one in the West.', 'In one of the three rounds one brick more comes than forecast. Buy a spare pair, or take the risk?', 'Too expensive? You can say that once, and then everybody may lower the price. The factory always helps for €160 per pair.'],
        points: 'Points: 100, minus 50 when the cable switches off, 10 for every pair you did not need, and half a point for every euro above €100 for an average pair.',
      },
    },
  };

  // ── Money (BANK in server/rules.js): everybody starts with the same, and the richest player wins ──
  GL.MONEY = { start: 1000, perPoint: 5 };
  // What a brick costs, from cheap to expensive (The Sunny Bargain). Every price that somebody pays comes from the server.
  GL.COST = { solar: 0, wind: 10, gas: 90, import: 100 };

  // ── Who works against you? Every level has its own conflict: one line on the briefing ──
  const offers = 'Everybody on your side of the cable. The cheapest offers win, but they get exactly what they asked. How low do you go?';
  GL.RIVALS = {
    market: {
      HOUSEHOLD: 'The other homes. If everybody picks the same cheap hour, it is not cheap any more.',
      PRODUCER: 'The other producers. The town needs only so much gas, and who starts too much cannot sell it.',
      GUARDIAN: 'The crowd. Wherever you plant your flag, it runs to the next cheap hour.',
    },
    balance: {
      HOUSEHOLD: 'The other homes. As soon as enough bricks are found, the call stops. Who waited gets nothing.',
      PRODUCER: 'The other producers. If they all repair their own promise, help is cheap. If they all wait, it is very expensive.',
      GUARDIAN: 'Homes want a high price, producers want a low price, and the clock does not wait.',
    },
    trade: {
      HOUSEHOLD: 'The other batteries. One tap too late, and the best deal is gone.',
      PRODUCER: 'The other producers. When the weather changes, everybody needs the same bricks at the same moment.',
      GUARDIAN: 'The producers. You buy your emergency bricks on the same board as they do.',
    },
    cable: { HOUSEHOLD: offers, PRODUCER: offers, GUARDIAN: 'The helpers. They know that you need them, so they ask a lot.' },
  };

  // ── The secret cards (server/cards.js). E = pub.cards.eur, the amounts of the rules, so the texts are always right ──
  const air = { icon: '💨', name: 'Sell air', text: 'Sell 2 bricks that do not exist.' };
  const jam = { icon: '🚧', name: 'Fake traffic jam', text: 'Plan extra power for the full cable. Then get paid for taking it away again.' };
  GL.TRICKS = {
    market: {
      HOUSEHOLD: { icon: '🪛', name: 'Turn back the meter', text: 'Your meter “forgets” 2 bricks at the highest price of the day.' },
      PRODUCER: { icon: '🔧', name: 'The “broken” plant', text: 'Say that your plant is broken, and secretly sell 2 bricks abroad for the highest price.' },
    },
    balance: {
      HOUSEHOLD: { icon: '👻', name: 'Ghost help', text: 'Get paid for 2 bricks of help that you never give.' },
      PRODUCER: { icon: '👻', name: 'Ghost bricks', text: 'Report 2 bricks more than you made, and get paid for them.' },
    },
    trade: { HOUSEHOLD: air, PRODUCER: air },
    cable: { HOUSEHOLD: jam, PRODUCER: jam },
    GUARDIAN: { icon: '🤫', name: 'Hush money', text: 'You find a cheat? Then you keep quiet, for money.' },
  };
  GL.CARDS = {
    fair: { icon: '😇', name: 'Play fair', text: () => 'No tricks, no fine.', plus: (E) => `You share the fines of all cheats. Nobody plays dirty at all? Then everybody gets €${E.clean}.`, guard: (E) => `Every cheat you catch brings you €${E.reward}, and you share the fines.` },
    dirty: {
      icon: '😈', name: 'Play dirty',
      text: (E, trick) => trick.text,
      plus: (E) => `Caught? All that money back, and a fine of €${E.fine}.`,
      guard: (E) => `A cheat pays you €${E.hush}. It comes out one time in three, or when the class looks there too: −€${E.scandal}.`,
    },
    generator: { icon: '🛢️', name: 'Bet on the dark', text: (E) => `Rent a generator, €${E.rent} per round.`, plus: (E) => `Lights out? You earn €${E.win}, and everybody else loses €${E.loss}.` },
  };

  // ── Why did the lights go out? r = the round (server/cards.js), limit = how many tricks the grid can take ──
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  GL.DARK = {
    tricks: { title: 'Too many dirty tricks', text: (r, limit) => `${many(r.count, 'dirty trick')} in one round. The grid can take ${limit}.` },
    power: { title: 'Not enough power', text: (r) => `${many(r.missing, 'brick')} missing. Too few homes helped, and the emergency power was used up.` },
    cable: { title: 'The cable switched off', text: (r) => `It was too full. The Guardian bought ${many(r.missing, 'pair')} too few.` },
  };

  // ── Who does what: { k, icon, label, text }, on every briefing and next to the host's stage ──
  GL.WHO = {
    market: [
      { k: 'does', icon: '🏠', label: 'Choose when', text: 'Homes decide when they use power.' },
      { k: 'does', icon: '⚡', label: 'Make sure there is enough', text: 'Producers offer sun, wind and gas.' },
      { k: 'help', icon: '🛡️', label: 'Spreads the crowd', text: 'The Guardian makes the busiest part of the day more expensive.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody pays the price of the last brick.' },
    ],
    balance: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Every producer, for its own promise.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes that can use power later (or earlier), and gas plants.' },
      { k: 'does', icon: '🛡️', label: 'Keeps the balance', text: 'The Guardian finds the helpers.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'The producer who broke the promise.' },
    ],
    trade: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Every producer, until the gate closes.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes with a battery, and producers with spare bricks.' },
      { k: 'does', icon: '🛡️', label: 'Prepares', text: 'The Guardian buys emergency bricks in advance.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Who is short pays the seller, at a price they both like.' },
    ],
    cable: [
      { k: 'resp', icon: '🛡️', label: 'Responsible', text: 'The Guardian, for the cable.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes and producers, one on each side of the cable.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody together, with a grid fee.' },
    ],
  };

  // ── When does this happen? The four problems in the order of a real day (the levels are in the order of learning) ──
  GL.WHEN = [
    { level: 'market', icon: '🗓️', when: 'The day before', what: 'Everybody makes a plan' },
    { level: 'cable', icon: '🔌', when: 'The evening before', what: 'Does it fit through the cables?' },
    { level: 'trade', icon: '🤝', when: 'Until just before', what: 'Trade and repair the plan' },
    { level: 'balance', icon: '⚖️', when: 'Right now', what: 'Keep the balance' },
  ];

  // ── Spark, the coach on the phone: GL.COACH[level][role][phase]. The other levels explain every step in the view itself. ──
  GL.COACH = {
    market: {
      HOUSEHOLD: { PLAN: ['Pick a part of the day. Then tap the car, the washing machine or the battery switch. Green ▼ is cheap, until it is full!', 'New weather! Yesterday’s plan is still in place. Change it, or let your HEMS do it.'] },
      PRODUCER: { PLAN: ['Press + where the town still needs gas. Too little: power comes from abroad for €100. Too much: you pay for bricks that nobody buys.', 'New weather, other needs. Look at all four parts of the day again.'] },
      GUARDIAN: { PLAN: ['Plant your flag on the busiest part of the day. Power costs €20 more per brick there, so the crowd moves away in seconds. Then move your flag after it, again and again.', 'Today every home has a HEMS, a computer that plans its power. They all like the same cheap hour. Watch out!'] },
    },
  };

  // ── The host's script (side panel of the host screen): GL.SCRIPT[level][phase] ──
  GL.SCRIPT = {
    // an extra line on the card of the game master: while everybody chooses a secret card, and just before the hunt
    CARDS: {
      bill: 'Secret cards! Everybody picks one on the phone: play fair, play dirty, or bet on the dark. Give them a minute. Nobody tells which one.',
      day2: 'No secret card yet? Pick one now. Day 1 was clean, but from now on tricks count.',
      brief: 'Secret cards! Everybody picks one on the phone, and nobody tells which one. The first round is clean.',
      first: 'No secret card yet? Pick one now. This round is still clean. From the next one on, tricks count.',
      hunt: 'Next is the hunt: who played dirty? Everybody needs the phone, and silence first.',
    },
    // instead of the normal text, in the round after dirty tricks made the lights go out
    COLLAPSE: { title: 'The lights went out!', say: ['Too many of you played dirty at the same time. No trick paid, and everybody lost €100.', 'One cheat gets rich. When everybody cheats, everybody is poor.'], ask: 'Who thought: the others will play fair, so I can do it?', tip: 'Do not ask who did it. Ask what you could agree on together, and who would keep that promise.' },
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
      say: ['Scan the code, type your name and pick a role. There is no wrong choice.', 'We play four short levels. Every level has its own problem, and somebody who has to solve it.'],
      ask: 'Who knows what one kilowatt-hour costs at home? And who knows why that changes every hour?',
      tip: 'The page does not open on a phone? Then the phone is on another network. For a class of 30: 18 homes, 9 producers, 3 Guardians. Robots fill what is missing.',
    },
    market: {
      BRIEF: { say: ['Every day, everybody plans the next day. Homes choose when they use power. Producers decide how much gas stands ready. The Guardian makes the busiest part of the day more expensive.', 'The last brick that is needed sets the price for everybody.'], ask: 'Which part of a sunny day will be cheapest?', tip: 'Start when everybody has read the card on the phone. Day 1 is by hand. On day 2 the HEMS arrives, the Home Energy Management System.' },
      PLAN: [
        { title: 'Day 1: sunny, plan by hand', say: ['Look at the prices under the buckets. Sun and wind used up? Then a bucket is full, and one more brick costs everybody €90.', 'In the last 12 seconds (after the orange mark on the clock) nobody can make power more expensive any more.'], ask: 'What happens to the price when EVERYBODY goes to the afternoon?', tip: 'Point at a bucket when the price jumps and ask who did that. Time is up? You close the market with the big button.' },
        { title: 'Day 2: grey and windy, with HEMS', say: ['Other weather! Yesterday’s clever plan is still in place, and today it is expensive.', 'Every home may switch on its HEMS now: the Home Energy Management System. It keeps looking for the cheapest plan.'], ask: 'Every HEMS wants the cheapest hour. Is that a problem?', tip: 'Watch the HEMS messages in the news on the right: the homes move one by one. A HEMS stays away from a bucket that is full, also when that bucket looks cheaper.' },
      ],
      CLEARING: [
        { title: 'Day 1 is sold', say: ['From cheap to expensive: sun, wind, gas, and power from abroad. The last brick sets the price for all bricks.'], ask: 'Who made gas in the evening? Who paid the gas price? Is that the same person?', tip: 'Ask a home that saved a lot what it did. Then go on to day 2.' },
        { title: 'Day 2 is sold', say: ['Other weather, other cheap hours. Compare with yesterday.'], ask: 'Who had less work today, and who still did it by hand?', tip: 'It was other weather, so you cannot simply compare the two days.' },
      ],
      RESULTS: { say: ['Using power at the right moment is cheaper for you, and it needs less gas.'], ask: 'The weather was exactly as forecast. What if it is not?', tip: 'Look at the money list together: who is the richest so far? Then the big button opens four short pages about real life.' },
    },
    balance: {
      BRIEF: { say: ['Yesterday the producers sold their power. That is a promise. Today the weather is different.', 'First every producer chooses: repair it myself, or wait for help? What is still missing, the Guardian finds with a price.'], ask: 'If the sun does not shine, is that the producer’s fault? And who should pay?', tip: 'The Night has no clock: you decide when it goes on. It counts, like all other parts of the day.' },
      LIVE: {
        own: { title: 'Step 1: repair it yourself, or wait?', say: ['Producers: own gas in a hurry costs €90 per brick, that is certain. Or you wait, and pay the help price. Nobody knows yet how high that will be.', 'Homes: bet where the help price will end. A good bet brings €25.'], ask: 'If everybody waits, what happens to the price?', tip: 'All choices and all bets are in? Then the choices are shown at once.' },
        many: { title: 'Step 1: switch off, or wait?', say: ['This time there is too much power. Producers: switching something off costs €50 per brick, that is certain. Or you wait, and pay a home to use it. Nobody knows yet for what price.', 'Homes: bet where the help price will end. A good bet brings €25.'], ask: 'Why is too much power also a problem?', tip: 'The producers make too much, or the homes use too little: the needle goes up, and that is just as bad for all machines.' },
        help: { title: 'Step 2: the Guardian looks for help', say: ['Every home has its own price tag. The Guardian starts with the cheapest helpers, and goes up until there are enough.'], ask: 'Would you help now, or wait for a better price?', tip: 'Read the needle aloud. This step ends by itself at 50, when the last brick is there. Only press the big button when nobody helps any more.' },
        bill: { title: 'Step 3: the bill', say: ['Who broke the promise pays. Who helped gets the money. Everybody can see for what.'], ask: 'Who made the best choice this time, and why?', tip: 'Let one producer read the bill on the phone aloud, with the line “the best choice”. The game waits for you.' },
        calm: { title: 'In balance', say: ['One producer made too much, another one too little. Together it fits exactly, so nobody has to pay.'], ask: 'Would you rather be lucky together, or repair it alone?', tip: 'Nothing to do here. Go on with the big button.' },
      },
      RESULTS: { say: ['Nobody could do anything about the weather. But every promise had an owner, and every helper got paid.'], ask: 'What if you could have repaired it earlier, before it was urgent?', tip: 'That is what the Fix-It Shop is about. First the big button shows how this works in real life.' },
    },
    trade: {
      BRIEF: { say: ['Same promises, same problem. But now you know it earlier, and you can trade with each other.', 'Every part of the day has a gate. When it closes, it is too late to repair.'], ask: 'Why would a spare brick be worth less, the closer the gate is?', tip: 'The Night has no clock. The board counts who has made an offer or a deal: is it nearly everybody? Then close the gate with the big button. It counts, like all other gates.' },
      TRADE: {
        title: 'Trade until the gate closes',
        say: ['Red bricks are missing, green bricks are spare. Find each other!', 'Best price first. At the same price: first come, first served.', 'After the orange mark on the clock it is too late to start a gas plant. Then only the board and the robot shop are left.'],
        ask: 'Who needs a brick, and who has one to spare?',
        news: 'The forecast has just changed. What will the price do now, and why?', // instead of `ask`, when there is news
        tip: 'Read the deals aloud. How many bricks will break down? That is in the envelopes at the bottom, and nobody knows it yet. So the Guardian buys some in advance.',
      },
      RESULTS: { say: ['A trade helps both sides: one gets rid of something, the other one needs it.'], ask: 'We have enough power now. But what if it cannot get to the right place?', tip: 'That is what the Full Cable is about.' },
    },
    cable: {
      BRIEF: { say: ['There is enough power. But the cable between East and West is too small.', 'One helper on each side: together they take one brick off the cable, and the country stays in balance.'], ask: 'Why is one helper on one side not enough?', tip: 'The first round has no clock: you decide when it goes on. It counts, like the others.' },
      CABLE: {
        offer: { title: 'Write your price', say: ['Look at your own cost first. Then write your price. Keep it secret!', 'The cheapest offers win. And they get exactly what they asked.'], ask: 'What is a fair price for helping?', tip: 'Who is still writing? They are at the top of the list.' },
        buy: { title: 'The Guardian buys', say: ['One of the three rounds has one brick more than forecast. Nobody knows which one.'], ask: 'Would you buy a spare pair?', tip: 'Ask the Guardian to think aloud.' },
        lower: { title: 'Too expensive!', say: ['Everybody may lower the price once.'], ask: 'What if only one person could help? What would they ask?', tip: 'This is why it is good when many people can help.' },
        test: { title: 'The power flows', say: ['Did the Guardian buy enough?'], ask: 'Who pays for this in the end?', tip: 'Go on when everybody has seen the result.' },
      },
      RESULTS: { say: ['A full cable costs money: first for help, later for a thicker cable. All users pay that together.'], ask: 'When would you charge your car if the cable in your street was full?', tip: 'After the four pages comes the podium. It shows the money and all secret cards of everybody. Say it now: cheating was part of the game.' },
    },
    FINAL: {
      title: 'The podium',
      say: ['Congratulate the winners.', 'Four problems, four ways to solve them: a price for tomorrow, a price for this moment, a trade in between, and a pair for a full cable.'],
      ask: 'Which role would you like to have in real life?',
      // instead of `ask`: which secret card paid best?
      best: {
        fair: 'Playing fair paid best. Why did it work out like that? And would you dare to cheat if we played again tomorrow?',
        dirty: 'Cheating paid best. Who paid for it? Which rule would you change: more inspectors, higher fines, or something else?',
        generator: 'Betting on the dark paid best. Is it all right to earn money when everybody else sits in the dark? Which rule would you change?',
      },
      tip: 'Keep it friendly: every card was part of the game. The big button goes back to the lobby. Then you can change roles, and everybody starts again with €1,000.',
    },
  };
  // the titles with the number of the level
  for (const level of GL.ORDER) {
    const { BRIEF, RESULTS } = GL.SCRIPT[level];
    BRIEF.title = `Level ${GL.levelNo(level)} · ${GL.LEVELS[level].name}`;
    RESULTS.title = `After Level ${GL.levelNo(level)}`;
  }
})();
