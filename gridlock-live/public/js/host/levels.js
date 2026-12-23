// The big screen for the levels after the market, for the hunt, and for what the secret cards do to the grid. Styles: css/host-levels.css (all .hl-*).
//
//   GL.host.stages.BID      the blind auction: a dark screen while everybody writes, then all envelopes open
//   GL.host.stages.LIVE     50 Hz: who repairs the missing bricks, and for what price?
//   GL.host.stages.TRADE    the trading board, one column per part of the day
//   GL.host.stages.RACE     Rush Hour: the cable to our region, the price that goes up, and who has a place
//   GL.host.stages.HUNT     who played dirty?
//   GL.host.gridStrip(pub)  "how much can the grid take?", on every screen where cards are played
//
// The stages are pure functions of pub (= game.publicView). Everybody in the room sees this screen, so it only shows what is public: never
// who has which card, and no choices that are still secret. When the lights go out, an overlay covers the projector for a few seconds.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;
  const P = GL.parts;
  const A = GL.art;
  const { bricks } = P;
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const money = (n) => (n ? GL.signed(n) : '€0');
  const tone = (n) => (n > 0 ? 't-good' : n < 0 ? 't-bad' : '');
  const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
  const tricks = (n) => many(n, 'dirty trick');
  const meeple = (role, size = 's') => A.meeple((ROLE[role] || ROLE.HOUSEHOLD).color, { size, shadow: true });
  const list = (all) => {
    const names = all.map((n) => n.replace(/ /g, '\u00a0')); // "Home 4" stays on one line
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || '';
  };
  /** The time bar of a step. The first round of a level has no clock, and every result waits for the host. */
  const barOf = (d, label) => P.bar(d.stageAt, d.stageEnd, d.stageEnd ? label : ['bill', 'open', 'wind', 'result'].includes(d.stage) ? `${label} · the host goes on` : `${label} · no clock now, but it counts`);
  /** Who is still missing comes first: that is who everybody waits for. */
  const lateFirst = (l, ready) => l.slice().sort((a, b) => ready(a) - ready(b));
  /** The first `max` items of a list, and how many more there are. */
  const cut = (items, max, html) => items.slice(0, max).map(html).join('') + (items.length > max ? `<li class="hl-more">+ ${items.length - max} more</li>` : '');

  /** Every stage: what is this, what happens now, what is new, which step, how long; then the picture, and at the bottom how the grid is doing. */
  function frame(pub, o) {
    const fresh = o.fresh ? P.fresh(pub, 'is-big') : '';
    return `<div class="hl-stage is-${o.cls}${fresh ? ' has-news' : ''}"><div class="hl-board gl-panel navy">
      <header class="hl-head"><h2><i aria-hidden="true">${o.icon}</i><span>${esc(o.title)}</span></h2>${o.steps || ''}</header>
      <p class="hl-now" aria-live="polite"><span>${o.text}</span></p>
      ${fresh}
      ${o.bar}
      <div class="hl-main">${o.main}</div>
      ${o.foot || ''}
      ${pub.phase === 'HUNT' ? '' : gridStrip(pub)}
      ${pub.paused ? '<div class="hl-paused" role="status">⏸ Game paused</div>' : ''}
    </div></div>`;
  }

  // ───────────── the grid and the secret cards ─────────────
  /** One place for every trick that the grid can take in one round, and what was played in the last round (of very many tricks only the first ones). */
  function meter(count, limit) {
    return `<span class="hl-meter${count > limit ? ' is-over' : ''}" role="img" aria-label="${tricks(count)}, the grid can take ${limit}">${Array.from({ length: Math.min(limit + 7, Math.max(count, limit)) }, (_, i) => `<i class="${i < count ? 'is-on' : ''}${i >= limit ? ' is-over' : ''}"></i>`).join('')}</span>`;
  }
  const letters = (tips) => tips.flatMap((t) => t.names).join('').length; // long names need smaller letters

  /** hold = the prices are still on their way, so do not tell yet what the cards did. */
  function gridStrip(pub, hold = false) {
    const c = pub.cards;
    if (!c || (pub.level === 'market' && pub.phase === 'PLAN' && pub.dayNo === 0)) return '';
    const last = hold ? null : GL.cardRounds(pub).pop();
    const tip = last && last === c.rounds[c.rounds.length - 1] && c.tips.find((t) => t.round === last.round); // never an old one: that is for the hunt
    const say = !last ? `The grid can take <b>${tricks(c.limit)}</b> per round. One more, and the lights go out.`
      : last.dark === 'tricks' ? `<b>Lights out!</b> ${tricks(last.count)}, the grid can take ${c.limit}.${GL.afterDark(pub, last) ? ' No more cards in this level.' : ''}`
      : `${last.dark ? `🌑 <b>${GL.DARK[last.dark].title}.</b> ` : ''}Last round: <b>${tricks(last.count)}</b>. The grid can take ${c.limit}.`;
    return `<section class="hl-grid${last && last.dark ? ' is-dark' : ''}" aria-label="Secret cards and the grid">
      ${meter(last ? last.count : 0, c.limit)}<p>${say}</p>
      ${tip ? `<p class="hl-tip${letters([tip]) > 60 ? ' is-long' : ''}"><i aria-hidden="true">👀</i> At least one of them did it: <b>${esc(list(tip.names))}</b></p>` : ''}
      ${c.open ? `<p class="hl-chosen"><i aria-hidden="true">🃏</i> <b>${c.chosen} of ${c.people}</b> chose a secret card</p>` : ''}
    </section>`;
  }

  // ───────────── The Blind Auction: a dark screen, then all envelopes at once ─────────────
  const EVENINGS = ['Monday', 'Tuesday', 'Wednesday'];
  const fact = (big, text, cls = '') => `<p class="${cls}"><b>${big}</b><span>${text}</span></p>`;
  /** The rule of this evening, in three steps. */
  const rule = (d) => [
    ['Every pair has its own price', 'The highest number of a home meets the cheapest brick, then the next two, and so on.', 'The home pays its own number. The producer gets their own number.', 'What is between the two numbers goes to the trader.'],
    ['One price for everybody', 'The bids meet in the same way. But now everybody who is in pays or gets the same price.', 'The last seller who is in makes that price, or the first home that is just out.', 'For all others: your own number only decides if you are in.'],
    ['One price, and wind that nobody knows yet', 'The price works as yesterday. Homes can buy a second brick, for the car.', 'Producers can also sell the wind of tonight: 0, 1 or 2 bricks.', `Sold, and the wind does not come? You pay <b>€${d.eur.missing}</b> per brick.`],
  ][d.round];

  function bidText(pub, d) {
    const r = d.rounds[d.round];
    if (d.stage === 'write') return `<b>This screen shows nothing now.</b> Write your number on your phone. ${d.round ? 'Nobody can see it.' : 'Nobody can see it: not your neighbour, and not this screen.'}`;
    if (d.stage === 'wind') return r.wind ? `<b>The wind brings ${bricks(r.wind)} to every wind park.</b> Who sold more than that has to buy the rest.` : '<b>No wind at all tonight.</b> Who sold wind has to buy every brick of it.';
    if (!r.deals) return '<b>Nothing was sold.</b> All producers asked more than the homes want to pay.';
    if (!d.round) return `<b>${bricks(r.deals)} sold, and every pair has its own price.</b> The yellow part is the difference: ${eur(r.gap)} for the trader.`;
    return `<b>One price for everybody: €${r.price}.</b> ${GL.host.maker(d, r.price)} Homes that wrote more also pay only that.`;
  }

  /** While everybody writes: who has closed the envelope? Nothing else. */
  function writing(pub, d) {
    const ready = (a) => d.ready.includes(a.id);
    const all = lateFirst(pub.actors, ready);
    const [title, ...steps] = rule(d);
    return `<section class="hl-wall"><p class="hl-count"><b>${d.ready.length}</b><span>of ${d.people} envelopes<br>are closed</span></p>
        <ul class="hl-envs${all.length > 20 ? ' is-many is-crowd' : all.length > 12 ? ' is-many' : ''}">${all.map((a) => `<li class="${ready(a) ? 'is-shut' : ''}" data-key="en-${esc(a.id)}">${P.sym('pt-env', '0 0 48 34')}<b>${esc(a.name)}</b></li>`).join('')}</ul></section>
      <section class="hl-rule"><h3>${esc(title)}</h3><ol>${steps.map((x) => `<li><span>${x}</span></li>`).join('')}</ol>
        <p class="hl-note">${d.round < 2 ? `🥪 No dinner today? Then it is worth <b>€${d.eur.hungry} more</b> to you tomorrow. 🥶 A plant that stands still gets cold: <b>€${d.eur.cold} more</b> per brick.` : '🌙 This is the last evening. What you do not buy or sell now, you cannot repair any more.'}</p></section>`;
  }

  function opened(pub, d) {
    const r = d.rounds[d.round];
    const full = d.cables.filter((c) => c.over);
    const facts = `<div class="hl-facts">${fact(r.deals, `${r.deals === 1 ? 'brick' : 'bricks'} sold`)}${fact(`${r.dinners} of ${d.homes}`, 'homes have dinner')}${d.round ? fact(r.price === null ? '–' : `€${r.price}`, 'is the price for everybody') : fact(eur(r.gap), 'for the trader', 'is-gap')}${full.length ? fact(`−${eur(r.over * d.eur.tooMany)}`, `cable to ${esc(list(full.map((c) => c.to)).replace(' or ', ' and '))} too full, all pay`, 'is-bad') : ''}</div>`;
    return `<section class="hl-open">${facts}${P.stairs(d, { names: d.stage === 'open', cls: 'is-big' })}</section>`;
  }

  /** The third evening: what the promises of the wind parks are worth now that the wind has blown. */
  function windy(pub, d) {
    const came = d.rounds[2].wind;
    const parks = pub.actors.filter((a) => a.role === 'PRODUCER').map((a) => ({ ...a, sold: d.lists.asks.filter((x) => x.id === a.id && x.what === 'wind' && x.in).length })).sort((a, b) => b.sold - a.sold);
    const pay = (n) => (n > came ? `−${eur((n - came) * d.eur.missing)}` : n < came ? `+${eur((came - n) * d.eur.spare)}` : 'exactly right');
    return `${opened(pub, d)}<section class="hl-side" data-key="wind"><h3>💨 ${came ? `${bricks(came)} of wind each` : 'No wind'}</h3>
      <ul class="hl-list is-rows${parks.length > 7 ? ' is-many' : ''}">${cut(parks, 12, (p) => `<li class="hl-tag" data-key="wi-${esc(p.id)}">${meeple('PRODUCER')}<b>${esc(p.name)}</b><span>sold ${p.sold}</span><strong class="${p.sold > came ? 't-bad' : 't-good'}">${pay(p.sold)}</strong></li>`)}</ul></section>`;
  }

  function bid(pub) {
    const d = pub.day;
    if (!d) return '';
    const names = d.round === 2 ? ['Write', 'Open', 'Wind'] : ['Write', 'Open'];
    const at = ['write', 'open', 'wind'].indexOf(d.stage);
    const label = d.stage === 'write' ? 'All envelopes open in' : 'Look at your phone: what is it worth to you?';
    return frame(pub, {
      cls: `auction at-${d.stage}`, icon: d.stage === 'write' ? '🔒' : '✉️', title: `${EVENINGS[d.round]} evening`, text: bidText(pub, d), fresh: d.stage === 'write',
      steps: P.steps(names, at, 'is-big'), bar: d.stage === 'write' && !d.stageEnd ? P.bar(d.stageAt, null, 'No clock now: the host opens the envelopes. But it counts!') : barOf(d, label),
      main: [writing, opened, windy][at](pub, d),
      foot: `<ol class="hl-rounds">${EVENINGS.map((name, i) => {
        const r = d.rounds[i];
        return `<li class="${i === d.round ? 'is-now' : ''}"><b>${name}</b><span>${r ? `${r.dinners} of ${d.homes} dinners` : i === d.round ? 'now' : 'later'}</span>${r ? `<em>${!r.deals ? 'no price' : i ? `€${r.price}` : r.low === r.high ? `€${r.low}` : `€${r.low}–${r.high}`}</em>` : ''}</li>`;
      }).join('')}</ol>`,
    });
  }

  // ───────────── The Broken Promise: 50 Hz ─────────────
  const LIVE_STEPS = ['Repair or wait', 'Help wanted', 'The bill'];
  /** With too much power nobody can bring "emergency power": then it is switched off by force. */
  const force = (d) => (d.dir < 0 ? 'emergency power' : 'switched off by force');

  function liveText(d) {
    const short = d.dir < 0;
    if (!d.dir) return 'The surprises cancel each other out. Nobody has to do anything.';
    if (d.stage === 'own') return `<b>${bricks(d.need)} ${short ? 'missing' : 'too many'}!</b> Every producer chooses in secret: ${short ? 'start gas in a hurry' : 'switch something off'} for €${d.unit} per brick, or wait for help?${d.bets === null ? '' : ' The others bet where the help price will end.'}`;
    if (d.stage === 'help') return `The producers solved ${d.started} of the ${bricks(d.need)}. <b>Now the Guardian asks:</b> ${short ? `who gives a brick for €${d.price}?` : `who uses a brick right now, and gets €${d.price} for it?`}`;
    const b = d.bill;
    if (b.dark) return `<b>Lights out.</b> ${bricks(b.dark)} still missing: too few homes helped, and the emergency power was used up.`;
    if (!b.left) return `<b>Back at 50 Hz.</b> The producers solved everything themselves. No home had to help, so the lowest help price counts: €${b.price}.`;
    if (b.pay === b.price) return `<b>Back at 50 Hz.</b> Who helped gets €${b.price}, and who waited pays €${b.pay} for every brick.`;
    return `<b>Back at 50 Hz</b>, but too few homes helped.${b.helps.length ? ` Who helped gets €${b.price}.` : ''} Who waited pays ${P.shared(b, d)}`;
  }

  function ownStep(d) {
    const short = d.dir < 0;
    const chosen = d.producers.filter((p) => p.chosen).length;
    const note = d.bets === null ? `🏠 What the producers leave over goes to the homes. The first call is €${d.prices[0]}, and it goes up.`
      : `${d.carry ? `🔋 ${esc(GL.carry(d, true))} ` : ''}🎯 <b>${many(d.bets, 'bet')}</b> on the help price.${d.carry ? '' : ` A good bet brings €${d.bet}.`}`; // two lines are left
    const wait = d.alone ? `If nobody does it, help will cost <b>€${d.alone} per brick</b>.` : `If nobody does it, it can cost up to <b>€${d.emergencyPrice} per brick</b>.`;
    return `<h3>${chosen} of ${d.producers.length} producers have chosen</h3>
      <ul class="hl-list is-wide${d.producers.length > 4 ? ' is-many' : ''}">${cut(lateFirst(d.producers, (p) => p.chosen), 12, (p) => `<li class="hl-tag${p.chosen ? ' is-ok' : ''}" data-key="ow-${esc(p.id)}">${meeple('PRODUCER')}<b>${esc(p.name)}</b><span class="${p.delta ? (p.delta < 0 ? 't-bad' : 't-warn') : 't-good'}">${p.delta < 0 ? `${-p.delta} missing` : p.delta > 0 ? `${p.delta} too many` : 'exact'}</span><i aria-label="${p.chosen ? 'has chosen' : 'is thinking'}">${p.chosen ? '✓' : '…'}</i></li>`)}</ul>
      <div class="hl-duel"><p><b>€${d.unit}</b><span>${short ? 'Own gas' : 'Switch off'}: that is certain</span></p><i>or</i><p class="is-risk"><b>€?</b><span>${wait}</span></p></div>
      <p class="hl-note">${note}</p>`;
  }

  function helpStep(d) {
    const short = d.dir < 0;
    const last = d.helps.slice().reverse(); // the newest helper first
    const room = last.slice(0, 10).reduce((n, h) => n + h.name.length, 0) > 100 ? 6 : 10; // long names: only two next to each other
    return `<h3>${d.gap ? `${bricks(d.gap)} to go, at €${d.price} per brick` : 'Everything is solved!'}</h3>
      ${P.ladder(d, { cls: 'is-big' })}
      <ul class="hl-list is-pop">${cut(last, room, (h) => `<li class="hl-tag is-ok" data-key="hp-${esc(h.id)}">${meeple('HOUSEHOLD')}<b>${esc(h.name)}</b></li>`) || `<li class="hl-more">${short ? 'Homes with a brick to spare: look at your phone!' : 'Homes that can use a brick now: look at your phone!'}</li>`}</ul>
      <p class="hl-note">Everybody who helps gets the last price. ${short ? `🚨 Emergency power: <b>${d.emergencyLeft} of ${d.emergencyMax}</b> bricks left, €${d.emergencyPrice} each.` : `✂️ Still too much at the end? Then it is switched off by force, for €${d.emergencyPrice} per brick.`}</p>`;
  }

  function billStep(d) {
    const b = d.bill;
    const short = b.dir < 0;
    if (!b.dir) return '<h3>Nobody has to pay</h3><p class="hl-note">What was too much at one producer was missing at another one.</p>';
    const own = d.unit;
    const crowd = b.producers.length > 5; // a long list: fewer words around it
    const tile = (cls, eur, text, best) => `<p class="${cls}${best ? ' is-best' : ''}"><b>€${eur}</b><span>${text}</span>${best ? '<em>cheapest</em>' : ''}</p>`;
    const each = crowd ? '' : ', per brick';
    const duel = `<div class="hl-duel">${tile('', own, `${short ? 'Own gas' : 'Switched off'}${each}`, own < b.pay)}<i>or</i>${tile('is-risk', b.pay, `Waited${each}${b.left || crowd ? '' : '. No home had to help, so this is the lowest price'}`, b.pay < own)}</div>`;
    const what = (p) => [p.n ? `${p.n} ${short ? 'own gas' : 'switched off'}` : '', p.pos * b.dir > 0 ? `${Math.abs(p.pos)} waited` : p.pos * b.dir < 0 ? `${Math.abs(p.pos)} extra` : ''].filter(Boolean).join(', ') || 'kept the promise';
    const few = b.producers.length > 3 ? 0 : 6; // names of helpers: a long list of producers leaves no room for them
    const notes = [b.helps.length ? `🏠 ${many(b.helps.length, 'home')} helped for €${b.price}${GL.each(b.helps.length)}${few ? `: ${esc(b.helps.slice(0, few).map((h) => h.name).join(', '))}${b.helps.length > few ? ` and ${b.helps.length - few} more` : ''}` : ''}.` : '',
      b.bets ? `🎯 <b>${b.winners} of ${many(b.bets, 'bet')}</b> ${b.winners === 1 ? 'was' : 'were'} right${crowd ? '' : `: ${b.end ? `the price ended at €${b.end}` : 'nobody had to help'}`}.` : ''].filter(Boolean);
    return `${duel}<ul class="hl-list is-rows${crowd ? ' is-many' : ''}">${cut(b.producers.slice().sort((x, y) => y.total - x.total), b.producers.length > 9 ? 7 : 9, (p) => `<li class="hl-tag" data-key="bl-${esc(p.id)}">${meeple('PRODUCER')}<b>${esc(p.name)}</b><span>${what(p)}</span><strong class="${tone(p.total)}">${money(p.total)}</strong></li>`)}</ul>
      ${notes.length ? `<p class="hl-note">${notes.join(' ')}</p>` : ''}`;
  }

  function live(pub) {
    const d = pub.day;
    if (!d) return '';
    const at = { own: 0, help: 1, bill: 2 }[d.stage];
    const known = d.stage === 'own' && d.slot > 0; // the open places: after the Night everybody knows them
    const solved = [[d.started, '⚡', d.dir < 0 ? 'gas' : 'switched off'], [d.helps.length, '🏠', 'from homes'], [d.emergency, d.dir < 0 ? '🚨' : '✂️', force(d)]].filter(([n]) => n);
    return frame(pub, {
      cls: 'live', icon: SLOT_ICON[d.slot], title: SLOTS[d.slot], text: liveText(d), fresh: d.stage === 'own',
      steps: P.steps(LIVE_STEPS, at, 'is-big'), bar: barOf(d, LIVE_STEPS[at]),
      main: `<section class="hl-dial">${P.hzDial(d, 'l')}${P.tray(d, 'm', 48)}
          ${known ? '' : `<p class="hl-note">${solved.length ? `Bricks: ${solved.map(([n, i, t]) => `${i} <b>${n}</b> ${t}`).join(' · ')}` : d.dir ? 'One open place = one brick to solve.' : ''}</p>`}</section>
        <section class="hl-side" data-key="st-${d.stage}">${[ownStep, helpStep, billStep][at](d)}</section>`,
      foot: P.days((s) => {
        const x = d.days[s];
        if (!x) return { cls: s === d.slot ? 'is-now' : 'is-later', top: s === d.slot ? 'now' : 'later' };
        return { cls: s === d.slot ? 'is-now' : 'is-done', top: x.dir ? `${x.need} ${x.dir < 0 ? 'missing' : 'too many'}` : 'in balance', bottom: x.dark ? '<span class="t-bad">lights out</span>' : x.left ? `waited: €${x.pay}` : `<span class="t-good">no help needed${x.dir ? `: €${x.pay}` : ''}</span>`, badge: x.dark ? '🌑' : '' };
      }, 'is-big'),
    });
  }

  // ───────────── The Fix-It Shop: the trading board ─────────────
  const average = (l) => (l.length ? Math.round(sum(l) / l.length) : null);

  /** One part of the day: what is missing and spare, who asks what, and the envelope with the surprise of the Guardian. */
  function column(d, s) {
    const shut = s < d.open;
    const now = s === d.open;
    const later = s > d.last;
    const missing = shut ? sum(d.producers.map((p) => p.missing[s])) : d.totals[s].missing;
    const spare = shut ? sum(d.producers.map((p) => p.spare[s])) : d.totals[s].spare;
    const orders = (side) => d.orders.filter((o) => o.slot === s && o.side === side).sort((a, b) => (side === 'sell' ? a.price - b.price : b.price - a.price));
    // there is room for six lines, for both lists together. The best prices are at the top; with more of them the title tells how many there are
    const book = (side, other, title, none) => {
      const l = orders(side);
      const top = l.slice(0, Math.max(3, 6 - Math.max(1, orders(other).length)));
      return `<div class="hl-book is-${side}"><h4>${title}${l.length > top.length ? `<b>${l.length}</b>` : ''}</h4><ol>${top.map((o) => `<li data-key="or-${esc(o.id)}"><b>€${o.price}</b><span>${esc(o.name)}</span></li>`).join('') || `<li class="hl-more">${none}</li>`}</ol></div>`;
    };
    const avg = average(d.prices[s]);
    const seen = d.seen[s];
    const pile = (kind, n) => `<span class="hl-pile">${A.bricks(kind, Math.min(n, 10), { size: 's', decorative: true })}</span>`;
    const sealed = seen ? `${P.sym('pt-envopen', '0 0 48 34')}<span>${seen.lost ? `${bricks(seen.lost)} broke down, ${seen.booked} bought in advance` : 'Nothing broke down'}</span>` : `${P.sym('pt-env', '0 0 48 34')}<span>What will break down?</span>`;
    const body = shut ? `<p class="hl-shut ${missing ? 't-bad' : 't-good'}">${missing ? `${missing} × €${d.fee} for promises that were not kept` : 'All promises were kept'}</p>`
      : later ? `<p class="hl-later">🔒 Trading starts when the ${SLOTS[Math.max(0, s - 2)]} is closed</p>` // two parts are open at the same time, only the Night is alone
        : book('sell', 'buy', 'For sale', 'no offers') + book('buy', 'sell', 'Wanted', 'nobody asks');
    return `<section class="hl-col${shut ? ' is-shut' : now ? ' is-now' : later ? ' is-later' : ''}" data-key="co-${s}" aria-label="${SLOTS[s]}">
      <header class="sk-${s}">${P.skyArt(s)}<b>${SLOTS[s]}</b><small>${shut ? 'closed' : now ? 'closes next' : later ? 'opens later' : 'open'}</small></header>
      <div class="hl-need"><p class="${missing ? 't-bad' : 't-good'}"><b>${missing || '✓'}</b><span>${missing ? 'missing' : 'nothing missing'}</span>${pile('cracked', missing)}</p>
        <p class="${spare ? 't-spare' : ''}"><b>${spare || '–'}</b><span>${spare ? (shut ? 'not sold' : 'to spare') : 'nothing to spare'}</span>${pile('solar', spare)}</p></div>
      ${body}
      <p class="hl-avg">${avg !== null ? `Average deal: <b>€${avg}</b>` : later ? '' : 'No deals yet'}</p>
      <p class="hl-env${seen ? ' is-open' : ''}">${sealed}</p></section>`;
  }

  function trade(pub) {
    const d = pub.day;
    if (!d) return '';
    const s = Math.min(3, d.open);
    const news = d.news && d.news.lines.length ? `<b>📰 New forecast for the ${SLOTS[d.news.slot]}:</b> ${esc(d.news.lines.slice(0, 2).map((l) => `${l.name} ${l.change < 0 ? `loses ${bricks(-l.change)}` : `gets ${bricks(l.change)} extra`}`).join(', '))}${d.news.lines.length > 2 ? `, and ${many(d.news.lines.length - 2, 'other producer has', 'other producers have')} news too` : ''}. ` : '';
    const gas = d.gasShut ? `Too late for own gas: only the board and the robot shop (€${d.shop}) are left.` : `Missing a brick at the gate costs €${d.fee}. Own gas costs €${d.gas}${d.gateAt ? ' (only until the orange mark on the clock)' : ''}, and the robot shop asks €${d.shop}.`;
    const deals = d.deals.length ? d.deals.slice(0, 6).map((x) => `<li data-key="dl-${x.id}"><b>€${x.price}</b><i aria-label="${SLOTS[x.slot]}">${SLOT_ICON[x.slot]}</i><span>${esc(x.seller)} ▸ ${esc(x.buyer)}</span></li>`).join('') + (d.dealCount > 6 ? `<li class="hl-more">+ ${d.dealCount - 6} more</li>` : '') : '<li class="hl-more">Waiting for the first deal</li>';
    return frame(pub, {
      cls: 'trade', icon: '🤝', title: 'The trading board', text: `${news}${gas}`, fresh: true,
      bar: P.bar(d.openedAt, d.gateAt, d.noClock ? `The gate of the ${SLOTS[s]} closes when the host says so · no clock now, but it counts` : `The gate of the ${SLOTS[s]} closes in`, d.gasShut ? null : d.gasAt),
      main: `${[0, 1, 2, 3].map((x) => column(d, x)).join('')}<aside class="hl-deals"><h3>Deals <b>${d.dealCount}</b></h3><p class="hl-active">✋ <b>${d.active} of ${d.people}</b> players joined in</p><ol class="is-pop">${deals}</ol></aside>`,
    });
  }

  // ───────────── Rush Hour: a race for the places ─────────────
  const RACE_STEPS = ['The forecast', 'The race', 'The result'];
  const about = (f) => (f.lo === f.hi ? bricks(f.lo) : `${f.lo} to ${f.hi} bricks`);

  /** The first two races explain everything, after that one line is enough. */
  function raceText(d) {
    const { kind } = d.call;
    const r = d.result;
    const known = d.at > 1;
    if (d.stage === 'forecast') return kind === 'rush' ? `<b>Everybody uses power at the same moment${known ? '.' : ', and our cable is full.'}</b> ${known ? 'Our cable' : 'It'} needs help: ${about(d.forecast)}.${known ? '' : ' Nobody knows exactly how many.'}`
      : `<b>${GL.TROUBLE[kind].why}</b> Somebody here has to use it: ${about(d.forecast)}.`;
    if (d.stage === 'race') return `<b>Is the price good enough for you? Then tap.</b> Too many hands? Then the dice decide. From the ${['first', 'second', 'third', 'fourth'][d.risk.findIndex((x) => x > 0)]} price on the peak can come${known ? '.' : ', and then the race is over.'}`;
    const why = r.lots ? `${P.lots(r.lots)}, so the dice decided.` : r.full ? 'All places are taken.' : '<b>The peak is here!</b>';
    if (r.dark) return `${why} ${bricks(r.missing)} missing, and the cable was too hot already. <b>It switched itself off.</b>`;
    if (r.missing) return `${why} ${bricks(r.need)} needed, and ${r.got || 'none'} came. <b>${bricks(r.missing)} missing:</b> ${d.counts ? 'the cable gets hotter.' : 'from the next round on that makes the cable hotter.'}`;
    return `${why} ${bricks(r.need)} needed, and ${r.got} came. <b>The cable is safe.</b>${r.spare ? ` ${bricks(r.spare)} more than needed${r.cost > 0 ? ': that costs money for nothing' : ''}.` : ''}`;
  }

  /** One tile for every place. Who is in, and for what price. */
  function seats(d) {
    const n = Math.max(d.places, d.taken.length);
    return `<ul class="hl-places${n > 20 ? ' is-many is-crowd' : n > 12 ? ' is-many' : n < 7 ? ' is-few' : ''}">${Array.from({ length: n }, (_, i) => {
      const x = d.taken[i];
      return x ? `<li class="is-on" data-key="pl${i}">${x.id ? meeple(x.role) : '<i aria-hidden="true">🏭</i>'}<b>${esc(x.id ? x.name : 'Factory')}</b><em>${P.priceText(x.price)}</em></li>` : `<li data-key="pl${i}"><span>free</span></li>`;
    }).join('')}</ul>`;
  }

  function raceSide(pub, d) {
    const rush = d.call.kind === 'rush';
    const r = d.result;
    const sky = GL.evening(d);
    const weather = sky ? `<p class="hl-news is-${d.news}">${sky.icon} <b>${sky.title}</b> ${sky.text}</p>` : '';
    if (d.stage === 'forecast') return `${weather}<p class="hl-count"><b>${d.places}</b><span>${d.places === 1 ? 'place is' : 'places are'} open<br>${esc(d.duty.name)} decides this</span></p>
        <p class="hl-note">${rush ? 'Every place is one brick that somebody <b>gives</b>. You get the price of the moment when you tap.' : `Every place is one brick that somebody <b>takes</b>, and can sell ${d.round < 2 ? 'this evening' : 'in the last race'}. At the first prices you pay for it, at the last ones you even get money.`}</p>${P.rungs(d, 'is-big')}${d.at < 2 ? '<p class="hl-chance">Under every price: the chance that it comes, if there are still places</p>' : ''}`;
    if (d.stage === 'race') return `<p class="hl-price${d.open ? '' : ' is-over'}"><span>${!d.open ? 'The places for this price are given' : rush ? 'Who gives a brick now gets' : d.prices[d.step] < 0 ? 'Who takes a brick now pays' : 'Who takes a brick now gets'}</span><b data-key="rp${d.step}">€${Math.abs(d.prices[d.step])}</b></p>${seats(d)}${P.rungs(d, 'is-big')}`;
    const tile = (big, text, cls) => `<p class="${cls}"><b>${big}</b><span>${text}</span></p>`;
    const [need, came] = [tile(r.need, 'needed', ''), tile(r.got, 'came', '')];
    const cost = r.cost > 0 ? `This help costs <b>${eur(r.cost)}</b>. Everybody pays that together.` : !r.got ? 'Nobody came, so nobody gets money.' : r.cost ? `The helpers paid <b>${eur(-r.cost)}</b> for these bricks. That makes the grid fee lower for everybody.` : 'This help was free.';
    return `${weather}<div class="hl-sum">${r.spare ? `${came}<i>−</i>${need}` : `${need}<i>−</i>${came}`}<i>=</i>${r.missing ? tile(r.missing, 'missing', 'is-bad') : tile(r.spare || '✓', r.spare ? 'too many' : 'exactly', 'is-good')}</div>${seats(d)}
      <p class="hl-note">🧾 ${cost}</p>`;
  }

  function race(pub) {
    const d = pub.day;
    if (!d) return '';
    const at = { forecast: 0, race: 1, result: 2 }[d.stage];
    const rush = d.call.kind === 'rush';
    const next = d.stage === 'race' ? d.prices[d.step + 1] : undefined;
    const bar = d.stage === 'race' && d.open ? P.bar(d.stepAt, d.stepAt + d.tapMs, 'Time to tap for this price')
      : d.stage === 'race' ? P.bar(d.stepAt + d.tapMs, d.stepAt + d.stepMs, next === undefined ? 'That was the last price' : `Next price: ${P.priceText(next)}`)
      : d.stage === 'forecast' && !d.stageEnd ? P.bar(d.stageAt, null, 'No clock now: the host starts the race. But it counts!') : barOf(d, d.stage === 'forecast' ? 'The race starts in' : d.stageEnd ? 'The next race' : 'The result');
    return frame(pub, {
      cls: `race at-${d.stage}`, icon: GL.TROUBLE[d.call.kind].icon, title: `${SLOTS[d.slot]}: ${GL.TROUBLE[d.call.kind].name}`, text: raceText(d), fresh: d.stage === 'forecast' && !d.call.i,
      steps: P.steps(RACE_STEPS, at, 'is-big'), bar,
      main: `<section class="hl-map">${P.region(d, { cls: 'is-big' })}${P.heat(d, 'is-big')}
          <div class="hl-facts">${fact(d.town, `${d.town === 1 ? 'brick' : 'bricks'} left in all batteries`)}${rush ? fact(d.empty, `of ${d.people} ${d.empty === 1 ? 'is' : 'are'} empty`) : fact(d.full, `of ${d.people} ${d.full === 1 ? 'is' : 'are'} full`)}${fact(eur(d.bill), 'for all help today')}</div></section>
        <section class="hl-side" data-key="ra-${d.at}-${d.stage}">${raceSide(pub, d)}</section>`,
      foot: P.plan(d, 'is-big'),
    });
  }

  // ───────────── the hunt ─────────────
  function hunt(pub) {
    const c = pub.cards;
    const h = c && c.hunt;
    if (!h) return '';
    const E = c.eur;
    const over = h.stage === 'verdict';
    const pick = (id) => h.picks.find((p) => p.id === id && p.caught) || h.picks.find((p) => p.id === id);
    const total = sum(c.rounds.map((r) => r.count));
    const caught = h.picks.filter((p) => p.caught);
    const free = total - sum(caught.map((p) => p.tricks));
    // names of the tips first, then the ones most people point at
    const suspects = h.suspects.slice().sort((a, b) => !!pick(b.id) - !!pick(a.id) || b.tips - a.tips || b.votes - a.votes);
    const card = (s) => {
      const p = pick(s.id);
      const hot = !over && s.votes >= h.fingers && !(p && p.caught); // enough fingers: the class goes there itself
      const again = !over && p && !p.caught && s.votes; // the class does not believe it: now the number of fingers is the news, not the stamp
      return `<li class="hl-sus${s.tips ? ' is-seen' : ''}${p ? (p.caught ? ' is-caught' : ' is-clear') : ''}${hot ? ' is-hot' : ''}" data-key="su-${esc(s.id)}">${meeple(s.role, 'm')}<b>${esc(s.name)}</b><span>${s.tips ? `👀 ${s.tips}` : ''}${s.votes ? ` 👉 ${s.votes}` : ''}${again ? ' 🔎' : ''}</span>${p && !again ? `<em>${p.caught ? 'caught!' : 'nothing found'}</em>` : ''}</li>`;
    };
    const wrong = h.picks.find((p) => !p.by && !p.caught); // the class inspected somebody who is innocent
    const text = over ? `${caught.length ? `<b>${caught.map((p) => `${esc(p.name)} pays ${eur(p.eur)}`).join(', ')}.</b> That money goes to everybody who played fair.` : '<b>Nobody was caught.</b> The cheats keep their money.'}${wrong ? ` And the class was wrong about <b>${esc(wrong.name)}</b>, who gets ${eur(E.wrong)} from everybody who pointed there.` : ''}`
      : `Somebody got rich with dirty tricks, and all of you paid for it. <b>Point at your suspect on your phone</b>: that is worth €${E.finder} if that player is caught. With <b>${h.fingers} fingers</b> at one player, the class inspects too.`;
    const say = `👉 ${h.pointed} of ${h.people} pointed at somebody. ${c.inspectAt ? 'The Guardians listen first' : h.left ? `The Guardians can inspect ${many(h.left, 'more player')}` : 'The Guardians are ready. Now the class!'}`;
    return frame(pub, {
      cls: 'hunt', icon: over ? '⚖️' : '🕵️', title: over ? 'The verdict' : 'Who played dirty?', text, bar: over ? '' : P.bar(pub.phaseStarted, pub.deadline, say),
      main: `<section class="hl-clues${letters(c.tips) > 120 ? ' is-long' : ''}"><h3>What we know</h3>
          <ul>${GL.cardRounds(pub).map((r) => `<li data-key="cl-${r.round}"><span><b>${esc(r.name)}:</b> ${tricks(r.count)}${r.dark === 'tricks' ? ': lights out!' : r.dark ? `. Lights out: ${GL.DARK[r.dark].title.toLowerCase()}` : r.count ? `, €${r.worth} each` : ''}</span></li>`).join('')}</ul>
          ${c.tips.map((t, i) => `<p class="hl-clue" data-key="ti-${i}">👀 <b>${esc(t.name)},</b> at least one of: ${esc(list(t.names))}</p>`).join('')}
          ${over ? `<p class="hl-clue is-end">${free ? `<b>${tricks(free)}</b> never found out.` : '<b>All tricks were found out.</b>'}${h.scandal ? ` <b>📰 And the Guardian took hush money!</b> That costs €${E.scandal}.` : ''}</p>` : ''}</section>
        <ul class="hl-board-s${suspects.length > 20 ? ' is-many is-crowd' : suspects.length > 12 ? ' is-many' : ''}">${suspects.map(card).join('')}</ul>`,
    });
  }

  // ───────────── lights out ─────────────
  /** The overlay always tells the reason. `round` = { dark, count, missing }, from the cards or (when nobody plays with cards) from the level. */
  function dark(pub, round) {
    if (document.querySelector('.hl-dark')) return; // one is enough
    const c = pub.cards;
    const D = GL.DARK[round.dark];
    const el = document.createElement('div');
    el.className = 'hl-dark';
    el.setAttribute('role', 'alert');
    el.innerHTML = `<div><i aria-hidden="true">🌑</i><b>LIGHTS OUT!</b><h2>${esc(D.title)}</h2><p>${esc(D.text(round, c && c.limit))}</p><em>Everybody loses €${c ? c.eur.loss : 100}</em>${c ? `<p>${round.count ? 'No dirty trick pays this round. ' : ''}Who bet on the dark earns €${c.eur.win}. ${GL.afterDark(pub, round)}</p>` : ''}</div>`;
    el.addEventListener('click', () => el.remove());
    document.body.appendChild(el);
    GL.sfx.play('alarm');
    setTimeout(() => el.remove(), 5200);
  }

  // The Sunny Bargain: first the bricks fall and the prices come up, then the lights go out. Does the host go on before that? Then at once.
  let waiting = null;
  function darkAfter(ms, show) {
    waiting = { step: GL.hostState.pub.stepKey, show: () => { clearTimeout(timer); waiting = null; show(); } };
    const timer = setTimeout(waiting.show, ms);
  }
  GL.onHostRender((_stage, pub) => {
    if (waiting && waiting.step !== pub.stepKey) waiting.show();
  });

  // Sounds and overlays follow the news, which arrives exactly once.
  const SOUND = { trade: 'coin', 'assist-up': 'coin', 'assist-down': 'coin', restore: 'ding', caught: 'bell', trick: 'whoosh', tip: 'whoosh', weather: 'whoosh', clear: 'bell', overload: 'buzz' };
  GL.host.events.on('ticker', (e) => {
    const pub = GL.hostState && GL.hostState.pub;
    if (!pub) return;
    if (e.kind === 'blackout' || e.kind === 'burst') {
      darkAfter(pub.phase === 'CLEARING' ? GL.host.pourMs() : 0, () => {
        const now = GL.hostState.pub;
        const last = now.cards && now.cards.rounds[now.cards.rounds.length - 1];
        const d = now.day;
        const own = e.kind === 'burst' ? { dark: 'cable', missing: (d && d.result && d.result.missing) || 1 } : { dark: 'power', missing: (d && d.dark) || 1 };
        dark(now, last && last.dark ? last : own);
      });
    } else if (SOUND[e.kind] && pub.level !== 'market') GL.sfx.play(SOUND[e.kind], { vol: 0.6 });
  });

  Object.assign(GL.host.stages, { BID: bid, LIVE: live, TRADE: trade, RACE: race, HUNT: hunt });
  Object.assign(GL.host, { gridStrip, dark, meter });
})();
