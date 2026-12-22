# How the Dutch electricity market works

Background research for GridLock Live, checked in December 2026. Part 1 describes the real market, part 2 maps it to the game, part 3 lists
where the game simplifies reality, and part 4 lists the sources and what could not be confirmed.

---

## 1. The real market

### 1.1 One delivery day, four problems

Power has to be produced in the same second in which it is used. The Dutch system therefore works in steps that get closer and closer to the
moment of delivery:

| When | Market | The question it answers |
|---|---|---|
| The day before, auction at 12:00 | **Day-ahead** | Who produces and who uses power tomorrow, and at what price? |
| From then until shortly before delivery | **Intraday** | The forecast changed. How do I repair my plan? |
| The day before and the day itself | **Congestion management** | The plan is fine for the country, but does it fit through the local cable? |
| At the moment of delivery | **Balancing and imbalance settlement** | Something is still wrong. Who helps right now, and who pays for it? |

### 1.2 Day-ahead market and dynamic prices

* One European auction (SDAC) sets the prices for the next day. Orders close at 12:00 and the results follow about an hour later. [1][2]
* Since delivery day 1 October 2025 the auction trades **quarter-hours**: 96 prices per day instead of 24. [1][2]
* Offers are sorted from cheap to expensive (the *merit order*). The **last accepted offer sets one price for everybody** in that
  quarter-hour (*uniform pricing*). [3]
* A household on a **dynamic contract** pays that market price plus tax, network costs and a supplier fee. Prices are known one day ahead.
  Some suppliers bill per hour, others per quarter-hour. A smart meter is required. [4]
* In August 2026, 8% of Dutch households had a dynamic contract, 29% more than a year earlier. [5]
* On sunny and windy days there can be more supply than demand and prices drop **below zero**. Sources count about 585 negative hours in 2025
  and 368 between 1 January and 15 September 2026. Counts differ per source. [6][7]
* The net-metering scheme (*salderingsregeling*) ends on **1 January 2027**. After that, using your own solar power, or storing it, is worth
  much more than sending it to the grid. [8]
* A **HEMS** (home energy management system) shifts the car, the heat pump or the battery to cheap hours automatically.

### 1.3 Intraday market

* After the auction, trading continues non-stop. Buyers and sellers find each other in one shared order book, first come, first served. [9]
* Traders use it to repair forecast errors: a wind farm that will produce less than it sold buys the missing power back.
* Trade across borders closes 60 minutes before delivery. EU rules shorten this to 30 minutes. TenneT asked the regulator to let the
  Netherlands switch on 14 January 2027. [10]

### 1.4 Balancing and the imbalance price

* Every connection to the grid belongs to a **balance responsible party (BRP)**. The BRP promises a plan per quarter-hour and is financially
  responsible for every deviation from it. [11][12]
* **TenneT** keeps the national system in balance. It does this by activating **balancing service providers (BSPs)**: power plants,
  batteries and large users that offered to turn up or down for a price. [12]
* The quarter-hour gets a *regulation state*: 0 (TenneT did nothing), +1 (only up), −1 (only down) or 2 (both). [13]
* In states 0, +1 and −1 there is **one imbalance price for everybody**:
  * if you deviate in the direction that makes the problem **worse**, you pay it;
  * if you deviate in the direction that **helps**, you receive it. This is called *passive balancing*. [13]
* In state 2 there are two prices and every deviation costs money. [13] State 2 occurred in about 27% of the quarter-hours in 2025. [14]
* So the money that a BRP pays for its imbalance is, in essence, the cost of the help that was needed to repair it.

### 1.5 Congestion management

* A cable or transformer can be full while the country as a whole is perfectly in balance. That is **grid congestion** (*netcongestie*): demand
  for transport is higher than the grid can handle at that place and time. [15]
* The grid operator then asks for **redispatch** through **GOPACS**: one party in the congested area turns down (or up), and another party
  **outside** that area does the opposite, so that the national balance does not change. [15][16]
* The **grid operators pay the price difference** (*spread*) between the two orders. [16]
* A **congestion service provider (CSP)** makes the offer on behalf of a company. For redispatch a CSP is mandatory. [15][17]
* Grid operators also sign contracts in advance. Since May 2026 the *capaciteitssturingscontract* (CSC) has largely replaced the older
  *capaciteitsbeperkingscontract* (CBC): a fixed agreement to use or produce less, or more, at certain moments. [17]
* Peak times on the grid are roughly 16:00 to 21:00. [18]
* Since 1 July 2026 small consumers can also end up on the waiting list for a new or heavier connection in congested areas. [18] The regional
  grid operators had about 15,500 requests on the waiting list in mid-2026. [19]
* TenneT spent about €127 million on congestion management in 2025. [20]

### 1.6 Who does what

| Party | Job | Not allowed or not responsible |
|---|---|---|
| **Household / prosumer** | Uses, stores and sometimes produces power. Chooses *when*. | Does not balance the grid itself. The supplier and its BRP do that. |
| **Supplier** (Vattenfall, Eneco, Tibber, …) | Buys power for its customers, has or hires a BRP. | |
| **Producer** | Runs wind, solar or gas plants and sells the output. | |
| **BRP** | Makes a plan and pays for every deviation. Often the producer or supplier itself. | |
| **BSP** | Sells quick help to TenneT. | |
| **CSP** | Sells congestion help to grid operators. | |
| **Aggregator** | Bundles many homes, cars and batteries so that they can take part in these markets. | |
| **TenneT** (national grid operator, TSO) | Keeps the national balance at 50 Hz and runs the high-voltage grid. | May not own power plants. It must buy help. |
| **Regional grid operators** (Liander, Enexis, Stedin and others, DSO) | Run the regional cables and prevent overload. | May not produce or sell power. |
| **EPEX SPOT, Nord Pool, ETPA** | Run the trading platforms. | |
| **ACM** | Regulator: approves the rules and grid tariffs. | |

---

## 2. From the real market to the game

| Real world | In the game |
|---|---|
| Quarter-hours | Four parts of the day: Night, Morning, Afternoon, Evening |
| MWh | **Bricks** |
| Day-ahead auction, uniform price | Level 1, *The Sunny Bargain*: the last brick needed sets the price for everybody |
| Dynamic contract, HEMS | Level 1: plan the car, the laundry and the battery, or let the HEMS do it |
| BRP and its plan | The producer's **promise** |
| Imbalance price | Level 2, *The Broken Promise*: who breaks a promise pays for the help that repairs it |
| BSPs, balancing energy | Level 2: homes and producers answer the Guardian's call |
| TenneT | Level 2: the Grid Guardian, keeper of 50 Hz |
| Intraday market | Level 3, *The Fix-It Shop*: repair the promise before the deadline |
| Congestion, GOPACS, redispatch | Level 4, *The Full Cable*: a pair of offers, one on each side of the cable |
| Capacity contract (CSC) | Level 4: the Guardian's fixed-price contract |
| Regional grid operator | Level 4: the Grid Guardian with a second hat |

---

## 3. Where the game simplifies reality

Teachers should know these, because sharp students will ask.

1. **Frequency.** The Netherlands is one small part of the European grid. A Dutch shortage hardly moves the 50 Hz. TenneT steers on the exchange
   with its neighbours. The needle in the game is a picture of the *Dutch* balance.
2. **Prices.** The game has a few fixed price steps instead of thousands of offers, and leaves out taxes and network tariffs.
3. **Levels are not in time order.** In reality intraday comes before balancing. The game shows the problem first (Level 2) and the tool that
   prevents it afterwards (Level 3), because the tool only makes sense once you have felt the problem. A timeline after each level
   shows the real order.
4. **One producer is one BRP.** In reality a supplier, trader or service company often carries the balance responsibility.
5. **Homes act directly.** In reality an aggregator or supplier bundles them.
6. **The Guardian plays two companies**: TenneT in Levels 2 and 3, the regional grid operator in Level 4. In reality both work together in GOPACS.
7. **Level 2 has no regulation state 2.** Each part of the day is only short or only long. Level 3 does charge for every open position, which is
   how state 2 feels.
8. **The congestion pair is paid as bid** and both halves are paid by the Guardian. In reality the grid operator pays the *difference* between a
   buy and a sell order. The effect on the grid operator's bill is the same.

---

## 4. Sources

1. EPEX SPOT, *Successful implementation of 15-minute market time unit in SDAC*: <https://www.epexspot.com/en/news/successful-implementation-15-minute-market-time-unit-mtu-sdac>
2. European Commission, *EU electricity trading in the day-ahead markets becomes more dynamic* (1 October 2025): <https://energy.ec.europa.eu/news/eu-electricity-trading-day-ahead-markets-becomes-more-dynamic-2025-10-01_en>
3. JRC, European Commission, *JRC134300* (merit order and marginal pricing): <https://publications.jrc.ec.europa.eu/repository/bitstream/JRC134300/JRC134300_01.pdf>
4. Consumentenbond, *Dynamisch energiecontract*: <https://www.consumentenbond.nl/energie-vergelijken/dynamisch-energiecontract>
5. ACM, *Monitor consumer energy market: increase in number of dynamic contracts continues* (13 August 2026): <https://www.acm.nl/en/publications/acms-monitor-consumer-energy-market-increase-number-dynamic-contracts-continues>
6. Selectra, *Negatieve stroomprijs*: <https://selectra.nl/energie/vergelijken/stroomprijs/negatieve-stroomprijs>
7. Gaslicht.com, *Negatieve stroomprijzen*: <https://www.gaslicht.com/blog/negatieve-stroomprijzen/>
8. ANWB, *Salderen*: <https://www.anwb.nl/energie/zonnepanelen/salderen>
9. NEMO Committee, *What is Single Intraday Coupling?*: <https://www.nemo-committee.eu/continuous>
10. ACM / TenneT, *Derogation request, 30-minute intraday cross-zonal gate closure*: <https://www.acm.nl/system/files/documents/besluit-tennet-derogatie-30%20minuten.pdf>
11. Business.gov.nl, *Balancing responsibility electricity supply*: <https://business.gov.nl/regulation/balancing-responsibility-electricity-supply>
12. TenneT, *Market roles* and *Balancing markets* (read through search extracts, the pages block automated reading): <https://tennet.eu/market-roles>
13. ACM, *Codebesluit transparantie dubbele prijsstelling onbalansverrekening*, ACM/UIT/575932, points 9 to 13: <https://www.acm.nl/system/files/documents/codebesluit-transparantie-dubbele-prijsstelling-onbalansverrekening.pdf>
14. Solar Magazine, *Het dilemma PICASSO*: <https://solarmagazine.nl/nieuws-zonne-energie/i43941/het-dilemma-picasso-minder-negatieve-onbalansprijzen-goed-voor-de-onbalansmarkt>
15. RVO, *Woordenlijst netcongestie*: <https://www.rvo.nl/onderwerpen/netcongestie/woordenlijst>
16. BritNed, *BritNed is available for GOPACS*: <https://www.britned.com/news/britned-gopacs/>
17. RVO, *Flexibel contract* (page checked 1 December 2026): <https://www.rvo.nl/onderwerpen/netcongestie/flexibel-contract>
18. Rijksoverheid, *Netcongestie*: <https://rijksoverheid.nl/netcongestie>
19. Solar Magazine, *Alle feiten en cijfers over het stroomnet*: <https://solarmagazine.nl/nieuws-zonne-energie/i45175/alle-feiten-en-cijfers-over-het-stroomnet-van-groeiende-wachtrijen-tot-explosief-gestegen-transportrechten>
20. Solar Magazine, *TenneT: kosten congestiemanagement*: <https://solarmagazine.nl/nieuws-zonne-energie/i43654/tennet-kosten-congestiemanagement-stijgen-fors-meer-dan-1-terawattuur-curtailment>

**How firmly each source was checked.** Sources 4, 5, 9, 10, 11, 13, 15, 16, 17 and 18 were opened and read. Sources 1, 2, 3, 6, 7, 8, 12, 14, 19 and
20 were read as search extracts only, so check them before you quote a number from them in teaching material.

**Not confirmed.** Whether the regulator approved the 14 January 2027 date (source 10 is TenneT's request). The exact closing time for intraday trade
*inside* the Netherlands. The current length of the waiting list.
