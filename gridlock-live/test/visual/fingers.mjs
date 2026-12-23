// The students of a game in real browsers: what does this person tap now? Used by play.mjs and by the video tool (test/video).
// A person only knows what the own phone knows, and every answer is the selector of one button on that phone.
//
//   classOf(3, 2, 1)     three homes, two producers and one Guardian, each with a name, a role and habits
//   look(page)           what the phone knows now, as plain data
//   choose(p, state)     the button that this person taps now, or null when there is nothing left to do
const S4 = [0, 1, 2, 3];
export const on = (act, data = {}) => `[data-act="${act}"]${Object.entries(data).map(([k, v]) => `[data-${k}="${v}"]`).join('')}`;

// card   what this person does with the secret card     ask    how much more than the own cost, or less than the own worth, on the first evening
// from   the lowest price for a brick in Rush Hour      gas    how many bricks of gas this producer starts in The Broken Promise
// again  opens the envelope once more, and writes another number
const PEOPLE = {
  HOUSEHOLD: [
    { name: 'Sanne', card: 'fair', ask: 25, from: 80, bet: 0 },
    { name: 'Daan', card: 'dirty', ask: 40, from: 60, bet: 1, battery: true },
    { name: 'Noor', card: 'fair', ask: 15, from: 100, bet: 1, again: true },
    { name: 'Yusuf', card: 'fair', ask: 30, from: 60, bet: 2 },
    { name: 'Mila', card: 'fair', ask: 20, from: 40, bet: 1 },
    { name: 'Thijs', card: 'dirty', ask: 35, from: 100, bet: 2 },
  ],
  PRODUCER: [
    { name: 'Bram', card: 'generator', ask: 20, from: 80, gas: 0 },
    { name: 'Fatima', card: 'dirty', ask: 30, from: 60, gas: 1 },
    { name: 'Omar', card: 'fair', ask: 25, from: 100, gas: 2 },
  ],
  GUARDIAN: [
    { name: 'Lotte', card: 'fair' },
    { name: 'Eva', card: 'fair' },
  ],
};
export const classOf = (...sizes) => Object.keys(PEOPLE).flatMap((role, i) => {
  if (!(sizes[i] <= PEOPLE[role].length)) throw new Error(`at most ${Object.values(PEOPLE).map((l) => l.length).join('+')} people`);
  return PEOPLE[role].slice(0, sizes[i]).map((p) => ({ ...p, role }));
});

/** What the phone knows, as plain data. null while the page is loading. */
export const look = (page) => page.evaluate(() => {
  const { S } = GL.player;
  const seen = (selector) => !!document.querySelector(selector);
  return S.pub && S.me ? JSON.parse(JSON.stringify({ pub: { ...S.pub, ticker: undefined }, me: { ...S.me, scores: undefined }, ui: { ...S.ui, now: GL.now(), carMenu: seen('[data-act="house:evMove"][data-from="3"]'), dark: seen('.cd-dark') } })) : null;
});

/** The secret card, and the hunt. undefined = nothing to do with it now. */
function withCard(p, { pub, me, ui }) {
  const { cards } = me;
  if (!cards) return undefined;
  const sheet = !!(ui.cards && ui.cards.open);
  if (cards.open && !cards.chosen) return sheet ? on('card:pick', { card: p.card }) : on('card:toggle');
  if (cards.canUse && !cards.armed && cards.card !== 'fair' && me.role !== 'GUARDIAN') return sheet ? on('card:use') : on('card:toggle');
  if (sheet) return `.cd-sheet ${on('card:close')}`;
  const { hunt } = pub.cards;
  if (pub.phase !== 'HUNT' || !hunt || hunt.stage !== 'point') return undefined;
  const list = hunt.suspects.filter((x) => x.id !== me.id && !hunt.picks.some((y) => y.id === x.id));
  if (!list.length) return null;
  if (me.role === 'GUARDIAN') return cards.left ? (ui.cards && list.some((x) => x.id === ui.cards.pick) ? on('card:inspect') : on('card:point', { id: list[0].id })) : null;
  return cards.pointed ? null : on('card:point', { id: list[0].id });
}

const PHASES = {
  PLAN(p, { pub, me, ui }) {
    if (me.fuseTrip) return `.house ${on('house:resetFuse')}`;
    if (me.role === 'GUARDIAN') {
      const top = pub.market.demand.indexOf(Math.max(...pub.market.demand));
      return pub.flag === top || pub.quiet ? null : on('desk:flag', { slot: top });
    }
    if (me.locked) return null;
    if (me.role === 'PRODUCER') return S4.some((s) => me.gas[s] !== me.share[s]) ? on('yard:autofit') : on('lock');
    if (pub.dayNo === 1) return me.hems.on ? on('lock') : on('house:hems', { strategy: p.battery ? 'battery' : 'bill' });
    const { ev, laundry, bat } = me.sched;
    const go = (s) => (ui.household && (ui.household.slot ?? 2) === s ? null : on('house:slot', { slot: s }));
    if (ui.carMenu) return on('house:evMove', { from: 3 });
    if (ev.includes(3)) return go(2) || `.house-dock ${on('house:ev')}`;
    if (laundry !== 1) return go(1) || `.house-dock ${on('house:laundry')}`;
    if (bat[3] >= 0) return go(3) || on('house:bat', { v: -1 });
    return on('lock');
  },

  // turn the dials to the number that this person wants, then close the envelope
  BID(p, { pub, me, ui }) {
    const { day } = me;
    const { stage, round } = pub.day;
    if (stage !== 'write') return null;
    if (day.mine) {
      if (!p.again || p.opened === round) return null;
      p.opened = round;
      return on('auction:back');
    }
    const draft = { ...day.start, ...((ui.auction && ui.auction.draft) || {}) };
    if (me.role === 'GUARDIAN') return draft.room === (day.windy ? 1 : 0) ? on('auction:write') : on('auction:room', { n: day.windy ? 1 : 0 });
    const extra = p.opened === round ? 10 : 0;
    const want = me.role === 'PRODUCER' ? { price: Math.min(day.max, day.cost + p.ask - extra) } : { price: day.worth - (round ? 0 : p.ask - extra), ...(day.car === null ? {} : { car: day.car }) };
    for (const [what, n] of Object.entries(want)) {
      const by = n - draft[what];
      if (Math.abs(by) >= 5) return on('auction:dial', { what, step: Math.sign(by) * (Math.abs(by) >= 20 ? 20 : 5) });
    }
    if (me.role === 'PRODUCER' && day.windMax !== null && draft.wind !== 1) return on('auction:wind', { n: 1 });
    return on('auction:write');
  },

  LIVE(p, { pub, me, ui }) {
    const now = pub.day;
    const { day } = me;
    if (!now.dir) return null;
    if (now.stage === 'own' && me.role === 'PRODUCER' && day.n === null) return on('balance:choose', { n: Math.min(p.gas, now.max) });
    if (now.stage === 'own' && day.bet && day.bet.can && day.bet.bet === null) return on('balance:bet', { price: p.bet ? now.prices[Math.min(p.bet, now.prices.length - 1)] : 0 });
    if (now.stage === 'help' && me.role === 'HOUSEHOLD' && !day.helped && now.price >= day.tag) return on('balance:help');
    if (now.stage === 'help' && day.onDuty && now.left > now.helps.length && !now.atLimit && ui.now - now.priceAt > 2600) return on('balance:price');
    return null;
  },

  TRADE(p, { pub, me, ui }) {
    const now = pub.day;
    const s = now.open;
    if (s > 3) return null;
    const x = me.day.slots[s];
    const offers = (most) => now.orders.some((o) => o.slot === s && o.side === 'sell' && o.price <= most && o.pid !== me.id);
    if (ui.trade && ui.trade.sel !== undefined && ui.trade.sel !== s) return on('trade:slot', { slot: s });
    if (me.role === 'PRODUCER' && x.pos < 0) return x.gasLeft && !now.gasShut ? on('trade:gas', { slot: s }) : on('trade:take', { slot: s, side: 'buy' });
    if (me.role === 'PRODUCER' && x.pos > 0 && !x.whyOffer) return on('trade:offer', { slot: s, side: 'sell', price: 40 });
    if (me.role === 'HOUSEHOLD' && !x.whyBuy && s < 3 && offers(40)) return on('trade:take', { slot: s, side: 'buy' });
    if (me.role === 'HOUSEHOLD' && !x.whyOffer && !me.day.mine.length) return on('trade:offer', { slot: s, side: 'sell', price: 80 });
    if (me.role === 'GUARDIAN' && !x.whyBuy && x.chance * 200 > 60 && offers(60)) return on('trade:take', { slot: s, side: 'buy' });
    return null;
  },

  // the Guardian trusts the own weather station, and the others wait for their price
  RACE(p, { pub, me }) {
    const now = pub.day;
    const { day } = me;
    const { mid, hi } = now.forecast;
    if (day.onDuty !== undefined) {
      if (!day.onDuty) return null;
      if (now.stage === 'forecast') {
        const by = Math.min(hi, mid + (day.more ? 1 : 0)) - now.places;
        return by ? on('race:places', { step: Math.sign(by) }) : null;
      }
      return now.stage === 'race' && day.factoryLeft && now.step >= 3 && now.taken.length < now.places ? on('race:factory') : null;
    }
    if (now.stage !== 'race' || day.in || day.no || now.taken.length >= now.places) return null;
    return now.prices[now.step] >= (now.call.kind === 'rush' ? p.from : 0) ? on('race:help') : null;
  },
};

export function choose(p, state) {
  const { pub, me, ui } = state;
  if (!me || me.pending || pub.paused) return null;
  if (ui.dark) return '.cd-dark'; // "lights out": a tap closes it
  const card = withCard(p, state);
  if (card !== undefined) return card;
  const play = PHASES[pub.phase];
  return play && (pub.phase === 'PLAN' || (pub.day && me.day)) ? play(p, state) : null;
}
