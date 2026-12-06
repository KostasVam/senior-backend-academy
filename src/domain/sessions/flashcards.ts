/**
 * Flashcards come from three sources:
 *  - concept cards written by content authors;
 *  - the misconceptions recorded on every question;
 *  - questions the learner last answered incorrectly (a view over their history).
 *
 * Flashcard grades drive the review schedule only. They never count toward
 * mastery, because grading yourself on a card you have just read is too easy
 * to inflate.
 */
import type { ContentIndex } from '@/content/repository'
import type { ItemHistory } from '@/domain/analytics/selectors'
import type { ModuleId } from '@/domain/content/schema'
import type { Rng } from '@/domain/rng'
import { isDue, overdueRatio, type ReviewState } from '@/domain/srs'

export interface Flashcard {
  id: string
  source: 'concept' | 'misconception' | 'failed-question'
  /** Question id for misconception and failed-question cards. */
  questionId?: string
  module: ModuleId
  subtopic: string
  front: string
  back: string
  tags: string[]
}

export function misconceptionCardId(questionId: string, index: number): string {
  return `fc-m-${questionId}-${index + 1}`
}

export function failedCardId(questionId: string): string {
  return `fc-q-${questionId}`
}

export function buildCards(
  index: Pick<ContentIndex, 'questions' | 'concepts'>,
  history: ReadonlyMap<string, ItemHistory>,
): Flashcard[] {
  const cards: Flashcard[] = index.concepts.map((c) => ({
    id: c.id,
    source: 'concept',
    module: c.module,
    subtopic: c.subtopic,
    front: c.front,
    back: c.back,
    tags: c.tags,
  }))
  for (const q of index.questions) {
    q.misconceptions.forEach((m, i) => {
      cards.push({
        id: misconceptionCardId(q.id, i),
        source: 'misconception',
        questionId: q.id,
        module: q.module,
        subtopic: q.subtopic,
        front: `True or false, and why?\n\n*"${m.claim}"*`,
        back: `**False.** ${m.correction}`,
        tags: q.tags,
      })
    })
    const h = history.get(q.id)
    if (h && !h.lastCorrect) {
      cards.push({
        id: failedCardId(q.id),
        source: 'failed-question',
        questionId: q.id,
        module: q.module,
        subtopic: q.subtopic,
        front: `${q.title}\n\n${q.prompt}`,
        back: q.modelAnswer,
        tags: q.tags,
      })
    }
  }
  return cards
}

export interface DeckOptions {
  module?: ModuleId | undefined
  sources?: Flashcard['source'][] | undefined
  /** Maximum cards never reviewed before. */
  newLimit: number
  /** Maximum cards in total. */
  limit: number
}

export interface Deck {
  cards: Flashcard[]
  due: number
  fresh: number
}

export function buildDeck(
  cards: readonly Flashcard[],
  reviews: ReadonlyMap<string, ReviewState>,
  suspended: ReadonlySet<string>,
  history: ReadonlyMap<string, ItemHistory>,
  options: DeckOptions,
  rng: Rng,
  now: number,
): Deck {
  const pool = cards.filter(
    (c) =>
      !suspended.has(c.id) &&
      (!options.module || c.module === options.module) &&
      (!options.sources?.length || options.sources.includes(c.source)),
  )
  const due = pool
    .filter((c) => {
      const r = reviews.get(c.id)
      return r && isDue(r, now)
    })
    .sort((a, b) => overdueRatio(reviews.get(b.id)!, now) - overdueRatio(reviews.get(a.id)!, now))
  // New cards: failed questions first, then misconceptions of questions already attempted, then the rest.
  const rankNew = (c: Flashcard) =>
    c.source === 'failed-question' ? 0 : c.source === 'misconception' && c.questionId && history.has(c.questionId) ? 1 : c.source === 'concept' ? 2 : 3
  const fresh = rng
    .shuffle(pool.filter((c) => !reviews.has(c.id)))
    .sort((a, b) => rankNew(a) - rankNew(b))
    .slice(0, options.newLimit)
  const dueTaken = due.slice(0, options.limit)
  const freshTaken = fresh.slice(0, Math.max(0, options.limit - dueTaken.length))
  return { cards: [...dueTaken, ...freshTaken], due: dueTaken.length, fresh: freshTaken.length }
}
