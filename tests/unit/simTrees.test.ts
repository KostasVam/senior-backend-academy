import { describe, expect, it } from 'vitest'
import { replay, seededRandom } from '@/domain/sim/core'
import { treeModel as m, type BNode, type TreeAction } from '@/domain/sim/searchTrees'

const build = (structure: 'bst' | 'btree', keys: number[]) => {
  const out = replay(m, { config: { structure }, actions: keys.map((key): TreeAction => ({ type: 'insert', key })) })
  expect(out.error).toBeUndefined()
  expect(out.broken).toBeUndefined()
  return out.frames.at(-1)!.state
}
const shape = (n: BNode): unknown => (n.children.length ? { k: n.keys, c: n.children.map(shape) } : n.keys)

describe('search tree model', () => {
  it('builds the expected B-tree from sorted keys', () => {
    const s = build('btree', [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130])
    expect(shape(s.btree)).toEqual({
      k: [90],
      c: [
        {
          k: [30, 60],
          c: [
            [10, 20],
            [40, 50],
            [70, 80],
          ],
        },
        { k: [120], c: [[100, 110], [130]] },
      ],
    })
    expect(m.observe(s).height).toBe(3)
  })

  it('degenerates a BST on sorted input and not on mixed input', () => {
    expect(m.observe(build('bst', [10, 20, 30, 40, 50, 60, 70])).height).toBe(7)
    expect(m.observe(build('bst', [50, 30, 70, 20, 40, 60, 80])).height).toBe(3)
  })

  it('keeps B-tree height logarithmic and every invariant on random inputs', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rand = seededRandom(seed)
      const keys = [...new Set(Array.from({ length: 200 }, () => Math.floor(rand() * 1000)))]
      for (const structure of ['bst', 'btree'] as const) {
        let s = m.init({ structure })
        for (const key of keys) {
          const r = m.apply(s, { type: 'insert', key })
          expect(r.ok).toBe(true)
          if (r.ok) s = r.state
          expect(m.invariants(s)).toEqual([])
        }
        const o = m.observe(s)
        expect(o.keys).toEqual([...keys].sort((a, b) => a - b))
        // Every node has at least two children, so height is at most log2(n + 1).
        if (structure === 'btree') expect(o.height).toBeLessThanOrEqual(Math.ceil(Math.log2(keys.length + 1)))
        for (const key of keys.slice(0, 20)) {
          const r = m.apply(s, { type: 'search', key })
          expect(r.ok && r.state.lastOp?.found).toBe(true)
        }
      }
    }
  })
})
