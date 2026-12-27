// Deterministic random numbers for the fuzz tests, so a failing seed can be replayed.
export function rng(seed) {
  let state = (seed + 1) * 0x9e3779b1 >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const below = (n) => Math.floor(next() * n);
  return {
    next,
    below,
    chance: (percent) => below(100) < percent,
    pick: (items) => items[below(items.length)],
  };
}

/** Seeds of one round. Set ARCHIPLAYER_FUZZ_SEEDS for a deeper one. */
export function seeds(fallback) {
  const count = Number(process.env.ARCHIPLAYER_FUZZ_SEEDS) || fallback;
  return Array.from({ length: count }, (_, seed) => seed);
}
