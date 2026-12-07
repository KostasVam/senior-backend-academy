import { FORMAT_LABEL, type NumbersObservation, type NumbersState } from '@/domain/sim/numbers'
import { ScrollTable } from './ScrollTable'
import type { HashObservation, HashState } from '@/domain/sim/hashTable'
import type { BNode, BstNode, TreeObservation, TreeState } from '@/domain/sim/searchTrees'
import {
  ALGORITHM_LABEL,
  EDGES,
  NODES,
  type GraphObservation,
  type GraphState,
  type NodeId,
} from '@/domain/sim/graphTraversal'
import {
  HEAP_BASE,
  HEAP_LIMIT,
  PAGE,
  STACK_LIMIT,
  STACK_TOP,
  type MemoryObservation,
  type MemoryState,
} from '@/domain/sim/processMemory'
import { CLIENT_SIDE, STAGE_LABEL, type RequestObservation, type RequestState } from '@/domain/sim/requestLifecycle'
import { Badge } from '@/ui/primitives'
import type { StateViewProps } from './views'

const th = 'p-1 text-left font-normal'
const kib = (b: number) => `${(b / 1024).toLocaleString('en')} KiB`

/* ---------- Binary and floating point ---------- */

const FIELD_STYLE = ['border-accent', 'border-warn', 'border-ok']

export function NumbersView({ state, observation: o }: StateViewProps<NumbersState, NumbersObservation>) {
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Format: <span className="font-semibold">{FORMAT_LABEL[state.format]}</span>
      </p>
      <div className="flex flex-wrap gap-3" aria-hidden="true">
        {o.fields.map((f, i) => (
          <div key={f.name}>
            <div className="mb-1 text-xs text-muted">{f.name}</div>
            <div className="flex flex-wrap gap-0.5">
              {[...f.bits].map((b, j) => (
                <span
                  key={j}
                  className={`flex h-6 w-4 items-center justify-center rounded-sm border font-mono text-xs ${FIELD_STYLE[i]} ${b === '1' ? 'bg-fg/10 font-semibold' : 'text-muted'}`}
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <ScrollTable label="What the register holds">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">What the register holds</caption>
          <tbody>
            <tr className="border-b border-line">
              <th scope="row" className={th}>
                Bits
              </th>
              <td className="p-1 font-mono text-xs break-all">
                {o.fields.map((f) => f.bits).join(' ')}{' '}
                <span className="font-sans text-muted">({o.fields.map((f) => f.name).join(', ')})</span>
              </td>
            </tr>
            <tr className="border-b border-line">
              <th scope="row" className={th}>
                Exact value stored
              </th>
              <td className="p-1 font-mono text-xs break-all">{o.exact}</td>
            </tr>
            <tr className="border-b border-line">
              <th scope="row" className={th}>
                Value intended
              </th>
              <td className="p-1 font-mono text-xs break-all">
                {state.intended}{' '}
                <Badge tone={o.exactMatch ? 'ok' : 'warn'}>
                  {o.exactMatch ? 'stored exactly' : 'not stored exactly'}
                </Badge>
              </td>
            </tr>
            {o.kind !== 'integer' && (
              <tr className="border-b border-line">
                <th scope="row" className={th}>
                  Kind
                </th>
                <td className="p-1">
                  {o.kind}
                  {o.exponent !== null && `, exponent ${o.exponent}`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}

/* ---------- Hash tables ---------- */

export function HashTableView({ state, observation: o }: StateViewProps<HashState, HashObservation>) {
  const p = state.probe
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {state.size} entries in {o.capacity} buckets · resize when the size exceeds {o.threshold} · load{' '}
        {o.loadFactorNow.toFixed(2)} · longest chain {o.longestChain}
      </p>
      {p && (
        <p className="text-sm">
          Last operation: {p.op}(&quot;{p.key}&quot;) went to bucket {p.bucket} and examined{' '}
          {p.examined.length ? p.examined.join(', ') : 'nothing'}.
        </p>
      )}
      <ol className="grid gap-1 text-sm sm:grid-cols-2" aria-label="Buckets">
        {state.buckets.map((chain, i) => (
          <li
            key={i}
            className={`flex items-center gap-2 rounded border px-2 py-1 ${p?.bucket === i ? 'border-accent bg-accent/10' : 'border-line'} ${chain.length ? '' : 'text-muted'}`}
          >
            <span className="w-16 shrink-0 font-mono text-xs">bucket {i}</span>
            {chain.length === 0 ? (
              <span className="text-xs">empty</span>
            ) : (
              <span className="flex flex-wrap items-center gap-1">
                {chain.map((e, j) => (
                  <span key={e.key} className="flex items-center gap-1">
                    {j > 0 && <span aria-hidden="true">→</span>}
                    <span className="rounded border border-line px-1 font-mono text-xs">
                      {e.key}
                      <span className="text-muted"> #{e.hash}</span>
                    </span>
                  </span>
                ))}
                {chain.length > 1 && <span className="sr-only">({chain.length} entries chained)</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ---------- Search trees ---------- */

interface Placed {
  label: string
  x: number
  y: number
  w: number
  keys: number[]
  parent: Placed | null
}

function placeBst(root: BstNode | null): Placed[] {
  const out: Placed[] = []
  let i = 0
  const walk = (n: BstNode | null, depth: number, parent: Placed | null) => {
    if (!n) return
    // x follows the in-order position, so every left subtree is drawn left of its parent.
    const me: Placed = { label: String(n.key), x: 0, y: 24 + depth * 46, w: 30, keys: [n.key], parent }
    walk(n.left, depth + 1, me)
    me.x = 24 + i++ * 38
    out.push(me)
    walk(n.right, depth + 1, me)
  }
  walk(root, 0, null)
  return out
}

function placeBtree(root: BNode): Placed[] {
  const out: Placed[] = []
  let cursor = 10
  const walk = (n: BNode, depth: number): Placed => {
    const w = n.keys.length * 26 + 10
    const kids = n.children.map((c) => walk(c, depth + 1))
    const x = kids.length ? (kids[0]!.x + kids.at(-1)!.x) / 2 : cursor + w / 2
    if (!kids.length) cursor += w + 10
    const me: Placed = { label: n.keys.join(' '), x, y: 24 + depth * 56, w, keys: n.keys, parent: null }
    for (const k of kids) k.parent = me
    out.push(me)
    return me
  }
  if (root.keys.length) walk(root, 0)
  return out
}

export function TreesView({ state, observation: o }: StateViewProps<TreeState, TreeObservation>) {
  const nodes = state.structure === 'bst' ? placeBst(state.bst) : placeBtree(state.btree)
  const onPath = (keys: number[]) =>
    state.path.some((p) => p.length === keys.length && p.every((k, i) => k === keys[i]))
  const width = Math.max(240, ...nodes.map((n) => n.x + n.w / 2 + 10))
  const height = Math.max(60, ...nodes.map((n) => n.y + 24))
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {state.structure === 'bst' ? 'Binary search tree (no rebalancing)' : 'B-tree, at most three keys per node'} ·{' '}
        {o.nodes} node{o.nodes === 1 ? '' : 's'} · height {o.height}
      </p>
      <div className="overflow-x-auto">
        <svg width={width} height={height} aria-hidden="true">
          {nodes.map((n, i) =>
            n.parent ? (
              <line
                key={`e${i}`}
                x1={n.parent.x}
                y1={n.parent.y + 12}
                x2={n.x}
                y2={n.y - 12}
                className="stroke-line-strong"
              />
            ) : null,
          )}
          {nodes.map((n, i) => (
            <g key={i}>
              <rect
                x={n.x - n.w / 2}
                y={n.y - 12}
                width={n.w}
                height={24}
                rx={state.structure === 'bst' ? 12 : 4}
                className={onPath(n.keys) ? 'fill-accent/20 stroke-accent' : 'fill-surface stroke-line-strong'}
                strokeWidth={onPath(n.keys) ? 2 : 1}
              />
              <text x={n.x} y={n.y + 4} textAnchor="middle" className="fill-fg font-mono text-[12px]">
                {n.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <ul className="list-disc pl-5 text-sm">
        <li>Keys in order: {o.keys.join(', ') || 'none'}</li>
        <li>
          Last path:{' '}
          {state.path.length ? state.path.map((p) => (p.length === 1 ? p[0] : `[${p.join(' ')}]`)).join(' → ') : '—'}
          {state.path.length > 0 && ` (${state.path.length} node${state.path.length === 1 ? '' : 's'})`}
        </li>
        {state.structure === 'btree' && <li>Splits so far: {state.splits}</li>}
      </ul>
    </div>
  )
}

/* ---------- Graph traversal ---------- */

const GPOS: Record<NodeId, { x: number; y: number }> = {
  A: { x: 40, y: 95 },
  B: { x: 140, y: 30 },
  C: { x: 140, y: 160 },
  D: { x: 250, y: 30 },
  E: { x: 250, y: 160 },
  F: { x: 350, y: 95 },
  G: { x: 450, y: 160 },
}

function nodeStatus(s: GraphState, n: NodeId): string {
  if (s.current === n) return 'current'
  if (s.algorithm === 'dfs')
    return s.frontier.includes(n) ? 'on the stack' : s.discovered.includes(n) ? 'finished' : 'not reached'
  if (s.order.includes(n)) return s.algorithm === 'dijkstra' ? 'settled' : 'done'
  if (s.frontier.includes(n)) return s.algorithm === 'dijkstra' ? 'tentative' : 'in the queue'
  return 'not reached'
}

export function GraphView({ state, observation: o }: StateViewProps<GraphState, GraphObservation>) {
  const tree = new Set(Object.entries(state.parent).map(([c, p]) => [p, c].sort().join('')))
  const weighted = state.algorithm === 'dijkstra'
  return (
    <div className="space-y-3">
      <p className="text-sm">
        {ALGORITHM_LABEL[state.algorithm]} from {state.start}. {o.frontierLabel}.
      </p>
      <svg viewBox="0 0 490 195" className="h-auto w-full max-w-xl" aria-hidden="true">
        {EDGES.map(([a, b, w]) => {
          const p = GPOS[a]
          const q = GPOS[b]
          const inTree = tree.has([a, b].sort().join(''))
          return (
            <g key={a + b}>
              <line
                x1={p.x}
                y1={p.y}
                x2={q.x}
                y2={q.y}
                className={inTree ? 'stroke-accent' : 'stroke-line-strong'}
                strokeWidth={inTree ? 3 : 1}
              />
              {weighted && (
                <text x={(p.x + q.x) / 2 + 4} y={(p.y + q.y) / 2 - 4} className="fill-muted text-[11px]">
                  {w}
                </text>
              )}
            </g>
          )
        })}
        {NODES.map((n) => {
          const st = nodeStatus(state, n)
          const fill =
            st === 'current'
              ? 'fill-accent/40'
              : st === 'settled' || st === 'done' || st === 'finished'
                ? 'fill-ok/25'
                : st === 'not reached'
                  ? 'fill-surface'
                  : 'fill-warn/25'
          return (
            <g key={n}>
              <circle cx={GPOS[n].x} cy={GPOS[n].y} r={17} className="fill-surface" />
              <circle cx={GPOS[n].x} cy={GPOS[n].y} r={17} className={`${fill} stroke-line-strong`} />
              <text x={GPOS[n].x} y={GPOS[n].y + 5} textAnchor="middle" className="fill-fg text-[13px] font-semibold">
                {n}
              </text>
              {state.dist[n] !== undefined && (
                <text x={GPOS[n].x} y={GPOS[n].y - 22} textAnchor="middle" className="fill-fg text-[11px]">
                  {state.dist[n]}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <p className="text-xs text-muted">
        Thick edges form the search tree (each node’s parent). Numbers above nodes are{' '}
        {weighted ? 'distances' : 'hop counts'}.
      </p>
      <ScrollTable label="Each node">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Each node</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Node
              </th>
              <th scope="col" className="p-1">
                Status
              </th>
              <th scope="col" className="p-1">
                {weighted ? 'Distance' : 'Hops'}
              </th>
              <th scope="col" className="p-1">
                Path found
              </th>
            </tr>
          </thead>
          <tbody>
            {NODES.map((n) => (
              <tr key={n} className="border-b border-line">
                <th scope="row" className={th}>
                  {n}
                </th>
                <td className="p-1">{nodeStatus(state, n)}</td>
                <td className="p-1">{state.dist[n] ?? '—'}</td>
                <td className="p-1">{o.paths[n]?.join('–') ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <p className="text-sm">
        Order {state.algorithm === 'dfs' ? 'visited' : 'finished'}: {state.order.join(', ') || '—'}
      </p>
    </div>
  )
}

/* ---------- Process memory ---------- */

function PageStrip({
  label,
  first,
  count,
  resident,
}: {
  label: string
  first: number
  count: number
  resident: number[]
}) {
  return (
    <div>
      <div className="mb-1 text-xs text-muted">{label}</div>
      <div className="flex flex-wrap gap-0.5">
        {Array.from({ length: count }, (_, i) => first + i).map((p) => (
          <span
            key={p}
            className={`h-4 w-4 rounded-sm border ${resident.includes(p) ? 'border-accent bg-accent/40' : 'border-line'}`}
          />
        ))}
      </div>
    </div>
  )
}

export function MemoryView({ state, observation: o }: StateViewProps<MemoryState, MemoryObservation>) {
  const reachable = new Set(o.reachable)
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded border border-line p-3 text-sm">
          <h3 className="font-semibold">Stack (top first)</h3>
          <ol className="space-y-1">
            {[...state.frames].reverse().map((f) => (
              <li key={f.base} className="rounded border border-line px-2 py-1">
                <span className="font-medium">{f.method}()</span>{' '}
                <span className="font-mono text-xs text-muted">at 0x{f.base.toString(16)}</span>
                <div className="text-xs">
                  {Object.entries(f.locals).length
                    ? Object.entries(f.locals)
                        .map(([k, v]) => `${k} → ${v ?? 'null'}`)
                        .join(', ')
                    : 'no references'}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-2 rounded border border-line p-3 text-sm">
          <h3 className="font-semibold">Heap</h3>
          <ul className="space-y-1">
            {state.objects.map((ob) => (
              <li key={ob.id} className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs">{ob.id}</span>
                <span className="font-mono text-xs text-muted">0x{ob.addr.toString(16)}</span>
                <Badge tone={reachable.has(ob.id) ? 'ok' : 'warn'}>
                  {reachable.has(ob.id) ? 'reachable' : 'unreachable'}
                </Badge>
              </li>
            ))}
            {state.objects.length === 0 && <li className="text-muted">No objects.</li>}
          </ul>
        </div>
      </div>
      <div className="space-y-2" aria-hidden="true">
        <PageStrip
          label="Heap pages (filled = resident)"
          first={HEAP_BASE / PAGE}
          count={HEAP_LIMIT / PAGE}
          resident={state.resident}
        />
        <PageStrip
          label="Stack pages"
          first={(STACK_TOP - STACK_LIMIT) / PAGE}
          count={STACK_LIMIT / PAGE}
          resident={state.resident}
        />
      </div>
      <ScrollTable label="Memory use">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Memory use</caption>
          <tbody>
            {(
              [
                ['Reserved address space (virtual)', kib(o.virtualBytes)],
                ['Resident pages', `${state.resident.length} pages, ${kib(o.residentBytes)}`],
                ['Page faults so far', String(state.faults)],
                ['Stack in use', `${kib(o.stackUsed)} of ${kib(STACK_LIMIT)}`],
                ['Objects on the heap', `${kib(o.liveBytes)} (${o.unreachable.length} unreachable)`],
                ['Errors', state.errors.join(', ') || 'none'],
              ] as const
            ).map(([k, v]) => (
              <tr key={k} className="border-b border-line">
                <th scope="row" className={th}>
                  {k}
                </th>
                <td className="p-1">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  )
}

/* ---------- Request lifecycle ---------- */

export function RequestView({ state, observation: o }: StateViewProps<RequestState, RequestObservation>) {
  const r = o.current
  const segs = r?.done ?? []
  const scale = Math.max(200, o.totalMs)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge>TLS {state.config.tls}</Badge>
        <Badge>Round trip {state.config.rttMs} ms</Badge>
        <Badge tone={state.dnsCached ? 'ok' : 'neutral'}>{state.dnsCached ? 'Name cached' : 'Name not cached'}</Badge>
        <Badge tone={state.connected ? 'ok' : 'neutral'}>{state.connected ? 'Connection open' : 'No connection'}</Badge>
      </div>
      {r && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Request {r.n}</h3>
          <div className="flex h-8 w-full overflow-hidden rounded border border-line" aria-hidden="true">
            {segs
              .filter((g) => g.ms > 0)
              .map((g, i) => (
                <div
                  key={i}
                  style={{ width: `${(g.ms / scale) * 100}%` }}
                  className={`flex items-center justify-center overflow-hidden border-r-2 border-surface text-[10px] whitespace-nowrap ${g.stage === 'pool-wait' ? 'bg-warn/40' : CLIENT_SIDE.includes(g.stage) ? 'bg-accent/30' : 'bg-ok/30'}`}
                  title={`${STAGE_LABEL[g.stage]}: ${g.ms} ms`}
                >
                  {g.ms >= 15 ? g.stage : ''}
                </div>
              ))}
          </div>
          <p className="mt-1 text-xs text-muted">
            Blue: network and handshakes. Green: server work. Amber: waiting in the server.
          </p>
        </div>
      )}
      <ScrollTable label="Stages of the current request">
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-sm font-semibold">Stages of the current request</caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="p-1">
                Stage
              </th>
              <th scope="col" className="p-1">
                Starts at
              </th>
              <th scope="col" className="p-1">
                Takes
              </th>
            </tr>
          </thead>
          <tbody>
            {(r?.planned ?? []).map((stage, i) => {
              const g = segs[i]
              return (
                <tr key={i} className={`border-b border-line ${g ? '' : 'text-muted'}`}>
                  <th scope="row" className={th}>
                    {STAGE_LABEL[stage]}
                  </th>
                  <td className="p-1">{g ? `${g.start} ms` : 'not yet'}</td>
                  <td className="p-1">{g ? `${g.ms} ms` : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollTable>
      <p className="text-sm">
        So far: {o.totalMs} ms, of which {o.clientMs} ms on the network and handshakes ({o.roundTrips} round trips to
        the server, not counting any DNS query) and {o.serverMs} ms in the server. Database pool:{' '}
        {state.pool.map((t) => (t > state.clock ? `busy until ${t} ms` : 'free')).join(', ')}.
      </p>
    </div>
  )
}
