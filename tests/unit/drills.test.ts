import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { historyByItem } from '@/domain/analytics/selectors'
import { DRILLS, drillStatus, pickDrillQuestions } from '@/domain/drills'
import { ESTIMATION_KINDS, generateEstimation, gradeEstimate, human, parseEstimate } from '@/domain/estimation'
import { createRng } from '@/domain/rng'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

describe('estimation generator', () => {
  it('produces every kind with a positive answer and worked steps', () => {
    const rng = createRng('kinds')
    const seen = new Set<string>()
    for (let i = 0; i < 400; i++) {
      const p = generateEstimation(rng)
      seen.add(p.kind)
      expect(p.answer, p.kind).toBeGreaterThan(0)
      expect(Number.isFinite(p.answer), p.kind).toBe(true)
      expect(p.steps.length, p.kind).toBeGreaterThanOrEqual(2)
      expect(`${p.prompt} ${p.steps.join(' ')}`, p.kind).not.toMatch(/NaN|undefined|Infinity/)
    }
    expect([...seen].sort()).toEqual([...ESTIMATION_KINDS].sort())
  })

  it('is reproducible from its seed and avoids repeating the previous kind', () => {
    expect(generateEstimation(createRng('a'))).toEqual(generateEstimation(createRng('a')))
    const rng = createRng('b')
    let previous = generateEstimation(rng)
    for (let i = 0; i < 50; i++) {
      const next = generateEstimation(rng, previous.kind)
      expect(next.kind).not.toBe(previous.kind)
      previous = next
    }
  })

  it('computes the peak rate it describes', () => {
    const rng = createRng('check')
    let p = generateEstimation(rng)
    while (p.kind !== 'peak-qps') p = generateEstimation(rng)
    const [dau, actions, peak] = [/has ([\d.]+) million/.exec(p.prompt)![1], /makes (\d+) requests/.exec(p.prompt)![1], /at (\d+) times/.exec(p.prompt)![1]].map(Number) as [number, number, number]
    expect(p.answer).toBeCloseTo((dau * 1e6 * actions * peak) / 86_400, 6)
  })

  it('grades by ratio: within 10%, within a factor of two, or off', () => {
    expect(gradeEstimate(1050, 1000)).toBe('right')
    expect(gradeEstimate(910, 1000)).toBe('right')
    expect(gradeEstimate(1900, 1000)).toBe('close')
    expect(gradeEstimate(520, 1000)).toBe('close')
    expect(gradeEstimate(2100, 1000)).toBe('off')
    expect(gradeEstimate(100, 1000)).toBe('off')
    expect(gradeEstimate(NaN, 1000)).toBe('off')
  })

  it('reads numbers with separators and suffixes', () => {
    expect(parseEstimate('1,200')).toBe(1200)
    expect(parseEstimate('12k')).toBe(12_000)
    expect(parseEstimate('3.5 M')).toBe(3_500_000)
    expect(parseEstimate('.5')).toBe(0.5)
    expect(parseEstimate('2b')).toBe(2e9)
    expect(parseEstimate('about 5')).toBeNaN()
    expect(parseEstimate('1.2.3')).toBeNaN()
    expect(parseEstimate('')).toBeNaN()
  })

  it('writes large numbers the way they are spoken', () => {
    expect(human(200)).toBe('200')
    expect(human(1157.4)).toBe('1157')
    expect(human(12_000)).toBe('12 thousand')
    expect(human(2_500_000)).toBe('2.5 million')
    expect(human(100_000_000)).toBe('100 million')
    expect(human(0.3)).toBe('0.3')
    expect(human(43.2)).toBe('43.2')
  })
})

describe('skill drills', () => {
  let content: ContentIndex
  beforeAll(async () => {
    content = await testContent()
  })

  it('every drill but the tagged ones has questions, and counts add up', () => {
    const status = drillStatus(content.questions, new Map())
    expect(status.length).toBeGreaterThanOrEqual(DRILLS.length - 1)
    for (const s of status) {
      expect(s.total).toBeGreaterThan(0)
      expect(s).toMatchObject({ attempted: 0, correct: 0 })
    }
  })

  it('takes unattempted questions first, then wrong ones, then the least recently seen', () => {
    const drill = DRILLS.find((d) => d.id === 'predict')!
    const members = content.questions.filter((q) => drill.match(q))
    const attempt = (i: number, correct: boolean, at: number) => {
      const q = members[i]!
      return makeAttempt({ itemId: q.id, itemRev: q.rev, module: q.module, subtopic: q.subtopic, answeredAt: at, grading: { kind: 'auto', raw: correct ? 1 : 0, correct } })
    }
    // Everything attempted and right, except: one never attempted, one wrong, and one right long ago.
    const attempts = members.slice(3).map((_, i) => attempt(i + 3, true, T0 + 10 * DAY))
    attempts.push(attempt(1, false, T0 + 10 * DAY), attempt(2, true, T0))
    const history = historyByItem(attempts, {})
    const picked = pickDrillQuestions(drill, content.questions, history, 3, createRng('pick'))
    expect(picked).toEqual([members[0]!.id, members[1]!.id, members[2]!.id])
    const status = drillStatus(content.questions, history).find((s) => s.drill.id === 'predict')!
    expect(status).toMatchObject({ total: members.length, attempted: members.length - 1, correct: members.length - 2 })
  })
})
