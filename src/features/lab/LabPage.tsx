import { useState } from 'react'
import { designPrompt } from '@/domain/aiPrompt'
import { CopyForAi } from '@/ui/CopyForAi'
import { Link, useParams, useSearchParams } from 'react-router'
import { deleteDesign, recordAttempts, saveDesign, useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { newId, now } from '@/domain/clock'
import { type ArchGraph, type SectionKey, type SystemDesignScenario } from '@/domain/content/schema'
import { evaluateChecks, summarizeChecks } from '@/domain/lab/checks'
import { buildDesignAttempt } from '@/domain/lab/attempt'
import { gradeCapacity, scoreLab } from '@/domain/lab/score'
import {
  emptyStudio,
  recordedMode,
  STAGE_BY_ID,
  STAGES,
  stageHasInput,
  stageTouched,
  studioOf,
  switchMode,
  type Stage,
} from '@/domain/studio/stages'
import { DECISION_RUBRIC, earlierSelfAssessment, GENERAL_JUDGMENT } from '@/domain/studio/decisions'
import type { DesignWorkspace, InjectionAnalysis, InjectionWork, StudioWork } from '@/domain/types'
import { ArchDiagram } from '@/ui/ArchDiagram'
import { emptyGraph } from '@/ui/arch'
import { cn } from '@/ui/cn'
import { Icon } from '@/ui/Icon'
import { DIFFICULTY_LABEL, formatDateTime, INJECTION_LABEL, percent, SECTION_LABEL } from '@/ui/labels'
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  Checkbox,
  Collapsible,
  EmptyState,
  Input,
  PageHeader,
  Segmented,
  Stat,
  Textarea,
} from '@/ui/primitives'
import { FollowUps, References, RubricChecklist } from '@/ui/question/Feedback'
import { ConfidencePicker } from '@/ui/question/ConfidencePicker'
import { ItemTools } from '@/ui/question/ItemTools'
import { labConnections } from '@/domain/concepts/integration'
import { LabConnections } from '@/features/explorer/LabConnections'
import { RichText } from '@/ui/RichText'
import { DesignEditor } from './DesignEditor'
import { DecisionBody, DecisionsPanel } from './studio/DecisionsPanel'
import { AnnotationsPanel, GroupsPanel } from './studio/DiagramPanels'
import { SummaryDownload } from './studio/SummaryDownload'
import { InterviewClock, ModeNotice, NotesPanel, RegisterPanel } from './studio/StudioPanels'
import { WorkbenchPanel } from './studio/WorkbenchPanel'
import { WorkflowsPanel } from './studio/WorkflowsPanel'

type View = string

const MODE_OPTIONS = [
  { value: 'guided', label: 'Guided' },
  { value: 'interview', label: 'Interview' },
] as const

function freshWorkspace(s: SystemDesignScenario): DesignWorkspace {
  const t = now()
  return {
    id: s.id,
    scenarioId: s.id,
    scenarioRev: s.rev,
    phase: 'draft',
    sectionAnswers: {},
    capacityAnswers: {},
    capacityLocked: [],
    graph: emptyGraph(),
    injections: {},
    overriddenChecks: [],
    selfAssessment: {},
    startedAt: t,
    updatedAt: t,
  }
}

export function LabPage() {
  const { id = '' } = useParams()
  const content = useContent()
  const scenario = content.designById.get(id)
  const stored = useApp((s) => s.designs[id])
  const [params, setParams] = useSearchParams()
  const requested = params.get('stage') ?? 'problem'
  const view: View =
    STAGE_BY_ID.has(requested) || requested === 'injections' || requested === 'results' ? requested : 'problem'
  const setView = (v: View) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p)
        if (v === 'problem') next.delete('stage')
        else next.set('stage', v)
        return next
      },
      { replace: true },
    )
  const [confirmReset, setConfirmReset] = useState(false)

  if (!scenario) {
    return (
      <EmptyState title="Scenario not found" action={<ButtonLink to="/lab">All scenarios</ButtonLink>}>
        No design scenario has the id “{id}”.
      </EmptyState>
    )
  }
  const ws = stored ?? freshWorkspace(scenario)
  const update = (patch: Partial<DesignWorkspace>) => saveDesign({ ...ws, ...patch })
  const studio = studioOf(ws)
  const updateStudio = (next: StudioWork) => update({ studio: next })
  const locked = ws.phase !== 'draft'
  const revealed = ws.phase === 'revealed'
  const stage = STAGE_BY_ID.get(view)
  const stageIndex = stage ? STAGES.indexOf(stage) : -1
  const views: View[] = [...STAGES.map((s) => s.id), 'injections', 'results']
  const position = views.indexOf(view)
  const writable = STAGES.filter((s) => stageHasInput(scenario, s))
  const done = writable.filter((s) => stageTouched(scenario, ws, s)).length

  // Capacity estimates freeze with the baseline: answered steps are locked in, and no estimate can
  // change once the design is locked or the reference is revealed (Part 9A, AI-005).
  const answeredSteps = () => [...new Set([...ws.capacityLocked, ...Object.keys(ws.capacityAnswers)])]
  const lockBaseline = () => {
    const t = now()
    update({
      phase: 'baseline-locked',
      capacityLocked: answeredSteps(),
      studio: { ...studio, baselineLockedAt: t },
    })
    setView('injections')
    window.scrollTo({ top: 0 })
  }
  const reveal = () => {
    update({ phase: 'revealed', revealedAt: now(), capacityLocked: answeredSteps() })
    setView('results')
    window.scrollTo({ top: 0 })
  }
  const reset = () => {
    deleteDesign(scenario.id)
    setConfirmReset(false)
    setView('problem')
  }

  const connections = labConnections('design', scenario.id, content)
  const hasConnections = connections.concepts.length + connections.visualizers.length + connections.paths.length > 0

  return (
    <div>
      <PageHeader
        title={scenario.title}
        description={scenario.summary}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Studio mode"
              value={studio.mode}
              options={MODE_OPTIONS}
              onChange={(mode) => updateStudio(switchMode(ws.studio ?? emptyStudio(), mode, now(), !stored))}
            />
            <ItemTools itemId={scenario.id} />
            {confirmReset ? (
              <>
                <Button size="sm" variant="danger" onClick={reset}>
                  Discard this workspace
                </Button>
                <Button size="sm" onClick={() => setConfirmReset(false)}>
                  Keep it
                </Button>
              </>
            ) : (
              stored && (
                <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmReset(true)}>
                  Start over
                </Button>
              )
            )}
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-1.5 text-xs">
        <Badge>{DIFFICULTY_LABEL[scenario.difficulty]}</Badge>
        <Badge>about {scenario.estimatedMinutes} min</Badge>
        {scenario.relatedModules.map((m) => (
          <Badge key={m}>{moduleDef(m).short}</Badge>
        ))}
        <Badge tone={revealed ? 'ok' : locked ? 'accent' : 'neutral'}>
          {revealed ? 'Reference revealed' : locked ? 'Baseline locked' : 'Drafting'}
        </Badge>
        {scenario.studio ? (
          <Badge tone="accent">Enriched Studio scenario</Badge>
        ) : (
          <Badge>General Studio workflow</Badge>
        )}
        {studio.mode === 'interview' && studio.interviewStartedAt !== undefined && !revealed && (
          <InterviewClock startedAt={studio.interviewStartedAt} minutes={scenario.estimatedMinutes} />
        )}
      </div>
      {hasConnections && (
        <Collapsible title="Concepts this scenario exercises, and what it assumes" className="mb-4">
          <LabConnections kind="design" id={scenario.id} />
        </Collapsible>
      )}
      {!revealed && <ModeNotice studio={studio} />}
      {stored && stored.scenarioRev !== scenario.rev && (
        <Callout tone="warn" className="mb-4">
          This scenario was revised after you started. Your work is kept, but some checks or rubric items may have
          changed.
        </Callout>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Studio workflow" className="lg:sticky lg:top-4 lg:self-start">
          <p className="mb-1 px-2 text-xs text-muted max-lg:hidden">
            Open the stages in any order and come back as the design changes.
          </p>
          <ol className="space-y-0.5 text-[13px] max-lg:flex max-lg:gap-1 max-lg:overflow-x-auto max-lg:pb-2">
            {STAGES.map((st, i) => {
              const touched = stageTouched(scenario, ws, st)
              return (
                <li key={st.id} className="max-lg:shrink-0">
                  <button
                    type="button"
                    onClick={() => setView(st.id)}
                    aria-current={view === st.id ? 'step' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-surface-2',
                      view === st.id && 'bg-surface-2 font-medium',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]',
                        touched ? 'border-ok bg-ok-soft text-ok' : 'border-line-strong text-muted',
                      )}
                    >
                      {touched ? <Icon name="check" size={12} /> : i + 1}
                      {touched && <span className="sr-only">Written: </span>}
                    </span>
                    <span className="truncate">{st.title}</span>
                  </button>
                </li>
              )
            })}
            <li className="mt-2 border-t border-line pt-2 max-lg:mt-0 max-lg:border-t-0 max-lg:pt-0 max-lg:shrink-0">
              <button
                type="button"
                disabled={!locked}
                onClick={() => setView('injections')}
                aria-current={view === 'injections' ? 'step' : undefined}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50',
                  view === 'injections' && 'bg-surface-2 font-medium',
                )}
              >
                <Icon name="flag" size={14} /> Failure scenarios
              </button>
            </li>
            <li className="max-lg:shrink-0">
              <button
                type="button"
                disabled={!revealed}
                onClick={() => setView('results')}
                aria-current={view === 'results' ? 'step' : undefined}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50',
                  view === 'results' && 'bg-surface-2 font-medium',
                )}
              >
                <Icon name="analytics" size={14} /> Reference and results
              </button>
            </li>
          </ol>
          <div className="mt-4 space-y-2 max-lg:hidden">
            <p className="text-xs text-muted">
              {done} of {writable.length} stages written
            </p>
            {!locked && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                icon="lock"
                onClick={lockBaseline}
                disabled={!ws.graph.nodes.length}
                aria-describedby={ws.graph.nodes.length ? undefined : 'lock-needs'}
              >
                Lock baseline design
              </Button>
            )}
            {!locked && !ws.graph.nodes.length && (
              <p id="lock-needs" className="text-xs text-muted">
                Draw at least one component in the architecture stage to lock the design.
              </p>
            )}
            {ws.phase === 'baseline-locked' && (
              <Button
                variant="primary"
                size="sm"
                className="w-full"
                onClick={reveal}
                disabled={!ws.confidence}
                aria-describedby={ws.confidence ? undefined : 'reveal-needs'}
              >
                Reveal the reference
              </Button>
            )}
            {ws.phase === 'baseline-locked' && !ws.confidence && (
              <p id="reveal-needs" className="text-xs text-muted">
                Say how sure you are of the design, below the stage, before you reveal the reference.
              </p>
            )}
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          {stage && (
            <StageView
              scenario={scenario}
              ws={ws}
              stage={stage}
              number={stageIndex + 1}
              update={update}
              updateStudio={updateStudio}
              openInjections={() => setView('injections')}
            />
          )}
          {view === 'injections' && (
            <InjectionsView scenario={scenario} ws={ws} update={update} updateStudio={updateStudio} />
          )}
          {view === 'results' && revealed && (
            <ResultsView scenario={scenario} ws={ws} update={update} updateStudio={updateStudio} />
          )}
          {locked && (view === 'results' || view === 'injections') && (
            <CopyForAi label="Copy my design for AI review" build={() => designPrompt(scenario, ws, SECTION_LABEL)} />
          )}

          {ws.phase === 'baseline-locked' && (
            <Card className="p-4">
              <ConfidencePicker
                legend="How sure are you of your design, before you see the reference?"
                value={ws.confidence}
                onChange={(confidence) => update({ confidence })}
                shortcuts={false}
              />
              <p className="mt-2 text-xs text-muted">
                Recorded with the attempt. It changes only when the design comes up for review again, not its
                score.
              </p>
            </Card>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <Button variant="ghost" disabled={position <= 0} onClick={() => setView(views[position - 1]!)}>
              ← Previous
            </Button>
            <div className="flex flex-wrap gap-2">
              {!locked && (
                <Button
                  variant="primary"
                  icon="lock"
                  onClick={lockBaseline}
                  disabled={!ws.graph.nodes.length}
                  title={ws.graph.nodes.length ? undefined : 'Draw at least one component first'}
                >
                  Lock baseline design
                </Button>
              )}
              {ws.phase === 'baseline-locked' && (
                <Button
                  variant="primary"
                  onClick={reveal}
                  disabled={!ws.confidence}
                  title={ws.confidence ? undefined : 'Say how sure you are first'}
                >
                  Reveal the reference
                </Button>
              )}
              {position < STAGES.length - 1 && <Button onClick={() => setView(views[position + 1]!)}>Next →</Button>}
            </div>
          </div>
          {!locked && (
            <p className="text-xs text-muted">
              Locking the baseline freezes your answers and diagram so the failure scenarios test the design you
              actually proposed. You can then work the scenarios or reveal the reference straight away.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function StageView({
  scenario,
  ws,
  stage,
  number,
  update,
  updateStudio,
  openInjections,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  stage: Stage
  number: number
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
  updateStudio: (s: StudioWork) => void
  openInjections: () => void
}) {
  const studio = studioOf(ws)
  const locked = ws.phase !== 'draft'
  const guided = studio.mode === 'guided' || ws.phase === 'revealed'
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {number}. {stage.title}
        </h2>
        {guided && <p className="mt-1 text-[14px] text-muted">{stage.guidance}</p>}
      </div>
      {stage.sections.map((k) => (
        <SectionView
          key={k}
          scenario={scenario}
          ws={ws}
          sectionKey={k}
          heading={stage.sections.length > 1 || SECTION_LABEL[k] !== stage.title ? SECTION_LABEL[k] : null}
          update={update}
        />
      ))}
      {stage.panels.includes('workbench') && <WorkbenchPanel studio={studio} update={updateStudio} />}
      {stage.panels.includes('groups') && (
        <>
          <AnnotationsPanel graph={ws.graph} studio={studio} update={updateStudio} locked={locked} />
          <GroupsPanel graph={ws.graph} studio={studio} update={updateStudio} locked={locked} />
        </>
      )}
      {stage.panels.includes('decisions') && (
        <DecisionsPanel scenario={scenario} ws={ws} studio={studio} update={updateStudio} />
      )}
      {stage.panels.includes('decisions') && (
        <div className="flex justify-end">
          <SummaryDownload scenario={scenario} ws={ws} />
        </div>
      )}
      {stage.panels.includes('workflows') && (
        <WorkflowsPanel graph={ws.graph} studio={studio} update={updateStudio} locked={locked} />
      )}
      {stage.register && <RegisterPanel scenario={scenario} stage={stage} studio={studio} update={updateStudio} />}
      {stage.panels.includes('notes') && (
        <NotesPanel stage={stage} studio={studio} update={updateStudio} locked={locked} />
      )}
      {stage.panels.includes('injections') && (
        <Card className="p-5 text-[14px]">
          {locked ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Your baseline is locked. Work through the scenario’s failure injections against it.</span>
              <Button size="sm" icon="flag" onClick={openInjections}>
                Open the failure scenarios
              </Button>
            </div>
          ) : (
            <span className="text-muted">
              The failure scenarios open once you lock the baseline design, so they test the design you committed to.
            </span>
          )}
        </Card>
      )}
    </div>
  )
}

function SectionView({
  scenario,
  ws,
  sectionKey,
  heading,
  update,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  sectionKey: SectionKey
  heading: string | null
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
}) {
  const section = scenario.sections[sectionKey]
  const locked = ws.phase !== 'draft'
  const revealed = ws.phase === 'revealed'
  const showPrompts = revealed || studioOf(ws).mode === 'guided'
  return (
    <Card className="p-5">
      {heading && <h3 className="mb-2 text-base font-semibold">{heading}</h3>}
      <RichText text={section.brief} />
      {showPrompts && section.prompts.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px]">
          {section.prompts.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      {sectionKey === 'capacity' && <CapacityPanel scenario={scenario} ws={ws} update={update} />}
      {sectionKey === 'architecture' && (
        <div className="mt-4 space-y-4">
          <DesignEditor
            graph={ws.graph}
            onChange={(graph: ArchGraph) => update({ graph })}
            readOnly={locked}
            title="Your architecture"
            exportName={`${scenario.id}-design`}
          />
          {locked ? (
            <ChecklistPanel scenario={scenario} ws={ws} update={update} />
          ) : (
            <p className="text-[13px] text-muted">
              The structural checklist appears after you lock the baseline, so it judges the design you committed to.
            </p>
          )}
        </div>
      )}
      {(section.prompts.length > 0 || sectionKey === 'architecture') && (
        <label className="mt-4 block">
          <span className="mb-1 block text-[13px] font-medium">
            {sectionKey === 'architecture' ? 'Explain the main flows and why each component is there' : 'Your answer'}
          </span>
          <Textarea
            rows={sectionKey === 'architecture' ? 5 : 7}
            value={ws.sectionAnswers[sectionKey] ?? ''}
            disabled={locked}
            onChange={(e) => update({ sectionAnswers: { ...ws.sectionAnswers, [sectionKey]: e.target.value } })}
            placeholder={locked ? 'No answer written.' : 'Write as you would explain it to an interviewer.'}
          />
        </label>
      )}
      {revealed && (
        <div className="mt-5 space-y-3 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Reference</h3>
          <RichText text={section.reference} />
          {section.rubric.length > 0 && (
            <>
              <h3 className="pt-2 text-sm font-semibold">Did your answer cover these?</h3>
              <RubricChecklist
                rubric={section.rubric}
                ticked={ws.selfAssessment}
                idPrefix={`${sectionKey}:`}
                onChange={(selfAssessment) => update({ selfAssessment })}
              />
            </>
          )}
        </div>
      )}
    </Card>
  )
}

function CapacityPanel({
  scenario,
  ws,
  update,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
}) {
  const results = gradeCapacity(scenario, ws.capacityAnswers)
  const showWorked = ws.phase === 'revealed' || studioOf(ws).mode === 'guided'
  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-md border border-line bg-surface-2 p-3">
        <p className="mb-2 text-[13px] font-semibold">Givens</p>
        <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          {scenario.capacity.givens.map((g, i) => (
            <div key={i} className="flex justify-between gap-3 border-b border-line py-1 last:border-0">
              <dt className="text-muted">{g.label}</dt>
              <dd className="text-right font-medium tabular-nums">{g.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ol className="space-y-3">
        {scenario.capacity.steps.map((step, i) => {
          const frozen = ws.phase !== 'draft'
          const isLocked = ws.capacityLocked.includes(step.id) || frozen
          const result = results[i]!
          const value = ws.capacityAnswers[step.id]
          return (
            <li key={step.id} className="rounded-md border border-line p-3">
              <div className="flex gap-2">
                <span className="font-mono text-[13px] text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <RichText text={step.prompt} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      step="any"
                      className="w-44"
                      aria-label={`Estimate for step ${i + 1}, in ${step.unit}`}
                      value={value ?? ''}
                      disabled={isLocked}
                      onChange={(e) => {
                        const next = { ...ws.capacityAnswers }
                        if (e.target.value === '' || !Number.isFinite(Number(e.target.value))) delete next[step.id]
                        else next[step.id] = Number(e.target.value)
                        update({ capacityAnswers: next })
                      }}
                    />
                    <span className="text-[13px] text-muted">{step.unit}</span>
                    {!isLocked && (
                      <Button
                        size="sm"
                        icon="lock"
                        disabled={value === undefined}
                        onClick={() => update({ capacityLocked: [...ws.capacityLocked, step.id] })}
                      >
                        Lock in
                      </Button>
                    )}
                    {isLocked && value === undefined && <Badge tone="neutral">Not answered</Badge>}
                    {isLocked && value !== undefined && (
                      <Badge tone={result.credit === 1 ? 'ok' : result.credit > 0 ? 'warn' : 'bad'}>
                        {result.credit === 1
                          ? `Within ${step.fullWithinPct}%`
                          : result.credit > 0
                            ? 'Right order of magnitude'
                            : 'Off by more than the tolerance'}
                      </Badge>
                    )}
                  </div>
                  {isLocked && showWorked && (
                    <div className="mt-3 rounded-md bg-surface-2 p-3">
                      <p className="mb-1 text-[13px] font-medium">
                        Worked solution: {step.expected.toLocaleString('en-GB')} {step.unit}
                      </p>
                      <RichText text={step.worked} />
                    </div>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-muted">
        Each estimate gets full credit within the stated tolerance and half credit within a wider factor.{' '}
        {showWorked
          ? 'Locking a step shows its worked solution, so the next step starts from correct numbers.'
          : 'In interview mode the worked solutions appear when you reveal the reference.'}
      </p>
    </div>
  )
}

function ChecklistPanel({
  scenario,
  ws,
  update,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
}) {
  const results = evaluateChecks(ws.graph, scenario.checks)
  const summary = summarizeChecks(results, ws.overriddenChecks)
  const order = { required: 0, 'anti-pattern': 1, recommended: 2 } as const
  const sorted = [...results].sort((a, b) => order[a.check.severity] - order[b.check.severity])
  return (
    <Card className="bg-surface">
      <CardHeader
        title="Structural checklist"
        description={`Required ${summary.requiredPassed} of ${summary.requiredTotal} · anti-patterns avoided ${summary.antiPatternsAvoided} of ${summary.antiPatternsTotal} · recommended ${summary.recommendedPassed} of ${summary.recommendedTotal}`}
      />
      <ul className="divide-y divide-line">
        {sorted.map(({ check, passed }) => {
          const overridden = ws.overriddenChecks.includes(check.id)
          return (
            <li key={check.id} className="px-4 py-2.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex h-5 w-5 items-center justify-center rounded-full',
                    passed ? 'bg-ok-soft text-ok' : overridden ? 'bg-surface-2 text-muted' : 'bg-bad-soft text-bad',
                  )}
                  aria-hidden="true"
                >
                  <Icon name={passed ? 'check' : 'x'} size={12} />
                </span>
                <span className="min-w-0 flex-1 font-medium">
                  <span className="sr-only">
                    {passed ? 'Satisfied: ' : overridden ? 'Overridden: ' : 'Not satisfied: '}
                  </span>
                  {check.title}
                </span>
                <Badge
                  tone={
                    check.severity === 'required' ? 'accent' : check.severity === 'anti-pattern' ? 'warn' : 'neutral'
                  }
                >
                  {check.severity === 'anti-pattern'
                    ? 'Anti-pattern to avoid'
                    : check.severity === 'required'
                      ? 'Required'
                      : 'Recommended'}
                </Badge>
              </div>
              <Collapsible title="Why this matters" className="mt-1 pl-7">
                <RichText text={check.rationale} />
              </Collapsible>
              {!passed && check.severity !== 'recommended' && ws.phase !== 'draft' && (
                <div className="mt-1 pl-7">
                  <Checkbox
                    checked={overridden}
                    onChange={(on) =>
                      update({
                        overriddenChecks: on
                          ? [...ws.overriddenChecks, check.id]
                          : ws.overriddenChecks.filter((x) => x !== check.id),
                      })
                    }
                  >
                    My design handles this differently (self-declared: explain it in the architecture answer)
                  </Checkbox>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="border-t border-line px-4 py-2 text-xs text-muted">
        The checklist reads component kinds and connections only. It cannot judge reasoning, and a design can be sound
        while failing a check, which is why each one can be overridden. It is reported separately from your
        self-assessment.
      </p>
    </Card>
  )
}

const ANALYSIS_FIELDS: readonly { key: keyof InjectionAnalysis; label: string }[] = [
  { key: 'symptoms', label: 'What users and dashboards show' },
  { key: 'mitigation', label: 'Mitigation now' },
  { key: 'correction', label: 'Permanent correction' },
  { key: 'tradeoffs', label: 'Trade-offs of your response' },
]

function InjectionsView({
  scenario,
  ws,
  update,
  updateStudio,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
  updateStudio: (s: StudioWork) => void
}) {
  const revealed = ws.phase === 'revealed'
  const [editing, setEditing] = useState<string | null>(null)
  const workOf = (id: string): InjectionWork =>
    ws.injections[id] ?? { graph: ws.graph, explanation: '', alreadyHandled: false }
  const setWork = (id: string, patch: Partial<InjectionWork>) =>
    update({ injections: { ...ws.injections, [id]: { ...workOf(id), ...patch } } })

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="text-lg font-semibold">Failure scenarios</h2>
        <p className="mt-1 text-[14px]">
          Each scenario hits your locked baseline. Either revise the diagram, or explain why the baseline already copes.
          Interviewers probe exactly this: what breaks, what the user sees, and what you change.{' '}
          {revealed ? '' : 'You can reveal the reference at any point.'}
        </p>
        <p className="mt-2 text-[13px] text-muted">
          These are reasoning exercises: your design is not simulated, and nothing here claims to predict how an
          arbitrary architecture behaves. Your locked baseline stays as it was; revised diagrams and revision decisions
          are kept separately.
        </p>
      </Card>
      {scenario.injections.map((inj, i) => {
        const work = workOf(inj.id)
        const revised = work.graph !== ws.graph && JSON.stringify(work.graph) !== JSON.stringify(ws.graph)
        const answered = Boolean(work.explanation.trim())
        return (
          <Card key={inj.id} className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] text-muted">{i + 1}</span>
              <h3 className="font-semibold">{INJECTION_LABEL[inj.kind]}</h3>
              {answered && <Badge tone="ok">Answered</Badge>}
              {revised && <Badge tone="accent">Diagram revised</Badge>}
              {work.alreadyHandled && <Badge>Baseline already handles it</Badge>}
            </div>
            <RichText text={inj.narrative} className="mt-2" />
            {inj.studio && (
              <dl className="mt-3 grid gap-3 text-[14px] md:grid-cols-3">
                <div>
                  <dt className="text-[13px] font-semibold">Before it happens</dt>
                  <dd>
                    <RichText text={inj.studio.initialState} />
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] font-semibold">Trigger</dt>
                  <dd>
                    <RichText text={inj.studio.trigger} />
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] font-semibold">What is observed</dt>
                  <dd>
                    <RichText text={inj.studio.symptoms} />
                  </dd>
                </div>
              </dl>
            )}
            <div className="mt-2 rounded-md border-l-2 border-accent bg-surface-2 px-3 py-2">
              <RichText text={inj.ask} />
            </div>
            <div className="mt-3 space-y-3">
              <Checkbox
                checked={work.alreadyHandled}
                disabled={revealed}
                onChange={(alreadyHandled) => setWork(inj.id, { alreadyHandled })}
              >
                My baseline already handles this
              </Checkbox>
              <Textarea
                rows={5}
                aria-label={`Your response to: ${INJECTION_LABEL[inj.kind]}`}
                placeholder={
                  work.alreadyHandled
                    ? 'Explain which part of the design copes, and what the user sees meanwhile.'
                    : 'What breaks, what the user sees, and what you change.'
                }
                value={work.explanation}
                disabled={revealed}
                onChange={(e) => setWork(inj.id, { explanation: e.target.value })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                {ANALYSIS_FIELDS.map((f) => (
                  <label key={f.key} className="block">
                    <span className="mb-1 block text-[13px] font-medium">{f.label}</span>
                    <Textarea
                      rows={2}
                      value={work.analysis?.[f.key] ?? ''}
                      disabled={revealed}
                      onChange={(e) =>
                        setWork(inj.id, {
                          analysis: {
                            symptoms: '',
                            mitigation: '',
                            correction: '',
                            tradeoffs: '',
                            ...work.analysis,
                            [f.key]: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              {!revealed && !work.alreadyHandled && (
                <Button size="sm" onClick={() => setEditing(editing === inj.id ? null : inj.id)}>
                  {editing === inj.id
                    ? 'Close the diagram'
                    : revised
                      ? 'Edit the revised diagram'
                      : 'Revise the diagram'}
                </Button>
              )}
              {editing === inj.id && !revealed && (
                <DesignEditor
                  graph={work.graph}
                  onChange={(graph) => setWork(inj.id, { graph })}
                  title={`Revised design: ${INJECTION_LABEL[inj.kind]}`}
                  exportName={`${scenario.id}-${inj.id}`}
                />
              )}
              {revealed && revised && <ArchDiagram graph={work.graph} title="Your revised design" />}
              <DecisionsPanel
                scenario={scenario}
                ws={ws}
                studio={studioOf(ws)}
                update={updateStudio}
                injectionId={inj.id}
              />
            </div>
            {revealed && (
              <div className="mt-4 space-y-3 border-t border-line pt-4">
                <h4 className="text-sm font-semibold">Reference</h4>
                <RichText text={inj.reference} />
                {inj.studio && (
                  <dl className="grid gap-3 text-[14px] md:grid-cols-2">
                    {(
                      [
                        ['Components involved', inj.studio.components.join(', ')],
                        ['Expected reasoning', inj.studio.reasoning],
                        ['Mitigation', inj.studio.mitigation],
                        ['Permanent correction', inj.studio.correction],
                        ['Trade-offs', inj.studio.tradeoffs],
                      ] as const
                    ).map(([label, text]) => (
                      <div key={label}>
                        <dt className="text-[13px] font-semibold">{label}</dt>
                        <dd>
                          <RichText text={text} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
                <h4 className="pt-1 text-sm font-semibold">Tempting moves that make it worse</h4>
                <ul className="space-y-2">
                  {inj.wrongTurns.map((w, j) => (
                    <li key={j} className="rounded-md border border-line px-3 py-2 text-[13px]">
                      <p className="font-medium">{w.text}</p>
                      <RichText text={w.why} className="mt-1 text-muted" />
                    </li>
                  ))}
                </ul>
                <h4 className="pt-1 text-sm font-semibold">Did your response cover these?</h4>
                <RubricChecklist
                  rubric={inj.rubric}
                  ticked={ws.selfAssessment}
                  idPrefix={`injection:${inj.id}:`}
                  onChange={(selfAssessment) => update({ selfAssessment })}
                />
              </div>
            )}
          </Card>
        )
      })}
    </div>
  )
}

function ResultsView({
  scenario,
  ws,
  update,
  updateStudio,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  update: (p: Partial<DesignWorkspace>) => DesignWorkspace
  updateStudio: (s: StudioWork) => void
}) {
  const score = scoreLab(scenario, ws)
  const studio = studioOf(ws)
  const judgment = scenario.studio?.judgment ?? GENERAL_JUDGMENT
  const earlier = earlierSelfAssessment(scenario, ws.selfAssessment, studio.decisions)
  const judgmentTicked = judgment.filter((c) => ws.selfAssessment[`judgment:${c.id}`]).length
  const assessor = studio.assessor ?? 'self'
  const liveDecisions = studio.decisions.filter((d) => d.status !== 'superseded')
  const savedAttempt = useApp((s) => (ws.attemptId ? s.attempts.find((a) => a.id === ws.attemptId) : undefined))

  const save = () => {
    const attempt = buildDesignAttempt({
      scenario,
      ws,
      score,
      previous: savedAttempt,
      id: newId(),
      time: now(),
      judgment: { assessor, ticked: judgmentTicked, total: judgment.length },
      decisions: studio.decisions.length,
    })
    recordAttempts([attempt])
    update({ attemptId: attempt.id })
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="text-lg font-semibold">Results</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Capacity estimates"
            value={percent(score.capacityFraction)}
            hint={`${score.capacity.filter((c) => c.credit === 1).length} of ${score.capacity.length} within tolerance`}
          />
          <Stat
            label="Structural checklist"
            value={`${score.checklist.requiredPassed + score.checklist.antiPatternsAvoided} of ${score.checklist.requiredTotal + score.checklist.antiPatternsTotal}`}
            hint={`${score.checklist.recommendedPassed} of ${score.checklist.recommendedTotal} recommended${ws.overriddenChecks.length ? `; ${ws.overriddenChecks.length} overridden by you (self-declared: left out of the lab score here, counted as failed for concept evidence)` : ''}`}
          />
          <Stat
            label="Self-assessment"
            value={`${score.rubricTicked} of ${score.rubricTotal}`}
            hint="Rubric points you ticked"
          />
          <Stat label="Lab score" value={percent(score.score)} hint="0.4 × automatic + 0.6 × 0.85 × self-assessed" />
        </div>
        <p className="mt-3 text-[13px] text-muted">
          Tick the rubric under each section and failure scenario before saving: your self-assessment is 60% of the
          score. The automatic part sees only numbers and connections. For concept progress a design counts as your own
          assessment of your reasoning, never as an automatically graded answer.{' '}
          <Link className="underline" to="/analytics/scoring">
            How scores work
          </Link>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={save}>
            {savedAttempt ? 'Update the saved result' : 'Save this result'}
          </Button>
          {savedAttempt && (
            <span className="text-[13px] text-muted">
              Saved {formatDateTime(savedAttempt.answeredAt)}
              {typeof (savedAttempt.response as { updatedAt?: unknown } | null)?.updatedAt === 'number'
                ? `, updated ${formatDateTime((savedAttempt.response as { updatedAt: number }).updatedAt)}`
                : ''}{' '}
              at {percent(savedAttempt.grading.raw)}. Updating keeps that date when the result counts the same for concept progress;
              if it would count differently, it is saved as a new answer dated now, given after you saw the reference.
            </span>
          )}
          <span className="text-[13px] text-muted">
            Mode:{' '}
            {recordedMode(ws) === 'interview'
              ? 'interview, with no guidance shown'
              : ws.studio?.mode === 'interview'
                ? 'guided (guidance was shown during an interview-mode attempt)'
                : 'guided'}
            .
          </span>
          <SummaryDownload scenario={scenario} ws={ws} />
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-base font-semibold">Architectural judgment</h2>
        <p className="mt-1 text-[13px] text-muted">
          The structural checklist below is deterministic: it reads component kinds and connections. Judgment is not: it
          is assessed here by you or by someone reviewing your design as an interviewer. Using Kafka, Redis or
          microservices earns nothing by itself, and a simpler design that meets the requirements satisfies every
          criterion. These ticks are recorded with the saved result but are not part of the lab score.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Segmented
            label="Assessed by"
            value={assessor}
            options={[
              { value: 'self', label: 'Myself' },
              { value: 'interviewer', label: 'An interviewer' },
            ]}
            onChange={(a) => updateStudio({ ...studio, assessor: a })}
          />
          <span className="text-[13px] text-muted">
            {judgmentTicked} of {judgment.length} criteria met
            {scenario.studio ? ' (criteria written for this scenario)' : ' (general criteria)'}
          </span>
        </div>
        <div className="mt-3">
          <RubricChecklist
            rubric={judgment}
            ticked={ws.selfAssessment}
            idPrefix="judgment:"
            onChange={(selfAssessment) => update({ selfAssessment })}
          />
        </div>
      </Card>

      {earlier && (
        <Card className="p-5">
          <h2 className="text-base font-semibold">Your earlier self-assessment</h2>
          <p className="mt-1 text-[13px] text-muted">
            This scenario now has criteria written for it. Before that, you ticked these general criteria. They are
            kept as you left them and shown here for reference; they cannot be changed.
          </p>
          {earlier.judgment.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">General judgment criteria you ticked</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px]">
                {earlier.judgment.map((c) => (
                  <li key={c.id}>{c.text}</li>
                ))}
              </ul>
            </>
          )}
          {earlier.records.map(({ record, criteria }) => (
            <section key={record.id} className="mt-3">
              <h3 className="text-sm font-semibold">{record.title}: decision criteria you ticked</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px]">
                {criteria.map((c) => (
                  <li key={c.id}>{c.text}</li>
                ))}
              </ul>
            </section>
          ))}
        </Card>
      )}

      <Card className="p-5">
        <h2 className="text-base font-semibold">Decisions</h2>
        {studio.decisions.length === 0 && (
          <p className="mt-1 text-[13px] text-muted">
            You recorded no decisions. Open the “Decisions and trade-offs” stage to see how they work; the design is now
            closed, so new records are not possible in this attempt.
          </p>
        )}
        {scenario.studio ? (
          <>
            <p className="mt-1 text-[13px] text-muted">
              For each decision this scenario turns on, read what a sound record weighs and tick what your records
              covered. The considerations are not an answer key: a different choice with sound reasoning meets them.
            </p>
            {studio.decisions.length > 0 && (
              <ul className="mt-3 space-y-2">
                {studio.decisions.map((d) => (
                  <li key={d.id}>
                    <Collapsible
                      title={`${d.title}${d.status === 'superseded' ? ' (superseded)' : d.phase === 'revision' ? ' (revision)' : ''}`}
                    >
                      <DecisionBody d={d} />
                    </Collapsible>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 space-y-5">
              {scenario.studio.decisions.map((c) => (
                <section key={c.id} className="space-y-2">
                  <h3 className="font-semibold">{c.topic}</h3>
                  <RichText text={c.considerations} />
                  <RubricChecklist
                    rubric={c.rubric}
                    ticked={ws.selfAssessment}
                    idPrefix={`decision:${c.id}:`}
                    onChange={(selfAssessment) => update({ selfAssessment })}
                  />
                </section>
              ))}
            </div>
          </>
        ) : (
          liveDecisions.length > 0 && (
            <>
              <p className="mt-1 text-[13px] text-muted">
                This scenario uses the general Studio workflow, so each record is checked against what any sound
                decision record does.
              </p>
              <div className="mt-3 space-y-5">
                {liveDecisions.map((d) => (
                  <section key={d.id} className="space-y-2">
                    <h3 className="font-semibold">{d.title}</h3>
                    <Collapsible title="Your record">
                      <DecisionBody d={d} />
                    </Collapsible>
                    <RubricChecklist
                      rubric={DECISION_RUBRIC}
                      ticked={ws.selfAssessment}
                      idPrefix={`adr:${d.id}:`}
                      onChange={(selfAssessment) => update({ selfAssessment })}
                    />
                  </section>
                ))}
              </div>
            </>
          )
        )}
      </Card>

      {scenario.studio && (
        <Card className="p-5">
          <h2 className="text-base font-semibold">Reference invariants and workflows</h2>
          <h3 className="mt-3 text-sm font-semibold">Invariants</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {scenario.studio.invariants.map((inv, i) => (
              <li key={i}>
                <RichText text={inv} />
              </li>
            ))}
          </ul>
          {scenario.studio.workflows.map((w) => (
            <section key={w.title} className="mt-4">
              <h3 className="text-sm font-semibold">{w.title}</h3>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-[14px]">
                {w.steps.map((st, i) => (
                  <li key={i}>{st}</li>
                ))}
              </ol>
            </section>
          ))}
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold">Your design and the reference</h2>
        <div className="grid gap-4 xl:grid-cols-2">
          <div>
            <p className="mb-2 text-[13px] font-medium">Your baseline</p>
            <ArchDiagram graph={ws.graph} title="Your baseline design" />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-medium">Reference: {scenario.variants[0]!.title}</p>
            <ArchDiagram
              graph={scenario.variants[0]!.graph}
              title={`Reference design: ${scenario.variants[0]!.title}`}
            />
          </div>
        </div>
        <ChecklistPanel scenario={scenario} ws={ws} update={update} />
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 text-base font-semibold">Alternatives and trade-offs</h2>
        <p className="mb-3 text-[13px] text-muted">
          The first design is the primary reference. The others are sound too; they suit different constraints.
        </p>
        <div className="space-y-5">
          {scenario.variants.map((v, i) => (
            <section key={v.id} className="space-y-2">
              <h3 className="flex items-center gap-2 font-semibold">
                {v.title} {i === 0 && <Badge tone="accent">Primary reference</Badge>}
              </h3>
              <ArchDiagram graph={v.graph} title={v.title} />
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-1 text-[13px] font-medium">When to prefer it</p>
                  <RichText text={v.whenToPrefer} />
                </div>
                <div>
                  <p className="mb-1 text-[13px] font-medium">Trade-offs</p>
                  <RichText text={v.tradeoffs} />
                </div>
              </div>
            </section>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold">Follow-up questions an interviewer might ask</h2>
        <FollowUps followUps={scenario.followUps} />
      </Card>
      <Card className="p-5">
        <h2 className="mb-3 text-base font-semibold">References</h2>
        <References references={scenario.references} />
      </Card>
    </div>
  )
}
