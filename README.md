# Electricity Market Games – GridLock

Games that let people **discover how the Dutch electricity market works by playing it**.

<p align="center">
  <img src="docs/screenshots/screen-level-1.webp" alt="The big screen of Level 1: four glass towers with bricks of sun, wind and gas, and the price of every part of the day" width="100%">
</p>

## ⚡ GridLock Live — the multiplayer classroom game  (`gridlock-live/`)

Players on **phones**, a host with a **big screen**, one shared electricity system, for 4 to 30 players. Pick a role — 🏠 Smart Household, ⚡ Power
Producer or 🛡️ Grid Guardian — and play five short levels, or the three that fit in your lesson. Every level has one problem, one conflict between the
players, and one real market behind it. It starts simple, and every round adds something new:

| Level | The problem | The real market |
|---|---|---|
| 1 · **The Sunny Bargain** | When do we use power? Everybody wants the same cheap hours | Dynamic prices, with a **HEMS** (Home Energy Management System) |
| 2 · **The Blind Auction** | Everybody writes one number in secret, and the big screen shows nothing | Day-ahead market |
| 3 · **The Broken Promise** | The weather is different from what was promised. It has to be solved now | Balancing, imbalance market |
| 4 · **The Fix-It Shop** | You see the problem coming, and can still trade until the gate closes | Intraday market |
| 5 · **Rush Hour** | There is enough power, but it does not fit through the cable. A few places, and the time runs | Grid congestion |

The richest player wins. With a **secret card** you can play dirty for extra money, but when too many people cheat, the lights go out for everybody.
After every level there is a hunt for the cheats, and then the curtain opens: what is the real name of this market, and who does what?

The game master can lead the game from the big screen, or from an own control screen: next to it on the same computer (the big screen on the projector, the control screen on the laptop), or on a phone or tablet.

```bash
cd gridlock-live
npm install
npm start            # then open http://localhost:3000/host and let players scan the QR code
```

| I want to… | Read |
|---|---|
| understand the game in five minutes | [The whole game on one page](docs/GAMEPLAY_TUTORIAL.md) |
| **run a session** | [How to start](docs/HOW_TO_START.md), then the host guide of every level |
| **the guides for every level**, for the host and for the players | [All guides](docs/tutorials/README.md) · [Level 1](docs/tutorials/level-1/HOST_GUIDE.md) · [Level 2](docs/tutorials/level-2/HOST_GUIDE.md) · [Level 3](docs/tutorials/level-3/HOST_GUIDE.md) · [Level 4](docs/tutorials/level-4/HOST_GUIDE.md) · [Level 5](docs/tutorials/level-5/HOST_GUIDE.md) · [The secret cards](docs/tutorials/SECRET_CARDS.md) |
| know how the real Dutch market works, with sources | [How the Dutch electricity market works](docs/DUTCH_MARKET_RESEARCH.md) |
| know every rule, number and algorithm | [All algorithms](docs/ALGORITHMS.md) |
| know what was wrong with the old game, and why it is different now | [Review and redesign, December 2026](docs/GAME_REVIEW_AND_REDESIGN.md) |
| have two screens on my own computer: one for the class and one for me | [Two screens](docs/HOSTING_GUIDE.md#two-screens) |
| lead the game from my own phone | [The control screen](docs/HOSTING_GUIDE.md#control) |
| play over the internet (tunnel, Docker, Render, Fly.io) | [Hosting](docs/HOSTING_GUIDE.md) |
| make the instruction video, or make it again after a change | [The instruction video](docs/VIDEO_GUIDE.md) |
| see what changed | [Changelog](CHANGELOG.md) |
| change the code | [gridlock-live/README.md](gridlock-live/README.md) |

<p align="center">
  <img src="docs/screenshots/screen-level-2.webp" alt="Level 2: all envelopes are open, and every pair has its own price" width="49%">
  <img src="docs/screenshots/screen-level-5.webp" alt="Level 5: the full cable, the places, and the price that goes up step by step" width="49%">
</p>

## Repository map

| Path | What it is |
|---|---|
| `gridlock-live/` | the multiplayer game: Node server (`server/`), phone, big screen and control screen (`public/`), tests and the video tool (`test/`) |
| `docs/` | guides, market research, algorithms, pictures (`docs/screenshots/`), and the reference art and design documents of the first version |
| `server.ts` | starts the same game from this folder: `npm install` and `npm run dev` here, or Google AI Studio. On a computer it opens the demo page |
| `src/` | the first prototype (React), for one player. With `server.ts` it is at `/classic` |
