/**
 * The start-up metadata (virtual:content-meta) is generated from the content at build time.
 * These tests check that it is exactly the projection of the content as it is now, and that
 * everything derived at start-up from it equals what the full content gives: the learner must
 * never see different progress because item bodies have not been loaded yet.
 */
import { describe, expect, it } from 'vitest'
import generated from 'virtual:content-meta'
import { metaOf } from '@/app/store'
import { buildSearchIndex } from '@/app/search'
import { projectMeta } from '@/content/meta'
import { buildIndex, loadMeta, loadSmallContent } from '@/content/repository'
import { planForDay } from '@/domain/plan/daily'
import { derive } from '@/domain/replay'
import { createRng } from '@/domain/rng'
import { recommend } from '@/domain/sessions/recommend'
import { GOAL_BY_ID, GOALS } from '@/content/goals'
import { DEFAULT_PLAN_SETTINGS, type Attempt } from '@/domain/types'
import { DAY, makeAttempt, T0, testContent } from '../helpers'

/** A deterministic history over real items: questions, designs, incidents and exercises, some on old revisions. */
async function history(): Promise<Attempt[]> {
  const content = await testContent()
  const rng = createRng('content-meta')
  const items = [
    ...rng.shuffle(content.questions).slice(0, 300).map((q) => ({ id: q.id, kind: 'question' as const, rev: q.rev, module: q.module, subtopic: q.subtopic, difficulty: q.difficulty })),
    ...content.designs.slice(0, 4).map((d) => ({ id: d.id, kind: 'design' as const, rev: d.rev, module: 'system-design' as const, subtopic: 'full-designs', difficulty: d.difficulty })),
    ...content.incidents.slice(0, 4).map((i) => ({ id: i.id, kind: 'incident' as const, rev: i.rev, module: i.module, subtopic: i.subtopic, difficulty: i.difficulty })),
    ...content.exercises.slice(0, 4).map((e) => ({ id: e.id, kind: 'exercise' as const, rev: e.rev, module: e.module, subtopic: e.subtopic, difficulty: e.difficulty })),
  ]
  const attempts: Attempt[] = []
  for (let n = 0; n < 900; n++) {
    const item = items[Math.floor(rng.next() * items.length)]!
    const correct = rng.next() < 0.65
    attempts.push(
      makeAttempt({
        itemId: item.id,
        itemKind: item.kind,
        // One answer in twenty is on an older revision and must not count.
        itemRev: n % 20 === 0 ? item.rev + 1 : item.rev,
        module: item.module,
        subtopic: item.subtopic,
        difficulty: item.difficulty,
        answeredAt: T0 - 60 * DAY + n * 5_000_000,
        grading: { kind: 'auto', raw: correct ? 1 : 0, correct },
        confidence: (['knew', 'uncertain', 'guessed'] as const)[n % 3]!,
      }),
    )
  }
  return attempts
}

describe('start-up metadata', () => {
  it('is generated from the content as it is now', async () => {
    const content = await testContent()
    expect(generated).toEqual(projectMeta(content))
  })

  it('agrees with the full content on ids, revisions and classification', async () => {
    const content = await testContent()
    const meta = await loadMeta()
    expect(meta.questions.map((q) => [q.id, q.rev, q.module, q.subtopic, q.difficulty, q.interaction])).toEqual(
      content.questions.map((q) => [q.id, q.rev, q.module, q.subtopic, q.difficulty, q.interaction]),
    )
    for (const kind of ['designs', 'incidents', 'exercises', 'lessons'] as const) {
      expect(meta[kind].map((x) => [x.id, 'rev' in x ? x.rev : 0])).toEqual(content[kind].map((x) => [x.id, 'rev' in x ? x.rev : 0]))
    }
    expect(meta.primers.map((p) => `${p.module}/${p.subtopic}`)).toEqual(content.primers.map((p) => `${p.module}/${p.subtopic}`))
    expect(meta.designs.filter((d) => d.studio).map((d) => d.id)).toEqual(content.designs.filter((d) => d.studio).map((d) => d.id))
    expect(meta.incidents.filter((i) => i.lab).map((i) => i.id)).toEqual(content.incidents.filter((i) => i.lab).map((i) => i.id))
    // The small kinds are the very same objects in both levels.
    const small = await loadSmallContent()
    expect(small.knowledge).toEqual(content.knowledge)
    expect(small.paths).toEqual(content.paths)
  })

  it('is much smaller than the content it describes', async () => {
    const content = await testContent()
    const metaSize = JSON.stringify(generated).length
    const fullSize = JSON.stringify({ q: content.questions, d: content.designs, i: content.incidents, e: content.exercises, l: content.lessons, p: content.primers }).length
    expect(metaSize).toBeLessThan(fullSize / 8)
  })

  it('derives exactly the same progress as the full content', async () => {
    const content = await testContent()
    const meta = metaOf(content)
    const attempts = await history()
    const now = T0
    const fromFull = derive(content, attempts, '2026-04-15', now)
    const fromMeta = derive(meta, attempts, '2026-04-15', now)
    expect(fromMeta.catalog).toEqual(fromFull.catalog)
    expect(fromMeta.attempts).toEqual(fromFull.attempts)
    expect([...fromMeta.reviews]).toEqual([...fromFull.reviews])
    expect([...fromMeta.mastery.subtopics]).toEqual([...fromFull.mastery.subtopics])
    expect([...fromMeta.mastery.modules]).toEqual([...fromFull.mastery.modules])
    expect(fromMeta.summary).toEqual(fromFull.summary)
    expect(fromMeta.weaknesses).toEqual(fromFull.weaknesses)
    expect([...fromMeta.conceptEvidence]).toEqual([...fromFull.conceptEvidence])
    // Old revisions are excluded in both.
    expect(fromMeta.attempts.length).toBeLessThan(attempts.length)
  })

  it('gives the same recommendation and daily plan as the full content', async () => {
    const content = await testContent()
    const meta = buildIndex({ ...(await loadSmallContent()), ...generated })
    const attempts = await history()
    const now = T0
    const run = (index: typeof meta) => {
      const d = derive(index, attempts, undefined, now)
      return {
        next: recommend({ attempts: d.attempts, reviews: d.reviews, weaknesses: d.weaknesses, mastery: d.mastery, track: index.tracks[0], now }),
        plan: planForDay({
          content: index,
          attempts,
          events: [],
          settings: { ...DEFAULT_PLAN_SETTINGS, goalId: GOALS[0]!.id },
          goal: GOAL_BY_ID.get(GOALS[0]!.id),
          interviewDate: undefined,
          dailyReviewCap: 30,
          dayStart: now,
        }),
      }
    }
    expect(run(meta)).toEqual(run(content))
  })

  it('finds items by title, id and concept from start-up, and adds their text once loaded', async () => {
    const content = await testContent()
    const meta = metaOf(content)
    const light = buildSearchIndex(meta)
    const full = buildSearchIndex(meta, content)
    expect(light.map((e) => [e.id, e.title, e.kind, e.to])).toEqual(full.map((e) => [e.id, e.title, e.kind, e.to]))
    const q = content.questions[0]!
    expect(full.find((e) => e.id === q.id)!.body_lc.length).toBeGreaterThan(light.find((e) => e.id === q.id)!.body_lc.length)
  })
})
