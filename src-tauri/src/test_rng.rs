//! Deterministic random numbers for the fuzz tests, so a failing seed can be replayed.

pub struct Rng(u64);

impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng((seed + 1).wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }

    pub fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    pub fn below(&mut self, n: usize) -> usize {
        (self.next() % n.max(1) as u64) as usize
    }

    pub fn chance(&mut self, percent: usize) -> bool {
        self.below(100) < percent
    }
}

/// Seeds for one of four parallel shards. The default round is small enough for every
/// test run; set `ARCHIPLAYER_FUZZ_SEEDS` to the number of seeds per shard for a deep one.
pub fn seeds(shard: u64, default: u64) -> impl Iterator<Item = u64> {
    let count = std::env::var("ARCHIPLAYER_FUZZ_SEEDS")
        .ok()
        .and_then(|n| n.parse().ok())
        .unwrap_or(default);
    (0..count).map(move |n| n * 4 + shard)
}

/// Run `case` over a shard's seeds and fail with every distinct message once.
pub fn check(shard: u64, default: u64, case: impl Fn(u64) -> Result<(), String>) {
    let failures: Vec<String> = seeds(shard, default)
        .filter_map(|s| case(s).err())
        .collect();
    assert!(
        failures.is_empty(),
        "{} seeds failed, first: {:#?}",
        failures.len(),
        &failures[..failures.len().min(4)]
    );
}
