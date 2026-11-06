# Multiplayer Architecture, Difficulty Progression & Gameplay Engine Specification: "GridLock NL"

## 1. Multiplayer Scaling Architecture (2 to 10 Players)

To allow any group size from $2$ to $10$ players to play together seamlessly, the game engine uses a **Hybrid Human-Bot Slot Architecture**. The Dutch electricity market always consists of the same complete ecosystem (1 TSO, 2 DSOs, 3 BRPs, 2 CSPs, 2 Suppliers, and 4 Regional End-User Clusters), totaling $14$ active market seats. 

Whenever a human player joins a lobby and claims a seat, the corresponding CPU bot steps aside. Any unclaimed seats remain controlled by **Adaptive CPU Bots** whose skill level matches the chosen room difficulty.

### 1.1 Recommended Role Distribution by Player Count

| Players | Game Mode Name | Human Roles Assigned | CPU Roles (Automated) | Core Multiplayer Dynamic |
| :--- | :--- | :--- | :--- | :--- |
| **2 Players** | *Retail & Home Duo* (Beginner) OR *Trader vs. Grid* | **Option A:** 1 End User + 1 Supplier<br>**Option B:** 1 BRP + 1 DSO | All other roles | **A:** Supplier designs tariffs; End User reacts by shifting home load.<br>**B:** BRP trades for profit; DSO defends local cables. |
| **3 Players** | *The Congestion Triangle* | 1 End User + 1 CSP + 1 DSO | TSO, BRPs, Suppliers | End User owns flexible assets $\rightarrow$ CSP aggregates them $\rightarrow$ DSO buys flex on GOPACS to stop blackouts. |
| **4 Players** | *Commercial Value Chain* | 1 End User, 1 Supplier, 1 BRP, 1 DSO | TSO, CSP | Full chain from wholesale power plant (BRP) to retail contract (Supplier) to smart home (End User) under grid limits (DSO). |
| **5 Players** | *The Balancing Act* | 1 End User, 1 Supplier, 1 CSP, 1 BRP, 1 DSO | TSO | Adds active GOPACS congestion trading between the CSP and DSO while BRP and Supplier trade wholesale. |
| **6 Players** | *Full Value Chain (1 of Each)* | 1 TSO, 1 DSO, 1 BRP, 1 CSP, 1 Supplier, 1 End User | Secondary competitors | Every single archetype in the Dutch electricity market is controlled by a human! High collaboration and tension. |
| **7–8 Players** | *Competitive Wholesale & Retail* | 1 TSO, 1 DSO, **2 BRPs**, 1 CSP, **2 Suppliers**, 1 End User | Remaining End User zones | Introduces direct head-to-head competition: 2 Suppliers fight for customers, and 2 BRPs compete in the EPEX auction. |
| **9–10 Players** | *Full Dutch Market Floor* | 1 TSO, **2 DSOs**, **2 BRPs**, **2 CSPs**, **1 Supplier**, **2 End Users** | Supplemental liquidity bots | Complete market simulation. Two regional DSOs compete for limited CSP battery flexibility across different Dutch provinces. |

### 1.2 The "Micro-to-Macro" Scaling Multiplier ($M_{\text{scale}}$)
A key question in multiplayer games is: *How can 1 human End User managing a single house with a $5\text{ kW}$ battery impact a national grid measured in Megawatts ($\text{MW}$)?*

*   **The Solution:** Each human **End User** player is the "Archetype Leader" for an entire **Neighborhood Cluster of $2,500\text{ identical smart homes}$** in their region!
*   **Personal Screen Display:** The End User sees familiar household numbers ($1\text{ EV} = 11\text{ kW}$, Home Battery $= 5\text{ kW}$, Bill $= €4.50/\text{day}$) so it is intuitive to learn.
*   **Central Grid Engine Calculation:** Behind the scenes, the engine multiplies the human End User's actions by $M_{\text{scale}} = 2,500$:
    $$P_{\text{Grid Node Impact (MW)}} = \frac{P_{\text{Household (kW)}} \times 2,500}{1,000}$$
    When the human End User plugs in their $11\text{ kW}$ EV at `18:00`, their entire neighborhood cluster plugs in simultaneously—creating a massive **$27.5\text{ MW}$ spike** on the DSO's regional transformer on the Central Screen!

---

## 2. Dual-Screen Setup: Personal Dashboards vs. Central Market Screen

The multiplayer game is designed for a **"Trading Floor / Classroom" setup** (similar to *Jackbox* or *Kahoot* combined with a Bloomberg terminal):
1.  **The Central Market Dashboard:** Projected on a big TV/monitor at the front of the room (or available as a toggleable "World View" tab for remote online players).
2.  **Individual Player Dashboards:** Each player connects via their own laptop or tablet using a 4-letter Room Code.

### 2.1 The Central Market Dashboard (Shared Big Screen)
The Central Screen is where players look up to see how their individual decisions physically and financially impact the Netherlands in real time.

```
+--------------------------------------------------------------------------------------------------+
| 🌍 GRIDLOCK NL - CENTRAL MARKET MONITOR | DAY 2: SUNNY SPRING | PHASE 4: LIVE DELIVERY (13:30)   |
|--------------------------------------------------------------------------------------------------|
|  NATIONAL GRID FREQUENCY (TSO: Player_Tom)        |  LIVE MARKET PRICES                          |
|         49.8 Hz      50.0 Hz      50.2 Hz         |  EPEX Day-Ahead (12-15):   -15.00 €/MWh 🟢   |
|           [-----------|--●--------]               |  TenneT Imbalance Price:  -120.00 €/MWh 🔴   |
|           Status: 50.06 Hz (OVERSUPPLY - STATE -1)|  Regulation State:        STATE -1 (Surplus) |
+---------------------------------------------------+----------------------------------------------+
|  PHYSICAL DUTCH GRID MAP (4 NODES)                |  LIVE CAUSE & EFFECT TICKER (WHO DID WHAT?)  |
|                                                   |                                              |
|       [NODE 1: NORTH (Wind)]                      | 🕒 13:15 - ☀️ Solar peak hits 95% output!    |
|        Load: 62% 🟢 (310 / 500 MW)                | 🕒 13:20 - 🏠 [EndUser_Lisa] turned OFF      |
|                 |                                 |    solar inverters! (-20 MW in Gelderland)   |
|   [NODE 3: WEST]---(TSO HUB)---[NODE 2: EAST]     | 🕒 13:22 - 🔋 [CSP_Mark] matched [DSO_Sanne] |
|    Load: 78% 🟢        |        Load: 118% 🔴     |    GOPACS order! (+35 MW battery charge in   |
|                        |        (CONGESTION!)     |    Node East, -35 MW in Node West).          |
|            [NODE 4: PORT (Ind)]                   | 🕒 13:28 - ⚡ [DSO_Sanne] Transformer Load   |
|             Load: 85% 🟡                          |    dropped from 118% 🔴 to 92% 🟡! Saved!    |
+---------------------------------------------------+----------------------------------------------+
|  MERIT ORDER & GENERATION MIX                     |  LIVE ROLE LEADERBOARD (KPI SCORE)           |
|  [☀️ Solar: 45%] [💨 Wind: 35%] [🔥 Gas: 20%]      |  1. 🏠 EndUser_Lisa: 98 pts (+€6.20 saved)   |
|  Active Curtailment: 40 MW                        |  2. 🛡️ DSO_Sanne:    94 pts (0 Blackouts)    |
|  GOPACS Redispatch Volume: 70 MW                  |  3. 📈 BRP_Kevin:    82 pts (+€42,500)       |
+--------------------------------------------------------------------------------------------------+
```

**Why the Central Screen is Essential for Learning:**
*   **Instant Visual Cause-and-Effect:** When an End User or CSP player clicks a button on their laptop during Phase 3 or Phase 4, an animated pulse travels across the **Physical Dutch Grid Map** on the big screen, and the **Live Cause & Effect Ticker** announces whose action just worsened or solved a grid problem.
*   **Shared Drama:** During the 60-second Phase 4 Live Delivery, everyone watches the $50.00\text{ Hz}$ pendulum and transformer load bars together to see if the grid survives the day.

---

## 3. Difficulty Progression: From Beginner to Market Expert

Because the Dutch electricity market has many moving parts, throwing all rules at a new learner at once causes cognitive overload. The game features **3 Difficulty Levels** that progressively unlock market mechanisms.

*(Tip: In a mixed group of players, difficulty can also be set **per player**—so a beginner can play Level 1 End User while an experienced colleague plays Level 3 BRP in the same game!)*

### Level 1: "Starter / Trainee" (Easy – Focus: Basic Price & Load Shifting)
*   **Target Audience:** New learners, students, or onboarding employees with zero prior energy market knowledge.
*   **Time Resolution:** **4 Time Blocks per Day** (`Night`, `Morning`, `Afternoon`, `Evening`) $\rightarrow$ slower pace, fewer buttons to click.
*   **Weather Uncertainty:** **$0\%$ Error** (The forecast shown in Phase 1 is $100\%$ accurate; what you plan is what happens).
*   **Simplified Mechanics:**
    *   **No Intraday or GOPACS Phase:** Phase 3 is skipped! The game goes straight from Day-Ahead Planning (Phase 2) to Live Delivery (Phase 4).
    *   **No *Regeltoestand 2* Penalties:** Single imbalance price only (easy to understand: help the grid $=$ get paid; hurt the grid $=$ pay).
    *   **Smart Assistant ("Coach Hints"):** Flashing green borders highlight beneficial actions on the player's dashboard (e.g., *"💡 Tip: Electricity is super cheap between 12:00 and 18:00 today! Drag your washing machine and EV charging here to save €4.50!"*).

### Level 2: "Practitioner" (Intermediate – Focus: Forecasting & Grid Congestion)
*   **Target Audience:** Players who understand the Merit Order and load shifting, ready to learn about Dutch *netcongestie* (grid congestion) and forecast errors.
*   **Time Resolution:** **8 Time Blocks per Day** (3 hours each).
*   **Weather Uncertainty:** **$\pm 15\%$ Forecast Error** between Day-Ahead (Phase 2) and Intraday (Phase 3).
*   **Unlocked Mechanics:**
    *   **Phase 3 (Intraday & GOPACS) Unlocked:** DSOs must now watch regional cable limits and post congestion bounties; CSPs and End Users can earn bonuses by shifting load away from overloaded neighborhoods.
    *   **Dutch Retail Nuances Active:** Fixed contracts now include **Solar Feed-in Penalties (*Terugleverkosten*)**, and End Users must watch their **$3 \times 25\text{ A}$ ($17.25\text{ kW}$) Main Fuse** so it doesn't trip when charging everything at once.

### Level 3: "Market Master" (Expert – Focus: Real-World Dutch Complexity)
*   **Target Audience:** Energy professionals, traders, grid engineers, and seasoned players.
*   **Time Resolution:** **8 Time Blocks** + **Real-Time 1-Second Override Sliders** in Phase 4.
*   **Weather & Asset Uncertainty:** **$\pm 25\%$ Weather Swings** + **Random Unplanned Outages** (e.g., an interconnector cable to Norway trips, or a $400\text{ MW}$ gas plant fails at `17:00`).
*   **Unlocked Mechanics:**
    *   **TenneT *Regeltoestand 2* Dual Pricing:** If BRPs over-react to high imbalance prices using passive balancing and cause the national balance to oscillate, the TSO switches to State $2$—penalizing both short and long traders!
    *   **Pre-Market Reserve Auctions (FCR / aFRR):** TSOs must procure capacity in Phase 1; CSPs/BRPs must decide whether to lock up their batteries in reserve contracts or keep them free for EPEX/GOPACS arbitrage.
    *   **Loop Flows & Capacity Limiting Contracts (CBC):** DSOs can negotiate pre-round capacity caps with industrial users.

---

## 4. Detailed Action & Expectation Guide (What Every Player Does & Expects)

To ensure a new learner knows *exactly* what levers they control and what results to expect at the end of the day, every role has a clear **Action $\rightarrow$ Consequence Loop**.

---

### Role 1: End User ("De Slimme Prosumer")
*   **Your Identity:** You manage a modern Dutch household with Solar Panels ($8\text{ kW}$), a Home Battery ($15\text{ kWh}$), an Electric Vehicle ($11\text{ kW}$ charger), a Heat Pump ($4\text{ kW}$), and a Washing Machine ($3\text{ kW}$).
*   **Your Goal:** Finish the day with a warm house ($\ge 19^\circ\text{C}$), a charged EV ($\ge 80\%\text{ by } 06:00$), clean laundry, and the **lowest possible energy bill (or highest profit)**.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Choosing Your Contract (Phase 1)**
    *   **If you choose a FIXED Contract (e.g., $€0.30/\text{kWh}$ all day + $€0.10/\text{kWh}$ solar penalty):**
        *   *What you can do:* You don't need to worry about expensive evening market prices—electricity costs $€0.30$ whether you use it at noon or at `19:00`.
        *   *What to expect:* Around noon on a sunny day, your solar panels produce lots of power. If you let that power flow back into the street grid, **you will lose money** because of the *terugleverkosten* (solar export penalty)!
        *   *Your winning action:* Schedule your EV, Washing Machine, and Home Battery to **absorb your own solar power between `12:00` and `15:00`** so your net export to the street is $0\text{ kWh}$. Result: You pay **$€0.00$** for that energy and pay **$€0.00$** in solar penalties!
    *   **If you choose a DYNAMIC Contract (Hourly EPEX price + tax):**
        *   *What you can do:* You see the exact hourly electricity price for every block of the day as soon as the Day-Ahead market clears.
        *   *Concrete Example Walkthrough:*
            *   Suppose Afternoon (`12:00–15:00`) price is **$-€0.05/\text{kWh}$** (Negative price due to heavy sun!), and Evening (`18:00–21:00`) price is **$+€0.45/\text{kWh}$** (Expensive peak!).
            *   **Bad Action (Passive User):** You leave your solar panels exporting at noon (you *pay* $€0.05/\text{kWh}$ to give energy away!) and plug in your EV and turn on your Heat Pump at `18:00` when you get home (you pay $€0.45/\text{kWh}$!). **End-of-Day Result: You pay a painful bill of $-€18.50$!**
            *   **Good Action (Smart User):** At noon (`12:00–15:00`), you set your Home Battery to `[CHARGE]`, turn on your Washing Machine, pre-heat your home with the Heat Pump, and if you still have excess solar during negative prices, click `[CURTAIL / TURN OFF SOLAR]`. Then, during the expensive Evening Peak (`18:00–21:00`), you switch your Heat Pump `[OFF]` (house stays warm from pre-heating) and set your Home Battery and EV to `[DISCHARGE TO GRID]` at $€0.45/\text{kWh}$! **End-of-Day Result: You earn $+€9.40$ net profit for the day!**
2.  **Decision 2: Watching Your Main Fuse Bar ($17.25\text{ kW}$ Limit)**
    *   *What you can do:* Look at the colored load bar under each time slot.
    *   *What to expect:* If you turn on your EV ($11\text{ kW}$), Battery Charge ($5\text{ kW}$), and Washing Machine ($3\text{ kW}$) in the exact same time slot, total load is $19\text{ kW}$ (Red Alert!). If you don't move one appliance to another slot, your home fuse trips in Phase 4 and all appliances stop working for that block!

---

### Role 2: Supplier ("De Energieleverancier")
*   **Your Identity:** You buy electricity in bulk on the wholesale market (from BRPs/EPEX) and sell it via retail contracts to End Users.
*   **Your Goal:** Attract customers and make a positive profit margin without getting bankrupted by wholesale price spikes.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Setting Retail Prices (Phase 1)**
    *   *Action:* Use sliders to set your Fixed Tariff ($€/\text{kWh}$), Solar Export Penalty, and Dynamic Markup.
    *   *Expected Outcome:* If your tariff is lower than the other Supplier player, more human and CPU End Users sign up with you (higher sales volume). However, if you set your Fixed Tariff too low ($€0.20/\text{kWh}$) and a cold winter day pushes wholesale prices to $€0.35/\text{kWh}$, you lose $€0.15$ on every single $\text{kWh}$ your Fixed customers consume!
2.  **Decision 2: Buying Electricity on EPEX Day-Ahead (Phase 2)**
    *   *Action:* Check your "Expected Customer Load Forecast" (e.g., your customers will use $50\text{ MW}$ in the Evening Peak) and submit a Demand Bid on the EPEX auction to buy $50\text{ MW}$.
    *   *Expected Outcome:* If you buy accurately, your costs are locked in. If your Dynamic customers suddenly change their behavior in Phase 3/4 (or if you under-buy only $30\text{ MW}$), the missing $20\text{ MW}$ is automatically charged to you at the volatile **TenneT Imbalance Price** at the end of the day!

---

### Role 3: CSP ("Congestion Service Provider / Aggregator")
*   **Your Identity:** You don't own big power plants. Instead, you remotely control a fleet of flexible batteries and smart EVs across the 4 Dutch regions.
*   **Your Goal:** Earn arbitrage money by charging batteries when/where power is cheap (or congested) and discharging when/where power is scarce.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Solving a DSO Congestion Alert on GOPACS (Phase 3)**
    *   *What you see:* The DSO player posts an urgent alert: *"Node East (Gelderland) has $+40\text{ MW}$ too much solar power at Noon! Paying $€60/\text{MWh}$ bonus to anyone who absorbs it!"*
    *   *Action:* You open your **GOPACS Dual-Order Ticket**:
        *   In **Node East (Congested)**, you command your batteries to **Charge $+40\text{ MW}$** (soaking up the excess solar).
        *   In **Node West (Uncongested)**, you command your batteries to **Discharge $-40\text{ MW}$** (putting that exact amount of power back into the grid in a safe region so the national grid stays balanced).
    *   *Expected Outcome:* The DSO's red overloaded cable on the Central Screen immediately drops back into the green zone, and **the DSO pays you $40\text{ MW} \times 3\text{ hours} \times €60 = €7,200$ instant profit!**

---

### Role 4: BRP ("Programmaverantwoordelijke / Wholesale Trader")
*   **Your Identity:** You manage giant Wind Parks, Solar Fields, and Gas Power Plants.
*   **Your Goal:** Sell your generated power for the highest price on the wholesale market while keeping your **E-Program** (your promised generation schedule) balanced to avoid TSO imbalance fines.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Bidding into the EPEX Day-Ahead Auction (Phase 2)**
    *   *Action:* You have $100\text{ MW}$ of Wind power (costs $€0/\text{MWh}$ to run) and $100\text{ MW}$ of Gas power (costs $€90/\text{MWh}$ in fuel to run). You submit sell bids into the auction.
    *   *Expected Outcome:* If the market clearing price settles at $€110/\text{MWh}$, both your Wind and Gas bids are accepted! You earn $€110/\text{MWh}$ on Wind ($100\%$ profit) and $€20/\text{MWh}$ margin on Gas. If the clearing price settles at $€50/\text{MWh}$, only your Wind runs—your Gas plant stays safely turned off so it doesn't lose money on fuel!
2.  **Decision 2: Fixing Weather Errors in Intraday (Phase 3) & Passive Balancing (Phase 4)**
    *   *What you see:* In Phase 3, the wind forecast drops! You promised to deliver $100\text{ MW}$ of wind, but your turbines will only produce $70\text{ MW}$ (you are **$-30\text{ MW}$ Short!**).
    *   *Action:* Either buy $30\text{ MW}$ from another player in the Phase 3 Intraday Order Book, OR ramp up your backup Gas plant by $+30\text{ MW}$.
    *   *Expected Outcome:* If you fix your $-30\text{ MW}$ shortage before Phase 4, you pay **$€0$ in TSO imbalance penalties**. If you ignore it and the national grid is short during Phase 4, TenneT charges you up to **$€800/\text{MWh}$** for every missing Megawatt!

---

### Role 5: DSO ("Regionale Netbeheerder – e.g., Liander / Enexis")
*   **Your Identity:** Guardian of the regional medium/low-voltage cables and neighborhood transformers. You are not trying to make commercial profit—you have a regulated budget to keep the lights on!
*   **Your Goal:** Zero transformer blackouts ($0$ cables over $100\%$ load in Phase 4) while spending as little of your public budget as possible.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Spotting Red Cables After Day-Ahead Clearing (End of Phase 2)**
    *   *What you see:* After BRPs, Suppliers, and End Users lock in their Day-Ahead schedules, your regional map shows **Cable East at $130\%$ Load ($195\text{ MW} / 150\text{ MW}$ limit)** during the Afternoon Solar Peak.
    *   *Action:* In Phase 3, click the overloaded cable and post a **GOPACS Congestion Request** for $45\text{ MW}$ with a bounty price (e.g., $€50/\text{MWh}$).
    *   *Expected Outcome:*
        *   If you offer a fair bounty ($€50/\text{MWh}$), a human or CPU CSP/End User accepts it, shifts their batteries, and your cable drops to $98\%$ (Safe! You win high KPI points).
        *   If you are too stingy (offer only $€5/\text{MWh}$), nobody helps you. In Phase 4, the transformer overheats and **trips offline (Blackout!)**—disconnecting all players in your province and tanking your KPI score!

---

### Role 6: TSO ("Landelijke Netbeheerder – TenneT")
*   **Your Identity:** Operator of the Dutch high-voltage backbone ($380\text{ kV}$) and master of the $50.00\text{ Hz}$ national frequency.
*   **Your Goal:** Keep national generation equal to national consumption every single second of the day.

#### Exact Decisions & Expected Outcomes:
1.  **Decision 1: Buying Balancing Reserves (Phase 1) & Activating Them (Phase 4)**
    *   *Action:* In Phase 1, you buy "standby reserve contracts" (aFRR) from BRPs and CSPs. In Phase 4, when real-time weather deviates or a power plant trips, the national frequency needle drifts away from $50.00\text{ Hz}$ (e.g., drops to $49.85\text{ Hz}$ because there is a $-150\text{ MW}$ shortage). You click `[ACTIVATE UPWARD RESERVE]` on your merit order ladder.
    *   *Expected Outcome:* Standby gas turbines and batteries immediately inject $+150\text{ MW}$, pushing the frequency needle back to $50.00\text{ Hz}$! Moreover, the price of the reserve you just activated sets the official **Imbalance Price**, automatically billing the careless BRPs who caused the shortage!

---

## 5. Detailed Gameplay Engine Specification (How the Software Engine Works)

Below is the technical and mathematical blueprint for developers building the multiplayer game server.

### 5.1 State Machine & Synchronization Engine
The game server runs an authoritative state machine using WebSockets (`Socket.io` or `FastAPI WebSockets`). A round consists of 5 synchronized states:

$$\text{STATE\_CONTRACTING} \rightarrow \text{STATE\_DAY\_AHEAD} \rightarrow \text{STATE\_CLEARING\_CALC} \rightarrow \text{STATE\_INTRADAY\_GOPACS} \rightarrow \text{STATE\_REALTIME\_DELIVERY} \rightarrow \text{STATE\_SETTLEMENT}$$

*   **Ready-Check Barrier:** Every player's UI has a `[COMMIT / READY]` button. A phase ends when either the countdown timer hits $00:00$ OR all human players click `[READY]`.
*   **Deterministic Bot Injection:** At the start of each phase, CPU bots calculate and submit their actions within $2\text{ to }5\text{ seconds}$ (with slight staggered delays so the order book feels alive).

---

### 5.2 Step-by-Step Mathematical Engine per Phase

#### Step 1: Aggregating End-User Load & Retail Profiles
For each time block $t \in \{1 \dots T\}$ (where $T=4$ on Easy, $T=8$ on Intermediate/Expert) and each regional grid node $n \in \{1 \dots 4\}$:

1.  Each End User $u$ (human or CPU swarm) has a scheduled net household power flow $P_{u, t}$ (in $\text{kW}$, where positive $=$ import, negative $=$ export):
    $$P_{u, t} = P_{\text{base}, u, t} + P_{\text{EV}, u, t} + P_{\text{bat}, u, t} + P_{\text{HP}, u, t} + P_{\text{wet}, u, t} - P_{\text{PV}, u, t}$$
2.  **Main Fuse Trip Check (Household Level):**
    If $\left| P_{u, t} \right| > P_{\text{fuse\_max}}$ ($17.25\text{ kW}$), then during Phase 4 execution, a fuse trip flag `fuse_tripped = true` is triggered for block $t$, setting $P_{\text{EV}, u, t} = P_{\text{bat}, u, t} = P_{\text{HP}, u, t} = P_{\text{wet}, u, t} = 0$ and applying a $-25\text{ pt}$ comfort penalty.
3.  **Macro Scaling to Supplier & Node Level ($\text{MW}$):**
    Each End User seat represents $M_{\text{scale}} = 2,500$ homes:
    $$L_{u, t}^{\text{MW}} = \frac{P_{u, t} \times M_{\text{scale}}}{1,000}$$
    The total actual demand of Supplier $s$ in block $t$ is the sum of all End Users contracted to Supplier $s$:
    $$D_{s, t}^{\text{actual}} = \sum_{u \in \text{Customers}(s)} L_{u, t}^{\text{MW}}$$

---

#### Step 2: Day-Ahead EPEX Merit Order Clearing Engine (End of Phase 2)
For each time block $t$:
1.  **Collect Supply Bids ($S_t$):** Every BRP (human and bot) submits sell blocks $(q_i, p_i)$ where $q_i$ is volume in $\text{MW}$ and $p_i \in [-500, +4000]\text{ €/\text{MWh}}$. Sort $S_t$ in ascending order of price $p_i$.
2.  **Collect Demand Bids ($D_t$):** Every Supplier and BRP submits buy blocks $(q_j, p_j)$. Inelastic retail baseline load is automatically bid at the price cap ($+4000\text{ €/\text{MWh}}$), while price-sensitive dynamic load (EVs/Batteries/Electrolyzers) is bid at the user's threshold price. Sort $D_t$ in descending order of price $p_j$.
3.  **Find Intersection:** Construct cumulative volume step functions $Q_S(p)$ and $Q_D(p)$. The Market Clearing Price $P_{\text{DA}, t}$ and Cleared Volume $Q_{\text{DA}, t}$ are found at the intersection where:
    $$Q_S(P_{\text{DA}, t}) = Q_D(P_{\text{DA}, t})$$
4.  **Lock E-Programs:** Every BRP $b$ and Supplier $s$ has their cleared volume recorded as their binding **Day-Ahead E-Program** ($E_{b, t}^{\text{DA}}$).

---

#### Step 3: Nodal Load-Flow & DSO Congestion Engine (Phase 2 $\rightarrow$ Phase 3)
The Netherlands is modeled as a star topology with $4$ regional DSO Nodes ($n \in \{1,2,3,4\}$) connected to $1$ central TSO High-Voltage Hub.

1.  **Calculate Expected Nodal Flow ($F_{n, t}$):**
    For each node $n$ and block $t$, sum all scheduled generation and consumption physically located inside node $n$:
    $$F_{n, t} = \sum_{g \in \text{Gen}(n)} P_{g, t}^{\text{scheduled}} - \sum_{u \in \text{Users}(n)} L_{u, t}^{\text{MW}} - \sum_{c \in \text{CSP\_Fleet}(n)} P_{c, t}^{\text{scheduled}}$$
    *(Note: Positive $F_{n, t}$ means net power exporting from regional DSO node to TSO hub; negative means net power importing into the region).*
2.  **Calculate Transformer Thermal Loading ($\%\text{Load}_{n, t}$):**
    Each regional transformer link has a rated thermal capacity $C_{n}^{\text{max}}$ (in $\text{MW}$):
    $$\%\text{Load}_{n, t} = \frac{\left| F_{n, t} \right|}{C_{n}^{\text{max}}} \times 100\%$$
    *   If $\%\text{Load}_{n, t} \le 85\%$: Status $=$ **GREEN (Safe)**.
    *   If $85\% < \%\text{Load}_{n, t} \le 100\%$: Status $=$ **YELLOW (Warning)**.
    *   If $\%\text{Load}_{n, t} > 100\%$: Status $=$ **RED (Congestion Alert!)**. The excess volume is:
        $$\Delta F_{n, t}^{\text{overload}} = \left| F_{n, t} \right| - C_{n}^{\text{max}}$$

---

#### Step 4: GOPACS Congestion Spread Matcher (Phase 3)
When Node $n_{\text{cong}}$ is overloaded (e.g., excess solar export $F_{n, t} > +C_{n}^{\text{max}}$), the DSO player posts a GOPACS request for volume $V_{\text{req}}$ (in $\text{MW}$) with a maximum spread subsidy $S_{\text{max}}^{\text{DSO}}$ ($€/\text{MWh}$).

To fulfill this on GOPACS without disturbing national balance:
1.  A CSP (or BRP) submits a **Paired Spatial Order** for block $t$:
    *   **Order Leg A (Inside Congested Node $n_{\text{cong}}$):** Reduce net export / increase battery charging by $\Delta P_A = -V_{\text{match}}$ at price $P_A$.
    *   **Order Leg B (Inside Safe Node $n_{\text{safe}}$):** Increase net export / discharge battery by $\Delta P_B = +V_{\text{match}}$ at price $P_B$.
2.  **Validation Rules Checked by Engine:**
    *   **National Balance Neutrality:** $\Delta P_A + \Delta P_B = 0\text{ MW}$.
    *   **Safe Node Check:** Adding $\Delta P_B$ to Node $n_{\text{safe}}$ must not push Node $n_{\text{safe}}$ over $100\%$ load!
    *   **Spread Price Check:** If the required spread $\Delta P_{\text{spread}} = P_B - P_A \le S_{\text{max}}^{\text{DSO}}$, the order executes!
3.  **Result:** Nodal flow $F_{n_{\text{cong}}, t}$ decreases by $V_{\text{match}}$, and the DSO's budget is debited $V_{\text{match}} \times \Delta t \times \Delta P_{\text{spread}}$, credited directly to the CSP.

---

#### Step 5: Real-Time Delivery, Frequency & TenneT Imbalance Engine (Phase 4)
During Phase 4, the engine steps through the day in real-time ticks ($1\text{ second} = 15\text{ simulated minutes}$).

1.  **Apply Actual Weather & Outages:**
    Actual renewable output $P_{g, t}^{\text{actual}}$ is computed by applying the real-time weather realization $\epsilon_{\text{weather}}$ to forecast capacity.
2.  **Check Unresolved DSO Overload (Transformer Blackout Check):**
    If at the start of block $t$, actual nodal flow $\left| F_{n, t}^{\text{actual}} \right| > 110\% \times C_{n}^{\text{max}}$ (allowing a $10\%$ brief thermal tolerance), the regional transformer **trips offline** for block $t$:
    *   All generation and load in Node $n$ drops to $0\text{ MW}$ for block $t$.
    *   The DSO receives a severe KPI penalty ($-40\text{ pts}$), and End Users in Node $n$ suffer comfort losses.
3.  **Calculate Individual BRP Imbalance ($\Delta E_{b, t}$):**
    For each BRP $b$ (and Supplier $s$ acting as BRP):
    $$\Delta E_{b, t} = \left( P_{b, t}^{\text{actual\_gen}} - P_{b, t}^{\text{actual\_load}} \right) - E_{b, t}^{\text{final\_E\_program}}$$
    *(Positive $\Delta E_{b, t} =$ BRP is **Long / Surplus**; Negative $\Delta E_{b, t} =$ BRP is **Short / Deficit**).*
4.  **Calculate National System Imbalance ($\Delta P_{\text{sys}, t}$) & Grid Frequency ($f_t$):**
    $$\Delta P_{\text{sys}, t} = \sum_{b} \Delta E_{b, t} + P_{\text{TSO\_reserves\_activated}, t}$$
    The simulated national grid frequency $f_t$ (in $\text{Hz}$) is mapped linearly around $50.00\text{ Hz}$ using a system inertia constant $K_f = 1,000\text{ MW/Hz}$:
    $$f_t = 50.00 + \frac{\Delta P_{\text{sys}, t}}{K_f}$$
5.  **Determine TenneT Regulation State & Imbalance Price ($P_{\text{imb}, t}$):**
    Based on which reserve bids the TSO activates during block $t$ from the aFRR/mFRR ladder (where $P_{\text{DA}, t}$ is the Day-Ahead price, $P_{\text{up}}^{\text{max}}$ is the highest upward reserve activated, and $P_{\text{down}}^{\text{min}}$ is the lowest downward reserve activated):
    *   **Regulation State $+1$ (System Deficit / Only Upward Reserves Activated):**
        $$P_{\text{imb}, t}^{\text{short}} = P_{\text{imb}, t}^{\text{long}} = P_{\text{up}}^{\text{max}}$$
        *(Short BRPs pay $P_{\text{up}}^{\text{max}}$; Long BRPs who helped the grid by generating extra get paid $P_{\text{up}}^{\text{max}}$!)*
    *   **Regulation State $-1$ (System Surplus / Only Downward Reserves Activated):**
        $$P_{\text{imb}, t}^{\text{short}} = P_{\text{imb}, t}^{\text{long}} = P_{\text{down}}^{\text{min}}$$
        *(Often negative! Long BRPs dumping excess solar pay $P_{\text{down}}^{\text{min}}$; Short BRPs absorbing excess power get paid!)*
    *   **Regulation State $2$ (Expert Mode Only – Both Upward & Downward Activated in Same Block):**
        *   Short BRPs ($\Delta E_{b, t} < 0$) must pay $P_{\text{up}}^{\text{max}}$.
        *   Long BRPs ($\Delta E_{b, t} > 0$) only receive $P_{\text{down}}^{\text{min}}$.
        *   *Why?* This stops BRPs from aggressively over-steering the grid during passive balancing!

---

#### Step 6: End-of-Day Financial Settlement & Role Scoring (Phase 5)
At the conclusion of Phase 4, the engine settles all accounts and converts each role's diverse objectives into a normalized **0 to 100 Role KPI Score** so an End User, a DSO, and a BRP can fairly compete on the same Central Leaderboard:

| Role | Financial Settlement Formula | Normalized KPI Score ($0-100\text{ pts}$) |
| :--- | :--- | :--- |
| **End User** | $\text{Cash} = \text{Export Rev} + \text{Flex Bonus} - \text{Import Cost} - \text{Tax} - \text{Solar Penalty}$ | $50\text{ pts}$ (Comfort Targets Met: EV, Temp, Laundry, Fuse) $+ 50\text{ pts}$ (Cost Savings vs. Passive Baseline Household). |
| **Supplier** | $\text{Cash} = \text{Retail Bills Collected} - \text{EPEX Cost} \pm \text{Imbalance Settlement}$ | $50\text{ pts}$ (Net Profit Margin per Customer) $+ 50\text{ pts}$ (Market Share $\%$ of Retained Customers). |
| **CSP** | $\text{Cash} = \text{GOPACS Spreads} + \text{TSO Reserve Payouts} - \text{End User Flex Split}$ | $100\text{ pts}$ scaled against target daily return on battery capacity ($€/\text{MW}$ managed). |
| **BRP** | $\text{Cash} = \text{EPEX Sales} + \text{Intraday Net} \pm \text{Imbalance} - \text{Fuel Cost (SRMC)}$ | $70\text{ pts}$ (Net Trading Profit) $+ 30\text{ pts}$ (E-Program Forecast Accuracy / Imbalance Ratio). |
| **DSO** | $\text{Budget Remaining} = \text{Regulated Tariff Allowance} - \text{GOPACS Spend}$ | $60\text{ pts}$ ($0$ Transformer Blackouts) $+ 40\text{ pts}$ (Remaining Regulated Budget Efficiency). |
| **TSO** | $\text{Budget Remaining} = \text{System Tariff Allowance} - \text{Net Reserve Costs}$ | $60\text{ pts}$ (Frequency kept within $49.90 - 50.10\text{ Hz}$) $+ 40\text{ pts}$ (Balancing Cost Efficiency). |