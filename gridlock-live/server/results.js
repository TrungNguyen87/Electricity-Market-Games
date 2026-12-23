// What a finished level means for every player: money, points, an itemised list ("where did my money go?") and one hint for next time.
// Pure: reads the state of the level and returns { [actorId]: result }.
//   points    0..100; 40 / 60 / 80 points are 1 / 2 / 3 stars
//   net       euros won or lost in this level
//   score     the number that decided the points, as a short text ("76% saved")
//   how       one line that explains the points: the sum itself, or the scale
//   rows      [{ icon, text, note?, eur?, value?, tone? }]  eur = euros (a coin), value = plain text, tone = 'good' | 'bad'
import { GRADES, BANK, SLOT_NAMES, SLOT_ICONS, GAS_FUEL, STANDBY, COST, NORMAL_PRICE, NAIVE, WEATHER, EMERGENCY_PRICE, LIGHTS_OUT, BALANCE, TRADE, RACE, AUCTION } from './rules.js';
import { householdPlan, clamp, sum, zeros, SLOTS4 } from './market.js';
import { EVENINGS } from './auction.js';
import { overpaid } from './balance.js';
import { aloneCost } from './trade.js';

export const netOf = (a) => Math.round(sum(Object.values(a.ledger)));
export const starsOf = (points) => (points >= 80 ? 3 : points >= 60 ? 2 : points >= 40 ? 1 : 0);

/** Points for a result on a scale: `zero` earns 0, `at` = [40, 60, 80 points]; better than that goes on with the same step up to 100. */
export function grade(value, { zero, at }) {
  const sign = at[0] > zero ? 1 : -1; // on some scales less is better
  const x = [zero, ...at].map((v) => v * sign);
  const y = [0, 40, 60, 80];
  const v = value * sign;
  if (v <= x[0]) return 0;
  let i = 1;
  while (i < 3 && v > x[i]) i++;
  return Math.round(clamp(y[i - 1] + ((v - x[i - 1]) / (x[i] - x[i - 1])) * (y[i] - y[i - 1]), 0, 100));
}

/** The scale of `grade` in words: "25% saved = 40, 55% = 60, 80% = 80". */
const scale = ({ at }, say) => `Points: ${at.map((x, i) => `${say(x, i)} = ${[40, 60, 80][i]}`).join(', ')}`;
/**
 * 100 points minus a few parts, and never less than 0: { points, how }. `how` is the sum in words, so everybody can check it:
 * "Points: 100 − 50 (cable off once) − 10 (1 not needed) = 40". Parts are rounded first, parts that are zero stay away.
 */
const minus = (parts) => {
  const list = parts.map(([n, why]) => [Math.round(n), why]).filter(([n]) => n > 0);
  const left = 100 - sum(list.map(([n]) => n));
  const points = Math.max(0, left);
  return { points, how: list.length ? `Points: 100${list.map(([n, why]) => ` − ${n} (${why})`).join('')} = ${left < 0 ? `${left}, so 0`.replace('-', '−') : points}` : 'Points: 100, nothing went wrong' };
};
const bricks = (n) => `${n} ${n === 1 ? 'brick' : 'bricks'}`;
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const plain = (points) => clamp(Math.round(points), 0, 100);
const euro = (n) => `${n < 0 ? '−' : ''}€${Math.abs(n).toLocaleString('en-US')}`;
const money = (n) => (n < 0 ? '' : '+') + euro(n);
const tone = (eur) => (eur > 0 ? 'good' : eur < 0 ? 'bad' : undefined);
const pack = (a, r) => ({ net: netOf(a), stars: starsOf(r.points), ...r });

export function results(level, L) {
  const out = { market, auction, balance, trade, race }[level](L);
  for (const g of L.guards) out[g.id] = out[g.id] || { ...out[L.guards[0].id], net: netOf(g) || out[L.guards[0].id].net }; // Guardians who work in shifts have one result together
  for (const a of L.actors.values()) if (a.human) absent(a, out[a.id]);
  return out;
}

/**
 * A phone that is off. A robot plays for you then, so the others do not have to wait, and it plays well: without this rule a phone in your pocket earned
 * more than most people. The whole level off: the points of a level that you missed. A part of the rounds off: so many points less are possible.
 */
function absent(a, r) {
  if (a.here === false) {
    return Object.assign(r, { points: BANK.missed, stars: starsOf(BANK.missed), score: 'phone off', headline: 'Your phone was off', how: `Your phone was off the whole level. A level that you missed gives ${BANK.missed} points`,
      tip: 'Keep this page open. Then you decide yourself, and you can get up to 100 points.' });
  }
  const rounds = [...a.rounds.values()];
  const off = rounds.filter((on) => !on).length;
  const most = Math.round(100 - ((100 - BANK.missed) * off) / Math.max(1, rounds.length));
  if (r.points <= most) return r;
  const when = off < rounds.length ? `in ${off} of ${rounds.length} rounds` : 'when it was your turn';
  return Object.assign(r, { points: most, stars: starsOf(most), how: `${r.how}. But your phone was off ${when}, and a robot played for you. So you get ${most} points at most` });
}

/**
 * What did it cost the producers to repair their missing bricks? { bricks, eur } for the Broken Promise (last minute) and the Fix-It Shop (in advance), so the
 * class can compare its own two averages.
 */
export function repairCost(level, L) {
  let bricks = 0;
  let eur = 0;
  for (const p of L.prod) {
    const st = L.day.pr.get(p.id);
    for (const s of SLOTS4) {
      if (level === 'balance') {
        const b = st.bills[s];
        if (!b || L.day.days[s].dir >= 0 || b.delta >= 0) continue;
        bricks -= b.delta;
        eur -= b.total;
      } else if (st.final[s] < 0) {
        bricks -= st.final[s];
        eur += st.buyEur[s] + st.gas[s] * GAS_FUEL + st.missing[s] * TRADE.fee - st.sellEur[s];
      }
    }
  }
  return { bricks, eur: Math.round(eur) };
}

/** The bill of the old habit when the whole town keeps it and enough gas is offered: the fixed yardstick of one day in the first level. */
export function habitOf(homes, priceAt) {
  const grid = householdPlan({ ...NAIVE, bat: zeros() }).grid;
  const demand = grid.map((x) => x * homes);
  const price = demand.map((d, s) => priceAt(s, d));
  return { demand, price, bill: sum(grid.map((x, s) => x * price[s])) };
}

// ───────────── The Sunny Bargain: L.days = [{ weather, habit, market, homes: Map(id -> {plan, bill, hems}), prod: Map(id -> {idle}), flag }] ─────────────
function market(L) {
  const out = {};
  const days = L.days;
  const G = GRADES.market;
  const habit = sum(days.map((d) => d.habit.bill));
  const imports = sum(days.map((d) => sum(d.market.stacks.map((x) => x.import))));
  for (const h of L.hh) {
    const mine = days.map((d) => d.homes.get(h.id));
    const bill = sum(mine.map((x) => x.bill));
    const saved = Math.round(((habit - bill) / habit) * 100);
    const rows = days.map((d, i) => ({
      icon: WEATHER[d.weather].icon, text: `Day ${i + 1}, ${WEATHER[d.weather].name.toLowerCase()}`, note: `${mine[i].hems ? 'planned by your HEMS' : 'planned by hand'}${mine[i].fee ? `, ${euro(mine[i].fee)} of it grid fee` : ''}. The old habit costs ${euro(d.habit.bill)}`, eur: -mine[i].bill, tone: mine[i].bill < d.habit.bill ? 'good' : 'bad',
    }));
    const used = mine.map((x) => x.plan.bat.filter((b) => b < 0).length);
    rows.push({ icon: '🔋', text: used.every(Boolean) ? 'Your battery helped on both days' : used.some(Boolean) ? 'Your battery helped on one day' : 'Your battery was never used', value: '' });
    if (h.fuseTrips) rows.push({ icon: '⚡', text: 'Too much at once, power off', value: times(h.fuseTrips), tone: 'bad' });
    const worst = days.map((d, i) => SLOTS4.map((s) => ({ s, i, eur: mine[i].plan.grid[s] * d.market.price[s] }))).flat().sort((a, b) => b.eur - a.eur)[0];
    const tip = saved >= 85 ? 'Hardly possible to do better!' : !mine[1].hems && mine[1].bill > 100 ? 'New weather, new cheap hours. A HEMS looks at that every day, so you do not have to.'
      : worst.eur >= 90 ? `Your most expensive moment was the ${SLOT_NAMES[worst.s]} of day ${worst.i + 1}: ${euro(worst.eur)}. Use power in another part of the day, or let your battery help there.` : 'Look for the parts of the day with €0, and spread out when everybody goes there.';
    out[h.id] = pack(h, { points: grade(saved, G.home), score: saved < 0 ? `paid ${-saved}% more` : `${saved}% saved`, how: scale(G.home, (x, i) => (i ? `${x}%` : `${x}% saved`)), headline: saved > 0 ? `Your power became ${saved}% cheaper` : saved === 0 ? 'You paid the same as with the old habit' : `You paid ${-saved}% more than with the old habit`, rows, tip });
  }
  const need = sum(days.map((d) => sum(d.market.stacks.map((x) => x.gas.acc + x.import)))); // gas the town needed
  for (const p of L.prod) {
    const rows = [];
    let idle = 0;
    let sold = 0;
    days.forEach((d, i) => {
      const acc = d.market.acc[p.id];
      const me = d.prod.get(p.id);
      const gas = sum(acc.gas);
      idle += me.idle;
      sold += gas;
      rows.push({ icon: WEATHER[d.weather].icon, text: `Day ${i + 1}: ${sum(acc.solar) + sum(acc.wind)} sun and wind, ${gas} gas sold`, note: me.idle ? `${me.idle} gas ready but not needed: −${euro(me.idle * STANDBY)}` : '', eur: me.eur, tone: tone(me.eur) });
    });
    const share = Math.round((10 * need) / L.prod.length) / 10; // one decimal, like on the screen
    rows.push({ icon: '🔥', text: `The town needed ${bricks(need)} of gas`, note: `an equal share for every producer is ${share.toFixed(1)}`, value: `you: ${sold}` });
    if (imports) rows.push({ icon: '🚢', text: `${bricks(imports)} came from abroad`, note: `for ${euro(COST.import)} each: not enough gas was offered`, value: '', tone: 'bad' });
    const { base, passive } = G.producer;
    const asleep = p.human && !p.acted;
    const part = Math.round((100 * (sold - idle + base)) / (share + base));
    const points = Math.min(asleep ? passive : 100, plain(part));
    // gas was missing, and this producer had some left. One brick more would have been sold for sure: there is one less from abroad, and nobody else sells less
    const short = days.map((d, i) => SLOTS4.filter((s) => d.market.stacks[s].import > 0 && d.prod.get(p.id).gas[s] < p.fleet.gas[s]).map((s) => `${SLOT_NAMES[s]} of day ${i + 1}`)).flat()[0];
    out[p.id] = pack(p, { points, score: `${sold} gas sold, ${idle} not used`, how: asleep ? `Who never touches the gas plant gets ${passive} points at most` : `Points: (${sold} sold − ${idle} not used + ${base}) ÷ (an equal share of ${share.toFixed(1)} + ${base}) = ${part < 0 ? 'less than 0, so 0' : `${part}%${part > 100 ? ', so 100' : ''}`}. Everybody gets the + ${base}`,
      headline: asleep ? 'Your gas plant stood still all day' : sold - idle >= share - 0.5 ? (need ? 'Your plant was there when it was needed' : 'Nobody needed gas, and you wasted nothing') : idle > sold ? 'Your plant was running for nobody' : short ? `You could have sold more: ${bricks(imports)} came from abroad` : 'Others sold more gas than you', rows,
      tip: short ? `In the ${short} there was not enough gas. So power came from abroad, and the whole town paid ${euro(COST.import)} per brick. One more gas brick from you would have been sold for sure.` : idle ? `Every gas brick that is ready but not needed costs ${euro(STANDBY)}. Keep watching the plans until the last second.`
        : sold < share - 0.5 ? `Every gas brick you sell earns ${euro(COST.gas - GAS_FUEL)}. Look for the part of the day where gas is still missing.` : imports ? 'All your gas was ready where it was missing. The other producers did not bring enough.' : 'Exactly enough gas. On a day with smart homes that can be very little!' });
  }
  if (L.guards.length) {
    const homes = L.hh.length;
    const top = days.map((d) => d.market.demand.indexOf(Math.max(...d.market.demand)));
    const share = (list) => Math.round((100 * sum(list.map((d) => d.watch.right))) / Math.max(1, sum(list.map((d) => d.watch.total))));
    const right = share(days);
    const peak = sum(days.map((d, i) => d.market.demand[top[i]] / homes)) / days.length;
    const rows = days.map((d, i) => ({ icon: WEATHER[d.weather].icon, text: `Day ${i + 1}: your flag was in the right place`, note: `the ${SLOT_NAMES[top[i]]} was the busiest at the end, ${(d.market.demand[top[i]] / homes).toFixed(1)} bricks per home`, value: `${share([d])}%`, tone: share([d]) >= 50 ? 'good' : 'bad' }));
    rows.push({ icon: '🏘️', text: 'Busiest part of the day, on average', note: 'the old habit has 3 bricks per home in the Evening', value: `${peak.toFixed(1)} per home` });
    const g = L.guards[0];
    const points = grade(right, G.guardian);
    out[g.id] = pack(g, { points, score: `${right}% of the time right`, how: scale(G.guardian, (x, i) => (i ? `${x}%` : `${x}% of the time in the right place`)), headline: points >= 80 ? 'Your flag was always where it was needed!' : points >= 40 ? 'You kept an eye on the peak' : 'The peak moved, but your flag did not', rows,
      tip: points >= 80 ? 'You cannot switch anybody off. A small fee in the right place was enough!' : 'Keep your flag on the busiest part of the day, and move it when the crowd moves. Every HEMS runs to the same cheap hour!' });
  }
  return out;
}

// ───────────── The Broken Promise ─────────────
function balance(L) {
  const out = {};
  const day = L.day;
  const G = GRADES.balance;
  const played = day.days.filter((d) => d.dir !== 0);
  for (const p of L.prod) {
    const { bills } = day.pr.get(p.id);
    const rows = [{ icon: '🤝', text: `Yesterday you sold ${bricks(day.promise * 4)} for ${euro(NORMAL_PRICE)} each`, eur: p.ledger.da, tone: 'good' }];
    bills.forEach((b, s) => {
      const { dir } = day.days[s];
      const parts = [];
      if (b.n) parts.push(dir < 0 ? `${b.n} gas in a hurry: ${money(b.own)}` : `${b.n} switched off: ${money(b.own)}`);
      if (b.pos) parts.push(b.pos * dir > 0 ? `${Math.abs(b.pos)} still ${dir < 0 ? 'missing' : 'too many'} × ${euro(b.each)}: ${money(b.settle)}` : `${Math.abs(b.pos)} ${dir < 0 ? 'extra' : 'less'}, that helped the country: ${money(b.settle)}`);
      if (b.n === null && dir) parts.push('you did not choose');
      else if (b.best > b.total) parts.push(`the best choice was ${euro(b.best - b.total)} better`);
      rows.push({ icon: SLOT_ICONS[s], text: `${SLOT_NAMES[s]}: ${b.delta < 0 ? `${-b.delta} too few` : `${b.delta} too many`}`, note: parts.join(', ') || 'nothing to pay', eur: b.total, tone: tone(b.total) });
    });
    // euros per brick that the best choice would have saved, average over all choices
    const choices = bills.map((b, s) => ({ ...b, s, dir: day.days[s].dir, lost: b.n === null ? G.producer.noChoice : (b.best - b.total) / Math.max(1, (b.options || []).length - 1) })).filter((b) => b.dir !== 0);
    const lost = choices.length ? sum(choices.map((b) => b.lost)) / choices.length : 0;
    const none = choices.find((b) => b.n === null);
    const worst = choices.slice().sort((a, b) => b.lost - a.lost)[0];
    const kept = Math.round((netOf(p) / p.ledger.da) * 100);
    const { points, how } = minus([[G.producer.perEuro * lost, `${G.producer.perEuro} for every euro too much per brick`]]);
    const own = worst && worst.dir < 0 ? `your own gas (${euro(BALANCE.gas)})` : `switching off (${euro(BALANCE.off)})`;
    const hint = (b) => { // the worst choice of the day: what was better, and why
      const d = day.days[b.s];
      const forced = d.emergency + d.dark;
      const star = b.options.indexOf(b.best);
      return star > b.n ? `In the ${SLOT_NAMES[b.s]} ${own} was the better deal: ${forced ? `too few homes helped, so ${bricks(forced)} cost ${euro(EMERGENCY_PRICE)}${forced === 1 ? '' : ' each'}, and the price went up to ${euro(d.pay)}` : `the help price went up to ${euro(d.pay)}`}.`
        : `In the ${SLOT_NAMES[b.s]} waiting was better than ${own}: the help price was only ${euro(b.prices[star])}.`;
    };
    out[p.id] = pack(p, { points, score: lost < 1 ? 'always the best choice' : `${euro(Math.round(lost))} too much per brick`, how: `${how}. Bad weather costs no points`,
      headline: kept > 0 ? `You kept ${kept}% of your promise money` : 'The broken promises cost more than you earned', rows,
      tip: none ? `In the ${SLOT_NAMES[none.s]} you did not choose anything. Choosing 0 is a choice too: then you say that you wait for help.`
        : worst && worst.lost > 5 ? hint(worst)
          : 'You read the country well: your own plant when many wait, and waiting when many start.' });
  }
  for (const h of L.hh) {
    const { bills } = day.hm.get(h.id);
    const asked = bills.map((b, s) => ({ ...b, s, dir: day.days[s].dir })).filter((b) => day.days[b.s].left > 0);
    const right = (b) => (b.helped ? b.total >= 0 || b.tight : b.could === 0 && !b.dark); // no emergency power left: then every brick keeps the lights on
    const after = (b) => (b.helped ? (b.total < 0 && b.tight && !b.dark ? ', but without your brick the lights would have gone out' : '') : b.dark ? ', but the lights went out: a brick was missing' : b.could ? `, so you missed ${euro(b.could)}` : ', so that was right');
    const rows = asked.map((b) => ({
      icon: SLOT_ICONS[b.s], text: `${SLOT_NAMES[b.s]}: ${b.helped ? (b.dir < 0 ? `you gave a brick for ${euro(b.price)}` : `you took a brick and got ${euro(b.price)}`) : `you did not help, the price ended at ${euro(b.price)}`}`,
      note: `your price tag was ${euro(b.tag)}${after(b)}`, ...(b.helped ? { eur: b.total, tone: tone(b.total) } : { value: right(b) ? '✓' : '✗', tone: right(b) ? 'good' : 'bad' }),
    }));
    if (!rows.length) rows.push({ icon: '🔋', text: 'Nobody needed your help today', value: '' });
    const helps = asked.filter((b) => b.helped).length;
    const good = asked.filter(right).length;
    const missed = sum(asked.map((b) => (b.helped ? 0 : b.could)));
    const earned = sum(asked.map((b) => b.total));
    const share = asked.length ? Math.round((100 * good) / asked.length) : 100;
    const points = helps ? share : missed ? 0 : Math.min(G.home.lucky, share);
    const lossy = asked.find((b) => b.helped && !right(b));
    const dark = asked.find((b) => !b.helped && b.dark);
    out[h.id] = pack(h, { points, score: !asked.length ? 'no help needed' : !helps && missed ? 'never helped' : `${good} of ${asked.length} right`, how: `Points: ${!helps && missed ? 'who never helps gets no points' : `${!asked.length ? 'nobody had to help' : !helps ? (dark && share < G.home.lucky ? 'you waited, and the lights went out' : 'you never had a chance to earn') : `${good} right decisions of ${asked.length}`} = ${points}`}. Right: help when the price is higher than your price tag, and only then${asked.some((b) => b.tight) ? '. But is there no emergency power left? Then helping is always right' : ''}`,
      headline: helps ? `You helped ${times(helps)} and earned ${euro(earned)}` : missed ? 'Your brick can help the whole country' : 'Today the price never reached your price tag', rows,
      tip: dark ? `In the ${SLOT_NAMES[dark.s]} there was no emergency power left. Then help, also below your price tag: ${dark.tag > dark.price ? `that would have cost you ${euro(dark.tag - dark.price)}, and ` : ''}the dark cost you ${euro(LIGHTS_OUT)}.`
        : lossy ? `In the ${SLOT_NAMES[lossy.s]} you helped for less than your own price tag. Wait until the price is good enough for you.` : missed ? 'As soon as the price is better than your price tag: join! Everybody who helps gets the last price, so joining early costs you nothing.'
        : 'Everybody who helps gets the price of the last helper. That is why you never have to ask for more than your own price tag.' });
  }
  const g = L.guards[0];
  const over = overpaid(day.days, L.hh.length) || 0;
  const never = sum(played.map((d) => d.dark));
  const used = never + sum(played.map((d) => d.emergency));
  const asleep = g.human && !day.moves && (day.slow || used); // the price had to move, but nobody at the desk moved it
  const { how, ...grid } = minus([[G.guardian.perEuro * over, 'help was too expensive'], [G.guardian.slow * day.slow, `${times(day.slow)} too slow`], [G.guardian.blackout * day.blackouts, 'lights out']]);
  const points = Math.min(asleep ? G.guardian.passive : 100, grid.points);
  out[g.id] = pack(g, { points, score: over < 1 ? 'the cheapest help' : `${euro(Math.round(over))} per brick too much`, how: `${how}${asleep ? `. Who never moves the price gets ${G.guardian.passive} at most` : ''}`,
    headline: asleep ? 'The price had to move by itself' : day.blackouts ? `The lights went out ${times(day.blackouts)}` : points >= 80 ? 'Steady at 50 Hz, for a good price!' : 'The lights stayed on all day!',
    rows: [
      ...played.map((d) => ({ icon: SLOT_ICONS[d.slot], text: `${SLOT_NAMES[d.slot]}: ${d.need} ${d.dir < 0 ? 'missing' : 'too many'}, ${d.started} solved by producers`,
        note: d.left ? `${bricks(d.helps.length)} of help${d.emergency ? `, ${d.emergency} ${d.dir < 0 ? 'emergency' : 'switched off by force'}` : ''}${d.dark ? `, ${d.dark} missing in the end` : ''}. ${d.fair === null ? 'There were not enough homes' : `The cheapest possible price was ${euro(d.fair)}`}` : 'no help needed', value: d.left ? euro(d.price) : '✓', tone: d.dark || d.emergency ? 'bad' : 'good' })),
      { icon: '🚨', text: `Emergency power, or switched off by force: ${euro(EMERGENCY_PRICE)} per brick`, value: bricks(used - never), tone: used ? 'bad' : 'good' },
      ...(never ? [{ icon: '🌑', text: 'Never came, so the lights went out', value: bricks(never), tone: 'bad' }] : []),
      ...(day.slow ? [{ icon: '🐌', text: 'You waited too long, so the price moved by itself', value: times(day.slow), tone: 'bad' }] : []),
    ],
    tip: day.blackouts || used || day.slow ? `When a lot is missing, ask the next helpers sooner. Expensive help is always cheaper than ${euro(EMERGENCY_PRICE)}.` : points >= 80 ? 'You own no power plant, and still you kept the balance: by finding the right price.' : 'Give people a few seconds at every price. Moving too fast makes the help expensive.' });
  return out;
}

// ───────────── The Fix-It Shop ─────────────
function trade(L) {
  const out = {};
  const day = L.day;
  const G = GRADES.trade;
  for (const p of L.prod) {
    const d = day.pr.get(p.id);
    const rows = [{ icon: '🤝', text: `Yesterday you sold ${bricks(day.promise * 4)} for ${euro(NORMAL_PRICE)} each`, eur: p.ledger.da, tone: 'good' }];
    for (const s of SLOTS4) {
      const parts = [];
      if (d.bought[s]) parts.push(`bought ${d.bought[s]} for ${euro(d.buyEur[s])}`);
      if (d.sold[s]) parts.push(`sold ${d.sold[s]} for ${euro(d.sellEur[s])}`);
      if (d.gas[s]) parts.push(`${d.gas[s]} own gas × ${euro(GAS_FUEL)}`);
      if (d.missing[s]) parts.push(`${d.missing[s]} still missing × ${euro(TRADE.fee)}`);
      if (d.spare[s]) parts.push(`${d.spare[s]} not sold`);
      const eur = d.sellEur[s] - d.buyEur[s] - d.gas[s] * GAS_FUEL - d.missing[s] * TRADE.fee;
      rows.push({ icon: SLOT_ICONS[s], text: `${SLOT_NAMES[s]}: ${d.final[s] < 0 ? `${-d.final[s]} too few` : `${d.final[s]} too many`}`, note: parts.join(', ') || 'nothing traded', eur, tone: tone(eur) });
    }
    const alone = aloneCost(d.final, day.scale.plant);
    const cost = p.ledger.da - netOf(p);
    const saved = Math.round(((alone - cost) / alone) * 100);
    rows.push({ icon: '🧍', text: 'Without trading (own gas and robot shop) it would have cost', eur: -alone });
    const lost = sum(d.missing);
    const unsold = sum(d.spare);
    out[p.id] = pack(p, { points: grade(saved, G.producer), score: saved < 0 ? `paid ${-saved}% more` : `${saved}% cheaper`, how: scale(G.producer, (x, i) => (i ? `${x}% cheaper` : 'as expensive as doing it alone')), headline: saved > 0 ? `Trading made your repairs ${saved}% cheaper` : saved === 0 ? 'Trading did not save you anything' : 'Your repairs became more expensive than necessary', rows,
      tip: lost ? `${bricks(lost)} still missing at the gate, for ${euro(TRADE.fee)} each. The robot shop always sells for ${euro(TRADE.shop)}.` : unsold ? `${bricks(unsold)} not sold. After the gate a spare brick is worth nothing, so lower your price in time.` : 'All promises repaired before the gate closed. Well traded!' });
  }
  for (const h of L.hh) {
    const d = day.hm.get(h.id);
    const profit = d.eur + h.ledger.battery;
    const rows = SLOTS4.filter((s) => d.bought[s] || d.sold[s]).map((s) => ({ icon: SLOT_ICONS[s], text: SLOT_NAMES[s], value: [d.bought[s] ? `bought ${d.bought[s]}` : '', d.sold[s] ? `sold ${d.sold[s]}` : ''].filter(Boolean).join(', ') }));
    rows.push({ icon: '💶', text: 'Money from trading', eur: d.eur, tone: tone(d.eur) });
    if (h.ledger.battery) rows.push({ icon: '🔋', text: h.ledger.battery > 0 ? 'More in your battery than this morning' : 'Less in your battery than this morning', note: '€40 per brick', eur: h.ledger.battery, tone: tone(h.ledger.battery) });
    out[h.id] = pack(h, { points: grade(profit, G.home), score: `${euro(profit)} earned`, how: scale(G.home, (x, i) => (i ? euro(x) : `${euro(x)} earned`)), headline: d.deals ? (profit > 0 ? `You earned ${euro(profit)} with your battery` : 'You traded, but without profit') : 'You did not trade today', rows,
      tip: d.deals > 2 ? 'You moved power from a part of the day with too much to one with too little. That is what batteries are for.' : 'Buy when others have too much, sell when others miss something. Just before a gate closes people pay more.' });
  }
  const g = L.guards[0];
  const spent = -g.ledger.reserve;
  const late = sum(day.needed);
  const booked = sum(day.booked);
  const points = grade(spent, G.guardian);
  out[g.id] = pack(g, { points, score: `${euro(spent)} for safety`, how: scale(G.guardian, (x, i) => (i ? euro(x) : `${euro(x)} spent`)), headline: late === 0 ? 'Every surprise was covered' : `${bricks(late)} came as a surprise`,
    rows: [
      ...SLOTS4.map((s) => ({ icon: SLOT_ICONS[s], text: `${SLOT_NAMES[s]}: the envelope said ${day.outage[s]}`, note: `${day.booked[s]} bought in advance`, value: day.needed[s] ? `${day.needed[s]} × ${euro(TRADE.emergency)}` : 'covered', tone: day.needed[s] ? 'bad' : 'good' })),
      { icon: '📦', text: `${bricks(booked)} bought in advance`, eur: -sum(day.bookEur) },
      { icon: '🚨', text: `${bricks(late)} of emergency power`, eur: -late * TRADE.emergency, tone: late ? 'bad' : 'good' },
    ],
    tip: 'One more brick is worth: the chance that you need it × €200. Every opened envelope changes that chance.' });
  return out;
}

// ───────────── The Blind Auction ─────────────
function auction(L) {
  const out = {};
  const day = L.day;
  const G = GRADES.auction;
  const missed = (list) => sum(list.map((e) => e.lost)) / list.length; // euros per evening
  const report = (a, g, list, r) => {
    const lost = missed(list);
    const asleep = a.human && list.every((e) => e.auto);
    const { points, how } = minus([[g.perEuro * lost, `${g.perEuro} for every euro you missed per evening`]]);
    out[a.id] = pack(a, { points: Math.min(asleep ? g.passive : 100, points), score: lost < 1 ? 'nothing missed' : `${euro(Math.round(lost))} missed per evening`, how: `${how}${asleep ? `. Who never writes anything gets ${g.passive} at most` : '. Missed: so much more the best envelope would have brought you'}`, ...r, ...(asleep ? { headline: 'You never wrote anything' } : {}) });
  };
  const better = (e) => (e.lost >= 1 ? `. The best envelope: ${euro(Math.round(e.lost))} better` : ', and nothing was better');
  for (const h of L.hh) {
    const list = day.st.get(h.id).evenings;
    const rows = [];
    list.forEach((e, i) => {
      rows.push({ icon: e.paid === null ? '🥡' : '🍽️', text: `${EVENINGS[i]}: you wrote ${euro(e.price)}${e.paid === null ? ', no brick' : ` and paid ${euro(e.paid)}`}`, note: `dinner was worth ${euro(e.worth)} to you${better(e)}`, ...(e.paid === null ? { value: 'no dinner', tone: e.lost >= 1 ? 'bad' : undefined } : { eur: e.worth - e.paid, tone: tone(e.worth - e.paid) }) });
      if (e.car) rows.push({ icon: '🚗', text: `The car: you wrote ${euro(e.car.price)}${e.car.paid === null ? ', no brick' : ` and paid ${euro(e.car.paid)}`}`, note: `a brick for the car was worth ${euro(e.car.worth)}${e.car.paid === null ? '. It charges tomorrow' : ''}`, ...(e.car.paid === null ? { value: '€0' } : { eur: e.car.worth - e.car.paid, tone: tone(e.car.worth - e.car.paid) }) });
    });
    const dinners = list.filter((e) => e.paid !== null).length;
    const shy = list.find((e, i) => i > 0 && e.paid === null && e.lost >= 1); // one price for everybody, and still too careful
    const low = list.find((e, i) => i > 0 && e.paid !== null && e.price < e.worth); // too careful, but lucky
    report(h, G.home, list, { headline: dinners === list.length ? 'Dinner on all three evenings!' : `You had dinner ${times(dinners) === 'once' ? 'on one evening' : `on ${dinners} evenings`}`, rows,
      tip: shy ? `On ${EVENINGS[shy.round]} the price was ${euro(day.results[shy.round].price)}, and dinner was worth ${euro(shy.worth)} to you. With one price for everybody you can write what it is really worth: you never pay more than the price.`
        : list[0].lost >= 5 ? 'When you pay what you wrote, you have to guess what the others write. With one price for everybody you do not have to guess.'
          : low ? `On ${EVENINGS[low.round]} dinner was worth ${euro(low.worth)} to you, and you wrote ${euro(low.price)}. That went well, but it brought you nothing: you pay the price anyway. A lower number can only cost you your dinner.` : 'With one price for everybody you wrote what dinner is really worth to you. That is a good plan: you never pay more than the price.' });
  }
  for (const p of L.prod) {
    const list = day.st.get(p.id).evenings;
    const rows = [];
    list.forEach((e, i) => {
      const own = e.sold * (e.each - e.cost);
      rows.push({ icon: e.sold ? '🔥' : '🧊', text: `${EVENINGS[i]}: you asked ${euro(e.price)}${e.sold ? ` and got ${euro(e.each)}` : ', not sold'}`, note: `one brick of gas cost you ${euro(e.cost)}${better(e)}`, ...(e.sold ? { eur: own, tone: tone(own) } : { value: 'plant off', tone: e.lost >= 1 ? 'bad' : undefined }) });
      if (e.wind) rows.push({ icon: '💨', text: `Wind: you sold ${e.wind.sold}, and ${e.wind.came} came`, note: e.wind.came < e.wind.sold ? `${bricks(e.wind.sold - e.wind.came)} missing × ${euro(AUCTION.missing)}` : e.wind.came > e.wind.sold ? `${bricks(e.wind.came - e.wind.sold)} to spare × ${euro(AUCTION.spare)}` : 'exactly right', eur: e.wind.sold * (e.each || day.results[i].price || 0) + e.wind.eur, tone: tone(e.wind.eur) });
    });
    const sold = list.filter((e) => e.sold).length;
    const missed = list.filter((e) => !e.sold && e.lost >= 1);
    const dear = missed.find((e) => e.round) || missed[0]; // on Monday everybody has an own price, and after that one price for all
    report(p, G.producer, list, { headline: sold === list.length ? 'Your plant ran every evening' : `Your plant ran ${sold ? `on ${sold} of 3 evenings` : 'on no evening at all'}`, rows,
      tip: !dear ? 'You were cheap enough to be in, and everybody got the same price. That is how a cheap plant earns money.'
        : dear.round ? `On ${EVENINGS[dear.round]} you asked ${euro(dear.price)}, but your cost was only ${euro(dear.cost)}. When everybody gets the same price, asking your own cost is enough: you get the price of the auction anyway.`
          : `On Monday you asked ${euro(dear.price)}, and nobody wanted to pay that. ${euro(dear.best.price)} would have brought you ${euro(Math.round(dear.lost))}. When you get what you ask, you have to guess what the others want to pay.` });
  }
  for (const g of L.guards) {
    const list = day.st.get(g.id).evenings;
    const { to, rooms } = day.cables.get(g.id);
    const off = sum(list.map((e) => e.off)) / list.length;
    const asleep = g.human && list.every((e) => e.auto);
    const { points, how } = minus([[G.guardian.off * off, `${G.guardian.off} for every step beside the right one, on average`]]);
    const many = sum(list.map((e) => e.over));
    out[g.id] = pack(g, { points: Math.min(asleep ? G.guardian.passive : 100, points), score: `${list.filter((e) => !e.off).length} of 3 right`, how: `${how}${asleep ? `. Who never decides gets ${G.guardian.passive} at most` : ''}`, headline: many ? `Your cable got ${bricks(many)} too many` : off ? 'Your cable was safe, but there was more room' : 'Your cable was always used exactly right!',
      rows: list.map((e, i) => ({ icon: e.over ? '💥' : '🔌', text: `${EVENINGS[i]}: you gave ${bricks(rooms[e.room])}, there was room for ${rooms[e.real]}`, note: e.over ? `${bricks(e.over)} too many × ${euro(AUCTION.tooMany)}: everybody pays` : e.room < e.real ? 'more bricks from abroad would have made power cheaper' : '', value: e.off ? '✗' : '✓', tone: e.off ? 'bad' : 'good' })),
      tip: many ? `Too much is worse than too little: the cable to ${to} cannot carry it, and repairing that costs everybody money.` : 'A lot of wind cools a cable, so it can carry more. The real grid operators look at the weather too.' });
  }
  return out;
}

// ───────────── Rush Hour ─────────────
const RACE_ICON = { rush: '🔌', sun: '☀️', wind: '💨' };
function race(L) {
  const out = {};
  const day = L.day;
  const G = GRADES.race;
  const players = [...L.hh, ...L.prod];
  const own = (a) => day.st.get(a.id).eur + day.stock.get(a.id) * RACE.keep;
  const average = Math.max(1, Math.round(sum(players.map(own)) / players.length));
  const late = day.results[day.results.length - 1];
  const top = Math.max(RACE.keep, ...day.results.filter((r) => r.kind === 'rush').map((r) => RACE.prices.rush[r.step])); // the highest price of the day that you could get
  /** The bricks that somebody gave (how many, for what price on average, and the best price), and how many this player took from the sun and the wind. */
  const trade = (helps) => {
    const given = helps.filter((h) => day.calls[h.at].kind === 'rush').map((h) => h.price);
    return { n: given.length, each: given.length ? sum(given) / given.length : 0, best: Math.max(0, ...given), took: helps.length - given.length };
  };
  const all = trade(players.flatMap((a) => day.st.get(a.id).helps));
  const stopped = late.dark && late.at < day.calls.length - 1; // the lights went out, and the other races of the evening were not played
  for (const a of players) {
    const { helps } = day.st.get(a.id);
    const left = day.stock.get(a.id);
    const mine = trade(helps);
    const rows = helps.map(({ at, price }) => {
      const c = day.calls[at];
      const took = c.kind !== 'rush';
      return { icon: took ? RACE_ICON[c.kind] : '🔋', text: `${SLOT_NAMES[c.slot]}: ${took ? 'you took a brick' : 'you gave a brick'}`, note: price < 0 ? 'you had to pay for it' : took && !price ? 'it was free' : '', eur: price, tone: tone(price) };
    });
    rows.push({ icon: '🏠', text: left ? `${bricks(left)} still in your battery` : 'Your battery is empty', note: left ? `worth ${euro(RACE.keep)} each` : '', eur: left * RACE.keep, tone: left ? 'good' : undefined });
    const eur = own(a);
    const asleep = a.human && !helps.length;
    const points = Math.min(asleep ? G.player.passive : 100, plain((G.player.average * eur) / average));
    const few = mine.took < all.took / players.length; // who takes no bricks has little to sell
    const empty = !helps.some((h) => h.at === late.at) && late.kind === 'rush' && !left && late.price > mine.best;
    out[a.id] = pack(a, { points, score: `${euro(eur)} earned`, how: asleep ? `Who never helps gets ${G.player.passive} points at most` : `Points: ${G.player.average} × ${euro(eur)} ÷ ${euro(average)} (the average player) = ${points}`,
      headline: asleep ? 'You never helped' : eur >= average * 1.15 ? 'You used your bricks at the right moments!' : eur >= average * 0.9 ? 'You did about as well as the others' : left > 1 ? (stopped ? `The lights went out, and you still had ${left} bricks` : 'You waited too long') : mine.each < all.each ? 'You sold your bricks too cheaply'
        : few ? `Good prices, but you had only ${bricks(mine.n)} to sell` : left ? 'Good prices, but one brick was left' : 'Good prices, but you paid too much for your bricks', rows,
      tip: left > 1 && stopped ? `The lights went out, so the last races were not played, and you still had ${left} bricks. When everybody waits for a better price, the cable gets too hot, and then nobody can sell any more.`
        : left > 1 ? `At the end you still had ${left} bricks. At home a brick is worth ${euro(RACE.keep)}, and in the races of today you could get up to ${euro(top)}. Waiting for the best price is a risk: the peak does not wait for you.`
        : empty ? `Your battery was empty in the last race, and that one paid ${euro(late.price)}. A brick that you use now is gone later.`
          : few ? 'When there is too much sun or wind, you can take a brick for little money, or for free. In the evening you can sell it.' : 'Every brick can be used only once. The question is not if you help, but when.' });
  }
  const g = L.guards[0];
  const list = day.results;
  const loss = (r) => Math.min(100, G.guardian.edge * r.off);
  const beside = sum(list.map((r) => Math.abs(r.places - r.need))) / list.length;
  const dark = list.filter((r) => r.dark).length;
  const asleep = L.guards.every((x) => x.human && !day.acted.has(x.id));
  const { points, how } = minus([[sum(list.map(loss)) / list.length, `on average ${beside.toFixed(1)} places too many or too few`], [G.guardian.dark * dark, `lights out ${times(dark)}`]]);
  out[g.id] = pack(g, { points: Math.min(asleep ? G.guardian.passive : 100, points), score: `${list.filter((r) => r.places === r.need).length} of ${list.length} exactly right`, how: `${how}${asleep ? `. Who never decides gets ${G.guardian.passive} at most` : ''}`,
    headline: asleep ? 'The clock decided for you' : dark ? `The cable got too hot ${times(dark)}` : 'The cable held all day!',
    rows: [
      ...list.map((r) => {
        const more = r.places - r.need;
        const came = `${r.got} came${r.factory ? ` (${r.factory} from the factory)` : ''}`;
        return { icon: RACE_ICON[r.kind], text: `${SLOT_NAMES[r.slot]}: ${r.places} ${r.places === 1 ? 'place' : 'places'}, ${r.need} needed`, note: `${came}${r.dark ? `, ${r.missing} missing: lights out` : r.missing ? `, ${r.missing} missing${r.round ? `: heat ${r.heat} of ${day.limit}` : ''}` : r.spare ? `, ${r.spare} not needed` : ''}`, value: r.dark ? '🌑' : more ? `${Math.abs(more)} too ${more > 0 ? 'many' : 'few'}` : '✓', tone: r.dark ? 'bad' : more ? undefined : 'good' };
      }),
      { icon: '🧾', text: 'All help together', note: 'everybody pays it as a grid fee', eur: -day.bill },
    ],
    tip: dark ? 'Your weather station is always right: more than the middle, or less, or exactly the middle. And the factory is for the moment when nobody comes.' : 'Enough places, and not too many: help that nobody needs also has to be paid.' });
  return out;
}
