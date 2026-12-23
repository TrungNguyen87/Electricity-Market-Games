// "The Fix-It Shop" on the phone. Rules: server/trade.js. Non-stop trading until the gate of a part of the day closes.
//
//   GL.views.trade = { household, producer, guardian }
//   GL.actions['trade:slot' {slot} | 'trade:take' {slot, side, price} | 'trade:offer' {slot, side, price} | 'trade:cancel' {id} | 'trade:gas' {slot}]
//   ctx.ui.sel = the part of the day that is on the counter (default: the one that closes next)
//   ctx.ui.jumped = when the next part came on the counter by itself, ctx.ui.now = { buy, sell }: the last price on the big buttons and when it
//                   got worse. A tap that was on its way to the old price does not count (see `late`)
//
// pub.day = the board that everybody sees, me.day = my own bricks. Whether something is allowed always comes from the server:
// me.day.slots[s].whyBuy / whySell (take a price now) and whyAsk / whyOffer (put up a price and wait), null = allowed.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const A = GL.art;
  const P = GL.parts;
  const K = GL.kit;
  const bricks = P.bricks;
  const PRICES = [20, 40, 60, 80, 100];
  const FACE = { HOUSEHOLD: '🏠', PRODUCER: '⚡', GUARDIAN: '👮', SHOP: '🤖' };

  const card = (title, inner, cls = '') => A.panel(inner, { cls: `navy lv-card ${cls}`, title });
  const say = (icon, html, tone = '') => `<p class="lv-say ${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${html}</span></p>`;

  /** The part of the day on the counter. When its gate closes, the next one takes its place. */
  function selected(ctx) {
    const { day } = ctx.pub;
    const s = ctx.ui.sel;
    if (s >= day.open && s <= day.last) return s;
    if (s < day.open) ctx.ui.jumped = Date.now();
    return (ctx.ui.sel = Math.min(3, day.open));
  }
  // the first forecast of the Afternoon and the Evening can still change until the part before them has closed
  const unsure = (day, s) => s > 1 && s > day.open;

  // ───────────── the gate and the four parts of the day ─────────────
  function gate(ctx, role) {
    const { day } = ctx.pub;
    const s = Math.min(3, day.open);
    const text = day.noClock ? 'No clock: the host closes the gate' : `🚪 ${SLOTS[s]} closes in`;
    return `<div class="lv-clock">${P.bar(day.openedAt, day.gateAt, text, role === 'producer' && !day.gasShut ? day.gasAt : null)}</div>${P.fresh(ctx.pub)}`;
  }

  const strip = (ctx, sel, tile) => P.days((s) => {
    const { day } = ctx.pub;
    if (s < day.open) return { cls: 'is-done', ...tile(s, 'closed') };
    if (s > day.last) return { cls: 'is-later', ...tile(s, 'later') };
    return { cls: s === sel ? 'is-sel' : '', act: 'trade:slot', ...tile(s, 'open') };
  });

  function news(ctx, sel) {
    const n = ctx.pub.day.news;
    if (!n || n.slot !== sel) return '';
    const mine = n.lines.find((x) => x.id === ctx.me.id);
    if (mine) return say('📰', `<b>New forecast.</b> ${mine.icon} ${esc(mine.text)}: ${bricks(Math.abs(mine.change))} ${mine.change > 0 ? 'more' : 'less'} than you thought.`, mine.change > 0 ? 'good' : 'bad');
    const less = n.lines.filter((x) => x.change < 0).length;
    const more = n.lines.length - less;
    return say('📰', `<b>New forecast for the ${SLOTS[sel]}.</b> ${[less ? `${less} ${less === 1 ? 'producer makes' : 'producers make'} less` : '', more ? `${more} ${more === 1 ? 'makes' : 'make'} more` : ''].filter(Boolean).join(', ')}.`);
  }

  // ───────────── the counter: take a price now, or put up your own price and wait ─────────────
  /** Best counter-offer on the board that is not mine; for buyers the robot shop is always there. */
  function best(ctx, s, side) {
    const { day } = ctx.pub;
    const list = day.orders.filter((o) => o.slot === s && o.side !== side && o.pid !== ctx.me.id);
    const top = list.reduce((b, o) => (!b || (side === 'buy' ? o.price < b.price : o.price > b.price) ? o : b), null);
    return top || (side === 'buy' ? { role: 'SHOP', name: 'Robot shop', price: day.shop } : null);
  }

  /** Remember when the price on a big button got worse for me: somebody was faster, or took the card back. */
  function watch(ui, s, side, price) {
    const all = ui.now || (ui.now = {});
    const was = all[side];
    if (was && was.slot === s && was.price === price) return;
    const worse = !!was && was.slot === s && (side === 'buy' ? price > was.price : price < was.price);
    all[side] = { slot: s, price, at: worse ? Date.now() : 0 };
  }

  /** o = { title, wait, floor, worth }: worth = what one brick is worth to me, so the button is green or red. */
  function counter(ctx, s, side, o = {}) {
    const my = ctx.me.day.slots[s];
    const buy = side === 'buy';
    const b = best(ctx, s, side);
    watch(ctx.ui, s, side, b ? b.price : 0);
    const why = buy ? my.whyBuy : my.whySell;
    const whyWait = buy ? my.whyAsk : my.whyOffer;
    const dear = b && (o.worth == null ? b.role === 'SHOP' : b.price > o.worth);
    const verdict = o.worth == null || !b ? '' : dear ? ': more than it is worth' : b.price < o.worth ? ': less than it is worth' : ': exactly what it is worth';
    const now = b
      ? `<button type="button" class="lv-go ${dear ? 'is-shop' : ''}" data-act="trade:take" data-slot="${s}" data-side="${side}" data-price="${b.price}" data-key="take-${side}"${why ? ' disabled' : ''}><b>${buy ? 'Buy' : 'Sell'} now: €${b.price}</b><span>${why ? esc(why) : `${buy ? 'from' : 'to'} ${FACE[b.role]} ${esc(b.name)}${verdict}`}</span></button>`
      : `<p class="lv-none">${why ? esc(why) : 'Nobody asks for a brick now.'}</p>`;
    // all my bricks are on the board already? Then the small buttons sleep, and the line above them says why
    const cards = ctx.me.day.mine.filter((x) => x.slot === s && x.side === side).length;
    const taken = !whyWait || why ? '' : cards ? `Your ${cards > 1 ? 'cards are' : 'card is'} on the board already. Another price? Tap on ${cards > 1 ? 'one of them' : 'it'} below to take it back.` : `${esc(whyWait)}.`;
    // a price that somebody already accepts would be a deal at once: that is the button above
    const tags = PRICES.filter((p) => (buy ? p < b.price : !b || p > b.price) && (!o.floor || p >= o.floor));
    const list = !tags.length ? '' : `<p class="lv-mute">${taken ? taken : b ? o.wait || (buy ? 'Or ask for your own price, and wait:' : 'Or set your own price, and wait:') : 'Set your own price, and wait:'}</p>
      <div class="lv-prices" role="group" aria-label="${buy ? 'Ask for a brick for' : 'Offer a brick for'}">${tags.map((p) => `<button type="button" data-act="trade:offer" data-slot="${s}" data-side="${side}" data-price="${p}" data-key="${side}${p}"${whyWait ? ' disabled' : ''}>€${p}</button>`).join('')}</div>`;
    return `<div class="lv-counter k-${side}">${o.title ? `<h3 class="lv-side">${o.title}</h3>` : ''}${now}${list}</div>`;
  }

  /** What is on the board for this part of the day. My own cards can be taken away with one tap. */
  function board(ctx, s) {
    const { day } = ctx.pub;
    const of = (side) => day.orders.filter((o) => o.slot === s && o.side === side).sort((a, b) => (side === 'sell' ? a.price - b.price : b.price - a.price) || a.id - b.id);
    const line = (o) => (o.pid === ctx.me.id
      ? `<li><button type="button" class="lv-order is-mine" data-act="trade:cancel" data-id="${o.id}" data-key="or${o.id}" aria-label="Take back your card of €${o.price}"><span>yours</span><b>€${o.price}</b><i aria-hidden="true">✕</i></button></li>`
      : `<li class="lv-order" data-key="or${o.id}"><span>${FACE[o.role]} ${esc(o.name)}</span><b>€${o.price}</b></li>`);
    const col = (title, list, empty) => `<div><h3>${title}</h3><ul>${list.slice(0, 5).map(line).join('') || `<li class="lv-order is-empty">${empty}</li>`}</ul>${list.length > 5 ? `<p class="lv-mute">and ${list.length - 5} more</p>` : ''}</div>`;
    const deals = day.prices[s];
    return card(`Board for the ${SLOTS[s]}`, `<div class="lv-board">${col('For sale', of('sell'), `🤖 shop €${day.shop}`)}${col('Wanted', of('buy'), 'nobody')}</div>
      <p class="lv-deals">${deals.length ? `<span>Last deals</span>${deals.slice(-6).map((p) => `<b>€${p}</b>`).join('')}` : '<span>No deals yet</span>'}</p>`);
  }

  // ───────────── producer: repair the promise ─────────────
  function producer(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const sel = selected(ctx);
    const t = me.slots[sel];
    const head = strip(ctx, sel, (s, st) => {
      const x = me.slots[s];
      if (st === 'closed') return { bottom: x.missing ? `−${eur(x.missing * day.fee)}` : 'kept ✓', aria: `${SLOTS[s]} is closed` };
      const q = st === 'later' || unsure(day, s) ? '?' : '';
      return { bottom: x.pos < 0 ? `${-x.pos} missing${q}` : x.pos > 0 ? `${x.pos} spare${q}` : `✓${q}`, aria: `${SLOTS[s]}: ${x.pos < 0 ? `${-x.pos} missing` : x.pos > 0 ? `${x.pos} spare` : 'promise kept'}` };
    });
    const made = day.promise + t.delta;
    const cube = (kind, n, o) => (n > 0 ? A.bricks(kind, n, { size: 's', decorative: true, ...o }) : '');
    const full = Math.max(0, Math.min(day.promise, made - t.sold)); // sold bricks have left the yard
    const picture = `<div class="lv-bricks" role="img" aria-label="Promised ${day.promise}, you have ${day.promise + t.pos}">${cube('wind', full)}${cube('battery', t.bought)}${cube('gas', t.gas)}${cube('cracked', Math.max(0, -t.pos))}${t.pos > 0 ? `<span class="lv-extra">${cube('solar', t.pos, { glow: true })}</span>` : ''}</div>`;
    const title = t.pos < 0 ? `<b class="t-bad">${bricks(-t.pos)} missing</b>` : t.pos > 0 ? `<b class="t-warn">${bricks(t.pos)} spare</b>` : '<b class="t-good">Promise kept ✓</b>';
    const past = [t.bought ? `${t.bought} bought (−${eur(t.buyEur)})` : '', t.sold ? `${t.sold} sold (+${eur(t.sellEur)})` : '', t.gas ? `${t.gas} own gas (−${eur(t.gas * day.gas)})` : ''].filter(Boolean).join(', ');
    const status = `<div class="lv-promise"><p><span>${title}</span><span>Promised <b>${day.promise}</b></span></p>${picture}<p class="lv-mute">So far: ${past || 'nothing bought or sold'}.</p></div>`;
    const later = unsure(day, sel) ? say('🌦️', `This forecast can still change when the ${SLOTS[sel - 1]} closes. Early is cheap, but not sure.`) : '';
    let act;
    if (t.pos < 0) {
      const shut = day.gasShut && sel === day.open;
      const gas = t.gasLeft > 0
        ? `<button type="button" class="lv-go is-gas" data-act="trade:gas" data-slot="${sel}" data-key="gas"><b>Own gas: €${day.gas}</b><span>you can make ${t.gasLeft} more${day.gasAt && sel === day.open ? `, start within <em data-count="${day.gasAt}"></em>` : ''}</span></button>`
        : `<p class="lv-none">🔥 ${shut ? 'Too late for own gas: a plant needs time to start.' : 'Your gas plant is at full power.'}</p>`;
      act = `${counter(ctx, sel, 'buy')}${gas}<p class="lv-mute">Still missing when the gate closes: <b>€${day.fee}</b> per brick.</p>`;
    } else if (t.pos > 0) act = `${counter(ctx, sel, 'sell')}<p class="lv-mute">What you do not sell is worth nothing when the gate closes.</p>`;
    else act = `${say('✅', 'Nothing to repair here. Look at the other parts of the day.', 'good')}${t.gasLeft > 0 && !t.whyOffer ? counter(ctx, sel, 'sell', { floor: day.gas, wait: `Or make an extra gas brick (€${day.gas}) and sell it for:` }) : ''}`;
    const cost = Math.round(ctx.me.ledger.da - ctx.me.net); // everything except yesterday's sale
    const note = K.moneyNote(`Your repairs ${cost < 0 ? `brought <b>${eur(-cost)}</b>` : `cost <b>${eur(cost)}</b>`} so far. `);
    return `<div class="lvl lv-trade">${gate(ctx, 'producer')}${head}${news(ctx, sel)}${card(SLOTS[sel], status + later + act + note)}${board(ctx, sel)}</div>`;
  }

  // ───────────── home: a battery that buys cheap and sells later ─────────────
  const cells = (n) => `<span class="lv-cells" role="img" aria-label="Battery ${n} of 2">${[0, 1].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

  function household(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const sel = selected(ctx);
    const head = strip(ctx, sel, (s) => ({ bottom: `🔋 ${me.battery[s]}/2`, aria: `${SLOTS[s]}: battery ${me.battery[s]} of 2` }));
    const level = me.battery[sel];
    const status = `<div class="lv-bat">${cells(level)}<p><b>${bricks(level)} in your battery</b><span>after the ${SLOTS[sel]}</span></p>${A.coin(me.eur ? signed(me.eur) : '€0', { kind: me.eur > 0 ? 'plus' : me.eur < 0 ? 'minus' : 'plain', size: 'm' })}</div>`;
    const tip = sel === 3 ? say('🌆', level ? `Last part of the day. Sell for more than €${day.brickLeft}, or keep it for €${day.brickLeft}.` : `Last part of the day. A brick that you buy now and do not sell is worth only €${day.brickLeft} tonight.`)
      : me.deals ? '' : say('💡', 'Buy when a brick is cheap. Sell it in a later part of the day for more.');
    // the tip comes and goes, so it stands below the buttons: then they stay where they are
    return `<div class="lvl lv-trade">${gate(ctx, 'household')}${head}${news(ctx, sel)}${card(SLOTS[sel], `${status}<div class="lv-two">${counter(ctx, sel, 'buy', { title: 'BUY', wait: 'Or ask and wait:', ...(sel === 3 ? { worth: day.brickLeft } : {}) })}${counter(ctx, sel, 'sell', { title: 'SELL', wait: 'Or offer and wait:' })}</div>${tip}
      ${sel === 3 ? '' : `<p class="lv-mute">A brick that is still in your battery at the end of the day is worth €${day.brickLeft}.</p>`}${K.moneyNote()}`)}${board(ctx, sel)}</div>`;
  }

  // ───────────── Guardian: emergency bricks against the sealed envelopes ─────────────
  function guardian(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const sel = selected(ctx);
    const t = me.slots[sel];
    const head = strip(ctx, sel, (s) => {
      const x = day.seen[s];
      return x ? { bottom: x.needed ? `−${eur(x.needed * me.emergency)}` : `lost ${x.lost} ✓`, aria: `${SLOTS[s]}: ${x.lost} lost, ${x.booked} booked` } : { bottom: `🚨 ${me.booked[s]}`, aria: `${SLOTS[s]}: ${me.booked[s]} emergency bricks` };
    });
    const mineToo = me.shifts.includes(sel);
    const worth = Math.round(t.chance * me.emergency);
    const pct = Math.round(t.chance * 100);
    const nth = ['first', 'second', 'third'][me.booked[sel]];
    const envs = `<div class="lv-envs"><span class="lv-env-row" aria-hidden="true">${[0, 1, 2, 3].map((s) => (day.seen[s] ? `<span>${P.sym('pt-envopen', '0 0 48 34')}<b>${day.seen[s].lost}</b></span>` : `<span class="${s === sel ? 'is-sel' : ''}">${P.sym('pt-env', '0 0 48 34')}</span>`)).join('')}</span>
      <p>${day.envelopes.length > 1 ? `One envelope for every part of the day: how many bricks fail? Still closed: <b>${day.envelopes.join(', ')}</b>. Nobody knows which is which.` : `Only one envelope is still closed. So you know what is in it: <b>${day.envelopes[0] ? bricks(day.envelopes[0]) : 'no brick'}</b> will fail in the ${SLOTS[3]}.`}</p></div>`;
    const math = nth
      ? `<div class="lv-math"><span><small>Chance that you need a ${nth} brick</small><b>${pct}%</b></span><i aria-hidden="true">×</i><span><small>Price at the last minute</small><b>€${me.emergency}</b></span><i aria-hidden="true">=</i><span class="is-out"><small>So it is worth</small><b>€${worth}</b></span></div>`
      : say('✅', 'Three is the most that can fail. You are ready for everything.', 'good');
    const who = mineToo ? '' : say('👮', `Another Guardian looks after the ${SLOTS[sel]}. ${me.shifts.length ? `Your parts: ${me.shifts.map((s) => SLOTS[s]).join(' and ')}.` : ''}`);
    return `<div class="lvl lv-trade">${gate(ctx, 'guardian')}${head}${news(ctx, sel)}${card(SLOTS[sel], `${who}${envs}${math}${nth && mineToo ? `${counter(ctx, sel, 'buy', { worth })}<p class="lv-mute">Pay less than it is worth, then you win on average.</p>` : ''}${K.moneyNote(`You spent <b>${eur(Math.round(-ctx.me.net))}</b> on safety so far. `)}`)}${board(ctx, sel)}</div>`;
  }

  // ───────────── actions ─────────────
  const act = (GL.actions = GL.actions || {});
  const LOOK_MS = 700; // so long somebody needs to see that a button changed, and to stop a finger that is on its way
  /** Is this tap meant for a price, or a part of the day, that has just gone? Then it does not count, and the phone tells why. */
  function late(ctx, side) {
    const { jumped, now } = ctx.ui;
    const at = side && now && now[side] ? now[side].at : 0;
    const why = Date.now() - jumped < LOOK_MS ? 'The next part of the day is here. Look again.' : Date.now() - at < LOOK_MS ? 'The price just changed. Look again.' : '';
    if (why) ctx.toast(why);
    return !!why;
  }
  const send = (ctx, m, sound, buzz) => {
    ctx.send({ t: 'act', ...m });
    ctx.sfx.play(sound);
    ctx.fx.haptic(buzz);
    return false; // the server's answer draws it
  };
  act['trade:slot'] = (d, ctx) => {
    ctx.ui.sel = Number(d.slot);
    ctx.sfx.play('click');
  };
  act['trade:take'] = (d, ctx) => !late(ctx, d.side) && send(ctx, { kind: 'take', slot: Number(d.slot), side: d.side, price: Number(d.price) }, 'coin', 'coin');
  act['trade:offer'] = (d, ctx) => !late(ctx) && send(ctx, { kind: 'offer', slot: Number(d.slot), side: d.side, price: Number(d.price) }, 'clack', 'tap');
  act['trade:cancel'] = (d, ctx) => send(ctx, { kind: 'cancel', id: Number(d.id) }, 'click', 'tap');
  act['trade:gas'] = (d, ctx) => !late(ctx) && send(ctx, { kind: 'gas', slot: Number(d.slot) }, 'zap', 'clack');

  GL.views.trade = { household, producer, guardian };
})();
