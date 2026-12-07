/** Studio annotations, boundaries, workflows and the diagram editor's undo history. */
import { describe, expect, it } from 'vitest'
import type { ArchGraph } from '@/domain/content/schema'
import {
  addGroup,
  addStep,
  addWorkflow,
  danglingReferences,
  DiagramError,
  moveStep,
  removeStep,
  setEdgeNote,
  setNodeNote,
  stepLink,
  updateGroup,
} from '@/domain/studio/diagram'
import { COALESCE_MS, emptyHistory, HISTORY_LIMIT, record, redo, undo } from '@/domain/studio/history'
import { emptyStudio } from '@/domain/studio/stages'
import { addEdge, addNode, removeNodes, updateNode } from '@/features/lab/graphOps'

const graph: ArchGraph = {
  nodes: [
    { id: 'c', kind: 'client', label: 'App', pos: [0, 0] },
    { id: 's', kind: 'service', label: 'Transfers', pos: [200, 0] },
    { id: 'd', kind: 'sql-db', label: 'Ledger', pos: [400, 0] },
    { id: 'k', kind: 'kafka', label: 'Events', pos: [400, 200] },
    { id: 'x', kind: 'external', label: 'Clearing', pos: [600, 200] },
  ],
  edges: [
    { id: 'e1', from: 'c', to: 's', kind: 'sync' },
    { id: 'e2', from: 's', to: 'd', kind: 'sync' },
  ],
}

describe('annotations', () => {
  it('merges fields, and removes an annotation when every field is cleared', () => {
    let s = setNodeNote(emptyStudio(), 'd', { replication: 'Synchronous standby' })
    s = setNodeNote(s, 'd', { owner: 'Payments' })
    expect(s.nodeNotes.d).toEqual({ replication: 'Synchronous standby', owner: 'Payments' })
    s = setNodeNote(s, 'd', { replication: '', owner: '   ' })
    expect(s.nodeNotes).toEqual({})
    s = setEdgeNote(s, 'e1', { mode: 'sync', protocol: 'HTTPS' })
    s = setEdgeNote(s, 'e1', { mode: undefined })
    expect(s.edgeNotes.e1).toEqual({ protocol: 'HTTPS' })
  })

  it('keeps group members unique and refuses unnamed boundaries', () => {
    let s = addGroup(emptyStudio(), { id: 'g', kind: 'trust', label: ' Internet ', nodes: ['c', 'c'] })
    expect(s.groups[0]).toEqual({ id: 'g', kind: 'trust', label: 'Internet', nodes: ['c'] })
    s = updateGroup(s, 'g', { nodes: ['c', 's', 's'] })
    expect(s.groups[0]!.nodes).toEqual(['c', 's'])
    expect(() => addGroup(s, { id: 'h', kind: 'trust', label: '  ', nodes: [] })).toThrow(DiagramError)
    expect(() => addGroup(s, { id: 'g', kind: 'failure', label: 'Zone A', nodes: [] })).toThrow(DiagramError)
  })
})

describe('workflows', () => {
  it('adds, reorders and removes steps, and refuses unnamed workflows', () => {
    let s = addWorkflow(emptyStudio(), 'w', 'Internal transfer', 1)
    s = addStep(s, 'w', 'a', { kind: 'request', from: 'c', to: 's', text: 'POST /transfers' }, 2)
    s = addStep(s, 'w', 'b', { kind: 'transaction', from: 's', to: 'd', text: 'Debit and credit' }, 3)
    s = addStep(s, 'w', 'r', { kind: 'response', from: 's', to: 'c', text: '201 Created' }, 4)
    s = moveStep(s, 'w', 'r', -1, 5)
    expect(s.workflows[0]!.steps.map((x) => x.id)).toEqual(['a', 'r', 'b'])
    expect(moveStep(s, 'w', 'a', -1, 6).workflows[0]!.steps.map((x) => x.id)).toEqual(['a', 'r', 'b'])
    s = removeStep(s, 'w', 'r', 7)
    expect(s.workflows[0]).toMatchObject({ updatedAt: 7, createdAt: 1 })
    expect(s.workflows[0]!.steps).toHaveLength(2)
    expect(() => addWorkflow(s, 'v', '  ', 8)).toThrow(DiagramError)
    expect(() => addStep(s, 'missing', 'z', { kind: 'retry', from: 'c', to: 's', text: '' }, 9)).toThrow(DiagramError)
  })

  it('reports how a step’s components are connected, ignoring direction', () => {
    expect(stepLink(graph, 'c', 's')).toBe('direct')
    expect(stepLink(graph, 's', 'c')).toBe('direct')
    expect(stepLink(graph, 'c', 'd')).toBe('indirect')
    expect(stepLink(graph, 's', 'k')).toBe('none')
    expect(stepLink(graph, 's', 'gone')).toBe('missing')
    expect(stepLink(graph, 'd', 'd')).toBe('same')
  })

  it('finds references to components removed from the diagram', () => {
    let s = setNodeNote(emptyStudio(), 'k', { owner: 'Platform' })
    s = addGroup(s, { id: 'g', kind: 'consistency', label: 'Ledger tx', nodes: ['s', 'd'] })
    s = addWorkflow(s, 'w', 'Publish', 1)
    s = addStep(s, 'w', 'a', { kind: 'message', from: 's', to: 'k', text: '' }, 2)
    expect(danglingReferences(s, graph)).toEqual({ nodeNotes: [], edgeNotes: [], groupMembers: 0, workflowSteps: 0 })
    const smaller = removeNodes(graph, ['k', 'd'])
    expect(danglingReferences(s, smaller)).toEqual({
      nodeNotes: ['k'],
      edgeNotes: [],
      groupMembers: 1,
      workflowSteps: 1,
    })
  })
})

describe('undo history', () => {
  it('undoes and redoes structural changes in order', () => {
    const g0: ArchGraph = { nodes: [], edges: [] }
    const { graph: g1, id: a } = addNode(g0, 'client')
    const { graph: g2, id: b } = addNode(g1, 'service')
    const g3 = addEdge(g2, a, b, 'sync')
    let h = record(emptyHistory(), g0, g1, 1000)
    h = record(h, g1, g2, 2000)
    h = record(h, g2, g3, 3000)
    const u1 = undo(h, g3)!
    expect(u1.graph).toBe(g2)
    const u2 = undo(u1.history, u1.graph)!
    expect(u2.graph).toBe(g1)
    const r1 = redo(u2.history, u2.graph)!
    expect(r1.graph).toBe(g2)
    expect(redo(r1.history, r1.graph)!.graph).toBe(g3)
    // A new change after an undo discards the redo branch.
    const branched = record(u2.history, u2.graph, g0, 4000)
    expect(redo(branched, g0)).toBeNull()
    expect(undo(emptyHistory(), g0)).toBeNull()
  })

  it('merges rapid edits to one label into a single undo step, but not edits to different labels', () => {
    const g0 = graph
    const g1 = updateNode(g0, 's', { label: 'T' })
    const g2 = updateNode(g1, 's', { label: 'Tr' })
    const g3 = updateNode(g2, 's', { label: 'Tra' })
    let h = record(emptyHistory(), g0, g1, 10_000)
    h = record(h, g1, g2, 10_300)
    h = record(h, g2, g3, 10_600)
    expect(h.past).toHaveLength(1)
    expect(undo(h, g3)!.graph).toBe(g0)
    // After a pause the next edit is a new step.
    const g4 = updateNode(g3, 's', { label: 'Tran' })
    expect(record(h, g3, g4, 10_600 + COALESCE_MS + 1).past).toHaveLength(2)
    // A different label is a new step at once.
    const g5 = updateNode(g3, 'd', { label: 'Ledger DB' })
    expect(record(h, g3, g5, 10_700).past).toHaveLength(2)
    // A move is never merged.
    const g6 = { ...g3, nodes: g3.nodes.map((n) => (n.id === 's' ? { ...n, pos: [210, 0] as [number, number] } : n)) }
    expect(record(h, g3, g6, 10_700).past).toHaveLength(2)
  })

  it('keeps at most the history limit', () => {
    let h = emptyHistory()
    let g: ArchGraph = { nodes: [], edges: [] }
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) {
      const next = addNode(g, 'service').graph
      h = record(h, g, next, i * 10_000)
      g = next
    }
    expect(h.past).toHaveLength(HISTORY_LIMIT)
  })
})
