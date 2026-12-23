# Game review and redesign (December 2026)

[Part 1](#part-1--what-was-wrong) lists what was wrong and how it was found. [Part 2](#part-2--how-every-flaw-was-solved) says how every flaw was solved.
[Part 3](#part-3--the-new-design) is the design as it is now. [Part 4](#part-4--what-was-tested) says what was tested, what the tests found, and what still has to be tried in a real class.
[Part 5](#part-5--from-four-levels-to-five) tells how four levels became five.

**The numbers of the levels.** Parts 1, 2 and 4 tell the story of the first step, when there were four levels. Read there: Level 2 = The Broken Promise (now 3), Level 3 = The Fix-It Shop (now 4), and
Level 4 = The Full Cable (gone: now The Blind Auction and Rush Hour).

The exact formulas are in [`ALGORITHMS.md`](./ALGORITHMS.md), the real market behind the game is in [`DUTCH_MARKET_RESEARCH.md`](./DUTCH_MARKET_RESEARCH.md), and a guide per level
for hosts and players is in [`tutorials/`](./tutorials/README.md).

---

# Part 1 · What was wrong

Every item marked **measured** was reproduced by running the old engine. The others were found by playing the screens or reading the rules.

## 1.1 Level 1 · The Sunny Bargain

| # | Flaw | Evidence |
|---|---|---|
| 1.1 | **The HEMS works against its owner.** It looked at today's prices and ignored that moving three or four bricks changes those prices. | **Measured.** 2, 3 or 5 homes that all choose "Lowest bill" stay at €290. The next tap gives €450, then it flips back and forth forever. The best possible bill is about €20. |
| 1.2 | **"Compared with your old habit" was wrong.** The old habit was priced at the *current* prices, so it shrank when your own plan made power cheap. | **Measured.** A bill that did not change was shown as "+190% extra". |
| 1.3 | An empty part of the day showed €0, even where the first brick would cost €90. | **Measured.** It invited everybody into the evening. |
| 1.4 | Two of the three HEMS strategies did not do what their name said. "Max self-consumption" had no own solar power to consume and "Grid trader" never traded. | Read in the code. |
| 1.5 | Robot homes changed their plan every 3.5 seconds, with the same short-sighted logic, so prices kept jumping for no visible reason. | Read in the code. |
| 1.6 | The Guardian only had to guess the most expensive part of the day, which was already on the screen. | Played. |

## 1.2 Level 2 · The Cloud Surprise

| # | Flaw | Evidence |
|---|---|---|
| 2.1 | **The solar producer was fined €1,140 whatever they did.** | **Measured** with 3 homes and 2 producers. Doing nothing: −€780 in total. Helping: −€400. Perfect teamwork, grid back at 50 Hz: still −€540, *with three stars*. |
| 2.2 | Repairing your own shortage did not lower your own fine. The repair counted as help for "the grid", the fine stayed. | **Measured.** |
| 2.3 | Who got the fine depended on the order in which people joined. Even seats got solar (hit by the storm), odd seats got wind. | **Measured.** |
| 2.4 | The wind producer paid for *too much* wind, under the title "Fines for missing bricks". | Seen on the phone. |
| 2.5 | Gas that stood ready without being used cost another €120 to €160, and the producer never chose it. | **Measured.** |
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
| G6 | **No real conflict.** Players did their own task next to each other. Nobody could gain by working against the others, so there was no tension and no strategy to choose. |

---

# Part 2 · How every flaw was solved

| # | Flaw | Now | Checked by |
|---|---|---|---|
| 1.1 | HEMS works against its owner | It calculates the price *with* its own bricks included, tries every safe plan, and homes move one at a time. No home is ever worse off. | Compared with every possible plan in 60 random towns; 150 complete games |
| – | A good HEMS choice can still *look* strange | The screens show when a part of the day is full: *"full"*, *"Why not the Afternoon at €0? It is full: one more brick there makes it €90."* | 3,600 situations: a full hour was always the reason |
| 1.2 | Yardstick moved with the price | The old habit has one fixed bill per day: €290 (sunny) and €300 (windy). | Test for every town size |
| 1.3 | Empty part of the day looked free | It shows the price of the first brick. | Test |
| 1.4 | Strategies did not do what they said | Two strategies that do exactly what they say: *Lowest bill* and *Battery only*. | Test |
| 1.5 | Robots made prices jump | Robots use the same HEMS, one home at a time, and come to rest. In the last 12 seconds nobody can make power more expensive. | Towns of 4 to 30 homes |
| 1.6 | Guardian only had to guess | The flag is a real tool: €20 extra per brick. The crowd moves, so the Guardian has to keep looking. | Test, simulation |
| 2.1 | **Producer always got a fine** | One rule: who makes the problem bigger pays the help price, who makes it smaller receives it. There is always a better and a worse choice, and the bill shows the result of *every* choice. Bad weather costs no points. | Test with the name "THE OLD COMPLAINT" |
| 2.2 | Repairing did not lower the fine | Every brick that you repair yourself disappears from your own bill. | Test |
| 2.3 | Luck of the seat | Every producer gets the same four surprises, in another order. | Test for every class size |
| 2.4 | Wind producer paid for too much under the wrong title | With too much power the bill says so: *"2 too many"*. | Pictures of all screens |
| 2.5 | Paying for gas that you did not choose | You pay only for what you choose yourself. | Test |
| 2.6 | Three rounds, five switches | Four parts of the day, always the same three steps: own plant, help, bill. | Browser game |
| 2.7 | Action button below the screen | Every phone screen shows one question, with the buttons in reach of the thumb. | About 180 phone screens drawn and checked for texts that do not fit |
| 3.1, 3.2 | Hardly anything to trade in Level 3 | Every producer has bricks missing or to spare in every part of the day. Homes trade with their battery, the Guardian buys on the same board. About 2 to 3 deals per player. | Simulation |
| 4.1 | Overload did not depend on players | Three rounds with a clear reason, and the full side changes, so everybody is on both sides. | Test |
| 4.2 | Producers fined for the cable | Producers are never fined for a full cable. Everybody pays the help together, as in reality. | Test |
| 4.3 | Jargon visible while playing | Real names appear only in the debrief. | `jargon.test.js` |
| G1 | **Redundancy between levels** | No replays. Every level has its own market, its own way of trading and its own question. | See 3.1 |
| G2 | Stars rewarded the wrong thing | Points come from the skill of the level. | Simulated good and bad players |
| G3 | Vague roles | Every briefing shows who is responsible, who can help and who pays. | Pictures of all screens |
| G4 | Role guide covered the phone | A card with one goal and three steps, for this level and this role only. It can be opened again with **?** | Browser game |
| G5 | Demo had its own rules | *Show a phone* runs the real phone with the real rules, in the browser. | Test |
| G6 | No conflict | Every level has a rival for every role, and secret cards: play fair, play dirty, or bet on a blackout. | Simulations: no card is always the best |

---

# Part 3 · The new design

This is the game as it is now, with five levels. How it got from four to five: [Part 5](#part-5--from-four-levels-to-five).

## 3.1 Principles

1. **One market per level, and no replays.** Each level starts where its market starts.
2. **Five markets, five ways of trading.** The mechanism on the screen is the mechanism of the real market, as far as that can be played:

| Level | Real market | How the price is made | The question for the players |
|---|---|---|---|
| 1 · The Sunny Bargain | Dynamic prices | The last brick that is needed sets the price for everybody, in every part of the day | *When* do I use power? |
| 2 · The Blind Auction | Day-ahead auction | Closed envelopes. First every pair has its own price, then there is one price for all | Which number do I write, when I know nothing about the others? |
| 3 · The Broken Promise | Balancing and imbalance | The price climbs until enough helpers join. All get the last price | Do I repair it myself, or do I wait for help? |
| 4 · The Fix-It Shop | Intraday | Non-stop trading. Every deal has its own price | Do I trade now, or later? |
| 5 · Rush Hour | Grid congestion | The price climbs step by step, there are only a few places, and it can be over at any moment | I can use my brick once. Now, or tonight? |

3. **Every level starts simple.** The first round has no clock that ends it, no tricks and no bets. Every next round adds something, and says **NEW** (never more than two things at once).
4. **What a round leaves behind is the start of the next one**, and the players can see it: *Before this*.
5. **Three questions are answered on every briefing: who is responsible, who can help, who pays?**
6. **No unavoidable penalties.** Every cost is announced before it happens, has a cause with a name, and can be avoided.
7. **Every role has a real decision in every level.**
8. **Fair by design.** Every producer gets the same good and bad luck, every home the same price tags, in another order.
9. **A real conflict in every level.** What is good for me can be bad for all of us. Money decides who wins, as in Monopoly.
10. **Small whole numbers**, so that players can calculate in their heads.

| Level | Round 1 | Round 2 | Round 3 and 4 | What stays for the next round |
|---|---|---|---|---|
| 1 | A sunny day, by hand | Other weather, the HEMS, the cards | | The plans, the gas and the flag |
| 2 | Every pair has its own price | One price for all, a clock | Wind that may not come, a brick for the car | Hungry homes, cold plants, your last number |
| 3 | A few bricks missing, and one brick per plant | A clock, bets, the cards, two bricks per plant | Too much power. Then a storm | What the batteries remember, and the emergency power that is left |
| 4 | One part of the day | Two parts at once, a gate, the cards | A forecast that changes. Then the last part | Your battery, and your deals |
| 5 | One race, and nothing can break | Too much sun, and a cable that gets hot | Four races, and an evening that nobody can predict | Your bricks, and the heat of the cable |

## 3.2 Level 1 · The Sunny Bargain

**Steps:** briefing → day 1 (90 s) → bill → day 2 (60 s) → bill → (hunt) → results.

* **Day 1 is sunny, and everybody plans by hand**: the car (2 bricks), the laundry (1 brick) and the battery (2 bricks). More than 3 bricks at once trips the fuse.
* **Day 2 is grey and windy.** Everything still stands as yesterday: the clever plans of the homes, the gas and the flag. And now that is expensive. The HEMS arrives. So players first feel the problem and then get the tool.
* **Cheap bricks run out.** There is enough sun and wind for everybody, but never in one part of the day. The lesson: if everybody runs to the cheap hour it is not cheap any more.
* **Producers** decide how much gas stands ready. Sold gas earns €20 per brick, gas that nobody uses costs €20. They sell in turns, one brick at a time, so nobody can push the others out.
* **The Guardian** puts a flag on the busiest part of the day: €20 extra per brick. When the crowd moves, the flag has to move too.

## 3.3 Level 2 · The Blind Auction

**Steps:** briefing → three evenings, each with *write* and *open* → the wind → (hunt) → results.

There is too little for everybody: 0.8 brick per home. Every home has a secret number (what is dinner worth to you?), every producer too (what does a brick cost you?). Everybody writes one number. **The big screen shows only closed envelopes**, no prices and no news. Then all envelopes open at once.

* **Monday: every pair has its own price.** The home pays what it wrote, the producer gets what they asked. What is between the two goes to a trader. So two homes can pay €140 and €95 for the same brick. This is a guess about the others.
* **Tuesday: one price for everybody.** The same envelopes, another rule. Now your own number only decides *if* you are in, so the truth is the best answer.
* **Wednesday: the wind of tomorrow.** Producers can sell 0, 1 or 2 bricks of wind that may not come. A brick that is sold and does not come costs €100. That is the bridge to Level 3.
* **The Guardian** decides how many bricks may come in over a cable from another country. Too many costs everybody €100 per brick, too few means more homes without dinner.

## 3.4 Level 3 · The Broken Promise

**Steps:** briefing → four parts of the day, each with three steps → (hunt) → results.

Every producer promised the same number of bricks. Reality is different: three parts of the day are short, one has too much.

1. **Own plant (25 s).** Producers choose in secret and at the same time: start own gas for €90 per brick, or wait for help? With too much power: switch off for €50, or wait? In the meantime the homes bet on the price of the help. A good bet brings €25, a wrong one costs nothing.
2. **Help (20 s).** The Guardian calls for help and raises the price: €60, €80, €100, €120. Every home has its own price tag and joins when the price is good enough. Everybody gets the last price.
3. **The bill.** Who made the problem pays, who helped receives. The phone shows what every other choice would have cost. The host goes on when the class has understood it.

No help left? Then emergency power for €200. Nothing left? Then the lights go out.

* **The Night is simple.** No clock, no bets, and every plant can repair only one brick. All plants together are never enough, so every class sees the call for help once in peace.
* **The batteries remember.** Who gave a brick wants more money for the next one, and who took a brick gives more easily. So what the homes did is the start of the next part of the day, just like the emergency power that is gone.

This is a *game of chicken*: waiting is smart as long as the others do not wait too.

## 3.5 Level 4 · The Fix-It Shop

**Steps:** briefing → four gates, one after the other → (hunt) → results.

* The same kind of surprises, but now they are known beforehand and everybody can trade on one board: put up a card, or take one.
* **Two parts of the day are open at a time.** The forecast of the next one can still change when the gate before it closes. Buy now, or wait?
* **12 seconds before the gate** it is too late to start a gas plant. At the gate a missing brick costs €200, and a spare brick is worth nothing.
* **Homes** trade with their battery: buy cheap, sell expensive.
* **The Guardian** buys emergency bricks against four sealed envelopes with 0, 1, 2 and 3 broken bricks.
* A robot shop always sells for €120, so a hole can always be repaired.

## 3.6 Level 5 · Rush Hour

**Steps:** briefing → seven races in three rounds (1, 2 and 4) → (hunt) → results.

There is enough power, but the cable to our region is full. Everybody has two bricks in the battery and room for three. **A brick can be used only once.**

1. **The forecast (13 s).** *4 to 8 bricks are needed.* The Guardian opens a number of places.
2. **The race.** The price for help goes up: €40, €60, €80 … €140. Every price works like a real auctioneer: who wants it taps, then the places are given, and then the next price comes. More hands than places? Then the dice decide. It is over when all places are taken, or when the peak comes. Nobody knows when that is.
3. **The result.** Every missing brick heats the cable, and the heat stays. Too hot? Then the cable switches off and everybody loses €100.

* **Morning:** one race, to learn it. Nothing can break.
* **Afternoon:** the other way round. Too much sun, so who *takes* a brick helps, and fills the battery for the evening.
* **Evening:** four races in a row. It can be calm or cold. The screens tell it after two races, and who looks well at the numbers knows it after one. On a cold evening every brick is needed.

A brick that is left at the end is worth €40. So there is always the question: now, or later?

## 3.7 The secret cards: strategy, conflict and a grid that can collapse

In every level everybody secretly picks one of three cards:

| Card | Idea |
|---|---|
| 😇 **Play fair** | No risk. You share the fines of everybody who gets caught |
| 😈 **Play dirty** | A trick per round for €60 to €200. All others pay it together. Caught: everything back, and €200 on top |
| 🛢️ **Bet on the dark** | Rent a generator for €75 per round. If the lights go out you earn €100, and everybody else loses €100 |

The tricks are different per level and copy real fraud: a meter that "forgets" bricks, a plant that is "broken", a look in the envelopes, a secret deal between producers, ghost help, selling air, a fake traffic jam.

**The grid can take only so many tricks per round**: about one for every five homes and producers. One more and the lights go out for everybody: no trick pays, everybody loses €100, and the cards are over for the rest of that level. After the level there is a **hunt**: tips, pointing at suspects, and a few
inspections by the Guardians. A Guardian can be dirty too, and take hush money. That is why the class can inspect one player itself, when enough people point at the same one.

So everybody has to guess what the others do, and there is no card that always wins. In simulations players who learn keep mixing all three cards, and together they are poorer than an honest class. The debrief uses that for a talk about the tragedy of the commons, free
riding and supervision, with a true case per level.

## 3.8 Who works against whom

| | 🏠 Home | ⚡ Producer | 🛡️ Guardian |
|---|---|---|---|
| **Level 1** | Other homes run to the same cheap hour | Other producers sell the same gas | The crowd runs away from the flag, to the next cheap hour |
| **Level 2** | Who writes a bit more takes your dinner | Who asks a bit less takes your place | Homes want many bricks from abroad, producers want none |
| **Level 3** | Other homes may help first | Other producers: do they repair, or wait like me? | Homes want a high price, producers a low one, and time runs |
| **Level 4** | Other batteries are faster | Other producers need the same bricks at the same moment | Buys on the same board as the producers |
| **Level 5** | The same few places. Who goes in early gets less, who waits gets more, or nothing | The same | Everybody waits for a higher price while the cable gets hotter |
| **Always** | The cheats, the generators and the Guardian | | |

## 3.9 Who does what

| Role in the game | Level 1 | Level 2 | Level 3 | Level 4 | Level 5 |
|---|---|---|---|---|---|
| 🏠 Home | Chooses *when* to use power | Writes what it is worth | Sells quick help | Trades with the battery | Gives or takes a brick |
| ⚡ Producer | Decides how much gas stands ready | Writes what it costs, and promises wind | **Responsible for the promise**: repairs it or pays | **Responsible for the promise**: repairs it in advance | Gives or takes a brick |
| 🛡️ Guardian | Spreads the crowd with a flag | Decides what the border cable can carry | **Responsible for the balance**, but owns no power plant | Buys emergency power in advance | **Responsible for the cable**: opens places, calls the factory |
| In real life the Guardian is | Government and grid operators | TenneT | TenneT | TenneT | The grid operator of the region: Liander, Enexis, Stedin and others |

After each level the debrief shows the same roles with their real names.

## 3.10 Money, points and stars

* Good work gives **0 to 100 points** per level. 40, 60 and 80 points are one, two and three stars.
* Everybody starts with **€1,000**. Every point pays **€5**. The secret cards and the bets add or take money.
* **The richest player wins.** So there are two ways to get rich: do your job well, or play your cards well.
* **The money of the cards stays secret until the podium.** During the game everybody sees only what the others earned with their work. On the podium the masks come off, all money is counted, and the order can still turn around.

What you have to do for each star is in [`ALGORITHMS.md`](./ALGORITHMS.md#8-points-stars-and-money). The borders were set with complete games of simulated players: a careless player gets 0 or 1 star, a sensible player about 2, a very good player 3.

## 3.11 After every level: the debrief

The host opens the curtain on the big screen. Four pages: **Your numbers** (what this class did), **In real life** (the real names, who does what, and what is different from the game), **The game behind it** (one idea from game theory, and what the secret cards paid) and **Cheating in real life** (a
true case with its source). The host can also click on a name, to see what that player did.

## 3.12 The clock, the host and the control screen

**The clock runs while players choose. Every result waits for the host.** So a teacher can stop at every bill and ask *why?*, and nobody misses the most important screen because the clock went on. The first round of a level has no hurry, because
everything is new then. For a group without a teacher there is a setting *Go on by itself*.

The host can lead the game from the big screen, or from **an own control screen**: a second window on the same computer (the big screen on the projector, the control screen on the laptop), or a phone or tablet. That control screen shows what the class does not see: who is still busy, who did not touch the phone yet, what to say, whom to ask something, and the big button. And it says in words what the class *does* see: the prices, the tips, and the text of the pages after a level. So the host never has to turn around. The big screen is then only for the class. A lesson that ends early goes **to the podium** with one press. A student who opens the same address only sees a number, and gets no buttons until the host types that number on the big screen. [How it works](./HOSTING_GUIDE.md#control).

## 3.13 From 4 to 30 players

At least four people play. With fewer the host has to say: *robots take the empty chairs*. There are always at least 4 homes, 2 producers and 1 Guardian. Robots play by the same rules, and a little slower than people.

**All numbers grow with the class**: cheap bricks, the bricks that are missing, the places in a race, the heat that the cable can take, the size of the factory, the limit for dirty tricks, the inspections. So a class of 6 and a class of 30 have the same problem. The rules are in [`ALGORITHMS.md`](./ALGORITHMS.md#12-group-size).

A lesson of 45 minutes is too short for five levels. In the lobby the host chooses levels, and the screen counts the minutes.

## 3.14 Ideas that were tested and rejected

| Idea | Why not |
|---|---|
| Lasting damage: every trick leaves a crack in the grid | Hard to follow, and one bad round decided the whole game |
| Buying streets or plants, as in Monopoly | More rules, less electricity. Who was rich early became richer |
| Private witnesses who know a cheat | One phone knew the answer, the others had nothing to discuss |
| A cheat has to skip a round ("jail") | A player with nothing to do gets bored |
| The lights can go out only once per level, and the tricks go on | After that everybody could cheat without risk. Now it is also at most once by tricks, but then the cards are over for that level |
| The class inspects a player in every hunt, also without agreement | A lone cheat was caught nearly always. In a small class nobody dared to play dirty any more |
| More inspections per Guardian | The same, and there was less to discuss before an inspection |
| Rush Hour starts with the bricks that you kept in Level 4 | Clever traders sell everything, so 80 to 100% of the homes would start with an empty battery |
| A race with a price that goes up every second | That is a test of fast fingers. A slow reader was never in. Now a step takes 3 or 4 seconds, and the first two are always safe |
| Who taps first has the place | Still a test of fast fingers: the same plan with a finger that was 2 seconds faster earned 13 to 27 points more. Now all hands at one price are equal, and the dice decide when there are too many |
| An evening in Rush Hour of which everybody knows the size | Then even a greedy class was nearly always safe, and nobody had to think about later |
| In the Blind Auction, the pair meets in the middle | Nobody asks where the difference goes. With a trader in between the whole class asks it |

## 3.15 Kept on purpose

The board-game look, the 50 Hz scale, robots, joining late, replaying or jumping to a level, one phone per player without installing anything, and no market jargon until the debrief.

---

# Part 4 · What was tested

## 4.1 The tests

| What | Result |
|---|---|
| Automatic tests, 26 files | All pass |
| Complete game in real browsers (one big screen, four to six phones, and the phone of the game master), played by a script | Works, without errors |
| About 340 phone screens, 100 big-screen pages and 190 pages of the control screen, drawn for classes from 4 to 30 players | No text is cut off or too small |
| Phones held sideways, a tablet, a laptop, dark colours, and a browser that translates the page | Works |
| A cheap phone (a processor that is 6 times slower) in a busy class of 30 | From a tap to the new picture: 0.2 seconds in Level 1, less than 0.1 in Level 3 |
| 47,000 random taps on every screen | No crash |
| Complete games of five levels with a scripted class (sensible, greedy, lazy and clever players) | 28 to 34 minutes of play. With joining, talking and all pages: 65 to 90 minutes |
| Every strategy against every other one: producers in The Broken Promise, bids, the moment in a race, Guardians, all secret cards | No choice always wins |
| Thousands of complete games to see which role gets richest | Every role wins about as often as you expect from its number, in every class size from 4 to 30 |
| Does good work still count, next to the cards? | Yes. When everybody does their best, both weigh about the same. When some players do little, work decides |

## 4.2 Read as a student, and as a teacher

Two critical test readers went through every screen and every guide: one as a first-year student who has never seen an energy market, and one as a teacher with 28 students and one lesson. To be honest about it: these readers, and all others in this part, are **computer programs (AI) that play a role, not people**. They read everything and they never get tired. But they do not laugh, and they do not get bored. The most important changes after that:

* **A teacher needs time to talk.** In the first version of the redesign the clock ran on during the bills. Now every result waits for the host.
* **Nobody may wait with nothing to do.** In Level 2 the homes had to watch while the producers were choosing. Now they bet on the price.
* **"Why did the lights go out?"** Every blackout now tells its reason: too many tricks, not enough power, or a full cable.
* **"How did I get 63 points?"** Every result shows the sum. A test calculates all of them again.
* **Nobody may see who plays dirty.** The secret card has the same bar at the bottom of every phone, whatever you choose.

## 4.3 Loopholes that were found and closed

A third test reader had only one goal: earn more than is fair, alone or with friends. Thousands of simulated games later:

| What was found | How bad was it? | Now |
|---|---|---|
| **The Guardian was too rich.** The flag in Level 1 gave 95 points to a Guardian who looked at the screen once every 20 seconds, and catching a cheat paid €100 | Guardians are 8 to 10% of the class, but won 42 to 60% of all games | Stricter borders for the flag, and €50 for a cheat. Guardians win 11% of the games in a class of 30, 14% with 20 and 24% with 13 |
| **Who joined first sold more gas.** The brick that was left over always went to the first producers | In a class of 30: 100 points for the first producer, 47 for the last | Another producer is first in every part of the day. In a class of 30 all seats get 91 to 100 points |
| **A Guardian could protect a friend.** The friend cheated in every level, and the Guardian found "nothing" | The friend won 70 to 75% of all games | The class can inspect a player itself, and then the hush money comes out. The friend wins 2 to 17% |
| **A tripped fuse was sabotage.** The bricks of that home disappeared from the town, the neighbours moved into the free room, and then the old plan came back | Every other home lost about 35 points | The plan of before keeps counting while the power is off |
| **The list of players gave every cheat away.** Few points but a lot of money: that is somebody who plays dirty | The right card for 92 to 100% of the players, after every level | The big screen and the other phones show the money without the cards. The rest comes on the podium |
| **Honest Guardians lost money in the hunt.** An inspection of an innocent player cost €50, and about two in three were innocent | Doing nothing was the best strategy | €25. One cheat makes up for two mistakes |

When the game had five levels, another reader tried the same again. That one found nine holes. They are closed now, or the guide explains them to everybody:

| What was found | How bad was it? | Now |
|---|---|---|
| **Friends in the dark.** Three friends played dirty in every round, on purpose. So it was dark in every round, and the fourth friend earned €100 with a generator each time | In a class of 10 that friend won 88% of the games | After too many tricks the cards are over for that level. 40 to 50% when nobody reacts, 20% when half of the others also rent a generator |
| **Hush money between friends.** A Guardian and two friends: the friends cheated, and paid the Guardian for "nothing found", level after level | One of the three won 60 to 93% of the games | The second time the same player pays the same Guardian, it is in the newspaper. The team wins 9 to 25% |
| **The fastest finger won in Rush Hour** | 0.3 instead of 2.5 seconds brought 13 to 27 points | At every price all hands are equal. More hands than places? The dice decide |
| **A phone that was off did better than a player** in The Broken Promise, because a robot played | Up to 98 points for nothing | 30 points at most when the phone was off the whole level, and fewer points for every part that you miss |
| **Who came late won nearly as often** as who was there from the start | 9 to 11% against 14% in a class of 10 | A level that you miss brings €150, that is 30 points. One level late: 6%. Two levels late: 0% |
| **Some chairs were better.** The third Guardian had hardly any work, and the last producer never got the gas brick that was left over | Up to 16 points | The work and the bricks go round |
| **"Bad luck costs no points" was not on the screen.** On Wednesday in Level 2 a producer can lose money on wind that never came. The points look at the average over all kinds of wind, but no screen said that | Not unfair, but not clear | The bill on the phone says it |
| **The first evening race gave the evening away.** Who knew the forecast could calculate if it was a cold evening | A few points | It is still possible, for who looks well at the numbers. The guide for players says it now, so everybody can do it |

Also tried, and no problem: price agreements in Level 4 (even a complete side of the cable earns less with an agreement than without), friends who pass money to each other on the board in Level 3, homes in Level 2 who refuse to help, and changes in the last second of Level 1.

**Left as it is, on purpose:** a group of friends that cheats exactly at the limit gets rich, as long as nobody else cheats. That is the lesson of the cards. One more cheat, and the whole group loses.

## 4.4 Read by two code reviewers

Two more readers went through the whole program: one through the rules on the server, the other through everything that runs on the phones and the big screen.
They were only allowed to report a mistake that they could show in a running game. They found 17 and 21. None of them could stop a game, and all of them are
repaired. These are the ones that a class would have noticed:

| What was found | Now |
|---|---|
| A double click on the big button skipped a step, so nobody saw that bill | One press is one step, also with a key that is held down |
| *Go on by itself* did nothing when the host switched it on during a level | It works at any moment |
| A pause did not stop Level 1 and the hunt | During a pause nobody can play, and every clock stands still |
| In the Night of Level 2 a hidden clock was running | No clock on the screen means no clock |
| Playing a level again wiped the results of the later levels | They stay, and the game goes on with the first level that is still open |
| Two taps on *Join* made two players | One phone is one player |
| Two quick taps on a switch put it back: the flag, the HEMS, a dirty trick | A double tap is one tap. Five quick taps on **+** are still five |
| In Level 3 a price could change under your finger: you tapped on €20, and paid €120 | Such a tap does not count, and the phone says why |
| A phone that had lost its connection without noticing kept showing an old game, and no tap arrived | It notices that within 15 seconds, or within 3 seconds after you unlock it, and takes its own seat again |
| A player who was removed kept a frozen game on the phone | The phone shows the form to join, with the reason |
| A message of the host never reached the phones | It comes up on every phone |

Then a script tapped every button of every phone, on a fast and on a slow network, and measured what was under the finger afterwards. Another one put a phone of a
busy class of 30 on a weak Wi-Fi. And every screen was drawn again, also on small laptops. That found:

| What was found | Now |
|---|---|
| 27 of 268 buttons moved away from under your finger, because a text above them got a line longer | The page scrolls along, so the button stays |
| On a slow Wi-Fi two quick taps on **+** counted as one | A tap sends how much it adds, so every tap counts |
| On a weak Wi-Fi a phone fell further and further behind: after half a minute of trading it showed a game of 17 seconds ago | It gets only what changed, and always the newest state: less than 0.1 second behind. A whole class needs less than 2 Mbit/s |
| The guides advised the hotspot of a phone for a class. That allows only about 10 devices | They advise a public address or your own router |
| After *My share*, the button *Max* came under your finger. One more tap started all gas plants | *My share* stays in its place, with a check mark |
| In a class of 30, the list of the richest players had no room for names in some steps | It always shows names |
| On a laptop, `/demo` (to try the game alone) hid the big button | The complete big screen, with one phone at a time next to it |
| The house of Level 1 kept a cheap phone two thirds busy, also when nobody did anything. That costs battery | Less than a quarter |

Then another reader tried to break exactly these repairs, again with a running game. That gave 14 findings, 5 of them important, and 3 of those 5 were
caused by the repairs themselves. All of them are repaired, except one that does no harm: in Level 1 the picture *LIGHTS OUT!* can cover the first seconds of
the hunt. The ones that a class would have noticed:

| What was found | Now |
|---|---|
| The Wi-Fi stood still for a few seconds just after *Join*, and the student got two seats. In a full room the own empty seat kept the student out | The server recognises the phone, and gives the same seat |
| A host who clicked on the big button twice per second made one step, and after that it seemed dead | It goes on, one step at a time |
| In Level 3, quick taps on *Buy now* bought one brick, and then nothing happened | You get one brick after the other, and the phone says when the price has just changed |
| A double tap on the picture *LIGHTS OUT!* bought a brick for €120 | The picture goes away, and nothing else happens |
| A tap while the phone was reconnecting got lost without a word | The phone says that there is no connection |

So the repairs of these repairs also got a reader of their own. That gave 5 findings, all on a very bad connection or with an impatient finger on the Enter key.
Two were important, and both of them came from the repairs. All 5 are repaired:

| What was found | Now |
|---|---|
| A *Join* that had stood still on the old connection arrived when the phone already had a new one. After that the phone showed the lobby for ever, without a word | The newest connection keeps the seat |
| On a very slow line (about a second each way) in a busy class, the second change in a home could put the first one back | The phone knows exactly which of its taps the server has. Tried with 1.6 seconds each way: nothing gets lost |
| Loading the page again while *Join* was hanging gave a second seat, or *This room is full* | A seat that no phone has shown disappears by itself |

How bad was that? A script (`npm run wifi`) now lets ten real phone pages play on a Wi-Fi that stands still at random, most of all when everybody joins. The
students load the page again, and the host starts levels and removes players. With the version from before these repairs, up to 5 of the 10 phones heard
nothing any more, and there were up to 6 seats too many. The script also found one more empty seat, after the host had removed somebody. That is repaired
too. In ten runs with the new version, every phone had one seat and the newest state within about 4 seconds after the Wi-Fi was good again.

Installing a fresh copy of the game, as a teacher does, showed three more. They were all there before the redesign, and a test watches over them now:

| What was found | Now |
|---|---|
| A known fault in the package `ws`, which carries all messages: with a public address, one hostile client could fill the memory of the server, from 69 MB to 1.4 GB in four seconds | The package is updated, and such a client loses its connection |
| On a laptop with a VPN, WSL, VirtualBox or Docker, the QR code could have an address that no phone can reach. And an address that the host once typed came back in the next lesson | Wi-Fi comes first. The host clicks on another address, and it is only kept as long as the laptop has it |
| `npm run dev` in the root of the repository (also the start of Google AI Studio) stopped with an error. It had its own copy of the server, which did not match the game any more | It starts the real server |

## 4.5 What still has to be tried

**Not tested yet: a real class.** Simulated players do not laugh, do not whisper and do not get bored. Things to watch in the first real lesson:

1. Is 90 seconds enough for the first plan of Level 1? If not: *Speed* on the host screen, or **+30 s**.
2. How many people really cheat? If the lights go out in every round, talk about it before the next level. You can also switch the cards off.
3. Do players read their bill in The Broken Promise? It is the most important screen of the level, so give it time.
4. Rush Hour: is a step of 3 seconds enough for somebody who reads slowly? If not: *Speed* → *Calm*.
5. The control screen on the Wi-Fi of the school, on your own phone.

**Not tested either: an iPhone, Firefox, and a school board that you touch.** All tests used Chromium, the engine of Chrome, Edge and most Android phones. The
program uses nothing that is newer than the iPhone software of 2021 (iOS 15). Let one iPhone join before the lesson starts.

---

# Part 5 · From four levels to five

The second step, also in December 2026.

## 5.1 What was asked

| The wish | What was made |
|---|---|
| At least four players, and rules that adapt to the number of players | Four people, or the host says that robots may take the empty chairs. All numbers grow with the class, from 4 to 30 |
| Start simple, and add something in every round | No level has more than two new things per round, and the first round has no hurry and no tricks. A test watches over it |
| The result of a round is the start of the next one | The plans, the gas and the flag of yesterday, hunger, a cold plant, a battery that remembers, the emergency power that is left, your bricks, the heat of the cable. The phone and the big screen show it |
| A race to solve congestion: few places, time that runs, uncertain forecasts, and what you use now is gone later | **Rush Hour** |
| Blind bidding: the big screen shows nothing, and everybody decides alone | **The Blind Auction** |
| A separate screen to lead the game, and both screens on the computer of the game master | **The control screen**. One button opens the big screen on the projector and the control screen on the laptop. A phone or a tablet works too |
| A new instruction video, made with a script | [`npm run video`](./VIDEO_GUIDE.md) plays and films the real game |

## 5.2 The advice, and the choices

* **The Full Cable is gone.** It had secret offers *and* a full cable. With a blind auction and a race it would repeat both. The best parts moved: secret numbers to Level 2, the factory with a contract and the grid fee to Level 5.
* **The auction comes second, not first.** In Level 1 there is a price for everybody, and nobody asks why. In Level 2 the class finds out where it comes from. And the wind that is sold on Wednesday is the promise that breaks in Level 3.
* **The race is the last level.** It is about using something only once, and that is easier to understand when everybody knows what a brick is worth.
* **A race may not be won by the fastest finger.** The first two prices are always safe, there is time to tap at every price, all hands at one price have the same chance, and the best moment is in the middle. What counts is *when*, not *how fast*.
* **"I cannot do it again later" needs a hard border.** Everybody has two bricks and room for three. On a cold evening the class needs all of them.
* **Blind means blind.** While everybody writes, the big screen shows closed envelopes, and nothing else. The game master can have a quick look, but only on the control screen.
* **Three levels are enough for one lesson.** The levels 1, 2 and 5 are a complete story in 45 minutes: *when do we use it, who gets it, and does it fit?*

## 5.3 What the simulated classes showed

| Question | Answer |
|---|---|
| Is there one number that always wins in the Blind Auction? | On Monday 70 to 80% of what it is worth to you. From Tuesday on the truth. So it changes with the rule, and that is the lesson |
| Is there one moment that always wins in Rush Hour? | The second and third price are best when the others behave as usual. When all others wait, you have to be earlier |
| Does a greedy class lose? | Yes. When everybody waits for a high price, the cable gets too hot more than once in that level |
| Does the size of the class matter? | Hardly. The best number in an envelope and the best moment in a race are the same with 6, 13 and 30 people. Only The Broken Promise did not fit every class: with 12 or 13 people there was hardly anything to do in the Afternoon, and with 9 the storm was too small. Now the game looks for a day that fits, for every number of homes and producers |
| Which role wins? | 13 people: homes 50%, producers 37%, Guardians 13% of the games. There are 7, 4 and 2 of them. 30 people: 55%, 42% and 3%. There are 18, 9 and 3 of them. So in a large class a Guardian hardly ever wins the whole evening. But there is also a prize for the best player of every role |
| Is the podium still a surprise? | Another winner than on the open list in 5 to 7 of 10 games with 4 to 13 people, and in 8 of 10 games with 20 or 30 |

All tables are in [`ALGORITHMS.md`](./ALGORITHMS.md), and `npm run measure` makes them again.

## 5.4 Read again, with one question each

The game with five levels also got new test readers, one after the other. Each of them had one question. Again these are computer programs (AI) that play a role, not
people. Everything that they reported was first checked in the running game, and then repaired.

| Reader | The question | What was found, for example | Now |
|---|---|---|---|
| A student who reads every word | *Do I understand it, and is the sum right?* | *What if?* in The Broken Promise said that waiting had cost €10 more. But with that choice the help price would have gone up too: it was €110. And the coin on the phone went up when a trick paid, so a neighbour could see who cheats | *What if?* counts with the price that would have come out then. The coin stands still during a level |
| A student who wants to win | *What is the best choice, and can I know it?* | No screen said why you would *take* a brick when there is too much sun. And the biggest change of Rush Hour got only 13 seconds | The phone says it. The first race of every part of the day waits for the host |
| A teacher with one lesson | *Can I lead this alone?* | The bell rings, and there was no way to the podium. The card talked about things that only stand on the projector. Nobody told which student was lost | **🏁 To the podium** works at any moment. The control screen says everything that the class sees, and *🚶 Walk to Sanne: no tap on that phone yet* |
| A player who looks for holes | *How do I win without playing well?* | Friends who make every round dark, hush money between friends, the fastest finger, a phone in a pocket | [Part 4.3](#43-loopholes-that-were-found-and-closed), the second table |
| A programmer | *What breaks in a real lesson?* | A phone that falls asleep during the talk lost its choice to a robot. 18 of 24 students of the next class read *This room is full*. When the tunnel broke off, the game stopped too | Without a clock no robot decides. **👋 Another class** gives an empty table and a new code. The game goes on, with a new address and the old seats |
| A fact checker | *Is every sentence true?* | 16 sentences were not. The worst one: a tip told a producer *"you could have earned €30 per brick there"*, and in 978 of 996 simulated cases that producer had nothing left to sell there. And one text about real life was older than the news: homes with a battery are paid for their help since November 2026 | The tip is true now, and a test proves it in simulated classes. The research has the new sources |
| Somebody with the list of all wishes next to the running game | *Is every wish really there?* | Two were only half true. *A round is the start of the next one*: in The Sunny Bargain the gas and the flag were gone on day 2, and in The Broken Promise only the emergency power stayed. *Clear penalties*: when no home had to help, the bill did not say why who waited still paid €60 per brick. And in the first part of that level the producers often solved everything, so the homes had nothing to do | On day 2 everything still stands. The batteries remember. The bill says where the €60 comes from. In the Night the call for help always comes |
