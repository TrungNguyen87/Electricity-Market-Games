import assert from 'node:assert/strict';

export async function onPhase({ byRole, host, phase, shot }) {
  if (phase === 'LOBBY') {
    assert.equal(await host.locator('.hf-diff').count(), 0);
    await host.locator('[data-act="sim:open"]').first().click();
    await host.locator('[data-sim="step"][data-v="2"]').click();
    const frame = host.frameLocator('#hs-sim-frame');
    await frame.locator('.house-tab').first().waitFor();
    await host.locator('[data-sim="hh-trip"]').click();
    await frame.locator('.house-coach[role="alert"] [data-act="house:resetFuse"]').waitFor();
    await host.locator('[data-sim="step"][data-v="3"]').click();
    await host.locator('[data-sim="step"][data-v="2"]').click();
    assert.equal(await frame.locator('.house-coach[role="alert"] [data-act="house:resetFuse"]').count(), 0);
    await host.locator('[data-sim="close"]').click();
    return;
  }
  if (phase !== 'PLAN') return;
  const page = byRole.HOUSEHOLD[0].page;
  const close = page.locator('.tut-x[data-act="tut:close"]');
  if (await close.isVisible()) await close.click();
  await page.locator('.house-tab[data-slot="0"]').click();
  await page.locator('.house-dock-btn[data-act="house:ev"]').click();
  await page.locator('.bub-chip[data-from="3"]').click();
  await page.waitForFunction(() => GL.player.S.me.sched.ev.every((s) => s === 0));
  const before = await page.evaluate(() => JSON.stringify(GL.player.S.me.sched));

  await page.locator('.house-dock-btn[data-act="house:laundry"]').click();
  await page.waitForFunction(() => !!GL.player.S.me.fuseTrip);
  const tripped = await page.evaluate(() => GL.player.S.me);
  assert.deepEqual(tripped.fuseTrip, { slot: 0, attempt: 4 });
  assert.equal(JSON.stringify(tripped.sched), before);
  assert.deepEqual(tripped.loads, [0, 0, 0, 0]);
  await shot(byRole.HOUSEHOLD[0], 'household-fuse-tripped');
  await page.locator('.house-dock-btn[data-act="house:resetFuse"]').click();
  await page.waitForFunction(() => !GL.player.S.me.fuseTrip);
  await shot(byRole.HOUSEHOLD[0], 'household-fuse-reset');

  await page.locator('[data-act="house:bat"][data-v="-2"]').click();
  await page.waitForFunction(() => GL.player.S.me.sched.bat[0] === -2);
  await page.locator('.house-dock-btn[data-act="house:laundry"]').click();
  await page.waitForFunction(() => GL.player.S.me.sched.laundry === 0);
  await page.locator('.house-tab[data-slot="2"]').click();
  await page.locator('[data-act="house:bat"][data-v="2"]').click();
  await page.waitForFunction(() => GL.player.S.me.sched.bat[2] === 2);
  const after = await page.evaluate(() => GL.player.S.me);
  assert.deepEqual(after.sched.ev, [0, 0]);
  assert.equal(after.plan.grid[0], 2);
  assert.equal(after.plan.grid[2], 3);
  assert.equal(after.plan.socEnd, 2);
}
