# ⚡ GridLock Live

**A real-time multiplayer board game that teaches how the Dutch electricity market works — without a single lecture.**

Players join on their **phones**. The Game Master runs a shared **host screen** on a projector. Everybody plays a role in the same
electricity system: a smart **Household**, a **Power Producer**, or the **Grid Guardian**. Energy is a glowing **brick**, a day has four
slots (🌙 Night · 🌅 Morning · ☀️ Afternoon · 🌆 Evening), and the price of every brick is set by the **last brick the town needs** — you
feel the market before anyone names it. After each level a *curtain-pull card* reveals what you just discovered and what the real
market calls it.

> *Play like Catan, scheme like Monopoly, discover the Dutch electricity market by accident.*

<p align="center">
  <img src="../docs/screenshots/host-clearing-towers.jpg" alt="Host screen: four glass towers of coloured bricks, a demand waterline and a brass scale" width="100%">
</p>

| | |
|---|---|
| <img src="../docs/screenshots/phone-household.jpg" alt="Household phone: cutaway house, Meterkast fuse, HEMS autopilot" width="260"> | <img src="../docs/screenshots/phone-producer.jpg" alt="Producer phone: power park with brass gas lever and substation meter" width="260"> |
| **Household** – cutaway home, 3×25 A Meterkast fuse, battery, HEMS autopilot | **Producer** – solar, wind and a brass gas lever; the substation meter shows cracked bricks |

## Features

- **4 levels, one new market each:** the sunny-day bargain → the cloud surprise → the fix-it shop → master of the grid. Level by level the game gets harder.
- **Three roles with real decisions:** shift your car and laundry to cheap hours (and don't blow the fuse), commit exactly enough gas, keep 50 Hz steady.
- **Tactile toys, not spreadsheets:** translucent energy bricks, glass towers with a demand waterline, a brass frequency seesaw, a cracked-brick repair bazaar, an east–west cable.
- **A host screen built for a room:** staged market-clearing animation, live seesaw with flying player badges, news tape, facilitator script, pause / +30 s / replay.
- **Almost no jargon until the reveal:** the real names (day-ahead auction, merit order, imbalance, intraday market, congestion) are explained on the post-level cards; only two small labels, "(Intraday)" and "(GOPACS bounty)", show up earlier on the Level 3–4 screens.
- **Classroom-proof:** 1–30 players, robots fill empty roles, phones reconnect automatically, late joiners wait for the next level, light and dark themes, reduced-motion and colour-blind-safe (shapes + icons, never colour alone).
- **Server-authoritative:** all rules run once on the server; phones only send intents. No build step, no database, two dependencies (`ws`, `qrcode`).

<p align="center">
  <img src="../docs/screenshots/host-curtain-pull-reveal.jpg" alt="Curtain-pull card revealing the real name of what players just discovered" width="49%">
  <img src="../docs/screenshots/host-fixit-bazaar.jpg" alt="Fix-It Bazaar floor with offers and cracked bricks" width="49%">
</p>

## Quick start

```bash
cd gridlock-live
npm install
npm start            # host screen: http://localhost:3000/host
```

Open **http://localhost:3000/host** on the laptop that feeds the projector, then let players scan the QR code (or open the printed
address and type the 4-letter code). Press **START GAME**. Full walkthrough with troubleshooting:
**[docs/HOW_TO_START.md](../docs/HOW_TO_START.md)**.

Needs **Node.js ≥ 18**. Phones and laptop must share a network (a phone hotspot works well).

**Try it alone on one screen:** open **http://localhost:3000/demo** — the host screen and two phones side by side in a single browser tab
(each phone keeps its own identity via `?slot=p1` / `?slot=p2`; `?embed=1` hides the facilitator links, `?name=Ann` pre-fills the name).

## How a session works

| Level | Name | New toy | Phases | Who feels the pressure |
|---|---|---|---|---|
| 1 | **The Sunny Bargain** | the daily price auction: cheap sun vs. expensive gas | Plan → Market clears → Day over | Households (when to charge), Producers (how much gas) |
| 2 | **The Cloud Surprise** | the live 50 Hz seesaw | + **Live grid** | everyone; the Guardian holds the backup |
| 3 | **The Fix-It Shop** | the Fix-It Bazaar + weather radar | + **Fix-It Bazaar** | Producers with cracked bricks; Households sell battery |
| 4 | **Master of the Grid** | the east–west cable and its bounty | + **Cable crunch** | the Guardian (bounty), East vs. West players |

| Role | Job | Wins by… | Stars |
|---|---|---|---|
| 🏠 **Household** | schedule 2 EV charges, 1 wash and the battery across the 4 slots | the lowest bill, no tripped fuse | 10 / 30 / 60 % saved vs. the "old habit" |
| ⚡ **Producer** | commit gas for each slot; later repair broken promises and help balance | profit without imports, idle gas or fees | no imports · ≤ 2 idle gas · profit (L1) / fees ≤ 5 % of revenue (L2–4) |
| 🛡️ **Guardian** | L1 predict the peak price; later hold 50 Hz and set bounties | no blackout, steady frequency, a modest budget | no blackout · ±0.15 Hz · no cable trip & ≤ €450 |

The complete guide for the Game Master and every role — what you can do, what to expect, and what changes as the difficulty rises —
is **[docs/GAMEPLAY_TUTORIAL.md](../docs/GAMEPLAY_TUTORIAL.md)**. Short captioned videos: **[docs/VIDEO_GUIDE.md](../docs/VIDEO_GUIDE.md)**.

## Scripts

| Command | What it does |
|---|---|
| `npm start` | run the server (host screen at `/host`, players at `/` or `/join/ABCD`) |
| `npm run dev` | same, restarting on file changes |
| `npm test` | 47 engine tests, HEMS / reveal / hostile-wire tests, a jargon lint and a complete simulated 4-level game with 7 phones (≈ 1 min) |
| `npm run shoot -- --level 3 --phase INTRADAY` | screenshot any screen in any state (Playwright) — see [`test/visual/README.md`](test/visual/README.md) |
| `npm run record` | re-record the tutorial videos — see [`test/video/README.md`](test/video/README.md) |
| open `/lab.html` | the art style guide: every brick, coin, dial, lever and switch in both themes |

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP + WebSocket port |
| `PUBLIC_URL` | – | address printed in the QR code (set it behind a tunnel or proxy); `APP_URL` is accepted as an alias |
| `HOST_KEY` | – | secret needed to open `/host` and create rooms (set on any public server) |
| `MAX_ROOMS` / `MAX_PLAYERS` | `60` / `30` | limits |
| `ROOM_TTL_HOURS` | `8` | idle empty rooms are deleted after this |

Deployment (LAN, tunnel, Docker + Caddy, Render, Fly.io): **[docs/HOSTING_GUIDE.md](../docs/HOSTING_GUIDE.md)**.

## Project layout

```
server/engine.js        all rules, pure and unit-tested (clearing, household plan + fuse, live balance, bazaar, cable, scoring)
server/server.js        HTTP + WebSocket server, rooms, host/player message handling, QR endpoint
public/index.html       phone app            public/host.html   host screen            public/lab.html   art style guide
public/js/              common · content · morph (DOM patcher) · art (bricks, dials, levers…) · fx · sfx · hems (autopilot)
public/js/views/        one file per phone surface: household · producer · guardian · bazaar · common
public/js/host/         one file per host surface: board (towers, seesaw, top bar) · floor (lobby, bazaar, map, podium) · reveal (curtain pull)
public/css/             style + art + one stylesheet per surface         public/assets/art/   three backdrop images
test/                   engine · wire (hostile payloads) · hems · reveal · jargon · simulate (full e2e game) · visual/ (screenshots) · video/
```

## Documentation

| Read this | When |
|---|---|
| [docs/HOW_TO_START.md](../docs/HOW_TO_START.md) | you want to run a session **today** |
| [docs/GAMEPLAY_TUTORIAL.md](../docs/GAMEPLAY_TUTORIAL.md) | you are the Game Master, or you want to know what each role does at each level |
| [docs/VIDEO_GUIDE.md](../docs/VIDEO_GUIDE.md) | tutorial videos, narration scripts, how to re-record |
| [docs/HOSTING_GUIDE.md](../docs/HOSTING_GUIDE.md) | online hosting, HTTPS, scaling notes, facilitation checklist |
| [docs/BOARD_GAME_UI_SPEC.md](../docs/BOARD_GAME_UI_SPEC.md) | the design philosophy and per-role UI spec |
| [docs/BOARD_GAME_UI_IMPLEMENTATION.md](../docs/BOARD_GAME_UI_IMPLEMENTATION.md) | what was built, deliberate deviations, how it was verified |
| [docs/UI_V2_ARCHITECTURE.md](../docs/UI_V2_ARCHITECTURE.md) | contributor guide: registries, wire protocol, file ownership |
| [docs/GAME_DESIGN_REVIEW.md](../docs/GAME_DESIGN_REVIEW.md) | the rule fixes and multiplayer design decisions |

## Known limits

Rooms live in the server's memory (a restart ends running games). Tested in Chromium; Safari, Firefox and real-phone audio/vibration are
untested. With the current fleet sizing a herd of Households can raise a price one tier but not to the gas price — the reveal cards only state
what actually happened in your session. Details: [docs/BOARD_GAME_UI_IMPLEMENTATION.md](../docs/BOARD_GAME_UI_IMPLEMENTATION.md).
