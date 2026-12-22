# 🎲 GridLock Live: The Board Game Design & Tactile UI Specification
> **History.** This document is about the version of the game before the redesign of December 2026. Levels 2, 3 and 4, the points and the HEMS
> work differently now, and the secret cards did not exist yet. How the game is today: [the whole game on one page](./GAMEPLAY_TUTORIAL.md),
> [all algorithms](./ALGORITHMS.md), and [why it was changed](./GAME_REVIEW_AND_REDESIGN.md).

**Design Philosophy:** *"Play like Catan, Scheme like Monopoly, Discover the Dutch Electricity Market by Accident."*

---

## 1. The Board Game Philosophy: "Play First, Name the Concept After"

Great board games never force players to study a textbook before rolling the dice:
* In **Monopoly**, an 8-year-old doesn't need a degree in real estate finance to understand *"If I put three green houses on Kalverstraat, anyone who lands here has to pay me a huge rent, and if I run out of cash, I have to mortgage my station."* Only after playing do they realize they just learned cash-flow liquidity, capital leverage, and monopoly rent extraction.
* In **Catan**, players don't study microeconomic supply-and-demand curves. They simply notice: *"Nobody rolled a 6 all game, so everyone is desperate for Brick—I can trade 1 Brick for 3 Sheep!"*
* In **Power Grid**, players visually buy fuel tokens from a sliding track where each purchase makes the next token more expensive—intuitively grasping marginal cost curves without ever hearing the term *"merit order."*

### How *GridLock Live* Applies This Philosophy
In *GridLock Live*, players join with their phones (`index.html` / `player.js`) while looking up at a shared central "tabletop" screen (`host.html` / `host.js`). 
* **Zero Jargon at the Start:** During the game, we never lecture players on *EPEX Spot Day-Ahead*, *Program Responsibility (BRP)*, *Single-Buyer Imbalance Settlement*, or *GOPACS Congestion Redispatch*.
* **Tactile Toys & Immediate Feedback:** Players flip physical-feeling appliance switches, watch glowing energy particles flow through wires, keep their house's **$3\times25\text{ A}$ main fuse** from tripping, fire up gas boilers, trade surplus battery bricks in a pop-up bazaar, and try to keep a giant **50.00 Hz brass seesaw** from tipping into the red blackout zone.
* **The Post-Level "Curtain Pull" (The Educational Reveal):** At the end of each level (`RESULTS` phase), once players have laughed, competed for 1–3 stars, and experienced the cause-and-effect firsthand, a 20-second visual card on the Host screen reveals: *"Remember when everyone set their Home Energy Manager (HEMS) to charge their EV in the free ☀️ Afternoon slot, and you accidentally triggered a €90 Gas price spike? In the real Dutch market, you just experienced **Day-Ahead Merit-Order Herding**!"*

| Board Game Toy in *GridLock Live* | What the Player Thinks They Are Doing | Real Dutch Electricity Market Mechanism Learned |
| :--- | :--- | :--- |
| **The 4 Glass Time Buckets** (🌙 🌅 ☀️ 🌆) | Picking cheap hours of the day to run the washing machine and charge the EV. | **EPEX Spot Day-Ahead Auction** & Uniform Marginal Clearing Price. |
| **The $3\times25\text{ A}$ Meterkast Fuse** | Making sure I don't turn on the EV, heat pump, induction stove, and washer all at once and blow my home breaker. | **Behind-the-Meter Self-Consumption** vs. **Physical Grid Connection Capacity ($3\times25\text{ A}$)** & DSO Tariffs. |
| **The HEMS "Smart Auto" Switch** | Letting my smart home computer automatically schedule my appliances for the lowest price. | **Automated Flexibility Aggregation** & the risk of **Synchronized Smart-Load Peaks**. |
| **Gas Turbine Pilot Flame (`-€20`)** | Paying €20 to keep my power plant warm just in case the town needs extra bricks. | **Thermal Unit Commitment**, Startup/Standby Costs, and Peak Pricing. |
| **The Fix-It Bazaar (Cracked Bricks)** | Buying a spare energy brick from a neighbor's battery because a cloud covered my solar park. | **ETPA / EPEX Intraday Continuous Market** & BRP Portfolio Balancing before gate closure. |
| **The 50.00 Hz Brass Seesaw** | Discharging my battery or slamming the reserve button so the needle doesn't hit the ±0.40 Hz Blackout Bell. | **TenneT Imbalance Market**, FCR/aFRR Reserves, and Passive/Active Contribution (*Regeltoestand*). |
| **The Glowing Red East–West Pipe** | Claiming a bounty coin by soaking up extra solar in the East while a partner injects power in the West. | **GOPACS Congestion Management** & IDCONS (Balanced Paired Redispatch). |

---

## 2. Core Physical Metaphors & Rules of the Table

To keep the mental math effortless for beginners while preserving the exact `engine.js` simulation rules, every screen uses three universal visual tokens:

1. **The Energy Brick (`1 Brick`):**
   * Energy is never shown as abstract kilowatt-hours (`kWh`) or megawatt-hours (`MWh`). It is a physical **glowing 3D cube/brick**.
   * **Color-Coded by Source & Price Tier** (matching `common.js` color-blind badges):
     * ☀️ **Solar Brick (`€0` — ▼ Green):** Bright golden-green translucent cube.
     * 🌬️ **Wind Brick (`€10` — ▼ Teal):** Sky-blue spinning-vane cube.
     * 🔥 **Gas Brick (`€90` — ▲ Orange):** Fiery amber industrial block.
     * 🚨 **Import / Emergency Brick (`€100–€150` — ▲ Crimson):** Heavy red-striped hazard block.
2. **The 4 Daily Time Slots:**
   * A single round represents **1 Day** divided into 4 intuitive chapters:
     * 🌙 **Night** (00:00–06:00): Dark indigo sky; solar is asleep (`0`), wind blows steadily, houses sleep.
     * 🌅 **Morning** (06:00–12:00): Warm sunrise; people wake up, make coffee, shower; solar begins to wake.
     * ☀️ **Afternoon** (12:00–18:00): Bright blue sky; rooftop and utility solar flood the board with `€0` bricks.
     * 🌆 **Evening** (18:00–24:00): Sunset purple; solar drops to `0`, everyone comes home to cook and plug in EVs—the classic **"Duck Curve" danger zone**.
3. **Floating Coin Feedback (`+€` / `-€`):**
   * Just like picking up cash in *Monopoly*, every tap or live action spawns animated floating coins (`-€10`, `+€90`, `+€45 Flex Bonus`) directly out of the appliance or power plant that caused it.

---

## 3. Detailed Role Interfaces & Realistic Interactive Views

Each player's phone (`index.html` + `js/player.js`) acts as their private **Player Board**, rendered as a rich, interactive illustration rather than a spreadsheet. Below is the exact visual and functional design for each role.

---

### 3.1 🏠 Role 1: The Smart Household ("The Cutaway Dutch Home")

#### A. Visual Layout: The Interactive Dollhouse & Meterkast
Instead of abstract buttons, the Household player sees a charming, high-contrast **cross-section architectural view of a modern Dutch home** divided into 4 time-slot tabs (or a sliding day-sky backdrop that shifts from 🌙 Night to 🌆 Evening as they swipe):

```
                    ☀️ [ SKY & WEATHER BACKDROP ] ☁️
                         (Sunbeams / Clouds)
                                 │
                        ═════════▼═════════
                       ╱  ☀️ SOLAR ROOFTOP  ╲   (Generates Behind-the-Meter
                      ╱   [Pv Panels: +1⚡]  ╲   Golden Bricks on Sunny Slots)
                     ╱═══════════════════════╲
                    │  ATTIC: 🌡️ Heat Pump    │  [ Comfort Buffer / Boiler ]
                    ├────────────┬────────────┤
                    │  KITCHEN   │  LAUNDRY   │
                    │ 🍳 Induct. │ 🧺 Washer  │  [ Wet Appliances: 1 Brick ]
                    │ 🍽️ Dishw.  │    Dryer   │  (Drag to any of the 4 slots)
                    ├────────────┴────────────┤
   🚗 DRIVEWAY      │    UTILITY / GARAGE     │
  [EV Wallbox] ◄────┼───► 🔋 HOME BATTERY     │  [ 2-Brick Capacity Tank ]
 (Needs 2 Bricks/day│     [ ▓▓░░ 1/2 Bricks ] │  (Charge ⬇ / Idle ⏸ / Sell ⬆)
  Max 1 per slot)   └────────────┬────────────┘
                                 │
                    ╔════════════▼════════════╗
                    ║ ⚡ METERKAST (3x25A)    ║  [ Main Grid Fuse: Max 3 Bricks/slot ]
                    ║  Ammeter: [🟢🟢⚪] 2/3  ║  [ 🤖 HEMS Auto-Optimizer: ON / OFF ]
                    ╚════════════╤════════════╝
                                 │ (Street Cable Flow Animation)
                    ═════════════▼═════════════
                   🌍 PUBLIC NEIGHBORHOOD GRID
```

#### B. Realistic Household Devices & How Players Control Them
Every appliance inside the house is clickable/tappable and shows its energy demand in **Bricks** alongside its real-world Dutch household equivalent:

1. **🏠 Baseline Home Load (`1 Brick / slot` — Fixed Must-Run):**
   * **Visual:** Living room lights, refrigerator, Wi-Fi router, and evening **Induction Cooking (🍳)** + **Heat Pump (🌡️) baseline circulation**.
   * **Behavior:** Always consumes `1 Brick` in every slot (🌙, 🌅, ☀️, 🌆). Lights up automatically inside the house so the player sees their house is "alive."
2. **☀️ Rooftop Solar Panels (Behind-the-Meter Generation):**
   * **Visual:** Gleaming blue photovoltaic panels on the sloped roof.
   * **Behavior:** During ☀️ Afternoon (or sunny 🌅 Morning), golden energy particles flow **directly down from the roof into the house's appliances or battery** *before* touching the street cable!
   * **Educational Detail:** Players visually see that running the Washing Machine or charging the EV while the sun is shining on their roof uses their own solar first and reduces the load passing through their $3\times25\text{ A}$ main fuse.
3. **🚗 Electric Vehicle (EV) & Smart Wallbox (`2 Bricks / day`, max `1 Brick / slot`):**
   * **Visual:** An electric hatchback parked in the driveway connected via a glowing charging cable. Has two battery segments on its windshield (`[⚡][⚡]`) that must be filled before the day ends so the player can drive to work tomorrow.
   * **Interaction:** Tap the EV in any 2 of the 4 time slots to plug it in (`11 kW` / `1 Brick` per slot). If the player forgets to schedule 2 charges, the morning commuter horn honks and automatically forces last-minute charging.
4. **🧺 Wet Appliances & Heat Pump Boost (`1 Brick / day` — Flexible Shiftable Load):**
   * **Visual:** The **Washing Machine, Dishwasher, and Heat Pump Hot-Water Boost** grouped in the Kitchen/Utility room.
   * **Interaction:** Requires `1 Brick` during any single slot of the day. Tapping the Washing Machine drum in the ☀️ Afternoon spins the drum with soap bubbles; tapping it in 🌆 Evening runs it during dinner peak.
5. **🔋 Home Battery Wall Unit (`2-Brick Capacity` — Bidirectional Flex Asset):**
   * **Visual:** A sleek wall-mounted lithium battery pack with two glowing charge bars (`[ ▓ ][ ▓ ]`) and a 3-way rocker switch per slot:
     * **⬇ CHARGE (`+1 Brick` load):** Drinks 1 brick from the roof/grid and stores it in the tank.
     * **⏸ IDLE (`0`):** Holds stored energy for later.
     * **⬆ DISCHARGE / SELL (`-1 Brick` net load):** Pours 1 stored brick back into the house (covering Baseline/EV load for free!) or exports it through the Meterkast to the neighborhood grid to earn cash in Intraday, GOPACS, or Live balancing!

#### C. The $3\times25\text{ A}$ Main Connection Fuse (*De Meterkast*)
In the Netherlands, standard residential houses have a **$3\times25\text{ A}$ ($400\text{ V}$)** main grid connection ($\approx 17.25\text{ kW}$ max capacity).
* **How it Works on Screen:** At the bottom of the house sits the **Meterkast (Fuse Box)** with a 3-bar Ammeter Gauge (`[🟢][🟡][🔴] — Max 3 Bricks per slot from the street`).
* **The Overload Animation:** Suppose in one slot a player turns on:
  1. Baseline Home + Induction Stove (`1 Brick`)
  2. EV Fast Charger (`1 Brick`)
  3. Washing Machine + Dishwasher (`1 Brick`)
  4. Home Battery Grid-Charge (`1 Brick`)
  * Total Grid Draw = **4 Bricks ($\approx 32\text{ A}$ on a $25\text{ A}$ fuse!)**.
  * **Visual Feedback:** The Meterkast gauge hits `4/3`, sparks fly, a mechanical breaker switch snaps down with a *CLACK!* sound effect, and a coach bubble pops up:
    > ⚡ **"3×25A Fuse Overload!** Your street cable can only carry **3 Bricks** at once. Move your Washing Machine or Battery Charge to another time slot—or let your Battery *discharge* to help power the house!"

#### D. Animated Energy Flow Particles
Between the **Rooftop**, the **Appliances**, the **Battery**, and the **Street Cable**, animated glowing dots travel along the house wiring in real time:
* **Speed** of particles = Current power flow (`1`, `2`, or `3 Bricks`).
* **Direction** of particles = Importing from street (`⬆ into house`) vs. Exporting to street (`⬇ out of house`).
* **Color** of particles = Current slot price (`Green` = cheap €0–€10 renewable power; `Orange/Red` = expensive €90–€100 gas/import power; `Gold` = free rooftop solar; `Purple` = battery discharge).

#### E. Manual Mode vs. Smart HEMS (Home Energy Management System)
In the Meterkast panel, the Household player has a toggle switch: **🤖 Smart HEMS (`OFF` / `ON`)**.
* **Manual Mode (`OFF`):** The player taps/drags their EV, Washing Machine, and Battery switches across the 4 time slots themselves.
* **HEMS Mode (`ON`):** The player selects a strategy chip and watches the HEMS robot automatically arrange their appliances across the 4 slots:
  1. **💶 "Lowest Bill" (Price-Reactive):** HEMS reads the weather forecast and shifts EV charging, Laundry, and Battery charging into the sunniest/windiest `€0–€10` slots, and discharges the battery in the `€90` 🌆 Evening slot.
  2. **🏡 "Max Self-Consumption" ( Fuse-Safe):** Prioritizes soaking up rooftop solar locally and keeps the $3\times25\text{ A}$ Meterkast below 2 Bricks.
  3. **📈 "Grid Trader" (Intraday/Live Ready):** Charges the battery during cheap hours and holds 2 full bricks in reserve so the player can sell them for `€90–€150` during Level 2–4 Intraday/Live shortages!
* **The "Smart Herd" Board-Game Twist:** In Level 1, if *every* Household player lazily clicks **"HEMS: Lowest Bill"**, every single HEMS computer on the street schedules EV charging + Laundry + Battery charging into the exact same ☀️ Afternoon slot! When the auction clears, their combined demand overflows the cheap solar/wind supply and triggers `€90` Gas turbines—teaching players why blind algorithmic herding breaks the grid unless staggered or paired with dynamic capacity tariffs!

---

### 3.2 ⚡ Role 2: The Power Producer ("The Generation Fleet Control Yard")

#### A. Visual Layout: The Industrial Power Park Diorama
The Producer's screen (`player.js`) looks like an interactive control room overlooking three distinct power generation facilities connected to a high-voltage substation:

```
         ┌─────────────────────────────────────────────────────┐
         │ 🌦️ SATELLITE WEATHER FORECAST STRIP (🌙 🌅 ☀️ 🌆)   │
         └──────────────────────────┬──────────────────────────┘
                                    │
       ┌────────────────────────────┼────────────────────────────┐
       ▼                            ▼                            ▼
┌──────────────┐             ┌──────────────┐             ┌──────────────┐
│ ☀️ SOLAR PARK │             │ 🌬️ WIND FARM │             │ 🔥 GAS PLANT │
│  Cost: €0    │             │  Cost: €10   │             │  Run: €90    │
│ (Must-Run)   │             │ (Must-Run)   │             │ Standby: €20 │
│  [▓▓▓░] 3⚡  │             │  [▓▓░░] 2⚡  │             │ [🎚️0][🎚️1][🎚️2]│
└──────┬───────┘             └──────┬───────┘             └──────┬───────┘
       └────────────────────────────┼────────────────────────────┘
                                    ▼
                  ╔═══════════════════════════════════╗
                  ║ ⚡ HIGH-VOLTAGE SUBSTATION METER  ║
                  ║  Committed: 5⚡ | Actual: 4⚡     ║
                  ║  ⚠️ [1 CRACKED BRICK DEFICIT!]    ║
                  ╚═══════════════════════════════════╝
```

#### B. Realistic Producer Assets & Controls
1. **☀️ Utility Solar Park (`€0 / Brick` — Weather-Driven Must-Run):**
   * **Visual:** Rows of solar arrays that gleam brightly during ☀️ Afternoon and go dark at 🌙 Night.
   * **Animation:** When a surprise storm cloud rolls over in Level 2 or Level 3, rain animations fall over the panels and one of the promised bricks turns into a **red-outlined Cracked Brick (`⚡❌`)**.
2. **🌬️ Wind Turbine Fleet (`€10 / Brick` — Weather-Driven Must-Run):**
   * **Visual:** Animated 3-blade wind turbines whose rotation speed (`RPM`) visibly speeds up or slows down in each slot based on the wind forecast.
3. **🔥 Combined-Cycle Gas Turbines (`€90 / Brick` marginal cost, `€20 / Brick` Standby Fee):**
   * **Visual:** Heavy industrial gas turbines with brass **Ignition Levers (`0`, `1`, `2`, `3` Bricks)**.
   * **How Players Use It:** During the `PLAN` phase, the Producer looks at the town's expected demand vs. the Solar/Wind forecast.
     * When they pull a Gas Lever up, a pilot flame ignites inside the boiler and a `-€20 Standby` coin drops into the burner.
     * **The Risk/Reward Tradeoff (Just like *Power Grid*):**
       * If town demand is high enough to need that Gas brick, the turbine roars to life during clearing, sets the market clearing price to **`€90`** for *all* their Solar, Wind, and Gas bricks in that slot, and refunds/earns massive profit!
       * If they turn on too many Gas turbines and Households shifted their EVs away, the turbine sits idle—burning the **`-€20` standby fee** for nothing!
       * If they turn on *too few* Gas turbines and the town runs short, the city is forced to buy **`€100` Foreign Import Bricks**, hurting the Producer's star rating!
4. **🛠️ The Substation Deficit Alert & Fix-It Shop Button (Level 3+):**
   * When the Weather Radar reveals a forecast error before delivery (e.g., *"Wind drop in ☀️ Afternoon: You promised 4 bricks, you only have 3!"*), the substation flashes an amber warning:
     * **Option A:** Pay TenneT's brutal Imbalance Fine (`Clearing Price + €100`) when the clock hits Live delivery.
     * **Option B:** Tap the **"Open Fix-It Bazaar (Intraday)"** button to buy 1 spare brick from a Household's battery or another Producer's spare gas turbine at a negotiated price (e.g., `€40–€80`), plugging the cracked-brick hole before delivery!

---

### 3.3 🛡️ Role 3: The Grid Guardian ("The TenneT National Control Desk")

#### A. Visual Layout: The High-Voltage Command Center
The Grid Guardian's phone looks like a tactile mission-control console from *Pandemic* or *Captain Sonar*, overseeing the physical health of the national grid:

```
      ╔═════════════════════════════════════════════════════════╗
      ║           ⚖️ NATIONAL 50.00 Hz SEESAW DIAL              ║
      ║    [49.60 Hz 🔴] ◄─────── 50.00 Hz 🟢 ───────► [50.40 Hz 🔴]
      ║         ⚡ Supply: 12 Bricks  │  🏠 Demand: 13 Bricks    ║
      ╚══════════════════════════════╤══════════════════════════╝
                                     │
      ┌──────────────────────────────┴──────────────────────────┐
      ▼                                                         ▼
┌───────────────────────────┐                     ┌───────────────────────────┐
│ 🛡️ SPINNING RESERVE VAULT │                     │ 🔌 EAST─WEST CABLE (Lv 4) │
│ Pre-Book (Intraday): €100 │                     │   [☀️ EAST] ══🔥══► [🏙️ WEST]│
│ Live Emergency:     €150  │                     │   Load: 5/3 Bricks (166%!)│
│ [ +1⚡ UP ]  [ -1⚡ DOWN ] │                     │   GOPACS Bounty: [ €40 🎚️]│
└───────────────────────────┘                     └───────────────────────────┘
```

#### B. Realistic Guardian Controls & Responsibilities
1. **🔮 Level 1 — Peak Price Forecaster & Grid Monitor:**
   * While Households and Producers learn Day-Ahead planning in Level 1, the Guardian analyzes the weather and town habits to place **Forecast Markers** on which slots will hit Peak Price (`€90+`) and which slots risk Import dependency—earning treasury bonuses for accurate grid intelligence.
2. **⚖️ Level 2+ — The Live 50.00 Hz Frequency Seesaw:**
   * During the `LIVE` phase, each of the 4 time slots plays out in real time (e.g., 10–15 seconds per slot).
   * If a cloud hits or a Producer comes up short, the brass seesaw tilts! The frequency formula (`f = 50 + 0.20 × imbalance / Hc`) drives a trembling analog needle:
     * **`49.85 – 50.15 Hz` (🟢 Green Safe Zone):** Grid is humming smoothly.
     * **`±0.15 Hz` (🟡 Amber Warning):** Transformers hum loudly; warning sirens flash on the Host screen.
     * **`±0.40 Hz` (🔴 BLACKOUT!):** The national circuit breaker trips! Every player in the room is hit with a **`-€100` Blackout Fine**.
   * **Guardian Action:** The Guardian watches to see if Households/Producers balance the seesaw voluntarily (to earn live regulation pay). If the clock is running out and the needle is still in the danger zone, the Guardian slams the **`[+1⚡ UPWARD RESERVE]`** or **`[-1⚡ DOWNWARD ABSORB]`** button to save the country from a blackout!
3. **🛡️ Level 3+ — Pre-Booking Reserves vs. Last-Second Panic:**
   * During the `INTRADAY` phase, the Guardian sees the Weather Radar and can **Pre-Book Reserve Bricks at `€100`** (locking them into the Reserve Vault).
   * If they fail to pre-book and have to hit the red emergency button during `LIVE`, emergency reserves cost **`€150 / brick`**—eating into the Guardian's Public Treasury budget!
4. **🔌 Level 4 — The East–West High-Voltage Cable & GOPACS Bounty Slider:**
   * In Level 4, the room is split into **☀️ East Region (Rural / Solar-Heavy)** and **🏙️ West Region (Urban / High Demand)** connected by a single high-voltage transmission cable with a strict physical capacity limit (`cableMax`).
   * **The Congestion Problem:** In the sunny ☀️ Afternoon, East produces massive `€0` solar while West plugs in all its EVs. Nationally, supply equals demand (`50.00 Hz` is completely flat!), **but too many bricks are trying to squeeze through the East-to-West cable!** The cable glows cherry-red and smokes.
   * **Why Normal Reserves Don't Work:** If the Guardian just turns on a power plant in the West without turning one down in the East, the cable cools down *but the national 50.00 Hz seesaw tips into over-frequency!*
   * **The GOPACS Paired Solution:** The Guardian adjusts the **GOPACS Bounty Slider (e.g., `€30` / `€50` / `€80` per paired brick)**:
     * **East Players** see a green badge: *"🔌 Local Cable Full! Turn ON 1 extra load (or turn DOWN 1 export) to earn +Bounty!"*
     * **West Players** see a blue badge: *"🔌 Local Cable Full! Inject 1 battery/gas brick locally to earn +Bounty!"*
     * The moment **1 East Downward brick + 1 West Upward brick** are submitted, `engine.js` locks them together as a **Matched GOPACS Pair**: 1 brick is removed from the overloaded cable *and* net national balance changes by `0` (`50.00 Hz` stays rock-steady!).

---

### 3.4 📺 The Shared Central Board (`host.html` — "The Tabletop in the Center of the Room")

Like the central board in *Catan* or *Ticket to Ride*, the projector screen (`host.html`) brings all 2 to 30 players together so they aren't just staring silently at their phones:

1. **Top Bar — The Day & Weather Horizon:**
   * Shows the current Level (1–4), active Phase pill (`PLAN` $\rightarrow$ `CLEARING` $\rightarrow$ `INTRADAY` $\rightarrow$ `GOPACS` $\rightarrow$ `LIVE` $\rightarrow$ `RESULTS`), countdown clock, and the 4 weather icons (🌙 🌅 ☀️ 🌆).
2. **Centerpiece 1 (Planning & Clearing) — The 4 Glass Merit-Order Towers:**
   * Four tall glass cylinders (one for each time slot).
   * When the `PLAN` timer ends, everyone looks up at the projector for the **Dramatic Clearing Animation**:
     * First, green **☀️ Solar (`€0`)** bricks pour into the cylinder.
     * Next, teal **🌬️ Wind (`€10`)** bricks stack on top.
     * Next, orange **🔥 Gas (`€90`)** bricks stack above wind.
     * Finally, a glowing horizontal white laser line—**The Town Demand Waterline** (representing all Household EVs, Washers, Batteries, and Baselines)—drops down into the glass cylinder!
     * **The Visual Lesson:** Wherever the white Demand Waterline stops, **that brick's color sets the price for the entire cylinder!** Players physically gasp or cheer when they see that just *one* extra EV pushed the waterline 1 millimeter into the orange `€90` Gas layer!
3. **Centerpiece 2 (Intraday & GOPACS) — The Live Trading Floor & Regional Pipe:**
   * Shows the live order book of offered/requested flex bricks and, in Level 4, the glowing animated copper cable connecting **East Town** and **West Town** with live amperage particles.
4. **Centerpiece 3 (Live Delivery) — The Giant 50.00 Hz Brass Seesaw:**
   * Takes center stage during `LIVE` delivery. Every time a player on their phone taps *"Discharge Battery"* or *"Fire Emergency Reserve"*, their **Player Name Badge** flies across the projector screen and lands directly on the seesaw pan, visibly pushing the needle back toward `50.00 Hz`!
5. **Bottom Ticker — The "Cause & Effect" News Tape:**
   * Translates math into human stories: *"📰 ☀️ Afternoon cleared at €90 because 5 Households plugged in EVs simultaneously!"* or *"📰 Anouk (🏠 East) + Pieter (⚡ West) matched a GOPACS pair—East-West cable cooled by 1 brick!"*

---

## 4. The 4-Level Progressive Campaign ("Learn One Toy Per Round")

Just like modern cooperative board games (*Pandemic Legacy*, *The Crew*), players learn the rules incrementally across 4 fast rounds (10–12 minutes per round):

### 🟢 Level 1: "The Sunny Bargain" (Day-Ahead & The $3\times25\text{ A}$ House)
* **Active Phases:** `BRIEF` $\rightarrow$ `PLAN` $\rightarrow$ `CLEARING` $\rightarrow$ `RESULTS`
* **What's on the Table:**
  * Weather is 100% predictable (no surprises).
  * **Households** explore their cutaway house: they schedule 2 EV charges, 1 Washing Machine cycle, and their 2-brick Home Battery across 🌙, 🌅, ☀️, 🌆 while watching their **$3\times25\text{ A}$ Meterkast fuse** (max 3 bricks/slot) and testing the **HEMS** switch.
  * **Producers** see how much free Solar (`€0`) and cheap Wind (`€10`) they have, and decide how many `€90` Gas levers (`-€20` standby) to pull for the dark 🌙 Night and 🌆 Evening slots.
  * **Guardians** study the town's habits and place their Peak Price Forecast markers.
* **The "Aha!" Moment at Clearing:**
  * Usually, in Round 1, every Household crams their EV, Washing Machine, and Battery charging into the sunny ☀️ Afternoon slot (or turns on HEMS "Lowest Bill").
  * On the projector, the ☀️ Afternoon Demand Waterline shoots right past the green Solar layer and hits the orange `€90` Gas layer—or trips their $3\times25\text{ A}$ fuse!
  * **Market Lesson Unlocked:** *How the Day-Ahead Merit Order sets a uniform clearing price, how behind-the-meter solar interacts with your $3\times25\text{ A}$ connection, and why uncoordinated smart-home herding creates artificial price spikes.*

### 🟡 Level 2: "The Cloud Surprise" (+ Live 50.00 Hz Imbalance Seesaw)
* **Active Phases:** `BRIEF` $\rightarrow$ `PLAN` $\rightarrow$ `CLEARING` $\rightarrow$ **`LIVE`** $\rightarrow$ `RESULTS`
* **New Toy Introduced:** The **50.00 Hz Brass Seesaw** during Live delivery.
* **What Happens:**
  * After the Day-Ahead auction clears, the game enters `LIVE` delivery slot by slot.
  * Suddenly, an unannounced **Storm Cloud** wipes out 2 bricks of ☀️ Afternoon solar (shortage $\rightarrow$ frequency drops toward `49.60 Hz`), or a **Midnight Wind Gust** adds 2 unscheduled bricks (surplus $\rightarrow$ frequency spikes toward `50.40 Hz`).
  * **How Players React Live:**
    * **Households** with a charged battery tap **"⚡ Inject 1 Brick to Grid"** during a shortage (or **"⚡ Soak Up 1 Brick"** during a surplus) and get paid the live regulation price!
    * **Producers** ramp spare gas capacity up or curtail excess wind.
    * **Guardians** watch the countdown and trigger the Emergency Reserve Vault if volunteers don't balance the seesaw in time.
* **Market Lesson Unlocked:** *Why Day-Ahead plans never match real-time physics, how TenneT keeps the grid at 50.00 Hz, and how households and producers earn money by helping balance the system in real time (Passive/Active Imbalance contribution).*

### 🟠 Level 3: "The Fix-It Shop" (+ Intraday Weather Radar & Trading)
* **Active Phases:** `BRIEF` $\rightarrow$ `PLAN` $\rightarrow$ `CLEARING` $\rightarrow$ **`INTRADAY`** $\rightarrow$ `LIVE` $\rightarrow$ `RESULTS`
* **New Toy Introduced:** The **Weather Radar Alert** & **Intraday Fix-It Bazaar**.
* **What Happens:**
  * Right after Day-Ahead clearing (and *before* Live delivery starts), the Satellite Weather Radar beeps: *"📡 Radar Update: A thick cloud front will reduce ☀️ Afternoon Solar by 2 Bricks!"*
  * **Producers** see red **Cracked Bricks** on their substation meter. If they do nothing and enter `LIVE` short by 2 bricks, they will be fined `Clearing Price + €100` per missing brick!
  * During the 60-second **`INTRADAY`** phase:
    * Producers post **Buy Orders** (or click to buy from the marketplace).
    * **Households** who stored cheap morning energy in their Home Battery (or can delay an EV charge) tap **"Sell 1 Flex Brick"** on the Intraday board for `€50–€80`—locking in guaranteed profit before Live even begins!
    * **Guardians** can pre-book spinning reserves for `€100` instead of paying `€150` in Live panic.
* **Market Lesson Unlocked:** *Why the Intraday market exists between Day-Ahead and Real-Time Delivery, how Balance Responsible Parties (BRPs) repair forecast errors before gate closure, and how flexible consumers monetize batteries without taking live frequency risk.*

### 🔴 Level 4: "Master of the Grid" (+ East/West Regional Cable & GOPACS)
* **Active Phases:** `BRIEF` $\rightarrow$ `PLAN` $\rightarrow$ `CLEARING` $\rightarrow$ `INTRADAY` $\rightarrow$ **`GOPACS`** $\rightarrow$ `LIVE` $\rightarrow$ `RESULTS`
* **New Toy Introduced:** **East Region vs. West Region**, the **High-Voltage Cable**, and **GOPACS Paired Bounties**.
* **What Happens:**
  * Every player is stamped with a Regional Badge: **☀️ EAST (Sunny Countryside)** or **🏙️ WEST (Busy Randstad City)**.
  * After Intraday, the national grid is balanced, **but** 5 bricks of cheap East power are trying to flow into the West across a cable that can only carry 3 bricks!
  * During the **`GOPACS`** phase:
    * The **Guardian** sets a bounty per brick on the overloaded slot.
    * An **East Household** turns ON their heat pump/battery charge (or an East Producer dials down export), absorbing 1 brick on the East side.
    * Simultaneously, a **West Household** discharges their battery (or a West Producer fires up 1 local brick), injecting 1 brick on the West side.
    * The projector draws a glowing golden arc linking the two players: **Congestion Relieved (-1 Cable Brick) + Frequency Untouched (50.00 Hz)!**
* **Market Lesson Unlocked:** *Transport Congestion (Netcongestie), why cheap national energy still gets stuck behind regional bottlenecks, and how the Dutch GOPACS platform uses paired upward + downward orders from DSOs and TenneT to solve local traffic jams without disturbing national frequency.*

---

## 5. Technical Implementation Blueprint for `gridlock-live`

To bring this board-game visual layer into your existing repository (`gridlock-live/public/` and `gridlock-live/server/engine.js`) without breaking any existing unit tests (`engine.test.js`), here is how each component maps to the files:

### 5.1 Household Interactive Cutaway & $3\times25\text{ A}$ Fuse (`public/js/player.js` & `public/css/style.css`)
* **SVG Cutaway House Component (`renderHouseholdHouse(slot, state)`):**
  * Renders an inline responsive SVG house at the top of the Household `PLAN`, `INTRADAY`, `GOPACS`, and `LIVE` screens.
  * **Animated SVG `<path>` Wires:** Use CSS `stroke-dasharray: 6 6` and `@keyframes flowParticles` whose animation speed and direction (`reverse` when exporting) bind directly to `netSlotBricks`.
  * **Appliance Nodes inside the SVG:**
    * **Roof PV Node:** Shows current slot solar availability (`weather.solar[slot]`). When `solar > 0`, renders a gold behind-the-meter flow arrow straight into the home load busbar.
    * **Kitchen / Living Room Node:** Shows the fixed `1 Brick` baseline load (Induction cooking + Heat pump circulation + Lights).
    * **Driveway EV Node:** Interactive tap target toggling `ev[slot]` (`0` or `1`, enforcing sum $= 2$). Shows animated charging bolt when active.
    * **Laundry / Wet Appliance Node:** Interactive tap target moving `laundrySlot` (`0..3`). Spins the washing machine drum SVG when active in the selected slot.
    * **Garage Battery Node:** Interactive 3-state control (`-1` Discharge, `0` Idle, `+1` Charge) with live State-of-Charge (`SoC 0..2`) bars calculated cumulatively across slots `0..3`.
* **The $3\times25\text{ A}$ Meterkast Gauge & Breaker Logic:**
  * Calculate per-slot grid current: `gridBricks = Math.abs(1 + ev[s] + (laundrySlot === s ? 1 : 0) + bat[s] - rooftopSelfConsumption[s])`.
  * Display the **Meterkast $3\times25\text{ A}$ Bar**:
    * `0–2 Bricks`: `🟢 Safe (≤16A / 25A)`
    * `3 Bricks`: `🟡 Max Rated Load (25A / 25A)`
    * `4 Bricks` (if baseline + EV + laundry + battery charge all stack in one slot without local solar offset): `🔴 3×25A FUSE TRIPPED! (32A / 25A)` — shakes the Meterkast widget, plays a breaker trip animation, and either prevents locking in the schedule or auto-sheds the battery charge with a visual tooltip explaining the $3\times25\text{ A}$ limit.
* **Smart HEMS Bar:**
  * A sleek toggle bar in the Meterkast offering three 1-tap presets (`Off / Manual`, `🤖 Price Optimizer`, `🤖 Self-Consumption`, `🤖 Flex Trader`) that populate `ev[]`, `laundrySlot`, and `bat[]` client-side with an animated sequential switch-flipping effect before sending `{ type: 'plan', ... }` over WebSocket.

### 5.2 Producer Generation Yard & Cracked-Brick Radar (`public/js/player.js`)
* **SVG Power Park Diorama (`renderProducerYard(slot, state)`):**
  * Displays the **Solar Array**, **Spinning Wind Turbines** (CSS `@keyframes spinBlade` scaled by `wind[slot]`), and **Gas Turbine Boilers** with interactive lever switches (`gas[slot]`).
  * In Level 3 `INTRADAY`, overlays any forecast deficit (`hole > 0`) as pulsing red **Cracked Bricks** on the Substation conveyor belt with a direct 1-tap button to buy replacement flex bricks.

### 5.3 Guardian Control Desk & East–West Cable (`public/js/player.js` & `public/js/host.js`)
* **Shared SVG Seesaw (`common.js`):** Enhance with flying player action badges whenever a `liveAction` message arrives on `/ws`.
* **East–West Cable Visualizer (Level 4):** Render an animated SVG conduit between **☀️ EAST** and **🏙️ WEST** boxes showing `flow / cableMax` bricks, thermal glow color, and the interactive GOPACS Bounty slider.