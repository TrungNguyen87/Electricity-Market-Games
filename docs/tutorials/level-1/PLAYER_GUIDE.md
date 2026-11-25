# Level 1 Player Guide — *The Sunny Bargain*

> **Category:** Level-by-Level Guides · **Role:** All Players (🏠 Household · ⚡ Producer · 🛡️ Grid Guardian)
> **Narrated Video:** [07 — Level 1: The Sunny Bargain](../../videos/03-levels/07-level-1-sunny-bargain.mp4) · **Host Version:** [Level 1 Host Guide](./HOST_GUIDE.md)

---

## What Happens in Level 1
Only **one market** exists today: the **Daily Price Auction**. The weather forecast is 100% accurate — no clouds, no surprises. Everyone plans the four slots of the day (🌙 Night · 🌅 Morning · ☀️ Afternoon · 🌆 Evening) at the same time, and prices update live on your phone and on the big screen.

Find your role below!

---

## 🏠 Smart Household — Level 1 Instructions

### Your Goal
Get the **lowest possible electricity bill** compared to your "old evening habit", without blowing your home's fuse.

### Step-by-Step Controls
1. **Check the four time tabs** (`🌙 Night`, `🌅 Morning`, `☀️ Afternoon`, `🌆 Evening`). Each tab shows its live price badge (`▼ cheap`, `◆ medium`, `▲ dear`) and a 3-light fuse indicator.
2. **Remember your base load:** Your house (lights, fridge, cooking) always uses **1 brick** in every slot. You cannot switch it off.
3. **Move your Electric Car (🚗):**
   - Your car needs **2 charges** per day, **at most 1 per slot**.
   - Tap a cheap tab (often `☀️ Afternoon` or `🌅 Morning`), tap the **Car**, and pick which existing charge you want to move there.
4. **Move your Washing Machine (🧺):**
   - Needs **1 slot** per day. Tap the washer in the cheap slot you want.
5. **Use your Home Battery (🔋):**
   - Holds **2 bricks** and **starts the day full (2/2)**.
   - On the expensive slot (usually `🌆 Evening`), flip the battery switch to **↑ Discharge** so the house uses stored energy instead of buying expensive grid bricks.
   - Tip: If a slot is **€0**, you can even charge (`↓ Charge`) if the battery isn't full yet!
6. **Watch the Meterkast (Fuse Box):**
   - Your fuse limit is **3 bricks per slot** (`🟢 SAFE 0–2`, `🟡 MAX 3`, `🔴 OVERLOAD 4+`).
   - If you stack `Home (1) + EV (1) + Washer (1) + Battery Charge (1) = 4`, the fuse **CLACK!** trips (`4/3`) and cancels your battery charge.
7. **Try HEMS Autopilot (Optional):**
   - Pick **Price-Reactive**, **Max Self-Consumption**, or **Grid Trader** to auto-arrange your day. Watch out: if too many neighbours run *Price-Reactive*, a bubble warns you that everyone is piling into the same hour!
8. Tap **🔒 I'm done** when finished.

### Scoring & Stars
- **Bill:** $\sum (\text{grid bricks drawn in slot} \times \text{slot clearing price})$.
- ⭐ Save ≥ **10%** · ⭐⭐ Save ≥ **30%** · ⭐⭐⭐ Save ≥ **60%** vs. your old evening habit.

---

## ⚡ Power Producer — Level 1 Instructions

### Your Goal
Supply enough electricity bricks so the town never needs expensive **€100 imports**, while avoiding **€20 standby fees** on unused gas.

### Step-by-Step Controls
1. **Check your weather forecast strip:** Shows how much ☀️ Solar (€0) and 🌬️ Wind (€10) your fleet makes in each slot. These run automatically — you cannot turn them off.
2. **Commit 🔥 Gas (€90 per brick):**
   - Select each time tab and inspect the market status line underneath:
     - `⚠ Market still needs +N gas → imports at €100` → Pull the **brass gas lever** (or `+`) up! Missing gas triggers €100 imports for the whole town.
     - `Idle standby: N × €20` → You committed too much gas. Pull the lever down so you don't pay €20 per unused brick.
     - `✔ Covered` → Exact match!
   - **Shortcut:** Tap **Auto-fit gas** to snap gas to what the town currently needs, then watch the live screen in case Households change their plans before the timer ends!
3. Tap **🔒 Lock in my plan** when ready.

### Scoring & Stars
- **Revenue:** Every sold brick (including €0 solar and €10 wind!) is paid the **slot's clearing price** (the cost of the last brick needed).
- **Costs:** €10 per sold wind brick, €90 per sold gas brick, €20 per idle gas brick.
- ⭐ No imports needed in the town · ⭐⭐ And ≤ 2 idle gas bricks · ⭐⭐⭐ And positive profit!

---

## 🛡️ Grid Guardian — Level 1 Instructions

### Your Goal
In Level 1 the grid is calm — your job is **Peak Price Forecaster**. Predict which time slot will finish as the **most expensive** hour of the day.

### Step-by-Step Controls
1. Watch the four live slot cards and see where Households and Producers are moving bricks.
2. Don't assume `🌆 Evening` always wins! If Households move every EV into `☀️ Afternoon` and Producers don't cover it, another slot can spike.
3. Tap the slot you predict will be dearest to plant your forecast flag, then tap **🔒 Lock my forecast**. (You can unlock and change your guess anytime before planning closes.)

### Scoring & Stars
- ⭐⭐⭐ Exact match with the most expensive final slot (ties count!) · ⭐ Different slot · 0 stars if no slot selected.
