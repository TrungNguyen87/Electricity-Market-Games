# Level 4 Host Guide — *Master of the Grid*

> **Category:** Level-by-Level Guides · **Role:** Game Master (Host) · **Typical duration:** 15–18 minutes
> **Narrated Video:** [10 — Level 4: Master of the Grid](../../videos/03-levels/10-level-4-master-of-the-grid.mp4) · **Player Version:** [Level 4 Player Guide](./PLAYER_GUIDE.md)

---

## 1. Level Goal & Market Lesson
Level 4 brings **everything together** and adds the final twist: **The East–West Cable (`GOPACS`)**.
- **Core discovery:** Power cannot teleport. The grid has a physical transmission cable between the **☀️ Sunny East** and the **🏙️ Busy West** with maximum capacity $\max(2, \lceil 0.75 \times \text{households}\rceil)$ bricks per slot.
- **Why paired actions matter:** To relieve an overloaded cable without tilting the national 50 Hz frequency, **one side must soak up/curtail 1 brick AND the other side must inject 1 brick as a matching pair**.
- **Real-world concept (revealed on the story card):** *Grid Congestion Management & GOPACS Paired Redispatch*.

---

## 2. Weather Events in Level 4
1. **Known on Radar (`☀️ Afternoon`):** **Cloud bank over the solar fields** (`0.5×` solar). Shown in the Fix-It Bazaar.
2. **Secret Surprise (`🌆 Evening` — DO NOT SPOIL!):** **Wind drops to nothing in the evening** (`0×` wind). Hits in `LIVE`!

---

## 3. Phase-by-Phase Host Runbook

### Phase 1 · Briefing (`BRIEF`)
- **What is on screen:** The **East–West cable map** toy showing two regions connected by a brass cable.
- **What to say:**
  > *"Welcome to the finale: Level 4 — Master of the Grid! Every player now lives in either the East or the West. Power cannot teleport: if too many bricks try to cross the East–West cable at once, it overloads. Fix the cable with paired actions before it trips!"*
- **Action:** Press **▶ Start level**.

### Phase 2 · Plan → Market Clears → Fix-It Bazaar (`PLAN` → `CLEARING` → `INTRADAY`)
- All previous tools are active! Watch if East producers over-export to West households during cheap hours.
- **Note:** If **no slot** exceeds the cable capacity after clearing/bazaar, the game automatically skips `GOPACS` and jumps straight to `LIVE`. (With 2+ Households/Producers and normal solar/wind exports, East→West usually overloads in Afternoon/Morning/Night!)

### Phase 3 · Cable Crunch (`GOPACS` — default 40 s)
- **What is on screen:** The **East–West Map** showing each overloaded slot pill, the cable glowing red, live **GOPACS Bounty (€)** set by the Guardian, and **gold relief arcs** whenever an East + West pair completes!
- **What to say out loud:**
  > *"The East–West cable is glowing red! Power is jammed. Remember: it takes a PAIR — one person on the exporting side must soak up or curtail 1 brick, and one person on the importing side must inject 1 brick. Coordinate out loud: who is East, who is West?"*
- **How the Guardian Bounty & Robot Helpers work (Host secret):**
  - Default bounty is **€60** (range €10–€150).
  - At phase deadline, robot aggregators react based on the bounty:
    - **< €50:** Robots stay away completely — if humans don't pair up, the cable trips!
    - **€50 – €79:** Robots handle **half** of any remaining overload.
    - **≥ €80:** Robots handle **all** remaining overload (at high cost to the Guardian's treasury!).
  - **Ask the room:** *"Why did we need a pair — one soaking up on one side, one injecting on the other — instead of just turning off a plant on one side?"*
    - **Expected answer:** If you only turn down supply in the exporting region without injecting an equal brick in the importing region, total national supply drops below demand and knocks the **50.00 Hz** seesaw out of balance! Paired actions (*GOPACS redispatch*) keep the whole grid at **50.00 Hz** while reducing flow across the overloaded cable.
- **Action:** Press **⏭ Settle the grid** (or let timer/locks finish). Unresolved overloads **trip the cable** (exporting producers lose bricks, Guardian pays €50 per cut brick).

### Phase 4 · Live Grid (`LIVE`) & Results (`RESULTS`)
- Evening brings the secret wind lull (`0×` wind) — final test of spare gas, battery reserves, and Guardian pre-booking!
- **Debrief questions to ask (with expected answers):**
  - *"Guardian: how did you choose your GOPACS bounty? What happened if it was too low vs. too high?"*
    - **Expected answer:** Below **€50**, helper robots stay away so the cable trips unless humans coordinate every pair; from **€50–€79** robots cover half; from **€80** robots cover everything, but the Guardian pays the bounty **to both sides** of every pair (`2 × bounty` per brick) and risks exceeding the **€450** 3-star budget cap.
  - *"Looking back across Levels 1 to 4, how do the four markets fit together?"*
    - **Expected answer:** **1. Day-Ahead** sets the baseline schedule and clearing price; **2. Intraday (Fix-It Bazaar)** repairs known forecast errors before delivery; **3. GOPACS (Cable Crunch)** resolves regional bottlenecks via paired East/West actions; **4. Real-Time Balancing (50 Hz Live Grid)** handles last-second surprises to prevent blackouts.
- After the Level 4 curtain-pull story card, explore **📊 Load & Prices**, **⚖️ Price Settlement**, and **👤 Inspect Players**, then press **Final podium ▶** to reveal the overall **Stars + Euros Podium** across all 4 levels!
- **Celebrate & Rotate:** On the Final Podium, click **any player** (podium step, winner card, or list chip) or **👤 Inspect Players** to review their last game. Want another round? Press **↺ Back to lobby** (keeps everyone connected, clears scores, and lets you change roles or CPU counts!).
