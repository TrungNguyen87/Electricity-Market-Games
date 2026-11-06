# Visual-First, Step-by-Step Learning Design: "GridLock NL"
*(Learn by Playing: 1 to 3 Players | 1 Market at a Time | Zero-Text Visual Mechanics)*

---

## 1. Core UX Philosophy: "Show, Don't Tell" (Zero Walls of Text)

New learners shut down when presented with spreadsheets, acronyms (EPEX, BRP, aFRR, ISP), and paragraphs of rules. To make players **learn by playing rather than reading**, we replace financial tables with **4 Tactile Visual Metaphors**. Every market mechanism is represented as a physical object that reacts immediately when touched.

### The 4 Visual Metaphors (Replacing Text & Tables)

| Market Concept | Old Text-Heavy Way ❌ | New Interactive Visual Figure ✅ | How the Player Learns by Touching It |
| :--- | :--- | :--- | :--- |
| **1. Day-Ahead Market (EPEX)** | Typing `MW` and `€/MWh` numbers into a multi-row bid spreadsheet. | **The Energy Bucket & Lego Bricks:** A vertical glass container per time slot. Players drag colored generation bricks (🟢 Green Solar/Wind = €0, 🟠 Orange Gas = €100) into the bucket until it reaches the "Demand Waterline". | As you drop bricks in, the **Price Waterline** rises up the side of the glass. Wherever the waterline stops is the market price for everyone! |
| **2. E-Program & Intraday Market** | Reading a table of scheduled vs. forecast `MW` deviations and typing limit orders. | **The Ghost Blueprint & Solid Blocks:** Your Day-Ahead promise locks in as a **dashed "Ghost Outline"** of blocks. If wind drops in Intraday, 2 solid blocks vanish, leaving **flashing red empty holes** in your blueprint! | Players immediately see the "missing puzzle pieces" in their blueprint and drag replacement blocks from the Intraday Conveyor Belt to fill the holes before time runs out. |
| **3. Imbalance Market (TenneT 50 Hz)** | Reading a formula about system short/long positions and regulation states. | **The Giant 50 Hz Balance Seesaw:** A live physics seesaw in the center of the screen. Supply blocks sit on the left; Demand blocks sit on the right. | If a cloud hits and the seesaw tilts right (Shortage!), an alarm sounds and **animated coins fly out of the unbalanced player's wallet** to pay for emergency backup rockets that push the seesaw level again. |
| **4. Grid Congestion (DSO / GOPACS)** | Reading transformer thermal loading percentages in a table. | **Glowing Animated Power Pipes:** Cables between regions are drawn as pipes with flowing energy particles. As more blocks flow through, the pipe swells, turns bright red, starts shaking, and emits smoke! | Players visually see the pipe about to burst and click the **Battery Sponge** icon next to the pipe to soak up the excess particles before it explodes. |

---

## 2. How Instructions Are Integrated into Gameplay (Diegetic Onboarding)

There is **no tutorial text screen** and **no rulebook**. Instructions happen *inside* the interface using three classic game-design techniques:

1.  **Spotlight Dimming & Animated Ghost Hand (First 30 Seconds):**
    *   In Level 1, the screen dims by $70\%$ except for **two glowing elements**: the player's Electric Car icon and the Sunny Afternoon slot (`12:00–18:00`) where the price tag shows a green **`€ 0.00`**.
    *   A translucent **Ghost Hand** animates dragging the Car from Evening (`€ 0.40`) to Afternoon (`€ 0.00`).
    *   As soon as the player drags the car over, **green `+€ 5.00 SAVED!` coins pop up** above the house with a satisfying chime. No reading required—the brain instantly connects *"Move appliance to green bar = Get coins"*.
2.  **Live "What-If" Hover Preview (Instant Consequence Preview):**
    *   Before the player even releases their mouse button while dragging a block or moving a slider, the UI shows a **dotted preview** of what will happen:
        *   *Hovering an EV over the Evening slot?* The house's Main Fuse bar immediately pulses red and shakes, and the projected wallet shows `-€ 8.00`.
        *   *Hovering a Gas Plant brick into the Day-Ahead Bucket?* The Market Clearing Price line visibly jumps up from `€ 20` to `€ 110`.
3.  **Visual Micro-Badges (Goal Icons Instead of Paragraphs):**
    *   At the top of a player's screen sit 3 simple visual icons that fill with green checkmarks when satisfied:
        *   🚗🔋 `80%` (Car charged)
        *   🌡️🏠 `20°C` (House warm)
        *   🧺✨ `1/1` (Laundry done)

---

## 3. Small-Group Setup (1 to 3 Players)

Instead of starting with 6 complex roles, the game starts with **3 Core Archetypes** that any 1, 2, or 3 players can pick up immediately (CPU bots smoothly control any unpicked seat):

1.  🏠 **Player 1: The Smart Household / Consumer (Demand Side)** – Controls appliances, solar panels, EV, and home battery.
2.  ⚡ **Player 2: The Power Producer / Trader (Supply Side - BRP)** – Controls a Wind Park, a Solar Field, and a fast Gas Turbine.
3.  ⚖️ **Player 3: The Grid Guardian (System Operator - TSO/DSO combined for beginners)** – Controls the $50\text{ Hz}$ Seesaw, emergency backup batteries, and regional power pipes.

*(In a 1-player game, you can play a 3-minute round as the Household, then switch seats in Level 2 to play as the Power Producer so you experience both sides of the market!)*

---

## 4. The 4-Level Step-by-Step Progression (One Market at a Time)

Each level takes only **3 to 4 minutes** to play and introduces **strictly ONE market mechanism**. All other markets are hidden from the screen until unlocked!

---

### 🟢 LEVEL 1: Only the Day-Ahead Market ("The Sunny Bargain")
*   **What is Unlocked:** **Day-Ahead Market ONLY.** (Intraday and Imbalance screens do not exist yet).
*   **Simple Assumptions for the Learner:**
    1.  The weather forecast is **$100\%$ guaranteed accurate** (no surprises!).
    2.  Cables have infinite capacity (no grid congestion).
    3.  A Day has only **4 Big Time Slots**: `Night 🌙`, `Morning 🌅`, `Afternoon ☀️`, `Evening 🌆`.
*   **Learning Goal:** Understand how **Supply & Demand set the hourly price (Merit Order)** and how **shifting load to sunny/windy hours saves money**.

#### How Level 1 Plays Out Visually (Step-by-Step):
```
+-------------------------------------------------------------------------+
| LEVEL 1: DAY-AHEAD MARKET                   [☀️ Sunny Day - 100% Sure!] |
+------------------------------------+------------------------------------+
| ⚡ PRODUCER VIEW (Supply Bricks)   | 🏠 HOUSEHOLD VIEW (Appliances)     |
|                                    |                                    |
| Afternoon ☀️ Bucket (Need 4 Bricks)| Drag icons to the cheapest slot!   |
|   |        |                       |                                    |
|   |========| <-- Demand Line (4)   |  €0.25   €0.30   €0.02!  €0.45     |
|   |[🟢Sun] | €0                    |  [ 🌙 ]  [ 🌅 ]  [ ☀️ ]  [ 🌆 ]    |
|   |[🟢Sun] | €0                    |                  +----+            |
|   |[🟢Sun] | €0                    |                  | 🚗 | <-- Dragged|
|   |[🟢Wind]| €0                    |                  | 🧺 |     here!  |
|   +--------+                       |                  +----+            |
| Clearing Price: € 0.02 / kWh! 🟢   |  Wallet Impact: +€ 12.00 Saved! 💰 |
+------------------------------------+------------------------------------+
```
1.  **Step A (Producer stacks Supply Bricks):** The Producer sees 4 glass buckets (one for each time of day). In the `Afternoon ☀️` bucket, they have plenty of green `€0` Solar and Wind bricks to fill the bucket to the line—so the price stays super cheap (`€0.02`). In the `Evening 🌆` bucket, the sun is gone! To reach the Demand line, the Producer has to drag in orange `€0.45` Gas bricks. The evening price bar shoots up and turns red!
2.  **Step B (Household drags Appliances):** The Household sees the 4 colored price bars (`Night`, `Morning`, `Afternoon`, `Evening`). Initially, their EV 🚗 and Washing Machine 🧺 are sitting in the expensive red `Evening 🌆` slot.
3.  **Step C (Interactive Discovery):** As the Household drags the EV 🚗 and Washing Machine 🧺 into the green `Afternoon ☀️` slot, they see Two Things happen simultaneously:
    *   Their own **Wallet meter jumps from `-€14` to `-€2`**!
    *   On the Central Screen, the expensive Evening Demand line drops—meaning the Producer doesn't have to burn as much expensive gas!
4.  **Step D (Instant Replay):** Click `[RUN DAY ▶️]`. A 15-second animated sun/moon sweeps across the sky, appliances hum happily, and players collect their 3 Stars ⭐⭐⭐!

---

### 🟡 LEVEL 2: Day-Ahead + Imbalance Market ("The Cloud Surprise")
*   **What is Unlocked:** **Day-Ahead Market** $\rightarrow$ **Live Imbalance Market ($50\text{ Hz}$ Seesaw).** *(Intraday is still locked!)*
*   **New Assumption:** Weather forecasts can now be **WRONG** during live delivery!
*   **Learning Goal:** Understand what happens when **actual generation doesn't match your Day-Ahead plan (Imbalance)**, how the **TSO keeps the grid at $50\text{ Hz}$**, and how **Passive Balancing** works.

#### How Level 2 Plays Out Visually (Step-by-Step):
```
+-------------------------------------------------------------------------+
| LEVEL 2: LIVE IMBALANCE SEESAW (Afternoon ☀️ - Storm Cloud Hit!)        |
+-------------------------------------------------------------------------+
|                        50.00 Hz TARGET                                  |
|                              ▼                                          |
|                     49.82 Hz 🔴 (SHORTAGE!)                             |
|                                                                         |
|      [🟢🟢] [❌Cloud!]                     [🏠🏠🏠🏠]                   |
|     =================\                    /=================            |
|                       \__________________/                              |
|                                ▲                                        |
|   PRODUCER: 1 Brick Short!     |     TSO ACTION:                        |
|   💸 Losing -€50/sec!          |     [🚀 FIRE BACKUP TURBINE (+1 Brick)]|
|                                                                         |
|   PRODUCER EMERGENCY SLIDER:   |     HOUSEHOLD BONUS BUTTON:            |
|   [🔥 Ramp Up Gas: +1 Brick]   |     [🔋 Pause EV Charge: Earn +€40!]   |
+-------------------------------------------------------------------------+
```
1.  **Phase 1 (Day-Ahead):** Players plan their day just like Level 1. The Producer promises **4 Bricks of Solar** in the `Afternoon ☀️` (shown as a **4-brick Ghost Blueprint**).
2.  **Phase 2 (Live Delivery – The Surprise!):** As the sun reaches `Afternoon ☀️`, an animated **Dark Raincloud ⛈️** rolls over the solar panels!
    *   1 of the Producer's green Solar bricks shatters and disappears!
    *   The Producer's Blueprint shows **3 Solid Bricks inside a 4-Brick Outline** (`1 BRICK SHORT! 🔴`).
3.  **Visual Consequence on the Central Seesaw:**
    *   Because the Producer only delivered 3 bricks while Households are consuming 4 bricks, the **Central $50\text{ Hz}$ Seesaw tilts heavily to the right** (`49.82 Hz - DANGER!`).
    *   The TSO (or Automated Grid Guardian) clicks **`[🚀 ACTIVATE BACKUP RESERVE]`** to drop an expensive emergency brick onto the left side of the seesaw to keep the lights on.
    *   **Visual Feedback:** Red coins visibly fly out of the Producer's wallet (`-€ 300 Imbalance Fine!`) to pay for that emergency backup brick!
4.  **Interactive Action (Passive Balancing):**
    *   While the seesaw is tilted in real time, a flashing green button appears on the **Household's** screen: **`[🔋 DISCHARGE BATTERY TO HELP GRID -> EARN +€ 300!]`** and on the **Producer's** screen: **`[🔥 RAMP UP STANDBY GAS]`**.
    *   When clicked, an energy beam shoots onto the seesaw, leveling it back to $50.00\text{ Hz}$ and showering the helpful player with green coins!
5.  **The "Aha!" Moment at Round End:** The Producer asks: *"Wait, that cloud cost me €300 in imbalance fines! Isn't there a way to fix my broken blueprint BEFORE live delivery starts?"* $\rightarrow$ **Unlock Level 3!**

---

### 🟠 LEVEL 3: Day-Ahead + Intraday + Imbalance ("The Fix-It Shop")
*   **What is Unlocked:** **Phase 1: Day-Ahead** $\rightarrow$ **Phase 2: Intraday Swap Board (NEW!)** $\rightarrow$ **Phase 3: Live Imbalance.**
*   **New Assumption:** 2 hours before delivery, the **Weather Radar updates**, revealing where holes in your blueprint will appear—giving you a 60-second window to trade with other players to fix them!
*   **Learning Goal:** Understand why the **Intraday Market** exists (fixing forecast errors after Day-Ahead closes so you avoid massive TSO Imbalance fines).

#### How Level 3 Plays Out Visually (Step-by-Step):
```
+-------------------------------------------------------------------------+
| LEVEL 3: INTRADAY SWAP BOARD (Fix Your Blueprint Before Delivery!)      |
+------------------------------------+------------------------------------+
| ⚡ WIND PRODUCER'S BLUEPRINT       | 🔋 BATTERY / GAS PLAYER'S BOARD    |
|                                    |                                    |
| Afternoon Promised: 4 Bricks       | Spare Capacity Available:          |
| [🟢Wind] [🟢Wind] [🟢Wind] [🚨HOLE]|   [🟠 Spare Gas Brick: €80]        |
|                             ▲      |   [🔋 Battery Brick:   €60]        |
|   "Wind dropped! Fill this  |      |            |                       |
|    hole or pay €300 fine!"  +------+------------+                       |
|                                 (Drag Brick Across to Buy for €60!)     |
+------------------------------------+------------------------------------+
```
1.  **Phase 1 (Day-Ahead):** Players lock in their Day-Ahead blueprints.
2.  **Phase 2 (Intraday Radar Alert!):** A radar sweep animates across the screen: *"💨 Wind drops in Afternoon!"*
    *   The Wind Producer looks at their Afternoon blueprint and sees a **flashing red empty slot (`[🚨 1 BRICK MISSING]`)** with a warning badge: *Est. Imbalance Penalty if unfixed: **-€ 300***.
3.  **Visual Intraday Trading (No Complex Order Book Typing):**
    *   In the center of the screen opens the **Intraday Conveyor Belt / Swap Board**.
    *   Other players (a Gas Producer, a CSP with a Battery, or a Smart Household willing to turn off their EV) can drag a **Spare Brick** onto the Swap Board with a price tag slider (e.g., `€ 60`).
    *   The Wind Producer simply **drags that `€ 60` brick off the Swap Board and drops it directly into their flashing red hole!**
    *   *Visual Result:* The hole turns solid green (`BLUEPRINT 100% BALANCED! ✅`). The Wind Producer paid `€ 60` in Intraday instead of losing `€ 300` in Imbalance, and the player who sold the flexibility earned `+€ 60`!

---

### 🔴 LEVEL 4: Full Dutch Market & Grid Congestion ("Master of the Grid")
*   **What is Unlocked:** All 3 Markets + **Physical Regional Power Pipes (DSO Congestion & GOPACS)** + **Dutch Retail Contracts & *Regeltoestand 2***.
*   **New Assumption:** Power doesn't teleport! Moving bricks from the Sunny East to the Industrial West goes through **Physical Cables** with a maximum thickness (e.g., **Max 3 Bricks per Pipe**).
*   **Learning Goal:** Master the interaction between wholesale markets and local physical grid bottlenecks (*Netcongestie*).

#### How Level 4 Plays Out Visually (Step-by-Step):
1.  **The Congestion Trap:** In Day-Ahead, electricity is super cheap at Noon (`€0.00`). Everyone in the East Region exports solar or charges EVs at once.
2.  **Visual Pipe Overload:** On the Map, the **East Power Pipe** tries to carry **5 Bricks**, but its width only fits **3 Bricks**! The pipe swells up, glows bright red, shakes violently, and shows **`5 / 3 BRICKS - PIPE OVERLOAD! 🚨`**.
3.  **Visual GOPACS Puzzle (For DSO, CSP & Household):**
    *   During the Intraday Phase, the **DSO Player** attaches a **Golden Bounty Coin (`+€ 50 Bonus`)** onto the shaking East Pipe.
    *   To claim the bounty coin without tilting the national $50\text{ Hz}$ Seesaw, the **CSP / Household** uses a **Two-Ended Magnet Tool**:
        *   Snap the **Blue Sponge End** onto the shaking **East Pipe** (soaking up 2 excess bricks into local home/CSP batteries).
        *   Snap the **Orange Injector End** onto the calm **West Pipe** (releasing 2 bricks from batteries in the West).
    *   *Visual Result:* The East Pipe shrinks back to calm green (`3 / 3 Bricks`), the National Seesaw stays perfectly flat at `50.00 Hz`, and the `€ 50` Golden Bounty flies into the CSP/Household's wallet!

---

## 5. Summary of the Interactive UI Screen Architecture (What We Will Build)

To make this playable right in the browser with minimal text, the screen is built around **3 Interactive Visual Zones**:

1.  **Top Visual Header (The Sky & The Seesaw):**
    *   An animated **Day/Night Weather Sky Ribbon** (`🌙 Night`, `🌅 Morning`, `☀️ Afternoon`, `🌆 Evening`).
    *   The live **$50.00\text{ Hz}$ Balance Seesaw** that tilts visually whenever Supply $\neq$ Demand.
    *   A **Level Selector Pill** (`Level 1: Day-Ahead` $\rightarrow$ `Level 2: +Imbalance` $\rightarrow$ `Level 3: +Intraday` $\rightarrow$ `Level 4: +Grid Congestion`) so players can advance step-by-step.
2.  **Center Interactive Game Board (Split or Switchable by Player Role):**
    *   **Left Side (Supply / Producer & Intraday Blueprint):** Interactive Generation Bricks, the Day-Ahead Demand Buckets, and the Ghost Blueprint with drag-and-drop Intraday repair slots.
    *   **Middle (The Physical Grid Map & Swap Board):** Animated power pipes connecting regions + the 1-click Intraday/GOPACS Swap Board.
    *   **Right Side (Demand / Smart Household Cutaway):** Visual house with clickable/draggable EV, Battery, Solar Roof, Heat Pump, and Washing Machine, plus the color-coded Main Fuse gauge and spinning Coin Piggy Bank.
3.  **Integrated Spotlight Coach Overlay:**
    *   A dynamic, 1-sentence floating speech bubble with a bouncing arrow that points directly at the exact button or brick the learner should interact with next, disappearing automatically once they perform the action.