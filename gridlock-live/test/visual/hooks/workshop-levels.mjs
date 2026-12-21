import assert from 'node:assert/strict';
import { GAS_FUEL } from '../../../server/engine.js';

export async function onPhase({ phones, byRole, host, level, phase, slot }) {
  for (const phone of phones) {
    const close = phone.page.locator('.tut-x[data-act="tut:close"]');
    if (await close.isVisible()) await close.click();
    const state = await phone.page.evaluate(() => ({ pub: GL.player.S.pub, me: GL.player.S.me }));
    assert.equal(state.pub.level, level);
    assert.equal(state.pub.phase, phase);
    assert.equal(state.pub.rules.gasFuel, GAS_FUEL);
    if (phase === 'LIVE') assert.equal(state.pub.live.slot, slot);
    const coach = phone.page.locator('.cm-coach');
    if (await coach.count()) {
      assert.equal(await coach.evaluate((el) => getComputedStyle(el).position), 'relative');
      assert.equal(await coach.locator('.cm-coach-txt span').evaluate((el) => el.scrollHeight <= el.clientHeight), true);
    }
    if (level === 1 && (phase === 'BRIEF' || phase === 'PLAN') && phone.role === 'GUARDIAN') {
      for (const button of await phone.page.locator('.cm-l1-btns button').all()) {
        const rect = await button.boundingBox();
        assert.ok(rect && rect.width >= 44 && rect.height >= 44);
      }
    }
    if (phase === 'RESULTS' && state.pub.results[state.me.id]) {
      const row = host.locator(`[data-key="rw-${state.me.id}"] .rv-rank b`);
      if (await row.count()) {
        assert.equal(await phone.page.locator('.cm-rank-n').textContent(), await row.textContent());
      }
    }
    await phone.page.evaluate(() => window.scrollTo(0, 0));
  }
  if (phase === 'PLAN') {
    const producer = byRole.PRODUCER[0].page;
    assert.match(await producer.locator('.yd-gas .c-gas').textContent(), new RegExp(`€${GAS_FUEL}`));
    for (const phone of [byRole.PRODUCER[0], byRole.HOUSEHOLD[0]]) {
      assert.equal(await phone.page.locator('.cm-lock-bar').evaluate((el) => getComputedStyle(el).position), 'static');
      assert.ok(await phone.page.locator('.cm-lock-btn').isVisible());
      await phone.page.locator('.cm-lock-btn[data-act="lock"]').click();
      await phone.page.waitForFunction(() => GL.player.S.me.locked === true);
      await phone.page.locator('.cm-lock-btn[data-act="unlock"]').click();
      await phone.page.waitForFunction(() => GL.player.S.me.locked === false);
    }
    if (level > 1) assert.match(await byRole.GUARDIAN[0].page.locator('.cm-coach-txt').textContent(), /delivery starts/);
  }
  if (phase === 'CLEARING') {
    if (level > 1) assert.match(await byRole.GUARDIAN[0].page.locator('.cm-coach-txt').textContent(), /balance the grid/);
    for (const row of await byRole.PRODUCER[0].page.locator('.yd-bp-row:has(.yd-sold-none)').all()) {
      const empty = await row.locator('.yd-sold-none').boundingBox();
      const price = await row.locator('.yd-bp-x').boundingBox();
      assert.ok(empty && price && empty.x + empty.width <= price.x);
    }
  }
  if (phase === 'LIVE') {
    const producer = byRole.PRODUCER[0].page;
    const text = await producer.locator('[data-act="bazaar:assist"]').allTextContents();
    for (const label of text) {
      if (/Ramp up gas/.test(label)) assert.match(label, new RegExp(`€${GAS_FUEL}\\s*fuel`));
    }
  }
}
