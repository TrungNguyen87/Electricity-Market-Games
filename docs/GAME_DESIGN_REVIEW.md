# GridLock NL – Design Review & Multiplayer Redesign

> **History.** This is the first review, of the paper design and the React prototype. The game was reviewed and redesigned again in December
> 2026: see [Review and redesign](./GAME_REVIEW_AND_REDESIGN.md). How the game is today: [the whole game on one page](./GAMEPLAY_TUTORIAL.md).

Scope: `visual_step_by_step_gameplay_design.md` (the "4 levels, 1–3 players" design) and the existing app in this repo.
Result: a new server‑authoritative implementation, **GridLock Live** (`gridlock-live/`), that fixes the problems below.

> **Update:** the visual layer has since been rebuilt as a board-game UI (cutaway home + Meterkast fuse + HEMS, producer yard, guardian
> control desk, Fix-It Bazaar, host tabletop, curtain-pull reveals). See [`BOARD_GAME_UI_IMPLEMENTATION.md`](./BOARD_GAME_UI_IMPLEMENTATION.md).

---

## 1. What is good and kept

| Keep | Why |
|---|---|
| One market per level (Day‑ahead → +Imbalance → +Intraday → +Congestion) | Controls cognitive load; each level has one "Aha!". |
| Physical metaphors (buckets/bricks, blueprint with holes, seesaw, pipes) | Learners see cause and effect without reading tables. |
| Diegetic onboarding, no rulebook | Coach bubbles + live price previews replace text. |
| 50 Hz seesaw, GOPACS two‑ended fix | Strong, memorable mechanics. |

## 2. Bugs and design flaws found

### A. Rules that don't add up (fixed in the engine)

| # | Problem in the doc | Fix in GridLock Live |
|---|---|---|
| A1 | **Units are inconsistent**: gas is "€100" (MWh) in the table, "€0.45" (kWh) in Level 1, evening "€0.40" in the onboarding. Savings are quoted as +€5, +€12, −€14→−€2 for the same action. | One unit everywhere: **1 brick, whole euros per brick**. Solar €0, Wind €10, Gas €90, Import €100. Every on‑screen number can be re‑computed by hand. |
| A2 | Level‑1 clearing price is "€0.02" although every accepted brick costs €0. Rule for the price is never stated. | **Uniform‑price merit order**: the *last* brick needed sets the price for everyone. Implemented and unit‑tested (`clearSlot`). |
| A3 | **Circular price**: Household sees prices before choosing, yet its choice changes the price. With several players this is undefined. | Everyone edits a *draft* at the same time; the server re‑clears the market on every change and broadcasts provisional prices live ("waterline moves while neighbours act"). Final clearing happens when the timer ends / all lock in. |
| A4 | **Imbalance exploit**: "pause EV → earn +€300" pays more than the €300 fine it relieves, and "−€50/sec" plus a lump "€300 fine" double‑charges. | Single settlement per slot. Short party pays `day‑ahead price + €100` per brick, long party receives `max(0, price − €60)`, helpers get the regulation price (`price + €100`, minus their fuel). A short party can never profit from being short. |
| A5 | Frequency mapping never defined ("1 brick = 49.82 Hz"). | `f = 50 + 0.2 × imbalance ÷ households` (1 brick short in a 1‑home world ≈ 49.80 Hz). Warn band ±0.15, **blackout ±0.40** with a fine for everyone. |
| A6 | Passive balancing, aFRR and "Regeltoestand 2" are conflated / never explained. | Simplified honestly: players **sell regulation** (ramp gas, battery) and the Guardian buys **backup reserve** (€150 live, €100 if pre‑booked). Terms in the facilitator script are explained in one line each. |
| A7 | Intraday needs a seller, but the 3 archetypes have none; a solo producer would face an empty market. | Producers with spare gas/renewables and households with a battery can sell. A **FlexCo bot** posts liquidity at €110 so a lone player can always repair a hole; human sellers undercut it. |
| A8 | "Drag brick from the Swap Board" is a race condition on a shared screen. | Server‑authoritative atomic buy: first tap wins, the loser gets "Too late – somebody else got it!". |
| A9 | Level 4 bounty (€50) has no cost model; matched pairs not enforced. | GOPACS relief = `min(soak‑ups, injections)`. Unmatched actions tilt the national seesaw (carried into live delivery). Bounty is set by the Guardian and spent from their budget; aggregator bots only respond to bounty ≥ €50 (half) / ≥ €80 (all). Unsolved overload trips the pipe. |
| A10 | Level 3 radar reveals the hole, so Level 3 live delivery would be trivially fixed; nothing left to learn. | Radar reveals *known* events; an **unannounced surprise** still lands in live delivery. |

### B. Multiplayer gaps (the real reason the old app cannot host a class)

| # | Problem | Fix |
|---|---|---|
| B1 | **The existing server only syncs seat names and a ticker.** Each browser runs its own simulation (`App.tsx` + `marketEngine.ts`), so two players never affect each other's prices. | All rules run **once, on the server**. Phones send intents; the server broadcasts state. |
| B2 | Design caps at 1–3 players. | Any number of players per room (default max 30): roles repeat (several Households / Producers), missing roles are played by robots. Fleet size scales with the number of households so the market stays balanced. |
| B3 | Nobody guides the session. | **Host screen** with a facilitator script (what to say, what to ask, what to watch) per level and phase, pause, +30 s, skip, replay, jump level, announce. |
| B4 | No reconnect: a phone that sleeps loses its seat. | Token stored on the phone; auto‑rejoin keeps role, plan and money. Screen wake‑lock requested. |
| B5 | Late joiners break the round. | They wait as "pending" and enter at the next level. |
| B6 | Anyone could drive host controls. | Host actions need a per‑room secret; optional server‑wide `HOST_KEY`. Verified in the end‑to‑end test. |
| B7 | In 3‑player mode the Guardian has nothing to do in Level 1. | Guardian predicts the peak‑price slot (L1), pre‑books reserves (L3+), sets GOPACS bounty (L4), fires reserves live. |
| B8 | One slow player blocks everyone. | Per‑phase timers + "all locked → advance early"; the host can extend or skip. Unlocked drafts are used as they stand. |

### C. UX problems

| # | Problem | Fix |
|---|---|---|
| C1 | **"Hover what‑if preview" does not exist on phones.** | Live price + bill update on every tap; no hover needed. |
| C2 | Drag‑and‑drop of bricks/appliances is unreliable on touch. | Tap‑to‑select, tap‑to‑place (with a hint pulse in Level 1). Large 48 px+ targets. |
| C3 | Red/green only (colour‑blind users). | Every price carries a shape (▼ cheap, ◆ medium, ▲ expensive); status uses icons + text. |
| C4 | "Zero text" is overstated – scores and fees still need words. | Minimal text: one coach sentence per phase, numbers only where money moves. |
| C5 | Phone + projector both need to be understood at a glance. | Host = shared picture (buckets, seesaw, pipes, ticker); phone = *my* decisions and money only. |
| C6 | Stars were never defined. | Defined per role, per level (see below). Rankings are within a role so nobody competes against a different job. |
| C7 | Animation heavy, no reduced‑motion handling. | `prefers-reduced-motion` respected; light and dark themes. |

## 3. The redesigned game (what is implemented)

**Roles** (any number of each; robots fill gaps): 🏠 Household · ⚡ Producer · 🛡️ Grid Guardian.
**Day**: 4 slots (Night, Morning, Afternoon, Evening). **Brick** = 1 energy unit in 1 slot.

| Level | New market | Household decides | Producer decides | Guardian decides |
|---|---|---|---|---|
| 1 Sunny Bargain | Day‑ahead | Where to put 2 EV charges (max 1 per slot) + laundry | How much **gas** to commit (renewables are must‑run). Too little → import at €100, too much → €20 standby per idle brick | Predict the peak‑price slot |
| 2 Cloud Surprise | Imbalance | Use battery to help | Keep spare gas to ramp for emergency pay | Spend €150 reserves |
| 3 Fix‑It Shop | Intraday + radar | Sell battery bricks | Buy bricks to fill holes / sell spare | Pre‑book reserves at €100 |
| 4 Master of the Grid | Congestion (GOPACS) | Soak up / inject for bounty | Curtail (East) / inject gas (West) | Set bounty, avoid pipe trips |

Why gas commitment: it keeps the doc's "fill the bucket to the demand line" mechanic, gives Producers a real decision in Level 1, and avoids a monopoly exploit (withholding cheap renewables to make gas the price setter), which a free‑form bid would allow.

**Emergent multiplayer lesson:** if every Household chases the sunny slot, demand outgrows renewables, the price rises, and in Level 4 the East‑West pipe overloads. Players discover this by talking – the intended "aha".

**Stars** (per level): Household – bill saved vs. old habit ≥10 / 30 / 60 %. Producer – no imports; ≤2 idle gas bricks; no imbalance fees (L1: profit > 0). Guardian – no blackout; all slots within ±0.15 Hz; no pipe trip and spend ≤ €450 (L1: correct prediction).

## 4. Known limits / next steps

- Rooms are in memory: a server restart ends running games (documented in the hosting guide).
- Balance numbers (fleet sizes, prices, thresholds) are playtest‑tuned only by simulation; expect to tweak `FLEET`, `COST`, star thresholds in `server/engine.js` after a real session.
- The old React app (`src/`, root `server.ts`) is untouched and remains a single‑browser simulator; it is not wired to the new server.
- No accounts or persistence of results; export of the final leaderboard is a possible addition.
