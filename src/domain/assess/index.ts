/**
 * Assessment strategies, one per interaction.
 *
 * `assess` is deterministic and never looks at free text. Open questions are
 * scored from the rubric criteria the learner ticks after reading the
 * reference answer.
 */
import type { Interaction, Question, QuestionOf, RubricCriterion } from '@/domain/content/schema'
import type { Response } from '@/domain/types'

export interface Assessment {
  /** Correctness between 0 and 1. */
  raw: number
  /** Fully correct. Always false for self-assessed answers. */
  correct: boolean
  kind: 'auto' | 'self'
}

type ResponseOf<I extends Interaction> = Extract<Response, { interaction: I }>

interface Strategy<I extends Interaction> {
  empty(question: QuestionOf<I>): ResponseOf<I>
  isAnswered(question: QuestionOf<I>, response: ResponseOf<I>): boolean
  assess(question: QuestionOf<I>, response: ResponseOf<I>): Assessment
}

const auto = (raw: number): Assessment => {
  const clamped = Math.max(0, Math.min(1, raw))
  return { raw: clamped, correct: clamped === 1, kind: 'auto' }
}

export function rubricFraction(rubric: readonly RubricCriterion[], ticked: Record<string, boolean> | undefined): number {
  const total = rubric.reduce((sum, c) => sum + c.weight, 0)
  if (!total) return 0
  const earned = rubric.reduce((sum, c) => sum + (ticked?.[c.id] ? c.weight : 0), 0)
  return earned / total
}

/** Share of item pairs that are in the right relative order. */
export function concordance(order: readonly string[], correct: readonly string[]): number {
  const position = new Map(order.map((id, index) => [id, index]))
  let pairs = 0
  let agree = 0
  for (let i = 0; i < correct.length; i++) {
    for (let j = i + 1; j < correct.length; j++) {
      pairs++
      const a = position.get(correct[i]!)
      const b = position.get(correct[j]!)
      if (a !== undefined && b !== undefined && a < b) agree++
    }
  }
  return pairs ? agree / pairs : 0
}

export function numericCredit(value: number, expected: number, fullWithinPct: number, partialWithinFactor?: number): number {
  if (!Number.isFinite(value)) return 0
  const tolerance = Math.abs(expected) * (fullWithinPct / 100)
  if (Math.abs(value - expected) <= tolerance + 1e-9) return 1
  if (partialWithinFactor && partialWithinFactor > 1 && expected !== 0 && Math.sign(value) === Math.sign(expected)) {
    const ratio = Math.abs(value) / Math.abs(expected)
    if (ratio >= 1 / partialWithinFactor && ratio <= partialWithinFactor) return 0.5
  }
  return 0
}

const strategies: { [I in Interaction]: Strategy<I> } = {
  single: {
    empty: () => ({ interaction: 'single', choice: null }),
    isAnswered: (_q, r) => r.choice !== null,
    assess: (q, r) => auto(r.choice === q.answer ? 1 : 0),
  },
  multi: {
    empty: () => ({ interaction: 'multi', choices: [] }),
    isAnswered: (_q, r) => r.choices.length > 0,
    assess: (q, r) => {
      const correct = new Set(q.answer)
      const truePositives = r.choices.filter((c) => correct.has(c)).length
      const falsePositives = r.choices.length - truePositives
      return auto((truePositives - falsePositives) / correct.size)
    },
  },
  boolean: {
    empty: () => ({ interaction: 'boolean', value: null }),
    isAnswered: (_q, r) => r.value !== null,
    assess: (q, r) => auto(r.value === q.answer ? 1 : 0),
  },
  'fill-blanks': {
    empty: () => ({ interaction: 'fill-blanks', values: {} }),
    isAnswered: (q, r) => q.blanks.every((b) => Boolean(r.values[b.id])),
    assess: (q, r) => auto(q.blanks.filter((b) => r.values[b.id] === b.answer).length / q.blanks.length),
  },
  matching: {
    empty: () => ({ interaction: 'matching', pairs: {} }),
    isAnswered: (q, r) => q.left.every((l) => Boolean(r.pairs[l.id])),
    assess: (q, r) => auto(q.left.filter((l) => r.pairs[l.id] === q.pairs[l.id]).length / q.left.length),
  },
  ordering: {
    empty: (q) => ({ interaction: 'ordering', order: q.items.map((i) => i.id) }),
    isAnswered: (q, r) => r.order.length === q.items.length,
    assess: (q, r) => auto(concordance(r.order, q.order)),
  },
  'line-select': {
    empty: () => ({ interaction: 'line-select', lines: [] }),
    isAnswered: (_q, r) => r.lines.length > 0,
    assess: (q, r) => {
      const correct = new Set(q.answer)
      const truePositives = r.lines.filter((l) => correct.has(l)).length
      const falsePositives = r.lines.length - truePositives
      return auto((truePositives - falsePositives) / correct.size)
    },
  },
  numeric: {
    empty: () => ({ interaction: 'numeric', value: null }),
    isAnswered: (_q, r) => r.value !== null && Number.isFinite(r.value),
    assess: (q, r) => auto(r.value === null ? 0 : numericCredit(r.value, q.expected, q.fullWithinPct, q.partialWithinFactor)),
  },
  open: {
    empty: () => ({ interaction: 'open', text: '' }),
    isAnswered: (_q, r) => r.text.trim().length > 0,
    assess: (q, r) => {
      const main = rubricFraction(q.rubric, r.rubric)
      const answeredFollowUps = Object.keys(r.followUps ?? {}).filter((k) => (r.followUps?.[k] ?? '').trim())
      if (!answeredFollowUps.length) return { raw: main, correct: false, kind: 'self' }
      const followUpScores = answeredFollowUps.map((key) => {
        const followUp = q.followUps[Number(key)]
        if (!followUp) return 0
        const ticked = followUp.keyPoints.filter((_, i) => r.followUpPoints?.[`${key}:${i}`]).length
        return ticked / followUp.keyPoints.length
      })
      const followUps = followUpScores.reduce((a, b) => a + b, 0) / followUpScores.length
      return { raw: 0.6 * main + 0.4 * followUps, correct: false, kind: 'self' }
    },
  },
}

function strategyFor(question: Question): Strategy<Interaction> {
  return strategies[question.interaction] as unknown as Strategy<Interaction>
}

export function emptyResponse(question: Question): Response {
  return strategyFor(question).empty(question as never)
}

export function isAnswered(question: Question, response: Response | undefined): boolean {
  if (!response || response.interaction !== question.interaction) return false
  return strategyFor(question).isAnswered(question as never, response as never)
}

export function assess(question: Question, response: Response | undefined): Assessment {
  if (!response || response.interaction !== question.interaction) {
    return { raw: 0, correct: false, kind: question.interaction === 'open' ? 'self' : 'auto' }
  }
  return strategyFor(question).assess(question as never, response as never)
}
