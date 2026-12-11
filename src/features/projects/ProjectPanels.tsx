import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import artifacts from 'virtual:project-artifacts'
import type { ContentIndex } from '@/content/repository'
import type { Project, ProjectStage } from '@/domain/content/project'
import { resourceRoute, RESOURCE_DESCRIPTORS } from '@/domain/content/resources'
import type { ResourceRef } from '@/domain/content/knowledge'
import { emptyDecisionDraft, DecisionError, type DecisionDraft } from '@/domain/studio/decisions'
import type { ArtifactManifest } from '@/domain/projects/artifacts'
import {
  addFinding,
  addObservation,
  addProjectDecision,
  addTestReport,
  markReferenceViewed,
  parseTestSummary,
  PROJECT_LIMITS,
  ProjectError,
  removeFinding,
  removeObservation,
  removeProjectDecision,
  removeTestReport,
  reportAcceptance,
  revealHint,
  secretWarnings,
  setStageNote,
  setStageStatus,
  stageState,
  supersedeProjectDecision,
  toggleTask,
  unmetDependencies,
  updateFinding,
  updateProjectDecision,
  type FindingDraft,
  type ObservationDraft,
} from '@/domain/projects/workspace'
import {
  ACCEPTANCE_REPORTS,
  PROJECT_STAGE_STATUSES,
  type AcceptanceReport,
  type LearningEventType,
  type ProjectStageStatus,
  type ProjectWorkspace,
} from '@/domain/types'
import { newId, now } from '@/domain/clock'
import { formatDateTime } from '@/ui/labels'
import { RichText } from '@/ui/RichText'
import { References } from '@/ui/question/Feedback'
import { Badge, Button, Callout, Card, CardHeader, Checkbox, Collapsible, Field, Input, Select, Textarea } from '@/ui/primitives'
import { DecisionBody, DecisionForm } from '@/features/lab/studio/DecisionsPanel'
import { ACCEPTANCE_REPORT_LABEL, STAGE_STATUS_LABEL } from './labels'
import { resourceTitle } from './resourceTitle'
import { DecisionDownloads, DefenceCard, ExperimentFields, ExperimentRecord, PortfolioCard, RubricList } from './ReviewWorkbench'
import { FINDING_KINDS, findingKind, RUBRIC, type FindingKind } from '@/domain/projects/review'

/**
 * Applies a change to the workspace, optionally recording learning events with it. A discrete
 * action is stored at once; `typing` marks a keystroke edit, whose writes are coalesced.
 */
export type Apply = (
  change: (ws: ProjectWorkspace) => ProjectWorkspace,
  events?: { type: LearningEventType; stageId?: string }[],
  typing?: boolean,
) => void

const STATUS_EVENT: Partial<Record<ProjectStageStatus, LearningEventType>> = {
  'in-progress': 'project-stage-started',
  'implementation-reported': 'project-stage-implemented',
  finished: 'project-stage-implemented',
}

export function ResourceList({ content, items }: { content: ContentIndex; items: readonly { ref: ResourceRef; why: string }[] }) {
  if (!items.length) return null
  return (
    <ul className="space-y-1.5 text-[13px]">
      {items.map(({ ref, why }) => {
        const to = resourceRoute(ref)
        const title = resourceTitle(content, ref)
        return (
          <li key={`${ref.kind}:${ref.id}`}>
            <Badge className="mr-1.5">{RESOURCE_DESCRIPTORS[ref.kind].label}</Badge>
            {to ? (
              <Link to={to} className="text-accent underline underline-offset-2">
                {title}
              </Link>
            ) : (
              title
            )}
            <span className="text-muted"> · {why}</span>
          </li>
        )
      })}
    </ul>
  )
}

function useError(): [string | null, (f: () => void) => void, () => void] {
  const [error, setError] = useState<string | null>(null)
  const run = (f: () => void) => {
    try {
      f()
      setError(null)
    } catch (e) {
      if (e instanceof ProjectError || e instanceof DecisionError) setError(e.message)
      else throw e
    }
  }
  return [error, run, () => setError(null)]
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <p role="alert" className="text-[13px] text-bad">
      {error}
    </p>
  )
}

// --- downloads -------------------------------------------------------------

function kib(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KiB`
}

function VerificationLine({ m }: { m: ArtifactManifest }) {
  const v = m.verification
  if (v.status !== 'executed')
    return (
      <p className="text-xs text-warn">
        {v.status === 'stale' ? 'Changed since the Academy last ran its tests: not verified in this version.' : 'Not run by the Academy.'} {v.note}
      </p>
    )
  const env = Object.entries(v.environment)
    .map(([k, value]) => `${k} ${value}`)
    .join(', ')
  return (
    <p className="text-xs text-muted">
      The Academy ran this archive’s tests on {v.ranAt.slice(0, 10)} ({env}): {v.tests.passed} passed, {v.tests.failed} failed
      {v.tests.skipped ? `, ${v.tests.skipped} skipped` : ''}.{' '}
      {m.kind === 'starter'
        ? 'The starter’s acceptance tests are meant to fail until you implement the stages.'
        : 'This describes the supplied reference, not your implementation.'}
    </p>
  )
}

function ArtifactCard({ m, onDownload, children }: { m: ArtifactManifest; onDownload?: () => void; children?: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-md border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={m.path}
          download
          onClick={onDownload}
          className="inline-flex h-8 items-center rounded-md border border-line-strong bg-surface px-2.5 text-[13px] font-medium hover:bg-surface-2"
        >
          Download the {m.kind} ({kib(m.archive.size)})
        </a>
        <span className="text-xs text-muted">
          Version {m.templateVersion} · {m.files.length} files · ZIP
        </span>
      </div>
      {children}
      <VerificationLine m={m} />
      <Collapsible title="Files and checksum">
        <p className="text-xs text-muted">
          SHA-256 of the archive: <code className="break-all">{m.archive.sha256}</code>. Code under the MIT licence;
          {' '}
          {m.licenses.educationalFiles.join(', ')} under CC BY-NC-SA 4.0 (see NOTICE.md in the archive).
        </p>
        <ul className="mt-2 space-y-0.5 font-mono text-xs break-all">
          {m.files.map((f) => (
            <li key={f.path}>
              {f.path} <span className="text-muted">({f.size} B)</span>
            </li>
          ))}
        </ul>
      </Collapsible>
    </div>
  )
}

export function SetupView({ project, ws, apply }: { project: Project; ws: ProjectWorkspace | undefined; apply: Apply }) {
  const files = artifacts[project.id]
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Downloads</h2>
        <p className="text-[13px] text-muted">
          Downloading needs a connection: archives are not stored for offline use. Unpack the starter into a folder or a
          repository of your own. Nothing is uploaded, and the Academy never asks for repository access or credentials.
        </p>
        {files?.starter ? <ArtifactCard m={files.starter} /> : <p className="text-sm">The starter archive is not available in this build.</p>}
        {files?.reference && (
          <Collapsible title="The reference implementation (open after your own attempt)">
            <p className="mb-2 text-[13px] text-muted">
              One correct solution with the same tests. Comparing helps most after you have written and tested your own;
              opening it is recorded as study activity, nothing more.
            </p>
            <ArtifactCard
              m={files.reference}
              onDownload={() => apply((w) => markReferenceViewed(w, now()), [{ type: 'project-reference-viewed' }])}
            >
              {ws?.referenceViewedAt && <p className="text-xs text-muted">You downloaded it on {formatDateTime(ws.referenceViewedAt)}.</p>}
            </ArtifactCard>
          </Collapsible>
        )}
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Environment</h2>
        <table className="text-[13px]">
          <caption className="sr-only">Pinned toolchain</caption>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-6 font-medium">Tool</th>
              <th className="font-medium">Version</th>
            </tr>
          </thead>
          <tbody>
            {project.toolchain.map((t) => (
              <tr key={t.tool}>
                <td className="pr-6">{t.tool}</td>
                <td>{t.version}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[13px]">
          <span className="font-medium">Tested on: </span>
          {project.environments.tested.join('; ')}.{' '}
          {project.environments.expected.length > 0 && (
            <>
              <span className="font-medium">Expected to work on: </span>
              {project.environments.expected.join('; ')} (not tested).
            </>
          )}
        </p>
        <p className="text-[13px] text-muted">{project.environments.resources}</p>
        {(
          [
            ['Before you start', project.setup.prerequisites],
            ['Check your setup', project.setup.check],
            ['Build and run the tests', project.setup.run],
            ['Clean up', project.setup.cleanup],
            ['Troubleshooting', project.setup.troubleshooting],
          ] as const
        ).map(([title, text]) => (
          <div key={title}>
            <h3 className="text-sm font-semibold">{title}</h3>
            <RichText text={text} className="text-[13px]" />
          </div>
        ))}
      </Card>
    </div>
  )
}

// --- stages ----------------------------------------------------------------

export function StageView({
  project,
  stage,
  ws,
  apply,
  content,
  answered,
}: {
  project: Project
  stage: ProjectStage
  ws: ProjectWorkspace | undefined
  apply: Apply
  content: ContentIndex
  answered: ReadonlySet<string>
}) {
  const state = ws ? stageState(ws, stage.id) : undefined
  const blockedBy = unmetDependencies(project, ws, stage.id)
  const [error, run] = useError()
  const guidanceOpen = ws?.assistance === 'guided'
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{stage.title}</h2>
          {stage.optional && <Badge>Optional</Badge>}
          <span className="text-xs text-muted">
            {stage.hours.min === stage.hours.max ? `about ${stage.hours.min} h` : `${stage.hours.min} to ${stage.hours.max} h`}
          </span>
        </div>
        <RichText text={stage.goal} className="text-sm" />
        {blockedBy.length > 0 && (
          <Callout tone="warn">
            Builds on {blockedBy.map((s) => `“${s.title}”`).join(' and ')}, which you have not reported implemented yet. You can
            start anyway.
          </Callout>
        )}
        {ws && state ? (
          <Field label="Your status for this stage" hint="Set by you. It records your progress and is not checked by the Academy." className="max-w-xs">
            <Select
              value={state.status}
              onChange={(e) => {
                const status = e.target.value as ProjectStageStatus
                const event = STATUS_EVENT[status]
                apply((w) => setStageStatus(w, stage.id, status, now()), event ? [{ type: event, stageId: stage.id }] : [])
              }}
            >
              {PROJECT_STAGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-[13px] text-muted">Start the project to record your progress.</p>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h3 className="text-sm font-semibold">Tasks</h3>
        <ul className="space-y-2">
          {stage.tasks.map((t) => (
            <li key={t.id}>
              {ws && state ? (
                <Checkbox
                  checked={state.tasks.includes(t.id)}
                  onChange={() =>
                    apply(
                      (w) => toggleTask(w, stage.id, t.id, now()),
                      state.status === 'not-started' && !state.tasks.includes(t.id) ? [{ type: 'project-stage-started', stageId: stage.id }] : [],
                    )
                  }
                >
                  <RichText text={t.text} inline />
                </Checkbox>
              ) : (
                <p className="text-sm">
                  <RichText text={t.text} inline />
                </p>
              )}
            </li>
          ))}
        </ul>
        <div>
          <h3 className="text-sm font-semibold">Deliverables</h3>
          <ul className="list-disc pl-5 text-[13px] [overflow-wrap:anywhere]">
            {stage.deliverables.map((d) => (
              <li key={d}>
                <RichText text={d} inline />
              </li>
            ))}
          </ul>
        </div>
        {stage.acceptance.length > 0 && (
          <p className="text-[13px]">
            <span className="font-medium">Acceptance criteria decided here: </span>
            {stage.acceptance.map((id) => (
              <Link key={id} to={`?view=acceptance#${id}`} className="mr-2 text-accent underline underline-offset-2">
                {id}
              </Link>
            ))}
          </p>
        )}
        <p className="text-[13px]">
          <span className="font-medium">Done when: </span>
          {stage.completion}
        </p>
      </Card>

      {(stage.hints.length > 0 || stage.guidance) && (
        <Card className="space-y-3 p-5">
          <h3 className="text-sm font-semibold">Hints</h3>
          <p className="text-[13px] text-muted">Reveal one at a time, only when you are stuck. Revealing is recorded as study activity.</p>
          <ol className="space-y-2">
            {stage.hints.map((h, i) => {
              const shown = state?.hints.includes(h.id)
              return (
                <li key={h.id} className="text-[13px]">
                  {shown || !ws ? (
                    <p>
                      <span className="font-medium">Hint {i + 1}. </span>
                      <RichText text={h.text} inline />
                    </p>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => apply((w) => revealHint(w, stage.id, h.id, now()), [{ type: 'project-hint-viewed', stageId: stage.id }])}>
                      Reveal hint {i + 1}
                    </Button>
                  )}
                </li>
              )
            })}
          </ol>
          {stage.guidance && (
            <Collapsible title="Step-by-step guidance" defaultOpen={guidanceOpen}>
              <RichText text={stage.guidance} className="text-[13px]" />
            </Collapsible>
          )}
        </Card>
      )}

      {(stage.mistakes.length > 0 || stage.experiments.length > 0) && (
        <Card className="space-y-3 p-5">
          {stage.mistakes.length > 0 && (
            <Collapsible title={`Common mistakes (${stage.mistakes.length})`}>
              <ul className="list-disc space-y-1 pl-5 text-[13px]">
                {stage.mistakes.map((m) => (
                  <li key={m}>
                    <RichText text={m} inline />
                  </li>
                ))}
              </ul>
            </Collapsible>
          )}
          {stage.experiments.map((x) => (
            <div key={x.id} className="space-y-1.5 rounded-md border border-line p-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={x.kind === 'failure' ? 'warn' : 'info'}>{x.kind === 'failure' ? 'Failure experiment' : 'Performance experiment'}</Badge>
                <span className="font-medium">{x.title}</span>
              </div>
              <p>
                <span className="font-medium">Setup: </span>
                <RichText text={x.setup} inline />
              </p>
              <p>
                <span className="font-medium">Hypothesis: </span>
                <RichText text={x.hypothesis} inline />
              </p>
              <ol className="list-decimal pl-5">
                {x.steps.map((s) => (
                  <li key={s}>
                    <RichText text={s} inline />
                  </li>
                ))}
              </ol>
              <Collapsible title="What usually happens (open after you have run it)">
                <RichText text={x.expected} />
              </Collapsible>
              <p>
                <span className="font-medium">Clean up: </span>
                <RichText text={x.cleanup} inline />
              </p>
              {ws && <ObservationForm project={project} apply={apply} preset={{ kind: x.kind, experimentId: x.id, stageId: stage.id, title: x.title }} />}
            </div>
          ))}
        </Card>
      )}

      {(stage.resources.length > 0 || stage.questions.length > 0) && (
        <Card className="space-y-3 p-5">
          {stage.resources.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Study material</h3>
              <ResourceList content={content} items={stage.resources} />
            </div>
          )}
          {stage.questions.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold">Review questions</h3>
              <p className="text-[13px] text-muted">
                Ordinary questions from the bank. Your answers count as evidence the usual way; the project itself does not.
              </p>
              <ul className="space-y-1 text-[13px]">
                {stage.questions.map((id) => (
                  <li key={id}>
                    <Link to={`/question/${id}`} className="text-accent underline underline-offset-2">
                      {content.questionById.get(id)?.title ?? id}
                    </Link>
                    {answered.has(id) && <span className="text-muted"> · answered before</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {ws && state && (
        <Card className="space-y-2 p-5">
          <Field label="Your notes for this stage" hint="Plain text, stored on this device. Do not paste secrets.">
            <Textarea
              rows={4}
              maxLength={PROJECT_LIMITS.note}
              value={state.note}
              onChange={(e) => {
                const text = e.target.value
                run(() => apply((w) => setStageNote(w, stage.id, text, now()), [], true))
              }}
            />
          </Field>
          <ErrorLine error={error} />
        </Card>
      )}
    </div>
  )
}

// --- acceptance ------------------------------------------------------------

export function AcceptanceView({ project, ws, apply }: { project: Project; ws: ProjectWorkspace | undefined; apply: Apply }) {
  const stageOf = (id: string) => project.stages.find((s) => s.acceptance.includes(id))
  return (
    <Card className="space-y-3 p-5">
      <h2 className="text-base font-semibold">Acceptance criteria</h2>
      <p className="text-[13px] text-muted">
        Each criterion names the tests in the starter that check it. Run them in your environment and record what you found.
        Your report is yours: the Academy does not run or see your tests.
      </p>
      <ul className="space-y-3">
        {project.acceptance.map((c) => {
          const state = ws?.acceptance[c.id]
          const stage = stageOf(c.id)
          return (
            <li key={c.id} id={c.id} className="space-y-1.5 rounded-md border border-line p-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <code className="text-xs">{c.id}</code>
                <Badge>{c.kind}</Badge>
                {stage && <span className="text-xs text-muted">Stage: {stage.title}</span>}
              </div>
              <RichText text={c.text} />
              <p className="text-muted">
                Covers {c.covers.join(', ')}. {c.method} Expected: {c.expected}
              </p>
              {c.tests.length > 0 ? (
                <ul className="font-mono text-xs break-all">
                  {c.tests.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">No automated test: checked by the method above.</p>
              )}
              {c.limitations && <p className="text-xs text-warn">Limitation: {c.limitations}</p>}
              {ws && (
                <div className="grid gap-2 sm:grid-cols-[16rem_1fr]">
                  <Field label="Your report">
                    <Select
                      value={state?.report ?? 'unchecked'}
                      onChange={(e) => {
                        const report = e.target.value as AcceptanceReport
                        apply(
                          (w) => reportAcceptance(w, c.id, report, w.acceptance[c.id]?.note ?? '', now()),
                          [{ type: 'project-acceptance-reviewed', ...(stage ? { stageId: stage.id } : {}) }],
                        )
                      }}
                    >
                      {ACCEPTANCE_REPORTS.map((r) => (
                        <option key={r} value={r}>
                          {ACCEPTANCE_REPORT_LABEL[r]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Note">
                    <Input
                      maxLength={PROJECT_LIMITS.note}
                      value={state?.note ?? ''}
                      placeholder="For example: passes, or what still fails and why"
                      onChange={(e) => {
                        const text = e.target.value
                        apply((w) => reportAcceptance(w, c.id, w.acceptance[c.id]?.report ?? 'unchecked', text, now()), [], true)
                      }}
                    />
                  </Field>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

// --- records: test reports, observations, decisions ------------------------

function TestReportForm({ project, apply }: { project: Project; apply: Apply }) {
  const [command, setCommand] = useState(project.starter.test)
  const [stageId, setStageId] = useState('')
  const [output, setOutput] = useState('')
  const [counts, setCounts] = useState({ passed: '', failed: '', skipped: '' })
  const [error, run] = useError()
  const warnings = secretWarnings(output)
  const parsed = parseTestSummary(output)
  const number = (s: string) => (s.trim() === '' ? undefined : Math.max(0, Math.floor(Number(s))))
  const submit = () =>
    run(() => {
      const values = {
        passed: number(counts.passed) ?? parsed?.passed,
        failed: number(counts.failed) ?? parsed?.failed,
        skipped: number(counts.skipped) ?? parsed?.skipped,
      }
      apply(
        (w) =>
          addTestReport(
            w,
            {
              command,
              output,
              ...(stageId ? { stageId } : {}),
              ...(values.passed !== undefined && !Number.isNaN(values.passed) ? { passed: values.passed } : {}),
              ...(values.failed !== undefined && !Number.isNaN(values.failed) ? { failed: values.failed } : {}),
              ...(values.skipped !== undefined && !Number.isNaN(values.skipped) ? { skipped: values.skipped } : {}),
            },
            newId(),
            now(),
          ),
        [{ type: 'project-test-report-recorded', ...(stageId ? { stageId } : {}) }],
      )
      setOutput('')
      setCounts({ passed: '', failed: '', skipped: '' })
    })
  return (
    <div className="space-y-3 rounded-md border border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Command you ran">
          <Input value={command} maxLength={PROJECT_LIMITS.short} onChange={(e) => setCommand(e.target.value)} />
        </Field>
        <Field label="Stage">
          <Select value={stageId} onChange={(e) => setStageId(e.target.value)}>
            <option value="">The whole project</option>
            {project.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Output or summary" hint="Paste the end of the test output, or write a summary. Shown as plain text only.">
        <Textarea rows={6} maxLength={PROJECT_LIMITS.output} value={output} onChange={(e) => setOutput(e.target.value)} className="font-mono text-xs" />
      </Field>
      {warnings.length > 0 && (
        <Callout tone="warn" title="This looks as if it contains a secret">
          It seems to include {warnings.join(' and ')}. Remove it before saving: the workspace is exported with your progress.
        </Callout>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {(['passed', 'failed', 'skipped'] as const).map((k) => (
          <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)} className="w-28">
            <Input
              type="number"
              min={0}
              value={counts[k]}
              placeholder={parsed ? String(parsed[k]) : ''}
              onChange={(e) => setCounts({ ...counts, [k]: e.target.value })}
            />
          </Field>
        ))}
        <Button size="sm" variant="primary" onClick={submit}>
          Record the test run
        </Button>
      </div>
      {parsed && <p className="text-xs text-muted">Totals read from the pasted output; change them if they are wrong.</p>}
      <ErrorLine error={error} />
    </div>
  )
}

function ObservationForm({
  project,
  apply,
  preset,
}: {
  project: Project
  apply: Apply
  preset?: Partial<ObservationDraft>
}) {
  const blank: ObservationDraft = { kind: 'failure', title: '', expected: '', observed: '', explanation: '', ...preset }
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<ObservationDraft>(blank)
  const [error, run] = useError()
  if (!open)
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        {preset?.experimentId ? 'Record what you observed' : 'Record an observation'}
      </Button>
    )
  return (
    <div className="space-y-3 rounded-md border border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label="Kind">
          <Select
            value={draft.kind}
            onChange={(e) => {
              const { details: _d, metrics: _m, scope: _s, ...rest } = draft
              setDraft({ ...rest, kind: e.target.value as ObservationDraft['kind'] })
            }}
          >
            <option value="failure">Failure</option>
            <option value="performance">Performance</option>
          </Select>
        </Field>
        <Field label="Title">
          <Input value={draft.title} maxLength={PROJECT_LIMITS.short} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </Field>
      </div>
      {!preset?.stageId && (
        <Field label="Stage">
          <Select
            value={draft.stageId ?? ''}
            onChange={(e) => {
              const { stageId: _s, ...rest } = draft
              setDraft(e.target.value ? { ...rest, stageId: e.target.value } : rest)
            }}
          >
            <option value="">The whole project</option>
            {project.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <ExperimentFields draft={draft} setDraft={setDraft} />
      {(
        [
          ['expected', draft.kind === 'performance' ? 'What you predicted before running it' : 'Expected behaviour'],
          ['observed', draft.kind === 'performance' ? 'What you measured (numbers, with units)' : 'Actual observed behaviour'],
          ['explanation', 'Your explanation'],
        ] as const
      ).map(([k, label]) => (
        <Field key={k} label={label}>
          <Textarea rows={3} maxLength={PROJECT_LIMITS.note} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
        </Field>
      ))}
      <ErrorLine error={error} />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() =>
            run(() => {
              apply((w) => addObservation(w, draft, newId(), now()))
              setDraft(blank)
              setOpen(false)
            })
          }
        >
          Save the observation
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

function ProjectDecisions({ ws, apply }: { ws: ProjectWorkspace; apply: Apply }) {
  const [mode, setMode] = useState<{ kind: 'add' } | { kind: 'edit' | 'supersede'; id: string } | null>(null)
  const [error, run] = useError()
  const form = (initial: DecisionDraft, label: string, submit: (d: DecisionDraft) => void) => (
    <DecisionForm
      initial={initial}
      submitLabel={label}
      onSubmit={(d) => {
        submit(d)
        setMode(null)
      }}
      onCancel={() => setMode(null)}
    />
  )
  return (
    <div className="space-y-3">
      {ws.decisions.length > 0 && (
        <ul className="space-y-3">
          {ws.decisions.map((d) =>
            mode && mode.kind !== 'add' && mode.id === d.id ? (
              <li key={d.id}>
                {mode.kind === 'edit'
                  ? form(d, 'Save the decision', (draft) => apply((w) => updateProjectDecision(w, d.id, draft, now())))
                  : form({ ...d, status: 'accepted' }, 'Record the revision', (draft) => apply((w) => supersedeProjectDecision(w, d.id, draft, newId(), now())))}
              </li>
            ) : (
              <li key={d.id} className={d.status === 'superseded' ? 'rounded-md border border-line p-3 opacity-75' : 'rounded-md border border-line p-3'}>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge tone={d.status === 'accepted' ? 'ok' : d.status === 'superseded' ? 'warn' : 'neutral'}>
                    {d.status === 'accepted' ? 'Accepted' : d.status === 'superseded' ? 'Superseded' : 'Proposed'}
                  </Badge>
                  <span className="text-muted">Updated {formatDateTime(d.updatedAt)}</span>
                </div>
                <p className="mt-1.5 font-medium">{d.title}</p>
                {d.supersedes && <p className="text-[13px] text-muted">Replaces “{ws.decisions.find((x) => x.id === d.supersedes)?.title}”.</p>}
                <Collapsible title="The full record" className="mt-2">
                  <DecisionBody d={d} />
                </Collapsible>
                {d.status !== 'superseded' && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setMode({ kind: 'edit', id: d.id })} aria-label={`Edit the decision ${d.title}`}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setMode({ kind: 'supersede', id: d.id })} aria-label={`Revise the decision ${d.title}`}>
                      Revise
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => run(() => apply((w) => removeProjectDecision(w, d.id, now())))} aria-label={`Remove the decision ${d.title}`}>
                      Remove
                    </Button>
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      )}
      <ErrorLine error={error} />
      {mode?.kind === 'add' ? (
        form(emptyDecisionDraft(), 'Record the decision', (draft) => apply((w) => addProjectDecision(w, draft, newId(), now())))
      ) : (
        <Button size="sm" onClick={() => setMode({ kind: 'add' })}>
          Record a decision
        </Button>
      )}
    </div>
  )
}

export function RecordsView({ project, ws, apply }: { project: Project; ws: ProjectWorkspace; apply: Apply }) {
  const stageTitle = (id?: string) => (id ? project.stages.find((s) => s.id === id)?.title : undefined)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Test runs"
          description="What you ran and what it printed. Recorded by you; a parsed summary is still your report, not a verification."
        />
        <div className="space-y-3 p-4">
          <TestReportForm project={project} apply={apply} />
          {ws.testReports.length > 0 && (
            <ul className="space-y-2">
              {[...ws.testReports].reverse().map((r) => (
                <li key={r.id} className="rounded-md border border-line p-3 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-xs break-all">{r.command || '(no command)'}</code>
                    <span className="text-xs text-muted">
                      {formatDateTime(r.at)}
                      {stageTitle(r.stageId) ? ` · ${stageTitle(r.stageId)}` : ''}
                    </span>
                    {(r.passed !== undefined || r.failed !== undefined) && (
                      <span className="text-xs">
                        {r.passed ?? '?'} passed, {r.failed ?? '?'} failed{r.skipped ? `, ${r.skipped} skipped` : ''} (reported)
                      </span>
                    )}
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => apply((w) => removeTestReport(w, r.id, now()))} aria-label={`Remove the test run of ${formatDateTime(r.at)}`}>
                      Remove
                    </Button>
                  </div>
                  {r.output && (
                    <Collapsible title="Output" className="mt-2">
                      <pre className="max-h-80 overflow-auto text-xs whitespace-pre-wrap">{r.output}</pre>
                    </Collapsible>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Experiments"
          description="Failure and performance experiments in a structured format: the state before, the hypothesis, what you did, what happened and why. Self-reported: the Academy does not read logs or measure anything."
        />
        <div className="space-y-3 p-4">
          <ObservationForm project={project} apply={apply} />
          {ws.observations.length > 0 && (
            <ul className="space-y-2">
              {ws.observations.map((o) => (
                <li key={o.id} className="space-y-1 rounded-md border border-line p-3 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={o.kind === 'failure' ? 'warn' : 'info'}>{o.kind === 'failure' ? 'Failure' : 'Performance'}</Badge>
                    <span className="font-medium">{o.title}</span>
                    <span className="text-xs text-muted">
                      {formatDateTime(o.updatedAt)}
                      {stageTitle(o.stageId) ? ` · ${stageTitle(o.stageId)}` : ''}
                    </span>
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => apply((w) => removeObservation(w, o.id, now()))} aria-label={`Remove the observation ${o.title}`}>
                      Remove
                    </Button>
                  </div>
                  <ExperimentRecord o={o} />
                  {(
                    [
                      [o.kind === 'performance' ? 'Predicted' : 'Expected', o.expected],
                      [o.kind === 'performance' ? 'Measured' : 'Observed', o.observed],
                      ['Explanation', o.explanation],
                    ] as const
                  )
                    .filter(([, t]) => t.trim())
                    .map(([label, t]) => (
                      <p key={label} className="whitespace-pre-wrap">
                        <span className="font-medium">{label}: </span>
                        {t}
                      </p>
                    ))}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Decision records"
          description="The same records as the System Design Studio: context, options, why one won, what it costs and when to revisit it. A revision supersedes a decision and both stay visible."
        />
        <div className="space-y-4 p-4">
          <DecisionDownloads project={project} ws={ws} />
          <ProjectDecisions ws={ws} apply={apply} />
        </div>
      </Card>
    </div>
  )
}

// --- self-review and interview ---------------------------------------------

function FindingForm({ project, initial, onSave, onCancel }: { project: Project; initial: FindingDraft; onSave: (d: FindingDraft) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [error, run] = useError()
  return (
    <div className="space-y-3 rounded-md border border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Kind">
          <Select value={findingKind(draft)} onChange={(e) => setDraft({ ...draft, kind: e.target.value as FindingKind })}>
            {Object.entries(FINDING_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Dimension">
          <Select value={draft.dimension} onChange={(e) => setDraft({ ...draft, dimension: e.target.value })}>
            {project.selfReview.map((r) => (
              <option key={r.dimension} value={r.dimension}>
                {RUBRIC[r.dimension].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Severity" hint={findingKind(draft) === 'concern' ? undefined : 'Applies to concerns.'}>
          <Select value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value as FindingDraft['severity'] })}>
            <option value="note">Note</option>
            <option value="minor">Minor</option>
            <option value="major">Major</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as FindingDraft['status'] })}>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="accepted">Accepted as is</option>
          </Select>
        </Field>
      </div>
      <Field label="Finding">
        <Textarea rows={3} maxLength={PROJECT_LIMITS.note} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
      </Field>
      <Field label="Resolution or reason to accept">
        <Textarea rows={2} maxLength={PROJECT_LIMITS.note} value={draft.resolution} onChange={(e) => setDraft({ ...draft, resolution: e.target.value })} />
      </Field>
      <ErrorLine error={error} />
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => run(() => onSave(draft))}>
          Save the finding
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function ReviewView({ project, ws, apply }: { project: Project; ws: ProjectWorkspace; apply: Apply }) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const blank: FindingDraft = { kind: 'concern', dimension: project.selfReview[0]?.dimension ?? 'correctness', severity: 'minor', status: 'open', text: '', resolution: '' }
  const count = (k: FindingKind) => ws.review.filter((f) => findingKind(f) === k).length
  const dimensionLabel = (d: string) => (d in RUBRIC ? RUBRIC[d as keyof typeof RUBRIC].label : d)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Self-review"
          description="Review your own code against the dimensions this project selects, and record strengths, concerns and improvements. There is no score: the findings and what you did about them are the result."
        />
        <div className="space-y-3 p-4">
          <RubricList project={project} />
          {ws.review.length > 0 && (
            <p className="text-[13px] text-muted" role="status">
              {plural(count('strength'), 'strength')}, {plural(ws.review.filter((f) => findingKind(f) === 'concern' && f.status === 'open').length, 'open concern')},{' '}
              {plural(count('improvement'), 'recommended improvement')}.
            </p>
          )}
          {ws.review.length > 0 && (
            <ul className="space-y-2">
              {ws.review.map((f) => {
                const kind = findingKind(f)
                return editing === f.id ? (
                  <li key={f.id}>
                    <FindingForm
                      project={project}
                      initial={f}
                      onSave={(d) => {
                        apply((w) => updateFinding(w, f.id, d, now()))
                        setEditing(null)
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  </li>
                ) : (
                  <li key={f.id} className="rounded-md border border-line p-3 text-[13px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={kind === 'strength' ? 'ok' : kind === 'improvement' ? 'info' : 'warn'}>{FINDING_KINDS[kind].label}</Badge>
                      <Badge>{dimensionLabel(f.dimension)}</Badge>
                      {kind === 'concern' && (
                        <>
                          <Badge tone={f.severity === 'major' ? 'bad' : f.severity === 'minor' ? 'warn' : 'neutral'}>{f.severity}</Badge>
                          <Badge tone={f.status === 'open' ? 'accent' : 'ok'}>{f.status === 'accepted' ? 'accepted as is' : f.status}</Badge>
                        </>
                      )}
                      <span className="ml-auto flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(f.id)} aria-label="Edit the finding">
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => apply((w) => removeFinding(w, f.id, now()))} aria-label="Remove the finding">
                          Remove
                        </Button>
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{f.text}</p>
                    {f.resolution && <p className="mt-1 whitespace-pre-wrap text-muted">{f.resolution}</p>}
                  </li>
                )
              })}
            </ul>
          )}
          {editing === 'new' ? (
            <FindingForm
              project={project}
              initial={blank}
              onSave={(d) => {
                apply((w) => addFinding(w, d, newId(), now()), [{ type: 'project-review-recorded' }])
                setEditing(null)
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <Button size="sm" onClick={() => setEditing('new')}>
              Record a finding
            </Button>
          )}
        </div>
      </Card>
      <DefenceCard project={project} ws={ws} apply={apply} />
      <PortfolioCard ws={ws} apply={apply} />
      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold">Discussion</h2>
        {project.discussion.map((d) => (
          <div key={d.topic}>
            <h3 className="text-sm font-semibold">{d.topic}</h3>
            <RichText text={d.points} className="text-[13px]" />
          </div>
        ))}
        <h3 className="text-sm font-semibold">References</h3>
        <References references={project.references} />
      </Card>
    </div>
  )
}
