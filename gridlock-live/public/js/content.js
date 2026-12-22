// All in-play wording lives here: friendly phase names, the mission of every role per level, the coach tips and the host's script.
// POLICY: no jargon while playing. The real-world names of the mechanisms are revealed AFTER the level, in js/host/reveal.js.
// test/jargon.test.js enforces this. The script is shown on the projector to the whole room, so it follows the same rule.
(function () {
  const GL = (window.GL = window.GL || {});

  // phase key -> friendly label (keys are protocol values, labels are what players see)
  GL.PHASE = {
    LOBBY: 'Lobby',
    BRIEF: 'Briefing',
    PLAN: 'Plan the day',
    CLEARING: 'Market clears',
    LIVE: 'Keep the balance',
    TRADE: 'Fix-It Shop',
    CABLE: 'Full cable',
    RESULTS: 'Level over',
    FINAL: 'Final',
  };

  // ── The level card and the mission of every role: { goal, steps[], points } ──
  const seller = {
    goal: 'Sell your help for a good price, without asking too much.',
    steps: [
      'Your phone shows what you can do on your side of the cable, and what that costs you.',
      'Write a secret price in your envelope. The cheapest offers win, and get exactly what they asked.',
      'Everybody pays the bill together. And when the cable trips, everybody loses €100.',
    ],
    points: 'Points: your profit, so your price minus your own cost.',
  };
  GL.LEVELS = {
    1: {
      name: 'The Sunny Bargain',
      intro: 'Every day, everybody plans the next day. You plan two days: a sunny one and a windy one.',
      toy: 'Four glass buckets',
      toyText: 'Night, Morning, Afternoon, Evening. The last brick that is needed sets the price for everybody.',
      HOUSEHOLD: {
        goal: 'Pay as little as possible for your power.',
        steps: ['Move your car, your laundry and your battery to the cheap parts of the day (green ▼).', 'Never use more than 3 bricks at once, or your fuse trips.', 'The second day has other weather. Then your autopilot can help you.'],
        points: 'Points: how much you save compared with the old evening habit.',
      },
      PRODUCER: {
        goal: 'Keep the lights on, without wasting gas.',
        steps: ['Your sun and wind are always sold first. You decide how much gas stands ready.', 'Too little gas: the town has to import for €100. Too much: €20 per brick, for nothing.', 'The homes keep changing their plans, so keep watching.'],
        points: 'Points: 100, minus 25 for every imported brick and 10 for every idle gas brick of your own.',
      },
      GUARDIAN: {
        goal: 'Make the busiest part of the day as small as possible.',
        steps: ['You cannot switch anybody off. You can only ask.', 'Plant your flag on the busiest part of the day. Every phone sees it.', 'Does the crowd move? Then move your flag too.'],
        points: 'Points: the smaller the busiest part of the day, the better.',
      },
    },
    2: {
      name: 'The Broken Promise',
      intro: 'Yesterday every producer sold the same number of bricks for every part of today. But today the weather does something else.',
      toy: 'The 50 Hz scale',
      toyText: 'What is made and what is used must be equal, every second. Too little: the needle drops. Too much: it rises.',
      HOUSEHOLD: {
        goal: 'Earn money by helping the country.',
        steps: ['Something is missing? Give a battery brick, or let your car wait. Too much power? Fill your battery or your car.', 'The price moves until enough people help. Everybody who helped gets the last price.', 'A battery brick is worth €40 to you, moving your car €20. Only help when you earn more.'],
        points: 'Points: what you earned, compared with the most one home could have earned.',
      },
      PRODUCER: {
        goal: 'Keep your promise, in the cheapest way.',
        steps: ['First you choose alone: repair it yourself (own gas €70 per brick), or wait for help.', 'If you wait, you pay the help price for every missing brick. That can be €40, or €200.', 'It is the weather, not your fault. But a promise is a promise. Your bill shows exactly what you paid for.'],
        points: 'Points: how close every choice was to the cheapest one. Bad weather costs money, but no points.',
      },
      GUARDIAN: {
        goal: 'Keep the balance, for a low price.',
        steps: ['You have no power plant. You find helpers by moving the help price.', 'Too fast: help gets expensive for everybody. Too slow: you need emergency power for €200.', 'No emergency power left? Then the lights go out, and everybody pays €100.'],
        points: 'Points: a low help price on average, minus 30 for every blackout.',
      },
    },
    3: {
      name: 'The Fix-It Shop',
      intro: 'The same promises, but now you see the weather coming. Repair everything by trading, before the gate closes.',
      toy: 'The trading board',
      toyText: 'Put up what you want to sell or to buy. When two prices fit, there is a deal at once.',
      HOUSEHOLD: {
        goal: 'Buy cheap and sell expensive with your battery.',
        steps: ['Your battery holds 1 brick now, and has room for 1 more.', 'Buy when producers have too much, sell when they miss something.', 'At the end of the day a brick in your battery is worth €40.'],
        points: 'Points: the euros you earned.',
      },
      PRODUCER: {
        goal: 'Repair your promise by trading. That is cheaper than doing it alone.',
        steps: ['Missing bricks: buy them on the board, or start your own gas for €70.', 'Spare bricks: sell them. After the gate they are worth nothing.', 'Still missing when the gate closes? €160 per brick. The robot shop always sells for €120.'],
        points: 'Points: how much cheaper you were than somebody who repairs everything alone.',
      },
      GUARDIAN: {
        goal: 'Be ready for surprises, for as little money as possible.',
        steps: ['Four sealed envelopes: 0, 1, 2 and 3 bricks will break down. You do not know when.', 'Buy emergency bricks on the board, before the gate closes. Too few? €200 for every brick that is needed.', 'Every opened envelope tells you what can still come.'],
        points: 'Points: the less you spend on safety, the better.',
      },
    },
    4: {
      name: 'The Full Cable',
      intro: 'The country is in balance. But the cable between East and West is too small for all the plans.',
      toy: 'The East–West cable',
      toyText: 'Too full? Then one player on each side has to change something. Always in pairs, so the country stays in balance.',
      HOUSEHOLD: seller,
      PRODUCER: seller,
      GUARDIAN: {
        goal: 'Keep the cable whole, for a fair price.',
        steps: ['Everybody gives you a secret offer. You buy pairs: one in the East and one in the West.', 'In one of the three rounds one brick more comes than forecast. Buy a spare pair, or take the risk?', 'Too expensive? You can say that once, and everybody may lower the price.'],
        points: 'Points: 100, minus 50 for every trip, 10 for every pair you did not need, and a bit for expensive pairs.',
      },
    },
  };

  // ── Who does what: { icon, who, what }, on every briefing and next to the host's stage ──
  GL.WHO = {
    1: [
      { k: 'does', icon: '🏠', label: 'Choose when', text: 'Homes decide when they use power.' },
      { k: 'does', icon: '⚡', label: 'Make sure there is enough', text: 'Producers offer sun, wind and gas.' },
      { k: 'does', icon: '🛡️', label: 'Warns', text: 'The Guardian may ask, but never force.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody pays the price of the last brick.' },
    ],
    2: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Producers, for their own promise.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes with a battery or a car, and producers with gas.' },
      { k: 'does', icon: '🛡️', label: 'Keeps the balance', text: 'The Guardian finds helpers with a price.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'The producer who did not keep the promise.' },
    ],
    3: [
      { k: 'resp', icon: '⚡', label: 'Responsible', text: 'Producers, before the gate closes.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes with a battery, and producers with spare bricks.' },
      { k: 'does', icon: '🛡️', label: 'Prepares', text: 'The Guardian buys emergency bricks in advance.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Who is short pays the seller, at a price they agree on.' },
    ],
    4: [
      { k: 'resp', icon: '🛡️', label: 'Responsible', text: 'The Guardian, for the cable.' },
      { k: 'help', icon: '🏠', label: 'Can help', text: 'Homes and producers on the right side of the cable.' },
      { k: 'pays', icon: '💶', label: 'Pays', text: 'Everybody together, with a grid fee.' },
    ],
  };

  // ── Spark, the coach on the phone: GL.COACH[level][role][phase]. Levels 2 to 4 explain every step in the view itself. ──
  GL.COACH = {
    1: {
      HOUSEHOLD: { PLAN: ['Pick a part of the day. Then tap the car, the washing machine or the battery switch. Green ▼ is cheap!', 'New weather! Yesterday’s plan is still in place. Change it, or let your autopilot do it.'] },
      PRODUCER: { PLAN: ['Pull the gas lever until the market is covered. Too little means expensive imports, too much is wasted.', 'New weather, other needs. Look at all four parts of the day again.'] },
      GUARDIAN: { PLAN: ['Plant your flag on the part of the day that gets too busy. You may ask, people decide for themselves.', 'Today homes have autopilots, and they all like the same cheap hour. Watch out!'] },
    },
  };

  // ── The host's script (side panel of the host screen): GL.SCRIPT[level][phase] ──
  GL.SCRIPT = {
    LOBBY: {
      title: 'Open the room',
      say: ['Scan the code, type your name and pick a role. There is no wrong choice.', 'We play four short levels. Every level has its own problem, and somebody who has to solve it.'],
      ask: 'Who knows what one kilowatt-hour costs at home? And who knows why that changes every hour?',
      tip: 'Click a role chip to balance the teams. Good for a class of 30: 18 homes, 9 producers, 3 Guardians. Robots fill what is missing.',
    },
    1: {
      BRIEF: { title: 'Level 1 · The Sunny Bargain', say: ['Every day, everybody plans the next day. Homes choose when they use power. Producers decide how much gas stands ready. The Guardian warns when it gets too busy.', 'The last brick that is needed sets the price for everybody.'], ask: 'Which part of a sunny day will be cheapest?', tip: 'Start when everybody has read the card on the phone. Day 1 is by hand, on day 2 the autopilot arrives.' },
      PLAN: [
        { title: 'Day 1: sunny, plan by hand', say: ['Look at the prices above the buckets. They move while people change their plans.'], ask: 'What happens to the price when EVERYBODY goes to the afternoon?', tip: 'Point at a bucket when the price jumps and ask who did that. Time is up? You close the market with the big button.' },
        { title: 'Day 2: grey and windy, with autopilot', say: ['Other weather! Yesterday’s clever plan is still in place, and today it is expensive.', 'Every home may switch on an autopilot now. It keeps looking for the cheapest plan.'], ask: 'All autopilots want the cheapest hour. Is that a problem?', tip: 'Watch the robots in the news on the right: they move in turns, and stop when moving is no longer worth it.' },
      ],
      CLEARING: [
        { title: 'Day 1 is sold', say: ['From cheap to expensive: sun, wind, gas, import. The last brick sets the price for all bricks.'], ask: 'Who made gas in the evening? Who paid the gas price? Is that the same person?', tip: 'Ask a home that saved a lot what it did. Then go on to day 2.' },
        { title: 'Day 2 is sold', say: ['Other weather, other cheap hours. Compare with yesterday.'], ask: 'Who did better: the autopilots or the people?', tip: 'Next are the results.' },
      ],
      RESULTS: { title: 'After Level 1', say: ['Using power at the right moment is cheaper for you, and it needs less gas.'], ask: 'The weather was exactly as forecast. What if it is not?', tip: 'Open the curtain to show how this works in real life. Then go on to Level 2.' },
    },
    2: {
      BRIEF: { title: 'Level 2 · The Broken Promise', say: ['Yesterday the producers sold their power. That is a promise. Today the weather is different.', 'First everybody repairs their own promise. What is still missing, the Guardian buys from helpers.'], ask: 'If the sun does not shine, is that the producer’s fault? And who should pay?', tip: 'The Night is a practice round without a clock: you decide when it goes on.' },
      LIVE: {
        own: { title: 'Step 1: everybody repairs their own promise', say: ['Producers: look at your bricks. Repair it yourself, or wait for help?'], ask: 'What would you do: a sure €70 now, or gamble on the help price?', tip: 'Helpers can already see what is coming.' },
        help: { title: 'Step 2: the Guardian looks for help', say: ['Helpers join when the price is good enough. Everybody who helped gets the last price.'], ask: 'Would you help now, or wait for a better price?', tip: 'Read the needle aloud. It is back at 50 when the last brick is there.' },
        bill: { title: 'Step 3: the bill', say: ['Who broke the promise pays the helpers. Everybody can see for what.'], ask: 'Who made the best choice this time, and why?', tip: 'Let one producer read the bill on the phone aloud.' },
      },
      RESULTS: { title: 'After Level 2', say: ['Nobody could do anything about the weather. But every promise had an owner, and every helper got paid.'], ask: 'What if you could have repaired it earlier, before it was urgent?', tip: 'That question is Level 3.' },
    },
    3: {
      BRIEF: { title: 'Level 3 · The Fix-It Shop', say: ['Same promises, same problem. But now you know it earlier, and you can trade with each other.', 'Every part of the day has a gate. When it closes, it is too late to repair.'], ask: 'Why would a spare brick be worth less, the closer the gate is?', tip: 'The Night is a practice round without a clock: close the gate with the big button when everybody has tried a deal.' },
      TRADE: { title: 'Trade until the gate closes', say: ['Red bricks are missing, green bricks are spare. Find each other!', 'Best price first. At the same price: first come, first served.'], ask: 'Why did the price of the Evening change after the news?', tip: 'Read the deals aloud. The Guardian buys too: ask how many bricks and why.' },
      RESULTS: { title: 'After Level 3', say: ['A trade helps both sides: one gets rid of something, the other one needs it.'], ask: 'We have enough power now. But what if it cannot get to the right place?', tip: 'That is Level 4.' },
    },
    4: {
      BRIEF: { title: 'Level 4 · The Full Cable', say: ['There is enough power. But the cable between East and West is too small.', 'One helper on each side: together they take one brick off the cable, and the country stays in balance.'], ask: 'Why is one helper on one side not enough?', tip: 'The first round is a practice round without a clock.' },
      CABLE: {
        offer: { title: 'Write your price', say: ['Look at your own cost first. Then write your price. Keep it secret!', 'The cheapest offers win. And they get exactly what they asked.'], ask: 'What is a fair price for helping?', tip: 'Wait until most envelopes are in.' },
        buy: { title: 'The Guardian buys', say: ['One of the three rounds has one brick more than forecast. Nobody knows which one.'], ask: 'Would you buy a spare pair?', tip: 'Ask the Guardian to think aloud.' },
        lower: { title: 'Too expensive!', say: ['Everybody may lower the price once.'], ask: 'What if only one person could help? What would they ask?', tip: 'This is why it helps when many people can help.' },
        test: { title: 'The power flows', say: ['Did the Guardian buy enough?'], ask: 'Who pays for this in the end?', tip: 'Go on when everybody has seen the result.' },
      },
      RESULTS: { title: 'After Level 4', say: ['A full cable costs money: first for help, later for a thicker cable. All users pay that together.'], ask: 'When would you charge your car if the cable in your street was full?', tip: 'Next is the podium.' },
    },
    FINAL: { title: 'The podium', say: ['Congratulate the winners.', 'Four problems, four ways to solve them: a price for tomorrow, a price for this moment, a trade in between, and a pair for a full cable.'], ask: 'Which role would you like to have in real life?', tip: 'You can play one level again, or go back to the lobby with new roles.' },
  };
})();
