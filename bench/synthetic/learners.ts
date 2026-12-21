/**
 * Part 9B (P9B.2): seeded synthetic learner histories over any curriculum, the real one included.
 *
 * Ten distributions cover the shapes that stress different parts of the engine: a long
 * backlog of due reviews, repeated wrong answers, heavy guided practice, long absences and so
 * on. Histories are generated, never copied: no private learner data is used anywhere.
 */
import type { MetaIndex } from '@/content/repository'
import type { Attempt, Confidence, LearningEvent, StudyMode } from '@/domain/types'
import { rng, seedOf, type Rng } from './rng'

export const DISTRIBUTIONS = [
  'new',
  'casual',
  'consistent',
  'returning-experienced',
  'backlog',
  'uneven',
  'misconceptions',
  'retries',
  'guided-heavy',
  'long-absence',
] as const
export type Distribution = (typeof DISTRIBUTIONS)[number]

const DAY = 86_400_000

interface Shape {
  /** Days of history, ending at `now`. */
  span: number
  /** Probability that a given day has activity. */
  activeDays: number
  correct: number
  /** Share of attempts on items already answered. */
  repeat: number
  hints: number
  guided: number
  /** Quiet days at the end of the history. */
  absence: number
  /** Number of modules the learner sticks to (0: all). */
  modules: number
  confident: number
}

const SHAPES: Record<Distribution, Shape> = {
  new: { span: 5, activeDays: 1, correct: 0.55, repeat: 0.1, hints: 0.2, guided: 0.2, absence: 0, modules: 2, confident: 0.5 },
  casual: { span: 200, activeDays: 0.25, correct: 0.6, repeat: 0.25, hints: 0.1, guided: 0.1, absence: 0, modules: 0, confident: 0.5 },
  consistent: { span: 365, activeDays: 0.9, correct: 0.78, repeat: 0.45, hints: 0.05, guided: 0.05, absence: 0, modules: 0, confident: 0.7 },
  'returning-experienced': { span: 700, activeDays: 0.6, correct: 0.88, repeat: 0.3, hints: 0.02, guided: 0.02, absence: 0, modules: 0, confident: 0.85 },
  backlog: { span: 400, activeDays: 0.8, correct: 0.75, repeat: 0.2, hints: 0.05, guided: 0.05, absence: 60, modules: 0, confident: 0.7 },
  uneven: { span: 300, activeDays: 0.7, correct: 0.7, repeat: 0.35, hints: 0.05, guided: 0.05, absence: 0, modules: 3, confident: 0.6 },
  misconceptions: { span: 250, activeDays: 0.7, correct: 0.4, repeat: 0.4, hints: 0.05, guided: 0.05, absence: 0, modules: 0, confident: 0.9 },
  retries: { span: 150, activeDays: 0.8, correct: 0.65, repeat: 0.85, hints: 0.1, guided: 0.05, absence: 0, modules: 0, confident: 0.5 },
  'guided-heavy': { span: 200, activeDays: 0.7, correct: 0.8, repeat: 0.3, hints: 0.4, guided: 0.6, absence: 0, modules: 0, confident: 0.6 },
  'long-absence': { span: 500, activeDays: 0.7, correct: 0.72, repeat: 0.3, hints: 0.05, guided: 0.05, absence: 180, modules: 0, confident: 0.6 },
}

export interface History {
  attempts: Attempt[]
  events: LearningEvent[]
}

const CONFIDENT: Confidence[] = ['knew', 'knew', 'uncertain']
const UNSURE: Confidence[] = ['uncertain', 'guessed', 'did-not-know']
const MODES: StudyMode[] = ['practice', 'practice', 'practice', 'weakness', 'mock', 'diagnostic']

/**
 * A history of `n` attempts (and the lesson events around guided practice) ending before `now`.
 * The same (content, distribution, n, now, seed) always gives the same history.
 */
export function syntheticHistory(content: MetaIndex, distribution: Distribution, n: number, now: number, seed = seedOf(`learner:${distribution}`)): History {
  const shape = SHAPES[distribution]
  const r = rng(seed)
  const pool = poolFor(content, shape, r)
  const end = now - shape.absence * DAY
  const start = end - shape.span * DAY
  const days: number[] = []
  for (let d = 0; d < shape.span; d++) if (r.chance(shape.activeDays)) days.push(start + d * DAY)
  if (!days.length) days.push(start)
  const perDay = Math.max(1, Math.ceil(n / days.length))
  const attempts: Attempt[] = []
  const events: LearningEvent[] = []
  const seen: (typeof pool)[number][] = []
  const seenIds = new Set<string>()
  const lessons = content.lessons
  let session = 0
  for (const day of days) {
    if (attempts.length >= n) break
    session++
    const count = Math.min(perDay, n - attempts.length)
    let at = day + 9 * 3_600_000 + r.int(8 * 3_600_000)
    const mode = r.pick(MODES)
    for (let k = 0; k < count; k++) {
      const item = seen.length && r.chance(shape.repeat) ? r.pick(seen) : r.pick(pool)
      if (!seenIds.has(item.id) && seen.length < 20_000) {
        seenIds.add(item.id)
        seen.push(item)
      }
      const correct = r.chance(shape.correct)
      const guided = r.chance(shape.guided) && lessons.length > 0
      const lesson = guided ? r.pick(lessons) : undefined
      const confidence = correct ? (r.chance(shape.confident) ? r.pick(CONFIDENT) : r.pick(UNSURE)) : distribution === 'misconceptions' ? 'knew' : r.pick(UNSURE)
      const activeMs = 20_000 + r.int(180_000)
      at += activeMs + r.int(30_000)
      if (lesson && r.chance(0.3)) events.push({ id: `ev-${events.length}`, type: 'lesson-started', at: at - activeMs - 1000, lessonId: lesson.id })
      attempts.push({
        id: `syn-a-${distribution}-${attempts.length}`,
        itemId: item.id,
        itemKind: item.kind,
        itemRev: item.rev,
        module: item.module,
        subtopic: item.subtopic,
        difficulty: item.difficulty,
        sessionId: `syn-s-${session}`,
        mode: item.kind === 'exercise' ? 'code' : mode,
        startedAt: at - activeMs,
        answeredAt: at,
        feedbackAt: at,
        activeMs,
        response: null,
        grading: item.open ? { kind: 'self', raw: correct ? 0.85 : 0.3, correct: false } : { kind: 'auto', raw: correct ? 1 : 0, correct },
        confidence,
        hintsUsed: r.chance(shape.hints) ? 1 : 0,
        revealed: false,
        ...(lesson
          ? { context: { lessonId: lesson.id, segmentId: lesson.segments[0]?.id ?? 's', stage: r.chance(0.7) ? ('guided' as const) : ('recall' as const) } }
          : {}),
      })
    }
  }
  return { attempts, events }
}

interface PoolItem {
  id: string
  kind: 'question' | 'exercise'
  rev: number
  module: Attempt['module']
  subtopic: string
  difficulty: Attempt['difficulty']
  open: boolean
}

function poolFor(content: MetaIndex, shape: Shape, r: Rng): PoolItem[] {
  let questions = content.questions
  if (shape.modules > 0) {
    const modules = [...new Set(questions.map((q) => q.module))]
    const keep = new Set<string>()
    while (keep.size < Math.min(shape.modules, modules.length)) keep.add(r.pick(modules))
    questions = questions.filter((q) => keep.has(q.module))
  }
  const pool: PoolItem[] = questions.map((q) => ({ id: q.id, kind: 'question', rev: q.rev, module: q.module, subtopic: q.subtopic, difficulty: q.difficulty, open: q.interaction === 'open' }))
  for (const e of content.exercises) if (r.chance(0.5)) pool.push({ id: e.id, kind: 'exercise', rev: e.rev, module: e.module, subtopic: e.subtopic, difficulty: e.difficulty, open: false })
  return pool
}
