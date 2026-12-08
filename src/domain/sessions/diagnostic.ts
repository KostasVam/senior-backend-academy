/**
 * Diagnostic assessment: a stratified sample across the curriculum.
 *
 * - Only automatically graded questions that take at most three minutes.
 * - 40 and 60 questions are allocated per module (at least 1 or 2 each).
 * - 20 questions cannot cover 21 modules, so they are allocated per domain
 *   (at least 2 each) and the report is at domain level.
 * - Modules with no eligible questions (behavioural topics are self-assessed)
 *   are listed as "not assessed" instead of being scored.
 */
import { CURRICULUM, DOMAINS, type DomainId } from '@/content/curriculum'
import type { ItemHistory } from '@/domain/analytics/selectors'
import { DIAGNOSTIC } from '@/domain/constants'
import type { ModuleId } from '@/domain/content/schema'
import type { QuestionMeta } from '@/content/meta'
import type { Rng } from '@/domain/rng'
import { isCorrect } from '@/domain/scoring'
import type { Attempt } from '@/domain/types'
import { apportion, pickSpread } from './common'

export type DiagnosticSize = (typeof DIAGNOSTIC.sizes)[number]

export function isDiagnosticEligible(q: QuestionMeta): boolean {
  return q.interaction !== 'open' && q.estimatedSeconds <= DIAGNOSTIC.maxSecondsPerItem && q.flags?.diagnostic !== false
}

export interface DiagnosticPlan {
  itemIds: string[]
  level: 'module' | 'domain'
  notAssessed: ModuleId[]
  allocation: Record<string, number>
}

export function buildDiagnostic(
  questions: readonly QuestionMeta[],
  history: ReadonlyMap<string, ItemHistory>,
  size: DiagnosticSize,
  rng: Rng,
  now: number,
  previousDiagnosticItems: ReadonlySet<string> = new Set(),
): DiagnosticPlan {
  const eligible = questions.filter(isDiagnosticEligible)
  const poolByModule = new Map<ModuleId, QuestionMeta[]>()
  for (const q of eligible) poolByModule.set(q.module, [...(poolByModule.get(q.module) ?? []), q])
  const notAssessed = CURRICULUM.filter((m) => !poolByModule.get(m.id)?.length).map((m) => m.id)
  const assessed = CURRICULUM.filter((m) => poolByModule.get(m.id)?.length)
  const pickOptions = {
    rng,
    history,
    now,
    difficultyMix: DIAGNOSTIC.difficultyMix,
    avoidRecentDays: DIAGNOSTIC.avoidRecentDays,
    exclude: previousDiagnosticItems,
  }

  const level = size === 20 ? 'domain' : 'module'
  let perModule: Map<ModuleId, number>
  if (level === 'module') {
    perModule = apportion(
      size,
      assessed.map((m) => ({ key: m.id, weight: m.weight, cap: poolByModule.get(m.id)!.length })),
      size === 60 ? 2 : 1,
    )
  } else {
    const perDomain = apportion(
      size,
      DOMAINS.map((d) => {
        const members = assessed.filter((m) => m.domain === d.id)
        return {
          key: d.id as DomainId,
          weight: members.reduce((sum, m) => sum + m.weight, 0),
          cap: members.reduce((sum, m) => sum + poolByModule.get(m.id)!.length, 0),
        }
      }),
      2,
    )
    perModule = new Map()
    for (const d of DOMAINS) {
      const members = rng.shuffle(assessed.filter((m) => m.domain === d.id))
      const share = apportion(
        perDomain.get(d.id) ?? 0,
        members.map((m) => ({ key: m.id, weight: m.weight, cap: poolByModule.get(m.id)!.length })),
      )
      for (const [k, v] of share) perModule.set(k, v)
    }
  }

  const chosen: QuestionMeta[] = []
  for (const m of assessed) {
    const quota = perModule.get(m.id) ?? 0
    if (quota > 0) chosen.push(...pickSpread(poolByModule.get(m.id)!, quota, pickOptions))
  }
  return {
    itemIds: rng.shuffle(chosen).map((q) => q.id),
    level,
    notAssessed,
    allocation: Object.fromEntries(perModule),
  }
}

export interface DiagnosticGroupResult {
  key: string
  title: string
  asked: number
  correct: number
  /** Items that were wrong, guessed or not known, by subtopic. */
  gaps: { module: ModuleId; subtopic: string; itemId: string; reason: 'incorrect' | 'guessed' | 'did-not-know' | 'unanswered' }[]
}

export interface DiagnosticReport {
  level: 'module' | 'domain'
  groups: DiagnosticGroupResult[]
  asked: number
  correct: number
  confidentCorrect: number
  notAssessed: ModuleId[]
}

export function diagnosticReport(
  plan: Pick<DiagnosticPlan, 'itemIds' | 'level' | 'notAssessed'>,
  questionById: ReadonlyMap<string, QuestionMeta>,
  attempts: readonly Attempt[],
): DiagnosticReport {
  const attemptByItem = new Map(attempts.map((a) => [a.itemId, a]))
  const groups = new Map<string, DiagnosticGroupResult>()
  let correct = 0
  let confidentCorrect = 0
  for (const id of plan.itemIds) {
    const q = questionById.get(id)
    if (!q) continue
    const moduleDef = CURRICULUM.find((m) => m.id === q.module)!
    const key = plan.level === 'domain' ? moduleDef.domain : q.module
    const title = plan.level === 'domain' ? DOMAINS.find((d) => d.id === moduleDef.domain)!.title : moduleDef.title
    const group = groups.get(key) ?? { key, title, asked: 0, correct: 0, gaps: [] }
    groups.set(key, group)
    group.asked++
    const a = attemptByItem.get(id)
    const ok = a ? isCorrect(a) : false
    if (ok) {
      group.correct++
      correct++
    }
    if (!a) group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'unanswered' })
    else if (a.confidence === 'did-not-know' || a.revealed) group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'did-not-know' })
    else if (!ok) group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'incorrect' })
    else if (a.confidence === 'guessed') group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'guessed' })
    else confidentCorrect++
  }
  return {
    level: plan.level,
    groups: [...groups.values()],
    asked: plan.itemIds.length,
    correct,
    confidentCorrect,
    notAssessed: plan.notAssessed,
  }
}
