/**
 * Bounded keyword search over the curriculum catalogue (Part 8.0, P8.0.3), for an external AI
 * coach. No vectors and no embeddings: the scoring is the app's own (src/app/search.ts), so the
 * coach and the learner find the same things in the same order.
 *
 * - A term in the title scores 6 at the start and 4 elsewhere, an alias 4, the summary, tags
 *   or concept ids 1; every term must match. The whole query equal to an alias or the title adds
 *   20. Equal scores go to concepts first, then guided material, then labs, then cards and
 *   questions; then by title in code-unit order, then by ref, so results are deterministic.
 * - Bounded: at most MAX_LIMIT results and MAX_PAGE_BYTES of JSON per page, cursor pagination
 *   over at most MAX_MATCHES matches. A query with neither text nor a filter is rejected: it
 *   would list the whole question bank. Questions are listed for query text, a module filter or a
 *   concept filter: each of these narrows the bank to one topic.
 *
 * Pure TypeScript with no Node or DOM API. docs/CURRICULUM_CATALOGUE.md is the contract.
 */
import { fingerprint } from '@/content-tools/fingerprint'
import { RELEVANCE, type Relevance } from '@/domain/content/knowledge'
import { DIFFICULTIES } from '@/domain/content/schema'
import { CATALOGUE_KINDS, compareText, type Catalogue, type CatalogueEntry, type CatalogueEntryKind } from './build'

export const DEFAULT_LIMIT = 10
export const MAX_LIMIT = 25
export const MAX_QUERY_LENGTH = 200
export const MAX_PAGE_BYTES = 16 * 1024
/** Matches beyond this are neither counted nor paged to. */
export const MAX_MATCHES = 500
/** Most values in one list filter, and most refs in one lookup. */
export const MAX_LIST = 25

export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}(\/[a-z0-9][a-z0-9-]{0,79})?$/
export const REF_PATTERN = /^([a-z-]{1,20}):([a-z0-9][a-z0-9-]{0,79}(\/[a-z0-9][a-z0-9-]{0,79})?)$/
const TECHNOLOGY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .+#/-]{0,59}$/
const VERSION_PATTERN = /^[0-9a-f]{16}$/

export interface CatalogueQuery {
  q?: string
  kinds?: string[]
  modules?: string[]
  /** A technology, matched against tags (as kebab-case) and aliases. */
  technologies?: string[]
  difficulty?: string
  level?: number
  relevance?: string
  /** Resources that serve this concept (and the concept itself). */
  concept?: string
  /** Resources on the prerequisites of this concept, from the registry. */
  prerequisiteOf?: string
  /** Resources on concepts related to this one, in either direction. */
  relatedTo?: string
  limit?: number
  cursor?: string
  /** When given, a catalogue of another version is reported instead of searched. */
  expectedVersion?: string
}

export type SearchErrorCode = 'invalid-query' | 'empty-query' | 'not-found' | 'invalid-cursor' | 'version-mismatch'
export interface SearchError {
  error: { code: SearchErrorCode; message: string; expected?: string; actual?: string; ref?: string }
}
/** An entry without its coarse `technologies`, which only the filter reads. */
export type SearchResult = Omit<CatalogueEntry, 'technologies'> & { score: number }
export interface SearchPage {
  curriculumVersion: string
  results: SearchResult[]
  /** Pass back as `cursor` with the same query for the next page. Absent on the last page. */
  nextCursor?: string
  /** Matches, counted up to MAX_MATCHES. */
  total: number
  /** True when there are more than MAX_MATCHES matches; narrow the query to see the rest. */
  totalCapped: boolean
  /** True when the page holds fewer than `limit` results because of the MAX_PAGE_BYTES budget. */
  truncated: boolean
  /**
   * True when questions were left out because the query had no text, module filter or concept
   * filter: listing questions needs one of them.
   */
  questionsExcluded?: true
}

/** Same ranks as src/app/search.ts. */
const KIND_RANK: Record<CatalogueEntryKind, number> = {
  concept: 1,
  comparison: 2,
  path: 2,
  specialization: 2,
  visualizer: 2,
  project: 2,
  lesson: 2,
  primer: 2,
  design: 3,
  incident: 3,
  exercise: 3,
  flashcard: 4,
  question: 4,
}

interface Indexed {
  entry: CatalogueEntry
  title: string
  exact: string[]
  body: string
}
const indexes = new WeakMap<Catalogue, { list: Indexed[]; byRef: Map<string, CatalogueEntry> }>()
function indexOf(catalogue: Catalogue) {
  let index = indexes.get(catalogue)
  if (!index) {
    const list = catalogue.entries.map((entry) => ({
      entry,
      title: entry.title.toLowerCase(),
      exact: (entry.aliases ?? []).map((a) => a.toLowerCase()),
      body: [
        entry.ref.slice(entry.ref.indexOf(':') + 1),
        entry.summary ?? '',
        ...(entry.tags ?? []),
        ...(entry.concepts ?? []).map((c) => c.replace(/-/g, ' ')),
      ]
        .join(' ')
        .toLowerCase(),
    }))
    index = { list, byRef: new Map(catalogue.entries.map((e) => [e.ref, e])) }
    indexes.set(catalogue, index)
  }
  return index
}

const fail = (
  code: SearchErrorCode,
  message: string,
  extra: Omit<SearchError['error'], 'code' | 'message'> = {},
): SearchError => ({
  error: { code, message, ...extra },
})

/** Reports a catalogue of another version than the one the caller expects. */
export function checkCatalogueVersion(
  catalogue: Catalogue,
  expected: string,
): { ok: true; curriculumVersion: string } | SearchError {
  if (!VERSION_PATTERN.test(expected)) return fail('invalid-query', 'A curriculum version is 16 hexadecimal digits.')
  return expected === catalogue.curriculumVersion
    ? { ok: true, curriculumVersion: expected }
    : fail(
        'version-mismatch',
        'The curriculum has changed since that version: refs and cursors from it may no longer be valid.',
        { expected, actual: catalogue.curriculumVersion },
      )
}

/** Entries by ref, with unknown or removed refs reported as not found. */
export function lookupEntries(
  catalogue: Catalogue,
  refs: readonly string[],
):
  | {
      curriculumVersion: string
      found: CatalogueEntry[]
      notFound: { ref: string; status: 'not-found'; message: string }[]
    }
  | SearchError {
  if (refs.length > MAX_LIST) return fail('invalid-query', `At most ${MAX_LIST} refs at a time.`)
  const bad = refs.find((r) => !REF_PATTERN.test(r))
  if (bad !== undefined)
    return fail('invalid-query', 'A ref is `kind:id` with a lowercase kebab-case id.', { ref: bad })
  const { byRef } = indexOf(catalogue)
  const found: CatalogueEntry[] = []
  const notFound: { ref: string; status: 'not-found'; message: string }[] = []
  for (const ref of refs) {
    const e = byRef.get(ref)
    if (e) found.push(e)
    else notFound.push({ ref, status: 'not-found', message: 'No such resource in this curriculum version.' })
  }
  return { curriculumVersion: catalogue.curriculumVersion, found, notFound }
}

const utf8Length = (text: string) => new TextEncoder().encode(text).length
const kebab = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-')

function validate(query: CatalogueQuery): SearchError | undefined {
  if (query.q !== undefined && (typeof query.q !== 'string' || query.q.length > MAX_QUERY_LENGTH))
    return fail('invalid-query', `The query text is at most ${MAX_QUERY_LENGTH} characters.`)
  for (const key of ['kinds', 'modules', 'technologies'] as const) {
    const list = query[key]
    if (list === undefined) continue
    if (!Array.isArray(list) || list.length > MAX_LIST)
      return fail('invalid-query', `${key} is a list of at most ${MAX_LIST} values.`)
  }
  const kinds = new Set<string>(CATALOGUE_KINDS)
  const badKind = query.kinds?.find((k) => !kinds.has(k))
  if (badKind !== undefined)
    return fail('invalid-query', `Unknown kind "${badKind}". Kinds: ${CATALOGUE_KINDS.join(', ')}.`)
  if (query.modules?.some((m) => !ID_PATTERN.test(m)))
    return fail('invalid-query', 'Module ids are lowercase kebab-case.')
  if (query.technologies?.some((t) => typeof t !== 'string' || !TECHNOLOGY_PATTERN.test(t)))
    return fail('invalid-query', 'A technology is a short name such as "kafka" or "Spring Boot".')
  if (query.difficulty !== undefined && !(DIFFICULTIES as readonly string[]).includes(query.difficulty))
    return fail('invalid-query', `Difficulty is one of ${DIFFICULTIES.join(', ')}.`)
  if (query.level !== undefined && (!Number.isInteger(query.level) || query.level < 1 || query.level > 5))
    return fail('invalid-query', 'Level is an integer from 1 to 5.')
  if (query.relevance !== undefined && !(RELEVANCE as readonly string[]).includes(query.relevance))
    return fail('invalid-query', `Relevance is one of ${RELEVANCE.join(', ')}.`)
  for (const key of ['concept', 'prerequisiteOf', 'relatedTo'] as const) {
    const id = query[key]
    if (id !== undefined && (typeof id !== 'string' || !ID_PATTERN.test(id) || id.includes('/')))
      return fail('invalid-query', `${key} is a concept id in lowercase kebab-case.`)
  }
  if (query.limit !== undefined && (!Number.isInteger(query.limit) || query.limit < 1))
    return fail('invalid-query', `limit is a positive integer (at most ${MAX_LIMIT}).`)
  return undefined
}

/** The query without paging, as a short hash: a cursor is valid only for the query that made it. */
function queryKey(query: CatalogueQuery): string {
  const { limit: _limit, cursor: _cursor, expectedVersion: _version, ...rest } = query
  // List filters are sets: their order must not change the key.
  const sorted = (list?: string[]) => (list ? [...list].sort(compareText) : undefined)
  return fingerprint({
    ...rest,
    q: rest.q?.trim().toLowerCase(),
    kinds: sorted(rest.kinds),
    modules: sorted(rest.modules),
    technologies: sorted(rest.technologies?.map((t) => t.trim().toLowerCase())),
  }).slice(0, 8)
}

export function searchCatalogue(catalogue: Catalogue, query: CatalogueQuery): SearchPage | SearchError {
  const invalid = validate(query)
  if (invalid) return invalid
  if (query.expectedVersion !== undefined) {
    const version = checkCatalogueVersion(catalogue, query.expectedVersion)
    if ('error' in version) return version
  }
  const q = (query.q ?? '').trim().toLowerCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const filtered = Boolean(
    query.kinds?.length ||
    query.modules?.length ||
    query.technologies?.length ||
    query.difficulty ||
    query.level ||
    query.relevance ||
    query.concept ||
    query.prerequisiteOf ||
    query.relatedTo,
  )
  if (!terms.length && !filtered)
    return fail('empty-query', 'Give query text or at least one filter; the whole catalogue is not listed.')
  // Questions are listed only for query text, a module filter or a concept filter, so that a broad
  // filter (a difficulty, a level) cannot page through the whole question bank. An unknown concept
  // is reported as not found below.
  const questionsAllowed = terms.length > 0 || Boolean(query.modules?.length) || Boolean(query.concept)
  if (!questionsAllowed && query.kinds?.includes('question'))
    return fail('empty-query', 'Searching questions needs query text, a module filter or a concept filter.')
  const questionsExcluded = !questionsAllowed && !query.kinds?.length

  const { list, byRef } = indexOf(catalogue)
  const conceptEntry = (id: string) => byRef.get(`concept:${id}`)
  for (const key of ['concept', 'prerequisiteOf', 'relatedTo'] as const) {
    const id = query[key]
    if (id !== undefined && !conceptEntry(id))
      return fail('not-found', `No concept "${id}" in this curriculum version.`, { ref: `concept:${id}` })
  }
  // Concept sets from the registry, as the catalogue carries it.
  const served = (ids: ReadonlySet<string>) => (e: CatalogueEntry) =>
    (e.kind === 'concept' && ids.has(e.ref.slice('concept:'.length))) || (e.concepts ?? []).some((c) => ids.has(c))
  const relationFilters: ((e: CatalogueEntry) => boolean)[] = []
  if (query.concept) relationFilters.push(served(new Set([query.concept])))
  if (query.prerequisiteOf)
    relationFilters.push(served(new Set(conceptEntry(query.prerequisiteOf)!.prerequisites ?? [])))
  if (query.relatedTo) {
    const id = query.relatedTo
    const related = new Set(conceptEntry(id)!.related ?? [])
    for (const e of catalogue.entries)
      if (e.kind === 'concept' && e.related?.includes(id)) related.add(e.ref.slice('concept:'.length))
    related.delete(id)
    relationFilters.push(served(related))
  }
  const kinds = query.kinds?.length ? new Set(query.kinds) : undefined
  const modules = query.modules?.length ? new Set(query.modules) : undefined
  const technologies = query.technologies?.map((t) => ({ tag: kebab(t), name: t.trim().toLowerCase() }))

  const matches = (e: CatalogueEntry, exact: string[]) => {
    if (kinds && !kinds.has(e.kind)) return false
    if (questionsExcluded && e.kind === 'question') return false
    if (modules && !(e.modules ?? []).some((m) => modules.has(m))) return false
    if (query.difficulty && e.difficulty !== query.difficulty) return false
    if (query.level && !(e.levels ?? []).includes(query.level)) return false
    if (query.relevance && !(e.relevance ?? []).includes(query.relevance as Relevance)) return false
    if (
      technologies &&
      !technologies.some(
        (t) => (e.technologies ?? []).includes(t.tag) || (e.tags ?? []).includes(t.tag) || exact.includes(t.name),
      )
    )
      return false
    return relationFilters.every((f) => f(e))
  }

  const scored: { entry: CatalogueEntry; score: number }[] = []
  for (const x of list) {
    if (!matches(x.entry, x.exact)) continue
    let score = 0
    let all = true
    for (const term of terms) {
      if (x.title.includes(term)) score += x.title.startsWith(term) ? 6 : 4
      else if (x.exact.some((a) => a.includes(term))) score += 4
      else if (x.body.includes(term)) score += 1
      else {
        all = false
        break
      }
    }
    if (!all) continue
    if (terms.length && (x.exact.includes(q) || x.title === q || x.title.startsWith(`${q}:`))) score += 20
    scored.push({ entry: x.entry, score: score * 10 - KIND_RANK[x.entry.kind] })
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      KIND_RANK[a.entry.kind] - KIND_RANK[b.entry.kind] ||
      compareText(a.entry.title, b.entry.title) ||
      compareText(a.entry.ref, b.entry.ref),
  )
  const total = Math.min(scored.length, MAX_MATCHES)
  const pool = scored.slice(0, MAX_MATCHES)

  const key = queryKey(query)
  const version = catalogue.curriculumVersion.slice(0, 8)
  let offset = 0
  if (query.cursor !== undefined) {
    const m = /^(\d{1,4})\.([0-9a-f]{8})\.([0-9a-f]{8})$/.exec(query.cursor)
    if (!m) return fail('invalid-cursor', 'Not a cursor from this search.')
    if (m[3] !== version)
      return fail('version-mismatch', 'The curriculum has changed since this cursor was made; search again.', {
        actual: catalogue.curriculumVersion,
      })
    if (m[2] !== key) return fail('invalid-cursor', 'The cursor belongs to a different query.')
    offset = Number(m[1])
    if (offset > pool.length) return fail('invalid-cursor', 'The cursor is past the end of the results.')
  }

  const limit = Math.min(MAX_LIMIT, query.limit ?? DEFAULT_LIMIT)
  const results: SearchResult[] = []
  let bytes = 2
  let truncated = false
  for (const { entry, score } of pool.slice(offset, offset + limit)) {
    const { technologies: _technologies, ...shown } = entry
    const result = { ...shown, score }
    const size = utf8Length(JSON.stringify(result)) + 1
    if (results.length > 0 && bytes + size > MAX_PAGE_BYTES) {
      truncated = true
      break
    }
    bytes += size
    results.push(result)
  }
  const next = offset + results.length
  return {
    curriculumVersion: catalogue.curriculumVersion,
    results,
    ...(next < pool.length ? { nextCursor: `${next}.${key}.${version}` } : {}),
    total,
    totalCapped: scored.length > MAX_MATCHES,
    truncated,
    ...(questionsExcluded ? { questionsExcluded: true as const } : {}),
  }
}
