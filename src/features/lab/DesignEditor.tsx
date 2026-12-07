import {
  Background,
  ConnectionMode,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '@xyflow/react'
import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { now } from '@/domain/clock'
import { EDGE_KINDS, NODE_KINDS, type ArchGraph, type EdgeKind, type NodeKind } from '@/domain/content/schema'
import { emptyHistory, record, redo, undo } from '@/domain/studio/history'
import { EDGE_DASH, EDGE_KIND_LABEL, FAMILY_COLOR, NODE_FAMILY, NODE_HEIGHT, NODE_KIND_LABEL, NODE_KIND_TAG, NODE_WIDTH } from '@/ui/arch'
import { Button, Callout, Collapsible, Select } from '@/ui/primitives'
import { addEdge, addNode, moveNode, removeEdges, removeNodes, updateNode } from './graphOps'
import { EdgeRow, NodeRow, OutlineEditor } from './OutlineEditor'

type ArchNodeData = { label: string; kind: NodeKind; instances?: number | undefined }
type FlowNode = Node<ArchNodeData, 'arch'>

const HANDLE = '!h-2.5 !w-2.5 !border-surface !bg-muted'

const ArchNodeView = memo(function ArchNodeView({ data, selected }: NodeProps<FlowNode>) {
  const color = FAMILY_COLOR[NODE_FAMILY[data.kind]]
  return (
    <div
      className="relative rounded-[7px] border-[1.5px] bg-surface px-2.5 py-1.5 text-fg"
      style={{ width: NODE_WIDTH, minHeight: NODE_HEIGHT, borderColor: color, boxShadow: selected ? `0 0 0 3px color-mix(in oklab, ${color} 35%, transparent)` : data.instances && data.instances > 1 ? '5px 5px 0 -1px var(--surface), 5px 5px 0 0 var(--line-strong)' : undefined }}
    >
      <div className="font-mono text-[10px] font-semibold text-muted">
        {NODE_KIND_TAG[data.kind]}
        {data.instances && data.instances > 1 ? ` ×${data.instances}` : ''}
      </div>
      <div className="text-center text-[12px] leading-tight font-medium break-words">{data.label}</div>
      <Handle type="source" id="t" position={Position.Top} className={HANDLE} />
      <Handle type="source" id="r" position={Position.Right} className={HANDLE} />
      <Handle type="source" id="b" position={Position.Bottom} className={HANDLE} />
      <Handle type="source" id="l" position={Position.Left} className={HANDLE} />
    </div>
  )
})

const NODE_TYPES = { arch: ArchNodeView }

function toFlowNode(n: ArchGraph['nodes'][number], previous?: FlowNode): FlowNode {
  return {
    ...(previous ?? {}),
    id: n.id,
    type: 'arch',
    position: { x: n.pos[0], y: n.pos[1] },
    data: { label: n.label, kind: n.kind, instances: n.instances },
  }
}

function toFlowEdge(e: ArchGraph['edges'][number], selected: boolean): Edge {
  const dash = EDGE_DASH[e.kind]
  return {
    id: e.id,
    source: e.from,
    target: e.to,
    label: e.label ? `${e.label}` : EDGE_KIND_LABEL[e.kind].toLowerCase(),
    selected,
    style: { stroke: selected ? 'var(--accent)' : 'var(--muted)', strokeWidth: 1.5, ...(dash ? { strokeDasharray: dash } : {}) },
    labelStyle: { fontSize: 11, fill: 'var(--fg)' },
    labelBgStyle: { fill: 'var(--surface)' },
    ...(e.kind === 'shard-of' ? {} : { markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: 'var(--muted)' } }),
  }
}

/**
 * Visual editor for an architecture diagram. The graph is the single source of truth;
 * the canvas keeps only selection and in-flight drag positions. Everything the canvas
 * can do is also possible in the outline below it, by keyboard.
 */
export function DesignEditor({ graph, onChange: emit, readOnly, title, exportName }: { graph: ArchGraph; onChange: (g: ArchGraph) => void; readOnly?: boolean | undefined; title: string; exportName: string }) {
  // Undo history for this editing session. Every change goes through `onChange`, which records it.
  const [history, setHistory] = useState(emptyHistory)
  const [nodes, setNodes] = useState<FlowNode[]>(() => graph.nodes.map((n) => toFlowNode(n)))
  const [selectedEdges, setSelectedEdges] = useState<string[]>([])
  const [newKind, setNewKind] = useState<NodeKind>('service')
  const [edgeKind, setEdgeKind] = useState<EdgeKind>('sync')
  const [exportError, setExportError] = useState<string | null>(null)
  // Change handlers can fire several times before React re-renders, so they read the latest values from refs.
  const nodesRef = useRef(nodes)
  const graphRef = useRef(graph)
  useLayoutEffect(() => {
    nodesRef.current = nodes
    graphRef.current = graph
  })
  const canvasRef = useRef<HTMLDivElement>(null)
  const onChange = (g: ArchGraph) => {
    const before = graphRef.current
    graphRef.current = g
    setHistory((h) => record(h, before, g, now()))
    emit(g)
  }
  const step = (direction: 'undo' | 'redo') => {
    const r = direction === 'undo' ? undo(history, graphRef.current) : redo(history, graphRef.current)
    if (!r) return
    graphRef.current = r.graph
    setHistory(r.history)
    emit(r.graph)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || !(e.ctrlKey || e.metaKey)) return
    // Text fields keep their own undo.
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]')) return
    const key = e.key.toLowerCase()
    if (key === 'z' && !e.shiftKey) step('undo')
    else if (key === 'y' || (key === 'z' && e.shiftKey)) step('redo')
    else return
    e.preventDefault()
  }

  // Follow outside changes (outline edits, imports) while keeping measurements and selection.
  // Done during render when the graph's node list changes, rather than in an effect.
  const [syncedNodes, setSyncedNodes] = useState(graph.nodes)
  if (syncedNodes !== graph.nodes) {
    setSyncedNodes(graph.nodes)
    setNodes((prev) => {
      const byId = new Map(prev.map((n) => [n.id, n]))
      return graph.nodes.map((n) => toFlowNode(n, byId.get(n.id)))
    })
  }

  const edges = useMemo(() => graph.edges.map((e) => toFlowEdge(e, selectedEdges.includes(e.id))), [graph.edges, selectedEdges])
  const selectedNode = nodes.find((n) => n.selected)
  const selectedEdge = graph.edges.find((e) => selectedEdges.includes(e.id))

  const onNodesChange = (changes: NodeChangeset<FlowNode>) => {
    const next = changes.applyTo(nodesRef.current)
    nodesRef.current = next
    setNodes(next)
    if (readOnly) return
    const removed = changes.getByType('remove').map((c) => c.id)
    const dropped = changes.getByType('position').filter((c) => c.dragging === false)
    if (!removed.length && !dropped.length) return
    let g = removed.length ? removeNodes(graphRef.current, removed) : graphRef.current
    if (dropped.length) {
      const pos = new Map(next.map((n) => [n.id, n.position]))
      g = { ...g, nodes: g.nodes.map((n) => {
        const p = pos.get(n.id)
        return p ? { ...n, pos: [Math.round(p.x), Math.round(p.y)] as [number, number] } : n
      }) }
    }
    onChange(g)
  }

  const onEdgesChange = (changes: EdgeChangeset<Edge>) => {
    const selections = changes.getByType('select')
    if (selections.length) {
      setSelectedEdges((prev) => {
        const set = new Set(prev)
        for (const c of selections) {
          if (c.selected) set.add(c.id)
          else set.delete(c.id)
        }
        return [...set]
      })
    }
    const removed = changes.getByType('remove').map((c) => c.id)
    if (removed.length && !readOnly) onChange(removeEdges(graphRef.current, removed))
  }

  const onConnect = (c: Connection) => {
    if (readOnly || !c.source || !c.target) return
    onChange(addEdge(graphRef.current, c.source, c.target, edgeKind))
  }

  const add = () => {
    const { graph: g } = addNode(graph, newKind)
    onChange(g)
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ format: 'sba-diagram', version: 1, title, graph }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${exportName}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const exportPng = async () => {
    setExportError(null)
    const el = canvasRef.current?.querySelector<HTMLElement>('.react-flow')
    if (!el) return
    try {
      const { toPng } = await import('html-to-image')
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff'
      const dataUrl = await toPng(el, {
        backgroundColor: bg,
        pixelRatio: 2,
        filter: (node) => !(node instanceof HTMLElement && (node.classList.contains('react-flow__controls') || node.classList.contains('react-flow__panel'))),
      })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `${exportName}.png`
      a.click()
    } catch {
      setExportError('The image could not be generated in this browser. The JSON export still works.')
    }
  }

  const nudge = (dx: number, dy: number) => selectedNode && onChange(moveNode(graph, selectedNode.id, dx, dy))

  return (
    <div className="space-y-3" onKeyDown={onKeyDown}>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => step('undo')} disabled={!history.past.length} aria-keyshortcuts="Control+Z">
            Undo
          </Button>
          <Button size="sm" variant="ghost" onClick={() => step('redo')} disabled={!history.future.length} aria-keyshortcuts="Control+Y Control+Shift+Z">
            Redo
          </Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <Select className="h-8 w-44 text-[13px]" aria-label="Component to add" value={newKind} onChange={(e) => setNewKind(e.target.value as NodeKind)}>
            {NODE_KINDS.map((k) => (
              <option key={k} value={k}>
                {NODE_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={add}>
            Add component
          </Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <label className="flex items-center gap-2 whitespace-nowrap text-[13px] text-muted">
            New connections are
            <Select className="h-8 w-40 text-[13px]" value={edgeKind} onChange={(e) => setEdgeKind(e.target.value as EdgeKind)}>
              {EDGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EDGE_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </label>
          <span className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" icon="download" onClick={exportJson}>
              JSON
            </Button>
            <Button size="sm" variant="ghost" icon="download" onClick={() => void exportPng()} disabled={!graph.nodes.length}>
              PNG
            </Button>
          </span>
        </div>
      )}
      <div ref={canvasRef} className="h-[460px] overflow-hidden rounded-md border border-line bg-surface-2 max-sm:h-[360px]" aria-label={`${title}: diagram canvas. Use the outline below to edit by keyboard.`} role="group">
        <ReactFlow<FlowNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionMode={ConnectionMode.Loose}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable
          deleteKeyCode={readOnly ? null : ['Delete', 'Backspace']}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
          minZoom={0.3}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} size={1} color="var(--line)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {exportError && <Callout tone="warn">{exportError}</Callout>}
      {!readOnly && (
        <p className="text-xs text-muted">
          Drag from a component’s edge dot to another component to connect them. Select a component or connection and press Delete to remove it. Ctrl+Z undoes and Ctrl+Y redoes changes to the diagram made since you opened it. The kind of each part matters: the structural checklist reads kinds and connections, not labels.
        </p>
      )}
      {!readOnly && selectedNode && (
        <div className="rounded-md border border-line bg-surface p-3">
          <p className="mb-2 text-[13px] font-medium">Selected component</p>
          {(() => {
            const n = graph.nodes.find((x) => x.id === selectedNode.id)
            return n ? <NodeRow node={n} graph={graph} onChange={onChange} /> : null
          })()}
          <div className="mt-2 flex gap-1" aria-label="Move the selected component">
            {(
              [
                ['←', -20, 0],
                ['→', 20, 0],
                ['↑', 0, -20],
                ['↓', 0, 20],
              ] as const
            ).map(([label, dx, dy]) => (
              <Button key={label} size="sm" variant="ghost" onClick={() => nudge(dx, dy)} aria-label={`Move ${label}`}>
                {label}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => onChange(updateNode(graph, selectedNode.id, { instances: (graph.nodes.find((x) => x.id === selectedNode.id)?.instances ?? 1) + 1 }))}>
              + instance
            </Button>
          </div>
        </div>
      )}
      {!readOnly && selectedEdge && (
        <div className="rounded-md border border-line bg-surface p-3">
          <p className="mb-2 text-[13px] font-medium">Selected connection</p>
          <EdgeRow edge={selectedEdge} graph={graph} onChange={onChange} />
        </div>
      )}
      <Collapsible title={`Outline: edit the diagram as lists (${graph.nodes.length} components, ${graph.edges.length} connections)`}>
        <div className="pt-3">
          <OutlineEditor graph={graph} onChange={onChange} readOnly={readOnly} />
        </div>
      </Collapsible>
    </div>
  )
}
