// GridLock Live - authoritative game engine (no I/O in here, so it can be unit-tested).
//
// One brick = one "unit" of energy in one time slot. A day has 4 slots.
// All money is whole euros per brick, which keeps every number on screen explainable.

import crypto from 'node:crypto';

export const SLOT_NAMES = ['Night', 'Morning', 'Afternoon', 'Evening'];
export const SLOT_ICONS = ['🌙', '🌅', '☀️', '🌆'];
export const TECHS = ['solar', 'wind', 'gas'];
export const COST = { solar: 0, wind: 10, gas: 90, import: 100 };
export const GAS_FUEL = 70; // actual fuel cost per dispatched gas brick (clearing price €90 -> +€20 operating margin)
export const STANDBY = 20; // € per committed-but-unused gas brick
export const SOC_CAP = 2; // home battery size (bricks)
export const BAT_START = SOC_CAP; // the battery is full at the beginning of the day
export const FUSE_MAX = 3; // bricks per slot through the Meterkast (3 x 25 A)
export const PRESS = 100; // base fee for being short = day-ahead price + this
export const LONG_DISCOUNT = 60; // surplus is paid day-ahead price minus this (min 0)
export const DOWN_PAY = 40; // flat payment for absorbing surplus
export const RESERVE_LIVE = 150;
export const RESERVE_PRE = 100;
export const BLACKOUT_FINE = 100;
export const HZ_PER_BRICK = 0.2; // per brick, per household-equivalent
export const HZ_WARN = 0.15;
export const HZ_BLACKOUT = 0.4;
export const LEVEL2_RULE_KEYS = ['l2Overshoot', 'l2Scarcity', 'l2Reserve', 'l2Hidden', 'l2Evening'];
export const LEVEL2_ROUNDS = {
  1: { l2Overshoot: false, l2Scarcity: false, l2Reserve: true, l2Hidden: false, l2Evening: true },
  2: { l2Overshoot: true, l2Scarcity: true, l2Reserve: true, l2Hidden: false, l2Evening: true },
  3: { l2Overshoot: true, l2Scarcity: true, l2Reserve: true, l2Hidden: true, l2Evening: true },
};

// Fleet per household-equivalent, per slot [night, morning, afternoon, evening]
export const FLEET = {
  solar: [0, 2, 2, 0],
  wind: [2, 0, 0, 1],
  gas: [3, 3, 3, 3],
};

/**
 * Adaptive scenario fleet scaled to household count `Hc`.
 * Afternoon sunshine covers one home and one washing machine per household.
 * Additional charging competes for any sunshine not used by other homes.
 */
export function fleetFor(Hc, level = 1) {
  const n = Math.max(1, Math.trunc(Number(Hc) || 1));
  const lvl = Math.max(1, Math.trunc(Number(level) || 1));
  const eveningWind = lvl >= 3 ? Math.max(1, Math.floor(n * 0.5)) : Math.floor((n - 1) * 0.35);
  if (n === 1) {
    return {
      solar: FLEET.solar.slice(),
      wind: [FLEET.wind[0], FLEET.wind[1], FLEET.wind[2], eveningWind],
      gas: FLEET.gas.slice(),
    };
  }
  const morningSolar = Math.max(1, Math.floor(n * 1.2));
  const afternoonSolar = 2 * n;
  return {
    solar: [0, morningSolar, afternoonSolar, 0],
    wind: [
      2 * n,
      Math.max(0, 2 * n - morningSolar),
      0,
      eveningWind,
    ],
    gas: [3 * n, 3 * n, 3 * n, 3 * n],
  };
}

export const NAIVE = { ev: [3, 0], laundry: 3 }; // "everything in the evening" habit: [2, 1, 1, 3]
export const SMART = { ev: [2, 0], laundry: 1 }; // spread cleanly across cheap hours: [2, 2, 2, 1]
export const CROWD = { ev: [2, 1], laundry: 2 }; // pile EV + laundry into sunny afternoon: [1, 2, 3, 1]

export const LEVEL_NAMES = {
  1: 'The Sunny Bargain',
  2: 'The Cloud Surprise',
  3: 'The Fix-It Shop',
  4: 'Master of the Grid',
};

export const LEVEL_PHASES = {
  1: ['BRIEF', 'PLAN', 'CLEARING', 'RESULTS'],
  2: ['BRIEF', 'PLAN', 'CLEARING', 'LIVE', 'RESULTS'],
  3: ['BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'LIVE', 'RESULTS'],
  4: ['BRIEF', 'PLAN', 'CLEARING', 'INTRADAY', 'GOPACS', 'LIVE', 'RESULTS'],
};

// What kind of thing a ticker entry reports (hosts use it to fly badges / coins across the screen).
export const TICKER_KINDS = ['clear', 'weather', 'assist-up', 'assist-down', 'reserve', 'list', 'trade', 'gop-sponge', 'gop-inject', 'gop-pair', 'blackout', 'restore', 'fuse', 'host', 'info'];

const ROLES = ['HOUSEHOLD', 'PRODUCER', 'GUARDIAN'];
const ROLE_WEIGHT = { HOUSEHOLD: 3, PRODUCER: 3, GUARDIAN: 1 };

function levelEvents(level) {
  if (level === 2)
    return [
      { id: 'cloud', slot: 2, tech: 'solar', factor: 0, known: false, icon: '⛈️', label: 'Storm cloud blocks the solar fields' },
      { id: 'gust', slot: 0, tech: 'wind', factor: 1.5, known: false, icon: '💨', label: 'Wind gust: more wind than forecast' },
    ];
  if (level === 3)
    return [
      { id: 'lull', slot: 3, tech: 'wind', factor: 0, known: true, icon: '🍃', label: 'Wind drops to nothing in the evening' },
      { id: 'haze', slot: 1, tech: 'solar', factor: 0.5, known: false, icon: '🌫️', label: 'Morning haze halves the solar output' },
    ];
  if (level === 4)
    return [
      { id: 'cloud', slot: 2, tech: 'solar', factor: 0.5, known: true, icon: '⛈️', label: 'Cloud bank over the solar fields' },
      { id: 'lull', slot: 3, tech: 'wind', factor: 0, known: false, icon: '🍃', label: 'Wind drops to nothing in the evening' },
    ];
  return [];
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const zeros = () => [0, 0, 0, 0];
const uid = () => crypto.randomBytes(6).toString('hex');
const floorEps = (x) => Math.floor(x + 1e-9);

/**
 * Per-level counters for the host's end-of-level story (js/host/reveal.js). Plain numbers only - nothing private.
 * Published as pub.stats (see statsView); the raw counters live in L.stats and start from zero every level.
 */
const newStats = () => ({
  hems: null, // { price, self, trader, manual, total } at day-ahead close
  habitDemand: zeros(), // what the street would draw per slot if every home kept the old "everything in the evening" habit
  habitPrice: zeros(), // what each slot would have cost if every home kept the naive habit (with full gas cover)
  evBySlot: zeros(), laundryBySlot: zeros(), batChargeBySlot: zeros(), batUseBySlot: zeros(), // homes doing it, per slot, at day-ahead close
  shedFuses: 0, fuseHomes: 0, imports: 0, idleGas: 0, standbyCost: 0,
  offers: 0, trades: 0, tradesFlex: 0, tradeEur: 0, holesOpen: zeros(), holesClose: null,
  assistUp: 0, assistDown: 0, reservePre: 0, reserveBooked: 0, reserveLive: 0, helperIds: {},
  bountyPaid: 0,
});

/** Battery request vector: exactly 4 finite numbers -> ints clamped to -1..1; anything else -> zeros. */
function normBat(bat) {
  if (!Array.isArray(bat) || bat.length !== 4) return zeros();
  // index loop, NOT bat.map(): map() skips (and keeps) holes of a sparse array, which would leak undefined -> NaN into the plan
  return [0, 1, 2, 3].map((i) => {
    const v = bat[i];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(Math.trunc(v), -2, 2) || 0 : 0;
  });
}

/** HEMS preset whitelist. */
const HEMS_PRESETS = ['price', 'self', 'trader'];
const normHems = (h) => (HEMS_PRESETS.includes(h) ? h : null);

/**
 * A household's day, slot by slot (pure, defensive).
 * Walks slots 0..3 with the battery starting full:
 *   base[s]  = 1 + (EV charging in s) + (laundry in s)            the must-run home
 *   req > 0  charge from the street, subject to battery capacity and the fuse.
 *   req < 0  discharge into the house, subject to stored energy and household load.
 *   grid[s]    = base + effective battery step   (bricks drawn from the street)
 *   attempt[s] = base + requested step             (can be 4 => the "4/3 CLACK!" the UI shows when shed)
 * Missing / short / non-array `bat` means zeros; scheds without bat/hems (bots' NAIVE/SMART) give the legacy numbers.
 */
export function householdPlan(sched) {
  const sc = sched && typeof sched === 'object' ? sched : {};
  const ev = Array.isArray(sc.ev) ? sc.ev : [];
  const req = normBat(sc.bat);
  const out = { bat: zeros(), shed: [false, false, false, false], blocked: [false, false, false, false], grid: zeros(), attempt: zeros(), soc: zeros(), socEnd: BAT_START };
  let soc = BAT_START;
  for (let s = 0; s < 4; s++) {
    const base = 1 + ev.filter((x) => x === s).length + (sc.laundry === s ? 1 : 0);
    let eff = req[s];
    if (req[s] > SOC_CAP - soc || -req[s] > soc || base + req[s] < 0) {
      out.blocked[s] = true;
      eff = 0;
    }
    out.attempt[s] = base + eff;
    if (out.attempt[s] > FUSE_MAX) {
      out.shed[s] = true;
      eff = 0;
    }
    soc += eff;
    out.bat[s] = eff;
    out.grid[s] = out.shed[s] ? 0 : base + eff;
    out.soc[s] = soc;
  }
  out.socEnd = soc;
  return out;
}

/** Pro-rata allocation with largest-remainder rounding. items: [{key, units}] */
export function allocate(items, qty) {
  const out = {};
  const total = sum(items.map((i) => i.units));
  if (total <= 0 || qty <= 0) {
    items.forEach((i) => (out[i.key] = 0));
    return out;
  }
  if (qty >= total) {
    items.forEach((i) => (out[i.key] = i.units));
    return out;
  }
  let used = 0;
  const rem = [];
  items.forEach((i, idx) => {
    const exact = (i.units * qty) / total;
    const base = Math.floor(exact);
    out[i.key] = base;
    used += base;
    rem.push({ key: i.key, frac: exact - base, idx });
  });
  rem.sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  for (let k = 0; k < qty - used; k++) out[rem[k % rem.length].key] += 1;
  return out;
}

/** Uniform-price merit-order auction for one slot. offers: [{pid, tech, units}] */
export function clearSlot(demand, offers) {
  let remain = demand;
  let price = 0;
  const acc = {}; // pid -> tech -> units
  const stack = { solar: { acc: 0, off: 0 }, wind: { acc: 0, off: 0 }, gas: { acc: 0, off: 0 }, import: 0 };
  for (const tech of TECHS) {
    const items = offers.filter((o) => o.tech === tech && o.units > 0);
    const U = sum(items.map((i) => i.units));
    stack[tech].off = U;
    if (U === 0 || remain <= 0) continue;
    const q = Math.min(remain, U);
    const split = allocate(items.map((i) => ({ key: i.pid, units: i.units })), q);
    for (const pid of Object.keys(split)) {
      acc[pid] = acc[pid] || {};
      acc[pid][tech] = split[pid];
    }
    stack[tech].acc = q;
    remain -= q;
    price = COST[tech];
  }
  if (remain > 0) {
    stack.import = remain;
    price = COST.import;
  }
  if (demand === 0) price = 0;
  return { price, acc, stack };
}

export class Game {
  constructor(code, hostToken) {
    this.code = code;
    this.hostToken = hostToken;
    this.created = Date.now();
    this.touched = Date.now();
    this.seed = crypto.randomInt(1, 2 ** 30);
    this.players = new Map();
    this.phase = 'LOBBY';
    this.level = 0;
    this.deadline = null;
    this.paused = false;
    this.pausedLeft = 0;
    this.settings = { planSec: 90, intradaySec: 60, gopacsSec: 40, liveSlotSec: 15, auto: false, disableL1Guardian: false, maxPlayers: 30, cpuHousehold: 0, cpuProducer: 0, cpuGuardian: 0, l2Round: 1, ...LEVEL2_ROUNDS[1] };
    this.replayLevel = null;
    this.ticker = [];
    this.tickerSeq = 0; // monotonic ticker id, survives start()/reset() so the host never sees an id twice
    this.L = null;
    this.version = 0;
    this.phaseStarted = Date.now();
  }

  // ───────────────────────── players ─────────────────────────
  autoRole() {
    const counts = { HOUSEHOLD: 0, PRODUCER: 0, GUARDIAN: 0 };
    for (const p of this.players.values()) counts[p.role]++;
    let best = ROLES[0];
    let bestRatio = Infinity;
    for (const r of ROLES) {
      const ratio = counts[r] / ROLE_WEIGHT[r];
      if (ratio < bestRatio - 1e-9) {
        best = r;
        bestRatio = ratio;
      }
    }
    return best;
  }

  addPlayer(name, role) {
    const cleanName = String(name || 'Player').replace(/[<>&"'`]/g, '').trim().slice(0, 16) || 'Player';
    const id = uid();
    const token = crypto.randomBytes(16).toString('hex');
    const p = {
      id,
      token,
      name: this.uniqueName(cleanName),
      role: ROLES.includes(role) ? role : this.autoRole(),
      connected: true,
      pending: this.phase !== 'LOBBY',
      kicked: false,
      total: 0,
      stars: {},
      starsTotal: 0,
      lastResult: null,
      banked: {}, // level -> net already added to `total` (so replaying a level via jumpToLevel replaces its score instead of adding it twice)
    };
    this.players.set(id, p);
    this.touch();
    if (p.pending) this.log('👋', p.name, `joined and will play from the next level as ${this.roleLabel(p.role)}`, 'info', { kind: 'info' });
    return p;
  }

  uniqueName(n) {
    const names = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (!names.has(n.toLowerCase())) return n;
    for (let i = 2; i < 99; i++) {
      const c = `${n.slice(0, 13)} ${i}`;
      if (!names.has(c.toLowerCase())) return c;
    }
    return n;
  }

  roleLabel(r) {
    return { HOUSEHOLD: 'Household', PRODUCER: 'Producer', GUARDIAN: 'Grid Guardian' }[r] || r;
  }

  setRole(playerId, role) {
    const p = this.players.get(playerId);
    if (!p || !ROLES.includes(role)) return false;
    p.role = role;
    this.touch();
    return true;
  }

  kick(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.kicked = true;
    this.players.delete(playerId);
    if (this.L) {
      const a = this.L.actors.get(playerId);
      if (a) a.human = false; // a bot takes over the seat's current plan
      if (a) a.locked = true;
    }
    this.touch();
  }

  touch() {
    this.touched = Date.now();
    this.version++;
  }

  /** meta = { kind, slot?, amount?, direction? }; kind is one of TICKER_KINDS (default 'info'). */
  log(icon, actor, text, sev = 'info', meta = {}) {
    const t = new Date();
    const m = meta && typeof meta === 'object' ? meta : {};
    const e = {
      id: ++this.tickerSeq,
      t: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`,
      icon,
      actor,
      text,
      sev,
      kind: m.kind || 'info',
    };
    if (Number.isFinite(m.slot)) e.slot = m.slot;
    if (Number.isFinite(m.amount)) e.amount = m.amount;
    if (m.direction === 'up' || m.direction === 'down') e.direction = m.direction;
    this.ticker.unshift(e);
    if (this.ticker.length > 40) this.ticker.length = 40;
  }

  // ───────────────────────── level setup ─────────────────────────
  setupLevel(level) {
    this.level = level;
    const humans = [...this.players.values()].filter((p) => !p.kicked);
    humans.forEach((p) => (p.pending = false));
    const mkBase = (p, role, idx, botName) => ({
      id: p ? p.id : `bot-${role.toLowerCase()}-${idx}`,
      human: !!p,
      role,
      name: p ? p.name : botName,
      region: idx % 2 === 0 ? 'E' : 'W',
      idx,
      soc: SOC_CAP,
      locked: !p,
      ledger: { da: 0, intraday: 0, fuel: 0, standby: 0, imbalance: 0, regulation: 0, bounty: 0, reserve: 0, sharedReserve: 0, penalty: 0 },
    });

    const minHP = level >= 4 ? 2 : 1;
    const hhHumans = humans.filter((p) => p.role === 'HOUSEHOLD');
    const prHumans = humans.filter((p) => p.role === 'PRODUCER');
    const gdHumans = humans.filter((p) => p.role === 'GUARDIAN');
    const cpuH = Math.max(0, int(this.settings.cpuHousehold, 0));
    const cpuP = Math.max(0, int(this.settings.cpuProducer, 0));
    const cpuG = Math.max(0, int(this.settings.cpuGuardian, 0));
    const freshSched = (base) => ({ ...structuredClone(base), bat: zeros(), hems: null });
    const botInitSched = () => freshSched(SMART);

    const hh = [];
    hhHumans.forEach((p) => hh.push({ ...mkBase(p, 'HOUSEHOLD', hh.length), sched: freshSched(NAIVE) }));
    for (let k = 0; k < cpuH; k++) {
      hh.push({ ...mkBase(null, 'HOUSEHOLD', hh.length, `🤖 Home ${hh.length + 1}`), sched: botInitSched(hh.length) });
    }
    while (hh.length < minHP) {
      const a = { ...mkBase(null, 'HOUSEHOLD', hh.length, `🤖 Home ${hh.length + 1}`), sched: botInitSched(hh.length) };
      hh.push(a);
    }
    const prod = [];
    prHumans.forEach((p) => prod.push(mkBase(p, 'PRODUCER', prod.length)));
    for (let k = 0; k < cpuP; k++) {
      prod.push(mkBase(null, 'PRODUCER', prod.length, `🤖 Producer ${prod.length + 1}`));
    }
    while (prod.length < minHP) prod.push(mkBase(null, 'PRODUCER', prod.length, `🤖 Producer ${prod.length + 1}`));

    const Hc = hh.length;
    this.distributeFleet(prod, Hc);

    let guardian;
    let coGuardians = [];
    if (gdHumans.length) {
      guardian = mkBase(gdHumans[0], 'GUARDIAN', 0);
      coGuardians = gdHumans.slice(1).map((p, i) => ({ ...mkBase(p, 'GUARDIAN', i + 1), co: true }));
      for (let k = 0; k < cpuG; k++) {
        coGuardians.push({ ...mkBase(null, 'GUARDIAN', coGuardians.length + 1, `🤖 Grid Bot ${k + 1}`), co: true });
      }
    } else {
      guardian = mkBase(null, 'GUARDIAN', 0, '🤖 Grid Bot');
      for (let k = 1; k < cpuG; k++) {
        coGuardians.push({ ...mkBase(null, 'GUARDIAN', k, `🤖 Grid Bot ${k + 1}`), co: true });
      }
    }
    Object.assign(guardian, {
      predict: null,
      reserve: zeros(),
      reserveUsed: zeros(),
      bounty: 60,
      spent: 0,
      blackouts: 0,
      bursts: 0,
      worstDev: 0,
    });

    const actors = new Map();
    [...hh, ...prod, guardian, ...coGuardians].forEach((a) => actors.set(a.id, a));

    this.L = {
      hh,
      prod,
      guardian,
      coGuardians,
      actors,
      Hc,
      events: levelEvents(level).map((e) => ({ ...e, revealed: false })),
      da: null,
      listings: [],
      gop: null,
      live: null,
      slotLog: [],
      cap: Hc <= 1 ? 2 : Math.max(1, Math.floor(Hc * 0.65)),
      botFlexUsed: zeros(),
      botIntradayDone: false,
      botGopacsDone: false,
      stats: newStats(),
      drama: { evening: [], overshoots: [] },
      dispatchResults: new Map(),
    };
    this.phase = 'BRIEF';
    this.phaseStarted = Date.now();
    this.deadline = null;
    // bots commit their gas sensibly at lock-in time (see botPlan)
    this.log('🎬', 'Host', `Level ${level}: ${LEVEL_NAMES[level]}`, 'info', { kind: 'info' });
  }

  /** Distribute adaptive fleet across producers for household count `Hc`. Preserves existing gas commits (clamped). */
  distributeFleet(prod, Hc) {
    const fleetTotals = fleetFor(Hc, this.level || 1);
    const owners = {
      solar: prod.filter((_, i) => i % 2 === 0),
      wind: prod.filter((_, i) => i % 2 === 1),
      gas: prod,
    };
    if (owners.wind.length === 0 && prod.length > 0) owners.wind = [prod[0]];
    for (const p of prod) {
      p.fleet = { solar: zeros(), wind: zeros(), gas: zeros() };
      p.gas = Array.isArray(p.gas) ? p.gas : zeros();
      p.bought = p.bought || zeros();
      p.sold = p.sold || zeros();
      p.soldGas = p.soldGas || zeros();
      p.soldRenew = p.soldRenew || zeros();
      p.rampUsed = p.rampUsed || zeros();
      p.downUsed = p.downUsed || zeros();
      p.spongeUsed = p.spongeUsed || zeros();
      p.injectUsed = p.injectUsed || zeros();
      p.cut = p.cut || zeros();
    }
    for (const tech of TECHS) {
      const os = owners[tech];
      if (!os.length) continue;
      for (let s = 0; s < 4; s++) {
        const total = fleetTotals[tech][s];
        os.forEach((o, i) => {
          o.fleet[tech][s] = Math.floor(total / os.length) + (i < total % os.length ? 1 : 0);
        });
      }
    }
    for (const p of prod) {
      for (let s = 0; s < 4; s++) p.gas[s] = clamp(int(p.gas[s], 0), 0, p.fleet.gas[s]);
    }
  }

  // ───────────────────────── market math ─────────────────────────
  /** Bricks this household draws from the street in slot s (home + EV + laundry +/- battery). */
  loadOf(h, s) {
    return h.fuseTrip ? 0 : householdPlan(h.sched).grid[s];
  }

  demandOf(s) {
    return sum(this.L.hh.map((h) => this.loadOf(h, s)));
  }

  renewFleet(s) {
    return sum(this.L.prod.map((p) => p.fleet.solar[s] + p.fleet.wind[s]));
  }

  /** Market snapshot from the CURRENT drafts - used both live (provisional) and at final clearing. */
  computeMarket() {
    const L = this.L;
    const out = { demand: [], price: [], stacks: [], acc: {}, gasNeed: [] };
    L.prod.forEach((p) => (out.acc[p.id] = { solar: zeros(), wind: zeros(), gas: zeros() }));
    for (let s = 0; s < 4; s++) {
      const demand = this.demandOf(s);
      const offers = [];
      for (const p of L.prod) {
        offers.push({ pid: p.id, tech: 'solar', units: p.fleet.solar[s] });
        offers.push({ pid: p.id, tech: 'wind', units: p.fleet.wind[s] });
        offers.push({ pid: p.id, tech: 'gas', units: p.gas[s] });
      }
      const r = clearSlot(demand, offers);
      out.demand.push(demand);
      out.price.push(r.price);
      out.stacks.push(r.stack);
      out.gasNeed.push(Math.max(0, demand - this.renewFleet(s) - sum(L.prod.map((p) => p.gas[s]))));
      for (const pid of Object.keys(r.acc))
        for (const t of Object.keys(r.acc[pid])) out.acc[pid][t][s] = r.acc[pid][t];
    }
    return out;
  }

  accTotal(p, s) {
    const a = this.L.da.acc[p.id];
    return a.solar[s] + a.wind[s] + a.gas[s];
  }

  /** Product of weather factors for a tech/slot; visibleOnly = what players can know right now. */
  factor(tech, s, visibleOnly) {
    let f = 1;
    for (const e of this.L.events)
      if (e.tech === tech && e.slot === s && (!visibleOnly || e.known || e.revealed)) f *= e.factor;
    return f;
  }

  delivered(p, s, visibleOnly = false) {
    const a = this.L.da.acc[p.id];
    return (
      floorEps(a.solar[s] * this.factor('solar', s, visibleOnly)) +
      floorEps(a.wind[s] * this.factor('wind', s, visibleOnly)) +
      a.gas[s]
    );
  }

  pos(p, s, visibleOnly = false) {
    return this.delivered(p, s, visibleOnly) - this.accTotal(p, s) + p.bought[s] - p.cut[s];
  }

  gasSpare(p, s) {
    const a = this.L.da.acc[p.id];
    return Math.max(0, p.gas[s] - a.gas[s] - p.soldGas[s] - p.rampUsed[s] - p.injectUsed[s]);
  }

  renewSpare(p, s) {
    const a = this.L.da.acc[p.id];
    return Math.max(
      0,
      floorEps((p.fleet.solar[s] - a.solar[s]) * this.factor('solar', s, true)) +
        floorEps((p.fleet.wind[s] - a.wind[s]) * this.factor('wind', s, true)) -
        p.soldRenew[s],
    );
  }

  listedBy(id, s) {
    return this.L.listings.filter((l) => l.sellerId === id && l.slot === s).length;
  }

  sellable(a, s) {
    if (a.role === 'HOUSEHOLD') return Math.max(0, a.soc - this.L.listings.filter((l) => l.sellerId === a.id).length);
    if (a.role === 'PRODUCER') return Math.max(0, this.renewSpare(a, s) + this.gasSpare(a, s) - this.listedBy(a.id, s));
    return 0;
  }

  // ───────────────────────── phases ─────────────────────────
  phasesForLevel() {
    return LEVEL_PHASES[this.level] || [];
  }

  humanActors() {
    return this.L ? [...this.L.actors.values()].filter((a) => a.human) : [];
  }

  start() {
    if (this.phase !== 'LOBBY') return false;
    const active = [...this.players.values()].filter((p) => !p.kicked);
    const cpuTotal = Math.max(0, int(this.settings.cpuHousehold, 0)) + Math.max(0, int(this.settings.cpuProducer, 0)) + Math.max(0, int(this.settings.cpuGuardian, 0));
    if (active.length === 0 && cpuTotal === 0) return false;
    if (!this.replayLevel) this.ticker = [];
    const target = this.replayLevel ? clamp(int(this.replayLevel, 1), 1, 4) : 1;
    this.replayLevel = null;
    this.setupLevel(target);
    this.touch();
    return true;
  }

  /** Reopen the lobby so players can pick new roles before replaying `level`. Keeps other-level scores intact. */
  replayWithRoles(level) {
    const lvl = clamp(int(level || this.level || 1, 1), 1, 4);
    if (this.phase === 'RESULTS' && this.level) {
      for (const p of this.players.values()) this.unbank(p);
    }
    this.replayLevel = lvl;
    this.phase = 'LOBBY';
    this.level = 0;
    this.L = null;
    this.deadline = null;
    this.paused = false;
    for (const p of this.players.values()) p.pending = false;
    this.log('🎭', 'Host', `Reopened lobby to replay Level ${lvl} — pick your role!`, 'info', { kind: 'info' });
    this.touch();
    return true;
  }

  /** Allow a Level 1 Guardian (observer-only) to switch into Household or Producer during BRIEF/PLAN. */
  switchRoleInLevel1(playerId, newRole) {
    if (this.level !== 1 || !['BRIEF', 'PLAN'].includes(this.phase) || !this.L) return false;
    if (!['HOUSEHOLD', 'PRODUCER'].includes(newRole)) return false;
    const p = this.players.get(playerId);
    const L = this.L;
    const oldActor = L.actors.get(playerId);
    if (!p || !oldActor || oldActor.role !== 'GUARDIAN') return false;

    p.role = newRole;
    if (L.guardian.id === playerId) {
      const botGuard = {
        ...L.guardian,
        id: 'bot-guardian-0',
        human: false,
        name: '🤖 Grid Bot',
        locked: true,
      };
      L.guardian = botGuard;
      L.actors.set(botGuard.id, botGuard);
    } else {
      L.coGuardians = L.coGuardians.filter((c) => c.id !== playerId);
    }

    const base = {
      id: p.id,
      human: true,
      role: newRole,
      name: p.name,
      region: (L.hh.length + L.prod.length) % 2 === 0 ? 'E' : 'W',
      idx: newRole === 'HOUSEHOLD' ? L.hh.length : L.prod.length,
      soc: SOC_CAP,
      locked: false,
      ledger: { da: 0, intraday: 0, fuel: 0, standby: 0, imbalance: 0, regulation: 0, bounty: 0, reserve: 0, penalty: 0 },
    };

    if (newRole === 'HOUSEHOLD') {
      base.sched = { ...structuredClone(NAIVE), bat: zeros(), hems: null };
      L.hh.push(base);
      L.Hc = L.hh.length;
      L.cap = L.Hc <= 1 ? 2 : Math.max(1, Math.floor(L.Hc * 0.65));
      this.distributeFleet(L.prod, L.Hc);
    } else {
      L.prod.push(base);
      this.distributeFleet(L.prod, L.Hc);
    }
    L.actors.set(p.id, base);
    this.log('🔄', p.name, `switched to ${this.roleLabel(newRole)} for Level 1`, 'info', { kind: 'info' });
    this.touch();
    return true;
  }

  restartLevel() {
    if (!this.level) return;
    // refund nothing: results of this level were not yet banked unless RESULTS was shown
    const wasResults = this.phase === 'RESULTS';
    if (wasResults) for (const p of this.players.values()) this.unbank(p);
    this.setupLevel(this.level);
    this.touch();
  }

  setLevel2Round(round) {
    if (!Number.isInteger(round) || !Object.hasOwn(LEVEL2_ROUNDS, round)) return false;
    Object.assign(this.settings, LEVEL2_ROUNDS[round], { l2Round: round });
    this.touch();
    return true;
  }

  escalateLevel2() {
    if (this.level !== 2 || this.phase !== 'RESULTS' || ![1, 2].includes(this.settings.l2Round)) return false;
    this.setLevel2Round(this.settings.l2Round + 1);
    this.restartLevel();
    return true;
  }

  unbank(p) {
    if (p.lastResult && p.lastResult.level === this.level) {
      p.total -= p.lastResult.net;
      if (p.banked) delete p.banked[this.level];
      delete p.stars[this.level];
      p.starsTotal = Object.values(p.stars).reduce((x, y) => x + y, 0);
      p.lastResult = null;
    }
  }

  /** Back to the lobby with the same players, scores wiped. */
  reset() {
    this.phase = 'LOBBY';
    this.level = 0;
    this.replayLevel = null;
    this.L = null;
    this.deadline = null;
    this.paused = false;
    this.ticker = [];
    this.setLevel2Round(1);
    for (const p of this.players.values()) {
      p.total = 0;
      p.stars = {};
      p.banked = {};
      p.starsTotal = 0;
      p.lastResult = null;
      p.pending = false;
    }
    this.touch();
  }

  jumpToLevel(level) {
    if (!LEVEL_PHASES[level]) return;
    this.setupLevel(clamp(int(level), 1, 4));
    this.touch();
  }

  advance(now = Date.now()) {
    if (this.phase === 'LOBBY') return this.start();
    if (this.phase === 'FINAL') return false;
    const phases = this.phasesForLevel();
    const idx = phases.indexOf(this.phase);
    if (idx < 0) return false;
    // leaving hooks
    if (this.phase === 'GOPACS') this.finishGopacs();
    if (this.phase === 'INTRADAY') this.L.stats.holesClose = this.holesNow();
    if (this.phase === 'LIVE' && this.L.live && this.L.live.active) {
      if (this.L.live.dispatch) return false;
      // "Next" during live delivery settles this slot and moves to the next one
      const s = this.L.live.slot;
      this.endSlot(now);
      if (s < 3) {
        this.startSlot(s + 1, now);
        this.touch();
        return true;
      }
    }
    if (idx + 1 >= phases.length) {
      // end of level
      if (this.level >= 4) {
        this.phase = 'FINAL';
        this.deadline = null;
        this.log('🏁', 'Host', 'All four levels complete!', 'good', { kind: 'info' });
      } else {
        this.setupLevel(this.level + 1);
      }
      this.touch();
      return true;
    }
    this.enterPhase(phases[idx + 1], now);
    this.touch();
    return true;
  }

  enterPhase(ph, now = Date.now()) {
    const L = this.L;
    this.phase = ph;
    this.phaseStarted = now;
    this.paused = false;
    this.deadline = null;
    for (const a of L.actors.values()) a.locked = !a.human;
    switch (ph) {
      case 'PLAN':
        L.planTimedOut = false;
        if (this.level === 2) {
          L.liveRules = Object.fromEntries(LEVEL2_RULE_KEYS.map((key) => [key, !!this.settings[key]]));
          this.prepareLiveDay();
        }
        else this.botDraftPlan();
        this.deadline = now + (this.level === 2 ? Math.min(this.settings.planSec, 8) : this.settings.planSec) * 1000;
        break;
      case 'CLEARING':
        for (const h of L.hh) h.fuseTrip = null;
        this.allocateMissingLoads();
        if (this.level !== 2) this.botPlan();
        this.finalizeDA();
        this.deadline = now + 20000;
        break;
      case 'INTRADAY':
        this.openIntraday();
        this.deadline = now + this.settings.intradaySec * 1000;
        break;
      case 'GOPACS':
        this.openGopacs();
        if (this.L.gop.total === 0) {
          this.log('🔌', 'DSO', 'No cable is overloaded today - nothing to fix.', 'good', { kind: 'info' });
          return this.advance(now);
        }
        this.deadline = now + this.settings.gopacsSec * 1000;
        break;
      case 'LIVE':
        L.live = { slot: -1, active: false };
        this.startSlot(0, now);
        break;
      case 'RESULTS':
        this.computeResults();
        break;
      default:
        break;
    }
  }

  /** A shared grid-ready day gives Level 2 players battery and gas flexibility. */
  prepareLiveDay() {
    const L = this.L;
    for (const h of L.hh) {
      h.sched = { ev: [0, 2], laundry: 2, bat: zeros(), hems: 'trader' };
      h.liveSched = structuredClone(h.sched);
      h.liveShift = zeros();
      h.liveBattery = zeros();
      h.liveHelp = 0;
    }
    for (const p of L.prod) p.liveHelp = 0;
    for (let s = 0; s < 4; s++) {
      const need = Math.max(0, this.demandOf(s) - this.renewFleet(s));
      const split = allocate(L.prod.map((p) => ({ key: p.id, units: p.fleet.gas[s] })), need);
      for (const p of L.prod) p.gas[s] = split[p.id];
      let spare = L.Hc;
      while (spare > 0) {
        let added = 0;
        for (const p of L.prod) {
          if (spare > 0 && p.gas[s] < p.fleet.gas[s]) {
            p.gas[s]++;
            spare--;
            added++;
          }
        }
        if (!added) break;
      }
    }
    this.log('🤖', 'HEMS', 'Prepared a fuse-safe day with batteries and spare gas ready for live balancing.', 'info', { kind: 'info' });
  }

  /** Analyze human household playing style so CPUs can adapt and create meaningful market tension. */
  analyzeHumanStyle() {
    const humans = this.L.hh.filter((h) => h.human);
    const avgLoad = zeros();
    let usingBattery = false;
    if (humans.length) {
      for (const h of humans) {
        const pl = householdPlan(h.sched);
        for (let s = 0; s < 4; s++) avgLoad[s] += pl.grid[s];
        if (Array.isArray(h.sched.bat) && h.sched.bat.some((x) => x !== 0)) usingBattery = true;
      }
      for (let s = 0; s < 4; s++) avgLoad[s] /= humans.length;
    }
    return {
      count: humans.length,
      avgLoad,
      crowdingSunny: humans.length > 0 && (avgLoad[2] >= 2.2 || avgLoad[1] >= 2.2),
      stayingNaive: humans.length > 0 && avgLoad[3] >= 2.2,
      usingBattery,
    };
  }

  allocateMissingLoads() {
    let changed = false;
    for (const h of this.L.hh) {
      const current = h.sched;
      const missingEv = current.ev.map((slot, i) => slot === null ? i : -1).filter((i) => i >= 0);
      const missingLaundry = current.laundry === null;
      if (!missingEv.length && !missingLaundry) continue;
      const prices = this.computeMarket().price;
      let best = null, bestCost = Infinity;
      const ev = current.ev.slice();
      const consider = () => {
        for (const laundry of missingLaundry ? [0, 1, 2, 3] : [current.laundry]) {
          const candidate = { ...current, ev: ev.slice(), laundry };
          const plan = householdPlan(candidate);
          if (plan.shed.some(Boolean) || plan.blocked.some(Boolean)) continue;
          const cost = sum(plan.grid.map((load, s) => load * prices[s]));
          if (cost < bestCost) { best = candidate; bestCost = cost; }
        }
      };
      const assign = (n) => {
        if (n === missingEv.length) return consider();
        for (let slot = 0; slot < 4; slot++) { ev[missingEv[n]] = slot; assign(n + 1); }
      };
      assign(0);
      if (!best) throw new Error(`Cannot safely allocate remaining loads for household ${h.id}`);
      const allocated = h.autoAllocated || { ev: [], laundry: null };
      allocated.ev.push(...missingEv.map((index) => ({ index, slot: best.ev[index] })));
      if (missingLaundry) allocated.laundry = best.laundry;
      h.autoAllocated = allocated;
      h.sched = best;
      changed = true;
    }
    if (changed) this.recomputeBotGas();
    return changed;
  }

  /** Game-theoretic Best-Response optimizer for a household against all other players' current plans. */
  optimizeBestResponse(h, { myopic = false, conflictBias = 0, minAfternoon = 0 } = {}) {
    const L = this.L;
    const fleet = fleetFor(L.Hc, this.level || 1);
    const curPrice = this.computeMarket().price;
    const otherDemand = zeros();
    for (const o of L.hh) {
      if (o === h) continue;
      for (let s = 0; s < 4; s++) otherDemand[s] += this.loadOf(o, s);
    }
    const BV = [-2, -1, 0, 1, 2];
    let best = null;
    let bestScore = Infinity;
    for (let a = 0; a < 4; a++) {
      for (let b = a; b < 4; b++) {
        for (let l = 0; l < 4; l++) {
          for (const b0 of BV) {
            for (const b1 of BV) {
              for (const b2 of BV) {
                for (const b3 of BV) {
                  const cand = { ev: [a, b], laundry: l, bat: [b0, b1, b2, b3], hems: null };
                  const pl = householdPlan(cand);
                  if (pl.shed.some(Boolean) || pl.blocked.some(Boolean)) continue;
                  if (minAfternoon > 0 && pl.grid[2] < minAfternoon) continue;
                  let bill = 0;
                  let batPenalty = 0;
                  for (let s = 0; s < 4; s++) {
                    let slotPrice;
                    if (myopic) {
                      slotPrice = curPrice[s];
                    } else {
                      const tot = otherDemand[s] + pl.grid[s];
                      slotPrice =
                        tot <= 0
                          ? 0
                          : tot <= fleet.solar[s]
                            ? COST.solar
                            : tot <= fleet.solar[s] + fleet.wind[s]
                              ? COST.wind
                              : COST.gas;
                    }
                    bill += slotPrice * pl.grid[s];
                    if (pl.bat[s] !== 0) batPenalty += this.level >= 2 && pl.bat[s] < 0 ? 15 : 0.25;
                  }
                  const afternoonBias = conflictBias * pl.grid[2];
                  const score = bill + batPenalty - afternoonBias;
                  if (score < bestScore) {
                    bestScore = score;
                    best = cand;
                  }
                }
              }
            }
          }
        }
      }
    }
    if (best) h.sched = best;
  }

  /** Recompute bot producer gas commitments; competes against human producers when present. */
  recomputeBotGas() {
    const L = this.L;
    const bots = L.prod.filter((p) => !p.human);
    if (!bots.length) return;
    const hasHumanProd = L.prod.some((p) => p.human);
    for (let s = 0; s < 4; s++) {
      for (const b of bots) b.gas[s] = 0;
      const demand = this.demandOf(s);
      const totalNeed = Math.max(0, demand - this.renewFleet(s));
      if (!hasHumanProd) {
        let need = totalNeed;
        let i = 0;
        while (need > 0) {
          const p = bots[i % bots.length];
          if (p.gas[s] < p.fleet.gas[s]) {
            p.gas[s]++;
            need--;
          } else if (bots.every((b) => b.gas[s] >= b.fleet.gas[s])) break;
          i++;
          if (i > 500) break;
        }
      } else if (totalNeed > 0) {
        // Competitive Cournot gas dispatch: CPU producers claim their own market share rather than passively covering human mistakes
        const share = totalNeed / L.prod.length;
        for (const b of bots) {
          const commit = Math.ceil(share);
          b.gas[s] = clamp(commit, 0, b.fleet.gas[s]);
        }
      }
    }
  }

  /** Called on entering PLAN so live towers reflect initial CPU behavior immediately. */
  botDraftPlan() {
    const L = this.L;
    L.lastBotPlanAt = this.phaseStarted;
    L.lastBotPlanVer = this.version;
    L.botPlanCursor = 0;
    for (const h of L.hh) {
      if (h.human) continue;
      h.sched = { ...structuredClone(SMART), bat: zeros(), hems: null };
    }
    this.recomputeBotGas();
  }

  /** Live reactive CPU adaptation during PLAN: creates sunny-hour tension and responds to human playstyle. */
  botPlanTick(now) {
    const L = this.L;
    if (now - this.phaseStarted < 3500) return;
    if (now - (L.lastBotPlanAt || 0) < 3500) return;
    if (this.deadline && this.deadline - now <= 3000) return;
    if (this.version === L.lastBotPlanVer) return;

    const hum = this.humanActors().filter((a) => !a.co);
    const allLocked = hum.length > 0 && hum.every((a) => a.locked);
    const hhBots = L.hh.filter((h) => !h.human);

    if (!allLocked && hhBots.length) {
      const idx = (L.botPlanCursor || 0) % hhBots.length;
      const h = hhBots[idx];
      L.botPlanCursor = (L.botPlanCursor || 0) + 1;
      this.optimizeBestResponse(h, { myopic: true, conflictBias: 0.01 });
    }

    this.recomputeBotGas();
    L.lastBotPlanAt = now;
    L.lastBotPlanVer = this.version;
    this.touch();
  }

  // Bots (and unattended humans) behave sensibly so a small group still gets a full market.
  botPlan() {
    const L = this.L;
    const hhBots = L.hh.filter((h) => !h.human);
    if (!(L.botPlanCursor > 0)) for (const h of hhBots) this.optimizeBestResponse(h, { myopic: true, conflictBias: 0.01 });

    this.recomputeBotGas();

    // Bot Guardian Level 1 peak prediction
    if (this.level === 1 && !L.guardian.human && !this.settings.disableL1Guardian) {
      const fin = this.computeMarket();
      L.guardian.predict = fin.price.indexOf(Math.max(...fin.price));
    }
  }

  finalizeDA() {
    const L = this.L;
    const mk = this.computeMarket();
    L.da = { demand: mk.demand, price: mk.price, stacks: mk.stacks, acc: mk.acc, final: true };
    for (const h of L.hh) {
      for (let s = 0; s < 4; s++) h.ledger.da -= this.loadOf(h, s) * mk.price[s];
    }
    for (const p of L.prod) {
      for (let s = 0; s < 4; s++) {
        const a = mk.acc[p.id];
        p.ledger.da += (a.solar[s] + a.wind[s] + a.gas[s]) * mk.price[s];
        p.ledger.fuel -= a.solar[s] * COST.solar + a.wind[s] * COST.wind + a.gas[s] * GAS_FUEL;
      }
    }
    // The battery ends the day where the plan left it (humans and bots alike), so the Bazaar / cable / live help see the truth.
    for (const h of L.hh) {
      const plan = householdPlan(h.sched);
      h.soc = plan.socEnd;
    }
    // stats snapshot for the end-of-level story: plans can no longer change after this point
    {
      const st = L.stats;
      const hemsNow = { price: 0, self: 0, trader: 0, manual: 0, total: 0 };
      const habit = householdPlan({ ...NAIVE, bat: zeros() }).grid;
      for (const h of L.hh) {
        const plan = householdPlan(h.sched);
        hemsNow[normHems(h.sched.hems) || 'manual']++;
        hemsNow.total++;
        for (let s = 0; s < 4; s++) {
          st.habitDemand[s] += habit[s];
          if (Array.isArray(h.sched.ev) && h.sched.ev.includes(s)) st.evBySlot[s]++;
          if (h.sched.laundry === s) st.laundryBySlot[s]++;
          if (plan.bat[s] > 0) st.batChargeBySlot[s]++;
          if (plan.bat[s] < 0) st.batUseBySlot[s]++;
        }
      }
      st.hems = hemsNow;
      st.imports = sum(mk.stacks.map((x) => x.import));
      // Baseline prices if every household kept the naive evening habit (with full gas available)
      const fleetTotals = fleetFor(L.Hc, this.level || 1);
      for (let s = 0; s < 4; s++) {
        const baselineOffers = [
          { pid: 'b', tech: 'solar', units: fleetTotals.solar[s] },
          { pid: 'b', tech: 'wind', units: fleetTotals.wind[s] },
          { pid: 'b', tech: 'gas', units: fleetTotals.gas[s] },
        ];
        st.habitPrice[s] = clearSlot(st.habitDemand[s], baselineOffers).price;
      }
    }
    const top = mk.price.indexOf(Math.max(...mk.price));
    this.log('⚖️', 'Market', `cleared. Prices: ${mk.price.map((p, i) => `${SLOT_ICONS[i]} €${p}`).join('  ')}`, 'info', { kind: 'clear', slot: top, amount: mk.price[top] });
    const imp = mk.stacks.reduce((n, st) => n + st.import, 0);
    if (imp > 0) {
      const impSlot = mk.stacks.findIndex((st) => st.import > 0);
      this.log('🚢', 'Market', `${imp} brick(s) had to be imported at €${COST.import} - not enough gas was committed!`, 'warn', { kind: 'clear', slot: impSlot, amount: imp });
    }
    L.da.peakSlot = top;
  }

  // ───────────────────────── player actions: PLAN ─────────────────────────
  actorOf(playerId) {
    return this.L ? this.L.actors.get(playerId) : null;
  }

  /** Apply a household plan, or trip the fuse and retain the previous safe plan on overload. */
  setSched(a, sched) {
    if (this.phase !== 'PLAN' || a.role !== 'HOUSEHOLD') return 'Not now';
    if (this.level === 2) return 'Level 2 planning is automatic';
    if (a.fuseTrip) return 'Reset the main switch before changing your plan';
    if (!sched || typeof sched !== 'object') return 'Not a valid plan';
    const ev = (Array.isArray(sched.ev) ? sched.ev : []).map((x) => x === null ? null : clamp(int(x, 0), 0, 3));
    if (ev.length !== 2) return 'The EV needs two charging bricks';
    const laundry = sched.laundry === null ? null : clamp(int(sched.laundry, 0), 0, 3);
    const next = { ev, laundry, bat: normBat(sched.bat), hems: normHems(sched.hems) };
    const plan = householdPlan(next);
    const slot = plan.shed.findIndex(Boolean);
    if (slot >= 0) {
      if (next.hems) return 'Autopilot could not apply an unsafe plan';
      a.fuseTrip = { slot, attempt: plan.attempt[slot] };
      if (!a.fuseTrips) this.L.stats.fuseHomes++;
      a.fuseTrips = (a.fuseTrips || 0) + 1;
      this.L.stats.shedFuses++;
      this.log('⚡', a.name, `tripped the fuse in ${SLOT_NAMES[slot]} (${plan.attempt[slot]}/${FUSE_MAX} bricks); the last change was cancelled`, 'warn', { kind: 'fuse', slot, amount: 1 });
      a.locked = false;
      if (this.L.prod.some((p) => !p.human)) this.recomputeBotGas();
      return 'Fuse tripped! Your last change was cancelled. Reset the main switch.';
    }
    if (plan.blocked.some(Boolean)) return 'Battery charge or discharge exceeds the available energy or space';
    if (a.autoAllocated) {
      a.autoAllocated.ev = a.autoAllocated.ev.filter(({ index, slot }) => next.ev[index] === slot);
      if (a.autoAllocated.laundry !== null && next.laundry !== a.autoAllocated.laundry) a.autoAllocated.laundry = null;
      if (!a.autoAllocated.ev.length && a.autoAllocated.laundry === null) a.autoAllocated = null;
    }
    a.sched = next;
    a.locked = false;
    if (this.L.prod.some((p) => !p.human)) this.recomputeBotGas();
    return null;
  }

  resetFuse(a) {
    if (this.phase !== 'PLAN' || a.role !== 'HOUSEHOLD') return 'Not now';
    if (!a.fuseTrip) return 'The main switch is already on';
    a.fuseTrip = null;
    if (this.L.prod.some((p) => !p.human)) this.recomputeBotGas();
    return null;
  }

  setGas(a, slot, n) {
    if (this.phase !== 'PLAN' || a.role !== 'PRODUCER') return 'Not now';
    if (this.level === 2) return 'Level 2 planning is automatic';
    slot = clamp(int(slot), 0, 3);
    a.gas[slot] = clamp(int(n), 0, a.fleet.gas[slot]);
    a.locked = false;
    return null;
  }

  autoFit(a) {
    if (this.phase !== 'PLAN' || a.role !== 'PRODUCER') return 'Not now';
    if (this.level === 2) return 'Level 2 planning is automatic';
    const mk = this.computeMarket();
    for (let s = 0; s < 4; s++) {
      const others = sum(this.L.prod.filter((p) => p !== a).map((p) => p.gas[s]));
      const need = Math.max(0, mk.demand[s] - this.renewFleet(s) - others);
      a.gas[s] = clamp(need, 0, a.fleet.gas[s]);
    }
    a.locked = false;
    return null;
  }

  predict(a, slot) {
    if (this.phase !== 'PLAN' || a.role !== 'GUARDIAN') return 'Not now';
    if (this.level === 1 && this.settings.disableL1Guardian) return 'Grid Guardian is disabled in Level 1';
    this.L.guardian.predict = clamp(int(slot), 0, 3);
    return null;
  }

  setLock(a, v) {
    if (!['PLAN', 'INTRADAY', 'GOPACS'].includes(this.phase)) return 'Not now';
    if (this.phase === 'PLAN' && a.fuseTrip && v) return 'Reset the main switch before locking your plan';
    a.locked = !!v;
    return null;
  }

  // ───────────────────────── INTRADAY ─────────────────────────
  openIntraday() {
    const L = this.L;
    for (const e of L.events) if (e.known) e.revealed = true;
    const known = L.events.filter((e) => e.known);
    for (const e of known) this.log('📡', 'Weather radar', `${e.icon} ${e.label} (${SLOT_NAMES[e.slot]})`, 'warn', { kind: 'weather', slot: e.slot });
    // FlexCo bot sells a little flexibility at a high price so a lone player can always fix their holes
    L.listings = [];
    for (let s = 0; s < 4; s++) {
      let holes = 0;
      for (const p of L.prod) holes += Math.max(0, -this.pos(p, s, true));
      const n = Math.min(holes, Math.max(1, L.Hc));
      for (let i = 0; i < n; i++)
        L.listings.push({ id: uid(), slot: s, price: 110, sellerId: 'flexco', sellerName: '🤖 FlexCo', tech: 'flex' });
    }
    L.stats.holesOpen = this.holesNow();
  }

  holes(p, s) {
    return Math.max(0, -this.pos(p, s, true));
  }

  /** Bricks still missing per slot (all producers), from what the players can see right now. */
  holesNow() {
    return [0, 1, 2, 3].map((s) => sum(this.L.prod.map((p) => this.holes(p, s))));
  }

  list(a, slot, price) {
    if (this.phase !== 'INTRADAY') return 'Intraday trading is closed';
    slot = clamp(int(slot), 0, 3);
    price = clamp(Math.round(int(price, 60) / 5) * 5, 5, 200);
    if (this.sellable(a, slot) < 1) return 'You have no spare brick for that slot';
    this.L.listings.push({ id: uid(), slot, price, sellerId: a.id, sellerName: a.name, tech: this.listingTech(a, slot) });
    this.L.stats.offers++;
    this.log('🏷️', a.name, `offers a ${SLOT_NAMES[slot]} brick for €${price}`, 'info', { kind: 'list', slot, amount: price });
    a.locked = false;
    return null;
  }

  cancelListing(a, id) {
    const i = this.L.listings.findIndex((l) => l.id === id && l.sellerId === a.id);
    if (i < 0) return 'Not your listing';
    this.L.listings.splice(i, 1);
    return null;
  }

  buy(a, id) {
    if (this.phase !== 'INTRADAY') return 'Intraday trading is closed';
    if (a.role !== 'PRODUCER') return 'Only Producers have holes to fill';
    const L = this.L;
    const i = L.listings.findIndex((l) => l.id === id);
    if (i < 0) return 'Too late - somebody else got it!';
    const l = L.listings[i];
    if (l.sellerId === a.id) return "That's your own brick";
    if (this.holes(a, l.slot) < 1) return `You have no hole in ${SLOT_NAMES[l.slot]}`;
    // settle
    L.listings.splice(i, 1);
    a.bought[l.slot] += 1;
    a.ledger.intraday -= l.price;
    L.stats.trades++;
    L.stats.tradeEur += l.price;
    if (l.sellerId === 'flexco') L.stats.tradesFlex++;
    if (l.sellerId !== 'flexco') {
      const sel = L.actors.get(l.sellerId);
      if (sel) {
        sel.ledger.intraday += l.price;
        sel.sold = sel.sold || zeros();
        if (sel.role === 'HOUSEHOLD') {
          sel.soc = Math.max(0, sel.soc - 1);
        } else {
          // cheapest spare first: renewables, then gas
          if (this.renewSpare(sel, l.slot) > 0) {
            sel.soldRenew[l.slot]++;
          } else {
            sel.soldGas[l.slot]++;
            sel.ledger.fuel -= GAS_FUEL;
          }
          sel.sold[l.slot]++;
        }
        // drop sellers' other listings that exceed what they can still deliver
        for (let k = L.listings.length - 1; k >= 0; k--) {
          const x = L.listings[k];
          if (x.sellerId === sel.id && this.sellableExcludingListed(sel, x.slot) < 0) L.listings.splice(k, 1);
        }
      }
    }
    this.log('🤝', a.name, `bought a ${SLOT_NAMES[l.slot]} brick from ${l.sellerName} for €${l.price} - hole fixed!`, 'good', { kind: 'trade', slot: l.slot, amount: l.price });
    a.locked = false;
    return null;
  }

  /** What a listed brick "is", for display only (cube colour on the bazaar table). Mirrors buy(): renewables are sold before gas. */
  listingTech(a, slot) {
    if (a.role === 'HOUSEHOLD') return 'battery';
    const acc = this.L.da && this.L.da.acc[a.id];
    if (!acc) return 'gas';
    const taken = this.listedBy(a.id, slot); // bricks this seller already has on offer in the slot
    const sol = Math.max(0, floorEps((a.fleet.solar[slot] - acc.solar[slot]) * this.factor('solar', slot, true)));
    const win = Math.max(0, floorEps((a.fleet.wind[slot] - acc.wind[slot]) * this.factor('wind', slot, true)));
    if (taken < sol) return 'solar';
    if (taken < sol + win) return 'wind';
    return 'gas';
  }

  sellableExcludingListed(a, s) {
    if (a.role === 'HOUSEHOLD') return a.soc - this.L.listings.filter((l) => l.sellerId === a.id).length;
    return this.renewSpare(a, s) + this.gasSpare(a, s) - this.listedBy(a.id, s);
  }

  prebuy(a, slot) {
    if (this.phase !== 'INTRADAY' || a.role !== 'GUARDIAN') return 'Not now';
    const g = this.L.guardian;
    slot = clamp(int(slot), 0, 3);
    if (g.reserve[slot] >= 2) return 'Max 2 reserve bricks per slot';
    g.reserve[slot]++;
    this.L.stats.reservePre++;
    g.spent += RESERVE_PRE;
    g.ledger.reserve -= RESERVE_PRE;
    this.log('🛡️', g.name, `pre-booked backup reserve for ${SLOT_NAMES[slot]} (€${RESERVE_PRE})`, 'info', { kind: 'reserve', slot, amount: RESERVE_PRE });
    return null;
  }

  // ───────────────────────── GOPACS (grid congestion) ─────────────────────────
  openGopacs() {
    const L = this.L;
    if (!L.guardian.human) {
      L.guardian.bounty = 80;
    }
    const slots = [];
    let total = 0;
    for (let s = 0; s < 4; s++) {
      let ex = 0; // net export of region E (+ = flows East->West)
      for (const p of L.prod) if (p.region === 'E') ex += this.accTotal(p, s);
      for (const h of L.hh) if (h.region === 'E') ex -= this.loadOf(h, s);
      // imports are delivered in the West
      const overload = Math.max(0, Math.abs(ex) - L.cap);
      total += overload;
      slots.push({ flow: ex, overload, exporter: ex >= 0 ? 'E' : 'W', sponge: 0, inject: 0, relief: 0 });
    }
    L.gop = { slots, total, bounty: L.guardian.bounty };
    for (let s = 0; s < 4; s++)
      if (slots[s].overload > 0)
        this.log('🔥', 'DSO', `${SLOT_ICONS[s]} ${SLOT_NAMES[s]}: cable carries ${Math.abs(slots[s].flow)} of max ${L.cap} bricks - OVERLOAD!`, 'bad', { kind: 'info', slot: s, amount: slots[s].overload });
  }

  setBounty(a, v) {
    if (a.role !== 'GUARDIAN') return 'Not now';
    this.L.guardian.bounty = clamp(Math.round(int(v, 60) / 10) * 10, 10, 150);
    if (this.L.gop) this.L.gop.bounty = this.L.guardian.bounty;
    return null;
  }

  gopCapFor(a, s) {
    const L = this.L;
    const g = L.gop.slots[s];
    if (g.overload <= 0) return { side: null, cap: 0 };
    const side = a.region === g.exporter ? 'sponge' : 'inject';
    let cap;
    if (a.role === 'PRODUCER') {
      if (side === 'sponge') {
        const acc = L.da.acc[a.id];
        cap = acc.solar[s] + acc.wind[s] - a.spongeUsed[s];
      } else {
        cap = this.gasSpare(a, s);
      }
    } else {
      cap = side === 'sponge' ? SOC_CAP - a.soc : a.soc;
    }
    const limit = g[side] >= g.overload ? 0 : g.overload - g[side];
    return { side, cap: Math.max(0, Math.min(cap, limit)) };
  }

  gop(a, s) {
    if (this.phase !== 'GOPACS') return 'GOPACS trading is closed';
    if (a.role !== 'PRODUCER' && a.role !== 'HOUSEHOLD') return 'Only flexible assets can help';
    s = clamp(int(s), 0, 3);
    const { side, cap } = this.gopCapFor(a, s);
    if (!side || cap < 1) return 'Nothing you can do here (or the other side is already full)';
    const L = this.L;
    const g = L.gop.slots[s];
    g[side]++;
    g.relief = Math.min(g.sponge, g.inject, g.overload);
    const bounty = L.gop.bounty;
    L.stats.bountyPaid += bounty;
    a.ledger.bounty += bounty;
    L.guardian.spent += bounty;
    L.guardian.ledger.bounty -= bounty;
    if (a.role === 'PRODUCER') {
      if (side === 'sponge') a.spongeUsed[s]++;
      else {
        a.injectUsed[s]++;
        a.ledger.fuel -= GAS_FUEL;
      }
    } else if (side === 'sponge') a.soc = Math.min(SOC_CAP, a.soc + 1);
    else a.soc = Math.max(0, a.soc - 1);
    this.log(side === 'sponge' ? '🧽' : '💉', a.name, `${side === 'sponge' ? 'soaked up' : 'injected'} 1 brick (${SLOT_NAMES[s]}, ${a.region === 'E' ? 'East' : 'West'}) for a €${bounty} bounty`, 'good', { kind: side === 'sponge' ? 'gop-sponge' : 'gop-inject', slot: s, amount: bounty });
    return null;
  }

  finishGopacs() {
    const L = this.L;
    if (!L.gop || L.gop.finished) return;
    // Bot aggregators respond to the bounty at the deadline: <50 nobody, 50-79 half, 80+ everything.
    const b = L.gop.bounty;
    for (const g of L.gop.slots) {
      const remaining = g.overload - g.relief;
      if (remaining <= 0) continue;
      const n = b >= 80 ? remaining : b >= 50 ? Math.ceil(remaining / 2) : 0;
      if (n > 0) {
        g.relief += n;
        g.botRelief = n;
        L.stats.bountyPaid += 2 * n * b;
        L.guardian.spent += 2 * n * b;
        L.guardian.ledger.bounty -= 2 * n * b;
      }
    }
    // Whatever is left: the pipe trips and exporting producers lose bricks.
    for (let s = 0; s < 4; s++) {
      const g = L.gop.slots[s];
      const left = g.overload - g.relief;
      if (left > 0) {
        const exp = L.prod.filter((p) => p.region === g.exporter && this.accTotal(p, s) > 0);
        const split = allocate(exp.map((p) => ({ key: p.id, units: this.accTotal(p, s) })), left);
        for (const p of exp) p.cut[s] += split[p.id] || 0;
        L.guardian.bursts += left;
        L.guardian.ledger.penalty -= left * 50;
        g.burst = left;
        this.log('💥', 'DSO', `${SLOT_NAMES[s]}: the cable tripped! ${left} brick(s) were cut off.`, 'bad', { kind: 'info', slot: s, amount: left });
      } else if (g.overload > 0) {
        this.log('✅', 'DSO', `${SLOT_NAMES[s]}: congestion solved (${g.relief} brick(s) paired up and shifted).`, 'good', { kind: 'gop-pair', slot: s, amount: g.relief });
      }
    }
    L.gop.finished = true;
  }

  // ───────────────────────── LIVE (imbalance) ─────────────────────────
  hzOf(res) {
    return clamp(50 + (HZ_PER_BRICK * res) / this.L.Hc, 49.2, 50.8);
  }

  liveRule(key) {
    return this.level === 2 && !!(this.L.liveRules && this.L.liveRules[key]);
  }

  livePay(res, up, slot) {
    if (!this.liveRule('l2Scarcity')) return up ? this.L.da.price[slot] + PRESS : DOWN_PAY;
    const deviation = Math.abs(this.hzOf(res) - 50);
    const scarcity = deviation >= 0.35 - 1e-9 ? 160 : deviation >= HZ_WARN - 1e-9 ? 90 : 40;
    return scarcity + (up ? this.L.da.price[slot] : 0);
  }

  liveIntent(a, intent) {
    const lv = this.L.live;
    if (!this.liveRule('l2Overshoot') || !intent) {
      if (Math.abs(lv.res) < 1) return { error: 'The grid is already balanced!' };
      return { up: lv.res < 0 };
    }
    if (!Number.isInteger(intent.slot) || intent.slot !== lv.slot || !Number.isInteger(intent.revision) || !['up', 'down'].includes(intent.direction)) return { error: 'That live action is out of date' };
    const snapshot = lv.snapshots.get(intent.revision);
    if (!snapshot || snapshot.res === 0 || (snapshot.res < 0) !== (intent.direction === 'up') || (snapshot.invalidatedAt && Date.now() - snapshot.invalidatedAt > 1000)) return { error: 'That live action is out of date' };
    if (snapshot.usedBy.has(a.id)) return { error: 'That live action was already used' };
    return { up: intent.direction === 'up', snapshot };
  }

  recordLiveAction(snapshot, actor) {
    const lv = this.L.live;
    if (snapshot) snapshot.usedBy.add(actor.id);
    lv.snapshots.get(lv.revision).invalidatedAt = Date.now();
    lv.revision++;
    lv.snapshots.set(lv.revision, { res: lv.res, invalidatedAt: 0, usedBy: new Set() });
    if (lv.snapshots.size > 128) lv.snapshots.delete(lv.snapshots.keys().next().value);
  }

  startSlot(s, now) {
    const L = this.L;
    L.dispatchResults.clear();
    // reveal unknown events landing in this slot
    for (const e of L.events)
      if (e.slot === s && !e.revealed) {
        e.revealed = true;
        this.log(e.icon, 'Weather', `${e.label}! (${SLOT_NAMES[s]})`, 'warn', { kind: 'weather', slot: s });
      }
    let res = 0;
    for (const p of L.prod) res += this.pos(p, s);
    if (this.level === 2) for (const h of L.hh) res -= h.liveShift[s];
    if (L.gop) res += L.gop.slots[s].inject - L.gop.slots[s].sponge;
    const gd = L.guardian;
    L.live = {
      slot: s,
      active: true,
      res,
      startRes: res,
      assistUp: 0,
      assistDown: 0,
      reserveUsedNow: 0,
      started: now,
      end: now + (this.level === 2 ? (s === 1 && res === 0 ? 8 : Math.max(30, this.settings.liveSlotSec)) * 1000 : Math.abs(res) >= 1 ? this.settings.liveSlotSec * 1000 : 4000),
      botDone: false,
      history: [],
      revision: 0,
      snapshots: new Map([[0, { res, invalidatedAt: 0, usedBy: new Set() }]]),
      dispatch: null,
    };
    this.deadline = L.live.end;
    if (Math.abs(res) >= 1) this.log(res < 0 ? '🔻' : '🔺', 'Grid desk', `${SLOT_NAMES[s]}: grid is ${res < 0 ? 'SHORT' : 'LONG'} by ${Math.abs(res)} brick(s) - ${this.hzOf(res).toFixed(2)} Hz`, 'bad', { kind: 'info', slot: s, amount: Math.abs(res) });
    else this.log('🟢', 'Grid desk', `${SLOT_NAMES[s]}: the grid is in balance (50.00 Hz).`, 'good', { kind: 'info', slot: s, amount: 0 });
    void gd;
  }

  reserveMax(s) {
    return Math.max(1, Math.ceil(this.L.Hc * 1.5));
  }

  queueLiveAction(a, kind, intent, now = Date.now()) {
    const lv = this.L && this.L.live;
    if (this.phase !== 'LIVE' || !lv || !lv.active) return 'Not now';
    if (this.paused) return 'The game is paused';
    if (!this.liveRule('l2Overshoot')) {
      if (kind === 'assist') return this.assist(a, intent);
      if (kind === 'shift') return this.shiftLiveLoad(a, intent);
      if (kind === 'evening') return this.useEveningBattery(a);
      if (kind === 'reserve') return this.reserve(a);
      return 'Unknown live action';
    }
    if (now >= lv.end) return 'This slot has ended';
    if (lv.dispatch && now >= lv.dispatch.end) return 'The dispatch wave is closing; try again';
    if (lv.dispatch && lv.dispatch.actions.some((action) => action.actor === a.id)) return 'Your action is already queued';
    let order;
    if (kind === 'assist' || kind === 'shift') {
      if (kind === 'assist' && !['HOUSEHOLD', 'PRODUCER'].includes(a.role)) return 'Only flexible assets can help';
      order = this.liveIntent(a, intent);
      if (order.error) return order.error;
      if (kind === 'shift' && !this.liveLoadOptions(a, order.up).length) return 'No flexible load can be moved safely';
      if (kind === 'assist' && a.role === 'PRODUCER' && (order.up ? this.gasSpare(a, lv.slot) < 1 : Math.max(0, this.pos(a, lv.slot)) - a.downUsed[lv.slot] < 1)) return order.up ? 'No committed spare gas left' : 'You have no surplus to curtail';
      if (kind === 'assist' && a.role === 'HOUSEHOLD' && (order.up ? a.soc < 1 : a.soc >= SOC_CAP || householdPlan(a.liveSched).grid[lv.slot] + a.liveBattery[lv.slot] >= FUSE_MAX)) return order.up ? 'Your battery is empty' : 'No battery or fuse capacity to charge';
    } else if (kind === 'evening') {
      if (!this.liveRule('l2Evening') || lv.slot !== 3 || a.role !== 'HOUSEHOLD') return 'Not now';
      if (a.soc < 1 || householdPlan(a.liveSched).grid[3] + a.liveBattery[3] < 1) return 'No battery or evening load available';
    } else if (kind === 'reserve') {
      if (a.role !== 'GUARDIAN') return 'Only the Grid Guardian can activate reserves';
      if (lv.res === 0) return 'The grid is already balanced!';
      if (this.liveRule('l2Reserve') ? sum(this.L.guardian.reserveUsed) >= 2 : this.L.guardian.reserveUsed[lv.slot] >= this.reserveMax(lv.slot)) return 'Reserve capacity is used up';
      order = { up: lv.res < 0 };
    } else return 'Unknown live action';
    if (!lv.dispatch) {
      lv.dispatch = { end: now + 2500, actions: [] };
      if (lv.end < lv.dispatch.end) {
        lv.end = lv.dispatch.end;
        this.deadline = lv.end;
      }
    }
    this.L.dispatchResults.delete(a.id);
    const snapshotIntent = order && (kind === 'assist' || kind === 'shift')
      ? { slot: lv.slot, revision: order.snapshot ? intent.revision : lv.revision, direction: order.up ? 'up' : 'down' }
      : null;
    lv.dispatch.actions.push({ actor: a.id, kind, intent: snapshotIntent, up: order && order.up });
    this.touch();
    return null;
  }

  settleDispatch() {
    const lv = this.L.live;
    const wave = lv.dispatch;
    if (!wave) return;
    lv.dispatch = null;
    for (const action of wave.actions) {
      const a = this.L.actors.get(action.actor);
      if (!a) continue;
      const before = lv.res;
      let err;
      if (action.kind === 'assist') err = this.assist(a, action.intent);
      else if (action.kind === 'shift') err = this.shiftLiveLoad(a, action.intent);
      else if (action.kind === 'evening') err = this.useEveningBattery(a);
      else err = this.reserve(a, action.up);
      if (err) {
        this.L.dispatchResults.set(a.id, { text: `Dispatch failed: ${err}`, error: true });
        this.log('⚠️', a.name, `dispatch failed: ${err}`, 'warn', { kind: 'info', slot: lv.slot });
      } else {
        const overshoot = (action.kind === 'assist' || action.kind === 'shift') && Math.abs(lv.res) > Math.abs(before);
        this.L.dispatchResults.set(a.id, { text: overshoot ? 'OVERSHOOT! No balancing payout; your resource was used.' : 'Your dispatch action was applied.', error: overshoot });
        if (overshoot) this.L.drama.overshoots.push({ name: a.name, role: a.role, slot: lv.slot, kind: action.kind, fuel: a.role === 'PRODUCER' && action.up ? GAS_FUEL : 0 });
      }
    }
    this.touch();
  }

  assist(a, intent) {
    const L = this.L;
    if (this.phase !== 'LIVE' || !L.live.active) return 'Not now';
    if (this.level === 2 && this.paused) return 'The game is paused';
    if (a.role !== 'PRODUCER' && a.role !== 'HOUSEHOLD') return 'Only flexible assets can help';
    const lv = L.live;
    const s = lv.slot;
    const order = this.liveIntent(a, intent);
    if (order.error) return order.error;
    const up = order.up;
    const pay = Math.abs(lv.res + (up ? 1 : -1)) < Math.abs(lv.res) ? this.livePay(lv.res, up, s) : 0;
    if (a.role === 'PRODUCER') {
      if (up) {
        if (this.gasSpare(a, s) < 1) return 'No committed spare gas left';
        a.rampUsed[s]++;
        a.ledger.fuel -= GAS_FUEL;
        a.ledger.regulation += pay;
        lv.res += 1;
        lv.assistUp++;
        L.stats.assistUp++;
        if (pay) L.stats.helperIds[a.id] = 1;
        this.log('🔥', a.name, `ramped up gas: +1 brick (earns €${pay})`, 'good', { kind: 'assist-up', slot: s, amount: pay });
      } else {
        const room = Math.max(0, this.pos(a, s)) - a.downUsed[s];
        if (room < 1) return 'You have no surplus to curtail';
        a.downUsed[s]++;
        a.ledger.regulation += pay;
        lv.res -= 1;
        lv.assistDown++;
        L.stats.assistDown++;
        if (pay) L.stats.helperIds[a.id] = 1;
        this.log('✂️', a.name, `curtailed 1 surplus brick (earns €${pay})`, 'good', { kind: 'assist-down', slot: s, amount: pay });
      }
    } else {
      if (up) {
        if (a.soc < 1) return 'Your battery is empty';
        a.soc -= 1;
        a.ledger.regulation += pay;
        lv.res += 1;
        lv.assistUp++;
        L.stats.assistUp++;
        if (pay) L.stats.helperIds[a.id] = 1;
        this.log('🔋', a.name, `discharged the home battery: +1 brick (earns €${pay})`, 'good', { kind: 'assist-up', slot: s, amount: pay });
      } else {
        if (a.soc >= SOC_CAP) return 'Your battery is full';
        if (this.level === 2 && householdPlan(a.liveSched).grid[s] + a.liveBattery[s] >= FUSE_MAX) return 'No fuse capacity to charge the battery';
        a.soc += 1;
        if (this.level === 2) a.liveBattery[s]++;
        a.ledger.regulation += pay;
        lv.res -= 1;
        lv.assistDown++;
        L.stats.assistDown++;
        if (pay) L.stats.helperIds[a.id] = 1;
        this.log('🔌', a.name, `charged the home battery: -1 brick (earns €${pay})`, 'good', { kind: 'assist-down', slot: s, amount: pay });
      }
    }
    if (this.level === 2 && pay) a.liveHelp++;
    this.recordLiveAction(order.snapshot, a);
    this.afterLiveAction(Date.now());
    return null;
  }

  /** Move one flexible appliance between the current and a future slot. */
  liveLoadOptions(a, up = null) {
    const lv = this.L.live;
    if (this.level !== 2 || this.phase !== 'LIVE' || !lv || !lv.active || a.role !== 'HOUSEHOLD' || (up === null && Math.abs(lv.res) < 1)) return [];
    if (up === null) up = lv.res < 0;
    const now = lv.slot;
    const options = [];
    for (let future = now + 1; future < 4; future++) {
      const from = up ? now : future;
      const to = up ? future : now;
      for (const [kind, index] of [['ev', 0], ['ev', 1], ['laundry', 0]]) {
        const sched = structuredClone(a.liveSched);
        if ((kind === 'ev' ? sched.ev[index] : sched.laundry) !== from) continue;
        if (kind === 'ev') sched.ev[index] = to;
        else sched.laundry = to;
        const plan = householdPlan(sched);
        if (plan.shed.some(Boolean) || plan.blocked.some(Boolean) || plan.grid[now] + a.liveBattery[now] > FUSE_MAX) continue;
        options.push({ from, to, kind, index, sched });
      }
    }
    return options;
  }

  shiftLiveLoad(a, intent) {
    if (this.paused) return 'The game is paused';
    if (this.phase !== 'LIVE' || !this.L.live || !this.L.live.active) return 'Not now';
    if (!intent && Math.abs(this.L.live.res) < 1) return 'No flexible load can be moved safely';
    const order = this.liveIntent(a, intent);
    if (order.error) return order.error;
    const option = this.liveLoadOptions(a, order.up)[0];
    if (!option) return 'No flexible load can be moved safely';
    const { from, to, kind, sched } = option;
    const lv = this.L.live;
    const up = order.up;
    const pay = Math.abs(lv.res + (up ? 1 : -1)) < Math.abs(lv.res) ? this.livePay(lv.res, up, lv.slot) : 0;
    a.liveSched = sched;
    a.liveShift[from]--;
    a.liveShift[to]++;
    lv.res += up ? 1 : -1;
    a.ledger.regulation += pay + this.L.da.price[from] - this.L.da.price[to];
    if (up) { lv.assistUp++; this.L.stats.assistUp++; }
    else { lv.assistDown++; this.L.stats.assistDown++; }
    if (pay) {
      this.L.stats.helperIds[a.id] = 1;
      a.liveHelp++;
    }
    this.log('🔄', a.name, `moved ${kind === 'ev' ? 'EV charging' : 'laundry'} from ${SLOT_NAMES[from]} to ${SLOT_NAMES[to]} (earns €${pay} balancing pay)`, 'good', { kind: up ? 'assist-up' : 'assist-down', slot: lv.slot, amount: pay });
    this.recordLiveAction(order.snapshot, a);
    this.afterLiveAction(Date.now());
    return null;
  }

  useEveningBattery(a) {
    const lv = this.L.live;
    if (!this.liveRule('l2Evening') || this.phase !== 'LIVE' || !lv || !lv.active || lv.slot !== 3 || a.role !== 'HOUSEHOLD') return 'Not now';
    if (this.paused) return 'The game is paused';
    if (a.soc < 1 || householdPlan(a.liveSched).grid[3] + a.liveBattery[3] < 1) return 'No battery or evening load available';
    const helps = lv.res < 0;
    a.soc--;
    a.liveBattery[3]--;
    a.ledger.da += this.L.da.price[3];
    lv.res++;
    this.L.drama.evening.push({ name: a.name, saving: this.L.da.price[3] });
    if (helps) {
      lv.assistUp++;
      this.L.stats.assistUp++;
      this.L.stats.helperIds[a.id] = 1;
      a.liveHelp++;
    }
    this.log('🏠', a.name, `used a battery brick at home, saving €${this.L.da.price[3]} on the evening bill`, 'info', { kind: helps ? 'assist-up' : 'info', slot: 3, amount: this.L.da.price[3] });
    this.recordLiveAction();
    this.afterLiveAction(Date.now());
    return null;
  }

  reserve(a, waveUp = null) {
    const L = this.L;
    if (this.phase !== 'LIVE' || !L.live.active) return 'Not now';
    if (this.level === 2 && this.paused) return 'The game is paused';
    if (a.role !== 'GUARDIAN') return 'Only the Grid Guardian can activate reserves';
    const lv = L.live;
    const s = lv.slot;
    const g = L.guardian;
    if (waveUp === null && Math.abs(lv.res) < 1) return 'The grid is already balanced!';
    if (this.liveRule('l2Reserve') ? sum(g.reserveUsed) >= 2 : g.reserveUsed[s] >= this.reserveMax(s)) return 'Reserve capacity is used up';
    let cost = RESERVE_LIVE;
    if (g.reserve[s] > 0) {
      g.reserve[s]--;
      cost = 0; // pre-booked, already paid
      L.stats.reserveBooked++;
    } else L.stats.reserveLive++;
    g.reserveUsed[s]++;
    g.spent += cost;
    if (this.liveRule('l2Reserve')) {
      const actors = [...L.actors.values()];
      const each = Math.floor(cost / actors.length);
      const remainder = cost % actors.length;
      actors.forEach((actor, index) => { actor.ledger.sharedReserve -= each + (index < remainder ? 1 : 0); });
    } else g.ledger.reserve -= cost;
    const up = waveUp === null ? lv.res < 0 : waveUp;
    lv.res += up ? 1 : -1;
    lv.reserveUsedNow++;
    this.log('🚀', a.name, `activated backup reserve (${cost ? '€' + cost : 'pre-booked'})`, 'good', { kind: 'reserve', slot: s, amount: cost, direction: up ? 'up' : 'down' });
    this.recordLiveAction();
    this.afterLiveAction(Date.now());
    return null;
  }

  afterLiveAction(now) {
    const lv = this.L.live;
    if (Math.abs(lv.res) < 1 && lv.startRes !== 0) {
      if (this.level !== 2) lv.end = Math.min(lv.end, now + 2500);
      this.deadline = lv.end;
      this.log('🟢', 'Grid desk', '50.00 Hz restored!', 'good', { kind: 'restore', slot: lv.slot });
    }
    this.touch();
  }

  /** Bot Intraday activity: list spare bricks, buy holes, and pre-book reserves. */
  botIntradayTick(now) {
    const L = this.L;
    if (L.botIntradayDone || !this.deadline) return;
    const totalMs = Math.max(1000, this.settings.intradaySec * 1000);
    const prog = (now - this.phaseStarted) / totalMs;
    if (prog < 0.45) return;
    L.botIntradayDone = true;

    const holes = this.holesNow();
    // 1) Bot households list spare battery bricks on slots with holes
    for (const h of L.hh) {
      if (h.human) continue;
      for (let s = 0; s < 4; s++) {
        if (holes[s] > 0 && this.sellable(h, s) > 0) {
          this.list(h, s, 95);
          break;
        }
      }
    }
    // 2) Bot producers list spare capacity on slots with holes
    for (const p of L.prod) {
      if (p.human) continue;
      for (let s = 0; s < 4; s++) {
        if (holes[s] > 0 && this.sellable(p, s) > 0) {
          const isRenew = this.renewSpare(p, s) > 0;
          const ask = isRenew ? 65 : 105;
          this.list(p, s, ask);
        }
      }
    }
    // 3) Bot producers with holes buy cheapest listings below imbalance penalty
    for (const p of L.prod) {
      if (p.human) continue;
      for (let s = 0; s < 4; s++) {
        let guard = 0;
        while (this.holes(p, s) > 0 && guard++ < 10) {
          const maxPay = L.da.price[s] + PRESS - 5;
          const cands = L.listings.filter((l) => l.slot === s && l.sellerId !== p.id && l.price <= maxPay).sort((a, b) => a.price - b.price);
          if (!cands.length) break;
          if (this.buy(p, cands[0].id) !== null) break;
          break;
        }
      }
    }
    // 4) Bot Guardian pre-books reserve on known bad radar slots
    if (!L.guardian.human) {
      for (const e of L.events) {
        if (e.known && e.factor < 1 && L.guardian.reserve[e.slot] < 1) {
          this.prebuy(L.guardian, e.slot);
        }
      }
    }
    this.touch();
  }

  /** Bot Live activity: CPU households and producers assist to keep 50 Hz steady. */
  botLiveTick(now) {
    const L = this.L;
    const lv = L.live;
    if (!lv || !lv.active || lv.botAssistDone) return;
    const prog = (now - lv.started) / (lv.end - lv.started || 1);
    if (prog < 0.42) return;
    lv.botAssistDone = true;
    for (const a of [...L.prod, ...L.hh]) {
      if (a.human) continue;
      if (Math.abs(lv.res) < 1) break;
      this.assist(a);
    }
  }

  /** Bot Guardian fires reserves partway through the slot. */
  botGuardianTick(now) {
    const L = this.L;
    const lv = L.live;
    if (!lv || !lv.active || lv.botDone) return;
    const hasCpuCo = L.coGuardians && L.coGuardians.some((g) => !g.human);
    if (L.guardian.human && !hasCpuCo) return;
    const baseThreshold = 0.45;
    const progress = (now - lv.started) / (lv.end - lv.started || 1);
    if (progress < (L.guardian.human ? Math.max(0.65, baseThreshold) : baseThreshold)) return;
    lv.botDone = true;
    let guard = 0;
    while (Math.abs(lv.res) >= 1 && guard++ < 20) {
      if (this.liveRule('l2Reserve') && Math.abs(this.hzOf(lv.res) - 50) < HZ_BLACKOUT - 1e-9) break;
      if (this.reserve(L.guardian) !== null) break;
    }
  }

  endSlot(now) {
    const L = this.L;
    const lv = L.live;
    if (!lv || !lv.active) return;
    const s = lv.slot;
    const price = L.da.price[s];
    lv.active = false;
    const hz = this.hzOf(lv.res);
    const dev = Math.abs(hz - 50);
    const fees = [];
    for (const p of L.prod) {
      const pos = this.pos(p, s);
      if (pos < 0) {
        const fee = -pos * (price + PRESS);
        p.ledger.imbalance -= fee;
        fees.push({ id: p.id, name: p.name, fee: -fee });
      } else if (pos > 0) {
        const pay = pos * Math.max(0, price - LONG_DISCOUNT);
        p.ledger.imbalance += pay;
        fees.push({ id: p.id, name: p.name, fee: pay });
        if (this.liveRule('l2Evening') && s === 0) {
          const fee = Math.max(0, pos - p.downUsed[s]) * DOWN_PAY;
          p.ledger.imbalance -= fee;
          if (fee) fees.push({ id: p.id, name: p.name, fee: -fee });
        }
      }
    }
    const blackout = dev >= HZ_BLACKOUT - 1e-9;
    const g = L.guardian;
    g.worstDev = Math.max(g.worstDev, dev);
    if (blackout) {
      g.blackouts++;
      for (const a of L.actors.values()) if (!a.co) a.ledger.penalty -= BLACKOUT_FINE;
      this.log('🌑', 'Grid desk', `${SLOT_NAMES[s]}: BLACKOUT at ${hz.toFixed(2)} Hz! Everybody pays a €${BLACKOUT_FINE} fine.`, 'bad', { kind: 'blackout', slot: s, amount: BLACKOUT_FINE });
    } else if (lv.startRes !== 0) {
      this.log('✅', 'Grid desk', `${SLOT_NAMES[s]} settled at ${hz.toFixed(2)} Hz.`, 'good', { kind: 'info', slot: s });
    }
    L.slotLog.push({ slot: s, startRes: lv.startRes, endRes: lv.res, hz, blackout, assistUp: lv.assistUp, assistDown: lv.assistDown, reserve: lv.reserveUsedNow, fees });
  }

  // ───────────────────────── results ─────────────────────────
  netOf(a) {
    return Object.values(a.ledger).reduce((x, y) => x + y, 0);
  }

  computeResults() {
    const L = this.L;
    // standby cost for committed-but-unused gas
    for (const p of L.prod) {
      let waste = 0;
      for (let s = 0; s < 4; s++) {
        const a = L.da.acc[p.id];
        waste += Math.max(0, p.gas[s] - a.gas[s] - p.soldGas[s] - p.rampUsed[s] - p.injectUsed[s]);
      }
      p.wasted = waste;
      p.ledger.standby -= waste * STANDBY;
      L.stats.idleGas += waste;
      L.stats.standbyCost += waste * STANDBY;
    }
    const price = L.da.price;
    const peak = L.da.peakSlot;
    const maxPrice = Math.max(...price);
    const results = {};
    const gdBlack = L.guardian.blackouts;

    for (const h of L.hh) {
      const naive = sum(price.map((pr, s) => pr * (1 + NAIVE.ev.filter((x) => x === s).length + (NAIVE.laundry === s ? 1 : 0))));
      const bill = -h.ledger.da;
      const savedPct = naive > 0 ? Math.round(((naive - bill) / naive) * 100) : 100;
      const stars = this.level === 2
        ? Number(gdBlack === 0) + Number(h.liveHelp > 0) + Number(gdBlack === 0 && h.liveHelp > 0)
        : savedPct >= 60 ? 3 : savedPct >= 30 ? 2 : savedPct >= 10 ? 1 : 0;
      const plan = householdPlan(h.sched);
      const fuseTrips = h.fuseTrips || 0;
      const charges = plan.bat.filter((x) => x > 0).length;
      const uses = plan.bat.filter((x) => x < 0).length;
      const idleBill = sum(price.map((pr, s) => pr * (plan.grid[s] - plan.bat[s]))); // what the same day would have cost with the battery idle
      const gain = idleBill - bill;
      const notes = this.level === 2
        ? [`Live help actions: ${h.liveHelp}`, `Blackouts: ${gdBlack}`, `Your bill: €${bill}`]
        : [`Naive habit bill: €${naive}`, `Your bill: €${bill}`, `Saved ${savedPct}%`];
      if (this.level !== 2) {
        if (charges || uses) notes.push(`Battery: charged ${charges}x, used ${uses}x (${gain >= 0 ? 'saved' : 'cost'} €${Math.abs(gain)} compared with leaving it idle)`);
        else notes.push('Battery: left idle');
      }
      if (fuseTrips) notes.push(`Fuse trips: ${fuseTrips} - overloaded changes were cancelled`);
      if (h.autoAllocated) {
        const parts = h.autoAllocated.ev.map(({ slot }) => `EV: ${SLOT_NAMES[slot]}`);
        if (h.autoAllocated.laundry !== null) parts.push(`Laundry: ${SLOT_NAMES[h.autoAllocated.laundry]}`);
        notes.push(`Automatically allocated: ${parts.join(', ')}`);
      }
      if (this.liveRule('l2Reserve')) notes.push(`Shared reserve cost: €${-h.ledger.sharedReserve}`);
      results[h.id] = { net: this.netOf(h), stars, headline: this.level === 2 ? (h.liveHelp ? 'You helped balance the grid!' : 'Ready to help the grid next time') : `You saved ${savedPct}% on your energy bill`, notes, kpi: savedPct, fuseTrips };
    }
    for (const p of L.prod) {
      const imports = sum(L.da.stacks.map((st) => st.import));
      const fees = -Math.min(0, p.ledger.imbalance);
      const rev = Math.max(1, p.ledger.da);
      let stars = 0;
      if (imports === 0) stars = 1;
      if (stars >= 1 && p.wasted <= 2) stars = 2;
      if (stars >= 2 && (this.level === 1 ? this.netOf(p) > 0 : fees <= rev * 0.05)) stars = 3;
      const notes = [`Imports needed: ${imports}`, `Idle standby gas: ${p.wasted} brick(s)`, `Imbalance fees: €${fees}`];
      if (this.level === 2) {
        stars = Number(gdBlack === 0) + Number(p.liveHelp > 0) + Number(gdBlack === 0 && p.liveHelp > 0);
        notes.unshift(`Live help actions: ${p.liveHelp}`, `Blackouts: ${gdBlack}`);
      }
      if (this.liveRule('l2Reserve')) notes.push(`Shared reserve cost: €${-p.ledger.sharedReserve}`);
      results[p.id] = { net: this.netOf(p), stars, headline: this.level === 2 ? (p.liveHelp ? 'You helped balance the grid!' : 'Ready to help the grid next time') : stars === 3 ? 'Reliable and profitable!' : 'Keep the lights on and your costs low', notes, kpi: this.netOf(p) };
    }
    if (!(this.level === 1 && this.settings.disableL1Guardian)) {
      const g = L.guardian;
      let stars = 0;
      const notes = [];
      if (this.level === 1) {
        const ok = g.predict !== null && price[g.predict] === maxPrice;
        stars = g.predict === null ? 0 : ok ? 3 : 1;
        notes.push(g.predict === null ? 'No prediction made' : `You predicted ${SLOT_NAMES[g.predict]} - the peak price was in ${SLOT_NAMES[peak]}`);
      } else {
        const stable = L.slotLog.every((x) => Math.abs(x.hz - 50) <= HZ_WARN + 1e-9);
        if (gdBlack === 0) stars = 1;
        if (stars >= 1 && stable) stars = 2;
        if (stars >= 2 && g.bursts === 0 && g.spent <= 450) stars = 3;
        notes.push(`Blackouts: ${gdBlack}`, `Worst frequency deviation: ${g.worstDev.toFixed(2)} Hz`, `Reserve + bounty spend: €${g.spent}`, `Cable trips: ${g.bursts}`);
        if (this.liveRule('l2Reserve')) notes.push(`Shared reserve cost: €${-g.ledger.sharedReserve}`);
      }
      results[g.id] = { net: this.netOf(g), stars, headline: stars === 3 ? 'The lights stayed on!' : 'Keep 50 Hz steady', notes, kpi: stars };
      for (const c of L.coGuardians) {
        const notes = this.liveRule('l2Reserve') ? results[g.id].notes.map((note) => note.startsWith('Shared reserve cost:') ? `Shared reserve cost: €${-c.ledger.sharedReserve}` : note) : results[g.id].notes;
        results[c.id] = { ...results[g.id], net: this.netOf(g) - g.ledger.sharedReserve + c.ledger.sharedReserve, notes };
      }
    }

    for (const [id, r] of Object.entries(results)) {
      const pl = this.players.get(id);
      if (!pl) continue;
      pl.banked = pl.banked || {};
      pl.total += r.net - (pl.banked[this.level] || 0); // replaying an already banked level (h:level jump) replaces its score, never adds it twice
      pl.banked[this.level] = r.net;
      pl.stars[this.level] = r.stars;
      pl.starsTotal = Object.values(pl.stars).reduce((x, y) => x + y, 0);
      pl.lastResult = { level: this.level, ...r };
    }
    L.results = results;
    this.log('🏆', 'Host', 'Day complete - results are in!', 'good', { kind: 'info' });
  }

  // ───────────────────────── tick ─────────────────────────
  tick(now = Date.now()) {
    if (this.paused || !this.L) return false;
    const L = this.L;
    let changed = false;
    if (this.phase === 'PLAN' || this.phase === 'INTRADAY' || this.phase === 'GOPACS') {
      if (this.phase === 'PLAN') {
        if (this.level !== 2) this.botPlanTick(now);
        if (this.deadline && now < this.deadline) L.planTimedOut = false;
        if (this.deadline && now >= this.deadline && !L.planTimedOut) {
          L.planTimedOut = true;
          changed = this.allocateMissingLoads() || changed;
        }
      }
      if (this.phase === 'INTRADAY') this.botIntradayTick(now);
      const hum = this.humanActors().filter((a) => !a.co);
      const allLocked = hum.length > 0 && hum.every((a) => a.locked);
      if (this.settings.auto && (allLocked || (this.deadline && now >= this.deadline))) {
        return this.advance(now);
      }
    } else if (this.phase === 'CLEARING') {
      if (this.settings.auto && this.deadline && now >= this.deadline) return this.advance(now);
    } else if (this.phase === 'LIVE') {
      const lv = L.live;
      if (lv && lv.active) {
        if (lv.dispatch && now >= lv.dispatch.end) this.settleDispatch();
        if (this.level !== 2) this.botLiveTick(now);
        if (!lv.dispatch) this.botGuardianTick(now);
        if (now >= lv.end) {
          this.endSlot(now);
          if (lv.slot < 3) this.startSlot(lv.slot + 1, now);
          else {
            // small pause on the last slot before results
            this.enterPhase('RESULTS', now);
          }
          changed = true;
        }
      }
    }
    if (changed) this.touch();
    return changed;
  }

  pause(v) {
    if (this.L == null) return;
    const now = Date.now();
    if (v && !this.paused) {
      this.paused = true;
      this.pausedLeft = this.deadline ? Math.max(0, this.deadline - now) : 0;
      if (this.L.live && this.L.live.dispatch) this.L.live.dispatch.pausedLeft = Math.max(0, this.L.live.dispatch.end - now);
    } else if (!v && this.paused) {
      this.paused = false;
      if (this.deadline) {
        this.deadline = now + this.pausedLeft;
        if (this.L.live && this.L.live.active) this.L.live.end = this.deadline;
      }
      if (this.L.live && this.L.live.dispatch) this.L.live.dispatch.end = now + this.L.live.dispatch.pausedLeft;
    }
    this.touch();
  }

  addTime(sec) {
    if (!this.deadline) return;
    this.deadline += sec * 1000;
    if (this.phase === 'LIVE' && this.L.live) {
      if (this.L.live.dispatch) this.deadline = Math.max(this.deadline, this.L.live.dispatch.end);
      this.L.live.end = this.deadline;
    }
    this.touch();
  }

  // ───────────────────────── views ─────────────────────────
  /** pub.stats: the per-level counters as plain numbers / number arrays (no ids, no names, nothing private). */
  statsView() {
    const L = this.L;
    const st = L.stats;
    const gs = L.gop ? L.gop.slots : [];
    return {
      level: this.level,
      hems: st.hems ? { ...st.hems } : null,
      habitDemand: st.habitDemand.slice(),
      habitPrice: st.habitPrice ? st.habitPrice.slice() : zeros(),
      evBySlot: st.evBySlot.slice(),
      laundryBySlot: st.laundryBySlot.slice(),
      batChargeBySlot: st.batChargeBySlot.slice(),
      batUseBySlot: st.batUseBySlot.slice(),
      shedFuses: st.shedFuses,
      fuseHomes: st.fuseHomes,
      imports: st.imports,
      idleGas: st.idleGas,
      standbyCost: st.standbyCost,
      offers: st.offers,
      trades: st.trades,
      tradesFlex: st.tradesFlex,
      tradeEur: st.tradeEur,
      holesOpen: st.holesOpen.slice(),
      holesClose: st.holesClose ? st.holesClose.slice() : null,
      assistUp: st.assistUp,
      assistDown: st.assistDown,
      helpers: Object.keys(st.helperIds).length,
      reservePre: st.reservePre,
      reserveBooked: st.reserveBooked,
      reserveLive: st.reserveLive,
      blackouts: L.guardian.blackouts,
      overload: L.gop ? L.gop.total : 0,
      pairs: sum(gs.map((g) => g.relief)),
      soaked: sum(gs.map((g) => g.sponge)),
      injected: sum(gs.map((g) => g.inject)),
      pipeTrips: L.guardian.bursts,
      bountyPaid: st.bountyPaid,
    };
  }

  publicView(now = Date.now()) {
    const L = this.L;
    const v = {
      code: this.code,
      phase: this.phase,
      level: this.level,
      levelName: LEVEL_NAMES[this.level] || '',
      replayLevel: this.replayLevel || null,
      phases: this.phasesForLevel(),
      deadline: this.paused ? null : this.deadline,
      pausedLeft: this.paused ? this.pausedLeft : null,
      paused: this.paused,
      serverNow: now,
      rules: { gasFuel: GAS_FUEL },
      settings: this.settings,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        connected: p.connected,
        pending: p.pending,
        locked: L && L.actors.get(p.id) ? !!L.actors.get(p.id).locked : false,
        total: Math.round(p.total),
        stars: p.starsTotal,
        starsByLevel: p.stars,
      })),
      ticker: this.ticker.slice(0, 25),
      hems: { price: 0, self: 0, trader: 0, manual: 0, total: 0 },
    };
    if (!L) return v;
    for (const h of L.hh) {
      v.hems[normHems(h.sched.hems) || 'manual']++;
      v.hems.total++;
    }
    const mk = L.da && L.da.final ? { demand: L.da.demand, price: L.da.price, stacks: L.da.stacks } : this.computeMarket();
    v.market = {
      final: !!(L.da && L.da.final),
      demand: mk.demand,
      price: mk.price,
      stacks: mk.stacks,
      renew: [0, 1, 2, 3].map((s) => this.renewFleet(s)),
      gasCommitted: [0, 1, 2, 3].map((s) => sum(L.prod.map((p) => p.gas[s]))),
      gasFleet: [0, 1, 2, 3].map((s) => sum(L.prod.map((p) => p.fleet.gas[s]))),
      gasNeed: mk.gasNeed || [0, 0, 0, 0].map((_, s) => Math.max(0, mk.demand[s] - this.renewFleet(s) - sum(L.prod.map((p) => p.gas[s])))),
    };
    if (L.da && L.da.final) v.holes = [0, 1, 2, 3].map((s) => sum(L.prod.map((p) => this.holes(p, s))));
    v.events = L.events.filter((e) => e.known || e.revealed).map((e) => ({ id: e.id, slot: e.slot, tech: e.tech, icon: e.icon, label: e.label, factor: e.factor, revealed: e.revealed }));
    v.counts = { hh: L.hh.length, prod: L.prod.length, bots: [...L.actors.values()].filter((a) => !a.human).length };
    if (this.level === 2) {
      v.marketRanks = [...L.actors.values()].map((a) => ({
        id: a.id, name: a.name, role: a.role, human: a.human,
        net: L.results && L.results[a.id] ? L.results[a.id].net : a.co ? this.netOf(L.guardian) - L.guardian.ledger.sharedReserve + a.ledger.sharedReserve : this.netOf(a),
      }));
    }
    v.cap = L.cap;
    v.listings = L.listings.map((l) => ({ id: l.id, slot: l.slot, price: l.price, seller: l.sellerName, sellerId: l.sellerId, tech: l.tech }));
    if (L.gop) v.gop = { slots: L.gop.slots, bounty: L.gop.bounty, total: L.gop.total, cap: L.cap };
    if (L.live) {
      const lv = L.live;
      v.live = {
        slot: lv.slot,
        active: lv.active,
        res: lv.res,
        startRes: lv.startRes,
        hz: lv.slot >= 0 ? this.hzOf(lv.res) : 50,
        end: lv.end,
        revision: lv.revision,
        helpPay: lv.res ? this.livePay(lv.res, lv.res < 0, lv.slot) : 0,
        reserveLeft: lv.slot >= 0 ? Math.max(0, this.liveRule('l2Reserve') ? 2 - sum(L.guardian.reserveUsed) : this.reserveMax(lv.slot) - L.guardian.reserveUsed[lv.slot]) : 0,
        dispatch: lv.dispatch ? { end: lv.dispatch.end, pausedLeft: this.paused ? lv.dispatch.pausedLeft : null } : null,
      };
    }
    v.slotLog = L.slotLog;
    v.stats = this.statsView();
    v.guardian = { name: L.guardian.name, human: L.guardian.human, spent: L.guardian.spent, blackouts: L.guardian.blackouts, bounty: L.guardian.bounty };
    if (this.phase === 'RESULTS' || this.phase === 'FINAL') {
      v.results = Object.fromEntries(Object.entries(L.results || {}).map(([k, r]) => [k, { ...r, name: (L.actors.get(k) || {}).name, role: (L.actors.get(k) || {}).role }]));
      if (this.level === 2) {
        const evening = L.drama.evening.slice().sort((a, b) => b.saving - a.saving)[0];
        const clash = L.drama.overshoots.slice().sort((a, b) => b.fuel - a.fuel)[0];
        const reserves = sum(L.guardian.reserveUsed);
        v.drama = [
          evening ? `${evening.name} used a battery at home and saved €${evening.saving} in Evening.` : 'No household used a battery at home in Evening.',
          clash ? `${clash.name} overshot in ${SLOT_NAMES[clash.slot]}: €0 balancing pay${clash.fuel ? ` and €${clash.fuel} fuel spent` : '; a resource was used'}.` : 'No unpaid overshoot was recorded.',
          this.liveRule('l2Reserve') ? `Guardian used ${reserves} shared backup brick(s); €${L.guardian.spent} was shared among players.` : `Guardian used ${reserves} backup brick(s), spending €${L.guardian.spent}.`,
        ];
      }
    }
    v.actors = [...L.actors.values()].map((a) => ({ id: a.id, name: a.name, role: a.role, human: a.human, region: a.region, locked: a.locked, co: !!a.co }));
    // host-side extras: per-actor snapshot of plans + recap so the facilitator can narrate and inspect player screens
    const daPrice = L.da ? L.da.price : mk.price;
    const daAcc = L.da ? L.da.acc : mk.acc;
    v.plans = {
      hh: L.hh.map((h) => {
        const plan = householdPlan(h.sched);
        const res = L.results && L.results[h.id];
        const naive = sum(daPrice.map((pr, s) => pr * (1 + NAIVE.ev.filter((x) => x === s).length + (NAIVE.laundry === s ? 1 : 0))));
        return {
          id: h.id, name: h.name, human: h.human, region: h.region, sched: h.sched, soc: h.soc,
          hems: normHems(h.sched.hems), bat: plan.bat, shed: plan.shed, fuseTrip: h.fuseTrip || null, fuseTrips: h.fuseTrips || 0, grid: h.fuseTrip ? zeros() : plan.grid,
          ledger: h.ledger, net: this.netOf(h), bill: -h.ledger.da, naive,
          stars: res ? res.stars : 0, headline: res ? res.headline : '', notes: res ? res.notes : [],
        };
      }),
      prod: L.prod.map((p) => {
        const res = L.results && L.results[p.id];
        return {
          id: p.id, name: p.name, human: p.human, region: p.region, gas: p.gas, fleet: p.fleet,
          acc: daAcc ? daAcc[p.id] : null, bought: p.bought, sold: p.sold, soldGas: p.soldGas, soldRenew: p.soldRenew,
          rampUsed: p.rampUsed, downUsed: p.downUsed, spongeUsed: p.spongeUsed, injectUsed: p.injectUsed, cut: p.cut,
          wasted: p.wasted || 0, ledger: p.ledger, net: this.netOf(p),
          stars: res ? res.stars : 0, headline: res ? res.headline : '', notes: res ? res.notes : [],
        };
      }),
      guardian: (() => {
        const g = L.guardian;
        const res = L.results && L.results[g.id];
        return {
          id: g.id, name: g.name, human: g.human, predict: g.predict, reserve: g.reserve, reserveUsed: g.reserveUsed,
          bounty: g.bounty, spent: g.spent, blackouts: g.blackouts, bursts: g.bursts, worstDev: g.worstDev,
          ledger: g.ledger, net: this.netOf(g),
          stars: res ? res.stars : 0, headline: res ? res.headline : '', notes: res ? res.notes : [],
        };
      })(),
    };
    if (this.phase === 'LIVE' && this.liveRule('l2Hidden')) {
      for (const h of v.plans.hh) delete h.soc;
      for (const p of v.plans.prod) {
        delete p.gas;
        p.fleet = { solar: p.fleet.solar, wind: p.fleet.wind };
        delete p.rampUsed;
      }
    }
    return v;
  }

  privateView(playerId) {
    const L = this.L;
    const p = this.players.get(playerId);
    if (!p) return null;
    const me = { id: p.id, name: p.name, role: p.role, total: Math.round(p.total), pending: p.pending, stars: p.starsTotal };
    if (!L) return me;
    const a = L.actors.get(playerId);
    if (!a) return me;
    me.region = a.region;
    me.locked = a.locked;
    me.soc = a.soc;
    me.ledger = a.ledger;
    me.net = this.netOf(a);
    me.co = !!a.co;
    if (this.level === 2) {
      me.dispatchQueued = !!(L.live && L.live.dispatch && L.live.dispatch.actions.some((action) => action.actor === a.id));
      me.dispatchResult = L.dispatchResults.get(a.id) || null;
      const actors = [...L.actors.values()];
      me.reserveShare = Math.floor(RESERVE_LIVE / actors.length) + (actors.findIndex((actor) => actor.id === a.id) < RESERVE_LIVE % actors.length ? 1 : 0);
    }
    const mk = L.da && L.da.final ? { price: L.da.price } : this.computeMarket();
    if (a.role === 'PRODUCER' && !(L.da && L.da.final)) {
      const ac = mk.acc[a.id];
      me.prov = { acc: ac, est: sum([0, 1, 2, 3].map((s) => (ac.solar[s] + ac.wind[s] + ac.gas[s]) * mk.price[s] - ac.wind[s] * COST.wind - ac.gas[s] * GAS_FUEL - Math.max(0, a.gas[s] - ac.gas[s]) * STANDBY)) };
    }
    if (a.role === 'HOUSEHOLD') {
      const plan = householdPlan(a.sched);
      me.sched = a.sched;
      me.autoAllocated = a.autoAllocated || null;
      me.plan = plan;
      me.fuseTrip = a.fuseTrip || null;
      if (a.fuseTrip) me.plan.grid = zeros();
      me.fuseMax = FUSE_MAX;
      me.loads = plan.grid.slice();
      me.est = sum(me.loads.map((l, s) => l * mk.price[s]));
      me.naive = sum([0, 1, 2, 3].map((s) => mk.price[s] * (1 + NAIVE.ev.filter((x) => x === s).length + (NAIVE.laundry === s ? 1 : 0))));
    } else if (a.role === 'PRODUCER') {
      me.fleet = a.fleet;
      me.gas = a.gas;
      if (L.da && L.da.final) {
        me.acc = L.da.acc[a.id];
        me.accTotal = [0, 1, 2, 3].map((s) => this.accTotal(a, s));
        me.pos = [0, 1, 2, 3].map((s) => this.pos(a, s, true));
        me.holes = [0, 1, 2, 3].map((s) => this.holes(a, s));
        me.spare = [0, 1, 2, 3].map((s) => this.sellable(a, s));
        me.gasSpare = [0, 1, 2, 3].map((s) => this.gasSpare(a, s));
        me.bought = a.bought;
      }
    } else if (a.role === 'GUARDIAN') {
      const g = L.guardian;
      me.predict = g.predict;
      me.reserve = g.reserve;
      me.bounty = g.bounty;
      me.spent = g.spent;
    }
    if (L.gop && (a.role === 'PRODUCER' || a.role === 'HOUSEHOLD')) {
      me.gopCaps = [0, 1, 2, 3].map((s) => this.gopCapFor(a, s));
    }
    if (L.live && L.live.active && L.live.slot >= 0) {
      const s = L.live.slot;
      const up = L.live.res < 0;
      if (a.role === 'PRODUCER') me.assistCap = Math.abs(L.live.res) < 1 ? 0 : up ? this.gasSpare(a, s) : Math.max(0, this.pos(a, s) - a.downUsed[s]);
      if (a.role === 'HOUSEHOLD') {
        me.assistCap = Math.abs(L.live.res) < 1 ? 0 : up ? a.soc : SOC_CAP - a.soc;
        if (this.level === 2 && !up && householdPlan(a.liveSched).grid[s] + a.liveBattery[s] >= FUSE_MAX) {
          me.assistCap = 0;
          me.liveFuseFull = true;
        }
        if (this.level === 2) {
          const option = this.liveLoadOptions(a)[0];
          me.liveLoadOption = option ? { from: option.from, to: option.to, kind: option.kind } : null;
          me.eveningPotential = this.liveRule('l2Evening') ? Math.min(a.soc, Math.max(0, householdPlan(a.liveSched).grid[3] + a.liveBattery[3])) : 0;
          me.eveningBattery = s === 3 ? me.eveningPotential : 0;
        }
      }
    }
    return me;
  }
}
