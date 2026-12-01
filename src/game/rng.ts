/** Uniform float in [0, 1). */
export type Rng = () => number

/** mulberry32 — small, fast, and stable across platforms. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sequenceRng(values: number[]): Rng {
  let i = 0
  return () => {
    const v = values[i] ?? 0.999999
    i += 1
    return v
  }
}

export function freshRng(): Rng {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return createRng(buf[0] || 1)
}
