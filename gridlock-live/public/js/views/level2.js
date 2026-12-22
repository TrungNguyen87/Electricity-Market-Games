// Level 2, "The Broken Promise", on the phone. Rules: server/level2.js. Three steps for every part of the day:
//   own   producers choose in secret how much they repair themselves     help   the Guardian calls, homes join for a price     bill
//
//   GL.views.level2 = { household, producer, guardian }
//   GL.actions['l2:choose' {n} | 'l2:help' | 'l2:price']
//
// pub.day is what everybody may see, me.day is only for this player. No number is made up here: what a choice costs comes from
// day.unit and day.price, what the other choices would have cost comes from the bill of the server (options, best).
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const A = GL.art;
  const P = GL.parts;
  const K = GL.kit;
  const bricks = P.bricks;
  const STEP = { own: 0, help: 1, bill: 2 };

  // ───────────── the same for every role: where are we, and what is wrong? ─────────────
  function strip(day) {
    return P.days((s) => {
      const d = day.days.find((x) => x.slot === s);
      if (s === day.slot) return { cls: 'is-now', bottom: day.stage === 'bill' ? (d.dir ? eur(d.price) : '✓') : 'now' };
      if (!d) return { cls: 'is-later', bottom: '…' };
      return { cls: 'is-done', bottom: d.dir ? eur(d.price) : '✓', badge: d.dark ? '🌑' : d.emergency ? '🚨' : '', aria: `${SLOTS[s]}: help price ${eur(d.price)}` };
    });
  }

  function head(day) {
    const labels = day.practice
      ? { own: 'Practice round: take your time', help: 'Practice round: no clock', bill: 'Practice round: the host goes on' }
      : { own: 'Producers choose', help: 'Help is wanted', bill: day.slot < 3 ? `Next: ${SLOTS[day.slot + 1]}` : 'Next: your result' };
    return `${strip(day)}
      <div class="lv-clock">${P.steps(['Producers', 'Help', 'Bill'], STEP[day.stage])}${P.bar(day.stageAt, day.stageEnd, labels[day.stage])}</div>`;
  }

  /** The country: the needle, how many bricks are wrong, and one place for every brick. */
  function country(day) {
    if (day.stage === 'bill') return '';
    const gap = day.gap;
    const word = day.dir < 0 ? 'missing' : 'too many';
    const text = !day.dir ? 'Everything fits' : gap ? `${bricks(gap)} ${word}` : 'Solved!';
    const sub = !day.dir ? 'The surprises cancel each other out.' : day.stage === 'own' ? `In the whole country in the ${SLOTS[day.slot]}.` : `${day.started} by producers, ${day.helps.length} by homes${day.emergency ? `, ${day.emergency} emergency` : ''}.`;
    return `<section class="lv-country is-${!gap ? 'ok' : day.dir < 0 ? 'short' : 'long'}" aria-label="The country">${P.hzDial(day, 118)}<div class="lv-country-t"><b role="status" aria-live="polite">${text}</b><span>${sub}</span>${day.dir ? P.tray(day, 'xs', 27) : ''}</div></section>`;
  }

  const card = (title, inner, cls = '') => A.panel(inner, { cls: `navy lv-card ${cls}`, title });
  const say = (icon, html, tone = '') => `<p class="lv-say ${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${html}</span></p>`;
  const row = (icon, text, value, tone = '') => `<li class="${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${text}</span><b>${value}</b></li>`;
  const money = (n, size = 'm') => A.coin(n ? signed(n) : '€0', { kind: n < 0 ? 'minus' : n > 0 ? 'plus' : 'plain', size });
  const page = (day, inner) => `<div class="lvl lv2 at-${day.stage}">${head(day)}${country(day)}${inner}</div>`;
  const calm = '<p class="lv-big-t">🟢 Nothing to repair</p><p class="lv-mute">One producer made more, another one made less. Together it fits exactly.</p>';

  // ───────────── producer ─────────────
  /** My promise and what I really make, as bricks. */
  function promise(pub, d, what) {
    const { perSlot: p, price } = pub.promise;
    const made = p + d;
    const cubes = (kind, n, o) => (n > 0 ? A.bricks(kind, n, { size: 's', decorative: true, ...o }) : '');
    return `<div class="lv-promise"><p><span>Promised <b>${p}</b> <small>for €${price} each</small></span><span>You make <b class="${d ? (d < 0 ? 't-bad' : 't-warn') : 't-good'}">${made}</b></span></p>
      <div class="lv-bricks" role="img" aria-label="${made} of ${p} bricks">${cubes('wind', Math.min(p, made))}${cubes('cracked', Math.max(0, -d), { cls: 'calm' })}${d > 0 ? `<span class="lv-extra">${cubes('solar', d, { glow: true })}</span>` : ''}</div>${what}</div>`;
  }

  /** What does it mean for me that I am `d` bricks away from my promise? */
  function problem(day, d) {
    const short = day.dir < 0;
    if (!d) return say('✅', 'Exactly what you promised. You owe nothing.', 'good');
    if (d * day.dir > 0) return short ? say('⚠️', `<b>${bricks(-d)} missing.</b> You promised them, so you pay for them.`, 'bad') : say('⚠️', `<b>${bricks(d)} too many.</b> The country cannot use them now, so you pay for them.`, 'bad');
    return short ? say('🍀', `<b>${bricks(d)} extra</b>, and the country needs them. You <b>get</b> the help price for them.`, 'good') : say('🍀', `<b>${bricks(-d)} less</b>, while the country has too much. You <b>get</b> the help price for them.`, 'good');
  }

  function choices(day, me) {
    const d = me.delta;
    const short = day.dir < 0;
    const list = Array.from({ length: day.max + 1 }, (_, i) => {
      const pos = (d - day.dir * i) * day.dir; // + = still wrong, - = I help the country
      const rest = pos > 0 ? `you pay<br>${pos} × <em>?</em>` : pos < 0 ? `you get<br>${-pos} × <em>?</em>` : 'promise<br>kept ✓';
      const aria = `${short ? 'Start' : 'Switch off'} ${i}: costs €${i * day.unit} for sure, and then ${pos > 0 ? `you pay the help price for ${bricks(pos)}` : pos < 0 ? `you get the help price for ${bricks(-pos)}` : 'your promise is kept'}`;
      return `<button type="button" class="lv-opt${me.n === i ? ' is-on' : ''} ${pos > 0 ? 'k-pay' : pos < 0 ? 'k-get' : 'k-even'}" data-act="l2:choose" data-n="${i}" data-key="o${i}" aria-pressed="${me.n === i}" aria-label="${esc(aria)}"><b>${i}</b><span class="sure">${i ? `−${eur(i * day.unit)}` : '€0'}</span><span class="rest">${rest}</span></button>`;
    }).join('');
    return `<div class="lv-opts n${day.max + 1}" role="group" aria-label="${short ? 'How many gas bricks do you start?' : 'How many bricks do you switch off?'}">${list}</div>`;
  }

  function producerOwn(ctx, day, me) {
    const short = day.dir < 0;
    const mine = day.producers.find((x) => x.id === ctx.me.id);
    const wait = day.producers.filter((x) => !x.chosen).length;
    if (!day.dir) return card(SLOTS[day.slot], `${say(mine.news.icon, esc(mine.news.text))}${promise(ctx.pub, me.delta, '')}${calm}`);
    const lo = day.prices[0];
    const hi = day.prices[3];
    return card('Your power plants', `${say(mine.news.icon, `${esc(mine.news.text)}.`)}
        ${promise(ctx.pub, me.delta, problem(day, me.delta))}
        <h3 class="lv-q">${short ? 'How many gas bricks do you start?' : 'How many bricks do you switch off?'}</h3>
        ${choices(day, me)}
        <p class="lv-mute">${short ? `Gas in a hurry: €${day.unit} each, for sure.` : `Switching off: €${day.unit} each, for sure.`} <em>?</em> is the <b>help price</b>: between €${lo} and €${hi}. It is higher when more is still ${short ? 'missing' : 'too much'}.</p>
        ${me.n === null ? '' : say('✓', `You ${short ? 'start' : 'switch off'} <b>${me.n}</b>. ${wait ? `Waiting for ${wait} ${wait === 1 ? 'producer' : 'producers'}, you can still change it.` : ''}`, 'good')}`)
      + card('What would help cost?', `${P.ladder(day, { alone: true })}<p class="lv-mute">${day.alone ? `If no producer ${short ? 'starts gas' : 'switches off'}, the help price ends at <b>€${day.alone}</b>.` : `If no producer ${short ? 'starts gas' : 'switches off'}, there are not enough homes. Then emergency power is used: <b>€${day.emergencyPrice}</b> per brick.`}</p>`);
  }

  function producerHelp(day, me) {
    const wrong = me.pos * day.dir;
    const n = Math.abs(me.pos);
    const own = me.n ? `<li><i aria-hidden="true">${day.dir < 0 ? '🔥' : '✂️'}</i><span>${day.dir < 0 ? 'Gas you started' : 'Switched off by you'}: ${me.n} × €${day.unit}</span><b>−${eur(me.n * day.unit)}</b></li>` : '';
    const text = wrong > 0 ? (day.dir < 0 ? `Still missing: ${n} × help price` : `Still too many: ${n} × help price`) : wrong < 0 ? `You help the country: ${n} × help price` : 'Your promise is kept';
    const value = wrong > 0 ? `−${eur(n * day.price)}` : wrong < 0 ? `+${eur(n * day.price)}` : '€0';
    return card('What it costs you now', `<div class="lv-price"><span>Help price now</span><b data-key="p${day.price}">€${day.price}</b></div>
      <ul class="lv-rows">${own}${row(wrong > 0 ? '⚠️' : wrong < 0 ? '🍀' : '✅', text, value, wrong > 0 ? 'bad' : wrong < 0 ? 'good' : '')}</ul>
      <p class="lv-mute">${wrong > 0 ? `${esc(day.duty.name)} is asking homes for help. Every step up makes it more expensive for you.` : wrong < 0 ? 'Every step up makes it better for you.' : 'You can watch and relax.'}</p>`)
      + card('Who helps?', P.ladder(day));
  }

  /** The bill: every line explained, and next to it what every other choice would have cost. */
  function producerBill(ctx, day) {
    const b = day.bill.producers.find((x) => x.id === ctx.me.id);
    const { bill } = day;
    if (!b) return '';
    const short = bill.dir < 0;
    const wrong = b.pos * bill.dir;
    const n = Math.abs(b.pos);
    const verb = short ? 'Start' : 'Switch off';
    const { perSlot, price } = ctx.pub.promise;
    const sold = perSlot * price;
    const sale = row('💶', `Sold yesterday: ${perSlot} × €${price}`, `+${eur(sold)}`, 'good');
    if (!bill.dir) return card(`Bill for the ${SLOTS[bill.slot]}`, `${calm}<ul class="lv-rows">${sale}${row('✅', 'The surprises cancel each other out', '€0')}</ul>`);
    const rows = [
      sale,
      b.n ? row(short ? '🔥' : '✂️', `${short ? 'Gas you started' : 'Switched off by you'}: ${b.n} × €${day.unit}`, signed(b.own), 'bad') : '',
      wrong > 0 ? row('⚠️', `${short ? 'Still missing' : 'Still too many'}: ${n} × €${b.each}`, signed(b.settle), 'bad') : wrong < 0 ? row('🍀', `${short ? 'Extra bricks' : 'Bricks less'} that helped: ${n} × €${b.each}`, signed(b.settle), 'good') : row('✅', 'Promise kept, nothing left to pay', '€0'),
    ].join('');
    const to = wrong > 0 ? (bill.helps.length ? `Your money goes to the ${bill.helps.length === 1 ? 'home' : 'homes'} and producers that helped.` : 'Your money goes to who solved it for you.') : '';
    const more = bill.pay > bill.price && wrong > 0 ? say('🚨', `Not enough help: emergency power for €${day.emergencyPrice} was needed. That made it €${bill.pay} instead of €${bill.price}.`, 'bad') : '';
    const chosen = b.n === null ? 0 : b.n;
    const all = b.options.map((v) => sold + v);
    const lo = Math.min(...all, 0);
    const hi = Math.max(...all, 0);
    const span = Math.max(1, hi - lo);
    const what = all.map((v, i) => `<li class="${i === chosen ? 'is-you' : ''}${b.options[i] === b.best ? ' is-best' : ''}" data-key="w${i}"><b>${verb} ${i}</b><span class="lv-what-bar"><i class="${v < 0 ? 'neg' : 'pos'}" style="left:${(((Math.min(v, 0) - lo) / span) * 100).toFixed(1)}%;width:${((Math.abs(v) / span) * 100).toFixed(1)}%"></i></span><em>${signed(v)}</em><small>${b.options[i] === b.best ? '⭐' : ''}${i === chosen ? ' you' : ''}</small></li>`).join('');
    const gain = b.best - b.options[chosen];
    const verdict = b.most === 0 ? 'Every choice would have cost the same.' : gain === 0 ? '🎯 You made the best choice!' : `${verb} ${b.options.indexOf(b.best)} would have been ${eur(gain)} better.`;
    return card(`Bill for the ${SLOTS[bill.slot]}`, `<ul class="lv-rows">${rows}<li class="is-total"><i></i><span>Together</span><b>${money(sold + b.total)}</b></li></ul>
        ${b.n === null ? say('⏰', 'You did not choose, so nothing was done for you.', 'bad') : ''}${more}${to ? `<p class="lv-mute">${to}</p>` : ''}`)
      + card('What if?', `<ul class="lv-what">${what}</ul><p class="lv-verdict ${gain === 0 ? 'is-good' : ''}">${verdict}</p>`);
  }

  function producer(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    return page(day, day.stage === 'own' ? producerOwn(ctx, day, me) : day.stage === 'help' ? producerHelp(day, me) : producerBill(ctx, day));
  }

  // ───────────── home ─────────────
  function household(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const short = day.dir < 0;
    if (day.stage === 'bill') return page(day, homeBill(day, me));
    if (!day.dir) return page(day, card(SLOTS[day.slot], calm));
    const tag = `<div class="lv-tag"><i aria-hidden="true">${me.icon}</i><span><small>Your price tag now</small><b>€${me.tag}</b></span><p>${esc(me.why)}.</p></div>`;
    if (day.stage === 'own') {
      return page(day, card('Your home', `${tag}${say('✋', `The producers are choosing how much they repair themselves. Is something still ${short ? 'missing' : 'too much'} after that? Then ${esc(day.duty.name)} calls you.`)}`)
        + card('Price tags of all homes', `${P.ladder(day, { mine: me.tag })}<p class="lv-mute">The call starts at <b>€${day.prices[0]}</b> and goes up step by step.</p>`));
    }
    const profit = day.price - me.tag;
    const left = bricks(day.gap);
    const act = me.helped
      ? `<div class="lv-joined">${say('✅', `<b>You help!</b> You get <b>€${day.price}</b>, and more if the price still goes up.`, 'good')}</div>`
      : `<button type="button" class="lv-go ${profit < 0 ? 'is-bad' : ''}" data-act="l2:help" data-key="help"><b>${short ? 'Give 1 brick' : 'Take 1 brick'}</b><span>you get €${day.price}, it costs you €${me.tag}: <em>${signed(profit)}</em></span></button>
         <p class="lv-mute">${profit < 0 ? `Below your price tag. Wait until the price is at least €${me.tag}.` : `${left} ${short ? 'still missing' : 'still too many'}. Too slow? Then somebody else gets the job.`}</p>`;
    return page(day, card(short ? 'Who has a brick?' : 'Who can use a brick?', `<div class="lv-price is-call"><span>${short ? 'You get' : 'You take a brick <b>and</b> get'}</span><b data-key="p${day.price}">€${day.price}</b></div>${act}${tag}`)
      + card('Who helps?', P.ladder(day, { mine: me.tag })));
  }

  function homeBill(day, me) {
    const { bill } = day;
    const b = me.bills[me.bills.length - 1];
    if (!bill.dir) return card(SLOTS[bill.slot], calm);
    const verb = bill.dir < 0 ? 'gave' : 'took';
    let inner;
    if (b.helped) {
      inner = `<ul class="lv-rows">${row('🤝', `You ${verb} a brick for the last price`, `+${eur(b.price)}`, 'good')}${row(me.icon, 'What it cost you', `−${eur(b.tag)}`)}<li class="is-total"><i></i><span>Your gain</span><b>${money(b.total)}</b></li></ul>
        <p class="lv-verdict ${b.total >= 0 ? 'is-good' : ''}">${b.total > 0 ? '👏 Well done: the country is helped, and so are you.' : b.total === 0 ? '👍 You helped, and it cost you nothing.' : 'The price stayed below your price tag. Next time, wait a bit longer.'}</p>`;
    } else if (!bill.left) inner = `<p class="lv-big-t">🔥 No help needed</p><p class="lv-mute">The producers repaired everything themselves this time.</p>`;
    else if (b.could) inner = `<p class="lv-big-t">You missed ${money(b.could)}</p><p class="lv-mute">The help price ended at €${b.price}, your price tag was €${b.tag}.</p>`;
    else inner = `<p class="lv-big-t">✅ Good that you waited</p><p class="lv-mute">The help price ended at €${b.price}. Your price tag was €${b.tag}, so helping would not have paid.</p>`;
    const paid = bill.left ? `<p class="lv-mute">${bricks(bill.helps.length)} from homes${bill.emergency ? `, ${bill.emergency} from emergency power` : ''}. The producers who broke their promise pay for it.</p>` : '';
    return card(`After the ${SLOTS[bill.slot]}`, inner + paid);
  }

  // ───────────── Guardian ─────────────
  function guardian(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const short = day.dir < 0;
    const shift = me.onDuty ? '' : say('👮', `<b>${esc(day.duty.name)}</b> is on duty now. ${me.shifts.some((s) => s > day.slot) ? `Your turn: ${SLOTS[me.shifts.find((s) => s > day.slot)]}.` : 'You have done your turn.'}`);
    if (day.stage === 'bill') return page(day, shift + guardianBill(day));
    if (!day.dir) return page(day, shift + card('Control room', calm));
    const spare = `<p class="lv-mute">🚨 Emergency power: <b>${day.emergencyLeft} of ${day.emergencyMax}</b> bricks left today, €${day.emergencyPrice} each. All gone and still ${short ? 'missing' : 'too much'}? Then the lights go out.</p>`;
    if (day.stage === 'own') {
      const ready = day.producers.filter((x) => x.chosen).length;
      return page(day, shift + card('Control room', `${say('🤫', `The producers choose in secret how much they repair themselves. <b>${ready} of ${day.producers.length}</b> ready.`)}
          <p class="lv-mute">After that <b>you</b> ask the homes for help with whatever is left. This is what they want for it:</p>${P.ladder(day)}${spare}`));
    }
    const i = day.prices.indexOf(day.price);
    const rung = day.ladder[i];
    const open = day.ladder.slice(0, i + 1).reduce((n, x) => n + x.homes - x.joined, 0);
    const soon = day.priceAt + me.raiseMs - GL.now();
    if (soon > 0) K.later(ctx, day.priceAt + me.raiseMs);
    const next = day.prices[i + 1];
    const button = !me.onDuty ? '' : day.atLimit
      ? say('⛰️', 'This is the highest price. What is still wrong when the time is up needs emergency power.')
      : `<button type="button" class="lv-go" data-act="l2:price" data-key="price"${soon > 0 ? ' disabled' : ''}><b>Ask the next helpers: €${next}</b><span>${soon > 0 ? 'Give people a moment…' : `${rung.homes ? `${bricks(day.ladder[i + 1].homes)} more` : 'More bricks'}, but <em>everybody</em> gets the higher price`}</span></button>`;
    return page(day, shift + card('Control room', `<div class="lv-price is-call"><span>${short ? 'You offer for a brick' : 'You pay who takes a brick'}</span><b data-key="p${day.price}">€${day.price}</b></div>
        ${say(open ? '⏳' : '👉', open ? `${open} ${open === 1 ? 'home' : 'homes'} with this price tag did not answer yet.` : 'Everybody with this price tag has joined.')}
        ${button}${P.ladder(day)}${spare}`));
  }

  function guardianBill(day) {
    const { bill } = day;
    if (!bill.dir) return card(SLOTS[bill.slot], calm);
    if (!bill.left) return card(`After the ${SLOTS[bill.slot]}`, '<p class="lv-big-t">🔥 No help needed</p><p class="lv-mute">The producers repaired everything themselves.</p>');
    const extra = bill.fair === null ? 0 : bill.price - bill.fair;
    const verdict = bill.dark ? '🌑 Blackout: not enough power for everybody.' : bill.emergency ? `🚨 ${bricks(bill.emergency)} of emergency power for €${day.emergencyPrice} each.` : extra > 0 ? `€${bill.fair} would have been enough. That is €${extra} per brick too much.` : '🎯 Exactly the lowest price that works!';
    return card(`After the ${SLOTS[bill.slot]}`, `<ul class="lv-rows">${row('🤝', `${bricks(bill.helps.length)} of help`, `${eur(bill.price)} each`)}${bill.emergency ? row('🚨', `${bricks(bill.emergency)} emergency power`, `${eur(day.emergencyPrice)} each`, 'bad') : ''}${row('🎯', 'Lowest price that works', bill.fair === null ? 'too few homes' : eur(bill.fair))}</ul>
      <p class="lv-verdict ${!bill.dark && !bill.emergency && extra <= 0 ? 'is-good' : ''}">${verdict}</p><p class="lv-mute">The producers who broke their promise pay this, not you.</p>`);
  }

  // ───────────── actions ─────────────
  const act = (GL.actions = GL.actions || {});
  act['l2:choose'] = (d, ctx) => {
    ctx.send({ t: 'act', kind: 'choose', n: Number(d.n) });
    ctx.sfx.play('clack');
    ctx.fx.haptic('clack');
    return false;
  };
  act['l2:help'] = (d, ctx) => {
    ctx.send({ t: 'act', kind: 'help' });
    ctx.sfx.play('coin');
    ctx.fx.haptic('coin');
    return false;
  };
  act['l2:price'] = (d, ctx) => {
    ctx.send({ t: 'act', kind: 'price' });
    ctx.sfx.play('whoosh');
    ctx.fx.haptic('tap');
    return false;
  };

  GL.views.level2 = { household, producer, guardian };
})();
