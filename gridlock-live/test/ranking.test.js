import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(fs.readFileSync(new URL('../public/js/common.js', import.meta.url), 'utf8'), {
  window, location: { search: '' }, URLSearchParams,
});

const players = [
  { stars: 3, total: 10, net: 5 },
  { stars: 3, total: 10, net: 5 },
  { stars: 2, total: 50, net: 20 },
  { stars: 2, total: 50, net: 20 },
  { stars: 2, total: 0, net: 0 },
];
for (const key of ['total', 'net']) {
  assert.deepEqual(players.map((p) => window.GL.scoreRank(players, p, key)), [1, 1, 3, 3, 5]);
}
console.log('  ✓ ties share a competition rank; stars precede euros');
const market = [
  { role: 'HOUSEHOLD', net: -20, stars: 0 },
  { role: 'HOUSEHOLD', net: -30, stars: 3 },
  { role: 'HOUSEHOLD', net: -20, stars: 1 },
  { role: 'PRODUCER', net: 1000, stars: 3 },
];
assert.deepEqual(market.map((p) => window.GL.marketRank(market, p)), [1, 3, 1, 1]);
console.log('  ✓ Level 2 euro rankings are role-specific and independent of stars');
