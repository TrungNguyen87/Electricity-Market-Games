#!/usr/bin/env node
// Puts the chapter / caption times on the timeline of the ENCODED video.
//
// Why: the director notes a chapter time with Date.now() when it asks the stage page to change the caption, but the encoded video is built from
// the screencast frame timestamps. Under load (a busy 4-CPU machine) the two clocks drift apart by up to ~1 s over a 2 minute video (the .srt then
// shows a caption up to a second before the burned-in one). The fix does not depend on the cause: look at the finished mp4, find the instants where the
// caption bar really changes, and snap every chapter to its change.
//
//   node test/video/align.mjs [DIR=docs/videos] [--check] [--only 03,05]
//                                                              re-times manifest.json, the .srt files and narration.md in place
//                                                              (--check: only print the offsets, change nothing; --only: ids or file names)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toSrt, FFMPEG_BIN } from './director.mjs';
import { writeManifest } from './manifest.mjs';

/** seconds at which the caption text region of the video changes (cluster starts) */
export function captionChanges(mp4, { fps = 25, thr = 1.5 } = {}) {
  const W = 480, H = 36, FR = W * H;
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG_BIN, ['-v', 'error', '-i', mp4, '-vf', `fps=${fps},crop=1700:140:200:940,scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const hist = [];
    let buf = Buffer.alloc(0);
    let n = 0;
    const starts = [];
    let quiet = 99; // frames since the last above-threshold diff
    const diff3 = (a, b) => { let s = 0; for (let i = 0; i < FR; i++) s += Math.abs(a[i] - b[i]); return s / FR; };
    p.stdout.on('data', (chunk) => {
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
      while (buf.length >= FR) {
        const f = Uint8Array.from(buf.subarray(0, FR));
        buf = buf.subarray(FR);
        hist.push(f);
        if (hist.length > 4) hist.shift();
        if (hist.length === 4) {
          const d = diff3(f, hist[0]); // against 3 frames back: catches fades as well as instant swaps
          if (d > thr) { if (quiet >= 4) starts.push(n / fps); quiet = 0; } else quiet++;
        }
        n++;
      }
    });
    p.on('exit', (c) => (c === 0 ? resolve(starts) : reject(new Error('ffmpeg exited ' + c))));
  });
}

/**
 * times = chapter start times (s) as recorded; changes = detected caption changes. Chapter 0 (the title card) and chapter 1 (the first caption,
 * which appears while the title card is still fading out, so its onset cannot be seen) keep their recorded time.
 * Every other chapter is snapped to the nearest change in [-1.2 s, +2.0 s] around (recorded time + the shift found so far).
 * Returns { times, shifts, missed }.
 */
export function alignChapters(times, changes, { lo = -1.2, hi = 2.0 } = {}) {
  const out = times.slice();
  const shifts = times.map(() => 0);
  let shift = 0, last = -1, missed = 0;
  for (let i = 2; i < times.length; i++) {
    const e = times[i] + shift;
    let best = null;
    for (const c of changes) {
      if (c <= last + 0.5) continue;
      const d = c - e;
      if (d < lo || d > hi) continue;
      if (best == null || Math.abs(d) < Math.abs(best - e)) best = c;
    }
    if (best == null) { missed++; out[i] = +(times[i] + shift).toFixed(2); shifts[i] = shift; continue; }
    shift = best - times[i];
    last = best;
    out[i] = +best.toFixed(2);
    shifts[i] = +shift.toFixed(2);
  }
  return { times: out, shifts, missed };
}

/** .srt cues from chapters: a cue lasts until the next chapter (the last one until the end of the video) */
export function cuesFromChapters(chapters, duration) {
  return chapters.map((c, i) => ({
    start: c.t,
    end: i + 1 < chapters.length ? chapters[i + 1].t : duration,
    text: i === 0 ? c.caption.replace(/: /, ' - ') : c.caption,
  })).filter((c) => c.end - c.start > 0.2);
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const oi = args.indexOf('--only');
  const only = oi >= 0 ? args[oi + 1].split(',').map((x) => x.trim()) : null;
  const HERE = path.dirname(fileURLToPath(import.meta.url));
  const dir = path.resolve(args.find((a, i) => !a.startsWith('--') && (oi < 0 || i !== oi + 1)) || path.join(HERE, '..', '..', '..', 'docs', 'videos'));
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const entries = [];
  for (const v of manifest) {
    if (!fs.existsSync(path.join(dir, v.file))) continue;
    if (only && !only.some((x) => v.file === x || v.file.startsWith(x))) continue;
    const changes = await captionChanges(path.join(dir, v.file));
    const { times, shifts, missed } = alignChapters(v.chapters.map((c) => c.t), changes);
    const worst = Math.max(...shifts.map(Math.abs));
    console.log(`${v.file}: ${v.chapters.length} chapters, ${changes.length} caption changes, ${missed} not found, largest correction ${worst.toFixed(2)} s`);
    if (check) { console.log('   shifts:', shifts.join(' ')); continue; }
    v.chapters.forEach((c, i) => { c.t = times[i]; });
    fs.writeFileSync(path.join(dir, v.srt), toSrt(cuesFromChapters(v.chapters, v.durationSec)));
    entries.push(v);
  }
  if (entries.length) writeManifest(dir, entries);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });
