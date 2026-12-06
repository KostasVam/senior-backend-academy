/**
 * Structural checks for the System Design Lab.
 *
 * These are deterministic rules about which kinds of component exist and how
 * they are connected. They cannot judge the reasoning behind a design: labels,
 * partition keys, consistency choices and everything else a diagram does not
 * show are outside their reach. The UI presents them as a checklist, separate
 * from the self-assessed rubric.
 *
 * Connections are treated as undirected, because people draw arrows for
 * "calls", "data flows to" and "reads from" in different directions.
 * `observes` edges (monitoring) are ignored for reachability, since a monitoring
 * node is attached to everything and would connect unrelated parts.
 */
import type { ArchGraph, ArchNode, Check, Selector, StructuralCheck } from '@/domain/content/schema'

function matches(node: ArchNode, sel: Selector): boolean {
  return Array.isArray(sel.kind) ? sel.kind.includes(node.kind) : node.kind === sel.kind
}

function select(graph: ArchGraph, sel: Selector): ArchNode[] {
  return graph.nodes.filter((n) => matches(n, sel))
}

function adjacency(graph: ArchGraph, excluded: Set<string>): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>()
  for (const n of graph.nodes) if (!excluded.has(n.id)) adj.set(n.id, new Set())
  for (const e of graph.edges) {
    if (e.kind === 'observes') continue
    const a = adj.get(e.from)
    const b = adj.get(e.to)
    if (!a || !b) continue
    a.add(e.to)
    b.add(e.from)
  }
  return adj
}

function reachable(graph: ArchGraph, from: string[], excluded = new Set<string>()): Set<string> {
  const adj = adjacency(graph, excluded)
  const seen = new Set<string>()
  const queue = from.filter((id) => adj.has(id))
  for (const id of queue) seen.add(id)
  while (queue.length) {
    const id = queue.shift()!
    for (const next of adj.get(id) ?? []) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return seen
}

export function evaluateCheck(graph: ArchGraph, check: Check): boolean {
  switch (check.t) {
    case 'count': {
      const n = select(graph, check.sel).length
      return n >= (check.min ?? 0) && n <= (check.max ?? Number.POSITIVE_INFINITY)
    }
    case 'edge':
    case 'no-edge': {
      const a = new Set(select(graph, check.from).map((n) => n.id))
      const b = new Set(select(graph, check.to).map((n) => n.id))
      const kinds = check.t === 'edge' ? check.kinds : undefined
      const found = graph.edges.some(
        (e) =>
          (!kinds || kinds.includes(e.kind)) &&
          ((a.has(e.from) && b.has(e.to)) || (a.has(e.to) && b.has(e.from))) &&
          e.from !== e.to,
      )
      return check.t === 'edge' ? found : !found
    }
    case 'path': {
      const from = select(graph, check.from).map((n) => n.id)
      const to = select(graph, check.to).map((n) => n.id)
      if (!from.length || !to.length) return false
      const seen = reachable(graph, from)
      return to.some((id) => seen.has(id))
    }
    case 'all-paths-through': {
      const from = select(graph, check.from).map((n) => n.id)
      const to = select(graph, check.to).map((n) => n.id)
      const through = new Set(select(graph, check.through).map((n) => n.id))
      if (!from.length || !to.length || !through.size) return false
      // The targets must be reachable at all, and unreachable once `through` is removed.
      const withAll = reachable(graph, from)
      if (!to.some((id) => withAll.has(id))) return false
      const without = reachable(graph, from, through)
      return !to.some((id) => !through.has(id) && without.has(id))
    }
    case 'redundant': {
      const nodes = select(graph, check.sel)
      if (!nodes.length) return false
      if (nodes.length >= 2) return true
      if (nodes.some((n) => (n.instances ?? 1) >= 2)) return true
      const ids = new Set(nodes.map((n) => n.id))
      return graph.edges.some((e) => e.kind === 'replication' && (ids.has(e.from) || ids.has(e.to)))
    }
    case 'no-orphans': {
      const connected = new Set<string>()
      for (const e of graph.edges) {
        connected.add(e.from)
        connected.add(e.to)
      }
      return graph.nodes.length > 0 && graph.nodes.every((n) => connected.has(n.id))
    }
    case 'any':
      return check.of.some((c) => evaluateCheck(graph, c))
    case 'all':
      return check.of.every((c) => evaluateCheck(graph, c))
    case 'not':
      return !evaluateCheck(graph, check.of)
  }
}

export interface CheckResult {
  check: StructuralCheck
  passed: boolean
}

export function evaluateChecks(graph: ArchGraph, checks: readonly StructuralCheck[]): CheckResult[] {
  return checks.map((check) => ({ check, passed: evaluateCheck(graph, check.check) }))
}

export interface ChecklistSummary {
  requiredPassed: number
  requiredTotal: number
  recommendedPassed: number
  recommendedTotal: number
  antiPatternsAvoided: number
  antiPatternsTotal: number
  /** Share of required and anti-pattern checks satisfied, 0 to 1. Not a design-quality score. */
  fraction: number
}

/** @param overridden check ids the learner marked "my design handles this differently". */
export function summarizeChecks(results: readonly CheckResult[], overridden: readonly string[] = []): ChecklistSummary {
  const live = results.filter((r) => !overridden.includes(r.check.id))
  const count = (severity: StructuralCheck['severity'], passedOnly: boolean) =>
    live.filter((r) => r.check.severity === severity && (!passedOnly || r.passed)).length
  const requiredTotal = count('required', false)
  const antiPatternsTotal = count('anti-pattern', false)
  const requiredPassed = count('required', true)
  const antiPatternsAvoided = count('anti-pattern', true)
  const denominator = requiredTotal + antiPatternsTotal
  return {
    requiredPassed,
    requiredTotal,
    recommendedPassed: count('recommended', true),
    recommendedTotal: count('recommended', false),
    antiPatternsAvoided,
    antiPatternsTotal,
    fraction: denominator ? (requiredPassed + antiPatternsAvoided) / denominator : 0,
  }
}

/** Structural problems in a graph itself: duplicate ids and dangling edges. */
export function graphProblems(graph: ArchGraph): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  for (const n of graph.nodes) {
    if (ids.has(n.id)) problems.push(`duplicate node id "${n.id}"`)
    ids.add(n.id)
  }
  const edgeIds = new Set<string>()
  for (const e of graph.edges) {
    if (edgeIds.has(e.id)) problems.push(`duplicate edge id "${e.id}"`)
    edgeIds.add(e.id)
    if (!ids.has(e.from)) problems.push(`edge "${e.id}" starts at unknown node "${e.from}"`)
    if (!ids.has(e.to)) problems.push(`edge "${e.id}" ends at unknown node "${e.to}"`)
  }
  return problems
}
