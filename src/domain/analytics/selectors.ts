/** Pure statistics over the attempt history. Everything here is derived, nothing is stored. */
import { CONFIDENCE_FACTOR, DAY_MS } from '@/domain/constants'
import { DIFFICULTIES, MODULE_IDS, type Difficulty, type ModuleId } from '@/domain/content/schema'
import { attemptScore, classifyAttempts, effectiveConfidence, isCorrect, type ClassifiedAttempt } from '@/domain/scoring'
import type { Attempt, Confidence } from '@/domain/types'
import { classifyEvidence, isConfidentMistake, type EvidenceFact, type EvidenceOptions } from '@/domain/evidence/classify'

export interface Tally {
  attempts: number
  correct: number
  /** correct / attempts, or null when there are no attempts. */
  accuracy: number | null
}

function tally(list: readonly Attempt[]): Tally {
  const correct = list.filter(isCorrect).length
  return { attempts: list.length, correct, accuracy: list.length ? correct / list.length : null }
}

export interface ItemHistory {
  itemId: string
  attempts: ClassifiedAttempt[]
  last: Attempt
  lastIndependent: Attempt | undefined
  lastCorrect: boolean
  everAttempted: true
  /** The last attempt classified for evidence (evidence/classify.ts), repeat window included. */
  lastFact: EvidenceFact
  /** The last attempt that is independent for evidence: no hint, guidance, starters or repeat. */
  lastIndependentFact: EvidenceFact | undefined
}

/**
 * Attempts per item. `attempts`, `lastIndependent` and `lastCorrect` follow the practice rules
 * (scoring.ts), used by mastery and review scheduling; `lastFact` and `lastIndependentFact`
 * follow the evidence rules, used wherever a step or a mistake is judged (Part 9A review).
 */
export function historyByItem(attempts: readonly Attempt[], options: EvidenceOptions): Map<string, ItemHistory> {
  const map = new Map<string, ItemHistory>()
  const facts = new Map(classifyEvidence(attempts, options).map((f) => [f.attempt.id, f]))
  for (const entry of classifyAttempts(attempts)) {
    const fact = facts.get(entry.attempt.id)!
    const existing = map.get(entry.attempt.itemId)
    if (existing) {
      existing.attempts.push(entry)
      existing.last = entry.attempt
      existing.lastCorrect = isCorrect(entry.attempt)
      existing.lastFact = fact
      if (entry.independent) existing.lastIndependent = entry.attempt
      if (fact.independent) existing.lastIndependentFact = fact
    } else {
      map.set(entry.attempt.itemId, {
        itemId: entry.attempt.itemId,
        attempts: [entry],
        last: entry.attempt,
        lastIndependent: entry.independent ? entry.attempt : undefined,
        lastCorrect: isCorrect(entry.attempt),
        everAttempted: true,
        lastFact: fact,
        lastIndependentFact: fact.independent ? fact : undefined,
      })
    }
  }
  return map
}

export interface CalibrationRow {
  confidence: Confidence
  attempts: number
  correct: number
  accuracy: number | null
}

/**
 * Confidence against correctness, on automatically graded answers whose answer was not
 * revealed. Confidence is chosen before feedback. "I don't know" followed by a correct answer
 * is a guess. This is a separate outcome from correctness: it shows how well confidence
 * predicts results, reported apart from correctness.
 */
export interface ConfidenceOutcomes {
  confidentCorrect: number
  /** Sure and wrong: the clearest sign of a misconception, and the first thing to revisit. */
  confidentWrong: number
  uncertainCorrect: number
  uncertainWrong: number
  guessedCorrect: number
  guessedWrong: number
  /** "I don't know" with a wrong or empty answer: an honest gap, not a misconception. */
  didNotKnow: number
}

export interface AnalyticsSummary {
  total: Tally
  /** First attempt ever made on each item. */
  firstAttempt: Tally
  /** Every later attempt. */
  repeatAttempt: Tally
  /** Later attempts made at least 18 hours after the previous feedback: retention, not short-term memory. */
  independentRepeat: Tally
  byModule: Record<ModuleId, Tally>
  byDifficulty: Record<Difficulty, Tally>
  /** Automatic questions only: how often each stated confidence was right. */
  calibration: CalibrationRow[]
  confidenceOutcomes: ConfidenceOutcomes
  /** Confident and wrong: the most valuable items to revisit. */
  misconceptions: number
  correctGuesses: number
  uniqueItems: number
  totalActiveMs: number
  medianActiveMs: number | null
  hintsUsed: number
  attemptsWithHints: number
  selfAssessedAttempts: number
  studyDays: number
  /** Consecutive study days ending today or yesterday. */
  currentStreakDays: number
}

function dayKey(timestamp: number): number {
  const d = new Date(timestamp)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function summarize(attempts: readonly Attempt[], now: number, options: EvidenceOptions): AnalyticsSummary {
  const graded = attempts.filter((a) => a.itemKind !== 'flashcard')
  const classified = classifyAttempts(graded)
  const first = classified.filter((c) => c.first).map((c) => c.attempt)
  const repeat = classified.filter((c) => !c.first).map((c) => c.attempt)
  const independentRepeat = classified.filter((c) => !c.first && c.independent).map((c) => c.attempt)

  const byModule = Object.fromEntries(MODULE_IDS.map((m) => [m, tally(graded.filter((a) => a.module === m))])) as Record<ModuleId, Tally>
  const byDifficulty = Object.fromEntries(DIFFICULTIES.map((d) => [d, tally(graded.filter((a) => a.difficulty === d))])) as Record<Difficulty, Tally>

  const auto = graded.filter((a) => a.grading.kind === 'auto' && !a.revealed)
  const calibration = (Object.keys(CONFIDENCE_FACTOR) as Confidence[]).map((confidence): CalibrationRow => {
    const list = auto.filter((a) => a.confidence === confidence)
    const correct = list.filter((a) => a.grading.correct).length
    return { confidence, attempts: list.length, correct, accuracy: list.length ? correct / list.length : null }
  })

  const confidenceOutcomes: ConfidenceOutcomes = {
    confidentCorrect: 0,
    confidentWrong: 0,
    uncertainCorrect: 0,
    uncertainWrong: 0,
    guessedCorrect: 0,
    guessedWrong: 0,
    didNotKnow: 0,
  }
  for (const a of auto) {
    const right = a.grading.correct
    switch (effectiveConfidence(a)) {
      case 'knew':
        confidenceOutcomes[right ? 'confidentCorrect' : 'confidentWrong']++
        break
      case 'uncertain':
        confidenceOutcomes[right ? 'uncertainCorrect' : 'uncertainWrong']++
        break
      case 'guessed':
        confidenceOutcomes[right ? 'guessedCorrect' : 'guessedWrong']++
        break
      case 'did-not-know':
        confidenceOutcomes.didNotKnow++
    }
  }

  const times = graded.map((a) => a.activeMs).filter((ms) => ms > 0).sort((a, b) => a - b)
  const days = [...new Set(attempts.map((a) => dayKey(a.answeredAt)))].sort((a, b) => a - b)
  let streak = 0
  const today = dayKey(now)
  let cursor = days.includes(today) ? today : today - DAY_MS
  while (days.includes(cursor)) {
    streak++
    cursor = dayKey(cursor - DAY_MS / 2)
  }

  return {
    total: tally(graded),
    firstAttempt: tally(first),
    repeatAttempt: tally(repeat),
    independentRepeat: tally(independentRepeat),
    byModule,
    byDifficulty,
    calibration,
    confidenceOutcomes,
    misconceptions: classifyEvidence(graded, options).filter(isConfidentMistake).length,
    correctGuesses: auto.filter((a) => effectiveConfidence(a) === 'guessed' && a.grading.correct).length,
    uniqueItems: new Set(graded.map((a) => a.itemId)).size,
    totalActiveMs: graded.reduce((sum, a) => sum + a.activeMs, 0),
    medianActiveMs: times.length ? times[Math.floor(times.length / 2)]! : null,
    hintsUsed: graded.reduce((sum, a) => sum + a.hintsUsed, 0),
    attemptsWithHints: graded.filter((a) => a.hintsUsed > 0).length,
    selfAssessedAttempts: graded.filter((a) => a.grading.kind === 'self').length,
    studyDays: days.length,
    currentStreakDays: streak,
  }
}

/** An item with independent confident mistakes (`isConfidentMistake`, domain/evidence/classify.ts). */
export interface ConfidentMistakeItem {
  itemId: string
  module: ModuleId
  subtopic: string
  /** Independent confident wrong answers on the item. */
  count: number
  lastAt: number
  /**
   * The latest independent answer on the item came later and is correct. Independent means no
   * hint, no guided practice and not within 18 hours of feedback on the item, so reading the
   * explanation and answering again at once never resolves a mistake.
   */
  resolvedSince: boolean
}

/**
 * Items with confident mistakes, from independent attempts up to `now`, by the one definition of
 * a confident mistake that every view uses. Repeats within 18 hours and assisted answers do not
 * count, so a concept's `confidentWrong` is the sum over its items.
 */
export function confidentMistakesByItem(attempts: readonly Attempt[], now: number, options: EvidenceOptions): ConfidentMistakeItem[] {
  const items = new Map<string, ConfidentMistakeItem>()
  const latest = new Map<string, { at: number; correct: boolean }>()
  for (const fact of classifyEvidence(attempts.filter((a) => a.answeredAt <= now && a.itemKind !== 'flashcard'), options)) {
    const { attempt, independent } = fact
    if (!independent) continue
    latest.set(attempt.itemId, { at: attempt.answeredAt, correct: fact.correct })
    if (!isConfidentMistake(fact)) continue
    const x = items.get(attempt.itemId)
    if (x) {
      x.count++
      x.lastAt = Math.max(x.lastAt, attempt.answeredAt)
    } else
      items.set(attempt.itemId, {
        itemId: attempt.itemId,
        module: attempt.module,
        subtopic: attempt.subtopic,
        count: 1,
        lastAt: attempt.answeredAt,
        resolvedSince: false,
      })
  }
  for (const x of items.values()) {
    const last = latest.get(x.itemId)!
    x.resolvedSince = last.at > x.lastAt && last.correct
  }
  return [...items.values()]
}

export interface WeekPoint {
  /** Start of the week (Monday, local time). */
  weekStart: number
  attempts: number
  accuracy: number | null
  /** Mean attempt score, which accounts for confidence and hints. */
  meanScore: number | null
}

export function weeklyTrend(attempts: readonly Attempt[], now: number, weeks = 8): WeekPoint[] {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7)) // Monday
  const points: WeekPoint[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const from = new Date(start)
    from.setDate(from.getDate() - 7 * i)
    const to = new Date(from)
    to.setDate(to.getDate() + 7)
    const list = attempts.filter((a) => a.itemKind !== 'flashcard' && a.answeredAt >= from.getTime() && a.answeredAt < to.getTime())
    points.push({
      weekStart: from.getTime(),
      attempts: list.length,
      accuracy: list.length ? list.filter(isCorrect).length / list.length : null,
      meanScore: list.length ? list.reduce((sum, a) => sum + attemptScore(a), 0) / list.length : null,
    })
  }
  return points
}
