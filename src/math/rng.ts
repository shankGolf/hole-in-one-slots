/** Uniform [0, 1) source. The game, the sim, and the tests all share this shape. */
export interface RNG {
  next(): number;
}

/** Deterministic generator (mulberry32). Same seed → same sequence. */
export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

export function randomRNG(): RNG {
  return { next: () => Math.random() };
}

export function int(rng: RNG, n: number): number {
  return Math.floor(rng.next() * n);
}

/** Scripted stream for tests. Extra pulls return `fill`. */
export function scriptedRNG(values: number[], fill = 0.999): RNG {
  let i = 0;
  return {
    next() {
      const v = i < values.length ? values[i++] : fill;
      return v;
    },
  };
}
