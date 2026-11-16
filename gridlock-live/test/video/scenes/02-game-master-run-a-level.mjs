// 02 - The Game Master runs Level 1, from the briefing to the Level 2 button.
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, hostSend, freezeTimers, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2]; // EV in Afternoon + Morning, laundry in the Afternoon: the "cheap hours" plan

export default {
  id: '02',
  slug: 'game-master-run-a-level',
  title: 'Run a level as the Game Master',
  subtitle: 'Level 1, from the briefing to the next level',
  chip: 'Tutorial 02 · Game Master',
  next: 'Household: plan the smart home',
  steps: 19,
  posterAt: 58,
  intro: 'In this video you are the Game Master. You will run one complete level: the briefing, the planning, the market clearing, the results, and the step up to Level 2.',
  outro: 'That is one full level. Next we look at the game through the eyes of a Household player.',
  async run(d) {
    await d.layout([host(20, 66, 'big', 1, 'Game Master: the big screen'), phone('p1', 1500, 96, 0.9, 'Sanne · Household')]);
    let bots;
    await d.title({
      min: 3.5,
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
        await hostSend(d, { t: 'h:next' }); // the lobby was video 01: start the game and land on the Level 1 briefing
        await d.phase('BRIEF', { level: 1 });
        await sleep(600);
      },
    });

    // ───────── BRIEF ─────────
    await d.caption('The **Game Master card** is your script. First what to **say** out loud, then what to **ask** the room.', { narration: 'The Game Master card on the right tells you what to do at every step. It starts with something to say out loud, and then a question to ask the room.' });
    await d.spot('host', '.hb-gm-say', { ms: 1900, scroll: false });
    await d.spot('host', '.hb-gm-ask', { ms: 1900, scroll: false });
    // the card scrolls inside its frame: the tip sits below the fold (the video hides scrollbars, so say so)
    await d.caption('**Scroll the card** down for a **tip** that is only for you, the Game Master.', { narration: 'If the card is long, scroll it down. The last part is a tip that is only for you, the Game Master.' });
    await d.frame('host').locator('.hb-gm').first().evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }));
    await d.beat(1.2);
    await d.spot('host', '.hb-gm-tip', { ms: 2400, scroll: false });
    await d.frame('host').locator('.hb-gm').first().evaluate((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
    await d.beat(0.8);

    await d.tap('host', '[data-act="next"]', { caption: 'When everybody has read the briefing, press **Start level**.', narration: 'When everybody has read the briefing on their phone, press Start level.', pre: 1000 });
    await d.phase('PLAN', { level: 1 });

    // ───────── PLAN ─────────
    await d.caption('Everyone plans at the same time. **Watch the towers**: every change moves the price tags.', { narration: 'Now everybody plans the day at the same time. Watch the glass towers. Every time a player changes their plan, the bricks and the price tags move.' });
    await sleep(1800 * d.speed);
    autofit(bots.Daan); await sleep(1500 * d.speed);
    autofit(bots.Marit); await sleep(1700 * d.speed);
    plan(bots.Pieter, ...SMART); await sleep(1900 * d.speed);
    plan(bots.Greta, ...SMART); await sleep(1700 * d.speed);
    autofit(bots.Daan); autofit(bots.Marit); await sleep(1400 * d.speed);

    await d.tap('p1', '[data-act="house:laundry"]', { caption: 'Phones count too: Sanne moves her laundry to the sunny afternoon.', narration: 'Phones count too. Sanne moves her washing machine to the sunny afternoon, and the towers on the big screen change again.', pre: 900 });
    await d.beat(2.2);

    bots.Lotte.send({ t: 'predict', slot: 3 });
    for (const n of ['Pieter', 'Greta', 'Daan', 'Marit', 'Lotte']) { lock(bots[n]); await sleep(550 * d.speed); }
    await d.caption('The row at the bottom shows **who is ready**. A lock means the player is done.', { narration: 'The row of little meeples shows who is ready. A lock means that player is finished planning. Waiting for the last one: Sanne.' });
    await d.spotArea('host', '.hb-ready', { ms: 2600, pad: 6 });
    await d.tap('p1', '[data-act="lock"]', { pre: 700 });
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));

    await d.caption('The brass **timer** counts down for everybody. With **Auto-advance** on, the game moves on by itself at zero.', { narration: 'The brass timer at the top counts down the planning time. If Auto-advance is switched on, the game moves on by itself when it reaches zero. Otherwise you decide when to go on.' });
    await d.spot('host', '.hb-watch', { ms: 3200, scroll: false });
    await d.tap('host', '[data-act="time"][data-sec="30"]', { caption: 'Need more time? **+30 s**. Need a break? **Pause** stops the clock for everybody.', narration: 'If people are still thinking, add thirty seconds. If you need a break, pause: the clock stops on every screen.', pre: 900 });
    await d.tap('host', '[data-act="pause"]', { pre: 700 });
    await d.until('host', () => window.GL.hostApp.H.pub.paused === true);
    await d.beat(2.4);
    await d.tap('host', '[data-act="pause"]', { pre: 700 });
    await d.until('host', () => window.GL.hostApp.H.pub.paused === false);

    await d.tap('host', '[data-act="next"]', { caption: 'Everybody ready? Press **Close planning & clear market**.', narration: 'When everybody is ready, press Close planning and clear market. You can also close it early if the room is waiting.', pre: 1000 });
    await d.phase('CLEARING', { level: 1 });

    // ───────── CLEARING ─────────
    await d.caption('The market clears: the **cheapest bricks pour in first**, sun and wind before gas.', { narration: 'Now the market clears. Watch the bricks pour in: the cheapest ones first, sun and wind, and gas only when they run out.' });
    await d.beat(9);
    await d.caption('The **last brick** we need sets the price for **everybody**. The crown marks the dearest hour.', { narration: 'The last brick we need sets the price for everybody. The crown marks the most expensive hour of the day.' });
    await d.spotArea('host', '.hb-left', { ms: 3200, pad: 4 });
    await d.tap('host', '[data-act="board:replay"]', { caption: 'Did the room miss it? **Replay clearing** pours the bricks in again.', narration: 'If the room missed it, press Replay clearing and the bricks pour in again. It is a good moment to ask why the evening costs more.', pre: 900 });
    await d.beat(9);

    await d.tap('host', '[data-act="next"]', { caption: 'Press **Continue** to see the results.', narration: 'Press Continue to see how everyone did.', pre: 900 });
    await d.phase('RESULTS', { level: 1 });

    // ───────── RESULTS ─────────
    await d.caption('A **story card** explains what just happened and names the real-world idea.', { narration: 'The results start with a story card. It explains in plain words what just happened, and only then gives it its real name from the Dutch electricity market. Give people a few seconds to read.' });
    await d.beat(8);
    await d.tap('host', '#rv-ov .rv-ok', { caption: '**Got it** closes the card.', narration: 'Press Got it to close the card.', pre: 800 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1.2);
    await d.tap('host', '[data-act="reveal:replay"]', { caption: '**Replay reveal** brings it back any time.', narration: 'If somebody missed it, Replay reveal brings the card back at any moment.', pre: 800 });
    await d.beat(3);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 600 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1.4);
    await d.caption('The **leaderboard** ranks players by stars first, then euros.', { narration: 'The leaderboard shows stars first and euros second, for every role and for everybody together. Celebrate the best results.' });
    await d.spotArea('host', '.rv-main', { ms: 3200, pad: 4 });

    // announce: a native prompt() does not show in a video, so the stage draws what the browser would show
    d.dialogText = 'Great teamwork, everybody! Level 2 is next.';
    await d.caption('**Announce** puts your own message on the news feed.', { narration: 'The Announce button lets you send your own message to everybody. Type it, press OK, and it appears in the news feed.' });
    await d.tap('host', '[data-act="note"]', { pre: 800, post: 100 });
    await d.panel('prompt', `<h3>Your browser asks: Message for the ticker:</h3><div style="background:#fff;color:#111;padding:16px 20px;border-radius:10px;font-size:34px;font-weight:600">${d.dialogText}</div><div style="text-align:right;margin-top:16px"><span style="display:inline-block;padding:10px 34px;border-radius:8px;background:#2a6bd6;color:#fff;font-weight:800;font-size:28px">OK</span></div>`, { x: 330, y: 330, w: 820, cls: 'brass' });
    await d.beat(3);
    await d.panelOff('prompt');
    await d.beat(0.6);
    await d.frame('host').locator('.h-side').first().evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }));
    await d.beat(1.2);
    await d.spot('host', '.hb-cause-list .hb-ce >> nth=0', { ms: 2600, scroll: false });
    await d.frame('host').locator('.h-side').first().evaluate((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
    await d.beat(0.9);

    await d.tap('host', '[data-act="next"]', { caption: 'Ready for more? Press **Level 2**.', narration: 'And when you are ready for the next twist, press Level 2.', pre: 900 });
    await d.phase('BRIEF', { level: 2 });
    await d.beat(3);
    await d.end();
  },
};
