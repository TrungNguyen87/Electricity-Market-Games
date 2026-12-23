// The frame of the big screen (top bar and side panel), and the two screens of The Sunny Bargain: planning the day (PLAN) and the bill (CLEARING).
// Styles: css/host-board.css (all .hb-*).
//
// The market is four glass buckets. A bucket holds every brick that is offered, cheapest first, and the red line shows how many bricks the
// town uses. The last brick under the line sets the price for everybody. Every brick has its own data-key, so a change of plan MOVES bricks
// instead of drawing new ones. When the market closes the bricks pour in from cheap to expensive: once per phase entry, or again with
// "Replay". The size of the buckets is measured after the first drawing (see the last lines), so they always fill the screen.
(function () {
  const GL = window.GL;
  const A = GL.art;
  const P = GL.parts;
  const { esc, eur, SLOTS, SLOT_ICON, ROLE } = GL;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const S4 = [0, 1, 2, 3];
  const reduced = () => !!(GL.fx && GL.fx.reduced && GL.fx.reduced());
  const roleColor = (role) => (ROLE[role] || { color: '#8c95a6' }).color;
  const homes = (n) => `${n} ${n === 1 ? 'home' : 'homes'}`;

  const TECHS = ['solar', 'wind', 'gas'];
  const TECH_ICON = { solar: 'sun', wind: 'turbine', gas: 'flame' };
  const PRICE = GL.COST; // for the price list and for "what would one more brick cost"; every real price comes from pub.market
  const HOLD = { solar: 'var(--brick-solar)', wind: 'var(--brick-wind)', gas: 'var(--brick-gas)' };
  const T = { solar: 250, wind: 1300, gas: 2350, import: 3350, land: 4850 }; // the pouring, in ms after the market closed

  // One-shot state: what was played already, and the measured size of the buckets.
  const B = { seq: -1, run: 0, anim: false, landed: true, fresh: false, timers: [], size: { ch: 0, colW: 0 }, tries: 0, popped: {} };
  const rerender = () => GL.hostApp && GL.hostApp.render();
  const curPub = () => (GL.hostState ? GL.hostState.pub : null);

  // ───────────── the market as numbers ─────────────
  /** The brick at the line: this one sets the price. */
  function marginal(st) {
    if (st.import > 0) return 'import';
    return ['gas', 'wind', 'solar'].find((t) => st[t].acc > 0) || 'none';
  }
  /** The price when the town would use `d` bricks. */
  function priceAt(st, d) {
    const a = st.solar.off;
    const b = a + st.wind.off;
    return d <= a ? 0 : d <= b ? PRICE.wind : d <= b + st.gas.off ? PRICE.gas : PRICE.import;
  }
  /** All bricks of one bucket, cheapest first; `used` = under the line. */
  function cubesOf(st) {
    const out = [];
    for (const t of TECHS) for (let i = 0; i < st[t].off; i++) out.push({ tech: t, i, used: i < st[t].acc });
    for (let i = 0; i < st.import; i++) out.push({ tech: 'import', i, used: true });
    return out;
  }
  /** What the whole town pays, compared with the old evening habit. */
  function townBill({ demand, price, flag, habit }, n, fee) {
    const bill = sum(demand.map((d, s) => d * price[s])) + (flag === null || flag === undefined ? 0 : fee * demand[flag]);
    return { now: Math.round(bill / n), old: habit.bill, saved: Math.round((1 - bill / (habit.bill * n)) * 100) };
  }

  /** One sentence that explains the most expensive part of the day, or else the cheapest one. */
  function why(pub) {
    const { demand, price, stacks, final } = pub.market;
    const plans = (pub.plans && pub.plans.hh) || [];
    const cars = S4.map((s) => sum(plans.map((h) => h.sched.ev.filter((x) => x === s).length)));
    const carHomes = S4.map((s) => plans.filter((h) => h.sched.ev.includes(s)).length);
    const wash = S4.map((s) => plans.filter((h) => h.sched.laundry === s).length);
    const top = price.indexOf(Math.max(...price));
    if (price[top] >= PRICE.gas) {
      const below = (d) => priceAt(stacks[top], d) < price[top];
      const few = stacks[top].import;
      const what = few ? `because the producers ${final ? 'offered' : 'offer'} ${P.bricks(few)} of gas too few`
        : cars[top] && below(demand[top] - cars[top]) ? `because ${homes(carHomes[top])} charge${carHomes[top] === 1 ? 's' : ''} the car there`
        : wash[top] && below(demand[top] - wash[top]) ? `because ${homes(wash[top])} run${wash[top] === 1 ? 's' : ''} the washing machine there`
        : 'because sun and wind are not enough there';
      return `The ${SLOTS[top]} ${final ? 'cost' : 'is heading for'} €${price[top]}, ${what}.`;
    }
    const low = price.indexOf(Math.min(...price));
    return `Sun and wind are enough for the whole day. In the ${SLOTS[low]} power ${final ? 'was' : 'is'} ${price[low] ? `only €${price[low]}` : 'free'}.`;
  }

  // ───────────── the sky: what the sun and the wind bring ─────────────
  function sky(pub) {
    const cells = S4.map((s) => {
      const st = pub.market.stacks[s];
      return `<div class="hb-skycell${pub.flag === s ? ' is-flag' : ''}" data-key="sky${s}">${A.sky(s, { grey: pub.weather.id === 'windy' })}
        <div class="hb-wx" aria-label="${SLOTS[s]}: ${st.solar.off} sun and ${st.wind.off} wind bricks"><span class="hb-chip k-solar">${A.icon('sun', { size: 22 })}<b>${st.solar.off}</b></span><span class="hb-chip k-wind">${A.icon('turbine', { size: 22 })}<b>${st.wind.off}</b></span></div>
        ${pub.flag === s ? `<span class="hb-flag" data-key="flag" role="img" aria-label="The flag of the Guardian: every brick costs €${pub.fee} more">${P.sym('pt-flag', '0 0 30 46')}<b>+€${pub.fee}</b></span>` : ''}</div>`;
    }).join('');
    return `<div class="hb-weather" data-key="weather"><span class="hb-tab">Day ${pub.dayNo + 1} of 2 · ${pub.weather.icon} ${esc(pub.weather.name)}</span><div class="hb-skystrip">${cells}</div></div>`;
  }

  // ───────────── the buckets ─────────────
  /** The biggest bricks with which the fullest bucket still fits. */
  function geometry(pub) {
    const { narrow } = GL.fit;
    const u = narrow ? Math.max(0.6, window.innerWidth / 1500) : 1;
    const ch = narrow ? clamp(window.innerHeight * 0.42, 280, 460) : B.size.ch || Math.round(430 * u);
    const colW = B.size.colW || Math.round(190 * u);
    const most = Math.max(14, 1 + Math.max(...S4.map((s) => cubesOf(pub.market.stacks[s]).length)));
    const wide = Math.max(60, colW - 14);
    let pick = null;
    for (let cols = 2; cols <= 10; cols++) {
      const bs = Math.min(64, (Math.max(80, ch - 34) * 2) / (Math.ceil(most / cols) + 1), (wide - 20) / (cols * 0.84375));
      if (!pick || bs > pick.bs + 0.5) pick = { cols, bs };
      if (bs >= 34) break;
    }
    const bs = Math.max(11, Math.floor(pick.bs));
    return { u, ch, bs, cols: pick.cols, cw: Math.round(Math.min(wide, Math.max(pick.cols * bs * 0.84375 + 20, 118 * u))) };
  }

  function tower(pub, s, G, clearing) {
    const { demand, price, gasNeed, final, stacks } = pub.market;
    const st = stacks[s];
    const p = price[s];
    const cubes = cubesOf(st);
    const used = cubes.filter((c) => c.used).length;
    const rows = Math.max(1, Math.ceil(cubes.length / G.cols));
    const w = G.bs * 0.84375;
    const size = G.bs >= 50 ? 'l' : G.bs >= 30 ? 'm' : G.bs >= 21 ? 's' : 'xs';
    const pour = B.anim && clearing;
    const landed = !pour || B.landed;
    const K = (x) => `data-key="${B.run}:${x}:${s}"`;
    const perTech = {};
    cubes.forEach((c) => (perTech[c.tech] = (perTech[c.tech] || 0) + 1));
    const first = !clearing && !B.popped[`${B.run}:${s}`];
    const drawn = cubes.map((c, k) => {
      const r = Math.floor(k / G.cols);
      const inRow = r < rows - 1 ? G.cols : cubes.length - (rows - 1) * G.cols;
      const x = (G.cw - 4 - inRow * w) / 2 + (k % G.cols) * w;
      const y = (r * G.bs) / 2;
      const ghost = !c.used && landed;
      const delay = pour ? T[c.tech] + c.i * Math.min(70, 900 / perTech[c.tech]) : first ? Math.min(k * 14, 600) : 0;
      const cls = `${pour ? 'hb-pour' : first ? 'hb-pop' : ''}${ghost ? ' hb-dim' : ''}${c.used && k === used - 1 && landed ? ` hb-marg k-m-${c.tech}` : ''}`;
      const style = `translate:${x.toFixed(1)}px ${(-y).toFixed(1)}px;z-index:${k + 1};--d:${Math.round(delay)}ms${pour ? `;--fall:${-Math.max(60, Math.round(G.ch - 30 - y - G.bs * 0.6))}px` : ''}${ghost ? `;color:${HOLD[c.tech]}` : ''}`;
      return A.brick(ghost ? 'ghost' : c.tech, { size, decorative: true, cls }).replace('<svg ', `<svg data-key="${B.run}:${s}:${c.tech}:${c.i}" style="${style}" `);
    }).join('');
    if (!clearing) B.popped[`${B.run}:${s}`] = 1;
    const line = Math.round((Math.ceil(used / G.cols) * G.bs) / 2 + G.bs * 0.16);
    const mg = marginal(st);
    const peak = clearing && landed && p === Math.max(...price) && p > Math.min(...price);
    const short = st.import || gasNeed[s];
    const fee = pub.flag === s ? pub.fee : 0; // what everybody pays here on top of the price
    // while people plan: how many cheap places are left? The phones use the same words
    const room = st.solar.off + st.wind.off - demand[s];
    const places = final || room < 0 ? '' : room ? `${room} cheap left` : `full: next €${PRICE.gas}`;
    const cover = !landed ? '&nbsp;' : places ? places : st.import && final ? `🚢 ${st.import}<span class="hb-cov-t"> from abroad</span>` : short ? `⚠ +${short}<span class="hb-cov-t"> gas needed</span>` : '✔<span class="hb-cov-t"> covered</span>';
    return `<div class="hb-col m-${mg}${peak ? ' is-peak' : ''}" ${K('col')}>
      <div class="hb-colhd">${A.icon(['night', 'morning', 'afternoon', 'evening'][s], { size: 28 })}<span>${SLOTS[s]}</span></div>
      <div class="hb-cylwrap" ${K('wrap')}>${peak ? `<span class="hb-peak" ${K('peak')}>most expensive</span>` : ''}
        <div class="gl-cyl hb-cyl" ${K('cyl')} role="img" aria-label="${SLOTS[s]}: the town uses ${P.bricks(demand[s])}. ${st.solar.acc} sun, ${st.wind.acc} wind, ${st.gas.acc} gas${st.import ? `, ${st.import} from abroad` : ''}. Price ${eur(p)}${fee ? `, and ${eur(fee)} for the flag` : ''}." style="--cw:${G.cw}px;--ch:${G.ch}px;--hb-bs:${G.bs}px">
          <div class="hb-stack" ${K('stack')}>${drawn}</div>
          <div class="hb-wl${pour ? ' hb-drops' : ''}" ${K('wl')} style="--wl-y:${line}px;--wl-from:${G.ch - 20}px"><b>${demand[s]}</b></div>
        </div></div>
      <div class="hb-tag k-${mg}${landed && pour ? ' hb-flip' : ''}" ${K('tag')}><div class="hb-tag-price">${landed ? `<b class="hb-eur">${eur(p)}</b>${fee ? `<em class="hb-fee">+${eur(fee)}</em>` : `<i class="hb-arrow ${GL.priceClass(p)}" aria-hidden="true">${GL.priceArrow(p)}</i>`}` : '<b class="hb-eur hb-wait" aria-hidden="true">· · ·</b>'}</div></div>
      <div class="hb-cover ${!landed ? 'is-wait' : st.import && final ? 'is-bad' : short ? 'is-warn' : places && !room ? 'is-full' : 'is-ok'}" ${K('cover')}>${cover}</div></div>`;
  }

  function towers(pub, G, clearing) {
    const item = (k, name) => `<div class="gl-rail-item k-${k}"><span class="gl-rail-ic">${A.icon(TECH_ICON[k], { size: 28 })}</span><span><small>${name}</small><b>€${PRICE[k]}</b></span></div>`;
    return `<div class="hb-towers${G.ch < 260 ? ' hb-tight' : ''}" data-key="towers" style="--ch:${G.ch}px;--hb-bs:${G.bs}px">
      <div class="hb-railcol" data-key="rail"><div class="gl-rail hb-rail" aria-label="What a brick costs">${item('solar', 'Sun')}${item('wind', 'Wind')}${item('gas', 'Gas')}</div>
        <div class="hb-legend"><span class="hb-lg"><i class="hb-dl" aria-hidden="true"></i><span>used</span></span></div></div>
      ${S4.map((s) => tower(pub, s, G, clearing)).join('')}</div>`;
  }

  // ───────────── the right-hand side: how is the town doing? ─────────────
  /** Two bars per line: what the old habit would cost, and what the town pays. */
  function bars(rows) {
    const max = Math.max(1, ...rows.flatMap((r) => [r.old, r.now]));
    const bar = (cls, n, label) => `<span class="hb-bar ${cls}"><i style="width:${Math.max(3, (n / max) * 100).toFixed(1)}%"></i><b>€${n}</b><small>${label}</small></span>`;
    return `<div class="hb-bars">${rows.map((r, i) => `<div data-key="bars${i}"><p><span>${r.title}</span><strong class="${r.saved > 0 ? 'is-good' : 'is-bad'}">${r.saved > 0 ? `${r.saved}% cheaper` : r.saved < 0 ? `${-r.saved}% more expensive` : 'the same'}</strong></p>${bar('is-old', r.old, 'old evening habit')}${bar(r.now > r.old ? 'is-now is-over' : 'is-now', r.now, r.label)}</div>`).join('')}</div>`;
  }

  function town(pub) {
    const m = pub.market;
    const n = pub.hems.total;
    const t = townBill({ ...m, flag: pub.flag, habit: pub.habit }, n, pub.fee);
    const top = m.demand.indexOf(Math.max(...m.demand));
    const idle = sum(m.stacks.map((x) => x.gas.off - x.gas.acc));
    const need = sum(m.gasNeed);
    const people = pub.players.filter((p) => !p.pending && p.role !== 'GUARDIAN'); // a Guardian is never done: the crowd keeps moving
    const ready = people.filter((p) => p.locked);
    const fact = (icon, text) => `<li><i aria-hidden="true">${icon}</i><span>${text}</span></li>`;
    return `<section class="hb-town gl-panel parch" data-key="town">
      ${P.bar(pub.phaseStarted, pub.deadline, pub.quiet ? 'Now it can only get cheaper' : 'Plan your day', pub.deadline && pub.deadline - 12000)}
      ${bars([{ ...t, title: 'An average home pays', label: 'your plans now' }])}
      <ul class="hb-facts">
        ${fact('📈', `Busiest: <b>${SLOTS[top]}</b>, ${(m.demand[top] / n).toFixed(1)} bricks per home`)}
        ${fact('🚩', pub.flag === null ? 'The Guardian has not planted the flag yet' : `Flag on the <b>${SLOTS[pub.flag]}</b>: €${pub.fee} extra per brick`)}
        ${fact('🔥', need ? `<b>${P.bricks(need)} of gas</b> still missing. From abroad it costs €${PRICE.import}` : idle ? `<b>${P.bricks(idle)} of gas</b> ready for nobody` : 'Exactly enough gas')}
        ${fact('🏠', pub.hems.allowed ? `<b>${pub.hems.on} of ${homes(n)}</b> let the HEMS plan the day` : 'Tomorrow every home gets a <b>HEMS</b>: a Home Energy Management System')}
      </ul>
      <div class="hb-ready" role="group" aria-label="Who is ready"><b>${ready.length} of ${people.length} ready</b><span>${people.slice(0, 32).map((p) => `<span class="hb-pl${p.locked ? ' is-locked' : ''}" data-key="rd-${esc(p.id)}" title="${esc(p.name)}">${A.meeple(roleColor(p.role), { size: people.length > 15 ? 'xs' : 's', shadow: true })}</span>`).join('')}</span></div>
    </section>`;
  }

  function bill(pub) {
    const n = pub.hems.total;
    const m = pub.market;
    const day = pub.dayNo;
    const all = pub.days.slice(0, day + 1).map((d, i) => ({ ...townBill(d, n, pub.fee), title: `Day ${i + 1} ${d.weather.icon}`, label: i ? 'with HEMS' : 'planned by hand' }));
    const hh = pub.plans.hh.map((h) => ({ ...h, role: 'HOUSEHOLD', eur: -(sum(h.grid.map((x, s) => x * m.price[s])) + (pub.flag === null ? 0 : pub.fee * h.grid[pub.flag])) }));
    const prod = pub.plans.prod.map((p) => ({ ...p, role: 'PRODUCER', eur: sum(S4.map((s) => (p.acc.solar[s] + p.acc.wind[s] + p.acc.gas[s]) * m.price[s] - p.acc.wind[s] * 10 - p.acc.gas[s] * 70 - (p.gas[s] - p.acc.gas[s]) * 20)) }));
    const best = (title, list, text) => `<div class="hb-best"><h4>${title}</h4><ol>${list.sort((a, b) => b.eur - a.eur).slice(0, 3).map((x) => `<li data-key="be-${esc(x.id)}">${A.meeple(roleColor(x.role), { size: 's', shadow: true })}<b>${esc(x.name)}</b><span>${text(x)}</span></li>`).join('')}</ol></div>`;
    return `<section class="hb-town gl-panel parch" data-key="bill">
      <h3>What did an average home pay?</h3>${bars(all)}${day ? '<p class="hb-note">Other weather, so you cannot simply compare the two days.</p>' : ''}
      <div class="hb-bests">${best('Cheapest homes', hh, (x) => (x.eur ? `€${-x.eur}` : '€0'))}${best('Earned most today', prod, (x) => (x.eur ? GL.signed(x.eur) : '€0'))}</div>
    </section>`;
  }

  // ───────────── the two stages ─────────────
  /** The pouring starts once when the market closes; a page that opens later sees the result at once. */
  function arm(pub, H) {
    if (B.seq === H.phaseSeq) return;
    B.seq = H.phaseSeq;
    replay(GL.now() - pub.phaseStarted > 4000);
  }
  function replay(skip) {
    B.timers.forEach(clearTimeout);
    B.timers = [];
    B.run++;
    B.anim = !skip && !reduced();
    B.landed = !B.anim;
    B.fresh = B.anim;
  }
  function sounds() {
    const at = (ms, fn) => B.timers.push(setTimeout(() => { const p = curPub(); if (p && p.phase === 'CLEARING') fn(p); }, ms));
    for (const t of TECHS) at(T[t], () => GL.sfx.play('click'));
    at(T.import, (p) => p.market.stacks.some((x) => x.import) && GL.sfx.play('clack', { vol: 0.7 }));
    at(T.land - 650, () => GL.sfx.play('whoosh', { vol: 0.8 }));
    at(T.land, () => {
      B.landed = true;
      rerender();
      GL.sfx.play('ding');
    });
  }

  function board(pub, H, clearing) {
    if (!pub.market) return '';
    if (clearing) arm(pub, H);
    const G = geometry(pub);
    return `<div class="hb-stage${clearing ? ' is-clearing' : ''}"><div class="hb-board gl-panel navy">
      ${sky(pub)}
      <div class="hb-main" data-key="main"><div class="hb-left">${towers(pub, G, clearing)}</div>${clearing ? bill(pub) : town(pub)}</div>
      <div class="hb-strip" data-key="strip"><p class="hb-why"><span aria-hidden="true">💬</span><span>${clearing && !B.landed ? 'From cheap to expensive: sun, wind, gas, power from abroad…' : esc(why(pub))}</span></p>
        ${clearing ? '<button type="button" class="btn hb-btn" data-act="board:replay">▶ Again</button>' : ''}</div>
      ${GL.host.gridStrip(pub, clearing && !B.landed)}
      ${pub.paused ? '<div class="hb-paused" data-key="paused" role="status"><span aria-hidden="true">⏸</span> Game paused</div>' : ''}
    </div></div>`;
  }

  // ───────────── the side panel ─────────────
  /** The text for the game master at this moment. */
  function scriptOf(pub) {
    const X = GL.SCRIPT;
    if (pub.phase === 'LOBBY') return X.LOBBY;
    if (pub.phase === 'FINAL') {
      const top = Object.entries(pub.paid || {}).filter(([, x]) => x.n).sort((a, b) => b[1].avg - a[1].avg)[0];
      return { ...X.FINAL, ask: top ? X.FINAL.best[top[0]] : X.FINAL.ask };
    }
    if (pub.phase === 'HUNT') {
      const s = X.HUNT[pub.cards.hunt ? pub.cards.hunt.stage : 'point'];
      return s.free && !clockOf(pub) ? { ...s, tip: s.free } : s;
    }
    const page = pub.phase === 'RESULTS' && GL.host.reveal.script(pub);
    if (page) return page;
    const last = pub.cards && pub.cards.rounds[pub.cards.rounds.length - 1];
    const d = pub.day;
    // too many tricks: this comes instead of the normal text, from the bill of that round until the bill of the next one
    const round = pub.phase === 'RESULTS' ? null : d ? { balance: d.slot + (d.stage === 'bill'), trade: d.open, cable: d.round + (d.stage === 'test') }[d.kind] : pub.phase === 'CLEARING' ? pub.dayNo + 1 : null;
    if (last && last.dark === 'tricks' && round === last.round + 1 && (pub.phase !== 'CLEARING' || B.landed)) return X.COLLAPSE;
    const s = X[pub.level][pub.phase];
    if (Array.isArray(s)) return s[pub.dayNo];
    if (pub.phase === 'TRADE') return s.news && d.news && d.news.lines.length ? { ...s, ask: s.news } : s;
    if (pub.phase !== 'LIVE') return s && !s.title && d ? s[d.stage] : s;
    return d.dir === 0 ? s.calm : d.dir > 0 && d.stage === 'own' ? s.many : s[d.stage];
  }

  const clockOf = (pub) => !!pub.deadline;
  /** Somebody played dirty in this level, so there will be a hunt. */
  const tricked = (pub) => !!pub.cards && pub.cards.rounds.some((r) => r.count);
  /** After this step the level is over. */
  function lastStep(pub) {
    const d = pub.day || {};
    return { CLEARING: pub.dayNo === 1, LIVE: d.slot === 3 && d.stage === 'bill', TRADE: d.open === 3, CABLE: d.round === 2 && d.stage === 'test' }[pub.phase] || false;
  }
  /** One line about the secret cards: choose now, or: the hunt comes. */
  function cardsLine(pub) {
    const X = GL.SCRIPT.CARDS;
    if (!pub.cards) return '';
    const late = pub.cards.open && pub.cards.chosen < pub.cards.people;
    if (pub.cards.open) return pub.phase === 'CLEARING' ? X.bill : pub.phase === 'BRIEF' ? X.brief : !late ? '' : pub.phase === 'PLAN' ? X.day2 : X.first;
    return lastStep(pub) && tricked(pub) ? X.hunt : '';
  }

  /**
   * What the big button does now: { text, act, note, calm }. The note always tells who goes on: the clock or the host. calm = not in gold,
   * because pressing it now breaks something off; then the note tells what that costs.
   */
  function bigButton(pub) {
    const d = pub.day || {};
    const clock = clockOf(pub);
    const note = clock ? '⏱ Goes on by itself when the time is up' : '🖐 The game waits for you';
    const after = tricked(pub) ? '🕵️ Start the hunt ▶' : 'Results ▶';
    switch (pub.phase) {
      case 'LOBBY': return { text: pub.replayLevel ? `▶ Start Level ${GL.levelNo(pub.replayLevel)}` : '▶ Start the game', act: 'next' };
      case 'BRIEF': return { text: '▶ Start the level', act: 'next', note };
      case 'PLAN': return { text: '⏭ Close the market', act: 'next', note: pub.settings.auto ? note : '🖐 The game waits for you, also when the time is up' };
      case 'CLEARING': return { text: pub.dayNo ? after : 'Day 2 ▶', act: 'next', note };
      case 'LIVE': {
        if (d.stage === 'bill') return { text: d.slot < 3 ? `${SLOTS[d.slot + 1]} ▶` : after, act: 'next', note };
        if (d.stage === 'own') return { text: '⏭ Show the choices', act: 'next', note };
        const spare = Math.min(d.gap, d.dir < 0 ? d.emergencyLeft : d.gap);
        const cost = d.gap - spare ? `${P.bricks(d.gap - spare)} short, and the lights go out` : `${P.bricks(spare)} ${d.dir < 0 ? 'of emergency power' : 'switched off by force'}, €${d.emergencyPrice}${GL.each(spare)}`;
        // the price cannot go up any more: only homes that said no before can still help. Without a clock the host has to end this
        const top = d.atLimit ? '⛰️ This is the highest price. Nobody any more? Then stop' : '⚠️ If you stop now';
        return { text: '⏭ Stop the call for help', act: 'next', calm: d.gap > 0 && !(d.atLimit && !clock), note: d.gap ? `${top}: ${cost}` : note };
      }
      case 'TRADE': return { text: `⏭ Close the gate of the ${SLOTS[Math.min(3, d.open)]}`, act: 'next', note };
      case 'CABLE': return { text: { offer: '⏭ Open the envelopes', buy: '⏭ Buy, and let the power flow', lower: '⏭ Open the envelopes again', test: d.round < 2 ? `Round ${d.round + 2} ▶` : after }[d.stage], act: 'next', note };
      case 'HUNT': {
        const h = pub.cards.hunt;
        if (!h || h.stage === 'verdict') return { text: 'Results ▶', act: 'next', note };
        const busy = h.guards.filter((g) => g.human && g.left);
        const wait = clock ? '' : '. The game waits for you';
        return { text: '⏭ End the hunt', act: 'next', calm: busy.length > 0, note: busy.length ? `⏳ ${busy.map((g) => esc(g.name)).join(' and ')} can still inspect${wait}` : h.pointed < h.people ? `👉 ${h.pointed} of ${h.people} fingers are up${wait}` : note };
      }
      case 'RESULTS': {
        const { state, PAGES } = GL.host.reveal;
        const go = pub.todo ? `Level ${GL.levelNo(pub.todo)}` : 'the podium'; // after a replay: the first level that still has no result
        if (state.page === PAGES.length - 1) return { text: `${pub.todo ? go : 'The podium'} ▶`, act: 'next', note };
        return { text: state.page === null ? '🎭 In real life ▶' : `${PAGES[state.page + 1]} ▶`, act: 'reveal:next', note: state.page === null ? `🖐 Four short pages, and then ${go}` : note, skip: `Skip to ${go}` };
      }
      default: return { text: '↺ Back to the lobby', act: 'reset' };
    }
  }

  function side(pub) {
    const sc = scriptOf(pub);
    const extra = cardsLine(pub);
    const go = bigButton(pub);
    const card = sc ? `<section class="hb-gm" aria-label="Card of the game master" data-key="gm"><header><span class="hb-gm-tag">Game master</span><h3>${esc(sc.title)}</h3></header>
        ${sc.say.map((t) => `<p>${esc(t)}</p>`).join('')}
        ${extra ? `<p class="hb-gm-cards"><span aria-hidden="true">${pub.cards.open ? '🃏' : '🕵️'}</span> ${esc(extra)}</p>` : ''}
        ${sc.ask ? `<p class="hb-gm-ask"><span aria-hidden="true">❓</span> ${esc(sc.ask)}</p>` : ''}
        ${sc.tip ? `<p class="hb-gm-tip"><span aria-hidden="true">💡</span> ${esc(sc.tip)}</p>` : ''}</section>` : '';
    const running = pub.phase !== 'LOBBY' && pub.phase !== 'FINAL';
    const btn = (act, text, attrs = '') => `<button type="button" class="btn small hb-btn" data-act="${act}" ${attrs}>${text}</button>`;
    const ctl = `<section class="hb-ctl" aria-label="Controls" data-key="ctl">
      <button type="button" class="btn ${go.calm ? 'is-calm' : 'primary'} big hb-btn hb-go" data-act="${go.act}">${go.text}</button>
      ${go.note ? `<p class="hb-go-note${go.calm ? ' is-warn' : ''}">${go.note}</p>` : ''}
      ${go.skip ? btn('next', go.skip) : ''}
      ${running ? `<div class="hb-ctl-3">${btn('pause', pub.paused ? '▶ Resume' : '⏸ Pause', `data-v="${pub.paused ? 0 : 1}"`)}${btn('time', '+30 s', `data-step="30"${pub.deadline ? '' : ' disabled'}`)}${btn('time', '−10 s', `data-step="-10"${pub.deadline ? '' : ' disabled'}`)}</div>
      <details class="hb-more"><summary><span>⚙️ More controls</span><i aria-hidden="true">▾</i></summary><div class="hb-more-body">
        <div class="hb-ctl-3">${btn('note', '📣 Announce')}${btn('restart', '↺ Replay')}${btn('replayRoles', '🎭 Roles')}</div>
        <div class="hb-levels" role="group" aria-label="Jump to a level">${GL.ORDER.map((l) => `<button type="button" class="btn small hb-btn${pub.level === l ? ' is-on' : ''}" data-act="level" data-level="${l}"${pub.level === l ? ' aria-current="true"' : ''}>L${GL.levelNo(l)}</button>`).join('')}</div>
        <label class="hb-auto"><input type="checkbox" data-act="setting" data-key="auto"${pub.settings.auto ? ' checked' : ''}> <span>Go on by itself when the time is up</span></label>
      </div></details>` : ''}</section>`;
    const players = pub.players.slice().sort((a, b) => b.bank - a.bank);
    const even = players.every((p) => p.bank === players[0].bank);
    const roster = pub.phase === 'LOBBY' || !players.length ? '' : even ? `<section class="hb-roster is-even" aria-label="Players" data-key="roster"><h3><span>🏦 Everybody has</span><b>${eur(players[0].bank)}</b></h3>${pub.level === GL.ORDER[0] ? '<small>New money comes at the end of every level</small>' : ''}</section>` : `<section class="hb-roster" aria-label="Players" data-key="roster"><h3><span>🏦 Richest players</span><small>${pub.phase === 'FINAL' ? 'the end' : `after Level ${GL.levelNo(pub.level) - (pub.phase === 'RESULTS' ? 0 : 1)}`}</small></h3>
      ${pub.masked ? '<p class="hb-roster-mask"><span aria-hidden="true">🎭</span> Without the money of the secret cards. That comes on the podium!</p>' : ''}
      <ol class="hb-roster-list">${players.map((p) => `<li class="hb-rp${p.connected ? '' : ' is-off'}" data-key="rp-${esc(p.id)}"><span class="hb-rp-r">${p.pending ? '' : GL.rankOf(players, p.id)}</span>${A.meeple(roleColor(p.role), { size: 's' })}<span class="hb-rp-n">${esc(p.name)}${p.pending ? ' <small>(next level)</small>' : p.connected ? '' : ' <small>(away)</small>'}</span><b class="hb-rp-s">${eur(p.bank)}</b></li>`).join('')}</ol></section>`;
    const news = `<section class="hb-cause" aria-label="News" data-key="news"><h3><span>📜 News</span></h3>
      <div class="hb-cause-list">${pub.ticker.map((t) => `<div class="hb-ce sev-${esc(t.sev)}" data-key="ce-${t.id}"><span aria-hidden="true">${esc(t.icon)}</span> <b>${esc(t.actor)}</b> ${esc(t.text)}</div>`).join('') || '<span class="mute">Nothing yet</span>'}</div></section>`;
    return `<div class="hb-side">${card}${ctl}${pub.phase === 'LOBBY' ? '' : `<div class="hb-lists" data-key="lists">${roster}${news}</div>`}</div>`;
  }

  // ───────────── the top bar ─────────────
  function top(pub, H) {
    const lobby = pub.phase === 'LOBBY';
    const muted = GL.sfx.muted;
    const at = GL.levelNo(pub.level);
    const dots = GL.ORDER.map((_, i) => i + 1).map((l) => `<span class="${at === l ? 'on' : at > l || pub.phase === 'FINAL' ? 'done' : ''}"${at === l ? ' aria-current="step"' : ''}>L${l}</span>`).join('');
    const steps = (pub.phases || []).map((p, i) => `<li class="${i === pub.step ? 'on' : i < pub.step ? 'past' : ''}"${i === pub.step ? ' aria-current="step"' : ''} title="${esc(GL.PHASE[p])}">${i === pub.step ? esc(GL.PHASE[p]) : i < pub.step ? '✓' : i + 1}</li>`).join('');
    return `<div class="hb-top">
      <div class="hb-logo"><span class="hb-logo-ic" aria-hidden="true">${A.icon('bolt', { size: 30 })}</span><span class="hb-logo-t">GridLock Live</span></div>
      ${H.code ? `<div class="hb-room pill" aria-label="Room code ${esc(H.code)}"><span class="hb-room-l">Room</span><b class="hb-room-c">${esc(H.code)}</b></div><div class="hb-url pill">${esc(H.joinUrl().replace(/^https?:\/\//, ''))}</div>` : ''}
      ${lobby ? '' : `<div class="lv" role="group" aria-label="Level">${dots}</div>`}
      ${pub.phases && pub.phases.length && !lobby && pub.phase !== 'FINAL' ? `<ol class="hb-steps" aria-label="Steps of this level">${steps}</ol>` : '<span class="grow"></span>'}
      ${lobby && !GL.embed ? '<nav class="hb-nav" aria-label="More pages"><a class="hb-nav-a" href="/join">📱 Join as a player</a><a class="hb-nav-a" href="/demo">🧪 One-screen preview</a></nav>' : ''}
      ${GL.host.demo ? '<button type="button" class="hb-nav-a" data-act="demo:open">🎭 Show a phone</button>' : ''}
      <button type="button" class="hb-snd" data-act="board:sound" aria-pressed="${!muted}" aria-label="${muted ? 'Sound is off, turn on' : 'Sound is on, turn off'}">${muted ? '🔇' : '🔊'}</button>
      <div class="hb-watch"><span class="hb-watch-crown" aria-hidden="true"></span><div class="hb-watch-face"><span class="timer" id="tmr" data-keep></span></div></div>
    </div>`;
  }

  // ───────────── registrations ─────────────
  GL.host.stages.PLAN = (pub, H) => board(pub, H, false);
  GL.host.stages.CLEARING = (pub, H) => board(pub, H, true);
  GL.host.top = top;
  GL.host.side = side;
  GL.host.actions['board:replay'] = { click: () => replay(false) };
  GL.host.actions['board:sound'] = { click: () => void GL.sfx.toggle() };
  GL.host.pourMs = () => (B.landed ? 0 : T.land + 1400); // how long until the prices of The Sunny Bargain are on the board
  GL.host.market = { townBill, why, marginal, cubesOf, bars };
  window.addEventListener('gl:sfx', rerender);

  // After every drawing: start the sounds of the pouring, and give the buckets the height that is really there.
  GL.onHostRender((stage, pub, H) => {
    if (B.fresh && pub.phase === 'CLEARING') {
      B.fresh = false;
      sounds();
    }
    const main = stage && stage.querySelector('.hb-main');
    if (!main) return;
    if (B.measured !== H.phaseSeq) Object.assign(B, { measured: H.phaseSeq, tries: 0 });
    const col = main.querySelector('.hb-col');
    const cyl = main.querySelector('.hb-cyl');
    const colW = col.clientWidth;
    const ch = GL.fit.narrow ? B.size.ch : Math.round(clamp(main.clientHeight - (col.offsetHeight - cyl.offsetHeight) - 2, 140, 1000));
    if (B.tries < 6 && (Math.abs(ch - B.size.ch) > 2 || Math.abs(colW - B.size.colW) > 2)) {
      B.tries++;
      B.size = { ch, colW };
      rerender();
    }
  });
  window.addEventListener('resize', () => {
    Object.assign(B, { tries: 0, size: { ch: 0, colW: 0 } });
    rerender();
  });
})();
