/**
 * Part 8.3 (P8.3.7): the cost of checking the largest proposal and of planning a day with a plan.
 * Bounds are generous (CI machines vary); the measured numbers are printed for the report.
 */
import { describe, expect, it } from 'vitest'
import { GOAL_BY_ID } from '@/content/goals'
import { planForDay } from '@/domain/plan/daily'
import { studyDayStart } from '@/domain/srs'
import { adoptProposal } from '@/domain/studyPlan/adopt'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { MAX_ACTIVITIES, type Proposal } from '@/domain/studyPlan/schema'
import { validateProposal, validateProposalText } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, DEFAULT_SETTINGS } from '@/domain/types'
import { makeAttempt, testContent } from '../helpers'

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
function time(fn: () => unknown, runs = 7): number {
  fn()
  const out: number[] = []
  for (let i = 0; i < runs; i++) {
    const t = performance.now()
    fn()
    out.push(performance.now() - t)
  }
  return median(out)
}

describe('study plan performance', () => {
  it('checks a 60-activity proposal and plans a day with it quickly', async () => {
    const content = await testContent()
    const NOW = new Date(2026, 11, 13, 10).getTime()
    const questions = content.questions.slice(0, MAX_ACTIVITIES * 2).map((q) => q.id)
    const proposal: Proposal = {
      format: 'sba-study-plan-proposal',
      schemaVersion: 1,
      metadata: { proposalId: 'perf', createdAt: '2026-12-13T09:00:00Z' },
      intent: { title: 'Sixty activities', objective: 'Measure', focusConcepts: [] },
      time: { startDate: '2026-12-14', days: 14, studyDays: ['mon', 'tue', 'wed', 'thu', 'fri'], minutesPerDay: 120 },
      activities: Array.from({ length: MAX_ACTIVITIES }, (_, i) => ({
        id: `a${i + 1}`,
        questions: [questions[2 * i]!, questions[2 * i + 1]!],
        purpose: 'practise' as const,
        minutes: 10,
        order: i + 1,
        required: i % 3 !== 0,
        ...(i > 0 ? { prerequisites: [`a${i}`] } : {}),
      })),
    }
    // A history of 2,400 answers, as in the start-up measurements.
    const attempts = Array.from({ length: 2400 }, (_, i) =>
      makeAttempt({
        id: `h${i}`,
        itemId: content.questions[i % content.questions.length]!.id,
        answeredAt: NOW - (i + 1) * 600_000,
      }),
    )
    const settings = { ...DEFAULT_SETTINGS, plan: { ...DEFAULT_PLAN_SETTINGS, minutes: 120, goalId: 'java-backend' } }
    const facts = learnerFacts({ content, attempts, events: [], settings, now: NOW })
    const ctx = { content, facts, goalIds: new Set(GOAL_BY_ID.keys()) }
    const text = JSON.stringify(proposal)
    const result = validateProposalText(text, ctx)
    expect(result.errors).toEqual([])

    const factsMs = time(() => learnerFacts({ content, attempts, events: [], settings, now: NOW }), 3)
    const validateMs = time(() => validateProposalText(text, ctx))
    const studyPlan = adoptProposal(validateProposal(proposal, ctx), { id: 'p', now: NOW })
    const day = {
      content,
      attempts,
      events: [],
      settings: settings.plan,
      goal: GOAL_BY_ID.get('java-backend'),
      interviewDate: undefined,
      dailyReviewCap: 30,
      dayStart: studyDayStart(new Date(2026, 11, 15, 10).getTime()),
    }
    const withoutMs = time(() => planForDay(day), 5)
    const withMs = time(() => planForDay({ ...day, studyPlan }), 5)
    console.info(
      `study plan perf: facts ${factsMs.toFixed(1)} ms, validate 60 activities ${validateMs.toFixed(1)} ms (${(text.length / 1024).toFixed(1)} KiB), planForDay ${withoutMs.toFixed(1)} ms without and ${withMs.toFixed(1)} ms with the plan (2,400 answers)`,
    )
    expect(validateMs).toBeLessThan(250)
    expect(withMs - withoutMs).toBeLessThan(100)
  })
})
