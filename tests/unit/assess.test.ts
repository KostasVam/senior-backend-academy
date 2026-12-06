import { describe, expect, it } from 'vitest'
import { assess, concordance, emptyResponse, isAnswered, numericCredit, rubricFraction } from '@/domain/assess'
import type { Question, QuestionOf } from '@/domain/content/schema'
import type { Response } from '@/domain/types'
import { testContent } from '../helpers'

/** The response a learner who knows the answer would give. */
function keyedResponse(q: Question): Response {
  switch (q.interaction) {
    case 'single':
      return { interaction: 'single', choice: q.answer }
    case 'multi':
      return { interaction: 'multi', choices: [...q.answer] }
    case 'boolean':
      return { interaction: 'boolean', value: q.answer }
    case 'fill-blanks':
      return { interaction: 'fill-blanks', values: Object.fromEntries(q.blanks.map((b) => [b.id, b.answer])) }
    case 'matching':
      return { interaction: 'matching', pairs: { ...q.pairs } }
    case 'ordering':
      return { interaction: 'ordering', order: [...q.order] }
    case 'line-select':
      return { interaction: 'line-select', lines: [...q.answer] }
    case 'numeric':
      return { interaction: 'numeric', value: q.expected }
    case 'open':
      return { interaction: 'open', text: 'answer', rubric: Object.fromEntries(q.rubric.map((c) => [c.id, true])) }
  }
}

/** A plausible wrong response. */
function wrongResponse(q: Question): Response | null {
  switch (q.interaction) {
    case 'single':
      return { interaction: 'single', choice: q.options.find((o) => o.id !== q.answer)!.id }
    case 'multi': {
      const wrong = q.options.find((o) => !q.answer.includes(o.id))
      return wrong ? { interaction: 'multi', choices: [wrong.id] } : null
    }
    case 'boolean':
      return { interaction: 'boolean', value: !q.answer }
    case 'fill-blanks':
      return { interaction: 'fill-blanks', values: Object.fromEntries(q.blanks.map((b) => [b.id, b.options.find((o) => o.id !== b.answer)!.id])) }
    case 'matching': {
      const rights = q.right.map((r) => r.id)
      // Rotate the right-hand ids so no left item keeps its correct partner where possible.
      const pairs = Object.fromEntries(q.left.map((l) => [l.id, rights.find((r) => r !== q.pairs[l.id]) ?? rights[0]!]))
      return { interaction: 'matching', pairs }
    }
    case 'ordering':
      return { interaction: 'ordering', order: [...q.order].reverse() }
    case 'line-select': {
      const lines = q.snippet.code.split('\n').length
      const wrong = Array.from({ length: lines }, (_, i) => i + 1).find((n) => !q.answer.includes(n))
      return wrong ? { interaction: 'line-select', lines: [wrong] } : null
    }
    case 'numeric':
      return { interaction: 'numeric', value: q.expected === 0 ? 1e9 : q.expected * 100 }
    case 'open':
      return null
  }
}

describe('every question in the bank', async () => {
  const content = await testContent()

  it('has at least 200 questions', () => {
    expect(content.questions.length).toBeGreaterThanOrEqual(200)
  })

  it.each(content.questions.map((q) => [q.id, q] as const))('%s: the keyed answer earns full credit and a wrong one does not', (_id, q) => {
    const right = assess(q, keyedResponse(q))
    expect(right.raw).toBe(1)
    expect(right.kind).toBe(q.interaction === 'open' ? 'self' : 'auto')
    if (q.interaction !== 'open') expect(right.correct).toBe(true)
    const wrong = wrongResponse(q)
    if (wrong) expect(assess(q, wrong).raw).toBeLessThan(1)
    expect(isAnswered(q, emptyResponse(q))).toBe(q.interaction === 'ordering')
  })
})

describe('partial credit', () => {
  it('multi choice subtracts wrong picks', async () => {
    const q = (await testContent()).questions.find((x): x is QuestionOf<'multi'> => x.interaction === 'multi' && x.answer.length >= 2)!
    const oneRight = assess(q, { interaction: 'multi', choices: [q.answer[0]!] })
    expect(oneRight.raw).toBeCloseTo(1 / q.answer.length)
    const wrong = q.options.find((o) => !q.answer.includes(o.id))
    if (wrong) expect(assess(q, { interaction: 'multi', choices: [q.answer[0]!, wrong.id] }).raw).toBe(0)
  })

  it('concordance counts pairs in the right relative order', () => {
    expect(concordance(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1)
    expect(concordance(['c', 'b', 'a'], ['a', 'b', 'c'])).toBe(0)
    expect(concordance(['b', 'a', 'c'], ['a', 'b', 'c'])).toBeCloseTo(2 / 3)
  })

  it('numeric answers get full credit inside the tolerance and half credit inside the factor', () => {
    expect(numericCredit(105, 100, 10)).toBe(1)
    expect(numericCredit(110, 100, 10)).toBe(1)
    expect(numericCredit(150, 100, 10, 2)).toBe(0.5)
    expect(numericCredit(50, 100, 10, 2)).toBe(0.5)
    expect(numericCredit(49, 100, 10, 2)).toBe(0)
    expect(numericCredit(-100, 100, 10, 2)).toBe(0)
    expect(numericCredit(Number.NaN, 100, 10)).toBe(0)
  })

  it('rubric fraction is weighted', () => {
    const rubric = [
      { id: 'a', text: 'A', weight: 3 },
      { id: 'b', text: 'B', weight: 1 },
    ] as never
    expect(rubricFraction(rubric, { a: true })).toBe(0.75)
    expect(rubricFraction(rubric, undefined)).toBe(0)
  })

  it('open answers blend the main rubric with answered follow-ups', async () => {
    const q = (await testContent()).questions.find((x): x is QuestionOf<'open'> => x.interaction === 'open')!
    const allMain = Object.fromEntries(q.rubric.map((c) => [c.id, true]))
    const result = assess(q, { interaction: 'open', text: 'x', rubric: allMain, followUps: { '0': 'some answer' }, followUpPoints: {} })
    expect(result.raw).toBeCloseTo(0.6)
    expect(result.correct).toBe(false)
  })

  it('a response for a different interaction scores nothing', async () => {
    const q = (await testContent()).questions.find((x) => x.interaction === 'single')!
    expect(assess(q, { interaction: 'boolean', value: true }).raw).toBe(0)
  })
})
