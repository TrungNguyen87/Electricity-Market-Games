import assert from 'node:assert/strict';

export async function onPhase({ phase, byRole, host, shot }) {
  const phone = byRole.HOUSEHOLD[0];
  const page = phone.page;
  if (phase === 'PLAN') {
    const other = byRole.HOUSEHOLD[1].page;
    const closeOther = other.locator('.tut-x[data-act="tut:close"]');
    if (await closeOther.isVisible()) await closeOther.click();
    await other.locator('.house-tab[data-slot="0"]').click();
    await other.locator('[data-act="house:unassignEv"]').click();
    await other.waitForFunction(() => GL.player.S.me.sched.ev.includes(null));
    await other.locator('.house-tab[data-slot="2"]').click();
    await other.locator('.house-dock-btn[data-act="house:ev"]').click();
    await other.locator('.bub-chip[data-from="-1"]').click();
    await other.waitForFunction(() => !GL.player.S.me.sched.ev.includes(null) && GL.player.S.me.sched.ev.includes(2));
    await other.locator('[data-act="house:hemsToggle"]').click();
    await other.waitForFunction(() => GL.player.S.me.sched.hems === 'price');
    assert.equal(await other.evaluate(() => GL.player.S.me.fuseTrip), null);
    assert.equal(await other.evaluate(() => GL.player.S.me.plan.shed.some(Boolean)), false);
    const close = page.locator('.tut-x[data-act="tut:close"]');
    if (await close.isVisible()) await close.click();
    await page.locator('.house-tab[data-slot="0"]').click();
    await page.locator('[data-act="house:unassignEv"]').click();
    await page.waitForFunction(() => GL.player.S.me.sched.ev.includes(null));
    await page.locator('.house-tab[data-slot="3"]').click();
    await page.locator('[data-act="house:unassignLaundry"]').click();
    await page.waitForFunction(() => GL.player.S.me.sched.laundry === null);
    await shot(phone, 'unassigned-planning');

    await host.locator('.hb-logo').first().click();
    for (const p of [host, page]) await p.evaluate(() => {
      window.__countdownSounds = [];
      const original = GL.sfx.play;
      GL.sfx.play = function (name, opts) {
        const started = original.call(this, name, opts);
        if (name === 'click') window.__countdownSounds.push({ seconds: GL.secsLeft(window.GL.player ? GL.player.S.pub : GL.hostApp.H.pub), started });
        return started;
      };
    });
    await host.evaluate(() => {
      const left = GL.secsLeft(GL.hostApp.H.pub);
      let reduce = left - 15;
      while (reduce > 0) {
        const n = Math.min(60, reduce);
        GL.hostApp.send({ t: 'h:time', sec: -n });
        reduce -= n;
      }
    });
    await page.waitForFunction(() => window.__countdownSounds.some((x) => x.seconds <= 15 && x.seconds > 0 && x.started));
    await host.waitForFunction(() => window.__countdownSounds.some((x) => x.seconds <= 15 && x.seconds > 0 && x.started));
    assert.equal(await host.evaluate(() => GL.hostApp.H.pub.phase), 'PLAN');
    assert.equal(await host.evaluate(() => GL.hostApp.H.pub.settings.auto), false);
    await host.evaluate(() => GL.hostApp.send({ t: 'h:time', sec: -60 }));
    await page.waitForFunction(() => GL.player.S.me.autoAllocated && GL.player.S.me.sched.laundry !== null && GL.player.S.me.sched.ev.every(Number.isInteger));
    assert.equal(await host.evaluate(() => GL.hostApp.H.pub.phase), 'PLAN');
    await shot(phone, 'deadline-allocation');
    await host.evaluate(() => GL.hostApp.send({ t: 'h:time', sec: 120 }));
  }
  if (phase === 'CLEARING') {
    const me = await page.evaluate(() => GL.player.S.me);
    assert.ok(me.sched.ev.every(Number.isInteger));
    assert.equal(me.sched.ev.includes(3), true);
    assert.ok(Number.isInteger(me.sched.laundry));
    assert.ok(me.plan.grid.every((n) => n <= 3));
    assert.ok(!me.fuseTrip);
  }
  if (phase === 'RESULTS') {
    const text = await page.locator('.cm-notes').innerText();
    assert.match(text, /Automatically allocated:.*EV:.*Laundry:/);
    await shot(phone, 'automatic-allocation-result');
  }
}
