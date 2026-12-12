/** The consistent-hashing model: hash values, placement rules and invariants. */
import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/domain/sim/core'
import {
  consistentHashingModel as m,
  hash32,
  ownersRing,
  ringPoints,
  type ChAction,
  type ChState,
} from '@/domain/sim/consistentHashing'

const start = (nodes = 4, vnodes = 64): ChState => m.init({ seed: 1, keys: 1000, nodes, vnodes })
const step = (s: ChState, a: ChAction): ChState => {
  const r = m.apply(s, a)
  if (!r.ok) throw new Error(r.reason)
  return r.state
}

describe('consistent hashing model', () => {
  it('hashes with FNV-1a 32-bit and the fmix32 finalizer', () => {
    // FNV-1a("") is the offset basis 0x811c9dc5 and FNV-1a("a") is 0xe40c292c (FNV test vectors);
    // the values below are those, passed through fmix32 by hand.
    const fmix = (h: number) => {
      h ^= h >>> 16
      h = Math.imul(h, 0x85ebca6b)
      h ^= h >>> 13
      h = Math.imul(h, 0xc2b2ae35)
      h ^= h >>> 16
      return h >>> 0
    }
    expect(hash32('')).toBe(fmix(0x811c9dc5))
    expect(hash32('a')).toBe(fmix(0xe40c292c))
    expect(hash32('foobar')).toBe(fmix(0xbf9cf968))
  })

  it('generates the same distinct keys for the same seed', () => {
    const a = start()
    expect(a.keys).toHaveLength(1000)
    expect(new Set(a.keys).size).toBe(1000)
    expect(start().keys).toEqual(a.keys)
    expect(m.init({ seed: 2, keys: 1000, nodes: 4, vnodes: 64 }).keys).not.toEqual(a.keys)
  })

  it('reports no movement before any change', () => {
    for (const r of m.observe(start()).schemes) expect(r.moved).toBe(0)
  })

  it('assigns a key to the first ring position at or after its hash, wrapping around', () => {
    const points = ringPoints(['a', 'b', 'c'], 1)
    const [first, second] = points
    // A key just after the last position wraps to the first.
    const keys = ['x', 'y', 'z', 'w']
    const owners = ownersRing(keys, ['a', 'b', 'c'], 1)
    keys.forEach((k, i) => {
      const h = hash32(k)
      const expected = points.find((p) => p.at >= h) ?? first!
      expect(owners[i], k).toBe(expected.node)
    })
    expect(second!.at).toBeGreaterThanOrEqual(first!.at)
  })

  it('changes nothing under mod N or the plain ring when only V changes', () => {
    const s = step(start(4, 1), { type: 'set-vnodes', vnodes: 16 })
    const [modN, ring, vnodes] = m.observe(s).schemes
    expect(modN!.moved).toBe(0)
    expect(ring!.moved).toBe(0)
    expect(vnodes!.moved).toBeGreaterThan(0)
  })

  it('refuses impossible actions', () => {
    expect(m.apply(start(2), { type: 'remove-node', node: 'node-1' }).ok).toBe(false)
    expect(m.apply(start(), { type: 'remove-node', node: 'node-9' }).ok).toBe(false)
    expect(m.apply(start(8), { type: 'add-node' }).ok).toBe(false)
    expect(m.apply(start(), { type: 'set-vnodes', vnodes: 3 }).ok).toBe(false)
    expect(m.apply(start(4, 64), { type: 'set-vnodes', vnodes: 64 }).ok).toBe(false)
  })

  it('keeps every invariant on seeded random walks', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rand = seededRandom(seed)
      let s = m.init({ seed, keys: 200, nodes: 3, vnodes: 4 })
      for (let i = 0; i < 25; i++) {
        const options = m.actions(s)
        s = step(s, options[Math.floor(rand() * options.length)]!)
        expect(m.invariants(s)).toEqual([])
      }
    }
  })
})
