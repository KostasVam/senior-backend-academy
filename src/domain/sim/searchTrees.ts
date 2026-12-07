/**
 * Inserting and searching integer keys in an unbalanced binary search tree and in a B-tree.
 *
 * Modelled:
 * - binary search tree: each key goes left if smaller and right if larger than the node it is
 *   compared with; there is no rebalancing, so the shape depends on the insertion order;
 * - B-tree with at most three keys per node (order 4): a key is inserted into a leaf; a leaf
 *   that would hold four keys splits into two nodes of two and one key, and its third key moves
 *   up to the parent, which may split in turn. When the root splits, the tree grows one level,
 *   so every leaf is always at the same depth.
 *
 * Simplified: integer keys only, no duplicates, no deletion; one convention for which key moves
 * up on a split (real implementations vary); nodes hold three keys rather than the hundreds a
 * disk page holds, and a "page read" is one node visited. Pure.
 */
import type { SimModel } from './core'
import type { SimDefinition } from './registry'

export type Structure = 'bst' | 'btree'

export interface TreeConfig {
  structure: Structure
}

export interface BstNode {
  key: number
  left: BstNode | null
  right: BstNode | null
}

export interface BNode {
  keys: number[]
  children: BNode[]
}

export const MAX_KEYS = 3

export interface TreeState {
  structure: Structure
  bst: BstNode | null
  btree: BNode
  /** The nodes visited by the last operation, each as the keys it held. */
  path: number[][]
  lastOp: { type: 'insert' | 'search'; key: number; found: boolean } | null
  splits: number
}

export type TreeAction = { type: 'insert'; key: number } | { type: 'search'; key: number }

export interface TreeObservation {
  height: number
  nodes: number
  keys: number[]
}

function bstInsert(n: BstNode | null, key: number, path: number[][]): BstNode {
  if (!n) return { key, left: null, right: null }
  path.push([n.key])
  return key < n.key ? { ...n, left: bstInsert(n.left, key, path) } : { ...n, right: bstInsert(n.right, key, path) }
}

function bstSearch(n: BstNode | null, key: number, path: number[][]): boolean {
  while (n) {
    path.push([n.key])
    if (key === n.key) return true
    n = key < n.key ? n.left : n.right
  }
  return false
}

const bstHeight = (n: BstNode | null): number => (n ? 1 + Math.max(bstHeight(n.left), bstHeight(n.right)) : 0)
const bstKeys = (n: BstNode | null): number[] => (n ? [...bstKeys(n.left), n.key, ...bstKeys(n.right)] : [])

const childIndex = (n: BNode, key: number) => {
  let i = 0
  while (i < n.keys.length && key > n.keys[i]!) i++
  return i
}

/** Inserts into the subtree; returns the node, or a split (left, key moving up, right). */
function bInsert(
  n: BNode,
  key: number,
  path: number[][],
  splits: { n: number },
): { node: BNode } | { left: BNode; up: number; right: BNode } {
  path.push(n.keys)
  const i = childIndex(n, key)
  let node: BNode
  if (n.children.length === 0) node = { keys: [...n.keys.slice(0, i), key, ...n.keys.slice(i)], children: [] }
  else {
    const r = bInsert(n.children[i]!, key, path, splits)
    if ('node' in r) node = { keys: n.keys, children: n.children.map((c, j) => (j === i ? r.node : c)) }
    else
      node = {
        keys: [...n.keys.slice(0, i), r.up, ...n.keys.slice(i)],
        children: [...n.children.slice(0, i), r.left, r.right, ...n.children.slice(i + 1)],
      }
  }
  if (node.keys.length <= MAX_KEYS) return { node }
  splits.n++
  const leaf = node.children.length === 0
  return {
    left: { keys: node.keys.slice(0, 2), children: leaf ? [] : node.children.slice(0, 3) },
    up: node.keys[2]!,
    right: { keys: node.keys.slice(3), children: leaf ? [] : node.children.slice(3) },
  }
}

function bSearch(n: BNode, key: number, path: number[][]): boolean {
  for (;;) {
    path.push(n.keys)
    if (n.keys.includes(key)) return true
    if (n.children.length === 0) return false
    n = n.children[childIndex(n, key)]!
  }
}

const bHeight = (n: BNode): number => (n.keys.length === 0 ? 0 : 1 + (n.children.length ? bHeight(n.children[0]!) : 0))
const bCount = (n: BNode): number => (n.keys.length === 0 ? 0 : 1 + n.children.reduce((a, c) => a + bCount(c), 0))
const bKeys = (n: BNode): number[] =>
  n.children.length === 0
    ? n.keys
    : n.keys.flatMap((k, i) => [...bKeys(n.children[i]!), k]).concat(bKeys(n.children.at(-1)!))
const bstCount = (n: BstNode | null): number => (n ? 1 + bstCount(n.left) + bstCount(n.right) : 0)

const label = (keys: number[]) => (keys.length === 1 ? String(keys[0]) : `[${keys.join(' ')}]`)

export const treeModel: SimModel<TreeConfig, TreeState, TreeAction, TreeObservation> = {
  id: 'search-trees',

  init(config) {
    return {
      structure: config.structure,
      bst: null,
      btree: { keys: [], children: [] },
      path: [],
      lastOp: null,
      splits: 0,
    }
  },

  apply(s, a) {
    if (!Number.isInteger(a.key) || a.key < 0 || a.key > 999)
      return { ok: false, reason: 'Use a whole number from 0 to 999.' }
    const path: number[][] = []
    const present = s.structure === 'bst' ? bstSearch(s.bst, a.key, []) : bSearch(s.btree, a.key, [])
    const empty = s.structure === 'bst' ? !s.bst : s.btree.keys.length === 0
    if (a.type === 'search' && empty)
      return {
        ok: true,
        state: { ...s, path: [], lastOp: { type: 'search', key: a.key, found: false } },
        events: [`Search ${a.key}: the tree is empty.`],
      }
    if (a.type === 'search') {
      const found = s.structure === 'bst' ? bstSearch(s.bst, a.key, path) : bSearch(s.btree, a.key, path)
      const what = s.structure === 'bst' ? 'node' : 'node (page)'
      return {
        ok: true,
        state: { ...s, path, lastOp: { type: 'search', key: a.key, found } },
        events: [
          path.length
            ? `Search ${a.key}: visits ${path.map(label).join(' → ')}, ${path.length} ${what}${path.length === 1 ? '' : 's'}. ${found ? 'Found.' : 'Not present.'}`
            : `Search ${a.key}: the tree is empty.`,
        ],
      }
    }
    if (present) return { ok: false, reason: `${a.key} is already in the tree.` }
    if (s.structure === 'bst') {
      const bst = bstInsert(s.bst, a.key, path)
      const side = path.length ? ` after comparing with ${path.map(label).join(', ')}` : ' as the root'
      return {
        ok: true,
        state: { ...s, bst, path, lastOp: { type: 'insert', key: a.key, found: false } },
        events: [`Insert ${a.key}${side}. Height is now ${bstHeight(bst)}.`],
      }
    }
    const counter = { n: 0 }
    const before = bHeight(s.btree)
    const r = bInsert(s.btree, a.key, path, counter)
    const btree = 'node' in r ? r.node : { keys: [r.up], children: [r.left, r.right] }
    const events = [
      `Insert ${a.key} into ${empty ? 'the empty root' : `the leaf ${label(path.at(-1)!)}`}${path.length > 1 ? ` (reached through ${path.slice(0, -1).map(label).join(' → ')})` : ''}.`,
    ]
    if (counter.n)
      events.push(
        `${counter.n === 1 ? 'A node' : `${counter.n} nodes`} overflowed to four keys and split; the third key of each moved up.${bHeight(btree) > before && before > 0 ? ' The root split, so the tree grew one level, at the top.' : ''}`,
      )
    return {
      ok: true,
      state: { ...s, btree, path, lastOp: { type: 'insert', key: a.key, found: false }, splits: s.splits + counter.n },
      events,
    }
  },

  observe(s) {
    return s.structure === 'bst'
      ? { height: bstHeight(s.bst), nodes: bstCount(s.bst), keys: bstKeys(s.bst) }
      : { height: bHeight(s.btree), nodes: bCount(s.btree), keys: bKeys(s.btree) }
  },

  invariants(s) {
    const out: string[] = []
    const keys = s.structure === 'bst' ? bstKeys(s.bst) : bKeys(s.btree)
    if (keys.some((k, i) => i > 0 && k <= keys[i - 1]!)) out.push('the keys are not in order')
    if (s.structure === 'btree') {
      const depths = new Set<number>()
      const walk = (n: BNode, d: number, root: boolean) => {
        if (n.keys.length > MAX_KEYS) out.push('a node holds too many keys')
        if (!root && n.keys.length < 1) out.push('an empty non-root node')
        if (n.children.length && n.children.length !== n.keys.length + 1) out.push('wrong number of children')
        if (!n.children.length) depths.add(d)
        n.children.forEach((c) => walk(c, d + 1, false))
      }
      walk(s.btree, 0, true)
      if (depths.size > 1) out.push('leaves are at different depths')
    }
    return out
  },

  actions(s) {
    const present = new Set(s.structure === 'bst' ? bstKeys(s.bst) : bKeys(s.btree))
    const candidates = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80]
    return [
      ...candidates.filter((k) => !present.has(k)).map((key) => ({ type: 'insert' as const, key })),
      ...[...present].slice(0, 6).map((key) => ({ type: 'search' as const, key })),
      { type: 'search', key: 999 },
    ]
  },

  describe(a) {
    return a.type === 'insert' ? `Insert ${a.key}` : `Search for ${a.key}`
  },
}

const ins = (...keys: number[]): TreeAction[] => keys.map((key) => ({ type: 'insert', key }))
const find = (key: number): TreeAction => ({ type: 'search', key })
const SORTED = [10, 20, 30, 40, 50, 60, 70]
const SORTED_13 = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130]

export const definition: SimDefinition<TreeConfig, TreeState, TreeAction, TreeObservation> = {
  model: treeModel,
  scenarios: [
    {
      id: 'bst-mixed-order',
      title: 'A binary search tree built in a mixed order',
      goal: 'Inserted in a mixed order, seven keys make a tree three levels deep, and a search compares with at most three nodes.',
      run: { config: { structure: 'bst' }, actions: [...ins(50, 30, 70, 20, 40, 60, 80), find(60)] },
      narration: [
        '50 becomes the root.',
        '30 is smaller: left of 50.',
        '70 is larger: right of 50.',
        '20: left of 50, left of 30.',
        '40: left of 50, right of 30.',
        '60: right of 50, left of 70.',
        '80: right of 50, right of 70. Seven keys, height 3.',
        'Search 60: 50, then 70, then 60.',
      ],
    },
    {
      id: 'bst-sorted-order',
      title: 'The same keys inserted in sorted order',
      goal: 'Without rebalancing, sorted input turns the tree into a list: height grows with every key.',
      run: { config: { structure: 'bst' }, actions: [...ins(...SORTED), find(70)] },
      narration: [
        '10 is the root.',
        '20 goes right.',
        '30 goes right, then right.',
        '40: right three times.',
        '50: right four times.',
        '60: right five times.',
        '70: right six times. Height 7, one key per level.',
        'Search 70 has to visit every node.',
      ],
    },
    {
      id: 'btree-sorted-order',
      title: 'Sorted keys into a B-tree',
      goal: 'A B-tree splits full nodes and grows only at the root, so it stays balanced even on sorted input.',
      run: { config: { structure: 'btree' }, actions: [...ins(...SORTED_13), find(130)] },
      narration: [
        '10: the root is a leaf with one key.',
        '20: the leaf holds [10 20].',
        '30: the leaf holds [10 20 30], full.',
        '40: four keys do not fit; the leaf splits into [10 20] and [40], and 30 moves up to a new root.',
        '50: goes right of 30.',
        '60: the right leaf is full: [40 50 60].',
        '70: it splits; 60 moves up. The root is [30 60].',
        '80: right of 60.',
        '90: the right leaf is full.',
        '100: it splits; 90 moves up. The root is [30 60 90], full.',
        '110.',
        '120: the right leaf is full again.',
        '130: the leaf splits and 120 moves up, overflowing the root; the root splits too and 90 becomes a new root. Height 3 for 13 keys.',
        'Search 130 visits three nodes, one per level.',
      ],
    },
  ],
  resolvers: {
    'bst-visits': (_b, after) => String(after.path.length),
    'sorted-height': (_b, after) => String(treeModel.observe(after).height),
    'full-leaf': (_b, after) => (after.splits > 0 ? 'split' : 'no-split'),
    'btree-height': (_b, after) => String(treeModel.observe(after).height),
  },
}
