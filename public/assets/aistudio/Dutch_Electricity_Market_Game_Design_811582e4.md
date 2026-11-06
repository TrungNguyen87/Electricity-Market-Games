# Game Design Document: "GridLock NL" – The Dutch Electricity Market Simulation

## 1. Game Overview
**Concept:** A multiplayer, asymmetrical strategy and trading simulation game set in the modern Dutch electricity market. Players take on the roles of specific market entities navigating the energy transition, volatile weather, wholesale trading, and the infamous Dutch *netcongestie* (grid congestion).
**Genre:** Economic Simulation / Multiplayer Strategy / Serious Game
**Players:** 6 to 30+ players (can scale by having multiple players per commercial role, or AI bots filling empty slots).
**Core Tension:** Commercial parties (BRPs, Suppliers, CSPs) want to maximize profit, End Users want cheap and reliable energy, while Grid Operators (TSO, DSO) must prevent physical blackouts and transformer overloads within a strict regulated budget.

---

## 2. Player Roles & Asymmetrical Gameplay

Because regulated entities and commercial entities have fundamentally different goals in the Netherlands, the game uses **Asymmetrical Victory Conditions** based on Role KPIs.

### A. TSO (Transmission System Operator – "TenneT")
*   **Role Type:** Regulated Monopoly (1 Player or Game Master).
*   **Responsibility:** Maintain the high-voltage grid ($110\text{ kV} - 380\text{ kV}$) and keep the national frequency at $50\text{ Hz}$ (System Balance).
*   **Actions:**
    *   Procure balancing capacity (FCR, aFRR, mFRRda) from BRPs/CSPs before the trading day.
    *   Set and publish the real-time **Imbalance Price** (*Onbalansprijs*) based on activated reserves and the *Regeltoestand* (Regulation State $-1, +1, \text{or } 2$).
    *   Flag high-voltage congestion areas and buy redispatch via GOPACS.
*   **Win Condition (KPI Score):** $100\%$ grid uptime (no national blackouts), keeping total imbalance costs within the regulated tariff budget, and minimizing curtailment of renewable energy.

### B. DSO (Distribution System Operator – e.g., "Liander / Enexis / Stedin")
*   **Role Type:** Regulated Monopoly (1–3 Players, each managing a specific Dutch province/region).
*   **Responsibility:** Manage the medium- and low-voltage cables and regional substations. Prevent local transformers from overloading.
*   **Actions:**
    *   Forecast local grid loads based on weather and End User behavior.
    *   Declare Congestion Zones (Orange/Red areas).
    *   Offer **Capacity Limiting Contracts (CBC)** to End Users/CSPs before the round.
    *   Place **Congestion Management requests on GOPACS** (paying CSPs to turn down generation or consumption in congested zones).
    *   Invest in grid expansion between rounds (slow, expensive, delayed by permitting).
*   **Win Condition (KPI Score):** Zero blown transformers (local blackouts), minimal waiting lists for new End User connections, and lowest possible spend on GOPACS congestion payouts.

### C. BRP (Balance Responsible Party – *Programmaverantwoordelijke*)
*   **Role Type:** Commercial Trader (Multiple Players).
*   **Responsibility:** Balance a portfolio of large-scale generation (wind parks, solar fields, gas plants) and wholesale customer demand.
*   **Actions:**
    *   Submit **E-Programs** (*E-programma's*) to the TSO the day before delivery, predicting net generation/consumption per 15-minute block (ISP - Imbalance Settlement Period).
    *   Trade on the **Day-Ahead Market (EPEX SPOT)** and **Intraday Market** to match their portfolio.
    *   Engage in "Passive Balancing" during real-time delivery (intentionally deviating from their E-Program to help the TSO balance the grid and capture lucrative imbalance prices—at the risk of getting hit by *Regeltoestand 2* penalties).
*   **Win Condition (KPI Score):** Maximize net trading profit ($€$) while maintaining a positive credit margin.

### D. CSP (Congestion Service Provider)
*   **Role Type:** Commercial Aggregator (Multiple Players).
*   **Responsibility:** Aggregate flexible assets (industrial batteries, smart EV charging fleets, CHP plants, smart heat pumps) to solve local grid congestion and provide balancing services.
*   **Actions:**
    *   Sign flexibility contracts with End Users to control their batteries/assets.
    *   Submit **IDCONS (Intraday Congestion Spreads)** orders on the **GOPACS** platform. *Crucial Dutch Rule:* To solve local congestion without ruining national balance, a reduction in a congested zone must be matched by an increase in a non-congested zone!
    *   Bid flexibility into the TSO's aFRR/mFRR balancing markets.
*   **Win Condition (KPI Score):** Maximize profit ($€$) from GOPACS spreads and TSO balancing payouts minus payouts shared with End Users.

### E. Supplier (*Energieleverancier*)
*   **Role Type:** Commercial Retailer (Multiple Players).
*   **Responsibility:** Buy electricity on the wholesale market (or partner with a BRP) and sell it to End Users.
*   **Actions:**
    *   Design and offer contracts to End Users: **Fixed** (high risk for Supplier), **Variable**, or **Dynamic** (hourly EPEX price passed to user).
    *   Set feed-in tariffs and solar penalties (*terugleverkosten*) for prosumers.
    *   Hedge volume risks by trading Bilateral/Long-Term contracts with BRPs.
*   **Win Condition (KPI Score):** Maximize retail profit margin and market share (number of End Users) without going bankrupt during price spikes.

### F. End User (Households, Prosumers, & Large Industrials)
*   **Role Type:** Consumers / Asset Owners (Multiple Players, or simulated agent swarms controlled by a few players).
*   **Responsibility:** Run factories or households, keep costs low, and monetize behind-the-meter assets (solar panels, home batteries, EVs, industrial electrolyzers).
*   **Actions:**
    *   Choose a Supplier contract at the start of a season.
    *   Invest in assets (Solar PV, Battery storage, Heat pumps, Industrial electrification).
    *   Shift load (Demand Response) based on dynamic prices.
    *   Lease asset control to a CSP in exchange for a revenue split.
*   **Win Condition (KPI Score):** Highest industrial production output / household comfort achieved at the lowest net energy cost ($€/\text{MWh}$).

---

## 3. The Game Loop (1 Round = 1 Simulated Day)

To make the game playable in 60–90 minutes, a "Day" is broken into **4 time blocks (ISPs)** instead of 96 fifteen-minute blocks: **Night (00:00–06:00), Morning Peak (06:00–12:00), Solar Peak (12:00–18:00), and Evening Peak (18:00–24:00)**.

### Phase 1: Contracting & Grid Prep (Pre-Round / 3 Minutes)
1.  **Weather Forecast Published:** The game shows a forecast with an uncertainty margin (e.g., $\text{Wind: } 70\% \pm 15\%$, $\text{Sun: } 90\% \pm 5\%$).
2.  **Retail & Flex Contracting:** End Users pick their Supplier contracts and optionally link their batteries/assets to a CSP.
3.  **Bilateral Trading (OTC):** Suppliers and BRPs can sign quick Over-The-Counter bilateral power purchase agreements (PPAs) to hedge risk.
4.  **TSO Reserve Auction:** TSO buys reserve capacity (FCR/aFRR) from BRPs and CSPs.

### Phase 2: Day-Ahead Market – D-1 (4 Minutes)
1.  **EPEX SPOT Blind Auction:** BRPs and Suppliers submit supply and demand bids (Volume in $\text{MW}$ and Price in $€/\text{MWh}$ between $-500\text{ €}$ and $+4000\text{ €}$) for each of the 4 time blocks.
2.  **Market Clearing:** The game engine runs the Merit Order algorithm. The clearing price is set where supply meets demand:
    $$P_{\text{clearing}} = \text{Intersection}(\sum \text{Supply Bids}, \sum \text{Demand Bids})$$
3.  **E-Program Submission:** BRPs lock in their expected physical schedules with the TSO.
4.  **Congestion Check:** Based on the cleared trades and physical locations of assets, the power flow engine calculates load on DSO cables. DSOs see **Red Alerts** where load exceeds transformer capacity ($>100\%$).

### Phase 3: Intraday & GOPACS Congestion Management (4 Minutes)
1.  **Updated Weather Forecast:** The weather forecast narrows (e.g., a sudden cloud front drops expected solar output by $20\%$, or a gas plant suffers a random outage).
2.  **Intraday Order Book (Continuous Trading):** BRPs trade continuously in an open order book to fix their newly discovered portfolio imbalances.
3.  **GOPACS Intervention:**
    *   DSOs post a buy-back request in congested Region A (e.g., "Need $-50\text{ MW}$ in Noord-Holland during Solar Peak").
    *   CSPs submit paired orders: $-50\text{ MW}$ in Region A (throttling a solar park/charging a battery) and $+50\text{ MW}$ in uncongested Region B (discharging a battery).
    *   The DSO pays the price spread ($\Delta P = P_{\text{Region B}} - P_{\text{Region A}}$) to the CSP. National balance remains $0\text{ MW}$!

### Phase 4: Real-Time Delivery & The Imbalance Market (2 Minutes - Live Simulation)
1.  **Actuals Roll In:** The clock ticks through the 4 time blocks in real time (30 seconds per block). Actual weather hits.
2.  **Physical Grid Check:** If a DSO failed to resolve congestion in Phase 3, the local transformer trips! End Users and generators in that region are disconnected (0 revenue, heavy penalty for DSO).
3.  **TenneT Imbalance Settlement:**
    *   The engine calculates total system imbalance:
        $$\Delta P_{\text{system}} = \sum P_{\text{actual}} - \sum P_{\text{E-program}}$$
    *   The TSO activates aFRR bids from the merit order ladder.
    *   **Passive Balancing Window:** BRPs watching the live imbalance ticker can manually tweak their flexible assets in real-time to help the grid and earn the imbalance price.
    *   **The Dutch Twist (*Regeltoestand 2*):** If the TSO has to activate both upward and downward reserves in the same time block, the system enters *Regeltoestand 2*—both short and long BRPs are penalized!

### Phase 5: Financial Settlement & Upgrades (2 Minutes)
1.  Cash flows are settled automatically (EPEX, Intraday, GOPACS, Imbalance, Retail bills).
2.  Leaderboards update.
3.  Players can spend capital to build new assets (Batteries, Solar, Grid Transformers) for the next round.

---

## 4. Deep-Dive: Core Mathematical & Market Models

To make the game feel authentic, the backend engine should use simplified versions of real Dutch market rules.

### 1. The Merit Order (Day-Ahead Clearing)
All generation assets have a Short-Run Marginal Cost (SRMC):
*   **Solar / Wind:** $\approx 0\text{ €/\text{MWh}}$ (or negative down to $-50\text{ €/\text{MWh}}$ due to subsidies/curtailment costs).
*   **Nuclear:** $\approx 15\text{ €/\text{MWh}}$.
*   **Gas (CCGT) with $\text{CO}_2$ tax:** $\approx 70 - 130\text{ €/\text{MWh}}$.
*   **Peaker Plants / Industrial Curtailment:** $> 250\text{ €/\text{MWh}}$.

### 2. TenneT Imbalance Pricing Model
For each ISP (time block), each BRP has an imbalance volume:
$$E_{\text{imbalance, BRP}} = E_{\text{actual, BRP}} - E_{\text{scheduled, BRP}}$$

*   **State $+1$ (System purely short):** Upward reserves are activated. The Imbalance Price ($P_{\text{imb}}$) is set to the highest activated upward bid ($P_{\text{up, max}}$). BRPs who are short pay $P_{\text{up, max}}$; BRPs who are long receive $P_{\text{up, max}}$.
*   **State $-1$ (System purely long):** Downward reserves are activated. $P_{\text{imb}} = P_{\text{down, min}}$ (often negative).
*   **State $2$ (Oscillating / Both directions activated):** Short BRPs pay $P_{\text{up, max}}$, while Long BRPs only receive $P_{\text{down, min}}$ (creating a dual-pricing penalty spread).

### 3. Grid Topology (Simplified Node-Link Model)
Instead of complex AC load flow equations, model the Netherlands as **4 Regional DSO Nodes** connected to **1 Central TSO Hub**:
*   **Node 1: North/Coast (Eemshaven/Zee)** – Heavy Wind generation, low demand.
*   **Node 2: East/South (Gelderland/Brabant)** – Heavy Solar PV & Residential EVs, weak DSO transformer limits (high congestion!).
*   **Node 3: West (Randstad)** – High residential/commercial demand, moderate grid capacity.
*   **Node 4: Port/Industrial (Rotterdam/Zeeland)** – Heavy industrial load, large gas plants, electrolyzers.

Each link between a DSO Node and the TSO Hub has a strict thermal capacity limit $C_{\text{max}}$ (e.g., $500\text{ MW}$). If $\left| \sum P_{\text{node}} \right| > C_{\text{max}}$, congestion occurs.

---

## 5. Technical Architecture (How to Build It)

### Tech Stack Recommendation
*   **Frontend:** **React** or **Vue.js** with **Tailwind CSS** for complex financial dashboards. Use **Apache ECharts** or **Lightweight Charts (TradingView)** for live order books, merit order curves, and imbalance price tickers. Use **React Flow** or **D3.js** for the interactive Dutch grid map.
*   **Backend / Game Server:** **Node.js (TypeScript)** with **Socket.io** OR **Python (FastAPI + WebSockets)**. Python is ideal if you want to use libraries like `PyPSA` or `pandapower` for realistic power flow calculations and `scipy` for market clearing optimization.
*   **Database / State Management:** **Redis** for ultra-fast in-memory state management during live trading rounds (Order books, live asset telemetry) + **PostgreSQL** for historical round data and player analytics.

### System Modules to Build
1.  **Game Lobby & Role Manager:** Assigns players to roles, distributes starting assets (e.g., assigning specific wind parks or factories in specific DSO regions to BRPs/End Users).
2.  **Weather & Scenario Engine:** Pre-programmed "Days" (e.g., *Round 1: Normal Spring Day*, *Round 2: Sunny Sunday with Negative Prices*, *Round 3: Dunkelflaute – Cold, Windless Winter Evening*, *Round 4: Storm Darragh – Wind Cut-off Drop*).
3.  **Auction Matcher (EPEX):** Takes arrays of `[price, volume, player_id]` bids, sorts supply ascending and demand descending, finds the intersection, and returns cleared volumes.
4.  **Continuous Order Book Engine (Intraday & GOPACS):** A standard limit order book (Bid/Ask) matcher with a spatial filter for GOPACS (matching a Node-specific order with a non-Node order when the DSO subsidizes the spread).
5.  **Real-Time Tick Loop:** A server-side `setInterval` running every $1\text{ second}$ during Phase 4, calculating real-time system balance, updating the TenneT price ticker, and listening for instant player overrides.

---

## 6. UI/UX Layout per Player

Every player sees a shared **Top Bar** (Current Phase Timer, Weather Forecast, Live TenneT Imbalance Ticker, National Grid Frequency Gauge $49.8\text{ Hz} - 50.2\text{ Hz}$) and a **Role-Specific Workspace**:

*   **BRP Screen:** Portfolio overview (Forecast vs. E-Program), EPEX Bid submission matrix, Intraday Limit Order Book, and a "Live Override" slider for passive balancing.
*   **DSO / TSO Screen:** Interactive map of the 4 Dutch regions with cable loading percentages ($0\% - 150\%$), GOPACS subsidy bidding panel, and Reserve Activation controls.
*   **CSP Screen:** List of contracted End User batteries/EVs (State of Charge $\%$), GOPACS order pairing tool, and automated bidding rules.
*   **Supplier / End User Screen:** Contract marketplace, tariff builder, factory production scheduler, and battery charge/discharge automation settings.

---

## 7. Development Roadmap (Step-by-Step)

1.  **Prototype (Paper / Spreadsheet):** Test the math of a single 4-block day in Google Sheets with 6 people in a room to balance the starting cash, asset capacities, and penalty severities.
2.  **MVP (Minimum Viable Product):** Build the **BRP + TSO** loop first (Day-Ahead auction + Real-Time Imbalance settlement). Let DSOs, Suppliers, and End Users be simulated by simple rule-based scripts.
3.  **Alpha (Adding Congestion):** Introduce the 4-Node grid limit, the **DSO** role, and the **CSP** GOPACS trading screen.
4.  **Beta (Full Value Chain):** Add the **Supplier** retail contract layer and playable **End User** asset management.
5.  **Polish:** Add Dutch flavor events (e.g., *"ACM changes grid tariff rules"*, *"Sudden cable fault in the Flevopolder"*, *"Abolishment of the Salderingsregeling"*).