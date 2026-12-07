/**
 * The handbook index: which lesson segments explain, picture or work through each concept.
 *
 * Concept pages show these segments in place instead of copying their text, so every
 * explanation has one canonical source (the lesson). A lesson that teaches a single concept
 * needs no entry: all of its explanation, diagram and worked-example segments belong to that
 * concept. A lesson that teaches several concepts says nothing about which segment explains
 * which, so the index records it, outside the reviewed lessons and concepts.
 *
 * Pure. See docs/PART5_PLAN.md, decision 1.
 */
import { z } from 'zod'
import { ConceptIdSchema } from './knowledge'
import type { Lesson, Segment } from './lesson'

export const HANDBOOK_SEGMENT_TYPES = ['explanation', 'diagram', 'worked-example'] as const
export type HandbookSegmentType = (typeof HANDBOOK_SEGMENT_TYPES)[number]
export type HandbookSegment = Extract<Segment, { type: HandbookSegmentType }>

export const HandbookEntrySchema = z.strictObject({
  concept: ConceptIdSchema,
  /** Segments as `lesson/segment`, in the order a reader should meet them. */
  segments: z.array(z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/, 'segments are written lesson/segment')).min(1),
})
export type HandbookEntry = z.infer<typeof HandbookEntrySchema>

export interface ConceptSegment {
  lesson: Lesson
  segment: HandbookSegment
}

const isHandbookSegment = (s: Segment): s is HandbookSegment =>
  (HANDBOOK_SEGMENT_TYPES as readonly string[]).includes(s.type)

const taughtConcepts = (l: Lesson): Set<string> => new Set(l.objectives.map((o) => o.concept))

/**
 * The segments that teach a concept: every handbook segment of a lesson that teaches only this
 * concept, then the segments the index assigns to it in lessons that teach several. Draft
 * lessons are included; the page marks them.
 */
export function conceptSegments(
  conceptId: string,
  lessons: readonly Lesson[],
  handbook: readonly HandbookEntry[],
): ConceptSegment[] {
  const out: ConceptSegment[] = []
  const seen = new Set<string>()
  const push = (lesson: Lesson, segment: HandbookSegment) => {
    const key = `${lesson.id}/${segment.id}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({ lesson, segment })
  }
  for (const lesson of lessons) {
    const taught = taughtConcepts(lesson)
    if (taught.size === 1 && taught.has(conceptId)) for (const s of lesson.segments) if (isHandbookSegment(s)) push(lesson, s)
  }
  const byId = new Map(lessons.map((l) => [l.id, l]))
  for (const entry of handbook) {
    if (entry.concept !== conceptId) continue
    for (const ref of entry.segments) {
      const [lessonId = '', segmentId] = ref.split('/')
      const lesson = byId.get(lessonId)
      const segment = lesson?.segments.find((s) => s.id === segmentId)
      if (lesson && segment && isHandbookSegment(segment)) push(lesson, segment)
    }
  }
  return out
}

/** Problems with the index, for the content validator. */
export function handbookProblems(
  handbook: readonly HandbookEntry[],
  lessons: readonly Lesson[],
  conceptIds: ReadonlySet<string>,
): { where: string; message: string; level: 'error' | 'warning' }[] {
  const problems: { where: string; message: string; level: 'error' | 'warning' }[] = []
  const byId = new Map(lessons.map((l) => [l.id, l]))
  const seenConcepts = new Set<string>()
  for (const entry of handbook) {
    const where = `handbook:${entry.concept}`
    if (!conceptIds.has(entry.concept)) problems.push({ where, level: 'error', message: 'unknown concept' })
    if (seenConcepts.has(entry.concept)) problems.push({ where, level: 'error', message: 'the concept has two entries' })
    seenConcepts.add(entry.concept)
    const refs = new Set<string>()
    for (const ref of entry.segments) {
      if (refs.has(ref)) problems.push({ where, level: 'error', message: `${ref} is listed twice` })
      refs.add(ref)
      const [lessonId = '', segmentId] = ref.split('/')
      const lesson = byId.get(lessonId)
      if (!lesson) {
        problems.push({ where, level: 'error', message: `${ref}: unknown lesson` })
        continue
      }
      const segment = lesson.segments.find((s) => s.id === segmentId)
      if (!segment) problems.push({ where, level: 'error', message: `${ref}: unknown segment` })
      else if (!isHandbookSegment(segment))
        problems.push({ where, level: 'error', message: `${ref}: a ${segment.type} segment does not explain a concept` })
      const taught = taughtConcepts(lesson)
      if (!taught.has(entry.concept))
        problems.push({ where, level: 'error', message: `${ref}: the lesson does not teach this concept` })
      else if (taught.size === 1)
        problems.push({ where, level: 'warning', message: `${ref}: the lesson teaches only this concept, so the entry is not needed` })
    }
  }
  return problems
}
