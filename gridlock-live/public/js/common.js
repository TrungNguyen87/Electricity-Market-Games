// Shared helpers for the host screen and the player phones.
(function () {
  const GL = (window.GL = {});

  GL.SLOTS = ['Night', 'Morning', 'Afternoon', 'Evening'];
  GL.SLOT_ICON = ['🌙', '🌅', '☀️', '🌆'];
  GL.ROLE = {
    HOUSEHOLD: { icon: '🏠', name: 'Smart Household', color: '#4aa3ff' },
    PRODUCER: { icon: '⚡', name: 'Power Producer', color: '#ffb020' },
    GUARDIAN: { icon: '🛡️', name: 'Grid Guardian', color: '#35d07f' },
  };
  GL.PHASE = {
    LOBBY: 'Lobby',
    BRIEF: 'Briefing',
    PLAN: 'Day-ahead',
    CLEARING: 'Market result',
    INTRADAY: 'Intraday',
    GOPACS: 'Grid congestion',
    LIVE: 'Live delivery',
    RESULTS: 'Results',
    FINAL: 'Final',
  };
  GL.TECH = {
    solar: { icon: '☀️', color: '#35d07f', name: 'Solar' },
    wind: { icon: '🍃', color: '#2dd4bf', name: 'Wind' },
    gas: { icon: '🔥', color: '#ff9f1c', name: 'Gas' },
    import: { icon: '🚢', color: '#ff5a5f', name: 'Import' },
  };

  GL.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  GL.eur = (n) => {
    n = Math.round(n || 0);
    return (n < 0 ? '−' : '') + '€' + Math.abs(n).toLocaleString('en-US');
  };
  GL.signed = (n) => {
    n = Math.round(n || 0);
    return (n > 0 ? '+' : n < 0 ? '−' : '±') + '€' + Math.abs(n).toLocaleString('en-US');
  };
  GL.priceClass = (p) => (p <= 10 ? 'p-low' : p < 100 ? 'p-mid' : 'p-high');
  GL.priceArrow = (p) => (p <= 10 ? '▼' : p < 100 ? '◆' : '▲');

  // ── connection with automatic reconnect + server clock offset ──
  GL.offset = 0;
  GL.connect = function ({ onOpen, onMessage, onStatus }) {
    let ws;
    let retry = 0;
    let pinger;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const api = {
      send: (o) => {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
      },
      close: () => {
        api.closed = true;
        if (ws) ws.close();
      },
    };
    function open() {
      ws = new WebSocket(`${proto}//${location.host}/ws`);
      ws.onopen = () => {
        retry = 0;
        onStatus && onStatus('online');
        onOpen && onOpen(api);
        clearInterval(pinger);
        pinger = setInterval(() => api.send({ t: 'ping' }), 8000);
      };
      ws.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.t === 'state' && m.pub) GL.offset = m.pub.serverNow - Date.now();
        if (m.t === 'pong') GL.offset = m.now - Date.now();
        onMessage && onMessage(m, api);
      };
      ws.onclose = () => {
        clearInterval(pinger);
        if (api.closed) return;
        onStatus && onStatus('offline');
        retry = Math.min(retry + 1, 6);
        setTimeout(open, 500 * retry);
      };
    }
    open();
    return api;
  };

  GL.now = () => Date.now() + GL.offset;
  GL.secsLeft = (pub) => {
    if (!pub) return null;
    if (pub.paused) return pub.pausedLeft == null ? null : Math.ceil(pub.pausedLeft / 1000);
    if (!pub.deadline) return null;
    return Math.max(0, Math.ceil((pub.deadline - GL.now()) / 1000));
  };
  GL.clock = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

  // ── brick drawing ──
  GL.brick = (tech, n, cls = '') => {
    let h = '';
    for (let i = 0; i < n; i++) h += `<span class="brk ${tech} ${cls}"></span>`;
    return h;
  };

  // ── seesaw: beam angle follows the imbalance ──
  let lastAngle = 0;
  GL.seesaw = function (res, Hc, hz, opts = {}) {
    const target = Math.max(-24, Math.min(24, (-res / Math.max(1, Hc)) * 11));
    const from = lastAngle;
    lastAngle = target;
    const dev = Math.abs(hz - 50);
    const state = dev >= 0.4 ? 'bad' : dev >= 0.15 ? 'warn' : 'ok';
    const label = res === 0 ? 'BALANCED' : res < 0 ? `SHORT ${Math.abs(res)}` : `LONG ${res}`;
    const sup = Math.max(0, 4 + Math.round(res / Math.max(1, Hc)));
    const dem = 4;
    const bricks = (n, side) => {
      let s = '';
      for (let i = 0; i < Math.min(n, 6); i++) s += `<rect x="${side === 'L' ? 40 + i * 0 : 0}" y="${-14 - i * 13}" width="34" height="11" rx="2" fill="${side === 'L' ? '#35d07f' : '#4aa3ff'}"/>`;
      return s;
    };
    const gaugeX = 50 + ((hz - 50) / 0.5) * 50; // 0..100
    return `
    <div class="seesaw ${state} ${opts.compact ? 'compact' : ''}">
      <svg viewBox="0 0 420 230" role="img" aria-label="Grid balance seesaw">
        <g transform="translate(210 170)">
          <g class="beam" data-from="${from}" data-to="${target}" style="transform:rotate(${from}deg)">
            <rect x="-190" y="-5" width="380" height="10" rx="5" fill="#cfd6ee"/>
            <g transform="translate(-170 -4)">${bricks(sup, 'L')}<text x="17" y="22" fill="#9fb0d8" font-size="13" text-anchor="middle">SUPPLY</text></g>
            <g transform="translate(110 -4)">${bricks(dem, 'R')}<text x="17" y="22" fill="#9fb0d8" font-size="13" text-anchor="middle">DEMAND</text></g>
          </g>
          <polygon points="0,0 -26,52 26,52" fill="#56638f"/>
        </g>
        <text x="210" y="34" text-anchor="middle" class="hz-big" font-size="38" font-weight="800">${hz.toFixed(2)} Hz</text>
        <text x="210" y="62" text-anchor="middle" class="hz-sub" font-size="16" font-weight="700">${label}</text>
      </svg>
      <div class="hzbar"><i class="z-bad"></i><i class="z-warn"></i><i class="z-ok"></i><i class="z-warn"></i><i class="z-bad"></i><b style="left:${Math.max(0, Math.min(100, gaugeX))}%"></b></div>
      <div class="hzlab"><span>49.5</span><span>50.0</span><span>50.5</span></div>
    </div>`;
  };
  GL.animateSeesaw = function (root) {
    root.querySelectorAll('.beam').forEach((b) => {
      const to = b.dataset.to;
      requestAnimationFrame(() => requestAnimationFrame(() => (b.style.transform = `rotate(${to}deg)`)));
    });
  };

  // ── floating money text ──
  GL.floatText = function (text, good) {
    const el = document.createElement('div');
    el.className = 'floaty ' + (good ? 'good' : 'bad');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  };

  // ── Facilitator script (host screen) ──
  GL.SCRIPT = {
    LOBBY: {
      title: 'Open the room',
      say: ['Scan the QR code, type your name, and pick a role. There are no wrong choices.', 'We play four short levels. Each one adds exactly one new market.'],
      ask: 'Who has ever looked at their electricity bill and wondered why it changes by the hour?',
      tip: 'Wait until everyone shows as connected (green dot). Click a role chip to re-balance the team. Aim for roughly 3 Households : 3 Producers : 1 Guardian.',
    },
    1: {
      BRIEF: { title: 'Level 1 · The Sunny Bargain', say: ['Only the Day-Ahead market exists. The weather forecast is perfect.', 'Households: drag your car and laundry to the cheapest time. Producers: add gas until the bucket reaches the demand line. Guardian: predict the most expensive time of day.'], ask: 'Which time of day do you think will be cheapest?', tip: 'Press START LEVEL when everyone has seen the briefing on their phone.' },
      PLAN: { title: 'Everyone plans at the same time', say: ['Watch the price tags above each bucket move while people change their plans - that is supply and demand happening live.'], ask: 'Households: what happens to the price if EVERYBODY moves to the afternoon?', tip: 'Point at the bucket whose price just jumped and ask who caused it. Use +30 s if people are still deciding.' },
      CLEARING: { title: 'The market clears', say: ['The cheapest bricks are used first - this is the merit order. The last brick needed sets the price for EVERYONE.', 'Solar has no fuel cost, so sunny hours are cheap. Gas sets the price when renewables run out.'], ask: 'Why did the evening price jump? Who paid the gas price - only the person who used the gas?', tip: 'Households that shifted: ask them how much they saved. Producers: ask who over-committed gas (idle standby costs money).' },
      RESULTS: { title: 'Level 1 debrief', say: ['Shifting load to cheap hours saves money AND makes the system cheaper for everybody.'], ask: 'But what if the forecast is wrong? Next level: the cloud surprise.', tip: 'Celebrate the top stars. Press NEXT to move to Level 2.' },
    },
    2: {
      BRIEF: { title: 'Level 2 · The Cloud Surprise', say: ['New: the live grid. After the day-ahead market, the real weather can differ from the forecast.', 'If you deliver less (or more) than you sold, you are IMBALANCED - and pay for it.'], ask: 'Who keeps the grid at exactly 50 Hz when the weather surprises us?', tip: 'Explain: Producers can only ramp up gas they committed. Households can use their home battery. The Guardian has expensive backup reserve.' },
      PLAN: { title: 'Plan the day-ahead again', say: ['Same rules as Level 1 - but this time think about risk. Committing a little spare gas costs standby money but lets you earn emergency pay later.'], ask: 'Would you keep some spare gas just in case?', tip: 'Do NOT reveal the storm. The surprise is the lesson.' },
      CLEARING: { title: 'Prices are fixed', say: ['Everyone now has a promise to deliver (or consume). The promise is locked in.'], ask: 'What could go wrong between now and delivery?', tip: 'Build suspense - next is live delivery.' },
      LIVE: { title: 'LIVE: keep it at 50 Hz', say: ['Watch the seesaw. Short = not enough supply, frequency drops. Long = too much, frequency rises.', 'The first fast finger helping the grid gets paid. Short parties pay a fee. If the grid collapses, EVERYONE pays.'], ask: 'Who should pay for the backup - the person who caused the problem or everybody?', tip: 'Read the ticker aloud when someone helps. If nobody reacts, nudge the Guardian.' },
      RESULTS: { title: 'Level 2 debrief', say: ['The cloud cost the unlucky Producers a lot. Those who kept spare capacity or reacted fast earned money.'], ask: 'Is there a way to fix your promise BEFORE delivery starts?', tip: 'That question sets up Intraday trading in Level 3.' },
    },
    3: {
      BRIEF: { title: 'Level 3 · The Fix-It Shop', say: ['New: the Intraday market. A weather radar warns you about problems hours ahead.', 'You can now trade bricks with each other to repair your promise before delivery.'], ask: 'Is it cheaper to buy a brick now, or to pay the imbalance fee later?', tip: 'Producers with holes BUY. Producers with spare gas and Households with a battery SELL.' },
      PLAN: { title: 'Plan the day-ahead', say: ['Same as before. Remember: you can fix mistakes later in Intraday - but it is cheaper to plan well.'], ask: 'Which slot will the radar warn about?', tip: 'Keep it short. The excitement is in Intraday.' },
      CLEARING: { title: 'Day-ahead locked', say: ['Radar update is coming in the next phase.'], ask: 'Who thinks their promise is safe?', tip: '' },
      INTRADAY: { title: 'INTRADAY: repair the blueprint', say: ['Red holes = bricks you promised but will not have. Buy a brick from someone else before the imbalance fee hits.', 'Sellers: set a price LOWER than the imbalance fee and LOWER than the FlexCo robot (€110) or nobody buys from you.'], ask: 'Why did a buyer pick one seller over another?', tip: 'Guardian: you can pre-book cheaper reserve (€100) before it is needed (€150 live).' },
      LIVE: { title: 'LIVE delivery', say: ['A surprise the radar did NOT predict may still arrive - that is why we keep balancing in real time.'], ask: 'Which repair worked best: Intraday or live help?', tip: '' },
      RESULTS: { title: 'Level 3 debrief', say: ['Intraday lets the market fix forecast errors before they hit the grid.'], ask: 'But what if the wires themselves are too small?', tip: 'Sets up Level 4.' },
    },
    4: {
      BRIEF: { title: 'Level 4 · Master of the Grid', say: ['Power cannot teleport. The East-West cable (pipe) has a maximum size.', 'If everyone chases the cheap sunny hours in the East, the pipe overloads.'], ask: 'How would you relieve a full pipe without upsetting the national frequency?', tip: 'GOPACS: the Guardian posts a BOUNTY. A flexible asset in the exporting region soaks up power; one in the other region injects. Both are needed.' },
      PLAN: { title: 'Plan with a map in mind', say: ['Notice East and West badges on your phone. Where you live matters now.'], ask: 'Households: who is in the East and tempted by the sunny afternoon?', tip: '' },
      CLEARING: { title: 'Day-ahead locked', say: ['Prices are set nationally. The cable does not care about prices.'], ask: 'Will every promise fit through the pipe?', tip: '' },
      INTRADAY: { title: 'Intraday', say: ['Fix any weather holes. Then we check the cable.'], ask: '', tip: 'Guardian: pre-book reserve now.' },
      GOPACS: { title: 'GOPACS: pipe overloaded!', say: ['Red pipe = too many bricks. The Guardian sets a bounty; flexible players earn it by relieving BOTH ends.', 'If it is not solved the pipe trips and exporting Producers lose bricks.'], ask: 'Why do we need a pair of actions - one in the East and one in the West?', tip: 'If the Guardian bounty is too low, nobody helps. Bounty ≥ €80 gets the aggregator robots to finish the job.' },
      LIVE: { title: 'LIVE delivery', say: ['Unmatched redispatch actions tilt the national seesaw!'], ask: '', tip: '' },
      RESULTS: { title: 'Level 4 debrief', say: ['Wholesale prices, balancing and local grid limits all interact. That is the Dutch electricity system.'], ask: 'What would you do differently on Monday morning at home?', tip: 'Press NEXT for the final podium.' },
    },
    FINAL: { title: 'Podium', say: ['Congratulate the winners of each role.', 'Key take-aways: price follows the last brick, flexibility is valuable, forecasts are wrong, and wires are limited.'], ask: 'What is the one thing you will remember?', tip: 'Use "Back to lobby" to play again with new roles.' },
  };

  GL.COACH = {
    HOUSEHOLD: {
      BRIEF: 'You run a smart home: a car 🚗 (2 charges), laundry 🧺 and a battery 🔋. Your goal: the lowest bill.',
      PLAN: 'Tap an appliance, then tap the time slot you want. Cheap = green ▼. Everyone shares the same price!',
      CLEARING: 'Prices are locked. Check how much you saved compared with your old habit.',
      INTRADAY: 'Your battery 🔋 is worth money: sell a brick to a Producer who has a hole. Lower price = more likely to sell.',
      GOPACS: 'Pipe full? If you live in the exporting region, soak up (charge). In the other region, inject (discharge). Earn the bounty!',
      LIVE: 'The grid is out of balance! Tap the big button to help - first come, first paid.',
      RESULTS: 'Day over! Stars show how smart you were.',
    },
    PRODUCER: {
      BRIEF: 'You own solar ☀️, wind 🍃 and gas 🔥 plants. Renewables are free and always offered. You decide how much gas to commit.',
      PLAN: 'Add gas until the bucket reaches the demand line. Too little = expensive imports. Too much = idle standby cost.',
      CLEARING: 'See which of your bricks were accepted and at what price.',
      INTRADAY: 'Red holes are bricks you promised but will not have. Buy one before the imbalance fee hits - or sell your spare for profit.',
      GOPACS: 'Pipe overloaded! Exporting side: curtail (soak). Other side: inject gas. The Guardian pays a bounty.',
      LIVE: 'Short grid? Ramp up your committed spare gas to earn emergency pay. Long grid? Curtail surplus.',
      RESULTS: 'Day over! Did you keep the lights on and make a profit?',
    },
    GUARDIAN: {
      BRIEF: 'You guard 50 Hz. Reserves cost money, so use them wisely. In level 1 you predict prices.',
      PLAN: 'Level 1: predict which slot gets the highest price. Later levels: just get ready - the action starts after the market.',
      CLEARING: 'Prices are in. Were you right?',
      INTRADAY: 'Pre-book reserve now for €100 per brick - during live delivery it costs €150.',
      GOPACS: 'Set the bounty. Too low = nobody helps and the pipe trips. Too high = you burn your budget.',
      LIVE: 'Watch the seesaw. Players may help - but if the Hz bar goes red, activate reserve!',
      RESULTS: 'Day over! Stable grid = stars.',
    },
  };
})();
