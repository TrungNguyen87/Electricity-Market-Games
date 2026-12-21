# Level 2 Host Guide — The Cloud Surprise

[Player guide](./PLAYER_GUIDE.md)

## The challenge

Players compete for the highest **euro result within their own role**, while protecting the grid. Stars are a separate safety and participation score. A shortage lowers frequency; a surplus raises it. If a slot **ends** at or beyond ±0.40 Hz, everybody pays a €100 blackout fine. Frequency is scaled by the number of households and CPUs and responds to supply and demand, not the clock.

Say: “Aim for three stars and first place in euros among players with your role. Helping can pay, but saving a resource or waiting for someone else may benefit you. Push the grid too far and everyone pays.”

## Choose a round

Select a preset in the lobby or Level 2 briefing. Rules lock when planning begins.

| Round | Rules | Dilemma |
|---|---|---|
| 1 — Safe vs. Selfish | Two shared-cost reserves; Night penalty and Evening battery | Spend now or save for later? |
| 2 — The Cash Grab | Round 1 plus overshoot and scarcity pay | Race for the better payment or avoid an overshoot? |
| 3 — Blind Poker | Round 2 plus hidden reserves | Can you trust what others say they have left? |

Round 1 is the default for a new room. **Advanced / Custom** exposes the five individual rules; changing one produces a custom combination.

## Run the day

1. **Briefing:** Explain the two goals. Each player gets a role-specific quick start on their phone.
2. **Planning and clearing:** HEMS prepares fuse-safe household schedules and commits spare gas; players do not edit the Level 2 plan. Review the market, then continue to LIVE. With auto-advance, the planning review lasts up to eight seconds.
3. **Night:** Unexpected wind creates a surplus. Producers can curtail their own surplus; households can move a future flexible load here or charge a battery if there is room. Each uncurtailed producer surplus brick costs that producer €40 under the Night rule; someone else absorbing the surplus does not cancel that individual penalty.
   - Say: “Wind gust! Producers, curtail your surplus or pay the Night penalty. Households, will you move load or charge if you have room?”
4. **Morning:** If initially balanced, the slot runs for **eight seconds**, even when auto-advance is off. An imbalanced Morning gets the normal live-slot duration. Say: “Check your resources and euro rank; Afternoon is next.”
5. **Afternoon:** The cloud removes solar output, normally causing a shortage. Households can inject battery power or move an eligible load later; producers can ramp committed spare gas. The Guardian can use backup.
   - Say: “Who will take the payout? Households, will you spend your battery now or keep it for Evening? Guardian, each shared backup costs the whole table.”
   - If needed, pause for discussion: “Who is stepping up?” Resume to let players act.
6. **Evening:** A household with battery energy and home load can use a brick at home, saving the actual Evening price. This reduces demand and can create or worsen a surplus. Ask: “Will you reduce your bill even if it pushes the grid long?”

Other live slots last at least 30 seconds; a higher live-slot setting gives more time. The host can pause, resume, extend or skip. A skip settles the current frequency and is blocked while a dispatch wave is pending.

## Money and dispatch

- **Round 1:** downward balancing pays €40; upward balancing pays the slot price plus €100. Gas uses €70 fuel per brick. Unused committed gas costs €20 standby per brick.
- **Rounds 2–3:** balancing pay depends on the deviation **when each action settles**: €40 below ±0.15 Hz, €90 from ±0.15 to below ±0.35 Hz, and €160 from ±0.35 Hz. Upward help also earns the slot price. As the grid recovers, the tier can fall; waiting alone does not raise it.
- The first eligible action opens a **2.5-second dispatch wave**. Players see that someone is acting, but not how many orders are queued. One action per player may join the wave. Actions settle in arrival order; excess balancing actions can cross 50 Hz, use their resource and earn no balancing payout. The slot is extended when necessary to finish the wave. Pausing freezes it.
- The Guardian has **two reserve bricks for the whole day** in the presets. Each costs €150, split across all participating players, including CPUs; rounding distributes indivisible euros. Co-Guardians share the same pool.
- Round 3 hides individual battery charge and gas commitments on the LIVE host view. Players can see their own resources; actions and totals can still reveal clues.
- Missing producer delivery costs the slot price plus €100 per missing brick. A blackout fine **stacks** on top; it does not replace that penalty.

## Results and next round

Read **What just happened?** before exploring the charts: it reports recorded Evening use, an overshoot, and shared backup where they occurred. Compare euro rankings within each role; interim standings can change when costs settle.

Households and producers receive one star for no blackouts, one for at least one paid live help action, and a bonus for both. The Guardian has separate safety and spending criteria. An unpaid overshoot is not a paid help action.

Use **Next Round / Escalate** on the results screen to start the next preset with the same roles. Each round is a fresh replay: its Level 2 result **replaces**, rather than adds to, the previous Level 2 result. After Round 3, continue to Level 3 or replay.

Debrief: “Who benefited from waiting? Who paid for backup? Did anyone's Evening saving or competing action make the grid harder to balance?”

CPU households and producers do not rescue the grid during Level 2 LIVE. A CPU Guardian uses the same reserve pool and conserves its limited reserves for a blackout threat.
