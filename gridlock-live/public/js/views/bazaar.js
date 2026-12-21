// Fix-It Bazaar / Cable crunch / Live grid for Households + Producers (owner: bazaar).
// Look: docs/art/08-intraday-bazaar-fixit-shop.jpg (primary), 09 east-west map, 05 yard (cracked bricks), 06 desk (assist plates), 02 bricks.
//
//   GL.views.bazaar = { household:{intraday,gopacs,live}, producer:{intraday,gopacs,live} }      (merged, never replaced)
//   GL.actions['bazaar:*']   slot (tab), more, buy, list, cancel, gop, assist      -> exactly ONE ws message per tap
//   ctx.ui (S.ui.bazaar)     i:{sel,all}  = intraday slot tab / "show all offers"      (reset on every phase entry)
//
// Live data only from pub / me (contract 2.4b): pub{phase,level,market{price},holes,listings,actors,events,gop,live,slotLog,settings,counts},
// me{holes,spare,gasSpare,bought,soc,region,gopCaps,assistCap,ledger,locked,net}.  Nothing authoritative is computed here: the only
// derived numbers are the ones the engine itself prints (unfixed fee = price + 100, live help = price + 100 / flat 40).
// One-shot effects (coin flights, clink, matched-pair arc) are keyed off ledger / relief DELTAS between two renders, never off a broadcast.
(function () {
  'use strict';
  const GL = window.GL;
  const A = GL.art;
  const esc = GL.esc;
  const SLOTS = GL.SLOTS;
  const SK = ['night', 'morning', 'afternoon', 'evening'];

  // ───────────────────────────── numbers the engine prints (see server/engine.js) ─────────────────────────────
  const PRESS = 100; // short fee / emergency pay = day-ahead price + 100
  const DOWN_PAY = 40; // flat pay for soaking up a surplus brick
  const SOC_CAP = 2;
  const HZ_WARN = 0.15;
  const HZ_BLACK = 0.4;
  const BLACKOUT_FINE = 100;
  const PRICES = [30, 50, 70, 90, 110];
  const SHOW_STALLS = 3;
  const SHOW_CUBES = 8;

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : isFinite(+v) && v !== '' && v != null ? +v : d);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const reduced = () => !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
  const coin = (t, kind, size) => A.coin(t, { kind: kind || 'plain', size: size || 'm' });
  const sk = (s) => SK[clamp(s | 0, 0, 3)];
  const play = (n) => { try { GL.sfx.play(n); } catch (e) { /* cosmetic */ } };

  // ───────────────────────────── one-shot memory (module level: survives re-renders, not part of the DOM) ─────────────────────────────
  const Z = { key: '', base: null, maxSecs: 0, buy: {}, tap: {}, cancel: {} };

  // ───────────────────────────── small building blocks ─────────────────────────────
  function skyArt(s, cls) {
    return `<svg class="${cls}" viewBox="0 0 300 60" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href="#gl-sky-${clamp(s, 0, 3)}"/></svg>`;
  }
  const slotIc = (s, cls) => `<svg class="${cls || 'bz-ic'}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#gl-ic-${sk(s)}"/></svg>`;

  // the painted ribbon banner (art 08 top / art 09 title)
  function ribbon(titleHtml, sub, note) {
    return `<header class="bz-ribbon"><span class="bz-rib-tail l" aria-hidden="true"></span><span class="bz-rib-tail r" aria-hidden="true"></span>
      <div class="bz-rib-main"><h2 class="bz-rib-title">${titleHtml}</h2>${sub ? `<p class="bz-rib-sub">${sub}${note ? ` <small>${note}</small>` : ''}</p>` : ''}</div></header>`;
  }

  // satellite alert strip: the radar events the server already revealed
  function radar(ctx) {
    const ev = (ctx.pub.events || []).filter((e) => e.revealed || e.known);
    if (!ev.length) return '';
    return `<div class="bz-radar" role="note" aria-label="Weather radar alerts"><span class="bz-radar-tag"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 12.5a8.5 8.5 0 0 0 8.5 8.5l-1-4.2 3.6-3.6-4.2-1z" fill="currentColor" transform="rotate(-8 12 12)"/><path d="M13 4a7 7 0 0 1 7 7M13 8a3 3 0 0 1 3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>Radar</span>
      <ul>${ev.map((e) => `<li data-key="ev${esc(e.id)}">${slotIc(e.slot, 'bz-ic')}<span class="bz-ev-ic" aria-hidden="true">${esc(e.icon)}</span><span><b>${SLOTS[e.slot]}</b> ${esc(e.label)}</span></li>`).join('')}</ul></div>`;
  }

  // ───────────────────────────── the brass stopwatch (SVG ring + hand + digits, updated 4x/s by tickWatches) ─────────────────────────────
  const WATCH_R = 33;
  const WATCH_C = 2 * Math.PI * WATCH_R;
  const WATCH_TICKS = (() => {
    let minor = '', major = '';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r0 = i % 5 === 0 ? 33.2 : 36.6;
      const x0 = 60 + Math.sin(a) * 39.4, y0 = 74 - Math.cos(a) * 39.4;
      const x1 = 60 + Math.sin(a) * r0, y1 = 74 - Math.cos(a) * r0;
      const seg = `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
      if (i % 5 === 0) major += seg;
      else minor += seg;
    }
    return `<path d="${minor}" class="bz-tk"/><path d="${major}" class="bz-tk mj"/>`;
  })();

  // two exposed brass gears behind the hand (the art-08 stopwatch is a see-through clockwork)
  function gearD(cx, cy, ro, ri, n) {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, st = (Math.PI * 2) / n;
      [[ri, a], [ro, a + st * 0.16], [ro, a + st * 0.4], [ri, a + st * 0.56]].forEach((q, j) => { d += (i === 0 && j === 0 ? 'M' : 'L') + (cx + Math.cos(q[1]) * q[0]).toFixed(1) + ' ' + (cy + Math.sin(q[1]) * q[0]).toFixed(1); });
    }
    return d + 'Z';
  }
  const WATCH_GEARS = `<g class="bz-gears"><path d="${gearD(52, 60, 14, 11, 12)}"/><circle cx="52" cy="60" r="4"/><path d="${gearD(75, 66, 9.5, 7.2, 9)}"/><circle cx="75" cy="66" r="2.6"/></g>`;

  function secsOf(pub) {
    return GL.secsLeft(pub);
  }
  function totalFor(ctx, kind) {
    const st = ctx.pub.settings || {};
    const base = kind === 'intraday' ? st.intradaySec : kind === 'gopacs' ? st.gopacsSec : st.liveSlotSec;
    const left = secsOf(ctx.pub);
    Z.maxSecs = Math.max(Z.maxSecs || 0, left || 0);
    return Math.max(num(base, 60), Z.maxSecs, 1);
  }
  function watch(ctx, o) {
    o = o || {};
    const pub = ctx.pub;
    const left = secsOf(pub);
    const total = totalFor(ctx, o.kind);
    const f = left == null ? 0 : clamp(left / total, 0, 1);
    const low = left != null && left <= 10 && !pub.paused && left > 0 - 1;
    const clock = left == null ? '--:--' : GL.clock(left);
    const cap = pub.paused ? 'PAUSED' : o.cap || 'GATES CLOSING';
    const ang = (1 - f) * 360;
    return `<div class="bz-watch${low ? ' is-low' : ''}${o.small ? ' is-small' : ''}" data-bz-watch data-total="${total}" style="--f:${f.toFixed(3)}" role="timer" aria-label="${esc(cap)}: ${esc(clock)}">
      <svg viewBox="0 0 120 134" aria-hidden="true" focusable="false">
        <defs><radialGradient id="bz-wf" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="#fffaf0"/><stop offset=".7" stop-color="#f3e6c2"/><stop offset="1" stop-color="#dcc690"/></radialGradient></defs>
        <circle cx="60" cy="9" r="6.5" class="bz-ringloop"/><rect x="51" y="12" width="18" height="12" rx="3" class="bz-brass"/>
        <rect x="92" y="23" width="12" height="14" rx="3.5" class="bz-brass" transform="rotate(38 98 30)"/><rect x="16" y="23" width="12" height="14" rx="3.5" class="bz-brass" transform="rotate(-38 22 30)"/>
        <circle cx="60" cy="74" r="52" class="bz-bezel"/><circle cx="60" cy="74" r="45.5" class="bz-bezel-in"/><circle cx="60" cy="74" r="43" fill="url(#bz-wf)"/>
        ${WATCH_GEARS}
        <circle cx="60" cy="74" r="${WATCH_R}" class="bz-track"/>
        <circle cx="60" cy="74" r="${WATCH_R}" class="bz-arc" stroke-dasharray="${(f * WATCH_C).toFixed(1)} 300" style="transform:rotate(${(ang - 90).toFixed(1)}deg)"/>
        ${WATCH_TICKS}
        <g class="bz-hand" style="transform:rotate(${ang.toFixed(1)}deg)"><path d="M60 74V41" /><path d="M60 74V82" class="tail"/></g>
        <circle cx="60" cy="74" r="4.6" class="bz-hub"/>
        <circle cx="60" cy="74" r="51" class="bz-redring"/>
      </svg>
      <span class="bz-watch-time">${esc(clock)}</span>
      <span class="bz-watch-cap">${low ? '⏰ ' : ''}${esc(cap)}</span></div>`;
  }

  // ───────────────────────────── slot tabs (role=tablist) ─────────────────────────────
  function tabs(sel, badges) {
    return `<div class="bz-tabs" role="tablist" aria-label="Time of day">${[0, 1, 2, 3]
      .map((s) => {
        const b = badges(s);
        return `<button type="button" role="tab" id="bz-tab-${s}" class="bz-tab sk-${s}${s === sel ? ' is-sel' : ''}${b.hot ? ' is-hot' : ''}" aria-selected="${s === sel}" aria-controls="bz-panel" tabindex="${s === sel ? 0 : -1}" data-act="bazaar:slot" data-slot="${s}" data-key="tab${s}" aria-label="${SLOTS[s]}: ${esc(b.aria)}">
          ${skyArt(s, 'bz-tab-art')}<span class="bz-tab-name">${slotIc(s, 'bz-tab-ic')}<b>${SLOTS[s]}</b></span><span class="bz-tab-badges" aria-hidden="true">${b.html}</span></button>`;
      })
      .join('')}</div>`;
  }

  // ───────────────────────────── bricks on the table ─────────────────────────────
  function cubes(kind, n, o) {
    o = o || {};
    n = Math.max(0, n | 0);
    const size = o.size || (n <= 4 ? 'l' : 'm');
    const vis = Math.min(n, o.max || (size === 'l' ? 4 : SHOW_CUBES));
    let h = '';
    for (let i = 0; i < vis; i++) h += A.brick(kind, { size, decorative: true, cls: kind === 'cracked' && (i >= 3 || o.calm) ? 'calm' : '' });
    return `<span class="bz-cubes k-${kind} sz-${size}">${h}${n > vis ? `<b class="bz-more-n">+${n - vis}</b>` : ''}</span>`;
  }
  function stamp(text, sub, tone) {
    return `<div class="bz-stamp-wrap"><div class="bz-stamp t-${tone || 'ok'}" role="img" aria-label="${esc(text + '. ' + (sub || ''))}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${esc(text)}</b></div>${sub ? `<p class="bz-stamp-sub">${esc(sub)}</p>` : ''}</div>`;
  }

  const actorOf = (pub, id) => (pub.actors || []).find((a) => a.id === id) || null;
  const meepleFor = (flex, actor) => (flex ? 'grey' : actor && actor.role === 'PRODUCER' ? 'orange' : 'blue');

  // one stall on the OFFER side of the table
  function stall(ctx, l, o) {
    const { pub, me } = ctx;
    const mine = l.sellerId === me.id;
    const flex = l.sellerId === 'flexco';
    const actor = actorOf(pub, l.sellerId);
    const prod = actor && actor.role === 'PRODUCER';
    const kind = flex ? 'flex' : prod ? 'spare' : 'battery';
    const who = flex ? 'FlexCo' : mine ? 'You' : l.seller;
    // the engine publishes what the brick is (battery | solar | wind | gas | flex); older servers omit it -> role-based guess
    const tech = flex ? 'flex' : l.tech || (prod ? 'gas' : 'battery');
    const SPARE = { solar: 'Spare sunshine', wind: 'Spare wind', gas: 'Spare gas' };
    const sub = flex ? 'Pricey robot' : mine ? 'Your offer' : prod ? SPARE[tech] || 'Spare brick' : 'Battery';
    const cube = A.brick(flex ? 'import' : ['battery', 'solar', 'wind', 'gas'].includes(tech) ? tech : 'battery', { size: 'm', decorative: true, glow: !flex });
    const meep = flex ? '<span class="bz-bot" aria-hidden="true">🤖</span>' : A.meeple(meepleFor(flex, actor), { size: 'xs', shadow: true });
    let act;
    if (o.canBuy && !mine) {
      const busy = Z.buy[l.id] && Date.now() - Z.buy[l.id].t < 1700;
      const save = o.fee - l.price;
      const saveTxt = save > 0 ? `saves €${save}` : save === 0 ? 'same as the fee' : `€${-save} more than the fee`;
      act = `<button type="button" class="bz-buy${busy ? ' is-busy' : ''}" data-act="bazaar:buy" data-id="${esc(l.id)}" data-slot="${l.slot}" data-price="${l.price}"${busy ? ' disabled' : ''} aria-label="Buy a brick from ${esc(who)} for €${l.price}, ${esc(saveTxt)}"><span class="bz-buy-main">${busy ? 'Buying…' : `Buy for €${l.price}`}</span><small>${esc(saveTxt)}</small></button>`;
    } else {
      act = `<div class="bz-price">${coin('€' + l.price, 'plain', 'm')}</div>`;
    }
    return `<div class="bz-stall k-${kind}${mine ? ' is-mine' : ''}${o.best ? ' is-best' : ''}" data-key="l-${esc(l.id)}">
      ${o.best ? '<span class="bz-best">◆ Cheapest</span>' : ''}
      <div class="bz-stall-top"><span class="bz-stall-cube">${cube}<span class="bz-tok">${meep}</span></span><div class="bz-stall-who"><b class="bz-nm" title="${esc(who)}">${esc(who)}</b>${o.canBuy || flex || mine ? `<small>${esc(sub)}</small>` : ''}</div></div>${act}</div>`;
  }

  // ───────────────────────────── the wooden table ─────────────────────────────
  function table(ctx, s, o) {
    return `<div class="bz-table gl-wood" id="bz-panel" role="tabpanel" aria-labelledby="bz-tab-${s}">
      <i class="bz-coins a" aria-hidden="true"></i><i class="bz-coins b" aria-hidden="true"></i>
      <section class="bz-half bz-offer" aria-label="Offers for sale">${o.offer}</section>
      <section class="bz-half bz-need" aria-label="Needs repair">${o.need}</section>
      <span class="bz-plate l"><span class="gl-plaque dark">Offer</span></span><span class="bz-plate r"><span class="gl-plaque red">Needs repair</span></span></div>`;
  }

  function priceChips(ctx, s, o) {
    const dis = o.disabled ? ' disabled' : '';
    return `<div class="bz-chips" role="group" aria-label="Pick your price for ${esc(SLOTS[s])}">${PRICES.map((p) => `<button type="button" class="bz-pchip${o.hot === p ? ' is-hot' : ''}" data-act="bazaar:list" data-slot="${s}" data-price="${p}"${dis} aria-label="Offer one brick in ${esc(SLOTS[s])} for €${p}"><b>€${p}</b></button>`).join('')}</div>`;
  }

  function lockBtn(ctx, label) {
    return ctx.me.locked
      ? `<button type="button" class="bz-lock is-locked" data-act="unlock"><span aria-hidden="true">✅</span> Locked in - tap to change</button>`
      : `<button type="button" class="bz-lock" data-act="lock"><span aria-hidden="true">🔒</span> ${esc(label)}</button>`;
  }

  // ───────────────────────────── INTRADAY = the Fix-It Bazaar ─────────────────────────────
  function defaultSlot(ctx, holes) {
    const { pub, me } = ctx;
    if (ctx.role === 'producer') {
      let b = holes.findIndex((h) => h > 0);
      if (b >= 0) return b;
      b = [0, 1, 2, 3].find((s) => (me.spare && me.spare[s]) > 0);
      if (b != null) return b;
    } else {
      let best = -1;
      holes.forEach((h, s) => { if (h > 0 && (best < 0 || h > holes[best])) best = s; });
      if (best >= 0) return best;
    }
    const ev = (pub.events || []).find((e) => e.revealed || e.known);
    return ev ? ev.slot : 2;
  }

  function intraday(ctx) {
    const { pub, me, ui } = ctx;
    const fuel = pub.rules && pub.rules.gasFuel;
    const prod = ctx.role === 'producer';
    const I = (ui.i = ui.i || {});
    const pk = `${pub.level}:${pub.phase}`;
    if (I.key !== pk) { Object.keys(I).forEach((k) => delete I[k]); I.key = pk; }
    const holes = (prod ? me.holes : pub.holes) || [0, 0, 0, 0];
    const L = pub.listings || [];
    if (I.sel == null) I.sel = defaultSlot(ctx, holes);
    const s = clamp(I.sel | 0, 0, 3);
    const price = (pub.market && pub.market.price) || [0, 0, 0, 0];
    const fee = price[s] + PRESS;
    const mineAll = L.filter((l) => l.sellerId === me.id);
    const rows = L.filter((l) => l.slot === s).sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
    const myHole = prod ? holes[s] || 0 : 0;
    const buyable = prod && myHole > 0;
    const cheapest = rows.find((l) => l.sellerId !== me.id);
    const bestId = buyable && cheapest ? cheapest.id : null;

    // OFFER half
    const vis = rows.filter((l, i) => i < (I.all ? 10 : SHOW_STALLS) || l.sellerId === me.id);
    const hidden = rows.length - vis.length;
    let offer;
    if (!rows.length) {
      const why = prod && myHole > 0 ? 'Nobody is selling right now. New offers can pop up.' : 'Post an offer!';
      offer = `<div class="bz-empty">${A.brick('ghost', { size: 'm', decorative: true })}<b>The market is quiet…</b><span>${why}</span></div>`;
    } else {
      offer = `<div class="bz-stalls">${vis.map((l) => stall(ctx, l, { canBuy: buyable, best: l.id === bestId, fee })).join('')}</div>`;
      if (hidden > 0 && !I.all) offer += `<button type="button" class="bz-morebtn" data-act="bazaar:more">+${hidden} more offers</button>`;
      if (I.all && rows.length > SHOW_STALLS) offer += `<button type="button" class="bz-morebtn" data-act="bazaar:more">Show fewer</button>`;
    }

    // NEEDS REPAIR half
    let need;
    if (prod) {
      if (myHole > 0) {
        need = `<div class="bz-need-body">${cubes('cracked', myHole)}<div class="bz-need-tx"><b>${plural(myHole, 'brick')} missing</b><span class="bz-fee">${coin('−€' + fee, 'minus', 's')}<em>fee each if unfixed</em></span>${myHole > 1 ? `<span class="bz-fee-sum">≈ −€${myHole * fee} in all</span>` : ''}</div></div>`;
      } else {
        const got = (me.bought && me.bought[s]) || 0;
        need = stamp('All fixed!', got > 0 ? `You repaired ${plural(got, 'brick')}` : 'Nothing to repair here', 'ok');
      }
    } else {
      const h = holes[s] || 0;
      need = h > 0
        ? `<div class="bz-need-body">${cubes('cracked', h)}<div class="bz-need-tx"><b>Producers are short ${plural(h, 'brick')}</b><span>A sale is likely here</span></div></div>`
        : stamp('All good', 'No holes in this time yet', 'calm');
    }

    // tabs
    const tabsHtml = tabs(s, (t) => {
      const h = holes[t] || 0;
      const offs = L.filter((l) => l.slot === t && l.sellerId !== me.id).length;
      const mineHere = L.some((l) => l.slot === t && l.sellerId === me.id);
      const hb = h > 0 ? `<span class="bz-bd">${A.brick('cracked', { size: 'xs', decorative: true, cls: 'calm' })}<b>${h}</b></span>` : prod ? '<span class="bz-bd ok"><b>✓</b></span>' : '';
      const ob = offs > 0 || mineHere ? `<span class="bz-bd">${A.brick('battery', { size: 'xs', decorative: true })}<b>${offs + (mineHere ? 1 : 0)}</b></span>` : '';
      return { html: hb + ob, hot: h > 0, aria: `${prod ? plural(h, 'brick') + ' missing' : plural(h, 'hole') + ' at producers'}, ${plural(offs + (mineHere ? 1 : 0), 'offer')}` };
    });

    // the part under the table
    let under = '';
    let stageShelf = '';
    if (prod) {
      const spare = (me.spare && me.spare[s]) || 0;
      const gasSp = Math.min((me.gasSpare && me.gasSpare[s]) || 0, spare);
      const renew = spare - gasSp;
      const mineHere = mineAll.filter((l) => l.slot === s).length;
      const rk = me.fleet && me.fleet.solar && me.fleet.solar[s] > 0 ? 'solar' : 'wind';
      const gasHint = spare > 0 && renew === 0 && Number.isFinite(fuel) ? `<p class="bz-hint">A gas brick burns €${fuel} of fuel. Ask more than €${fuel}.</p>` : '';
      if (spare < 1 && !mineHere) {
        const other = [0, 1, 2, 3].filter((t) => t !== s && me.spare && me.spare[t] > 0);
        under = `<div class="bz-slim" role="note"><b>No spare brick in ${esc(SLOTS[s])}.</b>${other.length ? `<span>You have spare bricks in:</span><span class="bz-slim-chips">${other.map((t) => `<button type="button" class="bz-jump" data-act="bazaar:slot" data-slot="${t}" aria-label="Show ${esc(SLOTS[t])}: ${plural(me.spare[t], 'spare brick')}">${slotIc(t, 'bz-ic')}<b>${SLOTS[t]}</b><em>${me.spare[t]}</em></button>`).join('')}</span>` : ''}</div>`;
      } else {
        const shelf = `<div class="bz-shelf-row" data-bz-shelf><span class="bz-shelf-cubes">${spare ? A.bricks('gas', gasSp, { size: 'm', decorative: true }) + A.bricks(rk, renew, { size: 'm', decorative: true }) : A.brick('ghost', { size: 'm', decorative: true })}</span>
          <div class="bz-shelf-tx"><b>${spare > 0 ? plural(spare, 'spare brick') : 'No spare brick'}</b><small>${mineHere ? plural(mineHere, 'offer') + ' on the table' : 'Sell for a profit'}</small></div></div>
        ${priceChips(ctx, s, { disabled: spare < 1 })}${gasHint}`;
        const panel = A.panel(shelf, { cls: 'navy bz-shelf', title: `Sell in ${SLOTS[s]}` });
        if (myHole === 0) stageShelf = panel; // nothing to repair here: selling IS the job, keep it under the tabs
        else under = panel;
      }
    } else {
      const soc = me.soc || 0;
      const listed = Math.min(soc, mineAll.length);
      const free = Math.max(0, soc - mineAll.length);
      const slotsHtml = [0, 1].map((i) => (i < free ? A.brick('battery', { size: 'm', decorative: true, glow: true }) : i < free + listed ? `<span class="bz-forsale" role="img" aria-label="On sale for €${mineAll[i - free] ? mineAll[i - free].price : ''}">${A.brick('battery', { size: 'm', decorative: true, cls: 'dim' })}<em>€${mineAll[i - free] ? mineAll[i - free].price : ''}</em></span>` : A.brick('ghost', { size: 'm', decorative: true }))).join('');
      const note = soc === 0 ? 'Battery empty - nothing to sell' : free === 0 ? 'All bricks are on the table' : `${plural(free, 'brick')} ready to sell`;
      const cheap = cheapest ? `Cheapest offer in ${SLOTS[s]}: €${cheapest.price}. Go lower to sell first.` : '';
      const keep = price[s] + PRESS;
      const shelf = `<div class="bz-shelf-row" data-bz-shelf><span class="bz-shelf-cubes">${slotsHtml}</span><div class="bz-shelf-tx"><b>Battery ${soc}/${SOC_CAP}</b><small>${esc(note)}</small></div></div>
        ${priceChips(ctx, s, { disabled: free < 1 })}${cheap ? `<p class="bz-hint">${esc(cheap)}</p>` : ''}`;
      const trade = `<div class="bz-trade" role="group" aria-label="Sell now or keep it"><div class="bz-tr sell"><span class="bz-tr-h">${A.icon('bolt', { size: 18 })} Sell now</span><b>You set the price</b><small>Up to €${PRICES[PRICES.length - 1]} for a brick</small></div>
          <div class="bz-tr keep"><span class="bz-tr-h">${A.icon('battery', { size: 18 })} Keep it</span><b>Help the grid live</b><small>${holes[s] > 0 ? 'Grid likely short: ' : 'If short: '}pays ≈ €${keep}</small></div></div>`;
      stageShelf = A.panel(shelf, { cls: 'navy bz-shelf', title: `Sell a Flex Brick · ${SLOTS[s]}` });
      under = trade;
    }
    // my offers (all slots, each with a cancel button)
    if (mineAll.length) {
      under += `<div class="bz-mine" role="group" aria-label="Your offers"><span class="bz-mine-h">Your offers</span>${mineAll.map((l) => `<div class="bz-mine-row" data-key="m-${esc(l.id)}">${slotIc(l.slot, 'bz-ic')}<span class="nm">${SLOTS[l.slot]}</span>${coin('€' + l.price, 'plain', 's')}<button type="button" class="bz-x" data-act="bazaar:cancel" data-id="${esc(l.id)}" aria-label="Take back your ${esc(SLOTS[l.slot])} offer of €${l.price}"><span aria-hidden="true">✕</span></button></div>`).join('')}</div>`;
    }

    // top-of-yard substation (producer, provided by the yard engineer; skipped silently when missing)
    let sub = '';
    if (prod && GL.widgets && typeof GL.widgets.substation === 'function') {
      try { sub = GL.widgets.substation(ctx, { slot: s }) || ''; sub = sub ? `<div class="bz-sub">${sub}</div>` : ''; } catch (e) { sub = ''; }
    }

    const sum = prod
      ? `${SLOTS[s]}. ${myHole > 0 ? plural(myHole, 'brick') + ' missing' : 'All fixed'}. ${plural(rows.length, 'offer')}${cheapest ? ', cheapest €' + cheapest.price : ''}.`
      : `${SLOTS[s]}. ${(holes[s] || 0) > 0 ? 'Producers are short ' + plural(holes[s], 'brick') : 'No holes'}. ${plural(rows.length, 'offer')}. Battery ${me.soc || 0} of ${SOC_CAP}.`;

    return `<div class="bz bz-intra role-${ctx.role}">
      <p class="gl-sr" aria-live="polite" aria-atomic="true">${esc(sum)}</p>
      <div class="bz-stage">
        ${ribbon('FIX-IT BAZAAR', 'Mend your promise', '(Intraday)')}
        ${radar(ctx)}
        ${tabsHtml}
        ${sub}
        ${stageShelf}
        <div class="bz-watchrow"><span class="bz-sign plus" aria-hidden="true">+€</span>${watch(ctx, { kind: 'intraday' })}<span class="bz-sign minus" aria-hidden="true">−€</span></div>
        ${table(ctx, s, { offer, need })}
      </div>
      ${under}${lockBtn(ctx, 'Done trading')}</div>`;
  }

  // ───────────────────────────── GOPACS = cable crunch ─────────────────────────────
  const REG = { E: { icon: '🌅', name: 'East', line: 'Countryside' }, W: { icon: '🏙️', name: 'West', line: 'The city' } };

  function regionBadge(ctx) {
    const r = ctx.me.region === 'W' ? 'W' : 'E';
    const R = REG[r];
    const card = (k) => {
      const me = k === r;
      return `<div class="bz-rc ${k.toLowerCase()}${me ? ' is-me' : ''}"${me ? '' : ' aria-hidden="true"'}><span class="bz-rc-ic" aria-hidden="true">${REG[k].icon}</span><span class="bz-rc-tx"><b>${REG[k].name}</b>${me ? '<small>You live here</small>' : ''}</span>${me ? `<span class="bz-you">${A.meeple(k === 'E' ? 'green' : 'blue', { size: 's', shadow: true })}<b>YOU</b></span>` : ''}</div>`;
    };
    return `<div class="bz-regions" role="group" aria-label="You live in the ${R.name}: ${R.line}">${card('E')}${card('W')}</div>`;
  }

  // own small cable, only used when the desk widget (GL.widgets.cable) is not loaded
  function miniCable(ctx, s) {
    const g = ctx.pub.gop;
    const x = g.slots[s];
    const cap = Math.max(1, num(g.cap, 3));
    const load = Math.abs(num(x.flow, 0));
    const p = clamp(load / (cap * 2), 0, 1) * 100;
    return `<div class="bz-minicable" role="img" aria-label="${esc(SLOTS[s])} cable: ${load} of ${cap} bricks${x.overload > x.relief ? ', overloaded' : ''}"><span class="bz-mc-e">East</span><span class="bz-mc-tube"><i style="width:${p.toFixed(0)}%"></i><u style="left:50%"></u></span><span class="bz-mc-w">West</span><b>Load ${load}/${cap}</b></div>`;
  }

  function pairsRow(g, s, x, bounty) {
    const ex = x.exporter === 'W' ? 'W' : 'E';
    const eastN = ex === 'E' ? num(x.sponge, 0) : num(x.inject, 0);
    const westN = ex === 'E' ? num(x.inject, 0) : num(x.sponge, 0);
    const n = Math.min(x.overload, 6);
    let h = '';
    for (let i = 0; i < n; i++) {
      const done = i < x.relief;
      h += `<li class="bz-pair${done ? ' is-done' : ''}" data-key="pr-${s}-${i}" data-pair="${s}:${i}"><span class="bz-pm e${i < eastN ? ' on' : ''}">${A.meeple(i < eastN ? 'green' : 'grey', { size: 's' })}<em>E</em></span>
        <svg class="bz-arc2" viewBox="0 0 64 30" aria-hidden="true" focusable="false"><path d="M4 24Q32 -12 60 24" class="base"/><path d="M4 24Q32 -12 60 24" class="gold gl-flow"/></svg>
        <span class="bz-pm w${i < westN ? ' on' : ''}">${A.meeple(i < westN ? 'blue' : 'grey', { size: 's' })}<em>W</em></span>${done ? `<span class="bz-pair-coin" aria-hidden="true">✓</span>` : ''}</li>`;
    }
    return `<div class="bz-pairs"><span class="bz-pairs-h">Matched pairs <b>${x.relief}/${x.overload}</b></span><ul>${h}</ul>${x.overload > n ? `<small>+${x.overload - n} more needed</small>` : ''}</div>`;
  }

  function gopReason(ctx, s, c, x) {
    const { me } = ctx;
    const prod = ctx.role === 'producer';
    if (!c.side) return 'This cable is fine.';
    if (num(x[c.side], 0) >= x.overload) return 'Enough helpers already: this side is full.';
    if (c.side === 'sponge') return prod ? 'You have no sun or wind bricks to turn down here.' : (me.soc || 0) >= SOC_CAP ? 'Your battery is full: nothing to soak up.' : 'Nothing available here.';
    return prod ? 'You have no spare gas to inject.' : (me.soc || 0) < 1 ? 'Your battery is empty: nothing to inject.' : 'Nothing available here.';
  }

  function gopacs(ctx) {
    const { pub, me } = ctx;
    const fuel = pub.rules && pub.rules.gasFuel;
    const prod = ctx.role === 'producer';
    const g = pub.gop;
    const bounty = g ? g.bounty : 0;
    let cards = '';
    const over = g ? g.slots.map((x, s) => (x.overload > 0 ? s : -1)).filter((s) => s >= 0) : [];
    const widgetOk = !!(GL.widgets && typeof GL.widgets.cable === 'function');
    over.forEach((s) => {
      const x = g.slots[s];
      const c = (me.gopCaps && me.gopCaps[s]) || { side: null, cap: 0 };
      const solved = x.relief >= x.overload;
      const sponge = c.side === 'sponge';
      let cab = '';
      if (widgetOk) { try { cab = GL.widgets.cable(ctx, { slot: s }) || ''; } catch (e) { cab = ''; } }
      if (!cab) cab = miniCable(ctx, s);
      let act;
      if (solved) {
        act = `<div class="bz-fixed" role="status">${stamp('Cable fixed!', `${plural(x.relief, 'pair')} matched`, 'ok')}</div>`;
      } else {
        const ready = c.cap >= 1;
        const hint = prod ? (sponge ? 'turns down your sun or wind' : (Number.isFinite(fuel) ? `runs spare gas (fuel −€${fuel})` : 'runs spare gas (fuel cost applies)')) : sponge ? 'charges your battery' : 'discharges your battery';
        const lead = sponge ? 'Local cable full! Turn ON 1 extra load (or turn DOWN 1 export) to earn the bounty.' : 'Local cable full! Inject 1 battery or gas brick locally to earn the bounty.';
        const busy = Z.tap['g' + s] && Date.now() - Z.tap['g' + s].t < 1200;
        const why = ready ? '' : gopReason(ctx, s, c, x);
        act = `<p class="bz-lead k-${sponge ? 'soak' : 'inj'}"><span aria-hidden="true">🔌</span> ${esc(lead)}</p>
          <button type="button" class="bz-abtn ${sponge ? 'down' : 'up'}${ready ? '' : ' is-off'}" data-act="bazaar:gop" data-slot="${s}" ${ready && !busy ? '' : 'disabled'} ${ready ? '' : `aria-describedby="bz-why-g${s}"`}>
            <span class="bz-abtn-ic" aria-hidden="true"><span class="bz-arrow">${sponge ? '▼' : '▲'}</span></span>
            <span class="bz-abtn-tx"><b>${sponge ? 'Soak up 1 brick' : 'Inject 1 brick'}</b><small>${esc(hint)}</small></span>
            <span class="bz-abtn-pay">${coin('+€' + bounty, 'plus', 'm')}${prod && !sponge && Number.isFinite(fuel) ? coin('−€' + fuel + ' fuel', 'minus', 's') : ''}</span></button>
          ${ready ? '' : `<p class="bz-why" id="bz-why-g${s}">${esc(why)}</p>`}`;
      }
      cards += `<section class="bz-gcard${solved ? ' is-solved' : ''}" data-key="gc${s}" aria-label="${esc(SLOTS[s])} cable">
        ${widgetOk && cab !== '' && !cab.startsWith('<div class="bz-minicable"') ? '' : `<header class="bz-gcard-h">${A.sky(s)}<span class="bz-over">${solved ? '✔ fixed' : `▲ ${plural(x.overload - x.relief, 'brick')} too many`}</span></header>`}<div class="bz-cable">${cab}</div>${act}${pairsRow(g, s, x, bounty)}</section>`;
    });
    const fine = g ? g.slots.map((x, s) => (x.overload > 0 ? '' : `<span class="bz-okchip">${slotIc(s, 'bz-ic')}${SLOTS[s]} ✓</span>`)).join('') : '';
    const sum = over.length ? `Cable crunch. ${over.map((s) => SLOTS[s] + ' needs ' + plural(g.slots[s].overload - g.slots[s].relief, 'more pair')).join('; ')}.` : 'No cable is overloaded.';
    return `<div class="bz bz-gop role-${ctx.role}">
      <p class="gl-sr" aria-live="polite" aria-atomic="true">${esc(sum)}</p>
      <div class="bz-stage bz-stage-map">
        ${ribbon('<span class="e">EAST</span><i class="bz-bolt" aria-hidden="true">⚡</i><span class="w">WEST</span>', 'Cable crunch', '(GOPACS bounty)')}
        <div class="bz-watchrow bz-watchrow-s">${watch(ctx, { kind: 'gopacs', small: true, cap: 'BOUNTY CLOCK' })}${regionBadge(ctx)}</div>
      </div>
      ${cards || '<div class="bz-calm"><b>No cable is overloaded.</b></div>'}
      ${fine ? `<div class="bz-okrow">${fine}</div>` : ''}${lockBtn(ctx, 'Done')}</div>`;
  }

  // ───────────────────────────── LIVE = keep it at 50 Hz ─────────────────────────────
  const zoneOf = (hz) => {
    const d = Math.abs(hz - 50);
    return d >= HZ_BLACK - 1e-9 ? 'bad' : d >= HZ_WARN - 1e-9 ? 'warn' : 'ok';
  };

  function liveRibbon(pub) {
    const lv = pub.live || {};
    const log = pub.slotLog || [];
    const evBy = {};
    (pub.events || []).forEach((e) => { if (e.revealed || e.known) evBy[e.slot] = e; });
    return `<ol class="bz-lr" aria-label="The day, slot by slot">${[0, 1, 2, 3]
      .map((s) => {
        const done = log.find((x) => x.slot === s);
        const now = lv.slot === s && lv.active;
        const cls = now ? 'is-now' : done ? 'is-done' : 'is-next';
        let res;
        if (now) res = `<span class="bz-lr-st now"><i aria-hidden="true">●</i> now</span>`;
        else if (done) res = done.blackout ? `<span class="bz-lr-st bad"><i aria-hidden="true">■</i> blackout</span>` : Math.abs(done.hz - 50) >= HZ_WARN - 1e-9 ? `<span class="bz-lr-st warn"><i aria-hidden="true">▲</i> ${done.hz.toFixed(2)}</span>` : `<span class="bz-lr-st ok"><i aria-hidden="true">✓</i> ${done.hz.toFixed(2)}</span>`;
        else res = `<span class="bz-lr-st next">next</span>`;
        const ev = evBy[s] ? `<span class="bz-lr-ev" aria-hidden="true">${esc(evBy[s].icon)}</span>` : '';
        const txt = now ? 'live now' : done ? (done.blackout ? 'blackout' : 'settled at ' + done.hz.toFixed(2) + ' hertz') : 'coming up';
        return `<li class="bz-lr-t ${cls}" data-key="lr${s}"${now ? ' aria-current="step"' : ''} aria-label="${SLOTS[s]}, ${txt}">${skyArt(s, 'bz-lr-art')}<span class="bz-lr-name">${slotIc(s, 'bz-lr-ic')}<b>${SLOTS[s]}</b></span>${res}${ev}</li>`;
      })
      .join('')}</ol>`;
  }

  // weather event card (storm + rain, haze, gust lines, calm turbine). Pure CSS motion on a few nodes.
  function eventCard(e) {
    const id = String(e.id);
    let scene;
    if (id === 'cloud' || (e.tech === 'solar' && id !== 'haze')) {
      scene = `<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false"><g class="ev-sun"><circle cx="86" cy="22" r="11" fill="#ffe45a"/><path d="M86 3v6M86 35v6M67 22h6M99 22h6M73 9l4 4M99 35l-4-4M99 9l-4 4M73 35l4-4" stroke="#ffd23a" stroke-width="2.4" stroke-linecap="round"/></g>
        <g class="ev-cloud"><ellipse cx="52" cy="30" rx="26" ry="12" fill="#5a6678"/><ellipse cx="38" cy="26" rx="14" ry="10" fill="#6b7790"/><ellipse cx="64" cy="24" rx="16" ry="11" fill="#74809a"/></g>
        <g class="ev-rain" stroke="#8fd0ff" stroke-width="2.4" stroke-linecap="round"><path d="M34 46v7"/><path d="M46 46v7"/><path d="M58 46v7"/><path d="M70 46v7"/><path d="M40 56v7"/><path d="M52 56v7"/><path d="M64 56v7"/></g>
        <path class="ev-bolt" d="M56 34l-7 12h6l-4 11 11-15h-6l5-8z" fill="#ffe45a" stroke="#a87b00" stroke-width="1"/></svg>`;
    } else if (id === 'haze') {
      scene = `<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false"><circle cx="86" cy="24" r="12" fill="#ffe45a" opacity=".85"/><g class="ev-haze" fill="#dfe6ee"><ellipse cx="50" cy="26" rx="40" ry="6" opacity=".78"/><ellipse cx="66" cy="38" rx="44" ry="6" opacity=".68"/><ellipse cx="46" cy="50" rx="42" ry="6" opacity=".58"/></g></svg>`;
    } else if (e.factor > 1) {
      scene = `<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false"><g class="ev-gust" fill="none" stroke="#bfeaff" stroke-width="3" stroke-linecap="round"><path d="M6 24h54q10 0 10-8t-9-7"/><path d="M14 38h66q11 0 11 9t-10 8"/><path d="M4 52h38q8 0 8 6"/></g>
        <g transform="translate(92 36)"><path d="M0 4V34" stroke="#e8f4ff" stroke-width="3"/><g class="ev-spin"><path d="M0 0L-3-26Q0-29 3-26Z M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(0)"/><path d="M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(120)"/><path d="M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(240)"/></g><circle r="3.5" fill="#e8f4ff"/></g></svg>`;
    } else {
      scene = `<svg viewBox="0 0 120 70" aria-hidden="true" focusable="false"><g transform="translate(60 34)"><path d="M0 4V34" stroke="#e8f4ff" stroke-width="3"/><path d="M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(20)"/><path d="M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(140)"/><path d="M0 0L-3-26Q0-29 3-26Z" fill="#fff" transform="rotate(260)"/><circle r="3.5" fill="#e8f4ff"/></g><g class="ev-zz" fill="#bfeaff" font-weight="900" font-size="11"><text x="86" y="24">z</text><text x="94" y="14">z</text></g></svg>`;
    }
    const less = e.factor < 1;
    const tag = less ? `▼ less ${e.tech === 'wind' ? 'wind' : 'sun'}` : `▲ more ${e.tech === 'wind' ? 'wind' : 'sun'}`;
    return `<div class="bz-ev t-${esc(id)} ${less ? 'less' : 'more'}" data-key="ev-${esc(id)}" role="note"><span class="bz-ev-scene">${scene}</span><span class="bz-ev-tx"><small>Weather radar</small><b><span aria-hidden="true">${esc(e.icon)}</span> ${esc(e.label)}</b><em>${esc(tag)}</em></span></div>`;
  }

  function lever() {
    return `<svg class="bz-lever" viewBox="0 0 64 56" aria-hidden="true" focusable="false"><path d="M5 52A27 27 0 0 1 59 52Z" fill="url(#gl-g-brass)" stroke="#4a3608" stroke-width="1.5"/><path d="M12 52A20 20 0 0 1 52 52" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/><g class="bz-lever-arm"><rect x="29" y="14" width="6" height="38" rx="3" fill="#eef1f6" stroke="#5a6070"/><circle cx="32" cy="13" r="7.5" fill="#e8412f" stroke="#7a1812"/><circle cx="29.5" cy="10.5" r="2" fill="#ffd0c8"/></g><circle cx="32" cy="52" r="6.5" fill="url(#gl-g-hub)" stroke="#4a3608"/></svg>`;
  }

  function live(ctx) {
    const { pub, me } = ctx;
    const fuel = pub.rules && pub.rules.gasFuel;
    const prod = ctx.role === 'producer';
    const lv = pub.live || { slot: -1, active: false, res: 0, hz: 50 };
    const Hc = (pub.counts && pub.counts.hh) || 1;
    const slot = lv.slot;
    const active = !!lv.active && slot >= 0;
    const res = num(lv.res, 0);
    const hz = num(lv.hz, 50);
    const zone = zoneOf(hz);
    const balanced = Math.abs(res) < 1;
    const short = res < 0;
    const price = slot >= 0 && pub.market ? pub.market.price[slot] : 0;
    const helpPay = Number.isFinite(lv.helpPay) ? lv.helpPay : short ? price + PRESS : DOWN_PAY;
    const intent = `data-slot="${slot}" data-revision="${lv.revision}" data-direction="${short ? 'up' : 'down'}"`;
    const cap = Math.max(0, num(me.assistCap, 0));
    const level2 = pub.level === 2;
    const queued = level2 && me.dispatchQueued;
    const nextHz = (delta) => Math.max(49.2, Math.min(50.8, 50 + 0.2 * (res + delta) / Hc));
    const preview = (delta) => `Grid: ${hz.toFixed(2)} → ${nextHz(delta).toFixed(2)} Hz (if no one else acts)`;
    const entry = (pub.slotLog || []).find((x) => x.slot === slot);
    const key = `${pub.level}:LIVE:${slot}`;
    if (Z.liveKey !== key) { Z.liveKey = key; Z.maxSecs = 0; }

    // one polite status sentence
    let banner;
    if (slot < 0) banner = { k: 'info', ic: '◆', t: 'Getting the grid ready…' };
    else if (!active && entry && entry.blackout) banner = { k: 'bad', ic: '■', t: `BLACKOUT in ${SLOTS[slot]}! Everybody paid €${BLACKOUT_FINE}.` };
    else if (!active) banner = { k: 'ok', ic: '✔', t: `${SLOTS[slot]} settled at ${hz.toFixed(2)} Hz.` };
    else if (zone === 'bad') banner = { k: 'bad', ic: '■', t: `${short ? 'Short' : 'Long'} by ${plural(Math.abs(res), 'brick')}: ${hz.toFixed(2)} Hz.` };
    else if (balanced) banner = { k: 'ok', ic: '✔', t: `${hz.toFixed(2)} Hz: the grid is balanced.` };
    else banner = { k: zone === 'warn' ? 'warn' : 'info', ic: zone === 'warn' ? '▲' : '◆', t: `${short ? 'Short' : 'Long'} by ${plural(Math.abs(res), 'brick')}: ${hz.toFixed(2)} Hz${zone === 'warn' ? ', warning zone' : ', still safe'}.` };
    if (level2 && active) {
      if (slot === 1 && balanced && lv.startRes === 0) banner = { k: 'ok', ic: '☀', t: 'Morning balanced! Check your resources and € rank; Afternoon starts soon.' };
      else if (!balanced) {
        const status = `${short ? 'SHORTAGE' : 'SURPLUS'} (${res > 0 ? '+' : ''}${res} bricks)`;
        const choice = cap < 1 ? (!prod && me.liveLoadOption ? 'Move your flexible load or ask others to act.' : 'You have no available balancing brick; ask others to act.') : prod
          ? short ? `Ramp gas for +€${helpPay} before €${fuel} fuel, or wait for someone else.` : `Curtail for +€${helpPay}${slot === 0 && pub.settings.l2Evening ? ' and avoid a €40 Night penalty' : ''}, or wait.`
          : short ? `Sell battery for +€${helpPay}, or keep it for later.` : `Absorb a brick for +€${helpPay}, or wait.`;
        banner = { k: zone === 'bad' ? 'bad' : 'warn', ic: zone === 'bad' ? '■' : '▲', t: `${status} — ${choice}` };
      }
    }

    // THE ASSIST BUTTON (or its calm / settling / alarm replacement)
    let assist;
    if (slot < 0 || (!active && !entry)) {
      assist = `<div class="bz-state settle" role="status"><svg class="bz-gear" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8.5A3.5 3.5 0 1 0 12 15.5 3.5 3.5 0 0 0 12 8.5Zm8.4 5.1-.1-.6 1.6-1.3-1.6-2.8-1.9.7-.9-.6-.3-2h-3.2l-.3 2-.9.6-1.9-.7-1.6 2.8 1.6 1.3-.1.6.1.6-1.6 1.3 1.6 2.8 1.9-.7.9.6.3 2h3.2l.3-2 .9-.6 1.9.7 1.6-2.8-1.6-1.3Z" fill="currentColor"/></svg><b>Settling…</b><span>The next time of day starts in a moment.</span></div>`;
    } else if (!active) {
      assist = `<div class="bz-state ${entry && entry.blackout ? 'dark' : 'settle'}" role="status"><b>${entry && entry.blackout ? '🌑 ' : ''}Settling…</b><span>${entry && entry.blackout ? 'The lights went out. ' : ''}The next time of day starts in a moment.</span></div>`;
    } else if (balanced) {
      assist = `<div class="bz-state calm" role="status"><span class="bz-calm-ic">${A.brick('solar', { size: 'm', decorative: true })}</span><b>Balanced</b><span>${me.eveningBattery > 0 ? 'Using your battery at home will change grid demand.' : 'The help button appears when the grid wobbles.'}</span></div>`;
    } else {
      const up = short;
      const ready = cap >= 1 && !pub.paused && !queued;
      let main, subt, why = '', pay, icon, supply = '';
      if (!prod) {
        main = `<span aria-hidden="true">⚡</span> ${up ? 'Inject 1 brick to the grid' : 'Soak up 1 brick'}`;
        subt = up ? 'Battery → grid' : 'Grid → battery';
        pay = coin('+€' + helpPay, 'plus', 'm');
        icon = `<span class="bz-abtn-ic" aria-hidden="true"><span class="bz-arrow">${up ? '▲' : '▼'}</span></span>`;
        if (!ready) why = queued ? 'Your action is already queued.' : pub.paused ? 'The game is paused.' : up ? 'Your battery is empty: nothing to inject.' : me.soc >= SOC_CAP ? 'Your battery is full: nothing to soak up.' : me.liveFuseFull ? 'Your fuse has no room to charge in this slot.' : 'No battery capacity is available.';
        const soc = me.soc || 0;
        supply = `<span class="bz-sup" role="img" aria-label="Battery ${soc} of ${SOC_CAP}"><i>Battery</i><span class="bz-sup-c">${[0, 1].map((i) => (i < soc ? A.brick('battery', { size: 'xs', decorative: true, glow: true }) : A.brick('ghost', { size: 'xs', decorative: true }))).join('')}</span><b>${soc}/${SOC_CAP}</b></span>`;
      } else {
        main = up ? 'Ramp up gas +1' : '<span aria-hidden="true">✂</span> Curtail surplus −1';
        subt = up ? 'Pull the lever for a gas brick' : 'Turn down what you do not need';
        pay = coin('+€' + helpPay, 'plus', 'm') + (up && Number.isFinite(fuel) ? coin('−€' + fuel + ' fuel', 'minus', 's') : '');
        icon = up ? `<span class="bz-abtn-ic" aria-hidden="true">${lever()}</span>` : `<span class="bz-abtn-ic" aria-hidden="true"><span class="bz-arrow">✂</span></span>`;
        if (!ready) why = queued ? 'Your action is already queued.' : pub.paused ? 'The game is paused.' : up ? 'No committed spare gas left.' : 'You have no surplus to curtail.';
        const rk = me.fleet && me.fleet.solar && slot >= 0 && me.fleet.solar[slot] > 0 ? 'solar' : 'wind';
        supply = `<span class="bz-sup" role="img" aria-label="${up ? 'Spare gas' : 'Surplus'}: ${cap}"><i>${up ? 'Spare gas' : 'Surplus'}</i><span class="bz-sup-c">${cap > 0 ? A.bricks(up ? 'gas' : rk, Math.min(cap, 4), { size: 'xs', decorative: true }) : A.brick('ghost', { size: 'xs', decorative: true })}</span><b>${cap}</b></span>`;
      }
      assist = `<div class="bz-assist k-${up ? 'up' : 'down'}${ready ? '' : ' is-off'}">
        <button type="button" class="bz-abtn ${up ? 'up' : 'down'}${prod ? ' prod' : ''}${ready ? '' : ' is-off'}" data-act="bazaar:assist" ${intent} ${ready ? '' : `disabled aria-describedby="bz-why-a"`}>
          ${icon}<span class="bz-abtn-tx"><b>${main}</b><small>${esc(subt)}</small>${level2 ? `<small>${esc(preview(up ? 1 : -1))}</small>${GL.frequencyPreview(hz, nextHz(up ? 1 : -1))}<small>${!prod && up ? `Uses 1 battery brick${me.eveningPotential > 0 && slot < 3 ? `; potential Evening saving up to €${pub.market.price[3]}` : ''}.` : prod && up ? `Costs €${fuel} fuel.` : prod && slot === 0 && pub.settings.l2Evening ? 'Avoids €40 Night penalty on this brick.' : 'Uses battery or generation flexibility.'}</small>` : ''}</span><span class="bz-abtn-pay">${pay}${supply}</span></button>
        ${why ? `<p class="bz-why" id="bz-why-a">${esc(why)}${pub.paused ? '' : ' Others can still help.'}</p>` : ''}</div>`;
    }

    const alarm = active && zone === 'bad'
      ? `<div class="bz-alarm" role="alert"><span class="bz-alarm-ic" aria-hidden="true">🚨</span><span><b>BLACKOUT ZONE!</b> Help now or everybody pays €${BLACKOUT_FINE}.</span></div>`
      : '';
    const evs = slot >= 0 ? (pub.events || []).filter((e) => e.slot === slot && e.revealed) : [];
    const ghostDelta = level2 && active && !balanced && cap > 0 && !(me.eveningBattery > 0 && !short) ? (short ? 1 : -1) : level2 && active && me.eveningBattery > 0 && (balanced || short) ? 1 : null;
    const inner = GL.seesaw(res, Hc, hz, { slot, legend: false, compact: true, plates: false, ghostHz: ghostDelta === null ? undefined : nextHz(ghostDelta) });
    const move = pub.level === 2 && !prod && active && !balanced && me.liveLoadOption;
    const moveLoad = move ? `<div class="bz-assist"><button type="button" class="bz-abtn ${short ? 'up' : 'down'}" data-act="bazaar:shift" ${intent} ${pub.paused || queued ? 'disabled' : ''}><span class="bz-abtn-ic" aria-hidden="true">🔄</span><span class="bz-abtn-tx"><b>Move ${move.kind === 'ev' ? 'EV charging' : 'laundry'}</b><small>${SLOTS[move.from]} → ${SLOTS[move.to]} · balancing pay €${helpPay}</small><small>${esc(preview(short ? 1 : -1))}</small>${GL.frequencyPreview(hz, nextHz(short ? 1 : -1))}<small>Bill saving: ${esc(GL.signed(pub.market.price[move.from] - pub.market.price[move.to]))}; shifts demand into another slot.</small></span></button></div>` : '';
    const evening = !prod && active && me.eveningBattery > 0
      ? `<div class="bz-assist"><button type="button" class="bz-abtn up" data-act="bazaar:evening" ${pub.paused || queued ? 'disabled' : ''}><span class="bz-abtn-ic" aria-hidden="true">🏠</span><span class="bz-abtn-tx"><b>Power your home with the battery</b><small>Save €${price}; uses 1 battery brick.</small><small>${esc(preview(1))}</small>${GL.frequencyPreview(hz, nextHz(1))}${res >= 0 ? '<small>😈 SELFISH PLAY: increases grid surplus.</small>' : ''}</span></button></div>` : '';
    const rules = pub.level === 2 && pub.settings
      ? `${pub.settings.l2Scarcity ? '<p class="bz-why">Balancing pay rises with frequency deviation, not time.</p>' : ''}${pub.settings.l2Overshoot ? '<p class="bz-why">Simultaneous actions can overshoot 50 Hz; overshooting actions are unpaid.</p>' : ''}${pub.settings.l2Reserve ? '<p class="bz-why">Two backup bricks for the day; each €150 cost is shared by all players.</p>' : ''}${pub.settings.l2Evening ? `<p class="bz-why">${prod ? 'Uncurtailed Night surplus costs €40 per brick.' : 'Save battery energy to power your home and lower your evening bill.'}</p>` : ''}`
      : '';

    return `<div class="bz bz-live role-${ctx.role} zn-${active ? zone : 'ok'}">
      ${liveRibbon(pub)}
      ${level2 && active ? `<div class="bz-decision"><b>Your resources</b><span>${prod ? `Spare gas this slot: ${num(me.gasSpare && me.gasSpare[slot], 0)} brick(s).` : `Battery: ${num(me.soc, 0)}/${SOC_CAP} bricks.`}</span></div>` : ''}
      ${evs.map(eventCard).join('')}
      <div class="bz-banner k-${banner.k}" role="status" aria-live="polite"><span class="bz-banner-ic" aria-hidden="true">${banner.ic}</span><span>${esc(banner.t)}</span>${active ? watch(ctx, { kind: 'live', small: true, cap: 'TIME LEFT' }) : ''}</div>
      ${level2 ? GL.dispatchBanner(pub, me) : ''}
      ${level2 && me.dispatchResult && !queued ? `<div class="bz-decision ${me.dispatchResult.error ? 'is-risk' : ''}" role="status">${esc(me.dispatchResult.text)}</div>` : ''}
      ${alarm}${assist}${moveLoad}${evening}
      ${level2 && active ? `<div class="bz-decision"><b>✋ WAIT / DO NOTHING · GAMBLE</b><span>Keep your resources for later. If the grid ends in the blackout zone, everyone pays €${BLACKOUT_FINE}.</span>${prod && slot === 0 && pub.settings.l2Evening && cap > 0 && !short ? '<span>Your uncurtailed Night surplus still costs €40 per brick, even if another player helps.</span>' : ''}</div>` : ''}
      ${rules}
      <div class="bz-seesaw">${inner}${ghostDelta !== null ? `<p class="bz-why">Blue ghost needle previews ${esc(preview(ghostDelta))}.</p>` : ''}</div>
      ${level2 ? GL.marketBoard(pub, me.role, me.id) : ''}</div>`;
  }

  // ───────────────────────────── actions: exactly one ws message per tap ─────────────────────────────
  const A_ = (GL.actions = GL.actions || {});
  const anchorOf = (ev) => {
    try {
      const b = ev && ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (b) { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    } catch (e) { /* cosmetic */ }
    return null;
  };
  const tapFx = (ctx, kind) => {
    try { ctx.fx.haptic(kind || 'tap'); ctx.sfx.play('click'); } catch (e) { /* cosmetic */ }
  };

  Object.assign(A_, {
    'bazaar:slot'(d, ctx) {
      const I = (ctx.ui.i = ctx.ui.i || {});
      I.sel = clamp(+d.slot | 0, 0, 3);
      try { ctx.fx.haptic('tap'); } catch (e) { /* cosmetic */ }
    },
    'bazaar:more'(d, ctx) {
      const I = (ctx.ui.i = ctx.ui.i || {});
      I.all = !I.all;
    },
    'bazaar:buy'(d, ctx, ev) {
      const id = d.id;
      if (!id || (Z.buy[id] && Date.now() - Z.buy[id].t < 1700)) return false; // a second tap while the first is in flight
      const a = anchorOf(ev);
      Z.buy[id] = { t: Date.now(), slot: +d.slot, price: +d.price, x: a && a.x, y: a && a.y };
      tapFx(ctx);
      ctx.send({ t: 'buy', id });
      setTimeout(() => { if (Z.buy[id]) ctx.rerender(); }, 1750);
    },
    'bazaar:list'(d, ctx, ev) {
      const a = anchorOf(ev);
      Z.tap.list = { t: Date.now(), x: a && a.x, y: a && a.y };
      tapFx(ctx);
      ctx.send({ t: 'list', slot: +d.slot, price: +d.price });
    },
    'bazaar:cancel'(d, ctx) {
      Z.cancel[d.id] = Date.now();
      tapFx(ctx);
      ctx.send({ t: 'cancel', id: d.id });
    },
    'bazaar:gop'(d, ctx, ev) {
      const s = +d.slot;
      if (Z.tap['g' + s] && Date.now() - Z.tap['g' + s].t < 600) return false;
      const a = anchorOf(ev);
      Z.tap['g' + s] = { t: Date.now(), x: a && a.x, y: a && a.y };
      tapFx(ctx);
      ctx.send({ t: 'gop', slot: s });
      setTimeout(() => ctx.rerender(), 1250);
    },
    'bazaar:assist'(d, ctx, ev) {
      const a = anchorOf(ev);
      Z.tap.assist = { t: Date.now(), x: a && a.x, y: a && a.y };
      tapFx(ctx, 'tap');
      ctx.send({ t: 'assist', intent: ctx.pub.settings && ctx.pub.settings.l2Overshoot && ctx.pub.level === 2 ? { slot: +d.slot, revision: +d.revision, direction: d.direction } : undefined });
    },
    'bazaar:shift'(d, ctx) {
      tapFx(ctx, 'tap');
      ctx.send({ t: 'live:shift', intent: ctx.pub.settings && ctx.pub.settings.l2Overshoot ? { slot: +d.slot, revision: +d.revision, direction: d.direction } : undefined });
    },
    'bazaar:evening'(d, ctx) {
      tapFx(ctx, 'tap');
      ctx.send({ t: 'live:evening' });
    },
  });

  // ───────────────────────────── one-shot effects (keyed off deltas between two renders) ─────────────────────────────
  const WALLET = '.ph-top .wallet';
  function flyCoin(pt, text, good, hasText) {
    try {
      const at = pt && pt.x != null ? { x: pt.x, y: pt.y } : null;
      GL.fx.coin(at || '.bz', hasText === false ? '€' : text, hasText === false ? null : good, { to: WALLET });
    } catch (e) { /* cosmetic */ }
  }
  function popLabel(pt, text) {
    if (reduced() || !pt) return;
    try {
      const el = document.createElement('div');
      el.className = 'bz-pop';
      el.setAttribute('aria-hidden', 'true');
      el.textContent = text;
      el.style.left = clamp(pt.x, 90, Math.max(90, window.innerWidth - 90)) + 'px';
      el.style.top = pt.y + 'px';
      document.body.appendChild(el);
      const a = el.animate ? el.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-80%) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 }], { duration: 1500, easing: 'ease-out', fill: 'forwards' }) : null;
      if (a) a.onfinish = () => el.remove(); else setTimeout(() => el.remove(), 1500);
    } catch (e) { /* cosmetic */ }
  }
  const centerOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width || r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  };

  function snapshot(pub, me) {
    const led = me.ledger || {};
    return {
      intra: num(led.intraday, 0),
      reg: num(led.regulation, 0),
      bounty: num(led.bounty, 0),
      relief: pub.gop && pub.gop.slots ? pub.gop.slots.map((x) => num(x.relief, 0)) : [],
      bought: me.bought ? me.bought.slice() : [],
    };
  }

  function bazaarHook(root, ctx) {
    const bz = root.querySelector('.bz');
    const { pub, me } = ctx;
    if (!bz || !pub || !me) { Z.key = ''; Z.base = null; return; }
    if (!root.__bzKeys) {
      root.__bzKeys = true;
      root.addEventListener('keydown', onKey);
    }
    const key = `${pub.level}:${pub.phase}`;
    if (Z.key !== key) { Z.key = key; Z.base = null; Z.maxSecs = 0; Z.buy = {}; Z.tap = {}; Z.cancel = {}; }
    const cur = snapshot(pub, me);
    const b = Z.base;
    Z.base = cur;
    if (!b) return;
    const idsNow = new Set((pub.listings || []).map((l) => l.id));
    // INTRADAY: money moved (a purchase or a sale)
    const dI = cur.intra - b.intra;
    if (dI < 0 && cur.bought.some((n, s) => n > (b.bought[s] || 0))) {
      const t = Object.keys(Z.buy).map((k) => Z.buy[k]).filter((x) => Date.now() - x.t < 6000).sort((a, c) => c.t - a.t)[0];
      flyCoin(t, '', null, false);
      play('coin');
      try { GL.fx.haptic('coin'); GL.fx.burst(t && t.x != null ? { x: t.x, y: t.y } : '.bz-need', 'good'); } catch (e) { /* cosmetic */ }
      Z.buy = {};
    } else if (dI > 0) {
      const sh = bz.querySelector('[data-bz-shelf]');
      flyCoin(centerOf(sh), '', null, false);
      play('coin');
      try { GL.fx.haptic('coin'); GL.fx.burst(sh || '.bz', 'coin'); } catch (e) { /* cosmetic */ }
      popLabel(centerOf(sh), 'SOLD +€' + Math.round(dI));
    }
    // a buy that lost the race: forget the pending tap so the button comes back
    Object.keys(Z.buy).forEach((id) => { if (!idsNow.has(id) || Date.now() - Z.buy[id].t > 2000) delete Z.buy[id]; });
    // LIVE: assist paid out
    if (cur.reg - b.reg > 0) {
      const btn = bz.querySelector('.bz-abtn');
      const pt = Z.tap.assist && Date.now() - Z.tap.assist.t < 4000 ? Z.tap.assist : centerOf(btn);
      flyCoin(pt, '', null, false);
      play('coin');
      try { GL.fx.haptic('coin'); GL.fx.burst(pt || '.bz', 'spark'); } catch (e) { /* cosmetic */ }
    }
    // GOPACS: my bounty
    if (cur.bounty - b.bounty > 0) {
      const t = Object.keys(Z.tap).filter((k) => k[0] === 'g').map((k) => Z.tap[k]).filter((x) => Date.now() - x.t < 4000).sort((a, c) => c.t - a.t)[0];
      flyCoin(t || centerOf(bz.querySelector('.bz-abtn')), '', null, false);
      play('coin');
      try { GL.fx.haptic('coin'); } catch (e) { /* cosmetic */ }
    }
    // GOPACS: a matched pair appeared anywhere on the cable
    cur.relief.forEach((r, s) => {
      const before = b.relief[s] || 0;
      if (r > before) {
        const arc = bz.querySelector(`[data-pair="${s}:${Math.min(r, 6) - 1}"]`);
        const pt = centerOf(arc);
        play('ding');
        popLabel(pt, 'MATCHED PAIR!');
        try { GL.fx.burst(pt || '.bz', 'good'); GL.fx.haptic('win'); } catch (e) { /* cosmetic */ }
        if (arc && arc.animate && !reduced()) {
          const gold = arc.querySelector('.gold');
          if (gold) gold.animate([{ strokeDashoffset: 80, opacity: 0.2 }, { strokeDashoffset: 0, opacity: 1 }], { duration: 700, easing: 'ease-out' });
          arc.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 600, easing: 'ease-out' });
        }
      }
    });
  }
  GL.onRender((root, ctx) => {
    try { bazaarHook(root, ctx); } catch (e) { console.error('[bazaar hook]', e); }
  });

  // arrow keys inside the slot tab list
  function onKey(e) {
    const t = e.target;
    if (!t || t.getAttribute('role') !== 'tab' || !/^Arrow(Left|Right)$|^(Home|End)$/.test(e.key)) return;
    const tabsEl = t.parentElement;
    const all = Array.prototype.slice.call(tabsEl.querySelectorAll('[role="tab"]'));
    let i = all.indexOf(t);
    i = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    e.preventDefault();
    all[i].click();
    const again = document.getElementById(all[i].id);
    if (again) again.focus();
  }

  // the stopwatch ticks 4x/s without re-rendering the screen
  function tickWatches() {
    const els = document.querySelectorAll('[data-bz-watch]');
    if (!els.length) return;
    const S = GL.player && GL.player.S;
    const pub = S && S.pub;
    if (!pub) return;
    const left = secsOf(pub);
    els.forEach((el) => {
      const total = +el.dataset.total || 60;
      const f = left == null ? 0 : clamp(left / total, 0, 1);
      const txt = left == null ? '--:--' : GL.clock(left);
      const t = el.querySelector('.bz-watch-time');
      if (t && t.textContent !== txt) t.textContent = txt;
      const ang = (1 - f) * 360;
      const arc = el.querySelector('.bz-arc');
      if (arc) { arc.setAttribute('stroke-dasharray', (f * WATCH_C).toFixed(1) + ' 300'); arc.style.transform = 'rotate(' + (ang - 90).toFixed(1) + 'deg)'; }
      const hand = el.querySelector('.bz-hand');
      if (hand) hand.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)';
      el.classList.toggle('is-low', left != null && left <= 10 && !pub.paused);
    });
  }
  setInterval(tickWatches, 250);

  GL.views.bazaar = GL.views.bazaar || {};
  Object.assign((GL.views.bazaar.household = GL.views.bazaar.household || {}), { intraday, gopacs, live });
  Object.assign((GL.views.bazaar.producer = GL.views.bazaar.producer || {}), { intraday, gopacs, live });
})();
