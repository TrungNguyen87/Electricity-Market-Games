// 08 - Level 2 walkthrough: The Cloud Surprise (host + Guardian phone).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, gas, hostSend, freezeTimers, keepLive, quietTo, tapLevel, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];

export default {
  id: '08',
  slug: 'level-2-cloud-surprise',
  title: 'Level 2: The Cloud Surprise',
  subtitle: 'Keeping the live 50 Hz seesaw balanced during weather surprises',
  chip: 'Level 2 · The Cloud Surprise',
  next: 'Level 3: The Fix-It Shop',
  steps: 10,
  posterAt: 42,
  intro: 'Welcome to Level 2: The Cloud Surprise.',
  outro: 'That is Level 2. Next, Level 3 opens the Fix-It Shop so players can repair broken promises before delivery.',
  async run(d) {
    await d.layout([host(20, 66, 'big', 1, 'Game Master: the big screen'), phone('p1', 1500, 96, 0.9, 'Lotte · Grid Guardian')]);
    let bots;
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
        const code = await d.hostCode();
        await quickJoin(d, 'p1', { code, name: 'Lotte', role: 'GUARDIAN' });
        await d.hideCoach('p1');
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Greta', 'HOUSEHOLD'], ['Femke', 'HOUSEHOLD'], ['Daan', 'PRODUCER'], ['Marit', 'PRODUCER']]);
        await rosterIs(d, 6);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        keepLive(d);
      },
    });

    await d.missionCard({
      kicker: 'Level 2 · The Cloud Surprise',
      title: 'Survive Weather Surprises at 50.00 Hz',
      goal: 'Keep live frequency inside the **green zone** and prevent a ==€100 blackout==.',
      role: 'Everyone reacts **live**: Producers ramp, Homes use batteries, Guardian fires reserves.',
      actions: 'Commit **spare gas** ahead of time, then tap **Inject / Absorb** or **Reserve** live.',
      why: 'Real weather rarely matches the forecast — without **backup**, one storm blacks out the grid!',
      caption: 'Level 2 goal: **prepare backup in advance** so unexpected wind gusts and clouds never cause a blackout.',
      narration: 'Your goal is to survive unexpected weather shocks without a blackout. Producers should commit spare gas, Households should keep battery room, and the Grid Guardian guards the fifty hertz dial. Without backup, a sudden storm costs everyone a one hundred euro blackout fine.',
    });

    await tapLevel(d, 2, {
      caption: 'Level 2 · **The Cloud Surprise**. New toy: the **live 50 Hz grid**.',
      narration: 'Let us jump in. After the market clears, power is delivered slot by slot in real time on the fifty hertz seesaw.',
      pre: 800,
    });
    await d.tap('host', '#gl-modal-ok', { pre: 800 });
    await d.phase('BRIEF', { level: 2 });
    await d.beat(2);

    await d.tap('host', '[data-act="next"]', {
      caption: 'Producers commit **spare gas** in case the real weather surprises everyone.',
      narration: 'During planning, smart producers keep a little spare gas committed and households save battery bricks for live emergencies.',
      pre: 800,
    });
    await d.phase('PLAN', { level: 2 });
    for (const n of ['Pieter', 'Greta', 'Femke']) plan(bots[n], ...SMART);
    autofit(bots.Daan); autofit(bots.Marit);
    await sleep(700 * d.speed);
    for (const b of [bots.Daan, bots.Marit]) {
      const need = b.S.me.gas[2];
      gas(b, 2, Math.min(b.S.me.fleet.gas[2], need + 2));
    }
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await d.tap('p1', '[data-act="lock"]', { pre: 600 });

    await d.tap('host', '[data-act="next"]', {
      caption: 'The market clears. Next, all four slots play in **real time**.',
      narration: 'The market clears just like Level 1. Now press Continue to enter the live grid.',
      pre: 800,
    });
    await d.phase('CLEARING', { level: 2 });
    await d.beat(1.5);

    await d.tap('host', '[data-act="next"]', {
      caption: 'A **wind gust** hits at night! Too much power pushes frequency above **50 Hz**.',
      narration: 'Night begins with a surprise wind gust. Too much wind pushes the frequency above fifty hertz.',
      pre: 800,
    });
    await d.phase('LIVE', { level: 2 });
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 0 && window.GL.hostApp.H.pub.live.active);
    await d.beat(1.2);
    await d.caption('Helpers **soak up** the surplus and bring the needle back to green.', {
      narration: 'Producers curtail surplus and households soak up extra bricks, earning forty euros each while restoring fifty hertz.',
    });
    bots.Daan.send({ t: 'assist' });
    await sleep(800 * d.speed);
    bots.Pieter.send({ t: 'assist' });
    await d.beat(1.8);

    await hostSend(d, { t: 'h:next' }); // slot 1 (calm)
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 1);
    await sleep(700);
    await hostSend(d, { t: 'h:next' }); // slot 2 (storm cloud)
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 2 && window.GL.hostApp.H.pub.live.active);

    await d.caption('In the Afternoon, a **storm cloud** slashes solar power! Frequency falls toward **red**.', {
      narration: 'Now the Afternoon storm cloud hits! Solar output drops sharply and the frequency needle plunges toward the red blackout zone.',
    });
    await d.spotArea('host', '.hb-right', { ms: 2600, pad: 6 });

    await d.caption('Households and Producers **inject bricks** to fight the drop.', {
      narration: 'Households discharge their batteries and producers ramp up spare gas, flying helper badges onto the seesaw.',
    });
    for (const b of [bots.Daan, bots.Pieter, bots.Greta]) { b.send({ t: 'assist' }); await sleep(850 * d.speed); }

    await d.tap('p1', '[data-act="desk:reserve"][data-dir="up"]', {
      caption: 'Still short? The **Grid Guardian** fires **Upward Reserve** (€150) to restore **50.00 Hz**.',
      narration: 'The Grid Guardian steps in as the last line of defense, tapping Upward Reserve at one hundred and fifty euros until fifty hertz is restored.',
      pre: 800,
    });
    for (let i = 0; i < 4; i++) {
      const res = await d.hostPub();
      if (!res.live || Math.abs(res.live.res) < 1) break;
      await d.tap('p1', '[data-act="desk:reserve"][data-dir="up"]', { pre: 500 }).catch(() => {});
    }
    await d.beat(2);

    await quietTo(d, 'RESULTS', 2);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('The **curtain-pull card** explains real-time balancing and imbalance fees.', {
      narration: 'The Level 2 story card reveals how real-time balancing works on the national grid.',
    });
    await d.beat(5);
    await d.tap('host', '#rv-ov .rv-ok', {
      caption: 'Press **Got it** to check stars and euros for Level 2.',
      narration: 'Tap Got it to review the leaderboard before moving to Level 3.',
      pre: 800,
    });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(2);
    await d.end();
  },
};
