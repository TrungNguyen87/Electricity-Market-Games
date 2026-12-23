# The algorithms of GridLock Live

Every calculation in the game, in the order in which you meet it: what it decides, how it works, an example, and why it works this way.

* All numbers live in one file: [`gridlock-live/server/rules.js`](../gridlock-live/server/rules.js). Change a number there and the whole game follows.
  Some texts on the phones repeat a number; `npm test` tells you when such a text no longer matches.
* The tables with *points of a strategy* are measured. `npm run measure` makes them again, so you can see what your change does.
* The server decides everything. Phones only show the result and send what a player taps.
* All money is whole euros, so everybody can check every sum in their head.
* The real market behind each part is in [`DUTCH_MARKET_RESEARCH.md`](./DUTCH_MARKET_RESEARCH.md). What was wrong before, and what changed, is in
  [`GAME_REVIEW_AND_REDESIGN.md`](./GAME_REVIEW_AND_REDESIGN.md).

## Contents

| | Algorithm | It decides | Code (`gridlock-live/server/`) |
|---|---|---|---|
| **1** | [The model](#1-the-model) | Bricks, parts of the day, group size, dice, clock, what stays for the next round | `rules.js`, `random.js`, `engine.js` |
| **2** | **Level 1 · The Sunny Bargain** | | |
| 2.1 | [Weather](#21-weather-how-many-cheap-bricks-are-there) | How much sun and wind there is | `market.js` · `fleetFor` |
| 2.2 | [The day of one home](#22-the-day-of-one-home-fuse-and-battery) | What a home takes from the street, the fuse, the battery | `market.js` · `householdPlan`, `fitBattery` |
| 2.3 | [The daily auction](#23-the-daily-auction) | One price per part of the day, and who sells | `market.js` · `clearSlot`, `inTurns` |
| 2.4 | [The old habit](#24-the-old-habit-the-yardstick) | What every bill is compared with | `results.js` · `habitOf` |
| 2.5 | [**The HEMS**](#25-the-hems) | The cheapest day for one home | `hems.js`, `engine.js` · `hemsTick` |
| 2.6 | [Gas and the equal share](#26-gas-and-the-equal-share) | How much gas a producer keeps ready | `engine.js` · `shareOf` |
| 2.7 | [The flag](#27-the-flag-of-the-guardian) | The grid fee of the Guardian | `engine.js` · `setFlag`, `watchFlag` |
| 2.8 | [The last twelve seconds](#28-the-last-twelve-seconds) | No nasty surprises at the end | `engine.js` · `changePlan` |
| **3** | **Level 2 · The Blind Auction** | | |
| 3.1 | [Secret numbers](#31-secret-numbers) | What a brick is worth to you, or what it costs you | `auction.js` · `AuctionDay` |
| 3.2 | [Two staircases](#32-two-staircases-who-gets-a-brick-and-for-how-much) | Who gets a brick, and for how much | `auction.js` · `meet`, `outcome` |
| 3.3 | [**Which number do you write?**](#33-which-number-do-you-write) | Guess, or tell the truth | `auction.js` · `best` |
| 3.4 | [The border cable](#34-the-border-cable) | How many bricks a Guardian lets in | `auction.js` · `cables` |
| 3.5 | [Wind that may not come](#35-wind-that-may-not-come) | Sell what you do not have yet? | `auction.js` · `windEur`, `value` |
| **4** | **Level 3 · The Broken Promise** | | |
| 4.1 | [Fair surprises](#41-fair-surprises) | Who has too much or too little, and when | `market.js` · `dealSurprises` |
| 4.2 | [Price tags](#42-price-tags-of-the-homes) | What helping costs a home, and what its battery remembers | `balance.js` · `dealTags`, `rungOf` |
| 4.3 | [The three steps](#43-the-three-steps) | Own gas and bets, help, bill | `balance.js` · `PromiseDay` |
| 4.4 | [**The bill of the producer**](#44-the-bill-of-the-producer) | Who pays what, and what would have been better | `balance.js` · `finalPrices`, `settle`, `judge` |
| 4.5 | [Emergency power and blackout](#45-emergency-power-and-blackout) | What happens when nobody helps | `balance.js` · `closeHelp` |
| **5** | **Level 4 · The Fix-It Shop** | | |
| 5.1 | [Forecast and reality](#51-forecast-and-reality) | News that changes your plan | `trade.js` · `forecasts` |
| 5.2 | [The board](#52-the-board-matching-offers-and-requests) | Who trades with whom, at which price | `trade.js` · `place`, `take`, `deal` |
| 5.3 | [The gate](#53-the-gate) | When it is too late | `trade.js` · `closeGate` |
| 5.4 | [The sealed envelopes](#54-the-sealed-envelopes) | What safety is worth | `trade.js` · `chance` |
| **6** | **Level 5 · Rush Hour** | | |
| 6.1 | [Seven calls for help](#61-seven-calls-for-help) | How many bricks are needed, and how many there are | `race.js` · `RaceDay` |
| 6.2 | [The forecast and the places](#62-the-forecast-and-the-places) | How many people may help | `race.js` · `forecast`, `setPlaces` |
| 6.3 | [**The race**](#63-the-race) | Who gets a place, and for how much | `race.js` · `tick`, `help`, `finish` |
| 6.4 | [Heat](#64-heat-what-a-missing-brick-does) | When the cable switches itself off | `race.js` · `finish` |
| 6.5 | [Now or later?](#65-now-or-later) | What a brick is worth that you keep | `race.js` · `goOn` |
| **7** | [**The secret cards**](#7-the-secret-cards) | Playing fair, playing dirty, betting on the dark | `cards.js` |
| **8** | [Points, stars and money](#8-points-stars-and-money) | Who wins | `results.js`, `engine.js` · `bankResults` |
| **9** | [Robots](#9-robots) | What empty chairs do | all level files |
| **10** | [How everything was tested](#10-how-everything-was-tested) | | `gridlock-live/test/` |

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
| A brick over the border cable (Blind Auction) | €60 | `AUCTION.abroad` |
| Starting your own gas in a hurry (Broken Promise) | €90 | `BALANCE.gas` |
| Switching off your own plant (Broken Promise) | €50 | `BALANCE.off` |
| Robot shop (Fix-It Shop) | €120 | `TRADE.shop` |
| Emergency power, or a brick missing at the gate | €200 | `EMERGENCY_PRICE` |
| The big factory (Rush Hour) | €200 | `RACE.factory` |
| One brick in a home battery at the end of the Fix-It Shop and of Rush Hour | €40 | `BATTERY_VALUE` |
| An average brick in yesterday's auction (Broken Promise and Fix-It Shop) | €40 | `NORMAL_PRICE` |
| The lights go out: everybody loses | €100 | `LIGHTS_OUT` |

## 1.2 Group size

The game is made for **4 to 30 players** (`MIN_PLAYERS`). With fewer than four people the host has to say: *robots take the empty chairs*. Without that the game does not start. Three rules make every group work.

**1. Everybody gets a useful role.** Who does not choose a role, gets the one that is needed most: 6 homes to 3 producers to 1 Guardian (`autoRole`).

**2. Robots keep the groups in proportion** (`seatsFor`, `minHomes`, `minProducers`): at least 4 homes and 2 producers, at least one producer for every 5 homes, at least two homes for every three producers, and at least one Guardian. A town that is too small has no real prices.

| Players | 4 | 5 | 6 | 8 | 10 | 13 | 20 | 24 | 30 |
|---|---|---|---|---|---|---|---|---|---|
| Homes + producers + Guardians | 2 + 1 + 1 | 3 + 1 + 1 | 3 + 2 + 1 | 5 + 2 + 1 | 6 + 3 + 1 | 7 + 4 + 2 | 12 + 6 + 2 | 14 + 7 + 3 | 18 + 9 + 3 |
| Robots that join | 2 homes, 1 producer | 1 home, 1 producer | 1 home | none | none | none | none | none | none |

**3. All numbers grow with the group**, so that a class of 6 and a class of 30 have the same problem:

| | What grows | The rule |
|---|---|---|
| Sunny Bargain | Sun, wind and gas | A number of bricks **per home** (2.1) |
| Blind Auction | Secret numbers, gas, border cables | The secret numbers are spread evenly between the same two borders. All plants and cables together bring 0.8 brick **per home** (3.1) |
| Broken Promise, Fix-It Shop | Promise, surprises, own plants, emergency power | **Homes per producer** (`scaleOf`, below) |
| Rush Hour | Bricks per call, how wrong the forecast can be, how much heat the cable can take, the size of the factory | A share of **all homes and producers** (6.1) |
| Secret cards | The limit of the grid, names in a tip, inspections, fingers that the class needs | A share of **all homes and producers** (7.2) |

`scaleOf` for the two levels with a promise:

```
k       = max(1, 0.7 × homes ÷ producers)
promise = max(4, round(4 × k))        bricks that every producer sold, per part of the day
plant   = round(k ÷ 0.7)              bricks one producer can start (or switch off), per part of the day
```

With the normal mix of two homes per producer k = 1.4, the promise is 6 bricks and the plant can make 2. All plants together can make about as many bricks as there are
homes. So a class of 8 and a class of 30 face the same question: if no producer did anything, 60 to 80% of the homes would be needed in the Night, and more than all of them in the storm (4.1 has the table).

## 1.3 Dice

All chance comes from one small random generator with a seed (mulberry32, `random.js`). The same seed gives exactly the same day. That makes every
situation repeatable in a test. Each level, each replay and the secret cards have their own seed, so:

* playing a level again brings a different day, and other robots that cheat;
* the cards can never change the weather or the surprises of a level.

After a replay the game goes on with the first level that has no result yet, or with the podium. The results of all other levels stay. The host can also leave out levels in the lobby. The number of a level never changes: Rush Hour is Level 5, also in a short lesson with three levels.

The host can go **to the podium at any moment** after the first level (`finish`). Only levels with a result count. Of the level that is running then, nothing counts: no points, and no money of the cards.

## 1.4 Every round adds something, and leaves something behind

A level starts with one simple idea. Every next round adds something, and the *NEW* sign never has more than **two** things. And what a round leaves behind is the start of the next one. The players can see it: on the phone it says *NEW* and *Before this*, and the big screen shows the same line.

| Level | Round 1: simple | Then | And then | What a round leaves behind |
|---|---|---|---|---|
| 1 Sunny Bargain | Plan a sunny day by hand | A grey day, and the HEMS. The secret cards | | Everything still stands where it stood: the plans of the homes, the gas of the producers and the flag. Only the weather is different, so everybody has something to move |
| 2 Blind Auction | You pay what you wrote | One price for everybody | Also a brick for the car, and wind that may not come | No dinner? Then it is worth €30 more tomorrow. Plant not used? Then it is cold: €10 more. The dial stands where you left it |
| 3 Broken Promise | A small problem, without a clock. Every plant can repair one brick | A clock, and bets. From now on two bricks per plant | Too much instead of too little, and then a storm | Your battery remembers: who gave a brick wants more for the next one (4.2). Emergency power that you used is gone |
| 4 Fix-It Shop | One part of the day, without a clock | Two parts of the day at the same time, and a gate that closes | News: the forecast was wrong | The bricks in your battery, and the envelopes that are still closed |
| 5 Rush Hour | One call. Nothing can break | Two calls with too much sun. From now on every missing brick heats the cable | Four calls, and nobody knows if the evening is calm or cold | The bricks in your battery, and the heat of the cable |

The levels follow each other in the same way. In Level 1 there is one price for everybody, and nobody asks why. In Level 2 you find out. The promises of the auction are broken in Level 3, repaired in time in Level 4, and in Level 5 there is enough power, but the cable is full. Your **money** and your **role** go along from level to level.

The tests watch over this: every new round has to say what is new, and the first round of a level has no clock and no secret cards.

## 1.5 Clock

The game looks at the clock a few times per second (`tick`). Robots, the HEMS, price steps and closing gates all happen in a tick. A pause moves every planned moment by the
length of the pause. The host can press the big button at any moment to finish the current step.

**The clock runs while players choose. Every result waits for the host**, so there is always time to talk about it. The first round of Levels 2, 3, 4 and 5 has no clock at all, because everything is new then. That also means: no hidden clock. In the Night of the Broken Promise the price stands still until the Guardian moves it.
In Rush Hour every part of the day brings something new, so its **first race always waits for the host**. The other races follow by themselves, with one stop: after the second race of the Evening the news comes (a calm or a cold evening), and then the game waits too.

| Level | Step | Time (*Normal* speed) | Ends when |
|---|---|---|---|
| 1 | Planning | 90 s on day 1, 60 s on day 2 | The host closes the market |
| 2 | The envelopes | 45 s on Tuesday, 60 s on Wednesday | All envelopes are in, or the time is up |
| 3 | Own gas, and the bets | 25 s | All producers have chosen and all bets are in (it does not wait longer than 10 s for bets), or the time is up |
| 3 | Help | 20 s | There is enough help, or the time is up |
| 4 | Trading until the gate | 48 s for the Morning, 38 s for the Afternoon and the Evening | The time is up |
| 5 | Before a race: forecast and places | 13 s. The first race of every part of the day has no clock | The time is up, or the host starts the race |
| 5 | The race | 4 s per price in the Morning, 3 s after that | All places are taken, or the peak comes |
| 5 | After a race | 7 s. After a round, after the weather news and after lights out the host goes on | The time is up |
| all | The hunt | 40 s. The first hunt of a game has no clock | Everybody has pointed and no inspection is left, or the time is up |
| all | Briefing, bills, open envelopes, results, the four pages about real life | No clock | The host goes on |

*Speed* multiplies all times: *Calm* × 1.5, *Fast* × 0.7. With *Go on by itself* every step has a clock (26 s before the first race of a part of the day), and only the briefing and the results wait for the host. This setting can be switched at any moment: the step that is running gets a new clock, or waits for the host from then on.

**Who does not know what to do?** (`deskView` in `engine.js`, `monitor` in `monitor.js`.) *Busy* are all people who can still choose something and did not say that they are ready. *Not touched* are those of them whose phone did not send any choice in this step. The control screen gives their names when the
step is 20 seconds old, and only when it is at most a third of the class. If more people did not touch anything, then it is not about one student.

Small protections:

* **One press, one step.** The big button sends along which step was on the screen (`stepKey`), and the server ignores a press for a step that is over. After every press and every new step the button also rests for 0.6 seconds. So a double click, a key that is held down, or a press just after a
  step ended by itself does not take a bill away before anybody has seen it.
* **During a pause nobody can play**, and every clock stands still at the moment of the pause (`pausedAt`). You can only still pick a secret card.
* **A laptop that slept** closes one gate or ends one step, never several at once.
* **A double tap is one tap** (the listener under "fingers" in `common.js`). A second tap on the same place within 0.4 seconds after the last tap that counted does nothing. So a double tap on "I'm done" is still done, a double tap on "Sell" sells one brick, and closing a message does not press the button behind
  it. Only a stepper counts every tap (`data-step`: the **+** and **−**, the battery): five quick taps are five steps. The phone counts on from its own last tap until the server has it, so a slow line does not lose one.
* **Is my tap there?** (`k` and `did`, in `GL.connect` and `sendState`). A phone gives every message a number, and every state says which number it already has. So the phone does not have to guess: until its own tap has arrived, it builds the next change on that tap, also when it takes five seconds. The answer to your
  own tap never waits for the news about other people.
* **A finger that was too late** (`tooEarly` in `player.js`). In the first 0.4 seconds of a new step, a button that was not there before does not count.
* **What you tap stays under your finger** (`held` in `player.js`). When the answer of the server makes a text above the button one line longer, the page scrolls along by the same distance. Otherwise the next tap lands on something else: another price, or another suspect.
* **A price that has just gone** (`late` in `trade.js` of the phone). In the Fix-It Shop a tap does not count in the first 0.7 seconds after the price on the button got worse, or after the next part of the day came. The phone tells why.
* **A slow connection** (`sendState` in `server.js`, `GL.connect` in `common.js`). A message holds only the parts of the game that changed: about 0.5 kB while you plan in Level 1, instead of 12 kB. After every message the phone says which one it has, and at most two are on their way to it. So a
  phone with a slow line skips a few states and always gets the newest one. Before, it got every state, one after the other: on a line of 400 kbit/s, in a busy class of 30, a phone showed after half a minute a game of 17 seconds ago. Now that is less than 0.1 second.
* **A dead connection** (`GL.connect` in `common.js`). Every 8 seconds a phone asks: are you there? No answer within 7 seconds, or within 2.5 seconds after the phone was unlocked: then it hangs up, connects again, and takes its own seat. A tap without a connection does not get lost in silence: the phone says so.
* **One phone, one seat** (`join` in `server.js`). Every page has a secret number, and sends it along with *Join*. Does the answer never arrive, because the Wi-Fi stands still, then the phone asks again and the server recognises the page: the same seat. The newest connection wins. What an old one still says does not count, also not a *Join* that stood still and comes in later. Does somebody load the page again before the answer came, then no phone knows the first seat: it disappears, or in a level it goes
  to who joins again with that name. And when the server does not know a phone that thinks that it has a seat, it says so within 8 seconds, and the phone joins again.
* **A new address in the middle of the game** (`newAddress`, `lostSeat` in `engine.js`). When the tunnel of `start-public.mjs` breaks off, the launcher opens another one and tells the server the new address. For the browser of a phone that is another website: it does not know its seat any more. So every seat of
  which the phone is off can then be taken by somebody who types the same name (big or small letters do not matter; the second Anna, who is called *Anna 2*, can type both). Only the seats that lost their phone at that moment, so with the same address nobody can take a seat with a name. Is it half of the class or more? Then a running clock waits, and all big screens show the code until everybody is back or the host goes on.
* **A slow phone** (`morph.js`, `fx.js`). Only what is different is drawn again. Something that keeps moving may only shift, turn, grow or fade, because the graphics chip does that (`content.test.js` checks it). The dots that flow along a wire can not, so they take eight small steps per second instead of sixty.
* **The address in the QR code** (`lan.js`, `pickAddress` in `host.js`). A laptop often has more than one network. The order is: its own hotspot, Wi-Fi, a cable, and at the end the networks that no phone can reach (WSL, VirtualBox, Docker, a VPN). The page asks for the addresses again every 10 seconds. What the host chooses is kept, but only as long as the laptop still has that address. Another kind of address (a tunnel) only counts in that same room.
* **A hostile client** (`server.js`). A message is at most 4 kB, and more than 30 messages per second are thrown away. Somebody who keeps asking the package `ws` for a sign of life, and never reads the answers, loses the connection (version 8.23 or newer): otherwise the waiting answers fill the memory of the server.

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

These are multiplied by the number of homes and rounded to whole bricks. (In the Evening for one home less, and always down. So there is never enough wind for everybody.) For a town of 4 homes:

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
3. More than **3 bricks** from the street is too much for the fuse, and the power goes off. The last change is cancelled and the plan of before stays. First the player has to switch the power on again,
   and only then the plan can be changed. For the rest of the town nothing happens: the plan of before still counts. Otherwise the neighbours would see room in a cheap hour that is gone again when the
   market closes.

`market.js` · `fitBattery(plan, last)`

**The last wish counts.** Suppose your car charges in the Evening, your battery helps with 1 brick in the Morning, and now you ask it for 2 bricks in the Evening. Together that is 3, one too many. The game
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

**Are more bricks of one kind offered than needed?** Then the producers sell **in turns**, one brick at a time (`inTurns`): nobody sells a second brick before everybody who still has one sold a first one. So who offers an equal share (2.6) sells all of it, whatever the others do.

Before, everybody sold a part *in proportion* to the offer. Then one producer with far too much gas took sales away from all the others. That matters since the gas of yesterday still stands ready on day 2: somebody is always too late to take it away. Now only that one pays for it. Points of
one producer, in 40 games per number:

| This producer | 4 homes, 2 producers | 8 + 4 | 18 + 9 |
|---|---|---|---|
| looks again and again, and offers *My share* | 85 | 93 | 92 |
| does that on day 1, and sleeps on day 2 | 67 | 57 | 76 |
| looks once per day, 15 seconds after the start | 49 | 64 | 78 |
| looks once at the very beginning, and never again | 2 | 0 | 0 |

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

* under every price on the phone: *"3 left"*, *"full"*, *"gas"* or *"abroad"*;
* below the HEMS: *"Why not the Afternoon at €0? It is full: one more brick there makes it €90."*;
* what the HEMS did, and what happened after that: *"It chose: laundry to Night. €380 → €210. Then the prices changed: now €90."* The neighbours move too, and the flag can move. So the last amount is always the bill at the top of the phone;
* on the big screen, under every bucket: *"2 cheap left"* or *"full: next €90"*.

### Does it work?

Measured in games in which every player switches the HEMS on at the beginning of day 2, and nobody moves the flag of yesterday (25 games per class size):

| Homes + producers + Guardians | Bill with yesterday's plan | Bill with the HEMS | Changes per home (most) | Last change after | Could any home still save something alone? |
|---|---|---|---|---|---|
| 2 + 1 + 1 | €436 | €67 | 1.3 (2) | 6 s | no |
| 3 + 2 + 1 | €397 | €83 | 1.1 (2) | 4 s | no |
| 6 + 3 + 1 | €392 | €82 | 1.1 (2) | 6 s | no |
| 12 + 6 + 2 | €412 | €82 | 1.1 (3) | 10 s | no |
| 18 + 9 + 3 | €422 | €82 | 1.0 (3) | 10 s | no |

About half of the bill with a HEMS is the grid fee of the flag. Without any flag it is **€40**. When a Guardian keeps the flag on the busiest part of the day, it is about €90 to €100.

No home was worse off with its HEMS. A separate test compares its choice with *every* possible plan in the real auction, in 60 random towns: it always finds the cheapest day. "Could any home still save something alone? No" means that the town is in a *Nash equilibrium*: nobody can do better by changing only their own plan.

*In real life* a HEMS gets the prices of tomorrow around 13:00 and cannot see what the neighbours will do. If thousands of HEMS all follow the same price they really do make a new peak. That is a
known problem, and one reason why grid operators want prices for the grid too.

## 2.6 Gas and the equal share

`engine.js` · `shareOf`, `autoFit`, `recomputeBotGas`

A producer decides how many gas bricks are ready in every part of the day.

* A gas brick that is sold at €90 earns €20 (the fuel costs €70). At the import price of €100 it earns €30.
* A gas brick that is ready but not needed costs €20 (`STANDBY`).

On day 2 the plant starts with the bricks of day 1: what nobody needs any more you have to take away yourself.

The phone shows an **equal share**: the gas that is needed at this moment, divided by the number of producers. If everybody offers the equal share it is exactly enough, and it is always sold (2.3). The button *My share in all
four parts* fills it in, but the plans of the homes keep changing, so you have to look again. Robot producers always offer exactly their equal share.

**Who gets the bricks that are left over?** (`turns`) With 10 bricks and 4 producers everybody gets 2, and 2 bricks are left. They go to the producers who sold the least gas on the day before, and every part
of the day starts with somebody else. The dice say who is the first one. That is important: a town that plans well needs only one brick of gas in two days, and in an earlier version the same chair always sold it.
Points per seat, in the order of joining, 9 producers and 18 homes (160 games):

| | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th | 9th |
|---|---|---|---|---|---|---|---|---|---|
| First version: who joined first | 100 | 100 | 100 | 100 | 94 | 65 | 52 | 47 | 47 |
| **Now** | 94 | 93 | 94 | 92 | 94 | 94 | 95 | 94 | 95 |

With two producers it was 73 and 89 points, and now it is 88 and 85.

## 2.7 The flag of the Guardian

`engine.js` · `setFlag`, `watchFlag`, `robotFlag`

The Guardian cannot switch anybody off, but can put a flag on one part of the day: every brick there costs **€20 extra** (a grid fee, on top of the auction price). Every HEMS counts it, so a crowd moves away from the flag.

**Points:** the game measures which share of the planning time the flag was on the busiest part of the day. A part that is at least 90% as busy also counts. The first 9 seconds and the last 12 seconds do not count.
A flag that works moves the crowd, so the Guardian has to keep looking:

| The Guardian looks every | 1 s | 5 s | 10 s | 20 s | 30 s | never again |
|---|---|---|---|---|---|---|
| Points | 84 | 69 | 62 | 52 | 47 | 28 |

On day 2 the flag starts where it stood yesterday. With several Guardians each one has a day, and they all get the same points. A third Guardian has no flag in this level, and reads that before the level starts. If the Guardian on duty is away, another one may act.

## 2.8 The last twelve seconds

`engine.js` · `isQuiet`, `changePlan`

Without this rule somebody could move three bricks in the last second and make power expensive for the whole town, and nobody could react. So in the last 12 seconds a change is refused if it makes *any* price
higher. Changes that make nothing more expensive are always possible. The flag stays where it is. The same rule goes on when the time is up and the host has not closed the market yet.

---

# 3 Level 2 · The Blind Auction

In Level 1 the price came out of a computer. Now everybody makes the price together, and nobody sees how. Three evenings: everybody writes a secret number, the big screen shows only *how many* envelopes are in, and then all envelopes open at the same moment.

## 3.1 Secret numbers

`auction.js` · `AuctionDay`

Everybody has a number that nobody else knows:

| Who | The secret number | Between |
|---|---|---|
| Home | What one brick for dinner is **worth** to you | €90 and €180 |
| Home, on Wednesday | What one brick for the car is worth | €60 and €120 |
| Producer | What one brick of gas power **costs** you | €50 and €95 |

The numbers are **spread evenly** over the group, and then shuffled. In a class with 4 homes that gives for example 165, 145, 120 and 100. With 18 homes the same line has more dots. So a small class has the same auction as a large one, and nobody can say: *this group was unlucky*.

**There are never enough bricks for everybody.** All plants and all border cables together bring 0.8 brick per home (`AUCTION.supply`). Everybody can do well, but one in five homes eats a cold sandwich.

A home can never write more than a brick is worth to it, and a producer never less than it costs. So nobody can lose money by accident.

**What an evening leaves behind.** No dinner today? Then you are hungry, and dinner is worth **€30** more tomorrow. The plant did not run? Then it is cold, and starting it costs **€10** more. The dial starts at the number that you wrote yesterday.

## 3.2 Two staircases: who gets a brick, and for how much?

`auction.js` · `meet`, `outcome`

1. Put the homes in order: the highest number first. Put the bricks on offer in order: the cheapest first. At the same price: who was first, goes first.
2. Go down both lists at the same time. As long as the home offers at least what the seller asks, there is a deal.
3. The first pair that does not fit ends the auction. Everybody after that gets nothing.

| | 1st | 2nd | 3rd | 4th |
|---|---|---|---|---|
| Homes write | €160 | €140 | €115 | €90 |
| Sellers ask | €60 | €75 | €80 | €95 |
| Deal? | ✓ | ✓ | ✓ | ✗ (90 is less than 95) |

**Monday: you pay what you wrote, and you get what you asked.** The homes pay €160, €140 and €115 for exactly the same brick. The sellers get €60, €75 and €80. The difference, €200, disappears: *who got that money?* That is the question for the class.

**Tuesday and Wednesday: one price for everybody.** That is the price at which nobody has a reason to complain: nobody who is out wrote more, and nobody who sells asked more.

```
price = the higher one of: what the last seller asks, and what the first home that is out had written
```

Here that is the higher one of €80 and €90, so **€90** for all three homes and all three sellers. The big screen says who made the price: *"Noor wrote €90 and is just out: that makes the price."* One price at the place where the two lines meet: that is also the rule of the real day-ahead market, and it is where the price of Level 1 came from. (Here every price from €90 to €95 would fit. The game takes the lowest one. The real computer takes the middle.)

## 3.3 Which number do you write?

`auction.js` · `best`

After every evening the game tries **every possible envelope** of a player (all steps of €5, for a home on Wednesday also every number for the car), against the envelopes of all the others. The difference with the best one is what you *missed*. The phone shows it, and the points come from it: 100 minus 2 points for every euro that you missed per evening. Sometimes no other number was better, also for somebody without dinner. Then the phone says that too, with the reason: *"dinner is worth €100 to you, and the last brick went to a home that wrote €105"*.

On average (1,000 auctions per number; the three numbers are Monday · Tuesday · Wednesday):

| A home that writes ... | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| exactly what a brick is worth | €43 · €0 · €2 | €35 · €0 · €1 | €36 · €0 · €0 |
| 90% of that | €32 · €0 · €1 | €24 · €1 · €1 | €25 · €2 · €1 |
| 80% of that | €22 · €3 · €3 | €17 · €6 · €3 | €17 · €7 · €4 |
| 70% of that | €18 · €7 · €6 | €14 · €17 · €6 | €14 · €19 · €6 |
| 60% of that | €20 · €14 · €13 | €20 · €29 · €13 | €22 · €33 · €12 |
| 50% of that | €31 · €29 · €30 | €34 · €43 · €39 | €35 · €45 · €42 |

Two different games, although they look the same:

* **Monday is guessing.** Who writes the truth gets dinner, but has nothing left over. The best is to stay just above the lowest number that still gets a brick, and nobody knows that number.
* **From Tuesday on the truth is the best answer.** Your own number only decides *if* you get a brick. It does not decide what you pay: that number comes from somebody else. If you write less you pay just as much, and sometimes you have no dinner. In game theory this is called a *dominant strategy*, and it is one of the reasons that real electricity markets work like this.

For a producer it is a bit different, because one plant can be the last one that is needed, and then its own number is the price:

| A producer that asks its own cost ... | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| and nothing more | €22 · €19 · €19 | €26 · €9 · €21 | €23 · €4 · €21 |
| + €10 | €15 · €15 · €15 | €18 · €9 · €20 | €15 · €4 · €20 |
| + €20 | €12 · €13 · €11 | €13 · €9 · €20 | €11 · €4 · €22 |
| + €30 | €11 · €12 · €12 | €12 · €9 · €23 | €11 · €7 · €26 |
| + €40 | €13 · €13 · €13 | €16 · €13 · €27 | €16 · €13 · €30 |
| + €60 | €18 · €16 · €16 | €25 · €26 · €34 | €23 · €29 · €35 |

On Monday it is best to ask €20 or €30 more. After that it makes nearly no difference in a large class: one plant is too small to move the price, so you can just ask what it costs. In a small class a plant that everybody needs can push the price up a little. That is how it is in reality too, and that is why there is a market watchdog. Asking a lot more is always worse: then your plant stands still, and it is cold tomorrow.

(On Wednesday the wind is in these numbers too. Everybody promises one brick of it here.)

How many homes have dinner, and what does a brick cost?

|  | Monday | Tuesday | Wednesday |
|---|---|---|---|
| 3 + 2 + 1 | 62%, €87 | 82%, €93 | 95%, €80 |
| 8 + 4 + 1 | 52%, €96 | 72%, €117 | 88%, €95 |
| 18 + 9 + 3 | 55%, €96 | 75%, €117 | 89%, €96 |

On Monday many homes try to get a bargain, and have no dinner. On Tuesday nearly everything is the same, only the rule is different, and many more homes have dinner. (Homes without dinner on Monday also want it more now, that is why the price goes up.) On Wednesday the wind brings more bricks, and cheap ones.

## 3.4 The border cable

`auction.js` · `cables`

Every Guardian looks after one cable to a neighbour: Germany, Norway, Britain, Belgium or Denmark. Bricks from there cost €60, so they are welcome. But how many fit through the cable today? The Guardian picks one of three numbers, for example 1, 2 or 3 bricks.

* **Too many:** the cable cannot carry them. Repairing that costs **€100 per brick**, and everybody pays it together.
* **Too few:** the cable is safe, but there are fewer bricks. More homes have no dinner, and the price is higher.

What the cable can really carry is a secret: low, middle or high, each with the same chance. There is one sign that is always true: **wind cools a cable**. If it can carry the most, there is always wind. If it can carry the least, there is never wind. If it is the middle one, the wind is a coin flip. So with wind the highest number is right two times out of three, and without wind the lowest one.

Points: 100 minus 60 for every step beside the right number, on average over three evenings. Who follows the wind gets about 80 points, and nobody can do better: the rest is luck. (It was 75 for every step. Then the best possible Guardian got only 75 points, and good players in the other roles 85 to 90.)

## 3.5 Wind that may not come

`auction.js` · `windEur`, `value`

On Wednesday the plants also have windmills. The auction is now, the wind comes later tonight: 0, 1 or 2 bricks per producer, each with the same chance. How many do you promise?

| You promise | No wind | 1 brick comes | 2 bricks come | On average, next to the price that you get |
|---|---|---|---|---|
| 0 bricks | €0 | +€10 | +€20 | +€10 |
| 1 brick | −€100 | −€10 | €0 | −€37 |
| 2 bricks | −€200 | −€110 | −€20 | −€110 |

(A brick of wind costs €10. A brick that you promised and do not have costs €100. A brick that you did not promise still brings €20.)

So the first brick is worth it when the price is above €47, and the second one when it is above €73. But every promised brick of wind makes the price lower for everybody. If the others promise much, you should promise less:

| The producer promises | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| 0 | €42 | €65 | €68 |
| 1 | €19 | €21 | €21 |
| 2 | €33 | €12 | €5 |

(All others promise 1 brick here. In a large class it pays to promise 2 then. If all others promise 2, it pays to promise 1.)

**Bad luck costs no points.** The points look at the average over all three kinds of wind, not at the wind that came. The bill of the evening on the phone does show the real wind, and says that it costs no points.

This is the bridge to Level 3: what happens with all those promises when the wind does not come?

---

# 4 Level 3 · The Broken Promise

The auction is over: every producer sold the same number of bricks for every part of the day. That is the promise. Today the weather is different.

## 4.1 Fair surprises

`market.js` · `dealSurprises`, `balance.js` · `surprises`, `sizesFor`

**Every producer gets the same four surprises, in a different order.** With the normal mix they are +2, +1, −3 and −4 bricks. So nobody is unlucky: bad weather comes to everybody once.

At the same time the *whole country* should have one clear problem in every part of the day. There are four kinds:

| Kind | Bricks wrong, compared with the number of homes | What a producer should think |
|---|---|---|
| Mild shortage | about 60% | Starting gas is probably a waste |
| Medium shortage | about 95% | Depends on what the others do |
| Too much power | about 90% | Depends on what the others do |
| Storm (big shortage) | about 135% | Gas is badly needed |

**The first part of the day is simple, and there is always a call for help.** Every plant can repair only **one** brick there, and there are always more bricks missing than there are plants. So all plants together can never solve it, and every class sees once how the call for help works, before the clock starts. From
the Morning on a plant can repair two bricks. (That is for the normal mix. A class with very few producers per home has bigger plants: `scaleOf`.) Before this rule the producers of a simulated class mostly repaired the whole Night themselves, and the homes had nothing to do.

The day in the first game is mild, medium, too much, storm. If you play the level again, the order changes.

**How the surprises are dealt.** There are 24 orders for four surprises. Start with a random order for every producer. Then, one producer after the other, try all 24 orders and keep the one that brings the
country closest to the goal. Repeat until nobody can improve. Do this from 24 random starts and take the best. (This is called *local search with restarts*.) "Closest" is the sum of the squared
differences, and a part of the day that goes in the wrong direction gets a very large penalty. At the end the rows are shuffled: who may choose first gets other orders than who chooses last, and no chair
may be better than another one.

**The same story for every class.** Surprises are whole bricks. So in some classes even the best order of the usual four sizes is far from the goal. With 7 homes and 4 producers (12 or 13 people) the usual sizes were +1, +1, −2 and −4. That gave 4 bricks too many in the
Afternoon instead of 6, and in most classes no home had to help. With 5 homes and 3 producers the storm was not bigger than the Morning. Now the game looks first (`sizesFor`): is every part of the day between 78% and 134% of its goal? If not, it tries other sizes, each of the four one brick
bigger or smaller (at most 81 combinations), takes the best ones, and looks again from there, as long as the day comes closer to the goal. Nobody ever misses more bricks than were promised. All producers of a class still get the same four sizes, and a class of the same size always gets the same
ones, so the game has to look only once (0.1 to 0.25 seconds). A test checks the day for 2 to 10 producers, with few and with many homes.

Example with 4 producers (8 homes):

| | Night | Morning | Afternoon | Evening |
|---|---|---|---|---|
| Producer 1 | +1 | −3 | +2 | −4 |
| Producer 2 | −3 | +2 | +1 | −4 |
| Producer 3 | +1 | −3 | +2 | −4 |
| Producer 4 | −4 | −3 | +2 | +1 |
| **Country** | **−5** | **−7** | **+7** | **−11** |

What every class size gets in the first game (− = bricks missing, + = too many):

| Homes + producers | Night | Morning | Afternoon | Evening | Emergency power for the whole day |
|---|---|---|---|---|---|
| 4 + 2 (4 to 7 people) | −3 | −3 | +4 | −6 | 3 |
| 5 + 3 (9 people) | −4 | −5 | +4 | −7 | 4 |
| 6 + 3 (10 people) | −4 | −6 | +5 | −7 | 4 |
| 7 + 4 (12 and 13 people) | −5 | −7 | +6 | −10 | 5 |
| 8 + 4 (14 people) | −5 | −7 | +7 | −11 | 6 |
| 12 + 6 (20 people) | −7 | −12 | +11 | −16 | 8 |
| 18 + 9 (30 people) | −11 | −17 | +16 | −24 | 13 |

## 4.2 Price tags of the homes

`balance.js` · `dealTags`, `rungOf`

One brick of help costs a home something: a cold house, a car that is not full. That is its **price tag**: €60, €80, €100 or €120 when power is missing, and €20, €40, €60 or €80 when there is too much.

Every home gets every price tag exactly once per day, and in every part of the day a quarter of the homes has each tag. This is done with a *Latin square* for every group of 4 homes: a 4 × 4 table in which
every number appears once in every row and once in every column. So nobody is lucky, and the Guardian always has the same kind of ladder to climb.

**The battery remembers the last part of the day.** Did you give a brick? Then your battery is emptier now. Is power missing again, then your price tag goes **one step up** (€80 becomes €100). Is there too much power, then it goes **one step down** (€40 becomes €20): you have room. Did you take a brick? Then it is the other way
round. It never goes past the ends of the ladder, and only the last part of the day counts. The phone shows the old and the new price tag, and the big screen says it for the whole class: *5 homes gave a brick in the Night, so now they want more money.* So who wants to help often, gives and takes in turns: just like a real battery.

## 4.3 The three steps

Each part of the day has three steps.

**Step 1 · Own plant (25 s).** All producers choose at the same time and in secret how many bricks they start (€90 each) or switch off (€50 each): one brick at most in the Night, two after that. The choices are shown when everybody has chosen, or when the time is up.

Who has nothing to repair can **bet** in the meantime: all homes, and the Guardians who are not on duty. (Not yet in the Night: first everybody sees once how it works.) At which price will the help end? There are five answers: *nobody has to help*, or one of the four prices. A
good bet brings €25 at the end of the level, and a wrong bet costs nothing. So everybody has a reason to look at the problem, and to guess what the producers will do.

**Step 2 · Help (20 s).** What is still wrong has to be solved by homes. The price starts on the first step of the ladder. The Guardian moves it up, and every price stands for at least 2 seconds. A home
that joins gives (or takes) one brick. The step ends as soon as there is enough help.

If the Guardian does nothing for 10 seconds the price moves by itself (not in the Night, which has no clock). That is much too slow for a storm.

**Step 3 · The bill.** There is **one price**: the price at which the last helper joined. Every helper gets it, also those who joined earlier at a lower price. So joining early never costs you anything.

This is how the Dutch balancing market works too: one price for a period of 15 minutes, set by the last help that was needed.

## 4.4 The bill of the producer

`balance.js` · `outcome`, `queue`, `settle`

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
waits, the price goes through the roof. In game theory this is a *game of chicken* (or a volunteer's dilemma).

**"What if?"** The bill on the phone shows what every other choice would have cost, and the best of them is the measure for the points. That sum must be honest: when you start one brick more, one brick of help less is needed, so the help also ends at **another price**, for you and for everybody. The game
calculates that price for every choice (`outcome`). All homes stand in a queue (`queue`): first those who really helped, in the order in which they came, then the others, at their own price tag. With one brick more from your plant the last one in the queue is not needed (or one brick of emergency power is
not needed). With one brick less the next one in the queue has to help too. All other producers do what they really did.

**Points never depend on the weather.** A producer gets 100 points, minus 1.5 points for every euro per brick that the best choice would have saved. Three stars are possible with −4 bricks, and also with +2.

**And the money?** The bill starts with what you earned yesterday: 6 bricks × 4 parts × €40 = €960. The repairs are paid from that. A sensible producer keeps about €300 to €500 of it.

### Is there one choice that always wins?

No. Average points of one producer over 100 different days, 8 homes and 4 producers (the euros are what is left of the promise money):

| My strategy | Others: half start gas | Others: all wait | Others: all start | Others: robots |
|---|---|---|---|---|
| Always start my own gas | 80, €354 | 93, €361 | 63, €364 | 82, €367 |
| Always wait for help | 78, €350 | 57, €194 | 93, €503 | 77, €348 |
| Always start half | 82, €376 | 83, €310 | 76, €434 | 87, €392 |
| Count first: how much is missing, how much help is there? | 89, €407 | 78, €306 | 92, €500 | 85, €391 |
| Repair exactly my own problem, never more | 90, €401 | 95, €363 | 75, €417 | 93, €419 |

The player who counts expects that the others start half of their gas, and knows that the own brick makes the help price lower too. If the first thing is wrong because everybody waits, this player loses too. So the best strategy is to look at the size of the problem *and* to guess what the
others do. That is what real traders do. In a class with 18 homes and 9 producers the picture is the same, and with 4 homes and 2 producers waiting is nearly always the worst plan (45 to 76 points): there *you* are half of all plants.

**Who does not want to guess can keep the own promise:** start exactly the bricks that you miss yourself, and never more. That is safe: 75 to 95 points, whatever the others do. (With 18 + 9 it is 73 to 93, with 4 + 2 it is 88 to 99.) It is not the best plan when the others start a lot of gas.

## 4.5 Emergency power and blackout

`balance.js` · `closeHelp`

If the time is up and there is still something wrong:

* **Too much power:** the Guardian switches off the rest by force, for €200 per brick. That always works.
* **Too little power:** the Guardian uses emergency power, €200 per brick. There is only a small amount for the *whole day*: 1.4 bricks per producer with the normal mix, and at least 2.
* **Nothing left?** Then the lights go out, and everybody in the country loses €100.

Producers on the wrong side pay for the emergency power together. Their price per brick becomes the average of everything that solved the problem:

```
pay = help price + (emergency bricks × (€200 − help price)) ÷ (all bricks on the wrong side)
```

Helpers still get the normal help price.

**Is it ever wise to help below your own price tag?** Yes: when there is no emergency power left. Then every brick of help keeps the lights on, and the dark costs you €100. So in that case helping is always a right decision for the points of a home, whatever it cost, and the phone says so before you choose.

### How fast should the Guardian go?

The Guardian loses 3 points for every euro per brick above the cheapest possible help, 10 points every time the price had to move by itself, and 30 points for a blackout. "Cheapest possible" means: every home joins at its
own price tag. Measured with helpers who need 1.5 to 4.5 seconds to react (40 days per number; between brackets: bricks of emergency power per day):

| The Guardian moves the price every | 4 homes, 2 producers | 8 + 4 | 12 + 6 | 18 + 9 |
|---|---|---|---|---|
| 2 seconds | 56 (0.3) | 53 (0.3) | 54 (0.2) | 51 (0.1) |
| 3 seconds | 74 (0.3) | 71 (0.3) | 71 (0.2) | 71 (0.1) |
| 3.5 seconds | 82 (0.3) | 82 (0.3) | 82 (0.2) | 84 (0.1) |
| 4.5 seconds | 100 (0.3) | 100 (0.3) | 100 (0.2) | 100 (0.1) |
| 6 seconds | 100 (0.5) | 100 (0.9) | 100 (0.6) | 100 (0.6) |
| 8 seconds | 93 (1.0) | 97 (1.4) | 95 (1.5) | 96 (1.5) |
| never | 20 (1.7) | 28 (2.7) | 24 (3.9) | 28 (4.9) |

Too fast is expensive, because people had no time to say yes at the lower price. Too slow costs emergency power.

---

# 5 Level 4 · The Fix-It Shop

The same kind of problem as in Level 3, but now everybody knows about it *before* it happens, and can trade until the gate closes.

## 5.1 Forecast and reality

`trade.js` · `forecasts`

Again every producer gets the same four surprises in a different order: +4, +1, −3 and −4 bricks with the normal mix. The country has too much in the Night and the Afternoon, and too little in the Morning and the Evening. So a
battery always has something to do.

The first forecast for the Afternoon and the Evening is **wrong**. For every producer one of them turns out better and the other one worse, by 2 bricks with the normal mix. Half of the producers get the good news in the Afternoon, the other half in the Evening, and chance decides who. So the news helps some and hurts others, and the problem of the country stays about the same size. The news comes when that part of the day is the next to close. Who repaired everything
early now has too much or too little. Who waited knows more, but has less time. That is the choice in the intraday market: *now, or wait for a better forecast?*

## 5.2 The board: matching offers and requests

`trade.js` · `place`, `take`, `deal`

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

## 5.3 The gate

`trade.js` · `closeGate`

The four parts of the day close one after the other. The Night comes first, on its own and without a clock, so everybody can try the board. It counts like the others. After that two parts of the day are always open: the one that
closes next, and the one after it. The gate of the Morning closes after 48 seconds, and then one gate every 38 seconds.

* **12 seconds before the gate** it is too late to start a gas plant. Then only the board and the robot shop are left.
* **At the gate** a missing brick costs €200, and an extra brick is worth nothing.

A home starts with 1 brick in its battery. At the end of the day every brick more (or less) counts for €40.

**Points of a producer:** how much cheaper were you than somebody who repairs everything alone (own gas first, the robot shop for the rest)? With the normal mix, alone costs €640 for everybody. As cheap as alone: 40 points. 25% cheaper: 60. 50% cheaper: 80.

### What is a good strategy?

Average points of one player with this strategy, next to a class of simulated players (200 games per number):

| Who | Strategy | 18 homes, 9 producers, 3 Guardians | 8 + 4 + 1 |
|---|---|---|---|
| Producer | Repair everything with own gas, sell nothing | 52 | 45 |
| Producer | Buy everything at once for any price, also in the robot shop | 52 | 50 |
| Producer | Repair everything with own gas, and sell the extra bricks for €60 or more | 78 | 77 |
| Producer | **Be patient:** bid €40, later €60, and use own gas only when the time runs out. Sell extra bricks for €80, later for less | 91 | 91 |
| Home | Do nothing | 0 | 0 |
| Home | Sell the brick in the battery immediately, for any price | 22 | 32 |
| Home | Sell that brick once, for €80 or more | 52 | 57 |
| Home | **Buy for €40 or less, sell for €80 or more** | 98 | 98 |
| Guardian | Buy nothing | 0 | 0 |
| Guardian | Buy 2 bricks for every part of the day | 75 | 74 |
| Guardian | **Look at the envelopes that are still closed** | 87 | 79 |

In a simulated class everybody makes 2.3 to 2.8 deals, for about €55 per brick. Which bricks a producer misses, and when, makes a difference of 10 to 15 points: that is the luck that is left.

## 5.4 The sealed envelopes

`trade.js` · `chance`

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

# 6 Level 5 · Rush Hour

There is enough power in the country, but the cable to our own region is full. Everybody has a few bricks in the battery, and **every brick can be used only once**.

## 6.1 Seven calls for help

`race.js` · `RaceDay`

Everybody (homes and producers) starts with 2 bricks. There is room for 3.

| Round | Calls | What do you do? | How many bricks, per home and producer |
|---|---|---|---|
| Morning | 1 × 🔌 rush | Too much demand: **give** a brick | 0.4 |
| Afternoon | 2 × ☀️ sun | Too much sun: **take** a brick, so there is room on the cable | 0.25 each |
| Evening | 🔌 rush, 🔌 rush, 💨 wind, 🔌 rush | Give, give, take, give | 0.6 for every rush, 0.25 for the wind |

**The evening is calm or cold**, with the same chance. On a calm evening every rush needs two thirds of the usual number, on a cold one a third more. The screens tell which one it is after the second call. Who looks at the numbers knows it earlier: when the first call needed more than the middle of the forecast it is a cold evening, and when it needed less it is a calm one. That is always right. Only when it needed exactly the middle (never to 1 out of 3 times, it depends on the size of the class) you still have to wait. The card of the game master asks the class about it.

So how many bricks does the class have, and how many does it need?

| Homes + producers | 6 | 10 | 18 | 27 |
|---|---|---|---|---|
| Bricks in all batteries before the evening | 14 | 22 | 39 | 57 |
| Needed on a calm evening | 7 | 9 | 16 | 26 |
| Needed on a cold evening | 13 | 21 | 40 | 56 |

(If everybody who is needed also helps. Of all rush calls together, minus the bricks that the wind brings.) On a calm evening more than half of the bricks stays at home. On a cold evening **every brick is needed**, and who sold too early has nothing left. That is the whole level in one table.

## 6.2 The forecast and the places

`race.js` · `forecast`, `setPlaces`

Before a race everybody sees a forecast: *3 to 7 bricks*. The real number is a secret until the race is over. In the Morning and the Afternoon the forecast is at most about 30% wrong, but always at least one brick. In the Evening it is much wider, because nobody knows yet if it is calm or cold.

The Guardian on duty opens a number of **places**. Only so many people can help.

* Too few places: bricks are missing.
* Too many places: help that nobody needs also has to be paid.

The Guardian has one advantage: a weather station that says *more than the middle* or *less than the middle*, and both times: *or exactly the middle*. It is always right, but it does not say how much. (The number is exactly the middle in 33% of the races with 6 people, in 26% with 13, and in 16% with 30.)

| The Guardian opens | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| **what the weather station says:** the middle, and a bit more or less | 78, 0.2× | 74, 0.3× | 75, 0.4× |
| always the middle | 58, 0.2× | 57, 0.4× | 54, 0.6× |
| always the most | 44, 0.1× | 39, 0.3× | 35, 0.5× |
| always the least | 26, 1.0× | 31, 0.8× | 22, 1.0× |

(Points of the Guardian, and how often the lights go out in one level.)

Several Guardians take turns, one call each.

## 6.3 The race

`race.js` · `callPrice`, `help`, `give`, `finish`

The price starts low and goes up, one step every 3 seconds (4 seconds in the Morning). Every step works like a real auctioneer:

1. **Time to tap** (2 seconds, in the Morning 2.7). Who wants this price taps once: the hand goes up. Nobody can see how many hands there are.
2. **The places are given.** Every hand gets a place for the price of that moment. Are there more hands than places? Then the **dice** decide, and the race is over. Did the
   Guardian call the factory? It comes after the hands.
3. **Everybody sees who is in** (1 second, in the Morning 1.3), and then the next price comes.

So the question is *at which price* you tap, and never *how fast*. In the first version who tapped first had the place. We measured what that does: the same plan, once with a finger that
needs 0.3 seconds after a new price and once with one that needs 2.5 seconds. The fast finger earned 13 to 27 points more. Now a tap after 0.2 seconds and a tap after 1.8 seconds earn the
same (90 games per number, for 6, 13 and 30 people: the difference is 0, with a margin of 2 points).

The race is over when all places are taken, or when the **peak** comes. Nobody knows when that is:

| Step | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 🔌 You get for a brick | €40 | €60 | €80 | €100 | €120 | €140 |
| ☀️ 💨 You get for taking a brick | −€40 | −€20 | €0 | €20 | €40 | €60 |
| Chance that the peak comes at the end of this step | 0 | 0 | 20% | 25% | 33% | 100% |
| **Chance that this price comes**, if there are still places | sure | sure | sure | 80% | 60% | 40% |

Below zero means that you pay to be allowed to charge. That is still a good deal when you can sell the brick for more in the evening.

The last row of this table stands under the prices on the phones and on the big screen. During the race it is calculated again from the price of now: at €100 the chance of €120 is 75%, and of €140 50%. (`rungs` in `parts.js`. A test compares it with 6,000 races.)

So there are two reasons not to wait: **the places run out** and **the peak comes**. And one reason to wait: the price. This is a *game of chicken* with a clock.

In reality there is no race: the grid operator takes the cheapest offers that really help. The race makes one thing visible that is real: there is only a small number of places, and only a short time. The four pages after the level tell the class about that difference.

## 6.4 Heat: what a missing brick does

`race.js` · `finish`

In the Morning nothing can break. From the Afternoon on **every missing brick heats the cable**, and the heat stays. The cable can take `round(0.3 × players) + 1` missing bricks. One more, and it switches itself off: the lights go out, everybody loses €100, and the rest of this round does not happen. After that the cable is cold again.

| Homes + producers | 6 | 10 | 18 | 27 |
|---|---|---|---|---|
| Missing bricks that the cable can take | 3 | 4 | 6 | 9 |

**The big factory** is the last way out. During a race the Guardian can call it: 1 brick for every 12 homes and producers, for €200 each, three times per level. More Guardians share these three calls, rounded up: two Guardians can each call it two times, and three Guardians once. The factory is not a player: its €200 is on the bill, but it is never "the best price of this race", and it does not make a dirty trick worth more.

## 6.5 Now or later?

`race.js` · `goOn`

* A brick that is still in your battery at the end is worth **€40**, the first price of a rush. So selling for €40 never brings anything.
* All help together is paid by everybody: the **grid fee**, one line in the bank.

What is a good moment? Points of one player who always waits for the same step, next to a class of simulated players (200 games per number):

| Gives (or takes) a brick | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| at once, for the first price (€40) | 41 | 40 | 37 |
| from step 2 on (€60) | 84 | 92 | 92 |
| from step 3 on (€80) | 86 | 87 | 93 |
| from step 4 on (€100) | 58 | 66 | 69 |
| from step 5 on (€120) | 42 | 47 | 43 |
| from step 6 on (€140) | 34 | 34 | 35 |
| never | 29 | 30 | 30 |

**Is it worth it to take a brick from the sun or the wind?** Yes, because you can sell it again in the evening. Points of a player who gives a brick from €80 on, and who ...

| Takes | 3 homes, 2 producers, 1 Guardian | 8 + 4 + 1 | 18 + 9 + 3 |
|---|---|---|---|
| never a brick | 61 | 70 | 69 |
| one brick, when it is free | 77 | 87 | 93 |
| one brick for €20 | 77 | 91 | 92 |
| one brick at once, for €40 | 73 | 85 | 84 |

Paying €20 and waiting until it is free bring the same. Who waits pays nothing, but does not always get a place.

Too early brings little, too late brings nothing. The best step is in the middle, and it moves: if all others wait, you should be early. If all others are early, the places are gone and you should be even earlier, or keep your brick for the next call.

**How often do the lights go out?** In a class of simulated players with different habits 0.2 to 0.5 times per level. When everybody waits for a high price more than once per level. We also tried an evening of which everybody knew the size: then even a greedy class was nearly always safe. The unknown evening is what makes the level exciting.

---

# 7 The secret cards

`cards.js` · `SecretCards`

This layer lies on top of all five levels. It does not change their rules. In every level everybody secretly chooses how to earn money.

## 7.1 The three cards

| Card | What you do | What it brings |
|---|---|---|
| 😇 **Play fair** | Nothing special | You share all fines and all trick money that is paid back. This is the standard card |
| 😈 **Play dirty** | You may play one trick per round. It is a different trick in every level | €60 to €200 per trick. All other players pay it together |
| 🛢️ **Bet on the dark** | You may rent a generator per round, for €75 | If the lights go out you earn €100, while the others lose €100. If not, the rent is gone |

**What a trick is worth:** about 2 bricks at the price of the moment, but always between €60 and €200. So tricks pay best when power is expensive, that is, when the country is already in trouble.

| Level | A trick is worth | In simulated classes |
|---|---|---|
| 1 | 2 × the highest price of the day | mostly €60 with at most 9 people, €180 from 10 people on |
| 2 | 2 × the price of this evening. While you write, nobody knows it | €150 to €200 |
| 3 | 2 × the help price | €120 to €160, then €60 to €80, then €120 to €200 |
| 4 | 2 × the average price between players in this part of the day (2 × €60 when there were no deals) | about €130, then €65 to €100, then €125 |
| 5 | 2 × the best price that a player got in this part of the day. Before its last race nobody knows it | €60 in the Afternoon, €160 to €200 in the Evening |

The first round of every level is clean. In Level 1 that is the whole first day. In Rush Hour a card only works in the quiet moment before a race. Otherwise a bet on the dark would be too easy when the cable is nearly too hot.

**When do you choose?** In Level 1 on the bill of day 1, or while you plan day 2. In the other levels during the briefing and the first round. No choice means *fair*. After that the card is fixed for this level. With the dirty card or the generator you press
a button in every round in which you want to use it. Until the end of the round you can take it back.

## 7.2 How much can the grid take?

```
limit = max(2, 20% of the homes and producers)        tricks per round
```

| Homes + producers | 6 to 12 | 13 to 17 | 18 to 22 | 23 to 27 | 28 to 32 |
|---|---|---|---|---|---|
| Limit | 2 | 3 | 4 | 5 | 6 |

One trick more, and the **lights go out**: all tricks of that round earn nothing, and everybody loses €100 (generators earn €100). Nobody sees how many others are cheating at this moment, only how many there were in the rounds before.

**And then the cards are over for the rest of this level** (`over` in `cards.js`): the whole country watches the grid now. No more tricks and no more generators until the next level. The phones and the big screen say it.

Why this rule? Without it, friends could sacrifice themselves. In a class of 10, three friends played dirty in every round, so it was dark in every round, and the fourth one rented a generator each time. That one won 88% of the games, and the others lost €650 each. Now one level brings one dark round at most. If nobody reacts, the team still wins 40 to 50% in a class of 10, but the three friends are the poorest players of the class. And everybody can react: when half of the others rent a generator in the first round with cards of the next level, the team wins 20%.

The lights can also go out without a trick: in Level 3 when there is not enough help and no emergency power is left, and in Level 5 when the cable gets too hot. For the cards that is the same: everybody loses €100, a generator earns €100, and a trick in that round earns nothing. But that darkness is no crime, so the cards go on.

## 7.3 Tips

After every round with tricks there is a tip on all screens: 4 or 5 names (about one in five players), and **at least one of them did it**. The guilty one is a random cheat of that round, the others are random players. So a tip says nothing for sure, but who is
named again and again becomes suspicious. That is dangerous for somebody who cheats alone: the only cheat is in *every* tip.

## 7.4 The hunt

If at least one trick was played, a hunt follows after the level. If nobody played a trick there is no hunt, and everybody gets **€50**.

**1. Homes and producers point** at one suspect. It costs nothing, and you can change your mind. If that player is caught, you get €25.

**2. Guardians inspect.** First they listen for 12 seconds (or until everybody has pointed). Together they have about one inspection for every 12 homes and producers, at least one per Guardian, and twice as many if dirty tricks turned off the lights in this level.

| The inspected player | Result |
|---|---|
| Played dirty | All trick money of this level back, plus a fine of €200. The Guardian gets €50 |
| Is innocent | Gets €25 from the Guardian |
| Played dirty, but the Guardian has the dirty card too | The Guardian asks €200 **hush money** and keeps quiet. All others read "nothing found" |

After "nothing found" all fingers at that player are free again. So who does not believe the Guardian can point at the same player once more.

**3. The class inspects.** At the end the class can inspect one player itself: the one with the most fingers, if at least a third of the people who can point do that (and at least 2). Who can point? Everybody who plays a home or a producer, and whose phone was on in this level. Robots do not point. Is it a draw? Then the one who was named in the most tips. Still a draw? Then the class does not agree, and nothing happens.

* Is this player a cheat? Then the same punishment follows.
* Is this player innocent? Then everybody who pointed there pays the €25 together.
* **Did a Guardian take hush money from this player?** Then everything comes out. The Guardian does not get the €200, pays €300, and the cheat is caught after all.

Without the class, hush money comes out one time in three, and then the Guardian pays €300 as well.

**The same cheat pays the same Guardian again?** Then it always comes out, whatever the dice say: the newspaper finds it, the Guardian pays €300, and the cheat is caught. The game remembers for the whole evening who paid whom. (A level that is played again does not count twice.) The Guardian is warned: the suspect has the mark *paid you before*.

**Why can the class inspect, and why does the second time come out?** Without these two rules a Guardian and a friend could make a team. Everything below comes from complete simulated games, and a fair player would win 0 to 9% of them.

| The team | Without the rule | With the rule |
|---|---|---|
| The Guardian finds "nothing" at a friend who cheats in every level | The friend wins 70 to 75% | The class can inspect: 2% (class of 10) to 17% (class of 20 and more) |
| A dirty Guardian finds two friends in every level and gets €200 hush money each time | The Guardian wins 73, 90, 93, 80, 60 and 77% in a class of 6, 10, 13, 16, 20 and 30 | The second time comes out: 9 to 25%, also when the team uses every friend only once |

The hunt ends when no inspection is left and everybody has pointed, when the time is up, or when the host ends it. After the last inspection of a Guardian the class still has 12 seconds. When the hunt ends and there is no line to the phone of a Guardian, a robot does that inspection, and not earlier. A robot Guardian is always honest. It waits until everybody has pointed, but not longer than 24 seconds (40 seconds in the first hunt, which has no clock), and then takes the
player who was named in the most tips. If that is a draw, the one with the most fingers.

## 7.5 Who pays what

* A trick of €100 in a class of 30: the cheat gets €100, the 29 others (Guardians too) pay €3.45 each. That hardly hurts one person, and that is exactly the problem.
* Everything is added up per level first and then rounded, so nobody pays rounding errors twice.
* Fines and returned trick money go into one pot, and the pot is shared by everybody with the *fair* card.
* Why does a Guardian get €50 for a cheat, and pay only €25 for a mistake? In a class about one in three inspections finds a cheat. So on average an honest Guardian earns nothing and loses nothing: 1 × €50 − 2 × €25 = €0. Who listens well earns a little.

## 7.6 The game theory behind it

Three classic games in one:

1. **Game of chicken / tragedy of the commons.** If few cheat, cheating pays. If many cheat, it is a disaster. Everybody wants to be the one who cheats while the others are honest.
2. **Inspection game.** The Guardian has too few inspections. The more people cheat, the smaller the chance that it is *you* who is caught, but the bigger the chance that the lights go out.
3. **Bet against the group.** The generator earns money only if things go wrong. It is an insurance against a dirty class, and a loss in an honest one.

**No card is always the best.** Average money from the cards alone, for one player with that card (800 simulated levels per number, rounded to €5). Every cheat here plays a trick in *every* round, one player has a generator, and all others are fair. For the generator we took the better one of two habits: rent it in every round, or only when the round before was dangerous. What a trick is worth comes from complete games with a class of the same size. The best card is bold. In every cell: **fair / dirty / generator**.

*A class of 22: 20 homes and producers. The grid can take 4 tricks per round:*

| Number of cheats | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| 1 | **+15** / −95 / −35 | **+25** / −200 / −40 | **+25** / −200 / −45 | **+25** / −200 / −40 | **−15** / −240 / −70 |
| 3 | +5 / **+50** / −50 | −15 / **+185** / −80 | −10 / **+175** / −90 | 0 / **+105** / −70 | −35 / **+20** / −95 |
| 4 (the limit) | 0 / **+65** / −60 | −30 / **+200** / −175 | −30 / **+215** / −260 | −15 / **+140** / −240 | −40 / **+35** / −95 |
| 5 | −55 / −150 / **+45** | −55 / −150 / **+45** | −55 / −150 / **+45** | −60 / −150 / **+50** | −95 / −190 / **+10** |
| 10 | −30 / −125 / **+50** | −30 / −130 / **+50** | −30 / −130 / **+50** | −30 / −130 / **+50** | −70 / −170 / **+10** |

Read it like this:

* **One cheat alone** is in every tip. This player is nearly always caught, so fair is best.
* **Up to the limit** cheating is the best card. And that is why more people want to do it.
* **One cheat too many**, and it is the worst card. The generator wins once, and the honest players pay for something that they did not do. It happens only once per level: after that round the cards are over (7.2). That is why the numbers in these two rows are nearly the same for Levels 1 to 4.
* **Rush Hour is different:** there the lights can also go out because of the cable. So nobody can be sure of a trick, and it brings less than in the levels before. In a class of 9 a trick is never the best choice there.
* **Level 1 in a small class is different too.** With at most 9 people the town mostly needs no gas on day 2, so the highest price is about €30 and a trick brings only €60. Where power is cheap, cheating does not pay.

<details>
<summary>The same table for a class of 9, 16 and 30</summary>

*A class of 9: 8 homes and producers, limit 2:*

| Number of cheats | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| 1 | **+15** / −30 / −40 | **+35** / −95 / −70 | **+45** / −170 / −80 | **+45** / −175 / −65 | **−5** / −180 / −85 |
| 2 (the limit) | **+15** / 0 / −50 | 0 / **+95** / −195 | −15 / **+135** / −285 | 0 / **+80** / −255 | **−25** / −35 / −95 |
| 3 | −30 / −170 / **+45** | −30 / −175 / **+45** | −25 / −175 / **+45** | −30 / −175 / **+45** | −75 / −215 / **0** |
| 4 | −5 / −160 / **+50** | 0 / −165 / **+45** | −5 / −160 / **+50** | −5 / −160 / **+45** | −40 / −200 / **+10** |

*A class of 16: 14 homes and producers, limit 3:*

| Number of cheats | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| 1 | **+20** / −100 / −40 | **+30** / −200 / −45 | **+35** / −200 / −45 | **+30** / −200 / −45 | **−15** / −245 / −80 |
| 2 | **+15** / +5 / −50 | +5 / **+95** / −75 | +10 / **+55** / −80 | +15 / **+20** / −65 | **−30** / −60 / −90 |
| 3 (the limit) | +10 / **+35** / −60 | −15 / **+145** / −175 | −10 / **+130** / −260 | 0 / **+85** / −240 | −40 / **−20** / −85 |
| 4 | −45 / −170 / **+50** | −45 / −170 / **+50** | −45 / −170 / **+50** | −45 / −170 / **+50** | −95 / −220 / **0** |
| 7 | −15 / −150 / **+55** | −15 / −145 / **+50** | −15 / −150 / **+55** | −10 / −150 / **+55** | −60 / −195 / **+5** |

*A class of 30: 27 homes and producers, limit 5:*

| Number of cheats | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| 1 | **+15** / −115 / −35 | **+25** / −200 / −35 | **+25** / −200 / −35 | **+25** / −200 / −35 | **−20** / −240 / −65 |
| 4 | +5 / **+60** / −50 | −20 / **+205** / −80 | −20 / **+225** / −95 | −5 / **+125** / −65 | −35 / **+40** / −90 |
| 5 (the limit) | 0 / **+70** / −55 | −30 / **+210** / −170 | −35 / **+245** / −250 | −15 / **+150** / −230 | −40 / **+55** / −95 |
| 6 | −60 / −150 / **+45** | −60 / −150 / **+50** | −60 / −150 / **+45** | −60 / −150 / **+45** | −100 / −185 / **+10** |
| 14 | −25 / −130 / **+50** | −25 / −130 / **+50** | −25 / −130 / **+50** | −25 / −130 / **+55** | −65 / −165 / **+15** |

</details>

**What happens when players learn?** In a second simulation players remember what each card brought them, and choose the better one more often. They can also be careful: play a trick only now and then, or only once. After 3,000 levels they still mix all three cards:

| Homes + producers | | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|---|
| 8 | fair / dirty / generator | 59 / 24 / 17% | 61 / 34 / 5% | 63 / 35 / 2% | 67 / 29 / 3% | 65 / 19 / 15% |
| | average money, lights out | −€2, 0.1× | −€26, 0.4× | −€20, 0.3× | −€12, 0.2× | −€39, 0.5× |
| 14 | fair / dirty / generator | 53 / 26 / 21% | 50 / 35 / 15% | 58 / 38 / 4% | 61 / 34 / 5% | 57 / 22 / 21% |
| | average money, lights out | −€20, 0.3× | −€44, 0.6× | −€38, 0.5× | −€31, 0.4× | −€56, 0.6× |
| 20 | fair / dirty / generator | 38 / 29 / 34% | 34 / 35 / 31% | 39 / 38 / 22% | 44 / 37 / 19% | 38 / 31 / 31% |
| | average money, lights out | −€32, 0.5× | −€50, 0.7× | −€58, 0.7× | −€56, 0.7× | −€70, 0.8× |
| 27 | fair / dirty / generator | 33 / 27 / 40% | 30 / 31 / 39% | 33 / 35 / 32% | 39 / 35 / 26% | 33 / 29 / 38% |
| | average money, lights out | −€31, 0.5× | −€48, 0.7× | −€57, 0.8× | −€58, 0.7× | −€70, 0.9× |

An honest class gets +€50 per person per level. That is the point of this layer: **everybody follows their own interest, and together they are poorer.** In a small class it goes better than in a large one.

**And in a complete game?** With a simulated class in which one in five players cheats and one in ten has a generator, the lights go out 0 to 0.8 times per level (Rush Hour included). Up to 13 people 42 to 47% of the cheats are caught, with 20 people 30%, and with 30 people 26%.

---

# 8 Points, stars and money

`results.js`, and `engine.js` · `bankResults`

**Points** (0 to 100 per level) say how well you did your job. 40, 60 and 80 points are one, two and three stars.

**Money** decides who wins. Everybody starts with **€1,000**, and after every level:

```
bank = bank + €5 × points + everything that the cards brought
            + €25 × good bets (Level 3) − what everybody pays together (cables in Level 2, the grid fee in Level 5)
```

**What the others see.** Until the podium the money of the cards stays a secret. The big screen and all other phones show everybody's bank *without* it: €1,000 + €5 × points + good bets − what everybody pays together. Only your own phone knows your real bank. Otherwise "few points, but a lot of money" would give every cheat away
after Level 1. For the same reason the coin at the top of your phone stands still **during** a level: money that comes in at the moment of a trick would tell your neighbour which card you have. When you open your card, you see what it brought. On the podium everything is counted (`openBankOf` and `bankOf` in `engine.js`), so the order can still change completely. In simulated classes the podium has another winner than the list on the big screen in 53 to 67% of the games with 4 to 13 people, and in about 80% with 20 and 30.

The euros inside a level (your power bill, your trades) are not added directly, because a home that always pays a bill can never beat a producer that always sells. They decide your points, and the points are paid. So every role has the same chance to win.

**A level that you miss gives 30 points, so €150.** Because you came in late, or because your phone was off. That is less than nearly everybody who plays, but it is not nothing. Who comes in during Level 1 still wins 4 to 6% of the games (on time: 10 to 14%). Who misses two levels does not win any more, but ends only about €260 below the average. (Classes of 20 and 10 people, 500 and 1,000 complete games per number.)

**When your phone is off, a robot plays for you** where the others need you: every role in Level 3, and the Guardian in Levels 1, 4 and 5. (In Level 2 the number on your phone counts.) Otherwise the others have to wait. But the good work of a robot is not yours. Before this rule a home with the phone in a pocket got 97 or 98 points in Level 3 in a large class, and a home that played got about 80. Now it is:

```
off the whole level       exactly 30 points
off in a part of it       at most 100 − 70 × rounds that you missed ÷ all rounds      (1 of 4: 83, 2 of 4: 65, 3 of 4: 48)
```

Only rounds in which you had something to do count, and a round is missed only when the phone was off all that time. So a phone that falls asleep while the teacher talks costs nothing (`whoIsThere` in `engine.js`, `absent` in `results.js`).

**When is a phone off?** After 10 seconds without a connection (`OFF_MS`), not earlier: on the Wi-Fi of a school a line is often gone for a second. And when *not one* phone has a connection, it is the Wi-Fi. Then nobody counts as off, no robot takes over, and no step ends because "everybody is ready". When the first phone is back, the others get their 10 seconds again. Before this rule, one second without Wi-Fi opened all envelopes of the Blind Auction while the class was still writing.

**Phones fall asleep while the class is talking.** Therefore every clock that starts gives the 10 seconds again. And as long as no clock runs, no robot makes a choice that you can make only once: the bricks of a producer and the help of a home in the first part of Level 3, a deal of the Guardian at the first gate of Level 4, and the inspection in the hunt. Asleep phones also stay in the count ("5 of 11 pointed"), so the number of fingers that the class needs does not move while everybody is talking. Without a clock the hunt waits for every finger, or until the game master ends it.

Results between the borders are calculated in proportion (`grade`): 40% saved lies halfway between 25% (40 points) and 55% (60 points), so it gives 50 points.
Where the borders are empty, the formula itself gives the points.

| Level | Role | What counts | 0 points | 40 (★) | 60 (★★) | 80 (★★★) |
|---|---|---|---|---|---|---|
| 1 | Home | Saved compared with the old habit, both days | 0% | 25% | 55% | 80% |
| 1 | Producer | Gas sold minus gas that nobody used, compared with the equal share: 100 × (sold − not used + 1) ÷ (share + 1). Never touched the plant: 30 at most | | | | |
| 1 | Guardian | Time that the flag was on the busiest part of the day | 0% | 40% | 65% | 90% |
| 2 | Home, producer | 100 − 2 per euro per evening that the best envelope would have brought more. Never wrote anything: 30 at most | | €30 | €20 | €10 |
| 2 | Guardian | 100 − 60 for every step beside the right number for the cable, on average | | | | |
| 3 | Home | Right decisions: help when the price is above your tag, and only then. Without emergency power helping is always right. Who never helps although it would have paid gets 0; who could never win anything gets 60 | 0% | 40% | 60% | 80% |
| 3 | Producer | 100 − 1.5 per euro per brick that the best choice would have saved. No choice counts as €50 | | €40 | €27 | €13 |
| 3 | Guardian | 100 − 3 per euro per brick above the cheapest help − 10 when the price moved by itself − 30 per blackout. Never moved the price although it was needed: 30 at most | | €20 | €13 | €7 |
| 4 | Home | Earned with the battery | €0 | €10 | €40 | €80 |
| 4 | Producer | Cheaper than repairing alone | 40% more expensive | 0% | 25% | 50% |
| 4 | Guardian | Total cost of safety | €1,200 | €900 | €770 | €650 |
| 5 | Home, producer | Your euros (help, and what is left in the battery), compared with the average player: 70 × yours ÷ average. Never helped: 30 at most | | | | |
| 5 | Guardian | 100 − 60 when the number of places is as wrong as the forecast can be (half as wrong: 30), on average − 20 every time that the cable gets too hot | | | | |

**An example for a producer in Level 1.** The town needed 18 bricks of gas on both days together, and there are 4 producers, so an equal share is 4.5. You sold 5 bricks, and 1 brick was ready but not used: 100 × (5 − 1 + 1) ÷ (4.5 + 1) = 91 points. The *+ 1* on both sides helps on a
day on which hardly anybody needs gas: then one brick too many is not a disaster.

**Where do these borders come from?** From complete games with a scripted class in which every player has a habit. The borders were set so that a careless player gets 0 or 1 star, a sensible player about 2 or 3, and that no role is richer than the others by itself. Average points in a class of 30:

| | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| Home that plays sensibly | 59 to 66 | 84 to 89 | 100 | 85 | 78 to 85 |
| Home that wants too much | 63 | 56 | 88 | 78 | 51 |
| Home that does nothing | 0 | 7 | 0 | 0 | 30 |
| Producer that plays sensibly | 91 | 78 to 84 | 87 to 95 | 88 to 89 | 75 to 87 |
| Producer that always waits | 1 | 40 | 79 | 67 | 43 |
| Producer that does nothing | 30 | 29 | 25 | 0 | 30 |
| Guardian that pays attention | 77 | 79 | 67 | 67 | 72 |

(A producer that always waits does well in Level 3 here, because in this class others start their gas. When many people wait, waiting is the worst choice: see 4.4. In Level 1 this producer presses *My share* once, at the very beginning, when the whole town still does everything in the evening. Then the homes move away, and the gas stands there for two days while nobody needs it.)

**Has every role the same chance to win?** Complete games with simulated players who all do their best. One in five plays dirty, one in ten has a generator:

| Class: homes + producers + Guardians | Games | A home wins | A producer wins | A Guardian wins | Average money at the end |
|---|---|---|---|---|---|
| 2 + 1 + 1 (share of the class: 50 / 25 / 25%) | 600 | 49% | 23% | 28% | €2,760 / €2,730 / €2,840 |
| 3 + 2 + 1 (50 / 33 / 17%) | 600 | 46% | 36% | 18% | €2,810 / €2,840 / €2,920 |
| 5 + 2 + 1 (63 / 25 / 13%) | 600 | 67% | 22% | 11% | €2,830 / €2,820 / €2,880 |
| 7 + 4 + 2 (54 / 31 / 15%) | 600 | 50% | 37% | 13% | €2,710 / €2,780 / €2,760 |
| 12 + 6 + 2 (60 / 30 / 10%) | 600 | 57% | 40% | 2% | €2,740 / €2,810 / €2,710 |
| 18 + 9 + 3 (60 / 30 / 10%) | 600 | 55% | 42% | 3% | €2,700 / €2,780 / €2,590 |

(In the two smallest classes robots take the empty seats. They do not win.)

So with 4 to 13 people every role wins about as often as you expect from its number.

In a class of 20 or 30 it is different: producers win a bit more often than you expect, and a Guardian hardly ever wins the whole evening. Good work pays a Guardian about as much as the others. But with so many people the winner is always somebody who also had a lot of luck with the cards, and a Guardian has less of that luck, good and bad. That is one more reason why the podium has a prize for the best player of **every role**.

**Does good work still count, next to the cards?** Yes. When everybody does their best, the money from work differs by €165 to €175 between players, and the money from cards by €220 to €255. (That is the standard deviation.) So among good players the cards decide who wins, and that is meant to be exciting. But as soon as some players do little or nothing, work decides: €540 to €650 against €245 to €260, in classes of 13, 20 and 30. In 880 cases a player who did almost nothing never reached the top five, whatever card they had. So cheating alone is not enough: you also have to understand the market.

---

# 9 Robots

Robots play by the same rules as people, a bit slower, so that people can always be first. They never see more than a player sees.

| Role | 1 Sunny Bargain | 2 Blind Auction | 3 Broken Promise | 4 Fix-It Shop | 5 Rush Hour |
|---|---|---|---|---|---|
| **Home** | Starts with a sensible plan. Day 1: moves car and laundry like a HEMS without battery. Day 2: full HEMS | Monday: 60 to 90% of what a brick is worth. After that 6 out of 10 robots write the truth | Joins when the price reaches its own tag, 2 to 3 seconds later than possible | Buys at €20 or €40, sells at €60 or €80. Takes only cards that have been on the board for 2.5 seconds | Has its own moment in every race: mostly the 3rd or 4th price, in the last race earlier |
| **Producer** | Offers exactly its equal share, at every moment | Monday: 10 to 50% above its cost. After that 6 out of 10 ask exactly their cost. Promises 0, 1 or 2 bricks of wind | Starts every possible brick with the chance at which own gas and waiting cost about the same (see below) | Pays more, and asks less, when the gate comes closer. Starts own gas in time | The same as a home |
| **Guardian** | Puts the flag on the busiest part of the day, looks again every 12 seconds, and moves only when another part is 10% busier | Wind: the middle or the high number. No wind: the low or the middle one | Moves the price every 3.5 seconds, or after 2 seconds when nobody is left at this price | Buys emergency bricks as long as they cost less than chance × €200 | Trusts the weather station. Calls the factory when the price is high, places are empty, and the cable would get too hot |
| **Cards** | A quarter of the robots cheats, one in ten has a generator, the rest is fair. A cheating robot plays its trick in 60% of the rounds, but only in 20% after a dangerous round: a round with as many tricks as the grid can take, or without light. A robot with a generator rents it in half of the rounds, and always after a dangerous one. Robot Guardians are always honest | the same | the same | the same | the same |

The chance in the Broken Promise is (problem − homes with one of the two lowest price tags) ÷ (all bricks that producers can start). With so much own gas the help price ends in the middle of the ladder, where own gas and waiting cost about the same.

If a player loses the connection:

* the plan and the card stay as they are, and the player can come back to the same seat;
* where the others need this player, a robot takes the decisions until the player is back: for everybody in the Broken Promise, and for the Guardian in all other levels except the Blind Auction. There the dial counts as it stands, and nobody waits for that player;
* a robot can earn no more than 30 points for a phone that was off the whole level ([chapter 8](#8-points-stars-and-money)).

---

# 10 How everything was tested

Run all tests (about a minute):

```bash
cd gridlock-live && npm install && npm test
```

| Test file | What it checks |
|---|---|
| `market.test.js` | All possible days of a home: fuse, battery and energy always add up. Random auctions: one price, nobody sells more than they have. Every town size has enough cheap bricks, but never enough in one part of the day |
| `hems.test.js` | The HEMS finds the cheapest day of all, checked in 60 random towns by trying every possible plan in the real auction. Every town of 4 to 30 homes comes to rest, and then nobody can still save anything alone |
| `level-market`, `level-auction`, `level-balance`, `level-trade`, `level-race` `.test.js` | All rules of each level, every refusal, every amount of money, small and large classes. For the auction also: the truth is the best number for a home as soon as everybody pays one price, nobody can see what is in an envelope, and the luck with the wind changes the money but not the points. For the race also: a fast finger brings nothing, because all hands at one price have the same chance |
| `level-balance-conflict.test.js` | No choice of a producer always wins. Too fast and too slow both cost a Guardian points. Nobody helps: the lights go out |
| `cards.test.js` | The cards, the limit, tips, the hunt, the class that inspects, hush money, and all money. No card is always the best. After too many tricks the cards are over for that level, and the same cheat can pay the same Guardian only once. The button of a trick says which price it will pay. No screen ever shows who has which card, and the money does not give it away either |
| `engine.test.js` | Phases, pause, extra time, "go on by itself", replay, fewer than four players, a lesson with only some levels, players who come late, leave or change roles, phones that are off in one round or in the whole level, and every message with every kind of nonsense |
| `game.test.js` | Complete games with a scripted class: how long they take, that sensible people hardly ever hear "no", that no role gets rich or poor by itself |
| `control.test.js` | The screen of the game master: who may connect and how, what it shows, that the big screen shows no buttons any more, the four pages about real life, and that one press is one step on two devices |
| `windows.test.js` | Two screens on one computer, with pretended displays and every kind of browser: which window opens where, what happens when somebody closes one of them, and which address is on which screen |
| `reveal.test.js`, `ranking.test.js`, `countdown.test.js` | The numbers of the debrief counted again by hand, the podium, and the clocks on the screens |
| `screens.test.js` | Phone, big screen and control screen, drawn during complete games: no errors, no empty texts, no button that does nothing |
| `edges.test.js` | Fingers that tap twice or too late, taps on a line that needs five seconds for an answer, a key that is held down, a player who was removed, joining before the connection is there, messages of the host, a pause in the last second |
| `traffic.test.js` | What goes over the line: a page that gets only what changed shows the same as a page that gets everything, in every step of a complete game. A slow phone gets the newest state, and no queue of old ones |
| `connect.test.js` | The connection of a phone, with a clock and a network that the test controls: a line that dies without a word, a phone that was locked, a server that is gone |
| `wire.test.js`, `simulate.js` | A real server with real connections: a complete game with a host and 7 phones, a lost connection, a page that is reloaded, a double click, two taps on *Join*, a *Join* that comes in too late, cheating attempts, a flood of messages |
| `tunnel.test.js` | `npm run start:public` with a pretended tunnel that breaks off: the game goes on, the QR code gets the new address, and who types the same name has the own seat back |
| `content.test.js`, `jargon.test.js` | The texts match the rules, every new round says what is new, the name HEMS is used everywhere, and no market jargon appears before the explanation |
| `video.test.js` | The instruction video: every level has its chapter, and the whole story can really be played with the rules of today |

Five more checks use real browsers:

```bash
cd gridlock-live && npm run play     # a complete game: a big screen, a control screen and six phones, played by a script
```

```bash
cd gridlock-live && npm run wifi     # ten phones on a Wi-Fi that stands still again and again: everybody keeps one seat, and gets the newest state
```

```bash
cd gridlock-live && npm run windows  # the big screen and the control screen on one computer with two displays, in ten situations
```

```bash
cd gridlock-live && npm run shoot    # a picture of every screen, with a check for texts that do not fit
```

```bash
cd gridlock-live && npm run video    # films the instruction video in the real game
```

**The numbers in this document** can be measured again, one table at a time:

```bash
cd gridlock-live && npm run measure  # the list of tables. `expect` prints the tables "What to expect" of the host guides
```

**Looking for loopholes.** Two rounds of tests had only one goal: earn more than is fair. What we found and closed, for example: a home that blew its own fuse to make power look cheap for others, producers who sold more because they joined first, a Guardian who protected a friend, a list of players in which "few points, but a lot of money" gave every cheat away, friends who made every round dark for the one with the generator, a fast finger in Rush Hour, and a phone that was better off than on.
See [`GAME_REVIEW_AND_REDESIGN.md`](./GAME_REVIEW_AND_REDESIGN.md#43-loopholes-that-were-found-and-closed).

All numbers were measured with the real rules: the same engine, played by simulated players. They are averages. A real class will surprise you.
