/**
 * Loads all content files and builds the in-memory index.
 *
 * Content is discovered with import.meta.glob, so adding a file under
 * src/content/ is enough: no registry and no UI code needs to change.
 * Each file becomes its own lazy chunk; all are fetched in parallel at start-up.
 */
import type {
  ConceptCard,
  IncidentScenario,
  ModuleId,
  Question,
  SystemDesignScenario,
  Track,
} from '@/domain/content/schema'
import type { Exercise } from '@/domain/content/exercise'
import type { Primer } from '@/domain/content/primer'
import type { Concept, FoundationTopic } from '@/domain/content/knowledge'
import type { Lesson } from '@/domain/content/lesson'
import type { HandbookEntry } from '@/domain/content/handbook'
import type { GlossaryTerm } from '@/domain/content/glossary'
import type { Comparison, KnowledgePath } from '@/domain/content/explorer'
import type { Visualizer } from '@/domain/content/visualizer'
import { subtopicKey } from './curriculum'

type Loader<T> = () => Promise<{ default: T }>

const questionFiles = import.meta.glob('./modules/*/*.ts') as Record<string, Loader<Question[]>>
const conceptFiles = import.meta.glob('./concepts/*.ts') as Record<string, Loader<ConceptCard[]>>
const designFiles = import.meta.glob('./designs/*.ts') as Record<string, Loader<SystemDesignScenario>>
const incidentFiles = import.meta.glob('./incidents/*.ts') as Record<string, Loader<IncidentScenario>>
const exerciseFiles = import.meta.glob('./exercises/*.ts') as Record<string, Loader<Exercise[]>>
const primerFiles = import.meta.glob('./primers/*.ts') as Record<string, Loader<Primer[]>>
const trackFiles = import.meta.glob('./tracks/*.ts') as Record<string, Loader<Track>>
const knowledgeFiles = import.meta.glob('./knowledge/concepts/*.ts') as Record<string, Loader<Concept[]>>
const foundationFiles = import.meta.glob('./knowledge/foundations/*.ts') as Record<string, Loader<FoundationTopic[]>>
const lessonFiles = import.meta.glob('./lessons/*.ts') as Record<string, Loader<Lesson[]>>
const handbookFiles = import.meta.glob('./knowledge/handbook.ts') as Record<string, Loader<HandbookEntry[]>>
const glossaryFiles = import.meta.glob('./knowledge/glossary.ts') as Record<string, Loader<GlossaryTerm[]>>
const comparisonFiles = import.meta.glob('./knowledge/comparisons/*.ts') as Record<string, Loader<Comparison[]>>
const pathFiles = import.meta.glob('./paths/*.ts') as Record<string, Loader<KnowledgePath[]>>
const visualizerFiles = import.meta.glob('./visualizers/*.ts') as Record<string, Loader<Visualizer>>

export interface RawContent {
  questions: Question[]
  concepts: ConceptCard[]
  designs: SystemDesignScenario[]
  incidents: IncidentScenario[]
  tracks: Track[]
  /** Code Lab exercises: SQL and Python that runs in the browser. */
  exercises: Exercise[]
  /** One short orientation per subtopic. */
  primers: Primer[]
  /** The concept registry. Not to be confused with `concepts`, which are flashcards. */
  knowledge: Concept[]
  /** The foundations checklist with its audit. */
  foundations: FoundationTopic[]
  /** Lessons over registry concepts. */
  lessons: Lesson[]
  /** Which lesson segments explain each concept, for lessons that teach several (handbook.ts). */
  handbook: HandbookEntry[]
  /** Abbreviations and alternate terms, for search. */
  glossary: GlossaryTerm[]
  /** Side-by-side pages for commonly confused ideas. */
  comparisons: Comparison[]
  /** Ordered routes across foundation domains towards a backend skill. */
  paths: KnowledgePath[]
  /** Interactive visualizers: the text side; models live in src/domain/sim. */
  visualizers: Visualizer[]
  /** Source file of each top-level item id, for validator messages. */
  sources: Record<string, string>
}

async function loadAll<T>(files: Record<string, Loader<T>>, only?: string): Promise<[string, T][]> {
  const entries = Object.entries(files)
    .filter(([path]) => !only || path.includes(only))
    .sort(([a], [b]) => a.localeCompare(b))
  return Promise.all(entries.map(async ([path, load]) => [path, (await load()).default] as [string, T]))
}

/** @param only optional path fragment; when given, only matching files are loaded. */
export async function loadRawContent(only?: string): Promise<RawContent> {
  const [q, c, d, i, t, e, p, k, f, l, h, g, cmp, pth, vis] = await Promise.all([
    loadAll(questionFiles, only),
    loadAll(conceptFiles, only),
    loadAll(designFiles, only),
    loadAll(incidentFiles, only),
    loadAll(trackFiles, only),
    loadAll(exerciseFiles, only),
    loadAll(primerFiles, only),
    loadAll(knowledgeFiles, only),
    loadAll(foundationFiles, only),
    loadAll(lessonFiles, only),
    loadAll(handbookFiles, only),
    loadAll(glossaryFiles, only),
    loadAll(comparisonFiles, only),
    loadAll(pathFiles, only),
    loadAll(visualizerFiles, only),
  ])
  const sources: Record<string, string> = {}
  const flat = <T extends { id: string }>(pairs: [string, T[] | T][]): T[] =>
    pairs.flatMap(([path, value]) => {
      const list = Array.isArray(value) ? value : [value]
      for (const item of list) if (item && typeof item === 'object' && 'id' in item) sources[item.id] ??= path
      return list
    })
  return {
    questions: flat(q),
    concepts: flat(c),
    designs: flat(d),
    incidents: flat(i),
    tracks: flat(t),
    exercises: flat(e),
    primers: p.flatMap(([, list]) => list),
    knowledge: k.flatMap(([path, list]) => {
      for (const c of list) sources[`concept:${c.id}`] ??= path
      return list
    }),
    foundations: f.flatMap(([, list]) => list),
    lessons: l.flatMap(([path, list]) => {
      for (const x of list) sources[`lesson:${x.id}`] ??= path
      return list
    }),
    handbook: h.flatMap(([, list]) => list),
    glossary: g.flatMap(([, list]) => list),
    comparisons: cmp.flatMap(([path, list]) => {
      for (const x of list) sources[`comparison:${x.id}`] ??= path
      return list
    }),
    visualizers: vis.map(([path, v]) => {
      sources[`visualizer:${v.id}`] ??= path
      return v
    }),
    paths: pth.flatMap(([path, list]) => {
      for (const x of list) sources[`path:${x.id}`] ??= path
      return list
    }),
    sources,
  }
}

export interface ContentIndex extends RawContent {
  questionById: Map<string, Question>
  designById: Map<string, SystemDesignScenario>
  incidentById: Map<string, IncidentScenario>
  conceptById: Map<string, ConceptCard>
  exerciseById: Map<string, Exercise>
  /** Keyed by `module/subtopic`. */
  primerBySubtopic: Map<string, Primer>
  knowledgeById: Map<string, Concept>
  lessonById: Map<string, Lesson>
  questionsByModule: Map<ModuleId, Question[]>
  /** Keyed by `module/subtopic`. */
  questionsBySubtopic: Map<string, Question[]>
}

export function buildIndex(raw: RawContent): ContentIndex {
  const questionsByModule = new Map<ModuleId, Question[]>()
  const questionsBySubtopic = new Map<string, Question[]>()
  for (const q of raw.questions) {
    const m = questionsByModule.get(q.module)
    if (m) m.push(q)
    else questionsByModule.set(q.module, [q])
    const key = subtopicKey(q.module, q.subtopic)
    const s = questionsBySubtopic.get(key)
    if (s) s.push(q)
    else questionsBySubtopic.set(key, [q])
  }
  return {
    ...raw,
    questionById: new Map(raw.questions.map((q) => [q.id, q])),
    designById: new Map(raw.designs.map((d) => [d.id, d])),
    incidentById: new Map(raw.incidents.map((i) => [i.id, i])),
    conceptById: new Map(raw.concepts.map((c) => [c.id, c])),
    exerciseById: new Map(raw.exercises.map((e) => [e.id, e])),
    primerBySubtopic: new Map(raw.primers.map((p) => [subtopicKey(p.module, p.subtopic), p])),
    knowledgeById: new Map(raw.knowledge.map((c) => [c.id, c])),
    lessonById: new Map(raw.lessons.map((l) => [l.id, l])),
    questionsByModule,
    questionsBySubtopic,
  }
}

let cached: Promise<ContentIndex> | undefined

export function loadContent(): Promise<ContentIndex> {
  cached ??= loadRawContent().then(buildIndex)
  return cached
}
