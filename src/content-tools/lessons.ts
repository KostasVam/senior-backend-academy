/**
 * Validation for lessons. A lesson is checked against the concept registry: what it
 * teaches, what it assumes and which items it uses must all exist, and each stage must
 * use items that can give the kind of evidence the stage is for.
 */
import { HandbookEntrySchema, handbookProblems, type HandbookEntry } from '@/domain/content/handbook'
import type { RawContent } from '@/content/repository'
import type { Concept, DeclarableDimension } from '@/domain/content/knowledge'
import { INDEPENDENT_STAGES, LessonSchema, type Lesson, type PracticeRef, type Segment } from '@/domain/content/lesson'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

function duplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>()
  const dup = new Set<T>()
  for (const v of values) (seen.has(v) ? dup : seen).add(v)
  return [...dup]
}

function practiceOf(segment: Segment): PracticeRef[] {
  switch (segment.type) {
    case 'diagnostic':
      return segment.items
    case 'guided':
    case 'recall':
    case 'application':
    case 'transfer':
      return [segment.item]
    case 'worked-example':
      return segment.next ? [segment.next] : []
    default:
      return []
  }
}

/** The dimensions an item is registered for, across the concepts a lesson teaches. */
function registeredDimensions(ref: PracticeRef, taught: readonly Concept[]): Set<DeclarableDimension> | undefined {
  const found = taught.flatMap((c) => c.assessments.filter((a) => a.kind === ref.kind && a.id === ref.id))
  return found.length ? new Set(found.flatMap((a) => a.dimensions)) : undefined
}

export function validateLessons(raw: RawContent, add: (f: Finding) => void, options: { partial?: boolean } = {}): Lesson[] {
  const lessons: Lesson[] = []
  raw.lessons.forEach((item, i) => {
    const parsed = LessonSchema.safeParse(item)
    const where = `lesson:${(item as { id?: string })?.id ?? `#${i}`}`
    if (parsed.success) lessons.push(parsed.data)
    else for (const issue of parsed.error.issues) add({ level: 'error', where, message: `schema: ${issue.path.join('.')} ${issue.message}` })
  })
  for (const id of duplicates(lessons.map((l) => l.id))) add({ level: 'error', where: `lesson:${id}`, message: 'duplicate lesson id' })
  if (options.partial) return lessons

  const concepts = new Map(raw.knowledge.map((c) => [c.id, c]))
  const exists = (ref: PracticeRef): boolean => {
    switch (ref.kind) {
      case 'question':
        return raw.questions.some((q) => q.id === ref.id)
      case 'exercise':
        return raw.exercises.some((e) => e.id === ref.id)
      case 'design':
        return raw.designs.some((d) => d.id === ref.id)
      case 'incident':
        return raw.incidents.some((x) => x.id === ref.id)
    }
  }

  // Bookmarks and notes share one store keyed by id, so a lesson id must not name an item too.
  const itemIds = new Set([...raw.questions, ...raw.exercises, ...raw.designs, ...raw.incidents].map((x) => (x as { id: string }).id))
  for (const lesson of lessons)
    if (itemIds.has(lesson.id)) add({ level: 'error', where: `lesson:${lesson.id}`, message: 'the lesson id is also an item id' })

  for (const lesson of lessons) {
    const where = `lesson:${lesson.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    const warning = (message: string) => add({ level: 'warning', where, message })

    const taught: Concept[] = []
    for (const o of lesson.objectives) {
      const c = concepts.get(o.concept)
      if (!c) error(`objective: unknown concept "${o.concept}"`)
      else {
        if (!taught.includes(c)) taught.push(c)
        if (!c.objectives.some((x) => x.id === o.objective)) error(`objective: concept "${o.concept}" has no objective "${o.objective}"`)
      }
    }
    for (const id of lesson.prerequisites) if (!concepts.has(id)) error(`prerequisites: unknown concept "${id}"`)

    for (const id of duplicates(lesson.segments.map((s) => s.id))) error(`duplicate segment id "${id}"`)
    const byId = new Map(lesson.segments.map((s) => [s.id, s]))
    for (const id of lesson.completion.attempt) {
      const s = byId.get(id)
      if (!s) error(`completion: unknown segment "${id}"`)
      else if (!INDEPENDENT_STAGES.includes(s.type)) error(`completion: segment "${id}" is a ${s.type} segment; only independent stages are checkpoints`)
    }

    // An item seen with support cannot then be independent evidence in the same lesson.
    const guided = new Set(lesson.segments.filter((s) => s.type === 'guided' || s.type === 'worked-example').flatMap((s) => (s.type === 'guided' ? [`${s.item.kind}:${s.item.id}`] : [])))
    const used = new Map<string, string>()
    for (const s of lesson.segments) {
      if (s.type === 'prerequisites') for (const id of s.concepts) if (!concepts.has(id)) error(`segment "${s.id}": unknown concept "${id}"`)
      for (const ref of practiceOf(s)) {
        const key = `${ref.kind}:${ref.id}`
        if (!exists(ref)) {
          error(`segment "${s.id}": unknown ${ref.kind} "${ref.id}"`)
          continue
        }
        if (s.type !== 'worked-example') {
          const earlier = used.get(key)
          if (earlier) error(`segment "${s.id}": ${key} is already used in segment "${earlier}"`)
          else used.set(key, s.id)
        }
        if (INDEPENDENT_STAGES.includes(s.type) && guided.has(key)) error(`segment "${s.id}": ${key} was practised with support earlier in the lesson`)
        if (s.type === 'recall' && ref.kind !== 'question' && ref.kind !== 'design') error(`segment "${s.id}": recall needs a question or a design`)
        // Only question attempts carry the lesson context that marks them as assisted.
        if (s.type === 'guided' && ref.kind !== 'question') error(`segment "${s.id}": guided practice needs a question`)
        const dims = registeredDimensions(ref, taught)
        if (s.type === 'transfer' && !dims?.has('transfer')) error(`segment "${s.id}": ${key} is not registered as transfer evidence for a concept this lesson teaches`)
        else if (!dims && s.type !== 'worked-example') warning(`segment "${s.id}": ${key} is not mapped to a concept this lesson teaches`)
      }
    }
  }

  // The handbook index: which segments of a several-concept lesson explain which concept.
  const entries: HandbookEntry[] = []
  raw.handbook.forEach((item, i) => {
    const parsed = HandbookEntrySchema.safeParse(item)
    if (parsed.success) entries.push(parsed.data)
    else
      for (const issue of parsed.error.issues)
        add({ level: 'error', where: `handbook:#${i}`, message: `schema: ${issue.path.join('.')} ${issue.message}` })
  })
  for (const p of handbookProblems(entries, lessons, new Set(concepts.keys()))) add(p)
  return lessons
}
