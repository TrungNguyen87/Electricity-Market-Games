// Example hook: make the first household blow its Meterkast fuse (4/3 CLACK!).
// Afternoon already carries home + EV + laundry = 3 bricks (the 3x25 A limit); asking the battery to charge in the same
// slot would be a 4th brick, so the engine sheds the charge and logs a "fuse" ticker entry at CLEARING.
//   node test/visual/shoot.mjs --level 2 --phase CLEARING --hook test/visual/hooks/fuse-trip.mjs
export async function onPhase({ phase, byRole }) {
  if (phase !== 'PLAN') return;
  await byRole.HOUSEHOLD[0].send({ t: 'sched', ev0: 2, ev1: 3, laundry: 2, bat: [0, 0, 1, 0], hems: null });
}
