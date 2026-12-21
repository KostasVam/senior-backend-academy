/**
 * Part 9B.1: sameValue decides equality by walking both values. It must agree with comparing the
 * canonical JSON text in every case, since merge and history parts rely on it.
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { canonical, sameValue } from '@/domain/sync/canonical'

const leaf = fc.oneof(
  fc.constant(undefined),
  fc.constant(null),
  fc.boolean(),
  fc.integer({ min: -3, max: 3 }),
  fc.double({ noNaN: false }),
  fc.constantFrom(0, -0, NaN, Infinity, -Infinity, 1e-7),
  fc.constantFrom('', 'a', 'b', 'é', '"', '\\', '\n'),
)
const { value } = fc.letrec((tie) => ({
  value: fc.oneof({ depthSize: 'small', withCrossShrink: true }, leaf, tie('array'), tie('object')),
  array: fc.array(tie('value'), { maxLength: 4 }),
  object: fc.dictionary(fc.constantFrom('a', 'b', 'c', 'id', 'x'), tie('value'), { maxKeys: 4 }),
}))

/** A copy with its keys in another order, and some undefined properties added or removed. */
function reshuffled(v: unknown, flip: boolean): unknown {
  if (Array.isArray(v)) return v.map((x) => reshuffled(x, flip))
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).reverse()
    const out: Record<string, unknown> = {}
    for (const k of keys) {
      const x = (v as Record<string, unknown>)[k]
      if (x === undefined && flip) continue
      out[k] = reshuffled(x, flip)
    }
    if (!flip) out.zz = undefined
    return out
  }
  return v
}

describe('sameValue', () => {
  it('agrees with comparing canonical JSON, for any two values', () => {
    fc.assert(
      fc.property(value, value, (a, b) => {
        expect(sameValue(a, b)).toBe(canonical(a) === canonical(b))
      }),
      { numRuns: 3000 },
    )
  })

  it('agrees for a value and a reshuffled copy of it (key order, undefined properties)', () => {
    fc.assert(
      fc.property(value, fc.boolean(), (a, flip) => {
        const b = reshuffled(a, flip)
        expect(sameValue(a, b)).toBe(canonical(a) === canonical(b))
        expect(sameValue(a, b)).toBe(true)
      }),
      { numRuns: 3000 },
    )
  })

  it('falls back to the text for values JSON writes differently, and still agrees with it', () => {
    const cases: [unknown, unknown][] = [
      [{ at: new Date(0) }, { at: '1970-01-01T00:00:00.000Z' }],
      [{ at: new Date(0) }, { at: {} }],
      [[NaN], [null]],
      [{ a: () => 1 }, {}],
      [{ a: 1, b: undefined }, { a: 1 }],
      [{ a: 1 }, { a: 1, b: null }],
      [Object.create(null) as object, {}],
    ]
    for (const [a, b] of cases) expect(sameValue(a, b), canonical(a) + ' ' + canonical(b)).toBe(canonical(a) === canonical(b))
  })
})
