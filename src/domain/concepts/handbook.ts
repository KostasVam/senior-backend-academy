/**
 * The handbook views of a concept page: the same concept seen as a quick refresher, from
 * foundations, as a mechanism, in production or for an interview.
 *
 * Nothing here is new text. Each view gathers what already exists: lesson segments (through
 * the handbook index), linked primers, and the fields of the questions mapped to the concept
 * (misconceptions, production implications, model answers, follow-ups). A view is offered
 * only when it has content. Pure.
 */
import type { ContentIndex } from '@/content/repository'
import { conceptSegments, type ConceptSegment } from '@/domain/content/handbook'
import type { Concept } from '@/domain/content/knowledge'
import type { Depth, Lesson, Segment } from '@/domain/content/lesson'
import type { Primer } from '@/domain/content/primer'
import type { FollowUp, IncidentScenario, Question, SystemDesignScenario } from '@/domain/content/schema'
import type { Exercise } from '@/domain/content/exercise'

export const HANDBOOK_VIEWS = [
  'overview',
  'connections',
  'refresher',
  'foundations',
  'mechanism',
  'production',
  'interview',
] as const
export type HandbookView = (typeof HANDBOOK_VIEWS)[number]
export const HANDBOOK_VIEW_LABEL: Record<HandbookView, string> = {
  overview: 'Your progress',
  connections: 'Connections',
  refresher: 'Quick refresher',
  foundations: 'Learn from foundations',
  mechanism: 'Understand the mechanism',
  production: 'Production application',
  interview: 'Interview preparation',
}

export interface ExplanationPart {
  lesson: Lesson
  segment: Extract<Segment, { type: 'explanation' }>
  text: string
}

export interface SourcedText {
  text: string
  /** The question it comes from. */
  itemId: string
  itemTitle: string
}

export interface ConceptHandbook {
  segments: ConceptSegment[]
  primers: Primer[]
  explanations: Record<Exclude<Depth, never>, ExplanationPart[]>
  diagrams: (ConceptSegment & { segment: Extract<Segment, { type: 'diagram' }> })[]
  workedExamples: (ConceptSegment & { segment: Extract<Segment, { type: 'worked-example' }> })[]
  /** Summary points of lessons that teach only this concept. */
  summaryPoints: { lesson: Lesson; points: string[] }[]
  misconceptions: (SourcedText & { correction: string })[]
  productionNotes: SourcedText[]
  /** Open questions mapped to the concept: prompts to rehearse aloud. */
  openQuestions: Question[]
  followUps: (FollowUp & { itemId: string })[]
  exercises: Exercise[]
  designs: SystemDesignScenario[]
  incidents: IncidentScenario[]
  /** Views that have something to show, in display order. */
  views: HandbookView[]
}

/** At most this many entries drawn from questions, so a view stays readable. */
const QUESTION_DRAWN_LIMIT = 6

export function conceptHandbook(concept: Concept, content: ContentIndex): ConceptHandbook {
  const segments = conceptSegments(concept.id, content.lessons, content.handbook)
  const explanations: ConceptHandbook['explanations'] = {
    refresher: [],
    foundational: [],
    mechanism: [],
    production: [],
  }
  const diagrams: ConceptHandbook['diagrams'] = []
  const workedExamples: ConceptHandbook['workedExamples'] = []
  for (const s of segments) {
    if (s.segment.type === 'explanation') {
      const seg = s.segment
      for (const depth of Object.keys(explanations) as Depth[]) {
        const text = seg.depths[depth]
        if (text) explanations[depth].push({ lesson: s.lesson, segment: seg, text })
      }
    } else if (s.segment.type === 'diagram') diagrams.push({ lesson: s.lesson, segment: s.segment })
    else workedExamples.push({ lesson: s.lesson, segment: s.segment })
  }

  const primers = concept.resources
    .filter((r) => r.kind === 'primer')
    .map((r) => content.primerBySubtopic.get(r.id))
    .filter((p): p is Primer => Boolean(p))

  const summaryPoints = content.lessons
    .filter((l) => new Set(l.objectives.map((o) => o.concept)).size === 1 && l.objectives[0]?.concept === concept.id)
    .flatMap((l) => l.segments.filter((s) => s.type === 'summary').map((s) => ({ lesson: l, points: s.points })))

  const questions = concept.assessments
    .filter((a) => a.kind === 'question')
    .map((a) => content.questionById.get(a.id))
    .filter((q): q is Question => Boolean(q))
  const uniqueQuestions = [...new Map(questions.map((q) => [q.id, q])).values()]

  const misconceptions: ConceptHandbook['misconceptions'] = []
  const seenClaims = new Set<string>()
  for (const q of uniqueQuestions)
    for (const m of q.misconceptions) {
      const key = m.claim.toLowerCase()
      if (seenClaims.has(key) || misconceptions.length >= QUESTION_DRAWN_LIMIT) continue
      seenClaims.add(key)
      misconceptions.push({ text: m.claim, correction: m.correction, itemId: q.id, itemTitle: q.title })
    }

  const productionNotes = uniqueQuestions
    .slice(0, QUESTION_DRAWN_LIMIT)
    .map((q) => ({ text: q.productionImplications, itemId: q.id, itemTitle: q.title }))

  const openQuestions = uniqueQuestions.filter((q) => q.interaction === 'open')
  const followUps = uniqueQuestions
    .flatMap((q) => q.followUps.map((f) => ({ ...f, itemId: q.id })))
    .slice(0, QUESTION_DRAWN_LIMIT)

  const ids = (kind: string) => [...new Set(concept.assessments.filter((a) => a.kind === kind).map((a) => a.id))]
  const exercises = ids('exercise')
    .map((id) => content.exerciseById.get(id))
    .filter((x): x is Exercise => Boolean(x))
  const designs = ids('design')
    .map((id) => content.designById.get(id))
    .filter((x): x is SystemDesignScenario => Boolean(x))
  const incidents = ids('incident')
    .map((id) => content.incidentById.get(id))
    .filter((x): x is IncidentScenario => Boolean(x))

  const has: Record<HandbookView, boolean> = {
    overview: true,
    connections: true,
    refresher: true, // the summary is always there
    foundations:
      concept.prerequisites.length > 0 ||
      explanations.foundational.length > 0 ||
      diagrams.length > 0 ||
      workedExamples.length > 0,
    mechanism: explanations.mechanism.length > 0 || diagrams.length > 0,
    production:
      explanations.production.length > 0 ||
      primers.length > 0 ||
      productionNotes.length > 0 ||
      exercises.length + designs.length + incidents.length > 0,
    interview: primers.length > 0 || openQuestions.length > 0 || followUps.length > 0 || uniqueQuestions.length > 0,
  }

  return {
    segments,
    primers,
    explanations,
    diagrams,
    workedExamples,
    summaryPoints,
    misconceptions,
    productionNotes,
    openQuestions,
    followUps,
    exercises,
    designs,
    incidents,
    views: HANDBOOK_VIEWS.filter((v) => has[v]),
  }
}

export function isHandbookView(value: string | null): value is HandbookView {
  return value !== null && (HANDBOOK_VIEWS as readonly string[]).includes(value)
}
