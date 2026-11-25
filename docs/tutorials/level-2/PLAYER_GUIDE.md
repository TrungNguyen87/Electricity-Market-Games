# Level 2 Player Guide — *The Cloud Surprise*

> **Category:** Level-by-Level Guides · **Role:** All Players (🏠 Household · ⚡ Producer · 🛡️ Grid Guardian)
> **Narrated Video:** [08 — Level 2: The Cloud Surprise](../../videos/03-levels/08-level-2-cloud-surprise.mp4) · **Host Version:** [Level 2 Host Guide](./HOST_GUIDE.md)

---

## What's New in Level 2
After the day-ahead market clears, the day plays out in **real time** (`LIVE` phase, one slot at a time). Real weather can differ from the forecast!
- Each missing or extra brick moves national grid frequency away from **50.00 Hz** (by `0.20 Hz ÷ number of households`).
- **Warning zone:** ±0.15 Hz (49.85 or 50.15 Hz).
- **Blackout:** ±0.40 Hz (49.60 or 50.40 Hz) → **EVERY player in the room pays a €100 fine** for that slot!

---

## 🏠 Smart Household — Level 2 Instructions

### Planning Strategy (`PLAN`)
- Don't empty your battery completely during planning just to save a few euros!
- **Keep 1–2 bricks stored** in your battery (and leave room in your battery if you might need to *soak up* surplus wind at night).
- Why? Helping the live grid pays **much more** than saving on your evening bill.

### Live Grid Controls (`LIVE`)
When a slot is out of balance, a giant action button appears on your phone:
- **When the grid is SHORT (< 50 Hz):** Tap **⚡ Inject 1 brick to the grid** (discharges 1 stored battery brick).
  - **Payout:** You earn **`slot price + €100`**! (If the Afternoon price was €0, you earn €100; if €90, you earn €190!)
- **When the grid is LONG (> 50 Hz):** Tap **⚡ Soak up 1 brick** (charges your battery by 1 brick, as long as your battery isn't full and your fuse allows it).
  - **Payout:** You earn **€40** AND get a free brick in your battery!
- **Be fast:** First players to tap get paid until the grid returns to 50.00 Hz!

### Common Mistake
Draining your battery to `0/2` during planning, leaving you unable to earn €100+ payouts during the Afternoon storm!

---

## ⚡ Power Producer — Level 2 Instructions

### Planning Strategy (`PLAN`)
- If a storm cloud hits your solar park after clearing, you still owe the bricks you promised!
- **Imbalance penalty if you are SHORT:** You pay **`slot price + €100`** for every missing brick!
- **Surplus payout if you are LONG:** You only get **`slot price − €60`** (minimum €0) for extra unexpected wind.
- **Pro tip:** Commit **1 or 2 extra spare gas bricks** above exact demand in key slots. It costs €20 standby if unused, **but only committed spare gas can ramp up during the live grid!**

### Live Grid Controls (`LIVE`)
- **When the grid is SHORT (< 50 Hz):** Tap **🔥 Ramp up gas +1** (uses your committed spare gas).
  - **Earnings:** Paid **`slot price + €100`** minus €90 fuel cost (and saves the grid from blackout!).
- **When the grid is LONG (> 50 Hz):** Tap **🌬️ Curtail surplus −1** (turns down excess wind/solar).
  - **Earnings:** Paid **€40** flat regulation payment!

### Stars (Level 2+)
⭐ No imports · ⭐⭐ And ≤ 2 idle gas · ⭐⭐⭐ And imbalance fees ≤ 5% of your revenue.

---

## 🛡️ Grid Guardian — Level 2 Instructions

### Your New Role: Last Line of Defense
You operate the **Spinning Reserve Vault** on your control desk.

### Live Grid Controls (`LIVE`)
1. Watch the **System Frequency dial** and the **brass seesaw**:
   - **🟢 Safe:** 49.85 – 50.15 Hz
   - **🟡 Warning:** ±0.15 Hz
   - **🔴 Blackout:** ±0.40 Hz (costs everyone €100!)
2. **Wait a few seconds first!** Let Households (battery) and Producers (spare gas / curtail) try to fix the imbalance — they get paid and save your budget.
3. If the needle keeps drifting toward red and nobody is helping:
   - Grid **short** (< 50 Hz) → Tap **UPWARD RESERVE (+1)**.
   - Grid **long** (> 50 Hz) → Tap **DOWNWARD ABSORB (−1)**.
4. **Cost:** Every live reserve press costs **€150** from your treasury (up to `⌈1.5 × households⌉` uses per slot). Stop pressing as soon as the dial reaches green (`50.00 Hz restored!`).

### Stars (Level 2+)
⭐ 0 blackouts · ⭐⭐ And every slot finished within **±0.15 Hz** · ⭐⭐⭐ And total treasury spent **≤ €450**!
