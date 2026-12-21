/**
 * Part 9B (P9B.1): runs the slow operations once each, for a CPU profile
 * (`node --cpu-prof bench/worker.ts --suite hotspots --profile large`). The profile, not
 * reasoning, says where the time goes; bench/profile-summary.ts summarises it.
 */
import { loadRawContent } from '@/content/repository'
import { derive } from '@/domain/replay'
import { planForDay } from '@/domain/plan/daily'
import { conceptState } from '@/domain/concepts/states'
import { conceptActions, type ConceptContext } from '@/domain/concepts/next'
import { foundationsOverview } from '@/domain/concepts/foundations'
import { buildCoachContext } from '@/domain/coach/context'
import { studyDayStart } from '@/domain/srs'
import { DATA_VERSION } from '@/domain/persistence/adapter'
import { DEFAULT_SETTINGS, type PlanSettings } from '@/domain/types'
import { PROFILES, syntheticCurriculum } from '../synthetic/curriculum'
import { syntheticHistory, type Distribution } from '../synthetic/learners'
import { metaIndexOf } from './engine'

const NOW = Date.UTC(2026, 11, 1, 12)
const PLAN: PlanSettings = { minutes: 45, daysPerWeek: 5, priorities: [], foundations: 'as-needed', preferred: [], balance: 'balanced' }

export async function run(args: { profile: string; distribution: Distribution; only?: string }) {
  const real = await loadRawContent()
  const profile = PROFILES[args.profile]!
  const content = metaIndexOf(profile.name === 'real' ? real : syntheticCurriculum(real, profile))
  const { attempts, events } = syntheticHistory(content, args.distribution, profile.attempts, NOW)
  const derived = derive(content, attempts, undefined, NOW)
  const ctx: ConceptContext = { concepts: content.knowledgeById, evidence: derived.conceptEvidence, lessons: content.lessons, questionIds: new Set(content.questionById.keys()), attempts: derived.attempts, events, now: NOW }
  const out: Record<string, number> = {}
  const time = (name: string, fn: () => unknown) => {
    const t = performance.now()
    fn()
    out[name] = Math.round(performance.now() - t)
  }
  time('conceptState all', () => content.knowledge.map((c) => conceptState(c, derived.conceptEvidence.get(c.id), ctx)))
  time('conceptActions all', () => content.knowledge.map((c) => conceptActions(c, ctx)))
  time('foundationsOverview', () => foundationsOverview(content.knowledge, content.foundations, ctx))
  time('planForDay', () => planForDay({ content, attempts, events, settings: PLAN, goal: undefined, interviewDate: undefined, dailyReviewCap: 30, dayStart: studyDayStart(NOW) }))
  time('buildCoachContext', () => buildCoachContext({ snapshot: { dataVersion: DATA_VERSION, attempts, sessions: [], itemState: [], designs: [], stories: [], events, projects: [], settings: { ...DEFAULT_SETTINGS, plan: PLAN } }, content, now: NOW, appVersion: 'bench' }))
  return out
}
