/**
 * Start-up metadata: the fields of the large content kinds that the app needs before any
 * full item is opened (progress replay, mastery, planning, lists, search by title).
 *
 * The metadata is not written by hand. `projectMeta` derives it from the canonical content;
 * the build runs it on the content repository (vite.config.ts, `virtual:content-meta`), and
 * tests check that the generated module equals the projection of the content as it is now.
 * Small content kinds (the concept registry, paths, glossary, visualizer entries and others)
 * are loaded whole at start-up from their own files and need no metadata.
 */
import type { IncidentScenario, Question, SystemDesignScenario } from '@/domain/content/schema'
import type { Exercise } from '@/domain/content/exercise'
import type { Lesson } from '@/domain/content/lesson'
import type { Primer } from '@/domain/content/primer'
import type { Project } from '@/domain/content/project'

type Review = Question['review']
/** Review status only: the full record, with its checks and limitations, is shown with the full item. */
type ReviewMeta = Pick<Review, 'status'>

export type QuestionMeta = Pick<Question, 'id' | 'rev' | 'module' | 'subtopic' | 'tags' | 'difficulty' | 'format' | 'interaction' | 'title' | 'estimatedSeconds' | 'flags'> & { review: ReviewMeta }
/**
 * `studio` and `lab` are present, as empty objects, when the full item is enriched, so that a
 * test such as `d.studio && …` gives the same answer for metadata and for the full item.
 */
export type DesignMeta = Pick<SystemDesignScenario, 'id' | 'rev' | 'title' | 'summary' | 'difficulty' | 'tags' | 'relatedModules' | 'estimatedMinutes'> & {
  review: ReviewMeta
  studio?: object | undefined
  /** Ids only, for counts in lists. */
  injections: Pick<SystemDesignScenario['injections'][number], 'id'>[]
}
/**
 * `lab` and `leadership` are present, as empty objects, when the full incident has them: lists can mark an
 * enriched incident or an optional leadership rehearsal without loading the incident itself.
 */
export type IncidentMeta = Pick<IncidentScenario, 'id' | 'rev' | 'title' | 'module' | 'subtopic' | 'difficulty' | 'tags' | 'budgetMinutes'> & {
  review: ReviewMeta
  /** Part 9A: each key step with the steps that substitute for it, for judging a diagnosis (domain/evidence). */
  keySteps?: string[][]
  lab?: object | undefined
  leadership?: object | undefined
}
export type ExerciseMeta = Pick<Exercise, 'id' | 'rev' | 'module' | 'subtopic' | 'tags' | 'difficulty' | 'title' | 'estimatedMinutes' | 'kind'> & { review: ReviewMeta }
export type LessonMeta = Pick<Lesson, 'id' | 'title' | 'objectives' | 'level' | 'prerequisites' | 'minutes' | 'completion' | 'resources'> & {
  segments: Pick<Lesson['segments'][number], 'id' | 'title' | 'type'>[]
  review: ReviewMeta
}
export type PrimerMeta = Pick<Primer, 'module' | 'subtopic'> & { review: ReviewMeta }
/** What the catalogue, search, paths and the daily plan need; the specification loads on demand. */
export type ProjectMeta = Pick<Project, 'id' | 'rev' | 'title' | 'summary' | 'domain' | 'level' | 'language' | 'technologies' | 'hours' | 'prerequisites' | 'objectives'> & {
  stages: Pick<Project['stages'][number], 'id' | 'title' | 'hours' | 'dependsOn' | 'optional'>[]
  /** The kinds of the independent assessment items the project links to (P6.10). */
  assessment: Pick<Project['assessment'][number], 'kind'>[]
  review: ReviewMeta
}

export interface ContentMeta {
  questions: QuestionMeta[]
  designs: DesignMeta[]
  incidents: IncidentMeta[]
  exercises: ExerciseMeta[]
  lessons: LessonMeta[]
  primers: PrimerMeta[]
  projects: ProjectMeta[]
}

/** The large kinds, as the repository loads them in full. */
export interface LargeContent {
  questions: Question[]
  designs: SystemDesignScenario[]
  incidents: IncidentScenario[]
  exercises: Exercise[]
  lessons: Lesson[]
  primers: Primer[]
  /** Engineering projects (Part 6). */
  projects: Project[]
}

const review = (r: Review): ReviewMeta => ({ status: r.status })

/** Each key step of an incident with the steps that substitute for it (another route to the same evidence). */
export function incidentKeySteps(steps: IncidentScenario['steps']): string[][] {
  return steps.filter((s) => s.value === 'key').map((k) => [k.id, ...steps.filter((s) => s.substitutes === k.id).map((s) => s.id)])
}

/** Copies the listed keys that are present, so optional fields stay absent rather than undefined. */
function pick<T extends object, K extends keyof T>(item: T, keys: readonly K[]): Pick<T, K> {
  const out = {} as Pick<T, K>
  for (const key of keys) if (item[key] !== undefined) out[key] = item[key]
  return out
}

export function projectMeta(full: LargeContent): ContentMeta {
  return {
    questions: full.questions.map((q) => ({
      ...pick(q, ['id', 'rev', 'module', 'subtopic', 'tags', 'difficulty', 'format', 'interaction', 'title', 'estimatedSeconds', 'flags']),
      review: review(q.review),
    })),
    designs: full.designs.map((d) => ({
      ...pick(d, ['id', 'rev', 'title', 'summary', 'difficulty', 'tags', 'relatedModules', 'estimatedMinutes']),
      review: review(d.review),
      injections: d.injections.map((x) => ({ id: x.id })),
      ...(d.studio && { studio: {} }),
    })),
    incidents: full.incidents.map((i) => ({
      ...pick(i, ['id', 'rev', 'title', 'module', 'subtopic', 'difficulty', 'tags', 'budgetMinutes']),
      review: review(i.review),
      keySteps: incidentKeySteps(i.steps),
      ...(i.lab && { lab: {} }),
      ...(i.leadership && { leadership: {} }),
    })),
    exercises: full.exercises.map((e) => ({ ...pick(e, ['id', 'rev', 'module', 'subtopic', 'tags', 'difficulty', 'title', 'estimatedMinutes', 'kind']), review: review(e.review) })),
    lessons: full.lessons.map((l) => ({
      ...pick(l, ['id', 'title', 'objectives', 'level', 'prerequisites', 'minutes', 'completion', 'resources']),
      segments: l.segments.map((s) => ({ id: s.id, title: s.title, type: s.type })),
      review: review(l.review),
    })),
    primers: full.primers.map((p) => ({ ...pick(p, ['module', 'subtopic']), review: review(p.review) })),
    projects: full.projects.map((p) => ({
      ...pick(p, ['id', 'rev', 'title', 'summary', 'domain', 'level', 'language', 'technologies', 'hours', 'prerequisites', 'objectives']),
      stages: p.stages.map((s) => pick(s, ['id', 'title', 'hours', 'dependsOn', 'optional'])),
      assessment: p.assessment.map((a) => ({ kind: a.kind })),
      review: review(p.review),
    })),
  }
}
