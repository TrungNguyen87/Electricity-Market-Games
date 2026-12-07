// Shared building blocks for the scenes (everything a scene needs that is not "the director" itself).
import { spawn } from 'node:child_process';
import net from 'node:net';
import { APP_DIR } from '../visual/lib.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── host helpers ────────────────────────────────────────────────────────────────────────────────
/** raw protocol message as the host (the page's own socket). Use sparingly: prefer pressing the real buttons with d.tap. */
export const hostSend = (d, msg) => d.frame('host').evaluate((m) => window.GL.hostApp.send(m), msg);

/** auto-advance OFF and long timers, so a phase never ends under the camera (the Game Master presses the buttons) */
export async function freezeTimers(d, { liveSlotSec = 60 } = {}) {
  for (const m of [
    { t: 'h:setting', key: 'auto', value: false },
    { t: 'h:setting', key: 'planSec', value: 600 },
    { t: 'h:setting', key: 'intradaySec', value: 300 },
    { t: 'h:setting', key: 'gopacsSec', value: 300 },
    { t: 'h:setting', key: 'liveSlotSec', value: liveSlotSec },
  ]) { await hostSend(d, m); await sleep(40); }
  await d.until('host', () => { const s = window.GL.hostApp.H.pub.settings; return s.auto === false && s.planSec === 600; });
}

/** push the live slot deadline out so a balanced 4 s slot (or a 60 s slot) never ends under the camera */
export const extendLive = (d, sec = 120) => hostSend(d, { t: 'h:time', sec });

/** the host's own [data-act="next"] button, pressed with a real tap. Waits until the phase really changed. */
export async function press(d, o = {}) {
  const before = await d.hostPub();
  await d.tap('host', o.sel || '[data-act="next"]', { pre: 900, ...o });
  if (o.wait === false) return before;
  await d.until('host', ([lv, ph, sl]) => { const p = window.GL.hostApp.H.pub; return `${p.level}|${p.phase}|${p.live ? p.live.slot : ''}` !== `${lv}|${ph}|${sl}`; }, [before.level, before.phase, before.live ? before.live.slot : ''], 15000);
  return d.hostPub();
}

/** wait until every id in `ids` shows (level, phase) on its own phone */
export async function phonesAt(d, ids, phase, timeout = 15000) {
  for (const id of ids) await d.until(id, (p) => { const S = window.GL.player.S; return !!(S.pub && S.pub.phase === p); }, phase, timeout);
}

// ── phone helpers ───────────────────────────────────────────────────────────────────────────────
/**
 * The whole join flow on one phone: code, name, Join, role card. `captions` = { code, name, join, role } texts (omit = silent).
 * Typing speed stays human; every press is ringed.
 */
export async function joinPhone(d, id, { code, name, role, captions = {}, narration = {} }) {
  const tap = (sel, o) => d.tap(id, sel, o);
  await d.type(id, '#code', code, { caption: captions.code, narration: narration.code });
  await d.type(id, '#name', name, { caption: captions.name, narration: narration.name });
  await tap('[data-act="join"]', { caption: captions.join, narration: narration.join });
  await d.until(id, () => !!document.querySelector('[data-act="role"]'));
  await d.beat(1.6); // the role cards are "dealt" one after another
  await tap(`[data-act="role"][data-role="${role}"]`, { caption: captions.role, narration: narration.role });
  await d.until(id, (r) => window.GL.player.S.me && window.GL.player.S.me.role === r, role);
}

// ── `npm start`, for real ───────────────────────────────────────────────────────────────────────
const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

/**
 * Runs the genuine `npm start` in the app folder on a free port (no PUBLIC_URL, no host key), grabs what it prints and stops it.
 * Returns the lines with this machine's port / LAN address replaced by the classroom defaults (3000 / 192.168.1.20): that is
 * the ONLY thing changed; the wording, the order and the number of lines are the server's own.
 */
export async function captureNpmStart() {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port), FORCE_COLOR: '0', NO_COLOR: '1' };
  delete env.PUBLIC_URL; delete env.HOST_KEY;
  const isWin = process.platform === 'win32';
  const child = spawn(isWin ? 'npm.cmd' : 'npm', ['start'], {
    cwd: APP_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: !isWin,
    shell: isWin,
  });
  let out = '';
  child.stdout.on('data', (b) => (out += b));
  child.stderr.on('data', (b) => (out += b));
  const t = Date.now();
  while (!/Players \(LAN\)|Host screen/.test(out) && Date.now() - t < 15000) await sleep(80);
  await sleep(300);
  if (isWin) {
    try { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    await new Promise((r) => { child.once('exit', r); setTimeout(r, 2500); });
  } else {
    try { process.kill(-child.pid, 'SIGTERM'); } catch {}
    await new Promise((r) => { child.once('exit', r); setTimeout(r, 2500); });
    try { process.kill(-child.pid, 'SIGKILL'); } catch {}
  }
  const mask = (l) =>
    l
      .replace(new RegExp(`:${port}\\b`, 'g'), ':3000')
      .replace(new RegExp(`\\bport ${port}\\b`, 'g'), 'port 3000')
      .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, (ip) => (ip.startsWith('127.') || ip === '0.0.0.0' ? ip : '192.168.1.20'));
  return out.split('\n').map((l) => l.replace(/\s+$/, '')).map(mask);
}

// ── hidden players ──────────────────────────────────────────────────────────────────────────────
/** a phone joins WITHOUT the show (used behind the title card): fills the form and clicks through, no rings, no waiting around */
export async function quickJoin(d, id, { code, name, role }) {
  const fr = d.frame(id);
  await fr.waitForSelector('#code');
  await fr.fill('#code', code);
  await fr.fill('#name', name);
  await fr.locator('[data-act="join"]').evaluate((el) => el.click());
  await fr.waitForSelector('[data-act="role"]');
  await sleep(250);
  await fr.locator(`[data-act="role"][data-role="${role}"]`).evaluate((el) => el.click());
  await d.until(id, (r) => window.GL.player.S.me && window.GL.player.S.me.role === r, role);
}

/** hidden players for a room: [['Pieter','HOUSEHOLD'], ...] -> { Pieter: Bot, ... } (they stay connected until the scene ends) */
export async function addBots(d, list) {
  const out = {};
  for (const [name, role] of list) { out[name] = await d.bot(name, role); await sleep(60); }
  return out;
}

/** wait until the host roster has n players */
export const rosterIs = (d, n) => d.until('host', (k) => window.GL.hostApp.H.pub.players.length === k, n);

// hidden players' moves (the same messages the phones send)
export const plan = (bot, ev, laundry, bat = [0, 0, 0, 0], hems = null) => bot.send({ t: 'sched', ev0: ev[0], ev1: ev[1], laundry, bat, hems });
export const lock = (bot, v = true) => bot.send({ t: 'lock', v });
export const gas = (bot, slot, n) => bot.send({ t: 'gas', slot, n });
export const autofit = (bot) => bot.send({ t: 'autofit' });

// ── quiet host moves (used between the parts of a scene; the scene shows the interesting presses with d.tap) ──
/** h:next until the host shows `phase` (optionally of `level`); waits between presses so every state is really entered */
export async function quietTo(d, phase, level = null) {
  for (let i = 0; i < 8; i++) {
    const p = await d.hostPub();
    if (p.phase === phase && (level == null || p.level === level)) return p;
    await hostSend(d, { t: 'h:next' });
    await sleep(450);
  }
  await d.phase(phase, { level });
  return d.hostPub();
}
/** jump to a level with the host's own Level button; the in-page "Jump to Level n?" dialog is answered in the SAME tick, so it is never filmed */
export async function quietLevel(d, n) {
  await d.frame('host').locator(`[data-act="level"][data-level="${n}"]`).evaluate((el) => {
    el.click();
    const ok = document.getElementById('gl-modal-ok'); // hostDialog() builds the dialog synchronously
    if (ok) ok.click();
  });
  await d.phase('BRIEF', { level: n });
}

/** on camera: open More controls if needed and tap the Level n button */
export async function tapLevel(d, n, opts = {}) {
  const f = d.frame('host');
  await f.locator('details.hb-more').first().evaluate((el) => { el.open = true; }).catch(() => {});
  await d.tap('host', `[data-act="level"][data-level="${n}"]`, opts);
}

/** on camera: press the confirm button of the host's in-page dialog (after a Level / Back-to-lobby / Announce press) */
export async function confirmDialog(d, o = {}) {
  await d.until('host', () => !!document.getElementById('gl-modal-ok'), undefined, 6000);
  await d.tap('host', '#gl-modal-ok', { pre: 900, ...o });
}

/** while a LIVE slot is on, keep pushing its deadline out (a slot with a shortage lasts 60 s, a balanced one only 4 s) so nothing ends under the camera */
export function keepLive(d, { below = 25000, sec = 120 } = {}) {
  return d.interval(800, () => d.frame('host').evaluate(([b, s]) => {
    const p = window.GL.hostApp.H.pub;
    if (p && p.phase === 'LIVE' && !p.paused && p.deadline && p.deadline - window.GL.now() < b) window.GL.hostApp.send({ t: 'h:time', sec: s });
  }, [below, sec]));
}
