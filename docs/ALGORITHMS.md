# The algorithms of GridLock Live

Every calculation in the game, in the order in which you meet it: what it decides, how it works, an example, and why it works this way.

* All numbers live in one file: [`gridlock-live/server/rules.js`](../gridlock-live/server/rules.js). Change a number there and the whole game follows.
  Some texts on the phones repeat a number; `npm test` tells you when such a text no longer matches.
* The server decides everything. Phones only show the result and send what a player taps.
* All money is whole euros, so everybody can check every sum in their head.
* The real market behind each part is in [`DUTCH_MARKET_RESEARCH.md`](./DUTCH_MARKET_RESEARCH.md). What was wrong before, and what changed, is in
  [`GAME_REVIEW_AND_REDESIGN.md`](./GAME_REVIEW_AND_REDESIGN.md).

## Contents

| | Algorithm | It decides | Code (`gridlock-live/server/`) |
|---|---|---|---|
| **1** | [The model](#1-the-model) | Bricks, parts of the day, group size, dice, clock | `rules.js`, `random.js`, `engine.js` |
| **2** | **Level 1 · The Sunny Bargain** | | |
| 2.1 | [Weather](#21-weather-how-many-cheap-bricks-are-there) | How much sun and wind there is | `market.js` · `fleetFor` |
| 2.2 | [The day of one home](#22-the-day-of-one-home-fuse-and-battery) | What a home takes from the street, the fuse, the battery | `market.js` · `householdPlan`, `fitBattery` |
| 2.3 | [The daily auction](#23-the-daily-auction) | One price per part of the day | `market.js` · `clearSlot`, `allocate` |
| 2.4 | [The old habit](#24-the-old-habit-the-yardstick) | What every bill is compared with | `results.js` · `habitOf` |
| 2.5 | [**The HEMS**](#25-the-hems) | The cheapest day for one home | `hems.js`, `engine.js` · `hemsTick` |
| 2.6 | [Gas and the equal share](#26-gas-and-the-equal-share) | How much gas a producer keeps ready | `engine.js` · `shareOf` |
| 2.7 | [The flag](#27-the-flag-of-the-guardian) | The grid fee of the Guardian | `engine.js` · `setFlag`, `watchFlag` |
| 2.8 | [The last twelve seconds](#28-the-last-twelve-seconds) | No nasty surprises at the end | `engine.js` · `changePlan` |
| **3** | **Level 2 · The Broken Promise** | | |
| 3.1 | [Fair surprises](#31-fair-surprises) | Who has too much or too little, and when | `market.js` · `dealSurprises` |
| 3.2 | [Price tags](#32-price-tags-of-the-homes) | What helping costs a home | `level2.js` · `dealTags` |
| 3.3 | [The three steps](#33-the-three-steps) | Own gas, help, bill | `level2.js` · `PromiseDay` |
| 3.4 | [**The bill of the producer**](#34-the-bill-of-the-producer) | Who pays what, and what would have been better | `level2.js` · `finalPrices`, `settle`, `judge` |
| 3.5 | [Emergency power and blackout](#35-emergency-power-and-blackout) | What happens when nobody helps | `level2.js` · `closeHelp` |
| **4** | **Level 3 · The Fix-It Shop** | | |
| 4.1 | [Forecast and reality](#41-forecast-and-reality) | News that changes your plan | `level3.js` · `forecasts` |
| 4.2 | [The board](#42-the-board-matching-offers-and-requests) | Who trades with whom, at which price | `level3.js` · `place`, `take`, `deal` |
| 4.3 | [The gate](#43-the-gate) | When it is too late | `level3.js` · `closeGate` |
| 4.4 | [The sealed envelopes](#44-the-sealed-envelopes) | What safety is worth | `level3.js` · `chance` |
| **5** | **Level 4 · The Full Cable** | | |
| 5.1 | [East, West and your own cost](#51-east-west-and-your-own-cost) | Who can help, and what it costs them | `level4.js` · `job` |
| 5.2 | [Pairs](#52-pairs-the-cheapest-first) | Which offers are bought | `level4.js` · `pairs`, `cheapest` |
| 5.3 | [The surprise brick](#53-the-surprise-brick-and-the-spare-pair) | Is a spare pair worth it? | `level4.js` · `risk` |
| **6** | [**The secret cards**](#6-the-secret-cards) | Playing fair, playing dirty, betting on the dark | `cards.js` |
| **7** | [Points, stars and money](#7-points-stars-and-money) | Who wins | `results.js`, `engine.js` · `bankResults` |
| **8** | [Robots](#8-robots) | What empty chairs do | all level files |
| **9** | [How everything was tested](#9-how-everything-was-tested) | | `gridlock-live/test/` |

---

# 1 The model

**One brick** is one unit of energy in one part of the day. **A day has four parts**: Night, Morning, Afternoon, Evening. There are three roles: homes,
producers and Grid Guardians.

## 1.1 The same prices everywhere

| Thing | Price | Constant |
|---|---|---|
| Solar brick in the auction | €0 | `COST.solar` |
| Wind brick in the auction | €10 | `COST.wind` |
| Gas brick in the auction | €90 | `COST.gas` |
| Imported brick, when not enough gas is ready | €100 | `COST.import` |
| Fuel for one gas brick, planned in time | €70 | `GAS_FUEL` |
| Starting your own gas in a hurry (Level 2) | €90 | `L2.gas` |
| Switching off your own plant (Level 2) | €50 | `L2.off` |
| Robot shop (Level 3) | €120 | `L3.shop` |
| Emergency power, or a brick missing at the gate | €200 | `EMERGENCY_PRICE` |
| One brick in a home battery at the end of Level 3 | €40 | `BATTERY_VALUE` |
| An average brick in yesterday's auction (Levels 2 and 3) | €40 | `NORMAL_PRICE` |
| The lights go out: everybody loses | €100 | `LIGHTS_OUT` |

## 1.2 Group size

The game has to work for one player and for a whole class. Two rules take care of that.

**Robots fill empty chairs** (`minHomes`, `minProducers`): at least 4 homes, at least 2 producers, at least one producer for every 5 homes, at least two homes for
every three producers, and at least one Guardian. Without a chosen role, new players are spread 6 : 3 : 1 over homes, producers and Guardians.

**Promises and surprises grow with the number of homes per producer** (`scaleOf`):

```
k       = max(1, 0.7 × homes ÷ producers)
promise = max(4, round(4 × k))        bricks that every producer sold, per part of the day
plant   = round(k ÷ 0.7)              bricks one producer can start (or switch off), per part of the day
```

With the normal mix of two homes per producer k = 1.4, the promise is 6 bricks and the plant can make 2. All plants together can make about as many bricks as there are
homes. So a class of 8 and a class of 30 face the same question: about 60% to 135% of the homes would be needed if no producer did anything.

## 1.3 Dice

All chance comes from one small random generator with a seed (mulberry32, `random.js`). The same seed gives exactly the same day. That makes every
situation repeatable in a test. Each level, each replay and the secret cards have their own seed, so:

* playing a level again brings a different day;
* the cards can never change the weather or the surprises of a level.

## 1.4 Clock

The game looks at the clock a few times per second (`tick`). Robots, the HEMS, price steps and closing gates all happen in a tick. A pause moves every planned moment by the
length of the pause. The host can stretch or shrink all times (*Speed*), and can press **Next** at any moment to finish the current step.

---

# 2 Level 1 · The Sunny Bargain

Two days with different weather. On day 1 everybody plans by hand. On day 2 the HEMS arrives.

## 2.1 Weather: how many cheap bricks are there?

`market.js` · `fleetFor(homes, weather)`

Every home brings its own share of sun and wind. The numbers per home (`WEATHER`):

| | Night | Morning | Afternoon | Evening |
|---|---|---|---|---|
| ☀️ Sunny: sun + wind | 0 + 2 | 1.2 + 0.8 | 2 + 0 | 0 + 0.35 |
| 💨 Grey and windy: sun + wind | 0 + 2.4 | 0 + 1.6 | 1 + 0 | 0 + 0.35 |

These are multiplied by the number of homes and rounded to whole bricks. For a town of 4 homes:

| Cheap bricks | Night | Morning | Afternoon | Evening | Together | Needed |
|---|---|---|---|---|---|---|
| ☀️ Sunny | 8 | 8 | 8 | 1 | 25 | 20 |
| 💨 Grey and windy | 10 | 6 | 4 | 1 | 21 | 20 |

**Why these numbers?** There are always just enough cheap bricks for the whole town, but never enough in *one* part of the day. If everybody runs to the same cheap
hour, it is not cheap any more. That is the lesson of the level. The new weather on day 2 makes yesterday's clever plan wrong, which is why a HEMS is useful.

Gas plants can always deliver 3 bricks per home in every part of the day. That is enough for the old habit.

## 2.2 The day of one home: fuse and battery

`market.js` · `householdPlan(plan)`

A home needs 7 bricks per day: 1 in every part of the day, 2 for the car and 1 for the laundry. The battery holds 2 bricks and starts full, so 5 bricks have to come from
the street.

For every part of the day, one after the other:

1. Use = 1 + car bricks + laundry brick.
2. Add what goes into the battery, or subtract what comes out of it. More than the battery can hold, more than is in it, or more than the home uses is not possible.
3. More than **3 bricks** from the street trips the fuse. The last change is cancelled, the plan of before stays, and the player has to switch the main switch back on. Until
   then the home takes no power.

`market.js` · `fitBattery(plan, last)`

**The last wish counts.** Suppose your battery helps with 1 brick in the Morning, and now you ask for 2 bricks in the Evening. Together that is 3, one too many. The game
then looks for the plan that is closest to all your wishes, in which the last one counts completely. So the Morning gives way. The search tries every smaller battery step
for every part of the day (at most 81 combinations) and stops following a path as soon as it is worse than the best one found. If two plans are equally close, the earlier
part of the day gives way, because evenings are expensive. If the last wish is impossible the phone says why: *"Your battery is too full for that. Use it earlier in the day first."*

## 2.3 The daily auction

`market.js` · `clearSlot(demand, offers)`

This is the real rule of the day-ahead market: **one price for everybody, set by the last brick that is needed**.

1. Put the offers in order: sun (€0), wind (€10), gas (€90).
2. Take bricks from the cheapest kind until everybody has what they need.
3. The kind of the last brick sets the price for *all* bricks in that part of the day.
4. Not enough bricks? Then the rest is imported, and the price is €100 for all.
5. Nobody uses power? Then the price is what the *first* brick would cost. An empty evening does not look free.

**Example.** Four homes with the old habit on a sunny day use 8, 4, 4 and 12 bricks. In the Evening 12 bricks are needed and there is 1 wind brick. So the other 11 come from gas, and
all 12 cost €90. Prices: €10, €0, €0, €90. The bill of one home: 2 × €10 + 1 × €0 + 1 × €0 + 3 × €90 = **€290**.

When more bricks of one kind are offered than needed, they are shared in proportion to what everybody offered (`allocate`). Broken parts are rounded with the *largest remainder* rule, so the
total is always exactly right.

## 2.4 The old habit: the yardstick

`results.js` · `habitOf`

Every bill is compared with one fixed number: the bill of a home that does everything in the evening, *in a town where everybody does that*. That is €290 on the sunny day and €300 on
the windy day, for every class size. It never changes while you plan. (In the old game the yardstick moved together with the prices, so the same bill could suddenly be "190% extra".)

## 2.5 The HEMS

`hems.js` · `bestDay`, and `engine.js` · `hemsTick`

A HEMS (Home Energy Management System) plans the car, the laundry and the battery for you. It arrives on day 2.

### What was wrong before

The old HEMS looked at the prices on the screen and moved 3 or 4 bricks to the cheapest hour. It forgot that its own bricks change the price. Measured with the old code:
a town with a bill of €290 per home went to €450 after one press, then back to €290, and so on, for ever. The best possible bill was about €20.

### What it does now

**Step 1: what would *my* bricks cost?** For every part of the day it calculates the price of 1, 2 and 3 own bricks, *with those bricks included*, while the other homes stay
where they are. An example with 4 homes on the windy day:

| | Night | Morning | Afternoon | Evening |
|---|---|---|---|---|
| Cheap bricks | 10 | 6 | 4 | 1 |
| Used by the other three homes | 7 | 4 | 4 | 0 |
| Price on the screen | €10 | €10 | **€0** | €10 |
| 1 brick of mine costs | €10 | €10 | **€90** | €10 |
| 2 bricks of mine cost | €20 | €20 | €180 | €180 |
| 3 bricks of mine cost | €30 | €270 | €270 | €270 |

The Afternoon *looks* free, but it is full: one brick more needs gas, and then it costs €90. Whoever jumps there with 3 bricks pays €300 for the day.

**Step 2: try every possible day.** There are 10 ways to place the car, 4 for the laundry and 625 for the battery, together 25,000 plans. Only 1,775 of them are safe for the fuse and
the battery. The HEMS calculates the bill of every safe plan and takes the lowest. In the example: car twice in the Night, laundry stays in the Evening, battery helps in the
Afternoon and the Evening. The bill goes from €390 to **€50**.

If plans have the same bill, it takes the one that is best for the neighbours, then the one with the fewest changes, then the one that uses the battery least.

**Step 3: one home at a time.** If all homes moved together they would all run to the same hour. So every 1.2 seconds only *one* home may move: the next one in the row that has something to gain. The
home after that sees the new situation. Game theory calls this *best response*.

**Step 4: calm down.** A change must save at least **€10, plus €5 for every move this home already made**. Without that rule two homes could keep swapping places. With it, moving gets
harder every time, so the town always comes to rest. In the last 4 seconds the HEMS does nothing, so producers can still react. When you switch the HEMS on it acts immediately, if it can save at least €1.

### The strategies

| Strategy | What the HEMS plans | Who uses it |
|---|---|---|
| **Lowest bill** (`bill`) | Car, laundry and battery | Players, and robot homes on day 2 |
| **Battery only** (`battery`) | Only the battery. You plan the car and the laundry, and after every change of yours the HEMS plans the battery again | Players |
| `loads` | Car and laundry, no battery | Robot homes on day 1 |

If you change something yourself, the HEMS switches off: you are the boss. (With *Battery only* that happens only when you touch the battery.)

### Why a choice can still look strange, and what the screen says

A good HEMS stays away from an hour that looks cheaper, because that hour is full. In a test with 3,600 situations this was *always* the reason when a HEMS did not use the cheapest hour. So now
the game shows it:

* under every price on the phone: *"3 left"*, *"full"*, *"gas"* or *"import"*;
* below the HEMS: *"Why not the Afternoon at €0? It is full: one more brick there makes it €90."*;
* on the big screen, under every bucket: *"2 cheap left"* or *"full: next €90"*.

### Does it work?

Measured in 150 games in which every player switches the HEMS on at the beginning of day 2 (25 games per class size, 1,700 homes together):

| Homes + producers + Guardians | Bill with yesterday's plan | Bill with the HEMS | Changes per home (most) | Last change after | Could any home still save something alone? |
|---|---|---|---|---|---|
| 1 + 0 + 0 (rest robots) | €380 | €88 | 1.6 (2) | 9 s | no |
| 3 + 2 + 1 | €353 | €41 | 1.1 (2) | 5 s | no |
| 6 + 3 + 1 | €340 | €40 | 1.0 (3) | 6 s | no |
| 12 + 6 + 2 | €371 | €40 | 1.0 (3) | 10 s | no |
| 18 + 9 + 3 | €397 | €40 | 1.0 (2) | 10 s | no |
| 28 + 1 + 1 | €408 | €40 | 1.0 (2) | 11 s | no |

No home was worse off with its HEMS. A separate test compares its choice with *every* possible plan in the real auction, in 60 random towns: it always finds the cheapest day. "Could any home still save something alone? No" means that the town is in a *Nash equilibrium*: nobody can do better by changing only their own plan.

*In real life* a HEMS gets the prices of tomorrow around 13:00 and cannot see what the neighbours will do. If thousands of HEMS all follow the same price they really do make a new peak. That is a
known problem, and one reason why grid operators want prices for the grid too.

### Loads that you did not place

When the time is up, a car or laundry without a place gets the cheapest safe place (`placeMissing`). The rest of your plan stays as it is, and the result tells you what was placed for you.

## 2.6 Gas and the equal share

`engine.js` · `shareOf`, `autoFit`, `recomputeBotGas`

A producer decides how many gas bricks are ready in every part of the day.

* A gas brick that is sold at €90 earns €20 (the fuel costs €70). At the import price of €100 it earns €30.
* A gas brick that is ready but not needed costs €20 (`STANDBY`).

The phone shows an **equal share**: the gas that is needed at this moment, divided by the number of producers. The remainder goes to the first producers, one brick each. If everybody offers the equal
share it is exactly enough. The button *My equal share in all four parts* fills it in, but the plans of the homes keep changing, so you have to look again.

Robot producers offer an equal share too, but they leave the remainder to people. If all producers are robots they offer exactly what is needed.

## 2.7 The flag of the Guardian

`engine.js` · `setFlag`, `watchFlag`, `robotFlag`

The Guardian cannot switch anybody off, but can put a flag on one part of the day: every brick there costs **€20 extra** (a grid fee, on top of the auction price). Every HEMS counts it, so a crowd moves away from the flag.

**Points:** the game measures which share of the planning time the flag was on the busiest part of the day. A part that is at least 90% as busy also counts. The first 9 seconds do not count.
A flag that works moves the crowd, so the Guardian has to keep looking.

With several Guardians each one has a day. If the Guardian on duty is away, another one may act.

## 2.8 The last twelve seconds

`engine.js` · `isQuiet`, `changePlan`

Without this rule somebody could move three bricks in the last second and make power expensive for the whole town, and nobody could react. So in the last 12 seconds a change is refused if it makes *any* price
higher. Changes that make nothing more expensive are always possible. The flag stays where it is.

---

# 3 Level 2 · The Broken Promise

Yesterday every producer sold the same number of bricks for every part of the day: the promise. Today the weather is different.

## 3.1 Fair surprises

`market.js` · `dealSurprises`, `level2.js` · `surprises`

**Every producer gets the same four surprises, in a different order.** With the normal mix they are +2, +1, −3 and −4 bricks. So nobody is unlucky: bad weather comes to everybody once.

At the same time the *whole country* should have one clear problem in every part of the day. There are four kinds:

| Kind | Bricks wrong, compared with the number of homes | What a producer should think |
|---|---|---|
| Mild shortage | about 60% | Starting gas is probably a waste |
| Medium shortage | about 90% | Depends on what the others do |
| Too much power | about 90% | Depends on what the others do |
| Storm (big shortage) | about 135% | Gas is badly needed |

The day in the first game is mild, medium, too much, storm. If you play the level again, the order changes.

**How the surprises are dealt.** There are 24 orders for four surprises. Start with a random order for every producer. Then, one producer after the other, try all 24 orders and keep the one that brings the
country closest to the goal. Repeat until nobody can improve. Do this from 24 random starts and take the best. (This is called *local search with restarts*.) "Closest" is the sum of the squared
differences, and a part of the day that goes in the wrong direction gets a very large penalty.

Example with 4 producers (8 homes):

| | Night | Morning | Afternoon | Evening |
|---|---|---|---|---|
| Producer 1 | +1 | −3 | +2 | −4 |
| Producer 2 | −3 | +2 | +1 | −4 |
| Producer 3 | +1 | −3 | +2 | −4 |
| Producer 4 | −4 | −3 | +2 | +1 |
| **Country** | **−5** | **−7** | **+7** | **−11** |

## 3.2 Price tags of the homes

`level2.js` · `dealTags`

One brick of help costs a home something: a cold house, a car that is not full. That is its **price tag**: €60, €80, €100 or €120 when power is missing, and €20, €40, €60 or €80 when there is too much.

Every home gets every price tag exactly once per day, and in every part of the day a quarter of the homes has each tag. This is done with a *Latin square* for every group of 4 homes: a 4 × 4 table in which
every number appears once in every row and once in every column. So nobody is lucky, and the Guardian always has the same kind of ladder to climb.

## 3.3 The three steps

Each part of the day has three steps. The Night is a practice round without a clock, unless the game runs by itself.

**Step 1 · Own plant (18 s).** All producers choose at the same time and in secret how many bricks they start (€90 each) or switch off (€50 each). The choices are shown when everybody has chosen, or when the time is up.

**Step 2 · Help (20 s).** What is still wrong has to be solved by homes. The price starts on the first step of the ladder. The Guardian moves it up, and every price stands for at least 2 seconds. A home
that joins gives (or takes) one brick. The step ends as soon as there is enough help.

If the Guardian does nothing for 10 seconds the price moves by itself. That is much too slow for a storm.

**Step 3 · The bill (12 s).** There is **one price**: the price at which the last helper joined. Every helper gets it, also those who joined earlier at a lower price. So joining early never costs you anything.

This is how the Dutch balancing market works too: one price for a period of 15 minutes, set by the last help that was needed.

## 3.4 The bill of the producer

`level2.js` · `finalPrices`, `settle`, `judge`

In the old game a producer got a fine whatever they did. The new rule is one sentence:

> **Who made the problem pays the help price. Who made it smaller receives the help price.**

| Your position | Country has too little | Country has too much |
|---|---|---|
| You are missing bricks | You **pay** the help price per brick | You **receive** the help price per brick |
| You have extra bricks | You **receive** the help price per brick | You **pay** the help price per brick |

On top of that comes what your own choice cost: €90 per brick started, €50 per brick switched off.

**Example: 4 bricks missing in a storm.** All possible choices, for every price at which the help can end:

| Help price ends at | Start 0 | Start 1 | Start 2 | Best |
|---|---|---|---|---|
| €60 | **−€240** | −€270 | −€300 | wait for help |
| €80 | **−€320** | −€330 | −€340 | wait for help |
| €100 | −€400 | −€390 | **−€380** | own gas |
| €120 | −€480 | −€450 | **−€420** | own gas |
| €120, and emergency power was needed (you pay €160) | −€640 | −€570 | **−€500** | own gas |

So there is always a better and a worse choice, and which one is best depends on **what the others do**. If many producers start gas, little help is needed and the price stays low: then waiting was smarter. If everybody
waits, the price goes through the roof. In game theory this is a *game of chicken* (or a volunteer's dilemma). The bill on the phone shows what every other choice would have cost.

**Points never depend on the weather.** A producer gets 100 points, minus 2 points for every euro per brick that the best choice would have saved. Three stars are possible with −4 bricks, and also with +2.

**And the money?** The bill starts with what you earned yesterday: 6 bricks × 4 parts × €40 = €960. The repairs are paid from that. A sensible producer keeps about €300 to €450 of it.

### Is there one choice that always wins?

No. Average points of one producer over 24 different days, 8 homes and 4 producers (the euros are what is left of the promise money):

| My strategy | Others: half start gas | Others: all wait | Others: all start | Others: robots |
|---|---|---|---|---|
| Always start my own gas | 62 points, €301 | **95**, €320 | 50, €323 | 67, €336 |
| Always wait for help | 81, €303 | 42, €103 | **95**, €460 | 84, €317 |
| Count first: how much is missing, how much help is there? | **95**, €387 | | | **88**, €370 |

The best strategy is to look at the size of the problem and to guess what the others do. That is what real traders do.

## 3.5 Emergency power and blackout

`level2.js` · `closeHelp`

If the time is up and there is still something wrong:

* **Too much power:** the Guardian switches off the rest by force, for €200 per brick. That always works.
* **Too little power:** the Guardian uses emergency power, €200 per brick. There is only a small amount for the *whole day*: 1.4 bricks per producer with the normal mix, and at least 2.
* **Nothing left?** Then the lights go out, and everybody in the country loses €100.

Producers on the wrong side pay for the emergency power together. Their price per brick becomes the average of everything that solved the problem:

```
pay = help price + (emergency bricks × (€200 − help price)) ÷ (all bricks on the wrong side)
```

Helpers still get the normal help price.

### How fast should the Guardian go?

The Guardian loses 2 points for every euro per brick above the cheapest possible help, 10 points every time the price had to move by itself, and 30 points for a blackout. "Cheapest possible" means: every home joins at its
own price tag. Measured with helpers who need 1.5 to 4.5 seconds to react (20 days per number; the four numbers are classes of 4 + 2, 8 + 4, 12 + 6 and 18 + 9):

| The Guardian moves the price every | Points |
|---|---|
| 2 seconds | 69 · 70 · 67 · 69 |
| 3 seconds | 80 · 80 · 80 · 79 |
| 3.5 seconds (the robot) | 88 · 87 · 85 · 87 |
| **4.5 seconds** | **99 · 97 · 96 · 98** |
| **6 seconds** | **98 · 99 · 100 · 99** |
| 8 seconds | 86 · 93 · 96 · 93, and some emergency power |
| never | 26 · 28 · 30 · 30, and a lot of emergency power |

Too fast is expensive, because people had no time to say yes at the lower price. Too slow costs emergency power.

---

# 4 Level 3 · The Fix-It Shop

The same kind of problem as in Level 2, but now everybody knows about it *before* it happens, and can trade until the gate closes.

## 4.1 Forecast and reality

`level3.js` · `forecasts`

Again every producer gets the same four surprises in a different order: +4, +1, −3 and −4 bricks with the normal mix. The country has too much in the Night and the Afternoon, and too little in the Morning and the Evening. So a
battery always has something to do.

The first forecast for the Afternoon and the Evening is **wrong**. For every producer one of them turns out better and the other one worse, by 2 bricks with the normal mix. The news comes when that part of the day is the next to close. Who repaired everything
early now has too much or too little. Who waited knows more, but has less time. That is the choice in the intraday market: *now, or wait for a better forecast?*

## 4.2 The board: matching offers and requests

`level3.js` · `place`, `take`, `deal`

There is one board per part of the day, with offers ("I sell one brick for €60") and requests ("I pay €40"). Prices are €20, €40, €60, €80 or €100. This is an *order book with price-time priority*, as on the real intraday market:

1. The best price goes first. At the same price, whoever came first goes first.
2. If a new card fits a card that is already on the board, there is a deal immediately, **at the price that was on the board first**.
   Example: Noor sells for €40. Bram asks for a brick and is willing to pay €60. Bram gets Noor's brick for €40.
3. If it does not fit, the card stays on the board, with at most 3 cards per player, per side and per part of the day.
4. If you take a price that is on the board, you never pay more than the price you saw. If somebody was faster, the phone says so.
5. The **robot shop** always sells a brick for €120. It never buys.

**You can only trade what you really have** (`whyNot`):

| Who | Can buy | Can sell |
|---|---|---|
| Producer | Only bricks that are missing | Extra bricks, and bricks that the own gas plant can still make (€70 per brick) |
| Home | As long as the battery stays at or below 2 bricks in every later part of the day | As long as the battery never goes below 0 later |
| Guardian | Up to 3 emergency bricks per part of the day | Nothing |

When something changes (news, a deal, own gas), cards that their owner cannot honour any more disappear automatically (`tidy`).

## 4.3 The gate

`level3.js` · `closeGate`

The four parts of the day close one after the other. The Night is for practice. After that two parts of the day are always open: the one that closes next, and the one after it. A gate closes every 38 seconds (the first real one gets 10 seconds extra).

* **12 seconds before the gate** it is too late to start a gas plant. Then only the board and the robot shop are left.
* **At the gate** a missing brick costs €200, and an extra brick is worth nothing.

A home starts with 1 brick in its battery. At the end of the day every brick more (or less) counts for €40.

**Points of a producer:** how much cheaper were you than somebody who repairs everything alone (own gas first, the robot shop for the rest)? With the normal mix, alone costs €640 for everybody. As cheap as alone: 40 points. 25% cheaper: 60. 50% cheaper: 80.

## 4.4 The sealed envelopes

`level3.js` · `chance`

After every gate something can break in the country. Four envelopes hold **0, 1, 2 and 3** lost bricks, one for every part of the day, in a random order. The Guardian buys emergency bricks on the board in advance, or pays €200 for every brick that turns out to be needed.

One more brick in advance is worth: *the chance that you need it × €200*. With every opened envelope the chance changes:

| Envelopes still closed | 1st brick | 2nd brick | 3rd brick |
|---|---|---|---|
| 0, 1, 2, 3 | 75% → €150 | 50% → €100 | 25% → €50 |
| 0, 1, 2 (the 3 is gone) | 67% → €133 | 33% → €67 | 0% → €0 |
| 1, 2, 3 (the 0 is gone) | 100% → €200 | 67% → €133 | 33% → €67 |
| 2, 3 | 100% → €200 | 100% → €200 | 50% → €100 |

So at the beginning even the robot shop (€120) is a good deal for the first brick, but €60 is too much for the third. The phone shows the chance, and the robot Guardian uses exactly this rule.

---

# 5 Level 4 · The Full Cable

The country is in balance, but the cable between East and West is too small. Three rounds.

## 5.1 East, West and your own cost

`level4.js` · `job`

Homes and producers are spread evenly over East and West. On the side with **too much** power you can help by using more or making less. On the other side you help by using less or making more. In the Afternoon the East has too much (sun), in the Night and
the Evening the West (wind at sea).

Helping costs you something: about **€20, €40 or €60**. Every player gets each of these three once, in a random order, plus or minus €5. So everybody has a cheap round and an expensive round.

## 5.2 Pairs: the cheapest first

`level4.js` · `pairs`, `cheapest`, `buy`

One brick *less* on the full side and one brick *more* on the other side together take one brick off the cable, and the country stays in balance. So the Guardian always buys **pairs**. That is how GOPACS works.

1. Everybody writes a secret offer (€0 to €200, in steps of €5).
2. Sort both sides, cheapest first (at the same price: who was first). The cheapest of the East and the cheapest of the West are pair 1, the second ones are pair 2, and so on.
3. A pair of players that asks more than **€160** together is not bought. A factory with a contract is cheaper then: it always helps, for €160 per pair. So nobody can ask whatever they like, also not in a small class.
4. The Guardian chooses how many pairs to buy.

Example: the offers in the West are €35, €50 and €90, in the East €30, €45 and €100. The pairs cost €65, €95 and €190. For three pairs the Guardian pays €65 + €95 + €160 (factory) = €320.

**Pay as bid:** chosen players get exactly what they asked. Profit = your offer − your own cost. Ask for more and you earn more, but somebody cheaper may be chosen instead. This is different from Levels 1 and 2, where everybody gets the same price, and that is
also how it is in reality.

**Everybody pays.** The Guardian has no money. The costs are divided by all players: the grid fee.

**"Too expensive!"** Once per level the Guardian can ask everybody to lower their offer. In the 12 seconds after that, offers can only go down.

## 5.3 The surprise brick and the spare pair

`level4.js` · `risk`

The number of pairs that is needed is about half of the players on the smaller side. In **one of the three rounds one brick more** than forecast wants to use the cable. Nobody knows which round. The chance that it is this one:

| | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| It has not happened yet | 1 in 3 | 1 in 2 | certain |
| It has already happened | | 0 | 0 |

Too few pairs: the cable trips, and *everybody* loses €100. A spare pair costs at most €160. In a class of 13 a trip costs €1,300 together, so with a chance of 1 in 3 a spare pair is worth up to €433. So: **buy a spare pair until the surprise has happened, and none after that**. The robot
Guardian does this. The points say the same: 50 points less for a trip, 10 less for a spare pair that was not needed.

---

# 6 The secret cards

`cards.js` · `SecretCards`

This layer lies on top of all four levels. It does not change their rules. In every level everybody secretly chooses how to earn money.

## 6.1 The three cards

| Card | What you do | What it brings |
|---|---|---|
| 😇 **Play fair** | Nothing special | You share all fines and all trick money that is paid back. This is the standard card |
| 😈 **Play dirty** | You may play one trick per round. It is a different trick in every level | €60 to €200 per trick. All other players pay it together |
| 🛢️ **Bet on the dark** | You may rent a generator per round, for €75 | If the lights go out you earn €100, while the others lose €100. If not, the rent is gone |

**What a trick is worth:** about 2 bricks at the price of the moment (Level 4: one pair), but always between €60 and €200. So tricks pay best when power is expensive, that is, when the country is already in trouble.

| Level | A trick is worth |
|---|---|
| 1 | 2 × the highest price of the day |
| 2 | 2 × the help price |
| 3 | 2 × the average price between players in this part of the day |
| 4 | The average price of a pair |

The first round of every level is clean. In Level 1 that is the whole first day.

## 6.2 How much can the grid take?

```
limit = max(2, 20% of the homes and producers)        tricks per round
```

| Homes + producers | 6 to 12 | 13 to 17 | 18 to 22 | 23 to 27 | 28 to 32 |
|---|---|---|---|---|---|
| Limit | 2 | 3 | 4 | 5 | 6 |

One trick more, and the **lights go out**: all tricks of that round earn nothing, and everybody loses €100 (generators earn €100). Nobody sees how many others are cheating at this moment, only how many there were in the rounds before.

## 6.3 Tips

After every round with tricks there may be a tip: a few names, and at least one of them did it. The chance of a tip is *tricks ÷ limit*, so one cheat alone often stays invisible, and at the limit there is always a tip. A tip has 3 to 5 names (about one in five players).

If nobody saw anything the whole level, one tip comes at the beginning of the hunt.

## 6.4 The hunt

If at least one trick was played, a hunt of 25 seconds follows (30 seconds if the lights just went out).

* **Homes and producers point** at one suspect. It costs nothing. If that player is caught, you get €25.
* **Guardians inspect.** Together they have about one inspection for every 12 homes and producers, at least one per Guardian, and twice as many if dirty tricks turned off the lights.

| The inspected player | Result |
|---|---|
| Played dirty | All trick money of this level back, plus a fine of €200. The Guardian gets €100 |
| Is innocent | Gets €50 from the Guardian |
| Played dirty, but the Guardian has the *hush money* card | Pays €200 to the Guardian. Everybody else sees "nothing found". With a chance of 1 in 3 it is in the newspaper: the Guardian loses €300 |

If nobody played a trick in the whole level there is no hunt, and everybody gets **€50**.

A robot Guardian (always honest) waits until half of the time is over and then takes the player with the most tips. If that is a draw, the player with the most fingers pointing at them.

## 6.5 Who pays what

* A trick of €100 in a class of 30: the cheat gets €100, the 29 others (Guardians too) pay €3.45 each. That hardly hurts one person, and that is exactly the problem.
* Everything is added up per level first and then rounded, so nobody pays rounding errors twice.
* Fines and returned trick money go into one pot, and the pot is shared by everybody with the *fair* card.

## 6.6 The game theory behind it

Three classic games in one:

1. **Game of chicken / tragedy of the commons.** If few cheat, cheating pays. If many cheat, it is a disaster. Everybody wants to be the one who cheats while the others are honest.
2. **Inspection game.** The Guardian has too few inspections. The more people cheat, the more tips, and the bigger the chance to be caught.
3. **Bet against the group.** The generator earns money only if things go wrong. It is an insurance against a dirty class, and a loss in an honest one.

**No card is always the best.** Average money from the cards alone, for one player with that card (300 simulated levels per number). A cheat here is a careful one: a trick in three out of four rounds, but hardly ever
after a round that reached the limit. The generator is the better one of two styles: always rent it, or only after a round that reached the limit.

*20 homes and producers, limit 4:*

| Number of cheats | Level 1: fair / dirty / generator | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| 1 | 15 / 17 / −29 | 5 / 13 / −46 | 6 / 0 / −46 | 9 / −7 / −38 |
| 2 | 5 / **37** / −40 | −6 / **117** / −63 | −2 / **71** / −58 | 1 / **37** / −49 |
| 4 (the limit) | −7 / **58** / −60 | −23 / **132** / −131 | −13 / **88** / −116 | −4 / **43** / −80 |
| 6 | −41 / −65 / **−28** | **−96** / −110 / −138 | **−85** / −122 / −137 | **−45** / −84 / −94 |
| 8 | −54 / −124 / **15** | −137 / −212 / **−62** | −140 / −221 / **−49** | −60 / −129 / **−55** |
| 11 | −44 / −136 / **31** | −129 / −230 / **−41** | −135 / −235 / **−32** | −47 / −137 / **−46** |

Read it like this: cheating is the best card *as long as not more than 4 do it*. At 6 it is the worst or nearly the worst. When half of the class cheats, the generator is best, and everybody is poorer than in an honest class.

<details>
<summary>The same table for 8, 14 and 30 homes and producers</summary>

*8 homes and producers, limit 2:*

| Cheats | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| 1 | 11 / 68 / −39 | 9 / 57 / −75 | 10 / 21 / −65 | 9 / 31 / −48 |
| 2 | −1 / 61 / −67 | −8 / 93 / −156 | 3 / 47 / −146 | 6 / 25 / −107 |
| 3 | −15 / −54 / −46 | −38 / −103 / −181 | −39 / −110 / −168 | −14 / −71 / −113 |
| 4 | −8 / −106 / −4 | −53 / −195 / −97 | −46 / −186 / −104 | −7 / −121 / −72 |

*14 homes and producers, limit 3:*

| Cheats | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| 1 | 11 / 71 / −28 | −3 / 120 / −57 | 0 / 69 / −50 | 5 / 23 / −45 |
| 3 | −11 / 69 / −62 | −27 / 137 / −145 | −19 / 99 / −129 | −5 / 41 / −96 |
| 4 | −33 / −8 / −57 | −74 / −30 / −177 | −58 / −31 / −166 | −34 / −36 / −115 |
| 6 | −52 / −101 / 0 | −133 / −186 / −77 | −131 / −196 / −70 | −57 / −116 / −65 |
| 8 | −43 / −125 / 25 | −133 / −221 / −42 | −126 / −218 / −47 | −47 / −124 / −55 |

*30 homes and producers, limit 6:*

| Cheats | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| 1 | 17 / −31 / −25 | 5 / 6 / −45 | 7 / −36 / −40 | 9 / −52 / −35 |
| 3 | 1 / 47 / −48 | −10 / 144 / −65 | −5 / 101 / −59 | 1 / 40 / −47 |
| 6 | −8 / 60 / −58 | −29 / 154 / −114 | −19 / 111 / −103 | −8 / 60 / −74 |
| 9 | −48 / −70 / −21 | −112 / −130 / −119 | −108 / −140 / −113 | −57 / −96 / −78 |
| 12 | −62 / −128 / 24 | −156 / −225 / −39 | −153 / −227 / −38 | −63 / −128 / −53 |
| 17 | −46 / −135 / 32 | −140 / −234 / −34 | −140 / −236 / −30 | −50 / −135 / −48 |

</details>

**What happens when players learn?** In a second simulation players remember what each card brought them and choose the better one more often. After many games they keep mixing all three cards (Level 2 with 20 homes and producers: 20% fair, 24% dirty, 56% generator), and
the lights go out about 0.4 to 1.6 times per level, depending on the level and the class size. On average everybody then loses up to €100 per level. An honest class gets +€50 per person per level. That is the point of this layer: **everybody follows their own interest, and together they are poorer.**

---

# 7 Points, stars and money

`results.js`, and `engine.js` · `bankResults`

**Points** (0 to 100 per level) say how well you did your job. 40, 60 and 80 points are one, two and three stars.

**Money** decides who wins. Everybody starts with **€1,000**, and after every level:

```
bank = bank + €5 × points + everything that the cards brought + (Level 4) the grid fee
```

The euros inside a level (your power bill, your trades) are not added directly, because a home that always pays a bill can never beat a producer that always sells. They decide your points, and the points are paid. So every role has the same chance to win.

Results between the borders are calculated in proportion (`grade`): 40% saved lies halfway between 25% (40 points) and 55% (60 points), so it gives 50 points.

| Level | Role | What counts | 0 points | 40 (★) | 60 (★★) | 80 (★★★) |
|---|---|---|---|---|---|---|
| 1 | Home | Saved compared with the old habit, both days | 0% | 25% | 55% | 80% |
| 1 | Producer | Gas sold minus gas idle, compared with the equal share: 100 × (sold − idle + 1) ÷ (share + 1). Never touched the plant: 30 at most | | | | |
| 1 | Guardian | Time that the flag was on the busiest part of the day | 0% | 20% | 35% | 50% |
| 2 | Home | Right decisions: help when the price is above your tag, and only then. Who never helps although it would have paid gets 0; who could never win anything gets 60 | 0% | 40% | 60% | 80% |
| 2 | Producer | 100 − 2 per euro per brick that the best choice would have saved. No choice counts as €50 | | €30 | €20 | €10 |
| 2 | Guardian | 100 − 2 per euro per brick above the cheapest help − 10 when the price moved by itself − 30 per blackout. Never moved the price although it was needed: 30 at most | | €30 | €20 | €10 |
| 3 | Home | Earned with the battery | €0 | €10 | €40 | €80 |
| 3 | Producer | Cheaper than repairing alone | 40% more expensive | 0% | 25% | 50% |
| 3 | Guardian | Total cost of safety | €1,200 | €900 | €770 | €650 |
| 4 | Home, producer | Profit from offers. Chosen at least once without a loss: 40 at least | €0 | €1 | €25 | €50 |
| 4 | Guardian | 100 − 50 per trip − 10 per spare pair that was not needed − ½ per euro above €100 for an average pair. Never pressed anything: 30 at most | | | | |

**Where do these borders come from?** From complete games with a scripted class in which every player has a habit. The borders were set so that a careless player gets 0 or 1 star, a sensible player about 2, and a very good player 3. Average points in a class of 30:

| | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| Home that plays sensibly | 58 to 62 | 93 to 98 | 72 to 73 | 71 to 94 |
| Home that wants too much | 62 | 72 | 70 | 73 |
| Home that does nothing | 0 | 0 | 0 | 0 |
| Producer that plays sensibly | 64 to 65 | 75 | 80 to 85 | 80 to 83 |
| Producer that always waits | 12 | 89 | 59 | 90 |
| Producer that does nothing | 30 | 0 | 0 | 0 |
| Guardian that pays attention | 100 | 64 | 78 | 85 |

---

# 8 Robots

Robots play by the same rules as people, a bit slower, so that people can always be first. They never see more than a player sees.

| Role | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| **Home** | Starts with a sensible plan. Day 1: moves car and laundry like a HEMS without battery. Day 2: full HEMS | Joins when the price reaches its own tag, 2 to 3 seconds later than possible | Buys at €20 or €40, sells at €60 or €80. Takes only cards that have been on the board for 2.5 seconds | Asks its own cost plus €10 to €50 |
| **Producer** | Equal share, leaves the remainder to people | Starts every possible brick with the chance at which own gas and waiting cost about the same (see below) | Pays more, and asks less, when the gate comes closer. Starts own gas in time | The same |
| **Guardian** | Puts the flag on the busiest part of the day, looks again every 12 seconds, and moves only when another part is 10% busier | Moves the price every 3.5 seconds, or after 2 seconds when nobody is left at this price | Buys emergency bricks as long as they cost less than chance × €200 | Buys a spare pair until the surprise has happened. Says "Too expensive!" above €130 per pair |
| **Cards** | A quarter of the robots cheats, one in ten has a generator, the rest is fair. A cheating robot plays its trick in 60% of the rounds, but only in 20% after a round that came close to the limit. Robot Guardians are always honest | the same | the same | the same |

The chance in Level 2 is (problem − homes with one of the two lowest price tags) ÷ (all bricks that producers can start). With so much own gas the help price ends in the middle of the ladder, where own gas and waiting cost about the same.

If a player loses the connection:

* the plan and the card stay as they are, and the player can come back to the same seat;
* in Level 2 a robot takes the decisions until the player is back;
* another Guardian, or a robot, takes over the desk.

---

# 9 How everything was tested

Run all tests (about 20 seconds):

```bash
cd gridlock-live && npm install && npm test
```

| Test file | What it checks |
|---|---|
| `market.test.js` | All possible days of a home: fuse, battery and energy always add up. Random auctions: one price, nobody sells more than they have. Every town size has enough cheap bricks, but never enough in one part of the day |
| `hems.test.js` | The HEMS finds the cheapest day of all, checked in 60 random towns by trying every possible plan in the real auction. Every town of 4 to 30 homes comes to rest, and then nobody can still save anything alone |
| `level1.test.js` to `level4.test.js` | All rules of each level, every refusal, every amount of money, small and large classes |
| `level2-conflict.test.js` | No choice of a producer always wins. Too fast and too slow both cost a Guardian points. Nobody helps: the lights go out |
| `cards.test.js` | The cards, the limit, tips, the hunt and the money. No card is always the best. No screen ever shows who has which card |
| `engine.test.js` | Phases, pause, extra time, replay, players who come late, leave or change roles, and every message with every kind of nonsense |
| `game.test.js` | Complete games with a scripted class: how long they take, that sensible people hardly ever hear "no", that no role gets rich or poor by itself |
| `reveal.test.js`, `ranking.test.js`, `countdown.test.js` | The numbers of the debrief counted again by hand, the podium, and the clocks on the screens |
| `screens.test.js` | Phone and big screen, drawn during complete games: no errors, no empty texts, no button that does nothing |
| `wire.test.js`, `simulate.js` | A real server with real connections: a complete game with a host and 7 phones, a lost connection, a page that is reloaded, cheating attempts, a flood of messages |
| `content.test.js`, `jargon.test.js` | The texts match the rules, the name HEMS is used everywhere, and no market jargon appears before the explanation |

Two more checks use real browsers:

```bash
cd gridlock-live && npm run play     # a complete game: one big screen and six phones, played by a script
```

```bash
cd gridlock-live && npm run shoot    # a picture of every screen, with a check for texts that do not fit
```

The numbers in this document were measured with the real rules: the same engine, played by simulated players. They are averages. A real class will surprise you.
