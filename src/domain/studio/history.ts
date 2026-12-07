/**
 * Undo and redo for the diagram editor. Pure: the editor keeps one `History` in memory for
 * the editing session. Consecutive edits to the same label within a short window count as
 * one step, so undo does not go back one keystroke at a time.
 */
import type { ArchGraph } from '@/domain/content/schema'

export interface History {
  past: ArchGraph[]
  future: ArchGraph[]
  lastKey: string | null
  lastAt: number
}

export const HISTORY_LIMIT = 100
export const COALESCE_MS = 1500

export const emptyHistory = (): History => ({ past: [], future: [], lastKey: null, lastAt: 0 })

/** A key for edits that should merge: a change to one label only. Null for every other change. */
export function changeKey(before: ArchGraph, after: ArchGraph): string | null {
  if (before.nodes.length !== after.nodes.length || before.edges.length !== after.edges.length) return null
  const changed: string[] = []
  for (let i = 0; i < before.nodes.length; i++) {
    const a = before.nodes[i]!
    const b = after.nodes[i]!
    if (a === b) continue
    if (
      a.id !== b.id ||
      a.kind !== b.kind ||
      a.instances !== b.instances ||
      a.pos[0] !== b.pos[0] ||
      a.pos[1] !== b.pos[1]
    )
      return null
    if (a.label !== b.label) changed.push(`node:${a.id}`)
  }
  for (let i = 0; i < before.edges.length; i++) {
    const a = before.edges[i]!
    const b = after.edges[i]!
    if (a === b) continue
    if (a.id !== b.id || a.from !== b.from || a.to !== b.to || a.kind !== b.kind) return null
    if (a.label !== b.label) changed.push(`edge:${a.id}`)
  }
  return changed.length === 1 ? changed[0]! : null
}

/** Records `before` as the state to return to, unless the change merges with the previous one. */
export function record(h: History, before: ArchGraph, after: ArchGraph, at: number): History {
  const key = changeKey(before, after)
  if (key !== null && key === h.lastKey && at - h.lastAt < COALESCE_MS) return { ...h, future: [], lastAt: at }
  return { past: [...h.past, before].slice(-HISTORY_LIMIT), future: [], lastKey: key, lastAt: at }
}

export function undo(h: History, current: ArchGraph): { history: History; graph: ArchGraph } | null {
  const previous = h.past[h.past.length - 1]
  if (!previous) return null
  return {
    history: { past: h.past.slice(0, -1), future: [current, ...h.future], lastKey: null, lastAt: 0 },
    graph: previous,
  }
}

export function redo(h: History, current: ArchGraph): { history: History; graph: ArchGraph } | null {
  const next = h.future[0]
  if (!next) return null
  return { history: { past: [...h.past, current], future: h.future.slice(1), lastKey: null, lastAt: 0 }, graph: next }
}
