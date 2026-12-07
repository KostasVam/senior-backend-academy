import { useId } from 'react'
import type { ArchGraph, ArchNode } from '@/domain/content/schema'
import { describeGraph, EDGE_DASH, EDGE_KIND_LABEL, FAMILY_COLOR, NODE_FAMILY, NODE_HEIGHT, NODE_KIND_LABEL, NODE_KIND_TAG, NODE_WIDTH } from './arch'
import { cn } from './cn'

/** Point where the line from the centre of `from` to the centre of `to` leaves the rectangle of `from`. */
function boundaryPoint(from: ArchNode, to: ArchNode): [number, number] {
  const cx = from.pos[0] + NODE_WIDTH / 2
  const cy = from.pos[1] + NODE_HEIGHT / 2
  const dx = to.pos[0] + NODE_WIDTH / 2 - cx
  const dy = to.pos[1] + NODE_HEIGHT / 2 - cy
  if (dx === 0 && dy === 0) return [cx, cy]
  const scale = Math.min(Math.abs(dx) > 0 ? (NODE_WIDTH / 2 + 3) / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? (NODE_HEIGHT / 2 + 3) / Math.abs(dy) : Infinity)
  return [cx + dx * scale, cy + dy * scale]
}

function wrapLabel(label: string, max = 20): string[] {
  const words = label.split(/\s+/)
  const lines: string[] = []
  for (const word of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  if (lines.length > 2) return [lines[0]!, `${lines.slice(1).join(' ').slice(0, max - 1)}…`]
  return lines
}

/**
 * Read-only architecture diagram drawn as SVG, with the same content as a text
 * list underneath for screen readers and for anyone who prefers reading.
 */
export function ArchDiagram({ graph, title, className }: { graph: ArchGraph; title: string; className?: string }) {
  const markerId = useId().replace(/:/g, '')
  if (!graph.nodes.length) return <p className="text-sm text-muted">The diagram is empty.</p>
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const minX = Math.min(...graph.nodes.map((n) => n.pos[0])) - 24
  const minY = Math.min(...graph.nodes.map((n) => n.pos[1])) - 24
  const maxX = Math.max(...graph.nodes.map((n) => n.pos[0] + NODE_WIDTH)) + 24
  const maxY = Math.max(...graph.nodes.map((n) => n.pos[1] + NODE_HEIGHT)) + 24
  const width = maxX - minX
  const height = maxY - minY
  const text = describeGraph(graph)
  // Parallel edges between the same pair are offset so that both stay visible.
  const pairCount = new Map<string, number>()

  return (
    <figure className={cn('rounded-md border border-line bg-surface-2', className)}>
      {/* Focusable so keyboard users can scroll a diagram wider than the page. */}
      <div className="overflow-x-auto p-2" tabIndex={0} role="region" aria-label={`${title}: diagram, scrollable`}>
        <svg viewBox={`${minX} ${minY} ${width} ${height}`} width={width} height={height} role="img" aria-label={`${title}. A text description follows.`} className="mx-auto block" style={{ minWidth: Math.min(width, 560), maxWidth: '100%', height: 'auto' }}>
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="var(--muted)" />
            </marker>
          </defs>
          {graph.edges.map((edge) => {
            const from = byId.get(edge.from)
            const to = byId.get(edge.to)
            if (!from || !to) return null
            const pairKey = [edge.from, edge.to].sort().join('|')
            const index = pairCount.get(pairKey) ?? 0
            pairCount.set(pairKey, index + 1)
            const [x1, y1] = boundaryPoint(from, to)
            const [x2, y2] = boundaryPoint(to, from)
            const length = Math.hypot(x2 - x1, y2 - y1) || 1
            const offset = index === 0 ? 0 : (index % 2 ? 1 : -1) * Math.ceil(index / 2) * 14
            const ox = (-(y2 - y1) / length) * offset
            const oy = ((x2 - x1) / length) * offset
            const mx = (x1 + x2) / 2 + ox
            const my = (y1 + y2) / 2 + oy
            const label = edge.label
            return (
              <g key={edge.id}>
                <title>{`${from.label} → ${to.label}: ${EDGE_KIND_LABEL[edge.kind]}`}</title>
                <path
                  d={offset ? `M${x1} ${y1} Q${mx + ox} ${my + oy} ${x2} ${y2}` : `M${x1} ${y1} L${x2} ${y2}`}
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth={edge.kind === 'observes' || edge.kind === 'shard-of' ? 1 : 1.5}
                  strokeDasharray={EDGE_DASH[edge.kind]}
                  markerEnd={edge.kind === 'shard-of' ? undefined : `url(#${markerId})`}
                />
                {label && (
                  <text x={mx} y={my} textAnchor="middle" dy="0.32em" fontSize={11} fill="var(--fg)" stroke="var(--surface-2)" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">
                    {label.length > 28 ? `${label.slice(0, 27)}…` : label}
                  </text>
                )}
              </g>
            )
          })}
          {graph.nodes.map((node) => {
            const lines = wrapLabel(node.label)
            return (
              <g key={node.id} transform={`translate(${node.pos[0]} ${node.pos[1]})`}>
                <title>{`${node.label}: ${NODE_KIND_LABEL[node.kind]}`}</title>
                {node.instances && node.instances > 1 && <rect x={5} y={5} width={NODE_WIDTH} height={NODE_HEIGHT} rx={7} fill="var(--surface)" stroke="var(--line-strong)" />}
                <rect width={NODE_WIDTH} height={NODE_HEIGHT} rx={7} fill="var(--surface)" stroke={FAMILY_COLOR[NODE_FAMILY[node.kind]]} strokeWidth={1.5} />
                <text x={10} y={16} fontSize={10} fontWeight={600} fill="var(--muted)" style={{ fontFamily: 'var(--font-mono)' }}>
                  {NODE_KIND_TAG[node.kind]}
                  {node.instances && node.instances > 1 ? ` ×${node.instances}` : ''}
                </text>
                {lines.map((line, i) => (
                  <text key={i} x={NODE_WIDTH / 2} y={(lines.length === 1 ? 37 : 31) + i * 14} textAnchor="middle" fontSize={12} fontWeight={500} fill="var(--fg)">
                    {line}
                  </text>
                ))}
              </g>
            )
          })}
        </svg>
      </div>
      <figcaption className="border-t border-line bg-surface px-3 py-2 text-[13px]">
        <details>
          <summary className="cursor-pointer text-muted select-none">
            {title}: {graph.nodes.length} components, {graph.edges.length} connections (read as text)
          </summary>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 font-medium">Components</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {text.nodes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 font-medium">Connections</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {text.edges.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          </div>
        </details>
      </figcaption>
    </figure>
  )
}
