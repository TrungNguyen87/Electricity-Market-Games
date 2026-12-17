// 02 - The Game Master runs Level 1, following the Host Guide step by step.
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, hostSend, freezeTimers, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2]; // EV in Afternoon + Morning, laundry in the Afternoon

export default {
  id: '02',
  slug: 'game-master-run-a-level',
  title: 'Run a level as the Game Master',
  subtitle: 'Step-by-step facilitation: Demo, Plan, Clear, Charts & Inspect',
  chip: 'Tutorial 02 · Game Master',
  next: 'Household: plan the smart home',
  steps: 19,
  posterAt: 62,
  intro: 'In this video you are the Game Master. Follow four simple steps to run a round: explain roles with Demo Roles, read the Game Master card, watch the towers clear, and debrief using the new charts.',
  outro: 'That is one full level as Game Master. Next we look at the game through the eyes of a Household player.',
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
        await sleep(500);
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 02 · Game Master Guide',
      title: 'Facilitate the Conflict & Debrief',
      goal: 'Create a **sunny-hour price conflict** and help players discover *why* prices moved.',
      role: 'You are the **Game Master**: you pace the room, ask why, and guide the debrief.',
      actions: 'Use **Demo Roles**, pause for discussion, **Replay clearing**, and open **Charts**.',
      why: 'Players learn most when everyone rushes the cheap sunny hour and turns it ==expensive==!',
      caption: 'Your job as Game Master: **spark the conflict**, pause for discussion, and prove it with **charts**.',
      narration: 'Your goal as Game Master is not just clicking Next. You spark a real conflict where everyone rushes the sunny hour and makes it expensive, then use Demo Roles, Pause, Replay clearing, and the Results charts so players discover why it happened.',
    });

    // ───────── 1. LOBBY DEMO ROLES ─────────
    await d.tap('host', '[data-act="sim:open"]', { caption: 'Before starting, click **Demo Roles** to explain what each player sees on their phone.', narration: 'Before you start Level 1, click Demo Roles. It opens a live player phone right on your projector so you can show Household, Producer, and Guardian controls step by step.', pre: 700 });
    await d.until('host', () => !!document.getElementById('hs-sim-modal'));
    await d.beat(2.2);
    await d.tap('host', '#hs-sim-modal [data-sim="close"]', { pre: 500 });
    await d.until('host', () => !document.getElementById('hs-sim-modal'));

    await d.tap('host', '[data-act="next"]', { caption: 'Press **START GAME** to open the Level 1 Briefing.', narration: 'When everyone is in the lobby, press Start Game.', pre: 700 });
    await d.phase('BRIEF', { level: 1 });

    // ───────── 2. BRIEF ─────────
    await d.caption('Follow the **Game Master card**: first what to **Say**, then what to **Ask** the room.', { narration: 'Your Game Master card on the right gives you the script for every phase. Read the Say lines out loud, then ask the room the question.' });
    await d.spot('host', '.hb-gm-say', { ms: 2000, scroll: false });
    await d.spot('host', '.hb-gm-ask', { ms: 2000, scroll: false });

    await d.tap('host', '[data-act="next"]', { caption: 'Once players read their role card, press **Start level**.', narration: 'Once everybody has seen their role card, press Start level.', pre: 800 });
    await d.phase('PLAN', { level: 1 });

    // ───────── 3. PLAN ─────────
    await d.caption('Everyone plans at once. **Watch the Evening tower**: old habits make it expensive!', { narration: 'Now everybody plans at once. Notice the Evening tower starts orange or red because of old evening habits.' });
    await sleep(1600 * d.speed);
    autofit(bots.Daan); await sleep(1300 * d.speed);
    autofit(bots.Marit); await sleep(1500 * d.speed);
    plan(bots.Pieter, ...SMART); await sleep(1600 * d.speed);
    plan(bots.Greta, ...SMART); await sleep(1500 * d.speed);
    autofit(bots.Daan); autofit(bots.Marit); await sleep(1200 * d.speed);

    await d.tap('p1', '[data-act="house:laundry"]', { caption: 'As everyone crowds **Afternoon**, solar runs out and prices jump!', narration: 'Watch what happens when Households pile car and laundry into the sunny afternoon: free solar fills up, so Afternoon can jump right back to gas prices.', pre: 800 });
    await d.beat(2.0);

    bots.Lotte.send({ t: 'predict', slot: 3 });
    for (const n of ['Pieter', 'Greta', 'Daan', 'Marit', 'Lotte']) { lock(bots[n]); await sleep(450 * d.speed); }
    await d.caption('The **Who is ready?** strip shows a lock on every finished player.', { narration: 'At the bottom, the Who is ready strip shows a lock icon on each player who tapped I am done.' });
    await d.spotArea('host', '.hb-ready', { ms: 2200, pad: 6 });
    await d.tap('p1', '[data-act="lock"]', { pre: 600 });
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));

    await d.tap('host', '[data-act="time"][data-sec="30"]', { caption: 'Use **+30 s** or **Pause** anytime to pace classroom discussion.', narration: 'Auto-advance is off by default so you stay in control. Use plus thirty seconds or Pause whenever you want to explain something.', pre: 800 });
    await d.tap('host', '[data-act="pause"]', { pre: 600 });
    await d.until('host', () => window.GL.hostApp.H.pub.paused === true);
    await d.beat(1.8);
    await d.tap('host', '[data-act="pause"]', { pre: 600 });
    await d.until('host', () => window.GL.hostApp.H.pub.paused === false);

    await d.tap('host', '[data-act="next"]', { caption: 'Press **Close planning & clear market** to lock in the auction.', narration: 'When ready, press Close planning and clear market.', pre: 800 });
    await d.phase('CLEARING', { level: 1 });

    // ───────── 4. CLEARING ─────────
    await d.caption('Cheapest bricks pour in first (**Solar €0 → Wind €10 → Gas €90**).', { narration: 'Watch the bricks pour in: free solar first, then wind, then gas. The last brick needed sets one single price for everybody in that hour.' });
    await d.beat(8.5);
    await d.tap('host', '[data-act="board:replay"]', { caption: 'Missed the animation? **Replay clearing** pours the bricks again.', narration: 'If anyone missed it, press Replay clearing and ask the room who paid the highest price.', pre: 800 });
    await d.beat(8.5);

    await d.tap('host', '[data-act="next"]', { caption: 'Press **Continue** to reveal the story card and results.', narration: 'Now press Continue to reveal the results.', pre: 800 });
    await d.phase('RESULTS', { level: 1 });

    // ───────── 5. RESULTS, CHARTS & INSPECTOR ─────────
    await d.caption('The **story card** connects what players just felt to real electricity markets.', { narration: 'A story card pops up with your room numbers and reveals the real-world market name.' });
    await d.beat(6.5);
    await d.tap('host', '#rv-ov .rv-ok', { caption: 'Press **Got it** to explore the Results tabs.', narration: 'Press Got it to open the Results dashboard.', pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1.0);

    await d.tap('host', '[data-act="reveal:tab"][data-tab="chart"]', { caption: '**Load & Prices** shows how shifting demand changed prices.', narration: 'Switch to Load and Prices to show how shifting demand changed the clearing prices across the day.', pre: 800 });
    await d.beat(2.8);
    await d.tap('host', '[data-act="reveal:tab"][data-tab="settle"]', { caption: '**Price Settlement** shows the merit-order staircase for every hour.', narration: 'Price Settlement draws the supply staircase so students see why the last brick sets the uniform price.', pre: 800 });
    await d.beat(2.8);
    await d.tap('host', '[data-act="reveal:tab"][data-tab="scores"]', { pre: 600 });
    await d.beat(0.8);

    await d.tap('host', '[data-act="reveal:inspect"]', { caption: 'Click **Inspect Players** (or any player row) to review their phone plan.', narration: 'Click Inspect Players, or any player row, to see exactly what they chose on their phone.', pre: 800 });
    await d.until('host', () => !!document.getElementById('rv-player-modal'));
    await d.beat(2.4);
    await d.tap('host', '[data-act="reveal:inspectClose"]', { pre: 500 });
    await d.until('host', () => !document.getElementById('rv-player-modal'));

    // ───────── 6. MORE CONTROLS & NEXT LEVEL ─────────
    d.dialogText = 'Great round! Let us try Level 2.';
    await d.tap('host', 'details.hb-more summary', { caption: 'Open **More controls** for **Announce**, **Replay**, **Pick roles**, or **Level jump**.', narration: 'Open More controls on the right whenever you want to send an announcement, replay the level, let players pick new roles, or toggle Auto-advance.', pre: 700 });
    await d.beat(1.0);
    await d.tap('host', '[data-act="note"]', { pre: 700, post: 300 });
    await d.until('host', () => !!document.getElementById('gl-modal-in'), undefined, 6000);
    await d.type('host', '#gl-modal-in', d.dialogText);
    await d.beat(0.8);
    await d.tap('host', '#gl-modal-ok', { pre: 500 });
    await d.beat(1.0);

    await d.tap('host', '[data-act="next"]', { caption: 'Press **Level 2** when ready for the next twist!', narration: 'When your class is ready, press Level 2 for the next challenge.', pre: 800 });
    await d.phase('BRIEF', { level: 2 });
    await d.beat(2.5);
    await d.end();
  },
};
