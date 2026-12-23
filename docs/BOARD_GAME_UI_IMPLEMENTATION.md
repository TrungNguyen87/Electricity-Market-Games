# GridLock Live — Board-Game UI v2: what was built

> **History.** This document is about the version of the game before the redesign of December 2026. Levels 2, 3 and 4, the points and the HEMS
> work differently now, there are five levels, and the secret cards did not exist yet. The commands in part 4 are from that time too: the tools of today are in
> [`test/visual/README.md`](../gridlock-live/test/visual/README.md). How the game is today: [the whole game on one page](./GAMEPLAY_TUTORIAL.md),
> [all algorithms](./ALGORITHMS.md), and [why it was changed](./GAME_REVIEW_AND_REDESIGN.md).

Implements [`BOARD_GAME_UI_SPEC.md`](./BOARD_GAME_UI_SPEC.md) against the reference art in [`art/`](./art).
How it is structured (registries, wire protocol, file ownership): [`UI_V2_ARCHITECTURE.md`](./UI_V2_ARCHITECTURE.md).

> *Play like Catan, scheme like Monopoly, discover the Dutch electricity market by accident.*
> In play, every screen uses friendly words and tactile toys. The real market names appear only in the post-level
> "curtain pull" (`public/js/host/reveal.js`).

---

## 1. What a player / host sees now

| Surface | Implementation | Spec / art |
|---|---|---|
| **Household phone** | Cutaway Dutch row-house SVG (roof PV, attic heat pump, kitchen, washer, garage battery with a 3-position rocker, EV with two windscreen charge segments), 4 sky-tile slot tabs with live ▼◆▲ prices, animated particle wires coloured by the slot's price tier, **Meterkast 3×25 A** (SAFE / MAX / OVERLOAD arc ammeter, Dutch group switches Keuken / EV Lader / Warmtepomp with AAN/UIT rockers), **HEMS** with the three presets *Price-Reactive / Max Self-Consumption / Grid Trader* animated switch-by-switch, a coin bill card, "Smart Herd" nudge. A tripped fuse slams the needle to 4/3, shakes, sparks, **CLACK**s and snaps the battery back to Idle. | §3.1, art 03 + 04 |
| **Producer phone** | Isometric power-park diorama: satellite forecast strip, solar park (€0), wind farm with turbines that spin by wind strength (€10), gas plant with **brass ignition lever** (run €90 / standby €20), high-voltage **substation meter** (Committed vs Actual, **cracked-brick deficit**), exported as `GL.widgets.substation`. | §3.2, art 05 |
| **Guardian phone** | Steampunk **control desk**: brass SYSTEM FREQUENCY dial (Safe / Warning / Blackout, 49.60–50.40 Hz), seesaw with supply/demand plates, **Spinning Reserve Vault** (pre-book €100 vs live €150, upward/downward buttons), east–west **cable** with load n/cap (166 %!), **cable-bounty slider**, level-1 peak-price forecaster. | §3.3, art 06 |
| **Fix-It Bazaar** (phone) | Wooden trading table: Offer (+€) vs Needs Repair (−€), brass "GATES CLOSING" stopwatch, red **cracked** cubes for holes, tap-to-buy stalls (FlexCo shown as the pricey robot), battery shelf for households, coin fly on success. Also the **cable crunch** and **live assist** screens for households/producers. | §3.2 B.4, §4 L3–4, art 08 |
| **Phone chrome** | Board-game join / lobby (3 role cards with meeples) / level cards / results (engraved medals) / podium; brass timer, wallet coin, sound toggle, Spark the bolt mascot as the one-line coach. | §2, §4 |
| **Host tabletop** | Weather banner (4 sky tiles), **4 glass towers** of translucent cubes (solar → wind → gas → import), glowing **demand waterline**, price tags, brass scale + Hz dial with ±0.40 blackout zones, **staged clearing animation** (pour → stack → waterline drops → price flips → crown), **giant live seesaw** with player badges flying onto the pans, **news & events tape** with derived cause-and-effect lines. | §3.4, art 07 + 01 |
| **Host floor** | Hero lobby (tile-letter room code, QR card, meeple roster for 1–30 players), ornate level cards, **Bazaar floor** (stopwatch, per-slot offers vs cracked cubes, SOLD! coin trades), **east–west map** with the cable gauge and paired-relief arcs, podium + confetti. | §3.4, art 01/08/09 |
| **Curtain pull** | After each level a theatre-curtain card (≈20 s, dismissible, replayable) tells *what you just did* from real numbers, then names the mechanism (*day-ahead auction & merit-order pricing, imbalance & the 50 Hz balance, intraday market, grid congestion & paired redispatch*). Unlocks a collectible concept card per level. | §1, §4, art 10 |

Art primitives shared by everything (`public/js/art.js`, `css/art.css`, kitchen-sink at **`/lab.html`**): translucent isometric bricks
(solar / wind / gas / import / **cracked** / battery / ghost — all distinguishable in greyscale), coins, meeples, brass panel / plaque,
arc dial, rocker, lever, sky tiles; `GL.fx` (coin fly, shake, burst, haptics) and `GL.sfx` (synthesised WebAudio, muteable).

## 2. Engine additions (all additive and backward compatible)

- **Household plan**: `sched.bat[4]` (charge / idle / discharge per slot), `sched.hems` tag; pure `householdPlan()` computes the effective plan,
  the **3-brick fuse** (`FUSE_MAX`) — a charge that would make a 4th brick is *shed* and reported — and the state-of-charge trajectory
  (`BAT_START = 2`). `me.plan`, `me.fuseMax`, `pub.hems`, host-side `plans.hh[i].{hems,bat,shed,grid}`.
- **Ticker** entries have a monotonic integer `id` and `kind`/`slot`/`amount` so the host can fly badges and coins exactly once per event.
- **`pub.stats`** per-level counters that feed the reveal; **`pub.listings[].tech`** (`battery | solar | wind | gas | flex`).
- **In-play wording** scrubbed of market jargon ("pipe" → "cable" everywhere players see it).
- **Pre-existing bugs found and fixed by review:** one oversize WebSocket frame crashed the entire server process (a 5 000-byte frame
  from any client); replaying a level with `h:level` double-banked its money; host `h:setting` accepted prototype keys.

## 3. Deliberate decisions and deviations from the spec — please read

1. **No behind-the-meter rooftop solar.** The spec's `rooftopSelfConsumption` would rewrite the market balance and break the existing tests.
   The roof glows and a "☀ Sun power is on the street" chip appears when solar clears in the slot — an honest cue, never a fake number.
2. **Blind herding cannot reach €90 with the current fleet sizing.** Because the fuse caps a household at 3 bricks per slot and afternoon
   renewables are 4 per household, a herd can raise the price one tier at most (€0 → €10). I did not retune the fleet (it would break
   `engine.test.js`). The reveal is therefore **truthful by construction**: it computes every claim from the session
   (e.g. *"demand reached 9 bricks against 9 free sun bricks — the price stayed €0, but one more brick would have set it"*) and teaches the mechanism anyway.
   If you want the dramatic spike, the lever is `FLEET` in `server/engine.js` (and updating the two tests that pin `FLEET.solar[2]`).
3. **Jargon policy.** The spec both says "never lecture on EPEX / GOPACS / BRP" and uses "GOPACS Bounty" as a label. I followed the philosophy:
   in-play it is **Cable bounty**; `GOPACS`, `EPEX`, `merit order`, `imbalance settlement`… appear only in `reveal.js`.
   `test/jargon.test.js` enforces this by scanning string *values* of every client file (mutation-tested).
4. **Art labels.** The hero photo has baked "EPEX Spot / GOPACS" prop cards and the map has baked captions; they are cropped/covered by CSS.
   Re-exporting those two assets without text would be cleaner.
5. **Battery rocker.** The 3-position ⬇ ⏸ ⬆ switch is a house-owned composite (`GL.art.rocker` is two-state).
6. **Sound defaults to on** (it is short and quiet) with a visible mute toggle on the phone header and the host top bar.
7. **Legacy renderers remain** inside the view files as fallbacks (a throwing view falls back instead of blanking a phone). The ones for
   household/producer INTRADAY/GOPACS/LIVE are overridden by `views/bazaar.js` and are effectively dead code that can be deleted later.

## 4. How to run and verify

```bash
cd gridlock-live
npm install && npm start                 # host: http://localhost:3000/host     phones: the QR code / join URL
npm test                                 # 47 engine + 12 HEMS + 11 reveal + 10 hostile-wire tests, jargon lint, full 4-level e2e game
open http://localhost:3000/lab.html      # art primitive style guide (dark/light, reduced motion, greyscale, sound toggles)

# screenshot any screen, any state (Playwright; see test/visual/README.md)
npm run shoot -- --level 3 --phase INTRADAY --role PRODUCER,host --out /tmp/x
npm run shoot -- --level all --theme light --reduced-motion --audit --out /tmp/x     # whole game, a11y audit
npm run shoot -- --level 2 --phase CLEARING --hook test/visual/hooks/fuse-trip.mjs    # force the 4/3 CLACK
```

Verified in Chromium: the whole game (4 levels, every phase and live slot, 132 screenshots) in dark, and in light + reduced motion with
**0 console errors, 0 failed requests, 0 tap targets under 44 px**; 198 phone screens at 320 px with **0 horizontal overflow**; an 18-player room;
an XSS attack run (231 probes, 4 payloads, every phase) with **0 executions**; one WebSocket frame per tap on the new controls.

**Not verified:** Safari / Firefox / iOS (SVG `<use>`, `:has()`, container queries), real audio and vibration hardware, real phones,
30 simultaneous *real* browsers (the 30-player layouts were checked with 1–18 real phones plus injected state).

## 5. Where things live

```
server/engine.js   householdPlan, pub.hems, pub.stats, ticker ids/kinds, listing tech      test/{engine,wire,hems,reveal,jargon}.test.js, simulate.js, run-all.js
public/js/         common content morph sfx fx art hems   views/{common,household,producer,guardian,bazaar}   host/{board,floor,reveal}   player host (shells)
public/css/        style art + one file per surface        public/lab.html       public/assets/art/ (hero, herding card, east-west map)
test/visual/       shoot.mjs lib.mjs README.md hooks/      docs/art/ the 10 reference images
```
