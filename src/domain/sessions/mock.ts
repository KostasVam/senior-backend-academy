/**
 * Mock technical interview.
 *
 * A session is a sequence of blocks. Each block is an open question followed
 * by its follow-up chain, which gets harder. Nothing is graded during the
 * interview: reference answers and rubrics appear only after the learner has
 * finished, and the learner then assesses each answer against its rubric.
 *
 * Follow-ups escalate in a fixed order. The application cannot judge a spoken
 * or written answer, so it does not pretend to adapt to its quality.
 */
import { moduleDef } from '@/content/curriculum'
import type { ItemHistory } from '@/domain/analytics/selectors'
import { DAY_MS, MOCK } from '@/domain/constants'
import { DIFFICULTIES, type ModuleId, type Question, type QuestionOf } from '@/domain/content/schema'
import type { MasteryReport } from '@/domain/mastery'
import type { Rng } from '@/domain/rng'

export type MockDuration = (typeof MOCK.durations)[number]
export type BlockRole = 'warm-up' | 'deep-dive' | 'design' | 'behavioural'

export interface MockBlock {
  itemId: string
  role: BlockRole
  /** Planned time for the main question and its follow-ups. */
  budgetSeconds: number
  followUps: number
}

export interface MockPlan {
  blocks: MockBlock[]
  durationSeconds: number
}

type Open = QuestionOf<'open'>

function blockBudget(q: Open): { budgetSeconds: number; followUps: number } {
  const followUps = Math.min(MOCK.maxFollowUps, q.followUps.length)
  return { budgetSeconds: q.estimatedSeconds + followUps * MOCK.secondsPerFollowUp, followUps }
}

/** A block's time at one follow-up, the least that fitToBudget can trim it to. */
function minimumBudget(q: Open): number {
  return q.estimatedSeconds + Math.min(1, q.followUps.length) * MOCK.secondsPerFollowUp
}

function weightedPick(candidates: readonly Open[], weightOf: (q: Open) => number, rng: Rng): Open | undefined {
  const total = candidates.reduce((sum, q) => sum + weightOf(q), 0)
  if (!candidates.length) return undefined
  if (total <= 0) return rng.pick(candidates)
  let roll = rng.next() * total
  for (const q of candidates) {
    roll -= weightOf(q)
    if (roll <= 0) return q
  }
  return candidates[candidates.length - 1]
}

/**
 * Shrinks a plan that overruns the interview length: first fewer follow-ups (never
 * below one per question, latest questions first), then fewer deep-dives from the end.
 */
function fitToBudget(blocks: MockBlock[], totalSeconds: number): void {
  const total = () => blocks.reduce((sum, b) => sum + b.budgetSeconds, 0)
  while (total() > totalSeconds) {
    const block = [...blocks].reverse().find((b) => b.followUps > 1)
    if (!block) break
    block.followUps -= 1
    block.budgetSeconds -= MOCK.secondsPerFollowUp
  }
  while (total() > totalSeconds) {
    const index = blocks.findLastIndex((b) => b.role === 'deep-dive')
    if (index < 0 || blocks.length <= 2) break
    blocks.splice(index, 1)
  }
}

export function buildMock(
  questions: readonly Question[],
  history: ReadonlyMap<string, ItemHistory>,
  mastery: MasteryReport,
  minutes: MockDuration,
  rng: Rng,
  now: number,
  options: { modules?: ModuleId[] | undefined } = {},
): MockPlan {
  const open = questions.filter((q): q is Open => q.interaction === 'open' && (!options.modules?.length || options.modules.includes(q.module)))
  const recentlyUsed = (q: Open) => {
    const last = history.get(q.id)?.attempts.findLast((a) => a.attempt.mode === 'mock')
    return last !== undefined && now - last.attempt.answeredAt < MOCK.avoidRecentDays * DAY_MS
  }
  const fresh = open.filter((q) => !recentlyUsed(q))
  const pool = fresh.length >= (MOCK.blocksByDuration[minutes] ?? 4) ? fresh : open
  const need = (q: Open) => moduleDef(q.module).weight * (1.05 - (mastery.modules.get(q.module)?.mastery ?? 0))
  const rank = (q: Open) => DIFFICULTIES.indexOf(q.difficulty)

  const totalSeconds = minutes * 60
  const blocks: MockBlock[] = []
  const usedModules = new Set<ModuleId>()
  const used = new Set<string>()
  let planned = 0

  const add = (q: Open | undefined, role: BlockRole): boolean => {
    if (!q) return false
    const budget = blockBudget(q)
    blocks.push({ itemId: q.id, role, ...budget })
    used.add(q.id)
    usedModules.add(q.module)
    planned += budget.budgetSeconds
    return true
  }
  const technical = pool.filter((q) => q.module !== 'leadership' && q.module !== 'system-design')
  const available = (list: readonly Open[]) => list.filter((q) => !used.has(q.id) && !usedModules.has(q.module))

  // Fixed blocks first, so that time pressure removes deep-dives rather than these.
  // Warm-up and behavioural questions should leave room for deep-dives: prefer ones that take at most a third of the time.
  const short = (list: readonly Open[]) => {
    const fitting = list.filter((q) => minimumBudget(q) <= totalSeconds / 3)
    return fitting.length ? fitting : list
  }
  const behavioural = weightedPick(short(pool.filter((q) => q.module === 'leadership')), need, rng)
  const design = minutes >= 45 ? weightedPick(pool.filter((q) => q.module === 'system-design' || q.format === 'case-study').filter((q) => q.module !== 'leadership'), need, rng) : undefined

  const warmUps = available(technical).filter((q) => rank(q) <= 1)
  add(weightedPick(short(warmUps.length ? warmUps : available(technical)), need, rng), 'warm-up')

  const target = MOCK.blocksByDuration[minutes] ?? 4
  const deepDiveSlots = Math.max(0, target - 1 - (behavioural ? 1 : 0) - (design ? 1 : 0))
  for (let i = 0; i < deepDiveSlots; i++) {
    // Prefer questions that still fit in the time left; a long question is skipped rather than overrunning.
    const minimum = minimumBudget
    const plannedMinimum = blocks.reduce((sum, b) => sum + minimum(pool.find((x) => x.id === b.itemId)!), 0)
    const reservedMinimum = [behavioural, design].filter((x): x is Open => Boolean(x)).reduce((sum, x) => sum + minimum(x), 0)
    const fits = (q: Open) => plannedMinimum + reservedMinimum + minimum(q) <= totalSeconds
    const open = available(technical).filter(fits)
    const candidates = open.filter((q) => rank(q) >= 2)
    const next = weightedPick(candidates.length ? candidates : open, need, rng)
    if (!next) break
    add(next, 'deep-dive')
  }
  // Deep-dives get harder as the interview goes on.
  const warm = blocks.filter((b) => b.role === 'warm-up')
  const deep = blocks
    .filter((b) => b.role === 'deep-dive')
    .sort((a, b) => rank(pool.find((q) => q.id === a.itemId)!) - rank(pool.find((q) => q.id === b.itemId)!))
  blocks.length = 0
  blocks.push(...warm, ...deep)
  if (design && !used.has(design.id)) add(design, 'design')
  if (behavioural && !used.has(behavioural.id)) add(behavioural, 'behavioural')

  fitToBudget(blocks, totalSeconds)
  return { blocks, durationSeconds: totalSeconds }
}
