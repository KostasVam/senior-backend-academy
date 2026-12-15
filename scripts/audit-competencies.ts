/**
 * Part 6.2 competency audit tool.
 *
 *   npm run audit:competencies               validate the audit data, then regenerate the generated files
 *   npm run audit:competencies -- --check    validate, and fail if a generated file is out of date (CI)
 *
 * Generated:
 *   audit/competencies/generated/inventory.json   every learning resource with a stable reference
 *   audit/competencies/generated/candidates.json  automated candidate resources per competency (never coverage)
 *   docs/COMPETENCY_GAPS.md                        the gap register
 *   generated sections of docs/SENIOR_STAFF_COVERAGE.md (between <!-- audit:NAME --> markers)
 *
 * Content is loaded through Vite exactly as scripts/content.ts does. The audit data is never
 * imported by the application.
 */
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { z } from 'zod'
import {
  DIMENSIONS,
  GAP_STATUSES,
  GAP_TYPES,
  PRIORITIES,
  STATES,
  competency,
  family,
  gap,
  inspection,
  mapping,
  type Competency,
  type Gap,
  type Mapping,
} from '../audit/competencies/schema.ts'

const checkOnly = process.argv.includes('--check')
const ROOT = 'audit/competencies'

type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

interface Entry {
  ref: string
  kind: string
  title: string
  module?: string
  subtopic?: string
  concepts: string[]
  difficulty?: string
  format?: string
  interaction?: string
  /** automatic: graded by the application; self-assessed: learner compares with a rubric or model answer;
   *  blended: both; none: explanatory material with no grading. */
  grading: 'automatic' | 'self-assessed' | 'blended' | 'none'
  review?: string
  rev?: number
  /** Links to existing material rather than adding new learning content. */
  aggregator?: true
  parent?: string
}

// ---------------------------------------------------------------- content inventory

async function loadContent(): Promise<Any> {
  const server = await createServer({
    configFile: false,
    root: process.cwd(),
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { alias: { '@': `${process.cwd().replace(/\\/g, '/')}/src` } },
  })
  try {
    const repository = (await server.ssrLoadModule('/src/content/repository.ts')) as { loadRawContent(): Promise<Any> }
    return await repository.loadRawContent()
  } finally {
    await server.close()
  }
}

const reviewOf = (r: Any | undefined): string | undefined =>
  r ? [r.status, r.by ?? r.method].filter(Boolean).join('/') : undefined

function buildInventory(raw: Any): { entries: Entry[]; conceptIds: Set<string> } {
  const conceptsOf = new Map<string, Set<string>>()
  const link = (ref: string, concept: string) => {
    let set = conceptsOf.get(ref)
    if (!set) conceptsOf.set(ref, (set = new Set()))
    set.add(concept)
  }
  const conceptIds = new Set<string>(raw.knowledge.map((k: Any) => k.id))
  for (const k of raw.knowledge) {
    for (const a of k.assessments ?? []) link(`${a.kind}:${a.id}`, k.id)
    for (const r of k.resources ?? []) link(`${r.kind}:${r.id}`, k.id)
  }
  for (const l of raw.lessons) for (const o of l.objectives ?? []) if (o.concept) link(`lesson:${l.id}`, o.concept)
  for (const v of raw.visualizers)
    for (const o of v.objectives ?? []) if (o.concept) link(`visualizer:${v.id}`, o.concept)
  for (const c of raw.comparisons) for (const id of c.concepts ?? []) link(`comparison:${c.id}`, id)

  const entries: Entry[] = []
  const add = (e: Omit<Entry, 'concepts'>) =>
    entries.push({ ...e, concepts: [...(conceptsOf.get(e.ref) ?? [])].sort() })

  for (const q of raw.questions)
    add({
      ref: `question:${q.id}`,
      kind: 'question',
      title: q.title,
      module: q.module,
      subtopic: q.subtopic,
      difficulty: q.difficulty,
      format: q.format,
      interaction: q.interaction,
      grading: q.interaction === 'open' ? 'self-assessed' : 'automatic',
      review: reviewOf(q.review),
      rev: q.rev,
    })
  for (const k of raw.knowledge)
    add({ ref: `concept:${k.id}`, kind: 'concept', title: k.title, grading: 'none', review: reviewOf(k.review) })
  for (const c of raw.concepts)
    add({
      ref: `flashcard:${c.id}`,
      kind: 'flashcard',
      title: String(c.front).slice(0, 90),
      module: c.module,
      subtopic: c.subtopic,
      grading: 'self-assessed',
    })
  for (const p of raw.primers)
    add({
      ref: `primer:${p.module}/${p.subtopic}`,
      kind: 'primer',
      title: `${p.module}/${p.subtopic}`,
      module: p.module,
      subtopic: p.subtopic,
      grading: 'none',
      review: reviewOf(p.review),
    })
  for (const l of raw.lessons)
    add({
      ref: `lesson:${l.id}`,
      kind: 'lesson',
      title: l.title,
      difficulty: String(l.level),
      grading: 'automatic',
      review: reviewOf(l.review),
    })
  for (const e of raw.exercises)
    add({
      ref: `exercise:${e.id}`,
      kind: 'exercise',
      title: e.title,
      module: e.module,
      subtopic: e.subtopic,
      difficulty: e.difficulty,
      format: e.kind,
      grading: 'automatic',
      review: reviewOf(e.review),
      rev: e.rev,
    })
  for (const d of raw.designs)
    add({
      ref: `design:${d.id}`,
      kind: 'design',
      title: d.title,
      difficulty: d.difficulty,
      format: d.studio ? 'studio' : 'standard',
      grading: 'blended',
      review: reviewOf(d.review),
      rev: d.rev,
    })
  for (const i of raw.incidents)
    add({
      ref: `incident:${i.id}`,
      kind: 'incident',
      title: i.title,
      module: i.module,
      subtopic: i.subtopic,
      difficulty: i.difficulty,
      format: i.lab ? 'lab' : 'standard',
      grading: 'blended',
      review: reviewOf(i.review),
      rev: i.rev,
    })
  for (const v of raw.visualizers)
    add({
      ref: `visualizer:${v.id}`,
      kind: 'visualizer',
      title: v.title,
      difficulty: String(v.level),
      grading: 'automatic',
      review: reviewOf(v.review),
    })
  for (const c of raw.comparisons)
    add({ ref: `comparison:${c.id}`, kind: 'comparison', title: c.title, grading: 'none', review: reviewOf(c.review) })
  for (const p of raw.projects) {
    // Specification, starter and reference implementation are one learning experience; each stage is listed under it.
    add({
      ref: `project:${p.id}`,
      kind: 'project',
      title: p.title,
      difficulty: p.level,
      format: p.language,
      grading: 'blended',
      review: reviewOf(p.review),
      rev: p.rev,
    })
    for (const s of p.stages)
      add({
        ref: `project:${p.id}/${s.id}`,
        kind: 'project-stage',
        title: s.title,
        grading: 'blended',
        parent: `project:${p.id}`,
      })
  }
  for (const s of raw.specializations)
    add({
      ref: `specialization:${s.id}`,
      kind: 'specialization',
      title: s.title,
      format: s.kind,
      grading: 'none',
      review: reviewOf(s.review),
      aggregator: true,
    })
  for (const p of raw.paths)
    add({
      ref: `path:${p.id}`,
      kind: 'path',
      title: p.title,
      grading: 'none',
      review: reviewOf(p.review),
      aggregator: true,
    })
  for (const t of raw.tracks) {
    add({ ref: `track:${t.id}`, kind: 'track', title: t.title, grading: 'none', aggregator: true })
    for (const s of t.interviewScenarios ?? [])
      add({
        ref: `interview-scenario:${s.id}`,
        kind: 'interview-scenario',
        title: s.title,
        grading: 'self-assessed',
        aggregator: true,
        parent: `track:${t.id}`,
      })
  }
  entries.sort((a, b) => a.ref.localeCompare(b.ref))
  return { entries, conceptIds }
}

function summarize(entries: Entry[]) {
  const count = <K extends string>(list: Entry[], key: (e: Entry) => K | undefined) => {
    const out: Record<string, number> = {}
    for (const e of list) {
      const k = key(e) ?? '(none)'
      out[k] = (out[k] ?? 0) + 1
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
  }
  const questions = entries.filter((e) => e.kind === 'question')
  return {
    byKind: count(entries, (e) => e.kind),
    newContent: entries.filter((e) => !e.aggregator && e.kind !== 'project-stage').length,
    aggregators: entries.filter((e) => e.aggregator).length,
    questions: {
      total: questions.length,
      byDifficulty: count(questions, (e) => e.difficulty),
      byInteraction: count(questions, (e) => e.interaction),
      byFormat: count(questions, (e) => e.format),
      byModule: count(questions, (e) => e.module),
      byGrading: count(questions, (e) => e.grading),
      byReview: count(questions, (e) => e.review),
    },
    designs: count(
      entries.filter((e) => e.kind === 'design'),
      (e) => e.format,
    ),
    incidents: count(
      entries.filter((e) => e.kind === 'incident'),
      (e) => e.format,
    ),
  }
}

// ---------------------------------------------------------------- audit data

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'))
}

async function readDir(dir: string): Promise<{ file: string; data: unknown }[]> {
  if (!existsSync(dir)) return []
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort()
  return Promise.all(files.map(async (file) => ({ file: `${dir}/${file}`, data: await readJson(`${dir}/${file}`) })))
}

interface AuditData {
  sourceIds: Set<string>
  families: z.infer<typeof family>[]
  competencies: Competency[]
  mappings: Mapping[]
  gaps: Gap[]
  inspections: z.infer<typeof inspection>[]
}

function validate(data: AuditData, entries: Entry[], conceptIds: Set<string>, errors: string[]) {
  const refs = new Set(entries.map((e) => e.ref))
  const competencyIds = new Set<string>()
  for (const c of data.competencies) {
    if (competencyIds.has(c.id)) errors.push(`duplicate competency ${c.id}`)
    competencyIds.add(c.id)
    if (!c.id.startsWith(`C-${c.family}-`)) errors.push(`${c.id}: id does not start with C-${c.family}-`)
  }
  const gapIds = new Set<string>()
  for (const g of data.gaps) {
    if (gapIds.has(g.id)) errors.push(`duplicate gap ${g.id}`)
    gapIds.add(g.id)
  }
  const mapped = new Set(data.mappings.map((m) => m.competency))
  const gapped = new Set(data.gaps.flatMap((g) => g.competencies))
  for (const c of data.competencies) {
    for (const id of [...c.prerequisites, ...c.related])
      if (!competencyIds.has(id)) errors.push(`${c.id}: unknown competency ${id}`)
    for (const s of c.sources) if (!data.sourceIds.has(s)) errors.push(`${c.id}: unknown source ${s}`)
    for (const k of c.concepts) if (!conceptIds.has(k)) errors.push(`${c.id}: unknown concept ${k}`)
    for (const g of c.gaps) if (!gapIds.has(g)) errors.push(`${c.id}: unknown gap ${g}`)
    const states = Object.values(c.coverage)
    const inspected = states.some((s) => s !== 'not-inspected' && s !== 'n/a')
    // An orphan: inspected coverage that is backed by neither a mapping nor a gap.
    if (
      inspected &&
      c.confidence !== 'not-inspected' &&
      !mapped.has(c.id) &&
      !gapped.has(c.id) &&
      states.some((s) => s !== 'n/a' && s !== 'missing' && s !== 'external')
    )
      errors.push(`${c.id}: coverage claimed without any mapping`)
    if (c.confidence === 'not-inspected' && inspected)
      errors.push(`${c.id}: coverage states set but confidence is not-inspected`)
  }
  // Rules between mappings and states, added after the independent model review:
  // E comes only from projects and exercises, and is 'implementation' exactly when one is mapped;
  // C (independent recall) never comes from a closed question; a mapped dimension is never
  // missing or n/a; a strong state needs a semantic mapping on that dimension.
  const byRef = new Map(entries.map((e) => [e.ref, e]))
  const closed = new Set(['single', 'multi', 'matching', 'line-select', 'ordering', 'boolean', 'numeric'])
  const implementing = (ref: string) => ref.startsWith('project:') || ref.startsWith('exercise:')
  const byCompetency = new Map(data.competencies.map((c) => [c.id, c]))
  for (const m of data.mappings) {
    if (!competencyIds.has(m.competency)) errors.push(`mapping: unknown competency ${m.competency}`)
    if (!refs.has(m.resource)) errors.push(`mapping ${m.competency}: unknown resource ${m.resource}`)
    const where = `mapping ${m.competency} <- ${m.resource}`
    if (m.dimensions.includes('E') && !implementing(m.resource))
      errors.push(`${where}: dimension E needs a project or exercise`)
    const entry = byRef.get(m.resource)
    if (m.dimensions.includes('C') && entry?.kind === 'question' && closed.has(entry.interaction ?? ''))
      errors.push(`${where}: a closed question is recognition, not independent recall (C)`)
    const c = byCompetency.get(m.competency)
    for (const d of m.dimensions)
      if (c && (c.coverage[d] === 'missing' || c.coverage[d] === 'n/a'))
        errors.push(`${where}: dimension ${d} is mapped but its state is ${c.coverage[d]}`)
  }
  const strong = new Set(['taught', 'assessed', 'practised', 'implementation'])
  for (const c of data.competencies) {
    const own = data.mappings.filter((m) => m.competency === c.id && m.confidence === 'semantic')
    for (const [d, s] of Object.entries(c.coverage) as [keyof typeof c.coverage, string][]) {
      if (strong.has(s) && !own.some((m) => m.dimensions.includes(d)))
        errors.push(`${c.id}: ${d} is ${s} but no semantic mapping supports it`)
    }
    const implemented = own.some((m) => m.dimensions.includes('E') && implementing(m.resource))
    if (implemented !== (c.coverage.E === 'implementation'))
      errors.push(`${c.id}: E is ${c.coverage.E} but ${implemented ? 'a' : 'no'} project or exercise implements it`)
  }
  for (const g of data.gaps) {
    for (const id of g.competencies) if (!competencyIds.has(id)) errors.push(`${g.id}: unknown competency ${id}`)
    for (const id of g.dependsOn) if (!gapIds.has(id)) errors.push(`${g.id}: unresolved dependency ${id}`)
    for (const r of g.inspected) if (!refs.has(r)) errors.push(`${g.id}: unknown resource ${r}`)
    for (const r of g.delivered ?? []) if (!refs.has(r)) errors.push(`${g.id}: unknown delivered resource ${r}`)
    if ((g.status === 'addressed' || g.status === 'partially-addressed') && !g.delivered?.length)
      errors.push(`${g.id}: status ${g.status} needs the delivered resources`)
    if ((g.status === 'withdrawn' || g.status === 'deferred') && !g.statusNote)
      errors.push(`${g.id}: status ${g.status} needs a statusNote`)
    if (g.phase !== 'none' && g.phase !== 'backlog' && !existsSync(`docs/PART${g.phase}_PROPOSAL.md`))
      errors.push(`${g.id}: proposal docs/PART${g.phase}_PROPOSAL.md does not exist`)
  }
  // Each proposal must reference every gap assigned to its phase, and only gaps that exist.
  for (const phase of ['7A', '7B', '7C', '7D']) {
    const path = `docs/PART${phase}_PROPOSAL.md`
    if (!existsSync(path)) continue
    const cited = new Set(readFileSync(path, 'utf8').match(/GAP-[A-Z0-9]+(?:-[A-Z0-9]+)*/g) ?? [])
    for (const id of cited) if (!gapIds.has(id)) errors.push(`${path}: unknown gap ${id}`)
    for (const g of data.gaps)
      if (g.phase === phase && !cited.has(g.id))
        errors.push(`${path}: does not reference ${g.id}, which is assigned to Part ${phase}`)
  }
  for (const i of data.inspections)
    for (const r of i.inspected) if (!refs.has(r)) errors.push(`inspection ${i.group}: unknown resource ${r}`)
  for (const c of data.competencies)
    for (const g of c.gaps)
      if (!data.gaps.find((x) => x.id === g)?.competencies.includes(c.id))
        errors.push(`${c.id}: gap ${g} does not list it`)
}

async function loadAudit(errors: string[]): Promise<AuditData> {
  const parse = <T>(schema: z.ZodType<T>, value: unknown, where: string): T[] => {
    const list = z.array(z.unknown()).safeParse(value)
    if (!list.success) {
      errors.push(`${where}: not an array`)
      return []
    }
    const out: T[] = []
    list.data.forEach((item, i) => {
      const r = schema.safeParse(item)
      if (r.success) out.push(r.data)
      else
        errors.push(
          `${where}[${i}]${(item as Any)?.id ? ` ${(item as Any).id}` : ''}: ${r.error.issues.map((x) => `${x.path.join('.')} ${x.message}`).join('; ')}`,
        )
    })
    return out
  }
  const sources = (await readJson(`${ROOT}/sources.json`)) as { sources: { id: string }[] }
  const families = parse(family, await readJson(`${ROOT}/families.json`), 'families.json')
  const competencies = (await readDir(`${ROOT}/competencies`)).flatMap(({ file, data }) =>
    parse(competency, data, file),
  )
  for (const c of competencies) if (!families.some((f) => f.id === c.family)) errors.push(`${c.id}: unknown family`)
  const mappings = (await readDir(`${ROOT}/mappings`)).flatMap(({ file, data }) => parse(mapping, data, file))
  const gaps = (await readDir(`${ROOT}/gaps`)).flatMap(({ file, data }) => parse(gap, data, file))
  const inspections = (await readDir(`${ROOT}/inspection`)).flatMap(({ file, data }) => parse(inspection, [data], file))
  return { sourceIds: new Set(sources.sources.map((s) => s.id)), families, competencies, mappings, gaps, inspections }
}

// ---------------------------------------------------------------- generated documents

const table = (head: string[], rows: (string | number)[][]) =>
  [
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n')

function inventorySection(s: ReturnType<typeof summarize>): string {
  const q = s.questions
  return [
    `Generated by \`npm run audit:competencies\` from the content at the audited commit.`,
    '',
    table(['Resource kind', 'Count'], Object.entries(s.byKind)),
    '',
    `${s.newContent} entries are learning content. ${s.aggregators} are aggregators (specializations, paths, the track and its interview scenarios) that link to that content and are not counted as content. Project stages are listed under their project: a specification, its starter and its reference implementation are one project.`,
    '',
    `**Questions: ${q.total}.**`,
    '',
    table(['Difficulty', 'Questions'], Object.entries(q.byDifficulty)),
    '',
    table(['Interaction', 'Questions'], Object.entries(q.byInteraction)),
    '',
    table(['Grading', 'Questions'], Object.entries(q.byGrading)),
    '',
    table(['Review (status/by)', 'Questions'], Object.entries(q.byReview)),
    '',
    table(['Module', 'Questions'], Object.entries(q.byModule)),
    '',
    table(['Format', 'Questions'], Object.entries(q.byFormat)),
  ].join('\n')
}

function coverageSection(data: AuditData): string {
  const dims = Object.keys(DIMENSIONS) as (keyof typeof DIMENSIONS)[]
  const all = data.competencies
  type C = (typeof all)[number]
  const summary = (label: string, dim: keyof typeof DIMENSIONS, good: string[]) => {
    const applicable = all.filter((c: C) => c.coverage[dim] !== 'n/a')
    const uninspected = applicable.filter((c: C) => c.coverage[dim] === 'not-inspected').length
    const n = applicable.filter((c: C) => good.includes(c.coverage[dim])).length
    return [
      label,
      `${dim} ${DIMENSIONS[dim]}`,
      good.map((s) => STATES[s as keyof typeof STATES]).join(' or '),
      `${n} of ${applicable.length}`,
      uninspected,
    ]
  }
  const roles = ['mid', 'senior', 'lead', 'staff'] as const
  const lines = [
    `**Catalogue:** ${all.length} competencies; ${all.filter((c: C) => c.importance === 'essential').length} essential. Expected in full from: ${roles.map((r) => `${r} ${all.filter((c: C) => c.expectedFrom === r).length}`).join(', ')}. Every competency has Senior and Staff expectations (see the catalogue).`,
    '',
    'Summary per question of the specification (section 49). Each line counts competencies whose state in one dimension is one of the listed states. The denominator excludes competencies for which the dimension is not applicable; competencies not yet inspected in that dimension are counted separately and are not in the numerator.',
    '',
    table(
      ['Question', 'Dimension', 'States counted', 'Competencies', 'Not inspected'],
      [
        summary('Substantively taught', 'A', ['taught']),
        summary('Worked example available', 'B', ['taught']),
        summary('Independently recalled or explained', 'C', ['assessed']),
        summary('Applied reasoning', 'D', ['assessed', 'practised']),
        summary('Implementation opportunity', 'E', ['implementation']),
        summary('Diagnosis in a realistic scenario', 'F', ['practised']),
        summary('Design judgment', 'G', ['assessed', 'practised']),
        summary('Transfer', 'H', ['assessed', 'practised']),
        summary('Written communication', 'I', ['assessed', 'practised']),
        summary('Requires external experience', 'J', ['external']),
      ],
    ),
    '',
    `Essential competencies with at least one gap of high or critical priority: ${all.filter((c: C) => c.importance === 'essential' && c.gaps.some((g) => data.gaps.find((x) => x.id === g && (x.priority === 'high' || x.priority === 'critical')))).length} of ${all.filter((c: C) => c.importance === 'essential').length}. Tested-but-not-taught gaps (G2): ${data.gaps.filter((g) => g.types.includes('G2')).length}. Mapping deficiencies (G13): ${data.gaps.filter((g) => g.types.includes('G13')).length} open; the gaps withdrawn during consolidation are listed in the Part 6.2 report.`,
    '',
    'Number of competencies in each coverage state, per dimension. States are categories, not a scale; the table counts competencies and is not a percentage of completion.',
    '',
  ]
  const states = Object.keys(STATES) as (keyof typeof STATES)[]
  lines.push(
    table(
      ['State', ...dims.map((d) => `${d} ${DIMENSIONS[d]}`)],
      states.map((s) => [STATES[s], ...dims.map((d) => data.competencies.filter((c) => c.coverage[d] === s).length)]),
    ),
  )
  lines.push(
    '',
    table(
      ['Family', 'Competencies', 'Inspected', 'Sampled', 'Automated only', 'Not inspected', 'With gaps'],
      data.families.map((f) => {
        const list = data.competencies.filter((c) => c.family === f.id)
        const n = (k: string) => list.filter((c) => c.confidence === k).length
        return [
          `${f.id} ${f.title}`,
          list.length,
          n('inspected'),
          n('sampled'),
          n('automated-only'),
          n('not-inspected'),
          list.filter((c) => c.gaps.length).length,
        ]
      }),
    ),
  )
  return lines.join('\n')
}

function inspectionSection(data: AuditData, entries: Entry[]): string {
  const read = new Set([
    ...data.inspections.flatMap((i) => i.inspected),
    ...data.mappings.filter((m) => m.confidence === 'semantic').map((m) => m.resource),
  ])
  const content = entries.filter((e) => !e.aggregator || e.kind === 'specialization' || e.kind === 'interview-scenario')
  const kinds = [...new Set(content.map((e) => e.kind))].sort()
  return [
    'How many resources of each kind were read at least in part by the semantic audit (listed in `audit/competencies/inspection/` or cited by a semantic mapping). "Read" includes excerpt-level reading: several groups read question prompts, explanations and rubrics only up to a length limit, as each method below states. It is not a claim of exhaustive review. The rest were not inspected.',
    '',
    table(
      ['Kind', 'Total', 'Read', 'Not inspected'],
      kinds.map((k) => {
        const list = content.filter((e) => e.kind === k)
        const n = list.filter((e) => read.has(e.ref)).length
        return [k, list.length, n, list.length - n]
      }),
    ),
    '',
    ...data.inspections.map((i) => `- **${i.group}:** ${i.method}`),
  ].join('\n')
}

function gapsDocument(data: AuditData): string {
  const byId = new Map(data.competencies.map((c) => [c.id, c]))
  const out = [
    '# Competency gaps',
    '',
    '<!-- Generated by `npm run audit:competencies` from audit/competencies/gaps/. Do not edit by hand. -->',
    '',
    'The prioritized gap register of the Part 6.2 audit, maintained through Part 7. Priorities are categorical and justified in words; no numeric weights are used. Method and definitions: `docs/COMPETENCY_FRAMEWORK.md` and `docs/SENIOR_STAFF_COVERAGE.md`.',
    '',
    table(
      ['Priority', 'Gaps'],
      PRIORITIES.map((p) => [p, data.gaps.filter((g) => g.priority === p).length]),
    ),
    '',
    table(
      ['Status', 'Gaps'],
      GAP_STATUSES.map((st) => [st, data.gaps.filter((g) => g.status === st).length]),
    ),
    '',
    table(
      ['Implemented in', 'Gaps'],
      ['7.0', '7A', '7B', '7C', '7D', '7E', 'backlog', 'none'].map((h) => [
        h,
        data.gaps.filter((g) => (g.home ?? g.phase) === h).length,
      ]),
    ),
    '',
    table(
      ['Gap type', 'Gaps'],
      Object.entries(GAP_TYPES).map(([k, v]) => [
        `${k} ${v}`,
        data.gaps.filter((g) => g.types.includes(k as keyof typeof GAP_TYPES)).length,
      ]),
    ),
    '',
  ]
  for (const p of PRIORITIES) {
    const list = data.gaps.filter((g) => g.priority === p)
    if (!list.length) continue
    out.push(`## ${p[0]!.toUpperCase()}${p.slice(1).replace('-', ' ')}`, '')
    for (const g of list) {
      out.push(
        `### ${g.id}: ${g.title}`,
        '',
        `- **Types:** ${g.types.map((t) => `${t} ${GAP_TYPES[t]}`).join(', ')}`,
        `- **Competencies:** ${g.competencies.map((c) => `${c} (${byId.get(c)?.title ?? '?'})`).join('; ')}`,
        `- **Roles:** ${g.roles.join(', ')}`,
        `- **Existing coverage:** ${g.existing}`,
        `- **Missing dimensions:** ${g.missing.map((d) => `${d} ${DIMENSIONS[d]}`).join(', ')}`,
        `- **Evidence:** ${g.evidence}`,
        `- **Inspected:** ${g.inspected.length ? g.inspected.map((r) => `\`${r}\``).join(', ') : 'none listed'} (confidence: ${g.confidence})`,
        `- **Why this priority:** ${g.rationale}`,
        `- **Intervention:** ${g.interventions.join(', ')}. ${g.proposal}`,
        `- **Status:** ${g.status}${g.statusNote ? `. ${g.statusNote}` : ''}`,
        ...(g.delivered?.length ? [`- **Delivered:** ${g.delivered.map((r) => `\`${r}\``).join(', ')}`] : []),
        `- **Phase:** proposed in ${g.phase}${g.home && g.home !== g.phase ? `, implemented in ${g.home}` : ''}${g.dependsOn.length ? `; depends on ${g.dependsOn.join(', ')}` : ''}`,
        `- **Done when:** ${g.acceptance}`,
        `- **Verification:** ${g.verification} Authoring complexity: ${g.complexity}.`,
        ...(g.limitations ? [`- **Limitations:** ${g.limitations}`] : []),
        '',
      )
    }
  }
  return out.join('\n').trimEnd() + '\n'
}

function withSection(doc: string, name: string, body: string): string {
  const start = `<!-- audit:${name} -->`
  const end = `<!-- /audit:${name} -->`
  const i = doc.indexOf(start)
  const j = doc.indexOf(end)
  if (i < 0 || j < i) return doc
  return `${doc.slice(0, i + start.length)}\n${body}\n${doc.slice(j)}`
}

// ---------------------------------------------------------------- main

const errors: string[] = []
const raw = await loadContent()
const { entries, conceptIds } = buildInventory(raw)
const data = await loadAudit(errors)
validate(data, entries, conceptIds, errors)

// Candidate resources per competency, from the concept links only. Discovery aid, never coverage.
const byConcept = new Map<string, string[]>()
for (const e of entries) for (const c of e.concepts) byConcept.set(c, [...(byConcept.get(c) ?? []), e.ref])
const candidates = Object.fromEntries(
  data.competencies.map((c) => [
    c.id,
    [...new Set(c.concepts.flatMap((k) => [`concept:${k}`, ...(byConcept.get(k) ?? [])]))].sort(),
  ]),
)

const generated: [string, string][] = [
  [
    `${ROOT}/generated/inventory.json`,
    JSON.stringify(
      {
        note: 'Generated. Automated inventory; concept links come from the concept registry and are not coverage.',
        summary: summarize(entries),
        entries,
      },
      null,
      1,
    ) + '\n',
  ],
  [
    `${ROOT}/generated/candidates.json`,
    JSON.stringify(
      {
        note: 'Generated. Candidate resources found through concept links only. They are automated discovery aids, not coverage.',
        candidates,
      },
      null,
      1,
    ) + '\n',
  ],
]
if (data.gaps.length) generated.push(['docs/COMPETENCY_GAPS.md', gapsDocument(data)])
const coverageDoc = 'docs/SENIOR_STAFF_COVERAGE.md'
if (existsSync(coverageDoc)) {
  let doc = await readFile(coverageDoc, 'utf8')
  doc = withSection(doc, 'inventory', inventorySection(summarize(entries)))
  doc = withSection(doc, 'coverage', coverageSection(data))
  doc = withSection(doc, 'inspection', inspectionSection(data, entries))
  generated.push([coverageDoc, doc])
}

let stale = 0
for (const [path, content] of generated) {
  const current = existsSync(path) ? await readFile(path, 'utf8') : undefined
  if (current === content) continue
  if (checkOnly) {
    console.error(`out of date: ${path}`)
    stale++
  } else {
    await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true })
    await writeFile(path, content)
    console.log(`wrote ${path}`)
  }
}

for (const e of errors) console.error(`error: ${e}`)
console.log(
  `${data.families.length} families, ${data.competencies.length} competencies, ${data.mappings.length} mappings, ${data.gaps.length} gaps; ${entries.length} inventory entries; ${errors.length} errors`,
)
if (errors.length || stale) {
  if (stale) console.error('Run `npm run audit:competencies` to regenerate.')
  process.exit(1)
}
