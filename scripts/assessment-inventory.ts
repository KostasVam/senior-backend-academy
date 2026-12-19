/**
 * Part 9A (P9A.4) assessment inventory.
 *
 *   npm run audit:assessment               regenerate the inventory and the generated report sections
 *   npm run audit:assessment -- --check    fail if either is out of date (part of `npm run check`)
 *
 * Generated:
 *   audit/assessment/inventory.json                 per concept and objective: the items that assess it
 *   sections of docs/ASSESSMENT_COVERAGE_REPORT.md  between <!-- audit:NAME --> markers
 *
 * What it answers, from the concept registry and the content only (no learner data):
 * - which objectives each item assesses, by assessment method;
 * - whether the Demonstrated rule (docs/LEARNING_EVIDENCE_MODEL.md §3.2) can be met for each concept,
 *   and whether the v3.8.0 rule could, for the baseline comparison;
 * - concepts assessed by recognition only, by self-assessment, designs or incidents only, with a
 *   single item, or with essential objectives the curriculum cannot assess;
 * - items mapped to many concepts, and assessable items mapped to none.
 * It counts; it does not judge whether a mapping is right. That is the semantic inspection,
 * recorded by hand in the report.
 *
 * Content is loaded through Vite exactly as scripts/content.ts does.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'

const checkOnly = process.argv.includes('--check')
const INVENTORY = 'audit/assessment/inventory.json'
const REPORT = 'docs/ASSESSMENT_COVERAGE_REPORT.md'
/** An item mapped to this many concepts or more is listed for inspection: one answer credits them all. */
const WIDE_MAPPING = 4

type Any = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Method = 'automatic' | 'executable' | 'self' | 'design' | 'incident'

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

interface ObjectiveRow {
  id: string
  level: number
  relevance: string
  items: string[]
  methods: Partial<Record<Method, number>>
  dimensions: string[]
}
interface ConceptRow {
  id: string
  domain: string
  items: number
  methods: Partial<Record<Method, number>>
  beyondRecognition: boolean
  automaticAvailable: boolean
  /** Whether Demonstrated can be reached at all: the v3.8.0 rule and the Part 9A rule. */
  achievable: { v380: boolean; now: boolean }
  /** Answers needed at least to demonstrate the concept now: one per assessable essential objective, and at least two. */
  minimumAnswers: number | null
  flags: string[]
  objectives: ObjectiveRow[]
}

function methodOf(kind: string, id: string, open: Set<string>): Method {
  if (kind === 'design') return 'design'
  if (kind === 'incident') return 'incident'
  if (kind === 'exercise') return 'executable'
  return open.has(id) ? 'self' : 'automatic'
}
const AUTOMATIC: ReadonlySet<Method> = new Set(['automatic', 'executable'])
const count = <T extends string>(xs: T[]) => {
  const out: Partial<Record<T, number>> = {}
  for (const x of [...xs].sort()) out[x] = (out[x] ?? 0) + 1
  return out
}

function build(raw: Any) {
  const open = new Set<string>(raw.questions.filter((q: Any) => q.interaction === 'open').map((q: Any) => q.id))
  const exists = new Set<string>([
    ...raw.questions.map((q: Any) => q.id),
    ...raw.exercises.map((e: Any) => e.id),
    ...raw.designs.map((d: Any) => d.id),
    ...raw.incidents.map((i: Any) => i.id),
  ])
  const conceptsOfItem = new Map<string, Set<string>>()
  const concepts: ConceptRow[] = []
  for (const c of [...raw.knowledge].sort((a: Any, b: Any) => a.id.localeCompare(b.id))) {
    const mappings = (c.assessments as Any[]).filter((m) => exists.has(m.id))
    for (const m of mappings) conceptsOfItem.set(m.id, (conceptsOfItem.get(m.id) ?? new Set()).add(c.id))
    const methodOfItem = new Map(mappings.map((m) => [m.id, methodOf(m.kind, m.id, open)]))
    const distinct = [...new Set(mappings.map((m) => m.id))]
    const objectives: ObjectiveRow[] = (c.objectives as Any[]).map((o) => {
      const ms = mappings.filter((m) => m.objective === o.id)
      const items = [...new Set(ms.map((m) => m.id))].sort()
      return {
        id: o.id,
        level: o.level,
        relevance: o.relevance,
        items,
        methods: count(items.map((id) => methodOfItem.get(id)!)),
        dimensions: [...new Set(ms.flatMap((m) => m.dimensions as string[]))].sort(),
      }
    })
    const beyondRecognition = mappings.some((m) => (m.dimensions as string[]).some((d) => d !== 'recognition'))
    const automaticAvailable = distinct.some((id) => AUTOMATIC.has(methodOfItem.get(id)!))
    // v3.8.0: two distinct items, one beyond recognition, one not self-graded (designs and incidents counted).
    const notSelf = distinct.some((id) => methodOfItem.get(id) !== 'self')
    const v380 = distinct.length >= 2 && beyondRecognition && notSelf
    const now = distinct.length >= 2 && beyondRecognition
    const essential = objectives.filter((o) => o.relevance === 'essential')
    const assessable = essential.filter((o) => o.items.length > 0)
    const flags: string[] = []
    if (distinct.length < 2) flags.push('fewer-than-two-items')
    if (distinct.length && !beyondRecognition) flags.push('recognition-only')
    if (distinct.length && !automaticAvailable) flags.push('no-automatic-item')
    if (essential.some((o) => !o.items.length)) flags.push('essential-without-items')
    if (assessable.some((o) => o.items.length === 1)) flags.push('essential-single-item')
    if (essential.length && !assessable.length) flags.push('no-assessable-essential')
    concepts.push({
      id: c.id,
      domain: c.domain,
      items: distinct.length,
      methods: count(distinct.map((id) => methodOfItem.get(id)!)),
      beyondRecognition,
      automaticAvailable,
      achievable: { v380, now },
      minimumAnswers: now ? Math.max(2, assessable.length) : null,
      flags,
      objectives,
    })
  }
  const wide = [...conceptsOfItem]
    .filter(([, cs]) => cs.size >= WIDE_MAPPING)
    .map(([id, cs]) => ({ id, concepts: [...cs].sort() }))
    .sort((a, b) => b.concepts.length - a.concepts.length || a.id.localeCompare(b.id))
  const unmapped = [...exists].filter((id) => !conceptsOfItem.has(id)).sort()
  return { concepts, wide, unmapped }
}

type Built = ReturnType<typeof build>

function summary({ concepts, wide, unmapped }: Built) {
  const objectives = concepts.flatMap((c) => c.objectives)
  const flag = (f: string) => concepts.filter((c) => c.flags.includes(f)).length
  const byRelevance = (r: string) => objectives.filter((o) => o.relevance === r)
  return {
    concepts: concepts.length,
    objectives: objectives.length,
    objectivesWithItems: objectives.filter((o) => o.items.length).length,
    essential: byRelevance('essential').length,
    essentialWithItems: byRelevance('essential').filter((o) => o.items.length).length,
    essentialSingleItem: byRelevance('essential').filter((o) => o.items.length === 1).length,
    achievableV380: concepts.filter((c) => c.achievable.v380).length,
    achievableNow: concepts.filter((c) => c.achievable.now).length,
    automaticWaived: concepts.filter((c) => c.achievable.now && !c.automaticAvailable).length,
    minimumAnswers: count(concepts.filter((c) => c.minimumAnswers !== null).map((c) => String(c.minimumAnswers))),
    flags: {
      'fewer-than-two-items': flag('fewer-than-two-items'),
      'recognition-only': flag('recognition-only'),
      'no-automatic-item': flag('no-automatic-item'),
      'essential-without-items': flag('essential-without-items'),
      'essential-single-item': flag('essential-single-item'),
      'no-assessable-essential': flag('no-assessable-essential'),
    },
    wideMappings: wide.length,
    unmappedItems: unmapped.length,
  }
}

function summarySection(b: Built): string {
  const s = summary(b)
  const rows: [string, string | number][] = [
    ['Concepts', s.concepts],
    ['Objectives', s.objectives],
    ['Objectives with at least one item', s.objectivesWithItems],
    ['Essential objectives', s.essential],
    ['Essential objectives with at least one item', s.essentialWithItems],
    ['Essential objectives with exactly one item', s.essentialSingleItem],
    ['Concepts that can be demonstrated: v3.8.0 rule', s.achievableV380],
    ['Concepts that can be demonstrated: Part 9A rule', s.achievableNow],
    ['… of which with no automatically graded item (condition waived, shown as a limitation)', s.automaticWaived],
    [`Items mapped to ${WIDE_MAPPING} or more concepts`, s.wideMappings],
    ['Assessable items mapped to no concept', s.unmappedItems],
  ]
  const answers = Object.entries(s.minimumAnswers)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([n, k]) => `| ${n} | ${k} |`)
  return [
    '| Measure | Count |',
    '| --- | --- |',
    ...rows.map(([k, v]) => `| ${k} | ${v} |`),
    '',
    'Fewest independent correct answers that can demonstrate a concept under the Part 9A rule (one per assessable essential objective, and at least two):',
    '',
    '| Answers | Concepts |',
    '| --- | --- |',
    ...answers,
  ].join('\n')
}

function flagsSection(b: Built): string {
  const s = summary(b)
  const meaning: Record<string, string> = {
    'fewer-than-two-items': 'fewer than two items: the concept cannot be demonstrated',
    'recognition-only': 'every item only asks to recognise an option: cannot be demonstrated',
    'no-automatic-item': 'only self-assessed answers, designs or incidents: demonstrated rests on the learner’s own judgement',
    'essential-without-items': 'an essential objective with no item: not required, shown as a curriculum limitation',
    'essential-single-item': 'an essential objective with one item: one question alone shows it, and a check after a delay cannot use a new question on it',
    'no-assessable-essential': 'no essential objective has an item',
  }
  const lines = Object.entries(s.flags).map(([f, n]) => `| \`${f}\` | ${n} | ${meaning[f]} |`)
  const list = (f: string) =>
    b.concepts
      .filter((c) => c.flags.includes(f))
      .map((c) => `\`${c.id}\``)
      .join(', ') || 'none'
  return [
    '| Flag | Concepts | Meaning |',
    '| --- | --- | --- |',
    ...lines,
    '',
    `- **Cannot be demonstrated (fewer than two items or recognition only):** ${b.concepts.filter((c) => !c.achievable.now).map((c) => `\`${c.id}\``).join(', ') || 'none'}.`,
    `- **No automatically graded item:** ${list('no-automatic-item')}.`,
    `- **Essential objectives without items:** ${list('essential-without-items')}.`,
  ].join('\n')
}

function mappingsSection(b: Built): string {
  return [
    `Items mapped to ${WIDE_MAPPING} or more concepts (one answer counts for each):`,
    '',
    '| Item | Concepts |',
    '| --- | --- |',
    ...b.wide.map((w) => `| \`${w.id}\` | ${w.concepts.length}: ${w.concepts.join(', ')} |`),
    '',
    `Assessable items mapped to no concept (${b.unmapped.length}): they count for mastery and reviews, never for a concept.`,
  ].join('\n')
}

function withSection(doc: string, name: string, body: string): string {
  const start = `<!-- audit:${name} -->`
  const end = `<!-- /audit:${name} -->`
  const i = doc.indexOf(start)
  const j = doc.indexOf(end)
  if (i < 0 || j < i) throw new Error(`${REPORT}: missing markers for ${name}`)
  return `${doc.slice(0, i + start.length)}\n${body}\n${doc.slice(j)}`
}

// ---------------------------------------------------------------- main

const built = build(await loadContent())
const generated: [string, string][] = [
  [
    INVENTORY,
    JSON.stringify(
      {
        note: 'Generated by scripts/assessment-inventory.ts. Counts from the concept registry and the content; no learner data. Not a judgement of whether a mapping is right.',
        summary: summary(built),
        wideMappings: built.wide,
        unmappedItems: built.unmapped,
        concepts: built.concepts,
      },
      null,
      1,
    ) + '\n',
  ],
]
if (existsSync(REPORT)) {
  let doc = await readFile(REPORT, 'utf8')
  doc = withSection(doc, 'assessment-summary', summarySection(built))
  doc = withSection(doc, 'assessment-flags', flagsSection(built))
  doc = withSection(doc, 'assessment-mappings', mappingsSection(built))
  generated.push([REPORT, doc])
}

let stale = 0
for (const [path, content] of generated) {
  const current = existsSync(path) ? (await readFile(path, 'utf8')).replace(/\r\n/g, '\n') : undefined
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
const s = summary(built)
console.log(
  `${s.concepts} concepts, ${s.objectives} objectives; demonstrable: ${s.achievableV380} (v3.8.0 rule), ${s.achievableNow} (Part 9A rule)`,
)
if (stale) {
  console.error('Run `npm run audit:assessment` to regenerate.')
  process.exit(1)
}
