// 10 - Level 4 walkthrough: Master of the Grid (host + Guardian phone).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, hostSend, freezeTimers, keepLive, quietTo, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];
const NIGHT = [[0, 1], 0];

export default {
  id: '10',
  slug: 'level-4-master-of-the-grid',
  title: 'Level 4: Master of the Grid',
  subtitle: 'East-West cable congestion, paired relief bounties, and the final podium',
  chip: 'Level 4 · Master of the Grid',
  next: 'Start your own game with video 01',
  endTitle: 'Master of the Grid',
  endSub: 'You have seen all four levels. Open **http://localhost:3000/host** and play with your room!',
  steps: 8,
  posterAt: 36,
  intro: 'Welcome to Level 4, Master of the Grid. All previous markets return, and now a physical transmission cable connects East and West.',
  outro: 'That completes all four levels of GridLock Live. Gather your room, balance your players and CPUs, and have fun.',
  async run(d) {
    await d.layout([host(20, 66, 'big', 1, 'Game Master: the big screen'), phone('p1', 1500, 96, 0.9, 'Lotte · Grid Guardian')]);
    let bots;
    await d.title({
      min: 3.5,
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

    await d.tap('host', '[data-act="level"][data-level="4"]', {
      caption: 'Level 4 · **Master of the Grid**. New toy: the **East–West Cable**.',
      narration: 'Level 4 is Master of the Grid. Power cannot teleport: a transmission cable connects the sunny East and the busy West.',
      pre: 800,
    });
    await d.tap('host', '#gl-modal-ok', { pre: 800 });
    await d.phase('BRIEF', { level: 4 });
    await d.beat(2);

    await d.caption('Every player now has a region: sunny **East** or busy **West**.', {
      narration: 'Every player belongs to either East or West. After planning, clearing, and the Fix-It Bazaar, the cable crunch begins if too many bricks want to cross.',
    });
    await quietTo(d, 'PLAN', 4);
    plan(bots.Pieter, ...NIGHT);
    plan(bots.Femke, ...NIGHT);
    plan(bots.Greta, ...SMART);
    autofit(bots.Daan);
    autofit(bots.Marit);
    await sleep(700);
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await d.tap('p1', '[data-act="lock"]', { pre: 500 });

    await quietTo(d, 'INTRADAY', 4);
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await d.tap('p1', '[data-act="lock"]', { pre: 500 });

    await quietTo(d, 'GOPACS', 4);
    await d.until('host', () => !!document.querySelector('.hf-gp'), null, 8000);
    await d.until('p1', () => !!document.querySelector('.ds-bounty-panel'), null, 8000);
    await sleep(1200);

    await d.caption('Too many bricks crossing the cable turns it **red** — it is **overloaded**!', {
      narration: 'Look at the East–West map: the cable is glowing red because too many bricks want to cross at once. If nobody helps, it trips.',
    });
    await d.spotArea('host', '.hf-gp', { ms: 2600, pad: 4 });

    await d.slide('p1', '.ds-range', 3);
    await d.caption('The **Grid Guardian** sets the **GOPACS Bounty** (€100) to attract relief helpers.', {
      narration: 'The Grid Guardian slides the GOPACS bounty to one hundred euros so local players and helper robots step in.',
    });
    await d.spotArea('p1', '.ds-tier', { ms: 2000, pad: 4 }).catch(() => {});

    await d.caption('Helpers work in **pairs** (one East + one West). Gold **relief arcs** show each pair!', {
      narration: 'Relief works only in pairs: one player soaks up power on the exporting side while another injects on the importing side. Gold arcs connect each pair on the map.',
    });
    for (let i = 0; i < 2; i++) {
      bots.Marit.send({ t: 'gop', slot: 0 });
      await sleep(700 * d.speed + 60);
      bots[i ? 'Femke' : 'Pieter'].send({ t: 'gop', slot: 0 });
      await sleep(1100 * d.speed + 60);
    }
    await d.beat(1.8);

    await d.tap('host', '[data-act="next"]', {
      caption: 'Cable settled! Next, the **live grid** checks all four slots one final time.',
      narration: 'With the cable relieved, the live grid plays out the day, including a secret evening wind lull.',
      pre: 800,
    });
    await d.phase('LIVE', { level: 4 });
    await d.beat(1.5);

    await quietTo(d, 'RESULTS', 4);
    await d.until('host', () => !!document.getElementById('rv-ov'), null, 8000);
    await d.caption('The final **curtain-pull card** connects congestion management to the whole grid.', {
      narration: 'The Level 4 story card ties everything together: day-ahead auctions, intraday repairs, paired congestion relief, and fifty hertz balancing.',
    });
    await d.beat(5);
    await d.tap('host', '#rv-ov .rv-ok', { pre: 700 });
    await d.until('host', () => !document.getElementById('rv-ov'));
    await d.beat(1);

    await d.tap('host', '[data-act="next"]', {
      caption: 'Press **Final podium** to crown the winners by stars and euros!',
      narration: 'Press Final podium to celebrate the winners of each role across all four levels.',
      pre: 800,
    });
    await d.phase('FINAL', { level: 4 });
    await d.beat(4.5);
    await d.end();
  },
};
