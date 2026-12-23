# Level 4 · The Fix-It Shop · Host guide

[All guides](../README.md) · [Player guide of this level](./PLAYER_GUIDE.md) · [The secret cards](../SECRET_CARDS.md) · [◀ Level 3](../level-3/HOST_GUIDE.md) · [Level 5 ▶](../level-5/HOST_GUIDE.md)

## This level in one minute

| | Level 4 |
|---|---|
| 📖 **The story** | Yesterday the producers sold their power, and now the weather is different. In Level 3 that was a surprise. Here everybody sees it coming, and can trade until the gate closes |
| ❗ **The problem** | Your plan is not right any more. Do you repair it now, or do you wait for a better forecast? |
| 🏛️ **The real market** | The intraday market |
| 👥 **Who does what** | ⚡ Every producer is *responsible* until the gate closes. 🏠 Homes with a battery *can help*, and producers with spare bricks too. 🛡️ The Guardian *prepares* for things that break down. Who is short *pays* the seller, at a price that they both like |
| ⚔️ **The conflict** | Buyers want a low price, sellers want a high price. And everybody wants the best card on the board |
| ⏱️ **Time** | About 10 minutes, or 7 when you show only one page of the debrief |
| 🪜 **What every round adds** | 🌙 Night: one part of the day, no clock, no tricks. From the Morning on: the clock, two parts open at the same time, and a forecast that can still change. What is in your battery stays in it |
| 💡 **To remember** | The earlier you see your mistake, the cheaper you can repair it. |

**After this level your students can**

1. explain why a trade is good for both sides;
2. explain why a price changes when the weather forecast changes, and when the gate comes closer;
3. compare: what does a missing brick cost in advance, and what at the last minute?
4. explain why it costs money to be ready for something that may never happen.

**Did you play Level 3?** Then say at the start what is different: in Level 3 it was too late to do anything, so the Guardian had to find help. In Level 4 there is still time, so you repair it *yourselves*, with each other. The Guardian does not call for help here.

## Before you start

* This is the most lively level. Students may walk around and talk to each other: *"I need a brick for the Evening, who has one?"* Just like real traders.
* Do you have more time? Press **⏸ Pause** after the Night, and give the class one minute to talk about their prices.

## Step by step

| | Step | Your button | Time |
|---|---|---|---|
| 1 | Briefing, and everybody picks a secret card | ▶ Start the level | 1 to 2 min |
| 2 | [The Night, without a clock](#night) | ⏭ Close the gate of the Night | 1½ min |
| 3 | [Morning, Afternoon, Evening](#clock) | None: the clock closes the gates. You *can* press to go faster | 2 min |
| 4 | [The hunt](../SECRET_CARDS.md#say), only when somebody played dirty. It starts by itself after the Evening | ⏭ End the hunt, Results ▶ | 1 min |
| 5 | [Results and real life](#results) | 🎭 In real life ▶, four pages, and then the next level ▶ | 1 to 4 min |

**The Night waits for you.** After that the clock closes one gate after the other, without a break in between. Do you want to talk about something? Press **⏸ Pause**.

<a id="night"></a>

### Step 2 · The Night: learn the board together

![The trading floor on the big screen, with numbers 1 to 7](./img/screen-board.webp)

1. The gate, and how long it is still open. At the small orange line it is too late to start a gas plant.
2. What is missing in this part of the day, and what is spare.
3. The cards of the sellers, cheapest first.
4. The cards of the buyers, highest price first.
5. The sealed envelope: how many bricks will break down? Only the Guardian can prepare for that.
6. All deals.
7. Your button closes the gate.

In the Night there is no clock, and only the Night is open. After that there are always two parts open: the one that closes next, and the one after it. The Night does count for the points.

**You say:** *"Red bricks are missing, green bricks are spare. Find each other! Everybody makes at least one deal in the Night."*

**You do**

* Read a few deals aloud: who sells, who buys, and for which price?
* Ask a seller: *"Why €60?"* And a producer who waits: *"What are you waiting for?"*
* Look at the line above the deals: *"✋ 12 of 13 players joined in"*. Has nearly everybody tried the board? Then press **⏭ Close the gate of the Night**. The first envelope opens.

<a id="clock"></a>

### Step 3 · Morning, Afternoon and Evening

Now the clock runs: 48 seconds for the Morning, and 38 seconds for each of the other two.

![The trading floor just after a gate closed, with numbers 1 to 4](./img/screen-gate.webp)

1. **The news.** When a gate closes, there is a new forecast for the next part of the day. Suddenly somebody has too much, and somebody else is missing bricks.
2. A closed part of the day: were all promises kept? And what was in the envelope?
3. The part that closes next.
4. The part after that is already open too.

**What you do**

* Read the news aloud. It changes the prices at once.
* Ask: *"Why did the price of the Evening change?"*
* Look at the Guardian: *"How many emergency bricks do you buy, and why?"*

<a id="results"></a>

### Step 5 · Results and real life

![Page 1 of the debrief of Level 4](./img/screen-numbers.webp)

Press **🎭 In real life ▶**. The same button takes you through the four pages. Page 1 compares Level 3 and Level 4: what did a missing brick cost at the last minute, and what did it cost in advance? If your class did not play Level 3, you only see the second number.

## What to expect

These numbers come from simulated classes that make normal human mistakes (`npm run measure -- expect`).

| | 6 students | 13 students | 30 students |
|---|---|---|---|
| In how many deals is one player? | 5 | 6 | 5 |
| Average price between players | €54 | €52 | €50 |
| A producer pays for all repairs (and alone it would be) | €295 (€640) | €200 (€520) | €420 (€640) |
| A missing brick in advance (in Level 3, at the last minute) | €74 (€80) | €68 (€82) | €82 (€90) |

* **At the beginning nobody dares to put up a card.** That is normal. Ask everybody to put up one card in the Night.
* **In the Night and the Afternoon** there is too much power, in the Morning and the Evening too little. A clever home buys in the Afternoon and sells in the Evening.
* **Shortly before the gate** the price of missing bricks goes up, and the price of spare bricks goes down to €20. Let the class see that.
* **In a large class** some producers are too late. They pay €200 per brick, and they will tell everybody about it.
* **The Guardian** buys about eight emergency bricks in total. Six bricks break down on this day (0 + 1 + 2 + 3), so two or three were not needed, and sometimes one is missing at a bad moment. That is not a mistake: that is what safety costs.
* **Dirty cards.** There are three rounds for tricks: Morning, Afternoon and Evening. In a class of 13 or more there is one trick too many in four or five out of ten classes. Then the lights go out, and the cards are over for this level. In a small class that is rare.

## Questions for the class

| Question | A good answer |
|---|---|
| Who won in this deal, the buyer or the seller? | Both. The seller got rid of a brick that would be worth nothing, the buyer did not have to pay €200 |
| Why is a spare brick worth less when the gate comes closer? | After the gate it is worth nothing, and the seller knows that |
| Did you repair the Evening early or late? Why? | Early is cheap, but the forecast can change. Late is certain, but everybody wants the same bricks |
| (Only after Level 3) Was this level cheaper than Level 3? Why? | Yes. With more time there are more ways to solve it, and you can compare prices |
| The Guardian bought bricks that nobody needed. Was that a waste? | No. It is like insurance: you hope that you do not need it |
| We have enough power now. But what if it cannot get to the right place? | That is the question of Level 5 |

## The debrief: page by page

| Page | What you show | What you can ask |
|---|---|---|
| 1 Your numbers | What a missing brick cost in advance, and at the last minute (in Level 3, if you played it) | *"Why is it cheaper to know it earlier?"* |
| 2 In real life | The intraday market: trading day and night, until shortly before the power flows | *"Who needs this market the most?"* (Owners of wind and solar farms) |
| 3 The game behind it | Win-win, and the inspection game | *"Was there a deal in which you both won?"* |
| 4 Cheating in real life | Two companies sold power that did not exist, on three days in 2019, and the German grid was in trouble | *"Why did they do it?"* (The price was higher than the penalty that they expected) |

## If something goes wrong

| What happens | What you do |
|---|---|
| Nobody trades | Pause. Ask one producer with spare bricks and one who is missing bricks to stand up, and let them make a deal aloud |
| "I cannot sell" (home) | Your battery would be empty at that moment. Buy first, or sell in a later part of the day |
| "My card is gone" | Something changed: a new forecast, or you sold your last brick somewhere else. Cards that you cannot keep disappear |
| "I pressed, but somebody else got it" | Somebody was faster. You never pay more than the price that you saw |
| "I cannot start my gas" | In the last 12 seconds before the gate it is too late. The robot shop still sells |
| A Guardian says: "I do not understand the chance" | Four envelopes: 0, 1, 2, 3. In how many of them are there one or more broken bricks? Three of the four: 75% |

## Less time, or another class

* **Only 7 minutes?** Take your time for the Night, because the board is new. Show only page 2 of the debrief: press **🎭 In real life ▶** two times, and then **Skip to Level …**.
* **Small class:** robots trade too, a bit slower than people. They only take cards that have been on the board for a few seconds.
* **Large class:** put the producers on one side of the room and the homes on the other side. That makes it easy to find each other.
* **Play it again?** Press **⚙️ More controls**, then **↺ Replay**. Challenge: *"Now nobody pays €200."*
