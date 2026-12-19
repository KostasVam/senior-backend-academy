/**
 * The learning roadmap: one step per subtopic, saying what to study and why,
 * ordered by what the attempt history shows. Everything is derived; nothing is stored.
 *
 * Order of stages: fix what was answered wrong, then learn what is untested,
 * then strengthen what rests on little or shaky evidence, then maintain.
 */
import { classifyOne, isConfidentMistake } from '@/domain/evidence/classify'
import { CURRICULUM, subtopicKey } from '@/content/curriculum'
import type { ContentIndex } from '@/content/repository'
import type { ItemHistory } from './analytics/selectors'
import type { Primer } from './content/primer'
import type { ModuleId, Question, Reference } from './content/schema'
import type { MasteryReport, MasteryState } from './mastery'
import { isDue, type ReviewState } from './srs'

export type RoadmapStage = 'fix' | 'learn' | 'strengthen' | 'maintain'

export const ROADMAP_STAGE_LABEL: Record<RoadmapStage, string> = {
  fix: 'Fix',
  learn: 'Learn',
  strengthen: 'Strengthen',
  maintain: 'Maintain',
}

export interface RoadmapMistake {
  itemId: string
  title: string
  /** The learner said "I knew it" and was wrong: the strongest sign of a misconception. */
  confidentWrong: boolean
  misconceptions: Question['misconceptions']
}

export interface RoadmapReading {
  reference: Reference
  /** Questions of the subtopic that cite it. */
  citedBy: number
  /** How many of those the learner last answered wrong. */
  fromMistakes: number
}

export interface RoadmapStep {
  module: ModuleId
  subtopic: string
  moduleTitle: string
  title: string
  scope: string
  stage: RoadmapStage
  /** One sentence saying why the step is at this stage. */
  reason: string
  priority: number
  state: MasteryState
  stale: boolean
  mastery: number
  itemsTotal: number
  itemsAttempted: number
  mistakes: RoadmapMistake[]
  /** Background the missed questions assume, most frequent first. */
  prerequisites: string[]
  reading: RoadmapReading[]
  dueReviews: number
  conceptCards: number
  /** A short orientation to read before practising, when one has been written. */
  primer: Primer | undefined
}

const STAGE_BASE: Record<RoadmapStage, number> = { fix: 3000, learn: 2000, strengthen: 1000, maintain: 0 }
const KIND_RANK: Record<Reference['kind'], number> = { official: 0, spec: 1, book: 2, paper: 3, article: 4, talk: 5 }
const READING_LIMIT = 5

const referenceKey = (r: Reference) => r.url ?? `${r.title}|${r.locator ?? ''}`

function readingFor(questions: readonly Question[], missed: ReadonlySet<string>): RoadmapReading[] {
  const byKey = new Map<string, RoadmapReading>()
  for (const q of questions) {
    for (const reference of q.references) {
      const key = referenceKey(reference)
      const entry = byKey.get(key) ?? { reference, citedBy: 0, fromMistakes: 0 }
      entry.citedBy += 1
      if (missed.has(q.id)) entry.fromMistakes += 1
      byKey.set(key, entry)
    }
  }
  return [...byKey.values()]
    .sort(
      (a, b) =>
        b.fromMistakes - a.fromMistakes ||
        b.citedBy - a.citedBy ||
        KIND_RANK[a.reference.kind] - KIND_RANK[b.reference.kind] ||
        a.reference.title.localeCompare(b.reference.title),
    )
    .slice(0, READING_LIMIT)
}

function mostFrequent(values: readonly string[], limit: number): string[] {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([v]) => v)
}

export function buildRoadmap(
  content: Pick<ContentIndex, 'questionsBySubtopic' | 'concepts'> & Partial<Pick<ContentIndex, 'primerBySubtopic'>>,
  progress: { history: ReadonlyMap<string, ItemHistory>; mastery: MasteryReport; reviews: ReadonlyMap<string, ReviewState> },
  now: number,
): RoadmapStep[] {
  const steps: RoadmapStep[] = []
  CURRICULUM.forEach((m, moduleIndex) => {
    m.subtopics.forEach((s, subtopicIndex) => {
      const key = subtopicKey(m.id, s.id)
      const questions = content.questionsBySubtopic.get(key) ?? []
      if (!questions.length) return
      const sm = progress.mastery.subtopics.get(key)
      const state: MasteryState = sm?.state ?? 'untested'
      const stale = sm?.stale ?? false
      const mastery = sm?.mastery ?? 0

      const mistakes: RoadmapMistake[] = []
      for (const q of questions) {
        const h = progress.history.get(q.id)
        if (!h || h.lastCorrect) continue
        mistakes.push({ itemId: q.id, title: q.title, confidentWrong: isConfidentMistake(classifyOne(h.last)), misconceptions: q.misconceptions })
      }
      mistakes.sort((a, b) => Number(b.confidentWrong) - Number(a.confidentWrong))
      const missed = new Set(mistakes.map((x) => x.itemId))
      const confident = mistakes.filter((x) => x.confidentWrong).length
      const attempted = questions.filter((q) => progress.history.has(q.id)).length
      const dueReviews = questions.filter((q) => {
        const r = progress.reviews.get(q.id)
        return r !== undefined && isDue(r, now)
      }).length

      let stage: RoadmapStage
      let reason: string
      let within: number
      if (mistakes.length) {
        stage = 'fix'
        reason =
          confident > 0
            ? `${mistakes.length} question${mistakes.length === 1 ? '' : 's'} answered wrong last time, ${confident} of them with full confidence.`
            : `${mistakes.length} question${mistakes.length === 1 ? '' : 's'} answered wrong last time.`
        within = Math.min(90, mistakes.length * 10 + confident * 15)
      } else if (!attempted) {
        stage = 'learn'
        reason = 'Not attempted yet.'
        within = 0
      } else if (state === 'strong' && !stale) {
        stage = 'maintain'
        reason = dueReviews ? `Solid. ${dueReviews} review${dueReviews === 1 ? '' : 's'} due to keep it that way.` : 'Solid, with no mistakes on record.'
        within = dueReviews
      } else {
        stage = 'strengthen'
        reason = stale
          ? 'Your evidence here is getting old; a short review will refresh it.'
          : state === 'thin'
            ? `No mistakes, but only ${attempted} of ${questions.length} questions attempted.`
            : 'No current mistakes, but the scores are not yet consistently strong.'
        within = Math.round((1 - mastery) * 50)
      }
      // Within a stage: the module's importance for the track, then how much is wrong, then curriculum order.
      const priority = STAGE_BASE[stage] + m.weight * 100 + within - (moduleIndex * 10 + subtopicIndex) / 1000

      steps.push({
        module: m.id,
        subtopic: s.id,
        moduleTitle: m.short,
        title: s.title,
        scope: s.scope,
        stage,
        reason,
        priority,
        state,
        stale,
        mastery,
        itemsTotal: questions.length,
        itemsAttempted: attempted,
        mistakes,
        prerequisites: mostFrequent(
          questions.filter((q) => missed.has(q.id)).flatMap((q) => q.prerequisites),
          6,
        ),
        reading: readingFor(questions, missed),
        dueReviews,
        conceptCards: content.concepts.filter((c) => c.module === m.id && c.subtopic === s.id).length,
        primer: content.primerBySubtopic?.get(key),
      })
    })
  })
  return steps.sort((a, b) => b.priority - a.priority)
}

/** The same steps in curriculum order, grouped by module. */
export function roadmapByModule(steps: readonly RoadmapStep[]): { module: ModuleId; title: string; steps: RoadmapStep[] }[] {
  return CURRICULUM.map((m) => ({
    module: m.id,
    title: m.title,
    steps: m.subtopics.flatMap((s) => steps.filter((step) => step.module === m.id && step.subtopic === s.id)),
  })).filter((g) => g.steps.length)
}
