// Guardian phone views: plan, clearing, intraday, gopacs, live  (owner: desk; also re-defines GL.seesaw + GL.widgets.cable).
// Legacy renderers moved verbatim from player.js. Each takes ctx and returns an HTML string.
(function () {
  const GL = window.GL;
  const { eur, SLOTS, SLOT_ICON } = GL;
  const ui = GL.ui;

  function plan(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    if (pub.level === 1) {
      return `<div class="card col"><b>🔮 Which time of day will be the most expensive?</b>
        <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<button class="slot ${me.predict === s ? 'target' : ''}" data-act="predict" data-slot="${s}"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>${ui.priceChip(m.price[s])}</button>`).join('')}</div>
        <div class="mute">Prices on the cards are live estimates that change as others plan. You are scored on the FINAL prices.</div></div>${ui.lockBtn(ctx)}`;
    }
    return `<div class="card col"><b>🛡️ You are the Grid Guardian</b><p class="mute">Players are planning the day-ahead. Your job starts when delivery begins.</p>
      <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<div class="slot"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>${ui.priceChip(m.price[s])}</div>`).join('')}</div></div>${ui.lockBtn(ctx, '👍 Ready')}`;
  }

  function clearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const body = pub.level === 1
      ? `<div class="card"><b>${me.predict == null ? 'No prediction made' : 'You predicted ' + SLOT_ICON[me.predict] + ' ' + SLOTS[me.predict]}</b><p class="mute">Peak price was ${ui.priceChip(Math.max(...m.price))}</p></div>`
      : `<div class="card"><b>Prices are set.</b> Next: real-world delivery.</div>`;
    return ui.priceStrip(ctx) + body + `<div class="center mute">Waiting for the host…</div>`;
  }

  function intraday(ctx) {
    const { me } = ctx;
    return ui.eventsList(ctx) + `<div class="card col"><b>🛡️ Pre-book backup reserve</b><div class="mute">€100 now vs €150 during live delivery. Spent so far: ${eur(me.spent || 0)}</div>
        ${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span class="pill">${me.reserve[s]} booked</span><button class="btn small" data-act="prebuy" data-slot="${s}" ${me.reserve[s] >= 2 ? 'disabled' : ''}>+ Book</button></div>`).join('')}</div>` + ui.lockBtn(ctx, '✅ Done trading');
  }

  function gopacs(ctx) {
    const { pub, me } = ctx;
    const g = pub.gop;
    return ui.cable(ctx) + `<div class="card col"><b>💰 Bounty per brick: ${eur(g.bounty)}</b><div class="mute">Spent so far: ${eur(me.spent || 0)}. Aggregator bots join from €50 (half) and €80 (all).</div>
        <div class="row wrap">${[30, 60, 80, 100, 120].map((p) => `<button class="btn ${g.bounty === p ? 'primary' : ''}" data-act="bounty" data-v="${p}">€${p}</button>`).join('')}</div></div>` + ui.lockBtn(ctx, '✅ Done');
  }

  function live(ctx) {
    const { pub, me } = ctx;
    const lv = pub.live;
    let h = ui.liveHeader(ctx);
    if (!lv.active) h += `<div class="card center mute">Settling…</div>`;
    else if (Math.abs(lv.res) < 1) h += `<div class="card center ok"><b>🟢 Balanced - nothing to do.</b></div>`;
    else {
      const pre = me.reserve && me.reserve[lv.slot] > 0;
      h += `<button class="btn bad big" ${lv.reserveLeft < 1 ? 'disabled' : ''} data-act="reserve">🚀 Activate backup reserve<br><span style="font-size:.9rem;font-weight:500">${pre ? 'Pre-booked: free now' : 'Costs €150'} · ${lv.reserveLeft} left</span></button>`;
    }
    return h;
  }

  GL.views.guardian = Object.assign(GL.views.guardian || {}, { plan, clearing, intraday, gopacs, live });
})();
