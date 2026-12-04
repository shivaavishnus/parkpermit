/**
 * Seeded randomness for synthetic data (no dependencies). Same seed → same data, on every
 * machine and Node version. Never use Math.random in a generator.
 *
 *   import { createRng } from './rng.js';
 *   const r = createRng(42);
 *   r.int(1, 6); r.pick(['a','b']); r.weighted([['x', 3], ['y', 1]]); r.chance(0.1);
 */

/** mulberry32: tiny, fast, good enough for test data (not for cryptography). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Derive a stable 32-bit seed from a string, e.g. createRng(seedFrom('orders-2027')). */
export function seedFrom(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  const next = mulberry32(typeof seed === 'string' ? seedFrom(seed) : seed);
  const r = {
    /** Float in [0, 1). */
    next,
    /** Integer in [min, max], inclusive. */
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    /** True with probability p. */
    chance: (p) => next() < p,
    /** One element, uniformly. */
    pick: (items) => items[Math.floor(next() * items.length)],
    /** One value from [[value, weight], …]. */
    weighted(entries) {
      const total = entries.reduce((s, [, w]) => s + w, 0);
      let x = next() * total;
      for (const [value, w] of entries) if ((x -= w) < 0) return value;
      return entries[entries.length - 1][0];
    },
    /** Normal(mean, sd) via Box–Muller, optionally clamped to [min, max]. */
    normal(mean, sd, min = -Infinity, max = Infinity) {
      const u = 1 - next();
      const v = next();
      const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      return Math.min(max, Math.max(min, mean + sd * z));
    },
    /** New shuffled array (Fisher–Yates); the input is not changed. */
    shuffle(items) {
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    /** k distinct elements. */
    sample: (items, k) => r.shuffle(items).slice(0, k),
    /** A child generator with its own stream, so adding draws in one part does not shift another. */
    fork: (label) => createRng(seedFrom(`${seed}:${label}`)),
  };
  return r;
}
