/**
 * Everything the application shows about progress is derived here from the raw
 * attempt history. Nothing derived is stored, so a change to a formula applies
 * to past data as well, and importing or merging data is just a replay.
 */
import type { MetaIndex } from '@/content/repository'
import { computeConceptEvidence, type ConceptEvidence } from './concepts/evidence'
import { evidenceOptions, type EvidenceOptions } from './evidence/classify'
import { historyByItem, summarize, type AnalyticsSummary, type ItemHistory } from './analytics/selectors'
import { buildCatalog, computeMastery, type CatalogItem, type MasteryReport } from './mastery'
import { rankWeaknesses, type WeaknessCandidate } from './sessions/weakness'
import { replayReviews, type ReviewState } from './srs'
import type { Attempt } from './types'
import { timed } from './perf'

export interface Derived {
  catalog: CatalogItem[]
  catalogById: Map<string, CatalogItem>
  /** Attempts on the current revision of items that still exist, plus flashcard attempts. */
  attempts: Attempt[]
  history: Map<string, ItemHistory>
  reviews: Map<string, ReviewState>
  mastery: MasteryReport
  summary: AnalyticsSummary
  weaknesses: WeaknessCandidate[]
  /** Evidence per registry concept, by dimension. Empty when the registry is empty. */
  conceptEvidence: Map<string, ConceptEvidence>
  /** The content facts attempts were classified with (`evidenceOptions(content)`), for consumers of `attempts`. */
  evidenceOptions: EvidenceOptions
  computedAt: number
}

export function derive(content: MetaIndex, allAttempts: readonly Attempt[], interviewDate: string | undefined, now: number): Derived {
  return timed('derive', () => deriveNow(content, allAttempts, interviewDate, now))
}

function deriveNow(content: MetaIndex, allAttempts: readonly Attempt[], interviewDate: string | undefined, now: number): Derived {
  const catalog = buildCatalog(content)
  const catalogById = new Map(catalog.map((c) => [c.id, c]))
  // An attempt on an older revision of an item answered a different question; it stays in storage but is not counted.
  const attempts = allAttempts.filter((a) => {
    if (a.itemKind === 'flashcard') return true
    const item = catalogById.get(a.itemId)
    return item !== undefined && item.rev === a.itemRev
  })
  const interviewAt = interviewDate ? Date.parse(`${interviewDate}T09:00:00`) : NaN
  const reviews = timed('replay-reviews', () => replayReviews(attempts, Number.isFinite(interviewAt) ? { interviewAt } : {}))
  const graded = attempts.filter((a) => a.itemKind !== 'flashcard')
  const options = evidenceOptions(content)
  const history = historyByItem(graded, options)
  const mastery = timed('mastery', () => computeMastery(catalog, graded, reviews, now))
  return {
    catalog,
    catalogById,
    attempts,
    history,
    reviews,
    mastery,
    summary: summarize(graded, now, options),
    weaknesses: timed('weaknesses', () => rankWeaknesses(content.questions, history, reviews, mastery, now)),
    conceptEvidence: timed('concept-evidence', () => computeConceptEvidence(content.knowledge ?? [], graded, now, options)),
    evidenceOptions: options,
    computedAt: now,
  }
}
