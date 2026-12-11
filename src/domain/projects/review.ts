/**
 * The engineering review workbench (Part 6, P6.10): structured experiment records, the review
 * rubric, interview defence, decision records as Markdown, the portfolio checklist and the
 * review request for an external assistant. Pure data and functions.
 *
 * Nothing here grades. The rubric explains what each dimension asks; it has no score and no
 * levels to add up. Experiment records hold what the learner reports, and a comparison of
 * predicted and measured values is arithmetic on two reported numbers, never a verification.
 */
import type { Project, ReviewDimension } from '@/domain/content/project'
import { DECISION_FIELDS, type DecisionField } from '@/domain/studio/decisions'
import type { DecisionRecord, ProjectObservation, ProjectWorkspace } from '@/domain/types'

export interface FieldDef {
  id: string
  label: string
  hint: string
}

/**
 * Performance experiments: the context a number needs before anyone can compare it. The
 * predicted and measured values themselves are the observation's `expected` and `observed`
 * texts and its optional metric rows.
 */
export const PERFORMANCE_FIELDS: readonly FieldDef[] = [
  { id: 'workload', label: 'Workload', hint: 'What was sent: operations, mix of reads and writes, rate or concurrency, key distribution.' },
  { id: 'dataset', label: 'Dataset', hint: 'Rows, keys or messages present before the run, and their sizes.' },
  { id: 'hardware', label: 'Hardware', hint: 'CPU model and cores, memory, disk type. A laptop on battery is a different machine.' },
  { id: 'os', label: 'Operating system', hint: 'Including whether services ran in containers, a virtual machine or WSL.' },
  { id: 'toolchain', label: 'Toolchain versions', hint: 'JDK or Python, frameworks, database and broker versions.' },
  { id: 'configuration', label: 'Configuration', hint: 'Pool sizes, heap, partitions, batch sizes: anything you changed from the defaults.' },
  { id: 'warmup', label: 'Warm-up', hint: 'How long or how many operations ran before measuring, and why that was enough.' },
  { id: 'duration', label: 'Measurement duration', hint: 'How long the measured part ran, and how many times you repeated it.' },
  { id: 'throughput', label: 'Throughput', hint: 'Operations per second sustained, with the unit.' },
  { id: 'latency', label: 'Latency', hint: 'Percentiles (p50, p99, maximum), measured where: client side or inside the service.' },
  { id: 'errors', label: 'Error rate', hint: 'Failed, rejected or timed-out operations, and how they were counted.' },
  { id: 'resources', label: 'Resource utilization', hint: 'CPU, memory, connections, disk or network at the measured load.' },
  { id: 'limitations', label: 'Observed limitations', hint: 'What makes the number unrepresentative: noise, a shared machine, a load generator on the same host.' },
]

/** What kind of measurement it was. They answer different questions and do not compare directly. */
export const MEASUREMENT_SCOPES = {
  microbenchmark: {
    label: 'Microbenchmark',
    text: 'One operation in isolation, in one process (JMH, timeit). Shows the cost of a code path; says nothing about a service under load, where queues, I/O and contention dominate.',
  },
  'load-test': {
    label: 'Integration load test',
    text: 'The running system with its real dependencies under generated load on your machine. Shows where it saturates and how latency grows; the numbers belong to your hardware and your load generator.',
  },
  production: {
    label: 'Production workload measurement',
    text: 'Real traffic on real infrastructure. Only this answers capacity questions for a real service; a local project has none, so treat any estimate of production numbers as a prediction.',
  },
} as const
export type MeasurementScope = keyof typeof MEASUREMENT_SCOPES

/**
 * Failure experiments, after the Incident Lab's reasoning and postmortem: the state before,
 * the hypothesis, a bounded failure, what was expected and seen, and recovery in two parts:
 * the application running again, and the business invariants holding again.
 */
export const FAILURE_FIELDS: readonly FieldDef[] = [
  { id: 'initial', label: 'Initial system state', hint: 'What was running, with which data, and what was true before you started.' },
  { id: 'hypothesis', label: 'Hypothesis', hint: 'What you believed would happen, and why.' },
  { id: 'failure', label: 'Failure introduced', hint: 'Exactly what you did: stopped a container, killed a process, added latency.' },
  { id: 'bound', label: 'Bound', hint: 'Its limits: local services only, for how long, how many times. An unbounded failure is not an experiment.' },
  { id: 'evidence', label: 'Evidence', hint: 'Log lines, metrics, query results or test output you looked at. Summarize; do not paste secrets.' },
  { id: 'mitigation', label: 'Mitigation', hint: 'What limited the damage while the failure lasted, by design or by your action.' },
  { id: 'recovery', label: 'Application recovery', hint: 'How you checked that the processes run and serve again: health, lag drained, errors stopped.' },
  { id: 'invariants', label: 'Business invariants restored', hint: 'How you checked the data: nothing lost or duplicated, counters match, no booking without payment. Running again is not the same as correct again.' },
  { id: 'unresolved', label: 'Unresolved problems', hint: 'What the experiment showed that you have not fixed.' },
  { id: 'improvements', label: 'Suggested improvements', hint: 'What you would change, and what it would cost.' },
]

/** Fields a failure experiment cannot be saved without: the failure and its bound. */
export const REQUIRED_FAILURE_FIELDS = ['failure', 'bound'] as const

export function fieldsFor(kind: ProjectObservation['kind']): readonly FieldDef[] {
  return kind === 'performance' ? PERFORMANCE_FIELDS : FAILURE_FIELDS
}

/** The structured fields still empty: shown to the learner as what the record does not say yet. */
export function missingFields(o: Pick<ProjectObservation, 'kind' | 'details'>): FieldDef[] {
  return fieldsFor(o.kind).filter((f) => !o.details?.[f.id]?.trim())
}

export interface MetricComparison {
  name: string
  unit: string
  predicted: number
  measured: number
  /** measured / predicted; undefined when the prediction is zero. */
  ratio: number | undefined
  /** (measured − predicted) / predicted, as a percentage. */
  differencePercent: number | undefined
}

/** Arithmetic on two reported numbers. Says how far the prediction was off; judges nothing. */
export function compareMetrics(metrics: NonNullable<ProjectObservation['metrics']>): MetricComparison[] {
  return metrics.flatMap((m) => {
    if (m.predicted === undefined || m.measured === undefined) return []
    const ratio = m.predicted === 0 ? undefined : m.measured / m.predicted
    return [{ name: m.name, unit: m.unit, predicted: m.predicted, measured: m.measured, ratio, differencePercent: ratio === undefined ? undefined : (ratio - 1) * 100 }]
  })
}

export const FINDING_KINDS = {
  strength: { label: 'Demonstrated strength', text: 'Something the code does well, with where it shows.' },
  concern: { label: 'Unresolved concern', text: 'A risk or defect, with its severity.' },
  improvement: { label: 'Recommended improvement', text: 'A change worth making, with what it would cost.' },
} as const
export type FindingKind = keyof typeof FINDING_KINDS

/** Findings recorded before P6.10 have no kind; they were concerns. */
export const findingKind = (f: { kind?: FindingKind }): FindingKind => f.kind ?? 'concern'

export interface RubricEntry {
  label: string
  /** The question the dimension asks. */
  asks: string
  /** What a reviewer would accept as showing it. */
  shows: readonly string[]
  /** Common gaps. */
  gaps: readonly string[]
}

/**
 * The review rubric. A project selects the dimensions that apply to it (`selfReview`); a
 * foundational project is not reviewed for distributed-system concerns it does not have.
 * There are no levels and no score.
 */
export const RUBRIC: Record<ReviewDimension, RubricEntry> = {
  correctness: {
    label: 'Functional correctness',
    asks: 'Does it do what the requirements say, for every input the requirements allow?',
    shows: ['Each requirement maps to a test that would fail without it.', 'Edge cases (empty, full, boundary values) are handled deliberately.'],
    gaps: ['Behaviour only checked on the happy path.', 'A requirement satisfied by accident, with no test that pins it.'],
  },
  invariants: {
    label: 'Invariant preservation',
    asks: 'Which statements must always be true, and what guarantees each one, including after an error?',
    shows: ['Each invariant is written down with the mechanism that enforces it (a constraint, a lock, a transaction).', 'A test or check that would detect a violation.'],
    gaps: ['Invariants enforced only by the order of calls.', 'An exception path that leaves state half-changed.'],
  },
  'error-handling': {
    label: 'Error handling',
    asks: 'For each failure, does the caller learn what happened and whether retrying can help?',
    shows: ['Errors are classified (invalid input, conflict, transient, fatal) and handled per class.', 'Nothing internal leaks into a response or a log line meant for users.'],
    gaps: ['Catch-all handlers that hide the cause.', 'Retries on errors that can never succeed.'],
  },
  testing: {
    label: 'Testing quality',
    asks: 'Would the tests catch the mistakes that matter, and do they say why when they fail?',
    shows: ['Tests named after behaviour, each failing for one reason.', 'Failures and interleavings forced at exact points rather than hoped for with sleeps.'],
    gaps: ['Tests that pass against a known incorrect implementation.', 'Timing-dependent tests that are flaky or slow.'],
  },
  readability: {
    label: 'Code readability',
    asks: 'Could another engineer change this code safely after one reading?',
    shows: ['Names that say what a value means, not how it is computed.', 'Comments that explain why, where the reason is not obvious.'],
    gaps: ['Clever compression that needs a diagram to follow.', 'Comments that restate the code or have gone stale.'],
  },
  modularity: {
    label: 'Modularity',
    asks: 'Are responsibilities separated where they change for different reasons, and only there?',
    shows: ['Dependencies point one way; the domain does not know about transport or storage details.', 'Each abstraction has a reason to exist now.'],
    gaps: ['An interface with one implementation and no second use in sight.', 'One class that knows the HTTP layer, the SQL and the business rule.'],
  },
  dependencies: {
    label: 'Dependency management',
    asks: 'Is every library needed, pinned and understood?',
    shows: ['Versions pinned and reproducible.', 'Each dependency justified; nothing pulled in for one helper.'],
    gaps: ['Unpinned or floating versions.', 'A framework added where twenty lines would do.'],
  },
  security: {
    label: 'Security',
    asks: 'What can an untrusted input or a misconfiguration make this code do?',
    shows: ['Input validated at the boundary; queries parameterized.', 'No secrets in code, logs or test data.'],
    gaps: ['Trusting identifiers or sizes from the request.', 'Error responses that reveal internals.'],
  },
  performance: {
    label: 'Performance reasoning',
    asks: 'What limits throughput and latency, and is that limit stated and measured?',
    shows: ['A prediction made before measuring, and an explanation of the difference.', 'Complexity and round trips known for the main paths.'],
    gaps: ['Optimization without a measurement.', 'A benchmark number reported without its workload and machine.'],
  },
  concurrency: {
    label: 'Concurrency reasoning',
    asks: 'Which operations can interleave, and what makes each critical section atomic?',
    shows: ['What each lock or transaction protects is stated.', 'Races forced in tests, not only hoped for.'],
    gaps: ['Check-then-act across two operations.', 'Shared state read outside the lock that guards it.'],
  },
  reliability: {
    label: 'Reliability',
    asks: 'What happens while a dependency is slow, down or restarting, and after it comes back?',
    shows: ['Timeouts and retry limits on every remote call.', 'A failure experiment with application recovery and invariants checked separately.'],
    gaps: ['Infinite waits or unbounded retries.', 'Recovery checked only by "it runs again".'],
  },
  observability: {
    label: 'Observability',
    asks: 'Could an operator tell what the system is doing, and why, without a debugger?',
    shows: ['A few metrics with one unit and one definition each.', 'Log lines that identify the request or message they concern.'],
    gaps: ['Metrics nobody could act on.', 'Errors logged without the identifier needed to find them.'],
  },
  documentation: {
    label: 'Documentation',
    asks: 'Can someone set it up, run it and understand its guarantees from the repository alone?',
    shows: ['A README with setup, run and test commands that work as written.', 'Guarantees, non-guarantees and limitations stated.'],
    gaps: ['Setup steps that only work on the author\'s machine.', 'Behaviour that is only documented in the code.'],
  },
  architecture: {
    label: 'Architectural judgment',
    asks: 'Is the structure proportionate to the problem, and are its trade-offs recorded?',
    shows: ['Decisions recorded with the alternatives and the conditions for revisiting them.', 'Complexity added only where a requirement needs it.'],
    gaps: ['Patterns or infrastructure added for their own sake.', 'A decision whose reasons nobody wrote down.'],
  },
}

/** Principles shown with the rubric. */
export const RUBRIC_PRINCIPLES: readonly string[] = [
  'There is no overall score. The result of a review is its findings and what you did about them.',
  'More patterns, libraries or infrastructure do not make a better result. A smaller design that meets the requirements is usually the stronger one.',
  'Only the dimensions this project selects apply. A foundational project is not reviewed for distributed-system concerns it does not have.',
]

/** Interview defence: the questions every project defence covers, before the project's own. */
export const DEFENCE_PROMPTS: readonly { id: string; prompt: string }[] = [
  { id: 'defence-built', prompt: 'What did you build, in two minutes, for an engineer who has not seen it?' },
  { id: 'defence-design', prompt: 'Why did you choose this design?' },
  { id: 'defence-alternatives', prompt: 'Which alternatives did you consider, and why did you reject them?' },
  { id: 'defence-invariants', prompt: 'Which invariants mattered most, and what enforces each one?' },
  { id: 'defence-failures', prompt: 'Which failures did you encounter or provoke, and what did they teach you?' },
  { id: 'defence-testing', prompt: 'How did you establish that it is correct? What would your tests miss?' },
  { id: 'defence-tradeoffs', prompt: 'Which trade-offs remain, and when would you revisit them?' },
  { id: 'defence-scale', prompt: 'What would change at ten or a hundred times the load or data?' },
  { id: 'defence-production', prompt: 'What would you do differently before running this in production?' },
]

/** The optional portfolio checklist. Ticking an item records the learner's own judgment only. */
export const PORTFOLIO_ITEMS: readonly FieldDef[] = [
  { id: 'readme', label: 'Clear README', hint: 'What it is, why it exists and what it deliberately leaves out, on the first screen.' },
  { id: 'setup', label: 'Reproducible setup', hint: 'Exact toolchain versions and commands that work on a clean machine.' },
  { id: 'scope', label: 'Project scope', hint: 'The requirements you implemented and the ones you did not.' },
  { id: 'architecture', label: 'Architecture', hint: 'One diagram or a short description of the parts and how they talk.' },
  { id: 'api', label: 'API documentation', hint: 'Endpoints, messages or the public interface, with examples. Not applicable to every project.' },
  { id: 'tests', label: 'Automated tests', hint: 'How to run them and what they establish.' },
  { id: 'data-model', label: 'Data model', hint: 'Tables or structures, keys and constraints, and why.' },
  { id: 'adrs', label: 'Decision records', hint: 'The important decisions, in docs/adr/ or similar.' },
  { id: 'performance', label: 'Performance observations', hint: 'What you measured, how, on what, and what limits it.' },
  { id: 'failures', label: 'Failure experiments', hint: 'What you broke, what happened and how you checked recovery.' },
  { id: 'security', label: 'Security assumptions', hint: 'What is trusted, what is validated, and what is out of scope.' },
  { id: 'limitations', label: 'Limitations', hint: 'Why it is a learning project and not production software.' },
  { id: 'license', label: 'License', hint: 'Your licence for your code, the starter\'s MIT LICENSE if you kept its code, and the attribution its CC BY-NC-SA Markdown requires if you kept that.' },
  { id: 'demo', label: 'Demonstration instructions', hint: 'How someone can see it work in five minutes.' },
]

const DECISION_LABEL: Record<DecisionField, string> = {
  context: 'Context',
  problem: 'Problem',
  constraints: 'Constraints',
  chosen: 'Decision',
  alternatives: 'Alternatives considered',
  reasoning: 'Reasoning',
  consequences: 'Consequences',
  risks: 'Risks',
  openQuestions: 'Open questions',
  revisitWhen: 'Revisit when',
}

/** A blank ADR for the learner's own repository, with the same fields as the Academy's records. */
export function adrTemplate(projectTitle: string): string {
  const out = [
    '# ADR-NNNN: <short title of the decision>',
    '',
    '- Status: proposed | accepted | superseded by ADR-NNNN',
    '- Date: YYYY-MM-DD',
    `- Project: ${projectTitle}`,
    '',
  ]
  const prompts: Record<DecisionField, string> = {
    context: 'The situation and forces at play. What is true today?',
    problem: 'The question this decision answers, in one or two sentences.',
    constraints: 'What any solution must respect: requirements, invariants, deadlines, skills, budget.',
    chosen: 'The approach selected, stated so that someone could implement it.',
    alternatives: 'The other options considered, each with why it was not chosen.',
    reasoning: 'Why the chosen approach wins under these constraints.',
    consequences: 'What becomes easier and what becomes harder, including operations.',
    risks: 'What could go wrong with this choice, and how you would notice.',
    openQuestions: 'What is not yet known and would change the decision.',
    revisitWhen: 'The conditions under which this decision should be reconsidered.',
  }
  for (const f of DECISION_FIELDS) out.push(`## ${DECISION_LABEL[f]}`, '', `<!-- ${prompts[f]} -->`, '')
  out.push('---', '', 'A superseded record is kept, not deleted: mark it superseded and link the record that replaces it.', '')
  return out.join('\n')
}

const indent = (text: string) => text.trim().replace(/\r?\n/g, '\n  ')

/**
 * The learner's project decision records as Markdown, superseded ones included and marked.
 * These are learning notes; the learner's repository stays authoritative for the implementation.
 */
export function decisionsMarkdown(projectTitle: string, decisions: readonly DecisionRecord[], exportedAt: Date): string {
  const out = [
    `# Decision records: ${projectTitle}`,
    '',
    `Exported from the Senior Backend Academy on ${exportedAt.toISOString().slice(0, 10)}. These are learning notes recorded in the Academy; the decision records in your own repository are authoritative for your implementation.`,
  ]
  decisions.forEach((d, i) => {
    const replaced = decisions.find((x) => x.id === d.supersedes)
    const replacedBy = decisions.find((x) => x.supersedes === d.id)
    out.push('', `## ${i + 1}. ${d.title}`, '', `- Status: ${d.status}${replacedBy ? ` (superseded by “${replacedBy.title}”)` : ''}`)
    if (replaced) out.push(`- Replaces: “${replaced.title}”`)
    out.push(`- Recorded: ${new Date(d.createdAt).toISOString().slice(0, 10)}`, '')
    for (const f of DECISION_FIELDS) if (d[f].trim()) out.push(`- **${DECISION_LABEL[f]}:** ${indent(d[f])}`)
  })
  if (!decisions.length) out.push('', 'No decisions recorded yet.')
  return out.join('\n') + '\n'
}

/** What the learner chooses to put into a review request. Nothing is included by default except the specification. */
export interface ReviewSelection {
  interview: boolean
  decisions: boolean
  observations: boolean
  findings: boolean
}

export const REVIEW_REQUEST_WARNING =
  'Include only your own learning notes. Do not paste credentials, access tokens, employer code, private repository contents or personal data into an AI assistant.'

/**
 * A review request for the learner to paste into an external AI assistant, in the Academy's
 * existing Copy for AI review form: the specification, the rubric and the learner's selected
 * notes. The Academy sends nothing; the learner copies it.
 */
export function projectReviewPrompt(project: Project, ws: ProjectWorkspace | undefined, include: ReviewSelection): string {
  const out: string[] = []
  const line = (s = '') => out.push(s)
  line('You are a senior backend engineer reviewing a learning project. Be specific and honest; do not award a score.')
  line('Point out what the notes show well, what is wrong or missing, and which questions an interviewer would ask next.')
  line('You cannot see the code: judge the reasoning in the notes, and say where the code would have to be read to decide.')
  line()
  line(`# Project: ${project.title}`)
  line()
  line(project.summary.trim())
  line()
  line('## Functional requirements')
  for (const r of project.requirements.functional) line(`- ${r.text}`)
  if (project.requirements.nonFunctional.length) {
    line()
    line('## Non-functional requirements')
    for (const r of project.requirements.nonFunctional) line(`- ${r.text}`)
  }
  if (project.invariants.length) {
    line()
    line('## Invariants')
    for (const r of project.invariants) line(`- ${r.text}`)
  }
  line()
  line('## Review dimensions (no score)')
  for (const r of project.selfReview) line(`- ${RUBRIC[r.dimension].label}: ${RUBRIC[r.dimension].asks} ${r.prompts.join(' ')}`)
  const defence = [...DEFENCE_PROMPTS, ...project.interview.map((q) => ({ id: q.id, prompt: q.prompt }))]
  if (ws && include.interview) {
    const answered = defence.filter((q) => ws.interview[q.id]?.trim())
    if (answered.length) {
      line()
      line('## My interview answers')
      for (const q of answered) {
        line()
        line(`### ${q.prompt}`)
        line()
        line(ws.interview[q.id]!.trim())
      }
    }
  }
  if (ws && include.decisions && ws.decisions.length) {
    line()
    line('## My decision records')
    for (const d of ws.decisions) {
      line()
      line(`### ${d.title} (${d.status})`)
      for (const f of DECISION_FIELDS) if (d[f].trim()) line(`- ${DECISION_LABEL[f]}: ${indent(d[f])}`)
    }
  }
  if (ws && include.observations && ws.observations.length) {
    line()
    line('## My experiment records (self-reported, not independently measured)')
    for (const o of ws.observations) {
      line()
      line(`### ${o.kind === 'failure' ? 'Failure' : 'Performance'} experiment: ${o.title}`)
      if (o.scope) line(`- Measurement kind: ${MEASUREMENT_SCOPES[o.scope].label}`)
      for (const f of fieldsFor(o.kind)) if (o.details?.[f.id]?.trim()) line(`- ${f.label}: ${indent(o.details[f.id]!)}`)
      if (o.expected.trim()) line(`- Expected: ${indent(o.expected)}`)
      if (o.observed.trim()) line(`- Observed: ${indent(o.observed)}`)
      if (o.explanation.trim()) line(`- Explanation: ${indent(o.explanation)}`)
      for (const c of compareMetrics(o.metrics ?? []))
        line(`- ${c.name}: predicted ${c.predicted} ${c.unit}, measured ${c.measured} ${c.unit}`)
    }
  }
  if (ws && include.findings && ws.review.length) {
    line()
    line('## My self-review findings')
    for (const f of ws.review) {
      const kind = findingKind(f)
      line(`- [${FINDING_KINDS[kind].label}${kind === 'concern' ? `, ${f.severity}, ${f.status}` : ''}] (${f.dimension}) ${indent(f.text)}${f.resolution.trim() ? ` Resolution: ${indent(f.resolution)}` : ''}`)
    }
  }
  return out.join('\n') + '\n'
}
