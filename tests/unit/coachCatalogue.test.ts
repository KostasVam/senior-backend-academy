/**
 * Part 8.0 (P8.0.3): the curriculum catalogue for an external AI coach. Every ref exists, every
 * route opens a real page, search is bounded and deterministic, and no spoiler field of any
 * item reaches a public section. docs/CURRICULUM_CATALOGUE.md is the contract.
 */
import { matchRoutes } from 'react-router'
import { describe, expect, it } from 'vitest'
import config from '../../vite.config.ts?raw'
import { routes } from '@/app/router'
import type { ContentIndex } from '@/content/repository'
import {
  buildCatalogue,
  CATALOGUE_CONTENT_KEYS,
  CATALOGUE_KINDS,
  catalogueItems,
  curriculumVersion,
  DIAGNOSTIC_FORMATS,
  TECHNOLOGIES,
  SUMMARY_MAX,
  type Catalogue,
  type CatalogueContent,
} from '@/domain/coach/catalogue/build'
import { coachFiles, fileId, sectionsPath } from '@/domain/coach/catalogue/emit'
import {
  checkCatalogueVersion,
  lookupEntries,
  MAX_LIMIT,
  MAX_PAGE_BYTES,
  searchCatalogue,
  type CatalogueQuery,
  type SearchPage,
} from '@/domain/coach/catalogue/search'
import {
  rawSections,
  resourceSections,
  SECTION_MAX_CHARS,
  SPOILER_FIELDS,
  spoilerKindOf,
  walkSpoilers,
  type ResourceSections,
  type SpoilerKind,
} from '@/domain/coach/catalogue/sections'
import {
  catalogueRoute,
  comparisonRoute,
  conceptRoute,
  pathRoute,
  resourceRoute,
  specializationRoute,
} from '@/domain/content/resources'
import type { ResourceKind } from '@/domain/content/knowledge'
import { testContent } from '../helpers'

let cached: { content: ContentIndex; catalogue: Catalogue } | undefined
async function setup() {
  if (!cached) {
    const content = await testContent()
    cached = { content, catalogue: buildCatalogue(content) }
  }
  return cached
}

function page(catalogue: Catalogue, query: CatalogueQuery): SearchPage {
  const result = searchCatalogue(catalogue, query)
  if ('error' in result) throw new Error(`${result.error.code}: ${result.error.message}`)
  return result
}

const sections = (content: CatalogueContent, ref: string): ResourceSections => {
  const s = rawSections(content, ref)
  if ('status' in s) throw new Error(`${ref} not found`)
  return s
}

describe('the catalogue', () => {
  it('lists every catalogued content item once, and every ref resolves to its content', async () => {
    const { content, catalogue } = await setup()
    const refs = catalogue.entries.map((e) => e.ref)
    expect(new Set(refs).size).toBe(refs.length)
    expect(refs.sort()).toEqual(
      catalogueItems(content)
        .map((i) => i.ref)
        .sort(),
    )
    for (const kind of CATALOGUE_KINDS) expect(catalogue.generatedFrom.counts[kind], kind).toBeGreaterThan(0)
    for (const ref of refs) expect('status' in rawSections(content, ref), ref).toBe(false)
    expect(catalogue.generatedFrom.counts.question).toBe(content.questions.length)
    expect(catalogue.format).toBe('sba-curriculum-catalogue')
    expect(catalogue.schemaVersion).toBe(1)
    expect(catalogue.curriculumVersion).toMatch(/^[0-9a-f]{16}$/)
  })

  it('gives every entry a route that the router opens, the same route as the existing helpers', async () => {
    const { catalogue } = await setup()
    for (const e of catalogue.entries) {
      const [pathname = ''] = e.route.split('?')
      const matched = matchRoutes(routes, pathname)
      const leaf = matched?.[matched.length - 1]?.route.path
      expect(leaf, `${e.ref} → ${e.route}`).toBeDefined()
      expect(leaf, `${e.ref} → ${e.route}`).not.toBe('*')
      const at = e.ref.indexOf(':')
      const [kind, id] = [e.ref.slice(0, at), e.ref.slice(at + 1)]
      expect(e.route).toBe(catalogueRoute(e.kind, id))
      if (kind !== 'concept' && kind !== 'path' && kind !== 'comparison' && kind !== 'specialization')
        expect(e.route).toBe(resourceRoute({ kind: kind as ResourceKind, id }))
    }
    expect(conceptRoute('mvcc')).toBe('/concepts/mvcc')
    expect(comparisonRoute('x')).toBe('/compare/x')
    expect(pathRoute('x')).toBe('/paths/x')
    expect(specializationRoute('x')).toBe('/specializations/x')
    expect(catalogueRoute('primer', 'kafka/replication')).toBe('/modules/kafka')
  })

  it('refers only to concepts that exist in the registry', async () => {
    const { content, catalogue } = await setup()
    const ids = new Set(content.knowledge.map((c) => c.id))
    for (const e of catalogue.entries) {
      for (const id of [...(e.prerequisites ?? []), ...(e.concepts ?? []), ...(e.related ?? [])])
        expect(ids.has(id), `${e.ref}: ${id}`).toBe(true)
      for (const o of e.objectives ?? []) {
        const [concept = '', objective] = o.id.split('/')
        const found = content.knowledgeById.get(concept)?.objectives.find((x) => x.id === objective)
        expect(found?.level, `${e.ref}: ${o.id}`).toBe(o.level)
      }
    }
  })

  it('keeps entries short and free of answer text: questions by title only, flashcards by their front', async () => {
    const { content, catalogue } = await setup()
    for (const e of catalogue.entries) {
      if (e.summary) expect(e.summary.length, e.ref).toBeLessThanOrEqual(SUMMARY_MAX)
      if (e.kind === 'question' || e.kind === 'flashcard') expect(e.summary, e.ref).toBeUndefined()
    }
    const json = JSON.stringify(catalogue)
    for (const q of content.questions.slice(0, 200)) expect(json.includes(q.explanation)).toBe(false)
    for (const f of content.concepts) expect(json.includes(f.back), f.id).toBe(false)
  })

  it('publishes no tag that could name a defect, and nothing that names an incident or design answer', async () => {
    const { content, catalogue } = await setup()
    const byRef = new Map(catalogue.entries.map((e) => [e.ref, e]))
    for (const e of catalogue.entries) if (e.kind !== 'project') expect(e.tags, e.ref).toBeUndefined()
    const vocabulary: readonly string[] = TECHNOLOGIES
    for (const e of catalogue.entries) for (const t of e.technologies ?? []) expect(vocabulary).toContain(t)
    const allowed = ['ref', 'kind', 'title', 'summary', 'modules', 'subtopic', 'difficulty', 'budgetMinutes', 'review']
    const envelope = ['assessment', 'producesEvidence', 'route', 'technologies']
    for (const e of catalogue.entries.filter((x) => x.kind === 'incident' || x.kind === 'design'))
      for (const k of Object.keys(e)) expect([...allowed, ...envelope, 'minutes'], `${e.ref}.${k}`).toContain(k)
    for (const q of content.questions)
      if (DIAGNOSTIC_FORMATS.has(q.format)) expect(byRef.get(`question:${q.id}`)?.concepts, q.id).toBeUndefined()
    // Item tags (`cache-stampede`, `unacked-messages`) appear nowhere in their own entry, apart
    // from the module, subtopic and coarse technology fields, which come from fixed vocabularies, and
    // the concepts of non-diagnostic questions, which the registry gives (DIAGNOSTIC_FORMATS).
    const tagged = [
      ...content.incidents.map((x) => ({ ref: `incident:${x.id}`, tags: x.tags })),
      ...content.designs.map((x) => ({ ref: `design:${x.id}`, tags: x.tags })),
      ...content.questions.map((x) => ({ ref: `question:${x.id}`, tags: x.tags })),
    ]
    for (const { ref, tags } of tagged) {
      const { modules: _m, subtopic: _s, technologies: _t, concepts: _c, ...rest } = byRef.get(ref)!
      const values = new Set<unknown>(Object.values(rest).flatMap((v): unknown[] => (Array.isArray(v) ? v : [v])))
      for (const t of tags) expect(values.has(t), `${ref}: ${t}`).toBe(false)
    }
  })

  it('takes nothing from a spoiler field, tags included: every one planted with a marker stays out of the catalogue', async () => {
    const { content } = await setup()
    const planted = structuredClone(content) as unknown as CatalogueContent
    let n = 0
    const plant = (kind: SpoilerKind, item: unknown) =>
      walkSpoilers(kind, item, (_v, replace) => replace(`SPOILER-MARK-${n++}-END`))
    for (const q of planted.questions) plant('question', q)
    for (const f of planted.concepts) plant('flashcard', f)
    for (const e of planted.exercises) plant('exercise', e)
    for (const d of planted.designs) plant('design', d)
    for (const i of planted.incidents) plant('incident', i)
    for (const v of planted.visualizers) plant('visualizer', v)
    for (const p of planted.projects) plant('project', p)
    expect(n).toBeGreaterThan(40_000)
    expect(JSON.stringify(buildCatalogue(planted))).not.toContain('SPOILER-MARK-')
  })

  it('is deterministic, and its version follows the content', async () => {
    const { content, catalogue } = await setup()
    const again = buildCatalogue(content)
    expect(JSON.stringify(again)).toBe(JSON.stringify(catalogue))
    expect(curriculumVersion(content)).toBe(catalogue.curriculumVersion)
    // The version ignores review records (fingerprint.ts) but not the content itself.
    const [first, ...rest] = content.questions
    const edited = { ...content, questions: [{ ...first!, title: `${first!.title} (edited)` }, ...rest] }
    expect(curriculumVersion(edited)).not.toBe(catalogue.curriculumVersion)
    const reviewed = { ...content, questions: [{ ...first!, review: { ...first!.review, on: '2099-01-01' } }, ...rest] }
    expect(curriculumVersion(reviewed)).toBe(catalogue.curriculumVersion)
    const status: 'draft' | 'reviewed' = first!.review.status === 'draft' ? 'reviewed' : 'draft'
    const restated = { ...content, questions: [{ ...first!, review: { ...first!.review, status } }, ...rest] }
    expect(curriculumVersion(restated)).not.toBe(catalogue.curriculumVersion)
  })

  it('is built from content only: the builder takes no learner data', async () => {
    const { catalogue } = await setup()
    expect(buildCatalogue.length).toBe(1)
    expect(searchCatalogue.length).toBe(2)
    const learner = ['attempts', 'events', 'settings', 'profile', 'notes', 'bookmarks', 'sessions', 'stories', 'srs']
    for (const key of CATALOGUE_CONTENT_KEYS) expect(learner).not.toContain(key)
    const keys = new Set(catalogue.entries.flatMap((e) => Object.keys(e)))
    for (const key of learner) expect(keys.has(key)).toBe(false)
    const result = page(catalogue, { q: 'kafka', limit: 25 })
    for (const r of result.results) for (const k of Object.keys(r)) expect([...keys, 'score']).toContain(k)
  })
})

describe('catalogue search', () => {
  it('finds by keyword and by alias, a glossary abbreviation leading to its concept', async () => {
    const { catalogue } = await setup()
    expect(page(catalogue, { q: 'dead tuples' }).results[0]?.ref).toBe('concept:mvcc')
    expect(page(catalogue, { q: 'MVCC' }).results[0]?.ref).toBe('concept:mvcc')
    const wal = page(catalogue, { q: 'wal' }).results[0]
    expect(wal?.kind).toBe('concept')
    expect(wal?.aliases).toContain('WAL')
    const kafka = page(catalogue, { q: 'kafka consumer', limit: 25 })
    expect(kafka.results.length).toBeGreaterThan(5)
    // Same ordering rule as the app: scores never increase down the list.
    const scores = kafka.results.map((r) => r.score)
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('filters by kind, difficulty, module, level, relevance and technology', async () => {
    const { catalogue } = await setup()
    const hard = page(catalogue, { q: 'replication', kinds: ['question'], difficulty: 'advanced', limit: 25 })
    expect(hard.results.length).toBeGreaterThan(0)
    expect(hard.results.every((r) => r.kind === 'question' && r.difficulty === 'advanced')).toBe(true)
    const byModule = page(catalogue, { modules: ['kafka'], kinds: ['incident', 'design'], limit: 25 })
    expect(byModule.results.every((r) => r.modules?.includes('kafka'))).toBe(true)
    const essential = page(catalogue, { kinds: ['concept'], relevance: 'essential', level: 1, limit: 25 })
    expect(essential.results.length).toBeGreaterThan(0)
    expect(essential.results.every((r) => r.relevance?.includes('essential') && r.levels?.includes(1))).toBe(true)
    const redis = page(catalogue, { technologies: ['Redis'], limit: 25 })
    expect(redis.results.length).toBeGreaterThan(0)
    const byRef = new Map(catalogue.entries.map((e) => [e.ref, e]))
    for (const r of redis.results) {
      // The coarse technologies are filtered on but never echoed.
      expect('technologies' in r).toBe(false)
      const e = byRef.get(r.ref)!
      expect(
        e.technologies?.includes('redis') ||
          e.tags?.includes('redis') ||
          e.aliases?.some((a) => a.toLowerCase() === 'redis'),
        r.ref,
      ).toBe(true)
    }
  })

  it('follows the registry: resources on a concept, on its prerequisites and on related concepts', async () => {
    const { content, catalogue } = await setup()
    const mvcc = content.knowledgeById.get('mvcc')!
    expect(mvcc.prerequisites.length).toBeGreaterThan(0)
    const prereqs = new Set(mvcc.prerequisites)
    const before = page(catalogue, { prerequisiteOf: 'mvcc', limit: 25 })
    expect(before.total).toBeGreaterThan(0)
    for (const r of before.results)
      expect(prereqs.has(r.ref.replace('concept:', '')) || r.concepts?.some((c) => prereqs.has(c)), r.ref).toBe(true)
    const concepts = page(catalogue, { prerequisiteOf: 'mvcc', kinds: ['concept'], limit: 25 })
    expect(concepts.results.map((r) => r.ref).sort()).toEqual([...prereqs].map((p) => `concept:${p}`).sort())
    const on = page(catalogue, { concept: 'mvcc', kinds: ['question'], modules: ['databases'], limit: 25 })
    expect(on.results.length).toBeGreaterThan(0)
    expect(on.results.every((r) => r.concepts?.includes('mvcc'))).toBe(true)
    const related = page(catalogue, { relatedTo: 'mvcc', kinds: ['concept'], limit: 25 })
    expect(related.results.map((r) => r.ref)).toEqual(expect.arrayContaining(mvcc.related.map((c) => `concept:${c}`)))
  })

  it('returns 10 results by default and never more than 25', async () => {
    const { catalogue } = await setup()
    expect(page(catalogue, { kinds: ['question'], modules: ['databases'] }).results).toHaveLength(10)
    expect(page(catalogue, { kinds: ['question'], modules: ['databases'], limit: 1000 }).results).toHaveLength(
      MAX_LIMIT,
    )
  })

  it('pages with a cursor: stable, complete and without repeats', async () => {
    const { catalogue } = await setup()
    const query: CatalogueQuery = { kinds: ['question'], modules: ['kafka'], limit: 7 }
    const seen: string[] = []
    let cursor: string | undefined
    let first: SearchPage | undefined
    do {
      const p = page(catalogue, { ...query, ...(cursor ? { cursor } : {}) })
      first ??= p
      if (cursor) expect(page(catalogue, { ...query, cursor })).toEqual(p)
      seen.push(...p.results.map((r) => r.ref))
      cursor = p.nextCursor
    } while (cursor)
    const expected = catalogue.entries.filter((e) => e.kind === 'question' && e.modules?.includes('kafka'))
    expect(seen).toHaveLength(expected.length)
    expect(new Set(seen)).toEqual(new Set(expected.map((e) => e.ref)))
    expect(first!.total).toBe(expected.length)
    // Filter order does not change the query, so the cursor still applies.
    const two = page(catalogue, { kinds: ['concept', 'lesson'], limit: 5 })
    const swapped = searchCatalogue(catalogue, { kinds: ['lesson', 'concept'], limit: 5, cursor: two.nextCursor! })
    expect('error' in swapped).toBe(false)
    // A cursor belongs to its query.
    const other = searchCatalogue(catalogue, {
      kinds: ['question'],
      modules: ['redis-caching'],
      cursor: first!.nextCursor!,
    })
    expect('error' in other && other.error.code).toBe('invalid-cursor')
  })

  it('keeps a page within the byte budget and continues where it stopped', async () => {
    const { catalogue } = await setup()
    const query: CatalogueQuery = { kinds: ['concept'], limit: 25 }
    const p = page(catalogue, query)
    expect(new TextEncoder().encode(JSON.stringify(p.results)).length).toBeLessThanOrEqual(MAX_PAGE_BYTES)
    expect(p.truncated).toBe(true)
    expect(p.results.length).toBeLessThan(25)
    const next = page(catalogue, { ...query, cursor: p.nextCursor! })
    const all = page(catalogue, { kinds: ['concept'], limit: 25 })
    expect(next.results[0]?.ref).not.toBe(all.results[0]?.ref)
    expect(new Set([...p.results, ...next.results].map((r) => r.ref)).size).toBe(p.results.length + next.results.length)
  })

  it('rejects a query with neither text nor a filter, and invalid input', async () => {
    const { catalogue } = await setup()
    for (const q of [{}, { q: '' }, { q: '   ' }] as CatalogueQuery[]) {
      const r = searchCatalogue(catalogue, q)
      expect('error' in r && r.error.code).toBe('empty-query')
    }
    const invalid: CatalogueQuery[] = [
      { q: 'x'.repeat(201) },
      { q: 'a', kinds: ['nonsense'] },
      { q: 'a', concept: 'Not An Id' },
      { q: 'a', modules: ['../etc'] },
      { q: 'a', level: 9 },
      { q: 'a', limit: 0 },
      { q: 'a', difficulty: 'impossible' },
    ]
    for (const q of invalid) {
      const r = searchCatalogue(catalogue, q)
      expect('error' in r && r.error.code, JSON.stringify(q)).toBe('invalid-query')
    }
    const many = page(catalogue, { q: 'e', kinds: ['question'] })
    expect(many.total).toBeLessThanOrEqual(500)
    expect(many.totalCapped).toBe(true)
    // Questions need query text, a module or a concept filter: a broad filter cannot page through the bank.
    for (const q of [{ kinds: ['question'] }, { kinds: ['question'], difficulty: 'advanced' }] as CatalogueQuery[]) {
      const r = searchCatalogue(catalogue, q)
      expect('error' in r && r.error.code, JSON.stringify(q)).toBe('empty-query')
    }
    const broad = page(catalogue, { difficulty: 'advanced', limit: 25 })
    expect(broad.questionsExcluded).toBe(true)
    expect(broad.results.some((r) => r.kind === 'question')).toBe(false)
    expect(page(catalogue, { q: 'kafka' }).questionsExcluded).toBeUndefined()
  })

  it('lists the questions of one concept without query text (production acceptance finding)', async () => {
    const { catalogue } = await setup()
    // A concept that has questions, from the catalogue itself.
    const concept = catalogue.entries.find((e) => e.kind === 'question' && e.concepts?.length)!.concepts![0]!
    const onlyConcept = page(catalogue, { concept, kinds: ['question'] })
    expect(onlyConcept.results.length).toBeGreaterThan(0)
    expect(onlyConcept.results.every((r) => r.kind === 'question' && r.concepts?.includes(concept))).toBe(true)
    expect(onlyConcept.questionsExcluded).toBeUndefined()
    // Without kinds, the concept filter also lists its questions (and the concept and other material).
    const anyKind = page(catalogue, { concept, limit: 25 })
    expect(anyKind.questionsExcluded).toBeUndefined()
    expect(anyKind.results.every((r) => r.ref === `concept:${concept}` || r.concepts?.includes(concept))).toBe(true)
    // Combined with kind and difficulty filters: every filter still applies.
    const difficulty = onlyConcept.results[0]!.difficulty!
    const combined = page(catalogue, { concept, kinds: ['question'], difficulty })
    expect(combined.results.length).toBeGreaterThan(0)
    expect(combined.results.every((r) => r.difficulty === difficulty && r.concepts?.includes(concept))).toBe(true)
    // Combined with query text: the text narrows the concept's resources further.
    const word = onlyConcept.results[0]!.title.split(/\s+/).find((w) => w.length > 3)!.toLowerCase()
    const withText = page(catalogue, { concept, kinds: ['question'], q: word })
    expect(withText.results.length).toBeGreaterThan(0)
    expect(withText.results.length).toBeLessThanOrEqual(onlyConcept.total)
    expect(withText.results.every((r) => r.concepts?.includes(concept))).toBe(true)
    // An unknown concept is not found, with or without kinds.
    for (const q of [{ concept: 'no-such-concept', kinds: ['question'] }, { concept: 'no-such-concept' }] as CatalogueQuery[]) {
      const r = searchCatalogue(catalogue, q)
      expect('error' in r && r.error.code, JSON.stringify(q)).toBe('not-found')
    }
    // Still refused: an unrestricted search, and a question search narrowed only by a broad filter.
    for (const q of [{}, { kinds: ['question'] }, { kinds: ['question'], difficulty: 'advanced' }, { kinds: ['question'], level: 3 }] as CatalogueQuery[]) {
      const r = searchCatalogue(catalogue, q)
      expect('error' in r && r.error.code, JSON.stringify(q)).toBe('empty-query')
    }
    // Pagination and the bounds hold: at most 25 a page, within the byte budget, pages do not overlap.
    const first = page(catalogue, { concept, limit: 2 })
    expect(first.results.length).toBeLessThanOrEqual(2)
    expect(page(catalogue, { concept, limit: 999 }).results.length).toBeLessThanOrEqual(MAX_LIMIT)
    expect(new TextEncoder().encode(JSON.stringify(anyKind.results)).length).toBeLessThanOrEqual(MAX_PAGE_BYTES)
    if (first.nextCursor) {
      const second = page(catalogue, { concept, limit: 2, cursor: first.nextCursor })
      expect(second.results.map((r) => r.ref)).not.toContain(first.results[0]!.ref)
    }
    // Spoiler protection is unchanged: no result carries an answer, explanation, hint or solution.
    for (const r of [...onlyConcept.results, ...anyKind.results])
      expect(Object.keys(r).filter((k) => /answer|explanation|hint|solution|debrief|rubric/i.test(k)), r.ref).toEqual([])
  })

  it('reports unknown or removed refs and concepts as not found', async () => {
    const { content, catalogue } = await setup()
    const lookup = lookupEntries(catalogue, ['concept:mvcc', 'question:no-such-question'])
    if ('error' in lookup) throw new Error(lookup.error.message)
    expect(lookup.found.map((e) => e.ref)).toEqual(['concept:mvcc'])
    expect(lookup.notFound).toEqual([
      expect.objectContaining({ ref: 'question:no-such-question', status: 'not-found' }),
    ])
    const filter = searchCatalogue(catalogue, { concept: 'no-such-concept' })
    expect('error' in filter && filter.error.code).toBe('not-found')
    expect(resourceSections(content, 'lesson:no-such-lesson')).toMatchObject({ status: 'not-found' })
    expect(resourceSections(content, 'concept:mvcc', { section: 'nope' })).toMatchObject({ status: 'not-found' })
  })

  it('reports a version mismatch', async () => {
    const { catalogue } = await setup()
    expect(checkCatalogueVersion(catalogue, catalogue.curriculumVersion)).toEqual({
      ok: true,
      curriculumVersion: catalogue.curriculumVersion,
    })
    const stale = checkCatalogueVersion(catalogue, '0123456789abcdef')
    expect(stale).toMatchObject({
      error: { code: 'version-mismatch', expected: '0123456789abcdef', actual: catalogue.curriculumVersion },
    })
    const search = searchCatalogue(catalogue, { q: 'kafka', expectedVersion: '0123456789abcdef' })
    expect('error' in search && search.error.code).toBe('version-mismatch')
    const p = page(catalogue, { kinds: ['question'], modules: ['kafka'] })
    const changed = { ...catalogue, curriculumVersion: 'ffffffffffffffff' }
    const old = searchCatalogue(changed, { kinds: ['question'], modules: ['kafka'], cursor: p.nextCursor! })
    expect('error' in old && old.error.code).toBe('version-mismatch')
  })
})

describe('resource sections', () => {
  /** Every content item with the refs whose sections it feeds, and its spoiler field list. */
  function items(content: ContentIndex) {
    const out: { key: keyof CatalogueContent; item: { id?: string }; refs: string[]; kind: SpoilerKind | undefined }[] =
      []
    const add = (key: keyof CatalogueContent, list: readonly object[], refs: (x: never) => string[], kind: string) => {
      for (const item of list) {
        const r = refs(item as never)
        out.push({ key, item: item as { id?: string }, refs: r, kind: spoilerKindOf(kind, r[0]!.split(':')[1]!) })
      }
    }
    add('questions', content.questions, (q: { id: string }) => [`question:${q.id}`], 'question')
    add('concepts', content.concepts, (f: { id: string }) => [`flashcard:${f.id}`], 'flashcard')
    add('exercises', content.exercises, (e: { id: string }) => [`exercise:${e.id}`], 'exercise')
    add('designs', content.designs, (d: { id: string }) => [`design:${d.id}`], 'design')
    add('incidents', content.incidents, (i: { id: string }) => [`incident:${i.id}`], 'incident')
    add('visualizers', content.visualizers, (v: { id: string }) => [`visualizer:${v.id}`], 'visualizer')
    add(
      'projects',
      content.projects,
      (p: ContentIndex['projects'][number]) => [`project:${p.id}`, ...p.stages.map((s) => `project:${p.id}/${s.id}`)],
      'project',
    )
    add('lessons', content.lessons, (l: { id: string }) => [`lesson:${l.id}`], 'lesson')
    add('knowledge', content.knowledge, (c: { id: string }) => [`concept:${c.id}`], 'concept')
    add(
      'primers',
      content.primers,
      (p: { module: string; subtopic: string }) => [`primer:${p.module}/${p.subtopic}`],
      'primer',
    )
    add('paths', content.paths, (p: { id: string }) => [`path:${p.id}`], 'path')
    add('specializations', content.specializations, (s: { id: string }) => [`specialization:${s.id}`], 'specialization')
    add('comparisons', content.comparisons, (c: { id: string }) => [`comparison:${c.id}`], 'comparison')
    return out
  }

  it('lists spoiler fields that exist in the content', async () => {
    const { content } = await setup()
    const used = new Map<string, number>()
    const count = (kind: SpoilerKind, item: unknown) =>
      walkSpoilers(kind, structuredClone(item), (_v, _r, path) => {
        const field = `${kind}:${
          path
            .replace(/\[\d+\]/g, '[]')
            .split('.')
            .filter(Boolean)[0]
        }`
        used.set(field, (used.get(field) ?? 0) + 1)
      })
    for (const { item, kind } of items(content)) {
      if (!kind) continue
      count(kind, item)
      if (kind === 'project')
        for (const stage of (item as ContentIndex['projects'][number]).stages) count('project-stage', stage)
    }
    for (const [kind, fields] of Object.entries(SPOILER_FIELDS))
      for (const field of fields) {
        const top = field.split('.')[0]!.replace(/\[.*$|\{\}$/, '')
        // Every listed top-level field holds a value somewhere, except optional enrichments not yet authored.
        if (
          ![
            'testSetup',
            'check',
            'datasets',
            'negatives',
            'lineNotes',
            'expected',
            'pairs',
            'order',
            'blanks',
            'exhibits',
          ].includes(top)
        )
          expect(
            [...used.keys()].some((k) => k.startsWith(`${kind}:${top}`)),
            `${kind}:${field}`,
          ).toBe(true)
      }
  })

  it('never puts a spoiler field into a public section: every field of every item is planted with a marker', async () => {
    const { content } = await setup()
    let planted = 0
    for (const { key, item, refs, kind } of items(content)) {
      if (!kind) continue
      const clone = structuredClone(item)
      let n = 0
      walkSpoilers(kind, clone, (_v, replace) => replace(`SPOILER-MARK-${n++}-END`))
      if (kind === 'project')
        for (const stage of (clone as unknown as ContentIndex['projects'][number]).stages)
          walkSpoilers('project-stage', stage, (_v, replace) => replace(`SPOILER-MARK-${n++}-END`))
      planted += n
      const list = content[key] as readonly object[]
      const swapped = { ...content, [key]: list.map((x) => (x === item ? clone : x)) } as CatalogueContent
      for (const ref of refs) {
        const s = sections(swapped, ref)
        const leaked = s.public.filter((x) => x.text.includes('SPOILER-MARK-'))
        expect(leaked.map((x) => `${ref}#${x.id}`)).toEqual([])
        if (n > 0 && ref === refs[0])
          expect(
            s.spoiler.some((x) => x.text.includes('SPOILER-MARK-')),
            ref,
          ).toBe(true)
      }
    }
    expect(planted).toBeGreaterThan(40_000)
  })

  it('never repeats the text of a spoiler field in a public section', async () => {
    const { content } = await setup()
    const norm = (t: string) => t.replace(/\s+/g, ' ').trim()
    /** Every string of an item by path, in walkSpoilers' path format. */
    const strings = (node: unknown, path = '', out = new Map<string, string>()) => {
      if (typeof node === 'string') out.set(path, norm(node))
      else if (Array.isArray(node)) node.forEach((v, i) => strings(v, `${path}[${i}]`, out))
      else if (node && typeof node === 'object')
        for (const [k, v] of Object.entries(node)) strings(v, `${path}.${k}`, out)
      return out
    }
    const leaks: string[] = []
    for (const { item, refs, kind } of items(content)) {
      if (!kind) continue
      const all = strings(item)
      const values: string[] = []
      walkSpoilers(kind, structuredClone(item), (v, _r, path) => {
        all.delete(path)
        if (typeof v === 'string' && norm(v).length >= 24) values.push(norm(v))
      })
      // A value the item also states in a field that is not a spoiler (an option that is also
      // the program's output, a wrong query given as the starter) is public by the item's own design.
      const stated = [...all.values()]
      const spoilers = values.filter((v) => !stated.some((t) => t.includes(v)))
      for (const ref of refs) {
        const text = norm(
          sections(content, ref)
            .public.map((x) => x.text)
            .join('\n'),
        )
        for (const v of spoilers) if (text.includes(v)) leaks.push(`${ref}: ${v.slice(0, 60)}`)
      }
    }
    expect(leaks).toEqual([])
  })

  it('bounds each section, with an offset to continue from, and fetches one section by id', async () => {
    const { content } = await setup()
    const lesson = content.lessons.find((l) =>
      l.segments.some((s) => s.type === 'explanation' && JSON.stringify(s.depths).length > SECTION_MAX_CHARS + 500),
    )!
    const ref = `lesson:${lesson.id}`
    const full = sections(content, ref)
    const long = full.public.find((s) => s.text.length > SECTION_MAX_CHARS)!
    const bounded = resourceSections(content, ref)
    if ('status' in bounded) throw new Error('not found')
    for (const s of bounded.public) expect(s.text.length).toBeLessThanOrEqual(SECTION_MAX_CHARS)
    let text = ''
    let offset: number | undefined = 0
    while (offset !== undefined) {
      const part = resourceSections(content, ref, { section: long.id, offset })
      if ('status' in part) throw new Error('not found')
      const [s] = part.public
      text += s!.text
      offset = s!.nextOffset
      if (offset !== undefined) expect(s!.truncated).toBe(true)
    }
    expect(text).toBe(long.text)
    const total = bounded.public.reduce((n, s) => n + s.text.length, 0)
    expect(total).toBeLessThanOrEqual(16_000)
  })

  it('withholds spoiler text unless one spoiler section is asked for by id, with includeSpoilers', async () => {
    const { content } = await setup()
    const ref = `question:${content.questions[0]!.id}`
    const full = sections(content, ref)
    const answer = full.spoiler.find((s) => s.id === 'answer')!
    for (const options of [{}, { includeSpoilers: true }]) {
      const r = resourceSections(content, ref, options)
      if ('status' in r) throw new Error(r.status)
      expect(r.spoiler.length).toBe(full.spoiler.length)
      for (const s of r.spoiler) {
        expect('text' in s).toBe(false)
        expect(s).toMatchObject({ withheld: true, length: full.spoiler.find((x) => x.id === s.id)!.text.length })
      }
    }
    const withheld = resourceSections(content, ref, { section: 'answer' })
    expect(withheld).toEqual({
      ref,
      public: [],
      spoiler: [{ id: 'answer', title: answer.title, kind: answer.kind, length: answer.text.length, withheld: true }],
    })
    const asked = resourceSections(content, ref, { section: 'answer', includeSpoilers: true })
    expect(asked).toEqual({ ref, public: [], spoiler: [answer] })
    for (const bad of [{ maxChars: Number.NaN }, { maxChars: Infinity }, { section: 'prompt', offset: Infinity }])
      expect(resourceSections(content, ref, bad)).toMatchObject({ status: 'invalid-query' })
  })

  it('shows statements publicly and keeps answers apart, kind by kind', async () => {
    const { content } = await setup()
    const single = content.questions.find((q) => q.interaction === 'single')!
    const q = sections(content, `question:${single.id}`)
    expect(q.public.map((s) => s.id)).toEqual(['prompt', 'options'])
    expect(q.spoiler.map((s) => s.kind)).toEqual(expect.arrayContaining(['answer', 'rationale', 'model-answer']))
    const incident = sections(content, `incident:${content.incidents[0]!.id}`)
    expect(incident.public.map((s) => s.id)).toEqual(['alert', 'context'])
    expect(incident.spoiler.map((s) => s.id)).toEqual(expect.arrayContaining(['debrief', 'hypotheses', 'mitigations']))
    const lesson = content.lessons.find((l) => l.segments.some((s) => s.type === 'worked-example'))!
    const worked = lesson.segments.find((s) => s.type === 'worked-example')!
    expect(sections(content, `lesson:${lesson.id}`).public.find((s) => s.id === `segment.${worked.id}`)?.kind).toBe(
      'worked-example',
    )
    const ex = content.exercises.find((e) => e.kind === 'python')!
    const exercise = sections(content, `exercise:${ex.id}`)
    expect(exercise.public.map((s) => s.id)).toEqual(['prompt', 'starter', 'examples'])
    expect(exercise.spoiler.map((s) => s.id)).toEqual(expect.arrayContaining(['solution', 'hints', 'hidden-cases']))
    expect(sections(content, 'concept:mvcc').spoiler).toEqual([])
  })
})

describe('the published files', () => {
  it('encodes ids with a slash safely and names every file once', async () => {
    const { content } = await setup()
    expect(fileId('lru-cache/eviction')).toBe('lru-cache~eviction')
    expect(sectionsPath('project:lru-cache/eviction', 'sections')).toBe(
      'coach/sections/project/lru-cache~eviction.json',
    )
    const { catalogue, files } = coachFiles(content, '0.0.0')
    const names = files.map((f) => f.fileName)
    expect(new Set(names).size).toBe(names.length)
    expect(names.every((n) => /^coach\/[a-z]+(\/[a-z-]+\/[a-z0-9~-]+)?\.json$/.test(n))).toBe(true)
    const version = JSON.parse(files.find((f) => f.fileName === 'coach/version.json')!.source)
    expect(version).toEqual({ curriculumVersion: catalogue.curriculumVersion, appVersion: '0.0.0', schemaVersion: 1 })
    // Public files hold no spoiler sections.
    for (const f of files.filter((x) => x.fileName.startsWith('coach/sections/')))
      expect(Object.keys(JSON.parse(f.source)).sort()).toEqual(['curriculumVersion', 'public', 'ref'])
  })

  it('keeps coach/ out of the service worker precache', () => {
    const pattern = /export const COACH_FILE = \/(.+)\/$/m.exec(config)?.[1]
    expect(pattern).toBeDefined()
    const COACH_FILE = new RegExp(pattern!)
    expect(COACH_FILE.test('coach/catalogue.json')).toBe(true)
    expect(COACH_FILE.test('coach/sections/question/x.json')).toBe(true)
    expect(COACH_FILE.test('assets/main-abc.js')).toBe(false)
    expect(config).toMatch(/!COACH_FILE\.test\(file\)/)
  })
})
