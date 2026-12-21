// Host Interactive Role Simulator (owner: host-floor).
// Embeds the EXACT live player screen (/?sim=1&embed=1) inside a phone frame and walks through
// every step from Role Selection (LOBBY) through Briefing, Planning, Clearing, Bazaar, Cable, Live 50 Hz, and Results.
// Purely local state — never touches the live room WebSocket. Zero jargon (contract rule 11).
(function () {
  const GL = window.GL;
  const { esc, eur, SLOTS, SLOT_ICON } = GL;
  const doc = document;

  const STEPS = [
    { id: 'LOBBY', phase: 'LOBBY', level: 1, title: '1. Pick Role', label: '1. Pick Role' },
    { id: 'BRIEF', phase: 'BRIEF', level: 1, title: '2. Role Intro', label: '2. Intro' },
    { id: 'PLAN', phase: 'PLAN', level: 1, title: '3. Plan Day', label: '3. Plan' },
    { id: 'CLEARING', phase: 'CLEARING', level: 1, title: '4. Market Clears', label: '4. Clears' },
    { id: 'INTRADAY', phase: 'INTRADAY', level: 3, title: '5. Fix-It Bazaar', label: '5. Bazaar' },
    { id: 'GOPACS', phase: 'GOPACS', level: 4, title: '6. Cable Crunch', label: '6. Cable' },
    { id: 'LIVE', phase: 'LIVE', level: 2, title: '7. Live 50 Hz', label: '7. Live 50 Hz' },
    { id: 'RESULTS', phase: 'RESULTS', level: 1, title: '8. Day Over', label: '8. Results' },
  ];

  const SIM_SOLAR = [0, 2, 4, 0];
  const SIM_WIND = [4, 2, 0, 0];
  const OTHER_HH = [2, 2, 2, 1]; // second household in the simulated town
  const OTHER_GAS = [0, 0, 0, 1];

  const S = {
    open: false,
    frameReady: false,
    role: 'HOUSEHOLD',
    step: 0,
    gdLevel: 2, // Guardian can preview Level 1 (observer forecast) or Level 2+ (50 Hz active)
    locked: false,
    hh: {
      sched: { ev: [3, 0], laundry: 3, bat: [0, 0, 0, 0], hems: null },
      soc: 2,
      bazaarNet: 0,
      gopNet: 0,
      liveNet: 0,
    },
    pr: {
      gas: [0, 0, 0, 1],
      holes: [0, 0, 0, 2],
      intradayNet: 0,
      gopNet: 0,
      liveNet: 0,
    },
    gd: {
      predict: null,
      reserve: [0, 0, 0, 0],
      bounty: 60,
      spent: 0,
      res: -2,
      reserveLeft: 3,
      blackouts: 0,
    },
    listings: [],
    gopOver: [0, 0, 2, 0],
    gopRel: [0, 0, 0, 0],
  };

  function resetListings() {
    S.listings = [
      { id: 'l1', slot: 3, price: 75, seller: 'Sanne', sellerId: 'p2', tech: 'battery' },
      { id: 'l2', slot: 3, price: 95, seller: 'Bram', sellerId: 'p3', tech: 'gas' },
      { id: 'l3', slot: 3, price: 110, seller: 'FlexCo', sellerId: 'flex', tech: 'flex' },
    ];
    S.pr.holes = [0, 0, 0, 2];
    S.pr.intradayNet = 0;
    S.hh.bazaarNet = 0;
  }

  function resetGop() {
    S.gopOver = [0, 0, 2, 0];
    S.gopRel = [0, 0, 0, 0];
    S.hh.gopNet = 0;
    S.pr.gopNet = 0;
  }

  function resetAll() {
    S.locked = false;
    S.hh = { sched: { ev: [3, 0], laundry: 3, bat: [0, 0, 0, 0], hems: null }, soc: 2, bazaarNet: 0, gopNet: 0, liveNet: 0 };
    S.pr = { gas: [0, 0, 0, 1], holes: [0, 0, 0, 2], intradayNet: 0, gopNet: 0, liveNet: 0 };
    S.gd = { predict: null, reserve: [0, 0, 0, 0], bounty: 60, spent: 0, res: -2, reserveLeft: 3, blackouts: 0 };
    resetListings();
    resetGop();
  }
  resetAll();

  function computeMarket(hhGrid) {
    const demand = [0, 1, 2, 3].map((s) => hhGrid[s] + OTHER_HH[s]);
    const renew = [0, 1, 2, 3].map((s) => SIM_SOLAR[s] + SIM_WIND[s]);
    const gasCommitted = [0, 1, 2, 3].map((s) =>
      S.role === 'PRODUCER' ? S.pr.gas[s] + OTHER_GAS[s] : Math.max(S.pr.gas[s] + OTHER_GAS[s], Math.max(0, demand[s] - renew[s])),
    );
    const price = [0, 0, 0, 0];
    const gasNeed = [0, 0, 0, 0];
    const stacks = [0, 1, 2, 3].map((s) => {
      let rem = demand[s];
      const solAcc = Math.min(rem, SIM_SOLAR[s]); rem -= solAcc;
      const winAcc = Math.min(rem, SIM_WIND[s]); rem -= winAcc;
      const gasAcc = Math.min(rem, gasCommitted[s]); rem -= gasAcc;
      const imp = rem;
      gasNeed[s] = imp;
      price[s] = imp > 0 ? 100 : gasAcc > 0 ? 90 : winAcc > 0 ? 10 : 0;
      return {
        solar: { off: SIM_SOLAR[s], acc: solAcc },
        wind: { off: SIM_WIND[s], acc: winAcc },
        gas: { off: gasCommitted[s], acc: gasAcc },
        import: imp,
      };
    });
    return { demand, price, stacks, renew, gasCommitted, gasFleet: [4, 4, 4, 4], gasNeed };
  }

  function buildState() {
    const st = STEPS[S.step] || STEPS[0];
    const level = st.phase === 'BRIEF' || st.phase === 'PLAN' || st.phase === 'CLEARING'
      ? (S.role === 'GUARDIAN' ? S.gdLevel : 1)
      : st.level;
    const plan = GL.hems.evaluate(S.hh.sched);
    if (S.hh.fuseTrip && st.phase === 'PLAN') plan.grid = [0, 0, 0, 0];
    const mk = computeMarket(plan.grid);
    const est = [0, 1, 2, 3].reduce((a, s) => a + plan.grid[s] * mk.price[s], 0);
    const naive = [0, 1, 2, 3].reduce((a, s) => a + mk.price[s] * (s === 0 ? 2 : s === 3 ? 3 : 1), 0);
    const hz = Math.max(49.2, Math.min(50.8, 50 + 0.2 * S.gd.res));
    const final = ['CLEARING', 'INTRADAY', 'GOPACS', 'LIVE', 'RESULTS'].includes(st.phase);

    const gopSlots = [0, 1, 2, 3].map((s) => {
      const ov = S.gopOver[s];
      const rel = S.gopRel[s];
      const flow = ov + rel;
      return {
        flow: flow + 2,
        overload: ov,
        relief: rel,
        exporter: 'E',
        tripped: false,
        sponge: rel,
        inject: rel,
        cut: 0,
      };
    });

    const prAcc = {
      solar: [0, 2, 2, 0],
      wind: [1, 1, 0, 1],
      gas: S.pr.gas.map((g, s) => Math.min(g, mk.stacks[s].gas.acc)),
    };
    const prEst = [0, 1, 2, 3].reduce((a, s) => {
      const sold = prAcc.solar[s] + prAcc.wind[s] + prAcc.gas[s];
      const idle = Math.max(0, S.pr.gas[s] - prAcc.gas[s]);
      return a + sold * mk.price[s] - prAcc.wind[s] * 10 - prAcc.gas[s] * 90 - idle * 20;
    }, 0);

    const pub = {
      code: 'DEMO',
      phase: st.phase,
      level,
      levelName: { 1: 'The Sunny Bargain', 2: 'The Cloud Surprise', 3: 'The Fix-It Shop', 4: 'Master of the Grid' }[level],
      phases: level === 1 ? ['BRIEF', 'PLAN', 'CLEARING', 'RESULTS'] : ['BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'GOPACS', 'LIVE', 'RESULTS'],
      deadline: Date.now() + 90000,
      pausedLeft: null,
      paused: false,
      serverNow: Date.now(),
      settings: { auto: false, planSec: 90, intradaySec: 60, gopacsSec: 40, liveSlotSec: 15 },
      players: [
        { id: 'sim-me', name: 'Demo', role: S.role, connected: true, pending: false, locked: S.locked, total: 120, stars: 2, starsByLevel: { 1: 2 } },
        { id: 'p2', name: 'Sanne', role: 'HOUSEHOLD', connected: true, pending: false, locked: true, total: 140, stars: 3, starsByLevel: { 1: 3 } },
        { id: 'p3', name: 'Bram', role: 'PRODUCER', connected: true, pending: false, locked: true, total: 210, stars: 3, starsByLevel: { 1: 3 } },
        { id: 'p4', name: 'Grid Bot', role: 'GUARDIAN', connected: true, pending: false, locked: true, total: 0, stars: 2, starsByLevel: { 1: 2 } },
      ],
      actors: [
        { id: 'sim-me', name: 'Demo', role: S.role, human: true, region: S.role === 'HOUSEHOLD' ? 'W' : 'E', locked: S.locked, co: false },
        { id: 'p2', name: 'Sanne', role: 'HOUSEHOLD', human: true, region: 'W', locked: true, co: false },
        { id: 'p3', name: 'Bram', role: 'PRODUCER', human: true, region: 'E', locked: true, co: false },
        { id: 'p4', name: 'Grid Bot', role: 'GUARDIAN', human: false, region: 'E', locked: true, co: false },
      ],
      ticker: [{ id: 1, text: 'Interactive Demo Mode — tap controls on the phone!', kind: 'host' }],
      hems: { price: 0, self: 0, trader: 0, manual: 2, total: 2 },
      market: { ...mk, final },
      holes: st.phase === 'INTRADAY' ? S.pr.holes.slice() : [0, 0, 0, 0],
      events: st.phase === 'INTRADAY'
        ? [{ id: 'ev1', slot: 3, tech: 'wind', icon: '🌬️', label: 'Evening wind drops to 0', factor: 0, known: true, revealed: false }]
        : st.phase === 'LIVE'
          ? [{ id: 'ev2', slot: 2, tech: 'solar', icon: '⛈️', label: 'Storm cloud hits solar!', factor: 0.34, revealed: true }]
          : [],
      counts: { hh: 2, prod: 2, bots: 1 },
      cap: 2,
      listings: st.phase === 'INTRADAY' ? S.listings : [],
      gop: st.phase === 'GOPACS' ? { slots: gopSlots, bounty: S.gd.bounty, total: 2, cap: 2 } : null,
      live: st.phase === 'LIVE' ? { slot: 2, active: true, res: S.gd.res, startRes: -2, hz, end: Date.now() + 15000, reserveLeft: S.gd.reserveLeft } : null,
      slotLog: st.phase === 'LIVE' ? [{ slot: 0, hz: 50, blackout: false }, { slot: 1, hz: 50, blackout: false }] : [],
      guardian: { name: S.role === 'GUARDIAN' ? 'Demo' : 'Grid Bot', human: S.role === 'GUARDIAN', spent: S.gd.spent, blackouts: S.gd.blackouts, bounty: S.gd.bounty },
      results: st.phase === 'RESULTS' ? {
        'sim-me': {
          stars: 3,
          net: S.role === 'HOUSEHOLD' ? -est : S.role === 'PRODUCER' ? prEst : -S.gd.spent,
          headline: S.role === 'HOUSEHOLD' ? 'Smart shifting saved 62%!' : S.role === 'PRODUCER' ? 'Reliable and profitable!' : 'The lights stayed on!',
          notes: S.role === 'HOUSEHOLD'
            ? [`Bill: €${est} vs €${naive} old habit`, 'Battery: kept 0–2 bricks ready', 'Fuse trips: 0']
            : S.role === 'PRODUCER'
              ? ['Zero expensive imports', 'Matched demand cleanly']
              : ['0 blackouts', 'Worst wobble: 0.00 Hz'],
          name: 'Demo',
          role: S.role,
        },
        p2: { stars: 2, net: -180, headline: 'Saved 40%', notes: [], name: 'Sanne', role: 'HOUSEHOLD' },
        p3: { stars: 3, net: 260, headline: 'All covered', notes: [], name: 'Bram', role: 'PRODUCER' },
        p4: { stars: 3, net: 0, headline: '50.00 Hz steady', notes: [], name: 'Grid Bot', role: 'GUARDIAN' },
      } : null,
    };

    const baseMe = { id: 'sim-me', name: 'Demo', role: S.role, region: S.role === 'HOUSEHOLD' ? 'W' : 'E', total: 120, pending: false, stars: 2, locked: S.locked, co: false };
    let me;
    if (S.role === 'HOUSEHOLD') {
      const socNow = st.phase === 'PLAN' || st.phase === 'BRIEF' || st.phase === 'LOBBY' ? plan.socEnd : S.hh.soc;
      me = {
        ...baseMe,
        soc: socNow,
        sched: S.hh.sched,
        plan,
        fuseTrip: st.phase === 'PLAN' ? S.hh.fuseTrip || null : null,
        fuseMax: 3,
        loads: plan.grid.slice(),
        est,
        naive,
        ledger: { da: -est, intraday: S.hh.bazaarNet, regulation: S.hh.liveNet, bounty: S.hh.gopNet },
        net: -est + S.hh.bazaarNet + S.hh.liveNet + S.hh.gopNet,
        gopCaps: [0, 1, 1, 0],
        assistCap: S.gd.res < 0 ? socNow : 2 - socNow,
      };
    } else if (S.role === 'PRODUCER') {
      me = {
        ...baseMe,
        soc: 0,
        fleet: { solar: [0, 2, 2, 0], wind: [1, 1, 0, 1], gas: [3, 3, 3, 3] },
        gas: S.pr.gas.slice(),
        prov: { acc: prAcc, est: prEst },
        acc: prAcc,
        accTotal: [0, 1, 2, 3].map((s) => prAcc.solar[s] + prAcc.wind[s] + prAcc.gas[s]),
        pos: [0, 1, 2, 3].map((s) => prAcc.solar[s] + prAcc.wind[s] + prAcc.gas[s]),
        holes: S.pr.holes.slice(),
        spare: [0, 1, 1, 1],
        gasSpare: [1, 1, 1, 1],
        bought: [0, 0, 0, 0],
        ledger: { da: prEst, intraday: S.pr.intradayNet, fuel: -70, standby: 0, regulation: S.pr.liveNet, bounty: S.pr.gopNet },
        net: prEst + S.pr.intradayNet + S.pr.liveNet + S.pr.gopNet,
        gopCaps: [0, 1, 1, 0],
        assistCap: 2,
      };
    } else {
      me = {
        ...baseMe,
        soc: 0,
        predict: S.gd.predict,
        reserve: S.gd.reserve.slice(),
        bounty: S.gd.bounty,
        spent: S.gd.spent,
        ledger: { reserve: -S.gd.spent, bounty: 0, penalty: 0 },
        net: -S.gd.spent,
      };
    }
    return { pub, me };
  }

  function pushToFrame() {
    const frame = doc.getElementById('hs-sim-frame');
    if (!frame || !frame.contentWindow || !S.frameReady) return;
    const st = buildState();
    frame.contentWindow.postMessage({ glSim: 'state', pub: st.pub, me: st.me }, '*');
  }

  function guideCopy() {
    const st = STEPS[S.step] || STEPS[0];
    const r = S.role;
    if (st.phase === 'LOBBY') {
      return {
        bullets: [
          'Players see all 3 roles and tap one to join the team.',
          'Notice Grid Guardian shows a Level 1 note: forecast-only in Level 1, active in Levels 2–4.',
          'Tap any role directly inside the phone screen on the left!',
        ],
        actions: '',
      };
    }
    if (st.phase === 'BRIEF') {
      return {
        bullets: r === 'HOUSEHOLD'
          ? ['Shows your role mission and your 3 tools: Meterkast fuse, Home battery, Sunny hours.', 'Wait 15–20 seconds so everyone reads their card before starting Planning.']
          : r === 'PRODUCER'
            ? ['Shows your tools: Gas lever, Solar, and Wind.', 'Solar (€0) and Wind (€10) run automatically; you control Gas (€90).']
            : [S.gdLevel === 1 ? 'In Level 1, Guardians get a 1-tap option to switch to Household or Producer.' : 'In Level 2+, Guardian operates the 50 Hz dial and Reserve Vault!'],
        actions: r === 'GUARDIAN'
          ? `<button type="button" class="btn small${S.gdLevel === 1 ? ' primary' : ''}" data-sim="gd-lvl" data-v="1">Level 1 (Observer)</button>
             <button type="button" class="btn small${S.gdLevel >= 2 ? ' primary' : ''}" data-sim="gd-lvl" data-v="2">Level 2+ (50 Hz Active)</button>`
          : '',
      };
    }
    if (st.phase === 'PLAN') {
      if (r === 'HOUSEHOLD') {
        return {
          bullets: [
            'Tap the time tabs (🌙 Night, 🌅 Morning, ☀️ Afternoon, 🌆 Evening) or use the quick dock buttons below the house.',
            'Try stacking Home + two EV bricks + Laundry (4/3) to show the fuse tripping and the house going dark!',
            'Tap the floating "✓ I\'m done" pill at the bottom-right when ready.',
          ],
          actions: `<button type="button" class="btn small good" data-sim="hh-smart">☀️ Shift to Afternoon</button>
            <button type="button" class="btn small bad" data-sim="hh-trip">⚡ Demo 4/3 Fuse Trip</button>
            <button type="button" class="btn small primary" data-sim="hh-bat">🔋 Discharge Evening</button>
            <button type="button" class="btn small" data-sim="hh-reset">↺ Reset Habit</button>`,
        };
      }
      if (r === 'PRODUCER') {
        return {
          bullets: [
            'Select each time tab and pull the brass Gas lever up or down.',
            'Too little gas = red €100 imports; too much gas = €20 standby fee per unused brick.',
            'Tap "Auto-fit gas" to match current town demand automatically.',
          ],
          actions: `<button type="button" class="btn small bad" data-sim="pr-short">⚠ Drop Gas (€100 Import)</button>
            <button type="button" class="btn small good" data-sim="pr-fit">✨ Auto-Fit Gas</button>
            <button type="button" class="btn small warn" data-sim="pr-over">🔥 Over-commit (Standby)</button>`,
        };
      }
      return {
        bullets: S.gdLevel === 1
          ? ['In Level 1, Guardians predict which slot will finish most expensive (or switch role with 1 tap).', 'Tap a slot card inside the phone to plant your forecast flag.']
          : ['In Levels 2–4, Guardian watches live prices on standby while Households & Producers plan.', 'Tap "👍 Ready" when ready for Market Clears.'],
        actions: `<button type="button" class="btn small${S.gdLevel === 1 ? ' primary' : ''}" data-sim="gd-lvl" data-v="1">Level 1 (Forecast)</button>
          <button type="button" class="btn small${S.gdLevel >= 2 ? ' primary' : ''}" data-sim="gd-lvl" data-v="2">Level 2+ (Standby)</button>`,
      };
    }
    if (st.phase === 'CLEARING') {
      return {
        bullets: [
          'Shows the final locked clearing price per slot and how your plan settled.',
          'Guardian in Level 1 sees if their peak-price forecast hit (★ ★ ★)!',
        ],
        actions: '',
      };
    }
    if (st.phase === 'INTRADAY') {
      return {
        bullets: [
          'Level 3 adds the Fix-It Bazaar: weather radar warns that Evening wind dropped to 0.',
          r === 'PRODUCER' ? 'Tap "Buy" on an offer to repair your cracked red bricks before delivery!' : r === 'HOUSEHOLD' ? 'Sell stored battery bricks (below FlexCo\'s €110) for guaranteed cash!' : 'Pre-book Reserve for €100/brick instead of paying €150 live.',
        ],
        actions: `<button type="button" class="btn small" data-sim="bz-reset">↺ Reset Bazaar Offers</button>`,
      };
    }
    if (st.phase === 'GOPACS') {
      return {
        bullets: [
          'Level 4 adds the East–West Cable Crunch: players have an East or West badge.',
          r === 'GUARDIAN' ? 'Slide the Cable Bounty (€10–€150) to attract helper pairs and robot relief!' : 'Requires a matching PAIR: Exporting side soaks/curtails, Importing side injects!',
        ],
        actions: `<button type="button" class="btn small" data-sim="gp-reset">↺ Reset Cable Overload</button>`,
      };
    }
    if (st.phase === 'LIVE') {
      return {
        bullets: [
          'Real-time 50.00 Hz delivery! Surprise clouds or wind gusts tilt the grid.',
          r === 'GUARDIAN' ? 'Tap UPWARD RESERVE or DOWNWARD ABSORB if the needle nears ±0.40 Hz blackout!' : 'Tap the giant action button to inject battery/gas or soak up surplus for big payouts!',
        ],
        actions: `<button type="button" class="btn small bad" data-sim="lv-storm">⛈️ Storm Cloud (−2)</button>
          <button type="button" class="btn small primary" data-sim="lv-gust">💨 Wind Gust (+2)</button>
          <button type="button" class="btn small good" data-sim="lv-ok">🟢 Restore 50 Hz</button>`,
      };
    }
    return {
      bullets: [
        'Shows the player\'s stars (0–3), bill/profit net €, and personalized coaching notes.',
        'Use the Host Results tabs (📊 Load & Prices, ⚖️ Price Settlement, 👤 Inspect Players) on the projector!',
      ],
      actions: '',
    };
  }

  function handlePhoneAct(msg) {
    if (!msg || !msg.t) return;
    if (msg.t === 'role' && ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'].includes(msg.role)) {
      S.role = msg.role;
      S.locked = false;
      renderGuideOnly();
    } else if (msg.t === 'lock') {
      S.locked = !!msg.v;
    } else if (msg.t === 'sched') {
      if (S.hh.fuseTrip) return;
      const ev = [msg.ev0 === null ? null : msg.ev0 | 0, msg.ev1 === null ? null : msg.ev1 | 0];
      const sched = {
        ev,
        laundry: msg.laundry === null ? null : msg.laundry | 0,
        bat: Array.isArray(msg.bat) ? msg.bat.slice(0, 4).map((x) => Math.max(-2, Math.min(2, x | 0))) : [0, 0, 0, 0],
        hems: msg.hems || null,
      };
      const plan = GL.hems.evaluate(sched);
      const slot = plan.shed.findIndex(Boolean);
      if (slot >= 0 && !sched.hems) S.hh.fuseTrip = { slot, attempt: plan.attempt[slot] };
      else if (slot >= 0) {
        const frame = doc.getElementById('hs-sim-frame');
        if (frame && frame.contentWindow) frame.contentWindow.postMessage({ glSim: 'toast', msg: 'Autopilot could not apply an unsafe plan' }, '*');
      }
      else if (!plan.blocked.some(Boolean)) S.hh.sched = sched;
      else {
        const frame = doc.getElementById('hs-sim-frame');
        if (frame && frame.contentWindow) frame.contentWindow.postMessage({ glSim: 'toast', msg: 'Battery charge or discharge exceeds the available energy or space' }, '*');
      }
    } else if (msg.t === 'fuse:reset') {
      S.hh.fuseTrip = null;
    } else if (msg.t === 'gas') {
      const s = Math.max(0, Math.min(3, msg.slot | 0));
      S.pr.gas[s] = Math.max(0, Math.min(3, msg.n | 0));
    } else if (msg.t === 'autofit') {
      const plan = GL.hems.evaluate(S.hh.sched);
      const dem = [0, 1, 2, 3].map((s) => plan.grid[s] + OTHER_HH[s]);
      S.pr.gas = [0, 1, 2, 3].map((s) => Math.max(0, Math.min(3, dem[s] - SIM_SOLAR[s] - SIM_WIND[s] - OTHER_GAS[s])));
    } else if (msg.t === 'predict') {
      S.gd.predict = Math.max(0, Math.min(3, msg.slot | 0));
    } else if (msg.t === 'buy') {
      const i = S.listings.findIndex((l) => l.id === msg.id);
      if (i >= 0 && S.pr.holes[3] > 0) {
        const l = S.listings.splice(i, 1)[0];
        S.pr.holes[3]--;
        S.pr.intradayNet -= l.price;
      }
    } else if (msg.t === 'list') {
      const slot = Math.max(0, Math.min(3, msg.slot | 0));
      const price = Math.max(30, Math.min(110, msg.price | 0));
      S.listings.push({ id: 'u' + Date.now(), slot, price, seller: 'Demo', sellerId: 'sim-me', tech: S.role === 'HOUSEHOLD' ? 'battery' : 'gas' });
      if (S.role === 'HOUSEHOLD' && S.hh.soc > 0) S.hh.soc--;
    } else if (msg.t === 'cancel') {
      const i = S.listings.findIndex((l) => l.id === msg.id && l.sellerId === 'sim-me');
      if (i >= 0) {
        S.listings.splice(i, 1);
        if (S.role === 'HOUSEHOLD' && S.hh.soc < 2) S.hh.soc++;
      }
    } else if (msg.t === 'prebuy') {
      const s = Math.max(0, Math.min(3, msg.slot | 0));
      if (S.gd.reserve[s] < 2) { S.gd.reserve[s]++; S.gd.spent += 100; }
    } else if (msg.t === 'bounty') {
      S.gd.bounty = Math.max(10, Math.min(150, msg.v | 0));
    } else if (msg.t === 'gop') {
      const s = Math.max(0, Math.min(3, msg.slot | 0));
      if (S.gopOver[s] > 0) {
        S.gopOver[s]--;
        S.gopRel[s]++;
        if (S.role === 'HOUSEHOLD') S.hh.gopNet += S.gd.bounty;
        if (S.role === 'PRODUCER') S.pr.gopNet += S.gd.bounty;
      }
    } else if (msg.t === 'assist') {
      if (S.gd.res < 0) {
        S.gd.res++;
        if (S.role === 'HOUSEHOLD' && S.hh.soc > 0) { S.hh.soc--; S.hh.liveNet += 100; }
        if (S.role === 'PRODUCER') S.pr.liveNet += 100;
      } else if (S.gd.res > 0) {
        S.gd.res--;
        if (S.role === 'HOUSEHOLD' && S.hh.soc < 2) { S.hh.soc++; S.hh.liveNet += 40; }
        if (S.role === 'PRODUCER') S.pr.liveNet += 40;
      }
    } else if (msg.t === 'reserve') {
      if (S.gd.reserveLeft > 0 && S.gd.res !== 0) {
        S.gd.res += S.gd.res < 0 ? 1 : -1;
        S.gd.reserveLeft--;
        S.gd.spent += 150;
      }
    }
    pushToFrame();
  }

  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.glSim === 'ready') {
      S.frameReady = true;
      pushToFrame();
    } else if (d.glSim === 'act') {
      handlePhoneAct(d.msg);
    }
  });

  function renderGuideOnly() {
    const modal = doc.getElementById('hs-sim-modal');
    if (!modal) return;
    modal.querySelectorAll('[data-sim="role"]').forEach((b) => {
      b.classList.toggle('primary', b.dataset.v === S.role);
    });
    const g = guideCopy();
    const st = STEPS[S.step] || STEPS[0];
    const side = modal.querySelector('.hs-sim-guide');
    if (!side) return;
    const stepBtns = STEPS.map((x, i) => `<button type="button" class="hs-sim-step${i === S.step ? ' is-on' : ''}" data-sim="step" data-v="${i}">${esc(x.label)}</button>`).join('');
    side.innerHTML = `
      <div class="hs-sim-steps">${stepBtns}</div>
      <div class="hs-sim-card">
        <h3>${esc(st.title)} · ${S.role === 'HOUSEHOLD' ? '🏠 Smart Household' : S.role === 'PRODUCER' ? '⚡ Power Producer' : '🛡️ Grid Guardian'}</h3>
        <ul class="hs-sim-bullets">${g.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
        ${g.actions ? `<div class="hs-sim-acts">${g.actions}</div>` : ''}
      </div>
      <div class="hs-sim-nav">
        <button type="button" class="btn small" data-sim="prev"${S.step <= 0 ? ' disabled' : ''}>◀ Prev step</button>
        <span class="hs-sim-tip">Step ${S.step + 1} of ${STEPS.length} · Interactive phone on the left</span>
        <button type="button" class="btn small primary" data-sim="next"${S.step >= STEPS.length - 1 ? ' disabled' : ''}>Next step ▶</button>
      </div>`;
  }

  function resetFrameUi() {
    const frame = doc.getElementById('hs-sim-frame');
    if (frame && frame.contentWindow && S.frameReady) {
      frame.contentWindow.postMessage({ glSim: 'resetUi' }, '*');
    }
  }

  function renderModal() {
    let modal = doc.getElementById('hs-sim-modal');
    if (!S.open) {
      if (modal) modal.remove();
      S.frameReady = false;
      return;
    }
    if (modal) {
      renderGuideOnly();
      pushToFrame();
      return;
    }
    modal = doc.createElement('div');
    modal.id = 'hs-sim-modal';
    modal.className = 'gl-modal hs-sim-ov';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Live Player Screen Simulator');
    modal.innerHTML = `
      <div class="modal-box hs-sim-box">
        <div class="hs-sim-hd">
          <div class="hs-sim-tabs">
            <button type="button" class="btn small${S.role === 'HOUSEHOLD' ? ' primary' : ''}" data-sim="role" data-v="HOUSEHOLD">🏠 Smart Household</button>
            <button type="button" class="btn small${S.role === 'PRODUCER' ? ' primary' : ''}" data-sim="role" data-v="PRODUCER">⚡ Power Producer</button>
            <button type="button" class="btn small${S.role === 'GUARDIAN' ? ' primary' : ''}" data-sim="role" data-v="GUARDIAN">🛡️ Grid Guardian</button>
          </div>
          <div class="hs-sim-hd-r">
            <button type="button" class="btn small" data-sim="reset">↺ Reset demo</button>
            <button type="button" class="btn small bad" data-sim="close">✕ Close</button>
          </div>
        </div>
        <div class="hs-sim-layout">
          <div class="hs-sim-device">
            <iframe id="hs-sim-frame" class="hs-sim-frame" src="/?sim=1&embed=1" title="Exact Player Phone Screen"></iframe>
          </div>
          <div class="hs-sim-guide"></div>
        </div>
      </div>`;
    doc.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) { S.open = false; renderModal(); }
    });
    const frame = modal.querySelector('#hs-sim-frame');
    if (frame) {
      frame.addEventListener('load', () => {
        S.frameReady = true;
        pushToFrame();
      });
    }
    renderGuideOnly();
  }

  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.open) { S.open = false; renderModal(); }
  });

  doc.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('[data-sim]') : null;
    if (!t) return;
    const act = t.dataset.sim;
    const v = t.dataset.v;
    if (act === 'close') { S.open = false; renderModal(); return; }
    if (act === 'reset') { resetAll(); S.step = 0; resetFrameUi(); renderGuideOnly(); pushToFrame(); return; }
    if (act === 'role') { S.role = v; S.locked = false; resetFrameUi(); renderGuideOnly(); pushToFrame(); return; }
    if (act === 'step' || (act === 'prev' && S.step > 0) || (act === 'next' && S.step < STEPS.length - 1)) {
      const next = act === 'step' ? Math.max(0, Math.min(STEPS.length - 1, +v || 0)) : S.step + (act === 'next' ? 1 : -1);
      if (STEPS[S.step].phase === 'PLAN' && STEPS[next].phase !== 'PLAN') {
        S.hh.fuseTrip = null;
        const original = S.hh.sched;
        let best = null, bestCost = Infinity;
        const prices = computeMarket(GL.hems.evaluate(original).grid).price;
        for (const a of original.ev[0] === null ? [0, 1, 2, 3] : [original.ev[0]])
          for (const b of original.ev[1] === null ? [0, 1, 2, 3] : [original.ev[1]])
            for (const laundry of original.laundry === null ? [0, 1, 2, 3] : [original.laundry]) {
              const candidate = { ...original, ev: [a, b], laundry };
              const plan = GL.hems.evaluate(candidate);
              const cost = plan.grid.reduce((n, load, s) => n + load * prices[s], 0);
              if (plan.ok && cost < bestCost) { best = candidate; bestCost = cost; }
            }
        if (best) S.hh.sched = best;
        else throw new Error('Cannot safely allocate remaining demo loads');
      }
      S.step = next; S.locked = false; resetFrameUi(); renderGuideOnly(); pushToFrame(); return;
    }
    if (act === 'gd-lvl') { S.gdLevel = +v || 1; renderGuideOnly(); pushToFrame(); return; }
    if (act === 'hh-smart') { S.hh.fuseTrip = null; S.hh.sched = { ev: [2, 1], laundry: 2, bat: [0, 0, 0, -1], hems: null }; pushToFrame(); return; }
    if (act === 'hh-trip') { S.hh.fuseTrip = null; handlePhoneAct({ t: 'sched', ev0: 2, ev1: 2, laundry: 2, bat: [0, 0, 0, 0] }); return; }
    if (act === 'hh-bat') {
      const sc = S.hh.sched, bat = sc.bat.slice();
      bat[3] = bat[3] === -1 ? 0 : -1;
      handlePhoneAct({ t: 'sched', ev0: sc.ev[0], ev1: sc.ev[1], laundry: sc.laundry, bat, hems: null }); return;
    }
    if (act === 'hh-reset') { S.hh.fuseTrip = null; S.hh.sched = { ev: [3, 0], laundry: 3, bat: [0, 0, 0, 0], hems: null }; pushToFrame(); return; }
    if (act === 'pr-short') { S.pr.gas = [0, 0, 0, 0]; pushToFrame(); return; }
    if (act === 'pr-fit') { handlePhoneAct({ t: 'autofit' }); return; }
    if (act === 'pr-over') { S.pr.gas = [2, 2, 2, 3]; pushToFrame(); return; }
    if (act === 'bz-reset') { resetListings(); pushToFrame(); return; }
    if (act === 'gp-reset') { resetGop(); pushToFrame(); return; }
    if (act === 'lv-storm') { S.gd.res = -2; pushToFrame(); return; }
    if (act === 'lv-gust') { S.gd.res = 2; pushToFrame(); return; }
    if (act === 'lv-ok') { S.gd.res = 0; pushToFrame(); return; }
  });

  GL.host.actions['sim:open'] = {
    click() {
      S.open = true;
      renderModal();
      return false;
    },
  };
})();
