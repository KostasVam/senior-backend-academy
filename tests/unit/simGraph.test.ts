/** The traversal model against independent, plainly written implementations. */
import { describe, expect, it } from 'vitest'
import { EDGES, graphModel as m, neighbours, NODES, type Algorithm, type NodeId } from '@/domain/sim/graphTraversal'

const runAll = (algorithm: Algorithm, start: NodeId) => {
  let s = m.init({ algorithm, start })
  for (let i = 0; i < 100 && !s.done; i++) {
    const r = m.apply(s, { type: 'step' })
    expect(r.ok).toBe(true)
    if (r.ok) s = r.state
    expect(m.invariants(s)).toEqual([])
  }
  expect(s.done).toBe(true)
  return s
}

function floyd(): Record<string, number> {
  const d: Record<string, number> = {}
  for (const a of NODES) for (const b of NODES) d[a + b] = a === b ? 0 : Infinity
  for (const [a, b, w] of EDGES) d[a + b] = d[b + a] = w
  for (const k of NODES)
    for (const i of NODES) for (const j of NODES) d[i + j] = Math.min(d[i + j]!, d[i + k]! + d[k + j]!)
  return d
}

function hops(start: NodeId): Record<string, number> {
  const d: Record<string, number> = { [start]: 0 }
  let layer: NodeId[] = [start]
  while (layer.length) {
    const next: NodeId[] = []
    for (const u of layer)
      for (const { to } of neighbours(u))
        if (!(to in d)) {
          d[to] = d[u]! + 1
          next.push(to)
        }
    layer = next
  }
  return d
}

function dfsOrder(start: NodeId, seen: NodeId[] = []): NodeId[] {
  seen.push(start)
  for (const { to } of neighbours(start)) if (!seen.includes(to)) dfsOrder(to, seen)
  return seen
}

describe('graph traversal model', () => {
  it('matches independent BFS, DFS and Floyd–Warshall results from every start', () => {
    const all = floyd()
    for (const start of NODES) {
      const bfs = runAll('bfs', start)
      expect(bfs.dist).toEqual(hops(start))
      expect(runAll('dfs', start).order).toEqual(dfsOrder(start))
      const dj = runAll('dijkstra', start)
      for (const n of NODES) expect(dj.dist[n], `${start}→${n}`).toBe(all[start + n])
      expect(dj.order.map((n) => dj.dist[n]!)).toEqual([...dj.order.map((n) => dj.dist[n]!)].sort((a, b) => a - b))
    }
  })
})
