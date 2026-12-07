/** The hash table model against java.util.HashMap on OpenJDK 17 (docs/PART5_PLAN.md, P5B.5). */
import { describe, expect, it } from 'vitest'
import { seededRandom } from '@/domain/sim/core'
import { bucketIndex, hashModel as m, javaStringHash, type HashAction } from '@/domain/sim/hashTable'

// Copied from the Java program's output: key, String.hashCode, index at 16, index at 32.
const JAVA: [string, number, number, number][] = [
  ['Aa', 2112, 0, 0],
  ['BB', 2112, 0, 0],
  ['AaAa', 2031744, 15, 31],
  ['AaBB', 2031744, 15, 31],
  ['BBAa', 2031744, 15, 31],
  ['BBBB', 2031744, 15, 31],
  ['apple', 93029210, 1, 17],
  ['pear', 3436774, 2, 18],
  ['k1', 3366, 6, 6],
  ['k13', 104397, 12, 12],
  ['user:42', -147170163, 7, 23],
]

describe('hash table model', () => {
  it('computes the same hash codes and bucket indices as Java', () => {
    for (const [key, hash, i16, i32] of JAVA) {
      expect(javaStringHash(key), key).toBe(hash)
      expect(bucketIndex(hash, 16), key).toBe(i16)
      expect(bucketIndex(hash, 32), key).toBe(i32)
    }
  })

  it('resizes from 16 to 32 on the thirteenth put, as HashMap did', () => {
    let s = m.init({ capacity: 16, loadFactor: 0.75 })
    for (let i = 1; i <= 13; i++) {
      const r = m.apply(s, { type: 'put', key: `k${i}` })
      expect(r.ok).toBe(true)
      if (r.ok) s = r.state
      expect(s.buckets.length, `after k${i}`).toBe(i < 13 ? 16 : 32)
    }
  })

  it('keeps every invariant on seeded random walks', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rand = seededRandom(seed)
      let s = m.init({ capacity: 4, loadFactor: 0.75 })
      for (let i = 0; i < 150; i++) {
        const options: HashAction[] = m.actions(s)
        const r = m.apply(s, options[Math.floor(rand() * options.length)]!)
        expect(r.ok).toBe(true)
        if (r.ok) s = r.state
        expect(m.invariants(s)).toEqual([])
      }
    }
  })
})
