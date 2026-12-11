/**
 * The engineering review workbench on the project page (Part 6, P6.10): structured experiment
 * fields, a capacity calculator for predictions, the rubric, interview defence with the review
 * request for an external assistant, decision record downloads, the portfolio checklist and
 * the independent assessment. Everything shown is the learner's report; nothing is graded.
 */
import { useState } from 'react'
import { Link } from 'react-router'
import type { ContentIndex } from '@/content/repository'
import type { AssessmentKind, Project } from '@/domain/content/project'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import { CALCULATORS, CALCULATOR_BY_ID, defaultInputs, formatQuantity, runCalculator, UNITS, type InputValues } from '@/domain/studio/capacity'
import {
  adrTemplate,
  compareMetrics,
  decisionsMarkdown,
  DEFENCE_PROMPTS,
  fieldsFor,
  MEASUREMENT_SCOPES,
  missingFields,
  PORTFOLIO_ITEMS,
  projectReviewPrompt,
  REQUIRED_FAILURE_FIELDS,
  REVIEW_REQUEST_WARNING,
  RUBRIC,
  RUBRIC_PRINCIPLES,
  type MeasurementScope,
  type ReviewSelection,
} from '@/domain/projects/review'
import { PROJECT_LIMITS, secretWarnings, setInterviewNote, togglePortfolioItem, type ObservationDraft } from '@/domain/projects/workspace'
import type { ProjectObservation, ProjectWorkspace } from '@/domain/types'
import { now } from '@/domain/clock'
import { CopyForAi } from '@/ui/CopyForAi'
import { Badge, Button, Callout, Card, CardHeader, Checkbox, Collapsible, Field, Input, Select, Textarea } from '@/ui/primitives'
import type { Apply } from './ProjectPanels'
import { resourceTitle } from './resourceTitle'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// --- experiments -----------------------------------------------------------

const baseUnit = (dimension: keyof typeof UNITS) => UNITS[dimension].find((u) => u.toBase === 1)?.label ?? ''

/** One of the Studio's capacity calculators, for a prediction made before measuring. Nothing is stored but the value used. */
function PredictionCalculator({ onUse }: { onUse: (m: { name: string; unit: string; predicted: number }) => void }) {
  const [id, setId] = useState(CALCULATORS[0]!.id)
  const calc = CALCULATOR_BY_ID.get(id)!
  const [inputs, setInputs] = useState<InputValues>(() => defaultInputs(calc))
  const outcome = runCalculator(calc, inputs)
  return (
    <Collapsible title="Predict with a capacity calculator">
      <div className="space-y-3 text-[13px]">
        <p className="text-muted">The System Design Studio's calculators. Make the prediction before you measure, then compare. A value is used in its base unit (per second, seconds, bytes): enter the measured value in the same unit.</p>
        <Field label="Calculator">
          <Select
            value={id}
            onChange={(e) => {
              const next = CALCULATOR_BY_ID.get(e.target.value)!
              setId(next.id)
              setInputs(defaultInputs(next))
            }}
          >
            {CALCULATORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {calc.inputs.map((def) => {
            const given = inputs[def.id] ?? { value: def.value, unit: def.unit }
            const units = UNITS[def.dimension]
            return (
              <div key={def.id} className="flex items-end gap-2">
                <Field label={def.label} className="flex-1">
                  <Input
                    type="number"
                    step="any"
                    value={Number.isFinite(given.value) ? given.value : ''}
                    onChange={(e) => setInputs({ ...inputs, [def.id]: { ...given, value: e.target.value === '' ? Number.NaN : Number(e.target.value) } })}
                  />
                </Field>
                {units.length > 1 ? (
                  <Select aria-label={`Unit of ${def.label}`} className="w-36" value={given.unit} onChange={(e) => setInputs({ ...inputs, [def.id]: { ...given, unit: e.target.value } })}>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <span className="pb-2 text-muted">{units[0]!.label}</span>
                )}
              </div>
            )
          })}
        </div>
        {outcome.ok ? (
          <ul className="space-y-1">
            {outcome.computation.results.map((r) => (
              <li key={r.label} className="flex flex-wrap items-center gap-2">
                <span className="text-muted">{r.label}:</span>
                <span className="tabular-nums">{formatQuantity(r.value, r.dimension)}</span>
                <Button size="sm" variant="ghost" disabled={!Number.isFinite(r.value)}
                  onClick={() => onUse({ name: r.label, unit: baseUnit(r.dimension), predicted: Number(r.value.toPrecision(6)) })}>
                  Use as a prediction
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-bad" role="status">
            No result until every input is a valid number.
          </p>
        )}
      </div>
    </Collapsible>
  )
}

function MetricsEditor({ draft, setDraft }: { draft: ObservationDraft; setDraft: (d: ObservationDraft) => void }) {
  const metrics = draft.metrics ?? []
  const set = (next: NonNullable<ObservationDraft['metrics']>) => setDraft({ ...draft, metrics: next })
  const num = (s: string) => (s.trim() === '' ? undefined : Number(s))
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] font-medium">Predicted and measured values</legend>
      <p className="text-xs text-muted">Both are your numbers. Write the prediction before you run the experiment.</p>
      {metrics.map((m, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <Field label="Quantity" className="min-w-40 flex-1">
            <Input value={m.name} maxLength={PROJECT_LIMITS.short} onChange={(e) => set(metrics.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          </Field>
          <Field label="Unit" className="w-28">
            <Input value={m.unit} maxLength={40} onChange={(e) => set(metrics.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} />
          </Field>
          {(['predicted', 'measured'] as const).map((k) => (
            <Field key={k} label={k === 'predicted' ? 'Predicted' : 'Measured'} className="w-32">
              <Input
                type="number"
                step="any"
                value={m[k] ?? ''}
                onChange={(e) =>
                  set(
                    metrics.map((x, j) => {
                      if (j !== i) return x
                      const { [k]: _old, ...rest } = x
                      const v = num(e.target.value)
                      return v === undefined ? rest : { ...rest, [k]: v }
                    }),
                  )
                }
              />
            </Field>
          ))}
          <Button size="sm" variant="ghost" onClick={() => set(metrics.filter((_, j) => j !== i))} aria-label={`Remove the value ${m.name || i + 1}`}>
            Remove
          </Button>
        </div>
      ))}
      {metrics.length < PROJECT_LIMITS.metrics && (
        <Button size="sm" variant="ghost" onClick={() => set([...metrics, { name: '', unit: '' }])}>
          Add a value
        </Button>
      )}
      <PredictionCalculator onUse={(m) => metrics.length < PROJECT_LIMITS.metrics && set([...metrics, m])} />
    </fieldset>
  )
}

export function MeasurementKinds() {
  return (
    <Collapsible title="Microbenchmarks, load tests and production measurements">
      <dl className="space-y-2 text-[13px]">
        {Object.values(MEASUREMENT_SCOPES).map((s) => (
          <div key={s.label}>
            <dt className="font-medium">{s.label}</dt>
            <dd className="text-muted">{s.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] text-muted">
        Numbers from different machines do not compare, so the Academy never ranks them. What you record here is self-reported, not independently measured.
      </p>
    </Collapsible>
  )
}

/** The structured fields of the experiment format, inside the observation form. */
export function ExperimentFields({ draft, setDraft }: { draft: ObservationDraft; setDraft: (d: ObservationDraft) => void }) {
  const fields = fieldsFor(draft.kind)
  const required = new Set<string>(draft.kind === 'failure' ? REQUIRED_FAILURE_FIELDS : [])
  return (
    <div className="space-y-3">
      {draft.kind === 'performance' && (
        <>
          <Field label="Kind of measurement">
            <Select
              value={draft.scope ?? ''}
              onChange={(e) => {
                const { scope: _s, ...rest } = draft
                setDraft(e.target.value ? { ...rest, scope: e.target.value as MeasurementScope } : rest)
              }}
            >
              <option value="">Not stated</option>
              {Object.entries(MEASUREMENT_SCOPES).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <MeasurementKinds />
        </>
      )}
      {draft.kind === 'failure' && (
        <p className="text-xs text-muted">
          Keep the failure realistic and bounded: local services only, a stated duration or count, and a way back. Recovery has two parts: the application running again, and the
          business invariants holding again.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.id} label={required.has(f.id) ? `${f.label} (required)` : f.label} hint={f.hint}>
            <Textarea
              rows={2}
              maxLength={PROJECT_LIMITS.note}
              value={draft.details?.[f.id] ?? ''}
              onChange={(e) => setDraft({ ...draft, details: { ...draft.details, [f.id]: e.target.value } })}
            />
          </Field>
        ))}
      </div>
      {draft.kind === 'performance' && <MetricsEditor draft={draft} setDraft={setDraft} />}
    </div>
  )
}

const pct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(Math.abs(n) < 10 ? 1 : 0)}%`

/** An experiment record as the learner wrote it, with the fields it does not state yet. */
export function ExperimentRecord({ o }: { o: ProjectObservation }) {
  const fields = fieldsFor(o.kind).filter((f) => o.details?.[f.id]?.trim())
  const missing = missingFields(o)
  const comparisons = compareMetrics(o.metrics ?? [])
  const partial = (o.metrics ?? []).filter((m) => m.predicted === undefined || m.measured === undefined)
  return (
    <div className="space-y-1.5">
      {o.scope && <p className="text-xs text-muted">{MEASUREMENT_SCOPES[o.scope].label}</p>}
      {fields.length > 0 && (
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[12rem_1fr]">
          {fields.map((f) => (
            <div key={f.id} className="contents">
              <dt className="font-medium">{f.label}</dt>
              <dd className="whitespace-pre-wrap">{o.details![f.id]}</dd>
            </div>
          ))}
        </dl>
      )}
      {comparisons.length > 0 && (
        <table className="mt-1 w-full text-left text-[13px]">
          <caption className="text-left text-xs text-muted">Predicted and measured, both reported by you</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-1 pr-3 font-medium">
                Quantity
              </th>
              <th scope="col" className="py-1 pr-3 text-right font-medium">
                Predicted
              </th>
              <th scope="col" className="py-1 pr-3 text-right font-medium">
                Measured
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Difference
              </th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map((c, i) => (
              <tr key={i} className="border-b border-line last:border-0">
                <th scope="row" className="py-1 pr-3 font-normal">
                  {c.name}
                </th>
                <td className="py-1 pr-3 text-right tabular-nums">
                  {c.predicted.toLocaleString('en')} {c.unit}
                </td>
                <td className="py-1 pr-3 text-right tabular-nums">
                  {c.measured.toLocaleString('en')} {c.unit}
                </td>
                <td className="py-1 text-right tabular-nums">{c.differencePercent === undefined ? 'n/a' : pct(c.differencePercent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {partial.length > 0 && (
        <p className="text-xs text-muted">
          {partial.map((m) => `${m.name}: ${m.predicted !== undefined ? `predicted ${m.predicted}` : `measured ${m.measured ?? '?'}`} ${m.unit}`).join('; ')}
        </p>
      )}
      {missing.length > 0 && <p className="text-xs text-muted">Not stated yet: {missing.map((f) => f.label.toLowerCase()).join(', ')}.</p>}
    </div>
  )
}

// --- decision records ------------------------------------------------------

export function DecisionDownloads({ project, ws }: { project: Project; ws: ProjectWorkspace }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" icon="download" onClick={() => download('adr-template.md', adrTemplate(project.title))}>
          ADR template (Markdown)
        </Button>
        <Button size="sm" variant="ghost" icon="download" onClick={() => download(`${project.id}-decisions.md`, decisionsMarkdown(project.title, ws.decisions, new Date()))}>
          My decision records (Markdown)
        </Button>
      </div>
      <p className="text-xs text-muted">
        The records here are learning notes. The decision records in your own repository are authoritative for your implementation; the Academy never reads or changes them.
      </p>
    </div>
  )
}

// --- rubric ----------------------------------------------------------------

export function RubricList({ project }: { project: Project }) {
  return (
    <div className="space-y-3 text-[13px]">
      <ul className="list-disc space-y-1 pl-5 text-muted">
        {RUBRIC_PRINCIPLES.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <ul className="space-y-2">
        {project.selfReview.map((r) => {
          const e = RUBRIC[r.dimension]
          return (
            <li key={r.dimension} className="rounded-md border border-line p-3">
              <p className="font-medium">{e.label}</p>
              <p>{e.asks}</p>
              <p className="mt-1">
                <span className="font-medium">For this project: </span>
                {r.prompts.join(' ')}
              </p>
              <Collapsible title="What shows it, and common gaps" className="mt-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="font-medium">Shows it</p>
                    <ul className="list-disc pl-5">
                      {e.shows.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-medium">Common gaps</p>
                    <ul className="list-disc pl-5">
                      {e.gaps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Collapsible>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// --- interview defence -----------------------------------------------------

function DefencePrompt({ id, prompt, ws, apply, considerations }: { id: string; prompt: string; ws: ProjectWorkspace; apply: Apply; considerations?: readonly string[] }) {
  return (
    <li className="space-y-1.5 text-[13px]">
      <p className="font-medium">{prompt}</p>
      <Textarea
        rows={3}
        aria-label={`Your answer: ${prompt}`}
        maxLength={PROJECT_LIMITS.note}
        value={ws.interview[id] ?? ''}
        onChange={(e) => {
          const text = e.target.value
          apply((w) => setInterviewNote(w, id, text, now()), [], true)
        }}
      />
      {considerations && (
        <Collapsible title="Points to consider">
          <ul className="list-disc pl-5">
            {considerations.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Collapsible>
      )}
    </li>
  )
}

function ReviewRequest({ project, ws }: { project: Project; ws: ProjectWorkspace }) {
  const [include, setInclude] = useState<ReviewSelection>({ interview: true, decisions: false, observations: false, findings: false })
  const warnings = secretWarnings(projectReviewPrompt(project, ws, include))
  const options: [keyof ReviewSelection, string][] = [
    ['interview', 'My interview answers'],
    ['decisions', 'My decision records'],
    ['observations', 'My experiment records'],
    ['findings', 'My self-review findings'],
  ]
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Review with an AI assistant (optional)</h3>
      <p className="text-[13px] text-muted">
        Copies the project specification, the review rubric and the notes you select, to paste into an assistant yourself. The Academy sends nothing.
      </p>
      <Callout tone="warn">{REVIEW_REQUEST_WARNING}</Callout>
      <fieldset className="flex flex-wrap gap-x-5 gap-y-1">
        <legend className="sr-only">Notes to include</legend>
        {options.map(([k, label]) => (
          <Checkbox key={k} checked={include[k]} onChange={(v) => setInclude({ ...include, [k]: v })}>
            {label}
          </Checkbox>
        ))}
      </fieldset>
      {warnings.length > 0 && (
        <Callout tone="bad" title="The selected notes look as if they contain a secret">
          They seem to include {warnings.join(' and ')}. Remove it from your notes before copying.
        </Callout>
      )}
      <CopyForAi label="Copy for AI review" what="the specification, the rubric and the selected notes" build={() => projectReviewPrompt(project, ws, include)} />
    </div>
  )
}

export function DefenceCard({ project, ws, apply }: { project: Project; ws: ProjectWorkspace; apply: Apply }) {
  return (
    <Card>
      <CardHeader
        title="Interview defence"
        description="Answer aloud or in writing first, then compare with the points to consider. The same questions come up for every project; the project's own follow-ups come after them."
      />
      <div className="space-y-5 p-4">
        <ul className="space-y-4">
          {DEFENCE_PROMPTS.map((q) => (
            <DefencePrompt key={q.id} id={q.id} prompt={q.prompt} ws={ws} apply={apply} />
          ))}
        </ul>
        <h3 className="text-sm font-semibold">Follow-up questions for this project</h3>
        <ul className="space-y-4">
          {project.interview.map((q) => (
            <DefencePrompt key={q.id} id={q.id} prompt={q.prompt} ws={ws} apply={apply} considerations={q.considerations} />
          ))}
        </ul>
        <ReviewRequest project={project} ws={ws} />
      </div>
    </Card>
  )
}

// --- portfolio -------------------------------------------------------------

export function PortfolioCard({ ws, apply }: { ws: ProjectWorkspace; apply: Apply }) {
  const ticked = new Set(ws.portfolio ?? [])
  return (
    <Card>
      <CardHeader
        title="Portfolio checklist (optional)"
        description={`What a reader of your repository looks for. ${ticked.size} of ${PORTFOLIO_ITEMS.length} ticked, by your own judgment.`}
      />
      <div className="space-y-3 p-4">
        <ul className="grid gap-2 sm:grid-cols-2">
          {PORTFOLIO_ITEMS.map((i) => (
            <li key={i.id}>
              <Checkbox checked={ticked.has(i.id)} onChange={() => apply((w) => togglePortfolioItem(w, i.id, now()))}>
                <span className="font-medium">{i.label}</span>
                <span className="block text-xs text-muted">{i.hint}</span>
              </Checkbox>
            </li>
          ))}
        </ul>
        <Collapsible title="Publishing your own implementation">
          <ul className="list-disc space-y-1 pl-5 text-[13px]">
            <li>Your implementation is your work. The Academy claims no ownership of it, publishes nothing and never creates or changes a repository.</li>
            <li>If you choose to publish, create the repository yourself on any host, push your code, and choose your own licence for your code.</li>
            <li>
              Code, build files and tests you kept from the starter are MIT-licensed: keep the archive's <code>LICENSE</code> with its copyright notice. Markdown files you kept
              (guides, the README) are CC BY-NC-SA 4.0: they need attribution, no commercial use and the same licence; <code>NOTICE.md</code> lists them. Do not publish the
              reference implementation as your own work.
            </li>
            <li>Check the history for secrets, employer code and personal data before you push; removing them later does not remove them from copies.</li>
          </ul>
        </Collapsible>
      </div>
    </Card>
  )
}

// --- independent assessment ------------------------------------------------

const ASSESSMENT_LABEL: Record<AssessmentKind, string> = {
  recall: 'Conceptual recall',
  mechanism: 'Mechanism reasoning',
  implementation: 'Implementation reasoning',
  diagnosis: 'Failure diagnosis',
  'trade-off': 'Trade-off analysis',
  transfer: 'Transfer to a different scenario',
}

export function AssessmentView({ project, content, answered }: { project: Project; content: ContentIndex; answered: ReadonlySet<string> }) {
  return (
    <Card>
      <CardHeader
        title="Independent assessment"
        description="Existing questions, Code Lab exercises, incidents and design scenarios that test the same knowledge away from your project's code. Your answers are ordinary attempts and count as evidence the usual way; project progress never does."
      />
      <ul className="space-y-3 p-4 text-[13px]">
        {project.assessment.map((a) => {
          const to = resourceRoute(a.ref)
          const title = resourceTitle(content, a.ref)
          return (
            <li key={`${a.ref.kind}:${a.ref.id}`} className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="info">{ASSESSMENT_LABEL[a.kind]}</Badge>
                <Badge>{RESOURCE_DESCRIPTORS[a.ref.kind].label}</Badge>
                {to ? (
                  <Link to={to} className="text-accent underline underline-offset-2">
                    {title}
                  </Link>
                ) : (
                  title
                )}
                {answered.has(a.ref.id) && <span className="text-muted">· attempted before</span>}
              </div>
              <p className="text-muted">{a.why}</p>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
