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

const SHARED_SIZE = 2
const shared: { content: MetaIndex; attempts: readonly Attempt[]; interviewDate: string | undefined; now: number; value: Derived }[] = []

/**
 * `derive`, remembered for the last few inputs (P9B.5). For callers that rebuild the same
 * history as a new array on every call, such as the daily plan's "attempts before today": the
 * result is reused when the content and the settings are the same objects and the attempts are
 * the same attempt objects in the same order. Attempts are immutable records, so equal inputs
 * give an equal result; the cache holds derived data only and is never written to elsewhere.
 */
export function deriveShared(content: MetaIndex, attempts: readonly Attempt[], interviewDate: string | undefined, now: number): Derived {
  for (const c of shared)
    if (c.content === content && c.interviewDate === interviewDate && c.now === now && sameAttempts(c.attempts, attempts)) return c.value
  const value = derive(content, attempts, interviewDate, now)
  shared.unshift({ content, attempts, interviewDate, now, value })
  shared.length = Math.min(shared.length, SHARED_SIZE)
  return value
}

/** Forgets every remembered derivation (tests; the store calls it on an import, a reset and a profile switch). */
export function clearDerivedCache(): void {
  shared.length = 0
}

function sameAttempts(a: readonly Attempt[], b: readonly Attempt[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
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
