// 03 - The Household board (phone big, host small): tabs, car, washer, Meterkast, fuse trip, battery, HEMS, bill.
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, lock, autofit, hostSend, freezeTimers, sleep } from '../kit.mjs';
import { sendHems } from '../bots.mjs';

export default {
  id: '03',
  slug: 'household',
  title: 'Household',
  subtitle: 'Plan a smart home and keep the fuse happy',
  chip: 'Tutorial 03 · Household',
  next: 'Producer: keep the lights on',
  steps: 22,
  posterAt: 62,
  intro: 'In this video you play a Household: a home with an electric car, a washing machine and a battery. Your job is to run your day at the lowest bill, without blowing the fuse.',
  outro: 'That was the Household. Next, the people who make the electricity: the Producers.',
  async run(d) {
    await d.layout([phone('p1', 80, 66, 1.0, 'Sanne · Household', { vh: 780 }), host(640, 110, 'mid', 0.9, 'Game Master: the big screen')]);
    let bots, stopFit;
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
        const code = await d.hostCode();
        await quickJoin(d, 'p1', { code, name: 'Sanne', role: 'HOUSEHOLD' });
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Greta', 'HOUSEHOLD'], ['Daan', 'PRODUCER'], ['Marit', 'PRODUCER'], ['Lotte', 'GUARDIAN']]);
        await rosterIs(d, 6);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:setting', key: 'planSec', value: 150 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        // the hidden Producers keep the market covered while the Household plays (so prices look like a real day)
        stopFit = d.interval(1400, () => { if (bots.Daan.S.pub && bots.Daan.S.pub.phase === 'PLAN') { autofit(bots.Daan); autofit(bots.Marit); } });
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 03 · Smart Household',
      title: 'Cut Your Bill Without Tripping or Crowding',
      goal: 'Pay the **lowest bill** and earn ==3 stars==.',
      role: 'You run a **home** with an EV, a washing machine, a battery, and a 3-brick fuse.',
      actions: 'Shift loads to **cheap hours**, charge or discharge your **battery**, or run **HEMS**.',
      why: 'Stacking 4 bricks **trips your fuse** — and if everybody picks the same hour, it stops being cheap!',
      caption: 'Your mission: **lower your bill** while keeping your 3-brick fuse safe and watching the crowd.',
      narration: 'Here is your mission as a Household. Your goal is the lowest bill and three stars. You control an electric car, a washing machine, and a battery behind a three-brick fuse. If you stack four bricks, your fuse trips; and if everybody crowds the same sunny hour, prices spike again.',
    });

    // ───────── briefing + start ─────────
    await d.caption('You are a **Household**: an electric car, a washing machine and a battery. Your goal: the lowest bill.', { narration: 'You are a Household. You have an electric car, a washing machine and a home battery. Your goal is simple: pay the lowest electricity bill for the day.' });
    await d.beat(2.5);
    await d.tap('host', '[data-act="next"]', { caption: 'The Game Master starts the level and planning begins.', narration: 'The Game Master starts the level, and now it is time to plan your day.', pre: 900 });
    await d.phase('PLAN', { level: 1 });
    await sleep(1800 * d.speed);
    await d.snap('plan');
    await d.tap('p1', '[data-act="coachoff"]', { caption: '**Spark**, the little lightning bolt, gives tips. Tap the ✕ when you do not need them.', narration: 'Spark, the little lightning bolt, gives you tips along the way. Tap the cross when you do not need a tip any more.', pre: 800 });

    // ───────── tabs + prices ─────────
    await d.caption('Four tabs: **Night, Morning, Afternoon, Evening**. Each shows a live price: ▼ cheap, ◆ middle, ▲ dear.', { narration: 'The four tabs at the top are the four times of the day. Each one shows the live price for a brick of electricity. A down arrow means cheap, a diamond means middle, and an up arrow means expensive.' });
    await d.spotArea('p1', '.house-tabs', { ms: 3400, pad: 6 });
    await d.tap('p1', '[data-act="house:slot"][data-slot="3"]', { caption: 'Tap a tab to look at that time of day. The **evening** is the expensive one today.', narration: 'Tap a tab to look at that time of day. In the evening the price is high, because the sun has gone.', pre: 800 });
    await d.beat(2.2);
    await d.tap('p1', '[data-act="house:slot"][data-slot="2"]', { pre: 600 });
    await d.beat(1);

    // ───────── car, washer ─────────
    await d.tap('p1', '[data-act="house:ev"]', { caption: 'Tap the **car**. It asks which charge you want to move to this time.', narration: 'Your car charges twice a day. Tap the car, and it asks which charge you want to move to this time of day.', pre: 900 });
    await d.beat(1.2);
    await d.snap('chooser');
    await d.spotArea('p1', '.bub-chips', { ms: 1800, pad: 6 });
    await d.tap('p1', '[data-act="house:evMove"][data-from="3"]', { caption: 'Pick the **Evening** charge. It moves to the cheap, sunny afternoon.', narration: 'Pick the evening charge. It jumps to the cheap, sunny afternoon, and your bill drops.', pre: 800 });
    await d.beat(1.6);
    await d.tap('p1', '[data-act="house:laundry"]', { caption: 'Tap the **washer** to run your laundry in the same sunny hour.', narration: 'Now tap the washing machine to run your laundry in the same sunny hour.', pre: 900 });
    await d.beat(1.8);

    // ───────── Meterkast ─────────
    await d.scrollTo('p1', '.house-meter', 'center');
    await d.caption('The **Meterkast** (fuse box) shows your load: **SAFE**, **MAX** or **OVERLOAD**. Three bricks is the limit.', { narration: 'The Meterkast is your fuse box. Its needle shows how many bricks you draw at once: safe, max, or overload. Your home can carry three bricks at a time, no more.' });
    await d.snap('meter');
    await d.spotArea('p1', '.hm-dial', { ms: 3600, pad: 6 });
    await d.scrollTo('p1', '.house-stage', 'center');

    // ───────── fuse trip ─────────
    await d.tap('p1', '[data-act="house:bat"][data-v="1"]', { caption: 'Careful: car + laundry + battery charge in the **same hour** is one brick too many.', narration: 'Be careful. If the car, the washing machine and the battery charge all run in the same hour, that is one brick too many.', pre: 900, post: 300 });
    await d.beat(1.5);
    await d.snap('fuse');
    await d.caption('The fuse trips: **4/3**. The charge is cancelled, the battery goes back to idle.', { narration: 'The fuse trips. You can see four out of three, and the battery charge is cancelled. Nothing is lost, but the plan did not work.' });
    await d.spotArea('p1', '.hn-cable', { ms: 3200, pad: 8 });
    await d.tap('p1', '[data-act="house:bat"][data-v="0"]', { caption: 'Fix it: set the battery to **idle**, or move one load to another hour.', narration: 'To fix it, set the battery to idle, or move one of the loads to another hour. The fuse is happy again.', pre: 900 });
    await d.beat(1.8);

    // ───────── battery in the dear evening ─────────
    await d.tap('p1', '[data-act="house:slot"][data-slot="3"]', { pre: 600 });
    await d.tap('p1', '[data-act="house:bat"][data-v="-1"]', { caption: 'Better: in the dear evening let the battery **power the house** (the ↑ switch).', narration: 'A better idea: in the expensive evening, let the battery power the house. Switch it to the up arrow, and you buy fewer bricks at the high price.', pre: 900 });
    await d.beat(2.2);

    // ───────── HEMS ─────────
    await d.scrollTo('p1', '#house-hems', 'center');
    await d.caption('The **HEMS** can plan the whole day for you. Pick one of three presets.', { narration: 'If you do not want to plan by hand, the HEMS, your Home Energy Management System, can do it for you. There are three presets.' });
    await d.spotArea('p1', '.hh-chips', { ms: 2600, pad: 6 });
    await d.tap('p1', '[data-act="house:hems"][data-strategy="price"]', { caption: '**Price-Reactive** moves the car and the laundry to the cheapest hours.', narration: 'Price-Reactive moves your car and your laundry to the cheapest hours. Watch the switches flip one by one.', pre: 900 });
    await d.beat(3.4);
    await d.tap('p1', '[data-act="house:hems"][data-strategy="self"]', { caption: '**Max Self-Consumption** never draws more than 2 bricks, so the fuse stays safe.', narration: 'Max Self-Consumption never draws more than two bricks at once, so the fuse always stays safe.', pre: 900 });
    await d.beat(3.4);
    await d.tap('p1', '[data-act="house:hems"][data-strategy="trader"]', { caption: '**Grid Trader** keeps the battery full to trade or help the grid later.', narration: 'Grid Trader keeps your battery full, so you can sell a brick or help the grid later in the game.', pre: 900 });
    await d.beat(3.4);
    await d.tap('p1', '[data-act="house:hems"][data-strategy="price"]', { pre: 800 });
    await d.beat(3);
    await d.snap('hems-price');
    // a second and third home press "Lowest Bill" too: the herd note appears on Sanne's board
    sendHems(bots.Pieter, 'price');
    await sleep(500 * d.speed);
    await d.until('p1', () => !!document.querySelector('.house-herd'), null, 8000);
    await d.caption('Careful: when other homes also pick **Lowest Bill**, everybody rushes to the **same** cheap hours.', { narration: 'Here is the hidden trap. When other homes also pick Lowest Bill, everybody rushes into the same sunny afternoon, solar runs out, and the cheap hour jumps right back to ninety euros.' });
    await d.scrollTo('p1', '.house-herd', 'center');
    await d.spotArea('p1', '.house-herd', { ms: 3600, pad: 6 });
    await d.snap('herd');

    // ───────── lock in, clearing, results ─────────
    await d.tap('p1', '[data-act="lock"]', { caption: 'Happy with the plan? Press **I\'m done** to lock it in.', narration: 'When you are happy with your plan, press I am done to lock it in.', pre: 900 });
    stopFit();
    bots.Lotte.send({ t: 'predict', slot: 3 });
    for (const n of ['Pieter', 'Greta', 'Daan', 'Marit', 'Lotte']) { lock(bots[n]); await sleep(300 * d.speed); }
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));
    await d.tap('host', '[data-act="next"]', { caption: 'The Game Master closes planning. The market clears and prices are locked.', narration: 'When everybody is ready, the Game Master closes planning. The market clears and the prices are locked.', pre: 900 });
    await d.phase('CLEARING', { level: 1 });
    await d.until('p1', () => !!document.querySelector('.hc-card'));
    await d.beat(1.5);
    await d.caption('Your **bill**: bricks × price for every time of day, and how much you **saved** compared with your old habit.', { narration: 'Here is your bill: bricks times price for every time of day, and at the top, how much you saved compared with your old habit of doing everything in the evening.' });
    await d.spotArea('p1', '.hc-hero', { ms: 2400, pad: 6 });
    await d.snap('bill');
    await d.spotArea('p1', '.hc-card', { ms: 2800, pad: 6 });
    await d.tap('host', '[data-act="next"]', { caption: 'Then comes the **day over** screen: stars and medals show how smart your plan was.', narration: 'Finally the day is over. Stars and medals show how smart your plan was.', pre: 900 });
    await d.phase('RESULTS', { level: 1 });
    await d.beat(5);
    await d.snap('results');
    await d.end();
  },
};
