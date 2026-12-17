// 01 - Start the game: from the terminal to the first briefing.
import { host, phone } from '../layouts.mjs';
import { captureNpmStart, joinPhone, press, sleep } from '../kit.mjs';

const PHONE_X = 1452;
const bar = '<b>192.168.1.20:3000</b>';

export default {
  id: '01',
  slug: 'start-the-game',
  title: 'Start the game',
  subtitle: 'From the terminal to the first briefing',
  chip: 'Tutorial 01 · Start the game',
  next: 'Run a level as the Game Master',
  steps: 20,
  posterAt: 52,
  intro: 'Welcome to GridLock Live. In this first video you will start the game on one computer, open the lobby on the big screen, and let three players join with their phones.',
  outro: 'The game is running and everybody has seen the briefing. In the next video the Game Master runs a whole level.',
  async run(d) {
    const real = await captureNpmStart(); // the genuine `npm start` output (port / LAN address masked to 3000 / 192.168.1.20)
    await d.layout([
      { ...host(20, 66, 'bar', 1, 'Game Master: the big screen'), hidden: true, bar: '<b>localhost:3000</b>/host' },
      phone('p1', PHONE_X, 66, 1.0, 'Sanne', { bar, hidden: true }),
      phone('p2', PHONE_X, 66, 1.0, 'Pieter', { bar, hidden: true }),
      phone('p3', PHONE_X, 66, 1.0, 'Greta', { bar, hidden: true }),
    ]);

    await d.title({
      min: 4.0,
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        for (const id of ['p1', 'p2', 'p3']) await d.load(id, '/');
        await d.page.evaluate(() => window.__stage.term.open('t', { x: 180, y: 76, w: 1560, h: 846, title: 'Terminal' }));
        await d.page.evaluate(() => window.__stage.term.prompt('t', '~/Electricity-Market-Games'));
      },
    });

    await d.missionCard({
      kicker: 'Tutorial 01 · Setup & Lobby',
      title: 'Start a Balanced Classroom Room',
      goal: 'Open the projector lobby and connect **phones or CPUs** into a balanced room.',
      role: 'You are the **Game Master** setting up the live market on one computer.',
      actions: 'Start the server, share the **QR code**, balance roles, and set **CPU difficulty**.',
      why: 'Every role depends on the others — missing a role means nobody feels the ==supply-vs-demand== tension.',
      caption: 'Goal: **set up a balanced room** so every player sees how their choices affect the whole grid.',
      narration: 'Before you touch a button, here is your goal. As Game Master, you open the projector lobby and build a balanced room with Households, Producers, and a Grid Guardian. If a role is missing, nobody feels the market tension, so you can reassign roles or add smart CPUs.',
    });

    // ───────── the terminal ─────────
    const typeCmd = async (cmd) => {
      await d.page.evaluate(([c, ms]) => window.__stage.term.type('t', c, ms), [cmd, Math.round(80 * d.speed + 10)]);
      await sleep(350 * d.speed);
      await d.page.evaluate(() => window.__stage.term.enter('t'));
    };
    const prompt = (cwd) => d.page.evaluate((c) => window.__stage.term.prompt('t', c), cwd);
    const line = (txt, cls) => d.page.evaluate(([t, c]) => window.__stage.term.line('t', t, c), [txt, cls || '']);

    await d.caption('Open a terminal and go to the **gridlock-live** folder.', { narration: 'To start, open a terminal on the computer that will run the game, and go into the gridlock-live folder.' });
    await typeCmd('cd gridlock-live');
    await prompt('~/Electricity-Market-Games/gridlock-live');

    await d.caption('The first time only: install the game with **npm install**.', { narration: 'The very first time, install the packages with npm install. You only need to do this once per computer, so we skip the waiting here.' });
    await typeCmd('npm install');
    await line('# only needed once per computer', 'cm');
    await prompt('~/Electricity-Market-Games/gridlock-live');

    await d.caption('Start the game server with **npm start**.', { narration: 'Now start the game server with npm start.' });
    await typeCmd('npm start');
    for (const l of real) { await line(l, /^\s+(Host|Players)/.test(l) ? 'ok' : ''); await sleep(180 * d.speed); }
    await prompt('~/Electricity-Market-Games/gridlock-live');

    await d.snap('terminal');
    await d.caption('The server prints a **host address** for the big screen and an address for **phones**.', { narration: 'The server tells you two addresses. The host screen address is for the big screen or projector, and the second address is what the players type on their phones.' });
    // ring both addresses in the terminal (the terminal lives on the stage page itself, not in an app frame)
    await d.page.evaluate(() => Promise.all([...document.querySelectorAll('.term .url')].map((el) => window.__dir.spot(el, 3200, 10))));

    // ───────── the lobby on the big screen ─────────
    await d.caption('Open the host address in a browser on the big screen or projector.', { narration: 'Open the host address in a browser on the computer connected to the projector.' });
    await d.page.evaluate(() => window.__stage.term.close('t'));
    await d.show('host', true);
    await d.beat(1.2);

    await d.caption('The lobby shows a **4-letter room code**, a **QR code** and the web address for phones.', { narration: 'This is the lobby. It shows a four letter room code, a QR code and the web address. Everything a player needs is on this one screen.' });
    await d.snap('lobby');
    await d.spotArea('host', '.hf-hero', { ms: 3000, pad: 6 });
    await d.caption('Every phone must be on the **same Wi-Fi** as this computer. No luck? Use a **phone hotspot**.', { narration: 'One rule: every phone must be on the same Wi-Fi network as this computer. If a school network blocks it, switch on the hotspot of a spare phone and connect everybody to that. The link under the code lets you change the address if it shows the wrong one.' });
    await d.spot('host', '[data-act="editurl"]', { ms: 3400, scroll: false });

    // ───────── three phones join ─────────
    const code = await d.hostCode();
    await d.show('p1', true);
    await d.caption('On a phone, open that address and type the **room code**.', { narration: 'On their phone, each player opens the address from the big screen. Sanne types the room code first.' });
    await d.type('p1', '#code', code);
    await d.type('p1', '#name', 'Sanne', { caption: 'Type your first name.', narration: 'Then she types her name.' });
    await d.tap('p1', '[data-act="join"]', { caption: 'Press **Join game**.', narration: 'And presses Join game.' });
    await d.until('p1', () => !!document.querySelector('[data-act="role"]'));
    await d.beat(1.6);
    await d.tap('p1', '[data-act="role"][data-role="HOUSEHOLD"]', { caption: 'Pick a role card. Sanne takes **Household**.', narration: 'Now she picks a role card. Sanne takes Household: she runs a smart home with a car, a washing machine and a battery.' });
    await d.until('p1', () => window.GL.player.S.me.role === 'HOUSEHOLD');
    await d.beat(1);

    // Pieter + Greta: same steps, shown quickly
    await d.show('p1', false);
    await d.show('p2', true);
    await d.caption('Pieter joins from his own phone and picks **Producer**.', { narration: 'Pieter joins the same way from his own phone. He picks Producer, the person who runs the power plants.' });
    await joinPhone(d, 'p2', { code, name: 'Pieter', role: 'PRODUCER' });
    await d.beat(0.8);
    await d.show('p2', false);
    await d.show('p3', true);
    await d.caption('Greta joins too, and also picks **Household**.', { narration: 'Greta joins as well. She picks Household too, so the team is a little unbalanced. We will fix that in a moment.' });
    await joinPhone(d, 'p3', { code, name: 'Greta', role: 'HOUSEHOLD' });
    await d.beat(0.8);

    await d.snap('roster');
    await d.caption('The roster fills with **meeples**. A green dot means the phone is connected.', { narration: 'On the big screen the roster fills with little meeples, one per player. A green dot means the phone is connected.' });
    await d.spotArea('host', '.hf-roster', { ms: 3000, pad: 4 });

    // ───────── the Game Master tunes the room ─────────
    const greta = '.hf-seat:has(.hf-seat-n[title="Greta"]) [data-act="cycle"]';
    await d.snap('joined');
    await d.tap('host', greta, { caption: 'Two Households and no Guardian? **Tap a role chip** to change a role.', narration: 'Two households and no Guardian. The Game Master can fix that: tap a player\'s role chip to move them to the next role.' });
    await d.tap('host', greta, { pre: 600 });
    await d.until('host', () => window.GL.hostApp.H.pub.players.some((p) => p.name === 'Greta' && p.role === 'GUARDIAN'));
    await d.caption('Greta is now the **Guardian** and her phone changed with it.', { narration: 'Greta is now the Grid Guardian, and her phone updated at once.' });
    await d.beat(1.5);

    await d.tap('host', '[data-act="set"][data-key="planSec"][aria-label*="more"]', { caption: 'Planning takes 90 seconds. Tap **+** to add 10 more.', narration: 'The Game Master can also change the timers. Tap plus to give the planning phase ten more seconds.' });
    await d.until('host', () => window.GL.hostApp.H.pub.settings.planSec === 100);

    await d.caption('**Auto-advance** moves on by itself when time is up. Untick it to step by hand.', { narration: 'The auto-advance box lets the game move on by itself when the timer ends or everybody is ready. Untick it if you want to press every button yourself.' });
    await d.spot('host', '.hf-auto', { ms: 2600 });

    // ───────── start! ─────────
    await d.tap('host', '[data-act="next"]', { caption: 'Press **START GAME**.', narration: 'When everyone is in, press Start game.', pre: 1100 });
    await d.phase('BRIEF', { level: 1 });
    await d.caption('Host and phones now show the **Level 1 briefing**.', { narration: 'Everyone now sees the Level 1 briefing: on the big screen, and on every phone with a message for that role.' });
    await d.show('p3', true);
    await d.beat(2.2);
    await d.snap('brief-p3');
    await d.show('p3', false);
    await d.show('p2', true);
    await d.beat(2.2);
    await d.show('p2', false);
    await d.show('p1', true);
    await d.beat(2.2);
    await d.snap('brief-p1');
    await d.end();
  },
};
