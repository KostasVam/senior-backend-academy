/** Deterministic pseudo-random numbers, so sessions can be reproduced from their seed. */

/** xfnv1a string hash to a 32-bit unsigned integer. */
export function hashString(input: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export interface Rng {
  /** Uniform in [0, 1). */
  next(): number
  /** Uniform integer in [0, n). */
  int(n: number): number
  shuffle<T>(items: readonly T[]): T[]
  pick<T>(items: readonly T[]): T | undefined
}

/** mulberry32 seeded from a string. */
export function createRng(seed: string): Rng {
  let a = hashString(seed) || 1
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (n: number) => Math.floor(next() * n)
  return {
    next,
    int,
    shuffle<T>(items: readonly T[]): T[] {
      const out = items.slice()
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(i + 1)
        const tmp = out[i]!
        out[i] = out[j]!
        out[j] = tmp
      }
      return out
    },
    pick<T>(items: readonly T[]): T | undefined {
      return items.length ? items[int(items.length)] : undefined
    },
  }
}

export function newSeed(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}
