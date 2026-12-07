/**
 * Breadth-first search, depth-first search and Dijkstra's algorithm on a small weighted,
 * undirected graph, one step at a time.
 *
 * - BFS takes the oldest node from a queue and discovers its undiscovered neighbours, so nodes
 *   are reached in order of hop count;
 * - DFS (as the usual recursive version) goes to the first unvisited neighbour of the newest node
 *   on its stack and backtracks when there is none;
 * - Dijkstra settles the unsettled node with the smallest known distance and relaxes its edges;
 *   it needs non-negative weights.
 * Neighbours are always taken in alphabetical order, and ties in Dijkstra go to the earlier
 * letter, so every run is deterministic.
 *
 * Simplified: one fixed graph; the priority queue is shown as a sorted list; no early stop at a
 * target. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type Algorithm = 'bfs' | 'dfs' | 'dijkstra'
export const ALGORITHM_LABEL: Record<Algorithm, string> = {
  bfs: 'Breadth-first search',
  dfs: 'Depth-first search',
  dijkstra: 'Dijkstra’s shortest paths',
}

export const NODES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const
export type NodeId = (typeof NODES)[number]

export const EDGES: [NodeId, NodeId, number][] = [
  ['A', 'B', 4],
  ['A', 'C', 1],
  ['B', 'C', 2],
  ['B', 'D', 5],
  ['C', 'E', 8],
  ['D', 'E', 3],
  ['D', 'F', 6],
  ['E', 'F', 1],
  ['E', 'G', 7],
  ['F', 'G', 2],
]

export const neighbours = (n: NodeId): { to: NodeId; w: number }[] =>
  EDGES.flatMap(([a, b, w]) => (a === n ? [{ to: b, w }] : b === n ? [{ to: a, w }] : [])).sort((x, y) =>
    x.to.localeCompare(y.to),
  )

export interface GraphConfig {
  algorithm: Algorithm
  start: NodeId
}

export interface GraphState {
  algorithm: Algorithm
  start: NodeId
  /** Queue (BFS), stack (DFS) or priority list (Dijkstra), front first. */
  frontier: NodeId[]
  discovered: NodeId[]
  /** Nodes taken from the frontier and finished (BFS, Dijkstra) or visited (DFS), in order. */
  order: NodeId[]
  dist: Partial<Record<NodeId, number>>
  parent: Partial<Record<NodeId, NodeId>>
  current: NodeId | null
  /** Edges looked at in the last step. */
  examined: { from: NodeId; to: NodeId; outcome: 'discovered' | 'seen' | 'improved' | 'not-better' }[]
  done: boolean
}

export type GraphAction = { type: 'step' } | { type: 'restart'; start: NodeId; algorithm: Algorithm }

export interface GraphObservation {
  frontierLabel: string
  /** Path from the start to each reached node, via parents. */
  paths: Partial<Record<NodeId, NodeId[]>>
}

function fresh(algorithm: Algorithm, start: NodeId): GraphState {
  return {
    algorithm,
    start,
    frontier: [start],
    discovered: [start],
    order: algorithm === 'dfs' ? [start] : [],
    dist: { [start]: 0 },
    parent: {},
    current: algorithm === 'dfs' ? start : null,
    examined: [],
    done: false,
  }
}

const byDist = (s: GraphState) => (a: NodeId, b: NodeId) => s.dist[a]! - s.dist[b]! || a.localeCompare(b)

export const graphModel: SimModel<GraphConfig, GraphState, GraphAction, GraphObservation> = {
  id: 'graph-traversal',

  init(config) {
    return fresh(config.algorithm, config.start)
  },

  apply(s, a) {
    if (a.type === 'restart') {
      if (!NODES.includes(a.start)) return { ok: false, reason: `There is no node ${a.start}.` }
      return {
        ok: true,
        state: fresh(a.algorithm, a.start),
        events: [`${ALGORITHM_LABEL[a.algorithm]} starts again from ${a.start}.`],
      }
    }
    if (s.done) return { ok: false, reason: 'The traversal has finished.' }
    if (s.algorithm === 'bfs') {
      const [u, ...rest] = s.frontier
      const examined: GraphState['examined'] = []
      const discovered = [...s.discovered]
      const frontier = [...rest]
      const dist = { ...s.dist }
      const parent = { ...s.parent }
      for (const { to } of neighbours(u!)) {
        if (discovered.includes(to)) {
          examined.push({ from: u!, to, outcome: 'seen' })
          continue
        }
        discovered.push(to)
        frontier.push(to)
        dist[to] = dist[u!]! + 1
        parent[to] = u!
        examined.push({ from: u!, to, outcome: 'discovered' })
      }
      const found = examined.filter((e) => e.outcome === 'discovered').map((e) => e.to)
      return {
        ok: true,
        state: {
          ...s,
          frontier,
          discovered,
          dist,
          parent,
          current: u!,
          examined,
          order: [...s.order, u!],
          done: frontier.length === 0,
        },
        events: [
          `Take ${u} from the front of the queue (${s.dist[u!]} hop${s.dist[u!] === 1 ? '' : 's'} from ${s.start}). ${found.length ? `Discover ${found.join(', ')} at ${dist[u!]! + 1} hop${dist[u!]! + 1 === 1 ? '' : 's'}; add to the back of the queue.` : 'No new neighbours.'}`,
        ],
      }
    }
    if (s.algorithm === 'dfs') {
      const top = s.frontier.at(-1)!
      const next = neighbours(top).find((n) => !s.discovered.includes(n.to))
      if (!next) {
        const frontier = s.frontier.slice(0, -1)
        return {
          ok: true,
          state: { ...s, frontier, current: frontier.at(-1) ?? null, examined: [], done: frontier.length === 0 },
          events: [
            `${top} has no unvisited neighbours: backtrack${frontier.length ? ` to ${frontier.at(-1)}` : '. The stack is empty, so the search is over'}.`,
          ],
        }
      }
      return {
        ok: true,
        state: {
          ...s,
          frontier: [...s.frontier, next.to],
          discovered: [...s.discovered, next.to],
          order: [...s.order, next.to],
          dist: { ...s.dist, [next.to]: s.dist[top]! + 1 },
          parent: { ...s.parent, [next.to]: top },
          current: next.to,
          examined: [{ from: top, to: next.to, outcome: 'discovered' }],
        },
        events: [`From ${top}, go to its first unvisited neighbour, ${next.to}, and push it on the stack.`],
      }
    }
    // Dijkstra
    const sorted = [...s.frontier].sort(byDist(s))
    const [u, ...rest] = sorted
    const dist = { ...s.dist }
    const parent = { ...s.parent }
    const frontier = [...rest]
    const discovered = [...s.discovered]
    const order = [...s.order, u!]
    const examined: GraphState['examined'] = []
    for (const { to, w } of neighbours(u!)) {
      if (order.includes(to)) continue
      const via = dist[u!]! + w
      if (dist[to] === undefined || via < dist[to]!) {
        examined.push({ from: u!, to, outcome: dist[to] === undefined ? 'discovered' : 'improved' })
        dist[to] = via
        parent[to] = u!
        if (!frontier.includes(to)) frontier.push(to)
        if (!discovered.includes(to)) discovered.push(to)
      } else examined.push({ from: u!, to, outcome: 'not-better' })
    }
    const next: GraphState = { ...s, dist, parent, discovered, order, current: u!, examined, frontier: [], done: false }
    next.frontier = frontier.sort(byDist(next))
    next.done = next.frontier.length === 0
    const notes = examined.map((e) =>
      e.outcome === 'not-better'
        ? `${e.to} stays at ${dist[e.to]} (${dist[u!]} + ${neighbours(u!).find((n) => n.to === e.to)!.w} is not shorter)`
        : `${e.to} ${e.outcome === 'improved' ? 'improves' : 'gets'} ${dist[e.to]}`,
    )
    return {
      ok: true,
      state: next,
      events: [
        `Settle ${u} at distance ${dist[u!]}: no shorter path to it can appear later.${notes.length ? ` Relax its edges: ${notes.join('; ')}.` : ''}`,
      ],
    }
  },

  observe(s) {
    const paths: GraphObservation['paths'] = {}
    for (const n of s.discovered) {
      const p: NodeId[] = [n]
      while (p[0] !== s.start) p.unshift(s.parent[p[0]!]!)
      paths[n] = p
    }
    const frontierLabel =
      s.algorithm === 'bfs'
        ? `Queue (front first): ${s.frontier.join(', ') || 'empty'}`
        : s.algorithm === 'dfs'
          ? `Stack (bottom to top): ${s.frontier.join(', ') || 'empty'}`
          : `Priority list (smallest first): ${s.frontier.map((n) => `${n} ${s.dist[n]}`).join(', ') || 'empty'}`
    return { frontierLabel, paths }
  },

  invariants(s) {
    const out: string[] = []
    for (const n of s.discovered) {
      if (n === s.start) continue
      const p = s.parent[n]
      if (!p) out.push(`${n} has no parent`)
      else {
        const step = s.algorithm === 'dijkstra' ? neighbours(p).find((x) => x.to === n)?.w : 1
        if (step === undefined) out.push(`${p} is not a neighbour of ${n}`)
        else if (s.dist[n] !== s.dist[p]! + step) out.push(`the distance of ${n} does not follow from its parent`)
      }
    }
    if (new Set(s.order).size !== s.order.length) out.push('a node was finished twice')
    return out
  },

  actions(s) {
    return [
      ...(s.done ? [] : [{ type: 'step' as const }]),
      ...(['bfs', 'dfs', 'dijkstra'] as const).map((algorithm) => ({
        type: 'restart' as const,
        algorithm,
        start: 'A' as const,
      })),
    ]
  },

  describe(a) {
    return a.type === 'step' ? 'Next step' : `Restart: ${ALGORITHM_LABEL[a.algorithm]} from ${a.start}`
  },
}

const steps = (n: number): GraphAction[] => Array.from({ length: n }, () => ({ type: 'step' }))

export const definition: SimDefinition<GraphConfig, GraphState, GraphAction, GraphObservation> = {
  model: graphModel,
  scenarios: [
    {
      id: 'bfs-from-a',
      title: 'Breadth-first search from A',
      goal: 'A queue makes BFS finish every node at one distance before any node further away, so it finds fewest-hop paths.',
      run: { config: { algorithm: 'bfs', start: 'A' }, actions: steps(7) },
      narration: [
        'Take A; discover B and C at one hop.',
        'Take B; discover D at two hops (C is already known).',
        'Take C; discover E at two hops.',
        'Take D; discover F at three hops.',
        'Take E; discover G at three hops.',
        'Take F; nothing new.',
        'Take G; the queue is empty. G is 3 hops away, by A–C–E–G.',
      ],
    },
    {
      id: 'dfs-from-a',
      title: 'Depth-first search from A',
      goal: 'A stack makes DFS follow one path as far as it goes before backtracking; the paths it finds need not be short.',
      run: { config: { algorithm: 'dfs', start: 'A' }, actions: steps(13) },
      narration: [
        'From A go to B.',
        'From B go to C.',
        'From C go to E.',
        'From E go to D.',
        'From D go to F.',
        'From F go to G.',
        'G has nothing left: backtrack to F.',
        'Backtrack to D.',
        'Backtrack to E.',
        'Backtrack to C.',
        'Backtrack to B.',
        'Backtrack to A.',
        'A has nothing left; the search is over. DFS reached G by a path of six edges.',
      ],
    },
    {
      id: 'dijkstra-from-a',
      title: 'Dijkstra’s algorithm from A',
      goal: 'Dijkstra settles nodes in order of distance; a direct edge is not always the shortest path.',
      run: { config: { algorithm: 'dijkstra', start: 'A' }, actions: steps(7) },
      narration: [
        'Settle A at 0. B gets 4, C gets 1.',
        'Settle C at 1. B improves to 3 through C; E gets 9.',
        'Settle B at 3. D gets 8.',
        'Settle D at 8. E stays 9; F gets 14.',
        'Settle E at 9. F improves to 10; G gets 16.',
        'Settle F at 10. G improves to 12.',
        'Settle G at 12. Every node is settled.',
      ],
    },
  ],
  resolvers: {
    'bfs-next': (_b, after) => after.current!.toLowerCase(),
    'g-hops': (_b, after) => String(after.dist['G']),
    'dfs-after-b': (_b, after) => after.current!.toLowerCase(),
    'b-distance': (_b, after) => String(after.dist['B']),
    'g-distance': (_b, after) => String(after.dist['G']),
  },
}
