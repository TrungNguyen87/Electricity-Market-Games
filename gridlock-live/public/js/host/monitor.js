// What the game master wants to know at this moment: who is still busy, how is it going, what does the class see, and whom can I ask something? Pure functions of
// `pub` (= game.publicView) and `me` (= game.deskView: only the screen of the game master gets that). Used by js/control.js; the sums and the sentences that
// explain a price also by the big screen (js/host/board.js and levels.js).
//
//   GL.host.monitor(pub, me) -> { title, count: { n, of, text } or null, busy: [names], idle: [names], facts: [{ icon, text, tone }] }     text is html
//                               idle = who of the busy ones has not touched the phone in this step, when they are only a few: maybe they are lost
//   GL.host.wall(pub)        -> html: what the big screen shows and the card of the game master talks about. So nobody has to turn around to read it
//   GL.host.ask(pub, me)     -> [{ id, name, role, text }]      a few people with something to tell. Never robots, and never who plays dirty
//   GL.host.look(pub, me)    -> [{ id, name, role, text, own, ready }]     what is in the envelopes, for one look: the best numbers first
//   GL.host.minutesLeft(pub) -> about how long this game still takes
//   GL.host.townBill(day, homes, fee), GL.host.dayBills(pub), GL.host.dayMoney(pub)     The Sunny Bargain in euros
//   GL.host.cover(market, part), GL.host.why(pub), GL.host.maker(day, price)            where a price comes from, in one sentence
(function () {
  const GL = window.GL;
  const P = GL.parts;
  const { esc, eur, names, SLOTS } = GL;
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
  const S4 = [0, 1, 2, 3];
  const EVENINGS = ['Monday', 'Tuesday', 'Wednesday'];
  const by = (l, value) => l.slice().sort((a, b) => value(b) - value(a));

  // ───────────── The Sunny Bargain in euros ─────────────
  /** What the whole town pays, compared with the old evening habit. */
  function townBill({ demand, price, flag, habit }, n, fee) {
    const bill = sum(demand.map((d, s) => d * price[s])) + (flag === null || flag === undefined ? 0 : fee * demand[flag]);
    return { now: Math.round(bill / n), old: habit.bill, saved: Math.round((1 - bill / (habit.bill * n)) * 100) };
  }
  /**
   * The bill of every day so far, for the bars: { title, old, saved, bars: [{ now, label, plan }] }. On day 2 the homes with a HEMS and the homes that
   * planned by hand stand apart, next to what yesterday's plan would have cost in the weather of today (sun, wind, and gas for the rest). All of
   * that is the same day, so these numbers can be compared.
   */
  function dayBills(pub) {
    const n = pub.hems.total;
    const count = (x) => (pub.hems.total > x.n ? ` (${many(x.n, 'home')})` : '');
    return pub.days.slice(0, pub.dayNo + 1).map((d, i) => {
      const { hems, hand, stacks } = d;
      const again = Math.round(sum(d.before.map((x, s) => x * (x <= stacks[s].solar.off ? 0 : x <= stacks[s].solar.off + stacks[s].wind.off ? GL.COST.wind : GL.COST.gas))) / n);
      const t = townBill(d, n, pub.fee);
      const now = !i ? [{ now: t.now, label: 'planned by hand' }] : [hems.n && { now: hems.bill, label: `with HEMS${count(hems)}` }, hand.n && { now: hand.bill, label: `planned by hand${count(hand)}` }].filter(Boolean);
      return { ...t, title: `Day ${i + 1} ${d.weather.icon}`, again, bars: [...(i ? [{ now: again, label: 'with yesterday’s plan', plan: true }] : []), ...now], mixed: now.length > 1 };
    });
  }
  /** Every home and every producer with the money of today: `eur`. */
  function dayMoney(pub) {
    const { price } = pub.market;
    const { wind, gas } = { wind: GL.COST.wind, gas: 70 }; // the fuel of own gas costs less than the gas price of the market
    return {
      hh: pub.plans.hh.map((h) => ({ ...h, role: 'HOUSEHOLD', eur: -(sum(h.grid.map((x, s) => x * price[s])) + (pub.flag === null ? 0 : pub.fee * h.grid[pub.flag])) })),
      prod: pub.plans.prod.map((p) => ({ ...p, role: 'PRODUCER', eur: sum(S4.map((s) => (p.acc.solar[s] + p.acc.wind[s] + p.acc.gas[s]) * price[s] - p.acc.wind[s] * wind - p.acc.gas[s] * gas - (p.gas[s] - p.acc.gas[s]) * 20)) })),
    };
  }

  // ───────────── where does a price come from? ─────────────
  /** What stands under a bucket of The Sunny Bargain: how many cheap places are left, or what is missing. The phones use the same words. */
  function cover({ demand, stacks, gasNeed, final }, s) {
    const st = stacks[s];
    const room = st.solar.off + st.wind.off - demand[s];
    if (!final && room >= 0) return room ? { text: `${room} cheap left`, cls: 'is-ok' } : { text: `full: next €${GL.COST.gas}`, cls: 'is-full' };
    if (final && st.import) return { text: `🚢 ${st.import} from abroad`, cls: 'is-bad' };
    const short = st.import || gasNeed[s];
    return short ? { text: `⚠ ${short} missing`, cls: 'is-warn' } : { text: '✔ covered', cls: 'is-ok' };
  }
  /** The Sunny Bargain: one sentence that explains the most expensive part of the day, or else the cheapest one. */
  function why(pub) {
    const { demand, price, stacks, final } = pub.market;
    const { wind, gas } = GL.COST;
    const homes = (n) => many(n, 'home');
    const at = (st, d) => (d <= st.solar.off ? 0 : d <= st.solar.off + st.wind.off ? wind : d <= st.solar.off + st.wind.off + st.gas.off ? gas : GL.COST.import); // the price when the town would use `d` bricks
    const plans = (pub.plans && pub.plans.hh) || [];
    const cars = S4.map((s) => sum(plans.map((h) => h.sched.ev.filter((x) => x === s).length)));
    const carHomes = S4.map((s) => plans.filter((h) => h.sched.ev.includes(s)).length);
    const wash = S4.map((s) => plans.filter((h) => h.sched.laundry === s).length);
    const top = price.indexOf(Math.max(...price));
    if (price[top] >= gas) {
      const below = (d) => at(stacks[top], d) < price[top];
      const few = stacks[top].import;
      const what = few ? `because the producers ${final ? 'offered' : 'offer'} ${P.bricks(few)} of gas too few`
        : cars[top] && below(demand[top] - cars[top]) ? `because ${homes(carHomes[top])} charge${carHomes[top] === 1 ? 's' : ''} the car there`
        : wash[top] && below(demand[top] - wash[top]) ? `because ${homes(wash[top])} run${wash[top] === 1 ? 's' : ''} the washing machine there`
        : 'because sun and wind are not enough there';
      return `The ${SLOTS[top]} ${final ? 'cost' : 'is heading for'} €${price[top]}, ${what}.`;
    }
    const low = price.indexOf(Math.min(...price));
    return `Sun and wind are enough for the whole day. In the ${SLOTS[low]} power ${final ? 'was' : 'is'} ${price[low] ? `only €${price[low]}` : 'free'}.`;
  }
  /** The Blind Auction: who made the one price for everybody? The first home that is too late, or the last seller who is in. */
  function maker(d, price) {
    const late = d.lists.bids.find((b) => !b.in);
    if (late && late.price === price) return `${esc(late.name)} wrote ${eur(price)} and is just out: that makes the price.`;
    const last = d.lists.asks.filter((s) => s.in).pop();
    return last.what === 'gas' ? `${esc(last.name)} sold the last brick and asked ${eur(price)}: that makes the price.` : `The last brick ${last.what === 'wind' ? 'was wind' : `came from ${esc(last.name)}`}, for ${eur(price)}: that makes the price.`;
  }

  // ───────────── how is it going? ─────────────
  const fact = (icon, text, tone = '') => ({ icon, text, tone });
  const nameOf = (pub, id) => (pub.actors.find((a) => a.id === id) || {}).name || '';

  const NOW = {
    LOBBY(pub) {
      const seats = Object.values(pub.seats);
      const robots = sum(seats.map((x) => x.robots));
      return { title: 'People come in', count: { n: pub.players.length, text: pub.players.length === 1 ? 'player is in' : 'players are in' },
        facts: [fact('🪑', `${Object.entries(pub.seats).map(([role, x]) => `${x.people} ${GL.ROLE[role].icon}`).join(' · ')}${robots ? `, and ${many(robots, 'robot')}` : ''}`), fact('🕐', `About <b>${GL.minutes(pub.levels, pub.settings.pace)} minutes</b> for ${many(pub.levels.length, 'level')}`)] };
    },
    BRIEF(pub) {
      return { title: 'Everybody reads the card', facts: [] };
    },
    PLAN(pub) {
      const m = pub.market;
      const people = pub.players.filter((p) => !p.pending && p.role !== 'GUARDIAN');
      const top = m.demand.indexOf(Math.max(...m.demand));
      const short = sum(m.gasNeed);
      return { title: `Day ${pub.dayNo + 1} of 2: everybody plans`, count: { n: people.filter((p) => p.locked).length, of: people.length, text: 'are ready' },
        facts: [fact('📈', `Busiest: <b>${SLOTS[top]}</b>, €${m.price[top]} per brick`), fact('🚩', pub.flag === null ? 'No flag of the Guardian yet' : `The flag is on the <b>${SLOTS[pub.flag]}</b>`),
          ...(short ? [fact('🔥', `<b>${P.bricks(short)} of gas</b> still missing`, 'bad')] : []), ...(pub.hems.allowed ? [fact('🤖', `<b>${pub.hems.on} of ${pub.hems.total}</b> homes let the HEMS plan`)] : [])] };
    },
    CLEARING(pub) {
      const d = pub.days[pub.dayNo];
      const t = townBill(d, pub.hems.total, pub.fee);
      const top = d.price.indexOf(Math.max(...d.price));
      return { title: `The bill of day ${pub.dayNo + 1}`, facts: [fact('🏠', `An average home pays <b>€${t.now}</b>. With the old evening habit: €${t.old}`, t.saved > 0 ? 'good' : 'bad'), fact('📈', `Most expensive: <b>${SLOTS[top]}</b>, €${d.price[top]}`)] };
    },
    BID(pub) {
      const d = pub.day;
      const r = d.rounds[d.round];
      if (d.stage === 'write') return { title: `${EVENINGS[d.round]}: everybody writes`, count: { n: d.ready.length, of: d.people, text: 'envelopes are closed' }, facts: [] };
      const full = d.cables.filter((c) => c.over);
      const facts = [fact('⚡', `<b>${P.bricks(r.deals)}</b> sold. ${r.dinners} of ${d.homes} homes have dinner`), !r.deals ? fact('💶', 'Nothing was sold') : d.round ? fact('💶', `<b>€${r.price}</b> for everybody`) : fact('💶', `${r.low === r.high ? `<b>€${r.low}</b> for every brick` : `From <b>€${r.low}</b> to <b>€${r.high}</b>`}. ${eur(r.gap)} for the trader`),
        ...(full.length ? [fact('🔌', `The cable to ${esc(names(full.map((c) => c.to)))} is too full. That costs ${eur(r.over * d.eur.tooMany)}`, 'bad')] : [])];
      if (d.stage === 'wind') facts.unshift(fact('💨', r.wind ? `The wind brings <b>${P.bricks(r.wind)}</b> to every wind park` : '<b>No wind.</b> Who sold wind has to buy it'));
      return { title: d.stage === 'wind' ? 'The wind of tonight' : 'The envelopes are open', facts };
    },
    LIVE(pub) {
      const d = pub.day;
      const slot = SLOTS[d.slot];
      const left = d.dir < 0 ? fact('🚨', `Emergency power left: <b>${d.emergencyLeft} of ${d.emergencyMax}</b>`, d.emergencyLeft ? '' : 'bad') : fact('✂️', `What nobody takes is switched off by force, for €${d.emergencyPrice}`);
      if (!d.dir) return { title: `${slot}: in balance`, facts: [fact('✅', 'Nobody has to do anything')] };
      const what = `<b>${P.bricks(d.need)}</b> ${d.dir < 0 ? 'missing' : 'too many'}`;
      if (d.stage === 'own') return { title: `${slot}: repair or wait?`, count: { n: d.producers.filter((p) => p.chosen).length, of: d.producers.length, text: 'producers have chosen' }, facts: [fact('⚖️', what), left, ...(d.bets === null ? [] : [fact('🎯', many(d.bets, 'bet'))])] };
      if (d.stage === 'help') return { title: `${slot}: help wanted`, count: { n: d.helps.length, of: d.left, text: 'bricks came from homes' },
        facts: [fact('💶', `The price is <b>€${d.price}</b>${d.atLimit ? ', and that is the highest' : `. <b>${esc(d.duty.name)}</b> moves it`}`, d.atLimit ? 'warn' : ''), ...(d.gap > d.emergencyLeft && d.dir < 0 ? [fact('🌑', 'Stop now, and the lights go out', 'bad')] : []), left] };
      const b = d.bill;
      return { title: `${slot}: the bill`, facts: [b.dark ? fact('🌑', `Lights out: ${P.bricks(b.dark)} missing`, 'bad') : fact('✅', 'The problem is solved', 'good'), b.left ? fact('💶', `Repaired by yourself: €${d.unit}. Waited: <b>€${b.pay}</b> per brick`) : fact('💶', `The producers did it all. No home had to help, so the lowest help price counts: <b>€${b.pay}</b> per brick`), left] };
    },
    TRADE(pub) {
      const d = pub.day;
      const s = Math.min(3, d.open);
      const short = by(d.producers.filter((p) => p.pos[s] < 0), (p) => -p.pos[s]);
      return { title: `The gate of the ${SLOTS[s]} closes next`, count: { n: d.active, of: d.people, text: 'joined in' },
        facts: [short.length ? fact('🧱', `Still missing in the ${SLOTS[s]}: ${short.slice(0, 4).map((p) => `<b>${esc(p.name)}</b> ${-p.pos[s]}`).join(', ')}${short.length > 4 ? `, and ${short.length - 4} more` : ''}`, 'warn') : fact('✅', `Nothing is missing in the ${SLOTS[s]}`, 'good'),
          fact('🤝', d.traded.n ? `<b>${many(d.traded.n, 'deal')}</b> between players, for €${d.traded.price} on average` : 'No deals between players yet'), ...(d.gasShut ? [fact('🔥', 'Too late for own gas')] : [])] };
    },
    RACE(pub, me) {
      const d = pub.day;
      const rush = d.call.kind === 'rush';
      const r = d.result;
      const stock = me.stock || [];
      const out = stock.filter((x) => (rush ? !x.n : x.n >= d.max)).map((x) => esc(nameOf(pub, x.id)));
      const heat = r && r.dark ? fact('🌡️', 'The cable got too hot, and switched itself off') // after that it is cold again, but the class still sees the red bar
        : fact('🌡️', `The cable is at <b>${d.heat} of ${d.limit}</b>${d.heat >= d.limit ? '. One brick too few, and the lights go out' : ''}`, d.heat >= d.limit ? 'bad' : d.heat ? 'warn' : '');
      const bricks = fact('🔋', `<b>${P.bricks(d.town)}</b> left in all batteries. ${out.length ? `${rush ? 'Empty' : 'Full'}: ${names(out.length > 5 ? [...out.slice(0, 5), `${out.length - 5} more`] : out)}` : rush ? 'Nobody is empty' : 'Nobody is full'}`);
      const title = `${SLOTS[d.slot]}: ${GL.TROUBLE[d.call.kind].name}`;
      if (d.stage === 'forecast') return { title, count: { n: d.places, text: `${d.places === 1 ? 'place' : 'places'}, chosen by ${esc(d.duty.name)}` }, facts: [fact('🔮', `Needed: <b>${d.forecast.lo === d.forecast.hi ? d.forecast.lo : `${d.forecast.lo} to ${d.forecast.hi}`}</b> bricks`), bricks, heat] };
      if (d.stage === 'race') return { title, count: { n: d.taken.length, of: d.places, text: 'places are taken' }, facts: [fact('💶', `The price is <b>${P.priceText(d.prices[d.step])}</b>. ${d.risk[d.step] >= 1 ? 'This is the last price' : d.risk[d.step] ? `Chance that the peak comes before the next price: ${Math.round(d.risk[d.step] * 100)}%` : 'The next price will certainly come, if there are still places'}`), bricks, heat] };
      return { title: `${SLOTS[d.slot]}: the result`, facts: [r.dark ? fact('🌑', `Lights out: ${P.bricks(r.missing)} missing`, 'bad') : r.missing ? fact('⚠️', `<b>${P.bricks(r.missing)} missing</b> of ${r.need}`, 'warn') : fact('✅', `${r.need} needed, ${r.got} came`, 'good'), ...(r.lots ? [fact('🎲', `${P.lots(r.lots)}: the dice decided`)] : []), bricks, heat] };
    },
    HUNT(pub) {
      const h = pub.cards.hunt;
      if (h.stage === 'verdict') {
        const caught = h.picks.filter((p) => p.caught);
        return { title: 'The verdict', facts: [caught.length ? fact('⚖️', `Caught: <b>${esc(names(caught.map((p) => p.name)))}</b>`, 'good') : fact('⚖️', 'Nobody was caught')] };
      }
      return { title: 'The hunt', count: { n: h.pointed, of: h.people, text: 'point at somebody' }, facts: [fact('🔎', h.left ? `The Guardians can inspect <b>${many(h.left, 'more player')}</b>` : 'The Guardians have no inspections left'), fact('👉', `${h.fingers} fingers at one player: the class inspects too`)] };
    },
    RESULTS(pub) {
      const { PAGES } = GL.host.reveal;
      return { title: pub.page === null ? 'The results of this level' : `Page ${pub.page + 1} of ${PAGES.length}: ${PAGES[pub.page]}`, facts: [] };
    },
    FINAL: () => ({ title: 'The podium', facts: [] }),
  };

  /** Problems that have nothing to do with the step: they come first. */
  function alarms(pub, me) {
    const away = pub.phase === 'FINAL' ? [] : pub.players.filter((p) => !p.connected).map((p) => esc(p.name)); // after the podium everybody may go
    const last = pub.cards && GL.cardRounds(pub).pop();
    const over = last && last.dark === 'tricks';
    const choosing = pub.phase === 'PLAN' || pub.phase === 'TRADE' || ['write', 'own', 'help', 'forecast', 'race'].includes(pub.day && pub.day.stage);
    return [
      ...(me.screens === 0 ? [fact('🖥️', '<b>The big screen is not connected.</b> Is that computer asleep?', 'bad')] : []),
      // one phone without a line is a phone. All of them is the Wi-Fi: the game waits for them (engine.js, whoIsThere), but the clock does not
      ...(pub.moved && pub.phase !== 'FINAL' ? [fact('📱', `<b>The phones have a new address.</b> Everybody scans the QR code on the big screen, and types <b>the same name</b>: then they have their own seat again.${pub.paused ? ' The game waits: press <b>Go on</b> when they are back' : ''}`, 'bad')] : []),
      ...(!pub.moved && away.length > 1 && away.length === pub.players.length ? [fact('📶', `<b>Not one phone has a connection.</b> Look at the Wi-Fi.${pub.deadline && !pub.paused ? ' The clock goes on, so press <b>Pause</b>' : ''}`, 'bad')]
        : away.length ? [fact('📵', `No connection: <b>${names(away.length > 6 ? [...away.slice(0, 6), `${away.length - 6} more`] : away)}</b>`, 'warn')] : []),
      ...(over && choosing && GL.afterDark(pub, last) ? [fact('🃏', 'Too many tricks: <b>no more cards</b> in this level')] : []),
      ...(last && last.count && choosing && !over ? [last.count >= pub.cards.limit ? fact('😈', `<b>${many(last.count, 'dirty trick')}</b> in the last round. One more, and the lights go out`, 'warn') : fact('😈', `${many(last.count, 'dirty trick')} in the last round. The grid can take ${pub.cards.limit}`)] : []),
    ];
  }

  function monitor(pub, me) {
    const x = NOW[pub.phase](pub, me);
    const cards = pub.cards;
    // while everybody chooses a secret card, that is what we wait for. In a round it is only a number next to it
    if (cards && cards.open && !x.count) x.count = { n: cards.chosen, of: cards.people, text: 'chose a secret card' };
    else if (cards && cards.open && cards.chosen < cards.people) x.facts.push(fact('🃏', `<b>${cards.chosen} of ${cards.people}</b> chose a secret card`));
    const idle = me.idle || [];
    const here = pub.players.filter((p) => p.connected && !p.pending).length;
    // at the start of a step nobody has touched anything yet. Later on, the few who still did not are the ones to walk to
    return { title: x.title, count: x.count || null, busy: (me.busy || []).map((id) => nameOf(pub, id)), idle: idle.length <= here / 3 ? idle.map((id) => nameOf(pub, id)) : [], facts: [...alarms(pub, me), ...x.facts] };
  }

  // ───────────── what does the class see? ─────────────
  const li = (icon, text) => `<li><i aria-hidden="true">${icon}</i><span>${text}</span></li>`;
  const prices = ({ market: m, flag, fee }) => `<ul class="ct-prices">${S4.map((s) => {
    const c = cover(m, s);
    return `<li class="${c.cls}"><small>${SLOTS[s]}</small><b>€${m.price[s]}${flag === s ? ` <em>+€${fee} 🚩</em>` : ''}</b><span>${c.text}</span></li>`;
  }).join('')}</ul>`;
  const either = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : l[0] || '');
  const news = (pub, n = 4) => pub.ticker.filter((t) => t.kind !== 'tip').slice(0, n).map((t) => li(esc(t.icon), `<b>${esc(t.actor)}</b> ${esc(t.text)}`));
  const clue = (t) => li('👀', `${esc(t.name)}, at least one of: <b>${esc(either(t.names))}</b>`);
  /** Too many tricks in the last round, and the tip about it. The hunt has a list with all of them. */
  function lastTip({ phase, cards }) {
    if (!cards || !cards.rounds.length || phase === 'HUNT' || phase === 'RESULTS') return [];
    const { round, dark, count } = cards.rounds[cards.rounds.length - 1];
    return [...(dark === 'tricks' ? [li('🌑', `<b>Lights out!</b> ${many(count, 'dirty trick')}, the grid can take ${cards.limit}`)] : []), ...cards.tips.filter((t) => t.round === round).map(clue)];
  }
  /** What the card of the game master talks about: [html, lines]. */
  const WALL = {
    BRIEF: (pub) => ['', GL.before(pub) ? [li('↩️', `<b>Before this:</b> ${esc(GL.before(pub))}`)] : []],
    PLAN: (pub) => [prices(pub), [...(GL.stays(pub) ? [li('↩️', GL.stays(pub))] : []), li('💬', esc(why(pub))), ...news(pub)]],
    CLEARING: (pub) => [prices(pub), [li('💬', esc(why(pub)))]],
    BID(pub) {
      const d = pub.day;
      const r = d.rounds[d.round];
      return ['', d.stage === 'write' ? [li('🙈', 'It is dark, for everybody. The class only sees who is still writing.')] : d.round && r.deals ? [li('💬', maker(d, r.price))] : []];
    },
    LIVE(pub) {
      const d = pub.day;
      return ['', [...(d.carry && d.stage === 'own' ? [li('🔋', esc(GL.carry(d)))] : []), li('🧭', `The needle is at <b>${P.hz(d.hz)}</b>${d.gap ? `: ${P.bricks(d.gap)} too ${d.dir < 0 ? 'few' : 'many'}` : ''}`), ...news(pub)]];
    },
    TRADE(pub) {
      const d = pub.day;
      return ['', [...(d.news ? d.news.lines.slice(0, 4).map((l) => li('📰', `New forecast for the ${SLOTS[d.news.slot]}: <b>${esc(l.name)}</b> ${l.change < 0 ? `loses ${P.bricks(-l.change)}` : `gets ${P.bricks(l.change)} extra`}`)) : []),
        ...d.deals.filter((x) => x.sellerRole !== 'SHOP').slice(0, 4).map((x) => li('🤝', `<b>${esc(x.seller)}</b> sold a brick for the ${SLOTS[x.slot]} to <b>${esc(x.buyer)}</b>, for <b>€${x.price}</b>`))]];
    },
    RACE(pub) {
      const d = pub.day;
      const sky = GL.evening(d);
      return ['', [...(sky ? [li(sky.icon, `<b>${sky.title}</b> ${sky.text}`)] : []), ...news(pub, 3)]];
    },
    HUNT(pub) {
      const { tips, hunt } = pub.cards;
      return ['', [...GL.cardRounds(pub).map((r) => li('😈', `${esc(r.name)}: <b>${many(r.count, 'dirty trick')}</b>${r.dark === 'tricks' ? ', and the lights went out' : ''}`)), ...tips.map(clue),
        ...hunt.picks.map((p) => li(p.caught ? '🚨' : '🔎', `<b>${esc(p.name)}</b>: ${p.caught ? 'caught!' : 'nothing found'}`))]];
    },
    RESULTS: (pub) => [pub.page === null ? '' : GL.host.reveal.read(pub), []],
  };
  function wall(pub) {
    if (!WALL[pub.phase]) return '';
    const [html, now] = WALL[pub.phase](pub);
    const lines = [...now, ...lastTip(pub)];
    return `${html}${lines.length ? `<ul class="ct-facts">${lines.join('')}</ul>` : ''}`;
  }

  // ───────────── whom can I ask something? ─────────────
  const ASK = {
    CLEARING(pub) {
      const { hh, prod } = dayMoney(pub);
      const homes = by(hh, (h) => h.eur);
      const best = by(prod, (p) => p.eur);
      return [[homes, (h) => `paid the least today: ${eur(-h.eur)}`], [homes.slice().reverse(), (h) => `paid the most today: ${eur(-h.eur)}`], [best, (p) => `earned the most today: ${eur(p.eur)}`]];
    },
    BID(pub) {
      const d = pub.day;
      if (d.stage === 'write') return [];
      const { price, wind } = d.rounds[d.round];
      const { bids, asks } = d.lists;
      const inn = bids.filter((b) => b.in);
      const gas = asks.filter((a) => a.role === 'PRODUCER');
      const windy = d.stage === 'wind' ? by(pub.actors.filter((a) => a.role === 'PRODUCER').map((a) => ({ ...a, sold: asks.filter((x) => x.id === a.id && x.what === 'wind' && x.in).length })), (a) => a.sold) : [];
      return [
        [windy.filter((a) => a.sold > wind), (a) => `sold ${P.bricks(a.sold)} of wind, and ${wind || 'none'} came`],
        [windy.filter((a) => a.sold <= wind), (a) => `sold ${a.sold ? P.bricks(a.sold) : 'no'} ${a.sold ? 'of wind, and it came' : 'wind, and could have'}`],
        [inn, (b) => (d.round ? `wrote €${b.price}, and pays only €${price}` : `paid the most: €${b.price}`)],
        [d.round ? [] : inn.slice().reverse(), (b) => `got the same brick for €${b.price}`],
        [bids.filter((b) => !b.in), (b) => `wrote €${b.price}: just too low`],
        [gas.filter((a) => !a.in), (a) => `asked €${a.price}: just too much`],
      ];
    },
    LIVE(pub) {
      const d = pub.day;
      const b = d.stage === 'bill' && d.dir ? d.bill : null;
      if (!b) return [];
      const waited = by(b.producers.filter((p) => p.pos * b.dir > 0), (p) => p.pos * b.dir);
      return [[by(b.producers.filter((p) => p.n), (p) => p.n), (p) => `repaired ${P.bricks(p.n)} for €${d.unit}${GL.each(p.n)}`], [waited, (p) => `waited with ${P.bricks(p.pos * b.dir)}, and paid €${b.pay}${GL.each(p.pos * b.dir)}`], [b.helps.map((h) => ({ ...h, role: 'HOUSEHOLD' })), () => `helped first, and got €${b.price}`]];
    },
    TRADE(pub) {
      const { deals } = pub.day;
      const deal = (name, role, d) => ({ id: (pub.actors.find((a) => a.name === name) || {}).id, name, role, ...d, price: d.price });
      const cheap = by(deals.filter((d) => d.sellerRole), (d) => -d.price);
      return [[cheap.map((d) => deal(d.buyer, d.buyerRole, d)), (d) => `bought a brick from ${esc(d.seller)} for only €${d.price}`], [cheap.slice().reverse().map((d) => deal(d.seller, d.sellerRole, d)), (d) => `sold a brick to ${esc(d.buyer)} for €${d.price}`]];
    },
    RACE(pub, me) {
      const d = pub.day;
      if (d.stage !== 'result') return [];
      const rush = d.call.kind === 'rush';
      const won = d.taken.filter((x) => x.id);
      const lost = (me.lost || []).map((id) => ({ id, name: nameOf(pub, id) }));
      const idle = by((me.stock || []).filter((x) => (rush ? x.n : x.n < d.max) && ![...won, ...lost].some((w) => w.id === x.id)), (x) => (rush ? x.n : -x.n)).map((x) => ({ ...x, name: nameOf(pub, x.id) }));
      return [[lost, () => `also tapped at ${P.atPrice(d.result.lots.price)}, but the dice chose others. Earlier next time?`], [won, (x) => `was one of the first: ${P.priceText(x.price)}`], [won.slice(1).reverse(), (x) => `waited the longest, and was still in: ${P.priceText(x.price)}`], [idle, (x) => (rush ? `did not come, and still has ${P.bricks(x.n)}` : 'did not come, and has room for a brick')]];
    },
    HUNT(pub) {
      const h = pub.cards.hunt;
      const pointed = by(h.suspects.filter((s) => s.votes), (s) => s.votes);
      if (h.stage === 'verdict') return [[h.picks.filter((p) => !p.by && !p.caught), () => 'was innocent. How did that feel?'], [h.picks.filter((p) => p.caught), () => 'was caught. Was it worth it?']];
      return [[pointed, (s) => `${many(s.votes, 'finger')} point${s.votes === 1 ? 's' : ''} here: let this player speak`], [pointed.slice(1), (s) => `${many(s.votes, 'finger')} point${s.votes === 1 ? 's' : ''} here`]];
    },
    RESULTS(pub) {
      const all = by(Object.entries(pub.results).map(([id, r]) => ({ id, ...r })), (r) => r.points);
      return ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].map((role) => [all.filter((r) => r.role === role), (r) => `best ${GL.ROLE[role].name}: ${r.points} points`]);
    },
    FINAL(pub) {
      const all = by(pub.players.filter((p) => !p.pending), (p) => p.bank);
      const place = (p) => { const n = GL.rankOf(all, p.id); return ['won', 'second', 'third'][n - 1] || `place ${n}`; }; // two people can share a place, and the winner can have the phone off
      return [0, 1, 2].map((i) => [all.slice(i), (p) => `${place(p)}, with ${eur(p.bank)}`]);
    },
  };

  function ask(pub, me) {
    if (!ASK[pub.phase]) return [];
    const here = new Set(pub.players.filter((p) => p.connected && !p.pending).map((p) => p.id));
    const out = [];
    for (const [list, text] of ASK[pub.phase](pub, me)) {
      const x = list.find((p) => here.has(p.id) && !out.some((o) => o.id === p.id)); // everybody only once
      if (x) out.push({ id: x.id, name: x.name, role: x.role || (pub.actors.find((a) => a.id === x.id) || {}).role, text: text(x) });
    }
    return out.slice(0, 4);
  }

  // ───────────── one look into the envelopes ─────────────
  function look(pub, me) {
    const last = pub.day.round === 2; // a car and the wind are only for sale on Wednesday
    const place = (x) => (!x.env ? 1e6 : x.role === 'HOUSEHOLD' ? -x.env.price : x.role === 'PRODUCER' ? 1e3 + x.env.price : 1e4); // homes, producers, cables, and who still writes
    return (me.sealed || []).slice().sort((x, y) => place(x) - place(y)).map(({ id, name, role, own, env }) => {
      const more = !last || !env ? '' : role === 'HOUSEHOLD' ? `, car €${env.car}` : env.wind ? `, ${P.bricks(env.wind)} of wind` : ', no wind';
      const text = !env ? 'still writes' : role === 'GUARDIAN' ? P.bricks(env.room) : `€${env.price}${more}`;
      return { id, name, role, text, own: !env || role === 'GUARDIAN' ? '' : role === 'HOUSEHOLD' ? `worth €${own}` : `costs €${own}`, ready: !!env };
    });
  }

  // ───────────── how long does it still take? ─────────────
  /** The levels that still come, the rest of this one, and the podium. */
  function minutesLeft(pub) {
    const speed = 0.6 + 0.4 * pub.settings.pace;
    const next = pub.todo ? pub.levels.slice(pub.levels.indexOf(pub.todo)) : [];
    const steps = (pub.phases || []).length;
    const now = pub.level && pub.phase !== 'FINAL' && steps ? GL.LEVELS[pub.level].minutes * (1 - pub.step / steps) : 0;
    return pub.phase === 'FINAL' ? 0 : Math.max(5, 5 * Math.round((3 + (now + sum(next.map((l) => GL.LEVELS[l].minutes))) * speed) / 5));
  }

  Object.assign(GL.host, { monitor, wall, ask, look, minutesLeft, townBill, dayBills, dayMoney, cover, why, maker });
})();
