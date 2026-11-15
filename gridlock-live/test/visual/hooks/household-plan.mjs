// Example hook: give the FIRST household a specific plan while the PLAN screen is open, then photograph it.
//   node test/visual/shoot.mjs --level 1 --phase PLAN --role HOUSEHOLD --hook test/visual/hooks/household-plan.mjs
//
// onPhase() runs for EVERY phase the harness passes through, right after the phase is reached and BEFORE the screenshots.
// `capture` tells you whether this phase gets photographed (false = just passing through).
export async function onPhase({ phase, byRole, shot, log }) {
  if (phase !== 'PLAN') return;
  const hh = byRole.HOUSEHOLD[0];
  // protocol message of the phone -> server (contract section 2.1): EV in Afternoon + Evening, laundry in Afternoon,
  // battery idle, manual plan (hems: null). hh.send() waits 300 ms so the state echo has reached the phone.
  await hh.send({ t: 'sched', ev0: 2, ev1: 3, laundry: 2, bat: [0, 0, 0, 0], hems: null });
  log('household plan set');
  await shot(hh, 'extra-household-plan-closeup'); // optional extra picture, written next to the normal ones
}
