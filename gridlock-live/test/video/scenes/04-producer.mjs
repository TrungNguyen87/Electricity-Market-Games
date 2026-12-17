// 04 - The Producer: weather strip, sun / wind / gas, the brass lever, Auto-fit, lock-in, the clearing promise,
//      then Level 3: the Fix-It Bazaar (cracked bricks, cheaper bricks from neighbours, "All fixed!") and a short live grid (ramp up gas).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, lock, autofit, hostSend, freezeTimers, extendLive, keepLive, press, tapLevel, sleep } from '../kit.mjs';

export default {
  id: '04',
  slug: 'producer',
  title: 'Producer',
  subtitle: 'Sun, wind and gas: keep the lights on',
  chip: 'Tutorial 04 · Producer',
  next: 'Grid Guardian: protect 50 Hz',
  steps: 19,
  posterAt: 40,
  intro: 'In this video you play a Producer. You own solar panels, wind turbines and a gas plant, and you promise the market how much electricity you will deliver.',
  outro: 'That was the Producer. Next, the person who watches over the whole grid: the Grid Guardian.',
  async run(d) {
    await d.layout([phone('p1', 80, 66, 1.0, 'Daan · Producer', { vh: 780 }), host(640, 110, 'mid', 0.9, 'Game Master: the big screen')]);
    let bots;
    const send = (m) => d.frame('p1').evaluate((x) => window.GL.player.send(x), m);
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
        const code = await d.hostCode();
        await quickJoin(d, 'p1', { code, name: 'Daan', role: 'PRODUCER' });
        await d.hideCoach('p1');
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Lotte', 'GUARDIAN']]);
        await rosterIs(d, 3);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:setting', key: 'planSec', value: 150 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        await sleep(300);
        await hostSend(d, { t: 'h:next' });
        await d.phase('PLAN', { level: 1 });
        await d.until('p1', () => !!document.querySelector('.yd-tabs'));
        await sleep(1200);
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 04 · Power Producer',
      title: 'Keep the Lights On & Protect Your Profit',
      goal: 'Avoid **€100 imports**, keep idle gas low, and earn ==profit & 3 stars==.',
      role: 'You own **solar, wind, and gas plants** — you promise the market enough power.',
      actions: 'Pull the **gas lever**, use **Auto-fit**, trade in the **Fix-It Bazaar**, and **ramp up** live.',
      why: 'Too little gas causes **€100 imports**; too much wastes **€20 standby**; broken promises cost **€190**!',
      caption: 'Your mission: **match demand with gas**, fix broken weather promises cheaply, and stay profitable.',
      narration: 'Here is your mission as a Producer. Your goal is to keep the lights on with zero imports while earning a profit. You decide how much gas to switch on. Too little gas forces one hundred euro imports, too much wastes twenty euros per idle brick, and unfixed weather holes cost one hundred and ninety euros.',
    });
    await d.snap('plan0');

    // ───────── Level 1: the Producer board ─────────
    await d.caption('You are a **Producer**. The **weather strip** shows what the sun, wind and gas can give you at each time of day.', { narration: 'You are a Producer. You own solar panels, wind turbines and a gas plant. The weather strip at the top shows what the sun and the wind will give you at each time of day.' });
    await d.spotArea('p1', '.yd-wx', { ms: 3600, pad: 6 });
    await d.caption('**Sun** and **wind** are free and always offered. **Gas** is your decision.', { narration: 'Sun and wind cost almost nothing and are always offered to the market. Gas is different: you decide how much of it to switch on.' });
    await d.scrollTo('p1', '.yd-park', 'center');
    await d.spotArea('p1', '.yd-plaques', { ms: 3000, pad: 6 });

    await d.tap('p1', '[data-act="yard:slot"][data-slot="3"]', { caption: 'Open the **Evening**: no sun, little wind. The market is **short** of power.', narration: 'Open the evening. There is no sun and only a little wind, so the market is short of power. That is where your gas comes in.', pre: 800 });
    await d.beat(2);
    await d.snap('evening');
    await d.scrollTo('p1', '.yd-status', 'center');
    await d.spotArea('p1', '.yd-status', { ms: 2600, pad: 6 });

    await d.scrollTo('p1', '.yd-gas', 'center');
    await d.tap('p1', '.gl-lv-stop[data-value="1"]', { caption: 'Pull the **brass lever** to light gas bricks. Too little gas, and the market must **import at €100**.', narration: 'Pull the brass lever to light gas bricks. If you light too few, the market is still short and has to import power at one hundred euros a brick. That makes everybody pay more.', pre: 900 });
    await d.beat(2.4);
    await d.snap('lever1');
    await d.tap('p1', '.gl-lv-stop[data-value="3"]', { caption: 'Too much gas, and the spare bricks sit in **idle standby**. They cost money for nothing.', narration: 'Light too many, and the spare gas bricks sit idle in standby. You still pay a standby fee for every one of them.', pre: 900 });
    await d.beat(2.4);
    await d.snap('lever3');
    await d.tap('p1', '[data-act="yard:autofit"]', { caption: '**Auto-fit** finds the right amount for you.', narration: 'The Auto-fit button finds the right amount of gas for you: just enough to cover the gap.', pre: 900 });
    await d.beat(2.4);
    await d.snap('autofit');
    await d.scrollTo('p1', '.yd-status', 'center');
    await d.caption('The **Est. profit** chip shows what this plan should earn. Move the lever and watch it change.', { narration: 'The estimated profit chip shows what this plan should earn. Move the lever, and watch the number change.' });
    await d.spot('p1', '.yd-st-est', { ms: 3200 });
    await d.scrollTo('p1', '.yd-gas', 'center');

    await d.tap('p1', '[data-act="lock"]', { caption: 'Happy? **Lock in** your plan.', narration: 'When you are happy, lock in your plan.', pre: 900 });
    lock(bots.Pieter); bots.Lotte.send({ t: 'predict', slot: 3 }); lock(bots.Lotte);
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));
    await d.tap('host', '[data-act="next"]', { caption: 'The Game Master clears the market. Your **promise** shows what you must deliver, brick by brick.', narration: 'The Game Master closes planning and the market clears. Your promise shows exactly what you must deliver, brick by brick, and at which price.', pre: 900 });
    await d.phase('CLEARING', { level: 1 });
    await d.until('p1', () => !!document.querySelector('.yd-bp'));
    await d.beat(1.5);
    await d.scrollTo('p1', '.yd-bp', 'start');
    await d.spotArea('p1', '.yd-bp-rows', { ms: 3200, pad: 6 });
    await d.snap('promise');

    // ───────── Level 3: the Fix-It Bazaar ─────────
    const more = await addBots(d, [['Greta', 'HOUSEHOLD'], ['Femke', 'HOUSEHOLD']]); // join "for the next level"
    Object.assign(bots, more);
    await tapLevel(d, 3, { caption: 'Level 3 adds the **Fix-It Bazaar**. The Game Master jumps to Level 3.', narration: 'Level 3 adds the Fix-It Bazaar, a market where players repair their promises. The Game Master jumps to Level 3.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 3 });
    await rosterIs(d, 5);
    await d.caption('This time we **skip the planning**: lock in, clear the market, and the **Fix-It Bazaar** opens.', { narration: 'This time we skip the planning. The Producer locks in, the Game Master clears the market, and the Fix-It Bazaar opens.' });
    await d.beat(2);
    await press(d, { pre: 700 });                       // Start level -> PLAN
    await d.phase('PLAN', { level: 3 });
    await d.until('p1', () => !!document.querySelector('.yd-tabs'));
    await send({ t: 'autofit' });
    await sleep(400);
    await send({ t: 'gas', slot: 1, n: 2 });            // a little SPARE gas in the Morning: that is what the live help needs later
    await sleep(500);
    for (const n of ['Pieter', 'Greta', 'Femke']) lock(bots[n]);
    bots.Lotte.send({ t: 'predict', slot: 3 });
    await sleep(600);
    await press(d, { pre: 700 });                       // Close planning -> CLEARING
    await d.beat(1.5);
    await press(d, { pre: 700 });                       // Continue -> INTRADAY (the Fix-It Bazaar)
    await d.phase('INTRADAY', { level: 3 });
    // neighbours offer their battery bricks (the FlexCo robot always offers at EUR 110)
    bots.Femke.send({ t: 'list', slot: 3, price: 60 });
    bots.Greta.send({ t: 'list', slot: 3, price: 70 });
    bots.Pieter.send({ t: 'list', slot: 3, price: 80 });
    await d.until('p1', () => !!document.querySelector('.bz-stall.is-best .bz-buy'), null, 10000);
    await sleep(800);
    await d.snap('bazaar');
    await d.caption('A radar warned that the **wind drops** in the evening. The **cracked bricks** are bricks you promised but cannot deliver.', { narration: 'The weather radar warned that the wind drops to nothing in the evening. The red cracked bricks are the bricks you promised, but can no longer deliver. They are holes in your promise.' });
    await d.spotArea('p1', '.bz-need', { ms: 3800, pad: 6 });
    await d.caption('Fix a hole by **buying** a brick. The **FlexCo robot** sells at €110, but your neighbours sell for less.', { narration: 'To fix a hole, buy a brick from somebody else. The FlexCo robot always sells at one hundred and ten euros, but your neighbours with spare batteries sell for less.' });
    await d.spotArea('p1', '.bz-offer', { ms: 3800, pad: 6 });
    await d.tap('p1', '.bz-stall.is-best .bz-buy', { caption: 'Tap **Buy** on the **cheapest** stall: €60 instead of €110.', narration: 'Tap Buy on the cheapest stall. Sixty euros instead of one hundred and ten.', pre: 900 });
    await d.beat(1.8);
    await d.tap('p1', '.bz-stall.is-best .bz-buy', { pre: 700 });
    await d.beat(1.8);
    if (await d.frame('p1').locator('.bz-stall.is-best .bz-buy').count()) {
      await d.tap('p1', '.bz-stall.is-best .bz-buy', { pre: 700 });
      await d.beat(1.2);
    }
    await d.snap('fixed');
    await d.caption('**All fixed!** Every hole is repaired, so there is no penalty fee.', { narration: 'All fixed! Every hole is repaired, so you will not pay a penalty fee later.' });
    await d.spotArea('p1', '.bz-stamp', { ms: 2800, pad: 10 }).catch(() => {});

    // ───────── live grid: ramp up gas ─────────
    lock(bots.Pieter); lock(bots.Greta); lock(bots.Femke); lock(bots.Lotte);
    await d.tap('host', '[data-act="next"]', { caption: 'Next comes the **live grid**. Reality can differ from the forecast: a hazy morning, for example.', narration: 'After the Bazaar comes the live grid. Real weather can still differ from the forecast, for example a hazy morning that halves the solar power.', pre: 900 });
    await d.phase('LIVE', { level: 3 });
    keepLive(d);
    await extendLive(d);
    await sleep(500);
    await hostSend(d, { t: 'h:next' });                 // skip the quiet Night slot
    await d.until('host', () => window.GL.hostApp.H.pub.live && window.GL.hostApp.H.pub.live.slot === 1 && window.GL.hostApp.H.pub.live.active);
    await extendLive(d);
    await d.until('p1', () => !!document.querySelector('[data-act="bazaar:assist"]'), null, 8000);
    await sleep(1500);
    await d.snap('live');
    await d.tap('p1', '[data-act="bazaar:assist"]', { caption: 'The grid is **short**. Tap **Ramp up gas +1**: your spare gas helps and you get emergency pay.', narration: 'The grid is short of power. Tap Ramp up gas plus one. Your spare gas helps the grid, and you earn emergency pay for it.', pre: 900 });
    await d.beat(1.5);
    await d.tap('p1', '[data-act="bazaar:assist"]', { pre: 700 }).catch(() => {});
    await d.beat(1);
    await d.caption('The grid is **balanced** again. Your emergency pay lands in the **wallet** up here.', { narration: 'And just like that the grid is balanced again. The emergency pay you earned lands in your wallet, at the top of the screen.' });
    await d.spotArea('p1', '.cm-wallet', { ms: 3000, pad: 8 });
    await d.snap('live2');
    await d.caption('Your toolbox: **sun and wind** for free, **gas** when the market is short, **buy a brick** to fix a hole, **ramp up** when the grid needs you.', { narration: 'So the Producer has four tools. Sun and wind for free. Gas when the market is short. Buying a brick to fix a hole. And ramping up gas when the grid needs help.' });
    await d.beat(4.2);
    await d.end();
  },
};
