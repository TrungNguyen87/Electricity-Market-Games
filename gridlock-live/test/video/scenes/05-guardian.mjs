// 05 - The Grid Guardian: peak-price forecaster (L1), live frequency dial + reserve (L2), pre-booking the vault (L3), cable bounty (L4).
import { host, phone } from '../layouts.mjs';
import { quickJoin, addBots, rosterIs, plan, lock, autofit, hostSend, freezeTimers, extendLive, keepLive, press, quietTo, quietLevel, tapLevel, sleep } from '../kit.mjs';

const SMART = [[2, 1], 2];
const NIGHT = [[0, 1], 0]; // car + laundry both at night: 3 bricks, exactly the fuse limit

export default {
  id: '05',
  slug: 'guardian',
  title: 'Grid Guardian',
  subtitle: 'Keep the whole country at 50 Hz',
  chip: 'Tutorial 05 · Grid Guardian',
  next: 'Levels 2 to 4: what gets harder',
  steps: 20,
  posterAt: 62,
  intro: 'In this video you play the Grid Guardian. You are the only player who looks after the whole country: you keep the grid at exactly fifty hertz.',
  outro: 'That was the Grid Guardian. In the last video the Game Master takes a tour of everything that gets harder from Level 2 to Level 4.',
  async run(d) {
    await d.layout([phone('p1', 80, 66, 1.0, 'Lotte · Grid Guardian', { vh: 780 }), host(640, 110, 'mid', 0.9, 'Game Master: the big screen')]);
    let bots, stopFit;
    const send = (m) => d.frame('p1').evaluate((x) => window.GL.player.send(x), m);
    const fit = () => { autofit(bots.Daan); autofit(bots.Marit); };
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
        await hostSend(d, { t: 'h:setting', key: 'planSec', value: 150 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('BRIEF', { level: 1 });
        await hostSend(d, { t: 'h:next' });
        await d.phase('PLAN', { level: 1 });
        fit();
        stopFit = d.interval(1500, () => { if (bots.Daan.S.pub && bots.Daan.S.pub.phase === 'PLAN') fit(); });
        await d.until('p1', () => !!document.querySelector('.ds-forecast'));
        await sleep(1200);
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 05 · Grid Guardian',
      title: 'Protect 50 Hz & Prevent Blackouts',
      goal: 'Keep the whole country at ==50.00 Hz== with **0 blackouts**, **0 cable trips**, and low spend.',
      role: 'You are the **Grid Operator** — the only player responsible for the entire national grid.',
      actions: 'Predict peak hours (L1), **pre-book** or fire **reserves** (L2–L3), and set **cable bounties** (L4).',
      why: 'Letting frequency hit **49.6 / 50.4 Hz** blacks out the country (**€100 fine each**); low bounties trip cables!',
      caption: 'Your mission: **stop blackouts before they happen** while keeping your reserve budget lean.',
      narration: 'Here is your mission as the Grid Guardian. You protect the whole country from blackouts and cable trips while keeping your budget lean. You predict peaks in Level 1, pre-book or fire backup reserves in Levels 2 and 3, and set cable bounties high enough in Level 4 so helpers actually show up.',
    });
    await d.snap('l1');

    // ───────── Level 1: the peak-price forecaster ─────────
    await d.caption('You are the **Grid Guardian**: you look after the whole country. In Level 1 you **predict the dearest hour**.', { narration: 'You are the Grid Guardian. Unlike the others, you look after the whole country. In Level 1 your job is a forecast: which time of day will be the most expensive?' });
    await d.spotArea('p1', '.ds-forecast', { ms: 3400, pad: 6 });
    await d.tap('p1', '[data-act="desk:predict"][data-slot="3"]', { caption: 'Prices move while the others plan. **Plant your flag** on the time you expect to be dearest.', narration: 'The prices move while the others are still planning. Plant your flag on the time of day you expect to be the dearest. We pick the evening, when the sun is gone.', pre: 900 });
    await d.beat(2.4);
    await d.snap('flag');
    await d.tap('p1', '[data-act="lock"]', { caption: 'Then **lock your forecast**.', narration: 'Then lock your forecast.', pre: 800 });
    stopFit();
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await d.until('host', () => window.GL.hostApp.H.pub.players.every((p) => p.locked));
    await press(d, { pre: 800 });
    await d.phase('CLEARING', { level: 1 });
    await d.until('p1', () => !!document.querySelector('.ds-verdict'));
    await d.beat(1.2);
    await d.caption('You score on the **final prices**. A right guess earns **3 stars**.', { narration: 'You score on the final prices. If your flag is on the most expensive time of day, you earn three stars.' });
    await d.spotArea('p1', '.ds-verdict', { ms: 3200, pad: 6 });
    await d.snap('verdict');

    // ───────── Level 2: LIVE ─────────
    await tapLevel(d, 2, { caption: 'From Level 2 the game goes **live**: the weather can surprise everybody.', narration: 'From Level 2 on the game goes live. After the market closes, the real weather can differ from the forecast, and that is when the Grid Guardian gets busy.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 2 });
    await quietTo(d, 'PLAN', 2);
    plan(bots.Pieter, ...SMART); fit(); await sleep(900);
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await send({ t: 'lock', v: true });
    await sleep(600);
    await quietTo(d, 'LIVE', 2);
    keepLive(d);
    await extendLive(d);
    await d.until('p1', () => !!document.querySelector('.ds-ss'));
    await sleep(1400);
    await d.snap('live0');
    await d.caption('The **dial** shows the grid\'s balance. **50 Hz** is perfect. Too much power makes it climb.', { narration: 'This brass dial shows the balance of the whole grid. Fifty hertz is perfect. Right now there is a little too much power, so the needle climbs, but it is still in the safe zone.' });
    await d.spotArea('p1', '.ds-ss', { ms: 4200, pad: 6 });
    await hostSend(d, { t: 'h:next' });                 // quiet slots go by
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 1 && window.GL.hostApp.H.pub.live.active);
    await extendLive(d); await sleep(900);
    await hostSend(d, { t: 'h:next' });
    await d.until('host', () => window.GL.hostApp.H.pub.live.slot === 2 && window.GL.hostApp.H.pub.live.active);
    await extendLive(d);
    await d.until('p1', () => !!document.querySelector('.ds-event'), null, 8000);
    await sleep(1200);
    await d.snap('storm');
    await d.caption('A **storm cloud**! The sun fades, power runs short and the frequency **falls**.', { narration: 'The afternoon brings a surprise: a storm cloud over the solar fields. The sun fades, there is not enough power, and the frequency falls.' });
    await d.spotArea('p1', '.ds-event', { ms: 2600, pad: 6 });
    await d.tap('p1', '[data-act="desk:reserve"][data-dir="up"]', { caption: 'Press **UPWARD RESERVE** to add one brick of power. Live backup costs **€150** each.', narration: 'Press Upward reserve to add one brick of backup power. Live emergency backup is expensive: one hundred and fifty euros for every brick.', pre: 900 });
    await d.beat(1.2);
    await d.snap('reserve1');
    for (let i = 0; i < 3; i++) { await d.tap('p1', '[data-act="desk:reserve"][data-dir="up"]', { pre: 600, post: 350 }).catch(() => {}); await d.beat(0.5); }
    await d.until('p1', () => /restored|nothing to do|balanced/i.test(document.querySelector('.ds-banner') ? document.querySelector('.ds-banner').textContent : ''), null, 8000).catch(() => {});
    await d.snap('restored');
    await d.caption('Keep pressing until the dial is back at **50 Hz**. Every brick comes out of your **treasury**.', { narration: 'Keep pressing until the dial is back at fifty hertz. Every brick is paid from your treasury, so a Guardian who reacts early and wisely stays in budget.' });
    await d.spotArea('p1', '.ds-treasury', { ms: 2600, pad: 8 });
    await d.caption('The other button, **DOWNWARD ABSORB**, stays locked: it only works when there is **too much** power.', { narration: 'The other button, Downward absorb, is locked right now. It only works in the opposite case, when there is too much power on the grid and one brick has to be taken away.' });
    await d.spot('p1', '[data-act="desk:reserve"][data-dir="down"]', { ms: 3600 });

    // ───────── Level 3: pre-book ─────────
    await tapLevel(d, 3, { caption: 'In Level 3 you can **pre-book** backup, before the problem happens.', narration: 'In Level 3 you can book your backup in advance, before the problem happens. That is cheaper.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 3 });
    await quietTo(d, 'PLAN', 3);
    fit(); await sleep(700);
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await send({ t: 'lock', v: true });
    await sleep(500);
    await quietTo(d, 'INTRADAY', 3);
    await d.until('p1', () => !!document.querySelector('.ds-drawers'));
    await sleep(1200);
    await d.snap('vault');
    await d.caption('The **Spinning Reserve Vault**: pre-book for **€100**, or pay **€150** live.', { narration: 'This is the Spinning Reserve Vault. Booking a backup brick now costs one hundred euros. Waiting for the emergency costs one hundred and fifty. Brick for brick, planning ahead saves fifty euros.' });
    await d.spotArea('p1', '.ds-prices', { ms: 3200, pad: 8 });
    await d.tap('p1', '[data-act="desk:prebuy"][data-slot="3"]', { caption: 'The radar says the wind drops in the **evening**. Pre-book two crates for it.', narration: 'The weather radar warns that the wind drops in the evening, so book two crates for the evening now.', pre: 900 });
    await d.beat(1.2);
    await d.tap('p1', '[data-act="desk:prebuy"][data-slot="3"]', { pre: 600 });
    await d.beat(2);
    await d.snap('booked');
    await d.caption('Your booked **crates** wait in the vault for the evening. Each one makes a later reserve press **free**.', { narration: 'Your booked crates wait in the vault until the evening. When the problem comes, each booked crate makes one reserve press free, because you already paid for it.' });
    await d.spotArea('p1', '.ds-drawers', { ms: 3600, pad: 6 });

    // ───────── Level 4: the cable bounty ─────────
    await tapLevel(d, 4, { caption: 'In Level 4 the **cable between East and West** can overload.', narration: 'In Level 4 power cannot simply teleport. The cable between the East and the West has a maximum size, and it can overload.', pre: 900 });
    await d.tap('host', '#gl-modal-ok', { pre: 900 }); // the host asks first (in-page dialog)
    await d.phase('BRIEF', { level: 4 });
    await quietTo(d, 'PLAN', 4);
    plan(bots.Pieter, ...NIGHT); plan(bots.Femke, ...NIGHT); plan(bots.Greta, ...SMART); fit(); await sleep(900);
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await send({ t: 'lock', v: true });
    await sleep(600);
    await quietTo(d, 'INTRADAY', 4);
    await send({ t: 'lock', v: true });
    for (const n of ['Pieter', 'Greta', 'Femke', 'Daan', 'Marit']) lock(bots[n]);
    await sleep(600);
    await quietTo(d, 'GOPACS', 4);
    await d.until('p1', () => !!document.querySelector('.ds-bounty-panel'));
    await sleep(1400);
    await d.snap('cable');
    await d.caption('The **cable is overloaded**: 5 bricks want to cross, and it only holds 3.', { narration: 'Here is the cable. Five bricks want to cross, but it only holds three. If nobody helps, the cable trips and producers lose bricks.' });
    await d.spotArea('p1', '.ds-cables', { ms: 3600, pad: 6 });
    await d.slide('p1', '.ds-range', 0);
    await d.caption('You set a **bounty**. A low bounty of **€30**: no helper robots join.', { narration: 'Your tool is the bounty: a payment for every brick a helper moves. If you offer only thirty euros, no helper robot bothers to join.' });
    await d.spotArea('p1', '.ds-tier', { ms: 2600, pad: 6 });
    await d.slide('p1', '.ds-range', 3);
    await d.caption('At **€100** all the helper robots join. It costs you more, but the cable is saved.', { narration: 'At one hundred euros every helper robot joins. It costs you more, but it saves the cable.' });
    await d.spotArea('p1', '.ds-tier', { ms: 2400, pad: 6 });
    // helpers answer in PAIRS: one soaks up in the exporting region, one injects in the other
    for (let i = 0; i < 2; i++) { bots.Marit.send({ t: 'gop', slot: 0 }); await sleep(700); bots[i ? 'Femke' : 'Pieter'].send({ t: 'gop', slot: 0 }); await sleep(900); }
    await d.caption('Helpers work in **pairs**: one soaks up power on one side, one injects on the other.', { narration: 'The helpers work in pairs. One soaks up power on the crowded side, and one feeds power in on the other side. Each pair relieves the cable by one brick.' });
    await d.spotArea('p1', '.ds-relief', { ms: 3200, pad: 6 }).catch(() => {});
    await d.snap('relief');
    await d.caption('Your toolbox: **predict** early, **pre-book** when you can, press the **reserve** only when needed, and pay a **bounty** that is high enough.', { narration: 'So the Grid Guardian has four tools. Predict the dear hour early. Pre-book backup when you can see trouble coming. Press the reserve only when the grid needs it. And pay a bounty that is high enough to bring the helpers in.' });
    await d.spotArea('p1', '.ds-bounty-panel', { ms: 4600, pad: 6 }).catch(() => {});
    await d.end();
  },
};
