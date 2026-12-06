import { useState } from 'react'
import { EDGE_KINDS, NODE_KINDS, type ArchEdge, type ArchGraph, type ArchNode, type EdgeKind, type NodeKind } from '@/domain/content/schema'
import { EDGE_KIND_LABEL, NODE_KIND_LABEL } from '@/ui/arch'
import { Button, Input, Select } from '@/ui/primitives'
import { addEdge, addNode, removeEdges, removeNodes, updateEdge, updateNode } from './graphOps'

const cell = 'h-9 text-[13px]'

export function NodeRow({ node, graph, onChange, readOnly }: { node: ArchNode; graph: ArchGraph; onChange: (g: ArchGraph) => void; readOnly?: boolean | undefined }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,10rem)_4.5rem_auto] items-center gap-2 max-sm:grid-cols-2">
      <Input className={cell} aria-label={`Label of ${node.label}`} value={node.label} disabled={readOnly} onChange={(e) => onChange(updateNode(graph, node.id, { label: e.target.value }))} />
      <Select className={cell} aria-label={`Kind of ${node.label}`} value={node.kind} disabled={readOnly} onChange={(e) => onChange(updateNode(graph, node.id, { kind: e.target.value as NodeKind }))}>
        {NODE_KINDS.map((k) => (
          <option key={k} value={k}>
            {NODE_KIND_LABEL[k]}
          </option>
        ))}
      </Select>
      <Input
        className={cell}
        type="number"
        min={1}
        max={99}
        aria-label={`Instances of ${node.label}`}
        title="Instances; 2 or more counts as redundant"
        value={node.instances ?? 1}
        disabled={readOnly}
        onChange={(e) => onChange(updateNode(graph, node.id, { instances: Math.max(1, Math.min(99, Number(e.target.value) || 1)) }))}
      />
      {!readOnly && (
        <Button size="sm" variant="ghost" icon="trash" aria-label={`Remove ${node.label}`} onClick={() => onChange(removeNodes(graph, [node.id]))}>
          <span className="sr-only">Remove</span>
        </Button>
      )}
    </div>
  )
}

export function EdgeRow({ edge, graph, onChange, readOnly }: { edge: ArchEdge; graph: ArchGraph; onChange: (g: ArchGraph) => void; readOnly?: boolean | undefined }) {
  const name = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id
  const desc = `${name(edge.from)} to ${name(edge.to)}`
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-2 max-md:grid-cols-2">
      <Select className={cell} aria-label={`Source of connection ${desc}`} value={edge.from} disabled={readOnly} onChange={(e) => onChange(updateEdge(graph, edge.id, { from: e.target.value }))}>
        {graph.nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </Select>
      <Select className={cell} aria-label={`Target of connection ${desc}`} value={edge.to} disabled={readOnly} onChange={(e) => onChange(updateEdge(graph, edge.id, { to: e.target.value }))}>
        {graph.nodes.map((n) => (
          <option key={n.id} value={n.id}>
            {n.label}
          </option>
        ))}
      </Select>
      <Select className={cell} aria-label={`Kind of connection ${desc}`} value={edge.kind} disabled={readOnly} onChange={(e) => onChange(updateEdge(graph, edge.id, { kind: e.target.value as EdgeKind }))}>
        {EDGE_KINDS.map((k) => (
          <option key={k} value={k}>
            {EDGE_KIND_LABEL[k]}
          </option>
        ))}
      </Select>
      <Input className={cell} aria-label={`Label of connection ${desc}`} placeholder="Label (optional)" value={edge.label ?? ''} disabled={readOnly} onChange={(e) => onChange(updateEdge(graph, edge.id, { label: e.target.value }))} />
      {!readOnly && (
        <Button size="sm" variant="ghost" icon="trash" aria-label={`Remove connection ${desc}`} onClick={() => onChange(removeEdges(graph, [edge.id]))}>
          <span className="sr-only">Remove</span>
        </Button>
      )}
    </div>
  )
}

/** The whole diagram as editable lists: a keyboard and screen-reader alternative to the canvas. */
export function OutlineEditor({ graph, onChange, readOnly }: { graph: ArchGraph; onChange: (g: ArchGraph) => void; readOnly?: boolean | undefined }) {
  const [kind, setKind] = useState<NodeKind>('service')
  const [label, setLabel] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [edgeKind, setEdgeKind] = useState<EdgeKind>('sync')
  const fromId = graph.nodes.some((n) => n.id === from) ? from : (graph.nodes[0]?.id ?? '')
  const toId = graph.nodes.some((n) => n.id === to) ? to : (graph.nodes[1]?.id ?? graph.nodes[0]?.id ?? '')

  return (
    <div className="space-y-5">
      <section aria-label="Components">
        <h4 className="mb-2 text-[13px] font-semibold">Components ({graph.nodes.length})</h4>
        <div className="space-y-2">
          {graph.nodes.map((n) => (
            <NodeRow key={n.id} node={n} graph={graph} onChange={onChange} readOnly={readOnly} />
          ))}
          {!graph.nodes.length && <p className="text-[13px] text-muted">No components yet.</p>}
        </div>
        {!readOnly && (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              onChange(addNode(graph, kind, label).graph)
              setLabel('')
            }}
          >
            <Select className={`${cell} w-44`} aria-label="Kind of new component" value={kind} onChange={(e) => setKind(e.target.value as NodeKind)}>
              {NODE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {NODE_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
            <Input className={`${cell} w-56`} aria-label="Label of new component" placeholder={`Label (default: ${NODE_KIND_LABEL[kind]})`} value={label} onChange={(e) => setLabel(e.target.value)} />
            <Button size="sm" type="submit">
              Add component
            </Button>
          </form>
        )}
      </section>

      <section aria-label="Connections">
        <h4 className="mb-2 text-[13px] font-semibold">Connections ({graph.edges.length})</h4>
        <div className="space-y-2">
          {graph.edges.map((e) => (
            <EdgeRow key={e.id} edge={e} graph={graph} onChange={onChange} readOnly={readOnly} />
          ))}
          {!graph.edges.length && <p className="text-[13px] text-muted">No connections yet.</p>}
        </div>
        {!readOnly && graph.nodes.length >= 2 && (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              onChange(addEdge(graph, fromId, toId, edgeKind))
            }}
          >
            <Select className={`${cell} w-44`} aria-label="From" value={fromId} onChange={(e) => setFrom(e.target.value)}>
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </Select>
            <span className="pb-2 text-muted" aria-hidden="true">
              →
            </span>
            <Select className={`${cell} w-44`} aria-label="To" value={toId} onChange={(e) => setTo(e.target.value)}>
              {graph.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </Select>
            <Select className={`${cell} w-40`} aria-label="Connection kind" value={edgeKind} onChange={(e) => setEdgeKind(e.target.value as EdgeKind)}>
              {EDGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EDGE_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
            <Button size="sm" type="submit" disabled={fromId === toId}>
              Add connection
            </Button>
          </form>
        )}
      </section>
    </div>
  )
}
