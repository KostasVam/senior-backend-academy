/**
 * An independent reference for the consistent-hashing visualizer.
 *
 * Only the specification is shared with the model: FNV-1a 32-bit over the string's code units,
 * then the MurmurHash3 fmix32 finalizer; keys "user:<floor(r · 10^6)>" from Mulberry32 with
 * duplicates skipped; ring positions at h("<node>#<i>"); a key belongs to the position with the
 * smallest clockwise distance from its hash (ties to the smaller node name); mod N indexes the
 * nodes in the order added. Everything below is implemented here, differently where possible
 * (a linear clockwise-distance scan instead of a binary search), and the model must agree.
 * It also checks the known properties: mod N 4→5 moves about 4/5 of the keys, a ring about 1/5,
 * and more virtual nodes lower max/mean for the seeds tested.
 */
import { describe, expect, it } from 'vitest'
import { consistentHashingModel as model, type ChState } from '@/domain/sim/consistentHashing'

const SEEDS = [1, 2, 3]
const K = 1000

function refHash(s: string): number {
  let h = 2166136261
  for (const ch of s) {
    h = (h ^ ch.charCodeAt(0)) >>> 0
    // Multiply by 16777619 = 2^24 + 2^8 + 0x93 using shifts, to avoid sharing Math.imul code.
    h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0
  }
  h = (h ^ (h >>> 16)) >>> 0
  h = Number((BigInt(h) * 0x85ebca6bn) & 0xffffffffn)
  h = (h ^ (h >>> 13)) >>> 0
  h = Number((BigInt(h) * 0xc2b2ae35n) & 0xffffffffn)
  return (h ^ (h >>> 16)) >>> 0
}

function refKeys(seed: number, count: number): string[] {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out: string[] = []
  while (out.length < count) {
    const k = `user:${Math.floor(next() * 1_000_000)}`
    if (!out.includes(k)) out.push(k)
  }
  return out
}

const refModN = (keys: string[], nodes: string[]) => keys.map((k) => nodes[refHash(k) % nodes.length]!)

function refRing(keys: string[], nodes: string[], v: number): string[] {
  const points: [number, string][] = []
  for (const n of nodes) for (let i = 0; i < v; i++) points.push([refHash(`${n}#${i}`), n])
  return keys.map((k) => {
    const h = refHash(k)
    let best: [number, string] | null = null
    for (const [at, n] of points) {
      const d = (at - h + 2 ** 32) % 2 ** 32
      if (!best || d < best[0] || (d === best[0] && n < best[1])) best = [d, n]
    }
    return best![1]
  })
}

function figures(keys: string[], nodes: string[], owners: string[], old: string[]) {
  const load = nodes.map((n) => owners.filter((o) => o === n).length)
  const moved = owners.filter((o, i) => o !== old[i]).length
  return { load, moved, maxOverMean: Math.max(...load) / (keys.length / nodes.length) }
}

const nodesN = (n: number) => Array.from({ length: n }, (_, i) => `node-${i + 1}`)

function modelAfter(seed: number, nodes: number, vnodes: number, action: Parameters<typeof model.apply>[1]) {
  const r = model.apply(model.init({ seed, keys: K, nodes, vnodes }), action)
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

function expectModel(s: ChState, expected: Record<'mod-n' | 'ring' | 'vnodes', ReturnType<typeof figures>>) {
  for (const r of model.observe(s).schemes) {
    const e = expected[r.id]
    expect(
      r.load.map((l) => l.keys),
      r.label,
    ).toEqual(e.load)
    expect(r.moved, r.label).toBe(e.moved)
    expect(r.maxOverMean, r.label).toBeCloseTo(e.maxOverMean, 10)
  }
}

describe('consistent hashing reference', () => {
  it('generates the same keys as the model', () => {
    for (const seed of SEEDS) expect(model.init({ seed, keys: K, nodes: 4, vnodes: 64 }).keys).toEqual(refKeys(seed, K))
  })

  it('agrees with the model, and shows mod N moving about 4/5 and a ring about 1/5, when a 5th node joins 4', () => {
    for (const seed of SEEDS) {
      const keys = refKeys(seed, K)
      const n4 = nodesN(4)
      const n5 = nodesN(5)
      for (const v of [1, 256]) {
        const modN = figures(keys, n5, refModN(keys, n5), refModN(keys, n4))
        const before = refRing(keys, n4, 1)
        const ring = figures(keys, n5, refRing(keys, n5, 1), before)
        const beforeV = refRing(keys, n4, v)
        const afterV = refRing(keys, n5, v)
        const vn = figures(keys, n5, afterV, beforeV)
        expectModel(modelAfter(seed, 4, v, { type: 'add-node' }), { 'mod-n': modN, ring, vnodes: vn })

        // mod N: about 4/5 move (exactly those with h mod 4 ≠ h mod 5).
        expect(modN.moved / K, `seed ${seed} mod N`).toBeGreaterThan(0.75)
        expect(modN.moved / K, `seed ${seed} mod N`).toBeLessThan(0.85)
        // A ring moves only keys to the new node, so exactly node-5's new share.
        afterV.forEach((o, i) => {
          if (o !== beforeV[i]) expect(o).toBe('node-5')
        })
        expect(vn.moved).toBe(vn.load[4])
        if (v === 256) {
          expect(vn.moved / K, `seed ${seed} ring V=256`).toBeGreaterThan(0.15)
          expect(vn.moved / K, `seed ${seed} ring V=256`).toBeLessThan(0.25)
        }
      }
    }
  })

  it('agrees with the model when node-3 leaves five nodes', () => {
    for (const seed of SEEDS) {
      const keys = refKeys(seed, K)
      const n5 = nodesN(5)
      const n4 = n5.filter((n) => n !== 'node-3')
      const before = refRing(keys, n5, 64)
      const after = refRing(keys, n4, 64)
      after.forEach((o, i) => {
        if (o !== before[i]) expect(before[i]).toBe('node-3')
      })
      expectModel(modelAfter(seed, 5, 64, { type: 'remove-node', node: 'node-3' }), {
        'mod-n': figures(keys, n4, refModN(keys, n4), refModN(keys, n5)),
        ring: figures(keys, n4, refRing(keys, n4, 1), refRing(keys, n5, 1)),
        vnodes: figures(keys, n4, after, before),
      })
    }
  })

  it('lowers max/mean as V grows from 1 to 16 to 256, for the seeds tested', () => {
    for (const seed of SEEDS) {
      const keys = refKeys(seed, K)
      const n4 = nodesN(4)
      const skew = [1, 16, 256].map((v) => figures(keys, n4, refRing(keys, n4, v), refRing(keys, n4, v)).maxOverMean)
      expect(skew[1], `seed ${seed}`).toBeLessThan(skew[0]!)
      expect(skew[2], `seed ${seed}`).toBeLessThan(skew[1]!)
      const s16 = modelAfter(seed, 4, 1, { type: 'set-vnodes', vnodes: 16 })
      expect(model.observe(s16).schemes[2]!.maxOverMean).toBeCloseTo(skew[1]!, 10)
      expect(model.observe(s16).schemes[1]!.maxOverMean).toBeCloseTo(skew[0]!, 10)
      const s256 = modelAfter(seed, 4, 1, { type: 'set-vnodes', vnodes: 256 })
      expect(model.observe(s256).schemes[2]!.maxOverMean).toBeCloseTo(skew[2]!, 10)
    }
  })
})
