import { useMemo, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ensureContent, useContentIfLoaded, useMeta } from '@/app/store'
import {
  buildSearchIndex,
  hasFilters,
  intentOf,
  search,
  SEARCH_INTENT_LABEL,
  SEARCH_INTENTS,
  SEARCH_KIND_LABEL,
  SEARCH_KINDS,
  type SearchEntry,
  type SearchFilters,
  type SearchIntent,
  type SearchKind,
} from '@/app/search'
import { CURRICULUM } from '@/content/curriculum'
import { FOUNDATION_DOMAINS, LEVEL_LABEL, LEVELS, RELEVANCE, RELEVANCE_LABEL } from '@/domain/content/knowledge'
import { Badge, Card, Field, Input, PageHeader, Select } from '@/ui/primitives'
import { timed } from '@/domain/perf'

const REVIEW = ['reviewed', 'verified', 'draft'] as const
const MINUTES = [10, 20, 30, 60] as const

function parseFilters(params: URLSearchParams): SearchFilters {
  const kind = params.get('kind')
  const review = params.get('review')
  const intent = params.get('intent')
  return {
    ...(kind && (SEARCH_KINDS as readonly string[]).includes(kind) ? { kinds: new Set([kind as SearchKind]) } : {}),
    ...(params.get('domain') ? { domain: params.get('domain')! } : {}),
    ...(params.get('module') ? { module: params.get('module')! } : {}),
    ...(params.get('level') ? { level: Number(params.get('level')) } : {}),
    ...(params.get('relevance') ? { relevance: params.get('relevance')! } : {}),
    ...(review && (REVIEW as readonly string[]).includes(review) ? { review: review as (typeof REVIEW)[number] } : {}),
    ...(params.get('practical') === '1' ? { practical: true } : {}),
    ...(params.get('concept') ? { concept: params.get('concept')! } : {}),
    ...(params.get('tech') ? { technology: params.get('tech')! } : {}),
    ...(Number(params.get('minutes')) > 0 ? { maxMinutes: Number(params.get('minutes')) } : {}),
    ...(intent && (SEARCH_INTENTS as readonly string[]).includes(intent) ? { intent: intent as SearchIntent } : {}),
  }
}

/** Results under their intent (Understand, Practise, Assess, ...), in the order of `SEARCH_INTENTS`. */
function groupByIntent(results: readonly SearchEntry[]): [SearchIntent, SearchEntry[]][] {
  const groups = new Map<SearchIntent, SearchEntry[]>()
  for (const r of results) {
    const i = intentOf(r)
    groups.set(i, [...(groups.get(i) ?? []), r])
  }
  return SEARCH_INTENTS.flatMap((i) => (groups.has(i) ? [[i, groups.get(i)!] as [SearchIntent, SearchEntry[]]] : []))
}

function ResultList({ results }: { results: readonly SearchEntry[] }) {
  return (
    <ul className="divide-y divide-line">
      {results.map((r) => (
        <li key={r.id} className="flex items-start gap-3 p-3">
          <Badge className="w-20 shrink-0 justify-center">{SEARCH_KIND_LABEL[r.kind]}</Badge>
          <div className="min-w-0">
            <Link to={r.to} className="font-medium underline-offset-2 hover:underline">
              {r.title}
            </Link>
            <p className="text-xs text-muted">
              {r.subtitle}
              {r.facets.minutes !== undefined && !/minutes/.test(r.subtitle) && ` · about ${r.facets.minutes} min`}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Every search result with filters. The state lives in the URL so a search can be linked. */
export function SearchPage() {
  const content = useMeta()
  const full = useContentIfLoaded()
  // Item text joins the index once the full content is in; start loading it now.
  useEffect(() => {
    void ensureContent()
  }, [])
  const index = useMemo(() => timed('search-index', () => buildSearchIndex(content, full)), [content, full])
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const filters = useMemo(() => parseFilters(params), [params])
  const results = useMemo(() => search(index, q, 200, filters), [index, q, filters])
  const browsing = q.trim() !== '' || hasFilters(filters)
  const grouped = params.get('group') === 'intent'
  const concepts = useMemo(() => [...content.knowledge].sort((a, b) => a.title.localeCompare(b.title)), [content])
  const technologies = useMemo(
    () => [...new Set(index.flatMap((e) => e.facets.technologies))].sort((a, b) => a.localeCompare(b)),
    [index],
  )
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader
        title="Search"
        description="Concepts and their other names, abbreviations, lessons, primers, questions, flashcards, Code Lab exercises, design scenarios and incidents. Everything is searched on this device."
      />
      <Card className="space-y-3 p-4">
        <Field label="Search for">
          <Input
            type="search"
            value={q}
            autoFocus
            placeholder="For example MVCC, consumer lag or idempotency"
            onChange={(e) => set('q', e.target.value)}
          />
        </Field>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Kind">
            <Select value={params.get('kind') ?? ''} onChange={(e) => set('kind', e.target.value)}>
              <option value="">Everything</option>
              {SEARCH_KINDS.filter((k) => k !== 'page').map((k) => (
                <option key={k} value={k}>
                  {SEARCH_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Foundation domain">
            <Select value={params.get('domain') ?? ''} onChange={(e) => set('domain', e.target.value)}>
              <option value="">Any</option>
              {FOUNDATION_DOMAINS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Backend module">
            <Select value={params.get('module') ?? ''} onChange={(e) => set('module', e.target.value)}>
              <option value="">Any</option>
              {CURRICULUM.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Learning level">
            <Select value={params.get('level') ?? ''} onChange={(e) => set('level', e.target.value)}>
              <option value="">Any</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}: {LEVEL_LABEL[l]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Interview relevance">
            <Select value={params.get('relevance') ?? ''} onChange={(e) => set('relevance', e.target.value)}>
              <option value="">Any</option>
              {RELEVANCE.map((r) => (
                <option key={r} value={r}>
                  {RELEVANCE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Review status">
            <Select value={params.get('review') ?? ''} onChange={(e) => set('review', e.target.value)}>
              <option value="">Any</option>
              {REVIEW.map((r) => (
                <option key={r} value={r}>
                  {r[0]!.toUpperCase() + r.slice(1)}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2">
            <input
              type="checkbox"
              checked={params.get('practical') === '1'}
              onChange={(e) => set('practical', e.target.checked ? '1' : '')}
            />
            Only hands-on work
          </label>
          <Field label="Concept">
            <Select value={params.get('concept') ?? ''} onChange={(e) => set('concept', e.target.value)}>
              <option value="">Any</option>
              {concepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language or tool">
            <Select value={params.get('tech') ?? ''} onChange={(e) => set('tech', e.target.value)}>
              <option value="">Any</option>
              {technologies.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Time">
            <Select value={params.get('minutes') ?? ''} onChange={(e) => set('minutes', e.target.value)}>
              <option value="">Any</option>
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  Up to {m} minutes
                </option>
              ))}
            </Select>
          </Field>
          <Field label="What for">
            <Select value={params.get('intent') ?? ''} onChange={(e) => set('intent', e.target.value)}>
              <option value="">Anything</option>
              {SEARCH_INTENTS.filter((i) => i !== 'navigate').map((i) => (
                <option key={i} value={i}>
                  {SEARCH_INTENT_LABEL[i]}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex items-center gap-2 self-end pb-2">
            <input type="checkbox" checked={grouped} onChange={(e) => set('group', e.target.checked ? 'intent' : '')} />
            Group by what it is for
          </label>
        </div>
        {params.get('minutes') && (
          <p className="text-xs text-muted">
            Time keeps only what has an estimate: lessons, visualizers, exercises, designs and projects.
          </p>
        )}
      </Card>
      <p className="text-sm text-muted" role="status">
        {browsing
          ? `${results.length}${results.length === 200 ? '+' : ''} results`
          : 'Type to search, or choose a filter.'}
      </p>
      {browsing &&
        (!results.length ? (
          <Card>
            <p className="p-6 text-center text-sm text-muted">Nothing matches with these filters.</p>
          </Card>
        ) : grouped ? (
          groupByIntent(results).map(([intent, list]) => (
            <section key={intent} aria-labelledby={`intent-${intent}`}>
              <h2 id={`intent-${intent}`} className="mb-2 text-sm font-semibold">
                {SEARCH_INTENT_LABEL[intent]} <span className="font-normal text-muted">({list.length})</span>
              </h2>
              <Card>
                <ResultList results={list} />
              </Card>
            </section>
          ))
        ) : (
          <Card>
            <ResultList results={results} />
          </Card>
        ))}
    </div>
  )
}
