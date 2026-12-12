/**
 * Bounded section retrieval for the curriculum catalogue (Part 8.0, P8.0.3). A resource is split
 * into named sections in two arrays:
 *
 * - `public`: what the learner sees before answering (statements, prompts, teaching material,
 *   worked examples in lessons);
 * - `spoiler`: what the learner sees only after an attempt, or on request (hints, answer keys,
 *   rationales, model answers, reference solutions, debriefs, design references).
 *
 * The content is public, so this is educational spoiler protection, not secrecy: a coach that
 * reads only `public` can set work without giving it away. SPOILER_FIELDS lists, per kind, the
 * fields that never reach `public`; tests/unit/coachCatalogue.test.ts checks every item.
 *
 * Pure TypeScript with no Node or DOM API. docs/CURRICULUM_CATALOGUE.md is the contract.
 */
import type { Exercise } from '@/domain/content/exercise'
import type { Lesson, Segment } from '@/domain/content/lesson'
import type { Project, ProjectStage } from '@/domain/content/project'
import { catalogueRoute, type CatalogueKind } from '@/domain/content/resources'
import { SECTION_KEYS, type Exhibit, type Question, type RubricCriterion } from '@/domain/content/schema'
import type { Visualizer } from '@/domain/content/visualizer'
import { compareText, parseRef, type CatalogueContent, type CatalogueEntryKind } from './build'

export type SectionKind =
  | 'statement'
  | 'outline'
  | 'teaching'
  | 'worked-example'
  | 'hint'
  | 'answer'
  | 'rationale'
  | 'model-answer'
  | 'rubric'
  | 'solution'
  | 'reference'
  | 'debrief'
  | 'follow-up'

export interface Section {
  /** Stable within the resource, for example `prompt`, `segment.explain` or `section.capacity`. */
  id: string
  title: string
  kind: SectionKind
  /** Markdown. Bounded by `resourceSections`; complete in `rawSections`. */
  text: string
  /** Set when `text` is a part: the full length, and the offset to ask for next (absent at the end). */
  offset?: number
  length?: number
  truncated?: boolean
  nextOffset?: number
}

export interface ResourceSections {
  ref: string
  public: Section[]
  spoiler: Section[]
}

/** A spoiler section without its text: what `resourceSections` returns unless one spoiler section is asked for. */
export interface SectionStub {
  id: string
  title: string
  kind: SectionKind
  length: number
  withheld: true
}

export interface BoundedSections {
  ref: string
  public: Section[]
  spoiler: (Section | SectionStub)[]
}

export interface InvalidQuery {
  status: 'invalid-query'
  message: string
}
export interface NotFound {
  status: 'not-found'
  ref: string
  message: string
}

/** Characters per section, and the largest a caller may ask for. */
export const SECTION_MAX_CHARS = 4000
/** Characters across one array of a response, before later sections are sent as stubs to fetch by id. */
export const SECTIONS_TOTAL_CHARS = 16000

// ---------------------------------------------------------------------------
// The spoiler fields
// ---------------------------------------------------------------------------

/**
 * Every field whose value is an answer, a hint or a reference, per item kind, as paths into the
 * raw content item. `a.b` is a nested field, `a[]` each element of a list, `a{}` each value of a
 * record, and `a[!flag]` the elements whose `flag` is not true. Everything under a listed field
 * is a spoiler. Checked against the schemas in src/domain/content.
 */
export const SPOILER_FIELDS = {
  question: [
    'tags',
    'answer',
    'options[].rationale',
    'blanks[].answer',
    'blanks[].options[].rationale',
    'pairs',
    'order',
    'lineNotes',
    'expected',
    'explanation',
    'productionImplications',
    'modelAnswer',
    'misconceptions',
    'rubric',
    'redFlags',
    'hints',
    'followUps',
    'exhibits[].expectedOutput',
  ],
  flashcard: ['back', 'tags'],
  exercise: [
    'solution',
    'explanation',
    'hints',
    'negatives',
    'cases[!example]',
    'datasets',
    'check',
    'testSetup',
    'tags',
  ],
  project: [
    'stages[].hints',
    'stages[].guidance',
    'stages[].mistakes',
    'incorrect[].mistake',
    'interview[].considerations',
    'discussion',
  ],
  'project-stage': ['hints', 'guidance', 'mistakes'],
  design: [
    'tags',
    'sections{}.reference',
    'sections{}.rubric',
    'capacity.steps[].expected',
    'capacity.steps[].worked',
    'variants',
    'checks',
    'injections[].reference',
    'injections[].rubric',
    'injections[].wrongTurns',
    'injections[].studio',
    'followUps',
    'studio.invariants',
    'studio.workflows',
    'studio.decisions',
    'studio.judgment',
  ],
  incident: [
    'tags',
    'steps[].value',
    'steps[].rationale',
    'hypotheses[].verdict',
    'hypotheses[].why',
    'mitigations[].effect',
    'mitigations[].why',
    'mitigations[].consequence',
    'fixes[].quality',
    'fixes[].why',
    'notesRubric',
    'debrief',
    'lab',
    'leadership',
  ],
  visualizer: ['predictions[].answer', 'predictions[].explanation'],
} as const satisfies Record<string, readonly string[]>
export type SpoilerKind = keyof typeof SPOILER_FIELDS

/** The spoiler field list that applies to a ref, or undefined for kinds with none (concepts, lessons, primers…). */
export function spoilerKindOf(kind: string, id: string): SpoilerKind | undefined {
  if (kind === 'project') return id.includes('/') ? 'project-stage' : 'project'
  return kind in SPOILER_FIELDS ? (kind as SpoilerKind) : undefined
}

/**
 * Calls `visit` with every value at or under a spoiler path of `item`, together with a setter
 * that replaces it (the tests use it to plant markers). Leaves are strings, numbers and booleans.
 */
export function walkSpoilers(
  kind: SpoilerKind,
  item: unknown,
  visit: (value: string | number | boolean, replace: (next: unknown) => void, path: string) => void,
): void {
  const leaves = (node: unknown, replace: (next: unknown) => void, path: string) => {
    if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') visit(node, replace, path)
    else if (Array.isArray(node)) node.forEach((v, i) => leaves(v, (n) => (node[i] = n), `${path}[${i}]`))
    else if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>
      for (const k of Object.keys(record)) leaves(record[k], (n) => (record[k] = n), `${path}.${k}`)
    }
  }
  const step = (node: unknown, segments: string[], path: string) => {
    if (!node || typeof node !== 'object') return
    const [segment, ...rest] = segments
    if (segment === undefined) return
    const match = /^(\w+)(\[\]|\{\}|\[!(\w+)\])?$/.exec(segment)
    if (!match) throw new Error(`Bad spoiler path segment ${segment}`)
    const [, name, mode, flag] = match as unknown as [string, string, string | undefined, string | undefined]
    const record = node as Record<string, unknown>
    const value = record[name]
    if (value === undefined) return
    const children: [unknown, (n: unknown) => void, string][] = []
    if (!mode) children.push([value, (n) => (record[name] = n), `${path}.${name}`])
    else if (mode === '{}' && value && typeof value === 'object') {
      const inner = value as Record<string, unknown>
      for (const k of Object.keys(inner)) children.push([inner[k], (n) => (inner[k] = n), `${path}.${name}.${k}`])
    } else if (Array.isArray(value))
      value.forEach((v, i) => {
        if (flag && (v as Record<string, unknown>)?.[flag] === true) return
        children.push([v, (n) => (value[i] = n), `${path}.${name}[${i}]`])
      })
    for (const [child, replace, childPath] of children)
      if (rest.length === 0) leaves(child, replace, childPath)
      else step(child, rest, childPath)
  }
  for (const field of SPOILER_FIELDS[kind]) step(item, field.split('.'), '')
}

// ---------------------------------------------------------------------------
// Rendering helpers
// ---------------------------------------------------------------------------

const bullets = (lines: readonly string[]) => lines.map((l) => `- ${l}`).join('\n')
const code = (language: string, text: string) => `\`\`\`${language}\n${text}\n\`\`\``
const link = (kind: CatalogueKind, id: string) => {
  const route = catalogueRoute(kind, id)
  return route ? `${kind}:${id} (${route})` : `${kind}:${id}`
}
const rubric = (criteria: readonly RubricCriterion[]) =>
  bullets(criteria.map((c) => `[${c.level}, weight ${c.weight}] ${c.text}`))
const join = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join('\n\n')

/** An exhibit as text, without anything only the grader sees (a code exhibit's expected output). */
function exhibitText(e: Exhibit): string {
  const head = e.title ? `**${e.title}**${e.command ? ` (\`${e.command}\`)` : ''}` : e.command ? `\`${e.command}\`` : ''
  switch (e.kind) {
    case 'code':
      return join(head, code(e.language, e.code))
    case 'table':
      return join(
        head,
        [
          `| ${e.columns.join(' | ')} |`,
          `| ${e.columns.map(() => '---').join(' | ')} |`,
          ...e.rows.map((r) => `| ${r.join(' | ')} |`),
        ].join('\n'),
        e.caption,
      )
    case 'logs':
      return join(
        head,
        code('plaintext', e.entries.map((l) => `${l.at} ${l.level} ${l.service} ${l.message}`).join('\n')),
      )
    case 'trace':
      return join(
        head,
        bullets(
          e.spans.map(
            (s) => `${s.service} ${s.op}: start ${s.startMs} ms, ${s.durMs} ms${s.status ? `, ${s.status}` : ''}`,
          ),
        ),
      )
    case 'deploys':
      return join(head, bullets(e.entries.map((d) => `${d.at} ${d.service} ${d.version}: ${d.summary}`)))
    case 'series':
      return join(
        head,
        `Metric series (${e.unit}, x: ${e.xLabel}): ${e.series.map((s) => s.name).join(', ')}.`,
        e.description,
      )
    case 'diagram':
      return join(head, `Components: ${e.graph.nodes.map((n) => n.label).join(', ')}.`)
  }
}

const withLines = (text: string) =>
  text
    .split('\n')
    .map((l, i) => `${String(i + 1).padStart(3)} | ${l}`)
    .join('\n')
/**
 * Choices in text order with neutral labels (A, B, C…). Authored ids are often descriptive
 * (`promotion-outran-marking`) and the authored order can follow the answer, so neither is shown;
 * the answer key in the spoiler sections uses the same labels.
 */
function labels<T extends { id: string; text: string }>(items: readonly T[]) {
  const sorted = [...items].sort((a, b) => compareText(a.text, b.text) || compareText(a.id, b.id))
  const label = new Map(sorted.map((x, i) => [x.id, String.fromCharCode(65 + i)]))
  return {
    list: bullets(sorted.map((x) => `(${label.get(x.id)}) ${x.text}`)),
    of: (id: string) => label.get(id) ?? '?',
    text: (id: string) => items.find((x) => x.id === id)?.text ?? '',
  }
}

// ---------------------------------------------------------------------------
// Per kind
// ---------------------------------------------------------------------------

type Out = { public: Section[]; spoiler: Section[] }
const out = (): Out => ({ public: [], spoiler: [] })
const add = (list: Section[], id: string, title: string, kind: SectionKind, text: string | undefined) => {
  if (text?.trim()) list.push({ id, title, kind, text: text.trim() })
}

function questionSections(q: Question): Out {
  const o = out()
  const statement = [q.prompt, ...(q.exhibits ?? []).map(exhibitText)]
  const choices = 'options' in q ? labels(q.options) : undefined
  const blanks = q.interaction === 'fill-blanks' ? new Map(q.blanks.map((b) => [b.id, labels(b.options)])) : undefined
  let options: string | undefined
  switch (q.interaction) {
    case 'single':
    case 'multi':
      options = join(q.interaction === 'multi' ? 'Select all that apply.' : 'Select one.', choices!.list)
      break
    case 'boolean':
      options = 'True or false?'
      break
    case 'fill-blanks':
      statement.push(code(q.template.language, q.template.code))
      options = q.blanks.map((b) => `Blank \`${b.id}\`:\n${blanks!.get(b.id)!.list}`).join('\n\n')
      break
    case 'matching': {
      const left = labels(q.left)
      const right = labels(q.right)
      options = join(
        `Match each item:\n${left.list}`,
        `with one of:\n${right.list.replace(/^- \(([A-Z])\)/gm, (_m, l: string) => `- (${l.toLowerCase()})`)}`,
      )
      break
    }
    case 'ordering':
      // In text order, never in the authored (correct) order.
      options = `Put in order:\n${labels(q.items).list}`
      break
    case 'line-select':
      statement.push(code(q.snippet.language, withLines(q.snippet.code)))
      options = 'Select every line that applies, by number.'
      break
    case 'numeric':
      options = `Answer with a number, in ${q.unit}.`
      break
    case 'open':
      options = 'Open answer, self-assessed against a rubric after answering.'
      break
  }
  add(o.public, 'prompt', 'Prompt', 'statement', join(...statement))
  add(o.public, 'options', 'How to answer', 'statement', options)

  let key: string | undefined
  let rationales: string | undefined
  switch (q.interaction) {
    case 'single':
      key = `Correct option: (${choices!.of(q.answer)}) ${choices!.text(q.answer)}`
      rationales = bullets(q.options.map((x) => `(${choices!.of(x.id)}) ${x.rationale}`))
      break
    case 'multi':
      key = `Correct options:\n${bullets(q.answer.map((id) => `(${choices!.of(id)}) ${choices!.text(id)}`))}`
      rationales = bullets(q.options.map((x) => `(${choices!.of(x.id)}) ${x.rationale}`))
      break
    case 'boolean':
      key = `The statement is ${q.answer ? 'true' : 'false'}.`
      break
    case 'fill-blanks':
      key = bullets(
        q.blanks.map((b) => `\`${b.id}\`: (${blanks!.get(b.id)!.of(b.answer)}) ${blanks!.get(b.id)!.text(b.answer)}`),
      )
      rationales = q.blanks
        .map((b) => bullets(b.options.map((x) => `\`${b.id}\` (${blanks!.get(b.id)!.of(x.id)}) ${x.rationale}`)))
        .join('\n')
      break
    case 'matching':
      {
        const left = labels(q.left)
        const right = labels(q.right)
        key = bullets(Object.entries(q.pairs).map(([l, r]) => `(${left.of(l)}) → (${right.of(r).toLowerCase()})`))
      }
      break
    case 'ordering':
      {
        const items = labels(q.items)
        key = `Order: ${q.order.map((id) => `(${items.of(id)})`).join(' → ')}`
      }
      break
    case 'line-select':
      key = `Lines: ${q.answer.join(', ')}`
      if (q.lineNotes) rationales = bullets(Object.entries(q.lineNotes).map(([line, note]) => `Line ${line}: ${note}`))
      break
    case 'numeric':
      key = `Expected: ${q.expected} ${q.unit} (full credit within ${q.fullWithinPct}%${q.partialWithinFactor ? `, half credit within a factor of ${q.partialWithinFactor}` : ''}).`
      break
    case 'open':
      add(o.spoiler, 'rubric', 'Rubric', 'rubric', join(rubric(q.rubric), `Red flags:\n${bullets(q.redFlags)}`))
      break
  }
  add(o.spoiler, 'hints', 'Hints', 'hint', q.hints?.length ? bullets(q.hints) : undefined)
  add(o.spoiler, 'answer', 'Answer key', 'answer', key)
  const outputs = (q.exhibits ?? []).flatMap((e) =>
    e.kind === 'code' && e.expectedOutput !== undefined ? [`${e.id}:\n${code('plaintext', e.expectedOutput)}`] : [],
  )
  add(o.spoiler, 'expected-output', 'Program output', 'answer', outputs.join('\n\n'))
  add(o.spoiler, 'rationales', 'Why each choice is right or wrong', 'rationale', rationales)
  add(o.spoiler, 'explanation', 'Explanation', 'answer', q.explanation)
  add(o.spoiler, 'production', 'Production implications', 'answer', q.productionImplications)
  add(
    o.spoiler,
    'misconceptions',
    'Misconceptions',
    'rationale',
    bullets(q.misconceptions.map((m) => `${m.claim}: ${m.correction}`)),
  )
  add(o.spoiler, 'model-answer', 'Model answer', 'model-answer', q.modelAnswer)
  add(o.spoiler, 'follow-ups', 'Follow-up questions', 'follow-up', followUps(q.followUps))
  return o
}

function followUps(list: Question['followUps']): string {
  return list
    .map((f, i) =>
      join(
        `${i + 1}. (${f.difficulty}) ${f.prompt}`,
        `Key points:\n${bullets(f.keyPoints)}`,
        f.modelAnswer && `Model answer: ${f.modelAnswer}`,
      ),
    )
    .join('\n\n')
}

function exerciseSections(e: Exercise): Out {
  const o = out()
  add(o.public, 'prompt', 'Task', 'statement', e.prompt)
  if (e.kind === 'sql') {
    add(o.public, 'setup', 'Schema and data', 'statement', code('sql', e.setup))
    add(o.public, 'starter', 'Starter', 'statement', e.starter ? code('sql', e.starter) : undefined)
    add(o.spoiler, 'solution', 'Reference solution', 'solution', code('sql', e.solution))
    add(o.spoiler, 'check', 'Check query', 'solution', e.check && code('sql', e.check))
    add(
      o.spoiler,
      'datasets',
      'Hidden data sets',
      'solution',
      (e.datasets ?? []).map((d) => `${d.label}:\n${code('sql', d.setup)}`).join('\n\n'),
    )
  } else {
    add(o.public, 'starter', 'Starter', 'statement', code('python', e.starter))
    add(
      o.public,
      'examples',
      'Example cases',
      'statement',
      bullets(e.cases.filter((c) => c.example).map((c) => `\`${c.call}\` → \`${c.expect}\``)),
    )
    add(o.spoiler, 'solution', 'Reference solution', 'solution', code('python', e.solution))
    add(
      o.spoiler,
      'hidden-cases',
      'Hidden cases',
      'solution',
      bullets(e.cases.filter((c) => !c.example).map((c) => `\`${c.call}\` → \`${c.expect}\``)),
    )
  }
  add(o.spoiler, 'hints', 'Hints', 'hint', bullets(e.hints))
  add(o.spoiler, 'explanation', 'Explanation', 'solution', e.explanation)
  add(
    o.spoiler,
    'negatives',
    'Known wrong solutions',
    'solution',
    (e.negatives ?? []).map((n) => `${n.mistake}:\n${code(e.kind, n.code)}`).join('\n\n'),
  )
  return o
}

function segmentText(s: Segment): { kind: SectionKind; text: string } {
  const practice = (item: { kind: CatalogueKind; id: string }) => `Practice: ${link(item.kind, item.id)}`
  switch (s.type) {
    case 'prerequisites':
      return { kind: 'statement', text: bullets(s.concepts.map((c) => link('concept', c))) }
    case 'diagnostic':
      return { kind: 'statement', text: bullets(s.items.map((i) => link(i.kind, i.id))) }
    case 'explanation': {
      const depths = (['refresher', 'foundational', 'mechanism', 'production'] as const).flatMap((d) =>
        s.depths[d] ? [`### ${d}\n\n${s.depths[d]}`] : [],
      )
      return {
        kind: 'teaching',
        text: join(
          ...depths,
          s.simplifications?.length ? `Simplifications:\n${bullets(s.simplifications)}` : undefined,
        ),
      }
    }
    case 'diagram':
      return { kind: 'teaching', text: join(s.purpose, exhibitText(s.exhibit), s.alt) }
    case 'worked-example':
      return {
        kind: 'worked-example',
        text: join(
          s.problem,
          `Assumptions:\n${bullets(s.assumptions)}`,
          s.steps
            .map((st, i) =>
              join(`${i + 1}. ${st.text}`, `Why: ${st.why}`, st.state, st.code && code(st.code.language, st.code.code)),
            )
            .join('\n\n'),
          `Result: ${s.result}`,
          `A tempting wrong approach: ${s.incorrectApproach.approach}\n\nWhy it fails: ${s.incorrectApproach.whyItFails}`,
          s.next && practice(s.next),
        ),
      }
    case 'guided':
      return { kind: 'teaching', text: join(practice(s.item), s.support) }
    case 'recall':
    case 'application':
      return { kind: 'statement', text: practice(s.item) }
    case 'transfer':
      return { kind: 'statement', text: join(practice(s.item), s.shift) }
    case 'summary':
      return { kind: 'teaching', text: bullets(s.points) }
  }
}

function lessonSections(l: Lesson, content: Index): Out {
  const o = out()
  add(
    o.public,
    'objectives',
    'Objectives',
    'statement',
    bullets(
      l.objectives.map((x) => {
        const obj = content.knowledgeById.get(x.concept)?.objectives.find((y) => y.id === x.objective)
        return `${x.concept}/${x.objective}${obj ? ` (level ${obj.level}): ${obj.text}` : ''}`
      }),
    ),
  )
  add(
    o.public,
    'outline',
    'Segments',
    'outline',
    bullets(l.segments.map((s) => `\`segment.${s.id}\` (${s.type}) ${s.title}`)),
  )
  for (const s of l.segments) {
    const { kind, text } = segmentText(s)
    add(o.public, `segment.${s.id}`, s.title, kind, text)
  }
  return o
}

function projectSections(p: Project): Out {
  const o = out()
  const statements = (list: readonly { id: string; text: string }[]) => bullets(list.map((s) => `(${s.id}) ${s.text}`))
  add(o.public, 'summary', 'Summary', 'statement', join(p.summary, p.purpose))
  add(
    o.public,
    'requirements',
    'Requirements',
    'statement',
    join(
      `Functional:\n${statements(p.requirements.functional)}`,
      p.requirements.nonFunctional.length > 0 && `Non-functional:\n${statements(p.requirements.nonFunctional)}`,
      p.requirements.exclusions.length > 0 && `Out of scope:\n${bullets(p.requirements.exclusions)}`,
      p.invariants.length > 0 && `Invariants:\n${statements(p.invariants)}`,
      p.assumptions.length > 0 && `Assumptions:\n${bullets(p.assumptions)}`,
    ),
  )
  add(
    o.public,
    'stages',
    'Stages',
    'outline',
    bullets(p.stages.map((s) => `${link('project', `${p.id}/${s.id}`)} ${s.title}`)),
  )
  add(
    o.spoiler,
    'interview',
    'Interview rehearsal',
    'model-answer',
    p.interview.map((i) => `${i.prompt}\n${bullets(i.considerations)}`).join('\n\n'),
  )
  add(
    o.spoiler,
    'discussion',
    'Engineering discussion',
    'reference',
    p.discussion.map((d) => `**${d.topic}**: ${d.points}`).join('\n\n'),
  )
  add(o.spoiler, 'incorrect', 'Known incorrect implementations', 'solution', bullets(p.incorrect.map((i) => i.mistake)))
  return o
}

function stageSections(p: Project, s: ProjectStage): Out {
  const o = out()
  add(o.public, 'goal', 'Goal', 'statement', s.goal)
  add(o.public, 'tasks', 'Tasks', 'statement', bullets(s.tasks.map((t) => `(${t.id}) ${t.text}`)))
  add(o.public, 'deliverables', 'Deliverables', 'statement', bullets(s.deliverables))
  add(
    o.public,
    'acceptance',
    'Acceptance criteria',
    'statement',
    bullets(
      s.acceptance.flatMap((id) => {
        const c = p.acceptance.find((a) => a.id === id)
        return c ? [`(${c.id}) ${c.text} Expected: ${c.expected}`] : []
      }),
    ),
  )
  add(o.public, 'completion', 'Completion', 'statement', s.completion)
  add(o.spoiler, 'hints', 'Hints', 'hint', bullets(s.hints.map((h) => h.text)))
  add(o.spoiler, 'guidance', 'Guidance', 'worked-example', s.guidance)
  add(o.spoiler, 'mistakes', 'Common mistakes', 'rationale', bullets(s.mistakes))
  return o
}

function designSections(d: CatalogueContent['designs'][number]): Out {
  const o = out()
  add(o.public, 'summary', 'Summary', 'statement', d.summary)
  for (const key of SECTION_KEYS) {
    const s = d.sections[key]
    add(o.public, `section.${key}`, key, 'statement', join(s.brief, s.prompts.length > 0 && bullets(s.prompts)))
  }
  add(
    o.public,
    'capacity-givens',
    'Capacity givens',
    'statement',
    bullets(d.capacity.givens.map((g) => `${g.label}: ${g.value}`)),
  )
  for (const key of SECTION_KEYS) {
    const s = d.sections[key]
    add(
      o.spoiler,
      `reference.${key}`,
      `${key}: reference`,
      'reference',
      join(s.reference, s.rubric.length > 0 && rubric(s.rubric)),
    )
  }
  add(
    o.spoiler,
    'capacity',
    'Capacity estimate, worked',
    'worked-example',
    d.capacity.steps.map((s) => join(s.prompt, `Expected: ${s.expected} ${s.unit}`, s.worked)).join('\n\n'),
  )
  add(
    o.spoiler,
    'variants',
    'Reference designs',
    'reference',
    d.variants.map((v) => join(`**${v.title}**`, v.whenToPrefer, v.tradeoffs)).join('\n\n'),
  )
  add(
    o.spoiler,
    'checks',
    'Structural checks',
    'rubric',
    bullets(d.checks.map((c) => `${c.title} (${c.severity}): ${c.rationale}`)),
  )
  add(
    o.spoiler,
    'injections',
    'Failure injections',
    'reference',
    d.injections
      .map((i) =>
        join(
          `**${i.kind}**: ${i.narrative}`,
          i.ask,
          `Reference: ${i.reference}`,
          rubric(i.rubric),
          `Wrong turns:\n${bullets(i.wrongTurns.map((w) => `${w.text}: ${w.why}`))}`,
          i.studio && join(i.studio.reasoning, i.studio.mitigation, i.studio.correction, i.studio.tradeoffs),
        ),
      )
      .join('\n\n'),
  )
  add(o.spoiler, 'follow-ups', 'Follow-up questions', 'follow-up', followUps(d.followUps))
  if (d.studio)
    add(
      o.spoiler,
      'studio',
      'Studio reference',
      'reference',
      join(
        `Invariants:\n${bullets(d.studio.invariants)}`,
        d.studio.workflows.map((w) => `${w.title}:\n${bullets(w.steps)}`).join('\n\n'),
        d.studio.decisions.map((x) => `**${x.topic}**: ${x.considerations}\n${rubric(x.rubric)}`).join('\n\n'),
        `Judgment:\n${rubric(d.studio.judgment)}`,
      ),
    )
  return o
}

function incidentSections(i: CatalogueContent['incidents'][number]): Out {
  const o = out()
  add(o.public, 'alert', 'Alert', 'statement', i.alert)
  add(
    o.public,
    'context',
    'Context',
    'statement',
    join(i.context.summary, `Components: ${i.context.graph.nodes.map((n) => n.label).join(', ')}.`),
  )
  // No lesson list: incidents declare no prerequisites, and lessons on the concepts an incident
  // assesses would name its cause.
  add(
    o.spoiler,
    'steps',
    'Diagnostic steps, assessed',
    'answer',
    bullets(i.steps.map((s) => `${s.label} [${s.value}]: ${s.rationale}`)),
  )
  add(
    o.spoiler,
    'hypotheses',
    'Hypotheses, assessed',
    'answer',
    bullets(i.hypotheses.map((h) => `${h.statement} [${h.verdict}]: ${h.why}`)),
  )
  add(
    o.spoiler,
    'mitigations',
    'Mitigations, assessed',
    'answer',
    bullets(i.mitigations.map((x) => `${x.text} [${x.effect}]: ${x.why}${x.consequence ? ` ${x.consequence}` : ''}`)),
  )
  add(
    o.spoiler,
    'fixes',
    'Fixes, assessed',
    'answer',
    bullets(i.fixes.map((f) => `${f.text} [${f.quality}]: ${f.why}`)),
  )
  add(o.spoiler, 'notes-rubric', 'Analysis rubric', 'rubric', rubric(i.notesRubric))
  add(
    o.spoiler,
    'debrief',
    'Debrief',
    'debrief',
    join(
      i.debrief.narrative,
      `Ideal path: ${i.debrief.idealPath.join(' → ')}`,
      ...(i.debrief.alternativePaths ?? []).map((p) => `Alternative: ${p.steps.join(' → ')}. ${p.note}`),
      `Prevention: ${i.debrief.prevention}`,
      `Interview angle: ${i.debrief.interviewAngle}`,
    ),
  )
  if (i.lab)
    add(
      o.spoiler,
      'lab',
      'Investigation reference',
      'debrief',
      join(
        `Starting hypotheses:\n${bullets(i.lab.startingHypotheses)}`,
        `Misleading evidence:\n${bullets(i.lab.misleading.map((x) => `${x.exhibit}: ${x.explanation}`))}`,
        `Recovery signals: ${i.lab.recovery.signals}`,
        `Root cause: ${i.lab.recovery.rootCause}`,
        rubric([...i.lab.rubric.evidence, ...i.lab.rubric.reasoning, ...i.lab.rubric.recovery]),
        `Postmortem: ${i.lab.postmortem.contributing}\n\n${i.lab.postmortem.detection}\n\n${i.lab.postmortem.actions}`,
      ),
    )
  if (i.leadership) {
    const l = i.leadership
    add(
      o.spoiler,
      'leadership',
      'Leadership rehearsal reference',
      'reference',
      join(
        `Decision: ${l.priorities.decision}`,
        bullets(l.priorities.options.map((x) => `${x.text}: ${x.tradeoff}`)),
        `Escalation:\n${bullets(l.escalation.map((e) => `${e.when} → ${e.to}: ${e.why}`))}`,
        l.referenceUpdates
          .map((u) =>
            join(`**${u.audience}** (${u.at})`, u.whatHappened, u.impact, u.currentState, u.actions, u.annotation),
          )
          .join('\n\n'),
        bullets(l.referenceImpact.estimates.map((e) => `${e.label}: ${e.low}–${e.high} ${e.unit}. ${e.arithmetic}`)),
      ),
    )
  }
  return o
}

function visualizerSections(v: Visualizer): Out {
  const o = out()
  add(o.public, 'summary', 'Summary', 'statement', v.summary)
  add(o.public, 'learn', 'What it teaches', 'teaching', bullets(v.learn))
  add(
    o.public,
    'assumptions',
    'Assumptions and simplifications',
    'teaching',
    bullets([...v.assumptions, ...v.simplifications]),
  )
  add(
    o.public,
    'predictions',
    'Prediction challenges',
    'statement',
    v.predictions.map((p) => `${p.prompt}\n${labels(p.options).list}`).join('\n\n'),
  )
  add(
    o.spoiler,
    'prediction-answers',
    'Prediction answers',
    'answer',
    bullets(v.predictions.map((p) => `${p.prompt.slice(0, 80)}: (${labels(p.options).of(p.answer)}) ${p.explanation}`)),
  )
  add(o.public, 'checks', 'Independent checks', 'statement', bullets(v.checks.map((id) => link('question', id))))
  return o
}

function otherSections(kind: CatalogueEntryKind, id: string, content: Index): Out | undefined {
  const o = out()
  switch (kind) {
    case 'concept': {
      const c = content.knowledgeById.get(id)
      if (!c) return undefined
      add(o.public, 'summary', 'Summary', 'statement', c.summary)
      add(
        o.public,
        'objectives',
        'Objectives',
        'statement',
        bullets(c.objectives.map((x) => `${c.id}/${x.id} (level ${x.level}, ${x.relevance}): ${x.text}`)),
      )
      add(
        o.public,
        'prerequisites',
        'Prerequisites',
        'statement',
        bullets(c.prerequisites.map((p) => link('concept', p))),
      )
      add(o.public, 'related', 'Related concepts', 'statement', bullets(c.related.map((p) => link('concept', p))))
      add(o.public, 'resources', 'Resources', 'statement', bullets(c.resources.map((r) => link(r.kind, r.id))))
      return o
    }
    case 'primer': {
      const p = content.primerById.get(id)
      if (!p) return undefined
      add(o.public, 'summary', 'Summary', 'teaching', p.summary)
      add(o.public, 'key-points', 'Key points', 'teaching', bullets(p.keyPoints))
      add(o.public, 'pitfalls', 'Pitfalls', 'teaching', bullets(p.pitfalls))
      add(o.public, 'interview-angle', 'Interview angle', 'teaching', p.interviewAngle)
      return o
    }
    case 'flashcard': {
      const f = content.cardById.get(id)
      if (!f) return undefined
      add(o.public, 'front', 'Front', 'statement', f.front)
      add(o.spoiler, 'back', 'Back', 'answer', f.back)
      return o
    }
    case 'path': {
      const p = content.pathById.get(id)
      if (!p) return undefined
      add(o.public, 'goal', 'Goal', 'statement', join(p.goal, `Audience: ${p.audience}`))
      add(o.public, 'steps', 'Steps', 'outline', bullets(p.steps.map((s) => `${link(s.kind, s.ref)}: ${s.why}`)))
      return o
    }
    case 'specialization': {
      const s = content.specializationById.get(id)
      if (!s) return undefined
      add(o.public, 'summary', 'Summary', 'statement', join(s.summary, `Audience: ${s.audience}`))
      add(o.public, 'objectives', 'Objectives', 'statement', bullets(s.objectives))
      add(o.public, 'foundations', 'Foundations', 'statement', bullets(s.foundations.map((c) => link('concept', c))))
      add(
        o.public,
        'stages',
        'Stages',
        'outline',
        s.stages
          .map((st) =>
            join(
              `**${st.title}** (${st.id}): ${st.summary}`,
              bullets([
                ...st.concepts.map((c) => link('concept', c)),
                ...st.steps.map((x) => `${link(x.kind, x.ref)}: ${x.why}`),
              ]),
            ),
          )
          .join('\n\n'),
      )
      add(o.public, 'boundaries', 'Boundaries', 'statement', bullets(s.boundaries))
      return o
    }
    case 'comparison': {
      const c = content.comparisonById.get(id)
      if (!c) return undefined
      add(o.public, 'purpose', 'Shared purpose', 'teaching', join(c.sharedPurpose, c.confusion))
      add(
        o.public,
        'options',
        'Options',
        'teaching',
        c.options
          .map((x) =>
            join(
              `**${x.label}**`,
              x.mechanism,
              `Assumes: ${x.assumes}`,
              `Good for: ${x.goodFor}`,
              `Limits: ${x.limits}`,
              `Fails by: ${x.failsBy}`,
            ),
          )
          .join('\n\n'),
      )
      add(
        o.public,
        'decision',
        'Decision guide',
        'teaching',
        bullets(c.decision.map((d) => `${d.when}: prefer ${d.prefer}, because ${d.because}`)),
      )
      return o
    }
    default:
      return undefined
  }
}

// ---------------------------------------------------------------------------
// Lookup and bounds
// ---------------------------------------------------------------------------

type Index = CatalogueContent & {
  knowledgeById: Map<string, CatalogueContent['knowledge'][number]>
  primerById: Map<string, CatalogueContent['primers'][number]>
  cardById: Map<string, CatalogueContent['concepts'][number]>
  pathById: Map<string, CatalogueContent['paths'][number]>
  specializationById: Map<string, CatalogueContent['specializations'][number]>
  comparisonById: Map<string, CatalogueContent['comparisons'][number]>
  questionById: Map<string, Question>
  exerciseById: Map<string, Exercise>
  lessonById: Map<string, Lesson>
  projectById: Map<string, Project>
  designById: Map<string, CatalogueContent['designs'][number]>
  incidentById: Map<string, CatalogueContent['incidents'][number]>
  visualizerById: Map<string, Visualizer>
}
const indexes = new WeakMap<CatalogueContent, Index>()
function indexOf(content: CatalogueContent): Index {
  let index = indexes.get(content)
  if (!index) {
    const by = <T>(list: readonly T[], key: (x: T) => string) => new Map(list.map((x) => [key(x), x]))
    index = {
      ...content,
      knowledgeById: by(content.knowledge, (x) => x.id),
      primerById: by(content.primers, (x) => `${x.module}/${x.subtopic}`),
      cardById: by(content.concepts, (x) => x.id),
      pathById: by(content.paths, (x) => x.id),
      specializationById: by(content.specializations, (x) => x.id),
      comparisonById: by(content.comparisons, (x) => x.id),
      questionById: by(content.questions, (x) => x.id),
      exerciseById: by(content.exercises, (x) => x.id),
      lessonById: by(content.lessons, (x) => x.id),
      projectById: by(content.projects, (x) => x.id),
      designById: by(content.designs, (x) => x.id),
      incidentById: by(content.incidents, (x) => x.id),
      visualizerById: by(content.visualizers, (x) => x.id),
    }
    indexes.set(content, index)
  }
  return index
}

const notFound = (ref: string, why = 'No such resource in this curriculum version.'): NotFound => ({
  status: 'not-found',
  ref,
  message: why,
})

/** Every section of a resource, complete (unbounded). The build emits these; callers should use `resourceSections`. */
export function rawSections(content: CatalogueContent, ref: string): ResourceSections | NotFound {
  const parsed = parseRef(ref)
  if (!parsed) return notFound(ref, 'A ref is `kind:id`.')
  const { kind, id } = parsed
  const index = indexOf(content)
  let o: Out | undefined
  switch (kind) {
    case 'question': {
      const q = index.questionById.get(id)
      o = q && questionSections(q)
      break
    }
    case 'exercise': {
      const e = index.exerciseById.get(id)
      o = e && exerciseSections(e)
      break
    }
    case 'lesson': {
      const l = index.lessonById.get(id)
      o = l && lessonSections(l, index)
      break
    }
    case 'project': {
      const [projectId = '', stageId] = id.split('/')
      const p = index.projectById.get(projectId)
      if (p && !stageId) o = projectSections(p)
      const s = stageId ? p?.stages.find((x) => x.id === stageId) : undefined
      if (p && s) o = stageSections(p, s)
      break
    }
    case 'design': {
      const d = index.designById.get(id)
      o = d && designSections(d)
      break
    }
    case 'incident': {
      const i = index.incidentById.get(id)
      o = i && incidentSections(i)
      break
    }
    case 'visualizer': {
      const v = index.visualizerById.get(id)
      o = v && visualizerSections(v)
      break
    }
    default:
      o = otherSections(kind as CatalogueEntryKind, id, index)
  }
  return o ? { ref, ...o } : notFound(ref)
}

export interface SectionOptions {
  /** Only this section, from `offset`. */
  section?: string
  offset?: number
  /** Characters per section, at most SECTION_MAX_CHARS. */
  maxChars?: number
  /**
   * Spoiler text is returned only with this flag and a `section` naming one spoiler section.
   * Otherwise spoiler sections are stubs: id, title, kind and length.
   */
  includeSpoilers?: boolean
}

const stub = (s: Section): SectionStub => ({
  id: s.id,
  title: s.title,
  kind: s.kind,
  length: s.text.length,
  withheld: true,
})

function slice(s: Section, offset: number, max: number): Section {
  const text = s.text.slice(offset, offset + max)
  const end = offset + text.length
  if (offset === 0 && end >= s.text.length) return s
  return {
    ...s,
    text,
    offset,
    length: s.text.length,
    truncated: end < s.text.length,
    ...(end < s.text.length ? { nextOffset: end } : {}),
  }
}

/** Bounds sections: each to `maxChars`, each array to SECTIONS_TOTAL_CHARS (later sections become stubs). */
export function boundSections(
  all: ResourceSections,
  options: SectionOptions = {},
): BoundedSections | NotFound | InvalidQuery {
  for (const key of ['maxChars', 'offset'] as const) {
    const value = options[key]
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value)))
      return { status: 'invalid-query', message: `${key} must be a finite number.` }
  }
  const max = Math.min(SECTION_MAX_CHARS, Math.max(1, Math.floor(options.maxChars ?? SECTION_MAX_CHARS)))
  if (options.section !== undefined) {
    const inPublic = all.public.find((s) => s.id === options.section)
    const inSpoiler = all.spoiler.find((s) => s.id === options.section)
    const found = inPublic ?? inSpoiler
    if (!found) return notFound(`${all.ref}#${options.section}`, 'No such section in this resource.')
    if (!inPublic && !options.includeSpoilers) return { ref: all.ref, public: [], spoiler: [stub(found)] }
    const part = slice(found, Math.max(0, Math.floor(options.offset ?? 0)), max)
    return { ref: all.ref, public: inPublic ? [part] : [], spoiler: inPublic ? [] : [part] }
  }
  const bound = (list: Section[]) => {
    let used = 0
    return list.map((s) => {
      if (used >= SECTIONS_TOTAL_CHARS)
        return { ...s, text: '', offset: 0, length: s.text.length, truncated: true, nextOffset: 0 }
      const part = slice(s, 0, Math.min(max, SECTIONS_TOTAL_CHARS - used))
      used += part.text.length
      return part
    })
  }
  return { ref: all.ref, public: bound(all.public), spoiler: all.spoiler.map(stub) }
}

/**
 * The sections of a resource, bounded, with spoiler sections as stubs unless one is asked for by
 * id with `includeSpoilers`. Unknown refs give a `not-found` result.
 */
export function resourceSections(
  content: CatalogueContent,
  ref: string,
  options: SectionOptions = {},
): BoundedSections | NotFound | InvalidQuery {
  const all = rawSections(content, ref)
  return 'status' in all ? all : boundSections(all, options)
}
