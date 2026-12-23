// The desk of the game master: what to say now, and what the big button does. Pure functions of pub (= game.publicView), used by the big screen
// (js/host/board.js) and by the screen of the game master (js/control.js). All sentences to say come from GL.SCRIPT in js/content.js.
//
//   GL.host.desk(pub) -> { script, cards, go }
//     script  { title, say: [..], ask, tip }, or null
//     cards   one line about the secret cards, or ''
//     go      the big button: { text, act, note, calm, skip }     skip = after a level: the text of the button that goes on without the pages
//   GL.host.before(pub) -> in the lobby: how many phones of the class before are still on the list, or 0
//   GL.host.today(pub) -> which levels today: { lessons: [{ name, on, to }], levels: [{ level, on, to, off }] }     to = the levels after a press on it
(function () {
  const GL = window.GL;
  const P = GL.parts;
  const { esc, SLOTS } = GL;
  const EVENINGS = ['Monday', 'Tuesday', 'Wednesday'];

  const clockOf = (pub) => !!pub.deadline;
  /** In the lobby: how many phones are off, when that are most of them. Then these are the names of the class before. */
  function before(pub) {
    const off = pub.players.filter((p) => !p.connected).length;
    return pub.phase === 'LOBBY' && !pub.moved && off > 1 && off * 2 >= pub.players.length ? off : 0;
  }
  /** Somebody played dirty in this level, so there will be a hunt. */
  const tricked = (pub) => !!pub.cards && pub.cards.rounds.some((r) => r.count);
  /** Rush Hour: this part of the day has no more races. */
  const raceOver = (d) => d.stage === 'result' && (d.call.last || d.result.dark);
  /** The prices of The Sunny Bargain are on the board. */
  const landed = () => !GL.host.landed || GL.host.landed();

  /** The bill of day 1: in a cheap part of the day sun and wind were used up, so every brick there was expensive too. */
  const crowded = (pub) => pub.phase === 'CLEARING' && pub.dayNo === 0 && landed() && pub.market.price.slice(0, 3).some((p) => p >= GL.COST.gas);

  /** After this step the level is over. */
  function lastStep(pub) {
    const d = pub.day;
    if (pub.phase === 'CLEARING') return pub.dayNo === 1;
    if (!d) return false;
    return { BID: d.stage === 'wind', LIVE: d.slot === 3 && d.stage === 'bill', TRADE: d.open === 3, RACE: d.round === 2 && raceOver(d) }[pub.phase] || false;
  }

  /** The round of secret cards of which the result is on the screen now, or -1. In the next round something new comes, and that needs its own text. */
  function shown(pub) {
    const d = pub.day;
    if (pub.phase === 'CLEARING') return landed() ? pub.dayNo : -1;
    if (!d || pub.phase === 'RESULTS') return -1;
    if (d.kind === 'trade') return d.open - 1; // no result here: when a gate closes, the next part of the day has begun already
    if (d.kind === 'balance') return d.stage === 'bill' ? d.slot : -1;
    return (d.kind === 'race' ? raceOver(d) : d.stage === 'open') ? d.round : -1;
  }

  /** The text for the game master at this moment. */
  function scriptOf(pub) {
    const X = GL.SCRIPT;
    const fill = (s) => ({ ...s, say: s.say.map((t) => GL.fill(t, pub)) });
    if (pub.phase === 'LOBBY') return fill(X.LOBBY);
    if (pub.phase === 'FINAL') {
      const top = Object.entries(pub.paid || {}).filter(([, x]) => x.n).sort((a, b) => b[1].avg - a[1].avg)[0];
      return { ...fill(X.FINAL), ask: top ? X.FINAL.best[top[0]] : X.FINAL.ask };
    }
    if (pub.phase === 'HUNT') {
      const s = X.HUNT[pub.cards.hunt ? pub.cards.hunt.stage : 'point'];
      return s.free && !clockOf(pub) ? { ...s, tip: s.free } : s;
    }
    const page = pub.phase === 'RESULTS' && GL.host.reveal.script(pub);
    if (page) return page;
    // too many tricks in this round: that comes instead of the normal text
    const last = pub.cards && pub.cards.rounds[pub.cards.rounds.length - 1];
    if (last && last.dark === 'tricks' && last.round === shown(pub)) return GL.afterDark(pub, last) ? { ...X.COLLAPSE, say: [...X.COLLAPSE.say, X.COLLAPSE.more] } : X.COLLAPSE;
    const d = pub.day;
    const s = X[pub.level][pub.phase];
    if (!s) return null;
    if (pub.phase === 'RESULTS') return pub.todo ? s : { ...s, tip: X.LAST };
    if (s.first && !(pub.repair && pub.repair.balance)) return { ...s, say: s.first };
    if (Array.isArray(s)) return crowded(pub) ? s[0].full : s[pub.dayNo]; // The Sunny Bargain: another text for every day
    if (pub.phase === 'TRADE') return s.news && d.news && d.news.lines.length ? { ...s, ask: s.news } : s;
    if (pub.phase === 'LIVE') {
      if (!d.dir) return s.calm;
      if (d.stage !== 'own') return s[d.stage];
      const { short, long, ask, tip } = s.later;
      const step = d.dir > 0 ? s.many : s.own;
      return !d.slot ? step : { ...step, say: [step.say[0], d.dir > 0 ? long : short], ...(d.dir < 0 && { ask, tip }) };
    }
    const step = s.title || !d ? s : s[d.stage];
    if (pub.phase === 'RACE' && Array.isArray(step)) return step[d.round][d.call.i]; // Rush Hour: another text before every race
    if (!Array.isArray(step)) return step;
    const r = d.stage === 'open' && d.round === 0 && d.rounds[0]; // Monday: did everybody pay the same by chance? Then "who paid the most?" is a strange question
    return r && r.low === r.high ? { ...step[0], ask: step[0].same } : step[d.round];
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
   * What the big button does now. The note always tells who goes on: the clock or the host. calm = not in gold, because pressing it now breaks
   * something off; then the note tells what that costs.
   */
  function bigButton(pub) {
    const d = pub.day || {};
    const clock = clockOf(pub);
    const note = clock ? '⏱ Goes on by itself when the time is up' : '🖐 The game waits for you';
    const after = tricked(pub) ? '🕵️ Start the hunt ▶' : 'Results ▶';
    const over = lastStep(pub);
    switch (pub.phase) {
      case 'LOBBY': return pub.missing ? { text: `⏳ ${pub.missing} more ${pub.missing === 1 ? 'player' : 'players'} needed`, act: '', off: true, note: 'Or fill the empty chairs with robots' } : { text: pub.replayLevel ? `▶ Start Level ${GL.levelNo(pub.replayLevel)}` : '▶ Start the game', act: 'next' };
      case 'BRIEF': return { text: '▶ Start the level', act: 'next', note };
      case 'PLAN': return { text: '⏭ Close the market', act: 'next', note: pub.settings.auto ? note : '🖐 The game waits for you, also when the time is up' };
      case 'CLEARING': return { text: over ? after : 'Day 2 ▶', act: 'next', note };
      case 'BID': {
        if (d.stage === 'write') {
          const busy = d.people - d.ready.length;
          return { text: '⏭ Open the envelopes', act: 'next', calm: busy > 0, note: busy ? `✍️ ${busy} still ${busy === 1 ? 'writes' : 'write'}. If you open now, their number counts as it stands` : note };
        }
        return { text: over ? after : d.round === 2 ? '💨 Let the wind blow ▶' : `${EVENINGS[d.round + 1]} ▶`, act: 'next', note };
      }
      case 'LIVE': {
        if (d.stage === 'bill') return { text: over ? after : `${SLOTS[d.slot + 1]} ▶`, act: 'next', note };
        if (d.stage === 'own') return { text: '⏭ Show the choices', act: 'next', note };
        const spare = Math.min(d.gap, d.dir < 0 ? d.emergencyLeft : d.gap);
        const cost = d.gap - spare ? `${P.bricks(d.gap - spare)} short, and the lights go out` : `${P.bricks(spare)} ${d.dir < 0 ? 'of emergency power' : 'switched off by force'}, €${d.emergencyPrice}${GL.each(spare)}`;
        // the price cannot go up any more: only homes that said no before can still help. Without a clock the host has to end this
        const top = d.atLimit ? '⛰️ This is the highest price. Nobody any more? Then stop' : '⚠️ If you stop now';
        return { text: '⏭ Stop the call for help', act: 'next', calm: d.gap > 0 && !(d.atLimit && !clock), note: d.gap ? `${top}: ${cost}` : note };
      }
      case 'TRADE': return { text: `⏭ Close the gate of the ${SLOTS[Math.min(3, d.open)]}`, act: 'next', note };
      case 'RACE': {
        if (d.stage === 'forecast') return { text: '▶ Start the race', act: 'next', note };
        if (d.stage === 'race') return { text: '⏭ End this race', act: 'next', calm: true, note: '⚠️ The race ends by itself. If you stop it, the peak comes now' };
        return { text: over ? after : raceOver(d) ? `${SLOTS[d.slot + 1]} ▶` : 'Next race ▶', act: 'next', note };
      }
      case 'HUNT': {
        const h = pub.cards.hunt;
        if (!h || h.stage === 'verdict') return { text: 'Results ▶', act: 'next', note };
        const busy = h.guards.filter((g) => g.human && g.left);
        const wait = clock ? '' : '. The game waits for you';
        return { text: '⏭ End the hunt', act: 'next', calm: busy.length > 0, note: busy.length ? `⏳ ${GL.names(busy.map((g) => esc(g.name)))} can still inspect${wait}` : h.pointed < h.people ? `👉 ${h.pointed} of ${h.people} fingers are up${wait}` : note };
      }
      case 'RESULTS': {
        const { PAGES } = GL.host.reveal;
        const go = pub.todo ? `Level ${GL.levelNo(pub.todo)}` : 'the podium'; // after a replay: the first level that still has no result
        if (pub.page === PAGES.length - 1) return { text: `${pub.todo ? go : 'The podium'} ▶`, act: 'next', note };
        return { text: pub.page === null ? '🎭 In real life ▶' : `${PAGES[pub.page + 1]} ▶`, act: 'next', note: pub.page === null ? `🖐 Four short pages, and then ${go}` : note, skip: `Skip to ${go}` };
      }
      default: return { text: '↺ Back to the lobby', act: 'reset' };
    }
  }

  function today({ levels }) {
    const inOrder = (list) => GL.ORDER.filter((l) => list.includes(l)).join();
    return {
      lessons: GL.SETTINGS.lessons.map(([name, list]) => ({ name, on: inOrder(list) === inOrder(levels), to: inOrder(list) })),
      levels: GL.ORDER.map((level) => {
        const on = levels.includes(level);
        return { level, on, to: inOrder(on ? levels.filter((l) => l !== level) : [...levels, level]), off: on && levels.length === 1 };
      }),
    };
  }

  GL.host.before = before;
  GL.host.today = today;
  GL.host.desk = (pub) => ({ script: scriptOf(pub), cards: cardsLine(pub), go: bigButton(pub) });
})();
