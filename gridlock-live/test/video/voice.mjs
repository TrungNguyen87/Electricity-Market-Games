// Spoken lines for the video, made on this computer by Piper (voice.py). Every line is made once, and kept in a folder.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RATE = 48000; // samples per second, of everything that you hear

// Words that an English voice reads in a wrong way, and how to write them for the voice
const READ = [[/\bSanne\b/g, 'Sanna'], [/\bLotte\b/g, 'Lotta'], [/\bHEMS\b/g, 'Hems'], [/\/control\b/g, 'slash control'], [/GridLock/g, 'Grid Lock']];

/** How the voice reads a line: €1,000 is "1,000 euros", and the marks for the gold words are gone. */
export function spoken(text) {
  const plain = text.replace(/\*\*/g, '').replace(/€(\d+(?:,\d{3})*)/g, '$1 euros').replace(/^\s*\.\.\.\s*/, '').replace(/\s*\.\.\.\s*/g, '. ').trim();
  return READ.reduce((s, [word, sound]) => s.replace(word, sound), plain);
}

/** A program that we can start, or null. */
const works = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() || cmd : null; };
const venv = path.join(HERE, '..', '..', '..', '.venv-video');
const pythons = () => [process.env.PYTHON, path.join(venv, 'bin', 'python'), path.join(venv, 'Scripts', 'python.exe'), 'python3', 'python'].filter(Boolean);

/** ffmpeg: on this computer, or the one that the Python package imageio-ffmpeg brings along. */
export function findFfmpeg() {
  const own = process.env.FFMPEG_PATH || 'ffmpeg';
  if (works(own, ['-version'])) return own;
  for (const python of pythons()) {
    const file = works(python, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']);
    if (file) return file;
  }
  throw new Error('ffmpeg is missing. Install it (https://ffmpeg.org), or: pip install imageio-ffmpeg. Or say where it is: FFMPEG_PATH=...');
}

// Piper has a new name inside Python, piper_tts, and the old one will stop. An older Piper only knows the old one.
const PIPER = 'import importlib.util as u; print(next(n for n in ("piper_tts", "piper") if u.find_spec(n)))';

export class Voice {
  /** The voice, or a text that says why there is none. `name` = a voice of Piper. The first time it is downloaded (about 110 MB), and it stays in .venv-video. */
  static async open({ name, speed, dir, ffmpeg }) {
    const python = pythons().find((p) => works(p, ['-c', PIPER]));
    if (!python) return 'Piper is not installed on this computer (see README.md in test/video)';
    const models = path.join(venv, 'voices');
    const model = path.join(models, `${name}.onnx`);
    if (!fs.existsSync(model)) {
      console.log(`  downloading the voice ${name} ...`);
      fs.mkdirSync(models, { recursive: true });
      const r = spawnSync(python, ['-W', 'ignore', '-m', `${works(python, ['-c', PIPER])}.download_voices`, name, '--download-dir', models], { encoding: 'utf8' });
      if (!fs.existsSync(model)) return `the voice ${name} can not be downloaded: ${(r.stderr || '').trim().split('\n').pop()}`;
    }
    const v = Object.assign(new Voice(), { name, speed, dir, ffmpeg });
    fs.mkdirSync(dir, { recursive: true });
    v.child = spawn(python, ['-W', 'ignore', path.join(HERE, 'voice.py'), model, String(speed)], { stdio: ['pipe', 'pipe', 'inherit'] });
    v.answers = readline.createInterface({ input: v.child.stdout })[Symbol.asyncIterator]();
    await v.answers.next(); // "ready"
    v.queue = Promise.resolve();
    return v;
  }

  /** The samples of a line, and how many seconds it is. */
  clip(text) {
    const file = path.join(this.dir, `${crypto.createHash('sha1').update(`${this.name} ${this.speed} ${spoken(text)}`).digest('hex').slice(0, 16)}.wav`);
    this.queue = this.queue.then(async () => {
      if (fs.existsSync(file)) return;
      this.child.stdin.write(`${JSON.stringify({ text: spoken(text), file: `${file}.new` })}\n`);
      if ((await this.answers.next()).value !== 'ok') throw new Error(`the voice could not say: ${text}`);
      fs.renameSync(`${file}.new`, file);
    });
    return this.queue.then(() => {
      const samples = readSamples(this.ffmpeg, file);
      return { samples, seconds: samples.length / RATE };
    });
  }

  close() {
    this.child.stdin.end();
  }
}

/** A sound file as numbers between -1 and 1, one channel. */
export function readSamples(ffmpeg, file) {
  const r = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg can not read ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2).slice();
}

/** One long sound out of many: [{ at (seconds), samples, loud }], as the numbers of a WAV file with 16 bits. */
export function mix(sounds, seconds) {
  const all = new Float32Array(Math.ceil(seconds * RATE));
  for (const { at, samples, loud = 1 } of sounds) {
    const from = Math.round(at * RATE);
    for (let i = Math.max(0, -from); i < samples.length && from + i < all.length; i++) all[from + i] += samples[i] * loud;
  }
  const data = Buffer.alloc(44 + all.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + all.length * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(all.length * 2, 40);
  for (let i = 0; i < all.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, all[i])) * 32767), 44 + i * 2);
  return data;
}
