/**
 * Part 9B (P9B.8): every recommendation leads somewhere. Each concept action and each daily plan
 * activity, for ten synthetic learners on the real curriculum, points to content that exists
 * and to a page that opens. And the one intended change to concept actions in Part 9B (AI-047):
 * an objective only a Code Lab exercise assesses now also points to that exercise.
 */
import { describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import type { MetaIndex } from '@/content/repository'
import { resourceRoute } from '@/domain/content/resources'
import { conceptActions, type ConceptActionTarget, type ConceptContext } from '@/domain/concepts/next'
import { planForDay, type PlanTarget } from '@/domain/plan/daily'
import { derive } from '@/domain/replay'
import { DEFAULT_PLAN_SETTINGS } from '@/domain/types'
import * as frozenNext from './engine/frozen/next'
import { DISTRIBUTIONS, syntheticHistory } from '../../bench/synthetic/learners'
import { testContent } from '../helpers'

const NOW = Date.UTC(2026, 11, 1, 12)

function opens(content: MetaIndex, t: PlanTarget | ConceptActionTarget): string | undefined {
  switch (t.kind) {
    case 'lesson':
      return content.lessonById.has(t.lessonId) ? undefined : `lesson ${t.lessonId}`
    case 'primer':
      return content.primerBySubtopic.has(t.id) && resourceRoute({ kind: 'primer', id: t.id }) ? undefined : `primer ${t.id}`
    case 'practice':
      return t.itemIds.length && t.itemIds.every((id) => content.questionById.has(id)) ? undefined : `practice ${t.itemIds.join(',')}`
    case 'test-out':
      return t.conceptIds.every((id) => content.knowledgeById.has(id)) ? undefined : `test-out ${t.conceptIds.join(',')}`
    case 'concept':
      return content.knowledgeById.has(t.conceptId) ? undefined : `concept ${t.conceptId}`
    case 'exercise':
      return content.exerciseById.has(t.id) && resourceRoute({ kind: 'exercise', id: t.id }) ? undefined : `exercise ${t.id}`
    case 'resource':
      return resourceRoute(t.ref) ? undefined : `resource ${t.ref.kind}:${t.ref.id}`
    case 'project':
      return content.projectById.has(t.projectId) ? undefined : `project ${t.projectId}`
    default:
      return undefined
  }
}

describe('recommendation audit', async () => {
  const content = await testContent()
  const exerciseIds = new Set(content.exerciseById.keys())

  it('every concept action and plan activity of ten learners opens existing content', () => {
    const dead: string[] = []
    let seen = 0
    for (const distribution of DISTRIBUTIONS) {
      const { attempts, events } = syntheticHistory(content, distribution, 600, NOW, 11)
      const derived = derive(content, attempts, undefined, NOW)
      const ctx: ConceptContext = {
        concepts: content.knowledgeById,
        evidence: derived.conceptEvidence,
        lessons: content.lessons,
        questionIds: new Set(content.questionById.keys()),
        exerciseIds,
        attempts: derived.attempts,
        events,
        now: NOW,
      }
      for (const c of content.knowledge)
        for (const a of conceptActions(c, ctx)) {
          seen++
          const why = opens(content, a.target)
          if (why) dead.push(`${distribution} ${c.id} ${a.rule}: ${why}`)
        }
      for (const minutes of [15, 30, 60, 90]) {
        const p = planForDay({
          content,
          attempts,
          events,
          settings: { ...DEFAULT_PLAN_SETTINGS, minutes, goalId: 'java-backend' },
          goal: GOAL_BY_ID.get('java-backend'),
          interviewDate: undefined,
          dailyReviewCap: 30,
          dayStart: NOW,
        })
        for (const a of [...p.activities, ...p.extra]) {
          seen++
          const why = opens(content, a.target)
          if (why) dead.push(`${distribution} plan ${minutes}: ${why}`)
        }
      }
    }
    expect(dead).toEqual([])
    expect(seen).toBeGreaterThan(1000)
  })

  it('AI-047: an exercise-only objective points to its exercise; otherwise the actions are those of Part 9A', () => {
    let withExercise = 0
    for (const distribution of DISTRIBUTIONS) {
      const { attempts, events } = syntheticHistory(content, distribution, 400, NOW, 5)
      const derived = derive(content, attempts, undefined, NOW)
      const ctx: ConceptContext = {
        concepts: content.knowledgeById,
        evidence: derived.conceptEvidence,
        lessons: content.lessons,
        questionIds: new Set(content.questionById.keys()),
        attempts: derived.attempts,
        events,
        now: NOW,
      }
      for (const c of content.knowledge) {
        const now = conceptActions(c, { ...ctx, exerciseIds })
        const exercise = now.filter((a) => a.target.kind === 'exercise')
        withExercise += exercise.length
        for (const a of exercise) {
          expect(a.rule).toBe('objectives-open')
          const target = a.target as { id: string }
          expect(c.assessments.some((m) => m.kind === 'exercise' && m.id === target.id)).toBe(true)
        }
        expect(now.filter((a) => a.target.kind !== 'exercise')).toEqual(frozenNext.conceptActions(c, ctx))
      }
    }
    // The curriculum has objectives that only an exercise assesses (Part 9A, P9A.13).
    expect(withExercise).toBeGreaterThan(0)
  })
})
