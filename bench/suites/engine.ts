/**
 * Part 9B (P9B.2): the learning-engine suite. Each operation is called the way the app calls it
 * (store.ts, the Today, Concepts, Foundations and Analytics pages, the coach share), on a
 * synthetic or real curriculum with a synthetic history. Loaded through Vite SSR by
 * bench/worker.ts, so `@/` imports and import.meta.glob behave as in the app.
 */
import { buildIndex, loadRawContent, type MetaIndex, type RawContent } from '@/content/repository'
import { projectMeta } from '@/content/meta'
import { QuestionSchema } from '@/domain/content/schema'
import { ConceptSchema } from '@/domain/content/knowledge'
import { LessonSchema } from '@/domain/content/lesson'
import { ExerciseSchema } from '@/domain/content/exercise'
import * as replay from '@/domain/replay'
import { derive } from '@/domain/replay'
import { classifyEvidence, evidenceOptions } from '@/domain/evidence/classify'
import { planForDay } from '@/domain/plan/daily'
import { conceptState } from '@/domain/concepts/states'
import { conceptActions, type ConceptContext } from '@/domain/concepts/next'
import { conceptAnalytics } from '@/domain/analytics/concepts'
import { foundationsOverview } from '@/domain/concepts/foundations'
import { buildTestOut } from '@/domain/concepts/testOut'
import { buildDiagnostic } from '@/domain/sessions/diagnostic'
import { buildCoachContext } from '@/domain/coach/context'
import { learnerFacts } from '@/domain/studyPlan/facts'
import { studyDayStart } from '@/domain/srs'
import { createRng } from '@/domain/rng'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { DEFAULT_SETTINGS, type Attempt, type PlanSettings } from '@/domain/types'
import { buildSearchIndex, search } from '@/app/search'
import { PROFILES, syntheticCurriculum, syntheticIds } from '../synthetic/curriculum'
import { DISTRIBUTIONS, syntheticHistory, type Distribution } from '../synthetic/learners'
import { measure, type Measurement } from '../measure'

export interface SuiteResult {
  profile: string
  distribution: Distribution
  curriculum: Record<string, number>
  attempts: number
  events: number
  validation: { checked: number; failed: number; firstError?: string }
  heapMb: number
  measurements: Measurement[]
}

const NOW = Date.UTC(2026, 11, 1, 12)
const PLAN: PlanSettings = { minutes: 45, daysPerWeek: 5, priorities: [], foundations: 'as-needed', preferred: [], balance: 'balanced' }

/** The start-up index of a full curriculum: small kinds whole, large kinds as metadata. */
export function metaIndexOf(raw: RawContent): MetaIndex {
  const { questions: _q, designs: _d, incidents: _i, exercises: _e, primers: _p, lessons: _l, projects: _pr, specializations: _s, sources: _src, ...small } = raw
  return buildIndex({ ...small, ...projectMeta(raw) })
}

function validate(raw: RawContent): SuiteResult['validation'] {
  let checked = 0
  let failed = 0
  let firstError: string | undefined
  const check = (schema: { safeParse(x: unknown): { success: boolean; error?: { message: string } } }, xs: { id: string }[]) => {
    for (const x of xs) {
      if (!x.id.startsWith('syn-')) continue
      checked++
      const r = schema.safeParse(x)
      if (!r.success) {
        failed++
        firstError ??= `${x.id}: ${r.error?.message.slice(0, 300)}`
      }
    }
  }
  check(QuestionSchema, raw.questions)
  check(ConceptSchema, raw.knowledge)
  check(LessonSchema, raw.lessons)
  check(ExerciseSchema, raw.exercises)
  return { checked, failed, ...(firstError ? { firstError } : {}) }
}

export async function run(args: { profile: string; distribution: Distribution; attempts?: number; quick?: boolean }): Promise<SuiteResult> {
  const profile = PROFILES[args.profile]
  if (!profile) throw new Error(`unknown profile ${args.profile}`)
  const real = await loadRawContent()
  const raw = profile.name === 'real' ? real : syntheticCurriculum(real, profile)
  const validation = validate(raw)
  const measurements: Measurement[] = []
  const heavy = { runs: args.quick ? 3 : 20, warmup: 1, budgetMs: args.quick ? 5_000 : 20_000, minRuns: 3 }

  measurements.push(measure('startup: projectMeta + buildIndex', () => metaIndexOf(raw).questions.length, heavy))
  const content = metaIndexOf(raw)
  measurements.push({ ...measure('startup: metadata JSON bytes', () => JSON.stringify(projectMeta(raw)).length, { runs: 1, warmup: 0 }), note: 'size is bytes' })

  const n = args.attempts ?? profile.attempts
  const history = syntheticHistory(content, args.distribution, n, NOW)
  const attempts = history.attempts
  const events = history.events
  const options = evidenceOptions(content)

  measurements.push(measure('classifyEvidence (all attempts)', () => classifyEvidence(attempts, options), heavy))
  measurements.push(measure('derive (cold)', () => derive(content, attempts, undefined, NOW).attempts.length, heavy))
  const derived = derive(content, attempts, undefined, NOW)

  // The answer path: one more attempt, then what the store recomputes today (a full derive).
  const last = attempts.at(-1)
  if (last) {
    const one: Attempt = { ...last, id: 'bench-next', answeredAt: NOW - 1000, feedbackAt: NOW - 1000, startedAt: NOW - 61_000 }
    measurements.push(measure('answer: derive after one new attempt', () => derive(content, [...attempts, one], undefined, NOW).attempts.length, heavy))
  }

  const dayStart = studyDayStart(NOW)
  const planInput = { content, attempts, events, settings: PLAN, goal: undefined, interviewDate: undefined, dailyReviewCap: 30, dayStart }
  // Cold: nothing remembered, as on the first plan of the day. Part 9B added `clearDerivedCache`; before it nothing was remembered.
  const clear = (replay as { clearDerivedCache?: () => void }).clearDerivedCache ?? (() => {})
  measurements.push(measure('today: planForDay', () => (clear(), planForDay(planInput).activities.length), heavy))
  measurements.push(measure('today: planForDay again, same day', () => planForDay(planInput).activities.length, heavy))

  const ctx: ConceptContext = {
    concepts: content.knowledgeById,
    evidence: derived.conceptEvidence,
    lessons: content.lessons,
    questionIds: new Set(content.questionById.keys()),
    attempts: derived.attempts,
    events,
    now: NOW,
  }
  measurements.push(measure('concepts page: state + next action, all concepts', () => content.knowledge.map((c) => [conceptState(c, derived.conceptEvidence.get(c.id), ctx), conceptActions(c, ctx)[0]]).length, heavy))
  measurements.push(measure('analytics: conceptAnalytics', () => conceptAnalytics(content.knowledge, ctx, derived.reviews).dimensions.length, heavy))
  measurements.push(measure('foundations: foundationsOverview', () => foundationsOverview(content.knowledge, content.foundations, ctx), heavy))
  const target = content.knowledge.find((c) => c.assessments.length >= 4) ?? content.knowledge[0]!
  measurements.push(measure('concept page: state + actions, one concept', () => [conceptState(target, derived.conceptEvidence.get(target.id), ctx), conceptActions(target, ctx)].length, heavy))

  const group = content.knowledge.filter((c) => c.domain === target.domain).slice(0, 8)
  measurements.push(measure('test out: buildTestOut (8 concepts)', () => buildTestOut(group, content.questionById, derived.attempts, NOW, createRng('bench'), options).itemIds.length, heavy))
  measurements.push(measure('diagnostic: buildDiagnostic (40 items)', () => buildDiagnostic(content.questions, derived.history, 40, createRng('bench'), NOW).itemIds.length, heavy))

  const snapshot: Snapshot = { dataVersion: DATA_VERSION, attempts, sessions: [], itemState: [], designs: [], stories: [], events, projects: [], settings: { ...DEFAULT_SETTINGS, plan: PLAN } }
  measurements.push(measure('coach: buildCoachContext', () => JSON.stringify(buildCoachContext({ snapshot, content, now: NOW, appVersion: 'bench' })).length, heavy))
  measurements.push(measure('study plan: learnerFacts', () => learnerFacts({ content, attempts, events, settings: snapshot.settings, now: NOW }), heavy))

  measurements.push(measure('search: buildSearchIndex (metadata)', () => buildSearchIndex(content).length, heavy))
  const index = buildSearchIndex(content)
  const queries = ['isolation', 'kafka consumer', 'idempotency key', 'b-tree index', 'zz-no-match']
  measurements.push({ ...measure('search: 5 queries', () => queries.reduce((s, q) => s + search(index, q).length, 0), { ...heavy, runs: 30 }), note: 'per 5 queries' })

  measurements.push({ ...measure('export: JSON.stringify(snapshot)', () => JSON.stringify(snapshot).length, heavy), note: 'size is bytes' })
  const text = JSON.stringify(snapshot)
  measurements.push(measure('import: JSON.parse(snapshot)', () => (JSON.parse(text) as Snapshot).attempts.length, heavy))

  const counts = {
    concepts: raw.knowledge.length,
    questions: raw.questions.length,
    lessons: raw.lessons.length,
    exercises: raw.exercises.length,
    synthetic: syntheticIds(raw).length,
  }
  return {
    profile: profile.name,
    distribution: args.distribution,
    curriculum: counts,
    attempts: attempts.length,
    events: events.length,
    validation,
    heapMb: Math.round(process.memoryUsage().heapUsed / 1048576),
    measurements,
  }
}

export { DISTRIBUTIONS }
