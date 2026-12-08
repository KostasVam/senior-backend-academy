/**
 * Validation and reporting for the concept registry and the foundations checklist.
 * Pure functions over loaded content; called by validate.ts and by the report command.
 */
import { CURRICULUM, subtopicDef } from '@/content/curriculum'
import type { RawContent } from '@/content/repository'
import {
  ConceptSchema,
  DECLARABLE_DIMENSIONS,
  FOUNDATION_DOMAINS,
  FoundationTopicSchema,
  LEVELS,
  type AssessableKind,
  type Concept,
  type DeclarableDimension,
  type FoundationTopic,
  type Level,
  type ResourceRef,
} from '@/domain/content/knowledge'
import type { Difficulty } from '@/domain/content/schema'
import { substanceByConcept, topicStatus, TOPIC_STATUS_LABEL, type ConceptSubstance, type TopicStatus } from '@/domain/content/substance'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

/** Learning levels an item of each difficulty can plausibly assess. Outside this band is a warning, not an error. */
export const LEVELS_FOR_DIFFICULTY: Record<Difficulty, readonly Level[]> = {
  foundational: [1, 2],
  intermediate: [1, 2, 3],
  advanced: [2, 3, 4],
  expert: [3, 4],
}

type Interaction = RawContent['questions'][number]['interaction']

/**
 * Dimensions an item cannot exercise, whatever its content says. Recognition needs
 * options to recognise; recall and spoken explanation need an answer produced
 * without options.
 */
export function impossibleDimensions(kind: AssessableKind, interaction?: Interaction): DeclarableDimension[] {
  switch (kind) {
    case 'question':
      return interaction === 'open' ? ['recognition'] : ['recall', 'communication']
    case 'exercise':
      return ['recognition', 'recall', 'communication']
    case 'design':
      return ['recognition']
    case 'incident':
      return ['recall']
  }
}

interface Lookup {
  questions: Map<string, RawContent['questions'][number]>
  exercises: Map<string, RawContent['exercises'][number]>
  designs: Map<string, RawContent['designs'][number]>
  incidents: Map<string, RawContent['incidents'][number]>
  flashcards: Set<string>
  primers: Set<string>
  visualizers: Set<string>
  /** Project ids and `project/stage` ids. */
  projects: Set<string>
}

function lookup(raw: RawContent): Lookup {
  return {
    questions: new Map(raw.questions.map((q) => [q.id, q])),
    exercises: new Map(raw.exercises.map((e) => [e.id, e])),
    designs: new Map(raw.designs.map((d) => [d.id, d])),
    incidents: new Map(raw.incidents.map((i) => [i.id, i])),
    flashcards: new Set(raw.concepts.map((c) => c.id)),
    primers: new Set(raw.primers.map((p) => `${p.module}/${p.subtopic}`)),
    visualizers: new Set(raw.visualizers.map((v) => v.id)),
    projects: new Set(
      raw.projects.flatMap((p) => [p.id, ...(Array.isArray(p.stages) ? p.stages.map((s) => `${p.id}/${s.id}`) : [])]),
    ),
  }
}

/** Why a reference does not resolve, or undefined when it does. Lessons, worked examples and diagrams are checked elsewhere. */
function unresolved(ref: ResourceRef, l: Lookup): string | undefined {
  const known = (() => {
    switch (ref.kind) {
      case 'primer':
        return l.primers.has(ref.id)
      case 'question':
        return l.questions.has(ref.id)
      case 'exercise':
        return l.exercises.has(ref.id)
      case 'design':
        return l.designs.has(ref.id)
      case 'incident':
        return l.incidents.has(ref.id)
      case 'flashcard':
        return l.flashcards.has(ref.id)
      case 'visualizer':
        return l.visualizers.has(ref.id)
      case 'project':
        return l.projects.has(ref.id)
      default:
        return false
    }
  })()
  return known ? undefined : `unknown ${ref.kind} "${ref.id}"`
}

function difficultyOf(kind: AssessableKind, id: string, l: Lookup): Difficulty | undefined {
  switch (kind) {
    case 'question':
      return l.questions.get(id)?.difficulty
    case 'exercise':
      return l.exercises.get(id)?.difficulty
    case 'design':
      return l.designs.get(id)?.difficulty
    case 'incident':
      return l.incidents.get(id)?.difficulty
  }
}

/** Every prerequisite cycle, each reported once, as a list of ids that returns to its start. */
export function prerequisiteCycles(concepts: readonly Pick<Concept, 'id' | 'prerequisites'>[]): string[][] {
  const edges = new Map(concepts.map((c) => [c.id, c.prerequisites]))
  const state = new Map<string, 'open' | 'done'>()
  const stack: string[] = []
  const cycles: string[][] = []
  const seen = new Set<string>()
  const visit = (id: string) => {
    state.set(id, 'open')
    stack.push(id)
    for (const next of edges.get(id) ?? []) {
      if (!edges.has(next)) continue
      const s = state.get(next)
      if (s === 'open') {
        const cycle = [...stack.slice(stack.indexOf(next)), next]
        const key = [...cycle.slice(0, -1)].sort().join('>')
        if (!seen.has(key)) {
          seen.add(key)
          cycles.push(cycle)
        }
      } else if (s === undefined) visit(next)
    }
    stack.pop()
    state.set(id, 'done')
  }
  for (const c of concepts) if (!state.has(c.id)) visit(c.id)
  return cycles
}

function duplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>()
  const dup = new Set<T>()
  for (const v of values) (seen.has(v) ? dup : seen).add(v)
  return [...dup]
}

export function validateKnowledge(raw: RawContent, add: (f: Finding) => void, options: { partial?: boolean } = {}): { concepts: Concept[]; topics: FoundationTopic[] } {
  const l = lookup(raw)
  const concepts: Concept[] = []
  raw.knowledge.forEach((item, i) => {
    const parsed = ConceptSchema.safeParse(item)
    const where = `concept:${(item as { id?: string })?.id ?? `#${i}`}`
    if (parsed.success) concepts.push(parsed.data)
    else for (const issue of parsed.error.issues) add({ level: 'error', where, message: `schema: ${issue.path.join('.')} ${issue.message}` })
  })
  const topics: FoundationTopic[] = []
  raw.foundations.forEach((item, i) => {
    const parsed = FoundationTopicSchema.safeParse(item)
    const t = item as { domain?: string; id?: string }
    const where = `foundation:${t?.domain ?? '?'}/${t?.id ?? `#${i}`}`
    if (parsed.success) topics.push(parsed.data)
    else for (const issue of parsed.error.issues) add({ level: 'error', where, message: `schema: ${issue.path.join('.')} ${issue.message}` })
  })

  const ids = new Set(concepts.map((c) => c.id))
  for (const id of duplicates(concepts.map((c) => c.id))) add({ level: 'error', where: `concept:${id}`, message: 'duplicate concept id' })
  // In a partial run other files are missing, so references to them cannot be judged.
  const crossFile = !options.partial

  for (const c of concepts) {
    const where = `concept:${c.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    const warning = (message: string) => add({ level: 'warning', where, message })

    for (const m of c.modules) if (m.subtopic && !subtopicDef(m.module, m.subtopic)) error(`unknown subtopic "${m.module}/${m.subtopic}"`)

    for (const [field, list] of [
      ['prerequisites', c.prerequisites],
      ['related', c.related],
      ['alternatives', c.alternatives],
    ] as const) {
      for (const id of duplicates(list)) error(`${field}: "${id}" is listed twice`)
      for (const id of list) {
        if (id === c.id) error(`${field}: refers to itself`)
        else if (crossFile && !ids.has(id)) error(`${field}: unknown concept "${id}"`)
      }
    }

    for (const id of duplicates(c.objectives.map((o) => o.id))) error(`duplicate objective id "${id}"`)
    const objectives = new Map(c.objectives.map((o) => [o.id, o]))

    for (const r of c.resources) {
      const problem = unresolved(r, l)
      if (problem) error(`resource: ${problem}`)
    }
    for (const key of duplicates(c.resources.map((r) => `${r.kind}:${r.id}`))) error(`resource "${key}" is listed twice`)

    for (const key of duplicates(c.assessments.map((a) => `${a.kind}:${a.id}`))) {
      error(`assessment "${key}" is listed twice; one item gives evidence for one objective of a concept`)
    }
    for (const a of c.assessments) {
      const label = `assessment ${a.kind} "${a.id}"`
      const problem = unresolved(a, l)
      if (problem) {
        error(`${label}: ${problem.replace(/^unknown \w+ /, 'unknown item ')}`)
        continue
      }
      const objective = objectives.get(a.objective)
      if (!objective) error(`${label}: unknown objective "${a.objective}"`)
      for (const d of duplicates(a.dimensions)) error(`${label}: dimension "${d}" is listed twice`)
      const interaction = a.kind === 'question' ? l.questions.get(a.id)?.interaction : undefined
      const impossible = impossibleDimensions(a.kind, interaction)
      for (const d of a.dimensions) {
        if (impossible.includes(d)) error(`${label}: a ${interaction ?? a.kind} item cannot give "${d}" evidence`)
      }
      const difficulty = difficultyOf(a.kind, a.id, l)
      if (objective && difficulty && !LEVELS_FOR_DIFFICULTY[difficulty].includes(objective.level)) {
        warning(`${label}: a ${difficulty} item assesses level-${objective.level} objective "${objective.id}"`)
      }
    }
    if (!c.resources.length && !c.assessments.length) warning('nothing teaches or assesses this concept yet')
  }

  if (crossFile) {
    for (const cycle of prerequisiteCycles(concepts)) {
      add({ level: 'error', where: `concept:${cycle[0]}`, message: `prerequisite cycle: ${cycle.join(' -> ')}` })
    }
  }

  for (const key of duplicates(topics.map((t) => `${t.domain}/${t.id}`))) add({ level: 'error', where: `foundation:${key}`, message: 'duplicate topic' })
  for (const t of topics) {
    const where = `foundation:${t.domain}/${t.id}`
    for (const r of t.audit.found) {
      const problem = unresolved(r, l)
      if (problem) add({ level: 'error', where, message: `audit: ${problem}` })
    }
    if (crossFile) for (const id of t.concepts) if (!ids.has(id)) add({ level: 'error', where, message: `unknown concept "${id}"` })
    if (t.deferred && t.concepts.length) add({ level: 'error', where, message: 'a topic modelled by a concept cannot also be deferred' })
  }
  return { concepts, topics }
}

// ---------------------------------------------------------------------------
// Curriculum mapping report (docs/FOUNDATIONS.md)
// ---------------------------------------------------------------------------

const COVERAGE_LABEL = { none: 'None', 'advanced-only': 'Advanced only', partial: 'Partial', foundational: 'Foundational' } as const

function levelRange(levels: readonly number[]): string {
  if (!levels.length) return '-'
  const sorted = [...new Set(levels)].sort()
  return sorted.length === 1 ? `L${sorted[0]}` : `L${sorted[0]}-${sorted[sorted.length - 1]}`
}

function dimensionSummary(c: Concept): string {
  const counts = new Map<DeclarableDimension, number>()
  for (const a of c.assessments) for (const d of a.dimensions) counts.set(d, (counts.get(d) ?? 0) + 1)
  const parts = DECLARABLE_DIMENSIONS.filter((d) => counts.has(d)).map((d) => `${d} ${counts.get(d)}`)
  return parts.length ? parts.join(', ') : 'none'
}

/** Dimensions a concept has no assessment for, which is what "gap" means at concept level. */
function missingDimensions(c: Concept): DeclarableDimension[] {
  const have = new Set(c.assessments.flatMap((a) => a.dimensions))
  return (['recall', 'mechanism', 'application', 'transfer'] as const).filter((d) => !have.has(d))
}

/** Why a concept is not substantive, or "-" when it is. */
function shortfall(s: ConceptSubstance | undefined): string {
  if (!s) return '-'
  const why: string[] = []
  if (!s.reviewed) why.push('draft')
  if (!s.instruction) why.push('nothing teaches it')
  if (s.assessedObjectives < s.objectives) why.push(`${s.objectives - s.assessedObjectives} objective(s) unassessed`)
  if (!s.testOut) why.push(`${s.questions} question(s); Test Out needs 2`)
  return why.length ? why.join('; ') : '-'
}

export function renderFoundationsMarkdown(raw: RawContent): string {
  const concepts = raw.knowledge
  const byId = new Map(concepts.map((c) => [c.id, c]))
  const topics = raw.foundations
  const lines: string[] = []
  const totalItems = raw.questions.length + raw.exercises.length + raw.designs.length + raw.incidents.length
  const mapped = new Set(concepts.flatMap((c) => c.assessments.map((a) => `${a.kind}:${a.id}`)))
  const substance = substanceByConcept(concepts, raw.lessons, new Set(raw.questions.map((q) => q.id)))
  const status = new Map(topics.map((t) => [t, topicStatus(t, substance)]))
  const countStatus = (ts: readonly FoundationTopic[], s: TopicStatus) => ts.filter((t) => status.get(t) === s).length

  lines.push(
    '# Foundations curriculum mapping',
    '',
    'Generated by `npm run content:report` from `src/content/knowledge/`. Do not edit by hand.',
    '',
    '- **Audit coverage** is what the content offered for each topic before Part 4 added anything:',
    '  - `none`: nothing assesses or explains it;',
    '  - `advanced-only`: it is only assumed inside advanced or expert items;',
    '  - `partial`: foundational or intermediate items cover part of it;',
    '  - `foundational`: it is directly assessed and explained at an introductory level.',
    '- **Concepts** are the registry entries that now model the topic. A topic without concepts is not yet modelled.',
    '- **Assessment** counts are mappings of existing items to a concept objective, by evidence dimension. A mapping is an editorial judgement and carries the concept\'s review record.',
    '- **Mapped** topics have at least one concept. Mapping alone says nothing about teaching.',
    '- **Taught and assessed** topics have only concepts that are reviewed, are taught by a lesson or a linked primer, have every objective assessed, and have at least two questions for Test Out. This is computed from metadata: whether the linked instruction really teaches each objective is checked in review, not computed.',
    '- **Deferred** topics are deliberately not covered yet, each with its reason.',
    '',
    '## Summary',
    '',
    '| Domain | Topics | None | Advanced only | Partial | Foundational | Mapped | Taught and assessed | Deferred | Concepts |',
    '|---|---|---|---|---|---|---|---|---|---|',
  )
  for (const d of FOUNDATION_DOMAINS) {
    const ts = topics.filter((t) => t.domain === d.id)
    const count = (c: keyof typeof COVERAGE_LABEL) => ts.filter((t) => t.audit.coverage === c).length
    lines.push(
      `| ${d.title} | ${ts.length} | ${count('none')} | ${count('advanced-only')} | ${count('partial')} | ${count('foundational')} | ${ts.filter((t) => t.concepts.length).length} | ${countStatus(ts, 'substantive')} | ${countStatus(ts, 'deferred')} | ${concepts.filter((c) => c.domain === d.id).length} |`,
    )
  }
  const all = (c: keyof typeof COVERAGE_LABEL) => topics.filter((t) => t.audit.coverage === c).length
  lines.push(
    `| **All** | **${topics.length}** | **${all('none')}** | **${all('advanced-only')}** | **${all('partial')}** | **${all('foundational')}** | **${topics.filter((t) => t.concepts.length).length}** | **${countStatus(topics, 'substantive')}** | **${countStatus(topics, 'deferred')}** | **${concepts.length}** |`,
    '',
    `Assessable items mapped to at least one concept: ${mapped.size} of ${totalItems}. Unmapped items keep counting toward subtopic mastery exactly as before.`,
    '',
  )

  for (const d of FOUNDATION_DOMAINS) {
    const ts = topics.filter((t) => t.domain === d.id)
    if (!ts.length) continue
    lines.push(`## ${d.title}`, '', '| Topic | Audit coverage | Existing content found | Concepts | Status | Audit note |', '|---|---|---|---|---|---|')
    for (const t of ts) {
      const kinds = new Map<string, number>()
      for (const r of t.audit.found) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1)
      const found = kinds.size ? [...kinds].map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`).join(', ') : '-'
      const cs = t.concepts.length ? t.concepts.map((id) => byId.get(id)?.title ?? id).join(', ') : 'not modelled'
      const st = status.get(t) ?? 'open'
      const label = (st === 'deferred' ? `Deferred: ${t.deferred ?? ''}` : TOPIC_STATUS_LABEL[st]).replace(/\|/g, '\\|')
      lines.push(`| ${t.title} | ${COVERAGE_LABEL[t.audit.coverage]} | ${found} | ${cs} | ${label} | ${t.audit.note.replace(/\|/g, '\\|')} |`)
    }
    lines.push('')
  }

  lines.push(
    '## Concepts',
    '',
    '| Concept | Domain | Prerequisites | Objectives | Levels | Assessment by dimension | Exercises | Review | Missing evidence | Not yet substantive because |',
    '|---|---|---|---|---|---|---|---|---|---|',
  )
  for (const c of [...concepts].sort((a, b) => FOUNDATION_DOMAINS.findIndex((d) => d.id === a.domain) - FOUNDATION_DOMAINS.findIndex((d) => d.id === b.domain) || a.id.localeCompare(b.id))) {
    const domain = FOUNDATION_DOMAINS.find((d) => d.id === c.domain)?.title ?? c.domain
    const prereq = c.prerequisites.length ? c.prerequisites.map((id) => byId.get(id)?.title ?? id).join(', ') : '-'
    const exercises = c.assessments.filter((a) => a.kind === 'exercise').length
    const missing = missingDimensions(c)
    lines.push(
      `| ${c.title} | ${domain} | ${prereq} | ${c.objectives.length} | ${levelRange(c.objectives.map((o) => o.level))} | ${dimensionSummary(c)} | ${exercises || '-'} | ${c.review.status} | ${missing.length ? missing.join(', ') : '-'} | ${shortfall(substance.get(c.id))} |`,
    )
  }
  lines.push('')
  void LEVELS
  void CURRICULUM
  return lines.join('\n')
}
