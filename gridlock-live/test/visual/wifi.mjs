#!/usr/bin/env node
// A class on a bad Wi-Fi: ten real phone pages, and the network stands still again and again. Nothing gets lost, but every connection gets its
// messages later, each at its own moment, like in a real network. The students do what people do then: load the page again, lock and unlock the
// phone, tap on Join once more, and tap on whatever they see. After some seconds the Wi-Fi is good again. Then the next round begins: the host
// removes a few players, and they join again.
//
//   npm run wifi                     about a minute      --rounds 4   --seconds 8 (of trouble per round)   --phones 10   --seed N (the same luck again)
//
// It fails when, after a round, not every phone is up to date by itself within half a minute, with exactly one seat, or does not hear the answer to a tap.
// Run it after every change in how phones and server talk: GL.connect in common.js, join() in player.js, and join and sendState in server.js.
import net from 'node:net';
import { startServer, openRoom, sleep } from '../net.js';
import { launchBrowser } from './lib.mjs';

const args = process.argv.slice(2);
const option = (name, standard) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : standard);
const ROUNDS = option('rounds', 4);
const SECONDS = option('seconds', 8);
const PHONES = option('phones', 10);
const SEED = option('seed', Date.now() % 1e6);
let luck = SEED * 7919 + 13;
const dice = (n) => { luck = (luck * 1103515245 + 12345) & 0x7fffffff; return (luck >>> 12) % n; };

/** The Wi-Fi of one phone: a port that passes everything on to the server. stop(ms) = the game connections stand still, ordinary files do not. */
function wifi(server) {
  const w = { goodAt: 0, stops: 0, stop(ms) { w.stops++; w.goodAt = Date.now() + ms; } };
  const front = net.createServer((phone) => {
    const back = net.connect(server.port, '127.0.0.1');
    const waiting = new Map([[phone, []], [back, []]]); // where it goes -> what still has to go there
    let game = false; // a connection of the game, or an ordinary file?
    let stop = 0;
    let late = 0; // how much later than the Wi-Fi itself this connection goes on: never the same for two connections
    const freeAt = () => {
      if (game && stop !== w.stops && w.goodAt > Date.now()) [stop, late] = [w.stops, dice(4000)];
      return game && stop === w.stops ? w.goodAt + late : 0;
    };
    const pump = setInterval(() => {
      if (freeAt() > Date.now()) return;
      for (const [to, list] of waiting) {
        for (const data of list.splice(0)) {
          if (data === null) to.destroy();
          else if (!to.destroyed) to.write(data);
        }
      }
      if (phone.destroyed && back.destroyed) clearInterval(pump);
    }, 10);
    phone.once('data', (data) => (game = /upgrade: websocket/i.test(data.toString('latin1'))));
    for (const [from, to] of [[phone, back], [back, phone]]) {
      from.on('data', (data) => waiting.get(to).push(data));
      from.on('close', () => waiting.get(to).push(null));
      from.on('error', () => {});
    }
  });
  return new Promise((done) => { front.listen(0, '127.0.0.1', () => done(Object.assign(w, { port: front.address().port }))); });
}

const server = await startServer();
const browser = await launchBrowser();
let failed = false;
try {
  const host = await openRoom(server);
  const count = { standstills: 0, 'pages loaded again': 0, 'phones unlocked': 0, 'players removed': 0, 'taps on Join': 0, 'other taps': 0 };
  const phones = await Promise.all(Array.from({ length: PHONES }, async (_, i) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = { name: `Student${String.fromCharCode(65 + i)}`, wifi: await wifi(server), page: await context.newPage(), errors: [] };
    phone.page.on('pageerror', (e) => phone.errors.push(String(e)));
    await phone.page.goto(`http://127.0.0.1:${phone.wifi.port}/join/${host.code}`);
    return phone;
  }));

  /** What a phone shows now. null while the page is loading. */
  const look = ({ page }) => page.evaluate(() => {
    const { S } = GL.player;
    return { ...S.me, joined: S.joined, asked: S.asked, step: S.pub && S.pub.stepKey, reconnecting: !document.getElementById('conn').classList.contains('hide') };
  }).catch(() => null);
  /** Who sees the form types a name, and taps on Join. In the bad seconds the Wi-Fi often stops right then: a whole class joins at the same time. */
  const sit = async (phone, bad = false) => {
    const now = await look(phone);
    if (!now || now.joined || now.asked) return;
    await phone.page.fill('#name', phone.name).catch(() => {});
    if (bad && dice(3)) phone.wifi.stop(4000 + dice(5000));
    await phone.page.click('[data-act="join"]', { timeout: 500 }).catch(() => {});
    count['taps on Join']++;
  };
  /** A finger on any button that is on the screen. */
  const tapSomewhere = async ({ page }) => {
    const spot = await page.evaluate((n) => {
      const spots = [...document.querySelectorAll('[data-act]:not([disabled])')].map((x) => [x.dataset.act, x.getBoundingClientRect()]).filter(([act, r]) => act !== 'join' && r.width && r.top > 0 && r.bottom < innerHeight);
      const [, r] = spots[n % spots.length] || [];
      return r && [r.left + r.width / 2, r.top + r.height / 2];
    }, dice(1000)).catch(() => null);
    if (spot) await page.touchscreen.tap(...spot).then(() => count['other taps']++, () => {});
  };

  /** Some seconds on a bad Wi-Fi. */
  const trouble = async (seconds) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) {
      await Promise.all(phones.map(async (phone) => {
        const n = dice(100);
        if (n < 7) { phone.wifi.stop([1000, 3000, 6000, 9000][dice(4)]); count.standstills++; }
        else if (n < 10) await phone.page.reload({ waitUntil: 'commit' }).then(() => count['pages loaded again']++, () => {});
        else if (n < 18) await phone.page.evaluate(() => void window.dispatchEvent(new Event('online'))).then(() => count['phones unlocked']++, () => {});
        else if (n < 45) await sit(phone, true);
        else if (n < 65) await tapSomewhere(phone);
      }));
    }
  };
  /** Everything that is not right yet, as a list of texts. */
  const wrong = async () => {
    const list = [];
    for (const phone of phones) {
      const now = await look(phone);
      const seat = now && host.pub.players.find((p) => p.id === now.id);
      if (!seat || !seat.connected || now.reconnecting || now.step !== host.pub.stepKey) list.push(`${phone.name} shows ${JSON.stringify(now && { step: now.step, joined: now.joined, asked: now.asked, reconnecting: now.reconnecting })}, the server knows ${JSON.stringify(seat)}`);
    }
    if (host.pub.players.length !== PHONES) list.push(`${host.pub.players.length} seats: ${host.pub.players.map((p) => `${p.name}${p.connected ? '' : ' (empty)'}`).join(', ')}`);
    return list;
  };
  const roleOf = (now) => now && (now.nextRole || now.role);

  const problems = [];
  let slowest = 0;
  for (let round = 1; round <= ROUNDS && !problems.length; round++) {
    if (round > 1) for (const p of host.pub.players) if (dice(3) === 0) { host.send({ t: 'h:kick', id: p.id }); count['players removed']++; }
    await trouble(SECONDS / 2);
    host.send({ t: 'h:skip', seen: host.pub.stepKey }); // the host does not wait for everybody
    await trouble(SECONDS / 2);
    // the Wi-Fi is good again. Nobody does anything, except: who sees the form taps on Join
    await sleep(Math.max(0, ...phones.map((p) => p.wifi.goodAt - Date.now())));
    const good = Date.now();
    let list = await wrong();
    while (list.length && Date.now() - good < 30000) {
      for (const phone of phones) await sit(phone);
      await sleep(300);
      list = await wrong();
    }
    slowest = Math.max(slowest, Date.now() - good);
    // and who taps now gets an answer
    for (const phone of phones) {
      const role = roleOf(await look(phone)) === 'PRODUCER' ? 'HOUSEHOLD' : 'PRODUCER';
      await phone.page.evaluate((r) => GL.player.send({ t: 'role', role: r }), role);
      for (let i = 0; i < 30 && roleOf(await look(phone)) !== role; i++) await sleep(100);
      if (roleOf(await look(phone)) !== role) list.push(`${phone.name} hears no answer to a tap`);
    }
    problems.push(...list.map((x) => `round ${round}: ${x}`));
  }
  for (const phone of phones) problems.push(...phone.errors.map((e) => `${phone.name}: ${e}`));
  if (server.errors) problems.push(`the server: ${server.errors.slice(0, 500)}`);
  failed = problems.length > 0;
  console.log(`${PHONES} phones, seed ${SEED}: ${Object.entries(count).map(([what, n]) => `${n} ${what}`).join(', ')}`);
  for (const text of problems) console.log(`✗ ${text}`);
  console.log(failed ? 'NOT GOOD' : `Good. In every round all phones were up to date within ${(slowest / 1000).toFixed(1)} seconds after the Wi-Fi was, everybody with one seat`);
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  server.stop();
}
process.exit(failed ? 1 : 0);
