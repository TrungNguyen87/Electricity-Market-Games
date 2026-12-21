import assert from 'node:assert/strict';

export async function onPhase({ level, phase, host, shot }) {
  if (level !== 2 || phase !== 'RESULTS') return;
  const before = await host.evaluate(() => ({
    round: GL.hostApp.H.pub.settings.l2Round,
    roles: GL.hostApp.H.pub.players.map(({ id, role }) => ({ id, role })),
  }));
  assert.equal(before.round, 1);
  const blackout = host.locator('#hb-blackout');
  if (await blackout.isVisible()) await blackout.click();
  await host.locator('#rv-ov').waitFor({ state: 'visible' });
  await host.locator('#rv-ov [data-rv="close"]').first().click();
  await shot('host', 'round-1-recap.png');
  await host.locator('[data-act="l2escalate"]').click();
  await host.waitForFunction(() => GL.hostApp.H.pub.phase === 'BRIEF' && GL.hostApp.H.pub.settings.l2Round === 2);
  const after = await host.evaluate(() => GL.hostApp.H.pub.players.map(({ id, role }) => ({ id, role })));
  assert.deepEqual(after, before.roles);
  await shot('host', 'round-2-escalated.png');
}
