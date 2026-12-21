// All in-play wording lives here: friendly phase names, the facilitator script and the phone coach tips.
// POLICY (contract rule 11): zero jargon while playing. The real-world names of the mechanisms are revealed AFTER the
// level, in js/host/reveal.js (curtain-pull + concept cards) - never here. test/jargon.test.js enforces this.
// The facilitator card is shown on the projector to the whole room, so it follows the same rule.
(function () {
  const GL = (window.GL = window.GL || {});

  // phase key -> friendly label (keys are protocol values, labels are what players see)
  GL.PHASE = {
    LOBBY: 'Lobby',
    BRIEF: 'Briefing',
    PLAN: 'Plan the day',
    CLEARING: 'Market clears',
    INTRADAY: 'Fix-It Bazaar',
    GOPACS: 'Cable crunch',
    LIVE: 'Live grid',
    RESULTS: 'Day over',
    FINAL: 'Final',
  };

  // ── Facilitator script (host screen side panel) ──
  GL.SCRIPT = {
    LOBBY: {
      title: 'Open the room',
      say: ['Scan the QR code, type your name, and pick a role. There are no wrong choices.', 'We play four short levels. Each one adds exactly one new twist.'],
      ask: 'Who has ever looked at their electricity bill and wondered why it changes by the hour?',
      tip: 'Wait until everyone shows as connected (green dot). Click a role chip to re-balance the team. Aim for roughly 3 Households : 3 Producers : 1 Guardian.',
    },
    1: {
      BRIEF: { title: 'Level 1 · The Sunny Bargain', say: ['Today there is just one market: everybody plans the whole day before it starts. The weather forecast is perfect.', 'Households: drag your car and laundry to the cheapest time. Producers: add gas until the bucket reaches the demand line. Guardian: predict the most expensive time of day.'], ask: 'Which time of day do you think will be cheapest?', tip: 'Press START LEVEL when everyone has seen the briefing on their phone.' },
      PLAN: { title: 'Everyone plans at the same time', say: ['Watch the price tags above each bucket move while people change their plans - that is supply and demand happening live.'], ask: 'Households: what happens to the price if EVERYBODY moves to the afternoon?', tip: 'Point at the bucket whose price just jumped and ask who caused it. Use +30 s if people are still deciding.' },
      CLEARING: { title: 'The market clears', say: ['The cheapest bricks are used first. The last brick we need sets the price for EVERYBODY.', 'Solar has no fuel cost, so sunny hours are cheap. Gas sets the price when the sun and wind run out.'], ask: 'Why did the evening price jump? Who paid the gas price - only the person who used the gas?', tip: 'Households that shifted: ask them how much they saved. Producers: ask who over-committed gas (idle standby costs money).' },
      RESULTS: { title: 'Level 1 debrief', say: ['Shifting load to cheap hours saves money AND makes the system cheaper for everybody.'], ask: 'But what if the forecast is wrong? Next level: the cloud surprise.', tip: 'Celebrate the top stars. Press NEXT to move to Level 2.' },
    },
    2: {
      BRIEF: { title: 'Level 2 · The Cloud Surprise', say: ['New: the live grid. After the market, the real weather can differ from the forecast.', 'If you deliver less (or more) than you promised, you knock the grid out of balance - and you pay for it.'], ask: 'Who keeps the grid at exactly 50 Hz when the weather surprises us?', tip: 'Explain: Producers can only ramp up gas they committed. Households can use their home battery. The Guardian has expensive backup reserve.' },
      PLAN: { title: 'The day is prepared', say: ['HEMS prepared a fuse-safe day, keeping batteries full and spare gas available. Your decisions start on the live grid.'], ask: 'How could a battery or moving a load help if the weather changes?', tip: 'Close planning when ready. Keep the weather surprises secret.' },
      CLEARING: { title: 'Prices are fixed', say: ['Everyone now has a promise to deliver (or consume). The promise is locked in.'], ask: 'What could go wrong between now and delivery?', tip: 'Build suspense - next is the live grid.' },
      LIVE: { title: 'LIVE: keep it at 50 Hz', say: ['Watch the seesaw. Short = not enough supply, frequency drops. Long = too much, frequency rises.', 'Use batteries, move flexible loads or adjust generation. Balanced Morning lasts 8 seconds; other slots give at least 30 seconds. A blackout costs everyone.'], ask: 'What happens later if we move a load to another slot?', tip: 'Compare € rankings within each role; safety stars remain separate. Read the ticker aloud.' },
      RESULTS: { title: 'Level 2 debrief', say: ['The cloud cost the unlucky Producers a lot. Those who kept spare capacity or reacted fast earned money.'], ask: 'Is there a way to fix your promise BEFORE the live grid starts?', tip: 'That question sets up the Fix-It Bazaar in Level 3.' },
    },
    3: {
      BRIEF: { title: 'Level 3 · The Fix-It Shop', say: ['New: the Fix-It Bazaar. A weather radar warns you about problems hours ahead.', 'You can now trade bricks with each other to repair your promise before delivery.'], ask: 'Is it cheaper to buy a brick now, or to pay the penalty fee later?', tip: 'Producers with holes BUY. Producers with spare gas and Households with a battery SELL.' },
      PLAN: { title: 'Plan the day', say: ['Same as before. Remember: you can fix mistakes later at the Fix-It Bazaar - but it is cheaper to plan well.'], ask: 'Which slot will the radar warn about?', tip: 'Keep it short. The excitement comes at the Fix-It Bazaar.' },
      CLEARING: { title: 'Plan locked in', say: ['The radar update is coming in the next phase.'], ask: 'Who thinks their promise is safe?', tip: '' },
      INTRADAY: { title: 'FIX-IT BAZAAR: repair the blueprint', say: ['Red holes = bricks you promised but will not have. Buy a brick from someone else before the penalty fee hits.', 'Sellers: set a price LOWER than the penalty fee and LOWER than the FlexCo robot (€110) or nobody buys from you.'], ask: 'Why did a buyer pick one seller over another?', tip: 'Guardian: you can pre-book cheaper backup in the Spinning Reserve Vault (€100) before it is needed (€150 live).' },
      LIVE: { title: 'LIVE grid', say: ['A surprise the radar did NOT predict may still arrive - that is why we keep balancing in real time.'], ask: 'Which repair worked best: the Fix-It Bazaar or live help?', tip: '' },
      RESULTS: { title: 'Level 3 debrief', say: ['The Fix-It Bazaar lets players repair forecast mistakes before they hit the grid.'], ask: 'But what if the wires themselves are too small?', tip: 'Sets up Level 4.' },
    },
    4: {
      BRIEF: { title: 'Level 4 · Master of the Grid', say: ['Power cannot teleport. The East-West cable has a maximum size.', 'If everyone chases the cheap sunny hours in the East, the cable overloads.'], ask: 'How would you relieve a full cable without upsetting the national frequency?', tip: 'The Guardian posts a cable BOUNTY. A flexible asset in the exporting region soaks up power; one in the other region injects. Both are needed.' },
      PLAN: { title: 'Plan with a map in mind', say: ['Notice East and West badges on your phone. Where you live matters now.'], ask: 'Households: who is in the East and tempted by the sunny afternoon?', tip: '' },
      CLEARING: { title: 'Plan locked in', say: ['Prices are set nationally. The cable does not care about prices.'], ask: 'Will every promise fit through the cable?', tip: '' },
      INTRADAY: { title: 'Fix-It Bazaar', say: ['Fix any weather holes. Then we check the cable.'], ask: '', tip: 'Guardian: pre-book backup in the Spinning Reserve Vault now.' },
      GOPACS: { title: 'Cable crunch: the cable is overloaded!', say: ['Red cable = too many bricks. The Guardian sets a bounty; flexible players earn it by relieving BOTH ends.', 'If it is not solved the cable trips and exporting Producers lose bricks.'], ask: 'Why do we need a pair of actions - one in the East and one in the West?', tip: 'If the Guardian bounty is too low, nobody helps. A bounty of €80 or more gets the helper robots to finish the job.' },
      LIVE: { title: 'LIVE grid', say: ['A cable fix that finds no partner tilts the national seesaw!'], ask: '', tip: '' },
      RESULTS: { title: 'Level 4 debrief', say: ['Market prices, live balancing and local grid limits all interact. That is the Dutch electricity system.'], ask: 'What would you do differently on Monday morning at home?', tip: 'Press NEXT for the final podium.' },
    },
    FINAL: { title: 'Podium', say: ['Congratulate the winners of each role.', 'Key take-aways: price follows the last brick, flexibility is valuable, forecasts are wrong, and wires are limited.'], ask: 'What is the one thing you will remember?', tip: 'Use "Back to lobby" to play again with new roles.' },
  };

  // ── Phone coach bubbles (per role and phase) ──
  GL.COACH = {
    HOUSEHOLD: {
      BRIEF: 'You run a smart home: a car 🚗 (2 charges), laundry 🧺 and a battery 🔋. Your goal: the lowest bill.',
      PLAN: 'Pick a time of day, then tap the car, the washer or the battery switch. Green ▼ = cheap. Keep the Meterkast under 3 bricks!',
      CLEARING: 'Prices are locked. Check how much you saved compared with your old habit.',
      INTRADAY: 'Your battery 🔋 is worth money: sell a brick to a Producer who has a hole. Lower price = more likely to sell.',
      GOPACS: 'Cable full! The side that sends power soaks up a brick (charge); the other side injects one (discharge). Work as a pair and earn the bounty!',
      LIVE: 'The grid is out of balance! Tap the big button to help - first come, first paid.',
      RESULTS: 'Day over! Stars show how smart you were.',
    },
    PRODUCER: {
      BRIEF: 'You own solar ☀️, wind 🍃 and gas 🔥 plants. Renewables are free and always offered. You decide how much gas to commit.',
      PLAN: 'Pull the gas lever until the market is covered. Too little = expensive imports. Too much = idle standby cost.',
      CLEARING: 'See which of your bricks were accepted and at what price.',
      INTRADAY: 'Red holes are bricks you promised but will not have. Buy one before the penalty fee hits - or sell your spare for profit.',
      GOPACS: 'Cable overloaded! The sending side curtails (soak up). The other side injects gas. The Guardian pays a bounty.',
      LIVE: 'Short grid? Ramp up your committed spare gas to earn emergency pay. Long grid? Curtail surplus.',
      RESULTS: 'Day over! Did you keep the lights on and make a profit?',
    },
    GUARDIAN: {
      BRIEF: 'You guard 50 Hz. Reserves cost money, so use them wisely. In level 1 you predict prices.',
      PLAN: 'Level 1: predict which slot gets the highest price. Later levels: just get ready - the action starts after the market.',
      CLEARING: 'Prices are in. Were you right?',
      INTRADAY: 'Pre-book reserve now for €100 per brick - during the live grid it costs €150.',
      GOPACS: 'Set the cable bounty. Too low = nobody helps and the cable trips. Too high = you burn your budget.',
      LIVE: 'Watch the seesaw. Players may help - but if the Hz bar goes red, activate reserve!',
      RESULTS: 'Day over! Stable grid = stars.',
    },
  };
  GL.LEVEL2_BRIEF = {
    HOUSEHOLD: 'Your day is prepared. Use your battery and move flexible loads to help keep the grid at 50 Hz.',
    PRODUCER: 'Your gas is prepared. Ramp up spare gas or curtail surplus to help keep the grid at 50 Hz.',
    GUARDIAN: 'Watch the frequency. If the others cannot balance the grid, use your backup reserves.',
  };
})();
