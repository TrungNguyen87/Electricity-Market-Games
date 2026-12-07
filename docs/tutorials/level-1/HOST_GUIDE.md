# Level 1 Host Guide — *The Sunny Bargain*

> **Category:** Level-by-Level Guides · **Role:** Game Master (Host) · **Typical duration:** 10–12 minutes
> **Narrated Video:** [07 — Level 1: The Sunny Bargain](../../videos/03-levels/07-level-1-sunny-bargain.mp4) · **Player Version:** [Level 1 Player Guide](./PLAYER_GUIDE.md)

---

## 1. Level Goal & Market Lesson
Level 1 introduces **only one market**: the daily price auction.
- **Core discovery:** The cheapest energy bricks fill each time slot first (☀️ Solar €0 → 🌬️ Wind €10 → 🔥 Gas €90 → 🚢 Imports €100). The **last brick needed** sets the price for **everyone** in that slot.
- **Real-world concept (revealed on the story card at the end):** *Day-Ahead Auction (EPEX Spot)* & *Merit-Order Pricing*, plus *Smart-Home Herding* when multiple automated homes chase the exact same cheap hour.

---

## 2. Lobby Setup Before Starting
1. **Recommended mix:** Aim for roughly **3 Households : 3 Producers : 1 Guardian**.
   - *Level 1 note:* In Level 1, the **Grid Guardian** only predicts the peak-price hour (observer role). Recommend that players who want active controls pick **Household** or **Producer** in Level 1 (or use the 1-tap switch button on their phone!), and switch into Guardian for Levels 2–4 — or use **🎭 Pick roles** after Level 1.
2. **Using CPUs & Difficulty:** Use **🤖 CPU −/+** on each role card to add CPUs, and pick **CPU AI** (`Easy` / `Normal` / `Hard`). On **Hard**, CPUs actively shift loads to the cheapest slots and match gas tightly.
3. **Adaptive Scaling:** Prices and renewable/gas supply automatically scale with the number of Households — so if everyone shifts into the same cheap hour, it fills up and spikes to **€90**!
4. **Recommended Level 1 timer:** Set **Planning** to `90 s`. **Auto-advance** is **unchecked by default** so you stay in control of classroom pacing.
5. **Explain roles live (optional):** Press **🎭 Demo Roles** in the lobby to open the interactive phone simulator on the projector and show Household, Producer, and Guardian controls before starting.
6. Press **▶ START GAME** to land on the Level 1 Briefing.

---

## 3. Phase-by-Phase Host Runbook

### Phase 1 · Briefing (`BRIEF`)
- **What is on screen:** The glass-tower toy preview + your **Game Master Card** on the right.
- **What to say:**
  > *"Welcome to Level 1: The Sunny Bargain. Only one market exists today: the daily price auction. Look at the weather forecast — it is perfect, with no surprises. Read your mission card on your phone, and we will start planning in a moment."*
- **Action:** Wait ~20–30 seconds for everyone to read their role card, then press **▶ Start level**.

### Phase 2 · Plan the Day (`PLAN` — default 90 s)
- **What happens:** Everyone plans simultaneously. Watch the **four glass towers** (Night 🌙, Morning 🌅, Afternoon ☀️, Evening 🌆) in the center of the host screen.
- **Watch for:**
  - Households initially start with the "old evening habit" (EV + laundry in the Evening), pushing Evening to €90 gas or €100 red imports.
  - As Households move loads into the Afternoon, watch the Evening price drop and the Afternoon tower rise!
- **Questions to ask out loud mid-round (with expected answers):**
  - *"Look at the Evening tower — why is it orange/red? Who is charging their car in the evening?"*
    - **Expected answer:** There is no solar power in the evening (`0` sun) and very little wind, so when multiple Households charge their EVs and run laundry in the evening, demand exceeds renewables and pushes the market into expensive **🔥 Gas (€90)** or **🚢 Imports (€100)**.
  - *"Households: what happens to the Afternoon price if **everybody** moves their car and laundry there at the same time?"*
    - **Expected answer:** If too many Households (or *Price-Reactive* HEMS autopilots) pile into the Afternoon at once, they use up all the free **☀️ Solar (€0)** and **🌬️ Wind (€10)** bricks and force Gas (€90) to turn on — so the "cheap" Afternoon stops being cheap!
  - *"Producers: do you see red import bricks at the top of any tower? Have you committed enough gas?"*
    - **Expected answer:** Red import bricks mean Producers didn't commit enough gas to cover demand, pushing the whole town's price to **€100** (and costing Producers their star). Pulling the gas lever up to match demand removes the red imports and drops the price to **€90** (or lower if demand shifts).
- **Controls to use:**
  - **+30 s** if players are still experimenting with HEMS autopilot or the Meterkast fuse.
  - **⏸ Pause** if someone asks a rule question or needs help reconnecting.
  - Watch the bottom row of meeples: a 🔒 icon means that player has locked in.
- **Action:** Press **⏭ Close planning & clear market** (or let Auto-advance trigger when all players lock in / timer hits zero).

### Phase 3 · Market Clears (`CLEARING`)
- **What happens:** Bricks pour into the four glass towers from cheapest to dearest, a white demand waterline drops onto each tower, and price tags flip. A crown marks the dearest slot.
- **What to say:**
  > *"Watch the bricks pour in! Solar at €0 goes in first, then wind at €10, then gas at €90. The last brick we need sets the price for **everybody** in that hour!"*
- **Questions to ask (with expected answers):**
  - *"Did only the person who caused the last brick pay €90, or did **every** household in that hour pay €90?"*
    - **Expected answer:** **Everybody** buying in that hour paid €90! In a uniform clearing-price (merit-order) auction, the **last brick needed** sets one single price for all buyers and sellers in that slot.
  - *"Producers: if solar costs €0 to run, why did your solar bricks earn €90 when gas set the price?"*
    - **Expected answer:** Every accepted seller receives the same clearing price (`€90`), regardless of fuel cost. That extra margin (*inframarginal rent*) is how solar and wind farms pay back their upfront construction costs when they run for €0–€10.
- **If the room blinked and missed it:** Press **▶ Replay clearing** to pour the bricks again.
- **Want to re-run this level?** Press **↺ Replay level** (same roles) or **🎭 Pick roles** (back to lobby to swap roles) right from the Market Cleared screen.
- **Action:** When discussion winds down, press **Continue ▶**.

### Phase 4 · Results, Charts & Player Inspector (`RESULTS`)
- **What happens:** A **curtain-pull story card** pops up showing what happened in your actual room (e.g., whether people piled into the Afternoon, whether imports occurred, and how much households saved).
- **Explore the 3 Results Tabs:**
  - **🏆 Scores:** Role columns & overall ranking. Click **any player row** (or **👤 Inspect Players**) to open their exact phone plan, fuse trips, and bill breakdown on the big screen!
  - **📊 Load & Prices:** Visualizes **Old Habit Demand vs. Actual Demand** and **Price Change** per slot (highlighting crowding spikes).
  - **⚖️ Price Settlement:** Shows the **Merit-Order Staircase** (`☀️ Solar → 🌬️ Wind → 🔥 Gas → 🚢 Import`) and the exact **Uniform Clearing Price** line for each slot.
- **What to say:** Read the headline aloud and ask: *"What surprised you most in round one?"*
  - **Expected answers to listen for:**
    - One extra car or laundry load can jump a whole slot from **€0/€10** to **€90** for everyone.
    - If everyone chases the same cheap solar hour (*herding*), it can stop being cheap.
    - Discharging the home battery in the Evening saves **€90–€100** per brick without touching the fuse.
    - Stacking Home + EV + Laundry + Battery Charge (`4/3`) trips the Meterkast fuse, darkens the house, and cancels the charge.
- **Action:** Press **▶ Level 2** when ready for *The Cloud Surprise*, or **↺ Replay level** / **🎭 Pick roles** if the group wants another round.

---

## 4. Common Classroom Snags
- **"A Household says their battery charge vanished!"** → They put EV + Laundry + Battery Charge in the same hour (4 bricks on a 3-brick fuse). Point out it is not a bug — the Meterkast tripped!
- **"A Producer says they have no solar or wind!"** → Normal: solar and wind are split across Producers, while every Producer owns gas.
- **"Every tower is green/cheap or every tower has red imports!"** → Great teaching moment! Press **↺ Replay level** after debriefing so players try coordinating out loud on attempt #2.
