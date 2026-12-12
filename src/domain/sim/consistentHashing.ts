/**
 * Key placement under three schemes, on one seeded key set:
 * - mod N: key k goes to nodes[h(k) mod N], with the nodes in the order they were added;
 * - a consistent-hash ring with one position per node: each node sits at h("<node>#0"), and a
 *   key goes to the first node position at or after h(k), clockwise, wrapping past 2^32 − 1;
 * - the same ring with V virtual nodes per node, at h("<node>#0") … h("<node>#<V−1>").
 *
 * The hash h is FNV-1a 32-bit over the string's UTF-16 code units (equal to its UTF-8 bytes for
 * the ASCII keys and node names used here: offset basis 0x811c9dc5, prime 0x01000193), followed
 * by the MurmurHash3 32-bit finalizer (fmix32) so that similar names like node-1 and node-2 land
 * far apart. It is not cryptographic and is not the hash of any particular product.
 *
 * Every action records the placement before it, so the observation can show which keys moved,
 * where they went, and the load on each node. Keys are generated from `config.seed` with
 * `seededRandom`, so a run always gives the same figures. Pure.
 *
 * Simplified: keys carry no weight (every key counts once), there is no replication (one owner
 * per key), no data is actually transferred, and node positions come from the node name only.
 */
import { seededRandom, type SimModel } from './core'
import type { SimDefinition } from './registry'

export const VNODE_CHOICES = [1, 4, 16, 64, 256] as const
export const MIN_NODES = 2
export const MAX_NODES = 8

export interface ChConfig {
  seed: number
  /** How many keys to place. */
  keys: number
  /** Nodes at the start, named node-1 … node-N. */
  nodes: number
  /** Virtual nodes per node for the third scheme; one of VNODE_CHOICES. */
  vnodes: number
}

export interface Placement {
  nodes: string[]
  vnodes: number
}

export interface ChState {
  keys: string[]
  nodes: string[]
  vnodes: number
  /** The number the next added node gets. */
  nextId: number
  /** The placement before the last action, to compare with; null at the start. */
  previous: Placement | null
  /** The last action, in words. */
  change: string | null
}

export type ChAction =
  { type: 'add-node' } | { type: 'remove-node'; node: string } | { type: 'set-vnodes'; vnodes: number }

export type SchemeId = 'mod-n' | 'ring' | 'vnodes'

export interface SchemeResult {
  id: SchemeId
  label: string
  /** Owner of each key, in key order. */
  owners: string[]
  /** Keys per node, in node order. */
  load: { node: string; keys: number }[]
  min: number
  max: number
  mean: number
  maxOverMean: number
  /** Keys whose owner differs from the previous placement; 0 at the start. */
  moved: number
  movedPct: number
  /** Moved keys grouped by old and new owner. */
  transfers: { from: string; to: string; keys: number }[]
  /** The first few moved keys, for the table. */
  sample: { key: string; from: string; to: string }[]
}

export interface ChObservation {
  keyCount: number
  schemes: SchemeResult[]
}

const SAMPLE = 8

/** FNV-1a 32-bit followed by the MurmurHash3 fmix32 finalizer. */
export function hash32(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** Distinct keys user:<n>, n drawn from the seeded generator. */
export function seededKeys(seed: number, count: number): string[] {
  const rand = seededRandom(seed)
  const seen = new Set<string>()
  const out: string[] = []
  while (out.length < count) {
    const k = `user:${Math.floor(rand() * 1_000_000)}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(k)
  }
  return out
}

export function ownersModN(keys: string[], nodes: string[]): string[] {
  return keys.map((k) => nodes[hash32(k) % nodes.length]!)
}

/** Ring positions, sorted by position and then node name. */
export function ringPoints(nodes: string[], vnodes: number): { at: number; node: string }[] {
  const points = nodes.flatMap((node) =>
    Array.from({ length: vnodes }, (_, i) => ({ at: hash32(`${node}#${i}`), node })),
  )
  return points.sort((a, b) => a.at - b.at || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0))
}

export function ownersRing(keys: string[], nodes: string[], vnodes: number): string[] {
  const points = ringPoints(nodes, vnodes)
  return keys.map((k) => {
    const h = hash32(k)
    let lo = 0
    let hi = points.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (points[mid]!.at < h) lo = mid + 1
      else hi = mid
    }
    return points[lo % points.length]!.node
  })
}

function owners(id: SchemeId, keys: string[], p: Placement): string[] {
  if (id === 'mod-n') return ownersModN(keys, p.nodes)
  return ownersRing(keys, p.nodes, id === 'ring' ? 1 : p.vnodes)
}

const label = (id: SchemeId, vnodes: number) =>
  id === 'mod-n'
    ? 'hash mod N'
    : id === 'ring'
      ? 'Ring, one position per node'
      : `Ring, ${vnodes} virtual nodes per node`

export function schemeResult(id: SchemeId, keys: string[], now: Placement, before: Placement | null): SchemeResult {
  const own = owners(id, keys, now)
  const counts = new Map(now.nodes.map((n) => [n, 0]))
  for (const o of own) counts.set(o, counts.get(o)! + 1)
  const load = now.nodes.map((node) => ({ node, keys: counts.get(node)! }))
  const values = load.map((l) => l.keys)
  const mean = keys.length / now.nodes.length
  const max = Math.max(...values)
  const old = before ? owners(id, keys, before) : own
  const transfers = new Map<string, { from: string; to: string; keys: number }>()
  const sample: SchemeResult['sample'] = []
  let moved = 0
  own.forEach((o, i) => {
    const from = old[i]!
    if (from === o) return
    moved++
    const t = transfers.get(`${from}>${o}`) ?? { from, to: o, keys: 0 }
    t.keys++
    transfers.set(`${from}>${o}`, t)
    if (sample.length < SAMPLE) sample.push({ key: keys[i]!, from, to: o })
  })
  return {
    id,
    label: label(id, now.vnodes),
    owners: own,
    load,
    min: Math.min(...values),
    max,
    mean,
    maxOverMean: max / mean,
    moved,
    movedPct: (100 * moved) / keys.length,
    transfers: [...transfers.values()].sort(
      (a, b) => b.keys - a.keys || a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
    ),
    sample,
  }
}

const SCHEMES: SchemeId[] = ['mod-n', 'ring', 'vnodes']

export function observeState(s: ChState): ChObservation {
  return {
    keyCount: s.keys.length,
    schemes: SCHEMES.map((id) => schemeResult(id, s.keys, { nodes: s.nodes, vnodes: s.vnodes }, s.previous)),
  }
}

const pct = (x: number) => `${x.toFixed(1)}%`

function summary(s: ChState): string[] {
  return observeState(s).schemes.map(
    (r) =>
      `${r.label}: ${r.moved} of ${s.keys.length} keys moved (${pct(r.movedPct)}); load min ${r.min}, max ${r.max}, max/mean ${r.maxOverMean.toFixed(2)}.`,
  )
}

const validV = (v: number) => (VNODE_CHOICES as readonly number[]).includes(v)

export const consistentHashingModel: SimModel<ChConfig, ChState, ChAction, ChObservation> = {
  id: 'consistent-hashing',

  init(config) {
    const n = Math.min(MAX_NODES, Math.max(MIN_NODES, Math.floor(config.nodes)))
    return {
      keys: seededKeys(config.seed, Math.max(1, Math.floor(config.keys))),
      nodes: Array.from({ length: n }, (_, i) => `node-${i + 1}`),
      vnodes: validV(config.vnodes) ? config.vnodes : 64,
      nextId: n + 1,
      previous: null,
      change: null,
    }
  },

  apply(s, a) {
    const previous: Placement = { nodes: s.nodes, vnodes: s.vnodes }
    let next: ChState
    switch (a.type) {
      case 'add-node': {
        if (s.nodes.length >= MAX_NODES) return { ok: false, reason: `At most ${MAX_NODES} nodes.` }
        const node = `node-${s.nextId}`
        next = { ...s, nodes: [...s.nodes, node], nextId: s.nextId + 1, previous, change: `add ${node}` }
        break
      }
      case 'remove-node': {
        if (!s.nodes.includes(a.node)) return { ok: false, reason: `${a.node} is not in the cluster.` }
        if (s.nodes.length <= MIN_NODES) return { ok: false, reason: `At least ${MIN_NODES} nodes.` }
        next = { ...s, nodes: s.nodes.filter((n) => n !== a.node), previous, change: `remove ${a.node}` }
        break
      }
      case 'set-vnodes': {
        if (!validV(a.vnodes)) return { ok: false, reason: `V must be one of ${VNODE_CHOICES.join(', ')}.` }
        if (a.vnodes === s.vnodes) return { ok: false, reason: `V is already ${a.vnodes}.` }
        next = { ...s, vnodes: a.vnodes, previous, change: `set V from ${s.vnodes} to ${a.vnodes}` }
        break
      }
    }
    return {
      ok: true,
      state: next,
      events: [`${next.change}: ${next.nodes.length} nodes, V = ${next.vnodes}.`, ...summary(next)],
    }
  },

  observe: observeState,

  invariants(s) {
    const out: string[] = []
    if (s.nodes.length < MIN_NODES || s.nodes.length > MAX_NODES) out.push('the node count is out of range')
    if (new Set(s.nodes).size !== s.nodes.length) out.push('a node name appears twice')
    if (new Set(s.keys).size !== s.keys.length) out.push('a key appears twice')
    if (!validV(s.vnodes)) out.push('V is not one of the choices')
    const o = observeState(s)
    for (const r of o.schemes) {
      if (r.load.reduce((t, l) => t + l.keys, 0) !== s.keys.length)
        out.push(`${r.label}: loads do not add up to the key count`)
      if (r.owners.some((n) => !s.nodes.includes(n)))
        out.push(`${r.label}: a key is owned by a node that is not present`)
    }
    // A ring moves only the keys it must: to an added node, or away from a removed one.
    const p = s.previous
    if (p && p.vnodes === s.vnodes) {
      const added = s.nodes.filter((n) => !p.nodes.includes(n))
      const removed = p.nodes.filter((n) => !s.nodes.includes(n))
      for (const r of o.schemes.filter((x) => x.id !== 'mod-n'))
        for (const t of r.transfers)
          if (!added.includes(t.to) && !removed.includes(t.from))
            out.push(`${r.label}: keys moved from ${t.from} to ${t.to}, neither of which changed`)
    }
    if (p && p.vnodes !== s.vnodes && p.nodes.join() === s.nodes.join()) {
      for (const r of o.schemes.filter((x) => x.id !== 'vnodes'))
        if (r.moved) out.push(`${r.label}: keys moved although only V changed`)
    }
    return out
  },

  actions(s) {
    return [
      ...(s.nodes.length < MAX_NODES ? [{ type: 'add-node' as const }] : []),
      ...(s.nodes.length > MIN_NODES ? s.nodes.map((node) => ({ type: 'remove-node' as const, node })) : []),
      ...VNODE_CHOICES.filter((v) => v !== s.vnodes).map((vnodes) => ({ type: 'set-vnodes' as const, vnodes })),
    ]
  },

  describe(a) {
    return a.type === 'add-node' ? 'add a node' : a.type === 'remove-node' ? `remove ${a.node}` : `set V = ${a.vnodes}`
  },
}

const config = (nodes: number, vnodes: number): ChConfig => ({ seed: 1, keys: 1000, nodes, vnodes })
const scheme = (s: ChState, id: SchemeId) => observeState(s).schemes.find((r) => r.id === id)!

export const definition: SimDefinition<ChConfig, ChState, ChAction, ChObservation> = {
  model: consistentHashingModel,
  scenarios: [
    {
      id: 'add-node',
      title: 'Adding a fifth node to four',
      goal: 'Under mod N most keys change owner; on a ring only the keys the new node takes over move.',
      run: { config: config(4, 64), actions: [{ type: 'add-node' }] },
      narration: [
        'node-5 joins. Compare the moved counts: mod N moves about four keys in five, both rings move only keys that now belong to node-5.',
      ],
    },
    {
      id: 'add-node-ring',
      title: 'Where the moved keys go on a ring',
      goal: 'On a ring every key that moves goes to the new node; no key moves between the old nodes.',
      run: { config: config(4, 64), actions: [{ type: 'add-node' }] },
      narration: ['node-5 joins. Read the transfers for the rings: every moved key went from an old node to node-5.'],
    },
    {
      id: 'remove-node',
      title: 'Removing a node from five',
      goal: 'On a ring only the removed node’s keys move; virtual nodes spread them over all the survivors.',
      run: { config: config(5, 64), actions: [{ type: 'remove-node', node: 'node-3' }] },
      narration: [
        'node-3 leaves. On the rings only its keys move; with one position per node they all go to its clockwise neighbour, with virtual nodes they spread out.',
      ],
    },
    {
      id: 'virtual-nodes',
      title: 'More virtual nodes, smoother load',
      goal: 'With one position per node the arcs, and so the loads, are uneven; many positions per node even them out.',
      run: {
        config: config(4, 1),
        actions: [
          { type: 'set-vnodes', vnodes: 16 },
          { type: 'set-vnodes', vnodes: 256 },
        ],
      },
      narration: [
        'V goes from 1 to 16: each node now owns 16 smaller arcs, and max/mean falls. mod N and the plain ring do not change.',
        'V goes to 256: max/mean falls again, closer to 1. Some keys moved again, because the positions changed.',
      ],
    },
  ],
  resolvers: {
    'mod-n-add': (_b, after) => {
      const p = scheme(after, 'mod-n').movedPct
      return p < 35 ? 'about-20' : p < 65 ? 'about-50' : p < 95 ? 'about-80' : 'all'
    },
    'ring-add-destination': (_b, after) => {
      const r = scheme(after, 'vnodes')
      const toNew = r.transfers.filter((t) => t.to === 'node-5').reduce((n, t) => n + t.keys, 0)
      return toNew === r.moved ? 'new-node' : toNew > r.moved / 2 ? 'mostly-new' : 'everywhere'
    },
    'ring-remove-spread': (_b, after) => {
      const r = scheme(after, 'vnodes')
      const sources = new Set(r.transfers.map((t) => t.from))
      const targets = new Set(r.transfers.map((t) => t.to))
      if (sources.size !== 1 || !sources.has('node-3')) return 'reshuffle'
      return targets.size === after.nodes.length ? 'spread' : targets.size === 1 ? 'neighbour' : 'some-survivors'
    },
    'vnodes-skew': (before, after) => {
      const b = scheme(before, 'vnodes').maxOverMean
      const a = scheme(after, 'vnodes').maxOverMean
      return a < b ? 'lower' : a > b ? 'higher' : 'same'
    },
  },
}
