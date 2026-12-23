// Grid Guardian, The Sunny Bargain: the flag that makes one part of the day more expensive (PLAN) and what it did (CLEARING). The control desk.
// The screens of the other levels are in the file with the name of the level.
//
//   GL.views.guardian = { plan, clearing }
//   GL.actions['desk:flag']            plant the flag on a part of the day; the same part again takes it away
//
// Every number comes from the server: pub.market.demand (what the town wants now), pub.habit.demand (what it would want without any
// price), pub.flag, pub.fee, pub.duty (Guardians work in shifts), me.onDuty, me.watch (% of the time that the flag stood right), pub.quiet.
(function () {
  const GL = window.GL;
  const { esc, SLOTS } = GL;
  const ui = GL.ui;
  const A = GL.art;
  const P = GL.parts;
  const FLAG = () => P.sym('pt-flag', '0 0 30 46');

  const chassis = (inner) => `<div class="desk"><div class="ds-hazard gl-hazard" aria-hidden="true"></div><i class="ds-knob" aria-hidden="true"></i><i class="ds-lamp" aria-hidden="true"></i>${inner}</div>`;
  const nameList = (slots) => slots.map((s) => SLOTS[s]).join(' and ');
  const topOf = (list) => [0, 1, 2, 3].filter((s) => list[s] === Math.max(...list));

  /** The town as four columns of bricks. A thin frame shows what everybody would use from habit, without looking at a price. */
  function town(o) {
    // o: { demand, habit, price, flag, act, disabled }
    const max = Math.max(1, ...o.demand, ...o.habit);
    const top = topOf(o.demand);
    return `<div class="ds-town" role="group" aria-label="What the town uses in the four parts of the day">${[0, 1, 2, 3].map((s) => {
      const on = o.flag === s;
      const busy = top.includes(s);
      const tag = o.act ? 'button' : 'div';
      const aria = `${SLOTS[s]}: ${o.demand[s]} bricks${busy ? ', the busiest' : ''}, from habit ${o.habit[s]}, price €${o.price[s]}${on ? ', your flag is here' : ''}`;
      return `<${tag}${o.act ? ` type="button" data-act="desk:flag" data-slot="${s}" data-on="${on ? 0 : 1}" aria-pressed="${on}"${o.disabled ? ' disabled' : ''}` : ''} class="ds-col sk-${s}${on ? ' is-on' : ''}${busy ? ' is-busy' : ''}" data-key="col${s}" aria-label="${esc(aria)}">
        <span class="ds-col-plot"><i class="ds-col-habit" style="--h:${(o.habit[s] / max).toFixed(3)}"></i><i class="ds-col-bar" style="--h:${(o.demand[s] / max).toFixed(3)}"></i>
          <span class="ds-col-top" style="--h:${(o.demand[s] / max).toFixed(3)}">${on ? `<span class="ds-flag" data-key="flag${s}">${FLAG()}</span>` : ''}<b>${o.demand[s]}</b></span></span>
        <b class="ds-col-n">${SLOTS[s]}</b>
        ${ui.priceChip(o.price[s])}
        <span class="ds-col-tag">${busy ? 'busiest' : ''}</span></${tag}>`;
    }).join('')}</div>`;
  }

  const legend = '<p class="ds-legend"><span><i class="now"></i>bricks now</span><span><i class="habit"></i>from habit, without looking at a price</span></p>';

  // ───────────── PLAN ─────────────
  function status(pub, me, top) {
    const f = pub.flag;
    if (f === null) return { k: 'bad', t: `No flag yet. The <b>${nameList(top)}</b> ${top.length > 1 ? 'are' : 'is'} the busiest.` };
    if (top.includes(f)) return { k: 'good', t: `Good spot. The <b>${SLOTS[f]}</b> is the busiest part.` };
    const d = pub.market.demand;
    return d[f] >= d[top[0]] * 0.9
      ? { k: 'good', t: `Still fine: the <b>${SLOTS[f]}</b> is nearly as busy as the ${nameList(top)}.` }
      : { k: 'bad', t: `The crowd has moved! Now the <b>${nameList(top)}</b> ${top.length > 1 ? 'are' : 'is'} the busiest.` };
  }

  function plan(ctx) {
    const { pub, me } = ctx;
    const m = pub.market;
    const top = topOf(m.demand);
    const st = status(pub, me, top);
    const next = pub.dayNo === 0 && pub.actors.filter((a) => a.role === 'GUARDIAN').findIndex((a) => a.id === me.id) === 1; // two days: a third Guardian has no turn here
    const watch = me.watch === null ? '' : `<span>Flag on the right spot <b>${me.watch}%</b> of the time</span>`;
    const head = me.onDuty
      ? `<p class="ds-status is-${st.k}" role="status" aria-live="polite">${A.icon('bolt', { size: 22 })}<span>${st.t}</span></p>`
      : `<p class="ds-status"><span>👮 <b>${esc(pub.duty.name)}</b> has the flag today. ${next ? 'Watch closely: tomorrow it is your turn.' : 'Give advice: where should the flag go?'}</span></p>`;
    return chassis(`${P.weather(pub, watch)}${head}
      ${A.panel(`${town({ demand: m.demand, habit: pub.habit.demand, price: m.price, flag: pub.flag, act: me.onDuty, disabled: pub.quiet })}${legend}`, { cls: 'navy ds-forecast', title: 'What the town uses' })}
      <p class="ds-coach"><span class="ds-coach-ic" aria-hidden="true">${FLAG()}</span><span>${pub.quiet ? 'Last seconds: the flag stays where it is.' : me.onDuty ? `Tap a column to plant the flag. Every brick there costs a home <b>€${pub.fee} extra</b>, so people look for another moment.` : `Where the flag stands, every brick costs a home <b>€${pub.fee} extra</b>.`}</span></p>
      ${pub.hems.allowed ? `<p class="ds-foot">🤖 ${pub.hems.on} of ${pub.hems.total} homes have their HEMS on. A HEMS also looks at your flag.</p>` : ''}`);
  }

  // ───────────── CLEARING ─────────────
  function clearing(ctx) {
    const { pub, me } = ctx;
    const day = pub.days[pub.days.length - 1];
    const top = topOf(day.demand);
    const habitTop = topOf(day.habit.demand);
    const less = Math.max(...day.habit.demand) - Math.max(...day.demand);
    const flag = day.flag === null ? 'There was no flag at the end.' : top.includes(day.flag) ? `The flag stood in the ${SLOTS[day.flag]}, on the busiest part.` : `The flag stood in the ${SLOTS[day.flag]}. The busiest part was the ${nameList(top)}.`;
    return chassis(`${P.weather(pub)}
      ${A.panel(`<div class="ds-verdict"><b class="ds-verdict-t">${less > 0 ? `The highest peak is ${less} ${less === 1 ? 'brick' : 'bricks'} lower than from habit` : less < 0 ? `The highest peak is ${-less} ${less === -1 ? 'brick' : 'bricks'} higher than from habit` : 'The highest peak is as high as from habit'}</b>
          <span class="ds-verdict-s">From habit: ${Math.max(...day.habit.demand)} in the ${nameList(habitTop)}. Now: ${Math.max(...day.demand)} in the ${nameList(top)}. ${flag}</span></div>
        ${town({ demand: day.demand, habit: day.habit.demand, price: day.price, flag: day.flag })}${legend}`, { cls: 'navy ds-forecast', title: `Day ${pub.dayNo + 1}` })}
      ${me.watch === null ? '' : `<p class="ds-coach"><span class="ds-coach-ic" aria-hidden="true">${FLAG()}</span><span>The flag was on the right spot <b>${me.watch}%</b> of the time.</span></p>`}
      ${GL.kit.waiting(pub.dayNo === 0 ? 'Next: day 2, with other weather…' : 'Next: your result…')}`);
  }

  GL.actions = GL.actions || {};
  GL.actions['desk:flag'] = (d, ctx) => {
    ctx.send({ t: 'flag', slot: Number(d.slot), on: d.on === '1' });
    ctx.sfx.play('clack');
    ctx.fx.haptic('clack');
    return false; // the server's answer draws the flag
  };

  GL.views.guardian = { plan, clearing };
})();
