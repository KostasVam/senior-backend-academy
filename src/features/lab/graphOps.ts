/** Pure edits on an architecture graph, shared by the canvas and the outline editor. */
import { ArchGraphSchema, type ArchEdge, type ArchGraph, type ArchNode, type EdgeKind, type NodeKind } from '@/domain/content/schema'
import { NODE_HEIGHT, NODE_KIND_LABEL, NODE_WIDTH } from '@/ui/arch'

function nextId(prefix: string, taken: readonly { id: string }[]): string {
  let max = 0
  for (const { id } of taken) {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(id)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}${max + 1}`
}

/** Places a new node to the right of the existing ones, wrapping into rows of four. */
export function addNode(graph: ArchGraph, kind: NodeKind, label?: string, pos?: [number, number]): { graph: ArchGraph; id: string } {
  const id = nextId('n', graph.nodes)
  const index = graph.nodes.length
  const position: [number, number] = pos ?? [40 + (index % 4) * (NODE_WIDTH + 60), 40 + Math.floor(index / 4) * (NODE_HEIGHT + 70)]
  const node: ArchNode = { id, kind, label: label?.trim() || NODE_KIND_LABEL[kind], pos: position }
  return { graph: { ...graph, nodes: [...graph.nodes, node] }, id }
}

export function updateNode(graph: ArchGraph, id: string, patch: Partial<Omit<ArchNode, 'id'>>): ArchGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (n.id !== id) return n
      const next: ArchNode = { ...n, ...patch } as ArchNode
      if (!next.instances || next.instances <= 1) delete next.instances
      return next
    }),
  }
}

export function removeNodes(graph: ArchGraph, ids: readonly string[]): ArchGraph {
  const gone = new Set(ids)
  return { nodes: graph.nodes.filter((n) => !gone.has(n.id)), edges: graph.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to)) }
}

export function addEdge(graph: ArchGraph, from: string, to: string, kind: EdgeKind, label?: string): ArchGraph {
  if (from === to) return graph
  if (graph.edges.some((e) => e.from === from && e.to === to && e.kind === kind)) return graph
  const edge: ArchEdge = { id: nextId('e', graph.edges), from, to, kind }
  if (label?.trim()) edge.label = label.trim()
  return { ...graph, edges: [...graph.edges, edge] }
}

export function updateEdge(graph: ArchGraph, id: string, patch: Partial<Omit<ArchEdge, 'id'>>): ArchGraph {
  return {
    ...graph,
    edges: graph.edges.map((e) => {
      if (e.id !== id) return e
      const next: ArchEdge = { ...e, ...patch } as ArchEdge
      if (!next.label?.trim()) delete next.label
      return next
    }),
  }
}

export function removeEdges(graph: ArchGraph, ids: readonly string[]): ArchGraph {
  const gone = new Set(ids)
  return { ...graph, edges: graph.edges.filter((e) => !gone.has(e.id)) }
}

export function moveNode(graph: ArchGraph, id: string, dx: number, dy: number): ArchGraph {
  return { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, pos: [Math.round(n.pos[0] + dx), Math.round(n.pos[1] + dy)] } : n)) }
}

/** Parses an exported diagram. Throws with a readable message when the file is not a valid graph. */
export function parseGraphJson(text: string): ArchGraph {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('The file is not valid JSON.')
  }
  const candidate = raw && typeof raw === 'object' && 'graph' in raw ? (raw as { graph: unknown }).graph : raw
  const parsed = ArchGraphSchema.safeParse(candidate)
  if (!parsed.success) throw new Error('The file does not contain a diagram exported from this lab.')
  const ids = new Set(parsed.data.nodes.map((n) => n.id))
  return { nodes: parsed.data.nodes, edges: parsed.data.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) }
}
