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
| **ACM** | Regulator: approves the rules and grid tariffs, and watches for cheating on the market (see 1.7). | |

### 1.7 Playing dirty in real life

The secret cards in the game are not a fantasy. Cheating on power markets happens, and there is a special European law against it.

**The rules.** The EU regulation **REMIT** forbids *market manipulation*, also an attempt, and *insider trading*. Companies must publish important news about their plants before they trade
on it, and suspicious trades have to be reported. In the Netherlands the ACM supervises this. [21]

**True cases**

| Case | What happened | Result |
|---|---|---|
| **PZEM Energy**, Netherlands, 2022 | Did not publish important news about the capacity of a power plant, or not in time, several times. Others then trade with the wrong picture. | Fine of €150,000 from the ACM (REMIT, article 4) [22] |
| **InterGen**, United Kingdom, winter of 2016 | On four days it told the grid operator that plants would not run in the evening peak, which was not true. The grid operator bought expensive help that it did not need. | Gained £12.8 million, paid £37.3 million (£12.8 million back and £24.5 million penalty). Another company on the market had raised the alarm [23] |
| **Energi Danmark** and **Optimax Energy**, Germany, June 2019 | On three days they offered power shortly before delivery that they did not have and did not intend to buy or make. The price on the market was higher than the imbalance price that they expected. On those days the German grid operators needed all their balancing power for hours. | Fines of €200,000 and €175,000. They were not final when they were announced: the companies could still go to court [24] |
| **Power theft**, Netherlands | In one year the grid operators found 2,300 cannabis farms on stolen power, together 114 million kWh. They estimate the real total at about 1 billion kWh per year. | An old number, from March 2020 [25] |

**A trick that the rules allow: the increase-decrease game.** Where a grid operator pays companies to solve a full cable, it can pay to *make* the cable fuller first. You plan extra power in the full area, and then you get paid to take it away again. Economists showed
in 2020 that this makes congestion worse, brings companies money for nothing, and is possible even when nobody has market power. [26] A study of October 2025 says that the Dutch system, with one price zone and one platform for all grid operators, "creates opportunities for increase–decrease gaming". [27]
We found no Dutch case in which a company was punished for it.

**Why the sums do not work without control.** In all these cases one party won and everybody else paid a little. That is why nobody feels the damage, and why a market needs a referee. The hunt after every level shows this on a small scale.

---

## 2. From the real market to the game

| Real world | In the game |
|---|---|
| Quarter-hours | Four parts of the day: Night, Morning, Afternoon, Evening |
| MWh | **Bricks** |
| Day-ahead auction, uniform price | Level 1, *The Sunny Bargain*: the last brick needed sets the price for everybody |
| Dynamic contract, HEMS | Level 1: plan the car, the laundry and the battery yourself on day 1, and let the HEMS do it on day 2 |
| Price signals for the grid, "avoid 16:00 to 21:00" | Level 1: the flag of the Guardian, €20 extra per brick in the busiest part of the day |
| BRP and its plan | The producer's **promise** |
| Imbalance price, passive balancing | Level 2, *The Broken Promise*: who makes the problem worse pays the price of help, who makes it smaller receives it |
| BSPs, balancing energy | Level 2: homes answer the call for help |
| Emergency power | Level 2: €200 per brick, and there is only a little for the whole day |
| TenneT | Levels 2, 3 and 4: the Grid Guardian |
| Intraday market, order book, gate closure | Level 3, *The Fix-It Shop*: repair the promise before the gate closes |
| Reserve that TenneT books in advance | Level 3: the Guardian buys emergency bricks against the sealed envelopes |
| Congestion, GOPACS, redispatch | Level 4, *The Full Cable*: a pair of offers, one on each side of the cable |
| Capacity contract (CSC) | Level 4: the factory with a contract, €160 per pair |
| Grid tariff that everybody pays | Level 4: the bill for the help is divided by everybody |
| Market manipulation, and the ACM | The secret cards, and the hunt after every level. The Guardian is then the inspector |

---

## 3. Where the game simplifies reality

Teachers should know these, because sharp students will ask. The most important one of each level is also on the debrief page *In real life*.

**All levels**

1. **Frequency.** The Netherlands is one small part of the European grid. A Dutch shortage hardly moves the 50 Hz. TenneT steers on the exchange
   with its neighbours. The needle in the game is a picture of the *Dutch* balance.
2. **Prices.** The game has a few fixed price steps instead of thousands of offers.
3. **Levels are not in time order.** In reality intraday comes before balancing. The game shows the problem first (Level 2) and the tool that
   prevents it afterwards (Level 3), because the tool only makes sense once you have felt the problem. The timeline in every briefing and debrief
   shows the real order.
4. **One producer is one BRP.** In reality a supplier, trader or service company often carries the balance responsibility.
5. **Homes act directly.** In reality the supplier makes the promise for a household, and pays when it is wrong. An aggregator or supplier bundles thousands of homes before they can help or trade.
6. **The Guardian plays several parties**: the government and the grid operators in Level 1, TenneT in Levels 2, 3 and 4 (for regional cables: Liander, Enexis, Stedin and others), and the ACM during the hunt.

**Level 1**

7. **The order is reversed.** At home you see the prices of tomorrow first, and then you plan. In the game the plans make the price. But the effect is real: if everybody picks the same cheap hours, those hours do not stay cheap.
8. **Only the price of power moves.** Tax and grid costs stay the same for a household, and they are a large part of the bill. So real savings are much smaller than in the game.

**Level 2**

9. **The helpers are ready beforehand.** In reality TenneT has a list of offers with prices before the day begins, and walks up that list, mostly automatically and within seconds. In the game the Guardian does this by hand.
10. **There is no "regulation state 2".** Each part of the day has only too little or only too much. In reality both can happen in one quarter-hour, and then every deviation costs money.

**Level 3**

11. **The last minute is not always expensive.** In reality the imbalance price is sometimes better than the intraday price. Waiting for it is a gamble with very expensive moments.
12. **Bad luck does not run out.** In the game the four envelopes hold 0, 1, 2 and 3 broken bricks, so after a bad morning the evening is safer. A real power plant does not know that another one is broken. TenneT keeps reserve ready all the time, and buys it in an
    auction of its own, not on the intraday market.

**Level 4**

13. **The pair.** In the game the Guardian pays both halves of a pair. In reality the grid operator pays the *difference* between a buy order and a sell order. The effect on the bill of the grid operator is the same.
14. **Mostly companies.** The parties on GOPACS are greenhouses, factories, cold stores, solar parks and batteries. A home joins through its supplier or an aggregator.

**The secret cards**

15. **The lights do not go out because of a few cheats.** The real grid has many layers of protection. The game makes the limit small, so that a class can feel what a shared limit is.
16. **Justice is slow.** The hunt takes a minute. Real investigations take years, and a company can go to court. And in real life the class does not vote: only the ACM investigates.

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
13. ACM, *Codebesluit transparantie dubbele prijsstelling onbalansverrekening*, 12 July 2022, ACM/UIT/575932 (case ACM/22/176782), points 8 to 13: <https://www.acm.nl/system/files/documents/codebesluit-transparantie-dubbele-prijsstelling-onbalansverrekening.pdf>
14. Solar Magazine, *Het dilemma PICASSO*: <https://solarmagazine.nl/nieuws-zonne-energie/i43941/het-dilemma-picasso-minder-negatieve-onbalansprijzen-goed-voor-de-onbalansmarkt>
15. RVO, *Woordenlijst netcongestie*: <https://www.rvo.nl/onderwerpen/netcongestie/woordenlijst>
16. BritNed, *BritNed is available for GOPACS*: <https://www.britned.com/news/britned-gopacs/>
17. RVO, *Flexibel contract* (page checked 1 December 2026): <https://www.rvo.nl/onderwerpen/netcongestie/flexibel-contract>
18. Rijksoverheid, *Netcongestie*: <https://rijksoverheid.nl/netcongestie>
19. Solar Magazine, *Alle feiten en cijfers over het stroomnet*: <https://solarmagazine.nl/nieuws-zonne-energie/i45175/alle-feiten-en-cijfers-over-het-stroomnet-van-groeiende-wachtrijen-tot-explosief-gestegen-transportrechten>
20. Solar Magazine, *TenneT: kosten congestiemanagement*: <https://solarmagazine.nl/nieuws-zonne-energie/i43654/tennet-kosten-congestiemanagement-stijgen-fors-meer-dan-1-terawattuur-curtailment>
21. ACM, *REMIT-verplichtingen voor groothandel energie*: <https://www.acm.nl/nl/energie/elektriciteit-en-gas/groothandelsmarkt-energie/remit-verplichtingen/remit-verplichtingen-voor-groothandel-energie>
22. ACM, *Boetebesluit PZEM Energy*, decision of 29 April 2022, published 14 June 2022, case ACM/20/042695: <https://www.acm.nl/nl/publicaties/boetebesluit-pzem-energy-voor-overtreding-regels-groothandelsmarkt-voor-energie>
23. Ofgem, *Ofgem requires InterGen to pay £37m over energy market abuse*, 15 April 2020: <https://ofgem.gov.uk/publications/ofgem-requires-intergen-pay-ps37m-over-energy-market-abuse>
24. Bundesnetzagentur, press release of 5 October 2021 on fines for market manipulation: <https://www.bundesnetzagentur.de/SharedDocs/Pressemitteilungen/EN/2021/20211005_BussgeldMarktmanipulation.html>
25. DutchNews, *Busted marijuana growers stole €60m worth of electricity*, 9 March 2020, with numbers of Netbeheer Nederland: <https://www.dutchnews.nl/2020/03/busted-marijuana-growers-stole-e60m-worth-of-electricity>
26. L. Hirth and I. Schlecht, *Market-Based Redispatch in Zonal Electricity Markets: The Preconditions for and Consequence of Inc-Dec Gaming*, 2020: <https://econpapers.repec.org/RePEc:zbw:esprep:194292>
27. B. van der Holst and others, *Mitigating Increase-Decrease Gaming with Alternative Connection Agreements*, 8 October 2025, arXiv 2510.07102: <https://arxiv.org/html/2510.07102v1>

**How firmly each source was checked.** Sources 4, 5, 9, 10, 11, 13, 15, 16, 17, 18 and 21 to 27 were opened and read. Sources 1, 2, 3, 6, 7, 8, 12, 14, 19 and
20 were read as search extracts only, so check them before you quote a number from them in teaching material.

**Not confirmed.** Whether the regulator approved the 14 January 2027 date (source 10 is TenneT's request). The exact closing time for intraday trade
*inside* the Netherlands. The current length of the waiting list.
