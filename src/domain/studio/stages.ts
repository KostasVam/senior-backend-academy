/**
 * The System Design Studio workflow: eighteen stages laid over the lab's fifteen
 * sections. A stage groups the sections it needs and the Studio panels that have
 * no section of their own. Stages are a map, not a sequence: any stage can be
 * opened at any time, and "done" only reports that something was written.
 */
import type { SectionKey, SystemDesignScenario } from '@/domain/content/schema'
import type { DesignWorkspace, RegisterCategory, RegisterKind, StudioWork } from '@/domain/types'

export type StagePanel = 'register' | 'notes' | 'workbench' | 'workflows' | 'groups' | 'decisions' | 'injections'

export interface RegisterView {
  kinds: readonly RegisterKind[]
  /** Absent means every category. */
  categories?: readonly RegisterCategory[]
  /** What a new entry starts as in this stage. */
  defaultKind: RegisterKind
  defaultCategory: RegisterCategory
}

export interface Stage {
  id: string
  title: string
  sections: readonly SectionKey[]
  panels: readonly StagePanel[]
  register?: RegisterView
  /** Shown in guided mode only. */
  guidance: string
  /** Label of the free-text box for stages with the `notes` panel. */
  notesLabel?: string
}

const NON_BEHAVIOUR: readonly RegisterCategory[] = [
  'traffic',
  'data-volume',
  'availability',
  'latency',
  'consistency',
  'security',
  'compliance',
  'recovery',
  'cost',
  'other',
]

export const STAGES: readonly Stage[] = [
  {
    id: 'problem',
    title: 'Understand the problem',
    sections: ['problem'],
    panels: [],
    guidance:
      'Read the problem, then say it back in your own words and name who uses the system; the next stages are where you write. In an interview, this is where you ask what matters most before designing anything.',
  },
  {
    id: 'functional',
    title: 'Functional requirements',
    sections: ['functional'],
    panels: ['register'],
    register: {
      kinds: ['requirement', 'exclusion'],
      categories: ['behaviour'],
      defaultKind: 'requirement',
      defaultCategory: 'behaviour',
    },
    guidance:
      'List what the system must do, and say explicitly what it will not do. An exclusion is a decision, so record it like one.',
  },
  {
    id: 'non-functional',
    title: 'Non-functional requirements',
    sections: ['nonFunctional'],
    panels: ['register'],
    register: {
      kinds: ['requirement'],
      categories: NON_BEHAVIOUR,
      defaultKind: 'requirement',
      defaultCategory: 'availability',
    },
    guidance:
      'Separate statements that must always hold (invariants) from service levels with a number attached: availability, latency, recovery point and time.',
  },
  {
    id: 'assumptions',
    title: 'Assumptions',
    sections: ['workload'],
    panels: ['register'],
    register: { kinds: ['assumption'], defaultKind: 'assumption', defaultCategory: 'traffic' },
    guidance:
      'Write down every number you are assuming and where it came from. Each assumption should say what changes in the design if it turns out wrong.',
  },
  {
    id: 'constraints',
    title: 'Constraints',
    sections: [],
    panels: ['register'],
    register: { kinds: ['constraint'], defaultKind: 'constraint', defaultCategory: 'cost' },
    guidance:
      'Constraints are things you cannot change: budget, regulation, an existing system you must integrate with, a team that knows one stack. They rule designs out before you start.',
  },
  {
    id: 'capacity',
    title: 'Estimate capacity',
    sections: ['capacity'],
    panels: ['workbench'],
    guidance:
      'Estimate only what changes a decision: peak rate, storage growth, the size of the hot set. Round aggressively and keep the units visible.',
  },
  {
    id: 'invariants',
    title: 'System invariants',
    sections: [],
    panels: ['notes'],
    notesLabel: 'Statements that must hold in every state, including during failures',
    guidance:
      'An invariant is checkable: "the sum of all bookings for a transfer is zero" rather than "money is safe". Name which component enforces each one.',
  },
  {
    id: 'api',
    title: 'APIs and contracts',
    sections: ['api'],
    panels: [],
    guidance:
      'Define the operations, their idempotency, and the events other systems consume. Contracts outlive implementations, so version them.',
  },
  {
    id: 'data',
    title: 'Data model',
    sections: ['dataModel'],
    panels: [],
    guidance:
      'Choose the entities, keys and the constraints the database enforces for you. Say which access patterns each index serves.',
  },
  {
    id: 'architecture',
    title: 'Architecture',
    sections: ['architecture', 'technology'],
    panels: ['groups'],
    guidance:
      'Draw only components you can justify. For each technology, say what problem it solves here and what it costs to operate.',
  },
  {
    id: 'workflows',
    title: 'Critical workflows',
    sections: [],
    panels: ['workflows', 'notes'],
    notesLabel: 'Anything about the workflows that the steps do not show',
    guidance:
      'Walk the most important request end to end: who calls whom, where each transaction begins and ends, what is retried, what times out, and what is compensated.',
  },
  {
    id: 'consistency',
    title: 'Consistency boundaries',
    sections: ['consistency'],
    panels: [],
    guidance:
      'Mark where a single transaction guarantees atomicity and where you rely on retries, idempotency or compensation instead.',
  },
  {
    id: 'failures',
    title: 'Failure analysis',
    sections: ['failure'],
    panels: ['injections'],
    guidance:
      'For each dependency, ask what the user sees when it is slow, down or returns duplicates. Lock the baseline to test it against the scenario’s failure injections.',
  },
  {
    id: 'bottlenecks',
    title: 'Bottlenecks and scaling',
    sections: ['scaling'],
    panels: [],
    guidance:
      'Find the first component that saturates as load grows, using your capacity numbers, and say what you would change at that point and not before.',
  },
  {
    id: 'security',
    title: 'Security',
    sections: ['security'],
    panels: [],
    guidance:
      'Draw the trust boundaries, then cover authentication, authorization per resource, data protection and the audit trail.',
  },
  {
    id: 'observability',
    title: 'Observability',
    sections: ['monitoring'],
    panels: [],
    guidance:
      'Choose the few signals that show the invariants and service levels are holding, and the alert that wakes someone up.',
  },
  {
    id: 'alternatives',
    title: 'Alternatives',
    sections: [],
    panels: ['notes'],
    notesLabel: 'Designs you considered and why you did not choose them',
    guidance:
      'Describe at least one simpler design and one more scalable design, and the conditions under which each would be the better choice.',
  },
  {
    id: 'decisions',
    title: 'Decisions and trade-offs',
    sections: ['cost'],
    panels: ['decisions', 'notes'],
    notesLabel: 'Summary of the design, its main decisions and their trade-offs',
    guidance:
      'Summarise the design in a few sentences, then record each significant decision with the alternative you rejected and when you would revisit it.',
  },
]

export const STAGE_BY_ID: ReadonlyMap<string, Stage> = new Map(STAGES.map((s) => [s.id, s]))

/** The stage that contains a lab section. Every section belongs to exactly one stage. */
export function stageOfSection(key: SectionKey): Stage {
  const stage = STAGES.find((s) => s.sections.includes(key))
  if (!stage) throw new Error(`No stage contains the section ${key}`)
  return stage
}

export function emptyStudio(mode: StudioWork['mode'] = 'guided'): StudioWork {
  return {
    mode,
    register: [],
    challenges: {},
    notes: {},
    calcs: [],
    nodeNotes: {},
    edgeNotes: {},
    groups: [],
    workflows: [],
    decisions: [],
  }
}

export function studioOf(ws: DesignWorkspace): StudioWork {
  return ws.studio ?? emptyStudio()
}

export function sectionDone(scenario: SystemDesignScenario, ws: DesignWorkspace, k: SectionKey): boolean {
  if (k === 'capacity') return scenario.capacity.steps.every((s) => ws.capacityLocked.includes(s.id))
  if (k === 'architecture') return ws.graph.nodes.length > 0
  return Boolean(ws.sectionAnswers[k]?.trim()) || scenario.sections[k].prompts.length === 0
}

/** Lab sections of a stage that ask for input: a section without prompts is only read. */
function writableSections(scenario: SystemDesignScenario, stage: Stage): SectionKey[] {
  return stage.sections.filter((k) => k === 'capacity' || k === 'architecture' || scenario.sections[k].prompts.length > 0)
}

/** Whether a stage has anything to write for this scenario; a stage that is only read is not counted. */
export function stageHasInput(scenario: SystemDesignScenario, stage: Stage): boolean {
  return stage.sections.length === 0 || writableSections(scenario, stage).length > 0
}

/** Whether anything has been written for a stage. Progress only: it carries no credit. */
export function stageTouched(scenario: SystemDesignScenario, ws: DesignWorkspace, stage: Stage): boolean {
  // A stage with lab sections follows them; the others count once any of their panels has content.
  if (stage.sections.length > 0) {
    const writable = writableSections(scenario, stage)
    return writable.length > 0 && writable.every((k) => sectionDone(scenario, ws, k))
  }
  const studio = studioOf(ws)
  const view = stage.register
  return (
    (stage.panels.includes('notes') && Boolean(studio.notes[stage.id]?.trim())) ||
    (view !== undefined &&
      studio.register.some((e) => e.status === 'active' && inRegisterView(view, e.kind, e.category))) ||
    (stage.panels.includes('workflows') && studio.workflows.some((w) => w.steps.length > 0)) ||
    (stage.panels.includes('decisions') && studio.decisions.length > 0)
  )
}

export function inRegisterView(view: RegisterView, kind: RegisterKind, category: RegisterCategory): boolean {
  return view.kinds.includes(kind) && (kind === 'exclusion' || !view.categories || view.categories.includes(category))
}

/**
 * Changes the mode. Interview mode counts as unaided only when it was chosen before any guided
 * work was saved and never left; otherwise `guidanceUsedAt` records when guidance became visible.
 */
export function switchMode(
  studio: StudioWork,
  mode: StudioWork['mode'],
  at: number,
  freshWorkspace: boolean,
): StudioWork {
  if (studio.mode === mode) return studio
  const next: StudioWork = { ...studio, mode }
  if (mode === 'interview') {
    next.interviewStartedAt ??= at
    if (!freshWorkspace) next.guidanceUsedAt ??= at
  } else {
    next.guidanceUsedAt ??= at
  }
  return next
}

/** The mode a saved result reports: interview only when no guidance was ever shown. */
export function recordedMode(ws: DesignWorkspace): StudioWork['mode'] {
  return ws.studio?.mode === 'interview' && ws.studio.guidanceUsedAt === undefined ? 'interview' : 'guided'
}
