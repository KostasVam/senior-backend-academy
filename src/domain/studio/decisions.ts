/**
 * Architecture decision records. A decision written before the baseline is locked is part of
 * the baseline and freezes with it; afterwards it can only be superseded by a revision, so the
 * initial and the revised decision both stay visible. Nothing here grades a record: quality is
 * judged against scenario considerations by the learner or an interviewer.
 */
import type { RubricCriterion, SystemDesignScenario } from '@/domain/content/schema'
import type { DecisionRecord, DesignWorkspace, StudioWork } from '@/domain/types'

export const DECISION_FIELDS = [
  'context',
  'problem',
  'constraints',
  'chosen',
  'alternatives',
  'reasoning',
  'consequences',
  'risks',
  'openQuestions',
  'revisitWhen',
] as const
export type DecisionField = (typeof DECISION_FIELDS)[number]

export type DecisionDraft = Pick<DecisionRecord, 'title' | 'status' | DecisionField>

export const emptyDecisionDraft = (title = ''): DecisionDraft => ({
  title,
  status: 'proposed',
  context: '',
  problem: '',
  constraints: '',
  chosen: '',
  alternatives: '',
  reasoning: '',
  consequences: '',
  risks: '',
  openQuestions: '',
  revisitWhen: '',
})

/** Common decisions, offered as starting titles. */
export const COMMON_DECISIONS: readonly string[] = [
  'PostgreSQL or a document database',
  'Synchronous REST or asynchronous messaging',
  'Transactional outbox or direct publication',
  'Optimistic or pessimistic locking',
  'Modular monolith or microservices',
  'Strong or eventual consistency',
]

export class DecisionError extends Error {}

/** Validates a draft and copies only its draft fields, so a full record passed as a draft cannot carry its id or phase. */
export function checkDecisionDraft(d: DecisionDraft): DecisionDraft {
  if (!d.title.trim()) throw new DecisionError('A decision needs a title.')
  if (!d.chosen.trim()) throw new DecisionError('Say which approach was chosen.')
  const fields = Object.fromEntries(DECISION_FIELDS.map((f) => [f, d[f]])) as Pick<DecisionRecord, DecisionField>
  return { title: d.title.trim(), status: d.status, ...fields }
}

/** The phase a new decision belongs to, from the workspace's phase. */
export const phaseFor = (ws: DesignWorkspace): DecisionRecord['phase'] =>
  ws.phase === 'draft' ? 'baseline' : 'revision'

/** Baseline decisions can change until the baseline is locked; revisions until the reference is revealed. */
export function decisionEditable(d: DecisionRecord, ws: DesignWorkspace): boolean {
  if (d.status === 'superseded') return false
  return d.phase === 'baseline' ? ws.phase === 'draft' : ws.phase !== 'revealed'
}

export function addDecision(
  studio: StudioWork,
  ws: DesignWorkspace,
  draft: DecisionDraft,
  id: string,
  at: number,
  injectionId?: string,
): StudioWork {
  if (studio.decisions.some((d) => d.id === id)) throw new DecisionError(`A decision with id ${id} already exists.`)
  if (ws.phase === 'revealed') throw new DecisionError('The reference has been revealed; the design is closed.')
  const record: DecisionRecord = {
    id,
    ...checkDecisionDraft(draft),
    phase: phaseFor(ws),
    ...(injectionId ? { injectionId } : {}),
    createdAt: at,
    updatedAt: at,
  }
  return { ...studio, decisions: [...studio.decisions, record] }
}

export function updateDecision(
  studio: StudioWork,
  ws: DesignWorkspace,
  id: string,
  draft: DecisionDraft,
  at: number,
): StudioWork {
  const current = studio.decisions.find((d) => d.id === id)
  if (!current) throw new DecisionError(`No decision has the id ${id}.`)
  if (!decisionEditable(current, ws))
    throw new DecisionError('This decision is part of a locked design. Supersede it with a revision instead.')
  return {
    ...studio,
    decisions: studio.decisions.map((d) => (d.id === id ? { ...d, ...checkDecisionDraft(draft), updatedAt: at } : d)),
  }
}

/** Replaces a locked decision with a revision. The original stays, marked superseded. */
export function supersedeDecision(
  studio: StudioWork,
  ws: DesignWorkspace,
  oldId: string,
  draft: DecisionDraft,
  newId: string,
  at: number,
  injectionId?: string,
): StudioWork {
  const old = studio.decisions.find((d) => d.id === oldId)
  if (!old) throw new DecisionError(`No decision has the id ${oldId}.`)
  if (old.status === 'superseded') throw new DecisionError('This decision has already been superseded.')
  if (ws.phase !== 'baseline-locked')
    throw new DecisionError(
      'Decisions are superseded after the baseline is locked and before the reference is revealed.',
    )
  const added = addDecision(studio, ws, draft, newId, at, injectionId)
  return {
    ...added,
    decisions: added.decisions.map((d) =>
      d.id === oldId
        ? { ...d, status: 'superseded' as const, updatedAt: at }
        : d.id === newId
          ? { ...d, supersedes: oldId }
          : d,
    ),
  }
}

export function removeDecision(studio: StudioWork, ws: DesignWorkspace, id: string): StudioWork {
  const current = studio.decisions.find((d) => d.id === id)
  if (!current) return studio
  if (!decisionEditable(current, ws))
    throw new DecisionError('This decision is part of a locked design and cannot be removed.')
  if (studio.decisions.some((d) => d.supersedes === id)) throw new DecisionError('A revision refers to this decision.')
  return { ...studio, decisions: studio.decisions.filter((d) => d.id !== id) }
}

/** What any sound decision record does; ticked per record by the learner or an interviewer. */
export const DECISION_RUBRIC: readonly RubricCriterion[] = [
  { id: 'context', text: 'States the context and the constraints that force a choice', weight: 1, level: 'must' },
  { id: 'alternative', text: 'Names at least one real alternative and why it lost here', weight: 2, level: 'must' },
  { id: 'requirements', text: 'Ties the reasoning to a stated requirement or assumption', weight: 2, level: 'senior' },
  { id: 'cost', text: 'Admits at least one cost or risk of the chosen approach', weight: 2, level: 'senior' },
  { id: 'revisit', text: 'Gives an observable condition for revisiting the decision', weight: 1, level: 'staff' },
]

/**
 * Architectural judgment for scenarios without their own rubric. None of it can be read from
 * a diagram: a component's presence is not evidence of a sound design, and a simpler design
 * that meets the requirements satisfies every criterion.
 */
export const GENERAL_JUDGMENT: readonly RubricCriterion[] = [
  {
    id: 'consistency',
    text: 'The design meets the scenario’s consistency requirements, and says where it relies on retries or compensation',
    weight: 3,
    level: 'must',
  },
  {
    id: 'failures',
    text: 'Failure handling is appropriate: each dependency’s failure has a defined behaviour the user can live with',
    weight: 3,
    level: 'must',
  },
  {
    id: 'data-stores',
    text: 'Each data store is justified by the access patterns and guarantees it must provide',
    weight: 2,
    level: 'senior',
  },
  {
    id: 'trade-offs',
    text: 'The trade-offs of the main decisions are stated, including what was given up',
    weight: 2,
    level: 'senior',
  },
  {
    id: 'proportionate',
    text: 'The architecture is proportionate: no component is there without a requirement that needs it',
    weight: 2,
    level: 'senior',
  },
  {
    id: 'operations',
    text: 'The operational complexity is acceptable for the team and the load, and the design can be observed',
    weight: 1,
    level: 'staff',
  },
]

/**
 * Self-assessment a learner made against the general criteria before the scenario gained its own
 * (Part 7A enrichment). The ticks stay in the workspace under `judgment:<general id>` and
 * `adr:<record id>:<criterion id>`, but an enriched scenario shows its own criteria instead, so this
 * returns them for read-only display. Nothing is migrated or rewritten.
 */
export interface EarlierSelfAssessment {
  judgment: RubricCriterion[]
  records: { record: DecisionRecord; criteria: RubricCriterion[] }[]
}

export function earlierSelfAssessment(
  scenario: SystemDesignScenario,
  ticked: Record<string, boolean>,
  records: readonly DecisionRecord[],
): EarlierSelfAssessment | undefined {
  if (!scenario.studio) return undefined
  const own = new Set(scenario.studio.judgment.map((c) => c.id))
  const judgment = GENERAL_JUDGMENT.filter((c) => !own.has(c.id) && ticked[`judgment:${c.id}`])
  const withTicks = records.flatMap((record) => {
    const criteria = DECISION_RUBRIC.filter((c) => ticked[`adr:${record.id}:${c.id}`])
    return criteria.length ? [{ record, criteria }] : []
  })
  return judgment.length || withTicks.length ? { judgment, records: withTicks } : undefined
}
