// Producer phone views: plan, clearing, intraday, gopacs, live  (owner: yard; bazaar overrides intraday/gopacs/live).
// Legacy renderers moved verbatim from player.js. Each takes ctx and returns an HTML string.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON } = GL;
  const ui = GL.ui;

  function plan(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const cards = [0, 1, 2, 3].map((s) => {
      const need = m.gasNeed[s];
      const acc = me.prov ? me.prov.acc.gas[s] : 0;
      const idle = Math.max(0, me.gas[s] - acc);
      const st = need > 0 ? `<span class="warnc">⚠ Market still needs +${need} gas → import ${ui.priceChip(100)}</span>` : idle > 0 ? `<span class="badc">Idle standby: ${idle} × €20</span>` : `<span class="ok">✔ Covered</span>`;
      return `<div class="card col">
        <div class="row"><b>${SLOT_ICON[s]} ${SLOTS[s]}</b><div class="grow"></div>${ui.priceChip(m.price[s])}</div>
        <div class="row wrap"><span>☀️ ${me.fleet.solar[s]}</span><span>🍃 ${me.fleet.wind[s]}</span><span class="mute">(always offered)</span><div class="grow"></div><span class="mute">Demand ${m.demand[s]}</span></div>
        <div class="row"><span>🔥 Gas</span><div class="grow"></div>
          <div class="stepper"><button data-act="gas" data-slot="${s}" data-d="-1" aria-label="Less gas">−</button><div class="val">${me.gas[s]}<span class="mute" style="font-size:.8rem">/${me.fleet.gas[s]}</span></div><button data-act="gas" data-slot="${s}" data-d="1" aria-label="More gas">+</button></div></div>
        <div class="statusline">${st}</div>
      </div>`;
    }).join('');
    return `
      <div class="row wrap"><span class="pill">Estimated profit <b class="${me.prov && me.prov.est < 0 ? 'p-high' : 'p-low'}">${eur(me.prov ? me.prov.est : 0)}</b></span><button class="btn small" data-act="autofit">⚙️ Auto-fit gas</button></div>
      ${cards}${ui.lockBtn(ctx)}`;
  }

  function clearing(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const body = `<div class="card col"><b>Your promise (blueprint)</b>${[0, 1, 2, 3].map((s) => `<div class="row"><span>${SLOT_ICON[s]} ${SLOTS[s]}</span><div class="grow"></div><span>${GL.brick('solar', me.acc.solar[s])}${GL.brick('wind', me.acc.wind[s])}${GL.brick('gas', me.acc.gas[s])} <b>${me.accTotal[s]}</b> × €${m.price[s]}</span></div>`).join('')}
        <div class="row"><b>Day-ahead net</b><div class="grow"></div><b>${eur(me.net)}</b></div></div>`;
    return ui.priceStrip(ctx) + body + `<div class="center mute">Waiting for the host…</div>`;
  }

  function intraday(ctx) {
    const { pub, me } = ctx;
    const L = pub.listings;
    let h = ui.eventsList(ctx);
    h += [0, 1, 2, 3].map((s) => {
      const hole = me.holes[s];
      const mine = L.filter((l) => l.sellerId === me.id && l.slot === s);
      const buyable = L.filter((l) => l.slot === s && l.sellerId !== me.id).sort((a, b) => a.price - b.price);
      const top = hole > 0
        ? `<div class="hole"><b>🚨 ${hole} brick${hole > 1 ? 's' : ''} missing</b> · unfixed fee ≈ ${eur(hole * (pub.market.price[s] + 100))}</div>`
        : `<div class="solid"><b>✅ Balanced</b></div>`;
      const buy = hole > 0 ? (buyable.length ? buyable.map((l) => `<button class="btn warn" data-act="buy" data-id="${l.id}">Buy for €${l.price} <span style="font-weight:400">(${esc(l.seller)})</span></button>`).join('') : '<div class="mute">No offers yet…</div>') : '';
      const sell = me.spare[s] > 0 ? `<div class="mute">Spare: ${me.spare[s]} brick(s). Sell for:</div><div class="row wrap">${[30, 50, 70, 90, 110].map((p) => `<button class="btn small" data-act="list" data-slot="${s}" data-price="${p}">€${p}</button>`).join('')}</div>` : '';
      return `<div class="card col"><b>${SLOT_ICON[s]} ${SLOTS[s]}</b>${top}${buy}${sell}${mine.map((l) => `<div class="listing">Your offer €${l.price}<div class="grow"></div><button class="btn small bad" data-act="cancel" data-id="${l.id}">✕</button></div>`).join('')}</div>`;
    }).join('');
    return h + ui.lockBtn(ctx, '✅ Done trading');
  }

  function gopacs(ctx) {
    const { pub, me } = ctx;
    const g = pub.gop;
    let h = ui.cable(ctx);
    h += g.slots.map((x, s) => {
      if (x.overload <= 0) return '';
      const c = me.gopCaps[s];
      const label = c.side === 'sponge' ? '🧽 Soak up 1 brick' : '💉 Inject 1 brick';
      const why = c.side === 'sponge' ? 'curtail your renewables' : 'run committed spare gas';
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
      const label = up ? `🔥 Ramp up gas +1<br><span style="font-size:.9rem;font-weight:500">Earn €${price + 100} (fuel −€90)</span>` : `✂️ Curtail surplus −1<br><span style="font-size:.9rem;font-weight:500">Earn €40</span>`;
      const cap = me.assistCap || 0;
      h += `<button class="btn ${up ? 'warn' : 'primary'} big" ${cap < 1 ? 'disabled' : ''} data-act="assist">${label}</button>`;
      if (cap < 1) h += `<div class="center mute">${up ? 'No committed spare gas left.' : 'You have no surplus to curtail.'}</div>`;
    }
    return h;
  }

  GL.views.producer = Object.assign(GL.views.producer || {}, { plan, clearing, intraday, gopacs, live });
})();
