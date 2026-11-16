// TEMPLATE + SMOKE TEST. Copy this file to scenes/07-my-scene.mjs to add a video (README.md explains every call).
//   node test/video/record.mjs --only smoke            records this scene
//   node test/video/record.mjs --only smoke --fast     dry run in ~10 s (no video)
import { host, phone } from '../layouts.mjs';

export default {
  id: '00',
  slug: 'smoke',
  title: 'Smoke test',
  subtitle: 'host + one phone',
  chip: 'Tutorial 00 · Smoke test',
  next: 'nothing',
  steps: 5,
  intro: 'A tiny scene that checks the director.',
  outro: 'That was the smoke test.',
  async run(d) {
    await d.layout([host(24, 76, 'mid', 0.9), phone('p1', 1230, 70, 1.0, 'Sanne', { bar: '<b>192.168.1.20:3000</b>' })]);
    await d.title({
      setup: async () => {
        await d.startServer();
        await d.load('host', '/host');
        await d.load('p1', '/');
      },
    });
    const code = await d.hostCode();
    await d.caption('The big screen shows a **4-letter room code**.', { narration: 'Look at the big screen.' });
    await d.spotArea('host', '.hf-code, .hf-room, [class*=code]', { ms: 1500 }).catch(() => {});
    await d.type('p1', '#code', code, { caption: 'On the phone: type the code.' });
    await d.type('p1', '#name', 'Sanne', { caption: 'Then your name.' });
    await d.tap('p1', '[data-act="join"]', { caption: 'Press **Join game**.' });
    await d.until('p1', () => !!document.querySelector('[data-act="role"]'));
    await d.tap('p1', '[data-act="role"][data-role="HOUSEHOLD"]', { caption: 'Pick a role card.' });
    await d.beat(2);
    await d.end();
  },
};
