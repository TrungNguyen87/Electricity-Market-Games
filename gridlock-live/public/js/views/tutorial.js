// The guide behind the "?" button: a sheet with tabs. It never opens by itself. All rule texts come from js/content.js.
//   Goal     your mission in this level (in the lobby: in the first level), and who works against you
//   Try it   only in the lobby and the first level: a tiny version of your job, with fixed numbers
//   Money    the bank and the secret cards
//   Who      who does what, and when this happens in real life
//
//   GL.tutorial.sync(ctx)     before every render: forget the sheet when the level or the role changes
//   GL.tutorial.render(ctx)   -> html ('' while it is closed)
//   GL.actions['tut:*']       open, close, tab, and the three toys
(function () {
  const GL = window.GL;
  const { esc, eur } = GL;
  const A = GL.art;
  const K = GL.kit;
  const SLOTS4 = [0, 1, 2, 3];
  const levelOf = (ctx) => ctx.pub.level || GL.ORDER[0];
  const canTry = (ctx) => ctx.pub.phase === 'LOBBY' || levelOf(ctx) === 'market';
  const tabs = (ctx) => [['goal', 'Goal'], ...(canTry(ctx) ? [['try', 'Try it']] : []), ['money', 'Money'], ['who', 'Who']];

  // ───────────── the toys ─────────────
  const HOME = { price: [10, 90, 0, 90], start: [0, 3, 3], goal: 200, fuse: 3 }; // one brick everywhere, plus car, car and laundry
  const PLANT = [{ need: 8, free: 5, why: 'It is evening. Sun and wind make 5 bricks.' }, { need: 7, free: 5, why: 'Some homes moved away. Look again!' }];
  const CROWD = [[3, 4, 5, 9], [3, 5, 8, 5], [7, 4, 5, 5]];
  const fresh = () => ({ home: HOME.start.slice(), gas: 0, stage: 0, crowd: 0, hits: 0, miss: false });
  const say = (tone, icon, text) => `<p class="tut-say is-${tone}"><i aria-hidden="true">${icon}</i><span>${text}</span></p>`;
  const tile = (s, top, body, extra = '') => `<div class="tut-tile sk-${s}" ${extra}><b>${GL.SLOTS[s]}</b><span class="tut-price">${top}</span>${body}</div>`;

  function homeToy(t) {
    const load = SLOTS4.map((s) => 1 + t.home.filter((x) => x === s).length);
    const over = load.findIndex((n) => n > HOME.fuse);
    const bill = load.reduce((a, n, s) => a + n * HOME.price[s], 0);
    const icons = ['🚗', '🚗', '🧺'];
    return `<p class="tut-lead">Tap a car or the laundry to move it to the next part of the day. Can you get the bill down to <b>${eur(HOME.goal)}</b>?</p>
      <div class="tut-tiles">${SLOTS4.map((s) => tile(s, `${GL.priceArrow(HOME.price[s])} ${eur(HOME.price[s])}`, `<span class="tut-use${load[s] > HOME.fuse ? ' is-over' : ''}">${load[s]} of ${HOME.fuse}</span>${t.home.map((x, i) => (x === s ? `<button type="button" class="tut-chip" data-act="tut:move" data-step="1" data-i="${i}" data-key="c${i}" aria-label="Move the ${i < 2 ? 'car' : 'laundry'}">${icons[i]}</button>` : '')).join('')}`)).join('')}</div>
      ${over >= 0 ? say('bad', '⚡', `Too much at once in the ${GL.SLOTS[over]}: the fuse switches your power off. At most ${HOME.fuse} bricks!`) : bill <= HOME.goal ? say('good', '🎉', `${eur(bill)}: that is the best plan! In the game the prices move, because everybody wants the cheap hours.`) : say('plain', '🧾', `The bill is <b>${eur(bill)}</b>. Every home also uses 1 brick in every part of the day.`)}`;
  }

  function plantToy(t) {
    const p = PLANT[t.stage];
    const gap = p.need - p.free;
    const sold = Math.min(t.gas, gap);
    const idle = t.gas - sold;
    const missing = gap - sold;
    const ok = t.gas === gap;
    const row = (n, kind) => Array.from({ length: n }, () => A.brick(kind, { size: 's', decorative: true })).join('');
    return `<p class="tut-lead">The town needs <b>${p.need} bricks</b>. ${esc(p.why)} How many gas bricks do you start?</p>
      <div class="tut-pile">${row(p.free, 'wind')}${row(sold, 'gas')}${row(missing, 'import')}${idle ? `<em>+</em>${row(idle, 'gas')}` : ''}</div>
      <div class="tut-step"><button type="button" data-act="tut:gas" data-step="-1" aria-label="One gas brick less"${t.gas ? '' : ' disabled'}>−</button><b>${t.gas} gas</b><button type="button" data-act="tut:gas" data-step="1" aria-label="One gas brick more"${t.gas < 6 ? '' : ' disabled'}>+</button></div>
      ${ok ? say('good', '🎉', `Exactly right: ${sold} sold, +${eur(sold * 20)}.${t.stage ? ' That is your job: keep watching what the town needs.' : ''}`) : missing ? say('bad', '🚢', `${missing} missing: now power comes from abroad for €100 per brick, and the whole town pays that.`) : say('bad', '💤', `${idle} too many: nobody buys them. That costs you ${eur(idle * 20)}.`)}
      ${ok && !t.stage ? '<button type="button" class="tut-next" data-act="tut:stage">And now the town changes its mind…</button>' : ''}`;
  }

  function flagToy(t) {
    const c = CROWD[Math.min(t.crowd, CROWD.length - 1)];
    const done = t.hits >= CROWD.length;
    return `<p class="tut-lead">Where does the town use the most power? Plant your flag there. Then look what the crowd does.</p>
      <div class="tut-tiles is-crowd">${SLOTS4.map((s) => `<button type="button" class="tut-tile sk-${s}" data-act="tut:flag" data-slot="${s}" data-key="f${s}"${done ? ' disabled' : ''}><b>${GL.SLOTS[s]}</b><span class="tut-col" style="--n:${c[s]}"><i></i></span><span class="tut-use">${c[s]} bricks</span></button>`).join('')}</div>
      ${done ? say('good', '🎉', 'You have got it: wherever you plant your flag, the crowd moves on. Follow it!') : t.miss ? say('bad', '🔎', 'That is not the busiest one. Look for the highest column.') : say('plain', '🚩', t.hits ? 'Right! And now the crowd has moved. Where is it now?' : 'Where your flag stands, every brick costs €20 more.')}`;
  }

  // ───────────── the tabs ─────────────
  function goal(ctx) {
    const lv = levelOf(ctx);
    const M = GL.mission(ctx.pub, ctx.me, lv);
    return `<p class="tut-goal"><span>Level ${GL.levelNo(lv)} · ${esc(GL.LEVELS[lv].name)}</span>${esc(M.goal)}</p>
      <ol class="cm-steps">${M.steps.map((t) => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
      <p class="tut-goal is-rival"><span>Against you</span>${esc(GL.RIVALS[lv][ctx.me.role])}</p>`;
  }

  function money(ctx) {
    const lv = levelOf(ctx);
    const M = GL.LEVELS[lv][ctx.me.role];
    const c = ctx.pub.cards;
    const guard = ctx.me.role === 'GUARDIAN';
    const trick = guard ? GL.TRICKS.GUARDIAN : GL.TRICKS[lv][ctx.me.role];
    const card = (id) => { const x = GL.CARDS[id]; return `<li><span class="cd-face is-${id}" aria-hidden="true">${x.icon}</span><span><b>${x.name}</b>${esc(x.text(c.eur, trick))} ${esc(guard && x.guard ? x.guard(c.eur) : x.plus(c.eur))}</span></li>`; };
    return `<p class="tut-lead">Everybody starts with <b>${eur(GL.MONEY.start)}</b>. After ${GL.fill('{levels}', ctx.pub)} the richest player wins.</p>
      <p class="tut-lead">${esc(M.points)} You get 0 to 100 points per level, and every point is worth <b>${eur(GL.MONEY.perPoint)}</b>. 40, 60 and 80 points are 1, 2 and 3 stars.</p>
      ${c ? `<ul class="tut-cards">${['fair', 'dirty', 'generator'].map(card).join('')}</ul><p class="tut-lead">The grid can take <b>${c.limit} dirty tricks</b> per round. One more, and the lights go out for everybody. Then the cards are over for that level.</p>` : ''}`;
  }

  const who = (ctx) => `${GL.parts.who(levelOf(ctx))}<h3 class="tut-h">When does this happen in real life?</h3>${GL.parts.when(levelOf(ctx))}`;
  const toys = { HOUSEHOLD: homeToy, PRODUCER: plantToy, GUARDIAN: flagToy };

  function sync(ctx) {
    const { ui, pub, me } = ctx;
    if (!pub || !me) return;
    const key = `${pub.level}:${pub.phase === 'LOBBY'}:${me.role}`;
    if (ui.key === key) return;
    Object.assign(ui, { key, open: false, tab: 'goal', toy: fresh() });
  }

  function render(ctx) {
    const { ui, pub, me } = ctx;
    if (!pub || !me || !ui.open) return '';
    const tab = tabs(ctx).some(([id]) => id === ui.tab) ? ui.tab : 'goal';
    const body = tab === 'try' ? toys[me.role](ui.toy) : { goal, money, who }[tab](ctx);
    return `<div class="tut-wrap" data-key="tut" role="dialog" aria-modal="true" aria-label="Guide"><button type="button" class="tut-scrim" data-act="tut:close" aria-label="Close the guide" tabindex="-1"></button>
      <div class="tut-card"><header class="tut-head">${K.meepleOf(me.role, 'm')}<h2>${esc(GL.ROLE[me.role].name)}</h2><button type="button" class="tut-x" data-act="tut:close" aria-label="Close the guide">${K.svgUse('x')}</button></header>
      <nav class="tut-tabs" role="tablist">${tabs(ctx).map(([id, label]) => `<button type="button" role="tab" aria-selected="${id === tab}" class="${id === tab ? 'is-on' : ''}" data-act="tut:tab" data-tab="${id}">${label}</button>`).join('')}</nav>
      <div class="tut-body" data-key="tut-${tab}">${body}</div></div></div>`;
  }

  // ───────────── actions ─────────────
  const click = (ctx) => { ctx.sfx.play('click'); ctx.fx.haptic('tap'); };
  Object.assign(GL.actions, {
    'tut:open'(d, ctx) { ctx.ui.open = true; click(ctx); },
    'tut:close'(d, ctx) { ctx.ui.open = false; click(ctx); },
    'tut:tab'(d, ctx) { ctx.ui.tab = d.tab; click(ctx); },
    'tut:move'(d, ctx) { const h = ctx.ui.toy.home; h[d.i] = (h[d.i] + 1) % 4; click(ctx); },
    'tut:gas'(d, ctx) { ctx.ui.toy.gas = Math.max(0, Math.min(6, ctx.ui.toy.gas + Number(d.step))); click(ctx); },
    'tut:stage'(d, ctx) { ctx.ui.toy.stage = 1; click(ctx); },
    'tut:flag'(d, ctx) {
      const t = ctx.ui.toy;
      const c = CROWD[t.crowd];
      t.miss = c[d.slot] !== Math.max(...c);
      if (!t.miss) { t.hits++; t.crowd = Math.min(CROWD.length - 1, t.crowd + 1); }
      ctx.sfx.play(t.miss ? 'buzz' : 'ding');
      ctx.fx.haptic(t.miss ? 'err' : 'clack');
    },
  });
  document.addEventListener('keydown', (e) => {
    const x = e.key === 'Escape' && document.querySelector('.tut-x');
    if (x) x.click();
  });

  GL.tutorial = { sync, render };
})();
