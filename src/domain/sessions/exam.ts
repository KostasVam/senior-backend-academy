/** Exam mode: timed, automatically graded questions only, no feedback until the end. */
import { CURRICULUM } from '@/content/curriculum'
import type { ItemHistory } from '@/domain/analytics/selectors'
import { EXAM } from '@/domain/constants'
import type { Difficulty, ModuleId, Question } from '@/domain/content/schema'
import type { Rng } from '@/domain/rng'
import { apportion, pickSpread } from './common'

export interface ExamOptions {
  count: number
  modules?: ModuleId[] | undefined
  difficulties?: Difficulty[] | undefined
  /** Overrides the default duration. */
  minutes?: number | undefined
}

export interface ExamPlan {
  itemIds: string[]
  durationSeconds: number
}

export function isExamEligible(q: Question): boolean {
  return q.interaction !== 'open' && q.flags?.exam !== false
}

export function buildExam(
  questions: readonly Question[],
  history: ReadonlyMap<string, ItemHistory>,
  options: ExamOptions,
  rng: Rng,
  now: number,
): ExamPlan {
  const pool = questions.filter(
    (q) =>
      isExamEligible(q) &&
      (!options.modules?.length || options.modules.includes(q.module)) &&
      (!options.difficulties?.length || options.difficulties.includes(q.difficulty)),
  )
  const byModule = new Map<ModuleId, Question[]>()
  for (const q of pool) byModule.set(q.module, [...(byModule.get(q.module) ?? []), q])
  const modules = CURRICULUM.filter((m) => byModule.get(m.id)?.length)
  const seats = apportion(
    Math.min(options.count, pool.length),
    modules.map((m) => ({ key: m.id, weight: m.weight, cap: byModule.get(m.id)!.length })),
  )
  const chosen: Question[] = []
  for (const m of modules) {
    const quota = seats.get(m.id) ?? 0
    if (quota > 0) {
      chosen.push(...pickSpread(byModule.get(m.id)!, quota, { rng, history, now, difficultyMix: EXAM.difficultyMix, avoidRecentDays: 0 }))
    }
  }
  const seconds = chosen.reduce((sum, q) => sum + q.estimatedSeconds, 0) * EXAM.timeFactor
  return {
    itemIds: rng.shuffle(chosen).map((q) => q.id),
    durationSeconds: options.minutes ? options.minutes * 60 : Math.max(60, Math.ceil(seconds / 60) * 60),
  }
}
