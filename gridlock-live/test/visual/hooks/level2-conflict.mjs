import assert from 'node:assert/strict';

export async function onPhase({ level, phase, slot, host, byRole, shot }) {
  if (level !== 2) return;
  const homes = byRole.HOUSEHOLD.map((p) => p.page);
  const producers = byRole.PRODUCER.map((p) => p.page);
  const guardian = byRole.GUARDIAN[0].page;
  for (const page of [...homes, ...producers, guardian]) {
    const close = page.locator('.tut-x[data-act="tut:close"]');
    if (await close.isVisible()) await close.click();
  }
  if (phase === 'BRIEF') {
    assert.equal(await host.evaluate(() => GL.hostApp.H.pub.settings.l2Round), 1);
    await shot('host', 'round-1-settings.png');
    await host.locator('[data-act="l2round"][data-round="3"]').click();
    await host.waitForFunction(() => GL.hostApp.H.pub.settings.l2Round === 3);
    assert.equal(await host.locator('.hf-l2rules').evaluate((el) => el.open), false);
    await shot('host', 'round-3-settings.png');
  }
  if (phase === 'LIVE' && slot === 0) {
    const read = () => homes[0].evaluate(() => GL.player.S.pub.live.res);
    assert.equal(await read(), 3);
    for (const page of homes.slice(0, 2)) {
      const before = await read();
      await page.locator('[data-act="bazaar:shift"]').click();
      await page.waitForFunction((n) => GL.player.S.pub.live.res === n - 1, before);
    }
    await homes[2].waitForFunction(() => GL.player.S.pub.live.res === 1);
    let wind;
    for (const page of producers) {
      await page.waitForFunction(() => GL.player.S.pub.live.res === 1);
      if (await page.locator('[data-act="bazaar:assist"]:enabled').count()) wind = page;
    }
    assert.ok(wind, 'wind producer can curtail');
    await shot('HOUSEHOLD#3', 'conflict-night-before.png', { fullPage: true });
    await Promise.all([
      homes[2].locator('[data-act="bazaar:shift"]').click(),
      wind.locator('[data-act="bazaar:assist"]').click(),
    ]);
    await host.waitForFunction(() => GL.hostApp.H.pub.live.dispatch);
    assert.equal(await read(), 1, 'frequency remains frozen during the wave');
    await host.locator('[data-act="pause"][data-v="1"]').first().click();
    await host.waitForFunction(() => GL.hostApp.H.pub.paused);
    await shot('host', 'dispatch-wave-paused.png');
    await shot('HOUSEHOLD#3', 'dispatch-wave-phone.png', { fullPage: true });
    assert.equal(await read(), 1);
    await host.locator('[data-act="pause"][data-v="0"]').first().click();
    await homes[0].waitForFunction(() => GL.player.S.pub.live.res === -1);
    await host.waitForFunction(() => GL.hostApp.H.pub.live.res === -1);
    await host.waitForFunction(() => document.querySelector('.hb-imb-v')?.textContent.includes('1 short'));
    const publicState = await host.evaluate(() => GL.hostApp.H.pub);
    assert.equal(publicState.plans.hh[0].soc, undefined);
    assert.equal(publicState.plans.prod[0].gas, undefined);
    await shot('host', 'conflict-overshoot.png');
    await guardian.locator('[data-act="desk:reserve"]:enabled').first().click();
    await host.waitForFunction(() => GL.hostApp.H.pub.live.res === 0 && GL.hostApp.H.pub.ticker.some((event) => event.kind === 'reserve' && event.direction === 'up'));
  }
  if (phase === 'LIVE' && slot === 1) {
    assert.match(await homes[0].locator('body').innerText(), /Morning balanced/i);
    assert.match(await homes[0].locator('body').innerText(), /Your resources/i);
  }
  if (phase === 'LIVE' && slot === 2) {
    const res = await guardian.evaluate(() => GL.player.S.pub.live.res);
    assert.ok(res < 0);
    assert.equal(await guardian.evaluate(() => GL.player.S.pub.live.reserveLeft), 1);
    await guardian.locator('[data-act="desk:reserve"]:enabled').first().click();
    await guardian.waitForFunction(() => GL.player.S.pub.live.reserveLeft === 0);
    await shot('GUARDIAN', 'conflict-shared-reserve.png', { fullPage: true });
  }
  if (phase === 'LIVE' && slot === 3) {
    const page = homes[0];
    await page.locator('[data-act="bazaar:evening"]').waitFor({ state: 'visible' });
    const before = await page.evaluate(() => ({ res: GL.player.S.pub.live.res, soc: GL.player.S.me.soc, bill: GL.player.S.me.ledger.da, price: GL.player.S.pub.market.price[3] }));
    await shot('HOUSEHOLD', 'conflict-evening-before.png', { fullPage: true });
    await page.locator('[data-act="bazaar:evening"]').click();
    await page.waitForFunction((x) => GL.player.S.pub.live.res === x.res + 1 && GL.player.S.me.soc === x.soc - 1 && GL.player.S.me.ledger.da === x.bill + x.price, before);
    await shot('HOUSEHOLD', 'conflict-evening-after.png', { fullPage: true });
  }
  if (phase === 'RESULTS') {
    for (const page of [homes[0], producers[0], guardian]) {
      const state = await page.evaluate(() => ({ me: GL.player.S.me, results: GL.player.S.pub.results }));
      assert.ok(state.results[state.me.id].notes.some((n) => /^Shared reserve cost: €/.test(n)));
    }
  }
}
