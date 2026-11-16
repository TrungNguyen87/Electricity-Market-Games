// Example hook: "blind herding" - every household moves its EV + laundry into the sunny Afternoon (the Level-1 trap).
// Demand piles up in one slot, gas gets expensive and the East-West cable overloads, so this is also the quickest way to get
// GOPACS to open when the default roster does not trigger it.
//   node test/visual/shoot.mjs --level 4 --phase GOPACS --hook test/visual/hooks/herd.mjs
export async function onPhase({ phase, byRole }) {
  if (phase !== 'PLAN') return;
  for (const hh of byRole.HOUSEHOLD) await hh.send({ t: 'sched', ev0: 2, ev1: 1, laundry: 2, bat: [0, 0, 0, 0], hems: null }, 50);
}
