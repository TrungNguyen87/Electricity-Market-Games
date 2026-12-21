import assert from 'node:assert/strict';

export async function onPhase({ level, phase, slot, host, byRole, shot }) {
  if (level !== 2) return;
  const home = byRole.HOUSEHOLD[0].page;
  const producer = byRole.PRODUCER[0].page;
  const guardian = byRole.GUARDIAN[0].page;
  for (const page of [home, producer, guardian]) {
    const close = page.locator('.tut-x[data-act="tut:close"]');
    if (await close.isVisible()) await close.click();
  }
  if (phase === 'PLAN') {
    await home.getByText('Day prepared automatically').waitFor();
    assert.equal(await home.locator('[data-act="lock"]').count(), 0);
    await shot('HOUSEHOLD', 'level2-automatic-plan.png', { fullPage: true });
  }
  if (phase === 'RESULTS') {
    for (const page of [home, producer]) {
      const state = await page.evaluate(() => ({ me: GL.player.S.me, results: GL.player.S.pub.results }));
      const result = state.results[state.me.id];
      assert.equal(result.stars, 3);
      assert.ok(result.notes.some((note) => /^Live help actions: [1-9]/.test(note)));
    }
  }
  if (phase !== 'LIVE') return;
  if (slot === 0) {
    const before = await home.evaluate(() => GL.player.S.pub.live.res);
    assert.ok(before > 0);
    await shot('HOUSEHOLD', 'level2-night-before.png', { fullPage: true });
    await home.locator('[data-act="bazaar:shift"]').click();
    await home.waitForFunction((n) => GL.player.S.pub.live.res === n - 1, before);
    await host.waitForFunction((n) => GL.hostApp.H.pub.live.res === n - 1, before);
    await shot('HOUSEHOLD', 'level2-night-after.png', { fullPage: true });
    await shot('host', 'level2-night-host.png');
  }
  if (slot === 2) {
    let before = await home.evaluate(() => GL.player.S.pub.live.res);
    assert.ok(before < 0);
    await shot('HOUSEHOLD', 'level2-storm-before.png', { fullPage: true });
    await home.locator('[data-act="bazaar:shift"]').click();
    await home.waitForFunction((n) => GL.player.S.pub.live.res === n + 1, before);
    before++;
    await home.locator('[data-act="bazaar:assist"]').click();
    await home.waitForFunction((n) => GL.player.S.pub.live.res === n + 1 && GL.player.S.me.soc === 1, before);
    before++;
    await producer.waitForFunction((n) => GL.player.S.pub.live.res === n, before);
    const available = [];
    for (const phone of byRole.PRODUCER) {
      if (await phone.page.locator('[data-act="bazaar:assist"]:enabled').count()) available.push(phone.page);
    }
    assert.ok(available.length, 'a producer has spare gas');
    await available[0].locator('[data-act="bazaar:assist"]').click();
    await available[0].waitForFunction((n) => GL.player.S.pub.live.res === n + 1, before);
    before++;
    const reserve = guardian.locator('[data-act="desk:reserve"]:enabled').first();
    await reserve.waitFor({ state: 'visible' });
    await reserve.click();
    await guardian.waitForFunction((n) => GL.player.S.pub.live.res === n + 1, before);
    await shot('HOUSEHOLD', 'level2-storm-after.png', { fullPage: true });
    await shot('host', 'level2-storm-host.png');
  }
}
