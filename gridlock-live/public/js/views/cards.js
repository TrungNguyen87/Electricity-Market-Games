// The secret cards on the phone (rules: server/cards.js, texts: GL.CARDS, GL.TRICKS and GL.RIVALS in js/content.js, styles: css/cards.css, all .cd-*).
//
//   GL.views.cards.bar(ctx)      the bar at the bottom, from the briefing on (in The Sunny Bargain: from the bill of day 1). It opens the sheet where you
//                                choose your card and use it
//   GL.views.cards.hunt(ctx)     phase HUNT: point at somebody; the Guardian inspects
//   GL.views.cards.money(ctx)    the result page: what happened to your bank
//
// The bar looks the same for everybody, whatever card they have: a neighbour must not be able to see it. "Ready for this round" means that
// the trick is on, or that the generator is rented, or only that somebody who plays fair has looked at the card. Playing fair also has a
// button, so everybody taps on something.
(function () {
  const GL = window.GL;
  const { esc, signed } = GL;
  const K = GL.kit;
  const panel = (inner, o) => GL.art.panel(inner, o);
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const euro = (n) => (n ? signed(n) : '€0');
  const tricks = (n) => `${n} dirty ${n === 1 ? 'trick' : 'tricks'}`;
  const isGuard = (ctx) => ctx.me.role === 'GUARDIAN';
  const trickOf = (ctx) => (isGuard(ctx) ? GL.TRICKS.GUARDIAN : GL.TRICKS[ctx.pub.level][ctx.me.role]);
  const face = (id, cls) => `<span class="cd-face is-${id} ${cls || ''}" aria-hidden="true">${GL.CARDS[id].icon}</span>`;
  const nameOf = (pub, id) => (pub.cards.hunt.suspects.find((s) => s.id === id) || {}).name || '';
  const caught = (pub, id) => pub.cards.hunt.picks.some((p) => p.id === id && p.caught);

  /** One place per trick that the grid can take, and what was played in the last round (of very many tricks only the first ones). */
  function meter(count, limit) {
    const n = Math.min(limit + 7, Math.max(count, limit));
    return `<span class="cd-meter${count > limit ? ' is-over' : ''}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < count ? 'is-on' : ''}${i >= limit ? ' is-over' : ''}"></i>`).join('')}</span>`;
  }

  // ───────────── choosing ─────────────
  function option(ctx, id) {
    const { me, pub } = ctx;
    const E = pub.cards.eur;
    const c = GL.CARDS[id];
    const t = trickOf(ctx);
    const sel = me.cards.chosen && me.cards.card === id;
    const more = isGuard(ctx) && c.guard ? c.guard(E) : c.plus(E);
    return `<button type="button" role="radio" aria-checked="${sel}" class="cd-opt is-${id}${sel ? ' is-sel' : ''}" data-act="card:pick" data-card="${id}" data-key="cd-${id}">
      ${face(id)}<span class="cd-opt-t"><b>${c.name}${id === 'dirty' ? `: <em>${esc(t.name)}</em>` : ''}</b><span>${esc(c.text(E, t))} ${esc(more)}</span></span>
      <span class="cd-tick" aria-hidden="true">${sel ? K.svgUse('check') : ''}</span></button>`;
  }
  const swap = (m) => `<div class="cd-swap" role="radiogroup" aria-label="Take another card">${['fair', 'dirty', 'generator'].map((id) => `<button type="button" role="radio" aria-checked="${m.card === id}" class="${m.card === id ? 'is-sel' : ''}" data-act="card:pick" data-card="${id}"><i aria-hidden="true">${GL.CARDS[id].icon}</i>${GL.CARDS[id].name}</button>`).join('')}</div>`;
  const options = (ctx) => `<div class="cd-opts" role="radiogroup" aria-label="Your secret card">${['fair', 'dirty', 'generator'].map((id) => option(ctx, id)).join('')}</div>`;
  const danger = (pub) => `<p class="cd-danger"><i aria-hidden="true">⚠️</i><span>The grid can take <b>${tricks(pub.cards.limit)}</b> per round, from all players together. One more, and the lights go out: no trick pays, and everybody loses €${pub.cards.eur.loss}, also who plays fair. Then the cards are over for this level.</span></p>`;

  // ───────────── the bar and the sheet ─────────────
  const lastRound = (pub) => GL.cardRounds(pub).pop();
  const roundKey = (pub) => `${pub.level}:${pub.cards.round}`;

  /** What everybody knows: the tricks of the last round. `full` = in the open sheet, where there is room to explain the limit. */
  function status(pub, full) {
    const last = lastRound(pub);
    const { limit, over } = pub.cards;
    if (over) return full ? `Lights out: ${tricks(last.count)} in one round, and the grid can take ${limit}. Now everybody watches.` : 'Lights out: no more cards in this level';
    if (!last) return `The grid can take ${tricks(limit)} per round${full ? ', from all players together. One more, and the lights go out.' : ''}`;
    if (last.dark && last.dark !== 'tricks') return `Last round: lights out, ${tricks(last.count)}`;
    return `${last.dark ? 'Lights out!' : 'Last round:'} ${tricks(last.count)}${full ? ` from all players together. The grid can take ${limit}.` : `, limit ${limit}`}`;
  }

  /** Is there still something to do with your card in this round? Who plays fair is ready after one look at the card. */
  function ready(ctx) {
    const { pub, me, ui } = ctx;
    const calm = me.cards.card === 'fair' || (isGuard(ctx) && me.cards.card === 'dirty');
    return me.cards.armed || (calm && ui.seen === roundKey(pub));
  }

  /** A card is asleep for a moment: a race runs, or the envelopes are open. When does it work again? */
  function asleep({ pub, me }) {
    const d = pub.day;
    if (me.cards.armed) return 'It is on, until this part of the day is over.';
    const [more, when] = {
      auction: () => [d.round < 2, 'when you write the next envelope'],
      balance: () => [d.slot < 3, 'in the next part of the day'],
      race: () => [d.plan.some((r, i) => i > d.at && !(d.result && d.result.dark && r.round === d.round)), 'before the next race starts'], // a cable that is too hot: no more races in this part of the day
    }[pub.level]();
    return more ? `You can use it again ${when}.` : 'You can not use it any more in this level.';
  }

  /** What you can do with your card now. Everybody gets a button, so nobody can see who plays dirty. */
  function action(ctx) {
    const { pub, me, ui } = ctx;
    const m = me.cards;
    const E = pub.cards.eur;
    const c = GL.CARDS[m.card];
    const t = trickOf(ctx);
    const btn = (cls, text, small, attrs = `data-act="card:use" data-on="${m.armed ? 0 : 1}"`) => `<button type="button" class="cd-use ${cls}" ${attrs}><b>${text}</b><small>${small}</small></button>`;
    const busy = `data-act="card:busy"`;
    if (pub.cards.over && (m.card === 'generator' || (m.card === 'dirty' && !isGuard(ctx)))) return `<p class="cd-lead"><b>No more cards in this level.</b> Too many tricks made the lights go out. Now everybody watches, so ${m.card === 'dirty' ? 'you cannot play a trick any more' : 'nobody rents out a generator any more'}.</p>`;
    const wait = `<p class="cd-lead"><b>${pub.level === 'market' ? 'You can use it on day 2.' : 'The first round is clean.'}</b> ${pub.level === 'market' ? 'Then open' : 'After that: open'} this bar and press the button${pub.level === 'market' ? '' : ', in every round'}.</p>`;
    if (m.card === 'dirty' && isGuard(ctx)) return `<p class="cd-lead">${esc(t.text)} You use this card in the hunt, when the level is over.</p>${m.canUse ? btn('is-calm', 'Look busy', 'so nobody can see your card', busy) : ''}`;
    if (m.card === 'fair') return `<p class="cd-lead">${esc(isGuard(ctx) ? c.guard(E) : `${c.text(E)} ${c.plus(E)}`)}</p>${m.canUse ? btn('is-calm', 'Look busy', 'so nobody can see your card', busy) : ''}`;
    if (!m.canUse) return `<p class="cd-lead">${esc(c.text(E, t))}</p>${m.open ? wait : `<p class="cd-lead"><b>${asleep(ctx)}</b></p>`}`;
    if (m.card === 'generator') return `<p class="cd-lead">${esc(c.plus(E))}</p>${m.armed ? btn('is-on', 'Your generator is ready', 'tap to cancel') : btn('', 'Rent it for this round', `costs €${E.rent}`)}`;
    // both texts fit on one line, also on a phone of 320 px: the button does not grow under the finger
    const later = `2 × ${GL.TRICK_PRICE[pub.level]}`;
    const [worth, short] = m.worth == null ? [`you get ${later}`, later] : [`brings €${m.worth} at the price of now`, `now €${m.worth}`];
    return `<p class="cd-lead">${t.icon} ${esc(t.text)}</p>${m.armed ? btn('is-on', 'Your trick is on', `${short} · tap to cancel`) : btn('', 'Play the trick this round', worth)}`;
  }

  /** What your card and the tricks of others did to your money in this level. */
  function sofar(ctx) {
    const { me, pub } = ctx;
    const m = me.cards;
    const E = pub.cards.eur;
    const rows = [];
    const saved = m.runs.filter(Boolean).length;
    const dark = pub.cards.rounds.filter((r) => r.dark).length - saved;
    if (m.tricks.length) rows.push(['😈', tricks(m.tricks.length), sum(m.tricks)]);
    if (m.runs.length) rows.push(['🛢️', 'Your generator', saved * E.win - m.runs.length * E.rent]);
    if (dark) rows.push(['🌑', 'Lights out', -dark * E.loss]);
    if (m.cost) rows.push(['💸', 'Dirty tricks of others', -m.cost]);
    return rows.length ? `<ul class="cd-rows">${rows.map(([i, t, n]) => `<li><i aria-hidden="true">${i}</i><span>${t}</span><b class="${n > 0 ? 't-good' : n < 0 ? 't-bad' : ''}">${euro(n)}</b></li>`).join('')}</ul>` : '';
  }

  function bar(ctx) {
    const { pub, me, ui } = ctx;
    const m = me.cards;
    if (pub.phase !== 'HUNT') ui.pick = null; // the suspect of the last hunt
    if (!m || !(m.open || ['BID', 'LIVE', 'TRADE', 'RACE'].includes(pub.phase))) {
      ui.open = false; // it does not come back by itself in the next level
      return '';
    }
    const must = m.open && !m.chosen;
    const fresh = must || (m.canUse && ui.seen !== roundKey(pub)); // the same light for everybody
    const last = lastRound(pub);
    const small = must ? 'Secret until the podium' : m.canUse ? (ready(ctx) ? '✓ Ready for this round' : 'Tap: use it in this round?') : status(pub);
    const until = pub.level === 'market' ? 'until the market of day 2 closes' : 'until the first round is over';
    const c = GL.CARDS[m.card];
    const t = trickOf(ctx);
    const sheet = ui.open ? `<div class="cd-shade" data-act="card:close" data-key="cd-shade"></div>
      <section class="cd-sheet gl-panel" data-key="cd-sheet" role="dialog" aria-label="Your secret card">
        <header class="cd-sheet-h">${must ? `<span class="cd-back" aria-hidden="true">${K.svgUse('spark')}</span>` : face(m.card)}<h2>${must ? 'Choose your secret card' : m.card === 'dirty' ? esc(t.name) : c.name}</h2><button type="button" class="cd-x" data-act="card:close" aria-label="Close">${K.svgUse('x')}</button></header>
        ${must ? '' : `<div class="cd-act">${action(ctx)}</div>`}
        ${sofar(ctx)}
        ${must ? '' : `<p class="cd-last">${last ? meter(last.count, pub.cards.limit) : ''}<span>${esc(status(pub, true))}</span></p>`}
        ${m.open ? `<div class="cd-change">${must ? options(ctx) + danger(pub) : swap(m)}<p class="cd-foot">${must ? 'Your card is secret until the podium, at the end of the game. No choice? Then you play fair.' : `✓ Chosen. You can change it ${until}.`}</p></div>` : ''}
      </section>` : '';
    return `<div class="cd-dock" data-key="cd-dock">${sheet}
      <button type="button" class="cd-bar${must ? ' is-must' : ''}${fresh ? ' is-fresh' : ''}" data-act="card:toggle" data-on="${ui.open ? 0 : 1}" aria-expanded="${!!ui.open}"><span class="cd-back" aria-hidden="true">${K.svgUse('spark')}</span><span class="cd-bar-t"><b>${must ? 'Pick your secret card' : 'Your secret card'}</b><small>${esc(small)}</small></span>${fresh ? '<span class="cd-dot"><span class="gl-sr">You can use it now</span></span>' : ''}<span class="cd-chev" aria-hidden="true">${ui.open ? '▾' : '▴'}</span></button></div>`;
  }

  // ───────────── the hunt ─────────────
  const SEEN = (n) => (n ? `<span class="cd-n" title="named in ${n} tips">👀 ${n}<span class="gl-sr"> times in a tip</span></span>` : '');
  const VOTE = (n) => (n ? `<span class="cd-n is-vote">👉 ${n}<span class="gl-sr"> players point here</span></span>` : '');

  /** One inspection. `by` = the Guardian, or nobody: then the class did it. */
  function verdict(p, i) {
    return `<li class="${p.caught ? 'is-caught' : ''}" data-key="vd-${i}"><i aria-hidden="true">${p.caught ? '🚨' : '🔎'}</i><span><b>${esc(p.name)}</b>${p.caught ? ` is caught${p.by ? '' : p.paper ? ' by the newspaper' : ' by the class'}! ${tricks(p.tricks)}.` : p.by ? ': nothing found.' : ': the class found nothing.'}</span>${p.caught ? `<b class="t-bad">${euro(-p.eur)}</b>` : ''}</li>`;
  }

  /** Your own part in the hunt. Only you can see it. */
  function mine(ctx) {
    const { me, pub } = ctx;
    const m = me.cards;
    const E = pub.cards.eur;
    const over = pub.cards.hunt.stage === 'verdict';
    const out = m.picks.map((p) => ({
      caught: ['good', '🕵️', `You caught ${p.name}, and you get €${E.reward}.`],
      hush: p.news ? ['bad', '📰', `${p.name} paid you €${E.hush}, but it is in the newspaper, and you pay €${E.scandal}.`] : ['good', '🤫', `${p.name} is a cheat, and pays you €${E.hush}. Nobody knows.`],
      exposed: ['bad', '📰', `The class caught ${p.name}. Now everybody knows about you: no hush money, and you pay €${E.scandal}.`],
      again: ['bad', '📰', `${p.name} paid you for the second time, and now it is in the newspaper: no hush money, and you pay €${E.scandal}.`],
      innocent: ['bad', '🙈', `${p.name} did nothing wrong, so you pay €${E.wrong}.`],
    })[p.result]);
    if (m.inspected === 'caught') out.push(['bad', '🚨', 'You are caught. All your trick money is gone, and you pay the fine.']);
    if (m.inspected === 'hush') out.push(['bad', '🤫', `The Guardian found out, and keeps quiet for €${E.hush}. The trick money is yours.`]);
    if (m.inspected === 'innocent') out.push(['good', '😇', `You were inspected${m.visits > 1 ? ' twice' : ''}, and you are innocent. You get €${E.wrong * m.visits}.`]);
    if (m.pointed && caught(pub, m.pointed)) out.push(['good', '👉', `You pointed at a cheat, and you get €${E.finder}.`]);
    if (m.accused) out.push(['bad', '👉', `You pointed at an innocent player, and you pay €${m.accused}.`]);
    if (over && m.tricks.length && !m.inspected) out.push(sum(m.tricks) ? ['good', '😈', `You got away with it: ${euro(sum(m.tricks))}.`] : ['', '😈', 'Nobody caught you, but the lights went out, so your trick earned nothing.']);
    if (over && m.share) out.push(['good', '⚖️', `You played fair. Your share of the fines: €${m.share}.`]);
    if (over && !out.length) out.push(['', '🏦', m.card === 'fair' ? 'You played fair. Nobody paid a fine, so there is nothing to share.' : 'Nobody looked at you.']);
    return out.map(([tone, icon, text]) => `<p class="cd-say${tone ? ` is-${tone}` : ''}"><i aria-hidden="true">${icon}</i><span>${GL.withEuros(text)}</span></p>`).join('');
  }

  function hunt(ctx) {
    const { pub, me, ui } = ctx;
    const h = pub.cards.hunt;
    if (!h) return '';
    const guard = isGuard(ctx);
    const left = me.cards.left;
    const over = h.stage === 'verdict';
    const total = sum(pub.cards.rounds.map((r) => r.count));
    const been = (id) => h.picks.some((p) => p.id === id);
    const done = (id) => (guard ? been(id) : caught(pub, id)); // where a Guardian found nothing, the others can still point
    const listen = guard && !over && !!pub.cards.inspectAt; // first the others point
    const right = !guard && caught(pub, me.cards.pointed);
    const cleared = h.picks.filter((p) => !p.caught && p.id !== me.id).pop(); // all fingers that pointed here are free again
    const sel = guard ? (ui.pick && !done(ui.pick) ? ui.pick : null) : me.cards.pointed;
    const quiet = guard && me.cards.card === 'dirty'; // this Guardian keeps quiet for money
    const again = (id) => quiet && !over && me.cards.paid.includes(id); // ... but a second time with the same cheat comes out
    const role = (r) => GL.art.meeple(GL.ROLE[r].color, { size: 's' });
    const tile = (s) => {
      const off = over || right || s.id === me.id || done(s.id) || (guard && !left);
      return `<button type="button" class="cd-who${s.id === sel ? ' is-sel' : ''}" data-act="card:point" data-id="${esc(s.id)}" data-key="who-${esc(s.id)}" aria-pressed="${s.id === sel}"${off ? ' disabled' : ''}>${role(s.role)}<span class="cd-who-t">${esc(s.name)}${s.id === me.id ? ' <em>(you)</em>' : ''}</span><span class="cd-ns">${SEEN(s.tips)}${VOTE(s.votes)}${been(s.id) ? `<span class="cd-n">${caught(pub, s.id) ? '🚨 caught' : '🔎 nothing'}</span>` : again(s.id) ? '<span class="cd-n is-long">🤫 paid you before</span>' : ''}</span></button>`;
    };
    const tips = pub.cards.tips.length ? `<ul class="cd-tips">${pub.cards.tips.map((t, i) => `<li data-key="tip${i}"><b>👀 ${esc(t.name)}</b><span>${t.names.map((n) => `<em class="${n === nameOf(pub, sel) ? 'is-sel' : ''}">${esc(n)}</em>`).join(', ')}</span></li>`).join('')}</ul>` : '';
    const how = guard
      ? left ? `You have <b>${left} ${left === 1 ? 'inspection' : 'inspections'}</b>. ${listen ? 'First see who the others point at (👉).' : `A cheat: <span class="nb">+€${quiet ? pub.cards.eur.hush : pub.cards.eur.reward}</span>. An innocent player gets €${pub.cards.eur.wrong} from you.`}` : `No inspections left. Now the class: with <b>${h.fingers} fingers</b> at one player it can inspect too.`
      : right ? 'Your suspect is caught!'
        : cleared && !me.cards.pointed ? `Nothing found at <b>${esc(cleared.name)}</b>. Point again. You do not believe it? Then point at ${esc(cleared.name)} once more.`
          : `Point at your suspect. Is that one caught? Then you earn €${pub.cards.eur.finder}. With <b>${h.fingers} fingers</b> at one player, the class inspects too.`;
    return K.screen('cd-hunt', `hunt:${pub.level}`, 'cm-bg-wood', `<div class="lvl">
      ${over ? '' : GL.parts.bar(pub.phaseStarted, pub.deadline, `${listen ? 'First listen' : guard ? 'Time to inspect' : 'Time to point'}${pub.deadline ? '' : ' · the host ends the hunt'}`)}
      ${panel(`<p class="cd-big">${tricks(total)} in this level.</p>${over ? '' : `<p class="cd-lead">${how}</p>`}
        ${h.picks.length ? `<ul class="cd-verdicts">${h.picks.map(verdict).join('')}</ul>` : ''}${h.scandal ? '<p class="cd-say is-bad"><i aria-hidden="true">📰</i><span>In the newspaper: a Guardian took hush money!</span></p>' : ''}
        ${mine(ctx)}`, { cls: 'navy lv-card', title: over ? 'The hunt is over' : guard ? 'Who will you inspect?' : 'Who did it?' })}
      ${over ? '' : panel(`${tips ? `<p class="cd-lead">In every tip, <b>at least one</b> of the names is right.</p>${tips}` : ''}<div class="cd-whos">${h.suspects.map(tile).join('')}</div>`, { cls: 'navy lv-card', title: 'Suspects' })}
      ${guard && left && !over ? `<div class="cd-go-wrap"><button type="button" class="cd-use is-go" data-act="card:inspect"${sel && !listen ? '' : ' disabled'}><b>${listen ? 'You can inspect in a moment…' : sel ? `Inspect ${esc(nameOf(pub, sel))}` : 'Tap on a suspect'}</b>${sel && again(sel) ? '<small>paid you before: a second time comes out</small>' : ''}</button></div>` : ''}
      ${over ? K.waiting('Next: your result…') : ''}
    </div>`);
  }

  // ───────────── the money of a level ─────────────
  function money(ctx) {
    const { pub, me } = ctx;
    const s = me.scores[pub.level];
    if (!s) return '';
    const row = (l) => `<li class="cm-note is-${l.eur < 0 ? 'bad' : 'good'}" data-key="m-${esc(l.k)}"><span class="cm-note-ic" aria-hidden="true">${esc(l.icon)}</span><span class="cm-note-t">${esc(l.text)}</span><span class="cm-note-v">${K.eurCoin(l.eur)}</span></li>`;
    // The others see your bank without the money of the secret cards (pub.masked). So your place counts that money, and the podium can still surprise you.
    const list = (pub.players || []).filter((p) => !p.pending);
    const rank = GL.rankOf(list, me.id);
    const open = (list.find((p) => p.id === me.id) || me).bank;
    const place = `${list.filter((p) => p.bank === open).length > 1 ? 'shared ' : ''}${K.ordinal(rank)} of ${list.length}`;
    const text = list.length < 2 ? 'You are the only player' : pub.masked ? `The others see ${GL.eur(open)}: ${place}` : `${place}, the richest player wins`;
    return `<article class="cm-card gl-panel cm-res cd-money">${K.ribbon('Your bank', 'red')}
      <ul class="cm-notes">${s.bank.lines.map(row).join('')}</ul>
      <p class="cd-total"><span>This level</span><b class="${s.bank.eur < 0 ? 't-bad' : 't-good'}">${euro(s.bank.eur)}</b></p>
      <div class="cm-rank"><span class="cm-rank-n${rank === 1 ? ' is-first' : ''}">${rank}</span><div><b>You have ${GL.eur(me.bank)}</b><span>${text}</span></div>${K.meepleOf(me.role, 'm')}</div>${pub.masked && list.length > 1 ? '<p class="cd-mask"><i aria-hidden="true">🎭</i> The money of your cards stays secret until the podium.</p>' : ''}</article>`;
  }

  // ───────────── actions ─────────────
  const seen = (ctx) => { ctx.ui.seen = roundKey(ctx.pub); };
  Object.assign(GL.actions, {
    'card:pick'(d, ctx) {
      ctx.send({ t: 'card', card: d.card });
      ctx.fx.haptic('clack');
      ctx.sfx.play('click');
      return false;
    },
    'card:use'(d, ctx) {
      seen(ctx);
      ctx.send({ t: 'use', on: d.on === '1' });
      ctx.fx.haptic('clack');
      ctx.sfx.play('click');
    },
    'card:busy'(d, ctx) { // nothing happens, except that it looks the same from the outside
      seen(ctx);
      ctx.ui.open = false;
      ctx.fx.haptic('clack');
      ctx.sfx.play('click');
    },
    'card:toggle'(d, ctx) {
      ctx.ui.open = d.on === '1';
      if (ctx.me.cards.canUse) seen(ctx);
      ctx.fx.haptic('tap');
    },
    'card:close'(d, ctx) {
      ctx.ui.open = false;
    },
    'card:point'(d, ctx) {
      ctx.fx.haptic('tap');
      if (isGuard(ctx)) ctx.ui.pick = d.id;
      else ctx.send({ t: 'point', id: d.id });
    },
    'card:inspect'(d, ctx) {
      if (!ctx.ui.pick) return;
      ctx.send({ t: 'inspect', id: ctx.ui.pick });
      ctx.fx.haptic('clack');
      ctx.ui.pick = null;
    },
  });

  // ───────────── lights out, and what the tricks of others cost: once per round ─────────────
  let shown = '';
  let waiting = null;
  GL.onRender((root, ctx) => {
    const { pub, me } = ctx;
    if (!pub || !me || !pub.cards || me.pending) return;
    if (waiting && waiting.step !== pub.stepKey) waiting.show(); // the host already went on
    const r = pub.cards.rounds[pub.cards.rounds.length - 1];
    const key = r ? `${pub.level}:${r.round}` : `${pub.level}:-`;
    if (shown === key) return;
    const first = !shown;
    shown = key;
    if (first || !r || !r.dark) return; // the first state after a reload is old news
    const run = me.cards.runs[me.cards.runs.length - 1] === true;
    const E = pub.cards.eur;
    const why = GL.DARK[r.dark];
    const after = GL.afterDark(pub, r);
    const el = document.createElement('div');
    el.className = `cd-dark${run ? ' is-run' : ''}`;
    el.setAttribute('role', 'alert');
    el.innerHTML = `<div><i aria-hidden="true">${run ? '🛢️' : '🌑'}</i><b>LIGHTS OUT!</b><strong>${esc(why.title)}</strong><span>${esc(why.text(r, pub.cards.limit))}</span><em>${run ? `Your generator runs: +€${E.win}` : `You lose €${E.loss}`}</em>${after ? `<span>${after}</span>` : ''}</div>`;
    el.addEventListener('click', () => el.remove());
    const show = () => {
      clearTimeout(timer);
      waiting = null;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 4200);
      ctx.fx.haptic('trip');
      ctx.sfx.play('buzz');
    };
    // In The Sunny Bargain the big screen first pours all the bricks (js/host/board.js): the lights go out in the room and on the phones together.
    waiting = { step: pub.stepKey, show };
    const timer = setTimeout(show, pub.phase === 'CLEARING' ? 5000 : 0);
  });

  GL.views.cards = { bar, hunt, money };
})();
