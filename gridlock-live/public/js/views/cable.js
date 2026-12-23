// "The Full Cable" on the phone. Rules: server/cable.js. Three rounds, each with these steps:
//   offer  everybody writes a secret price     buy  the Guardian buys pairs     (lower  "Too expensive!")     test  the power flows
//
//   GL.views.cable = { household, producer, guardian }        homes and producers have the same screen, with another job
//   GL.actions['cable:price' {step} | 'cable:offer' | 'cable:wish' {step} | 'cable:buy' | 'cable:shout']
//   ctx.ui = { round, price }  the price on the wheel that is not handed in yet
//
// Always the same layout: West on the left, East on the right. One brick more on one side and one brick less on the other side are a pair.
(function () {
  const GL = window.GL;
  const { esc, eur, signed, SLOTS } = GL;
  const A = GL.art;
  const P = GL.parts;
  const K = GL.kit;
  const SIDE = { E: 'East', W: 'West' };
  const pairs = (n) => `${n} ${n === 1 ? 'pair' : 'pairs'}`;

  const card = (title, inner, cls = '') => A.panel(inner, { cls: `navy lv-card ${cls}`, title });
  const say = (icon, html, tone = '') => `<p class="lv-say ${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${html}</span></p>`;
  const row = (icon, text, value, tone = '') => `<li class="${tone ? 'is-' + tone : ''}"><i aria-hidden="true">${icon}</i><span>${text}</span><b>${value}</b></li>`;
  const money = (n) => A.coin(n ? signed(n) : '€0', { kind: n < 0 ? 'minus' : n > 0 ? 'plus' : 'plain', size: 'm' });
  /** a (sign) b = c, with a word under every number. */
  const sums = (a, sign, b, c, cls = '') => `<div class="lv-math ${cls}"><span><small>${a[0]}</small><b>${a[1]}</b></span><i aria-hidden="true">${sign}</i><span><small>${b[0]}</small><b>${b[1]}</b></span><i aria-hidden="true">=</i><span class="is-out"><small>${c[0]}</small><b>${c[1]}</b></span></div>`;

  // ───────────── the same for every role: which round, and what is wrong with the cable? ─────────────
  function head(day) {
    const names = [0, 1, 2].map((r) => (r < day.round ? SLOTS[day.rounds[r].slot] : r === day.round ? SLOTS[day.slot] : `Round ${r + 1}`));
    const label = {
      offer: day.noClock ? 'No clock now, but it counts' : '✉️ Envelopes close in',
      buy: day.noClock ? 'No clock now, but it counts' : 'The Guardian buys',
      lower: 'Last chance to go lower',
      test: !day.stageEnd ? 'The host goes on' : day.round < 2 ? 'Next round' : 'Next: your result',
    }[day.stage];
    return `<div class="lv-clock">${P.steps(names, day.round)}${P.bar(day.stageAt, day.stageEnd, label)}</div>
      <section class="lv-cable">${P.cable(day)}${day.stage === 'offer' ? `<p>${esc(day.why)}</p>` : ''}</section>`;
  }

  /** All offers as pairs, cheapest first. Row k = what the k-th pair costs. The factory closes the list. */
  function table(ctx, day, n, meId) {
    const left = day.from === 'W' ? 'down' : 'up'; // West is always on the left
    const right = left === 'up' ? 'down' : 'up';
    const won = day.outcome && new Set(day.outcome.pairs.flatMap((p) => [p.up, p.down]).filter(Boolean));
    const len = Math.max(day.up.length, day.down.length);
    const show = Math.min(len, day.need + 2);
    const mineAt = [day.up, day.down].map((l) => l.findIndex((o) => o.id === meId)).find((i) => i >= 0);
    const cell = (o) => (o ? `<span class="lv-off${o.id === meId ? ' is-me' : ''}${won && won.has(o.id) ? ' is-won' : ''}"><small>${o.id === meId ? 'you' : esc(o.name)}</small><b>€${o.price}</b></span>` : '<span class="lv-off is-none">nobody</span>');
    const line = (i) => {
      const u = day.up[i];
      const d = day.down[i];
      const sum = u && d ? u.price + d.price : null;
      const over = sum === null || sum > day.contract;
      const on = won ? !!(u && won.has(u.id)) : i < n && !over;
      return `<li class="${on ? 'is-on' : ''}${over ? ' is-over' : ''}" data-key="pair${i}"><i>${i + 1}</i>${cell(day[left][i])}<em aria-hidden="true">+</em>${cell(day[right][i])}<strong>${sum === null ? '–' : `€${sum}`}</strong></li>`;
    };
    const rows = Array.from({ length: show }, (_, i) => line(i));
    if (mineAt >= show) rows.push(`<li class="lv-gap" aria-hidden="true">⋯</li>${line(mineAt)}`);
    const factory = won ? day.outcome.contract : costOf(day, n).factory;
    const sign = (dir) => (dir === 'up' ? '➕ 1 brick' : '➖ 1 brick');
    return `<div class="lv-pairs"><p class="lv-pairs-h"><span>WEST<small>${sign(left)}</small></span><span>EAST<small>${sign(right)}</small></span><span>pair</span></p>
      <ol>${rows.join('')}<li class="lv-fact${factory ? ' is-on' : ''}"><i>🏭</i><span>Big factory: always ready${factory ? ` <b>× ${factory}</b>` : ''}</span><strong>€${day.contract}</strong></li></ol></div>`;
  }

  /** What n pairs cost: people first, the factory as soon as it is cheaper. The same rule as the server. */
  function costOf(day, n) {
    const list = day.up.slice(0, day.down.length).map((u, i) => u.price + day.down[i].price).filter((p) => p <= day.contract).slice(0, n);
    const factory = n - list.length;
    return { cost: list.reduce((a, b) => a + b, 0) + factory * day.contract, factory };
  }

  // ───────────── homes and producers: one envelope per round ─────────────
  /** The price on the wheel: what I set myself, else what I handed in, else my own cost. */
  function wheel(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const { ui } = ctx;
    if (ui.round !== day.round || ui.stage !== day.stage) Object.assign(ui, { round: day.round, stage: day.stage, price: null });
    const max = day.stage === 'lower' && me.offer !== null ? me.offer : me.maxOffer;
    return { max, price: Math.min(max, ui.price !== null ? ui.price : me.offer !== null ? me.offer : me.job.cost) };
  }

  function envelope(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const { job } = me;
    const { price, max } = wheel(ctx);
    const lower = day.stage === 'lower';
    const isIn = me.offer !== null;
    const same = isIn && me.offer === price;
    const gain = price - job.cost;
    // time is up: what is on the wheel goes in by itself
    if (day.stageEnd && ctx.ui.price !== null && !same && !ctx.pub.paused) {
      if (GL.now() > day.stageEnd - 900 && ctx.ui.auto !== day.stageEnd) {
        ctx.ui.auto = day.stageEnd;
        ctx.send({ t: 'act', kind: 'offer', price });
      } else K.later(ctx, day.stageEnd - 850);
    }
    const step = (d) => `<button type="button" data-act="cable:price" data-step="${d}" aria-label="${d > 0 ? 'Higher' : 'Lower'}: ${Math.abs(d)} euro"${(d < 0 ? price <= 0 : price >= max) ? ' disabled' : ''}>${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`;
    const btn = same
      ? `<button type="button" class="lv-go" data-act="cable:offer" data-key="hand" disabled><b>✓ Handed in: €${me.offer}</b><span>${lower ? 'You can still go lower.' : 'You can change it until the envelopes close.'}</span></button>`
      : `<button type="button" class="lv-go${gain < 0 ? ' is-bad' : ''}" data-act="cable:offer" data-key="hand"><b>${isIn ? 'Change to' : 'Hand in'}: €${price}</b><span>${gain < 0 ? 'Careful: less than your own cost' : 'secret until everybody is ready'}</span></button>`;
    return card(`You live in the ${SIDE[me.side]}`, `${lower ? say('😤', `<b>“Too expensive!”</b> says ${esc(day.duty.name)}. Do you go lower? Others may do it too.`, 'bad') : ''}
      <div class="lv-tag lv-job"><i aria-hidden="true">${job.icon}</i><div><b>${esc(job.what)}</b><p>${esc(job.why)}.</p></div></div>
      <div class="lv-wheel" role="group" aria-label="Your price">${step(-20)}${step(-5)}<output><small>Your price</small><b data-key="w${price}">€${price}</b></output>${step(5)}${step(20)}</div>
      ${sums(['Your price', `€${price}`], '−', ['Your own cost', `€${job.cost}`], ['If you are chosen', gain ? signed(gain) : '€0'], gain < 0 ? 'is-loss' : '')}
      ${btn}
      <p class="lv-mute">${lower ? '' : `<b>${P.bricks(day.need)}</b> too full, so <b>${pairs(day.need)}</b> will be chosen: the cheapest ones. `}The factory does it for €${day.contract} per pair, so your half is about €${day.contract / 2}.</p>`);
  }

  function chosen(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const none = me.offer === null ? say('✉️', 'You did not hand in an envelope this round.') : '';
    return card('The envelopes are open', `${say('👮', `<b>${esc(day.duty.name)}</b> needs at least <b>${pairs(day.need)}</b>, and starts with the cheapest.`)}${none}${table(ctx, day, day.need, ctx.me.id)}`);
  }

  /** An envelope that was not chosen: which pair was it in, and what was cheaper? */
  function whyNot(day, dir, id) {
    const i = day[dir].findIndex((o) => o.id === id);
    const me = day[dir][i];
    const other = day[dir === 'up' ? 'down' : 'up'][i];
    if (!me) return '';
    if (!other) return `You asked <b>€${me.price}</b>. On the other side of the cable nobody was left to make a pair with you.`;
    const sum = me.price + other.price;
    const pair = `You and ${esc(other.name)} asked <b>€${sum}</b> together.`;
    return sum > day.contract ? `${pair} The factory does it for <b>€${day.contract}</b>.` : `${pair} Only ${pairs(day.outcome.bought)} ${day.outcome.bought === 1 ? 'was' : 'were'} needed, and others were cheaper.`;
  }

  function outcome(ctx) {
    const { day } = ctx.pub;
    const me = ctx.me.day;
    const out = day.outcome;
    const r = me.rounds[me.rounds.length - 1];
    const dir = r.dir;
    const wonIds = new Set(out.pairs.map((p) => p[dir]).filter(Boolean));
    const last = Math.max(0, ...day[dir].filter((o) => wonIds.has(o.id)).map((o) => o.price));
    const gain = r.won ? r.offer - r.cost : 0;
    const profit = !r.won ? '' : `<ul class="lv-rows">${row(r.icon, 'You helped, and get your own price', `+€${r.offer}`, 'good')}${row('🔧', 'Your own cost', `−€${r.cost}`, 'bad')}
      <li class="is-total"><i aria-hidden="true"></i><span>Your profit</span>${money(gain)}</li></ul>`;
    // the profit becomes points; the fee and the dark come out of the bank of everybody
    const all = `<ul class="lv-rows">${row('🧾', 'From every bank: the help together', `−€${r.fee}`, 'bad')}${r.trip ? row('🌑', 'From every bank: the cable switched off', `−€${day.tripCost}`, 'bad') : ''}</ul>`;
    const verdict = r.won ? `<p class="lv-verdict is-good">👍 Chosen! Your profit: ${gain ? signed(gain) : '€0'}</p>` : `<p class="lv-verdict">${r.offer === null ? 'No envelope, no profit.' : 'Not chosen this time.'}</p>`;
    const learn = r.offer !== null && !r.won ? whyNot(day, dir, ctx.me.id) : last ? `The most expensive helper that was chosen on your side asked <b>€${last}</b>.` : 'Nobody on your side was chosen. The factory did it.';
    return card(`After the ${SLOTS[out.slot]}`, `${verdict}<p class="lv-mute">${learn}</p>${profit}${all}<p class="cm-moneynote">Your <b>profit</b> of all rounds decides your points.</p>`) + card('Who was chosen?', table(ctx, day, out.bought, ctx.me.id));
  }

  function player(ctx) {
    const { day } = ctx.pub;
    const inner = day.stage === 'test' ? outcome(ctx) : day.stage === 'buy' ? chosen(ctx) : envelope(ctx);
    return `<div class="lvl lv-cable at-${day.stage}">${head(day)}${inner}</div>`;
  }

  // ───────────── Guardian: how many pairs, and is a spare one worth it? ─────────────
  /** The number of pairs: what the server knows, and my taps that are still on their way to it. */
  const wishOf = ({ pub, ui, done }) => (ui.taps || []).filter((x) => !done(x.k)).reduce((n, x) => n + x.by, pub.day.wish);

  function guardian(ctx) {
    const { pub } = ctx;
    const { day } = pub;
    const me = ctx.me.day;
    const n = day.sides.length;
    let inner;
    if (day.stage === 'offer') {
      inner = card('Control room', `${say('✉️', `<b>${day.ready.length} of ${n}</b> envelopes are in.`)}
        ${say('🔌', `You need at least <b>${pairs(day.need)}</b>: one helper in the East and one in the West.`)}
        ${risk(pub, day)}`);
    } else if (day.stage === 'test') {
      const out = day.outcome;
      const spare = costOf(day, out.actual);
      const text = out.trip ? `You needed ${out.actual} and bought ${out.bought}.` : out.spare ? `You needed ${out.actual}, so ${pairs(out.spare)} too many.` : 'Exactly enough!';
      inner = card(`After the ${SLOTS[out.slot]}`, `<p class="lv-verdict${out.trip ? '' : ' is-good'}">${out.trip ? '🌑' : '✅'} ${text}</p>
        <ul class="lv-rows">${row('🤝', `${pairs(out.bought)} of help`, eur(out.cost))}${row('🧾', `Everybody pays`, `€${out.fee} each`)}${out.trip ? row('🌑', 'The cable switched off', `€${day.tripCost} each`, 'bad') : ''}
        ${out.trip ? row('🎯', `${pairs(out.actual)} would have cost`, eur(spare.cost), 'good') : ''}</ul>`) + card('Who was chosen?', table(ctx, day, out.bought));
    } else {
      const wish = wishOf(ctx);
      const now = costOf(day, wish);
      const lower = day.stage === 'lower';
      const buy = lower || !me.onDuty ? '' : `<div class="lv-wheel is-pairs" role="group" aria-label="How many pairs">
          <button type="button" data-act="cable:wish" data-step="-1" aria-label="One pair less"${wish <= 0 ? ' disabled' : ''}>−</button>
          <output><small>${wish < day.need ? 'not enough!' : wish > day.need ? `${wish - day.need} spare` : 'as forecast'}</small><b data-key="w${wish}">${pairs(wish)}</b></output>
          <button type="button" data-act="cable:wish" data-step="1" aria-label="One pair more"${wish >= day.need + 2 ? ' disabled' : ''}>+</button></div>
        <button type="button" class="lv-go${wish < day.need ? ' is-bad' : ''}" data-act="cable:buy" data-key="buy"><b>Buy ${pairs(wish)}: ${eur(now.cost)}</b><span>${wish < day.need ? 'The cable will switch off!' : `everybody pays €${Math.round(now.cost / pub.actors.length)}`}</span></button>
        ${day.shoutLeft ? '<button type="button" class="lv-shout" data-act="cable:shout">😤 “Too expensive!” <small>works once in this level</small></button>' : ''}`;
      const who = me.onDuty ? '' : say('👮', `<b>${esc(day.duty.name)}</b> decides this round.${me.shifts.some((r) => r > day.round) ? ' You are next.' : ''}`);
      inner = card(lower ? 'Everybody may go lower' : 'How many pairs do you buy?', `${who}${lower ? say('😤', 'You said it is too expensive. Now wait what happens to the prices.') : ''}${table(ctx, day, wish)}${buy}`) + (lower ? '' : card('Is a spare pair worth it?', risk(pub, day)));
    }
    return `<div class="lvl lv-cable at-${day.stage}">${head(day)}${inner}</div>`;
  }

  /** chance x damage = what a spare pair may cost */
  function risk(pub, day) {
    const damage = day.tripCost * pub.actors.length;
    if (!day.risk) return say('🍀', 'The round with one brick more is behind you. The forecast is right now.', 'good');
    if (day.risk === 1) return say('⚠️', `The brick that was not in the forecast did not come yet, so it comes <b>now</b>. You need <b>${pairs(day.need + 1)}</b>.`, 'bad');
    const extra = day.up ? costOf(day, day.need + 1).cost - costOf(day, day.need).cost : null;
    return `<p class="lv-mute">In one of the three rounds one brick more comes than forecast. Without a spare pair the cable switches off, and that costs everybody €${day.tripCost}.</p>
      ${sums(['Chance', `${Math.round(day.risk * 100)}%`], '×', ['Damage together', eur(damage)], ['A spare pair may cost', eur(Math.round(day.risk * damage))])}
      ${extra === null ? '' : `<p class="lv-mute">Now one spare pair costs <b>€${extra}</b>.</p>`}`;
  }

  // ───────────── actions ─────────────
  const act = (GL.actions = GL.actions || {});
  const send = (ctx, m, sound, buzz) => {
    ctx.send({ t: 'act', ...m });
    ctx.sfx.play(sound);
    ctx.fx.haptic(buzz);
    return false; // the server's answer draws it
  };
  act['cable:price'] = (d, ctx) => {
    const { price, max } = wheel(ctx);
    ctx.ui.price = Math.max(0, Math.min(max, price + Number(d.step)));
    ctx.sfx.play('click');
    ctx.fx.haptic('tap');
  };
  act['cable:offer'] = (_d, ctx) => send(ctx, { kind: 'offer', price: wheel(ctx).price }, 'clack', 'clack');
  act['cable:wish'] = (d, ctx) => {
    const by = Number(d.step);
    const k = ctx.send({ t: 'act', kind: 'wish', by });
    if (!k) return false;
    ctx.ui.taps = [...(ctx.ui.taps || []).filter((x) => !ctx.done(x.k)), { k, by }];
    ctx.sfx.play('click');
    ctx.fx.haptic('tap');
  };
  act['cable:buy'] = (_d, ctx) => send(ctx, { kind: 'buy' }, 'coin', 'coin');
  act['cable:shout'] = (_d, ctx) => send(ctx, { kind: 'shout' }, 'alarm', 'alarm');

  GL.views.cable = { household: player, producer: player, guardian };
})();
