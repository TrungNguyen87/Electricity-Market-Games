// Host "floor" stages: LOBBY, BRIEF, INTRADAY (Fix-It Bazaar), GOPACS (cable crunch), FINAL.
// Registered into GL.host.stages (owner: host-floor). Legacy renderers moved verbatim from host.js; (pub, H) -> html string.
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;

  function lobby(pub, H) {
    const url = H.joinUrl();
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    pub.players.forEach((p) => counts[p.role]++);
    const st = pub.settings;
    const setRow = (label, key, step, unit) => `<div class="row"><span class="grow">${label}</span><button class="btn small" data-act="set" data-key="${key}" data-v="${st[key] - step}">−</button><b style="min-width:64px;text-align:center">${st[key]}${unit}</b><button class="btn small" data-act="set" data-key="${key}" data-v="${st[key] + step}">+</button></div>`;
    return `
    <div class="row wrap" style="align-items:flex-start;gap:24px">
      <div class="col" style="align-items:center">
        <div class="qr"><img alt="QR code to join" src="/api/qr?text=${encodeURIComponent(url)}"></div>
        <div class="mute">Scan with your phone camera</div>
      </div>
      <div class="col grow" style="min-width:300px">
        <div class="mute">Or open this page on your phone and type the code</div>
        <div class="bigcode" aria-label="Room code ${H.code}">${H.code}</div>
        <div style="font-size:1.3rem;font-weight:700;word-break:break-all">${esc(url.replace(/\/join\/.*/, ''))}</div>
        <div class="row wrap">${Object.entries(ROLE).map(([k, r]) => `<span class="pill" style="border-color:${r.color}">${r.icon} ${r.name}s: <b>${counts[k]}</b></span>`).join('')}</div>
        <button class="btn small" data-act="editurl" style="align-self:flex-start">🔧 Phones can't connect? Change the address</button>
      </div>
    </div>
    <div class="card col"><h3>Players (${pub.players.length}) <span class="mute" style="font-weight:400">· tap a role to change it</span></h3>
      <div class="pl-grid">${pub.players.map((p) => `<div class="pl"><div class="nm"><span class="dot ${p.connected ? 'on' : ''}"></span>${esc(p.name)}<button class="btn small" style="margin-left:auto;min-height:26px;padding:0 6px" data-act="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">✕</button></div>
        <button class="btn small" data-act="cycle" data-id="${p.id}" data-role="${p.role}" style="border-color:${ROLE[p.role].color}">${ROLE[p.role].icon} ${ROLE[p.role].name}</button></div>`).join('') || '<div class="mute">Waiting for players to scan the code…</div>'}</div>
      <div class="mute">Missing roles are played by robots 🤖, so even one phone works. Best with ~3 Households : 3 Producers : 1 Guardian.</div></div>
    <div class="card col"><h3>⏱ Timings</h3>
      ${setRow('Planning phase', 'planSec', 10, 's')}${setRow('Fix-It Bazaar phase', 'intradaySec', 10, 's')}${setRow('Cable crunch phase', 'gopacsSec', 10, 's')}${setRow('Live grid per slot', 'liveSlotSec', 3, 's')}
      <label class="row"><input type="checkbox" data-act="auto" ${st.auto ? 'checked' : ''} style="width:22px;height:22px"> <span>Auto-advance when the timer ends or everyone is ready (turn off to step manually)</span></label></div>`;
  }

  function brief(pub) {
    const feats = {
      1: ['⚖️ One market sets the price', '🌤 Perfect forecast'],
      2: ['⚖️ One market sets the price', '⚡ Live 50 Hz grid', '⛈ Weather surprises'],
      3: ['⚖️ One market sets the price', '🛒 Fix-It Bazaar', '⚡ Live 50 Hz grid', '📡 Weather radar'],
      4: ['⚖️ One market sets the price', '🛒 Fix-It Bazaar', '⚡ Live 50 Hz grid', '🔌 Cable crunch & bounty'],
    }[pub.level];
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    pub.actors.forEach((a) => { if (!a.co) counts[a.role]++; });
    return `<div class="card col center" style="padding:30px"><div class="mute" style="font-size:1.2rem">LEVEL ${pub.level} OF 4</div><h1 style="font-size:3.2rem">${esc(pub.levelName)}</h1>
      <div class="row wrap" style="justify-content:center">${feats.map((f) => `<span class="pill" style="font-size:1.1rem">${f}</span>`).join('')}</div></div>
      <div class="buckets" style="grid-template-columns:repeat(3,1fr)">${Object.entries(ROLE).map(([k, r]) => `<div class="card col"><div style="font-size:2.4rem">${r.icon}</div><h3 style="color:${r.color}">${r.name}</h3><div class="mute">${esc(GL.COACH[k].BRIEF)}</div><b>${counts[k]} seat(s) · ${pub.actors.filter((a) => a.role === k && !a.human && !a.co).length} robot</b></div>`).join('')}</div>`;
  }

  function intraday(pub) {
    const ev = pub.events.map((e) => `<span class="pill" style="font-size:1.1rem;border-color:var(--amber)">📡 ${e.icon} ${SLOTS[e.slot]}: ${esc(e.label)}</span>`).join('');
    const cols = [0, 1, 2, 3].map((s) => {
      const hl = pub.holes ? pub.holes[s] : 0;
      const ls = pub.listings.filter((l) => l.slot === s).sort((a, b) => a.price - b.price);
      return `<div class="bucket">
        <div class="hd">${SLOT_ICON[s]} ${SLOTS[s]}</div>
        <div class="${hl > 0 ? 'hole' : 'solid'}" style="width:100%;text-align:center"><b>${hl > 0 ? '🚨 ' + hl + ' brick' + (hl > 1 ? 's' : '') + ' missing' : '✅ Balanced'}</b></div>
        <div class="col" style="width:100%">${ls.map((l) => `<div class="listing"><span>${esc(l.seller)}</span><div class="grow"></div><b>€${l.price}</b></div>`).join('') || '<div class="mute center">No offers</div>'}</div>
      </div>`;
    }).join('');
    return `<div class="row wrap">${ev || '<span class="pill">No radar warnings</span>'}</div><div class="buckets">${cols}</div>
      <div class="card"><b>Who is done trading?</b> ${pub.players.filter((p) => !p.pending).map((p) => `<span class="pill">${p.locked ? '🔒' : '✏️'} ${esc(p.name)}</span>`).join(' ')}</div>`;
  }

  function gopacs(pub) {
    const g = pub.gop;
    const rows = g.slots.map((x, s) => {
      const pct = Math.min(100, (Math.abs(x.flow) / (g.cap * 2)) * 100);
      const over = x.overload > 0 && x.relief < x.overload;
      return `<div class="card col"><div class="row"><b style="font-size:1.3rem">${SLOT_ICON[s]} ${SLOTS[s]}</b><div class="grow"></div>
        <span class="${over ? 'badc' : 'ok'}" style="font-weight:800">${over ? '🚨 ' + Math.abs(x.flow) + ' / ' + g.cap + ' BRICKS - PIPE OVERLOAD' : x.overload > 0 ? '✅ Solved' : '✔ ' + Math.abs(x.flow) + ' / ' + g.cap}</span></div>
        <div class="row mute"><span>🌅 East</span><div class="grow"></div><span>${x.flow >= 0 ? 'flow East → West ➜' : '⬅ flow West → East'}</span><div class="grow"></div><span>West 🌆</span></div>
        <div class="pipe ${over ? 'over' : ''}"><div class="fill" style="width:${pct}%"></div><div class="cap" style="left:50%"></div><div class="lbl">${Math.abs(x.flow)} / ${g.cap}</div></div>
        ${x.overload > 0 ? `<div class="row"><span>🧽 Soaked ${x.sponge}</span><span>💉 Injected ${x.inject}</span><span>Paired relief <b>${x.relief}/${x.overload}</b></span></div>` : ''}</div>`;
    }).join('');
    return `<div class="card row"><span style="font-size:1.4rem">💰 Guardian bounty <b>${eur(g.bounty)}</b> per brick</span><div class="grow"></div><span class="mute">Spent ${eur(pub.guardian.spent)}</span></div>${rows}`;
  }

  // FINAL still shows the shared results table until the floor agent ships the podium (the legacy table lives in reveal.js)
  function final(pub, H) {
    return GL.host.legacyResults ? GL.host.legacyResults(pub, H, true) : '';
  }

  Object.assign(GL.host.stages, { LOBBY: lobby, BRIEF: brief, INTRADAY: intraday, GOPACS: gopacs, FINAL: final });
})();
