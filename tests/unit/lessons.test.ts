import { describe, expect, it } from 'vitest'
import { loadRawContent, type RawContent } from '@/content/repository'
import { validateLessons } from '@/content-tools/lessons'
import { computeConceptEvidence } from '@/domain/concepts/evidence'
import { ASSESSABLE_KINDS, RESOURCE_KINDS } from '@/domain/content/knowledge'
import type { Lesson, Segment } from '@/domain/content/lesson'
import { resourceManifest } from '@/domain/content/manifest'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import { lessonProgress, planLesson, remainingMinutes, segmentAttempts, stageOf } from '@/domain/lessons/engine'
import type { Attempt, LearningEvent } from '@/domain/types'
import { DAY, HOUR, makeAttempt, T0, testContent } from '../helpers'

const LESSON = 'hash-tables-and-hashmap'

async function setup() {
  const content = await testContent()
  const lesson = content.lessonById.get(LESSON)!
  const evidence = (attempts: Attempt[], now = T0 + 30 * DAY) => computeConceptEvidence(content.knowledge, attempts, now, {})
  const plan = (attempts: Attempt[], now = T0 + 30 * DAY) => planLesson(lesson, content.knowledgeById, evidence(attempts, now), now)
  const seg = (id: string) => lesson.segments.find((s) => s.id === id)!
  return { content, lesson, evidence, plan, seg }
}

const wrong = { grading: { kind: 'auto' as const, raw: 0, correct: false } }
const guided = (lessonId: string, segmentId: string) => ({ context: { lessonId, segmentId, stage: 'guided' as const } })

describe('concept evidence', () => {
  it('has nothing to say about a concept nobody has answered', async () => {
    const { evidence } = await setup()
    const e = evidence([]).get('java-hashmap')!
    expect(e.byDimension).toEqual({})
    expect(e.objectivesDemonstrated).toEqual([])
    expect(e.itemsMapped).toBeGreaterThan(0)
  })

  it('counts an independent correct answer for the mapped objective and dimensions only', async () => {
    const { evidence } = await setup()
    const e = evidence([makeAttempt({ itemId: 'collections-map-001' })]).get('java-hashmap')!
    expect(e.objectivesDemonstrated).toEqual(['jh-put'])
    expect(e.byDimension.mechanism).toMatchObject({ independent: 1, independentCorrect: 1, distinctItemsCorrect: 1 })
    expect(e.byDimension.recognition?.independentCorrect).toBe(1)
    expect(e.byDimension.application).toBeUndefined()
  })

  it('records guided lesson practice as assisted, never as independent', async () => {
    const { evidence } = await setup()
    const e = evidence([makeAttempt({ itemId: 'collections-map-001', ...guided(LESSON, 'guided-put-steps') })]).get('java-hashmap')!
    expect(e.objectivesDemonstrated).toEqual([])
    expect(e.byDimension.mechanism).toMatchObject({ independent: 0, assisted: 1, independentCorrect: 0 })
  })

  it('does not count a guess, a revealed answer or a repeat within 18 hours as demonstrated', async () => {
    const { evidence } = await setup()
    const guess = evidence([makeAttempt({ itemId: 'collections-map-001', confidence: 'guessed' })]).get('java-hashmap')!
    expect(guess.objectivesDemonstrated).toEqual([])
    const revealed = evidence([makeAttempt({ itemId: 'collections-map-001', revealed: true })]).get('java-hashmap')!
    expect(revealed.objectivesDemonstrated).toEqual([])
    const repeat = evidence([
      makeAttempt({ itemId: 'collections-map-001', answeredAt: T0, ...wrong }),
      makeAttempt({ itemId: 'collections-map-001', answeredAt: T0 + HOUR }),
    ]).get('java-hashmap')!
    expect(repeat.objectivesDemonstrated).toEqual([])
    expect(repeat.byDimension.mechanism).toMatchObject({ independent: 1, assisted: 1 })
  })

  it('flags a confident wrong answer as a misconception signal', async () => {
    const { evidence } = await setup()
    const e = evidence([makeAttempt({ itemId: 'collections-map-002', confidence: 'knew', ...wrong })]).get('java-hashmap')!
    expect(e.byDimension.mechanism?.confidentWrong).toBe(1)
  })

  it('counts recall written before the options only once the learner rated it', async () => {
    const { evidence } = await setup()
    const recall = { text: 'Buckets, rounded up to 1,024.', dontKnow: false, at: T0 - 1000 }
    const unrated = evidence([makeAttempt({ itemId: 'collections-map-007', recall })]).get('java-hashmap')!
    expect(unrated.byDimension.recall).toBeUndefined()
    const rated = evidence([makeAttempt({ itemId: 'collections-map-007', recall: { ...recall, selfRating: 1 } })]).get('java-hashmap')!
    expect(rated.byDimension.recall).toMatchObject({ independent: 1, independentCorrect: 1, selfAssessed: 1 })
    const dontKnow = evidence([makeAttempt({ itemId: 'collections-map-007', recall: { text: '', dontKnow: true, at: T0, selfRating: 1 } })]).get('java-hashmap')!
    expect(dontKnow.byDimension.recall).toMatchObject({ independent: 1, independentCorrect: 0 })
  })

  it('ignores flashcard reviews and attempts in the future', async () => {
    const { evidence } = await setup()
    const e = evidence([
      makeAttempt({ itemId: 'collections-map-001', itemKind: 'flashcard' }),
      makeAttempt({ itemId: 'collections-map-001', answeredAt: T0 + 90 * DAY }),
    ]).get('java-hashmap')!
    expect(e.timeline).toEqual([])
  })
})

describe('lesson plan', () => {
  it('without evidence recommends instruction, and says that no evidence is not a failure', async () => {
    const { plan } = await setup()
    const p = plan([])
    const by = (id: string) => p.segments.find((s) => s.segment.id === id)!
    expect(by('before-you-start').advice).toBe('recommended')
    expect(by('before-you-start').reason).toMatch(/no evidence yet.*not a failure/i)
    expect(by('quick-check').advice).toBe('recommended')
    expect(by('how-it-works')).toMatchObject({ advice: 'recommended', depth: 'foundational' })
    expect(by('trace-put-and-resize').advice).toBe('recommended')
    expect(by('recall-capacity').advice).toBe('checkpoint')
    expect(p.prerequisites.every((x) => x.status === 'no-evidence')).toBe(true)
    expect(p.objectivesDemonstrated).toBe(0)
  })

  it('estimates the minutes left from the recommended steps not yet done', async () => {
    const { lesson, plan } = await setup()
    const p = plan([])
    const perStep = lesson.minutes / lesson.segments.length
    const recommended = p.segments.filter((s) => s.advice !== 'optional')
    expect(remainingMinutes(lesson, p, new Set())).toBe(Math.round(perStep * recommended.length))
    const done = new Set(recommended.slice(0, 2).map((s) => s.segment.id))
    expect(remainingMinutes(lesson, p, done)).toBe(Math.round(perStep * (recommended.length - 2)))
    expect(remainingMinutes(lesson, p, new Set(lesson.segments.map((s) => s.id)))).toBe(0)
  })

  it('tells a wrong prerequisite answer apart from no evidence', async () => {
    const { plan, content } = await setup()
    const item = content.knowledgeById.get('object-equality-hashing')!.assessments[0]!.id
    const p = plan([makeAttempt({ itemId: item, ...wrong })])
    expect(p.prerequisites.find((x) => x.conceptId === 'object-equality-hashing')!.status).toBe('not-yet-demonstrated')
    expect(p.segments[0]!.reason).toMatch(/do not show it yet/)
  })

  it('marks instruction optional and opens the refresher once every objective is shown independently', async () => {
    const { plan } = await setup()
    const ids = ['algorithms-complexity-001', 'collections-map-001', 'collections-map-007', 'collections-map-002', 'kafka-producers-004']
    const p = plan(ids.map((itemId, i) => makeAttempt({ itemId, answeredAt: T0 + i * DAY })))
    expect(p.objectivesDemonstrated).toBe(p.objectivesTotal)
    const by = (id: string) => p.segments.find((s) => s.segment.id === id)!
    expect(by('how-it-works')).toMatchObject({ advice: 'optional', depth: 'refresher' })
    expect(by('trace-put-and-resize').advice).toBe('optional')
    expect(by('guided-put-steps').advice).toBe('optional')
    // Checkpoints stay checkpoints: the lesson still asks for its own independent answers.
    expect(by('apply-mutable-key').advice).toBe('checkpoint')
    expect(p.estimatedMinutes).toBeLessThan(35)
  })

  it('offers the foundational explanation after repeated mistakes', async () => {
    const { plan } = await setup()
    const p = plan([
      makeAttempt({ itemId: 'collections-map-002', answeredAt: T0, ...wrong }),
      makeAttempt({ itemId: 'collections-map-002', answeredAt: T0 + 2 * DAY, ...wrong }),
    ])
    const explanation = p.segments.find((s) => s.segment.id === 'how-it-works')!
    expect(explanation.depth).toBe('foundational')
    expect(explanation.reason).toMatch(/Several answers on .*Java HashMap/i)
  })

  it('records lesson stages only for practice segments', async () => {
    const { seg } = await setup()
    expect(stageOf(seg('guided-put-steps'))).toBe('guided')
    expect(stageOf(seg('recall-capacity'))).toBe('recall')
    expect(stageOf(seg('transfer-partitions'))).toBe('transfer')
    expect(stageOf(seg('how-it-works'))).toBeUndefined()
    expect(stageOf(seg('trace-put-and-resize'))).toBeUndefined()
  })
})

describe('lesson progress', () => {
  const event = (type: LearningEvent['type'], at: number, segmentId?: string): LearningEvent => ({
    id: `e-${type}-${at}`,
    type,
    at,
    lessonId: LESSON,
    ...(segmentId ? { segmentId } : {}),
  })

  it('is derived from events and lesson attempts, and completes only when every checkpoint is answered', async () => {
    const { lesson } = await setup()
    expect(lessonProgress(lesson, [], [])).toMatchObject({ started: false, completed: false })
    const events = [event('lesson-started', T0), event('segment-completed', T0 + 1, 'how-it-works'), event('activity-skipped', T0 + 2, 'bucket-picture')]
    const ctx = (segmentId: string, stage: 'recall' | 'application' | 'transfer') => ({ context: { lessonId: LESSON, segmentId, stage } })
    const partial = lessonProgress(lesson, events, [makeAttempt({ itemId: 'collections-map-007', answeredAt: T0 + HOUR, ...ctx('recall-capacity', 'recall') })])
    expect(partial).toMatchObject({ started: true, startedAt: T0, completed: false, checkpointsAttempted: ['recall-capacity'] })
    expect([...partial.done].sort()).toEqual(['bucket-picture', 'how-it-works', 'recall-capacity'])
    const all = lessonProgress(lesson, events, [
      makeAttempt({ itemId: 'collections-map-007', answeredAt: T0 + HOUR, ...ctx('recall-capacity', 'recall') }),
      makeAttempt({ itemId: 'collections-map-002', answeredAt: T0 + HOUR, ...ctx('apply-mutable-key', 'application') }),
      makeAttempt({ itemId: 'kafka-producers-004', answeredAt: T0 + HOUR, ...ctx('transfer-partitions', 'transfer') }),
    ])
    expect(all.completed).toBe(true)
  })

  it('does not count an answer to the same question outside the lesson', async () => {
    const { lesson } = await setup()
    const p = lessonProgress(lesson, [event('lesson-started', T0)], [makeAttempt({ itemId: 'collections-map-007', answeredAt: T0 + HOUR })])
    expect(p.checkpointsAttempted).toEqual([])
  })

  it('counts an exercise attempt made after the lesson started for an exercise step', async () => {
    const { lesson } = await setup()
    const step: Segment = { id: 'code-it', title: 'Code it', type: 'application', item: { kind: 'exercise', id: 'ex-1' } }
    const exercise = (startedAt: number) => makeAttempt({ itemId: 'ex-1', itemKind: 'exercise', startedAt, answeredAt: startedAt + 1 })
    expect(segmentAttempts(lesson, step, [exercise(T0 - DAY)], T0)).toHaveLength(0)
    expect(segmentAttempts(lesson, step, [exercise(T0 + HOUR)], T0)).toHaveLength(1)
    expect(segmentAttempts(lesson, step, [exercise(T0 + HOUR)], undefined)).toHaveLength(0)
  })
})

describe('lesson validation', () => {
  let base: RawContent | undefined
  async function check(mutate: (lesson: Lesson) => Lesson) {
    base ??= await loadRawContent()
    const original = base.lessons.find((l) => l.id === LESSON)!
    const lesson = mutate(structuredClone(original))
    const out: { level: string; message: string }[] = []
    validateLessons({ ...base, lessons: [lesson], handbook: [] }, (f) => out.push(f))
    return out
  }
  const setSegment = (l: Lesson, id: string, patch: Partial<Segment>) => ({
    ...l,
    segments: l.segments.map((s) => (s.id === id ? ({ ...s, ...patch } as Segment) : s)),
  })

  it('accepts the reference lesson', async () => {
    expect(await check((l) => l)).toEqual([])
  })

  it('rejects a lesson id that is also an item id, since bookmarks and notes share one store', async () => {
    const out = await check((l) => ({ ...l, id: 'collections-map-001' }))
    expect(out.map((f) => f.message)).toContain('the lesson id is also an item id')
  })

  it('rejects unknown objectives and prerequisites', async () => {
    const out = await check((l) => ({ ...l, objectives: [...l.objectives, { concept: 'hash-table', objective: 'nope' }], prerequisites: ['missing-concept'] }))
    expect(out.map((f) => f.message)).toEqual(
      expect.arrayContaining(['objective: concept "hash-table" has no objective "nope"', 'prerequisites: unknown concept "missing-concept"']),
    )
  })

  it('rejects a reading segment as a checkpoint', async () => {
    const out = await check((l) => ({ ...l, completion: { attempt: ['how-it-works'] } }))
    expect(out.some((f) => /only independent stages are checkpoints/.test(f.message))).toBe(true)
  })

  it('rejects independent use of an item practised with support', async () => {
    const out = await check((l) => setSegment(l, 'apply-mutable-key', { item: { kind: 'question', id: 'collections-map-001' } }))
    expect(out.some((f) => /practised with support earlier/.test(f.message))).toBe(true)
  })

  it('rejects a transfer item that is not registered as transfer evidence', async () => {
    const out = await check((l) => {
      const without = setSegment(l, 'apply-mutable-key', { item: { kind: 'question', id: 'java-contracts-001' } })
      return setSegment(without, 'transfer-partitions', { item: { kind: 'question', id: 'collections-map-002' } })
    })
    expect(out.some((f) => /not registered as transfer evidence/.test(f.message))).toBe(true)
  })

  it('rejects guided practice that is not a question, and unknown items', async () => {
    const out = await check((l) => setSegment(l, 'guided-put-steps', { item: { kind: 'exercise', id: 'no-such-exercise' } }))
    expect(out.some((f) => /unknown exercise "no-such-exercise"/.test(f.message))).toBe(true)
  })
})

describe('resource contract', () => {
  it('describes every resource kind, and only assessable kinds can produce evidence', () => {
    for (const kind of RESOURCE_KINDS) {
      const d = RESOURCE_DESCRIPTORS[kind]
      expect(d.kind).toBe(kind)
      if (d.producesEvidence) expect(ASSESSABLE_KINDS).toContain(kind)
    }
    expect(RESOURCE_DESCRIPTORS.flashcard.producesEvidence).toBe(false)
    // Visualizers open like any resource, but running one is never evidence.
    expect(resourceRoute({ kind: 'visualizer', id: 'hash-tables' })).toBe('/visualizers/hash-tables')
    expect(RESOURCE_DESCRIPTORS.visualizer.producesEvidence).toBe(false)
  })

  it('routes to the existing players', () => {
    expect(resourceRoute({ kind: 'question', id: 'q1' })).toBe('/question/q1')
    expect(resourceRoute({ kind: 'primer', id: 'algorithms/core-structures' })).toBe('/modules/algorithms')
    expect(resourceRoute({ kind: 'worked-example', id: `${LESSON}/trace-put-and-resize` })).toBe(`/lessons/${LESSON}?segment=trace-put-and-resize`)
    expect(resourceRoute({ kind: 'design', id: 'd1' })).toBe('/lab/d1')
  })
})

describe('resource manifest (Part 5 contract)', () => {
  it('declares objectives, levels, duration and prerequisites for a lesson, without evidence', async () => {
    const { content, lesson } = await setup()
    const m = resourceManifest({ kind: 'lesson', id: LESSON }, content.knowledge, content.lessons)
    expect(m.minutes).toBe(lesson.minutes)
    expect(m.producesEvidence).toBe(false)
    expect(m.concepts.flatMap((c) => c.objectives).length).toBe(lesson.objectives.length)
    expect(m.levels.length).toBeGreaterThan(0)
    // Prerequisites never include a concept the lesson itself teaches.
    for (const p of m.prerequisites) expect(m.concepts.map((c) => c.concept)).not.toContain(p)
  })

  it('declares the objectives a question gives evidence for, and its assessment mode', async () => {
    const { content } = await setup()
    const m = resourceManifest({ kind: 'question', id: 'collections-map-001' }, content.knowledge, content.lessons)
    expect(m.concepts.find((c) => c.concept === 'java-hashmap')?.objectives.length).toBeGreaterThan(0)
    expect(m).toMatchObject({ producesEvidence: true, assessment: 'mixed' })
    expect(m.versions.length).toBeGreaterThan(0)
  })

  it("carries a worked example's assumptions and gives it no objectives to claim", async () => {
    const { content } = await setup()
    const m = resourceManifest({ kind: 'worked-example', id: `${LESSON}/trace-put-and-resize` }, content.knowledge, content.lessons)
    expect(m.assumptions.length).toBeGreaterThan(0)
    expect(m.concepts.every((c) => c.objectives.length === 0)).toBe(true)
    expect(m.producesEvidence).toBe(false)
  })

  it('gives every mapped item at least one concept and one level', async () => {
    const { content } = await setup()
    for (const c of content.knowledge)
      for (const a of c.assessments) {
        const m = resourceManifest({ kind: a.kind, id: a.id }, content.knowledge, content.lessons)
        expect(m.levels.length, `${a.kind}:${a.id}`).toBeGreaterThan(0)
        expect(m.producesEvidence).toBe(true)
      }
  })
})
