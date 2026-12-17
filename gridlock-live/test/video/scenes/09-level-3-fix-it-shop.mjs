// 09 - Level 3 walkthrough: The Fix-It Shop (host + Producer phone).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, gas, hostSend, freezeTimers, keepLive, quietTo, tapLevel, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];

export default {
  id: '09',
  slug: 'level-3-fix-it-shop',
  title: 'Level 3: The Fix-It Shop',
  subtitle: 'Weather radar, intraday brick trading, and pre-booked reserves',
  chip: 'Level 3 · The Fix-It Shop',
  next: 'Level 4: Master of the Grid',
  steps: 10,
  posterAt: 38,
  intro: 'Welcome to Level 3: The Fix-It Shop.',
  outro: 'That is Level 3. Up next is the grand finale: Level 4, Master of the Grid.',
  async run(d) {
    await d.layout([host(20, 66, 'big', 1, 'Game Master: the big screen'), phone('p1', 1500, 96, 0.9, 'Marit · Producer')]);
    let bots;
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
        const code = await d.hostCode();
        await quickJoin(d, 'p1', { code, name: 'Marit', role: 'PRODUCER' });
        await d.hideCoach('p1');
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Greta', 'HOUSEHOLD'], ['Femke', 'HOUSEHOLD'], ['Lotte', 'GUARDIAN']]);
        await rosterIs(d, 5);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        keepLive(d);
      },
    });

    await d.missionCard({
      kicker: 'Level 3 · The Fix-It Shop',
      title: 'Repair Broken Promises Before Delivery',
      goal: 'Fix **cracked bricks** cheaply and **pre-book reserves** before the live grid starts.',
      role: 'Producers buy missing bricks; Homes & spares **sell**; Guardian **pre-books** backup.',
      actions: 'Buy cheapest offers (**€30–€110**), list spare bricks, or pre-book vault crates (**€100**).',
      why: 'Fixing a hole now for **€60** avoids a **€190 penalty** — and stops a live blackout!',
      caption: 'Level 3 goal: **use the Weather Radar & Fix-It Bazaar** to fix problems before they hit the grid.',
      narration: 'Your goal is to repair broken weather promises before delivery. When the radar warns of a wind drop, Producers get cracked bricks. Buying a neighbour’s spare brick for sixty euros avoids a one hundred and ninety euro penalty, while the Guardian can pre-book reserves at one hundred euros.',
    });

    await tapLevel(d, 3, {
      caption: 'Level 3 · **The Fix-It Shop**. New toys: the **Weather Radar** and **Fix-It Bazaar**.',
      narration: 'Let us jump in and see how the Weather Radar and the Fix-It Bazaar work together.',
      pre: 800,
    });
    await d.tap('host', '#gl-modal-ok', { pre: 800 });
    await d.phase('BRIEF', { level: 3 });
    await d.beat(2);

    await d.caption('Planning and clearing set everyone\'s day-ahead promises.', {
      narration: 'First, players plan the day and clear the auction just like before. Producers also commit spare gas for emergencies.',
    });
    await quietTo(d, 'PLAN', 3);
    for (const n of ['Pieter', 'Greta', 'Femke']) plan(bots[n], ...SMART);
    await d.tap('p1', '[data-act="yard:autofit"]', { pre: 600 });
    const gasMorn = await d.phoneState('p1').then((s) => s.me.gas[1]);
    await d.frame('p1').evaluate((v) => window.GL.player.send({ t: 'gas', slot: 1, n: v }), Math.min(9, gasMorn + 2));
    for (const n of ['Pieter', 'Greta', 'Femke', 'Lotte']) lock(bots[n]);
    await d.tap('p1', '[data-act="lock"]', { pre: 600 });

    await quietTo(d, 'INTRADAY', 3);
    await d.until('host', () => !!document.querySelector('.hf-bz .hf-sw'), null, 8000);

    await d.caption('The **Weather Radar** warns: **wind drops to zero** this evening!', {
      narration: 'As the Fix-It Bazaar opens, the weather radar flashes a warning: wind drops to nothing in the evening.',
    });
    await d.beat(2);

    await d.caption('Wind Producers now have **cracked red bricks** — broken promises that cost **€190** if unfixed.', {
      narration: 'Because Marit promised wind bricks she can no longer deliver, cracked red cubes appear on her side of the table. Unfixed cracks cost one hundred and ninety euros each later.',
    });
    await d.spotArea('host', '.hf-bz .hf-cracks, .hf-bz', { ms: 2400, pad: 4 }).catch(() => {});

    bots.Femke.send({ t: 'list', slot: 3, price: 60 });
    bots.Greta.send({ t: 'list', slot: 3, price: 75 });
    bots.Pieter.send({ t: 'list', slot: 3, price: 90 });
    await sleep(1000);
    await d.caption('Sellers place spare bricks on the table for **€30–€110**.', {
      narration: 'Households offer battery bricks below the FlexCo robot price of one hundred and ten euros so producers pick them first.',
    });
    await d.spotArea('host', '.hf-bz .hf-of', { ms: 2200, pad: 4 }).catch(() => {});

    await d.until('p1', () => !!document.querySelector('.bz-stall.is-best .bz-buy'), null, 8000);
    await d.tap('p1', '.bz-stall.is-best .bz-buy', {
      caption: 'Marit buys the **cheapest** offer to repair her crack before delivery.',
      narration: 'Marit taps Buy on the cheapest offer. A coin flies across, SOLD slams down, and her broken promise is repaired.',
      pre: 800,
    });
    await d.tap('p1', '.bz-stall.is-best .bz-buy', { pre: 700 }).catch(() => {});

    bots.Lotte.send({ t: 'prebuy', slot: 1 });
    await d.caption('Meanwhile, the **Grid Guardian** can **pre-book reserve** at **€100** instead of **€150**.', {
      narration: 'At the same time, the Grid Guardian can pre-book backup reserves at a discount of one hundred euros per crate.',
    });
    await d.beat(1.8);

    await d.tap('host', '[data-act="next"]', {
      caption: 'Bazaar closes. Now the **live grid** tests what was left unfixed — and a secret **morning haze**!',
      narration: 'The Bazaar closes and the live grid starts. A surprise morning haze halves solar output without warning.',
      pre: 800,
    });
    await d.phase('LIVE', { level: 3 });
    await hostSend(d, { t: 'h:next' }); // slot 0 -> 1 (morning haze)
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 1 && window.GL.hostApp.H.pub.live.active);
    await d.until('p1', () => !!document.querySelector('[data-act="bazaar:assist"]'), null, 8000);
    await d.tap('p1', '[data-act="bazaar:assist"]', {
      caption: 'Marit taps **Ramp up gas +1** to cover the hazy morning shortage.',
      narration: 'Marit ramps up her spare gas to cover the hazy morning shortage and earns emergency regulation pay.',
      pre: 800,
    });
    await d.beat(1.8);

    await quietTo(d, 'RESULTS', 3);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('The **story card** reveals the real-world **Intraday Market**.', {
      narration: 'The Level 3 story card explains how the real intraday market lets companies fix forecast errors before the live grid feels them.',
    });
    await d.beat(5);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(2);
    await d.end();
  },
};
