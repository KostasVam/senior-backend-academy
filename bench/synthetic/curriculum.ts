/**
 * Part 9B (P9B.2): a seeded synthetic curriculum for benchmarks.
 *
 * The synthetic curriculum is the real one plus generated items, up to the totals of a
 * profile. Generated items are clones of real items of the same kind (every interaction type,
 * every segment type), renamed and re-linked: their bodies are as large and as varied as real
 * content, and they pass the real zod schemas. Generated concepts form a prerequisite DAG and
 * map their objectives to generated questions and exercises, as authored concepts do.
 *
 * Every generated id starts with `syn-`. Nothing here is imported by the application, and
 * `bench/check-dist.ts` fails if a `syn-` id ever reaches a production build.
 */
import type { RawContent } from '@/content/repository'
import type { Question } from '@/domain/content/schema'
import type { Concept, Objective, Relevance, Level, DeclarableDimension } from '@/domain/content/knowledge'
import type { Lesson, Segment } from '@/domain/content/lesson'
import type { Exercise } from '@/domain/content/exercise'
import { rng, seedOf } from './rng'

export interface Profile {
  name: string
  concepts: number
  questions: number
  lessons: number
  exercises: number
  attempts: number
}

/** The profiles of the Part 9B brief. Totals include the real curriculum. */
export const PROFILES: Record<string, Profile> = {
  real: { name: 'real', concepts: 0, questions: 0, lessons: 0, exercises: 0, attempts: 10_000 },
  medium: { name: 'medium', concepts: 500, questions: 5_000, lessons: 500, exercises: 200, attempts: 10_000 },
  large: { name: 'large', concepts: 2_000, questions: 25_000, lessons: 2_000, exercises: 1_000, attempts: 100_000 },
  stress: { name: 'stress', concepts: 5_000, questions: 100_000, lessons: 5_000, exercises: 5_000, attempts: 500_000 },
}

export const SYN_PREFIX = 'syn-'

const clone = <T,>(x: T): T => structuredClone(x)

/** Drops the review fingerprint (the clone is a different item) and marks the review synthetic. */
type Review = Question['review']
function syntheticReview(review: Review): Review {
  const { fingerprint: _f, ...rest } = review
  return { ...rest, limitations: 'Synthetic benchmark item generated from a real template; not content.' }
}

/**
 * The real curriculum grown to the profile's totals. The real items are kept as they are, so
 * real cross-references stay valid; the result never shrinks below the real curriculum.
 */
export function syntheticCurriculum(real: RawContent, profile: Profile, seed = seedOf(profile.name)): RawContent {
  const r = rng(seed)
  const out: RawContent = clone(real)
  const add = (n: number, have: number) => Math.max(0, n - have)

  // Questions: clones of real questions, round-robin over interaction types so each type keeps its share.
  const templates = real.questions
  const newQuestions: Question[] = []
  for (let i = 0; i < add(profile.questions, real.questions.length); i++) {
    const t = templates[(i * 7919 + r.int(templates.length)) % templates.length]!
    const q = clone(t) as Question
    q.id = `${SYN_PREFIX}q-${i}`
    q.rev = 1 + r.int(3)
    q.title = `${t.title.slice(0, 70)} (variant ${i})`
    q.prompt = `${t.prompt}\n\nVariant ${i}.`
    q.review = syntheticReview(q.review)
    newQuestions.push(q)
    out.sources[q.id] = 'bench/synthetic'
  }
  out.questions.push(...newQuestions)

  const exerciseTemplates = real.exercises
  const newExercises: Exercise[] = []
  for (let i = 0; i < add(profile.exercises, real.exercises.length); i++) {
    const e = clone(exerciseTemplates[i % exerciseTemplates.length]!) as Exercise
    e.id = `${SYN_PREFIX}e-${i}`
    e.title = `${e.title.slice(0, 70)} (variant ${i})`
    e.review = syntheticReview(e.review)
    newExercises.push(e)
    out.sources[e.id] = 'bench/synthetic'
  }
  out.exercises.push(...newExercises)

  // Concepts: a DAG (prerequisites only point to earlier concepts), each with 2 to 5 objectives,
  // mapped to its share of the generated questions and exercises.
  const conceptTemplates = real.knowledge
  const nConcepts = add(profile.concepts, real.knowledge.length)
  const newConcepts: Concept[] = []
  const relevance: Relevance[] = ['essential', 'essential', 'expected', 'expected', 'advanced', 'specialist']
  const dims: DeclarableDimension[][] = [['recognition'], ['recall'], ['mechanism'], ['application'], ['mechanism', 'application'], ['troubleshooting'], ['transfer'], ['communication']]
  for (let i = 0; i < nConcepts; i++) {
    const t = conceptTemplates[i % conceptTemplates.length]!
    const c = clone(t)
    c.id = `${SYN_PREFIX}c-${i}`
    c.title = `${t.title.slice(0, 60)} ${i}`
    c.aliases = []
    const objectives: Objective[] = []
    const nObj = 2 + r.int(4)
    for (let o = 0; o < nObj; o++) {
      objectives.push({ id: `o${o}`, level: (1 + Math.min(3, o + r.int(2))) as Level, text: `Objective ${o} of synthetic concept ${i}.`, relevance: o === 0 ? 'essential' : r.pick(relevance) })
    }
    c.objectives = objectives
    const prereqs = new Set<string>()
    const nPre = i === 0 ? 0 : r.int(4)
    for (let p = 0; p < nPre; p++) prereqs.add(r.chance(0.8) && i > 0 ? `${SYN_PREFIX}c-${r.int(i)}` : r.pick(real.knowledge).id)
    c.prerequisites = [...prereqs]
    c.related = []
    c.alternatives = []
    c.resources = []
    c.assessments = []
    c.review = syntheticReview(c.review)
    newConcepts.push(c)
  }
  // Each generated question gives evidence for one objective of one generated concept; one in six for a second concept too.
  if (newConcepts.length) {
    newQuestions.forEach((q, i) => {
      const owners = [newConcepts[i % newConcepts.length]!]
      if (r.chance(1 / 6)) owners.push(r.pick(newConcepts))
      for (const c of owners) {
        const objective = c.objectives[r.int(c.objectives.length)]!.id
        if (!c.assessments.some((a) => a.id === q.id)) c.assessments.push({ kind: 'question', id: q.id, objective, dimensions: r.pick(dims) })
      }
    })
    newExercises.forEach((e, i) => {
      const c = newConcepts[(i * 13) % newConcepts.length]!
      c.assessments.push({ kind: 'exercise', id: e.id, objective: c.objectives.at(-1)!.id, dimensions: ['application'] })
    })
  }
  out.knowledge.push(...newConcepts)

  // Lessons: clones of real lessons, re-pointed at a generated concept and its own questions.
  const lessonTemplates = real.lessons
  const nLessons = add(profile.lessons, real.lessons.length)
  for (let i = 0; i < nLessons && newConcepts.length; i++) {
    const c = newConcepts[i % newConcepts.length]!
    const t = lessonTemplates[i % lessonTemplates.length]!
    const l = clone(t) as Lesson
    l.id = `${SYN_PREFIX}l-${i}`
    l.title = `${t.title.slice(0, 70)} ${i}`
    l.objectives = c.objectives.slice(0, 2).map((o) => ({ concept: c.id, objective: o.id }))
    l.level = c.objectives[0]!.level
    l.prerequisites = [...c.prerequisites]
    const own = c.assessments.filter((a) => a.kind === 'question').map((a) => a.id)
    let k = 0
    const ref = () => ({ kind: 'question' as const, id: own.length ? own[k++ % own.length]! : newQuestions[r.int(newQuestions.length)]!.id })
    l.segments = l.segments.map((s): Segment => {
      switch (s.type) {
        case 'prerequisites':
          return l.prerequisites.length ? { ...s, concepts: [...l.prerequisites] } : { ...s, concepts: [c.id] }
        case 'diagnostic':
          return { ...s, items: s.items.map(() => ref()) }
        case 'worked-example': {
          const { next: _n, ...rest } = s
          return rest
        }
        case 'guided':
        case 'recall':
        case 'application':
        case 'transfer':
          return { ...s, item: ref() }
        default:
          return s
      }
    })
    l.resources = []
    l.review = syntheticReview(l.review)
    out.lessons.push(l)
    out.sources[`lesson:${l.id}`] = 'bench/synthetic'
    c.resources.push({ kind: 'lesson', id: l.id })
  }
  return out
}

/** Every generated id in a curriculum, for leak checks. */
export function syntheticIds(raw: RawContent): string[] {
  return [...raw.questions, ...raw.exercises, ...raw.knowledge, ...raw.lessons].map((x) => x.id).filter((id) => id.startsWith(SYN_PREFIX))
}
