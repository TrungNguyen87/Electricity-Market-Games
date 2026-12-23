# ⚡ GridLock Live

**A multiplayer board game that teaches how the Dutch electricity market works, without a lecture.**

Players join on their **phones**. The host runs the **big screen** on a projector. Everybody plays a role in the same electricity system: a **Smart
Household**, a **Power Producer** or the **Grid Guardian**. Energy is a glowing **brick**, and a day has four parts (🌙 Night · 🌅 Morning ·
☀️ Afternoon · 🌆 Evening). The richest player wins, and you may cheat, until the lights go out. After every level the curtain opens: what is the real
name of the market that you just played, and who does what?

> *Trade like Catan, get rich like Monopoly, and discover the Dutch electricity market by accident.*

<p align="center">
  <img src="../docs/screenshots/screen-level-1.webp" alt="The big screen of Level 1: four glass towers with bricks, the price of every part of the day, and the card of the game master" width="100%">
</p>

| 🏠 Smart Household | ⚡ Power Producer | 🛡️ Grid Guardian | 🃏 The secret cards | 🎛️ The game master |
|---|---|---|---|---|
| <img src="../docs/screenshots/phone-home.webp" alt="Phone of a home: the bill, the four parts of the day and the house" width="200"> | <img src="../docs/screenshots/phone-producer.webp" alt="Phone of a producer: how much gas does the town need?" width="200"> | <img src="../docs/screenshots/phone-guardian.webp" alt="Phone of a Guardian who asks for help with a price" width="200"> | <img src="../docs/screenshots/phone-secret-card.webp" alt="Phone with the three secret cards: play fair, play dirty, bet on the dark" width="200"> | <img src="../docs/screenshots/control.webp" alt="Phone of the game master: what happens now, what to say, and the big button" width="200"> |

## Quick start

```bash
cd gridlock-live
npm install
npm start            # big screen: http://localhost:3000/host
```

Open **http://localhost:3000/host** on the laptop with the projector, and let at least four players scan the QR code. Choose the levels of today, and press
**▶ Start the game**. Step by step, with
solutions for school networks: **[docs/HOW_TO_START.md](../docs/HOW_TO_START.md)**.

Needs **Node.js ≥ 18**. The phones and the laptop have to be on the same network. Does the network of your school keep them apart? Use `npm run start:public`: then every network works.

**Try it alone:** open **http://localhost:3000/demo**. You see the big screen and two phones in one window.

## How the game works

| Level | The problem | The conflict between the players | The real market |
|---|---|---|---|
| 1 · **The Sunny Bargain** | When do we use power? The last brick that is needed sets the price for all | All homes want the same cheap hours, all producers want to sell the same bricks | Dynamic prices |
| 2 · **The Blind Auction** | There is not enough for everybody. Everybody writes one number, and the big screen shows nothing | What do the others write? | Day-ahead auction |
| 3 · **The Broken Promise** | The weather is different from what the producers promised. It has to be solved now | Repair it yourself for a fixed price, or wait and hope that the others do it? | Balancing, imbalance price |
| 4 · **The Fix-It Shop** | You see the problem coming. You can trade until the gate closes | Buyers want a low price, sellers a high one, and the best card on the board is gone in a second | Intraday market |
| 5 · **Rush Hour** | There is enough power, but the cable to our region is full. A few places, and the time runs | Who goes first? The price goes up, but the places run out, and a brick can be used only once | Congestion, redispatch |

Every level starts simple: the first round has no hurry and no tricks. Every next round adds one or two new things, and goes on with what the last round
left behind. Not enough time for five levels? Choose them in the lobby, and the screen counts the minutes.

| Role | What this player learns |
|---|---|
| 🏠 **Smart Household** | To use power at the right moment, by hand and with a **HEMS** (Home Energy Management System); to write an honest bid; to sell help; to trade with a battery |
| ⚡ **Power Producer** | To be responsible for a promise: what does it cost to repair it early, late, or not at all? |
| 🛡️ **Grid Guardian** | To keep the system safe without a power plant of your own: only with prices, and with calculating a risk |

- **Money:** everybody starts with €1,000. Every level gives 0 to 100 points, and a point is worth €5. Points only depend on your own choices, not on the weather.
- **Secret cards:** play fair, play dirty, or bet that the lights go out. One cheat gets rich. One cheat too many, and everybody loses €100. After that comes the hunt.
- **Host:** the screen tells the host in every step what to say, what to ask and what to press. The clock runs while players choose, and every result waits for the host.
- **The control screen:** the host can take all buttons to an own screen ([how](../docs/HOSTING_GUIDE.md#control)): next to the big screen on the same computer, or on a phone or tablet. It also shows who
  is still busy, who did not touch the phone yet, whom to ask something, and in words what the class sees on the big screen.
- **For a class:** 4 to 30 players. All numbers of the game grow with the class. Robots take the empty seats. Phones come back by themselves, and who comes late plays from the next level.
- **No difficult words during the game.** The real names come after every level.
- **Readable for everybody:** icons and shapes, never only a colour. Light and dark theme, and less movement when the phone asks for that.

All guides, for the host and for the players of every level: **[docs/tutorials/README.md](../docs/tutorials/README.md)**.

<p align="center">
  <img src="../docs/screenshots/screen-level-5.webp" alt="Level 5: the full cable, the places, and the price that goes up step by step" width="49%">
  <img src="../docs/screenshots/screen-real-life.webp" alt="The page In real life after a level: the real name of the market, and who does what" width="49%">
</p>

## Commands

| Command | What it does |
|---|---|
| `npm start` | runs the server: big screen at `/host`, players at `/` or `/join/ABCD`, the control screen at `/control`, a big screen without buttons at `/screen/ABCD` |
| `npm run start:public` | the same, with a public address (Cloudflare tunnel). When the tunnel breaks off, the game goes on and gets a new one |
| `npm run dev` | the same as `npm start`, and starts again when a file changes |
| `npm test` | all tests, 25 files, less than a minute. `npm test -- auction` runs only the files with this in their name |
| `npm run play` | plays a complete game in real browsers: a big screen, six phones and the phone of the game master, every action is a real tap (about 3 minutes) |
| `npm run wifi` | ten phones on a Wi-Fi that stands still again and again: does everybody keep one seat, and the newest state? (more than a minute) |
| `npm run windows` | the two screens of the game master on one computer, in a real browser with two pretended displays (half a minute) |
| `npm run shoot` | a picture of every screen, and a list of what does not fit |
| `npm run guide` | makes the pictures of the guides and of this page again |
| `npm run measure` | lets simulated classes play, and prints the tables of the documents again |
| `npm run video` | films the real game, and makes the instruction video with a voice and subtitles ([how](test/video/README.md)) |
| open `/lab.html` | the style guide: every brick, coin, dial and switch, in both themes |

More about `play`, `wifi`, `windows`, `shoot` and `guide`: [`test/visual/README.md`](test/visual/README.md).

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | port for HTTP and WebSocket |
| `PUBLIC_URL` | – | the address in the QR code (needed behind a tunnel or proxy); `APP_URL` works too |
| `HOST_KEY` | – | secret to open `/host` and make rooms (always set it on a public server) |
| `MAX_ROOMS` / `MAX_PLAYERS` | `60` / `30` | limits |
| `ROOM_TTL_HOURS` | `8` | empty rooms are deleted after this |

Local network, tunnel, Docker + Caddy, Render, Fly.io: **[docs/HOSTING_GUIDE.md](../docs/HOSTING_GUIDE.md)**.

## Project layout

All rules run on the server. Phones only send what a player wants to do, and get back what this player may see. There is no build step and no database, and
there are two dependencies (`ws` and `qrcode`).

```
server/
  rules.js      every number of the game: prices, clocks, cards, points. Change the balance here
  engine.js     one game: players, roles, robots, phases, clock, bank, and what every screen may see
  market.js     The Sunny Bargain: sun, wind, gas and power from abroad make the price
  hems.js       the HEMS, which looks for the cheapest plan of one home
  auction.js    The Blind Auction: closed envelopes, one price, the border cable
  balance.js    The Broken Promise: promises, own gas or help, the call for help, the bill
  trade.js      The Fix-It Shop: the trading board, forecasts, gates, envelopes
  race.js       Rush Hour: forecasts, places, the price that goes up, the heat of the cable
  cards.js      the secret cards: tricks, lights out, tips, the hunt, hush money
  results.js    points, stars and the explanation for every player
  server.js     HTTP, WebSocket and rooms; bundles.js: which files every page loads;
                lan.js: the address for the phones; random.js: dice that can be repeated

public/js/
  content.js    all texts of the game, for the phones and for the host
  views/        the phone: household, producer and guardian (The Sunny Bargain), auction, balance,
                trade, race, cards, tutorial (the "?") and common
  host/         the big screen: board (The Sunny Bargain, side panel), levels (all other levels, hunt),
                floor (lobby, briefing, podium), reveal (results, real life), demo, fit;
                and for both screens of the game master: desk (what to say, the big button),
                monitor (who is busy, whom to ask), buttons, windows (two screens on one
                computer), remote (a phone as control screen)
  control.js    the control screen of the game master
  art · parts   bricks, dials, switches, and the pieces that phone and big screen share
  morph         changes only what is new on a screen; fx and sfx: movement and sound
public/css/     one style file per screen

test/           *.test.js, and three helpers: kit.js (a game on a fake clock),
                people.js (simulated players), screens.js (draws every screen without a browser)
                measure.mjs: the tables of the documents
test/visual/    real browsers: play, wifi, windows, shoot, guide
test/video/     the instruction video: script.mjs is the story, make.mjs films it
```

**Good to know when you change something**

- A number? Only in `server/rules.js`. `test/content.test.js` checks that every amount in the texts still fits.
- A text? Only in `public/js/content.js` (and `host/reveal.js` for real life). `test/jargon.test.js` stops real market names during the game.
- A level has a name in the code (`market`, `auction`, `balance`, `trade`, `race`) and never a number. The number that people see is its place in `LEVELS` in `server/engine.js`, and in `GL.ORDER` in `public/js/content.js` (a test watches that they are the same).
- A screen? Add the situation to `test/visual/states.mjs`. Then `npm run shoot` checks it on every size.
- A rule or a screen that is in the instruction video? `npm test` plays the story of the video without a browser, and tells you when it does not fit any more.
- What every rule does, and why: **[docs/ALGORITHMS.md](../docs/ALGORITHMS.md)**.

## Documentation

| Read this | When |
|---|---|
| [The whole game on one page](../docs/GAMEPLAY_TUTORIAL.md) | you want to know what it is, with a list of the real market words (also in Dutch) |
| [How to start](../docs/HOW_TO_START.md) | you want to play **today** |
| [All guides](../docs/tutorials/README.md) | you are the host, or a player: one guide per level for each of you |
| [The instruction video](../docs/VIDEO_GUIDE.md) | you want to show the video, make it again, or show a phone on the big screen |
| [Hosting](../docs/HOSTING_GUIDE.md) | you want to play over the internet, or lead the game from your own phone |
| [How the Dutch electricity market works](../docs/DUTCH_MARKET_RESEARCH.md) | you want the facts and the sources, and what the game makes easier than it is |
| [All algorithms](../docs/ALGORITHMS.md) | you want to know how the game calculates |
| [Review and redesign](../docs/GAME_REVIEW_AND_REDESIGN.md) | you want to know what was wrong before December 2026, and why it is different now |
| [UI spec](../docs/BOARD_GAME_UI_SPEC.md) · [UI implementation](../docs/BOARD_GAME_UI_IMPLEMENTATION.md) · [UI architecture](../docs/UI_V2_ARCHITECTURE.md) · [First design review](../docs/GAME_DESIGN_REVIEW.md) | history: the design documents of the version before the redesign |

## Known limits

- Rooms live in the memory of the server. When it stops, all running games are gone.
- Tested in Chromium. Safari, Firefox, and sound and vibration on real phones are not tested.
- The numbers in the guides come from simulated classes. No real class has played the redesigned game yet.
