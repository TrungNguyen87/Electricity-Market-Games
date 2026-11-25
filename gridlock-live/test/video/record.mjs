#!/usr/bin/env node
// Records the GridLock Live tutorial videos.   node test/video/record.mjs [--only 01,03] [--out DIR] [--size 1920x1080] ...
// Real game, real browsers, real server: see README.md in this folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as L from '../visual/lib.mjs';
import { Director, stopStageServer, ffprobe } from './director.mjs';
import { writeManifest } from './manifest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..'); // repo root
const SCRATCH = process.env.VIDEO_SCRATCH || path.join(process.env.TMPDIR || os.tmpdir(), 'gridlock-video-scratch');

const HELP = `
node test/video/record.mjs [options]

  --only 01,03        record only these scenes (ids or slugs; "smoke" = scenes/_template.mjs)
  --out DIR           output folder (default docs/videos)
  --size 1920x1080    encoded size (the stage is always filmed at 1920x1080; 1600x900 makes smaller files)
  --recorder cdp|playwright   cdp (default) = screencast JPEGs encoded offline;  playwright = context.recordVideo (VP8 1 Mbit/s, blurrier)
  --crf 29            x264 quality (lower = better, bigger)       --fps 25      --preset slow
  --fast              dry run: no recording, every pause 5x shorter - checks that the scene script still works (about 1/5 of the time)
  --keep-frames       keep the JPEG frames in the scratch folder     --keep-webm   (playwright recorder) keep the .webm next to the mp4
  --scratch DIR       scratch folder (default $TMPDIR/gridlock-video-scratch)
  --snaps             (debug) the scene's d.snap('name') calls save PNGs of the stage into the scratch folder
  --list              list the scenes
  --port N            fixed server port (default: random 4300-4899)
`;

function parseArgs(argv) {
  const o = { out: path.join(ROOT, 'docs', 'videos'), size: '1920x1080', recorder: 'cdp', crf: 29, fps: 25, preset: 'slow', scratch: SCRATCH };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    if (a === '--only') o.only = val().split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--out') o.out = path.resolve(val());
    else if (a === '--size') o.size = val();
    else if (a === '--recorder') o.recorder = val();
    else if (a === '--crf') o.crf = Number(val());
    else if (a === '--fps') o.fps = Number(val());
    else if (a === '--preset') o.preset = val();
    else if (a === '--fast') o.fast = true;
    else if (a === '--keep-frames') o.keepFrames = true;
    else if (a === '--keep-webm') o.keepWebm = true;
    else if (a === '--scratch') o.scratch = path.resolve(val());
    else if (a === '--port') o.port = Number(val());
    else if (a === '--snaps') o.snaps = true;
    else if (a === '--list') o.list = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error('unknown option ' + a + '\n' + HELP);
  }
  return o;
}

async function loadScenes() {
  const dir = path.join(HERE, 'scenes');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort();
  const out = [];
  for (const f of files) {
    const mod = await import(pathToFileURL(path.join(dir, f)).href);
    out.push({ ...mod.default, file: f });
  }
  return out;
}

const want = (scene, only) => (only ? true : !scene.file.startsWith('_')) &&
  (!only || only.some((x) => scene.id === x || scene.slug === x || `${scene.id}-${scene.slug}` === x || (x === 'smoke' && scene.file.startsWith('_'))));

async function main() {
  const o = parseArgs(process.argv);
  if (o.help) return console.log(HELP);
  const scenes = (await loadScenes()).filter((s) => want(s, o.only));
  if (o.list) { for (const s of scenes) console.log(`${s.id}  ${s.slug.padEnd(34)} ${s.title}`); return; }
  if (!scenes.length) throw new Error('no scene matches --only ' + (o.only || []).join(','));
  const [w, h] = o.size.split('x').map(Number);
  fs.mkdirSync(o.out, { recursive: true });
  fs.mkdirSync(o.scratch, { recursive: true });
  const all = await loadScenes();
  const totalScenes = all.filter((s) => !s.file.startsWith('_')).length;
  const log = (...a) => console.log(...a);

  const browser = await L.launchBrowser({ args: ['--force-color-profile=srgb', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required'] });
  let current = null;
  const bye = async () => { try { await current?.stop?.(); } catch {} try { await browser.close(); } catch {} await stopStageServer(); process.exit(1); };
  process.on('SIGINT', bye);
  process.on('SIGTERM', bye);

  const entries = [];
  let failures = 0;
  for (const scene of scenes) {
    const t0 = Date.now();
    log(`\n=== ${scene.id} ${scene.slug}${o.fast ? '  (fast dry run)' : ''}`);
    let srv = null;
    const env = {
      browser, scratch: o.scratch, size: { w, h }, fast: o.fast, recorder: o.recorder, crf: o.crf, fps: o.fps, preset: o.preset,
      keepFrames: o.keepFrames, keepWebm: o.keepWebm, totalScenes, log, snaps: o.snaps,
      startServer: async () => {
        srv = await L.startServer({ port: o.port, publicUrl: 'http://192.168.1.20:3000' });
        current = srv;
        return srv;
      },
    };
    const d = new Director(scene, env);
    let err = null;
    try {
      await d.open();
      await d.startRecording();
      d.startWatchdog();
      await scene.run(d);
      await d.finish();
      d.stopWatchdog();
      if (scene.steps && d.stepN !== scene.steps) d.issues.push(`scene says ${scene.steps} steps but showed ${d.stepN}`);
    } catch (e) {
      err = e;
      log('   SCENE FAILED:', e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n') : e);
      try { await d.snap('failure'); } catch {}
    } finally {
      d.stopWatchdog();
      d.tStop = d.tStop || Date.now();
      if (d.rec && !d.rec.tEnd) await d.rec.stop().catch(() => {});
    }
    let entry = null;
    if (!err && !o.fast) {
      try { entry = await d.encode(o.out); } catch (e) { err = e; log('   ENCODE FAILED:', e.message); }
    }
    await d.close();
    if (srv) { const out = srv.stderr(); if (/handler error|tick error|broadcast error/.test(out)) d.issues.push('server error: ' + out.slice(0, 300)); await srv.stop(); current = null; }
    const issues = d.issues.slice();
    if (entry) {
      entry.title = scene.title;
      const meta = await ffprobe(path.join(o.out, entry.file));
      const vs = meta.streams.find((s) => s.codec_type === 'video');
      entry.video = { codec: vs.codec_name, pix_fmt: vs.pix_fmt, width: vs.width, height: vs.height };
      entries.push(entry);
      writeManifest(o.out, [entry]);
      log(`   ${entry.file}  ${entry.durationSec}s  ${entry.sizeMB} MB  ${vs.codec_name} ${vs.pix_fmt} ${vs.width}x${vs.height}`);
    }
    if (issues.length) { log('   ISSUES:'); for (const i of issues) log('    - ' + i); }
    if (err || issues.length) failures++;
    log(`   done in ${((Date.now() - t0) / 1000).toFixed(0)} s${err ? '  FAILED' : issues.length ? '  with issues' : '  OK'}`);
  }
  await browser.close();
  await stopStageServer();
  if (entries.length) {
    const total = entries.reduce((s, e) => s + e.sizeMB, 0);
    log(`\nrecorded ${entries.length} video(s), ${total.toFixed(1)} MB -> ${o.out}`);
  }
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
