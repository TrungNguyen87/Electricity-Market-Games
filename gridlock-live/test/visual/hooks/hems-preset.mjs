// Example hook: let every household run a HEMS autopilot preset (needs GL.hems from js/hems.js; skipped while that is a stub).
//   HEMS=trader node test/visual/shoot.mjs --level 3 --phase PLAN --hook test/visual/hooks/hems-preset.mjs
// Presets: price | self | trader   (contract section 3.4)
export async function onPhase({ phase, byRole, log }) {
  if (phase !== 'PLAN') return;
  const strategy = process.env.HEMS || 'price';
  for (const hh of byRole.HOUSEHOLD) {
    const plan = await hh.eval((strat) => {
      const G = window.GL;
      if (!G || !G.hems || typeof G.hems.plan !== 'function') return null;
      const S = G.player.S;
      return G.hems.plan(strat, { price: S.pub.market.price, soc0: 2, fuseMax: S.me.fuseMax || 3, current: S.me.sched });
    }, strategy);
    if (!plan) return log('GL.hems.plan is not available yet - nothing done');
    await hh.send({ t: 'sched', ev0: plan.ev[0], ev1: plan.ev[1], laundry: plan.laundry, bat: plan.bat, hems: plan.hems }, 50);
  }
  log(`HEMS preset "${strategy}" applied to ${byRole.HOUSEHOLD.length} households`);
}
