# Game review and redesign (December 2026)

Part 1 lists what was wrong and how it was found. Part 2 is the new design. The exact formulas are in [`ALGORITHMS.md`](./ALGORITHMS.md), the
real market behind the game is in [`DUTCH_MARKET_RESEARCH.md`](./DUTCH_MARKET_RESEARCH.md).

---

# Part 1 · What was wrong

Every item marked **measured** was reproduced by running the old engine. The others were found by playing the screens or reading the rules.

## 1.1 Level 1 · The Sunny Bargain

| # | Flaw | Evidence |
|---|---|---|
| 1.1 | **The autopilot (HEMS) works against its owner.** It looked at today's prices and ignored that moving three or four bricks changes those prices. | **Measured.** 2, 3 or 5 homes that all choose "Lowest bill" stay at €290. The next tap gives €450, then it flips back and forth forever. The best possible bill is about €20. |
| 1.2 | **"Compared with your old habit" was wrong.** The old habit was priced at the *current* prices, so it shrank when your own plan made power cheap. | **Measured.** A bill that did not change was shown as "+190% extra". |
| 1.3 | An empty part of the day showed €0, even where the first brick would cost €90. | **Measured.** It invited everybody into the evening. |
| 1.4 | Two of the three autopilot strategies did not do what their name said. "Max self-consumption" had no own solar power to consume and "Grid trader" never traded. | Read in the code. |
| 1.5 | Robot homes changed their plan every 3.5 seconds, with the same short-sighted logic, so prices kept jumping for no visible reason. | Read in the code. |
| 1.6 | The Guardian only had to guess the most expensive part of the day, which was already on the screen. | Played. |

## 1.2 Level 2 · The Cloud Surprise

| # | Flaw | Evidence |
|---|---|---|
| 2.1 | **The solar producer was fined €1,140 whatever they did.** | **Measured** with 3 homes and 2 producers. Doing nothing: −€780 in total. Helping: −€400. Perfect teamwork, grid back at 50 Hz: still −€540, *with three stars*. |
| 2.2 | Repairing your own shortage did not lower your own fine. The repair counted as help for "the grid", the fine stayed. | **Measured.** |
| 2.3 | Who got the fine depended on the order in which people joined. Even seats got solar (hit by the storm), odd seats got wind. | **Measured.** |
| 2.4 | The wind producer paid for *too much* wind, under the title "Fines for missing bricks". | Seen on the phone. |
| 2.5 | Idle gas the producer never chose cost another €120 to €160. | **Measured.** |
| 2.6 | Level 2 consisted of three "rounds" with five rule switches that the host had to understand. | Read in the code. |
| 2.7 | Five cards stood above the action button, so it was below the bottom of the screen. | Seen on a 390 × 844 phone. |

## 1.3 Levels 3 and 4

| # | Flaw | Evidence |
|---|---|---|
| 3.1 | In Level 3 only **one** part of the day ever had holes, always for the same producers. With 3 homes that is **one brick** to trade in the whole level. | **Measured** for 1 to 8 homes. |
| 3.2 | Homes and the other producers had nothing to do in Level 3. | Follows from 3.1. |
| 4.1 | In Level 4 the overload was almost always at Night and hardly depended on what players did. | **Measured.** |
| 4.2 | When the cable tripped, the exporting producers were cut off **and** fined for not delivering. The mistake was the grid operator's. | Read in the code. |
| 4.3 | Real names that should stay hidden until the reveal ("Intraday", "GOPACS") were visible while playing. | Seen on the phone. |

## 1.4 The whole game

| # | Flaw |
|---|---|
| G1 | **Redundancy.** Level 3 replayed Levels 1 and 2 before its own part began. Level 4 replayed Levels 1, 2 and 3. Most of the class time went into repeating old steps. |
| G2 | **Stars rewarded the wrong thing.** In Levels 3 and 4 a home's stars depended only on the day-ahead bill, not on trading or on helping the cable. |
| G3 | **Roles stayed vague.** Nothing told players who is *responsible* for a problem, who may *help*, and who *pays*. |
| G4 | The role guide covered the phone during play and explained four levels at once. |
| G5 | The Demo on the host screen used its own copy of the rules, which no longer matched the real game. |

---

# Part 2 · The new design

## 2.1 Principles

1. **One market per level, and no replays.** Each level starts where its market starts. What happened before is a ten-second recap.
2. **Four markets, four ways of trading.** The mechanism on screen is the mechanism of the real market:

| Level | Real market | How it works, in reality and in the game |
|---|---|---|
| 1 · The Sunny Bargain | Day-ahead, dynamic prices | One auction for the whole day. The last brick needed sets the price for everybody. |
| 2 · The Broken Promise | Balancing and imbalance | The price climbs until enough helpers join. Whoever broke a promise pays the helpers. |
| 3 · The Fix-It Shop | Intraday | Non-stop trading, first come first served, until the gate closes. |
| 4 · The Full Cable | Congestion management | Secret offers that count only on the right side of the cable, always bought in pairs. |

3. **Three questions are answered on every screen: who is responsible, who can help, who pays?**
4. **No unavoidable penalties.** Every cost is announced before it happens, has a named cause and comes with a way to avoid it.
5. **Every role has a real decision in every level.**
6. **Fair by design.** Every producer gets the same set of good and bad surprises, in a different order.
7. **The same simple numbers everywhere**, so that players can calculate in their heads:

| Thing | Value |
|---|---|
| A brick in your home battery | worth €40 to you |
| Start your own gas plant | €70 per brick |
| Emergency power | €200 per brick |

## 2.2 Level 1 · The Sunny Bargain

**Steps:** Briefing → Plan the day (90 s) → The market clears → Day over.

What stays: planning the car, the laundry and the battery with live prices, the fuse of 3 bricks, the gas lever.

What changes:

* **The autopilot works.** It runs on the server, counts its own effect on the price, moves one home at a time and only when that saves money. It
  explains each move ("Moved the car to the night. Bill €290 → €40"). It has two strategies: **Lowest bill** and **Battery only**
  (you plan the car and the laundry, the autopilot runs the battery).
* **Plan first, automate later.** The autopilot unlocks after two moves of your own, or after 30 seconds.
* **"Old habit" is a fixed number**: the bill if the whole town had kept its old evening habit (€290).
* **An empty part of the day shows the price of the first brick**, not €0.
* **The Guardian plants a public warning flag**: "Busy here, please move". The Guardian may not touch anybody's plan. Stars depend on how flat the
  day becomes. If everybody listens, the warned peak never happens, and that is the success.

## 2.3 Level 2 · The Broken Promise

**Steps:** Briefing → Yesterday's auction (recap) → Live, four parts of the day of about 35 s → Day over.

Every producer promised the same amount in every part of the day. During the day each producer gets the same four surprises in a different
order: one big shortage, one smaller shortage, one big surplus and one small surplus.

Each part of the day has three clear steps:

1. **Fix it yourself (10 s).** Producers see "You promised 4, you make 2, **2 missing**". They may start their own gas plant (€70 per brick, limited) or
   switch off a surplus for free.
2. **Help wanted (up to 20 s).** The Guardian calls for help and the price climbs in steps of €20. Homes give or take battery power, pause or start the
   car, producers sell spare gas. First come, first served. **The price of the last helper counts for everybody.** The Guardian can raise the
   price faster, or use the limited emergency power (€200).
3. **The bill (8 s).** Everybody sees one receipt: who was short, who helped, what the price was, who paid whom, and what would have been cheaper.

The money rule fits in one sentence: **missing bricks pay the help price, helping bricks receive it.** That includes a producer whose accidental
surplus helps the grid: same mistake, but it earns money. With too much power it works the other way round: the price falls, below zero if it has to.

## 2.4 Level 3 · The Fix-It Shop

**Steps:** Briefing → Yesterday's auction (recap) → Trading, about 2 minutes → Day over.

The same kind of surprises, but now the news comes **before** delivery and everybody can trade.

* **Four gates close one after the other**: Night, Morning, Afternoon, Evening. After a gate closes nothing can be changed for that part of the day.
* **Fresh news after every gate.** A hole can grow, shrink or turn into a surplus. Buy now, or wait?
* **One open board with offers and requests.** The best price goes first, and the first to tap gets the deal.
* A brick still missing at the gate costs **€160**. A spare brick nobody bought is worth **€0**.
* A robot shop always sells at €120, so a hole can always be repaired. Own gas costs €70.
* **Homes are traders**: buy cheap surplus, store it, sell it when it is scarce.
* **The Guardian buys insurance.** Four sealed envelopes hold 0, 1, 2 and 3 lost bricks, one for each part of the day. Booking emergency power early costs
  €40 per brick, needing it unbooked costs €200. Every opened envelope makes the rest easier to predict.

## 2.5 Level 4 · The Full Cable

**Steps:** Briefing → Yesterday's auction with the map (recap) → three cable rounds of about 45 s → Day over.

The country is in balance, but the cable between East and West is too small for the plan. In the afternoon the sun in the East pushes power to the West.
At night offshore wind that lands in the West pushes power to the East. So everybody is on both sides once.

1. **Name your price (20 s).** Players on the side with too much power can use more or produce less. Players on the other side can use less or produce
   more. Each player sees their own cost and writes a secret offer.
2. **The Guardian buys pairs (15 s)**: always one brick on each side, cheapest first. The Guardian can say "Too expensive!" once, after which everybody may
   lower their offer. The Guardian also decides **how many** pairs: in one of the three rounds the cable will be one brick fuller than forecast.
3. **The test.** The power flows. Enough pairs: the cable holds. Too few: it trips, which costs the *Guardian* €200 and a star. Producers are never fined for a
   full cable.

Chosen players are paid exactly what they asked. Profit = your offer − your own cost.

## 2.6 Who does what

| Role in the game | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| 🏠 Household | Chooses *when* to use power | Sells quick help from battery and car | Trades with the battery | Sells help on its side of the cable |
| ⚡ Producer | Decides how much gas to offer | **Responsible for the promise**, pays when it breaks | **Responsible for the promise**, repairs it by trading | Sells help on its side of the cable |
| 🛡️ Guardian | Warns the town about the peak | **Responsible for 50 Hz**, buys help, owns no power plant | Books emergency power | **Responsible for the cable**, buys pairs |

After each level the reveal shows the same table with the real names.

## 2.7 Robots and small groups

Robots fill empty roles, so the game works from 1 to 30 players. From Level 2 on there are at least two homes and two producers, and robots keep the
two groups in proportion. Robots act a little later than people, so that a human can always be first.

## 2.8 Stars

Stars reward the skill of the level. All limits come from simulations in which careless, sensible and very good players were compared (see
`ALGORITHMS.md`): a careless player gets 0 or 1 star, a sensible player 2, a very good player 3.

| | ★ | ★★ | ★★★ |
|---|---|---|---|
| Level 1 | *to be filled in after calibration* | | |

## 2.9 Kept on purpose

The board-game look, the 50 Hz seesaw, robots, late joining, replaying or jumping to a level, one phone per player without installing anything, and no market
jargon until the reveal after each level.
