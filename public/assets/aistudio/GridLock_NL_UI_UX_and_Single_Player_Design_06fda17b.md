# UI/UX & Single-Player System Design: "GridLock NL"

## 1. Single-Player Architecture (1 Player vs. CPU Ecosystem)

In Single-Player mode, the human player selects **one** of the 6 market roles at the start of a campaign or scenario. The remaining 5 roles are populated by **Autonomous CPU Agents** running inside the game engine. 

Crucially, the CPU agents do not just generate random numbers—they simulate real market participants with their own assets, balance sheets, and behavioral algorithms. Every decision the player makes ripples through the CPU ecosystem.

### 1.1 The Role Selection Screen (Onboarding UX)
When starting a single-player game, the user is presented with an interactive **Dutch Value Chain Map** arranged from physical generation to consumption:

| Role | Difficulty | Gameplay Style | Primary UI Paradigm |
| :--- | :--- | :--- | :--- |
| **1. End User (Prosumer)** | $\star \star \☆ \☆ \☆$ | Resource Management & Home Automation | Smart Home Dashboard & Timeline Scheduler |
| **2. Supplier (Retailer)** | $\star \star \star \☆ \☆$ | Pricing Strategy & Risk Hedging | Tariff Sliders, Customer Funnel & Wholesale Hedge Matrix |
| **3. CSP (Aggregator)** | $\star \star \star \star \☆$ | Spatial Arbitrage & Fleet Control | Battery Wall & Dual-Zone GOPACS Order Ticket |
| **4. BRP (Wholesale Trader)** | $\star \star \star \star \star$ | High-Frequency Trading & Forecasting | EPEX Order Book, Merit Curve & Live Imbalance Cockpit |
| **5. DSO (Regional Grid)** | $\star \star \star \☆ \☆$ | Infrastructure Defense & Congestion Bidding | Regional GIS Heat Map & Transformer Load Gauges |
| **6. TSO (National Grid)** | $\star \star \star \star \☆$ | Real-Time Crisis Management | $50\text{ Hz}$ Oscilloscope & Reserve Activation Ladder |

---

## 2. Global UI Shell (Shared Across All Roles)

Regardless of which role the player picks, the screen is divided into **4 persistent zones** so the player always understands the macro state of the Dutch grid while working in their role-specific workspace.

```
+-----------------------------------------------------------------------------------+
| [PHASE 2: DAY-AHEAD]  Timer: 02:14  | Weather: ☀️ 85% 💨 40% | Grid: 50.01 Hz 🟢 |
| EPEX Avg: 64 €/MWh | Live Imbalance: +145 €/MWh (State +1) | DSO Noord: 112% 🔴 |
+-----------------------------------------------------------------------------------+
| LEFT SIDEBAR (18%)  | CENTER WORKSPACE (62%)                | RIGHT PANEL (20%)   |
|                     |                                       |                     |
| - Role KPIs & Cash  | [Tab 1: Primary Action Screen]        | - CPU Market Feed   |
| - My Assets List    | [Tab 2: Market / Contracting]         | - Live Alerts       |
| - Contracts Active  | [Tab 3: Analytics & History]          | - Advisor / Tips    |
|                     |                                       |                     |
|                     |   (Role-Specific Interactive Canvas)  | "CPU Liander posted |
|                     |                                       |  a GOPACS request   |
|                     |                                       |  in Gelderland!"    |
|                     |                                       |                     |
+---------------------+---------------------------------------+---------------------+
| BOTTOM TIMELINE BAR (24-Hour Day divided into 8 Blocks of 3 Hours)                |
| [00-03] [03-06] [06-09] [09-12] [12-15 ☀️] [15-18] [18-21 🔥] [21-24]  [COMMIT >>] |
+-----------------------------------------------------------------------------------+
```

*   **Top Telemetry Bar:** Always displays the current Phase, countdown timer, national weather forecast, live EPEX clearing prices, TenneT Imbalance Price ticker, and regional grid congestion status lights.
*   **Bottom Timeline Scrubber:** In Single-Player mode, a day is divided into **8 Time Blocks (3 hours each)** to give granular control over morning commutes, solar peaks, and evening cooking peaks without overwhelming the player. Plus, in single-player mode, the player has a **`[Fast-Forward / Commit Phase]`** button so they never have to wait for a timer once their decisions are locked in.

---

## 3. Deep-Dive UI/UX: The End User Role ("De Slimme Prosumer")

When the player chooses the **End User** role, they play as a Dutch household (or small business) in a congested neighborhood (e.g., *Gelderland*). 

**Core Goal:** Keep household comfort at $100\%$ (warm house, charged EV for work, clean laundry) while minimizing net energy bills—or even turning a profit by trading flexibility!

### 3.1 Phase 1 UI: The Contract Marketplace Modal
At the start of a season (every 3 rounds), a comparison modal pops up showing offers from 3 CPU Suppliers. The UI highlights authentic Dutch retail tariff rules (post-*salderingsregeling*):

```
+-------------------------------------------------------------------------+
| CHOOSE YOUR ENERGY CONTRACT (Valid for 3 Days)                          |
+----------------------+-------------------------+------------------------+
| 1. "VastZeker BV"    | 2. "FlexStroom NL"      | 3. "GridHero + CSP"    |
| [FIXED CONTRACT]     | [DYNAMIC EPEX CONTRACT] | [DYNAMIC + AUTO-CSP]   |
+----------------------+-------------------------+------------------------+
| Import: 0.32 €/kWh   | Import: EPEX + 0.02 €   | Import: EPEX + 0.02 €  |
| Export: 0.05 €/kWh   | Export: EPEX price      | Export: EPEX price     |
| Solar Penalty:       | Solar Penalty:          | CSP Bonus: +15.00 €/day|
| -0.11 €/kWh exported!| NONE (0.00 €/kWh)       | (CSP takes control of  |
|                      | *Warning: Negative      |  50% of your Battery   |
|                      |  prices mean YOU pay    |  during grid alerts!)  |
|                      |  to export solar!*      |                        |
|                      |                         |                        |
| [SELECT FIXED]       | [SELECT DYNAMIC]        | [SELECT HYBRID]        |
+----------------------+-------------------------+------------------------+
*Note: All contracts include 0.13 €/kWh Energy Tax (Energiebelasting) on net imports.
```

**UX Strategic Choice:**
*   If the player picks **Fixed**, they are safe from evening price spikes ($+400\text{ €/\text{MWh}}$), but they get punished by **Solar Feed-in Penalties (*Terugleverkosten*)** if they don't consume or store their own midday solar energy.
*   If the player picks **Dynamic**, they can get paid to charge their car during negative solar prices ($-50\text{ €/\text{MWh}}$), and export battery power during expensive evening peaks—but they are fully exposed if a windless winter evening hits.
*   If the player picks **Dynamic + CSP**, they get a guaranteed daily bonus from a CPU Aggregator, but they lose manual control of half their battery capacity during Phase 3/4.

---

### 3.2 Phase 2 & 3 UI: The Home Energy Management System (HEMS) Canvas

Once Day-Ahead prices are published by the CPU Market, the End User enters their main workspace: **The Interactive Smart Home Cutaway & Gantt Scheduler**.

#### A. The 5 Controllable Home Assets (Left & Center Canvas)
Each asset is represented as an interactive card with a drag-and-drop schedule bar across the 8 time blocks of the day:

1.  **Rooftop Solar PV ($8\text{ kWp}$ – *Zonnepanelen*):**
    *   **Behavior:** Generates passive power based on the sun forecast (peaks in blocks `09-12` and `12-15`).
    *   **Player Control:** A toggle switch per time block: **`[Auto-Export]`** vs. **`[Curtail / Turn Off Inverter]`**.
    *   *Why curtail?* On a Dynamic contract when EPEX price is $-150\text{ €/\text{MWh}}$, or on a Fixed contract when *terugleverkosten* exceed feed-in pay, the player must curtail solar if their battery and EV are already full!
2.  **Home Battery ($15\text{ kWh}$ capacity, $5\text{ kW}$ max charge/discharge – *Thuisbatterij*):**
    *   **Player Control:** For each of the 8 time blocks, the player clicks a 4-state cycle button:
        *   `[IDLE]` ($0\text{ kW}$)
        *   `[CHARGE +5 kW]` (Buy from grid / absorb solar)
        *   `[DISCHARGE -5 kW]` (Power home / sell to grid)
        *   `[SELF-CONSUMPTION AUTO]` (Automatically absorbs excess solar or covers home load so net meter stays at $0\text{ kW}$).
    *   **Visual Indicator:** A live State-of-Charge ($\%\text{ SoC}$) line graph overlays the timeline so the player immediately sees when the battery hits $100\%$ or $0\%$.
3.  **Electric Vehicle ($60\text{ kWh}$ battery, $11\text{ kW}$ bidirectional V2G charger – *Slimme Laadpaal*):**
    *   **Constraint:** The EV is away at work during blocks `09-12` and `12-15` (greyed out on the timeline!). It plugs in at `18:00` at $30\%\text{ SoC}$ and **MUST reach $80\%\text{ SoC}$ by `06:00`** the next morning, or the player suffers a heavy "Late for Work" comfort penalty.
    *   **Player Control:** Schedule when to `[CHARGE +11 kW]` (e.g., wait until `00-06` night wind peak) and optionally `[V2G DISCHARGE -11 kW]` during the expensive `18-21` evening peak to power the house or sell back to the grid!
4.  **Heat Pump & Thermal Buffer ($4\text{ kW}$ electrical draw – *Warmtepomp*):**
    *   **Constraint:** Indoor temperature is shown on a thermometer gauge. Every block the heat pump is `OFF` in winter, indoor temp drops by $1.5^\circ\text{C}$. If temp drops below $19^\circ\text{C}$, the player loses Comfort KPI points.
    *   **Player Control:** Pre-heat the house to $22^\circ\text{C}$ during cheap midday solar hours (`12-15`) so the heat pump can stay completely `OFF` during the expensive `18-21` evening peak!
5.  **Shiftable Wet Appliances ($3\text{ kW}$ draw – *Wasmachine & Vaatwasser*):**
    *   **Constraint:** Must be run for **1 time block** before `24:00`.
    *   **Player Control:** Drag and drop the "Laundry Cycle" block onto the cheapest time slot of the day.

---

#### B. The Physical Constraint Mechanic: The $3 \times 25\text{ A}$ Main Fuse Bar (*Hoofdzekering*)
A critical real-world problem in Dutch homes is overloading the home grid connection. Standard Dutch homes have a $3 \times 25\text{ A}$ connection ($\approx 17.25\text{ kW}$ max capacity).

At the bottom of the HEMS scheduler, directly above the timeline, sits the **Main Connection Load Bar** for each time block:
$$P_{\text{net, block}} = \left| P_{\text{Base}} + P_{\text{EV}} + P_{\text{Battery}} + P_{\text{HeatPump}} + P_{\text{Laundry}} - P_{\text{Solar}} \right|$$

*   **If $P_{\text{net}} \le 12\text{ kW}$:** Bar is **Green**.
*   **If $12\text{ kW} < P_{\text{net}} \le 17.25\text{ kW}$:** Bar turns **Orange** (Near fuse limit).
*   **If $P_{\text{net}} > 17.25\text{ kW}$:** Bar flashes **Red (`FUSE OVERLOAD WARNING!`)**.
    *   *Example Trap:* EPEX price drops to $-0.05\text{ €/\text{kWh}}$ at `03:00 AM` during a windstorm. The greedy player schedules the EV ($+11\text{ kW}$), Battery ($+5\text{ kW}$), Heat Pump ($+4\text{ kW}$), and Laundry ($+3\text{ kW}$) all in the `03-06` block. Total draw = $23\text{ kW} > 17.25\text{ kW}$! If they don't stagger their assets or enable a "Load Balancer", their main fuse trips in Phase 4!

#### C. Phase 3 Dynamic Event: CPU DSO Congestion Alert!
During Phase 3 (Intraday), if all the CPU neighbors in the player's street also scheduled their EVs to charge at the same cheap hour, the CPU DSO (*Liander*) triggers a **Local Neighborhood Transformer Alert ($135\%$ Load)**.
*   A pop-up appears on the End User's screen:
    > ⚡ **URGENT FLEX REQUEST FROM CSP / DSO (18:00 - 21:00):**
    > *"Wijktransformator Duiven-Zuid is overloading! Reduce your home import below $2\text{ kW}$ (or discharge your battery/EV) between 18:00 and 21:00 to earn a **€ 12.50 Congestion Bonus**."*
    > `[ACCEPT & AUTO-ADJUST SCHEDULE]`  `[IGNORE]`
*   *Consequence:* If the player ignores it and the neighborhood transformer exceeds $150\%$ in Phase 4, a **Local Blackout** occurs for 1 time block—solar export is lost, EV stops charging, and house temperature plummets!

---

## 4. UI/UX Design for the Other 5 Roles (In 1-Player Mode)

When the player selects one of the industrial/market roles instead of the End User, the Center Workspace transforms into a professional trading or control room interface, while CPU agents handle the rest.

### 4.1 Role 2: Supplier UI ("De Energieleverancier")
*   **Center Workspace Tabs:**
    1.  **Retail Tariff Designer:** Sliders to set Fixed Rates ($€/\text{kWh}$), Dynamic Markups, and Solar Penalties (*Terugleverkosten*). A live "Elasticity Preview" shows how many of the $100,000$ simulated CPU Households will switch to or from the player's company based on CPU competitor prices.
    2.  **Demand Forecasting Chart:** Shows aggregated load of the player's customer base across the 8 blocks. Dynamic customers create sharp peaks during cheap hours; Fixed customers create unpredictable solar export dumps at noon.
    3.  **Wholesale Purchasing Desk:** The Supplier must buy enough volume on the EPEX Day-Ahead auction (or via OTC contracts from CPU BRPs) to cover their customers' expected demand. Any mismatch is billed to the Supplier via their BRP imbalance fee!

### 4.2 Role 3: CSP UI ("Congestion Service Provider")
*   **Center Workspace Tabs:**
    1.  **Virtual Power Plant (VPP) Fleet Wall:** Visualizes aggregated pools of CPU End User batteries, EV fleets, and industrial boilers across the 4 Dutch regions (North, East/South, West, Port). Shows available upward/downward $\text{MW}$ per region.
    2.  **GOPACS Dual-Order Ticket (The Core Mechanic):**
        *   Left side shows active DSO Congestion Requests (e.g., *"Enexis requests $-30\text{ MW}$ in Region East during Block 12-15, Max Spread Subsidy: $65\text{ €/\text{MWh}}$"*).
        *   To capture this subsidy, the player must build a **Balanced Pair**:
            *   **Leg 1 (Congested Zone East):** Command VPP batteries in East to charge $+30\text{ MW}$ (absorbing excess solar).
            *   **Leg 2 (Uncongested Zone West):** Command VPP batteries in West to discharge $-30\text{ MW}$ (keeping national balance at $0\text{ MW}$).
            *   **Profit Calculator:** Displays net spread payout minus battery cycle compensation paid to CPU End Users.

### 4.3 Role 4: BRP UI ("Programmaverantwoordelijke / Trader")
*   **Center Workspace Tabs:**
    1.  **Portfolio & E-Program Matrix:** Lists the player's generation assets (e.g., $200\text{ MW}$ Offshore Wind, $150\text{ MW}$ Gas CCGT, $100\text{ MW}$ Solar Park) and wholesale commitments. Displays the net $\text{MW}$ position per time block.
    2.  **EPEX Day-Ahead Bid Ladder:** Interactive chart where the player places price/volume steps to sell excess generation or buy needed power.
    3.  **Phase 4 Live Passive-Balancing Cockpit:** During the 60-second real-time delivery phase, a live chart scrolls second-by-second showing TenneT's **System Imbalance ($\text{MW}$)** and the **Live Imbalance Price ($€/\text{MWh}$)**.
        *   The player has a physical-style **Gas Turbine / Battery Override Slider** ($-50\text{ MW}$ to $+50\text{ MW}$).
        *   If the CPU grid is short and the Imbalance Price spikes to $+650\text{ €/\text{MWh}}$, the player can ramp up their gas plant in real time to make massive profits—*unless* a CPU competitor ramps up too much and flips the grid into **Regeltoestand 2** (penalizing everyone!).

### 4.4 Role 5: DSO UI ("Regionale Netbeheerder")
*   **Center Workspace Tabs:**
    1.  **Interactive Substation Map:** A node-link map of regional cables and *wijktransformatoren*. Each cable displays a live thermal loading bar ($0\%$ to $150\%$).
    2.  **Congestion Mitigation Toolkit:**
        *   **Pre-Round:** Issue *Capaciteitsbeperkingscontracten* (CBC) to large CPU industrial users (paying them a fixed fee to cap their peak draw).
        *   **Phase 3 (GOPACS):** Click a glowing Red cable, set the required $\text{MW}$ reduction, and set a maximum $€/\text{MWh}$ spread price to attract CPU CSPs to solve the overload.
    3.  **Grid Expansion Queue:** Spend regulated capital between rounds to upgrade transformers—while managing a "Waiting List" (*Wachtlijst*) of angry CPU companies wanting grid connections.

### 4.5 Role 6: TSO UI ("Landelijke Netbeheerder – TenneT")
*   **Center Workspace Tabs:**
    1.  **National Frequency & Reserve Dashboard:** Features a prominent live $50.00\text{ Hz}$ frequency dial. If $\sum \text{Generation} \neq \sum \text{Load}$, the needle drifts toward $49.80\text{ Hz}$ or $50.20\text{ Hz}$.
    2.  **aFRR / mFRR Merit Order Activation Ladder:** When a CPU offshore wind park trips offline in Phase 4, the TSO player must select whether to rely on automatic aFRR activation or manually trigger emergency mFRRda blocks before the frequency hits $49.50\text{ Hz}$ (National Blackout).
    3.  **Imbalance Tariff & Reserve Auction Setup:** Set the volume of reserve capacity to procure in Phase 1 without blowing the ACM-regulated budget.

---

## 5. How the CPU (AI) Engine Drives Single-Player Gameplay

To make the 1-player mode feel like a living, breathing Dutch energy market without requiring other humans, the backend uses **5 lightweight Agent Archetypes**:

1.  **CPU End User Swarm (1,000 Simulated Households per Region):**
    *   Divided into 3 personas: *60% Passive Fixed-Contract Users* (always charge EVs at 18:00 when they get home), *30% Price-Chasing Dynamic Users* (all turn on EVs and batteries at the exact same lowest-price EPEX hour, creating artificial "Synchronization Congestion Peaks"), and *10% CSP-Controlled Smart Homes*.
2.  **CPU Suppliers (3 Competitors):**
    *   Use a simple reinforcement rule: if their market share drops below $25\%$, they lower their retail tariff margins next round; if they suffer wholesale losses during a price spike, they raise fixed tariffs or increase *terugleverkosten*.
3.  **CPU BRPs (4 Trading Bots):**
    *   Each holds a distinct portfolio (e.g., *Bot 1: Heavy Offshore Wind*, *Bot 2: Traditional Gas/Coal*, *Bot 3: Solar Aggregator*).
    *   In Phase 2, they bid their assets at Short-Run Marginal Cost ($\text{SRMC}$) plus a small randomized markup.
    *   In Phase 3, a Monte Carlo weather error hits their wind/solar assets, forcing them to post bids/asks in the Intraday Order Book that the human player can trade against.
4.  **CPU CSPs (2 Aggregator Bots):**
    *   Scan the GOPACS order book in Phase 3. If a DSO posts a congestion subsidy greater than the battery degradation cost ($> 25\text{ €/\text{MWh}}$), the CPU CSP automatically dispatches its fleet to capture the spread.
5.  **CPU DSO & TSO (Automated Grid Guardians):**
    *   Automatically run load-flow math after EPEX clearing, flag congested nodes, post GOPACS requests with escalating bounty prices as the clock ticks down, and mathematically clear the TenneT Imbalance Price every second in Phase 4.

---

## 6. End-of-Round Feedback UX (The "Settlement Receipt")

At the end of every 5-minute simulated day, a clean **Financial & Physical Settlement Receipt** slides onto the screen. For the **End User**, it looks like a smart energy app summary:

*   **Financial Breakdown:**
    *   Grid Import Cost ($42\text{ kWh}$ @ Dynamic Rates): $-€ 4.10$
    *   Energy Tax (*Energiebelasting*): $-€ 5.46$
    *   Grid Export Revenue ($28\text{ kWh}$ during Evening Peak): $+€ 8.90$
    *   GOPACS / CSP Congestion Bonus Earned: $+€ 6.50$
    *   **Net Daily Cashflow:** **$+€ 5.84$ Profit!**
*   **Comfort & Grid KPIs:**
    *   EV Morning Readiness: $85\% / 80\%$ Target (🟢 Passed)
    *   Min Indoor Temperature: $20.5^\circ\text{C}$ (🟢 Passed)
    *   Main Fuse ($3 \times 25\text{ A}$) Peak Load: $15.0\text{ kW} / 17.25\text{ kW}$ (🟢 Safe)
*   **Upgrades Shop Button:** Spend accumulated savings to buy a larger Home Battery, upgrade the grid connection to $3 \times 35\text{ A}$ (high monthly DSO fee!), or install an AI HEMS controller.