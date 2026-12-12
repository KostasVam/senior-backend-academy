/**
 * The curriculum catalogue (Part 8.0, P8.0.3): a compact, versioned list of every resource a
 * learner can open, for an external AI coach that must find curriculum resources selectively
 * instead of loading the whole content. docs/CURRICULUM_CATALOGUE.md is the contract.
 *
 * - Content only: the builder takes the content and nothing else. No learner data, no clock.
 * - No answer text: a question is described by its title only, a flashcard by its front.
 * - Deterministic: the same content gives the same catalogue and the same `curriculumVersion`.
 *
 * Pure TypeScript with no Node or DOM API, so that it can be bundled into an edge function.
 */
import { CURRICULUM, subtopicDef } from '@/content/curriculum'
import { fingerprint } from '@/content-tools/fingerprint'
import type { Exercise } from '@/domain/content/exercise'
import type { Comparison, KnowledgePath } from '@/domain/content/explorer'
import type { GlossaryTerm } from '@/domain/content/glossary'
import {
  RELEVANCE,
  type Concept,
  type Relevance,
  type ResourceKind,
  type ResourceRef,
} from '@/domain/content/knowledge'
import type { Lesson } from '@/domain/content/lesson'
import { resourceManifest } from '@/domain/content/manifest'
import type { Primer } from '@/domain/content/primer'
import type { Project } from '@/domain/content/project'
import {
  catalogueRoute,
  RESOURCE_DESCRIPTORS,
  type AssessmentMode,
  type CatalogueKind,
} from '@/domain/content/resources'
import type {
  ConceptCard,
  Difficulty,
  IncidentScenario,
  ModuleId,
  Question,
  SystemDesignScenario,
} from '@/domain/content/schema'
import { coreConcepts, type Specialization } from '@/domain/content/specialization'
import type { Visualizer } from '@/domain/content/visualizer'
import { stripMarkdown } from '@/ui/stripMarkdown'

export const CATALOGUE_FORMAT = 'sba-curriculum-catalogue'
export const CATALOGUE_SCHEMA_VERSION = 1

/** Kinds in catalogue order. Search ranks earlier groups first on equal scores (see search.ts). */
export const CATALOGUE_KINDS = [
  'concept',
  'comparison',
  'path',
  'specialization',
  'visualizer',
  'project',
  'lesson',
  'primer',
  'design',
  'incident',
  'exercise',
  'flashcard',
  'question',
] as const satisfies readonly CatalogueKind[]
export type CatalogueEntryKind = (typeof CATALOGUE_KINDS)[number]

/**
 * The content the catalogue is built from. Content kinds only: the builder has no parameter
 * through which learner data could reach it.
 */
export interface CatalogueContent {
  /** The concept registry. */
  knowledge: readonly Concept[]
  glossary: readonly GlossaryTerm[]
  lessons: readonly Lesson[]
  primers: readonly Primer[]
  visualizers: readonly Visualizer[]
  questions: readonly Question[]
  /** Flashcards (concept cards). */
  concepts: readonly ConceptCard[]
  exercises: readonly Exercise[]
  projects: readonly Project[]
  designs: readonly SystemDesignScenario[]
  incidents: readonly IncidentScenario[]
  specializations: readonly Specialization[]
  paths: readonly KnowledgePath[]
  comparisons: readonly Comparison[]
}
export const CATALOGUE_CONTENT_KEYS = [
  'knowledge',
  'glossary',
  'lessons',
  'primers',
  'visualizers',
  'questions',
  'concepts',
  'exercises',
  'projects',
  'designs',
  'incidents',
  'specializations',
  'paths',
  'comparisons',
] as const satisfies readonly (keyof CatalogueContent)[]

export type ReviewStatus = 'draft' | 'reviewed' | 'verified'

/** One resource. Empty lists and absent values are omitted to keep the catalogue small. */
export interface CatalogueEntry {
  /** `kind:id`, for example `question:kafka-isr-basics` or `project:lru-cache/eviction`. */
  ref: string
  kind: CatalogueEntryKind
  title: string
  /** At most SUMMARY_MAX characters of plain text. Never answer text; absent for questions and flashcards. */
  summary?: string
  modules?: string[]
  subtopic?: string
  /** Foundation domain, for concepts. */
  domain?: string
  /** Registry concepts the resource serves. */
  concepts?: string[]
  /** `concept/objective` ids with their level. */
  objectives?: { id: string; level: number }[]
  /** Registry concepts to understand first. */
  prerequisites?: string[]
  /** For concepts: related concepts in the registry. */
  related?: string[]
  difficulty?: Difficulty
  levels?: number[]
  /** Interview relevance of the objectives served, most central first. */
  relevance?: Relevance[]
  /** An estimate. */
  minutes?: number
  /** Incidents: the investigation budget, in simulated minutes. */
  budgetMinutes?: number
  review?: ReviewStatus
  assessment: AssessmentMode
  producesEvidence: boolean
  /** The hash route that opens it, for example `/question/x` (the app URL is `#/question/x`). */
  route: string
  /** Projects only: their technologies. Item tags are never published: they can name the defect or the answer. */
  tags?: string[]
  /**
   * Coarse technologies from a fixed vocabulary (TECHNOLOGIES), for the technology filter. Search
   * never echoes them in results.
   */
  technologies?: string[]
  /** Other names: concept aliases with glossary terms, or the options of a comparison. */
  aliases?: string[]
}

export interface Catalogue {
  format: typeof CATALOGUE_FORMAT
  schemaVersion: typeof CATALOGUE_SCHEMA_VERSION
  /** 16 hex digits over every catalogued content item; changes whenever any of them changes. */
  curriculumVersion: string
  generatedFrom: { counts: Record<CatalogueEntryKind, number> }
  entries: CatalogueEntry[]
}

export const SUMMARY_MAX = 160

/** Plain text, cut at a word boundary to at most `max` characters. */
export function shorten(markdown: string, max = SUMMARY_MAX): string {
  const text = stripMarkdown(markdown)
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`
}

/** Code-unit order: the same in every JavaScript runtime, unlike localeCompare. */
export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

const RELEVANCE_RANK = new Map(RELEVANCE.map((r, i) => [r, i]))
const sortedRelevance = (values: Iterable<Relevance>): Relevance[] =>
  [...new Set(values)].sort((a, b) => RELEVANCE_RANK.get(a)! - RELEVANCE_RANK.get(b)!)
const uniqSorted = (values: Iterable<string>): string[] => [...new Set(values)].sort(compareText)
const minutesOfHours = (hours: { min: number; max: number }) => Math.round(((hours.min + hours.max) / 2) * 60)

export const parseRef = (ref: string): { kind: string; id: string } | undefined => {
  const at = ref.indexOf(':')
  return at > 0 ? { kind: ref.slice(0, at), id: ref.slice(at + 1) } : undefined
}

/** Drops empty lists and undefined values. */
function compact(entry: CatalogueEntry): CatalogueEntry {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(entry)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0)) continue
    out[k] = v
  }
  return out as unknown as CatalogueEntry
}

/** The raw content item behind each catalogue ref, for the version and for the tests. */
export function catalogueItems(content: CatalogueContent): { ref: string; item: object }[] {
  const items: { ref: string; item: object }[] = []
  const add = (kind: CatalogueEntryKind, id: string, item: object) => items.push({ ref: `${kind}:${id}`, item })
  for (const c of content.knowledge) add('concept', c.id, c)
  for (const c of content.comparisons) add('comparison', c.id, c)
  for (const p of content.paths) add('path', p.id, p)
  for (const s of content.specializations) add('specialization', s.id, s)
  for (const v of content.visualizers) add('visualizer', v.id, v)
  for (const p of content.projects) {
    add('project', p.id, p)
    for (const s of p.stages) add('project', `${p.id}/${s.id}`, s)
  }
  for (const l of content.lessons) add('lesson', l.id, l)
  for (const p of content.primers) add('primer', `${p.module}/${p.subtopic}`, p)
  for (const d of content.designs) add('design', d.id, d)
  for (const i of content.incidents) add('incident', i.id, i)
  for (const e of content.exercises) add('exercise', e.id, e)
  for (const f of content.concepts) add('flashcard', f.id, f)
  for (const q of content.questions) add('question', q.id, q)
  return items
}

/**
 * One fingerprint over every catalogued item (and the glossary and module list, which the
 * catalogue also reads), each fingerprinted with `fingerprint()` and sorted by ref.
 */
export function curriculumVersion(content: CatalogueContent): string {
  // fingerprint() leaves out the review record; its status is part of the catalogue, so it is added back.
  const parts = catalogueItems(content).map(({ ref, item }) => {
    const status = (item as { review?: { status?: string } }).review?.status ?? '-'
    return `${ref}=${fingerprint(item as Record<string, unknown>)}:${status}`
  })
  for (const t of content.glossary) parts.push(`glossary:${t.term}:${t.context}=${fingerprint({ ...t })}`)
  for (const m of CURRICULUM) parts.push(`module:${m.id}=${fingerprint({ ...m })}`)
  parts.sort(compareText)
  return fingerprint({ schemaVersion: CATALOGUE_SCHEMA_VERSION, items: parts })
}

/**
 * The coarse technology vocabulary. An entry's technologies are the vocabulary words among its
 * tags, plus those its module implies. Words this broad cannot name a defect or an answer.
 */
export const TECHNOLOGIES = [
  'java',
  'jvm',
  'spring',
  'hibernate',
  'python',
  'asyncio',
  'sql',
  'postgresql',
  'mysql',
  'kafka',
  'rabbitmq',
  'redis',
  'kubernetes',
  'docker',
  'grpc',
  'http',
  'tls',
  'oauth',
  'jwt',
  'linux',
  'terraform',
  'prometheus',
  'opentelemetry',
  'elasticsearch',
  'mongodb',
  'cassandra',
  'nginx',
  'pytest',
  'junit',
  'maven',
] as const
const TECHNOLOGY_SET = new Set<string>(TECHNOLOGIES)
const MODULE_TECHNOLOGIES: Partial<Record<string, string[]>> = {
  'java-jvm': ['java', 'jvm'],
  'collections-streams': ['java'],
  concurrency: ['java'],
  'spring-hibernate': ['spring', 'hibernate', 'java'],
  python: ['python'],
  databases: ['sql'],
  kafka: ['kafka'],
  rabbitmq: ['rabbitmq'],
  'redis-caching': ['redis'],
  infrastructure: ['kubernetes', 'linux'],
}
function technologiesOf(modules: readonly string[], tags: readonly string[]): string[] {
  return uniqSorted([
    ...modules.flatMap((m) => MODULE_TECHNOLOGIES[m] ?? []),
    ...tags.map((t) => t.toLowerCase()).filter((t) => TECHNOLOGY_SET.has(t)),
  ])
}

/**
 * Question formats whose task is to find or explain a cause from evidence. For them the concept
 * a question assesses is the diagnosis (an identify-bug item mapped to `lost-update` names its
 * bug), so their entries carry no concepts. Formats that ask about a topic the prompt itself
 * names (choice, recall, estimation, comparison, open questions) keep their concepts.
 */
export const DIAGNOSTIC_FORMATS: ReadonlySet<string> = new Set([
  'identify-bug',
  'concurrency-issue',
  'predict-output',
  'sql-analysis',
  'execution-plan',
  'logs-metrics',
  'case-study',
])

export function buildCatalogue(content: CatalogueContent): Catalogue {
  const byId = new Map(content.knowledge.map((c) => [c.id, c]))
  const conceptModules = (ids: Iterable<string>) =>
    uniqSorted([...ids].flatMap((id) => byId.get(id)?.modules.map((m) => m.module) ?? []))
  const objectiveOf = (concept: string, objective: string) =>
    byId.get(concept)?.objectives.find((o) => o.id === objective)
  const objectivesOf = (pairs: readonly { concept: string; objective: string }[]) => {
    const seen = new Set<string>()
    const out: { id: string; level: number }[] = []
    const relevance: Relevance[] = []
    for (const { concept, objective } of pairs) {
      const id = `${concept}/${objective}`
      const o = objectiveOf(concept, objective)
      if (seen.has(id) || !o) continue
      seen.add(id)
      out.push({ id, level: o.level })
      relevance.push(o.relevance)
    }
    out.sort((a, b) => compareText(a.id, b.id))
    return { objectives: out, relevance: sortedRelevance(relevance) }
  }
  const descriptor = (kind: CatalogueEntryKind) =>
    kind in RESOURCE_DESCRIPTORS
      ? RESOURCE_DESCRIPTORS[kind as ResourceKind]
      : { assessment: 'none' as const, producesEvidence: false }
  const base = (kind: CatalogueEntryKind, id: string) => {
    const route = catalogueRoute(kind, id)
    if (!route) throw new Error(`No route for ${kind}:${id}`)
    const { assessment, producesEvidence } = descriptor(kind)
    return { ref: `${kind}:${id}`, kind, assessment, producesEvidence, route }
  }
  /** Concepts, objectives and prerequisites from the resource manifest (manifest.ts). */
  const fromManifest = (ref: ResourceRef) => {
    const m = resourceManifest(ref, content.knowledge, content.lessons)
    const { objectives, relevance } = objectivesOf(
      m.concepts.flatMap((c) => c.objectives.map((objective) => ({ concept: c.concept, objective }))),
    )
    return {
      concepts: uniqSorted(m.concepts.map((c) => c.concept)),
      objectives,
      relevance,
      prerequisites: m.prerequisites,
      levels: m.levels,
    }
  }

  // Glossary terms are other names of the concepts they point to.
  const glossaryNames = new Map<string, string[]>()
  for (const t of content.glossary)
    for (const c of t.concepts) glossaryNames.set(c, [...(glossaryNames.get(c) ?? []), t.term, t.expansion])

  const entries: CatalogueEntry[] = []
  const push = (e: CatalogueEntry) => entries.push(compact(e))

  for (const c of content.knowledge) {
    const { objectives, relevance } = objectivesOf(c.objectives.map((o) => ({ concept: c.id, objective: o.id })))
    push({
      ...base('concept', c.id),
      title: c.title,
      summary: shorten(c.summary),
      modules: uniqSorted(c.modules.map((m) => m.module)),
      domain: c.domain,
      objectives,
      prerequisites: uniqSorted(c.prerequisites),
      related: uniqSorted(c.related),
      levels: [...new Set(objectives.map((o) => o.level))].sort((a, b) => a - b),
      relevance,
      review: c.review.status,
      aliases: [...new Set([...c.aliases, ...(glossaryNames.get(c.id) ?? [])])],
    })
  }
  for (const c of content.comparisons)
    push({
      ...base('comparison', c.id),
      title: c.title,
      summary: shorten(c.sharedPurpose),
      modules: conceptModules(c.concepts),
      concepts: uniqSorted(c.concepts),
      review: c.review.status,
      aliases: c.options.map((o) => o.label),
    })
  for (const p of content.paths) {
    const concepts = p.steps.filter((s) => s.kind === 'concept').map((s) => s.ref)
    push({
      ...base('path', p.id),
      title: p.title,
      summary: shorten(p.goal),
      modules: conceptModules(concepts),
      concepts: uniqSorted(concepts),
      review: p.review.status,
    })
  }
  for (const s of content.specializations) {
    const concepts = coreConcepts(s)
    push({
      ...base('specialization', s.id),
      title: s.title,
      summary: shorten(s.summary),
      modules: conceptModules(concepts),
      concepts: uniqSorted(concepts),
      prerequisites: uniqSorted(s.foundations),
      review: s.review.status,
    })
  }
  for (const v of content.visualizers) {
    const { objectives, relevance } = objectivesOf(v.objectives)
    const concepts = v.objectives.map((o) => o.concept)
    push({
      ...base('visualizer', v.id),
      title: v.title,
      summary: shorten(v.summary),
      modules: conceptModules(concepts),
      concepts: uniqSorted(concepts),
      objectives,
      prerequisites: uniqSorted(v.prerequisites),
      levels: [v.level],
      relevance,
      minutes: v.minutes,
      review: v.review.status,
    })
  }
  for (const p of content.projects) {
    const tags = uniqSorted(p.technologies.map((t) => t.toLowerCase()))
    const concepts = p.objectives.map((o) => o.concept)
    const technologies = technologiesOf(conceptModules(concepts), tags)
    const { objectives, relevance } = objectivesOf(p.objectives)
    push({
      ...base('project', p.id),
      title: p.title,
      summary: shorten(p.summary),
      modules: conceptModules(concepts),
      concepts: uniqSorted(concepts),
      objectives,
      prerequisites: uniqSorted(p.prerequisites),
      levels: [p.level],
      relevance,
      minutes: minutesOfHours(p.hours),
      review: p.review.status,
      tags,
      technologies,
    })
    for (const s of p.stages) {
      const stage = objectivesOf(s.objectives)
      const stageConcepts = s.objectives.map((o) => o.concept)
      push({
        ...base('project', `${p.id}/${s.id}`),
        title: `${p.title}: ${s.title}`,
        summary: shorten(s.goal),
        modules: conceptModules(stageConcepts),
        concepts: uniqSorted(stageConcepts),
        objectives: stage.objectives,
        levels: [p.level],
        relevance: stage.relevance,
        minutes: minutesOfHours(s.hours),
        review: p.review.status,
        tags,
        technologies,
      })
    }
  }
  for (const l of content.lessons) {
    const { objectives, relevance } = objectivesOf(l.objectives)
    const concepts = l.objectives.map((o) => o.concept)
    const first = objectiveOf(l.objectives[0]!.concept, l.objectives[0]!.objective)
    push({
      ...base('lesson', l.id),
      title: l.title,
      ...(first ? { summary: shorten(first.text) } : {}),
      modules: conceptModules(concepts),
      concepts: uniqSorted(concepts),
      objectives,
      prerequisites: uniqSorted(l.prerequisites),
      levels: [l.level],
      relevance,
      minutes: l.minutes,
      review: l.review.status,
    })
  }
  for (const p of content.primers) {
    const id = `${p.module}/${p.subtopic}`
    const m = fromManifest({ kind: 'primer', id })
    push({
      ...base('primer', id),
      title: subtopicDef(p.module as ModuleId, p.subtopic)?.title ?? p.subtopic,
      summary: shorten(p.summary),
      modules: [p.module],
      subtopic: p.subtopic,
      concepts: m.concepts,
      prerequisites: m.prerequisites,
      review: p.review.status,
    })
  }
  // Designs and incidents carry no tags, concepts or objectives: tags such as `split-brain` and the
  // assessed concepts name the cause or the reference design. The summary is the brief or the alert.
  for (const d of content.designs) {
    const modules = uniqSorted(['system-design', ...d.relatedModules])
    push({
      ...base('design', d.id),
      title: d.title,
      summary: shorten(d.summary),
      modules,
      difficulty: d.difficulty,
      minutes: d.estimatedMinutes,
      review: d.review.status,
      technologies: technologiesOf(modules, d.tags),
    })
  }
  for (const i of content.incidents)
    push({
      ...base('incident', i.id),
      title: i.title,
      // The alert is what the learner is paged with; it must not name the cause (schema.ts).
      summary: shorten(i.alert),
      modules: [i.module],
      subtopic: i.subtopic,
      difficulty: i.difficulty,
      budgetMinutes: i.budgetMinutes,
      review: i.review.status,
      technologies: technologiesOf([i.module], i.tags),
    })
  for (const e of content.exercises) {
    const m = fromManifest({ kind: 'exercise', id: e.id })
    push({
      ...base('exercise', e.id),
      title: e.title,
      summary: shorten(e.prompt),
      modules: [e.module],
      subtopic: e.subtopic,
      ...m,
      difficulty: e.difficulty,
      minutes: e.estimatedMinutes,
      review: e.review.status,
      technologies: technologiesOf([e.module], [...e.tags, e.kind]),
    })
  }
  for (const f of content.concepts)
    push({
      ...base('flashcard', f.id),
      // The front only: the back is the answer.
      title: shorten(f.front, 120),
      modules: [f.module],
      subtopic: f.subtopic,
      technologies: technologiesOf([f.module], f.tags),
    })
  for (const q of content.questions) {
    const m = fromManifest({ kind: 'question', id: q.id })
    // The title only: titles must not give away the answer (schema.ts); the explanation is never used.
    // Questions are most of the catalogue, so they omit what their concepts already say
    // (objectives, levels, prerequisites): see docs/CURRICULUM_CATALOGUE.md, "Size". Their tags are
    // never published, and diagnostic formats carry no concepts (DIAGNOSTIC_FORMATS).
    push({
      ...base('question', q.id),
      title: q.title,
      modules: [q.module],
      subtopic: q.subtopic,
      ...(DIAGNOSTIC_FORMATS.has(q.format) ? {} : { concepts: m.concepts }),
      relevance: m.relevance,
      difficulty: q.difficulty,
      minutes: Math.max(1, Math.round(q.estimatedSeconds / 60)),
      review: q.review.status,
      technologies: technologiesOf([q.module], q.tags),
    })
  }

  const counts = Object.fromEntries(CATALOGUE_KINDS.map((k) => [k, 0])) as Record<CatalogueEntryKind, number>
  for (const e of entries) counts[e.kind] += 1
  return {
    format: CATALOGUE_FORMAT,
    schemaVersion: CATALOGUE_SCHEMA_VERSION,
    curriculumVersion: curriculumVersion(content),
    generatedFrom: { counts },
    entries,
  }
}
