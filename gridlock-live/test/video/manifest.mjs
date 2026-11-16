// manifest.json + narration.md writer, shared by record.mjs and align.mjs.
import fs from 'node:fs';
import path from 'node:path';

const mm = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** merge `entries` (by file name) into <outDir>/manifest.json and rewrite <outDir>/narration.md (the script for a human voice-over) */
export function writeManifest(outDir, entries) {
  const file = path.join(outDir, 'manifest.json');
  let old = [];
  try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  const map = new Map(old.map((e) => [e.file, e]));
  for (const e of entries) map.set(e.file, e);
  const all = [...map.values()].sort((a, b) => a.file.localeCompare(b.file));
  fs.writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
  let md = '# GridLock Live tutorial videos: narration script\n\nOne block per chapter: the time in the video, the caption that is on screen, and a friendly sentence or two to read aloud.\n';
  for (const v of all) {
    md += `\n## ${v.title}  (${v.file}, ${mm(v.durationSec)})\n\n`;
    for (const c of v.chapters) md += `- **${mm(c.t)}** _${c.caption}_\n  ${c.narration || ''}\n`;
  }
  fs.writeFileSync(path.join(outDir, 'narration.md'), md);
  return all;
}
