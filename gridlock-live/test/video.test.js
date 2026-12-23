// The instruction video (test/video/script.mjs) without a browser and without a camera: the whole story is played on the real engine and the real
// pages. So a change in the game that the video does not know yet is an error here, and not a surprise when somebody makes the video again.
import fs from 'node:fs';
import { assert, check, LEVELS, ORDER } from './kit.js';
import { Dry } from './video/dry.mjs';
import { Film } from './video/film.mjs';
import { CHAPTERS } from './video/script.mjs';
import { mix, RATE, spoken } from './video/voice.mjs';

const films = new Map(); // the id of a chapter -> its film

console.log('video: the story');
for (const c of CHAPTERS) {
  await check(`${c.kick ? `${c.kick} · ` : ''}${c.title}: every tap works, and everything that gets a ring is there`, async () => {
    const f = new Film(new Dry(), c);
    await c.play(f);
    films.set(c.id, f);
    assert.deepEqual(f.people.refused.filter(([name]) => !name.startsWith('🤖')), [], 'somebody of the class got a "no"');
  });
}

console.log('video: the words');
const lines = [...films].flatMap(([id, f]) => f.lines.map((text) => ({ id, text })));
await check('every level of the game has a chapter, in the same order and with the name and the number of the game', () => {
  const ids = CHAPTERS.map((c) => c.id).filter((id) => ORDER.includes(id));
  assert.deepEqual(ids, [...ORDER]);
  CHAPTERS.filter((c) => LEVELS[c.id]).forEach((c) => assert.deepEqual([c.kick, c.title], [`Level ${ORDER.indexOf(c.id) + 1}`, LEVELS[c.id].name]));
});
await check('a line is short, has one or two gold words, and no real market name', () => {
  assert.ok(lines.length > 60, `${lines.length} lines`);
  for (const { id, text } of lines) {
    assert.ok(text.replace(/\*\*/g, '').length <= 112, `${id}: too long to read: ${text}`);
    assert.ok(!/undefined|null|NaN|\[object|\{|\}/.test(text), `${id}: ${text}`);
    assert.ok((text.match(/\*\*/g) || []).length % 2 === 0, `${id}: a gold word without an end: ${text}`);
    assert.ok(!/auto-?pilot|day[- ]ahead|intraday|imbalance|congestion|GOPACS|EPEX|TenneT/i.test(text), `${id}: ${text}`);
  }
});
await check('no chapter is longer than 80 seconds, and the whole video not longer than 8 minutes', () => {
  let all = 0;
  for (const [id, f] of films) {
    assert.ok(f.w.seconds > 20 && f.w.seconds < 80, `${id}: ${Math.round(f.w.seconds)} seconds`);
    all += f.w.seconds;
  }
  assert.ok(all < 480, `${Math.round(all)} seconds`);
});
await check('the voice reads euros, names and signs as words', () => {
  assert.equal(spoken('**Sanne** pays €1,000, and not €80.'), 'Sanna pays 1,000 euros, and not 80 euros.');
  assert.equal(spoken('... and that is it. Open **/control**!'), 'and that is it. Open slash control!');
  assert.equal(spoken('€40, €60, €80 ... But wait'), '40 euros, 60 euros, 80 euros. But wait');
  for (const { id, text } of lines) assert.ok(/^[\w ,.?!:'-]+$/.test(spoken(text)), `${id}: the voice does not know a sign in: ${spoken(text)}`);
});

console.log('video: the tools');
await check('sounds are put at their moment, and too loud together is not a problem', () => {
  const tone = new Float32Array(RATE / 10).fill(0.7);
  const wav = mix([{ at: 0.5, samples: tone }, { at: 0.5, samples: tone }, { at: 0.95, samples: tone, loud: 0.5 }], 1);
  assert.equal(wav.length, 44 + RATE * 2);
  const at = (s) => wav.readInt16LE(44 + Math.round(s * RATE) * 2);
  assert.deepEqual([at(0.4), at(0.55), at(0.7), at(0.97)], [0, 32767, 0, Math.round(0.35 * 32767)]);
});
await check('every file of the tool is used', () => {
  const dir = new URL('./video/', import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f !== 'README.md');
  const text = files.map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
  for (const f of files.filter((x) => x !== 'make.mjs')) assert.ok(text.includes(`/${f}'`) || text.includes(`'${f}'`), `${f} is not used by another file`);
  const { scripts } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(scripts.video, 'node test/video/make.mjs');
});
