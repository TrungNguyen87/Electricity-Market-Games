// "Rush Hour" on the phone. Rules: server/race.js. A few places, a price that goes up, a peak that nobody can predict, and bricks that you can use only once.
//
//   GL.views.race = { household, producer, guardian }
//   GL.actions['race:help' | 'race:places' {step} | 'race:factory']
//   ctx.ui.taps = [{ k, by }]: taps on the stepper of the Guardian that the server has not answered yet
//
// During a race there is one big button, always in the same place: your hand goes up for the price of this moment. When the time to tap is over the
// places are given, and the button sleeps until the next price.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const A = GL.art;
  const P = GL.parts;
  const K = GL.kit;
  const bricks = P.bricks;

  const card = (title, inner, cls = '') => A.panel(inner, { cls: `navy lv-card ${cls}`, title });
  const say = (icon, html, tone = '') => `<p class="lv-say ${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${html}</span></p>`;
  const row = (icon, text, value, tone = '') => `<li class="${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${text}</span><b>${value}</b></li>`;
  const plus = (n) => (Math.round(n) ? signed(n) : '€0');
  const places = (n) => `${n} ${n === 1 ? 'place' : 'places'}`;

  /** The price after this one. Nothing = this is the last one. */
  const next = (day) => (day.prices[day.step + 1] === undefined ? '' : P.priceText(day.prices[day.step + 1]));
  const ifNoPeak = (day) => (day.risk[day.step] ? 'if there is no peak' : '');

  /** The clock on top: until the start, then for every price the time to tap and the time until the next one, then until the next race. */
  function clock(day) {
    if (day.stage === 'race' && day.open) return P.bar(day.stepAt, day.stepAt + day.tapMs, 'Time to tap for this price');
    if (day.stage === 'race') return P.bar(day.stepAt + day.tapMs, day.stepAt + day.stepMs, next(day) ? `Next price: ${next(day)}${ifNoPeak(day) && `, ${ifNoPeak(day)}`}` : 'That was the last price');
    if (day.stage === 'forecast') return P.bar(day.stageAt, day.stageEnd, day.stageEnd ? 'The race starts in' : 'No clock now: the host starts the race');
    return P.bar(day.stageAt, day.stageEnd, day.stageEnd ? 'Next race' : 'Look at the result · the host goes on');
  }
  const page = (ctx, inner) => {
    const { day } = ctx.pub;
    return `<div class="lvl lv-race at-${day.stage}"><div class="lv-clock">${P.plan(day)}${clock(day)}</div>${day.stage === 'forecast' && !day.call.i ? P.fresh(ctx.pub) : ''}${inner}</div>`;
  };

  // ───────────── what everybody sees ─────────────
  function forecastText(day) {
    const { lo, hi } = day.forecast;
    const about = lo === hi ? `<b>${bricks(lo)}</b>` : `<b>${lo} to ${hi} bricks</b>`;
    const { kind } = day.call;
    return `${GL.TROUBLE[kind].why} ${kind === 'rush' ? 'Our cable needs help' : 'Somebody has to use it'}: ${about}.`;
  }
  const title = (day) => { const { icon, name } = GL.TROUBLE[day.call.kind]; return `${icon} T${name.slice(1)}`; };
  const news = (day) => {
    const sky = GL.evening(day);
    return sky ? say(sky.icon, `<b>${sky.title}</b> ${sky.text}`, sky.cold ? 'bad' : 'good') : '';
  };
  /** One open circle for every place, filled as soon as somebody has it. */
  const slots = (ctx) => {
    const { day } = ctx.pub;
    const { me } = ctx;
    return `<p class="lv-slots${day.places > 12 ? ' is-many' : ''}" role="img" aria-label="${day.taken.length} of ${places(day.places)} taken">${Array.from({ length: day.places }, (_, i) => { const x = day.taken[i]; return `<i class="${x ? (x.id === me.id ? 'is-me' : 'is-on') : ''}"></i>`; }).join('')}</p>`;
  };

  function verdict(day) {
    const r = day.result;
    const why = r.full ? 'All places are taken.' : '<b>The peak is here.</b> The race is over.';
    if (r.dark) return say('🌑', `${why} ${bricks(r.missing)} of help missing, and the cable was too hot already. <b>It switched itself off.</b>`, 'bad');
    if (r.missing) return say('🌡️', `${why} ${bricks(r.need)} needed, and ${r.got ? `only ${r.got}` : 'none'} came: <b>${r.missing} missing</b>.${day.counts ? ' The cable gets hotter.' : ' This first time it does not count.'}`, 'bad');
    return say('✅', `${why} ${bricks(r.need)} needed, and ${r.got} came. The cable is safe${r.spare ? `, and ${bricks(r.spare)} ${r.spare === 1 ? 'was' : 'were'} not needed` : ''}.`, 'good');
  }

  // ───────────── home and producer: your bricks, and one big button ─────────────
  const cells = (n, max) => `<span class="lv-cells is-big" role="img" aria-label="${n} of ${max} bricks in your battery">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

  /** The next race where you can take a brick, or nothing. */
  const refill = (day) => day.plan.slice(day.at + 1).find((x) => x.kind !== 'rush' && !(day.result && day.result.dark && x.round === day.round));

  function battery(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const over = day.stage === 'result';
    const dark = over && day.result.dark; // then the rest of this part of the day does not come
    const later = day.plan.slice(day.at + 1).filter((x) => x.kind === 'rush' && !(dark && x.round === day.round)).length;
    const races = `${later} ${over || day.call.kind !== 'rush' ? (later === 1 ? 'race' : 'races') : 'more'} where you can give one`;
    const text = !me.stock && !refill(day) && (over || day.call.kind === 'rush') ? 'nothing left to give' : later ? `${over || day.call.kind !== 'rush' ? 'still' : 'after this race:'} ${races}` : over ? `worth ${eur(day.keep)} each now` : 'this is the last race';
    return `<div class="lv-bat">${cells(me.stock, day.max)}<p><b>${bricks(me.stock)}</b><span>${text}</span></p>${A.coin(plus(me.eur), { kind: me.eur > 0 ? 'plus' : me.eur < 0 ? 'minus' : 'plain', size: 'm' })}</div>`;
  }

  function player(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const rush = day.call.kind === 'rush';
    const mine = me.helps.find((h) => h.at === day.at);
    const heat = P.heat(day);
    if (day.stage === 'forecast') {
      const more = refill(day);
      const can = me.no ? say(rush ? '🪫' : '🔋', `<b>${esc(me.no)}.</b> ${!rush ? 'There is no room for more. You can watch this race.' : more ? `You cannot help in this race. But later there is ${GL.TROUBLE[more.kind].name}: then you can fill it again.` : 'You can only watch this race.'}`, 'bad') : '';
      // the button of the race is here already, but it sleeps: a button that has only just appeared does not hear the first tap (js/player.js)
      const first = day.prices[0];
      const ready = `<button type="button" class="lv-go is-race" data-act="race:help" data-key="help" disabled><b>Get ready!</b><span>first price: ${rush ? `you get ${eur(first)}` : `you pay ${eur(-first)}`}</span></button>`;
      return page(ctx, card(title(day), `${say(GL.TROUBLE[day.call.kind].face, forecastText(day))}${news(day)}
          <p class="lv-open"><b>${day.places}</b><span>${day.places === 1 ? 'place is' : 'places are'} open for ${bricks(day.places)}${rush ? '' : ` of ${day.call.kind}`}.<br>${rush ? 'You <b>give</b> a brick and get money.' : `You <b>take</b> a brick, and you can sell it ${day.round < 2 ? 'this evening' : 'in the last race'}. At the first prices you pay for it, at the last ones you even get money.`}</span></p>
          ${P.rungs(day)}${day.at < 2 ? '<p class="lv-mute">Under every price: the chance that it comes, because the peak can come first. Too many hands at one price? Then the dice decide, not the fastest finger.</p>' : ''}${can || ready}`)
        + card('Your battery', `${battery(ctx)}<p class="lv-mute">A brick that you still have at the end of the day is worth <b>${eur(day.keep)}</b>.</p>`) + (day.counts ? card('The cable', heat) : ''));
    }
    if (day.stage === 'race') {
      const price = day.prices[day.step];
      const free = day.places - day.taken.length;
      const risk = day.risk[day.step];
      const deal = price ? `${rush ? 'Give' : 'Take'} a brick: ${signed(price)}` : 'Take a brick for free';
      const button = mine ? `<div class="lv-joined">${say('✅', `<b>You have a place!</b> ${rush ? `You gave a brick for ${eur(mine.price)}.` : mine.price < 0 ? `You took a brick and paid ${eur(-mine.price)}.` : `You took a brick${mine.price ? ` and got ${eur(mine.price)}` : ' for free'}.`}`, 'good')}</div>`
        : me.hand ? `<div class="lv-joined">${say('✋', '<b>Your hand is up!</b> The places are given in a moment.', 'wait')}</div>`
        : me.no ? `<button type="button" class="lv-go is-race" data-act="race:help" data-key="help" disabled><b>${esc(me.no)}</b><span>${rush ? 'you cannot help in this race' : 'there is no room for more'}</span></button>`
        : !day.open ? `<button type="button" class="lv-go is-race" data-act="race:help" data-key="help" disabled><b>${next(day) ? `Next price: ${next(day)}` : 'Too late'}</b><span>${next(day) ? ifNoPeak(day) || 'in a moment' : 'that was the last price'}</span></button>`
          : `<button type="button" class="lv-go is-race" data-act="race:help" data-key="help"><b>${deal}</b><span>${free} of ${places(day.places)} left</span></button>`;
      return page(ctx, card(rush ? 'Who gives a brick?' : 'Who takes a brick?', `<div class="lv-price is-call${day.open ? '' : ' is-over'}"><span>${rush || price >= 0 ? 'You get' : 'You pay'}</span><b data-key="p${price}">${price ? eur(Math.abs(price)) : '€0'}</b></div>
          ${button}${slots(ctx)}
          ${say(risk ? '🎲' : '👍', risk >= 1 ? 'The peak comes <b>now</b>: this is the last price.' : risk ? `Chance that the peak comes before the next price: <b>${Math.round(risk * 100)}%</b>.` : 'The next price will certainly come, if there are still places.')}
          ${battery(ctx)}`) + (day.counts ? card('The cable', heat) : ''));
    }
    const own = mine ? row(rush ? '🔋' : '☀️', rush ? 'You gave a brick' : 'You took a brick', plus(mine.price), mine.price < 0 ? 'bad' : 'good') : row('🧍', !rush ? 'You took no brick' : me.stock ? 'You kept your bricks' : 'Your battery was empty', '€0');
    const missed = !mine && !me.no && day.result.got && day.result.price > day.keep ? `<p class="lv-mute">The best price in this race was <b>${eur(day.result.price)}</b>.</p>` : '';
    const { lots } = day.result;
    const dice = me.lost ? say('🎲', `${P.lots(lots)}. The dice chose others.`, 'bad') : lots && mine && mine.price === lots.price ? say('🎲', `${P.lots(lots)}. <b>The dice chose you!</b>`) : '';
    return page(ctx, card(day.result.dark ? 'Lights out' : day.result.missing ? 'Not enough help' : 'The cable is safe', `${verdict(day)}${dice}<ul class="lv-rows">${own}</ul>${missed}${battery(ctx)}${news(day)}${K.moneyNote()}`)
      + (day.counts ? card('The cable', heat) : ''));
  }

  // ───────────── Guardian: how many places, and when to call the factory ─────────────
  /** The number of places, also with the taps that are still on their way. */
  function wanted(ctx) {
    const { day } = ctx.pub;
    ctx.ui.taps = (ctx.ui.taps || []).filter((x) => x.k !== false && !ctx.done(x.k));
    return Math.max(1, Math.min(day.forecast.hi, ctx.ui.taps.reduce((n, x) => n + x.by, day.places)));
  }

  function guardian(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const { lo, mid, hi } = day.forecast;
    const rush = day.call.kind === 'rush';
    const turns = me.shifts.filter((i) => i > day.at).map((i) => i + 1);
    const off = me.onDuty ? '' : say('👮', `<b>${esc(day.duty.name)}</b> is on duty in this race. ${turns.length ? `Your next turn: race ${turns[0]} of ${day.plan.length}.` : 'You have done your turns.'}`);
    const heat = P.heat(day);
    if (day.stage === 'forecast') {
      const n = wanted(ctx);
      const step = (by) => `<button type="button" data-act="race:places" data-step="${by}"${(by < 0 ? n <= 1 : n >= hi) ? ' disabled' : ''} aria-label="${by < 0 ? 'One place less' : 'One place more'}">${by < 0 ? '−1' : '+1'}</button>`;
      const choose = `${say('📡', `<b>Your weather station:</b> ${me.more ? `it will be <b>more</b> than ${mid}, or exactly ${mid}.` : `it will be <b>less</b> than ${mid}, or exactly ${mid}.`} Only you can see this.`, 'good')}
          <h3 class="lv-q">How many places do you open?</h3>
          <div class="lv-wheel is-pairs" role="group" aria-label="Places">${step(-1)}<output><small>${n === 1 ? 'place' : 'places'}</small><b data-key="n${n}">${n}</b></output>${step(1)}</div>
          <p class="lv-mute">Too few: the cable gets hot. Too many: everybody pays for help that nobody needs.</p>`;
      return page(ctx, off + card(title(day), `${say(GL.TROUBLE[day.call.kind].face, forecastText(day))}${news(day)}
          <p class="lv-band" role="img" aria-label="Forecast: at least ${lo}, probably ${mid}, at most ${hi}"><span><small>at least</small><b>${lo}</b></span><span class="is-mid"><small>middle</small><b>${mid}</b></span><span><small>at most</small><b>${hi}</b></span></p>
          ${me.onDuty ? choose : `<p class="lv-open"><b>${day.places}</b><span>${day.places === 1 ? 'place is' : 'places are'} open.</span></p>`}`)
        + card('The cable', heat));
    }
    if (day.stage === 'race') {
      const price = day.prices[day.step];
      const free = day.places - day.taken.length;
      const size = Math.min(day.factory.size, free);
      const factory = !me.onDuty ? '' : me.coming ? '<button type="button" class="lv-go is-gas" data-act="race:factory" data-key="factory" disabled><b>🏭 The factory is coming</b><span>first the hands that are up</span></button>'
        : `<button type="button" class="lv-go is-gas" data-act="race:factory" data-key="factory"${me.factoryLeft ? '' : ' disabled'}><b>🏭 Call the factory: ${bricks(size)}</b><span>${me.factoryLeft ? `${eur(day.factory.price)}${GL.each(size)}, and you can do this ${me.factoryLeft === 1 ? 'once' : `${me.factoryLeft} times`}` : 'it already helped as often as it can'}</span></button>`;
      return page(ctx, off + card(`${free ? `Still ${bricks(free)} to go` : 'All places are taken'}`, `<div class="lv-price is-call${day.open ? '' : ' is-over'}"><span>${rush ? 'You offer for a brick' : price < 0 ? 'Who takes a brick pays' : 'Who takes a brick gets'}</span><b data-key="p${day.step}">€${Math.abs(price)}</b></div>
          ${slots(ctx)}${factory}<p class="lv-mute">The price goes up by itself. When the peak comes, every empty place can be a missing brick.</p>`)
        + card('The cable', heat));
    }
    const r = day.result;
    const text = r.places === r.need ? '🎯 Exactly the right number of places!' : r.places < r.need ? `You opened ${r.need - r.places} too few.` : `You opened ${r.places - r.need} more than needed.`;
    return page(ctx, off + card(r.dark ? 'Lights out' : r.missing ? 'Not enough help' : 'The cable is safe', `${verdict(day)}<ul class="lv-rows">${row('🔓', `${places(r.places)} opened, ${r.need} needed`, r.places === r.need ? '✓' : '✗', r.places === r.need ? 'good' : 'bad')}${row('🧾', 'All help together', eur(r.cost))}</ul>
        <p class="lv-verdict ${r.places === r.need ? 'is-good' : ''}">${text}</p>${news(day)}`) + card('The cable', heat));
  }

  // ───────────── actions ─────────────
  const act = (GL.actions = GL.actions || {});
  act['race:help'] = (d, ctx) => {
    ctx.send({ t: 'act', kind: 'help' });
    ctx.sfx.play('whoosh'); // your hand goes up: the place comes a moment later, or it does not come
    ctx.fx.haptic('tap');
    return false;
  };
  act['race:places'] = (d, ctx) => {
    const by = Number(d.step);
    const k = ctx.send({ t: 'act', kind: 'places', n: Math.max(1, Math.min(ctx.pub.day.forecast.hi, wanted(ctx) + by)) });
    ctx.ui.taps.push({ k, by });
    ctx.sfx.play('click');
    ctx.fx.haptic('tap');
  };
  act['race:factory'] = (d, ctx) => {
    ctx.send({ t: 'act', kind: 'factory' });
    ctx.sfx.play('clack');
    ctx.fx.haptic('clack');
    return false;
  };

  GL.views.race = { household: player, producer: player, guardian };
})();
