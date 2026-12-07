/**
 * Annotations, groups and critical workflows. They refer to diagram components by id and
 * live beside the graph, so the graph format and the structural checks are unchanged.
 */
import type { ArchGraph } from '@/domain/content/schema'
import type {
  DesignWorkflow,
  DiagramGroup,
  EdgeAnnotation,
  NodeAnnotation,
  StudioWork,
  WorkflowStepKind,
} from '@/domain/types'

export class DiagramError extends Error {}

/** Drops empty fields, so clearing every field removes the annotation. */
function clean<T extends object>(a: T): T | undefined {
  const entries = Object.entries(a).filter(([, v]) => v !== undefined && !(typeof v === 'string' && v.trim() === ''))
  return entries.length ? (Object.fromEntries(entries) as T) : undefined
}

/** A patch whose fields may be set to undefined or empty to clear them. */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined }

export function setNodeNote(studio: StudioWork, nodeId: string, patch: Patch<NodeAnnotation>): StudioWork {
  const { [nodeId]: previous, ...rest } = studio.nodeNotes
  const next = clean<NodeAnnotation>({ ...previous, ...patch } as NodeAnnotation)
  return { ...studio, nodeNotes: next ? { ...rest, [nodeId]: next } : rest }
}

export function setEdgeNote(studio: StudioWork, edgeId: string, patch: Patch<EdgeAnnotation>): StudioWork {
  const { [edgeId]: previous, ...rest } = studio.edgeNotes
  const next = clean<EdgeAnnotation>({ ...previous, ...patch } as EdgeAnnotation)
  return { ...studio, edgeNotes: next ? { ...rest, [edgeId]: next } : rest }
}

export function addGroup(studio: StudioWork, group: DiagramGroup): StudioWork {
  if (studio.groups.some((g) => g.id === group.id))
    throw new DiagramError(`A group with id ${group.id} already exists.`)
  if (!group.label.trim()) throw new DiagramError('A boundary needs a name.')
  return {
    ...studio,
    groups: [...studio.groups, { ...group, label: group.label.trim(), nodes: [...new Set(group.nodes)] }],
  }
}

export function updateGroup(studio: StudioWork, id: string, patch: Partial<Omit<DiagramGroup, 'id'>>): StudioWork {
  if (!studio.groups.some((g) => g.id === id)) throw new DiagramError(`No group has the id ${id}.`)
  return {
    ...studio,
    groups: studio.groups.map((g) =>
      g.id === id ? { ...g, ...patch, ...(patch.nodes ? { nodes: [...new Set(patch.nodes)] } : {}) } : g,
    ),
  }
}

export function removeGroup(studio: StudioWork, id: string): StudioWork {
  return { ...studio, groups: studio.groups.filter((g) => g.id !== id) }
}

// ---------------------------------------------------------------------------
// Workflows
// ---------------------------------------------------------------------------

function mapWorkflow(studio: StudioWork, id: string, at: number, f: (w: DesignWorkflow) => DesignWorkflow): StudioWork {
  if (!studio.workflows.some((w) => w.id === id)) throw new DiagramError(`No workflow has the id ${id}.`)
  return { ...studio, workflows: studio.workflows.map((w) => (w.id === id ? { ...f(w), updatedAt: at } : w)) }
}

export function addWorkflow(studio: StudioWork, id: string, title: string, at: number): StudioWork {
  if (studio.workflows.some((w) => w.id === id)) throw new DiagramError(`A workflow with id ${id} already exists.`)
  if (!title.trim()) throw new DiagramError('A workflow needs a name.')
  return {
    ...studio,
    workflows: [...studio.workflows, { id, title: title.trim(), steps: [], createdAt: at, updatedAt: at }],
  }
}

export function renameWorkflow(studio: StudioWork, id: string, title: string, at: number): StudioWork {
  return mapWorkflow(studio, id, at, (w) => ({ ...w, title }))
}

export function removeWorkflow(studio: StudioWork, id: string): StudioWork {
  return { ...studio, workflows: studio.workflows.filter((w) => w.id !== id) }
}

export interface StepDraft {
  kind: WorkflowStepKind
  from: string
  to: string
  text: string
}

export function addStep(
  studio: StudioWork,
  workflowId: string,
  stepId: string,
  draft: StepDraft,
  at: number,
): StudioWork {
  return mapWorkflow(studio, workflowId, at, (w) => {
    if (w.steps.some((s) => s.id === stepId)) throw new DiagramError(`A step with id ${stepId} already exists.`)
    return { ...w, steps: [...w.steps, { id: stepId, ...draft }] }
  })
}

export function updateStep(
  studio: StudioWork,
  workflowId: string,
  stepId: string,
  patch: Partial<StepDraft>,
  at: number,
): StudioWork {
  return mapWorkflow(studio, workflowId, at, (w) => ({
    ...w,
    steps: w.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
  }))
}

export function removeStep(studio: StudioWork, workflowId: string, stepId: string, at: number): StudioWork {
  return mapWorkflow(studio, workflowId, at, (w) => ({ ...w, steps: w.steps.filter((s) => s.id !== stepId) }))
}

/** Moves a step up (-1) or down (+1). Moving past either end leaves the order unchanged. */
export function moveStep(
  studio: StudioWork,
  workflowId: string,
  stepId: string,
  delta: -1 | 1,
  at: number,
): StudioWork {
  return mapWorkflow(studio, workflowId, at, (w) => {
    const i = w.steps.findIndex((s) => s.id === stepId)
    const j = i + delta
    if (i < 0 || j < 0 || j >= w.steps.length) return w
    const steps = [...w.steps]
    ;[steps[i], steps[j]] = [steps[j]!, steps[i]!]
    return { ...w, steps }
  })
}

/**
 * How a workflow step's two components are connected in the diagram, ignoring direction:
 * `direct` (an edge joins them), `indirect` (a path through other components), `none`,
 * `missing` (a component is no longer in the diagram) or `same` (a step within one component).
 */
export type StepLink = 'direct' | 'indirect' | 'none' | 'missing' | 'same'

export function stepLink(graph: ArchGraph, from: string, to: string): StepLink {
  const ids = new Set(graph.nodes.map((n) => n.id))
  if (!ids.has(from) || !ids.has(to)) return 'missing'
  if (from === to) return 'same'
  const adjacent = new Map<string, string[]>()
  for (const e of graph.edges) {
    adjacent.set(e.from, [...(adjacent.get(e.from) ?? []), e.to])
    adjacent.set(e.to, [...(adjacent.get(e.to) ?? []), e.from])
  }
  if (adjacent.get(from)?.includes(to)) return 'direct'
  const seen = new Set([from])
  const queue = [from]
  while (queue.length) {
    const u = queue.shift()!
    for (const v of adjacent.get(u) ?? []) {
      if (v === to) return 'indirect'
      if (!seen.has(v)) {
        seen.add(v)
        queue.push(v)
      }
    }
  }
  return 'none'
}

/** Annotation, group membership and workflow references to components that are no longer in the diagram. */
export function danglingReferences(
  studio: StudioWork,
  graph: ArchGraph,
): { nodeNotes: string[]; edgeNotes: string[]; groupMembers: number; workflowSteps: number } {
  const nodes = new Set(graph.nodes.map((n) => n.id))
  const edges = new Set(graph.edges.map((e) => e.id))
  return {
    nodeNotes: Object.keys(studio.nodeNotes).filter((id) => !nodes.has(id)),
    edgeNotes: Object.keys(studio.edgeNotes).filter((id) => !edges.has(id)),
    groupMembers: studio.groups.reduce((n, g) => n + g.nodes.filter((id) => !nodes.has(id)).length, 0),
    workflowSteps: studio.workflows.reduce(
      (n, w) => n + w.steps.filter((s) => !nodes.has(s.from) || !nodes.has(s.to)).length,
      0,
    ),
  }
}
