# Memory of this project

Read this first. It says what the project is, what the owner wants, and what was decided. Keep it short, and keep it true: change it in the same
commit as the thing that it describes.

## What it is

**GridLock Live** (`gridlock-live/`) is a game for a class about the Dutch electricity market. There is one big screen, and every student plays
on a phone. A game master leads the game, from the big screen or from an own phone. Four to thirty people play; robots fill the empty seats.

The rest of the repository: `docs/` (guides, algorithms, research), `src/` and `server.ts` (the first prototype, still served at `/classic`, and
the start file for Google AI Studio).

## What the owner wants (standing wishes)

- **At the end of every piece of work: write the changelog (`CHANGELOG.md`), update this memory, commit and push.**
- The scripts for the instruction video are always up to date with the game. Old scripts that nobody uses are deleted, not kept.
- At least four players. All rules and numbers adapt to the number of players.
- Every level starts simple, so that players understand the idea. Every next round adds something. What a round leaves behind is the start of the
  next one, and the players can see that.
- Every level is about another problem. No level repeats another one.
- There is conflict between players: they choose a strategy, they can play dirty, and the grid can go dark. Game theory, a bit like Monopoly.
- It has to be fun, and it has to teach how the Dutch market works: day-ahead, dynamic prices, imbalance, intraday, congestion, and who does what.
- The game master can lead and watch the game on a separate screen, and can open both screens (big screen and control screen) on the own computer.
- The system in a home that plans by itself is called **HEMS (Home Energy Management System)**. Never call it an autopilot.
- When a fine or a price appears, the player can see why.
- Every level has a guide for the host and a guide for the players: goals, actions, what to expect.
- Language: simple English, for students who do not speak it at home.
- Work with at most **one agent at a time**.

## The five levels (December 2026)

| | Name in the code | The problem | Rounds |
|---|---|---|---|
| 1 The Sunny Bargain | `market` | dynamic prices | 2 days: by hand, then with the HEMS |
| 2 The Blind Auction | `auction` | day-ahead: closed envelopes, a dark big screen | Monday own price, Tuesday one price, Wednesday wind |
| 3 The Broken Promise | `balance` | imbalance: help right now | 4 parts of the day |
| 4 The Fix-It Shop | `trade` | intraday: trade before the gate closes | 4 gates |
| 5 Rush Hour | `race` | congestion: few places, a price that goes up, every brick only once | 1, 2 and 4 races (the third of the evening is wind) |

45 minutes = levels 1, 2, 5. 60 minutes = 1, 2, 4, 5. The order is the order of learning, not of the clock. Why: `docs/GAME_REVIEW_AND_REDESIGN.md`, part 5.

## How the code is made

- Node 18 or newer, ES modules, two packages (`ws`, `qrcode`), no build step. Browser code is plain JavaScript on `window.GL`.
- `server/rules.js` has every number of the game. `server/engine.js` is the game (phases, seats, money, robots). Every level except the first one
  is a module with the same interface: `auction.js`, `balance.js`, `trade.js`, `race.js`. `server/results.js` makes points and the explanation of the points.
- Levels have a name in the code, never a number. The number that people see is the place in `ORDER`.
- The server decides everything. The pages only draw what they get.
- Four pages: `/join` (phone), `/host` (big screen), `/control` (screen of the game master), `/screen/CODE` (big screen without buttons).
- What the host can say and what the big button does: `public/js/host/desk.js`. Who is busy, who did not touch the phone yet, whom to ask, and what the class sees now
  (in words): `monitor.js`. Two windows on one computer, and a copy of the big screen: `windows.js`. Both screens of the host use them. A phone as control screen: `remote.js`.
- The podium can come at any moment (`finish` in `engine.js`): only levels with a result count.
- Another class (`h:class`, `newClass` in `server.js`): the same room object gets a new code and an empty table, and all screens of the game master go along. A screen that was asleep
  finds the room with its key. Old phones go out.
- The QR code can be as big as the screen at any moment (`h:qr`, `showCode`); the next step closes it. Does the tunnel of `start:public` break off? Then there is a new address (`newAddress`), the clock
  waits, and who types the same name gets the own seat back (`lostSeat`). Only then: at any other moment the same name is a new player.
- What a round leaves behind. Level 1: day 2 starts with the plans, the gas and the flag of day 1 (`newDay`, `GL.stays`), and producers sell in turns, so *My share* is always sold (`inTurns`).
  Level 2: hunger, a cold plant, your last number. Level 3: a battery remembers what the home did in the last part of the day (`rungOf`, `GL.carry`), and emergency power that is used is gone. Level 4: the battery,
  the deals. Level 5: the bricks, the heat.
- The first part of the day in Level 3: one brick per plant, and always more bricks missing than there are plants (`least`, `max`). So every class sees the call for help once without a clock.
  Surprises are whole bricks: when the usual sizes do not fit a class, the game looks for better ones (`sizesFor`), and a test checks all mixes of homes and producers.
- Secret cards (`cards.js`): too many tricks in one round → lights out, and the cards are over for the rest of that level (`cards.over`). Darkness by a hot cable or
  too little help does not end them. Hush money from the same cheat to the same Guardian comes out the second time in a game (`paid`).
- A level that you miss gives 30 points (`BANK.missed`): who came in late, and who had the phone off (a robot plays then where the others need you: every role in Level 3, and the Guardian). Off in a part
  of the rounds: so many points less are possible (`absent` in `results.js`). A phone is off after 10 seconds without a line (`OFF_MS`), and never when no phone at all has
  one: that is the Wi-Fi, and the game waits. Without a clock the class is talking and phones are asleep: no robot makes a choice that you can make only once.
- Rush Hour is an auctioneer, not a race of fingers: at every price first the time to tap (`RACE.tapMs`), then the places are given (too many hands: the dice), then the
  next price. A tap is a hand in the air; the server gives the place later.
- All texts of the game are in `public/js/content.js`; real life is in `public/js/host/reveal.js`, with sources in `docs/DUTCH_MARKET_RESEARCH.md`.
- Time is always a parameter (`now`), so tests play a complete game on a fake clock.

## Rules for screens

- Phone: text at least 14 px, buttons at least 44 px. Big screen: text at least 18 px at 1920 × 1080.
- The first round of a level has no clock that ends it, and in Rush Hour the first race of every part of the day waits too. Results wait for the game master.
- The coin on the phone stands still during a level: a neighbour must not see that a trick paid.
- One press is one step. A double tap never does two things.
- The real name of a market is a surprise: it comes after the level (tests watch over that).
- The control screen says in words everything that the card of the game master talks about. The game master never has to look at the big screen (`control.test.js` watches over that).
- A button has the same name on both screens of the game master.
- The big screen is laid out at 1920 × 1080 and then scaled. So no size may follow the window (`vw`, `vh`, `@media`).
- Never more than two new things per round, and the screen says **NEW**.

## Commands (in `gridlock-live/`)

| | |
|---|---|
| `npm start` | the game on port 3000 |
| `npm test` | all tests, about a minute; `node test/run-all.js cards` runs one file |
| `npm run play` | a complete game in real browsers |
| `npm run shoot` | a picture of every screen, and a check of sizes |
| `npm run shoot -- screen --class all` | the same for every class from 4 to 30 people: after every change of a big-screen layout. And once with `--names long` |
| `npm run windows` | the two screens on one computer, in a real browser with two pretended displays |
| `npm run guide` | the pictures of the guides again |
| `npm run wifi` | ten phones on a bad Wi-Fi |
| `npm run measure` | the tables of the documents again, with simulated classes |
| `npm run video` | films the real game and makes the instruction video (`test/video/script.mjs` is the story) |

After a change of a rule or a screen: `npm test`, look at the pictures (`npm run shoot`), make the pictures of the guides again, check the numbers in
`docs/ALGORITHMS.md` and the host guides, and film the chapter of the video again.

## Not tested yet

A real class, a real laptop with a real projector, an iPhone or Safari, Firefox, a school board that you touch, and Google AI Studio itself.
