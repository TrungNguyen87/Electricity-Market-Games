// The big screen for the levels after the market, for the hunt, and for what the secret cards do to the grid. Styles: css/host-levels.css (all .hl-*).
//
//   GL.host.stages.LIVE     50 Hz: who repairs the missing bricks, and for what price?
//   GL.host.stages.TRADE    the trading board, one column per part of the day
//   GL.host.stages.CABLE    the cable between East and West, and the pairs that take bricks off it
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
  const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || '');
  /** The time bar of a step. The first round of a level has no clock, and every result waits for the host. */
  const barOf = (d, label) => P.bar(d.stageAt, d.stageEnd, d.stageEnd ? label : ['bill', 'test'].includes(d.stage) ? `${label} · the host goes on` : `${label} · no clock now, but it counts`);
  /** Who is still missing comes first: that is who everybody waits for. */
  const lateFirst = (l, ready) => l.slice().sort((a, b) => ready(a) - ready(b));
  /** The first `max` items of a list, and how many more there are. */
  const cut = (items, max, html) => items.slice(0, max).map(html).join('') + (items.length > max ? `<li class="hl-more">+ ${items.length - max} more</li>` : '');

  /** Every stage: what is this, what happens now, which step, how long; then the picture, and at the bottom how the grid is doing. */
  function frame(pub, o) {
    return `<div class="hl-stage is-${o.cls}"><div class="hl-board gl-panel navy">
      <header class="hl-head"><h2><i aria-hidden="true">${o.icon}</i><span>${esc(o.title)}</span></h2>${o.steps || ''}</header>
      <p class="hl-now" aria-live="polite"><span>${o.text}</span></p>
      ${o.bar}
      <div class="hl-main">${o.main}</div>
      ${o.foot || ''}
      ${pub.phase === 'HUNT' ? '' : gridStrip(pub)}
      ${pub.paused ? '<div class="hl-paused" role="status">⏸ Game paused</div>' : ''}
    </div></div>`;
  }

  // ───────────── the grid and the secret cards ─────────────
  /** One place for every trick that the grid can take in one round, and what was played in the last round. */
  function meter(count, limit) {
    return `<span class="hl-meter${count > limit ? ' is-over' : ''}" role="img" aria-label="${tricks(count)}, the grid can take ${limit}">${Array.from({ length: Math.max(count, limit) }, (_, i) => `<i class="${i < count ? 'is-on' : ''}${i >= limit ? ' is-over' : ''}"></i>`).join('')}</span>`;
  }
  const playedRounds = (pub) => pub.cards.rounds.filter((r) => r.round > 0);

  /** hold = the prices are still on their way, so do not tell yet what the cards did. */
  function gridStrip(pub, hold = false) {
    const c = pub.cards;
    if (!c || (pub.level === 'market' && pub.phase === 'PLAN' && pub.dayNo === 0)) return '';
    const last = hold ? null : playedRounds(pub).pop();
    const tip = hold ? null : c.tips[c.tips.length - 1];
    const say = !last ? `The grid can take <b>${tricks(c.limit)}</b> per round. One more, and the lights go out.`
      : last.dark === 'tricks' ? `<b>Lights out!</b> ${tricks(last.count)} in the last round, and the grid can take ${c.limit}.`
      : `${last.dark ? `🌑 <b>${GL.DARK[last.dark].title}.</b> ` : ''}Last round: <b>${tricks(last.count)}</b>. The grid can take ${c.limit}.`;
    return `<section class="hl-grid${last && last.dark ? ' is-dark' : ''}" aria-label="Secret cards and the grid">
      ${meter(last ? last.count : 0, c.limit)}<p>${say}</p>
      ${tip ? `<p class="hl-tip"><i aria-hidden="true">👀</i> At least one of them did it: <b>${esc(list(tip.names))}</b></p>` : ''}
      ${c.open ? `<p class="hl-chosen"><i aria-hidden="true">🃏</i> <b>${c.chosen} of ${c.people}</b> chose a secret card</p>` : ''}
    </section>`;
  }

  // ───────────── The Broken Promise: 50 Hz ─────────────
  const LIVE_STEPS = ['Repair or wait', 'Help wanted', 'The bill'];
  /** With too much power nobody can bring "emergency power": then it is switched off by force. */
  const force = (d) => (d.dir < 0 ? 'emergency power' : 'switched off by force');

  function liveText(d) {
    const short = d.dir < 0;
    if (!d.dir) return 'The surprises cancel each other out. Nobody has to do anything.';
    if (d.stage === 'own') return `<b>${bricks(d.need)} ${short ? 'missing' : 'too many'}!</b> Every producer chooses in secret: ${short ? 'start gas in a hurry' : 'switch something off'} for €${d.unit} per brick, or wait for help? The others bet where the help price will end.`;
    if (d.stage === 'help') return `The producers solved ${d.started} of the ${bricks(d.need)}. <b>Now the Guardian asks:</b> ${short ? `who gives a brick for €${d.price}?` : `who uses a brick right now, and gets €${d.price} for it?`}`;
    const b = d.bill;
    if (b.dark) return `<b>Lights out.</b> ${bricks(b.dark)} still missing: too few homes helped, and the emergency power was used up.`;
    if (!b.left) return '<b>Back at 50 Hz.</b> The producers solved everything themselves, so no home had to help.';
    return `<b>Back at 50 Hz.</b> Who helped gets €${b.price}. Who waited pays €${b.pay} for every brick.`;
  }

  function ownStep(d) {
    const short = d.dir < 0;
    const chosen = d.producers.filter((p) => p.chosen).length;
    const wait = d.alone ? `If nobody does it, help will cost <b>€${d.alone} per brick</b>.` : `If nobody does it, there are too few helpers: <b>€${d.emergencyPrice} per brick</b>.`;
    return `<h3>${chosen} of ${d.producers.length} producers have chosen</h3>
      <ul class="hl-list is-wide${d.producers.length > 6 ? ' is-many' : ''}">${cut(lateFirst(d.producers, (p) => p.chosen), 12, (p) => `<li class="hl-tag${p.chosen ? ' is-ok' : ''}" data-key="ow-${esc(p.id)}">${meeple('PRODUCER')}<b>${esc(p.name)}</b><span class="${p.delta ? (p.delta < 0 ? 't-bad' : 't-warn') : 't-good'}">${p.delta < 0 ? `${-p.delta} missing` : p.delta > 0 ? `${p.delta} too many` : 'exact'}</span><i aria-label="${p.chosen ? 'has chosen' : 'is thinking'}">${p.chosen ? '✓' : '…'}</i></li>`)}</ul>
      <div class="hl-duel"><p><b>€${d.unit}</b><span>${short ? 'Own gas' : 'Switch off'}: that is certain</span></p><i>or</i><p class="is-risk"><b>€?</b><span>${wait}</span></p></div>
      <p class="hl-note">🎯 <b>${many(d.bets, 'bet')}</b> on the help price. A good bet brings €${d.bet}.</p>`;
  }

  function helpStep(d) {
    const short = d.dir < 0;
    return `<h3>${d.gap ? `${bricks(d.gap)} to go, at €${d.price} per brick` : 'Everything is solved!'}</h3>
      ${P.ladder(d, { cls: 'is-big' })}
      <ul class="hl-list is-pop">${cut(d.helps.slice().reverse(), 10, (h) => `<li class="hl-tag is-ok" data-key="hp-${esc(h.id)}">${meeple('HOUSEHOLD')}<b>${esc(h.name)}</b></li>`) || `<li class="hl-more">${short ? 'Homes with a brick to spare: look at your phone!' : 'Homes that can use a brick now: look at your phone!'}</li>`}</ul>
      <p class="hl-note">Everybody who helps gets the last price. ${short ? `🚨 Emergency power: <b>${d.emergencyLeft} of ${d.emergencyMax}</b> bricks left, €${d.emergencyPrice} each.` : `✂️ Still too much at the end? Then it is switched off by force, for €${d.emergencyPrice} per brick.`}</p>`;
  }

  function billStep(d) {
    const b = d.bill;
    const short = b.dir < 0;
    if (!b.dir) return '<h3>Nobody has to pay</h3><p class="hl-note">What was too much at one producer was missing at another one.</p>';
    const own = d.unit;
    const crowd = b.producers.length > 5; // a long list: fewer words around it
    const tile = (cls, eur, text, best) => `<p class="${cls}${best ? ' is-best' : ''}"><b>€${eur}</b><span>${text}${crowd ? '' : ', per brick'}</span>${best ? '<em>cheapest</em>' : ''}</p>`;
    const duel = b.left ? `<div class="hl-duel">${tile('', own, short ? 'Own gas' : 'Switched off', own < b.pay)}<i>or</i>${tile('is-risk', b.pay, 'Waited', b.pay < own)}</div>`
      : `<div class="hl-duel">${tile('', own, short ? 'Own gas' : 'Switched off')}<i>or</i><p class="is-risk"><b>–</b><span>Waited: nobody needed help, so there is no price</span></p></div>`;
    const what = (p) => [p.n ? `${p.n} ${short ? 'own gas' : 'switched off'}` : '', p.pos * b.dir > 0 ? `${Math.abs(p.pos)} waited` : p.pos * b.dir < 0 ? `${Math.abs(p.pos)} extra` : ''].filter(Boolean).join(', ') || 'kept the promise';
    const few = b.producers.length > 3 ? 0 : 6; // names of helpers: a long list of producers leaves no room for them
    const notes = [b.helps.length ? `🏠 ${many(b.helps.length, 'home')} helped for €${b.price}${GL.each(b.helps.length)}${few ? `: ${esc(b.helps.slice(0, few).map((h) => h.name).join(', '))}${b.helps.length > few ? ` and ${b.helps.length - few} more` : ''}` : ''}.` : '',
      b.bets ? `🎯 <b>${b.winners} of ${many(b.bets, 'bet')}</b> ${b.winners === 1 ? 'was' : 'were'} right${crowd ? '' : `: ${b.end ? `the price ended at €${b.end}` : 'nobody had to help'}`}.` : ''].filter(Boolean);
    return `${duel}<ul class="hl-list is-rows${crowd ? ' is-many' : ''}">${cut(b.producers.slice().sort((x, y) => y.total - x.total), b.producers.length > 9 ? 8 : 9, (p) => `<li class="hl-tag" data-key="bl-${esc(p.id)}">${meeple('PRODUCER')}<b>${esc(p.name)}</b><span>${what(p)}</span><strong class="${tone(p.total)}">${money(p.total)}</strong></li>`)}</ul>
      ${notes.length ? `<p class="hl-note">${notes.join(' ')}</p>` : ''}`;
  }

  function live(pub) {
    const d = pub.day;
    if (!d) return '';
    const at = { own: 0, help: 1, bill: 2 }[d.stage];
    const solved = [[d.started, '⚡', d.dir < 0 ? 'gas' : 'switched off by producers'], [d.helps.length, '🏠', 'from homes'], [d.emergency, d.dir < 0 ? '🚨' : '✂️', force(d)]].filter(([n]) => n);
    return frame(pub, {
      cls: 'live', icon: SLOT_ICON[d.slot], title: SLOTS[d.slot], text: liveText(d),
      steps: P.steps(LIVE_STEPS, at, 'is-big'), bar: barOf(d, LIVE_STEPS[at]),
      main: `<section class="hl-dial">${P.hzDial(d, 'l')}${P.tray(d, 'm', 48)}
          <p class="hl-note">${solved.length ? `Bricks: ${solved.map(([n, i, t]) => `${i} <b>${n}</b> ${t}`).join(' · ')}` : d.dir ? 'One open place = one brick to solve.' : ''}</p></section>
        <section class="hl-side" data-key="st-${d.stage}">${[ownStep, helpStep, billStep][at](d)}</section>`,
      foot: P.days((s) => {
        const x = d.days[s];
        if (!x) return { cls: s === d.slot ? 'is-now' : 'is-later', top: s === d.slot ? 'now' : 'later' };
        return { cls: s === d.slot ? 'is-now' : 'is-done', top: x.dir ? `${x.need} ${x.dir < 0 ? 'missing' : 'too many'}` : 'in balance', bottom: x.dark ? '<span class="t-bad">lights out</span>' : x.left ? `help: €${x.pay}` : '<span class="t-good">no help needed</span>', badge: x.dark ? '🌑' : '' };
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
    const book = (side, title, none) => {
      const l = orders(side);
      return `<div class="hl-book is-${side}"><h4>${title}</h4><ol>${cut(l, l.length > 4 ? 3 : 4, (o) => `<li data-key="or-${esc(o.id)}"><b>€${o.price}</b><span>${esc(o.name)}</span></li>`) || `<li class="hl-more">${none}</li>`}</ol></div>`;
    };
    const avg = average(d.prices[s]);
    const seen = d.seen[s];
    const pile = (kind, n) => `<span class="hl-pile">${A.bricks(kind, Math.min(n, 10), { size: 's', decorative: true })}</span>`;
    const sealed = seen ? `${P.sym('pt-envopen', '0 0 48 34')}<span>${seen.lost ? `${bricks(seen.lost)} broke down, ${seen.booked} bought in advance` : 'Nothing broke down'}</span>` : `${P.sym('pt-env', '0 0 48 34')}<span>What will break down?</span>`;
    const body = shut ? `<p class="hl-shut ${missing ? 't-bad' : 't-good'}">${missing ? `${missing} × €${d.fee} for promises that were not kept` : 'All promises were kept'}</p>`
      : later ? `<p class="hl-later">🔒 Trading starts when the ${SLOTS[Math.max(0, s - 2)]} is closed</p>` // two parts are open at the same time, only the Night is alone
        : book('sell', 'For sale', 'no offers') + book('buy', 'Wanted', 'nobody asks');
    return `<section class="hl-col${shut ? ' is-shut' : now ? ' is-now' : later ? ' is-later' : ''}" data-key="co-${s}" aria-label="${SLOTS[s]}">
      <header class="sk-${s}">${P.skyArt(s)}<b>${SLOTS[s]}</b><small>${shut ? 'closed' : now ? 'closes next' : later ? 'opens later' : 'open'}</small></header>
      <div class="hl-need"><p class="${missing ? 't-bad' : 't-good'}"><b>${missing || '✓'}</b><span>${missing ? 'missing' : 'nothing missing'}</span>${pile('cracked', missing)}</p>
        <p class="${spare ? 't-spare' : ''}"><b>${spare || '–'}</b><span>${spare ? (shut ? 'not sold' : 'to spare') : 'nothing to spare'}</span>${pile('solar', spare)}</p></div>
      ${body}
      <p class="hl-avg">${avg !== null ? `Average deal: <b>€${avg}</b>` : later ? '' : 'No deals between players yet'}</p>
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
      cls: 'trade', icon: '🤝', title: 'The trading board', text: `${news}${gas}`,
      bar: P.bar(d.openedAt, d.gateAt, d.noClock ? `The gate of the ${SLOTS[s]} closes when the host says so · no clock now, but it counts` : `The gate of the ${SLOTS[s]} closes in`, d.gasShut ? null : d.gasAt),
      main: `${[0, 1, 2, 3].map((x) => column(d, x)).join('')}<aside class="hl-deals"><h3>Deals <b>${d.dealCount}</b></h3><p class="hl-active">✋ <b>${d.active} of ${d.people}</b> players joined in</p><ol class="is-pop">${deals}</ol></aside>`,
    });
  }

  // ───────────── The Full Cable: the cable ─────────────
  const SIDE = { E: 'East', W: 'West' };
  const CABLE_STEPS = ['Secret offers', 'Guardian buys', 'Power flows'];

  function cableText(d) {
    const o = d.outcome;
    if (d.stage === 'offer') return `${esc(d.why)} <b>That is ${bricks(d.need)} too much for the cable.</b>`;
    if (d.stage === 'buy') return `<b>${esc(d.duty.name)} buys help.</b> Always one helper in the West and one in the East, the cheapest first. ${d.risk ? 'Is one spare pair a good idea?' : 'The surprise is behind us.'}`;
    if (d.stage === 'lower') return '<b>“Too expensive!”</b> Everybody may lower the price once. Who does?';
    return o.trip ? `<b>The cable switched off.</b> ${bricks(o.actual)} too much, and only ${many(o.bought, 'pair')} of help.` : `<b>The cable holds.</b> ${bricks(o.actual)} too much, and ${many(o.bought, 'pair')} of help${o.spare ? `: ${o.spare} more than needed` : ''}.`;
  }

  /** Who has put a price in the envelope? On the side with too much power people use more or make less, on the other side the other way round. */
  function offers(d) {
    const side = (k) => {
      const l = d.sides.filter((x) => x.side === k);
      const n = l.filter((x) => d.ready.includes(x.id)).length;
      return `<div class="hl-half${k === d.from ? ' is-full' : ''}"><h3>${SIDE[k]} <b>${n}/${l.length}</b></h3><p>${k === d.from ? 'Use more power, or make less' : 'Use less power, or make more'}</p>
        <ul class="hl-list${l.length > 7 ? ' is-many' : ''}">${cut(lateFirst(l, (x) => d.ready.includes(x.id)), 9, (x) => `<li class="hl-tag${d.ready.includes(x.id) ? ' is-ok' : ''}" data-key="of-${esc(x.id)}">${meeple(x.role)}<b>${esc(x.name)}</b><i aria-label="${d.ready.includes(x.id) ? 'ready' : 'still writing'}">${d.ready.includes(x.id) ? '✉️' : '…'}</i></li>`)}</ul></div>`;
    };
    return `<div class="hl-halves">${side('W')}${side('E')}</div>`;
  }

  /** The open envelopes: every line is one pair, cheapest first. After the players comes the factory with its contract. */
  function market(d) {
    const o = d.outcome;
    const [west, east] = d.from === 'W' ? [d.down, d.up] : [d.up, d.down];
    const rows = [];
    for (let i = 0; i < Math.min(west.length, east.length); i++) rows.push({ w: west[i], e: east[i], price: west[i].price + east[i].price });
    const pairs = rows.filter((r) => r.price <= d.contract);
    const dear = rows.length - pairs.length;
    const want = o ? o.bought : d.wish || d.need;
    const show = pairs.slice(0, Math.max(6, Math.min(8, want + 1)));
    const cell = (x) => `<span class="hl-off">${meeple(x.role)}<b>${esc(x.name)}</b><em>€${x.price}</em></span>`;
    const extra = Math.max(0, want - pairs.length);
    const plan = want > d.need ? `${many(want, 'pair')}: ${d.need} + ${want - d.need} spare` : want < d.need ? `only ${want} of the ${many(d.need, 'pair')} needed` : many(want, 'pair');
    return `<h3>${o ? `${many(o.bought, 'pair')} for ${eur(o.cost)}` : d.stage === 'lower' ? `${many(d.need, 'pair')} needed` : `${esc(d.duty.name)} wants ${plan}`}</h3>
      <div class="hl-pairs${show.length > 5 ? ' is-many' : ''}"><div class="hl-pairs-h"><span>West</span><span>East</span><span>Pair</span></div>
      ${show.map((r, i) => `<div class="hl-pair${i < want ? ' is-in' : ''}" data-key="pr-${esc(r.w.id)}-${esc(r.e.id)}">${cell(r.w)}${cell(r.e)}<strong>€${r.price}</strong></div>`).join('')}
      ${pairs.length > show.length ? `<p class="hl-more">+ ${many(pairs.length - show.length, 'more pair', 'more pairs')}</p>` : ''}
      <div class="hl-pair is-factory${extra ? ' is-in' : ''}"><span class="hl-off"><i aria-hidden="true">🏭</i><b>The factory with a contract</b></span><span class="hl-off">${extra ? `<b>${many(extra, 'pair')}</b>` : ''}</span><strong>€${d.contract}</strong></div></div>
      ${dear && !o ? `<p class="hl-note">${many(dear, 'pair')} asked more than the factory: not sold.</p>` : ''}
      ${o ? `<p class="hl-note">Everybody pays this together: <b>€${o.fee} per person</b>.</p>` : ''}`;
  }

  function cable(pub) {
    const d = pub.day;
    if (!d) return '';
    const at = { offer: 0, buy: 1, lower: 1, test: 2 }[d.stage];
    const fact = (big, text) => `<p><b>${big}</b><span>${text}</span></p>`;
    return frame(pub, {
      cls: 'cable', icon: SLOT_ICON[d.slot], title: `${SLOTS[d.slot]}: ${SIDE[d.from]} ▸ ${SIDE[d.to]}`, text: cableText(d),
      steps: P.steps(CABLE_STEPS, at, 'is-big'), bar: barOf(d, d.stage === 'lower' ? 'Lower your price' : CABLE_STEPS[at]),
      main: `<section class="hl-map">${P.cable(d, { cls: 'is-big' })}
          <div class="hl-facts">${fact(d.need, `${d.need === 1 ? 'brick' : 'bricks'} too much in the forecast`)}${d.outcome ? fact(d.outcome.actual, d.outcome.actual > d.need ? 'came in the end: one more!' : 'came, exactly as forecast') : fact(d.risk ? `1 in ${Math.round(1 / d.risk)}` : 'No', d.risk ? 'chance that one more comes' : 'surprise can come any more')}${fact(`€${d.tripCost}`, 'lost by everybody when the cable switches off')}</div></section>
        <section class="hl-side" data-key="st-${d.stage}-${d.round}">${d.up ? market(d) : offers(d)}</section>`,
      foot: `<ol class="hl-rounds">${[0, 1, 2].map((i) => {
        const r = d.rounds[i];
        return `<li class="${i === d.round ? 'is-now' : ''}${r ? (r.trip ? ' is-bad' : ' is-ok') : ''}"><b>Round ${i + 1}</b><span>${r ? `${SLOT_ICON[r.slot]} ${r.bought} bought, ${r.actual} needed ${r.trip ? '🌑' : '✓'}` : i === d.round ? 'now' : 'later'}</span>${r ? `<em>${eur(r.cost)}</em>` : ''}</li>`;
      }).join('')}</ol>`,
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
    // names of the tips first, then the ones most people point at; everybody can be a suspect, so a big class shows only the first ones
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
      main: `<section class="hl-clues"><h3>What we know</h3>
          <ul>${playedRounds(pub).map((r) => `<li data-key="cl-${r.round}"><i aria-hidden="true">${SLOT_ICON[r.slot]}</i><span><b>${tricks(r.count)}</b>${r.dark === 'tricks' ? ': lights out!' : r.dark ? `. Lights out: ${GL.DARK[r.dark].title.toLowerCase()}` : r.count ? `, €${r.worth} each` : ''}</span></li>`).join('')}</ul>
          ${c.tips.map((t, i) => `<p class="hl-clue" data-key="ti-${i}"><b>👀 ${SLOT_ICON[t.slot]}</b> At least one of: ${esc(list(t.names))}</p>`).join('')}
          ${over ? `<p class="hl-clue is-end">${free ? `<b>${tricks(free)}</b> never found out.` : '<b>All tricks were found out.</b>'}${h.scandal ? ` <b>📰 And the Guardian took hush money!</b> That costs €${E.scandal}.` : ''}</p>` : ''}</section>
        <ul class="hl-board-s">${cut(suspects, 24, card)}</ul>`,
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
    el.innerHTML = `<div><i aria-hidden="true">🌑</i><b>LIGHTS OUT!</b><h2>${esc(D.title)}</h2><p>${esc(D.text(round, c && c.limit))}</p><em>Everybody loses €${c ? c.eur.loss : 100}</em>${c ? `<p>${round.count ? 'No dirty trick pays this round. ' : ''}Who bet on the dark earns €${c.eur.win}.</p>` : ''}</div>`;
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
  const SOUND = { trade: 'coin', 'assist-up': 'coin', 'assist-down': 'coin', restore: 'ding', caught: 'bell', trick: 'whoosh', tip: 'whoosh', weather: 'whoosh' };
  GL.host.events.on('ticker', (e) => {
    const pub = GL.hostState && GL.hostState.pub;
    if (!pub) return;
    if (e.kind === 'blackout' || e.kind === 'burst') {
      darkAfter(pub.phase === 'CLEARING' ? GL.host.pourMs() : 0, () => {
        const now = GL.hostState.pub;
        const last = now.cards && now.cards.rounds[now.cards.rounds.length - 1];
        const d = now.day;
        const own = e.kind === 'burst' ? { dark: 'cable', missing: d.outcome ? Math.max(1, d.outcome.actual - d.outcome.bought) : 1 } : { dark: 'power', missing: (d && d.dark) || 1 };
        dark(now, last && last.dark ? last : own);
      });
    } else if (SOUND[e.kind] && pub.level !== 'market') GL.sfx.play(SOUND[e.kind], { vol: 0.6 });
  });

  Object.assign(GL.host.stages, { LIVE: live, TRADE: trade, CABLE: cable, HUNT: hunt });
  Object.assign(GL.host, { gridStrip, dark, meter });
})();
