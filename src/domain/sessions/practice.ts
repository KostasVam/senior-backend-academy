import type { ItemHistory } from '@/domain/analytics/selectors'
import type { Difficulty, ModuleId, Question } from '@/domain/content/schema'
import type { Rng } from '@/domain/rng'

export interface PracticeOptions {
  module?: ModuleId | undefined
  subtopic?: string | undefined
  tags?: string[] | undefined
  difficulties?: Difficulty[] | undefined
  count: number
  /** Include open-ended, self-assessed questions. */
  includeOpen: boolean
}

export function practicePool(questions: readonly Question[], options: Omit<PracticeOptions, 'count'>): Question[] {
  return questions.filter(
    (q) =>
      (!options.module || q.module === options.module) &&
      (!options.subtopic || q.subtopic === options.subtopic) &&
      (!options.tags?.length || options.tags.some((t) => q.tags.includes(t))) &&
      (!options.difficulties?.length || options.difficulties.includes(q.difficulty)) &&
      (options.includeOpen || q.interaction !== 'open'),
  )
}

/** Unattempted questions first, then the ones seen longest ago. */
export function buildPractice(
  questions: readonly Question[],
  history: ReadonlyMap<string, ItemHistory>,
  options: PracticeOptions,
  rng: Rng,
): string[] {
  const pool = rng.shuffle(practicePool(questions, options))
  const fresh = pool.filter((q) => !history.has(q.id))
  const seen = pool
    .filter((q) => history.has(q.id))
    .sort((a, b) => history.get(a.id)!.last.answeredAt - history.get(b.id)!.last.answeredAt)
  return [...fresh, ...seen].slice(0, options.count).map((q) => q.id)
}
