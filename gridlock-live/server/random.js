// Random helpers that work in Node and in the browser (the Demo on the host screen runs this same engine in the browser).
const webcrypto = globalThis.crypto && globalThis.crypto.getRandomValues ? globalThis.crypto : (await import('node:crypto')).webcrypto;

/** Unguessable lower-case hex string, for player ids and tokens. */
export function randomHex(bytes) {
  return [...webcrypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A fresh seed for makeRng (never 0). */
export const randomSeed = () => webcrypto.getRandomValues(new Uint32Array(1))[0] || 1;

/**
 * Small seeded generator (mulberry32). The same seed always produces the same day, so tests and replays are exact.
 * rng() -> 0..1, rng.int(a, b) -> whole number a..b (both included), rng.pick(list), rng.shuffle(list) -> new shuffled list.
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  rng.pick = (list) => list[Math.floor(rng() * list.length)];
  rng.shuffle = (list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return rng;
}
