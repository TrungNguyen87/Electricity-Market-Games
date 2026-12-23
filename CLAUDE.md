# Memory of this project

Read this first. It says what the project is, what the owner wants, and what was decided. Keep it short, and keep it true: change it in the same
commit as the thing that it describes.

## What it is

**GridLock Live** (`gridlock-live/`) is a game for a class about the Dutch electricity market. There is one big screen, and every student plays
on a phone. A game master leads the game. Four to thirty people play; robots fill the empty seats.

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
- The system in a home that plans by itself is called **HEMS (Home Energy Management System)**. Never call it an autopilot.
- When a fine or a price appears, the player can see why.
- Language: simple English, for students who do not speak it at home.
- Work with at most **one agent at a time**.

## How the code is made

- Node 18 or newer, ES modules, two packages (`ws`, `qrcode`), no build step. Browser code is plain JavaScript on `window.GL`.
- `server/rules.js` has every number of the game. `server/engine.js` is the game (phases, seats, money, robots). Every level except the first one
  is a module with the same interface: `balance.js`, `trade.js`, `cable.js`. `server/results.js` makes points and the explanation of the points.
- Levels have a name in the code (`market`, `balance`, `trade`, `cable`), never a number. The number that people see is the place in `ORDER`.
- The server decides everything. The pages only draw what they get.
- Time is always a parameter (`now`), so tests play a complete game on a fake clock.

## Rules for screens

- Phone: text at least 14 px, buttons at least 44 px. Big screen: text at least 18 px at 1920 × 1080.
- The first round of a level has no clock. Results wait for the game master.
- One press is one step. A double tap never does two things.
- The real name of a market is a surprise: it comes after the level (tests watch over that).

## Commands (in `gridlock-live/`)

| | |
|---|---|
| `npm start` | the game on port 3000 |
| `npm test` | all tests, about 30 seconds; `node test/run-all.js cards` runs one file |
| `npm run play` | a complete game in real browsers |
| `npm run shoot` | a picture of every screen, and a check of sizes |
| `npm run guide` | the pictures of the guides again |
| `npm run wifi` | ten phones on a bad Wi-Fi |
