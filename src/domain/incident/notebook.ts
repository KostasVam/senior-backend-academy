/**
 * The hypothesis notebook of an incident run. The learner sets every status, including
 * "confirmed by available evidence"; nothing here decides whether a hypothesis is right.
 * Changes of status and confidence are kept as history, never penalised.
 */
export const HYPOTHESIS_STATUSES = [
  'unexplored',
  'plausible',
  'supported',
  'weakened',
  'rejected',
  'confirmed',
] as const
export type HypothesisStatus = (typeof HYPOTHESIS_STATUSES)[number]
export const HYPOTHESIS_STATUS_LABEL: Record<HypothesisStatus, string> = {
  unexplored: 'Unexplored',
  plausible: 'Plausible',
  supported: 'Supported',
  weakened: 'Weakened',
  rejected: 'Rejected',
  confirmed: 'Confirmed by available evidence',
}
export const CONFIDENCE_LEVELS = ['low', 'medium', 'high'] as const
export type Confidence = (typeof CONFIDENCE_LEVELS)[number]

export interface NotebookHypothesis {
  id: string
  statement: string
  status: HypothesisStatus
  confidence: Confidence
  /** Exhibit ids the learner cites for and against. */
  supporting: string[]
  contradicting: string[]
  supportingNote: string
  contradictingNote: string
  /** A diagnostic step id, or empty. */
  action: string
  expected: string
  actual: string
  /** Steps taken when the hypothesis was written, so the debrief can show when it appeared. */
  stepsAtCreation: number
  history: { status: HypothesisStatus; confidence: Confidence; at: number; steps: number }[]
  createdAt: number
  updatedAt: number
}

export class NotebookError extends Error {}

export function addHypothesis(
  notebook: readonly NotebookHypothesis[],
  statement: string,
  id: string,
  at: number,
  steps: number,
): NotebookHypothesis[] {
  const text = statement.trim()
  if (!text) throw new NotebookError('Write the hypothesis first.')
  if (notebook.some((h) => h.id === id)) throw new NotebookError(`A hypothesis with id ${id} already exists.`)
  if (notebook.some((h) => h.statement.trim().toLowerCase() === text.toLowerCase()))
    throw new NotebookError('That hypothesis is already in the notebook.')
  return [
    ...notebook,
    {
      id,
      statement: text,
      status: 'unexplored',
      confidence: 'low',
      supporting: [],
      contradicting: [],
      supportingNote: '',
      contradictingNote: '',
      action: '',
      expected: '',
      actual: '',
      stepsAtCreation: steps,
      history: [{ status: 'unexplored', confidence: 'low', at, steps }],
      createdAt: at,
      updatedAt: at,
    },
  ]
}

export type HypothesisPatch = Partial<
  Pick<
    NotebookHypothesis,
    | 'statement'
    | 'status'
    | 'confidence'
    | 'supporting'
    | 'contradicting'
    | 'supportingNote'
    | 'contradictingNote'
    | 'action'
    | 'expected'
    | 'actual'
  >
>

/** Applies a change. A new status or confidence is appended to the history. */
export function updateHypothesis(
  notebook: readonly NotebookHypothesis[],
  id: string,
  patch: HypothesisPatch,
  at: number,
  steps: number,
): NotebookHypothesis[] {
  const current = notebook.find((h) => h.id === id)
  if (!current) throw new NotebookError(`No hypothesis has the id ${id}.`)
  if (patch.statement !== undefined && !patch.statement.trim()) throw new NotebookError('A hypothesis cannot be empty.')
  const next: NotebookHypothesis = { ...current, ...patch, updatedAt: at }
  // One piece of evidence cannot count both for and against the same hypothesis.
  if (patch.supporting) next.contradicting = next.contradicting.filter((x) => !patch.supporting!.includes(x))
  if (patch.contradicting) next.supporting = next.supporting.filter((x) => !patch.contradicting!.includes(x))
  if (next.status !== current.status || next.confidence !== current.confidence) {
    next.history = [...current.history, { status: next.status, confidence: next.confidence, at, steps }]
  }
  return notebook.map((h) => (h.id === id ? next : h))
}

export const removeHypothesis = (notebook: readonly NotebookHypothesis[], id: string): NotebookHypothesis[] =>
  notebook.filter((h) => h.id !== id)

/** Counts for the saved result: how the notebook ended, without judging it. */
export function notebookSummary(notebook: readonly NotebookHypothesis[]) {
  const byStatus = Object.fromEntries(HYPOTHESIS_STATUSES.map((s) => [s, 0])) as Record<HypothesisStatus, number>
  for (const h of notebook) byStatus[h.status] += 1
  return {
    hypotheses: notebook.length,
    byStatus,
    revised: notebook.filter((h) => h.history.length > 1).length,
    citedEvidence: new Set(notebook.flatMap((h) => [...h.supporting, ...h.contradicting])).size,
  }
}
