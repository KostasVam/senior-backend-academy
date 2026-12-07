/** A small in-memory search over every item, built once per content load. */
import { CURRICULUM } from '@/content/curriculum'
import type { ContentIndex } from '@/content/repository'
import { stripMarkdown } from '@/ui/stripMarkdown'
import { NAV, SECONDARY_NAV } from './nav'

export interface SearchEntry {
  id: string
  kind: 'page' | 'module' | 'question' | 'design' | 'incident' | 'exercise'
  title: string
  subtitle: string
  to: string
  /** Lower-case text searched, title first so that title hits rank higher. */
  title_lc: string
  body_lc: string
}

const KIND_RANK: Record<SearchEntry['kind'], number> = { page: 0, module: 1, design: 2, incident: 3, exercise: 3, question: 4 }

export function buildSearchIndex(content: ContentIndex): SearchEntry[] {
  const entries: SearchEntry[] = []
  const add = (e: Omit<SearchEntry, 'title_lc' | 'body_lc'>, body: string) => entries.push({ ...e, title_lc: e.title.toLowerCase(), body_lc: body.toLowerCase() })
  for (const n of [...NAV, ...SECONDARY_NAV]) add({ id: `page:${n.to}`, kind: 'page', title: n.label, subtitle: 'Page', to: n.to }, '')
  for (const m of CURRICULUM) {
    add({ id: `module:${m.id}`, kind: 'module', title: m.title, subtitle: `Module ${m.number}`, to: `/modules/${m.id}` }, `${m.description} ${m.subtopics.map((s) => `${s.title} ${s.scope}`).join(' ')}`)
  }
  const moduleTitle = new Map(CURRICULUM.map((m) => [m.id, m.short]))
  for (const q of content.questions) {
    add(
      { id: q.id, kind: 'question', title: q.title, subtitle: `${moduleTitle.get(q.module)} · ${q.id}`, to: `/question/${q.id}` },
      `${q.id} ${q.tags.join(' ')} ${stripMarkdown(q.prompt)}`,
    )
  }
  for (const d of content.designs) add({ id: d.id, kind: 'design', title: d.title, subtitle: 'System design scenario', to: `/lab/${d.id}` }, `${d.summary} ${d.tags.join(' ')}`)
  for (const i of content.incidents) add({ id: i.id, kind: 'incident', title: i.title, subtitle: 'Incident scenario', to: `/incidents/${i.id}` }, `${i.tags.join(' ')} ${stripMarkdown(i.alert)}`)
  for (const e of content.exercises) add({ id: e.id, kind: 'exercise', title: e.title, subtitle: `Code Lab · ${e.kind === 'sql' ? 'SQL' : 'Python'}`, to: `/code/${e.id}` }, `${e.tags.join(' ')} ${stripMarkdown(e.prompt)}`)
  return entries
}

export function search(index: readonly SearchEntry[], query: string, limit = 30): SearchEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return index.filter((e) => e.kind === 'page').slice(0, limit)
  const scored: { entry: SearchEntry; score: number }[] = []
  for (const entry of index) {
    let score = 0
    let all = true
    for (const term of terms) {
      if (entry.title_lc.includes(term)) score += entry.title_lc.startsWith(term) ? 6 : 4
      else if (entry.body_lc.includes(term)) score += 1
      else {
        all = false
        break
      }
    }
    if (all) scored.push({ entry, score: score * 10 - KIND_RANK[entry.kind] })
  }
  return scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title)).slice(0, limit).map((s) => s.entry)
}
