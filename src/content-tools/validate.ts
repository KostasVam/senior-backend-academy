/**
 * Content validation. Pure functions over loaded content, used by the CLI
 * (`npm run content:validate`) and by the test suite.
 */
import { z } from 'zod'
import { CURRICULUM, subtopicDef } from '@/content/curriculum'
import type { RawContent } from '@/content/repository'
import {
  ConceptCardSchema,
  FORMAT_INTERACTIONS,
  IncidentScenarioSchema,
  MODULE_IDS,
  QuestionSchema,
  SystemDesignScenarioSchema,
  TrackSchema,
  type ArchGraph,
  type Exhibit,
  type IncidentLeadership,
  type ModuleId,
  type Question,
} from '@/domain/content/schema'
import { ExerciseSchema } from '@/domain/content/exercise'
import { PrimerSchema } from '@/domain/content/primer'
import { fingerprint } from './fingerprint'
import { validateKnowledge } from './knowledge'
import { validateGoals } from './goals'
import { validateLessons } from './lessons'
import { validateGlossary } from './glossary'
import { validateExplorer } from './explorer'
import { validateVisualizers } from './visualizers'
import { validateProjects } from './projects'
import { validateSpecializations } from './specializations'
import { evaluateChecks, graphProblems } from '@/domain/lab/checks'

export interface Finding {
  level: 'error' | 'warning'
  /** Item id, or a file path when the item has no usable id. */
  where: string
  message: string
}

export interface ValidationResult {
  findings: Finding[]
  errors: number
  warnings: number
}

const MIN_ITEMS_PER_SUBTOPIC = 3
const NEAR_DUPLICATE_WARN = 0.6
const NEAR_DUPLICATE_FAIL = 0.85

function describeIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 12).map((issue) => {
    const path = issue.path.length ? issue.path.join('.') : '(root)'
    return `${path}: ${issue.message}`
  })
}

function duplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>()
  const dup = new Set<T>()
  for (const v of values) {
    if (seen.has(v)) dup.add(v)
    seen.add(v)
  }
  return [...dup]
}

function shingles(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const out = new Set<string>()
  for (let i = 0; i + 2 < words.length; i++) out.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`)
  return out
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0
  let common = 0
  for (const s of a) if (b.has(s)) common++
  return common / (a.size + b.size - common)
}

function questionText(q: Question): string {
  const parts = [q.prompt]
  for (const e of q.exhibits ?? []) if (e.kind === 'code') parts.push(e.code)
  if (q.interaction === 'fill-blanks') parts.push(q.template.code)
  if (q.interaction === 'line-select') parts.push(q.snippet.code)
  return parts.join(' ')
}

function checkExhibits(exhibits: readonly Exhibit[], where: string, add: (f: Finding) => void) {
  for (const id of duplicates(exhibits.map((e) => e.id))) {
    add({ level: 'error', where, message: `duplicate exhibit id "${id}"` })
  }
  for (const e of exhibits) {
    if (e.kind === 'diagram') checkGraph(e.graph, where, `exhibit "${e.id}"`, add)
    if (e.kind === 'table') {
      for (const row of e.rows) {
        if (row.length !== e.columns.length) {
          add({
            level: 'error',
            where,
            message: `table "${e.id}" has a row with ${row.length} cells for ${e.columns.length} columns`,
          })
          break
        }
      }
    }
    if (e.kind === 'trace') {
      const ids = new Set(e.spans.map((s) => s.id))
      for (const s of e.spans) {
        if (s.parent && !ids.has(s.parent)) {
          add({ level: 'error', where, message: `trace "${e.id}": span "${s.id}" has unknown parent "${s.parent}"` })
        }
        // A child span that starts before its parent misdraws the waterfall.
        const parent = s.parent ? e.spans.find((p) => p.id === s.parent) : undefined
        if (parent && s.startMs < parent.startMs) {
          add({ level: 'error', where, message: `trace "${e.id}": span "${s.id}" starts before its parent` })
        }
      }
    }
    if (e.kind === 'series') {
      const xs = e.series.flatMap((s) => s.points.map((p) => p[0]))
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
      for (const m of e.markers ?? []) {
        if (m.x < lo || m.x > hi)
          add({ level: 'error', where, message: `series "${e.id}": marker "${m.label}" lies outside the data range` })
      }
      for (const s of e.series) {
        if (s.points.some((p, i) => i > 0 && p[0] <= s.points[i - 1]![0])) {
          add({
            level: 'error',
            where,
            message: `series "${e.id}": points of "${s.name}" are not in increasing x order`,
          })
        }
        if (e.measure === 'counter' && s.points.some((p, i) => i > 0 && p[1] < s.points[i - 1]![1])) {
          add({
            level: 'warning',
            where,
            message: `series "${e.id}": cumulative counter "${s.name}" decreases (a reset should be explained)`,
          })
        }
        if (e.measure === 'percentage' && s.points.some((p) => p[1] < 0 || p[1] > 100)) {
          add({ level: 'error', where, message: `series "${e.id}": percentage "${s.name}" leaves 0–100` })
        }
      }
    }
  }
}

function checkGraph(graph: ArchGraph, where: string, label: string, add: (f: Finding) => void) {
  for (const problem of graphProblems(graph)) add({ level: 'error', where, message: `${label}: ${problem}` })
}

function checkRubricIds(rubric: readonly { id: string }[], where: string, label: string, add: (f: Finding) => void) {
  for (const id of duplicates(rubric.map((r) => r.id))) {
    add({ level: 'error', where, message: `${label}: duplicate rubric id "${id}"` })
  }
}

/** Minimum sizes of an incident's leadership block: enough for a meaningful rehearsal. */
export const LEADERSHIP_MINIMUMS = {
  roles: 4,
  stakeholders: 3,
  impactData: 3,
  escalation: 1,
  referenceUpdates: 2,
  referenceAudiences: 2,
  assumptions: 2,
  rubric: 4,
} as const
/** Roles every leadership block must describe. */
export const LEADERSHIP_REQUIRED_ROLES = ['incident-commander', 'operations-lead', 'communications-lead'] as const

/**
 * Rules for the optional leadership block of an incident, beside the `lab` rules. The schema
 * already rejects empty strings and over-long text; this checks counts, ids and references.
 */
export function checkLeadership(
  where: string,
  lead: IncidentLeadership,
  exhibitIds: ReadonlySet<string>,
  add: (f: Finding) => void,
) {
  const error = (message: string) => add({ level: 'error', where, message: `leadership: ${message}` })
  const min = LEADERSHIP_MINIMUMS
  const atLeast = (count: number, need: number, what: string) => {
    if (count < need) error(`needs at least ${need} ${what} (has ${count})`)
  }
  atLeast(lead.roles.length, min.roles, 'roles')
  for (const r of duplicates(lead.roles.map((x) => x.role))) error(`role "${r}" is described twice`)
  for (const r of LEADERSHIP_REQUIRED_ROLES)
    if (!lead.roles.some((x) => x.role === r)) error(`the role "${r}" must be described`)
  for (const x of lead.roles) {
    for (const t of duplicates(x.responsibilities.map((v) => v.toLowerCase())))
      error(`role "${x.role}" lists the responsibility "${t}" twice`)
    for (const t of duplicates(x.constraints.map((v) => v.toLowerCase())))
      error(`role "${x.role}" lists the constraint "${t}" twice`)
  }

  atLeast(lead.stakeholders.length, min.stakeholders, 'stakeholder audiences')
  for (const a of duplicates(lead.stakeholders.map((x) => x.audience))) error(`audience "${a}" is listed twice`)

  atLeast(lead.impactData.length, min.impactData, 'impact facts')
  for (const id of duplicates(lead.impactData.map((x) => x.id))) error(`duplicate impact fact id "${id}"`)
  for (const x of lead.impactData)
    if (x.exhibit && !exhibitIds.has(x.exhibit)) error(`impact fact "${x.id}" cites unknown exhibit "${x.exhibit}"`)

  for (const id of duplicates(lead.priorities.options.map((x) => x.id))) error(`duplicate priority option id "${id}"`)

  atLeast(lead.escalation.length, min.escalation, 'escalation rules')

  atLeast(lead.referenceUpdates.length, min.referenceUpdates, 'reference updates')
  for (const id of duplicates(lead.referenceUpdates.map((x) => x.id))) error(`duplicate reference update id "${id}"`)
  const audiences = new Set(lead.stakeholders.map((x) => x.audience))
  for (const u of lead.referenceUpdates)
    if (!audiences.has(u.audience))
      error(`reference update "${u.id}" is for "${u.audience}", which is not a listed stakeholder`)
  atLeast(
    new Set(lead.referenceUpdates.map((x) => x.audience)).size,
    min.referenceAudiences,
    'audiences in the reference updates',
  )

  for (const id of duplicates(lead.referenceImpact.estimates.map((x) => x.id)))
    error(`duplicate impact estimate id "${id}"`)
  for (const e of lead.referenceImpact.estimates)
    if (e.low > e.high) error(`impact estimate "${e.id}" has a low value above its high value`)
  atLeast(lead.referenceImpact.assumptions.length, min.assumptions, 'impact assumptions')

  atLeast(lead.rubric.length, min.rubric, 'self-assessment criteria')
  for (const id of duplicates(lead.rubric.map((x) => x.id))) error(`duplicate rubric id "${id}"`)
}

const CODE_CHECKS = ['compiled', 'executed', 'output'] as const

/** The fingerprint a review of this item should record, or undefined for an unknown id. */
export function fingerprintOf(raw: RawContent, id: string): string | undefined {
  const item = reviewedItems(raw).find(([where]) => where === id)?.[1]
  return item ? fingerprint(item) : undefined
}

/** Every item that carries a review record, with the name used for it in messages. Primers are named "primer:module/subtopic". */
function reviewedItems(raw: RawContent): [string, { review?: unknown }][] {
  return [
    ...[...raw.questions, ...raw.designs, ...raw.incidents, ...raw.exercises].map(
      (x): [string, { review?: unknown }] => [x.id, x],
    ),
    ...raw.primers.map((p): [string, { review?: unknown }] => [`primer:${p.module}/${p.subtopic}`, p]),
    ...raw.knowledge.map((c): [string, { review?: unknown }] => [`concept:${c.id}`, c]),
    ...raw.lessons.map((l): [string, { review?: unknown }] => [`lesson:${l.id}`, l]),
    ...raw.comparisons.map((c): [string, { review?: unknown }] => [`comparison:${c.id}`, c]),
    ...raw.paths.map((p): [string, { review?: unknown }] => [`path:${p.id}`, p]),
    ...raw.visualizers.map((v): [string, { review?: unknown }] => [`visualizer:${v.id}`, v]),
    ...raw.projects.map((p): [string, { review?: unknown }] => [`project:${p.id}`, p]),
    ...raw.specializations.map((s): [string, { review?: unknown }] => [`specialization:${s.id}`, s]),
  ]
}

/** Claims in a review record must be consistent with each other and with the item. */
export function checkReview(where: string, item: { review?: unknown }, add: (f: Finding) => void) {
  const review = item.review
  if (!review || typeof review !== 'object') return
  const r = review as { status?: string; checks?: string[]; by?: string; fingerprint?: string }
  const error = (message: string) => add({ level: 'error', where, message })
  if (r.checks) {
    for (const c of duplicates(r.checks)) error(`review: check "${c}" is listed twice`)
    if (r.status !== 'draft' && r.checks.length === 0)
      error(`review: status "${r.status}" with an empty list of checks`)
    const json = JSON.stringify(item)
    const hasCode = json.includes('```') || json.includes('"code":')
    for (const c of CODE_CHECKS)
      if (r.checks.includes(c) && !hasCode) error(`review: claims "${c}" but the item has no code`)
    if (r.checks.includes('output') && !r.checks.includes('executed'))
      error('review: claims "output" without "executed"')
  }
  if (r.status === 'verified' && r.by === 'second-model')
    error('review: a second model’s reading is not verification; use "reviewed"')
  if (
    r.status === 'verified' &&
    r.checks &&
    !r.checks.some((c) => c === 'claims' || c === 'executed' || c === 'output')
  ) {
    error('review: "verified" needs a check against sources or by execution (claims, executed or output)')
  }
  if (r.fingerprint && r.fingerprint !== fingerprint(item)) {
    error(
      'review: the item changed after it was reviewed (fingerprint mismatch). Review it again, or set the status back to draft',
    )
  }
}

function checkQuestion(q: Question, add: (f: Finding) => void) {
  const where = q.id
  const error = (message: string) => add({ level: 'error', where, message })
  const warning = (message: string) => add({ level: 'warning', where, message })

  if (!subtopicDef(q.module, q.subtopic)) error(`unknown subtopic "${q.subtopic}" in module "${q.module}"`)
  if (!FORMAT_INTERACTIONS[q.format].includes(q.interaction)) {
    error(
      `format "${q.format}" cannot use interaction "${q.interaction}" (allowed: ${FORMAT_INTERACTIONS[q.format].join(', ')})`,
    )
  }
  if (q.exhibits) checkExhibits(q.exhibits, where, add)
  if (!q.references.some((r) => r.url || r.locator)) error('at least one reference needs a url or a locator')
  for (const r of q.references) {
    if (!r.url && !r.locator) warning(`reference "${r.title}" has neither url nor locator`)
  }

  const rank = { foundational: 0, intermediate: 1, advanced: 2, expert: 3 } as const
  let previous = -1
  for (const f of q.followUps) {
    if (rank[f.difficulty] < previous) warning('follow-ups should not get easier along the chain')
    previous = rank[f.difficulty]
  }

  switch (q.interaction) {
    case 'single': {
      const ids = q.options.map((o) => o.id)
      for (const id of duplicates(ids)) error(`duplicate option id "${id}"`)
      if (!ids.includes(q.answer)) error(`answer "${q.answer}" is not an option id`)
      const correct = q.options.find((o) => o.id === q.answer)?.text.length ?? 0
      const others = q.options.filter((o) => o.id !== q.answer).map((o) => o.text.length)
      if (others.length && correct >= LENGTH_CUE * Math.max(...others))
        warning(
          'the correct option is clearly the longest; trim it or give the wrong options comparable detail (docs/CONTENT_GUIDE.md, "Answer cues")',
        )
      break
    }
    case 'multi': {
      const ids = q.options.map((o) => o.id)
      for (const id of duplicates(ids)) error(`duplicate option id "${id}"`)
      for (const id of duplicates(q.answer)) error(`answer lists "${id}" twice`)
      for (const a of q.answer) if (!ids.includes(a)) error(`answer "${a}" is not an option id`)
      if (q.answer.length === q.options.length) warning('every option is correct; a learner can score by selecting all')
      break
    }
    case 'boolean':
      break
    case 'fill-blanks': {
      const placeholders = [...q.template.code.matchAll(/\{\{([a-z0-9-]+)\}\}/g)].map((m) => m[1]!)
      const blankIds = q.blanks.map((b) => b.id)
      for (const id of duplicates(blankIds)) error(`duplicate blank id "${id}"`)
      for (const id of blankIds)
        if (!placeholders.includes(id)) error(`blank "${id}" has no {{${id}}} placeholder in the template`)
      for (const p of new Set(placeholders))
        if (!blankIds.includes(p)) error(`placeholder {{${p}}} has no blank definition`)
      for (const b of q.blanks) {
        const ids = b.options.map((o) => o.id)
        for (const id of duplicates(ids)) error(`blank "${b.id}": duplicate option id "${id}"`)
        if (!ids.includes(b.answer)) error(`blank "${b.id}": answer "${b.answer}" is not one of its options`)
      }
      break
    }
    case 'matching': {
      const left = q.left.map((l) => l.id)
      const right = q.right.map((r) => r.id)
      for (const id of duplicates(left)) error(`duplicate left id "${id}"`)
      for (const id of duplicates(right)) error(`duplicate right id "${id}"`)
      for (const l of left) if (!(l in q.pairs)) error(`left item "${l}" has no pair`)
      for (const [l, r] of Object.entries(q.pairs)) {
        if (!left.includes(l)) error(`pair key "${l}" is not a left id`)
        if (!right.includes(r)) error(`pair value "${r}" is not a right id`)
      }
      break
    }
    case 'ordering': {
      const ids = q.items.map((i) => i.id)
      for (const id of duplicates(ids)) error(`duplicate item id "${id}"`)
      if (q.order.length !== ids.length || [...q.order].sort().join() !== [...ids].sort().join()) {
        error('order must list every item id exactly once')
      }
      if (q.flags?.shuffle === false) warning('ordering items are always shuffled; flags.shuffle has no effect')
      break
    }
    case 'line-select': {
      const lineCount = q.snippet.code.split('\n').length
      for (const line of q.answer)
        if (line > lineCount) error(`answer line ${line} is beyond the snippet (${lineCount} lines)`)
      for (const n of duplicates(q.answer)) error(`answer lists line ${n} twice`)
      for (const key of Object.keys(q.lineNotes ?? {})) {
        if (Number(key) > lineCount || Number(key) < 1) error(`lineNotes key ${key} is not a snippet line`)
      }
      break
    }
    case 'numeric':
      if (!Number.isFinite(q.expected)) error('expected must be a finite number')
      break
    case 'open': {
      checkRubricIds(q.rubric, where, 'rubric', add)
      if (!q.rubric.some((r) => r.level === 'must')) error('rubric needs at least one "must" criterion')
      for (const [i, f] of q.followUps.entries()) {
        if (!f.modelAnswer) error(`follow-up ${i + 1} needs a modelAnswer (open questions feed mock interviews)`)
      }
      break
    }
  }
}

/**
 * @param partial true when only a subset of files was loaded; cross-file checks
 * (subtopic coverage, track references) are then skipped.
 */
export function validateContent(raw: RawContent, options: { partial?: boolean } = {}): ValidationResult {
  const findings: Finding[] = []
  const add = (f: Finding) => findings.push(f)
  const whereOf = (item: unknown, fallback: string): string => {
    if (item && typeof item === 'object' && 'id' in item && typeof item.id === 'string') return item.id
    return fallback
  }

  // --- Schema --------------------------------------------------------------
  const schemaCheck = <T>(items: readonly unknown[], schema: z.ZodType<T>, label: string): T[] => {
    const valid: T[] = []
    items.forEach((item, index) => {
      const parsed = schema.safeParse(item)
      if (parsed.success) valid.push(parsed.data)
      else {
        const where = whereOf(item, `${label}[${index}]`)
        for (const message of describeIssues(parsed.error))
          add({ level: 'error', where, message: `schema: ${message}` })
      }
    })
    return valid
  }
  const questions = schemaCheck(raw.questions, QuestionSchema, 'question')
  const concepts = schemaCheck(raw.concepts, ConceptCardSchema, 'concept')
  const designs = schemaCheck(raw.designs, SystemDesignScenarioSchema, 'design')
  const incidents = schemaCheck(raw.incidents, IncidentScenarioSchema, 'incident')
  const tracks = schemaCheck(raw.tracks, TrackSchema, 'track')
  const exercises = schemaCheck(raw.exercises, ExerciseSchema, 'exercise')

  // --- Identity ------------------------------------------------------------
  const allIds = [
    ...raw.questions.map((q) => q?.id),
    ...raw.concepts.map((c) => c?.id),
    ...raw.designs.map((d) => d?.id),
    ...raw.incidents.map((i) => i?.id),
    ...raw.exercises.map((e) => e?.id),
  ].filter((id): id is string => typeof id === 'string')
  for (const id of duplicates(allIds)) add({ level: 'error', where: id, message: 'duplicate item id' })

  // --- Review records ------------------------------------------------------
  // Run on the raw items, so the fingerprint is the one `content:fingerprint` prints.
  for (const [where, item] of reviewedItems(raw)) checkReview(where, item, add)

  // --- Questions -----------------------------------------------------------
  for (const q of questions) checkQuestion(q, add)

  // --- Concept registry and foundations checklist ---------------------------
  validateKnowledge(raw, add, options)
  validateLessons(raw, add, options)
  if (!options.partial) validateGlossary(raw, add)
  if (!options.partial) validateExplorer(raw, add)
  if (!options.partial) validateVisualizers(raw, add)
  if (!options.partial) validateProjects(raw, add)
  if (!options.partial) validateSpecializations(raw, add)
  validateGoals(raw, add, options)

  for (const c of concepts) {
    if (!subtopicDef(c.module, c.subtopic)) {
      add({ level: 'error', where: c.id, message: `unknown subtopic "${c.subtopic}" in module "${c.module}"` })
    }
  }

  for (const e of exercises) {
    const error = (message: string) => add({ level: 'error', where: e.id, message })
    if (!subtopicDef(e.module, e.subtopic)) error(`unknown subtopic "${e.subtopic}" in module "${e.module}"`)
    if (!e.id.startsWith('exercise-')) error('exercise ids start with "exercise-"')
    if (e.kind === 'python' && !e.cases.some((c) => c.example)) error('needs at least one example case')
    if (e.kind === 'python' && e.cases.every((c) => c.example)) error('needs at least one case that is not an example')
    if (e.starter.trim() === e.solution.trim()) error('the starter is the solution')
  }

  const primerKeys: string[] = []
  raw.primers.forEach((item, index) => {
    const where =
      item && typeof item === 'object' && 'subtopic' in item
        ? `primer ${String((item as { module?: unknown }).module)}/${String(item.subtopic)}`
        : `primer[${index}]`
    const parsed = PrimerSchema.safeParse(item)
    if (!parsed.success) {
      for (const message of describeIssues(parsed.error)) add({ level: 'error', where, message: `schema: ${message}` })
      return
    }
    const p = parsed.data
    if (!subtopicDef(p.module, p.subtopic))
      add({ level: 'error', where, message: `unknown subtopic "${p.subtopic}" in module "${p.module}"` })
    primerKeys.push(`${p.module}/${p.subtopic}`)
  })
  for (const key of duplicates(primerKeys))
    add({ level: 'error', where: `primer ${key}`, message: 'more than one primer for this subtopic' })

  // --- Near-duplicates -----------------------------------------------------
  const fingerprints = questions.map((q) => ({ q, set: shingles(questionText(q)) }))
  for (let i = 0; i < fingerprints.length; i++) {
    for (let j = i + 1; j < fingerprints.length; j++) {
      const a = fingerprints[i]!
      const b = fingerprints[j]!
      if (a.q.module !== b.q.module) continue
      const score = jaccard(a.set, b.set)
      if (score >= NEAR_DUPLICATE_WARN) {
        add({
          level: score >= NEAR_DUPLICATE_FAIL ? 'error' : 'warning',
          where: a.q.id,
          message: `prompt is ${Math.round(score * 100)}% similar to "${b.q.id}"`,
        })
      }
    }
  }

  // --- System design scenarios --------------------------------------------
  for (const d of designs) {
    const error = (message: string) => add({ level: 'error', where: d.id, message })
    for (const id of duplicates(d.variants.map((v) => v.id))) error(`duplicate variant id "${id}"`)
    for (const v of d.variants) checkGraph(v.graph, d.id, `variant "${v.id}"`, add)
    for (const id of duplicates(d.checks.map((c) => c.id))) error(`duplicate check id "${id}"`)
    for (const id of duplicates(d.injections.map((i) => i.id))) error(`duplicate injection id "${id}"`)
    for (const id of duplicates(d.capacity.steps.map((s) => s.id))) error(`duplicate capacity step id "${id}"`)
    for (const [key, section] of Object.entries(d.sections)) {
      checkRubricIds(section.rubric, d.id, `section "${key}"`, add)
      if (key !== 'problem' && !section.prompts.length) error(`section "${key}" needs at least one prompt`)
      if (key !== 'problem' && section.rubric.length < 2) error(`section "${key}" needs at least two rubric criteria`)
    }
    for (const inj of d.injections) checkRubricIds(inj.rubric, d.id, `injection "${inj.id}"`, add)
    // System Design Studio pilots: the enrichment must be complete and its ids unique.
    if (d.studio) {
      const st = d.studio
      for (const id of duplicates(st.statements.map((x) => x.id))) error(`studio: duplicate statement id "${id}"`)
      for (const id of duplicates(st.decisions.map((x) => x.id))) error(`studio: duplicate decision id "${id}"`)
      for (const c of st.decisions) checkRubricIds(c.rubric, d.id, `studio decision "${c.id}"`, add)
      checkRubricIds(st.judgment, d.id, 'studio judgment', add)
      for (const kind of ['requirement', 'assumption'] as const) {
        if (!st.statements.some((x) => x.kind === kind))
          error(`studio: needs at least one scenario statement of kind "${kind}"`)
      }
      const enriched = d.injections.filter((i) => i.studio)
      if (enriched.length < 3)
        error(
          `studio: an enriched scenario needs at least three failure injections with structured reasoning (has ${enriched.length})`,
        )
      if (d.review.status !== 'draft' && !d.review.fingerprint)
        error('studio: an enriched scenario must record the fingerprint of its review')
    } else {
      for (const inj of d.injections)
        if (inj.studio) error(`injection "${inj.id}" has structured reasoning, but the scenario has no studio block`)
    }
    if (!d.checks.some((c) => c.severity === 'required')) error('needs at least one required structural check')
    const primary = d.variants[0]
    if (primary) {
      for (const r of evaluateChecks(primary.graph, d.checks)) {
        if (!r.passed && r.check.severity !== 'recommended') {
          error(`primary reference "${primary.id}" fails its own ${r.check.severity} check "${r.check.id}"`)
        }
      }
    }
  }

  // --- Incidents -----------------------------------------------------------
  for (const inc of incidents) {
    const error = (message: string) => add({ level: 'error', where: inc.id, message })
    if (!subtopicDef(inc.module, inc.subtopic)) error(`unknown subtopic "${inc.subtopic}" in module "${inc.module}"`)
    checkGraph(inc.context.graph, inc.id, 'context graph', add)
    const exhibits = inc.evidence.map((e) => e.exhibit)
    checkExhibits(exhibits, inc.id, add)
    const exhibitIds = new Set(exhibits.map((e) => e.id))
    for (const id of inc.initialEvidence) if (!exhibitIds.has(id)) error(`initialEvidence "${id}" is not an exhibit id`)
    const revealed = new Set(inc.initialEvidence)
    for (const id of duplicates(inc.steps.map((s) => s.id))) error(`duplicate step id "${id}"`)
    for (const step of inc.steps) {
      for (const id of step.reveals) {
        if (!exhibitIds.has(id)) error(`step "${step.id}" reveals unknown exhibit "${id}"`)
        revealed.add(id)
      }
    }
    for (const m of inc.mitigations) {
      for (const id of m.evidence ?? []) {
        if (!exhibitIds.has(id)) error(`mitigation "${m.id}" reveals unknown exhibit "${id}"`)
        if (revealed.has(id)) error(`mitigation "${m.id}" reveals "${id}", which the investigation already shows`)
      }
    }
    for (const m of inc.mitigations) for (const id of m.evidence ?? []) revealed.add(id)
    for (const id of exhibitIds) if (!revealed.has(id)) error(`exhibit "${id}" can never be revealed`)
    for (const st of inc.steps) {
      if (!st.substitutes) continue
      const target = inc.steps.find((k) => k.id === st.substitutes)
      if (!target) error(`step "${st.id}" substitutes for unknown step "${st.substitutes}"`)
      else if (target.value !== 'key') error(`step "${st.id}" substitutes for "${target.id}", which is not a key step`)
      if (st.value === 'key' || st.value === 'misleading')
        error(`step "${st.id}" is ${st.value} and cannot substitute for another step`)
    }
    for (const [i, path] of (inc.debrief.alternativePaths ?? []).entries()) {
      for (const id of path.steps)
        if (!inc.steps.some((s) => s.id === id)) error(`alternative path ${i + 1} names unknown step "${id}"`)
    }
    if (inc.lab) {
      for (const dim of ['evidence', 'reasoning', 'recovery'] as const)
        checkRubricIds(inc.lab.rubric[dim], inc.id, `lab rubric "${dim}"`, add)
      for (const x of inc.lab.misleading) {
        if (!exhibitIds.has(x.exhibit)) error(`lab: misleading evidence "${x.exhibit}" is not an exhibit id`)
      }
      for (const id of duplicates(inc.lab.startingHypotheses.map((h) => h.toLowerCase())))
        error(`lab: duplicate starting hypothesis "${id}"`)
      if (!inc.mitigations.some((m) => m.evidence?.length))
        error('lab: an enriched incident must show recovery evidence for at least one mitigation')
      if (!inc.steps.every((st) => st.kind)) error('lab: every diagnostic step of an enriched incident needs a kind')
      if (inc.review.status !== 'draft' && !inc.review.fingerprint)
        error('lab: an enriched incident must record the fingerprint of its review')
    } else {
      for (const m of inc.mitigations)
        if (m.evidence?.length) error(`mitigation "${m.id}" reveals evidence, but the incident has no lab block`)
    }
    if (inc.leadership) checkLeadership(inc.id, inc.leadership, exhibitIds, add)
    if (!inc.steps.some((s) => s.value === 'key')) error('needs at least one key diagnostic step')
    if (!inc.steps.some((s) => s.value === 'low' || s.value === 'misleading'))
      error('needs at least one low-value or misleading step')
    const stepIds = new Set(inc.steps.map((s) => s.id))
    for (const id of inc.debrief.idealPath) if (!stepIds.has(id)) error(`idealPath step "${id}" does not exist`)
    const idealCost = inc.steps
      .filter((s) => inc.debrief.idealPath.includes(s.id))
      .reduce((sum, s) => sum + s.costMinutes, 0)
    if (idealCost > inc.budgetMinutes)
      error(`the ideal path costs ${idealCost} minutes but the budget is ${inc.budgetMinutes}`)
    for (const id of duplicates(inc.hypotheses.map((h) => h.id))) error(`duplicate hypothesis id "${id}"`)
    if (inc.hypotheses.filter((h) => h.verdict === 'root').length !== 1)
      error('exactly one hypothesis must have verdict "root"')
    for (const id of duplicates(inc.mitigations.map((m) => m.id))) error(`duplicate mitigation id "${id}"`)
    if (!inc.mitigations.some((m) => m.effect === 'resolves' || m.effect === 'reduces'))
      error('needs a mitigation that resolves or reduces the impact')
    for (const id of duplicates(inc.fixes.map((f) => f.id))) error(`duplicate fix id "${id}"`)
    if (!inc.fixes.some((f) => f.quality === 'root')) error('needs at least one root-quality permanent fix')
    checkRubricIds(inc.notesRubric, inc.id, 'notesRubric', add)
  }

  // --- Cross-file checks ---------------------------------------------------
  if (!options.partial) {
    // Primers are all or nothing: once any exist, a subtopic without one is an omission.
    if (primerKeys.length) {
      const have = new Set(primerKeys)
      for (const m of CURRICULUM)
        for (const s of m.subtopics)
          if (!have.has(`${m.id}/${s.id}`))
            add({ level: 'warning', where: `${m.id}/${s.id}`, message: 'subtopic has no primer' })
    }
    const perSubtopic = new Map<string, number>()
    for (const q of questions)
      perSubtopic.set(`${q.module}/${q.subtopic}`, (perSubtopic.get(`${q.module}/${q.subtopic}`) ?? 0) + 1)
    for (const [key, count] of perSubtopic) {
      if (count < MIN_ITEMS_PER_SUBTOPIC) {
        add({
          level: 'warning',
          where: key,
          message: `subtopic has ${count} item(s); mastery needs at least ${MIN_ITEMS_PER_SUBTOPIC} to be meaningful`,
        })
      }
    }
    const withQuestions = new Set(questions.map((q) => q.module))
    for (const m of MODULE_IDS) {
      if (!withQuestions.has(m)) add({ level: 'error', where: m, message: 'module has no questions' })
    }
    const questionIds = new Set(questions.map((q) => q.id))
    const designIds = new Set(designs.map((d) => d.id))
    const incidentIds = new Set(incidents.map((i) => i.id))
    for (const t of tracks) {
      const error = (message: string) => add({ level: 'error', where: t.id, message })
      for (const stage of t.stages) {
        for (const f of stage.focus) {
          for (const s of f.subtopics ?? [])
            if (!subtopicDef(f.module, s)) error(`stage "${stage.id}": unknown subtopic "${f.module}/${s}"`)
        }
        for (const id of stage.designIds) if (!designIds.has(id)) error(`stage "${stage.id}": unknown design "${id}"`)
        for (const id of stage.incidentIds)
          if (!incidentIds.has(id)) error(`stage "${stage.id}": unknown incident "${id}"`)
      }
      for (const s of t.interviewScenarios) {
        for (const id of s.questionIds) {
          const q = questions.find((x) => x.id === id)
          if (!questionIds.has(id)) error(`interview scenario "${s.id}": unknown question "${id}"`)
          else if (q && q.interaction !== 'open')
            error(`interview scenario "${s.id}": question "${id}" is not open-ended`)
        }
        for (const id of s.designIds)
          if (!designIds.has(id)) error(`interview scenario "${s.id}": unknown design "${id}"`)
      }
    }
  }

  const errors = findings.filter((f) => f.level === 'error').length
  return { findings, errors, warnings: findings.length - errors }
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface CoverageRow {
  module: ModuleId
  number: number
  title: string
  target: number
  questions: number
  designs: number
  incidents: number
  concepts: number
  subtopicsWithContent: number
  subtopicsTotal: number
}

export interface ContentReport {
  rows: CoverageRow[]
  totals: { questions: number; designs: number; incidents: number; concepts: number; items: number; target: number }
  byDifficulty: Record<string, number>
  byFormat: Record<string, number>
  byInteraction: Record<string, number>
  autoGraded: number
  /** Share of choice questions whose correct option is the longest one; a high value is a tell. */
  longestOptionIsAnswerRate: number
  quality: QualityMetrics
}

/** Cues that let a test-wise reader pick the answer without knowing the subject. */
export interface QualityMetrics {
  singles: number
  /** The correct option is the only longest one, at least 25% longer than the next. */
  clearlyLongest: { rate: number; ids: string[] }
  /** Authored position (0 = first) of the correct option. Options are shuffled in most modes. */
  answerPosition: Record<string, number>
  /** Share of correct and of wrong options that use an absolute word (always, never, only...). */
  absolutes: { correct: number; wrong: number }
  /**
   * Multiple choice. `rate`: share of questions whose correct options are on average longer
   * than the wrong ones. `medianRatio`: median of (mean correct length / mean wrong length).
   * `longestCorrect`: questions whose longest option is correct; `longestCorrectChance` is
   * the number expected if length carried no information (the sum of correct/options).
   */
  multiCorrectLonger: {
    rate: number
    questions: number
    medianRatio: number
    longestCorrect: number
    longestCorrectChance: number
  }
  /** Option texts that appear in three or more questions. */
  repeatedOptions: { text: string; count: number }[]
}

/** A correct option at least this many times longer than every other option is a cue. */
export const LENGTH_CUE = 1.25

const ABSOLUTE = /\b(always|never|only|all|none|every|guarantee[sd]?|impossible|cannot)\b/i

function qualityMetrics(questions: RawContent['questions']): QualityMetrics {
  const singles = questions.filter((q) => q.interaction === 'single')
  const clearly = singles.filter((q) => {
    const correct = q.options.find((o) => o.id === q.answer)?.text.length ?? 0
    const others = q.options.filter((o) => o.id !== q.answer).map((o) => o.text.length)
    return correct >= LENGTH_CUE * Math.max(...others)
  })
  const position = tally(singles, (q) => String(q.options.findIndex((o) => o.id === q.answer)))
  let correctAbs = 0
  let correctAll = 0
  let wrongAbs = 0
  let wrongAll = 0
  const texts = new Map<string, Set<string>>()
  for (const q of questions) {
    if (q.interaction !== 'single' && q.interaction !== 'multi') continue
    const right = new Set(Array.isArray(q.answer) ? q.answer : [q.answer])
    for (const o of q.options) {
      const abs = ABSOLUTE.test(o.text)
      if (right.has(o.id)) {
        correctAll++
        if (abs) correctAbs++
      } else {
        wrongAll++
        if (abs) wrongAbs++
      }
      const key = o.text.trim().toLowerCase()
      texts.set(key, (texts.get(key) ?? new Set()).add(q.id))
    }
  }
  const multis = questions.filter((q) => q.interaction === 'multi')
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const lengthRatio = (q: (typeof multis)[number]) => {
    const right = new Set(q.answer)
    return (
      mean(q.options.filter((o) => right.has(o.id)).map((o) => o.text.length)) /
      (mean(q.options.filter((o) => !right.has(o.id)).map((o) => o.text.length)) || 1)
    )
  }
  const multiLonger = multis.filter((q) => lengthRatio(q) > 1)
  const ratios = multis.map(lengthRatio).sort((a, b) => a - b)
  const longestCorrect = multis.filter((q) => {
    const longest = Math.max(...q.options.map((o) => o.text.length))
    return q.options.some((o) => o.text.length === longest && q.answer.includes(o.id))
  })
  return {
    singles: singles.length,
    clearlyLongest: {
      rate: singles.length ? clearly.length / singles.length : 0,
      ids: clearly.map((q) => q.id).sort(),
    },
    answerPosition: position,
    absolutes: { correct: correctAll ? correctAbs / correctAll : 0, wrong: wrongAll ? wrongAbs / wrongAll : 0 },
    multiCorrectLonger: {
      rate: multis.length ? multiLonger.length / multis.length : 0,
      questions: multis.length,
      medianRatio: ratios.length ? (ratios[Math.floor(ratios.length / 2)] ?? 0) : 0,
      longestCorrect: longestCorrect.length,
      longestCorrectChance: multis.reduce((sum, q) => sum + q.answer.length / q.options.length, 0),
    },
    repeatedOptions: [...texts]
      .filter(([, ids]) => ids.size >= 3)
      .map(([text, ids]) => ({ text, count: ids.size }))
      .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)),
  }
}

function tally<T>(items: readonly T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1
  return out
}

export function buildReport(raw: RawContent): ContentReport {
  const rows = CURRICULUM.map((m): CoverageRow => {
    const questions = raw.questions.filter((q) => q.module === m.id)
    const covered = new Set(questions.map((q) => q.subtopic))
    const designs = m.id === 'system-design' ? raw.designs.length : 0
    if (designs) covered.add('full-designs')
    return {
      module: m.id,
      number: m.number,
      title: m.title,
      target: m.target,
      questions: questions.length,
      designs,
      incidents: raw.incidents.filter((i) => i.module === m.id).length,
      concepts: raw.concepts.filter((c) => c.module === m.id).length,
      subtopicsWithContent: m.subtopics.filter((s) => covered.has(s.id)).length,
      subtopicsTotal: m.subtopics.length,
    }
  })
  const singles = raw.questions.filter((q) => q.interaction === 'single')
  const longest = singles.filter((q) => {
    const max = Math.max(...q.options.map((o) => o.text.length))
    return q.options.find((o) => o.id === q.answer)?.text.length === max
  })
  const items = raw.questions.length + raw.designs.length + raw.incidents.length
  return {
    rows,
    totals: {
      questions: raw.questions.length,
      designs: raw.designs.length,
      incidents: raw.incidents.length,
      concepts: raw.concepts.length,
      items,
      target: CURRICULUM.reduce((sum, m) => sum + m.target, 0),
    },
    byDifficulty: tally(raw.questions, (q) => q.difficulty),
    byFormat: tally(raw.questions, (q) => q.format),
    byInteraction: tally(raw.questions, (q) => q.interaction),
    autoGraded: raw.questions.filter((q) => q.interaction !== 'open').length,
    longestOptionIsAnswerRate: singles.length ? longest.length / singles.length : 0,
    quality: qualityMetrics(raw.questions),
  }
}

export function renderCoverageMarkdown(report: ContentReport): string {
  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : 'n/a')
  const q = report.quality
  const lines: string[] = [
    '# Content coverage',
    '',
    'Generated by `npm run content:report`. Do not edit by hand; CI fails when this file is out of date.',
    '',
    'An "item" is a question, a full system design scenario, or an incident scenario.',
    'Flashcard concepts are listed separately and are not counted as items.',
    '',
    '## Implemented versus curriculum target',
    '',
    '| # | Module | Questions | Designs | Incidents | Items | Target | Coverage | Subtopics with content | Concept cards |',
    '|---|---|---|---|---|---|---|---|---|---|',
  ]
  for (const r of report.rows) {
    const items = r.questions + r.designs + r.incidents
    lines.push(
      `| ${r.number} | ${r.title} | ${r.questions} | ${r.designs || ''} | ${r.incidents || ''} | ${items} | ${r.target} | ${pct(items, r.target)} | ${r.subtopicsWithContent} of ${r.subtopicsTotal} | ${r.concepts} |`,
    )
  }
  const t = report.totals
  lines.push(
    `| | **Total** | **${t.questions}** | **${t.designs}** | **${t.incidents}** | **${t.items}** | **${t.target}** | **${pct(t.items, t.target)}** | | **${t.concepts}** |`,
    '',
    'Incidents are counted under the module whose knowledge they exercise.',
    '',
    '## Difficulty distribution (questions)',
    '',
    '| Difficulty | Count | Share |',
    '|---|---|---|',
  )
  for (const d of ['foundational', 'intermediate', 'advanced', 'expert']) {
    const n = report.byDifficulty[d] ?? 0
    lines.push(`| ${d} | ${n} | ${pct(n, t.questions)} |`)
  }
  lines.push('', '## Formats (questions)', '', '| Format | Count |', '|---|---|')
  for (const [format, n] of Object.entries(report.byFormat).sort((a, b) => b[1] - a[1]))
    lines.push(`| ${format} | ${n} |`)
  lines.push('', '## Interactions (questions)', '', '| Interaction | Count |', '|---|---|')
  for (const [interaction, n] of Object.entries(report.byInteraction).sort((a, b) => b[1] - a[1]))
    lines.push(`| ${interaction} | ${n} |`)
  lines.push(
    '',
    `Automatically graded questions: ${report.autoGraded} of ${t.questions}. The rest are open-ended and self-assessed against a rubric.`,
    '',
    '',
    '## Answer cues',
    '',
    'Cues that let a test-wise reader pick the answer without knowing the subject. Lower is better unless stated.',
    '',
    `- **Correct option is the longest** (single choice): ${pct(Math.round(report.longestOptionIsAnswerRate * 1000), 1000)}. Chance level is about 25% to 33%.`,
    `- **Correct option is clearly the longest** (at least 25% longer than every other option): ${pct(Math.round(q.clearlyLongest.rate * 1000), 1000)}, ${q.clearlyLongest.ids.length} questions.`,
    `- **Multiple choice, correct options longer on average than wrong ones:** ${pct(Math.round(q.multiCorrectLonger.rate * 1000), 1000)} of ${q.multiCorrectLonger.questions} questions. About 50% is neutral.`,
    `- **Multiple choice, median length ratio** (mean correct option length over mean wrong option length, per question): ${q.multiCorrectLonger.medianRatio.toFixed(2)}. 1.00 is neutral.`,
    `- **Multiple choice, longest option is correct:** ${q.multiCorrectLonger.longestCorrect} of ${q.multiCorrectLonger.questions} questions; about ${Math.round(q.multiCorrectLonger.longestCorrectChance)} would be expected if length carried no information.`,
    `- **Absolute words** (always, never, only, all, none, every, guarantee, impossible, cannot): in ${pct(Math.round(q.absolutes.wrong * 1000), 1000)} of wrong options and ${pct(Math.round(q.absolutes.correct * 1000), 1000)} of correct ones. A large gap teaches "absolute means wrong".`,
    `- **Authored position of the correct option** (single choice; most modes shuffle options): ${Object.entries(
      q.answerPosition,
    )
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([p, n]) => `position ${Number(p) + 1}: ${n}`)
      .join(', ')}.`,
    `- **Option texts repeated in three or more questions:** ${q.repeatedOptions.length ? q.repeatedOptions.map((r) => `"${r.text}" (${r.count})`).join(', ') : 'none'}.`,
    '',
  )
  if (q.clearlyLongest.ids.length)
    lines.push(
      'Questions where the correct option is clearly the longest:',
      '',
      q.clearlyLongest.ids.map((id) => `\`${id}\``).join(', '),
      '',
    )
  lines.push(
    'How to read these figures: they measure surface cues, not quality. A value near neutral does not show that a question is good, and a value above neutral can be justified when a correct statement needs its qualifier to be true. Options are never padded or cut only to move these numbers; the per-question review of the multiple-choice options and their before and after values are in `docs/verification/multi-select.md`.',
    '',
  )
  return lines.join('\n')
}

export const README_STATS_START = '<!-- stats:start: generated by `npm run content:report`; do not edit by hand -->'
export const README_STATS_END = '<!-- stats:end -->'

/**
 * The README's "at a glance" block. Counting rules (also in docs/CONTENT_GUIDE.md):
 * an item is a question, a full system design scenario or an incident scenario; drills are
 * questions and are not counted again; exercises, primers and flashcard concepts are
 * counted separately and are not items.
 */
export function renderReadmeStats(raw: RawContent): string {
  const items = raw.questions.length + raw.designs.length + raw.incidents.length
  const subtopics = CURRICULUM.reduce((sum, m) => sum + m.subtopics.length, 0)
  const withQuestions = new Set(raw.questions.map((q) => `${q.module}/${q.subtopic}`)).size
  const sql = raw.exercises.filter((e) => e.kind === 'sql')
  const python = raw.exercises.filter((e) => e.kind === 'python')
  const negatives = raw.exercises.reduce((sum, e) => sum + (e.negatives ?? []).length, 0)
  const datasets = sql.reduce((sum, e) => sum + (e.datasets ?? []).length, 0)
  const formats = new Set(raw.questions.map((q) => q.format)).size
  const interactions = new Set(raw.questions.map((q) => q.interaction)).size
  const reviewRow = (label: string, list: readonly { review: { status: string } }[]) => {
    const n = (s: string) => list.filter((x) => x.review.status === s).length
    return `| ${label} | ${list.length} | ${n('draft')} | ${n('reviewed')} | ${n('verified')} |`
  }
  const auto = raw.questions.filter((q) => q.interaction !== 'open')
  const open = raw.questions.filter((q) => q.interaction === 'open')
  return [
    README_STATS_START,
    '| Content | Count |',
    '|---|---|',
    `| Questions | ${raw.questions.length}, across ${CURRICULUM.length} modules (${withQuestions} of ${subtopics} subtopics have questions) |`,
    `| System design scenarios | ${raw.designs.length} |`,
    `| Incident scenarios | ${raw.incidents.length} |`,
    `| **Items** (questions, scenarios and incidents) | **${items}**, against a curriculum target of ${CURRICULUM.reduce((sum, m) => sum + m.target, 0)} |`,
    `| Pedagogical formats and answer types in use | ${formats} formats, ${interactions} answer types |`,
    `| Code Lab exercises | ${sql.length} SQL, ${python.length} Python; ${negatives} recorded wrong solutions that grading must reject, ${datasets} hidden SQL data sets |`,
    `| Primers | ${raw.primers.length} |`,
    `| Flashcard concepts | ${raw.concepts.length} |`,
    '',
    'Review status (what each status means is in [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md#review-status)):',
    '',
    '| Content | Total | Draft | Reviewed | Verified |',
    '|---|---|---|---|---|',
    reviewRow('Automatically graded questions', auto),
    reviewRow('Open questions', open),
    reviewRow('System design scenarios', raw.designs),
    reviewRow('Incident scenarios', raw.incidents),
    reviewRow('Code Lab exercises', raw.exercises),
    reviewRow('Primers', raw.primers),
    README_STATS_END,
  ].join('\n')
}

/** Replaces the stats block in the README text; throws if the markers are missing. */
export function withReadmeStats(readme: string, block: string): string {
  const start = readme.indexOf(README_STATS_START)
  const end = readme.indexOf(README_STATS_END)
  if (start < 0 || end < start) throw new Error('README.md has no stats markers')
  return readme.slice(0, start) + block + readme.slice(end + README_STATS_END.length)
}
