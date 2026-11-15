// Household phone views: plan, clearing, intraday, gopacs, live  (owner: house; bazaar overrides intraday/gopacs/live).
// Legacy renderers moved verbatim from player.js. Each takes ctx and returns an HTML string.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON } = GL;
  const ui = GL.ui;

  function plan(ctx) {
    const { S, pub, me } = ctx;
    const m = pub.market;
    const sched = me.sched;
    const tokens = (s) => {
      let h = '';
      sched.ev.forEach((x, i) => { if (x === s) h += `<button class="token ${S.sel === 'ev' + i ? 'sel' : ''}" data-act="tok" data-id="ev${i}" aria-label="Electric car charge ${i + 1}">🚗</button>`; });
      if (sched.laundry === s) h += `<button class="token ${S.sel === 'laundry' ? 'sel' : ''}" data-act="tok" data-id="laundry" aria-label="Laundry">🧺</button>`;
      return h;
    };
    const hint = pub.level === 1 && !S.moved && !S.sel;
    const saved = me.naive > 0 ? Math.round(((me.naive - me.est) / me.naive) * 100) : 0;
    const slots = [0, 1, 2, 3].map((s) => `
      <div class="slot ${S.sel ? 'target' : ''} ${hint && s === 2 ? 'hint' : ''}" data-act="place" data-slot="${s}" role="button" aria-label="${SLOTS[s]}">
        <div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div>
        ${ui.priceChip(m.price[s])}
        <div class="token base" aria-hidden="true">🏠</div>
        ${tokens(s)}
        <div class="meter" style="width:90%"><i style="width:${(me.loads[s] / 3) * 100}%;${me.loads[s] >= 3 ? 'background:var(--amber)' : ''}"></i></div>
        <div class="fuse">${me.loads[s]}/3 🔌</div>
      </div>`).join('');
    return `
      <div class="row wrap"><span class="pill">🚗 EV 2/2 ✓</span><span class="pill">🧺 Laundry 1/1 ✓</span><span class="pill">🔋 Battery ${me.soc}/2</span></div>
      <div class="card col">
        <b>${S.sel ? '👆 Now tap the time you want' : hint ? '👆 Tap the 🚗, then tap the cheap ☀️ slot' : 'Tap an appliance, then a time slot'}</b>
        <div class="slotgrid">${slots}</div>
      </div>
      <div class="card col">
        <div class="row"><div>Your bill today<br><b style="font-size:1.8rem" class="${saved > 0 ? 'p-low' : 'p-high'}">${eur(me.est)}</b></div>
        <div class="grow"></div><div class="center mute">Old habit<br><b>${eur(me.naive)}</b></div>
        <div class="center">${saved >= 0 ? 'Saving' : 'Extra'}<br><b class="${saved > 0 ? 'p-low' : 'p-high'}">${Math.abs(saved)}%</b></div></div>
        <div class="meter"><i style="width:${Math.max(0, Math.min(100, saved))}%"></i></div>
        <div class="mute" style="font-size:.85rem">Prices move live as everybody else changes their plan.</div>
      </div>
      ${ui.lockBtn(ctx)}`;
  }

  function clearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const saved = me.naive > 0 ? Math.round(((me.naive - me.est) / me.naive) * 100) : 0;
    const body = `<div class="card col"><b>Your bill</b>${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span>${me.loads[s]} × €${m.price[s]} = <b>${eur(me.loads[s] * m.price[s])}</b></span></div>`).join('')}
        <hr style="border-color:var(--line);width:100%"><div class="row"><b>Total</b><div class="grow"></div><b>${eur(me.est)}</b></div><div class="${saved > 0 ? 'ok' : 'badc'}"><b>${saved > 0 ? '🎉 You saved ' + saved + '% vs your old habit!' : 'Same as your old habit - try shifting next time.'}</b></div></div>`;
    return ui.priceStrip(ctx) + body + `<div class="center mute">Waiting for the host…</div>`;
  }

  function intraday(ctx) {
    const { S, pub, me } = ctx;
    const L = pub.listings;
    const mine = L.filter((l) => l.sellerId === me.id);
    return ui.eventsList(ctx) + `<div class="card col"><b>🔋 Sell battery power</b><div class="mute">Battery: ${me.soc}/2 bricks. Producers with holes may buy it.</div>
        <div class="slotgrid">${[0, 1, 2, 3].map((s) => `<button class="slot ${S.sellSlot === s ? 'target' : ''}" style="min-height:0" data-act="sellslot" data-slot="${s}"><div class="ic">${SLOT_ICON[s]}</div><div class="nm">${SLOTS[s]}</div></button>`).join('')}</div>
        <div class="row wrap">${[30, 50, 70, 90, 110].map((p) => `<button class="btn" ${me.soc - mine.length < 1 ? 'disabled' : ''} data-act="list" data-slot="${S.sellSlot}" data-price="${p}">€${p}</button>`).join('')}</div>
        ${mine.map((l) => `<div class="listing">${SLOT_ICON[l.slot]} ${SLOTS[l.slot]} · €${l.price}<div class="grow"></div><button class="btn small bad" data-act="cancel" data-id="${l.id}">✕</button></div>`).join('')}</div>` + ui.lockBtn(ctx, '✅ Done trading');
  }

  function gopacs(ctx) {
    const { pub, me } = ctx;
    const g = pub.gop;
    let h = ui.cable(ctx);
    h += g.slots.map((x, s) => {
      if (x.overload <= 0) return '';
      const c = me.gopCaps[s];
      const label = c.side === 'sponge' ? '🧽 Soak up 1 brick' : '💉 Inject 1 brick';
      const why = c.side === 'sponge' ? 'charge your battery' : 'discharge your battery';
      return `<div class="card col"><b>${SLOT_ICON[s]} ${SLOTS[s]} · you are in the ${me.region === 'E' ? 'East' : 'West'}</b><div class="mute">${why}</div>
          <button class="btn warn big" ${c.cap < 1 ? 'disabled' : ''} data-act="gop" data-slot="${s}">${label} → +${eur(g.bounty)}</button>
          ${c.cap < 1 ? '<div class="mute">Nothing available (or that side is already full).</div>' : ''}</div>`;
    }).join('');
    return h + ui.lockBtn(ctx, '✅ Done');
  }

  function live(ctx) {
    const { pub, me } = ctx;
    const lv = pub.live;
    let h = ui.liveHeader(ctx);
    const up = lv.res < 0;
    if (!lv.active) h += `<div class="card center mute">Settling…</div>`;
    else if (Math.abs(lv.res) < 1) h += `<div class="card center ok"><b>🟢 Balanced - nothing to do.</b></div>`;
    else {
      const price = pub.market.price[lv.slot];
      const label = up ? `🔋 Discharge battery +1<br><span style="font-size:.9rem;font-weight:500">Earn €${price + 100}</span>` : `🔌 Charge battery −1<br><span style="font-size:.9rem;font-weight:500">Earn €40</span>`;
      const cap = me.assistCap || 0;
      h += `<button class="btn ${up ? 'warn' : 'primary'} big" ${cap < 1 ? 'disabled' : ''} data-act="assist">${label}</button>`;
      if (cap < 1) h += `<div class="center mute">${up ? 'Battery empty.' : 'Battery full.'}</div>`;
    }
    return h;
  }

  GL.views.household = Object.assign(GL.views.household || {}, { plan, clearing, intraday, gopacs, live });
})();
