// 06 - The Game Master's tour of Levels 2, 3 and 4 (host screen only; the players are hidden WebSocket clients).
import { host } from '../layouts.mjs';
import { addBots, rosterIs, plan, lock, autofit, gas, hostSend, freezeTimers, keepLive, quietTo, tapLevel, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];
const NIGHT = [[0, 1], 0];

export default {
  id: '06',
  slug: 'levels-2-to-4-whats-new',
  title: 'Levels 2 to 4',
  subtitle: 'How the game gets harder, one new toy at a time',
  chip: 'Tutorial 06 · Levels 2 to 4',
  next: 'Level 1: The Sunny Bargain',
  endTitle: 'You are ready to play',
  endSub: 'Every level adds **one new toy**. Keep the Game Master card in sight, and have fun.',
  steps: 15,
  posterAt: 40,
  intro: 'This is the Game Master tour of the harder levels. Every level adds exactly one new toy, and puts a different player under pressure.',
  outro: 'That is the whole game. Go back to the first video, start your own room, and have fun.',
  async run(d) {
    await d.layout([{ ...host(230, 76, 'big', 1, 'Game Master: the big screen') }]);
    let bots;
    const names = ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit', 'Lotte'];
    const locks = () => names.forEach((n) => lock(bots[n]));
    const fit = () => { autofit(bots.Daan); autofit(bots.Marit); };
    const press = async (opts, wantPhase, level) => {
      await d.tap('host', '[data-act="next"]', opts);
      await d.phase(wantPhase, { level });
    };
    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        bots = await addBots(d, [['Pieter', 'HOUSEHOLD'], ['Greta', 'HOUSEHOLD'], ['Femke', 'HOUSEHOLD'], ['Daan', 'PRODUCER'], ['Marit', 'PRODUCER'], ['Lotte', 'GUARDIAN']]);
        await rosterIs(d, 6);
        await freezeTimers(d);
        await hostSend(d, { t: 'h:setting', key: 'planSec', value: 150 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        keepLive(d);
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 06 · Levels 2 to 4',
      title: 'How Each Level Adds Real-World Tension',
      goal: 'Understand **why** each new market exists and which role faces the heat.',
      role: 'You are the **Game Master** introducing one new real-world twist per level.',
      actions: 'Run **L2 Live 50 Hz**, **L3 Fix-It Bazaar**, and **L4 East–West Cable**.',
      why: 'Real grids fail from **imbalance**, **broken promises**, and **crowded wires** — each level teaches one fix.',
      caption: 'One rule per level: **one new toy** creates one new conflict that a real market solves.',
      narration: 'Here is why Levels 2 to 4 exist. Every level adds one new toy and puts a different role under pressure: Level 2 adds live weather surprises at fifty hertz, Level 3 adds intraday trading to repair broken promises, and Level 4 adds a regional cable that can overload.',
    });

    // ───────── Level 2: the live grid ─────────
    await tapLevel(d, 2, { caption: 'Level 2 · **The Cloud Surprise**. New toy: the **live grid**. The weather can differ from the forecast.', narration: 'Level 2 is called the Cloud Surprise. The new toy is the live grid: after the market closes, the real weather can differ from the forecast, and the grid has to be kept in balance in real time.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 2 });
    await d.beat(2.6);
    await d.spotArea('host', '.hf-brief .hf-fps, .hf-brief .hf-toy', { ms: 2600, pad: 6 }).catch(() => {});
    await d.caption('Planning and clearing work as in Level 1, so we **skip ahead** to the moment the live grid starts.', { narration: 'Planning and clearing work exactly like Level 1, so we skip ahead to the moment the live grid starts.' });
    await quietTo(d, 'PLAN', 2);
    for (const n of ['Pieter', 'Greta', 'Femke']) plan(bots[n], ...SMART);
    fit(); await sleep(900);
    // the Producers keep a little spare gas in the Afternoon: that is what they can "ramp up" when the cloud arrives
    const spare = async () => { for (const b of [bots.Daan, bots.Marit]) { const need = b.S.me.gas[2]; gas(b, 2, Math.min(b.S.me.fleet.gas[2], need + 2)); await sleep(150); } };
    await spare();
    locks();
    await d.tap('host', '[data-act="next"]', { pre: 800 });
    await d.phase('CLEARING', { level: 2 });
    await d.beat(1.2);
    await d.tap('host', '[data-act="next"]', { pre: 800 });
    await d.phase('LIVE', { level: 2 });
    await d.beat(2);
    await hostSend(d, { t: 'h:next' });                                    // slot 0 -> 1 (quiet)
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 1);
    await sleep(900);
    await hostSend(d, { t: 'h:next' });                                    // -> the Afternoon with the storm cloud
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 2 && window.GL.hostApp.H.pub.live.active);
    await d.caption('A **storm cloud**! The **seesaw tilts** and the **Hz dial** falls into the red. The Producers are under pressure.', { narration: 'A storm cloud rolls over the solar fields. The brass seesaw tilts, because there is not enough supply, and the frequency dial drops into the red. This is where the Producers and the Guardian feel the pressure.' });
    await d.snap('storm');
    await d.spotArea('host', '.hb-right', { ms: 4200, pad: 6 });
    await d.caption('Helpers press their buttons and **badges fly onto the pans**. The dial comes back to **50 Hz**.', { narration: 'Now the helpers react. Every time somebody presses the help button, a badge flies onto the pan, and the seesaw slowly comes back into balance. Fifty hertz again.' });
    const helpers = [[bots.Daan, 'assist'], [bots.Marit, 'assist'], [bots.Pieter, 'assist'], [bots.Greta, 'assist'], [bots.Daan, 'assist'], [bots.Femke, 'assist']];
    for (const [b, t] of helpers) { b.send({ t }); await sleep(1100 * d.speed + 60); }
    bots.Lotte.send({ t: 'reserve' });
    await d.beat(3.2);
    await d.snap('restored');

    await quietTo(d, 'RESULTS', 2);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('After every level a **curtain-pull card** tells the story and names the real-world idea.', { narration: 'After every level, a story card pulls back the curtain. It tells what just happened in plain words, and only then gives the real name from the Dutch electricity market.' });
    await d.beat(8);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1);

    // ───────── Level 3: the Fix-It Bazaar ─────────
    await tapLevel(d, 3, { caption: 'Level 3 · **The Fix-It Shop**. New toy: a **market floor** where players trade bricks to repair their promises.', narration: 'Level 3 is the Fix-It Shop. The new toy is a market floor where players trade bricks with each other to repair their promises before delivery.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 3 });
    await d.beat(2.8);
    await quietTo(d, 'PLAN', 3);
    for (const n of ['Pieter', 'Greta', 'Femke']) plan(bots[n], ...SMART);
    fit(); await sleep(900);
    locks();
    await quietTo(d, 'INTRADAY', 3);
    await d.until('host', () => !!document.querySelector('.hf-bz .hf-sw'), null, 8000);
    // sellers put battery bricks on the table
    bots.Femke.send({ t: 'list', slot: 3, price: 60 });
    bots.Greta.send({ t: 'list', slot: 3, price: 70 });
    bots.Pieter.send({ t: 'list', slot: 3, price: 85 });
    await sleep(1500);
    await d.caption('The **stopwatch** counts down. **Offers** sit on the left, **cracked bricks** (broken promises) on the right.', { narration: 'The brass stopwatch counts down until the gates close. On the left, sellers put their offers on the table. On the right, the red cracked bricks are broken promises that need to be repaired.' });
    await d.snap('bazaar');
    await d.spotArea('host', '.hf-bz .hf-sw', { ms: 2400, pad: 8 });
    await d.spotArea('host', '.hf-bz .hf-of', { ms: 2600, pad: 6 }).catch(() => {});
    await d.caption('A producer buys the cheap offers: a coin flies across, **SOLD!** is stamped, and a crack is repaired each time.', { narration: 'Now a producer buys the cheapest offers. A coin flies across the table, the SOLD stamp slams down, and a crack is repaired with every purchase.' });
    for (let i = 0; i < 3; i++) {
      const L = (bots.Marit.S.pub.listings || []).filter((l) => l.slot === 3 && l.sellerId !== 'flexco').sort((a, b) => a.price - b.price);
      if (!L.length || bots.Marit.S.me.holes[3] < 1) break;
      bots.Marit.send({ t: 'buy', id: L[0].id });
      await sleep(1700 * d.speed + 100);
    }
    await d.snap('sold');
    await d.beat(2.4);
    await quietTo(d, 'RESULTS', 3);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('Again a **curtain-pull card**: this time about repairing a promise before it hits the grid.', { narration: 'Again the curtain pulls back. This card explains the Fix-It Shop in real life: players fixing a forecast mistake before the grid feels it.' });
    await d.beat(7);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1);

    // ───────── Level 4: the East-West map ─────────
    await tapLevel(d, 4, { caption: 'Level 4 · **Master of the Grid**. New toy: the **East-West map**. Power cannot teleport.', narration: 'Level 4 is Master of the Grid. The new toy is the East-West map. Power cannot teleport: the cable between the sunny East and the busy West has a maximum size.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 4 });
    await d.beat(2.8);
    await quietTo(d, 'PLAN', 4);
    plan(bots.Pieter, ...NIGHT); plan(bots.Femke, ...NIGHT); plan(bots.Greta, ...SMART);
    fit(); await sleep(900);
    locks();
    await quietTo(d, 'INTRADAY', 4);
    locks();
    await sleep(500);
    await quietTo(d, 'GOPACS', 4);
    await d.until('host', () => !!document.querySelector('.hf-gp'), null, 8000);
    await sleep(1800);
    await d.caption('The **cable glows red**: it is overloaded. If nobody helps, it trips and Producers lose bricks.', { narration: 'The cable glows red: too many bricks want to cross at once. If nobody helps, the cable trips and the producers lose bricks.' });
    await d.snap('cable');
    await d.spotArea('host', '.hf-gp', { ms: 4200, pad: 4 });
    await d.caption('Helpers work in **pairs**, one on each side. A gold **relief arc** shows every pair, and the cable is fixed.', { narration: 'The helpers must work in pairs: one soaks up power on the crowded side, and one feeds power in on the other side. A gold arc shows every pair, and bit by bit the cable is fixed.' });
    bots.Lotte.send({ t: 'bounty', v: 100 });
    await sleep(900);
    for (let i = 0; i < 2; i++) { bots.Marit.send({ t: 'gop', slot: 0 }); await sleep(900 * d.speed + 60); bots[i ? 'Femke' : 'Pieter'].send({ t: 'gop', slot: 0 }); await sleep(1500 * d.speed + 60); }
    await d.beat(2.2);
    await d.snap('paired');
    await quietTo(d, 'RESULTS', 4);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('The last **curtain-pull card** is about the cable and the paired relief. Everything now fits together.', { narration: 'The last curtain-pull card is about the cable and the paired relief. Market prices, live balancing and the limits of the wires all work together. That is the Dutch electricity system.' });
    await d.beat(7);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1);

    // ───────── the podium ─────────
    await press({ caption: 'Press **Final podium** for the finish: stars decide the winners of each role.', narration: 'Press Final podium for the finish. Stars decide the winner of each role. Congratulate everybody.', pre: 900 }, 'FINAL', 4);
    await d.beat(6);
    await d.snap('podium');
    for (const [key, value] of [['planSec', 90], ['intradaySec', 60], ['gopacsSec', 40], ['liveSlotSec', 15]]) await hostSend(d, { t: 'h:setting', key, value });
    await hostSend(d, { t: 'h:setting', key: 'auto', value: true });
    await sleep(500);
    await d.tap('host', '[data-act="reset"]', { caption: '**Back to lobby** keeps the same players, so you can play again with new roles.', narration: 'Back to lobby keeps the same players in the room, so you can play again, perhaps with new roles.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('LOBBY');
    await d.beat(3);
    await d.end();
  },
};
