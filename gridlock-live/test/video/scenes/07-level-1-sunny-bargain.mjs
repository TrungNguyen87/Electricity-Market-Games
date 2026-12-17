// 07 - Level 1 walkthrough: The Sunny Bargain (host + Household phone).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, hostSend, freezeTimers, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];

export default {
  id: '07',
  slug: 'level-1-sunny-bargain',
  title: 'Level 1: The Sunny Bargain',
  subtitle: 'The daily price auction and merit-order pricing',
  chip: 'Level 1 · The Sunny Bargain',
  next: 'Level 2: The Cloud Surprise',
  steps: 9,
  posterAt: 36,
  intro: 'Welcome to Level 1: The Sunny Bargain.',
  outro: 'That completes Level 1. Next up is Level 2, where real-world weather brings surprises to the live grid.',
  async run(d) {
    await d.layout([host(20, 66, 'big', 1, 'Game Master: the big screen'), phone('p1', 1500, 96, 0.9, 'Sanne · Household')]);
    let bots;
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
        const code = await d.hostCode();
        await quickJoin(d, 'p1', { code, name: 'Sanne', role: 'HOUSEHOLD' });
        await d.hideCoach('p1');
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Greta', 'HOUSEHOLD'], ['Daan', 'PRODUCER'], ['Marit', 'PRODUCER'], ['Lotte', 'GUARDIAN']]);
        await rosterIs(d, 6);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:setting', key: 'planSec', value: 120 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        await sleep(600);
      },
    });

    await d.missionCard({
      kicker: 'Level 1 · The Sunny Bargain',
      title: 'Beat the Evening Peak Without Crowding the Sun',
      goal: 'Homes cut their bill; Producers avoid **€100 imports**; Guardian **guesses the peak**.',
      role: 'Everyone plans **day-ahead**: shift loads, switch on gas, or predict the dearest hour.',
      actions: 'Move EV & laundry out of Evening, use your **battery**, and watch live towers.',
      why: 'If **everybody** moves to sunny Afternoon, solar runs out and Afternoon jumps to ==€90 gas==!',
      caption: 'Level 1 goal: **escape the €90 evening** without creating a brand-new €90 spike at noon!',
      narration: 'Here is your goal. Households lower their bill, Producers match demand with gas to avoid one hundred euro imports, and the Guardian predicts the peak. Watch closely: if everybody rushes into the sunny afternoon, free solar runs out and the afternoon spikes to ninety euros.',
    });

    await d.tap('host', '[data-act="next"]', {
      caption: 'Level 1 · **The Sunny Bargain**. Only one market exists today: the **daily price auction**.',
      narration: 'The Game Master starts planning. Only one market runs today: the daily price auction, with a perfect weather forecast.',
      pre: 900,
    });
    await d.phase('PLAN', { level: 1 });

    await d.tap('p1', '[data-act="house:slot"][data-slot="3"]', {
      caption: 'Evening starts expensive. **Households** move loads to sunny hours.',
      narration: 'Evening starts out expensive because everyone usually charges there. Sanne checks the evening price, then switches to the sunny afternoon.',
      pre: 800,
    });
    await d.tap('p1', '[data-act="house:slot"][data-slot="2"]', { pre: 600 });
    await d.tap('p1', '[data-act="house:ev"]', { pre: 700 });
    await d.tap('p1', '[data-act="house:evMove"][data-from="3"]', {
      caption: 'Moving all EVs & laundry to **Afternoon** crowds out solar and spikes the price!',
      narration: 'Look at what happens when Sanne, Pieter, and Greta all move their car and laundry into Afternoon: Evening drops, but Afternoon runs out of free solar and jumps to ninety euros!',
      pre: 700,
    });
    await d.tap('p1', '[data-act="house:laundry"]', { pre: 700 });
    plan(bots.Pieter, ...SMART);
    plan(bots.Greta, ...SMART);
    await sleep(900 * d.speed);
    autofit(bots.Daan);
    autofit(bots.Marit);
    await sleep(900 * d.speed);

    await d.tap('p1', '[data-act="house:slot"][data-slot="3"]', { pre: 600 });
    await d.tap('p1', '[data-act="house:bat"][data-v="-1"]', {
      caption: 'Use the **home battery** in the evening to avoid high prices, then **lock in**.',
      narration: 'In the evening, Sanne flips her battery switch up to discharge stored energy instead of buying expensive grid bricks.',
      pre: 800,
    });
    bots.Lotte.send({ t: 'predict', slot: 3 });
    for (const n of ['Pieter', 'Greta', 'Daan', 'Marit', 'Lotte']) lock(bots[n]);
    await d.tap('p1', '[data-act="lock"]', {
      caption: 'Every player locks in their plan for the day.',
      narration: 'Once everyone is happy with their plan, they lock in and the Game Master closes planning.',
      pre: 700,
    });
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));

    await d.tap('host', '[data-act="next"]', {
      caption: 'The **market clears**: sun and wind pour in first, then gas if needed.',
      narration: 'Now the market clears. Solar at zero euros and wind at ten euros pour into the glass towers first, followed by gas.',
      pre: 900,
    });
    await d.phase('CLEARING', { level: 1 });
    await d.beat(7);
    await d.caption('The **last brick needed** sets the clearing price for **everybody** in that slot.', {
      narration: 'The white demand waterline drops onto each tower. The last brick needed sets the single clearing price paid by everyone in that hour.',
    });
    await d.spotArea('host', '.hb-left', { ms: 2800, pad: 4 });

    await d.tap('host', '[data-act="next"]', {
      caption: 'Press **Continue** to reveal the story card and Level 1 scores.',
      narration: 'Press Continue to see the results.',
      pre: 800,
    });
    await d.phase('RESULTS', { level: 1 });
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.beat(5);

    await d.tap('host', '#rv-ov .rv-ok', {
      caption: 'The **story card** names **merit-order pricing**; the leaderboard ranks stars and euros.',
      narration: 'The story card pulls back the curtain on merit-order pricing. Tap Got it to review the stars and euros on the leaderboard.',
      pre: 800,
    });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(2.5);
    await d.end();
  },
};
