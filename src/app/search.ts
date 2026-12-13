/**
 * Local, deterministic search over everything a learner can open, built once per content
 * load. No external service.
 *
 * - Concepts are found by title, alternate names and summary; glossary terms resolve
 *   abbreviations (MVCC, ISR, CDC) to the concepts that explain them, with the context that
 *   tells apart terms with several meanings.
 * - Every entry carries facets (foundation domain, backend module, level, interview relevance,
 *   review status, whether it is hands-on) so results can be filtered.
 */
import { CURRICULUM } from '@/content/curriculum'
import type { ContentIndex, MetaIndex } from '@/content/repository'
import { FOUNDATION_DOMAINS, type Concept } from '@/domain/content/knowledge'
import { stripMarkdown } from '@/ui/stripMarkdown'
import { hubFor } from '@/domain/guided/hubs'
import { NAV, SECONDARY_NAV } from './nav'

export const SEARCH_KINDS = [
  'page',
  'term',
  'concept',
  'module',
  'comparison',
  'path',
  'visualizer',
  'project',
  'lesson',
  'primer',
  'design',
  'incident',
  'exercise',
  'flashcard',
  'question',
] as const
export type SearchKind = (typeof SEARCH_KINDS)[number]
export const SEARCH_KIND_LABEL: Record<SearchKind, string> = {
  page: 'Page',
  term: 'Term',
  concept: 'Concept',
  module: 'Module',
  comparison: 'Comparison',
  path: 'Path',
  visualizer: 'Visualizer',
  project: 'Project',
  lesson: 'Lesson',
  primer: 'Primer',
  design: 'Design',
  incident: 'Incident',
  exercise: 'Exercise',
  flashcard: 'Flashcard',
  question: 'Question',
}

export interface SearchFacets {
  domains: string[]
  modules: string[]
  levels: number[]
  relevance: string[]
  review?: 'draft' | 'reviewed' | 'verified'
  /** Hands-on: Code Lab, design and incident work, or a concept assessed by any of them. */
  practical: boolean
  /** Concepts the entry teaches or assesses, from declared relations. */
  concepts: string[]
  /** Languages and tools: a project's technologies, an exercise's language. */
  technologies: string[]
  /** The content's own estimate, where it has one. */
  minutes?: number
}

export interface SearchEntry {
  id: string
  kind: SearchKind
  title: string
  subtitle: string
  to: string
  facets: SearchFacets
  /** Exact terms (abbreviations, alternate names) that should rank the entry first. */
  exact: string[]
  /** Lower-case text searched, title first so that title hits rank higher. */
  title_lc: string
  body_lc: string
}

export interface SearchFilters {
  kinds?: ReadonlySet<SearchKind>
  domain?: string
  module?: string
  level?: number
  relevance?: string
  review?: 'draft' | 'reviewed' | 'verified'
  practical?: boolean
  concept?: string
  technology?: string
  /** Entries with an estimate at or under this many minutes. */
  maxMinutes?: number
  intent?: SearchIntent
}

/**
 * What a result is for (docs/PART8_2_PLAN.md, section 5.7): the same entries, grouped by the
 * learner's intent. Pages count as Assess when they belong to the Assess hub.
 */
export const SEARCH_INTENTS = [
  'understand',
  'practise',
  'assess',
  'troubleshoot',
  'design',
  'build',
  'navigate',
] as const
export type SearchIntent = (typeof SEARCH_INTENTS)[number]
export const SEARCH_INTENT_LABEL: Record<SearchIntent, string> = {
  understand: 'Understand',
  practise: 'Practise',
  assess: 'Assess',
  troubleshoot: 'Troubleshoot',
  design: 'Design',
  build: 'Build',
  navigate: 'Pages',
}
const INTENT_OF_KIND: Record<Exclude<SearchKind, 'page'>, SearchIntent> = {
  term: 'understand',
  concept: 'understand',
  module: 'understand',
  comparison: 'understand',
  path: 'understand',
  visualizer: 'understand',
  lesson: 'understand',
  primer: 'understand',
  question: 'practise',
  exercise: 'practise',
  flashcard: 'practise',
  incident: 'troubleshoot',
  design: 'design',
  project: 'build',
}
export function intentOf(e: Pick<SearchEntry, 'kind' | 'to'>): SearchIntent {
  if (e.kind === 'page') return hubFor(e.to) === 'assess' ? 'assess' : 'navigate'
  return INTENT_OF_KIND[e.kind]
}

const KIND_RANK: Record<SearchKind, number> = {
  page: 0,
  term: 0,
  concept: 1,
  module: 1,
  comparison: 2,
  path: 2,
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

const PRACTICAL = new Set(['exercise', 'design', 'incident'])
const noFacets = (extra: Partial<SearchFacets> = {}): SearchFacets => ({
  domains: [],
  modules: [],
  levels: [],
  relevance: [],
  practical: false,
  concepts: [],
  technologies: [],
  ...extra,
})

function conceptFacets(c: Concept): SearchFacets {
  return {
    domains: [c.domain],
    modules: [...new Set(c.modules.map((m) => m.module))],
    levels: [...new Set(c.objectives.map((o) => o.level))].sort(),
    relevance: [...new Set(c.objectives.map((o) => o.relevance))],
    review: c.review.status,
    practical: c.assessments.some((a) => PRACTICAL.has(a.kind)),
    concepts: [c.id],
    technologies: [],
  }
}

function fullPrimerText(p: ContentIndex['primers'][number] | undefined): string {
  return p ? `${stripMarkdown(p.summary)} ${p.keyPoints.map(stripMarkdown).join(' ')}` : ''
}

/**
 * Titles, ids, tags, concepts, aliases and glossary terms are searchable from start-up. Item
 * text (question prompts, primers, incident alerts, exercise prompts) is added when the full
 * content is given; until then `fullText` is false and the search page says so.
 */
export function buildSearchIndex(content: MetaIndex, full?: ContentIndex | null): SearchEntry[] {
  const entries: SearchEntry[] = []
  const add = (e: Omit<SearchEntry, 'title_lc' | 'body_lc' | 'exact'> & { exact?: string[] }, body: string) =>
    entries.push({
      ...e,
      exact: (e.exact ?? []).map((x) => x.toLowerCase()),
      title_lc: e.title.toLowerCase(),
      body_lc: body.toLowerCase(),
    })
  const moduleTitle = new Map(CURRICULUM.map((m) => [m.id, m.short]))
  const domainTitle = new Map(FOUNDATION_DOMAINS.map((d) => [d.id, d.title]))

  // Concepts mapped to each item, for the facets of questions and labs.
  const conceptsOfItem = new Map<string, Concept[]>()
  for (const c of content.knowledge)
    for (const a of c.assessments) conceptsOfItem.set(a.id, [...(conceptsOfItem.get(a.id) ?? []), c])
  const itemFacets = (id: string, module: string, review: SearchFacets['review'], practical: boolean): SearchFacets => {
    const cs = conceptsOfItem.get(id) ?? []
    return noFacets({
      domains: [...new Set(cs.map((c) => c.domain))],
      concepts: cs.map((c) => c.id),
      modules: [module],
      levels: [
        ...new Set(
          cs.flatMap((c) =>
            c.assessments
              .filter((a) => a.id === id)
              .flatMap((a) => c.objectives.filter((o) => o.id === a.objective).map((o) => o.level)),
          ),
        ),
      ].sort(),
      relevance: [
        ...new Set(
          cs.flatMap((c) =>
            c.assessments
              .filter((a) => a.id === id)
              .flatMap((a) => c.objectives.filter((o) => o.id === a.objective).map((o) => o.relevance)),
          ),
        ),
      ],
      ...(review ? { review } : {}),
      practical,
    })
  }

  for (const n of [...NAV, ...SECONDARY_NAV])
    add({ id: `page:${n.to}`, kind: 'page', title: n.label, subtitle: 'Page', to: n.to, facets: noFacets() }, '')

  for (const t of content.glossary) {
    const to = t.concepts[0] ? `/concepts/${t.concepts[0]}` : `/modules/${t.modules[0]}`
    add(
      {
        id: `term:${t.term}:${t.context}`,
        kind: 'term',
        title: `${t.term}: ${t.expansion}`,
        subtitle: t.note ? `${t.context} · ${t.note}` : t.context,
        to,
        exact: [t.term, t.expansion],
        facets: noFacets({
          domains: [
            ...new Set(
              t.concepts
                .map((c) => content.knowledgeById.get(c)?.domain)
                .filter((d): d is Concept['domain'] => Boolean(d)),
            ),
          ],
          modules: t.modules,
          concepts: t.concepts.filter((c) => content.knowledgeById.has(c)),
        }),
      },
      `${t.term} ${t.expansion} ${t.context} ${t.note ?? ''}`,
    )
  }

  for (const c of content.knowledge) {
    add(
      {
        id: `concept:${c.id}`,
        kind: 'concept',
        title: c.title,
        subtitle: `Concept · ${domainTitle.get(c.domain) ?? c.domain}`,
        to: `/concepts/${c.id}`,
        exact: c.aliases,
        facets: conceptFacets(c),
      },
      `${c.aliases.join(' ')} ${c.summary} ${c.objectives.map((o) => o.text).join(' ')}`,
    )
  }

  for (const m of CURRICULUM) {
    add(
      {
        id: `module:${m.id}`,
        kind: 'module',
        title: m.title,
        subtitle: `Module ${m.number}`,
        to: `/modules/${m.id}`,
        facets: noFacets({ modules: [m.id] }),
      },
      `${m.description} ${m.subtopics.map((s) => `${s.title} ${s.scope}`).join(' ')}`,
    )
  }

  for (const c of content.comparisons) {
    const cs = c.concepts.map((id) => content.knowledgeById.get(id)).filter((x): x is Concept => Boolean(x))
    add(
      {
        id: `comparison:${c.id}`,
        kind: 'comparison',
        title: c.title,
        subtitle: `Comparison · ${c.options.map((o) => o.label).join(' · ')}`,
        to: `/compare/${c.id}`,
        exact: c.options.map((o) => o.label),
        facets: noFacets({
          domains: [...new Set(cs.map((x) => x.domain))],
          concepts: cs.map((x) => x.id),
          modules: [...new Set(cs.flatMap((x) => x.modules.map((m) => m.module)))],
          review: c.review.status,
        }),
      },
      `${cs.map((x) => `${x.title} ${x.aliases.join(' ')}`).join(' ')} ${stripMarkdown(c.sharedPurpose)} ${stripMarkdown(c.confusion)}`,
    )
  }

  for (const p of content.paths) {
    const cs = p.steps
      .filter((s) => s.kind === 'concept')
      .map((s) => content.knowledgeById.get(s.ref))
      .filter((x): x is Concept => Boolean(x))
    add(
      {
        id: `path:${p.id}`,
        kind: 'path',
        title: p.title,
        subtitle: `Knowledge path · ${p.steps.length} steps`,
        to: `/paths/${p.id}`,
        facets: noFacets({
          domains: [...new Set(cs.map((x) => x.domain))],
          concepts: cs.map((x) => x.id),
          modules: [...new Set(cs.flatMap((x) => x.modules.map((m) => m.module)))],
          review: p.review.status,
          practical: true,
        }),
      },
      `${stripMarkdown(p.goal)} ${cs.map((x) => x.title).join(' ')}`,
    )
  }

  for (const v of content.visualizers) {
    const cs = v.objectives.map((o) => content.knowledgeById.get(o.concept)).filter((x): x is Concept => Boolean(x))
    add(
      {
        id: `visualizer:${v.id}`,
        kind: 'visualizer',
        title: v.title,
        subtitle: `Visualizer · about ${v.minutes} minutes`,
        to: `/visualizers/${v.id}`,
        facets: noFacets({
          domains: [...new Set(cs.map((x) => x.domain))],
          concepts: cs.map((x) => x.id),
          modules: [...new Set(cs.flatMap((x) => x.modules.map((m) => m.module)))],
          levels: [v.level],
          minutes: v.minutes,
          review: v.review.status,
          practical: true,
        }),
      },
      `${stripMarkdown(v.summary)} ${cs.map((x) => `${x.title} ${x.aliases.join(' ')}`).join(' ')}`,
    )
  }

  for (const p of content.projects) {
    const cs = p.objectives.map((o) => content.knowledgeById.get(o.concept)).filter((x): x is Concept => Boolean(x))
    add(
      {
        id: `project:${p.id}`,
        kind: 'project',
        title: p.title,
        subtitle: `Engineering project · ${p.technologies.join(', ')}`,
        to: `/projects/${p.id}`,
        facets: noFacets({
          domains: [...new Set(cs.map((x) => x.domain))],
          concepts: cs.map((x) => x.id),
          modules: [...new Set(cs.flatMap((x) => x.modules.map((m) => m.module)))],
          levels: [p.level],
          technologies: p.technologies,
          minutes: p.hours.min * 60,
          review: p.review.status,
          practical: true,
        }),
      },
      `${stripMarkdown(p.summary)} ${p.technologies.join(' ')} ${p.stages.map((s) => s.title).join(' ')} ${cs.map((x) => `${x.title} ${x.aliases.join(' ')}`).join(' ')}`,
    )
  }

  for (const l of content.lessons) {
    const cs = l.objectives.map((o) => content.knowledgeById.get(o.concept)).filter((c): c is Concept => Boolean(c))
    add(
      {
        id: `lesson:${l.id}`,
        kind: 'lesson',
        title: l.title,
        subtitle: `Lesson · ${l.minutes} minutes`,
        to: `/lessons/${l.id}`,
        facets: noFacets({
          domains: [...new Set(cs.map((c) => c.domain))],
          concepts: cs.map((c) => c.id),
          minutes: l.minutes,
          modules: [...new Set(cs.flatMap((c) => c.modules.map((m) => m.module)))],
          levels: [l.level],
          relevance: [
            ...new Set(
              l.objectives.flatMap(
                (o) =>
                  content.knowledgeById
                    .get(o.concept)
                    ?.objectives.filter((x) => x.id === o.objective)
                    .map((x) => x.relevance) ?? [],
              ),
            ),
          ],
          review: l.review.status,
        }),
      },
      `${cs.map((c) => `${c.title} ${c.aliases.join(' ')}`).join(' ')} ${l.segments.map((s) => s.title).join(' ')}`,
    )
  }

  for (const p of content.primers) {
    const subtopic = CURRICULUM.find((m) => m.id === p.module)?.subtopics.find((s) => s.id === p.subtopic)
    add(
      {
        id: `primer:${p.module}/${p.subtopic}`,
        kind: 'primer',
        title: `${subtopic?.title ?? p.subtopic}`,
        subtitle: `Primer · ${moduleTitle.get(p.module)}`,
        to: `/modules/${p.module}`,
        facets: noFacets({ modules: [p.module], review: p.review.status }),
      },
      fullPrimerText(full?.primerBySubtopic.get(`${p.module}/${p.subtopic}`)),
    )
  }

  for (const q of content.questions) {
    add(
      {
        id: q.id,
        kind: 'question',
        title: q.title,
        subtitle: `${moduleTitle.get(q.module)} · ${q.id}`,
        to: `/question/${q.id}`,
        facets: itemFacets(q.id, q.module, q.review.status, false),
      },
      `${q.id} ${q.tags.join(' ')} ${stripMarkdown(full?.questionById.get(q.id)?.prompt ?? '')}`,
    )
  }
  for (const d of content.designs) {
    add(
      {
        id: d.id,
        kind: 'design',
        title: d.title,
        subtitle: 'System design scenario',
        to: `/lab/${d.id}`,
        facets: {
          ...itemFacets(d.id, 'system-design', d.review.status, true),
          modules: ['system-design', ...d.relatedModules],
          minutes: d.estimatedMinutes,
        },
      },
      `${d.summary} ${d.tags.join(' ')}`,
    )
  }
  for (const i of content.incidents)
    add(
      {
        id: i.id,
        kind: 'incident',
        title: i.title,
        subtitle: 'Incident scenario',
        to: `/incidents/${i.id}`,
        facets: itemFacets(i.id, i.module, i.review.status, true),
      },
      `${i.tags.join(' ')} ${stripMarkdown(full?.incidentById.get(i.id)?.alert ?? '')}`,
    )
  for (const e of content.exercises)
    add(
      {
        id: e.id,
        kind: 'exercise',
        title: e.title,
        subtitle: `Code Lab · ${e.kind === 'sql' ? 'SQL' : 'Python'}`,
        to: `/code/${e.id}`,
        facets: {
          ...itemFacets(e.id, e.module, undefined, true),
          technologies: [e.kind === 'sql' ? 'SQL' : 'Python'],
          minutes: e.estimatedMinutes,
        },
      },
      `${e.tags.join(' ')} ${stripMarkdown(full?.exerciseById.get(e.id)?.prompt ?? '')}`,
    )
  for (const f of content.concepts)
    add(
      {
        id: `card:${f.id}`,
        kind: 'flashcard',
        title: stripMarkdown(f.front),
        subtitle: `Flashcard · ${moduleTitle.get(f.module)}`,
        to: '/flashcards',
        facets: noFacets({ modules: [f.module] }),
      },
      `${f.tags.join(' ')} ${stripMarkdown(f.back)}`,
    )
  return entries
}

export function matchesFilters(e: SearchEntry, f: SearchFilters): boolean {
  if (f.kinds?.size && !f.kinds.has(e.kind)) return false
  if (f.domain && !e.facets.domains.includes(f.domain)) return false
  if (f.module && !e.facets.modules.includes(f.module)) return false
  if (f.level && !e.facets.levels.includes(f.level)) return false
  if (f.relevance && !e.facets.relevance.includes(f.relevance)) return false
  if (f.review && e.facets.review !== f.review) return false
  if (f.practical && !e.facets.practical) return false
  if (f.concept && !e.facets.concepts.includes(f.concept)) return false
  if (f.technology && !e.facets.technologies.includes(f.technology)) return false
  if (f.maxMinutes && (e.facets.minutes === undefined || e.facets.minutes > f.maxMinutes)) return false
  if (f.intent && intentOf(e) !== f.intent) return false
  return true
}

/** Whether any filter narrows the results, so that browsing without words lists them. */
export function hasFilters(f: SearchFilters): boolean {
  return Object.values(f).some((v) => (v instanceof Set ? v.size > 0 : v !== undefined && v !== '' && v !== false))
}

export function search(
  index: readonly SearchEntry[],
  query: string,
  limit = 30,
  filters: SearchFilters = {},
): SearchEntry[] {
  const q = query.trim().toLowerCase()
  const terms = q.split(/\s+/).filter(Boolean)
  const pool = index.filter((e) => matchesFilters(e, filters))
  if (!terms.length) {
    // Browsing by filters alone lists what they select, most fundamental kinds first.
    if (hasFilters(filters))
      return pool
        .filter((e) => e.kind !== 'page' || filters.intent === 'assess')
        .sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.title.localeCompare(b.title))
        .slice(0, limit)
    return pool.filter((e) => e.kind === 'page').slice(0, limit)
  }
  const scored: { entry: SearchEntry; score: number }[] = []
  for (const entry of pool) {
    let score = 0
    let all = true
    for (const term of terms) {
      if (entry.title_lc.includes(term)) score += entry.title_lc.startsWith(term) ? 6 : 4
      else if (entry.exact.some((x) => x.includes(term))) score += 4
      else if (entry.body_lc.includes(term)) score += 1
      else {
        all = false
        break
      }
    }
    if (!all) continue
    // The whole query is an abbreviation or an alternate name of this entry.
    if (entry.exact.includes(q) || entry.title_lc === q || entry.title_lc.startsWith(`${q}:`)) score += 20
    scored.push({ entry, score: score * 10 - KIND_RANK[entry.kind] })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit)
    .map((s) => s.entry)
}
