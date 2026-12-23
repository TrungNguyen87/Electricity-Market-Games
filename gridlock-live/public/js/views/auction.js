// "The Blind Auction" on the phone. Rules: server/auction.js. Everybody writes a number in secret, then all envelopes open together.
//
//   GL.views.auction = { household, producer, guardian }
//   GL.actions['auction:dial' {step, what} | 'auction:wind' {n} | 'auction:room' {n} | 'auction:write' | 'auction:back']
//   ctx.ui.draft = what this phone put on the dials: { price, car, wind, room }; null = not touched, then the numbers of the server count
//
// me.day.mine is the closed envelope, or null. The server hears every turn of a dial, so when the time is up it counts as it stands.
(function () {
  const GL = window.GL;
  const { esc, eur, signed } = GL;
  const A = GL.art;
  const P = GL.parts;
  const K = GL.kit;
  const bricks = P.bricks;
  const DAYS = ['Monday', 'Tuesday', 'Wednesday'];

  const card = (title, inner, cls = '') => A.panel(inner, { cls: `navy lv-card ${cls}`, title });
  const say = (icon, html, tone = '') => `<p class="lv-say ${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${html}</span></p>`;
  const row = (icon, text, value, tone = '') => `<li class="${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${text}</span><b>${value}</b></li>`;
  const plus = (n) => (Math.round(n) ? signed(n) : '€0');
  const money = (n) => A.coin(plus(n), { kind: n < 0 ? 'minus' : n > 0 ? 'plus' : 'plain', size: 'm' });
  const total = (text, n) => `<li class="is-total"><i></i><span>${text}</span><b>${money(n)}</b></li>`;
  const tag = (icon, small, big, text) => `<div class="lv-tag"><i aria-hidden="true">${icon}</i><span><small>${small}</small><b>${big}</b></span><p>${text}</p></div>`;

  function page(ctx, inner) {
    const { day } = ctx.pub;
    const names = day.round === 2 ? ['Write', 'Open', 'Wind'] : ['Write', 'Open'];
    const label = day.stage !== 'write' ? 'Look at the result' : day.stageEnd ? 'The envelopes open in' : 'No clock now: the host opens the envelopes';
    return `<div class="lvl lv-auction at-${day.stage}"><div class="lv-clock">${P.steps(names, ['write', 'open', 'wind'].indexOf(day.stage))}${P.bar(day.stageAt, day.stageEnd, label)}</div>${day.stage === 'write' ? P.fresh(ctx.pub) : ''}${inner}</div>`;
  }

  // ───────────── writing ─────────────
  /** What stands on the dials now: the taps on this phone, also those that are still on their way to the server. */
  function draft(ctx) {
    const key = `${ctx.pub.phaseStarted}:${ctx.pub.day.round}`;
    if (ctx.ui.key !== key) Object.assign(ctx.ui, { key, draft: null });
    return { ...ctx.me.day.start, ...(ctx.ui.draft || {}) };
  }
  const limits = (ctx, what) => {
    const me = ctx.me.day;
    return ctx.role === 'producer' ? [me.cost, me.max] : [0, what === 'car' ? me.car : me.worth];
  };

  function dial(ctx, what, label) {
    const v = draft(ctx)[what];
    const [lo, hi] = limits(ctx, what);
    const step = (d) => `<button type="button" data-act="auction:dial" data-what="${what}" data-step="${d}"${(d < 0 ? v <= lo : v >= hi) ? ' disabled' : ''} aria-label="${Math.abs(d)} euro ${d < 0 ? 'less' : 'more'}">${d < 0 ? '−' : '+'}${Math.abs(d)}</button>`;
    return `<div class="lv-wheel" role="group" aria-label="${label}">${step(-20)}${step(-5)}<output><small>${label}</small><b data-key="${what}${v}">€${v}</b></output>${step(5)}${step(20)}</div>`;
  }

  function hand(ctx, text) {
    const { day } = ctx.pub;
    const rest = day.people - day.ready.length;
    return `<button type="button" class="lv-go" data-act="auction:write" data-key="hand"><b>✉️ Close my envelope</b><span>${text}</span></button>
      <p class="lv-mute lv-center">${rest === day.people ? 'Nobody is ready yet.' : rest ? `${day.ready.length} of ${day.people} envelopes are closed.` : 'All other envelopes are closed.'}</p>`;
  }
  const closed = (ctx, big, text) => card('Your envelope is closed', `<div class="lv-sealed">${P.sym('pt-env', '0 0 48 34')}<p><b>${big}</b><span>${text}</span></p></div>
      <p class="lv-mute lv-center">${ctx.pub.day.people - ctx.pub.day.ready.length ? `Waiting for ${ctx.pub.day.people - ctx.pub.day.ready.length} more. Nobody can see your number, also not on the big screen.` : 'All envelopes are closed.'}</p>
      <button type="button" class="lv-link" data-act="auction:back" data-key="back">Open it and change my number</button>`);

  function homeWrite(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const d = draft(ctx);
    if (me.mine) return closed(ctx, `Dinner: €${me.mine.price}${me.car === null ? '' : ` · Car: €${me.mine.car}`}`, day.round ? 'You pay the price for everybody, and never more than your own number.' : `If you get a brick, you pay €${me.mine.price}.`);
    const last = me.evenings[me.evenings.length - 1];
    const past = last ? `<p class="lv-mute">${DAYS[last.round]}: you wrote <b>€${last.price}</b> and ${last.paid === null ? 'got <b>no dinner</b>.' : `paid <b>€${last.paid}</b>.`}</p>` : '';
    const math = day.round === 0
      ? `<div class="lv-math"><span><small>Worth to you</small><b>€${me.worth}</b></span><i>−</i><span><small>You pay</small><b>€${d.price}</b></span><i>=</i><span class="is-out"><small>For you</small><b>${plus(me.worth - d.price)}</b></span></div>`
      : say('⚖️', `You pay the price for everybody, and never more than <b>€${d.price}</b>. You want more certainty? Then write more.`);
    return card('Your dinner tonight', `${tag('🍲', 'It is worth to you', `€${me.worth}`, me.hungry ? `You missed dinner, so it is worth <b>€${me.hungry} more</b> to you now.` : 'This is your secret. Show it to nobody.')}
        ${past}<h3 class="lv-q">How much do you want to pay?</h3>${dial(ctx, 'price', 'You write')}${math}`)
      + (me.car === null ? '' : card('A second brick: your car', `${tag('🚗', 'It is worth to you', `€${me.car}`, 'Another brick, and another number.')}${dial(ctx, 'car', 'You write')}`))
      + hand(ctx, day.round ? 'Too low? Then somebody else gets the brick' : 'Too low, and somebody else gets the brick');
  }

  const RISK = ['no risk', 'goes wrong 1 time in 3', 'goes wrong 2 times in 3'];
  function producerWrite(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const d = draft(ctx);
    if (me.mine) return closed(ctx, `Gas: €${me.mine.price}${me.windMax === null ? '' : ` · Wind: ${bricks(me.mine.wind)}`}`, day.round ? 'You get the price for everybody, and never less than your own number.' : `For every brick that is sold you get €${me.mine.price}.`);
    const last = me.evenings[me.evenings.length - 1];
    const past = last ? `<p class="lv-mute">${DAYS[last.round]}: you asked <b>€${last.price}</b> and ${last.sold ? `sold <b>${bricks(last.sold)}</b> for €${last.each}${GL.each(last.sold)}` : 'sold <b>nothing</b>'}.</p>` : '';
    const math = day.round === 0
      ? `<div class="lv-math"><span><small>You get</small><b>€${d.price}</b></span><i>−</i><span><small>It costs you</small><b>€${me.cost}</b></span><i>=</i><span class="is-out"><small>Per brick</small><b>${plus(d.price - me.cost)}</b></span></div>`
      : say('⚖️', `You get the price for everybody, and never less than <b>€${d.price}</b>. You want more certainty? Then ask less.`);
    const wind = me.windMax === null ? '' : card('And your wind park', `<h3 class="lv-q">How many bricks of wind do you sell?</h3>
        <div class="lv-opts n3">${[0, 1, 2].map((n) => `<button type="button" class="lv-opt is-short${d.wind === n ? ' is-on' : ''}" data-act="auction:wind" data-n="${n}" data-key="wi${n}" aria-pressed="${d.wind === n}"><b>${n}</b><span class="rest">${RISK[n]}</span></button>`).join('')}</div>
        <p class="lv-mute">The wind brings you 0, 1 or 2 bricks, each with the same chance. Sold, and it does not come? You pay <b>€${day.eur.missing}</b> per brick. It comes, and you did not sell it? You get <b>€${day.eur.spare}</b>.</p>`);
    return card('Your gas plant', `${tag('🔥', 'One brick costs you', `€${me.cost}`, `${me.cold ? `Your plant is cold: <b>€${me.cold} more</b> than yesterday.` : 'This is your secret.'} You can make <b>${bricks(me.plant)}</b>.`)}
        ${past}<h3 class="lv-q">How much do you ask per brick?</h3>${dial(ctx, 'price', 'You ask')}${math}`)
      + wind + hand(ctx, 'Too expensive? Then somebody else sells');
  }

  const ROOM = ['low', 'middle', 'high'];
  function guardianWrite(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const d = draft(ctx);
    if (me.mine) return closed(ctx, `Room for ${bricks(me.rooms[me.mine.room])}`, `So many bricks may come in from ${esc(me.to)}, for €${day.eur.abroad} each.`);
    const last = me.evenings[me.evenings.length - 1];
    const past = last ? `<p class="lv-mute">${DAYS[last.round]}: you gave <b>${me.rooms[last.room]}</b>, and there was room for <b>${me.rooms[last.real]}</b>.</p>` : '';
    return card(`Your cable to ${esc(me.to)}`, `${me.windy ? say('🌬️', '<b>There is wind on your cable.</b> Wind cools it, so it can carry more. It will not be the low number.', 'good') : say('🌡️', '<b>There is no wind on your cable.</b> It gets warm, so it carries less. It will not be the high number.', 'bad')}
        ${past}<h3 class="lv-q">How many bricks may come in?</h3>
        <div class="lv-opts n3">${me.rooms.map((n, i) => `<button type="button" class="lv-opt is-short${d.room === i ? ' is-on' : ''}" data-act="auction:room" data-n="${i}" data-key="ro${i}" aria-pressed="${d.room === i}"><b>${n}</b><span class="rest">${ROOM[i]}</span></button>`).join('')}</div>
        ${say('🍲', `The homes want <b>${bricks(me.asked)}</b> so far, and all others offer <b>${me.offered}</b>. Power from abroad costs only €${day.eur.abroad}.`)}
        <p class="lv-mute">Too many for your cable: <b>€${day.eur.tooMany}</b> per brick, and everybody pays that together. Too few: more homes without dinner.</p>`)
      + hand(ctx, 'Then the power from abroad comes in');
  }

  // ───────────── open envelopes ─────────────
  const mini = (ctx) => {
    const { day } = ctx.pub;
    const r = day.rounds[day.round];
    return card(`${DAYS[day.round]}: all envelopes`, `${P.stairs(day, { me: ctx.me.id })}
      <p class="lv-mute lv-center">${r.deals ? `${bricks(r.deals)} sold${day.round ? ` for <b>€${r.price}</b>${GL.each(r.deals)}` : ''}. <b>${r.dinners} of ${day.homes}</b> homes have dinner.` : 'Nothing was sold: all prices were higher than all bids.'} ${ctx.role === 'guardian' ? 'The purple lines are your bricks.' : 'The white marks are you.'}</p>`);
  };
  /** How much better could it be? Euros that were left on the table, against the same envelopes of all the others. `why` = nothing sold or bought, and still no better number: what stood in the way? */
  function verdict(e, what, why = '') {
    if (e.lost === null) return '';
    const lost = Math.round(e.lost);
    if (lost >= 1) return `<p class="lv-verdict">The best was ${what}: <b>${eur(lost)}</b> more for you.</p>`;
    return why ? `<p class="lv-verdict">No other number was better for you tonight: ${why} So there was nothing to win.</p>` : '<p class="lv-verdict is-good">🎯 You could not do better tonight!</p>';
  }
  /** What a home has to beat for one more brick: the last home that is in, or the price of the next brick. */
  function tooDear({ bids, asks }, worth) {
    const last = bids.filter((b) => b.in).pop();
    const next = asks.find((s) => !s.in);
    return `dinner is worth ${eur(worth)} to you, and the ${next && (!last || next.price <= last.price) ? `next brick cost ${eur(next.price)}` : `last brick went to a home that wrote ${eur(last.price)}`}.`;
  }
  /** The same for a producer: the last seller who is in, or what the next home wants to pay. */
  function tooCheap({ bids, asks }, cost) {
    const last = asks.filter((s) => s.in).pop();
    const next = bids.find((b) => !b.in);
    return `one brick costs you ${eur(cost)}, and the ${next && (!last || next.price >= last.price) ? `next home wrote ${eur(next.price)}` : `last seller asked ${eur(last.price)}`}.`;
  }

  function homeOpen(ctx) {
    const { day } = ctx.pub;
    const e = ctx.me.day.evenings[day.round];
    const one = day.round > 0;
    const r = day.rounds[day.round];
    const none = (wrote) => (!one || r.price === null ? '' : wrote >= r.price ? ', but there was no brick left for that price' : `, the price was €${r.price}`); // the first home that is too late makes the price
    const line = (icon, name, worth, wrote, paid) => (paid === null ? row(icon, `No ${name}: you wrote €${wrote}${none(wrote)}`, '€0', 'bad')
      : row(icon, `${name[0].toUpperCase()}${name.slice(1)}: worth €${worth}, you pay €${paid}${one && wrote > paid ? ` (you wrote €${wrote})` : ''}`, plus(worth - paid), 'good'));
    const both = e.car ? `dinner €${e.best.price}, car €${e.best.car}` : `€${e.best.price}`;
    const tomorrow = e.paid === null && day.round < 2 ? say('🥪', `A sandwich tonight. Tomorrow you are hungry: then dinner is worth <b>€${day.eur.hungry} more</b> to you.`, 'bad') : '';
    return card(e.paid === null ? 'No dinner tonight' : 'You have dinner!', `<ul class="lv-rows">${line('🍲', 'dinner', e.worth, e.price, e.paid)}${e.car ? line('🚗', 'car', e.car.worth, e.car.price, e.car.paid) : ''}${e.car ? total('Together', e.eur) : ''}</ul>
        ${e.auto ? say('⏰', 'You did not write anything, so the number on your phone counted.', 'bad') : ''}${verdict(e, both, e.paid === null ? tooDear(day.lists, e.worth) : '')}${tomorrow}${K.moneyNote()}`)
      + mini(ctx);
  }

  /** The evening with the wind: a good plan can have bad luck. So the plan is compared with all kinds of wind, and not only with the wind that came. */
  function gamble(e) {
    const lost = Math.round(e.lost);
    const luck = e.wind.sold > e.wind.came ? '🍃 Bad luck with the wind! ' : '';
    return lost < 1 ? `<p class="lv-verdict is-good">${luck || '🎯 '}Your plan was good: over all kinds of wind, no other plan brings more.</p>`
      : `<p class="lv-verdict">${luck}Over all kinds of wind, €${e.best.price} and ${bricks(e.best.wind)} of wind brings you on average <b>${eur(lost)}</b> more.</p>`;
  }

  /** The wind that came is luck, and the points do not look at luck. So under this bill stands another sentence than under all other bills. */
  const windNote = '<p class="cm-moneynote">These euros come from the wind of today. Your <b>points</b> look at all kinds of wind, so bad luck costs you no points.</p>';

  function producerOpen(ctx) {
    const { day } = ctx.pub;
    const e = ctx.me.day.evenings[day.round];
    const r = day.rounds[day.round];
    const w = e.wind;
    const gas = e.sold * (e.each - e.cost);
    const blown = w && w.came !== undefined;
    const rows = [e.sold ? row('🔥', `${bricks(e.sold)} of gas sold: <span class="nb">${e.sold} × (€${e.each} − €${e.cost})</span>`, plus(gas), gas > 0 ? 'good' : '') : row('🧊', `No gas sold: you asked €${e.price}${!day.round || r.price === null ? '' : e.price <= r.price ? ', but nobody wanted one more brick for that price' : `, the price was €${r.price}`}`, '€0', 'bad')];
    if (w) rows.push(row('💨', w.sold ? `${bricks(w.sold)} of wind sold for €${r.price}${GL.each(w.sold)}` : 'No wind sold', w.sold ? `+${eur(w.sold * r.price)}` : '€0', w.sold ? 'good' : ''));
    if (blown) {
      const gap = w.came - w.sold;
      const work = w.came ? row('🌬️', `The wind brought ${bricks(w.came)}. ${w.came === 1 ? 'It costs' : 'They cost'} you €${GL.COST.wind}${GL.each(w.came)}`, `−${eur(w.came * GL.COST.wind)}`) : '';
      if (work) rows.push(work);
      rows.push(gap < 0 ? row('⚠️', `${work ? '' : 'The wind brought nothing: '}${bricks(-gap)} missing, €${day.eur.missing}${GL.each(-gap)}`, `−${eur(-gap * day.eur.missing)}`, 'bad') : gap ? row('🔋', `${bricks(gap)} left, €${day.eur.spare}${GL.each(gap)}`, `+${eur(gap * day.eur.spare)}`, 'good') : row('🎯', w.sold ? 'Exactly what you sold' : 'No wind, and you sold none', '✓', 'good'));
    }
    const sum = blown ? e.eur : gas + (w ? w.sold * (r.price || 0) : 0);
    const title = day.stage === 'wind' ? (w.sold > w.came ? 'Too little wind!' : 'The wind has blown') : e.sold ? 'Your plant is running' : 'Your plant stands still';
    const cold = !e.sold && day.round < 2 ? say('🥶', `Your plant gets cold. Tomorrow every brick costs you <b>€${day.eur.cold} more</b>.`, 'bad') : '';
    const wait = w && !blown ? say('🌬️', w.sold ? `You sold <b>${bricks(w.sold)}</b> of wind that is not there yet. Now wait for the weather.` : 'You sold no wind, so nothing can go wrong for you.') : '';
    return card(title, `<ul class="lv-rows">${rows.join('')}${rows.length > 1 ? total(blown ? 'Together' : 'So far', sum) : ''}</ul>
        ${e.auto ? say('⏰', 'You did not write anything, so the number on your phone counted.', 'bad') : ''}${wait}${!e.best ? '' : w ? gamble(e) : verdict(e, `€${e.best.price}`, e.sold ? '' : tooCheap(day.lists, e.cost))}${cold}${!w ? K.moneyNote() : blown ? windNote : ''}`)
      + mini(ctx);
  }

  function guardianOpen(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const e = me.evenings[day.round];
    const [gave, real] = [me.rooms[e.room], me.rooms[e.real]];
    const text = e.over ? `💥 ${bricks(e.over)} too many. That costs all of you ${eur(e.over * day.eur.tooMany)} together.` : !e.off ? '🎯 Exactly right!' : gave > real ? `You were lucky: you gave ${bricks(gave - real)} too many, but nobody used ${gave - real === 1 ? 'it' : 'them'}.` : `Your cable was safe, but there was room for ${real - gave} more ${real - gave === 1 ? 'brick' : 'bricks'}.`;
    return card(`Your cable to ${esc(me.to)}`, `<ul class="lv-rows">${row('🔓', 'You gave room for', bricks(gave))}${row(e.windy ? '🌬️' : '🌡️', 'Your cable could carry', bricks(real), e.off ? 'bad' : 'good')}${row('🔌', 'Came in from abroad', bricks(e.used))}</ul><p class="lv-verdict ${e.off || e.over ? '' : 'is-good'}">${text}</p>${e.auto ? say('⏰', 'You did not choose, so the middle number counted.', 'bad') : ''}`)
      + mini(ctx);
  }

  /** On the third evening everybody waits for the wind, also who has no wind park. */
  function wind(ctx) {
    const { day } = ctx.pub;
    if (day.stage !== 'wind' || ctx.role === 'producer') return '';
    const w = day.rounds[2].wind;
    return card('The wind has blown', say(w ? '💨' : '🍃', `Every wind park made <b>${bricks(w)}</b>. Producers who sold more than that have to buy the rest, for €${day.eur.missing} per brick. ${ctx.role === 'household' ? 'Your bricks are safe: a sale is a promise.' : ''}`));
  }

  const view = (write, open) => (ctx) => page(ctx, ctx.pub.day.stage === 'write' ? write(ctx) : wind(ctx) + open(ctx));

  // ───────────── actions ─────────────
  const act = (GL.actions = GL.actions || {});
  const send = (ctx, m, sound, buzz) => {
    ctx.send({ t: 'act', ...m });
    ctx.sfx.play(sound);
    ctx.fx.haptic(buzz);
    return false; // the answer of the server draws it
  };
  const put = (ctx, x) => {
    ctx.ui.draft = { ...draft(ctx), ...x };
    ctx.send({ t: 'act', kind: 'dial', ...ctx.ui.draft });
    ctx.sfx.play('click');
    ctx.fx.haptic('tap');
  };
  act['auction:dial'] = (d, ctx) => {
    const [lo, hi] = limits(ctx, d.what);
    put(ctx, { [d.what]: Math.max(lo, Math.min(hi, draft(ctx)[d.what] + Number(d.step))) });
  };
  act['auction:wind'] = (d, ctx) => put(ctx, { wind: Number(d.n) });
  act['auction:room'] = (d, ctx) => put(ctx, { room: Number(d.n) });
  act['auction:write'] = (d, ctx) => send(ctx, { kind: 'write', ...draft(ctx) }, 'clack', 'clack');
  act['auction:back'] = (d, ctx) => send(ctx, { kind: 'back' }, 'click', 'tap');

  GL.views.auction = { household: view(homeWrite, homeOpen), producer: view(producerWrite, producerOpen), guardian: view(guardianWrite, guardianOpen) };
})();
