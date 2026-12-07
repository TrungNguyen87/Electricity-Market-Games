# Level 2 Host Guide — *The Cloud Surprise*

> **Category:** Level-by-Level Guides · **Role:** Game Master (Host) · **Typical duration:** 12–15 minutes
> **Narrated Video:** [08 — Level 2: The Cloud Surprise](../../videos/03-levels/08-level-2-cloud-surprise.mp4) · **Player Version:** [Level 2 Player Guide](./PLAYER_GUIDE.md)

---

## 1. Level Goal & Market Lesson
Level 2 adds **one major twist**: **Real-time delivery on the 50 Hz Live Grid (`LIVE`)**.
- **Core discovery:** Perfect forecasts don't survive real weather. When clouds or wind gusts hit *after* the market has closed, supply and demand go out of balance. Frequency drifts away from **50.00 Hz**; if it hits **±0.40 Hz**, a **blackout fines EVERYBODY €100**.
- **Real-world concept (revealed on the story card):** *Real-Time Balancing & Imbalance Settlement* (TenneT's 50 Hz control, FCR/aFRR reserves, active balancing help vs. imbalance penalties).

---

## 2. Secret Weather Events (DO NOT SPOIL DURING PLANNING!)
In Level 2, **neither event is announced beforehand**:
1. **🌙 Night:** **Wind gust** (`1.5×` wind output) → grid runs **LONG** (too much supply, frequency rises above 50 Hz).
2. **☀️ Afternoon:** **Storm cloud** (`0.34×` solar output) → grid runs **SHORT** (not enough supply, frequency drops sharply below 50 Hz).

> **Host Tip:** Keep both weather surprises secret during the `PLAN` phase! Let players experience why keeping *some* spare gas and battery capacity matters.

---

## 3. Phase-by-Phase Host Runbook

### Phase 1 · Briefing (`BRIEF`)
- **What is on screen:** The **brass seesaw & 50 Hz dial** toy.
- **What to say:**
  > *"Welcome to Level 2: The Cloud Surprise. Once the market clears, we now deliver power in real time across the four slots. If real weather differs from the forecast, the 50 Hz seesaw tilts! Keep the needle out of the red, or everybody gets fined €100."*
- **Action:** Press **▶ Start level**.

### Phase 2 · Plan & Market Clears (`PLAN` → `CLEARING`)
- Same controls as Level 1 (`90 s` planning → clear market).
- **Watch for:** Smart Producers may start committing 1–2 extra **spare gas** bricks (paying €20 standby) in case weather goes wrong; smart Households may keep 1–2 bricks in their battery instead of draining it all in Level 1's style. Don't force them yet — let them discover it!
- **Action:** After clearing, press **Continue ▶** to enter the **Live Grid**.

### Phase 3 · Live Grid (`LIVE` — 4 slots, 15 s each by default)
Each slot plays sequentially (`Night → Morning → Afternoon → Evening`). Calm/balanced slots end automatically in 4 seconds; imbalanced slots give players `15 s` (`liveSlotSec`) to react.

- **Slot 0 · Night (Wind Gust — Grid is LONG):**
  - The wind surges! The seesaw tilts toward Supply (> 50 Hz).
  - **Say out loud:** *"A surprise wind gust! We have too much power on the grid! Households: can you soak up a brick? Producers: can you turn down?"*
  - **Expected player action:** Producers tap **Curtail surplus −1** and Households (if battery has room) tap **Soak up 1 brick** to earn **€40** each and bring frequency back toward **50.00 Hz** (or Guardian taps **DOWNWARD ABSORB** at **€150** if needed).
- **Slot 1 · Morning (Balanced):**
  - Usually finishes calmly in ~4 seconds.
- **Slot 2 · Afternoon (Storm Cloud — Grid is SHORT — THE CLIMAX):**
  - Solar crashes! The seesaw slams down, the needle drops toward **49.60 Hz**, and the alarm state triggers.
  - **Say out loud:** *"Storm cloud over the solar fields! Look at the needle dropping! Who has spare gas or battery power to inject? Guardian, watch the needle!"*
  - **Expected player action:** Households with stored battery bricks tap **Inject 1 brick** and Producers with committed spare gas tap **Ramp up gas +1** (earning **`slot price + €100`**). If the needle approaches **49.60 Hz**, the Guardian taps **UPWARD RESERVE (+1)** at **€150** until **50.00 Hz** is restored.
  - **Read the news tape aloud** as helper badges fly onto the seesaw pans (*"Sanne discharged battery: +1 brick!"*).
  - If nobody acts and the needle approaches red (`49.60 Hz`), nudge the Guardian: *"Guardian — your reserve vault!"*
- **Slot 3 · Evening (Depends on day-ahead accuracy):**
  - Plays out the evening slot.
- **Host Controls During `LIVE`:**
  - **⏸ Pause / ▶ Resume:** Freezes the countdown if you want to explain what is happening on the seesaw.
  - **⏭ Skip this slot:** Immediately settles the current slot and moves on if it's already restored to 50.00 Hz.

### Phase 4 · Results & Story Card (`RESULTS`)
- **Debrief questions to ask (with expected answers):**
  - *"Why did keeping a spare brick in the battery or paying €20 gas standby turn into a jackpot during the storm?"*
    - **Expected answer:** Emergency help during a shortage pays **`slot price + €100`** per brick (e.g., €100+ in Afternoon), easily outweighing the **€20** gas standby cost or a small evening bill saving — and only *committed* spare gas or unspent battery bricks can respond in real time.
  - *"Who should pay for the backup reserve — the Producer whose solar went missing, or everybody?"*
    - **Expected answer:** In real electricity markets (*causer-pays / imbalance settlement*), Producers who deliver less than promised pay the imbalance penalty (**`price + €100`** per missing brick), which funds the payouts to helpers and reserves — *unless* the imbalance isn't fixed in time and causes a blackout, which hurts **everybody** (**€100** fine each).
  - If a blackout happened: *"Everyone paid €100. What could we have done differently?"*
    - **Expected answer:** Households should keep 1–2 battery bricks in reserve, Producers should commit a small amount of spare gas, and the Guardian should step in with **UPWARD RESERVE** before the dial hits **±0.40 Hz** (`49.60 / 50.40 Hz`).
- **Action:** Press **▶ Level 3** (or **↺ Replay level** if the group wants another shot with their newfound strategy!).

---

## 4. Timing, Charts & Replay Notes
- **Results & Charts:** After the curtain-pull card, use **📊 Load & Prices**, **⚖️ Price Settlement**, and **👤 Inspect Players** to show which Households saved battery bricks for the storm and which Producers committed spare gas.
- **Replay:** Use **↺ Replay level** (same roles) or **🎭 Pick roles** (back to lobby) if the room wants a second attempt.
- **CPUs:** If the room has **no human Guardian**, the **🤖 Grid Bot** automatically activates reserve at ~45% of the slot timer (faster on **Hard**). For the most exciting Level 2 experience, put at least 1 human in the Guardian seat (or set `liveSlotSec` to `20–25 s` for larger groups).
