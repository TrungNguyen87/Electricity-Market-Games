// What a finished level means for every player: money, points, an itemised list ("where did my money go?") and one hint for next time.
// Pure: reads the state of the level and returns { [actorId]: result }.
//   points    0..100; 40 / 60 / 80 points are 1 / 2 / 3 stars
//   net       euros won or lost in this level
//   score     the number that decided the points, as a short text ("76% saved")
//   how       one line that explains the points: the sum itself, or the scale
//   rows      [{ icon, text, note?, eur?, value?, tone? }]  eur = euros (a coin), value = plain text, tone = 'good' | 'bad'
import { GRADES, SLOT_NAMES, SLOT_ICONS, GAS_FUEL, STANDBY, COST, NORMAL_PRICE, NAIVE, WEATHER, EMERGENCY_PRICE, L2, L3 } from './rules.js';
import { householdPlan, clamp, sum, zeros, SLOTS4 } from './market.js';
import { overpaid } from './level2.js';
import { aloneCost } from './level3.js';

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
  const out = { 1: level1, 2: level2, 3: level3, 4: level4 }[level](L);
  for (const g of L.guards.slice(1)) out[g.id] = { ...out[L.guards[0].id], net: netOf(g) || out[L.guards[0].id].net };
  return out;
}

/**
 * What did it cost the producers to repair their missing bricks? { bricks, eur } for Level 2 (last minute) and Level 3 (in advance), so the
 * class can compare its own two averages.
 */
export function repairCost(level, L) {
  let bricks = 0;
  let eur = 0;
  for (const p of L.prod) {
    const st = L.day.pr.get(p.id);
    for (const s of SLOTS4) {
      if (level === 2) {
        const b = st.bills[s];
        if (!b || L.day.days[s].dir >= 0 || b.delta >= 0) continue;
        bricks -= b.delta;
        eur -= b.total;
      } else if (st.final[s] < 0) {
        bricks -= st.final[s];
        eur += st.buyEur[s] + st.gas[s] * GAS_FUEL + st.missing[s] * L3.fee - st.sellEur[s];
      }
    }
  }
  return { bricks, eur: Math.round(eur) };
}

/** The bill of the old habit when the whole town keeps it and enough gas is offered: the fixed yardstick of one day in Level 1. */
export function habitOf(homes, priceAt) {
  const grid = householdPlan({ ...NAIVE, bat: zeros() }).grid;
  const demand = grid.map((x) => x * homes);
  const price = demand.map((d, s) => priceAt(s, d));
  return { demand, price, bill: sum(grid.map((x, s) => x * price[s])) };
}

// ───────────── Level 1: L.days = [{ weather, habit, market, homes: Map(id -> {plan, bill, hems, placed}), prod: Map(id -> {idle}), flag }] ─────────────
function level1(L) {
  const out = {};
  const days = L.days;
  const G = GRADES[1];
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
    const placed = mine.flatMap((x) => x.placed);
    if (placed.length) rows.push({ icon: '⏰', text: 'Placed for you when the time was up', value: placed.join(', ') });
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
    const points = Math.min(asleep ? passive : 100, plain((100 * (sold - idle + base)) / (share + base)));
    const short = days.map((d, i) => SLOTS4.filter((s) => d.market.stacks[s].import > 0).map((s) => `${SLOT_NAMES[s]} of day ${i + 1}`)).flat()[0];
    out[p.id] = pack(p, { points, score: `${sold} gas sold, ${idle} not used`, how: asleep ? `Who never touches the gas plant gets ${passive} points at most` : `Points: (${sold} sold − ${idle} not used + ${base}) ÷ (an equal share of ${share.toFixed(1)} + ${base}) = ${points}%`,
      headline: asleep ? 'Your gas plant stood still all day' : sold - idle >= share - 0.5 ? (need ? 'Your plant was there when it was needed' : 'Nobody needed gas, and you wasted nothing') : idle > sold ? 'Your plant was running for nobody' : imports ? `You could have sold more: ${bricks(imports)} came from abroad` : 'Others sold more gas than you', rows,
      tip: imports ? `In the ${short} there was not enough gas, so power came from abroad for ${euro(COST.import)}. You could have earned ${euro(COST.import - GAS_FUEL)} per brick there.` : idle ? `Every gas brick that is ready but not needed costs ${euro(STANDBY)}. Keep watching the plans until the last second.`
        : sold < share - 0.5 ? `Every gas brick you sell earns ${euro(COST.gas - GAS_FUEL)}. Look for the part of the day where gas is still missing.` : 'Exactly enough gas. On a day with smart homes that can be very little!' });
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

// ───────────── Level 2 ─────────────
function level2(L) {
  const out = {};
  const day = L.day;
  const G = GRADES[2];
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
    const choices = bills.map((b, s) => ({ ...b, s, dir: day.days[s].dir, lost: b.n === null ? G.producer.noChoice : (b.best - b.total) / day.max })).filter((b) => b.dir !== 0);
    const lost = choices.length ? sum(choices.map((b) => b.lost)) / choices.length : 0;
    const none = choices.find((b) => b.n === null);
    const worst = choices.slice().sort((a, b) => b.lost - a.lost)[0];
    const kept = Math.round((netOf(p) / p.ledger.da) * 100);
    const { points, how } = minus([[G.producer.perEuro * lost, `${G.producer.perEuro} for every euro too much per brick`]]);
    const own = worst && worst.dir < 0 ? `your own gas (${euro(L2.gas)})` : `switching off (${euro(L2.off)})`;
    out[p.id] = pack(p, { points, score: lost < 1 ? 'always the best choice' : `${euro(Math.round(lost))} too much per brick`, how: `${how}. Bad weather costs no points`,
      headline: kept > 0 ? `You kept ${kept}% of your promise money` : 'The broken promises cost more than you earned', rows,
      tip: none ? `In the ${SLOT_NAMES[none.s]} you did not choose anything. Choosing 0 is a choice too: then you say that you wait for help.`
        : worst && worst.lost > 5 ? (worst.n < day.max && worst.options[day.max] > worst.total ? `In the ${SLOT_NAMES[worst.s]} ${own} was the better deal: many others waited too, so the price went up to ${euro(day.days[worst.s].pay)}.` : `In the ${SLOT_NAMES[worst.s]} waiting was better than ${own}: many others already did it, so the price stayed at ${euro(day.days[worst.s].pay)}.`)
          : 'You read the country well: your own plant when many wait, and waiting when many start.' });
  }
  for (const h of L.hh) {
    const { bills } = day.hm.get(h.id);
    const asked = bills.map((b, s) => ({ ...b, s, dir: day.days[s].dir })).filter((b) => day.days[b.s].left > 0);
    const right = (b) => (b.helped ? b.total >= 0 : b.could === 0);
    const rows = asked.map((b) => ({
      icon: SLOT_ICONS[b.s], text: `${SLOT_NAMES[b.s]}: ${b.helped ? (b.dir < 0 ? `you gave a brick for ${euro(b.price)}` : `you took a brick and got ${euro(b.price)}`) : `you did not help, the price ended at ${euro(b.price)}`}`,
      note: `your price tag was ${euro(b.tag)}${b.helped ? '' : b.could ? `, so you missed ${euro(b.could)}` : ', so that was right'}`, ...(b.helped ? { eur: b.total, tone: tone(b.total) } : { value: b.could ? '✗' : '✓', tone: b.could ? 'bad' : 'good' }),
    }));
    if (!rows.length) rows.push({ icon: '🔋', text: 'Nobody needed your help today', value: '' });
    const helps = asked.filter((b) => b.helped).length;
    const good = asked.filter(right).length;
    const missed = sum(asked.map((b) => (b.helped ? 0 : b.could)));
    const earned = sum(asked.map((b) => b.total));
    const points = helps ? Math.round((100 * good) / asked.length) : missed ? 0 : G.home.lucky;
    const lossy = asked.find((b) => b.helped && b.total < 0);
    out[h.id] = pack(h, { points, score: !asked.length ? 'no help needed' : !helps && missed ? 'never helped' : `${good} of ${asked.length} right`, how: `Points: ${!helps && missed ? 'who never helps gets no points' : `${!asked.length ? 'nobody had to help' : !helps ? 'you never had a chance to earn' : `${good} right decisions of ${asked.length}`} = ${points}`}. Right: help when the price is higher than your price tag, and only then`,
      headline: helps ? `You helped ${times(helps)} and earned ${euro(earned)}` : missed ? 'Your brick can help the whole country' : 'Today the price never reached your price tag', rows,
      tip: lossy ? `In the ${SLOT_NAMES[lossy.s]} you helped for less than your own price tag. Wait until the price is good enough for you.` : missed ? 'As soon as the price is better than your price tag: join! Everybody who helps gets the last price, so joining early costs you nothing.'
        : 'Everybody who helps gets the price of the last helper. That is why you never have to ask for more than your own price tag.' });
  }
  const g = L.guards[0];
  const over = overpaid(day.days, L.hh.length) || 0;
  const used = sum(played.map((d) => d.emergency + d.dark));
  const asleep = g.human && !day.moves && (day.slow || used); // the price had to move, but nobody at the desk moved it
  const { how, ...grid } = minus([[G.guardian.perEuro * over, 'help was too expensive'], [G.guardian.slow * day.slow, `${times(day.slow)} too slow`], [G.guardian.blackout * day.blackouts, 'lights out']]);
  const points = Math.min(asleep ? G.guardian.passive : 100, grid.points);
  out[g.id] = pack(g, { points, score: over < 1 ? 'the cheapest help' : `${euro(Math.round(over))} per brick too much`, how: `${how}${asleep ? `. Who never moves the price gets ${G.guardian.passive} at most` : ''}`,
    headline: asleep ? 'The price had to move by itself' : day.blackouts ? `The lights went out ${times(day.blackouts)}` : points >= 80 ? 'Steady at 50 Hz, for a good price!' : 'The lights stayed on all day!',
    rows: [
      ...played.map((d) => ({ icon: SLOT_ICONS[d.slot], text: `${SLOT_NAMES[d.slot]}: ${d.need} ${d.dir < 0 ? 'missing' : 'too many'}, ${d.started} solved by producers`,
        note: d.left ? `${bricks(d.helps.length)} of help${d.emergency ? `, ${d.emergency} ${d.dir < 0 ? 'emergency' : 'switched off by force'}` : ''}${d.dark ? `, ${d.dark} missing in the end` : ''}. ${d.fair === null ? 'There were not enough homes' : `The cheapest possible price was ${euro(d.fair)}`}` : 'no help needed', value: d.left ? euro(d.price) : '✓', tone: d.dark || d.emergency ? 'bad' : 'good' })),
      { icon: '🚨', text: `Emergency power, or switched off by force: ${euro(EMERGENCY_PRICE)} per brick`, value: bricks(used), tone: used ? 'bad' : 'good' },
      ...(day.slow ? [{ icon: '🐌', text: 'You waited too long, so the price moved by itself', value: times(day.slow), tone: 'bad' }] : []),
    ],
    tip: day.blackouts || used || day.slow ? `When a lot is missing, ask the next helpers sooner. Expensive help is always cheaper than ${euro(EMERGENCY_PRICE)}.` : points >= 80 ? 'You own no power plant, and still you kept the balance: by finding the right price.' : 'Give people a few seconds at every price. Moving too fast makes the help expensive.' });
  return out;
}

// ───────────── Level 3 ─────────────
function level3(L) {
  const out = {};
  const day = L.day;
  const G = GRADES[3];
  for (const p of L.prod) {
    const d = day.pr.get(p.id);
    const rows = [{ icon: '🤝', text: `Yesterday you sold ${bricks(day.promise * 4)} for ${euro(NORMAL_PRICE)} each`, eur: p.ledger.da, tone: 'good' }];
    for (const s of SLOTS4) {
      const parts = [];
      if (d.bought[s]) parts.push(`bought ${d.bought[s]} for ${euro(d.buyEur[s])}`);
      if (d.sold[s]) parts.push(`sold ${d.sold[s]} for ${euro(d.sellEur[s])}`);
      if (d.gas[s]) parts.push(`${d.gas[s]} own gas × ${euro(GAS_FUEL)}`);
      if (d.missing[s]) parts.push(`${d.missing[s]} still missing × ${euro(L3.fee)}`);
      if (d.spare[s]) parts.push(`${d.spare[s]} not sold`);
      const eur = d.sellEur[s] - d.buyEur[s] - d.gas[s] * GAS_FUEL - d.missing[s] * L3.fee;
      rows.push({ icon: SLOT_ICONS[s], text: `${SLOT_NAMES[s]}: ${d.final[s] < 0 ? `${-d.final[s]} too few` : `${d.final[s]} too many`}`, note: parts.join(', ') || 'nothing traded', eur, tone: tone(eur) });
    }
    const alone = aloneCost(d.final, day.scale.plant);
    const cost = p.ledger.da - netOf(p);
    const saved = Math.round(((alone - cost) / alone) * 100);
    rows.push({ icon: '🧍', text: 'Without trading (own gas and robot shop) it would have cost', eur: -alone });
    const lost = sum(d.missing);
    const unsold = sum(d.spare);
    out[p.id] = pack(p, { points: grade(saved, G.producer), score: saved < 0 ? `paid ${-saved}% more` : `${saved}% cheaper`, how: scale(G.producer, (x, i) => (i ? `${x}% cheaper` : 'as expensive as doing it alone')), headline: saved > 0 ? `Trading made your repairs ${saved}% cheaper` : saved === 0 ? 'Trading did not save you anything' : 'Your repairs became more expensive than necessary', rows,
      tip: lost ? `${bricks(lost)} still missing at the gate, for ${euro(L3.fee)} each. The robot shop always sells for ${euro(L3.shop)}.` : unsold ? `${bricks(unsold)} not sold. After the gate a spare brick is worth nothing, so lower your price in time.` : 'All promises repaired before the gate closed. Well traded!' });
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
      ...SLOTS4.map((s) => ({ icon: SLOT_ICONS[s], text: `${SLOT_NAMES[s]}: the envelope said ${day.outage[s]}`, note: `${day.booked[s]} bought in advance`, value: day.needed[s] ? `${day.needed[s]} × ${euro(L3.emergency)}` : 'covered', tone: day.needed[s] ? 'bad' : 'good' })),
      { icon: '📦', text: `${bricks(booked)} bought in advance`, eur: -sum(day.bookEur) },
      { icon: '🚨', text: `${bricks(late)} of emergency power`, eur: -late * L3.emergency, tone: late ? 'bad' : 'good' },
    ],
    tip: 'One more brick is worth: the chance that you need it × €200. Every opened envelope changes that chance.' });
  return out;
}

// ───────────── Level 4 ─────────────
function level4(L) {
  const out = {};
  const day = L.day;
  const G = GRADES[4];
  const pairs = sum(day.rounds.map((r) => r.bought));
  const cost = sum(day.rounds.map((r) => r.cost));
  const avg = pairs ? Math.round(cost / pairs) : 0;
  for (const a of [...L.hh, ...L.prod]) {
    const st = day.st.get(a.id);
    const rows = st.rounds.map((r, i) => ({ icon: r.icon, text: `Round ${i + 1}: ${r.offer === null ? 'no offer' : `you asked ${euro(r.offer)}`}`, note: `your own cost was ${euro(r.cost)}`, ...(r.won ? { eur: r.offer - r.cost, tone: tone(r.offer - r.cost) } : { value: r.offer === null ? '' : 'not chosen' }) }));
    const lossy = st.rounds.some((r) => r.won && r.offer < r.cost);
    const offered = st.rounds.some((r) => r.offer !== null);
    const greedy = st.rounds.filter((r) => r.offer !== null && !r.won && r.offer - r.cost > 45).length;
    out[a.id] = pack(a, { points: st.won ? Math.max(st.earned >= 0 ? 40 : 0, grade(st.earned, G.player)) : 0, score: `${euro(st.earned)} profit`, how: `Points: chosen without a loss = 40, ${euro(G.player.at[1])} profit = 60, ${euro(G.player.at[2])} = 80`, headline: st.won ? `Chosen ${times(st.won)}, ${euro(st.earned)} profit` : offered ? 'Your offers were not chosen' : 'You did not make an offer', rows,
      tip: lossy ? 'You asked less than your own cost and lost money. Always start from your cost.' : greedy ? 'You asked a lot more than your own cost, so somebody cheaper was chosen. About €30 extra is often enough.' : st.won ? 'You got exactly what you asked. A bit more is more profit, too much and somebody else is chosen.'
        : offered ? `Others were cheaper. A pair cost ${euro(avg)} on average, so your half of it is about ${euro(Math.round(avg / 2))}.` : 'In every round you can earn money: ask a bit more than your own cost.' });
  }
  const g = L.guards[0];
  const spare = sum(day.rounds.map((r) => r.spare));
  const c = G.guardian;
  const asleep = g.human && !day.decisions; // the clock decided every time
  const { how, ...cable } = minus([[c.trip * day.trips, `cable off ${times(day.trips)}`], [c.spare * spare, `${spare} not needed`], [c.perEuro * Math.max(0, avg - c.fair), `a pair cost ${euro(avg)}, not ${euro(c.fair)}`]]);
  const points = Math.min(asleep ? c.passive : 100, cable.points);
  out[g.id] = pack(g, { points, score: `${day.trips ? `cable off ${times(day.trips)}` : 'cable always on'}, ${euro(avg)} per pair`, how: `${how}${asleep ? `. Who never decides gets ${c.passive} at most` : ''}`, headline: asleep ? 'The clock decided for you' : day.trips ? `The cable switched off ${times(day.trips)}` : 'The cable held all day!',
    rows: [
      ...day.rounds.map((r, i) => ({ icon: SLOT_ICONS[r.slot], text: `Round ${i + 1}: ${r.bought} ${r.bought === 1 ? 'pair' : 'pairs'} bought, ${r.actual} needed`, note: `${euro(r.cost)} in total, ${euro(r.fee)} per person`, value: r.trip ? 'cable off' : r.spare ? `${r.spare} spare` : 'exact', tone: r.trip ? 'bad' : 'good' })),
      { icon: '⚖️', text: 'Average price of a pair', value: `${euro(avg)}` },
    ],
    tip: day.trips ? 'In one of the three rounds one brick more comes than forecast. One spare pair is cheaper than a dark country, until the surprise has happened.' : spare > 1 ? `${spare} pairs were not needed. After the surprise has happened you do not need a spare pair any more.` : 'Never too little, hardly ever too much. Perfect!' });
  return out;
}
