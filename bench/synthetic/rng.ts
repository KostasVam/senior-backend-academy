/** A small seeded generator (mulberry32), so every synthetic curriculum and history is reproducible. */
export interface Rng {
  /** A float in [0, 1). */
  next(): number
  int(maxExclusive: number): number
  pick<T>(xs: readonly T[]): T
  chance(p: number): boolean
}

export function rng(seed: number): Rng {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (n) => Math.floor(next() * n),
    pick: (xs) => xs[Math.floor(next() * xs.length)]!,
    chance: (p) => next() < p,
  }
}

/** A stable 32-bit seed from a string, for naming seeds in reports ("medium", "learner:backlog"). */
export function seedOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
