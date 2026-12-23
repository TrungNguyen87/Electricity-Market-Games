// The debrief after a level (RESULTS): who did what, and behind the curtain four pages that connect the game with the real Dutch market:
//   1 Your numbers           what this class did, in its own numbers
//   2 In real life           the real name of the mechanism, who plays which role, and what is different from the game
//   3 The game behind it     one idea from game theory, and what the secret cards paid
//   4 Cheating in real life  a true case with its source
//
// THIS IS THE ONLY FILE WHERE REAL NAMES MAY APPEAR (EPEX SPOT, TenneT, GOPACS ...). Everything in play stays friendly; test/jargon.test.js
// checks that. The facts and their sources are in docs/DUTCH_MARKET_RESEARCH.md. Styles: css/reveal.css (all .rv-*).
//
// The big button of the host walks through these pages before it goes on to the next level (js/host/board.js), and every page has its own
// text on the card of the game master.
//
//   GL.host.stages.RESULTS(pub)
//   GL.host.reveal = { PAGES, REAL, THEORY, CASES, TALK, state, numbers(pub), paid(pub), script(pub), next() }
//                                                               numbers and paid are pure, see test/reveal.test.js
(function () {
  const GL = window.GL;
  const A = GL.art;
  const P = GL.parts;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;
  const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const meeple = (role, size) => A.meeple((ROLE[role] || ROLE.HOUSEHOLD).color, { size, shadow: true });

  // ───────────── 2. In real life ─────────────
  const REAL = {
    market: {
      name: 'The day-ahead market',
      sub: 'One auction for tomorrow, every day at 12:00',
      text: [
        'Almost all of Europe sells the power for tomorrow in one auction, with a price for every quarter of an hour <small>(EPEX SPOT, Nord Pool)</small>.',
        'Cheap offers go first, and the last one that is needed sets the price for everybody <small>(merit order)</small>.',
        'With a dynamic contract your home pays these prices. In August 2026, 8% of the Dutch households had one.',
      ],
      diff: 'At home you see tomorrow’s prices first, and plan after that. And only the price of the power itself moves: tax and grid costs stay the same.',
      who: [
        ['🏠', 'Homes', 'Homes with a dynamic contract. The supplier buys the power for them.'],
        ['🤖', 'Your HEMS', 'It really exists: a Home Energy Management System plans the car, the heat pump and the battery.'],
        ['⚡', 'Producers', 'Owners of wind farms, solar parks and gas plants.'],
        ['🛡️', 'The Guardian', 'The government and the grid operators, who ask you to avoid 16:00 to 21:00.'],
      ],
    },
    balance: {
      name: 'Balancing and the imbalance price',
      sub: 'Right now: who helps, and who pays?',
      text: [
        'Every company that trades power hands in a plan, and pays when it turns out wrong <small>(balance responsible party, BRP)</small>.',
        'TenneT keeps the balance, and pays gas plants, factories and batteries to help.',
        'The price of that help becomes the imbalance price: who made the problem worse pays it, who was wrong in the useful direction gets it.',
      ],
      diff: 'The list of helpers and their prices is ready beforehand. And our country is a small part of one big European grid, so the needle hardly moves when something goes wrong here.',
      who: [
        ['⚡', 'Producers', 'The BRP: a power company or a trader.'],
        ['🏠', 'Homes', 'Your supplier makes the promise for you, and pays when it is wrong. Your battery can help together with thousands of others.'],
        ['🛡️', 'The Guardian', 'TenneT, the national grid operator.'],
        ['🚨', 'Emergency power', 'Reserve that TenneT books in advance, for when all other help is used up.'],
      ],
    },
    trade: {
      name: 'The intraday market',
      sub: 'Repair your plan before it is urgent',
      text: [
        'After the auction the trading goes on, day and night, with buyers and sellers from many countries in one list.',
        'Less wind than forecast? Then the owner of the wind farm buys the missing power here.',
        'Shortly before the power flows the gate closes. After that you can only hope that you are right.',
      ],
      diff: 'Bad luck never runs out. A broken plant this morning does not make the evening safer, so TenneT keeps reserve ready all the time.',
      who: [
        ['⚡', 'Producers', 'Traders of power companies and wind farms.'],
        ['🏠', 'Homes', 'Companies that trade with batteries: very big ones, or thousands of home batteries together.'],
        ['🛡️', 'The Guardian', 'TenneT. It buys its reserve in an auction of its own, not on this market.'],
        ['🏪', 'The robot shop', 'A gas plant that can still start in time, for a high price.'],
      ],
    },
    cable: {
      name: 'Grid congestion and GOPACS',
      sub: 'There is enough power, but it does not fit',
      text: [
        'More power than the cable can carry: that is grid congestion, in Dutch “netcongestie”.',
        'Grid operators ask for help on the platform GOPACS: one company in the full area makes less power or uses more, and another one outside it does the opposite <small>(redispatch)</small>.',
        'The grid operators pay for it. In the end it is on everybody’s bill.',
      ],
      diff: 'In real life mostly companies help, not homes. And a thicker cable takes years: that is why new connections have to wait, and why you are asked to avoid 16:00 to 21:00.',
      who: [
        ['🛡️', 'The Guardian', 'TenneT. For the cables in your own region, Liander, Enexis, Stedin and others do the same.'],
        ['⚡', 'Producers', 'Solar parks, wind farms and gas plants that can change their plan.'],
        ['🏠', 'Homes', 'Mostly companies: greenhouses, factories, cold stores. Your home joins in through your supplier.'],
        ['🏭', 'The factory', 'A company that signed a contract in advance to use less at busy moments.'],
      ],
    },
  };

  // ───────────── 3. The game behind it: one idea about the level, and one about cheating ─────────────
  const THEORY = {
    market: {
      name: 'Nash equilibrium',
      text: ['Everybody wants the cheap hour. But when everybody goes there, it is not cheap any more, and the last ones move away again.', 'It stops when nobody can do better by moving alone. That is what every HEMS did. The end point is called a Nash equilibrium, after the mathematician John Nash.'],
      cheat: ['Tragedy of the commons', 'One cheat gets rich, and all others pay a little. So everybody feels like cheating. And when too many do it, the thing that you share breaks down.'],
    },
    balance: {
      name: 'The game of chicken',
      text: ['Two cars race towards each other. Who turns away first, loses. But when nobody turns, both crash.', 'Own gas or waiting was the same game: waiting is cheap, as long as the others do not wait too.'],
      cheat: ['Free riding', 'Ghost help only works because other people really help. Who takes the money without doing the work needs honest people around.'],
    },
    trade: {
      name: 'Win-win',
      text: ['In chess one player wins and the other one loses. Trading is different: a deal is only made when both are better off.', 'Both sides know that. So they do not fight about winning, but about who gets the biggest part of the profit.'],
      cheat: ['The inspection game', 'If nobody ever checks, everybody cheats. If everybody is checked, nobody cheats, and checking is a waste of time. So a good inspector checks now and then, and nobody knows whom.'],
    },
    cable: {
      name: 'Bidding in secret',
      text: ['Ask exactly your own cost: you are chosen, but you earn nothing. Ask too much: somebody else is chosen.', 'The best price lies in between, and it depends on what you think the others ask. The fewer helpers there are, the more they can ask.'],
      cheat: ['Your good name', 'If you meet only once, cheating is tempting. If you meet every day, your good name is worth more than one trick. That is why most people trade fairly.'],
    },
  };

  // ───────────── 4. Cheating in real life ─────────────
  const CASES = {
    market: {
      head: 'Power company fined €150,000',
      text: 'The Dutch market watchdog punished a power company in 2022. It had not told the market properly how much power its plant could make. Then all others trade with the wrong picture.',
      source: 'ACM, decision of 29 April 2022, PZEM Energy',
      also: ['🪛', 'And at home? In one year the Dutch grid operators found 2,300 cannabis farms that ran on stolen power.', 'Netbeheer Nederland, in DutchNews, 9 March 2020'],
      ask: ['Who catches them?', 'In the Netherlands the ACM watches the power market. A European law, REMIT, forbids cheating on that market, and also trying it.'],
    },
    balance: {
      head: 'A lie about four evenings costs £37 million',
      text: 'In the winter of 2016 a British power company said that its plants would not run in the evening peak. That was not true. The grid operator bought millions of pounds of extra help. The company earned £12.8 million, and had to pay £37.3 million.',
      source: 'Ofgem, the British watchdog, about InterGen',
      ask: ['Who found out?', 'Another company on the market saw that something was strange, and warned the watchdog. In Europe power companies also have to publish important news about their plants at once.'],
    },
    trade: {
      head: 'Sold: power that did not exist',
      text: 'On three days in June 2019 two trading companies sold power in Germany, just before the gate closed. They did not have it, and did not plan to buy it. On those days the German grid was seriously out of balance. The fines: €200,000 and €175,000.',
      source: 'Bundesnetzagentur, 5 October 2021, Energi Danmark and Optimax Energy (they could still go to court)',
      ask: ['Why did they do it?', 'The price on the market was higher than the penalty that they expected. So a penalty only works when it costs more than the trick brings in.'],
    },
    cable: {
      head: 'Get paid for a traffic jam that you made yourself',
      text: 'Plan extra power for a cable that is already full, and you get paid to take it away again. Scientists call this the “increase-decrease game”. It makes the jam worse, everybody pays for it, and the Dutch rules leave room for it.',
      source: 'Hirth and Schlecht, 2020, and a study of the Dutch market from 2025 (arXiv 2510.07102)',
      ask: ['Is that forbidden?', 'It is very hard to prove what somebody really planned. So it is better to make rules that do not reward the trick. How would you do that?'],
    },
  };

  // ───────────── 1. Your numbers ─────────────
  /** What the class did, computed from the public state:
   *  market { saved %, bills [{ now, old }] per day, gas, gasHabit (bricks of gas and import, now and with the old habit), hems,
   *            auto, hand { n, bill } (homes on day 2 with a HEMS, and planned by hand) }
   *  balance { rows, repair { eur, bricks }, emergency, helps, own (bricks) }
   *  trade { early, late { eur, bricks }, missed (bricks that were too late), deals, price, broken, booked, needed }
   *  cable { rounds, cost, fee, trips, pair (average price of a pair of players), contract } */
  function numbers(pub) {
    const { level, day } = pub;
    if (level === 'market') {
      const bills = pub.days.map((d) => GL.host.market.townBill(d, pub.hems.total, pub.fee));
      const used = pub.days.map((d) => sum(d.stacks.map((x) => x.gas.acc + x.import)));
      const { hems: auto, hand } = pub.days[pub.days.length - 1]; // the only fair comparison: the same day, the same weather
      const habit = pub.days.map((d) => sum(d.habit.demand.map((n, s) => Math.max(0, n - d.stacks[s].solar.off - d.stacks[s].wind.off))));
      const saved = Math.round((1 - sum(bills.map((b) => b.now)) / sum(bills.map((b) => b.old))) * 100);
      return { saved, bills, gas: sum(used), gasHabit: sum(habit), hems: pub.hems, auto, hand };
    }
    if (level === 'balance') {
      const played = day.days.filter((d) => d.dir);
      return { rows: day.days, repair: pub.repair.balance, emergency: sum(played.map((d) => d.emergency + (d.dark || 0))), helps: sum(played.map((d) => d.helps)), own: sum(played.map((d) => d.started)) };
    }
    if (level === 'trade') {
      const l = { early: pub.repair.trade, late: pub.repair.balance || null };
      return { ...l, missed: sum(day.producers.flatMap((p) => p.missing)), deals: day.traded.n, price: day.traded.price, broken: sum(day.seen.map((x) => (x ? x.lost : 0))), booked: sum(day.seen.map((x) => (x ? x.booked : 0))), needed: sum(day.seen.map((x) => (x ? x.needed : 0))) };
    }
    const r = day.rounds;
    const players = sum(r.map((x) => x.bought - x.contract)); // the rest came from the factory with the contract
    return { rounds: r, cost: sum(r.map((x) => x.cost)), fee: sum(r.map((x) => x.fee)), trips: day.trips, pair: players ? Math.round(sum(r.map((x) => x.cost - x.contract * day.contract)) / players) : null, contract: day.contract };
  }
  const per = (r) => (r && r.bricks ? Math.round(r.eur / r.bricks) : null);

  const tile = (big, text, tone = '') => `<p class="rv-tile ${tone}"><b>${big}</b><span>${text}</span></p>`;
  /** Bars that share one scale: [label, value, text, colour]. */
  const bars = (list, max) => `<div class="rv-bars">${list.map(([label, v, text, cls]) => `<p class="${cls}"><span>${label}</span><i style="--w:${Math.max(1, (v / max) * 100).toFixed(1)}%"></i><b>${text}</b></p>`).join('')}</div>`;

  function numbersPage(pub) {
    const x = numbers(pub);
    if (pub.level === 'market') {
      const less = x.gasHabit - x.gas;
      return `<h2>${x.saved > 0 ? `Your power became ${x.saved}% cheaper` : 'The old habit was just as good'}</h2>
        ${GL.host.market.bars(x.bills.map((b, i) => ({ ...b, title: `Day ${i + 1} ${pub.days[i].weather.icon}: an average home paid`, label: i ? 'with HEMS' : 'planned by hand' })))}
        <div class="rv-tiles">${tile(`${x.gas} instead of ${x.gasHabit}`, less > 0 ? `gas bricks for the town. ${many(less, 'brick')} less, only because you used power at another moment.` : 'gas bricks for the town.', less > 0 ? 'is-good' : '')}
          ${x.auto.n && x.hand.n ? tile(`${eur(x.auto.bill)} or ${eur(x.hand.bill)}`, `on day 2 a home with HEMS paid ${eur(x.auto.bill)}, and a home by hand ${eur(x.hand.bill)}. The same day, so this you can compare.`) : tile(`${x.hems.on} of ${x.hems.total}`, 'homes let the HEMS plan day 2. The weather was different, so you cannot simply compare the two days.')}</div>`;
    }
    if (pub.level === 'balance') {
      const own = 90;
      const cost = per(x.repair);
      return `<h2>${cost === null ? 'Nothing was missing today' : `A missing brick cost ${eur(cost)} at the last minute`}</h2>
        <table class="rv-table"><thead><tr><th>Part of the day</th><th>Problem</th><th>Producers</th><th>Homes</th><th>Emergency</th><th>Price of help</th></tr></thead><tbody>${x.rows.map((d) => `<tr><th>${SLOT_ICON[d.slot]} ${SLOTS[d.slot]}</th><td>${d.dir ? `${d.need} ${d.dir < 0 ? 'missing' : 'too many'}` : 'nothing'}</td><td>${d.started || '–'}</td><td>${d.helps || '–'}</td><td>${d.emergency || d.dark ? `<b class="is-bad">${d.emergency + (d.dark || 0)}</b>` : '–'}</td><td><b class="${d.pay > own ? 'is-bad' : ''}">${d.pay ? eur(d.pay) : '–'}</b></td></tr>`).join('')}</tbody></table>
        <div class="rv-tiles">${tile(many(x.own, 'brick'), 'repaired by the producers themselves. The fewer do that, the more expensive the help.')}${tile(many(x.helps, 'brick'), 'of help from homes. They were paid by who broke the promise.', 'is-good')}${x.emergency ? tile(many(x.emergency, 'brick'), `too late for normal help, for €200${GL.each(x.emergency)}.`, 'is-bad') : ''}</div>`;
    }
    if (pub.level === 'trade') {
      const early = per(x.early);
      const late = per(x.late);
      // the title and the colours follow the numbers: sometimes waiting was not more expensive, and then the page has to say so
      const both = early !== null && late !== null;
      const color = (mine, other) => (!both || mine === other ? '' : mine < other ? 'is-good' : 'is-bad');
      const list = [late === null ? null : [`Level ${GL.levelNo('balance')}: at the last minute`, late, eur(late), color(late, early)], early === null ? null : [`Level ${GL.levelNo('trade')}: in advance`, early, eur(early), color(early, late)], ['Own gas, in time', 70, '€70', ''], ['The robot shop', 120, '€120', '']].filter(Boolean);
      const title = early === null ? `You made ${many(x.deals, 'deal')}` : !both ? `A missing brick cost ${eur(early)} in advance` : early < late ? `Repairing in advance: ${eur(early)} instead of ${eur(late)}`
        : early === late ? `In advance or at the last minute: ${eur(early)}` : `This time the last minute was cheaper: ${eur(late)} instead of ${eur(early)}`;
      return `<h2>${title}</h2>
        <p class="rv-lead">What did the producers pay on average for one missing brick?${x.missed ? ` ${many(x.missed, 'brick was', 'bricks were')} not repaired before the gate closed, and cost €200${GL.each(x.missed)}: that is in this average.` : ''}${both && early >= late ? ` Waiting in Level ${GL.levelNo('balance')} was a gamble, and this time it went well. With too few helpers a brick costs up to €200.` : ''}</p>${bars(list, Math.max(...list.map((l) => l[1])))}
        <div class="rv-tiles">${tile(many(x.deals, 'deal'), x.price === null ? 'on the board.' : `between players on the board, for ${eur(x.price)} on average.`)}${tile(`${x.booked} bought`, `by the Guardian for safety, and ${many(x.broken, 'brick')} broke down.${x.needed ? ` ${many(x.needed, 'brick')} had to come at the last minute, for €200${GL.each(x.needed)}.` : ''}`, x.needed ? 'is-bad' : 'is-good')}</div>`;
    }
    return `<h2>${x.trips ? `The cable switched off ${times(x.trips)}` : 'The cable held, three times'}</h2>
      <table class="rv-table"><thead><tr><th>Round</th><th>Too much</th><th>Pairs bought</th><th>Result</th><th>Cost</th><th>Per person</th></tr></thead><tbody>${x.rounds.map((r, i) => `<tr><th>${SLOT_ICON[r.slot]} Round ${i + 1}</th><td>${r.actual}${r.actual > r.need ? ' (one more than forecast)' : ''}</td><td>${r.bought}</td><td>${r.trip ? '<b class="is-bad">switched off</b>' : r.spare ? `${r.spare} to spare` : 'exactly enough'}</td><td>${eur(r.cost)}</td><td>${eur(r.fee)}</td></tr>`).join('')}</tbody></table>
      <div class="rv-tiles">${tile(eur(x.cost), 'for help, because one cable is too thin.')}${tile(eur(x.fee), 'is what every one of you paid for that, with the grid fee.', 'is-bad')}${x.pair === null ? '' : tile(eur(x.pair), `for an average pair of two players. The factory asks ${eur(x.contract)}.`)}</div>`;
  }

  // ───────────── what did the secret cards pay? ─────────────
  /** { list: [{ id, n, avg }], verdict } or null. avg = euros from the card alone, on average per player. */
  function paid(pub) {
    const s = pub.cards && pub.cards.stats;
    if (!s) return null;
    const list = Object.entries(s.by).map(([id, x]) => ({ id, n: x.n, avg: x.avg }));
    const at = (id) => list.find((x) => x.id === id);
    const [fair, dirty] = [at('fair'), at('dirty')];
    const best = list.filter((x) => x.n).sort((a, b) => b.avg - a.avg)[0];
    const parts = [];
    if (!s.tricks && !dirty.n) parts.push('Nobody cheated.');
    else if (fair.n && dirty.n) parts.push(dirty.avg > fair.avg ? `This time cheating paid: ${eur(dirty.avg - fair.avg)} more than playing fair. The others paid for it.` : `This time cheating did not pay: ${dirty.avg === fair.avg ? 'just as much as' : `${eur(fair.avg - dirty.avg)} less than`} playing fair.`);
    if (s.honest) parts.push(`The tricks cost every honest player <b>${eur(s.honest)}</b>${s.collapses ? `: the lights went out ${times(s.collapses)}` : ''}.`);
    if (dirty.n) parts.push(s.caught ? `${many(s.caught, 'cheat was', 'cheats were')} caught.` : 'Nobody was caught.');
    parts.push('<small>These are the homes and the producers, without the Guardians.</small>');
    return { list, best: best && best.id, verdict: parts.join(' ') };
  }
  function paidHtml(pub, cls = '') {
    const p = paid(pub);
    if (!p) return '';
    return `<section class="rv-paid ${cls}" aria-label="What did the secret cards pay?"><div>${p.list.map((x) => `<p class="${x.id === p.best ? 'is-best' : ''}${x.n ? '' : ' is-none'}"><i aria-hidden="true">${GL.CARDS[x.id].icon}</i><span><b>${GL.CARDS[x.id].name}</b><small>${x.n ? many(x.n, 'player') : 'nobody'}</small></span><strong>${x.n ? (x.avg ? GL.signed(x.avg) : '€0') : ''}</strong></p>`).join('')}</div><p class="rv-verdict">${p.verdict}</p></section>`;
  }

  // ───────────── the pages ─────────────
  const PAGES = ['Your numbers', 'In real life', 'The game behind it', 'Cheating in real life'];
  const V = { page: null, who: null, key: '' }; // which page is open, and whose list; both start closed in every level

  // What the game master says and asks next to every page.
  const TALK = {
    say: ['These are the numbers of your own class.', 'What you just played really exists. Only the names are different.', 'Behind this level there is a small game that scientists have studied. And one about the secret cards.', 'Dirty tricks also really exist. Somebody tried this one.'],
    tip: ['Turn the pages with the big button, or with the arrow keys.', 'Read the left side aloud. On the right the class can find its own role.', 'Read the text aloud, or let a student do it.', 'Read the newspaper aloud, or let a student do it. After this page the next level starts.'],
    ask: {
      market: ['The town used just as much power as before. So why was it cheaper?', 'Who has a contract at home with another price for every hour? Would you want one?', 'When did you change your plan because of what the others did?', 'Would €150,000 stop a big power company? What would?'],
      balance: ['In which part of the day was help most expensive? What happened there?', 'Your supplier has promised how much power you use today. What if everybody comes home an hour earlier?', 'Own gas, or waiting: what did you choose, and what did you expect from the others?', 'The company had to pay three times what it earned. Is that enough?'],
      trade: ['Which bricks did you repair in time, and which ones not? What was the difference in euros?', 'Why does the owner of a wind farm still trade, one hour before the wind blows?', 'Who can tell us about one deal? Why were both of you happy with it?', 'They sold power that they did not have. Who got the problem?'],
      cable: ['Was a spare pair worth its money?', 'Who knows a school, a house or a company that has to wait for a power connection?', 'How did you choose your price? And what did you do in the next round?', 'Which rule would make this trick useless?'],
    },
  };
  /** The card of the game master for the page that is open, or null. */
  const script = (pub) => (V.page === null || V.key !== keyOf(pub) ? null : { title: PAGES[V.page], say: [TALK.say[V.page]], ask: TALK.ask[pub.level][V.page], tip: V.page === 3 && !pub.todo ? TALK.tip[3].replace('the next level starts', 'comes the podium') : TALK.tip[V.page] });
  const keyOf = (pub) => `${pub.level}:${pub.phaseStarted}`;
  /** The big button: the next page. Returns false on the last page: then the game goes on. */
  function next() {
    if (V.page === PAGES.length - 1) return false;
    if (V.page === null) GL.sfx.play('whoosh');
    V.page = V.page === null ? 0 : V.page + 1;
    V.who = null;
    return true;
  }

  function realPage(pub) {
    const r = REAL[pub.level];
    return `<div class="rv-real"><section><h2>${r.name}</h2><p class="rv-lead">${r.sub}</p>${r.text.map((t) => `<p>${t}</p>`).join('')}<p class="rv-diff"><b>Different from the game:</b> ${r.diff}</p></section>
      <ul class="rv-who">${r.who.map(([icon, name, text]) => `<li><i aria-hidden="true">${icon}</i><p><b>${name}</b><span>${text}</span></p></li>`).join('')}</ul></div>${P.when(pub.level, 'is-row')}`;
  }
  function theoryPage(pub) {
    const t = THEORY[pub.level];
    const chicken = pub.level === 'balance' ? `<table class="rv-table rv-chicken"><thead><tr><th>Bricks are missing</th><th>Most others start their own gas</th><th>Most others wait too</th></tr></thead><tbody><tr><th>You start your own gas</th><td>€90 per brick</td><td><b>€90</b> per brick</td></tr><tr><th>You wait for help</th><td><b>€60</b> per brick</td><td><b class="is-bad">€120 to €200</b> per brick</td></tr></tbody></table>` : '';
    return `<div class="rv-two"><section><h2>${t.name}</h2>${t.text.map((x) => `<p>${x}</p>`).join('')}${chicken}</section>
      ${pub.cards ? `<section class="is-cards"><h2>${t.cheat[0]}</h2><p>${t.cheat[1]}</p>${paidHtml(pub)}</section>` : ''}</div>`;
  }
  function casePage(pub) {
    const c = CASES[pub.level];
    const trick = GL.TRICKS[pub.level];
    const tricks = [...new Set([trick.HOUSEHOLD, trick.PRODUCER])].map((x) => `<span>${x.icon} <b>${x.name}</b>: ${x.text}</span>`).join('');
    return `<div class="rv-news"><article><header>The Grid Times</header><h2>${c.head}</h2><p>${c.text}</p><small>Source: ${c.source}</small></article>
      <aside><p class="rv-tricks"><b>In the game:</b>${tricks}</p><p><b>${c.ask[0]}</b> ${c.ask[1]}</p>${c.also ? `<p>${c.also[0]} ${c.also[1]} <small>Source: ${c.also[2]}</small></p>` : ''}</aside></div>`;
  }

  function curtain(pub) {
    const pages = [numbersPage, realPage, theoryPage, casePage];
    const last = pages.length - 1;
    return `<div class="rv-stage is-open" data-key="rv-open-${V.key}"><div class="rv-page gl-panel parch">
        <nav class="rv-tabs" aria-label="Pages">${PAGES.map((name, i) => `<button type="button" data-act="reveal:go" data-i="${i}" class="${i === V.page ? 'is-on' : ''}"${i === V.page ? ' aria-current="page"' : ''}><i>${i + 1}</i>${name}</button>`).join('')}</nav>
        <div class="rv-body" data-key="rv-page-${V.page}">${pages[V.page](pub)}</div>
        <footer><button type="button" class="btn hb-btn" data-act="reveal:go" data-step="-1">${V.page ? '◀ Back' : '◀ Results'}</button>
          ${V.page === last ? '<button type="button" class="btn hb-btn" data-act="reveal:go" data-i="-1">Back to the results</button>' : ''}</footer></div>
      <i class="rv-curtain is-l" aria-hidden="true"></i><i class="rv-curtain is-r" aria-hidden="true"></i></div>`;
  }

  // ───────────── the results: every player can be opened, so the class can see what others did ─────────────
  const stars = (n) => `<span class="rv-stars" role="img" aria-label="${many(n, 'star')}">${[0, 1, 2].map((i) => `<i class="${i < n ? 'is-on' : ''}">★</i>`).join('')}</span>`;

  function person(pub) {
    const r = pub.results[V.who];
    if (!r) return '';
    const row = (x) => `<li><i aria-hidden="true">${x.icon}</i><span><b>${esc(x.text)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ''}</span>${x.eur !== undefined ? `<strong class="${x.eur > 0 ? 'is-good' : x.eur < 0 ? 'is-bad' : ''}">${x.eur ? GL.signed(x.eur) : '€0'}</strong>` : x.value ? `<strong class="${x.tone ? `is-${x.tone}` : ''}">${esc(x.value)}</strong>` : ''}</li>`;
    return `<div class="gl-modal rv-ov" role="dialog" aria-modal="true" aria-label="${esc(r.name)}" data-act="reveal:who" data-id=""><section class="rv-person gl-panel parch" data-act="reveal:stay">
      <header>${meeple(r.role, 'l')}<div><h2>${esc(r.name)}</h2><p>${esc(r.headline)}</p></div>${stars(r.stars)}<b>${r.points} points</b></header>
      <ul>${r.rows.map(row).join('')}</ul><p class="rv-diff">${esc(r.how)}.</p><button type="button" class="btn hb-btn" data-act="reveal:who" data-id="">Close</button></section></div>`;
  }

  function results(pub) {
    const key = keyOf(pub);
    if (V.key !== key) Object.assign(V, { key, page: null, who: null });
    if (V.page !== null) return curtain(pub);
    const all = Object.entries(pub.results).map(([id, r]) => ({ id, ...r })).sort((a, b) => b.points - a.points || b.net - a.net);
    const wide = (role) => Math.min(3, Math.ceil(all.filter((r) => r.role === role).length / 9)); // nine names fit under each other
    const dense = ROLES.reduce((n, role) => n + Math.max(1, wide(role)), 0) > 4; // a very large class: no stars, or there is no room for the names
    const col = (role) => {
      const l = all.filter((r) => r.role === role);
      return `<section class="rv-col gl-panel parch${wide(role) > 1 ? ' is-long' : ''}" style="--rc:${ROLE[role].color};--cols:${wide(role)}"><h3><i aria-hidden="true">${ROLE[role].icon}</i> ${ROLE[role].name}</h3>${l[0] ? `<small>${esc(GL.LEVELS[pub.level][role].points)}</small>` : ''}
        <ol>${l.map((r) => `<li data-key="rs-${esc(r.id)}"><button type="button" data-act="reveal:who" data-id="${esc(r.id)}" class="${r.human ? '' : 'is-robot'}">${meeple(r.role, 's')}<b>${esc(r.name)}</b>${stars(r.stars)}<span>${esc(r.score)}</span><strong>${r.points}</strong></button></li>`).join('')}</ol></section>`;
    };
    return `<div class="rv-stage" data-key="rv-list-${V.key}">
      <header class="rv-head"><div><h1>${esc(pub.levelName)}</h1><p>Level ${GL.levelNo(pub.level)} is over. 1 point = ${eur(GL.MONEY.perPoint)}. Click on a name to see what somebody did.</p></div></header>
      <div class="rv-cols${dense ? ' is-dense' : ''}" style="--rv-cols:${ROLES.map((role) => `minmax(0, ${[1, 1, 1.75, 2.4][wide(role)]}fr)`).join(' ')}">${ROLES.map(col).join('')}</div>
      ${paidHtml(pub, 'is-strip')}${person(pub)}</div>`;
  }

  GL.host.stages.RESULTS = results;
  GL.host.reveal = { PAGES, REAL, THEORY, CASES, TALK, numbers, paid, script, next, state: V };
  Object.assign(GL.host.actions, {
    'reveal:go': { click: (d) => {
      if (V.page === null) GL.sfx.play('whoosh');
      const to = d.step ? V.page + Number(d.step) : Number(d.i);
      V.page = to < 0 ? null : to;
    } },
    'reveal:next': { click: () => void next() },
    'reveal:who': { click: (d) => void (V.who = d.id || null) },
    'reveal:stay': { click: () => false },
  });
  // with the arrow keys or a presenter the host can turn the pages, like slides
  document.addEventListener('keydown', (e) => {
    const pub = GL.hostState && GL.hostState.pub;
    if (!pub || pub.phase !== 'RESULTS' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (e.key === 'Escape' && V.who) V.who = null;
    else if (step > 0) next();
    else if (step && V.page !== null) V.page = V.page ? V.page - 1 : null;
    else return;
    GL.hostApp.render();
  });
})();
