# Changelog

## Unreleased

### Five levels, a race, a blind auction and a screen for the game master (in progress)

- **Cleaned up:** the old video scenes, eleven helper scripts for screenshots, ten old pictures, and the 650 lines of `test/visual/lib.mjs` that nobody used.
  They are still in the history of git.
- **Levels have a name in the code** (`market`, `balance`, `trade`, `cable`) instead of a number, so a new level fits in between without renumbering.
- **New:** `CLAUDE.md`, the memory of the project: what the owner wants, how the code is made, and the commands.

### The redesign of December 2026

Why, and how it was tested: [Review and redesign](docs/GAME_REVIEW_AND_REDESIGN.md).

**New game**

- **No more repetition between the levels.** Every level is one market with its own way of trading: an auction (Level 1), a call for help (Level 2), a
  trading board (Level 3) and secret offers in pairs (Level 4). Before, Level 4 played Levels 1, 2 and 3 again first.
- **Level 1:** two days instead of one. Day 1 is sunny and everybody plans by hand. Day 2 is windy, and the HEMS arrives. The Guardian has a flag that really
  moves the crowd.
- **Level 2 is new: The Broken Promise.** One rule for the producers: who makes the problem bigger pays the help price, who makes it smaller gets it. There is
  always a better and a worse choice, and the bill shows what every other choice would have cost. Who has nothing to repair can bet on the help price.
- **Level 3 is new: The Fix-It Shop** for everybody. Producers repair their promise, homes trade with their battery, the Guardian buys emergency bricks.
- **Level 4 is new: The Full Cable** with secret offers, pairs, a factory with a contract, and a grid fee that everybody pays.
- **Secret cards** in all levels: play fair, play dirty, or bet that the lights go out. Too many tricks, and the grid collapses for everybody. Then comes the
  hunt.
- **The richest player wins.** Everybody starts with €1,000, and good work in your own role pays up to €500 per level. What the cards bring stays secret until
  the podium, so the list of players can still turn around at the end.
- **After every level a debrief** in four pages: your numbers, the real market and who does what, the game theory, and a true case of cheating with its source.

**Repaired**

- **The HEMS** calculates the price *with* its own bricks and always finds the cheapest plan. Homes move one at a time. Before, a town could go from €290 to
  €450 and back for ever.
- **The producer in Level 2** no longer gets a fine whatever they do. Every producer has the same surprises, in another order.
- **Fingers.** A double tap is one tap, so a switch does not jump back and you do not sell two bricks. But every tap on **+** counts, also on a slow Wi-Fi. A
  button stays under your finger when the text above it changes. A price that changes under your finger does not buy for the new price. A double click on the
  big button is one step, and two taps on *Join* are one player.
- **Phones that lose their connection** notice it themselves, also after they were locked, and take their own seat again. Before, a phone could show an old
  game for minutes. A tap that can not be sent says so. Loading the page again while *Join* hangs does not make a second player.
- **A weak Wi-Fi.** A phone gets only what changed, and always the newest state of the game. Before, a phone with a slow line fell further and further behind: 17
  seconds after half a minute in a class of 30. A whole class now needs less than 2 Mbit/s.
- **Cheap phones and old laptops.** The house of Level 1 and the clock bar no longer keep the processor busy when nothing happens.
- **The QR code** has the right address more often. On a laptop with a VPN, WSL, VirtualBox or Docker it could be one that no phone can reach, and an address that
  you once typed came back in the next lesson. Now Wi-Fi comes first, you click on another address instead of typing it, and the big screen notices it when the
  laptop goes to another room.
- **Security.** The package `ws`, which carries all messages, had a known fault: one hostile client could fill the memory of a server on the internet. It is
  updated. So run `npm install` once more when you already had the game.
- **The start in the root of the repository** (`npm run dev` over there, and Google AI Studio) works again. It had its own copy of the server, and that did not know
  the newer parts of the game. Now `server.ts` starts the real server.
- **A pause** stops everything, in every level and in the hunt.
- **A message of the host** (📣 Announce) now really comes up on every phone.
- Many smaller things: the yardstick for the bill, the price of an empty evening, robots that made prices jump, and luck of the seat.

**For the host**

- The big screen tells in every step what to say, ask and press. The clock runs while players choose, and every result waits for the host.
- `↺ Replay`, `🎭 Roles` (back to the lobby to change roles and to let new players in) and jumping to a level. The results of the other levels stay.
- *Go on by itself* can be switched on and off at any moment.
- At the end everybody sees which cards the others played. A click on a name in the results shows what that player did.
- `🎭 Show a phone` runs the real phone with the real rules.
- `/demo`, to try the game alone, also works on a laptop: one phone at a time next to the complete big screen. Before, the big button was out of sight.

**Documents**

- A guide for the host and a guide for the players, for every level, with pictures: [docs/tutorials](docs/tutorials/README.md).
- [All algorithms](docs/ALGORITHMS.md), and [how the real Dutch market works](docs/DUTCH_MARKET_RESEARCH.md) with sources.

**Under the hood**

- The rules are split into one file per level, and every number is in `server/rules.js`.
- 21 test files, a script that plays a complete game in real browsers (`npm run play`), one that puts ten phones on a very bad Wi-Fi (`npm run wifi`), one
  that checks every screen (`npm run shoot`) and one that makes the pictures of the guides (`npm run guide`).

### Before the redesign

These versions of Level 2 were replaced by the redesign.

- Expanded Level 2 with configurable rounds, scarcity-based balancing pay, queued dispatch waves, shared Guardian reserves, hidden reserves, and Evening battery use.
- Added role-specific euro rankings, planning countdown feedback, and safer automatic household allocation.
- Updated the live game interface, gameplay and hosting guides, and automated coverage for the new mechanics.
