# GridLock Live — Board-Game UI v2: architecture & contract

> **History.** This document is about the version of the game before the redesign of December 2026. Levels 2, 3 and 4, the points and the HEMS
> work differently now, and the secret cards did not exist yet. How the game is today: [the whole game on one page](./GAMEPLAY_TUTORIAL.md),
> [all algorithms](./ALGORITHMS.md), and [why it was changed](./GAME_REVIEW_AND_REDESIGN.md).

Source of truth for *what* to build: [`BOARD_GAME_UI_SPEC.md`](./BOARD_GAME_UI_SPEC.md) (the design spec) and the
reference art in [`art/`](./art) (read the images — they define the look).
This file defines *how* it is built, so many people/agents can work in parallel without colliding.

> **Philosophy (never forget):** *Play like Catan, scheme like Monopoly, discover the Dutch electricity market by accident.*
> Tactile toys, immediate feedback, zero lectures. The real-world name of a mechanism is revealed **after** the level in the
> "curtain pull" card, not before.

---------------------------------------------------------------------------------------------------------------------------

## 0. Hard rules (apply to every contributor)

1. **No build step, no external libraries, no CDN, no web-fonts.** Plain browser JavaScript (ES2020) in `<script>` tags,
   everything hangs off the `window.GL` global. Classroom Wi-Fi may be offline from the internet: system fonts only.
2. **The server is the single source of truth.** Clients render `pub` (public state) and `me` (private state) and send intents.
   Never compute authoritative money/prices on the client. Client-side previews must be derivable from `pub`/`me`.
3. **Existing tests must stay green** (`npm test` in `gridlock-live/`: 20 engine tests + e2e). Engine changes are *additive and
   backward compatible* (new fields optional; old messages still valid).
4. **File ownership is strict** (section 6). Only edit files you own. Need something from a file you don't own? Use the
   registry/hook APIs below, or report it in your final message — do **not** edit it.
5. **Git:** do NOT run `git add/commit/checkout/stash/reset/clean`. The working tree is shared by parallel contributors;
   the orchestrator commits. (Read-only `git status/diff/log` is fine.)
6. **Never `npm install` / add dependencies.** `ws` and `qrcode` are already installed. Playwright + Chromium are preinstalled
   (`require('playwright')`; `chromium.launch()` needs no options).
7. **Servers you start:** use your own port (`PORT=$((4300 + RANDOM % 600)) node server/server.js &`) and always kill it when done.
8. **XSS:** every player-controlled string (names, seller names, announcements) goes through `GL.esc()` before entering `innerHTML`.
9. **Accessibility** (non-negotiable, it is part of the original design review C3/C7):
   - Never colour alone: price tiers keep the shapes `▼ ◆ ▲` + numbers; bricks carry an engraved icon (☀ sun, 🌀 turbine, 🔥 flame,
     hazard stripes, crack lines) so they are distinguishable in greyscale.
   - Touch targets ≥ 44 px on phones. Text ≥ 14 px on phones, ≥ 18 px on the host screen body (projector).
   - `prefers-reduced-motion`: the global kill-switch in `style.css` stays; state must still be understandable without animation
     (e.g. a tripped fuse also shows an icon + words, not only a shake).
   - Both light and dark themes must be legible (tokens in CSS custom properties; `data-theme` + `prefers-color-scheme`).
10. **Performance:** ~30 mid-range phones. Keep DOM small, prefer CSS transforms/opacity animations, avoid large blurred
    `filter`/`box-shadow` stacks and per-frame JS. Raster art is allowed only for the 3 files in `public/assets/art/`
    (hero, herding card, east-west map) — everything interactive is inline SVG/CSS.
11. **Copy / jargon policy ("zero jargon at the start"):** in-play screens (phone + host stage) use friendly names. The following
    must **not** appear in any in-play text: `EPEX`, `ETPA`, `BRP`, `Balance Responsible`, `merit order`, `imbalance settlement`,
    `redispatch`, `congestion management`, `FCR`, `aFRR`, `IDCONS`, `unit commitment`, `marginal clearing`, `Regeltoestand`.
    Allowed in play (they are the spec's own toy labels): *Meterkast 3×25 A, HEMS, Fix-It Bazaar, Intraday (only as a small
    parenthetical), Spinning Reserve Vault, TenneT, Hz, GOPACS (only on the Level-4 cable bounty label)*.
    The real terms live ONLY in `js/host/reveal.js` (curtain-pull + concept cards). The facilitator side panel is shown on the
    projector to the whole room, so it is jargon-free too. `test/jargon.test.js` enforces this.

---------------------------------------------------------------------------------------------------------------------------

## 1. Reference art map (read these images!)

| Image (`docs/art/`) | What it defines | Owner |
|---|---|---|
| `01-host-tabletop-hero.jpg` | Warm wooden table, brass seesaw/gauge, glass cylinders of luminous cubes, brick-red Dutch houses, meeples, euro coins, concept cards (EPEX Spot / GOPACS). Mood board for host lobby + overall vibe. | host-floor |
| `02-brick-set.jpg` | **The brick set** — canonical cube look: Solar (golden-green, engraved sun), Wind (sky-blue, engraved turbine), Industrial Gas (amber, fire sparks inside), Hazard/Emergency-Import (crimson, white diagonal hazard stripes), **Cracked** (dark red, glowing lava cracks). Euro coins. | art |
| `03-household-cutaway-house.jpg` | Phone Household board: cartoon-outline cutaway Dutch brick house, roof PV, attic heat pump, kitchen, laundry, battery with bars, EV on driveway, glowing particle wires, Meterkast at the bottom, HEMS pill top-right. | house |
| `04-household-meterkast-hems.jpg` | Meterkast close-up: SAFE / MAX / OVERLOAD arc ammeter (0–2 / 3 / 4+ "FUSE TRIPPED!"), main switch, Dutch group switches (Groep 1 Keuken, Groep 2 EV Lader, Groep 3 Warmtepomp, AAN/UIT), street cable, **HEMS ON/OFF** + presets *Price-Reactive / Max Self-Consumption / Grid Trader*. | house |
| `05-producer-generation-yard.jpg` | Phone Producer board: satellite weather strip, isometric solar park / wind farm / gas plant with **brass lever 0-1-2-3**, high-voltage substation meter (Committed / Actual, **cracked brick deficit**), "Open Fix-It Bazaar" button. | yard |
| `06-guardian-control-desk.jpg` | Phone Guardian console: steampunk brass frequency gauge (Safe / Warning / Blackout, 49.60–50.40 Hz) with seesaw, Supply/Demand plates, **Spinning Reserve Vault** (Upward/Downward buttons, pre-book €100 vs live €150), East–West cable tube with load 5/3 (166 %), **bounty slider**. | desk |
| `07-host-board-towers-seesaw.jpg` | Host board: 4 sky tiles (Night/Morning/Afternoon/Evening), 4 glass towers (solar→wind→gas cubes) with **demand waterline** label ("12 Bricks"), price rails on the left, brass balance-scale + dial (±0.40 Hz blackout zones) on the right, **news & events tape** at the bottom. | host-board |
| `08-intraday-bazaar-fixit-shop.jpg` | Intraday "Fix-It Bazaar": brass stopwatch "GATES CLOSING", wooden table, **Offer** (purple battery cubes, +€) vs **Needs Repair** (red cracked solar cubes, −€), meeples carrying coins, cards. | bazaar (phone) / host-floor (host) |
| `09-east-west-gopacs-map.jpg` | East (countryside, solar+wind) ↔ West (Randstad city) board map, red glowing overloaded cable, blue (West) and green (East) arcs = the paired relief. | host-floor / desk |
| `10-curtain-pull-herding-card.jpg` | Ornate-frame storybook "curtain pull" card: smiling sun, rooftops, EVs + washing machines all plugged in at once, glass tube of green cubes with orange flames on top. | reveal |

**Two visual registers**
- *Host / tabletop*: warm wood, brass, glass, luminous translucent cubes; data panels are dark navy with brass frames (img 01/07).
- *Phone role boards*: illustrated, thick-outline cartoon "toy" views (house img 03/04, yard 05, desk 06, bazaar 08).

**Brick tokens** (CSS custom properties, defined in `css/art.css`; use them, never hard-code):
`--brick-solar #c6e03a` (golden-green) · `--brick-wind #6ccbff` · `--brick-gas #ffa31a` · `--brick-import #e0344a` (+white hazard stripes) ·
`--brick-cracked #5a0f12` with `--crack-glow #ff4a2a` · `--brick-battery #b266ff` (purple, battery glyph) · `--brass #c9a24a` · `--brass-dark #8a6a22` ·
`--copper #b4642f` · `--wood #8a5a32` · `--navy #14203a` · `--parchment #f2e6c9`.
Slot skies: Night indigo `#1d2350`, Morning sunrise `#f4a259`, Afternoon blue `#58b4f0`, Evening purple `#6b3fa0`.

---------------------------------------------------------------------------------------------------------------------------

## 2. Engine & wire protocol (additive)

All money = whole euros per brick. `SLOTS = [Night, Morning, Afternoon, Evening]` (index 0..3).

### 2.1 New household plan fields
```
sched = { ev:[a,b], laundry:s, bat:[b0,b1,b2,b3], hems: null|'price'|'self'|'trader' }
  ev      two DISTINCT slots (unchanged)          laundry one slot (unchanged)
  bat[s]  requested battery action in slot s: +1 charge from street, 0 idle, −1 discharge into the house   (optional, default zeros)
  hems    which HEMS preset produced this plan          ; null = manual                                    (optional, default null)
WS message (phone → server): { t:'sched', ev0, ev1, laundry, bat:[…4], hems }   // bat/hems optional ⇒ old clients keep working
```
Constants (exported from `engine.js`): `FUSE_MAX = 3` (bricks per slot through the Meterkast, 3×25 A), `SOC_CAP = 2`, `BAT_START = SOC_CAP`
(the battery is full at the beginning of the day).

### 2.2 `householdPlan(sched)` — pure, exported, used by `loadOf` and by `privateView`
Walk slots 0→3 with `soc = BAT_START`:
```
base = 1 + (ev includes s) + (laundry===s)          // 1..3 bricks, the fixed "must-run" home + EV + wet appliances
req  = bat[s]
if req>0 : if base >= FUSE_MAX → SHED (fuse would trip; charge cancelled);  else if soc>=SOC_CAP → BLOCKED;  else eff=+1, soc++
if req<0 : if soc<=0 → BLOCKED;  else eff=−1, soc--
grid[s] = base + eff      (0..3)     attempt[s] = base + req   (can be 4 ⇒ the "4/3 CLACK!" the UI shows when shed)
```
Returns `{ bat:eff[4], shed:[bool×4], blocked:[bool×4], grid:[4], attempt:[4], soc:[4 after each slot], socEnd }`.
`loadOf(h,s) = householdPlan(h.sched).grid[s]` ⇒ with no `bat` the numbers are identical to before (tests unchanged).
At day-ahead finalisation `actor.soc = socEnd` (so Fix-It Bazaar / cable / live assist see the real battery).
**There is no behind-the-meter rooftop PV in the engine** (it would rewrite the market balance). The roof in the UI is ambiance +
a "sun power is on the street this slot" cue (`pub.market.stacks[s].solar.acc > 0`); never show a fake self-consumption number.

### 2.3 `privateView` (household) additions — all optional for old clients
`me.sched` (raw, incl. `bat`,`hems`) · `me.plan` = the `householdPlan` result · `me.fuseMax` · `me.loads` = `me.plan.grid` (unchanged meaning:
bricks drawn from the street) · results notes mention fuse trips / battery use.

### 2.4 `publicView` additions
- `pub.hems = { price, self, trader, manual, total }` — how many households run each HEMS preset (humans + bots; bots = manual).
- `pub.plans.hh[i]` (host only) gains `hems` and `bat`.
- Ticker entries gain `id` (monotonic int), `kind`, optional `slot`, `amount`:
  `clear | weather | assist-up | assist-down | reserve | list | trade | gop-sponge | gop-inject | gop-pair | blackout | restore | fuse | host | info`.
  (`fuse` = a household's Meterkast tripped at day-ahead finalisation and its battery charge was cancelled.)
  Hosts detect new entries via `id` to fly badges/coins across the screen.

### 2.4b Frozen facts the UI may rely on (existing)
`pub = { phase, level, levelName, phases[], deadline, paused, serverNow, settings, players[], ticker[], market{demand[4],price[4],stacks[4]{solar,wind,gas:{acc,off},import},renew[4],gasCommitted[4],gasFleet[4],gasNeed[4],final}, events[], counts{hh,prod,bots}, cap, listings[], gop{slots[4]{flow,overload,relief,sponge,inject,exporter},bounty,total,cap}, live{slot,active,res,startRes,hz,end,reserveLeft}, slotLog[], guardian{…}, results{}, actors[] }`
`me` (household): `sched, loads[4], est, naive, soc, ledger, net, region('E'|'W'), locked, gopCaps[4], assistCap` + new §2.3.
`me` (producer): `fleet{solar,wind,gas}[4], gas[4], prov{acc,est}, acc, accTotal[4], pos[4], holes[4], spare[4], gasSpare[4], gopCaps[4], assistCap`.
`me` (guardian): `predict, reserve[4], bounty, spent`.

---------------------------------------------------------------------------------------------------------------------------

## 3. Client architecture (`gridlock-live/public/`)

```
index.html (phone)   host.html (host)   lab.html (dev style-guide / art lab — not linked)
css/  style.css(base tokens+legacy)  art.css  phone-common.css house.css yard.css desk.css bazaar.css  host-board.css host-floor.css reveal.css
js/   common.js  content.js  morph.js  sfx.js  fx.js  art.js  hems.js
      views/common.js household.js producer.js guardian.js bazaar.js        (phone views)
      host/board.js floor.js reveal.js                                       (host stages)
      player.js (phone shell)   host.js (host shell)
assets/art/ tabletop-hero.jpg card-herding.jpg map-east-west.jpg
```
Load order (both html files): `common → content → morph → sfx → fx → art → (views / host stages) → shell`. Views register on load; the shell renders.

### 3.1 Phone view registry (`player.js` is only a shell)
```js
GL.views.household = { plan(ctx), clearing(ctx), intraday(ctx), gopacs(ctx), live(ctx) }    // return an HTML string
GL.views.producer  = { plan, clearing, intraday, gopacs, live }
GL.views.guardian  = { plan, clearing, intraday, gopacs, live }
GL.views.common    = { join(ctx), lobby(ctx), brief(ctx), pending(ctx), results(ctx), final(ctx), header(ctx), coach(ctx) }
// ctx: { S, pub, me, role:'household'|'producer'|'guardian', ROLE, phase, level, ui, send(msg), toast(msg),
//        esc, eur, signed, SLOTS, SLOT_ICON, sfx: GL.sfx, fx: GL.fx, art: GL.art, now: GL.now() }
// ctx.ui is a per-view persistent object (S.ui[viewName]) — keep ephemeral UI state (selected tab, drag, draft) there, NOT in the DOM.
```
A missing renderer falls back to the legacy one (kept in the same file until replaced), so the app always works.
**Post-render hook:** `GL.onRender(fn)` — `fn(rootEl, ctx)` runs after every DOM update (use for measuring / starting a one-shot effect).
**Actions:** elements carry `data-act="ns:name"` (+ `data-*`). The shell delegates `click`, `input`, `change`, `pointerdown`, `pointerup`
to `GL.actions[data-act](d /*dataset*/, ctx, ev)`. **A bare function is a TAP**: it fires on `click` (and on `input`/`change` only when the target is a form
control, so sliders/checkboxes work); it never fires on pointerdown/pointerup. For drag / long-press use the explicit object form
`GL.actions['ns:x'] = { pointerdown(d,ctx,ev){…}, pointerup(){…}, click(){…} }`. A handler that returns `false` skips the automatic re-render.
Unknown acts fall through to the legacy switch (join, role, coachoff, tok, place, gas,
autofit, predict, lock, unlock, sellslot, list, cancel, buy, prebuy, bounty, gop, assist, reserve). Namespace new acts: `house:`, `yard:`,
`desk:`, `bazaar:`, `common:`.
**Rendering:** the shell uses `GL.morph(rootEl, html)` (in-place DOM patch: keeps focus, scroll, running CSS animations, and an
`<input>` that is being dragged). Give repeating siblings a `data-key`. Elements marked `data-keep` are never overwritten by morph.

### 3.2 Host stage registry (`host.js` is only a shell)
```js
GL.host.stages = { LOBBY(pub,H), BRIEF, PLAN, CLEARING, INTRADAY, GOPACS, LIVE, RESULTS, FINAL }   // return HTML for #stage
GL.host.top(pub,H) → #top bar      GL.host.side(pub,H) → #side panel (facilitator script + controls + players + ticker)
GL.onHostRender(fn)  // fn(stageEl, pub, H) after each patch (start the clearing animation once per phase entry, etc.)
GL.host.events.on('ticker', fn)  // fn(entry) for every NEW ticker entry (by id) — fly badges / coins; fires once per id
```
`H = { pub, code, info, joinBase, phaseEnteredAt }`. Animations that are "events" (clearing pour, trade coin, GOPACS pair arc) are
triggered once per phase-entry / ticker id, never on every state broadcast.

### 3.3 Shared primitives (`art.js` + `art.css`, `fx.js`, `sfx.js`) — everyone uses these
```js
GL.art.brick(kind, {size:'xs|s|m|l', label, cls})      // HTML for ONE translucent 3D cube. kind: solar|wind|gas|import|cracked|battery|ghost
GL.art.bricks(kind, n, opts)                            // n cubes inline
GL.art.coin(text, {kind:'plus'|'minus'|'plain'})        // € coin chip
GL.art.dial({min,max,value,zones:[{from,to,cls,label}],label,size})   // SVG semicircular gauge with needle (Meterkast, frequency, loads)
GL.art.rocker({on,label,onLabel,offLabel,act,data})     // tactile switch (AAN/UIT, HEMS ON/OFF)  — a <button data-act> with aria-pressed
GL.art.lever({value,max,act,data})                      // brass stepped lever (gas 0..3)
GL.art.panel(innerHtml,{cls,title})                     // brass-framed rivet panel;   GL.art.plaque(text)  // engraved nameplate
GL.art.meeple(color,{size})                             // player token
GL.art.sky(slot)                                        // gradient + icon string/class for a time slot (Night/Morning/Afternoon/Evening)
GL.fx.coin(anchorEl|{x,y}, text, good)   GL.fx.shake(el)  GL.fx.burst(anchor, kind)   // floating coins / shake / sparks; replaces GL.floatText (kept as alias)
GL.sfx.play('clack'|'coin'|'bell'|'click'|'alarm'|'whoosh'|'ding'), GL.sfx.muted (persisted), GL.sfx.toggle()   // WebAudio, no files; default ON, trivially mutable
```
`lab.html` renders every primitive in both themes (kitchen-sink). Contributors verify new primitives there.

### 3.4 `GL.hems` (`js/hems.js`, owner: house) — UMD (works in Node + browser, so it is unit-testable)
`GL.hems.plan(strategy:'price'|'self'|'trader', {price:[4], soc0, fuseMax, current}) → {ev:[a,b], laundry, bat:[4], hems:strategy}`
Deterministic (ties broken ☀️ Afternoon → 🌅 Morning → 🌙 Night → 🌆 Evening) so that blind herding is *reproducible*:
- `price` "Lowest Bill": exhaustive search over the ≤2 000 legal plans, minimise Σ price·grid (battery cycles to dodge expensive slots).
- `self` "Max Self-Consumption (fuse-safe)": never more than 2 bricks per slot, load goes to the cheapest slots, battery stays idle.
- `trader` "Grid Trader": cheap slots for EV/laundry, battery left FULL (2 bricks held in reserve for the Fix-It Bazaar / live help).

---------------------------------------------------------------------------------------------------------------------------

## 4. Screen inventory (who sees what)

| Phase | Household | Producer | Guardian | Host |
|---|---|---|---|---|
| LOBBY | role picker (meeples) | ← | ← | hero image, QR, code, meeple roster |
| BRIEF | level card + "toy of the day" | ← | ← | level card + features |
| PLAN | cutaway house + Meterkast + HEMS + 4 slot tabs | weather strip + solar/wind/gas yard + lever + substation | L1: peak-price forecaster; L2+: control-desk standby | 4 glass towers + weather banner + brass scale + who's-ready |
| CLEARING | itemised bill (coins) | promise/blueprint + profit | prediction vs result | **clearing animation**: pour solar→wind→gas, demand waterline drops, price tag per tower |
| INTRADAY | Fix-It Bazaar: sell battery cubes | Fix-It Bazaar: cracked bricks to repair / spare to sell | Spinning Reserve Vault pre-book | Bazaar floor: Offers ⇄ Needs Repair, stopwatch, coin trades |
| GOPACS (L4) | soak/inject button + cable | curtail/inject + cable | bounty slider + cable | East–West map, glowing cable, paired arcs |
| LIVE | 50 Hz seesaw + assist button | seesaw + ramp/curtail | seesaw gauge + reserve vault buttons | giant brass scale, player badges fly onto the pans |
| RESULTS | stars/medals + rank | ← | ← | **curtain-pull card (≈20 s)** + concept card + leaderboard |
| FINAL | podium | ← | ← | podium + hero image |

---------------------------------------------------------------------------------------------------------------------------

## 5. Visual QA harness (`gridlock-live/test/visual/shoot.mjs`)

```
node test/visual/shoot.mjs [--out DIR] [--level 1..4] [--phase LOBBY|BRIEF|PLAN|CLEARING|INTRADAY|GOPACS|LIVE|RESULTS|FINAL]
     [--role HOUSEHOLD|PRODUCER|GUARDIAN|host] [--theme dark|light] [--viewport phone|tablet|host] [--scale 1|2]
     [--reduced-motion] [--roles HOUSEHOLD,HOUSEHOLD,PRODUCER,GUARDIAN] [--hook FILE.mjs]
```
Starts a throw-away server, a host page and N phone pages (default 3 HH + 2 PROD + 1 GD), plays forward, writes
`L{level}-{PHASE}-{role|host}-{theme}[-rm].png` and `console.json` (page errors, console errors/warnings, failed requests); exit code ≠ 0 on any page error.
`--hook` exports `async function onPhase({level, phase, host, phones, shot, byRole})` to poke the UI (tap, set a HEMS preset, trip the fuse) before a screenshot.
Stable selectors the harness relies on (keep them!): join form `#code`, `#name`, `[data-act="join"]`; lobby `[data-act="role"][data-role]`;
host `[data-act="next"]`, `[data-act="level"][data-level]`; `#root`, `#stage`, `#top`, `#side`; timer `#tmr`.

---------------------------------------------------------------------------------------------------------------------------

## 6. File ownership (strict)

| Owner | Files |
|---|---|
| **engine** | `server/engine.js`, `server/server.js`, `test/engine.test.js` (extend only), `test/simulate.js` (extend only), `test/run-all.js`, `package.json` |
| **shell** | `public/index.html`, `public/host.html`, `public/js/common.js`, `public/js/content.js`, `public/js/morph.js`, `public/js/player.js`, `public/js/host.js`, `public/css/style.css`, **stub files for every other file in section 3** |
| **art** | `public/js/art.js`, `public/js/sfx.js`, `public/js/fx.js`, `public/css/art.css`, `public/lab.html` |
| **harness** | `test/visual/**` |
| **house** | `public/js/views/household.js`, `public/js/hems.js`, `public/css/house.css`, `test/hems.test.js` |
| **yard** | `public/js/views/producer.js`, `public/css/yard.css` |
| **desk** | `public/js/views/guardian.js`, `public/css/desk.css`, and the shared phone widgets `GL.seesaw` (re-defined in `views/guardian.js`) + `GL.widgets.cable` |
| **bazaar** | `public/js/views/bazaar.js` (INTRADAY + LIVE + GOPACS for Household/Producer), `public/css/bazaar.css` |
| **common** | `public/js/views/common.js`, `public/css/phone-common.css` |
| **host-board** | `public/js/host/board.js`, `public/css/host-board.css` (also: top bar, side panel styling hooks) |
| **host-floor** | `public/js/host/floor.js`, `public/css/host-floor.css` (LOBBY, BRIEF, INTRADAY, GOPACS, FINAL stages) |
| **reveal** | `public/js/host/reveal.js`, `public/css/reveal.css` (RESULTS stage + curtain-pull + concept cards) |

Cross-owner collaboration happens only through the APIs above.


---------------------------------------------------------------------------------------------------------------------------

## 7. Foundation notes (facts established while building the foundation — read before you build)

**Shell**
- Namespaces map to a view for `ctx.ui`: `house:`→household, `yard:`→producer, `desk:`→guardian, `bazaar:`→bazaar, `common:`→common.
- Resolution for `intraday | gopacs | live`: `GL.views.bazaar[roleKey][phase]` → `GL.views.bazaar[phase]` → the role's own view → legacy. So the **bazaar**
  owner registers `GL.views.bazaar = { household:{intraday,gopacs,live}, producer:{intraday,gopacs,live} }`; the guardian's own screens live in `GL.views.guardian`.
  Role owners must **not delete** legacy renderers they don't replace (they stay as fallback until integration cleanup). ALWAYS merge into registries:
  `GL.views.household = Object.assign(GL.views.household || {}, {...})`, never replace the object.
- `ctx` additionally has `store` (safe localStorage), `rerender()`. A view that throws is caught and replaced by a small error card (check the console!).
- Host: `GL.host.actions['ns:name'](d, H, ev)` extra data-act handlers; `GL.host.top/side/stages` as in §3.2; `H.phaseEnteredAt` for once-per-phase animations;
  `GL.host.events.on('ticker', fn)`. Nodes carrying `data-keep` on BOTH old and new html are frozen by morph (use for overlays / running animations);
  a `data-keep` node absent from the new html is removed.
- Helpers in `GL.ui` (legacy, shared, safe to use): `priceChip(p,extra)`, `lockBtn(ctx,label)`, `eventsList(ctx)`, `slotHead`, `slotStrip`, `priceStrip`, `cable`, `liveHeader`.
- `GL.floatText(text, good[, anchorEl])` → `GL.fx.coin`. Phone side-effects already float `±€` when `me.net` changes in INTRADAY/GOPACS/LIVE.

**Art primitives (`art.js`)**
- Pass RAW text to `GL.art.*` (it escapes internally; pre-escaped text shows `&amp;`). Only `GL.art.panel(innerHtml)` takes HTML.
- `GL.art.lever` stops are `<button data-act data-value=n …>` → handler reads `d.value`. `GL.art.rocker` takes camelCase data keys (→ kebab attrs).
- `GL.art.dial` renders label / big readout / state word in an HTML caption under the SVG (keeps text ≥14 px). Needle moves via CSS transform (morph-safe).
- `GL.art.sky(slot)` stringifies to the sky-tile HTML and also carries `{i,key,name,icon,cls,color,gradient,hours}`; `GL.art.slotSky(slot)` is the plain data.
- Extras: `GL.art.icon(name)`, `GL.art.token(name)`, `GL.art.KINDS`, `GL.fx.reduced()`, `GL.sfx.setMuted()`, brick opts `glow/anim/decorative`, `GL.fx.coin(…,{to})` to fly to a target.
- Class conventions (examples in `lab.html`): `.gl-wood` table surface · `.gl-cyl` glass cylinder · `.gl-stack` 2-wide brick stack · `.gl-rail/.gl-rail-item.k-solar|wind|gas`
  · `.gl-waterline > b` · `.gl-flow` particle wire · `.gl-sky-strip`. Cracked bricks pulse with a drop-shadow animation: add `cls:'calm'` when >10 on one screen.
- Each brick = 2 DOM nodes (`<svg>` + `<use>`); the sprite lives in `<body>`, so only ever morph `#root`-style containers.
- Not verified by foundation: real audio, `navigator.vibrate`, Safari/Firefox `<use>` rendering. Keep fallbacks.

**Engine facts for UI**
- `ticker[].id` is a monotonic **integer**; entries have `kind`, optional `slot`, `amount`. Newest first.
- Fuse: `me.plan.shed[s]` + `me.plan.attempt[s]` (=4) drive the "4/3 CLACK"; `me.plan.blocked[s]` = battery full/empty. `shed[s]` can be true when the battery was already full —
  word it neutrally ("charge cancelled"). `pub.plans.hh[i]` (host) also has `shed`, `grid`, `hems`, `bat`.
- A locked player who sends any `sched` becomes unlocked: **never auto-resend** a plan after lock-in.
- Engine already scrubbed ticker text of banned jargon. `gop-pair` is emitted once, as the end-of-phase "congestion solved" line (no per-pair live entry) —
  host animations for pairs should key off `pub.gop.slots[s].relief` increasing.
- Pre-existing bugs fixed by review: oversize WS frame no longer kills the server; `h:level` replay no longer double-banks money.

**Harness (`test/visual/shoot.mjs`)** — see its README. File names use lowercase roles (`L1-PLAN-household-dark.png`), lobby is `L0-LOBBY-*`, LIVE slots `-s1..-s3`.
Extra flags: `--level all`, `--audit` (tap-target/text-size audit), `--settle-for RESULTS=22000` (wait for timed overlays), `--host-viewport`, `--full-page`, `--freeze`.
A single-phase run takes ~3 s. Always pass your own `--out DIR`.

**Added by the merge with `main` (multi-session / embed support)**
- URL flags, parsed once in `common.js`: `GL.params` (URLSearchParams), `GL.slot` (`?slot=p1`: the phone's `store` switches to **sessionStorage** and rewrites keys `gl.x` → `gl.p1.x`,
  so several phones can play in one browser — views keep using `ctx.store` with plain `gl.*` keys), `GL.embed` (`?embed=1`: hide facilitator links; used by `/demo`), `?name=` (join-form prefill).
- Host dialogs are **in-page**, never native: `hostDialog({title, message, inputDefault, confirmLabel, onConfirm})` in `host.js` (also `GL.hostApp.dialog`, `GL.hostApp.toast`).
  DOM contract for tools: `#gl-modal` > `[role=dialog]`, `#gl-modal-in` (text field), `#gl-modal-ok`, `#gl-modal-cancel`; Esc cancels, Enter confirms.
  Harness helper: `confirmHostDialog(host, {text})` in `test/visual/lib.mjs` (`jumpToLevel` uses it).
- `/demo` (`public/demo.html`) shows the host and two slot-isolated phones side by side. The facilitator shortcuts (Player join / Split preview) are shown in the host **lobby** only.
- Server: `APP_URL` is an alias for `PUBLIC_URL`; `/demo` is served.
