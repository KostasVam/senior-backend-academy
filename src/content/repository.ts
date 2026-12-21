/**
 * Loads content files and builds the in-memory index.
 *
 * Content is discovered with import.meta.glob, so adding a file under
 * src/content/ is enough: no registry and no UI code needs to change.
 * Each file becomes its own lazy chunk.
 *
 * Start-up loads two things: the small content kinds whole, from their own files, and the
 * generated metadata of the large kinds (meta.ts). That is enough for progress, planning,
 * lists and search by title. The large kinds are loaded in full when a page needs them
 * (`loadContent`); the small kinds are shared, so nothing is loaded twice.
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
import type { Project } from '@/domain/content/project'
import type { Specialization } from '@/domain/content/specialization'
import { subtopicKey } from './curriculum'
import { diagnose } from '@/domain/diagnostics'
import { anotherBuildPublished } from './published'
import type { BodyFiles, BodyRef, ContentMeta, LargeContent } from './meta'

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
const projectFiles = import.meta.glob('./projects/*.ts') as Record<string, Loader<Project>>
const specializationFiles = import.meta.glob('./specializations/*.ts') as Record<string, Loader<Specialization>>

/** Content kinds small enough to load whole at start-up. */
export interface SmallContent {
  concepts: ConceptCard[]
  tracks: Track[]
  /** The concept registry. Not to be confused with `concepts`, which are flashcards. */
  knowledge: Concept[]
  /** The foundations checklist with its audit. */
  foundations: FoundationTopic[]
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
}

export interface RawContent extends SmallContent, LargeContent {
  questions: Question[]
  designs: SystemDesignScenario[]
  incidents: IncidentScenario[]
  /** Code Lab exercises: SQL and Python that runs in the browser. */
  exercises: Exercise[]
  /** One short orientation per subtopic. */
  primers: Primer[]
  /** Lessons over registry concepts. */
  lessons: Lesson[]
  /** Engineering projects (Part 6). */
  projects: Project[]
  /** Specialization tracks over the shared curriculum (Part 6). Loaded with the full content, never at start-up. */
  specializations: Specialization[]
  /** Source file of each top-level item id, for validator messages. */
  sources: Record<string, string>
}

/** What start-up loads: the small kinds whole and the metadata of the large ones. */
export type StartupContent = SmallContent & ContentMeta

async function loadAll<T>(files: Record<string, Loader<T>>, only?: string): Promise<[string, T][]> {
  const entries = Object.entries(files)
    .filter(([path]) => !only || path.includes(only))
    .sort(([a], [b]) => a.localeCompare(b))
  return Promise.all(entries.map(async ([path, load]) => [path, (await load()).default] as [string, T]))
}

/** @param only optional path fragment; when given, only matching files are loaded. */
export function loadRawContent(only?: string): Promise<RawContent> {
  return load(only, false)
}

/** The small kinds only, for start-up. */
export async function loadSmallContent(): Promise<SmallContent> {
  const { questions: _q, designs: _d, incidents: _i, exercises: _e, primers: _p, lessons: _l, projects: _pr, specializations: _sp, sources: _s, ...small } = await load(undefined, true)
  return small
}

async function load(only: string | undefined, smallOnly: boolean): Promise<RawContent> {
  // The large kinds are skipped at start-up; their metadata comes from virtual:content-meta.
  const large = <T,>(files: Record<string, Loader<T>>) => (smallOnly ? {} : files)
  const [q, c, d, i, t, e, p, k, f, l, h, g, cmp, pth, vis, prj, spc] = await Promise.all([
    loadAll(large(questionFiles), only),
    loadAll(conceptFiles, only),
    loadAll(large(designFiles), only),
    loadAll(large(incidentFiles), only),
    loadAll(trackFiles, only),
    loadAll(large(exerciseFiles), only),
    loadAll(large(primerFiles), only),
    loadAll(knowledgeFiles, only),
    loadAll(foundationFiles, only),
    loadAll(large(lessonFiles), only),
    loadAll(handbookFiles, only),
    loadAll(glossaryFiles, only),
    loadAll(comparisonFiles, only),
    loadAll(pathFiles, only),
    loadAll(visualizerFiles, only),
    loadAll(large(projectFiles), only),
    loadAll(large(specializationFiles), only),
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
    primers: p.flatMap(([path, list]) => {
      for (const x of list) sources[`primer:${subtopicKey(x.module, x.subtopic)}`] ??= path
      return list
    }),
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
    projects: prj.map(([path, x]) => {
      sources[`project:${x.id}`] ??= path
      return x
    }),
    specializations: spc.map(([path, x]) => {
      sources[`specialization:${x.id}`] ??= path
      return x
    }),
    sources,
  }
}

type Item<C extends StartupContent, K extends keyof ContentMeta> = C[K][number]

/** Lookups over either level: `MetaIndex` at start-up, `ContentIndex` once the full content is loaded. */
export type Indexed<C extends StartupContent> = C & {
  questionById: Map<string, Item<C, 'questions'>>
  designById: Map<string, Item<C, 'designs'>>
  incidentById: Map<string, Item<C, 'incidents'>>
  conceptById: Map<string, ConceptCard>
  exerciseById: Map<string, Item<C, 'exercises'>>
  /** Keyed by `module/subtopic`. */
  primerBySubtopic: Map<string, Item<C, 'primers'>>
  knowledgeById: Map<string, Concept>
  lessonById: Map<string, Item<C, 'lessons'>>
  projectById: Map<string, Item<C, 'projects'>>
  questionsByModule: Map<ModuleId, Item<C, 'questions'>[]>
  /** Keyed by `module/subtopic`. */
  questionsBySubtopic: Map<string, Item<C, 'questions'>[]>
}

/** Everything, in full. */
export type ContentIndex = Indexed<RawContent>
/** What is available from start-up: complete for progress and lists, without item bodies. */
export type MetaIndex = Indexed<StartupContent>

export function buildIndex<C extends StartupContent>(raw: C): Indexed<C> {
  type Q = Item<C, 'questions'>
  const questionsByModule = new Map<ModuleId, Q[]>()
  const questionsBySubtopic = new Map<string, Q[]>()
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
    projectById: new Map(raw.projects.map((p) => [p.id, p])),
    questionsByModule,
    questionsBySubtopic,
  }
}

let cached: Promise<ContentIndex> | undefined

/**
 * The full content. Loaded once; concurrent callers share the same request. A failed load is
 * forgotten, so that a later call (a retry, or the next page) tries again.
 */
export function loadContent(): Promise<ContentIndex> {
  cached ??= loadRawContent().then((raw) => buildIndex(raw))
  cached.catch(() => {
    cached = undefined
  })
  return cached
}

let cachedMeta: Promise<MetaIndex> | undefined

/** What start-up needs: the small kinds whole and the generated metadata of the large ones. */
export function loadMeta(): Promise<MetaIndex> {
  cachedMeta ??= Promise.all([loadSmallContent(), import('virtual:content-meta')]).then(([small, meta]) => buildIndex({ ...small, ...meta.default }))
  cachedMeta.catch(() => {
    cachedMeta = undefined
  })
  return cachedMeta
}

// ---------------------------------------------------------------------------
// Item bodies on demand (Part 9B, P9B.4)
// ---------------------------------------------------------------------------

/** The content was published again while the page was open: what is loaded and what is asked for differ. */
export class ContentVersionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ContentVersionError'
  }
}

const bodyLoaders: Record<string, Loader<unknown>> = {
  ...questionFiles,
  ...designFiles,
  ...incidentFiles,
  ...exerciseFiles,
  ...lessonFiles,
  ...projectFiles,
  ...primerFiles,
}

/** The pause before the one retry of a content file that did not load. */
const RETRY_AFTER_MS = 500

/**
 * Loads content files by path, each once; concurrent callers share the request. A failed load is
 * retried once, then forgotten so that a later call tries again. A path the build does not have
 * (a page of an older version asking for a file that no longer exists) is a `ContentVersionError`.
 */
export function fileLoader(loaders: Readonly<Record<string, Loader<unknown>>>): (path: string) => Promise<unknown> {
  const loads = new Map<string, Promise<unknown>>()
  return (path) => {
    const existing = loads.get(path)
    if (existing) return existing
    const loader = loaders[path]
    if (!loader) return Promise.reject(new ContentVersionError(`No content file ${path} in this version of the Academy.`))
    // One retry, after a short pause, so that a brief network drop does not use up both tries.
    const load = loader()
      .catch(() => new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS)).then(() => loader()))
      .then((m) => m.default)
    loads.set(path, load)
    load.catch(() => loads.delete(path))
    return load
  }
}
const loadFile = fileLoader(bodyLoaders)

let bodyMap: Promise<BodyFiles> | undefined
function loadBodyMap(): Promise<BodyFiles> {
  // Retried once, as content files are.
  bodyMap ??= import('virtual:content-bodies')
    .catch(() => import('virtual:content-bodies'))
    .then((m) => m.default)
  bodyMap.catch(() => {
    bodyMap = undefined
  })
  return bodyMap
}

/**
 * A failed load of content files, told apart (Part 9B.1): when the site now serves another build,
 * the files of this page's build are gone or replaced, and a `ContentVersionError` says so.
 */
export async function versionAware<T>(load: Promise<T>, published: () => Promise<boolean> = anotherBuildPublished): Promise<T> {
  try {
    return await load
  } catch (error) {
    if (!(error instanceof ContentVersionError) && (await published()))
      throw new ContentVersionError('A new version of the Academy was published while this page was open.')
    throw error
  }
}

/** The files already loaded, by path, for building a partial index. */
const loadedFiles = new Map<string, unknown>()

/**
 * The bodies of the given items, with every other body loaded so far (Part 9B, P9B.4): a
 * `ContentIndex` whose lookups by id are complete for the items asked for. Lists in it
 * (`questions`, `lessons`…) hold only what is loaded: a page that needs whole lists uses
 * `loadContent`. Items the metadata does not know are ignored, as a missing id is today.
 *
 * Each loaded item is checked against the start-up metadata: an item whose revision differs
 * means the files come from another version of the Academy, and a `ContentVersionError` says
 * so rather than mixing versions.
 */
export async function loadItems(refs: readonly BodyRef[], meta: MetaIndex): Promise<ContentIndex> {
  return versionAware(loadItemsNow(refs, meta))
}

async function loadItemsNow(refs: readonly BodyRef[], meta: MetaIndex): Promise<ContentIndex> {
  const map = await loadBodyMap()
  const paths = [...new Set(refs.flatMap((r) => (map.of[`${r.kind}:${r.id}`] === undefined ? [] : [map.files[map.of[`${r.kind}:${r.id}`]!]!])))]
  diagnose('content-items', { items: refs.length, files: paths.length, cached: paths.filter((p) => loadedFiles.has(p)).length })
  const values = await Promise.all(paths.map(async (p) => [p, await loadFile(p)] as const))
  for (const [p, v] of values) loadedFiles.set(p, v)
  const pick = <T,>(files: Record<string, Loader<T>>): [string, T][] =>
    [...loadedFiles].filter(([p]) => p in files).sort(([a], [b]) => a.localeCompare(b)) as [string, T][]
  const listOf = <T,>(pairs: [string, T | T[]][]): T[] => pairs.flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
  const large = {
    questions: listOf(pick(questionFiles)),
    designs: listOf(pick(designFiles)),
    incidents: listOf(pick(incidentFiles)),
    exercises: listOf(pick(exerciseFiles)),
    lessons: listOf(pick(lessonFiles)),
    projects: listOf(pick(projectFiles)),
  }
  checkRevisions(large, meta)
  // Primer bodies loaded so far replace their metadata (Part 9B.1: a concept page shows its primers' key points).
  const loadedPrimers = listOf(pick(primerFiles))
  const loadedKeys = new Set(loadedPrimers.map((p) => subtopicKey(p.module, p.subtopic)))
  const { questions: _q, designs: _d, incidents: _i, exercises: _e, primers, lessons: _l, projects: _p, questionById: _a, designById: _b, incidentById: _c, conceptById: _cc, exerciseById: _ee, primerBySubtopic: _pp, knowledgeById: _k, lessonById: _ll, projectById: _pj, questionsByModule: _m, questionsBySubtopic: _s, ...small } = meta
  const allPrimers = [...loadedPrimers, ...(primers as RawContent['primers']).filter((p) => !loadedKeys.has(subtopicKey(p.module, p.subtopic)))]
  return buildIndex({ ...small, ...large, primers: allPrimers, specializations: [], sources: {} })
}

function checkRevisions(large: Pick<LargeContent, 'questions' | 'designs' | 'incidents' | 'exercises' | 'projects'>, meta: MetaIndex): void {
  const check = (kind: string, items: readonly { id: string; rev: number }[], byId: ReadonlyMap<string, { rev: number }>) => {
    for (const item of items) {
      const known = byId.get(item.id)
      if (known && known.rev !== item.rev)
        throw new ContentVersionError(`The ${kind} ${item.id} is at revision ${item.rev} in the loaded files and ${known.rev} in this page's index.`)
    }
  }
  check('question', large.questions, meta.questionById)
  check('design', large.designs, meta.designById)
  check('incident', large.incidents, meta.incidentById)
  check('exercise', large.exercises, meta.exerciseById)
  check('project', large.projects, meta.projectById)
  // Lessons have no revision; their files are named by content hash, as every chunk is.
}

/**
 * Loads the files of items that are likely to be opened next, without building anything, so
 * that opening them is quick (Part 9B, P9B.4). Best effort: a failure is ignored here and
 * reported when the page itself asks for the item.
 */
export async function prefetchItems(refs: readonly BodyRef[]): Promise<number> {
  try {
    const map = await loadBodyMap()
    const paths = [...new Set(refs.flatMap((r) => (map.of[`${r.kind}:${r.id}`] === undefined ? [] : [map.files[map.of[`${r.kind}:${r.id}`]!]!])))]
    const values = await Promise.all(paths.map(async (p) => [p, await loadFile(p)] as const))
    for (const [p, v] of values) loadedFiles.set(p, v)
    diagnose('content-prefetch', { items: refs.length, files: paths.length })
    return paths.length
  } catch {
    return 0
  }
}

let specializationLoad: Promise<Specialization[]> | undefined
/** The specialization tracks alone (small), for the coach summary, which must not depend on what pages were opened. */
export function loadSpecializations(): Promise<Specialization[]> {
  specializationLoad ??= loadAll(specializationFiles).then((pairs) => pairs.map(([, s]) => s))
  specializationLoad.catch(() => {
    specializationLoad = undefined
  })
  return specializationLoad
}
