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
  /** Questions answered (not skipped). */
  answered: number
  /**
   * What the group's answers allow the report to say: gaps found; no gap seen in enough answers;
   * or too few answers to tell either way (`DIAGNOSTIC.minAnswersForConclusion`).
   */
  conclusion: 'gaps' | 'no-gap-seen' | 'too-few'
  /** Subtopics of the group's modules that this diagnostic asked about, and how many there are. */
  subtopicsAsked: number
  subtopicsTotal: number
  /** Items that were wrong, guessed or not known, by subtopic. */
  gaps: { module: ModuleId; subtopic: string; itemId: string; reason: 'incorrect' | 'guessed' | 'did-not-know' }[]
  /**
   * Items asked but not answered. A skipped question is no evidence either way, so it is not a gap
   * (P9A.13 review); it only leaves fewer answers to conclude from.
   */
  skipped: { module: ModuleId; subtopic: string; itemId: string }[]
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
  const asked = new Map<string, Set<string>>()
  let correct = 0
  let confidentCorrect = 0
  for (const id of plan.itemIds) {
    const q = questionById.get(id)
    if (!q) continue
    const moduleDef = CURRICULUM.find((m) => m.id === q.module)!
    const key = plan.level === 'domain' ? moduleDef.domain : q.module
    const title = plan.level === 'domain' ? DOMAINS.find((d) => d.id === moduleDef.domain)!.title : moduleDef.title
    const group =
      groups.get(key) ??
      ({ key, title, asked: 0, correct: 0, answered: 0, conclusion: 'too-few', subtopicsAsked: 0, subtopicsTotal: 0, gaps: [], skipped: [] } as DiagnosticGroupResult)
    groups.set(key, group)
    group.asked++
    const a = attemptByItem.get(id)
    if (a) group.answered++
    asked.set(key, (asked.get(key) ?? new Set()).add(`${q.module}/${q.subtopic}`))
    const ok = a ? isCorrect(a) : false
    if (ok) {
      group.correct++
      correct++
    }
    if (!a) group.skipped.push({ module: q.module, subtopic: q.subtopic, itemId: id })
    else if (a.confidence === 'did-not-know' || a.revealed) group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'did-not-know' })
    else if (!ok) group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'incorrect' })
    else if (a.confidence === 'guessed') group.gaps.push({ module: q.module, subtopic: q.subtopic, itemId: id, reason: 'guessed' })
    else if (a.confidence === 'knew') confidentCorrect++
  }
  for (const g of groups.values()) {
    g.conclusion = g.gaps.length ? 'gaps' : g.answered >= DIAGNOSTIC.minAnswersForConclusion ? 'no-gap-seen' : 'too-few'
    const modules = CURRICULUM.filter((m) => (plan.level === 'domain' ? m.domain === g.key : m.id === g.key))
    g.subtopicsTotal = modules.reduce((n, m) => n + m.subtopics.length, 0)
    g.subtopicsAsked = asked.get(g.key)?.size ?? 0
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

/**
 * Part 9A (P9A.8): an optional, focused follow-up on one group of a diagnostic report. A few more
 * questions from the group's modules, gap subtopics first, then subtopics the diagnostic did not
 * reach, never a question already asked in the diagnostic. It turns "too few questions to tell" or
 * a gap into a better-founded picture; it is never required.
 */
export function diagnosticFollowUp(
  group: Pick<DiagnosticGroupResult, 'key' | 'gaps'>,
  level: DiagnosticReport['level'],
  questions: readonly QuestionMeta[],
  history: ReadonlyMap<string, ItemHistory>,
  diagnosticItems: ReadonlySet<string>,
  rng: Rng,
  now: number,
): string[] {
  const modules = new Set(CURRICULUM.filter((m) => (level === 'domain' ? m.domain === group.key : m.id === group.key)).map((m) => m.id))
  const pool = questions.filter((q) => modules.has(q.module) && isDiagnosticEligible(q) && !diagnosticItems.has(q.id))
  const gapSubtopics = new Set(group.gaps.map((g) => `${g.module}/${g.subtopic}`))
  const inGaps = pool.filter((q) => gapSubtopics.has(`${q.module}/${q.subtopic}`))
  const options = { rng, history, now, difficultyMix: DIAGNOSTIC.difficultyMix, avoidRecentDays: DIAGNOSTIC.avoidRecentDays }
  const first = pickSpread(inGaps, Math.min(inGaps.length, Math.ceil(DIAGNOSTIC.followUpSize / 2)), options)
  const taken = new Set(first.map((q) => q.id))
  const rest = pickSpread(
    pool.filter((q) => !taken.has(q.id)),
    DIAGNOSTIC.followUpSize - first.length,
    options,
  )
  return [...first, ...rest].map((q) => q.id)
}

/**
 * A follow-up check of one diagnostic group (Part 9B, P9B.8). It is an independent check: no
 * hints, feedback at the end, as in the diagnostic itself. Its result is shown next to the
 * diagnostic's, never merged into it: the diagnostic record is not changed.
 */
export interface FollowUpResult {
  sessionId: string
  groupKey: string
  status: 'active' | 'submitted' | 'abandoned'
  asked: number
  answered: number
  correct: number
  at: number
}

/** The params a follow-up session stores, so that its diagnostic can find it. */
export interface FollowUpParams {
  followUpOf: string
  group: string
}

export function isFollowUpParams(params: Record<string, unknown>): params is Record<string, unknown> & FollowUpParams {
  return typeof params.followUpOf === 'string' && typeof params.group === 'string'
}

/** The follow-up checks of a diagnostic, by group, the latest last. */
export function followUpResults(
  diagnosticId: string,
  sessions: readonly { id: string; status: FollowUpResult['status']; itemIds: readonly string[]; startedAt: number; config: { params: Record<string, unknown> } }[],
  attempts: readonly Attempt[],
): Map<string, FollowUpResult[]> {
  const out = new Map<string, FollowUpResult[]>()
  const mine = sessions.filter((s) => isFollowUpParams(s.config.params) && s.config.params.followUpOf === diagnosticId)
  if (!mine.length) return out
  const ids = new Set(mine.map((s) => s.id))
  const bySession = new Map<string, Attempt[]>()
  for (const a of attempts) if (ids.has(a.sessionId)) bySession.set(a.sessionId, [...(bySession.get(a.sessionId) ?? []), a])
  for (const s of [...mine].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))) {
    const group = s.config.params.group as string
    const own = bySession.get(s.id) ?? []
    const result: FollowUpResult = {
      sessionId: s.id,
      groupKey: group,
      status: s.status,
      asked: s.itemIds.length,
      answered: own.length,
      correct: own.filter((a) => isCorrect(a)).length,
      at: s.startedAt,
    }
    out.set(group, [...(out.get(group) ?? []), result])
  }
  return out
}
