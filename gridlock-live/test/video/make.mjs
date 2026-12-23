#!/usr/bin/env node
// Makes the instruction video of the game: `npm run video`. The story is in script.mjs. See README.md in this folder.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../visual/lib.mjs';
import { Camera, heard } from './camera.mjs';
import { Dry } from './dry.mjs';
import { Film } from './film.mjs';
import { CHAPTERS } from './script.mjs';
import { Voice, findFfmpeg, mix } from './voice.mjs';

const HELP = `
npm run video -- [options]

  (nothing)           all chapters, and the complete video, in docs/videos/. It takes about two times as long as the video itself
  --only NAMES        only these chapters, for example --only auction,race. The complete video is made again when all chapters are there
  --check             no film, only one picture of every line: a quick look at a change in the story
  --voice NAME|no     another voice of Piper (standard: en_GB-cori-high), or no voice
  --speed N           how slowly the voice speaks: 1 is normal, 1.2 is slower (standard: 1.15)
  --out DIR           another folder

  chapters: ${CHAPTERS.map((c) => c.id).join(', ')}
`;
const args = process.argv.slice(2);
const option = (name, standard) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : standard);
if (args.includes('--help')) {
  console.log(HELP);
  process.exit(0);
}
const only = option('only', '').split(',').filter(Boolean);
const strange = only.filter((id) => !CHAPTERS.some((c) => c.id === id));
if (strange.length) {
  console.error(`There is no chapter ${strange.join(', ')}.${HELP}`);
  process.exit(1);
}
const check = args.includes('--check');
const out = path.resolve(option('out', fileURLToPath(new URL('../../../docs/videos', import.meta.url))));
const work = path.join(out, '.work'); // the spoken lines, and the pictures of the chapter that is filmed. You can throw it away
const FPS = 30;

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nameOf = (c) => `${CHAPTERS.indexOf(c)}-${slug(c.id === 'start' ? 'start' : c.title)}`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const freePort = () => new Promise((done) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });

/** Subtitles: every line with its time, in the format of .srt files. */
function subtitles(lines) {
  const at = (s) => { const ms = Math.round(s * 1000); return `${new Date(ms).toISOString().slice(11, 19)},${String(ms % 1000).padStart(3, '0')}`; };
  return lines.map((l, i) => `${i + 1}\n${at(l.at)} --> ${at(Math.min(l.at + l.seconds, lines[i + 1] ? lines[i + 1].at : Infinity))}\n${l.text.replace(/\*\*/g, '')}\n`).join('\n');
}

let ffmpeg;
const run = (list) => new Promise((done, fail) => {
  const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...list], { stdio: ['ignore', 'inherit', 'pipe'] });
  let wrong = '';
  p.stderr.on('data', (d) => (wrong += d));
  p.on('exit', (code) => (code === 0 ? done() : fail(new Error(`ffmpeg: ${wrong.slice(-900)}`))));
});

/** Pictures and sounds become a film. */
async function encode(camera, { list, seconds }, file) {
  const at = (name) => path.join(camera.dir, name);
  const pictures = list.map((f) => `file '${path.basename(f.file)}'\nduration ${f.seconds.toFixed(4)}`).join('\n');
  fs.writeFileSync(at('list.txt'), `ffconcat version 1.0\n${pictures}\nfile '${path.basename(list[list.length - 1].file)}'\n`);
  // the sounds of the game are soft, under the voice
  const sounds = camera.sounds.map((s) => (s.samples ? s : { at: s.at, samples: heard.get(s.name) || [], loud: 0.5 * s.vol }));
  fs.writeFileSync(at('sound.wav'), mix(sounds, seconds));
  await run(['-f', 'concat', '-safe', '0', '-i', at('list.txt'), '-i', at('sound.wav'), '-vf', `fps=${FPS},format=yuv420p`, '-af', 'loudnorm=I=-17:TP=-1.5:LRA=11', '-ar', '48000',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-g', String(FPS * 5), '-c:a', 'aac', '-b:a', '128k', '-t', seconds.toFixed(3), '-movflags', '+faststart', file]);
}

/** All chapters after each other, with marks to jump to. */
async function together(done) {
  const file = path.join(out, 'gridlock-live.mp4');
  let from = 0;
  const marks = [];
  const lines = [];
  for (const c of CHAPTERS) {
    const { seconds, lines: own } = done[c.id];
    marks.push({ from, to: from + seconds, title: c.id === 'start' ? 'Start' : [c.kick, c.title].filter(Boolean).join(': ') });
    lines.push(...own.map((l) => ({ ...l, at: l.at + from })));
    from += seconds;
  }
  const at = (name) => path.join(work, name);
  fs.writeFileSync(at('chapters.txt'), CHAPTERS.map((c) => `file '${path.join(out, `${nameOf(c)}.mp4`).replace(/'/g, "'\\''")}'`).join('\n'));
  fs.writeFileSync(at('marks.txt'), `;FFMETADATA1\ntitle=GridLock Live: how to play\n${marks.map((m) => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(m.from * 1000)}\nEND=${Math.round(m.to * 1000)}\ntitle=${m.title}\n`).join('')}`);
  await run(['-f', 'concat', '-safe', '0', '-i', at('chapters.txt'), '-i', at('marks.txt'), '-map', '0', '-map_metadata', '1', '-map_chapters', '1', '-c', 'copy', '-movflags', '+faststart', file]);
  fs.writeFileSync(path.join(out, 'gridlock-live.srt'), subtitles(lines));
  console.log(`\n${file}\n${clock(from)} minutes, ${(fs.statSync(file).size / 1e6).toFixed(0)} MB\n${marks.map((m) => `  ${clock(m.from)}  ${m.title}`).join('\n')}`);
}

// ───────────── the work ─────────────
if (!check) ffmpeg = findFfmpeg();
fs.mkdirSync(work, { recursive: true });
let voice = null;
if (!check && option('voice') !== 'no') {
  voice = await Voice.open({ name: option('voice', 'en_GB-cori-high'), speed: Number(option('speed', 1.15)), dir: path.join(work, 'lines'), ffmpeg });
  if (typeof voice === 'string') {
    console.log(`  No voice: ${voice}.\n  The video gets no voice, only the words in the picture.`);
    voice = null;
  }
}

const chapters = CHAPTERS.filter((c) => !only.length || only.includes(c.id));
for (const c of chapters) { // first without a browser: a mistake in the story shows at once, and the voice can say all its lines before the filming starts
  const film = new Film(new Dry(), c);
  await c.play(film);
  if (voice) for (const line of film.lines) await voice.clip(line);
}

// The game runs in this same process. The address is one that people know from a classroom, and not the one of this computer
process.env.PORT = String(await freePort());
process.env.PUBLIC_URL = 'http://192.168.1.20:3000';
const say = console.log;
console.log = () => {};
const { rooms, server } = await import('../../server/server.js');
if (!server.listening) await once(server, 'listening');
console.log = say;

const note = path.join(work, 'made.json'); // what is known about the chapters that are there
const made = fs.existsSync(note) ? JSON.parse(fs.readFileSync(note, 'utf8')) : {};
const browser = await launchBrowser({ args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
for (const c of chapters) {
  const camera = await Camera.open({ browser, port: Number(process.env.PORT), rooms, voice, still: check, dir: path.join(check ? path.join(os.tmpdir(), 'gridlock-video') : work, nameOf(c)) });
  const film = new Film(camera, c);
  try {
    await c.play(film);
    await camera.wait(check ? 0 : 700);
    await camera.shot();
    if (!check) {
      const reel = await camera.stop();
      const file = path.join(out, `${nameOf(c)}.mp4`);
      await encode(camera, reel, file);
      fs.rmSync(camera.dir, { recursive: true, force: true }); // the pictures of one chapter are about 0.5 GB
      const lines = camera.lines.map(({ at, text, seconds }) => ({ at, text, seconds }));
      fs.writeFileSync(file.replace(/mp4$/, 'srt'), subtitles(lines));
      made[c.id] = { seconds: Math.round(reel.seconds * FPS) / FPS, lines };
      fs.writeFileSync(note, JSON.stringify(made));
      say(`✓ ${c.id}: ${clock(reel.seconds)}, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, ${camera.speed} pictures per second`);
    } else say(`✓ ${c.id}: ${camera.shots} pictures in ${camera.dir}`);
  } catch (e) {
    failed++;
    say(`✗ ${c.id}, after "${film.lines[film.lines.length - 1]}": ${e.stack}`);
    await camera.page.screenshot({ path: path.join(camera.dir, 'wrong.png') }).catch(() => {});
  }
  for (const w of camera.wrong) say(`    ${w}`);
  await camera.close();
}
await browser.close();
if (voice) voice.close();
if (!check && !failed && CHAPTERS.every((c) => made[c.id] && fs.existsSync(path.join(out, `${nameOf(c)}.mp4`)))) await together(made);
process.exit(failed ? 1 : 0);
