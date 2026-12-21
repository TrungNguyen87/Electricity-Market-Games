import assert from 'node:assert/strict';

export async function onPhase({ level, phase, slot, host, send, sleep }) {
  if (level !== 2 || phase !== 'LIVE' || slot !== 0) return;
  await send('host', { t: 'h:next' }, { wait: 0 });
  await host.waitForFunction(() => GL.hostApp.H.pub.live.slot === 1);
  const start = Date.now();
  await host.locator('[data-act="pause"][data-v="1"]').first().click();
  await host.waitForFunction(() => GL.hostApp.H.pub.paused);
  await sleep(1000);
  assert.equal(await host.evaluate(() => GL.hostApp.H.pub.live.slot), 1);
  await host.locator('[data-act="pause"][data-v="0"]').first().click();
  await host.waitForFunction(() => GL.hostApp.H.pub.live.slot === 2, null, { timeout: 11000 });
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 8200 && elapsed < 10500, `8s Morning plus pause took ${elapsed}ms`);
}
