import { describe, expect, it } from 'vitest'
import { CONFIDENCE_FACTOR, HINT_FLOOR, SELF_ASSESSMENT_CAP, SRS } from '@/domain/constants'
import { attemptScore, classifyAttempts, effectiveConfidence, hintFactor, isCorrect } from '@/domain/scoring'
import { applyReview, gradeAttempt, isDue, replayReviews, studyDayStart } from '@/domain/srs'
import { DAY, HOUR, makeAttempt, T0 } from '../helpers'

describe('attempt score', () => {
  it('applies the confidence factor to automatic answers', () => {
    expect(attemptScore(makeAttempt({ itemId: 'q', confidence: 'knew' }))).toBe(1)
    expect(attemptScore(makeAttempt({ itemId: 'q', confidence: 'uncertain' }))).toBe(CONFIDENCE_FACTOR.uncertain)
    expect(attemptScore(makeAttempt({ itemId: 'q', confidence: 'guessed' }))).toBe(0.25)
  })

  it('treats "I did not know" followed by a correct answer as a guess', () => {
    const a = makeAttempt({ itemId: 'q', confidence: 'did-not-know' })
    expect(effectiveConfidence(a)).toBe('guessed')
    expect(attemptScore(a)).toBe(CONFIDENCE_FACTOR.guessed)
  })

  it('reduces the score per hint down to a floor', () => {
    expect(hintFactor(0)).toBe(1)
    expect(hintFactor(1)).toBe(0.75)
    expect(hintFactor(10)).toBe(HINT_FLOOR)
  })

  it('caps self-assessed answers and passes blended scores through', () => {
    expect(attemptScore(makeAttempt({ itemId: 'q', grading: { kind: 'self', raw: 1, correct: false } }))).toBe(SELF_ASSESSMENT_CAP)
    expect(attemptScore(makeAttempt({ itemId: 'q', grading: { kind: 'blended', raw: 0.7, correct: false } }))).toBe(0.7)
  })

  it('gives nothing for a revealed answer', () => {
    expect(attemptScore(makeAttempt({ itemId: 'q', revealed: true }))).toBe(0)
    expect(isCorrect(makeAttempt({ itemId: 'q', revealed: true }))).toBe(false)
  })
})

describe('independence', () => {
  it('marks attempts within 18 hours of feedback on the same item as repeats', () => {
    const first = makeAttempt({ itemId: 'q', answeredAt: T0 })
    const soon = makeAttempt({ itemId: 'q', answeredAt: T0 + 2 * HOUR })
    // The repeat at +2 h also showed feedback, so the 18-hour window restarts from it.
    const later = makeAttempt({ itemId: 'q', answeredAt: T0 + 21 * HOUR })
    const other = makeAttempt({ itemId: 'r', answeredAt: T0 + HOUR })
    const classified = new Map(classifyAttempts([later, soon, other, first]).map((c) => [c.attempt.id, c]))
    expect(classified.get(first.id)).toMatchObject({ first: true, independent: true })
    expect(classified.get(soon.id)).toMatchObject({ first: false, independent: false })
    expect(classified.get(later.id)).toMatchObject({ first: false, independent: true })
    expect(classified.get(other.id)).toMatchObject({ first: true, independent: true })
  })
})

describe('review grades', () => {
  it('treats a confident wrong answer as the worst outcome', () => {
    expect(gradeAttempt(makeAttempt({ itemId: 'q', confidence: 'knew', grading: { kind: 'auto', raw: 0, correct: false } }))).toBe(0)
    expect(gradeAttempt(makeAttempt({ itemId: 'q', confidence: 'uncertain', grading: { kind: 'auto', raw: 0, correct: false } }))).toBe(1)
  })

  it('treats a correct guess as grade 2 and a confident correct answer as 5', () => {
    expect(gradeAttempt(makeAttempt({ itemId: 'q', confidence: 'guessed' }))).toBe(2)
    expect(gradeAttempt(makeAttempt({ itemId: 'q', confidence: 'knew' }))).toBe(5)
    expect(gradeAttempt(makeAttempt({ itemId: 'q', confidence: 'knew', hintsUsed: 1 }))).toBe(3)
  })

  it('reads flashcard grades directly', () => {
    expect(gradeAttempt(makeAttempt({ itemId: 'fc', itemKind: 'flashcard', response: { grade: 4 } }))).toBe(4)
  })
})

describe('spaced repetition schedule', () => {
  it('spaces successful reviews 1 day, 3 days, then by ease', () => {
    let s = applyReview(undefined, 'q', 5, T0)
    expect(s.intervalDays).toBe(SRS.firstIntervalDays)
    s = applyReview(s, 'q', 5, s.dueAt)
    expect(s.intervalDays).toBe(SRS.secondIntervalDays)
    s = applyReview(s, 'q', 5, s.dueAt)
    expect(s.intervalDays).toBeGreaterThanOrEqual(7)
    expect(s.intervalDays).toBeLessThanOrEqual(10)
  })

  it('resets a failed item to one day and counts the lapse', () => {
    let s = applyReview(undefined, 'q', 5, T0)
    s = applyReview(s, 'q', 5, s.dueAt)
    s = applyReview(s, 'q', 0, s.dueAt)
    expect(s.intervalDays).toBe(SRS.lapseIntervalDays)
    expect(s.reps).toBe(0)
    expect(s.lapses).toBe(1)
  })

  it('brings a correct guess back in two days', () => {
    const s = applyReview(undefined, 'q', 2, T0)
    expect(s.intervalDays).toBe(SRS.guessIntervalDays)
  })

  it('does not lengthen the interval for a success long before the due date', () => {
    let s = applyReview(undefined, 'q', 5, T0)
    s = applyReview(s, 'q', 5, s.dueAt)
    const early = applyReview(s, 'q', 5, s.lastAt + HOUR)
    expect(early.intervalDays).toBe(s.intervalDays)
  })

  it('never exceeds the maximum interval and respects an interview date', () => {
    let s = applyReview(undefined, 'q', 5, T0)
    for (let i = 0; i < 12; i++) s = applyReview(s, 'q', 5, s.dueAt)
    expect(s.intervalDays).toBeLessThanOrEqual(SRS.maxIntervalDays)
    const capped = applyReview(s, 'q', 5, s.dueAt, { interviewAt: s.dueAt + 10 * DAY })
    expect(capped.intervalDays).toBeLessThanOrEqual(5)
  })

  it('schedules due dates at the 04:00 study-day boundary', () => {
    const s = applyReview(undefined, 'q', 5, T0)
    expect(s.dueAt).toBe(studyDayStart(T0) + DAY)
    expect(isDue(s, s.dueAt)).toBe(true)
    expect(isDue(s, s.dueAt - 1)).toBe(false)
  })

  it('replays only independent attempts', () => {
    const first = makeAttempt({ itemId: 'q', answeredAt: T0, confidence: 'knew' })
    const repeat = makeAttempt({ itemId: 'q', answeredAt: T0 + HOUR, confidence: 'knew', grading: { kind: 'auto', raw: 0, correct: false } })
    const state = replayReviews([first, repeat]).get('q')!
    expect(state.lapses).toBe(0)
    expect(state.lastAt).toBe(T0)
  })
})
