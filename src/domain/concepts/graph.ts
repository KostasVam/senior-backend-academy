/**
 * The concept relationship graph, explored one neighbourhood at a time.
 *
 * Relationships come from the registry and nothing else:
 * - requires / required by: `prerequisites`, directed and acyclic;
 * - related: `related`, shown both ways because the field is not reciprocal in the data;
 * - alternative to: `alternatives`, shown both ways;
 * - commonly confused with: concepts compared on a comparison page.
 * Backend modules that build on a concept ("used by") are listed beside the graph, not drawn.
 *
 * Layout is deterministic: prerequisites to the left of what needs them, dependents to the
 * right, other relationships in the same column. Pure.
 */
import type { Concept, FoundationDomainId } from '@/domain/content/knowledge'
import type { ModuleId } from '@/domain/content/schema'

export const RELATIONS = ['requires', 'required-by', 'related', 'alternative', 'confused-with'] as const
export type Relation = (typeof RELATIONS)[number]
export const RELATION_LABEL: Record<Relation, string> = {
  requires: 'Requires',
  'required-by': 'Required by',
  related: 'Related to',
  alternative: 'Alternative to',
  'confused-with': 'Commonly confused with',
}
/** Directed relations are drawn with an arrow from the concept that needs to the one needed. */
export const DIRECTED: ReadonlySet<Relation> = new Set(['requires', 'required-by'])

export interface GraphIndex {
  byId: ReadonlyMap<string, Concept>
  requiredBy: ReadonlyMap<string, string[]>
  related: ReadonlyMap<string, string[]>
  alternatives: ReadonlyMap<string, string[]>
  confusedWith: ReadonlyMap<string, string[]>
}

function addPair(map: Map<string, Set<string>>, a: string, b: string) {
  if (a === b) return
  map.set(a, (map.get(a) ?? new Set()).add(b))
  map.set(b, (map.get(b) ?? new Set()).add(a))
}

const toSorted = (map: Map<string, Set<string>>) => new Map([...map].map(([k, v]) => [k, [...v].sort()]))

/** @param comparisons the concept ids of each comparison page. */
export function buildGraphIndex(
  knowledge: readonly Concept[],
  comparisons: readonly (readonly string[])[] = [],
): GraphIndex {
  const byId = new Map(knowledge.map((c) => [c.id, c]))
  const requiredBy = new Map<string, Set<string>>()
  const related = new Map<string, Set<string>>()
  const alternatives = new Map<string, Set<string>>()
  const confusedWith = new Map<string, Set<string>>()
  for (const c of knowledge) {
    for (const p of c.prerequisites) if (byId.has(p)) requiredBy.set(p, (requiredBy.get(p) ?? new Set()).add(c.id))
    for (const r of c.related) if (byId.has(r)) addPair(related, c.id, r)
    for (const a of c.alternatives) if (byId.has(a)) addPair(alternatives, c.id, a)
  }
  for (const ids of comparisons)
    for (const a of ids) for (const b of ids) if (a < b && byId.has(a) && byId.has(b)) addPair(confusedWith, a, b)
  return {
    byId,
    requiredBy: toSorted(requiredBy),
    related: toSorted(related),
    alternatives: toSorted(alternatives),
    confusedWith: toSorted(confusedWith),
  }
}

export interface Neighbour {
  id: string
  relation: Relation
}

/** The concepts directly connected to `id`, by relation, in a stable order. */
export function neighbours(id: string, index: GraphIndex): Neighbour[] {
  const c = index.byId.get(id)
  if (!c) return []
  const out: Neighbour[] = []
  const push = (ids: readonly string[] | undefined, relation: Relation) => {
    for (const other of ids ?? []) if (index.byId.has(other)) out.push({ id: other, relation })
  }
  push([...c.prerequisites].sort(), 'requires')
  push(index.requiredBy.get(id), 'required-by')
  push(index.related.get(id), 'related')
  push(index.alternatives.get(id), 'alternative')
  push(index.confusedWith.get(id), 'confused-with')
  return out
}

export interface GraphFilter {
  relations: ReadonlySet<Relation>
  domain?: FoundationDomainId | undefined
  module?: ModuleId | undefined
}

export interface GraphEdge {
  /** For requires and required-by, `from` needs `to`. */
  from: string
  to: string
  relation: Relation
}

export interface Neighbourhood {
  focus: string
  /** Node ids in display order: by column, then by row. */
  nodes: string[]
  edges: GraphEdge[]
  /** Column and row of each node; column 0 is the focus column. */
  position: Map<string, { col: number; row: number }>
  /** Neighbours not drawn because of the filter or the size limit. */
  hidden: number
}

/** At most this many concepts are drawn at once, so the picture stays readable. */
export const MAX_NODES = 36

const COLUMN_SHIFT: Record<Relation, number> = {
  requires: -1,
  'required-by': 1,
  related: 0,
  alternative: 0,
  'confused-with': 0,
}

/**
 * The focus, its neighbours, and the neighbours of each expanded concept. Nodes outside the
 * domain or module filter are left out (the focus always stays).
 */
export function neighbourhood(
  focus: string,
  expanded: readonly string[],
  index: GraphIndex,
  filter: GraphFilter,
): Neighbourhood {
  const keep = (id: string) => {
    if (id === focus) return true
    const c = index.byId.get(id)
    if (!c) return false
    if (filter.domain && c.domain !== filter.domain) return false
    if (filter.module && !c.modules.some((m) => m.module === filter.module)) return false
    return true
  }
  const column = new Map<string, number>([[focus, 0]])
  const order: string[] = [focus]
  const edges: GraphEdge[] = []
  const edgeKeys = new Set<string>()
  let hidden = 0
  const queue = [focus, ...expanded.filter((e) => e !== focus)]
  const done = new Set<string>()
  for (const source of queue) {
    if (done.has(source) || !column.has(source)) continue
    done.add(source)
    for (const n of neighbours(source, index)) {
      if (!filter.relations.has(n.relation) || !keep(n.id)) {
        if (source === focus && !column.has(n.id)) hidden++
        continue
      }
      if (!column.has(n.id)) {
        if (order.length >= MAX_NODES) {
          hidden++
          continue
        }
        column.set(n.id, column.get(source)! + COLUMN_SHIFT[n.relation])
        order.push(n.id)
      }
      const [from, to] = n.relation === 'required-by' ? [n.id, source] : [source, n.id]
      const relation: Relation = n.relation === 'required-by' ? 'requires' : n.relation
      const key = DIRECTED.has(relation) ? `${from}>${to}` : `${[from, to].sort().join('~')}:${relation}`
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key)
        edges.push({ from, to, relation })
      }
    }
  }
  const title = (id: string) => index.byId.get(id)?.title ?? id
  const nodes = [...order].sort(
    (a, b) =>
      column.get(a)! - column.get(b)! || (a === focus ? -1 : b === focus ? 1 : title(a).localeCompare(title(b))),
  )
  const position = new Map<string, { col: number; row: number }>()
  const rows = new Map<number, number>()
  for (const id of nodes) {
    const col = column.get(id)!
    const row = rows.get(col) ?? 0
    rows.set(col, row + 1)
    position.set(id, { col, row })
  }
  return { focus, nodes, edges, position, hidden }
}

/** Prerequisites of `id`, transitively, nearest first, each listed once. */
export function prerequisiteChain(id: string, index: GraphIndex): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  let frontier = [id]
  while (frontier.length) {
    const next: string[] = []
    for (const f of frontier)
      for (const p of index.byId.get(f)?.prerequisites ?? [])
        if (!seen.has(p) && index.byId.has(p)) {
          seen.add(p)
          out.push(p)
          next.push(p)
        }
    frontier = next
  }
  return out
}
