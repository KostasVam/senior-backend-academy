import { beforeAll, describe, expect, it } from 'vitest'
import type { ContentIndex } from '@/content/repository'
import { openAnswerPrompt } from '@/domain/aiPrompt'
import type { QuestionOf } from '@/domain/content/schema'
import { derive } from '@/domain/replay'
import { buildRoadmap, roadmapByModule } from '@/domain/roadmap'
import { HOUR, makeAttempt, T0, testContent } from '../helpers'

let content: ContentIndex
beforeAll(async () => {
  content = await testContent()
})

const attemptOn = (id: string, correct: boolean, confidence: 'knew' | 'uncertain' = 'knew') => {
  const q = content.questionById.get(id)!
  return makeAttempt({ itemId: id, itemRev: q.rev, module: q.module, subtopic: q.subtopic, difficulty: q.difficulty, confidence, grading: { kind: 'auto', raw: correct ? 1 : 0, correct } })
}

describe('learning roadmap', () => {
  it('has one step per subtopic with questions, all at "learn" before any answer', () => {
    const steps = buildRoadmap(content, derive(content, [], undefined, T0), T0)
    expect(steps).toHaveLength(content.questionsBySubtopic.size)
    expect(new Set(steps.map((s) => s.stage))).toEqual(new Set(['learn']))
    // Default order: the most important modules for the track first.
    expect(steps[0]!.priority).toBeGreaterThanOrEqual(steps.at(-1)!.priority)
    expect(steps.every((s) => s.reading.length > 0 && s.reading.length <= 5)).toBe(true)
  })

  it('puts a subtopic with a mistake first and leads its reading with the sources of the missed question', () => {
    const missed = content.questions.find((q) => q.module === 'leadership' && q.interaction !== 'open')!
    const right = content.questions.find((q) => q.module === 'kafka' && q.interaction !== 'open')!
    const derived = derive(content, [attemptOn(missed.id, false), attemptOn(right.id, true)], undefined, T0 + HOUR)
    const steps = buildRoadmap(content, derived, T0 + HOUR)
    const first = steps[0]!
    expect(first).toMatchObject({ module: missed.module, subtopic: missed.subtopic, stage: 'fix' })
    expect(first.mistakes).toEqual([expect.objectContaining({ itemId: missed.id, confidentWrong: true })])
    expect(first.reason).toContain('with full confidence')
    const missedSources = new Set(missed.references.map((r) => r.url ?? r.title))
    expect(missedSources.has(first.reading[0]!.reference.url ?? first.reading[0]!.reference.title)).toBe(true)
    expect(first.reading[0]!.fromMistakes).toBe(1)

    const answered = steps.find((s) => s.module === right.module && s.subtopic === right.subtopic)!
    expect(answered.stage).toBe('strengthen')
    expect(answered.mistakes).toEqual([])
    // Stages never interleave: every fix step precedes every learn step, and so on.
    const order = steps.map((s) => ['fix', 'learn', 'strengthen', 'maintain'].indexOf(s.stage))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('a wrong answer without confidence is a mistake but not a confident one', () => {
    const q = content.questions.find((x) => x.interaction !== 'open')!
    const steps = buildRoadmap(content, derive(content, [attemptOn(q.id, false, 'uncertain')], undefined, T0 + HOUR), T0 + HOUR)
    expect(steps[0]!.mistakes[0]).toMatchObject({ itemId: q.id, confidentWrong: false })
  })

  it('groups the same steps by module in curriculum order', () => {
    const steps = buildRoadmap(content, derive(content, [], undefined, T0), T0)
    const groups = roadmapByModule(steps)
    expect(groups.flatMap((g) => g.steps)).toHaveLength(steps.length)
    expect(groups[0]!.module).toBe('java-jvm')
  })
})

describe('AI review request', () => {
  it('contains the question, rubric, reference and the answer, and only answered follow-ups', () => {
    const q = content.questions.find((x): x is QuestionOf<'open'> => x.interaction === 'open')!
    const text = openAnswerPrompt(q, '  My answer here.  ', { '0': 'Follow-up answer' })
    expect(text).toContain(q.prompt)
    expect(text).toContain(q.rubric[0]!.text)
    expect(text).toContain(q.modelAnswer)
    expect(text).toContain('## My answer\nMy answer here.')
    expect(text).toContain(q.followUps[0]!.prompt)
    expect(text).toContain('Follow-up answer')
    if (q.followUps[1]) expect(text).not.toContain(q.followUps[1].prompt)
  })
})
