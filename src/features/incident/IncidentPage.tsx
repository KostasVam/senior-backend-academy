import { useMemo } from 'react'
import { LabConnections } from '@/features/explorer/LabConnections'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { deleteSession, recordAttempts, saveSession, useApp, useContent, useDerived } from '@/app/store'
import { ASSISTANCE_LABEL, classifyEvidence } from '@/domain/evidence/classify'
import { moduleDef } from '@/content/curriculum'
import { newId, now } from '@/domain/clock'
import { EVIDENCE_CATEGORIES, type IncidentScenario } from '@/domain/content/schema'
import { buildIncidentAttempt, incidentRun } from '@/domain/incident/attempt'
import { HYPOTHESIS_STATUS_LABEL, type NotebookHypothesis } from '@/domain/incident/notebook'
import { incidentCapabilities } from '@/domain/incident/capabilities'
import { minutesSpent, mitigationEvidence, revealedEvidence, scoreIncident } from '@/domain/incident/score'
import { createRng } from '@/domain/rng'
import type { Confidence, SessionRecord } from '@/domain/types'
import { ArchDiagram } from '@/ui/ArchDiagram'
import { cn } from '@/ui/cn'
import { Exhibit } from '@/ui/exhibits/Exhibit'
import { DIFFICULTY_LABEL, EVIDENCE_LABEL, formatDateTime } from '@/ui/labels'
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  Meter,
  PageHeader,
  Stat,
  Textarea,
} from '@/ui/primitives'
import { References, RubricChecklist } from '@/ui/question/Feedback'
import { ConfidencePicker } from '@/ui/question/ConfidencePicker'
import { ItemTools } from '@/ui/question/ItemTools'
import { RichText } from '@/ui/RichText'
import { useStopwatch } from '@/ui/useStopwatch'
import { startSession } from '../session/engine'
import { Correlation } from './Correlation'
import { AlternativePaths, DimensionFeedback, Postmortem, type ReviewState } from './IncidentReview'
import { LeadershipPanel } from './LeadershipPanel'
import { Notebook, type EvidenceOption } from './Notebook'

interface IncidentState {
  /** investigate → diagnose (cause and mitigation) → recover (consequences, verification, fix) → debrief. */
  phase: 'investigate' | 'diagnose' | 'recover' | 'debrief'
  steps: string[]
  hypothesisText: string
  hypothesisId?: string
  mitigationIds: string[]
  fixIds: string[]
  notes: string
  notesRubric: Record<string, boolean>
  activeMs: number
  attemptId?: string
  /** Fields added with the Production Incident Lab; runs saved before it lack them. */
  notebook?: NotebookHypothesis[]
  impact?: string
  sideEffects?: string
  verification?: string
  recovered?: 'yes' | 'partly' | 'no' | 'unsure'
  rootCauseGone?: 'yes' | 'no' | 'unsure'
  /** How sure the learner is of the diagnosis, chosen before the debrief (data version 5). */
  confidence?: Confidence
  startersShownAt?: number
  appliedAt?: number
  judgment?: ReviewState['judgment']
  assessor?: ReviewState['assessor']
  postmortem?: ReviewState['postmortem']
  postmortemRubric?: ReviewState['postmortemRubric']
  /**
   * Optional leadership rehearsal (Part 7B). Sessions saved before it lack the key. Read through
   * `sanitizeLeadership`; never part of the attempt or the score.
   */
  leadership?: ReviewState['leadership']
}

const ACTION_KIND_LABEL = {
  metrics: 'Metrics',
  logs: 'Logs',
  traces: 'Traces',
  deploys: 'Deployments',
  'thread-dump': 'Thread dump',
  'db-sessions': 'Database sessions',
  'query-plan': 'Query plan',
  broker: 'Broker state',
  config: 'Configuration',
  pools: 'Connection pools',
  limits: 'Resource limits',
  other: 'Other',
} as const
const RECOVERED_LABEL = { yes: 'Yes', partly: 'Partly', no: 'No', unsure: 'Not sure yet' } as const
const ROOT_GONE_LABEL = { yes: 'Yes', no: 'No', unsure: 'Not sure yet' } as const

const VALUE_TONE = { key: 'ok', supporting: 'accent', low: 'neutral', misleading: 'warn' } as const
const VALUE_LABEL = {
  key: 'Key evidence',
  supporting: 'Supporting',
  low: 'Low value',
  misleading: 'Misleading',
} as const
const VERDICT_TONE = { root: 'ok', contributing: 'accent', wrong: 'bad' } as const
const VERDICT_LABEL = { root: 'Root cause', contributing: 'Contributing factor', wrong: 'Not the cause' } as const
const EFFECT_TONE = { resolves: 'ok', reduces: 'accent', neutral: 'neutral', harmful: 'bad' } as const
const EFFECT_LABEL = {
  resolves: 'Resolves',
  reduces: 'Reduces impact',
  neutral: 'No effect',
  harmful: 'Makes it worse',
} as const
const QUALITY_TONE = { root: 'ok', defense: 'accent', cosmetic: 'neutral', harmful: 'bad' } as const
const QUALITY_LABEL = {
  root: 'Fixes the root cause',
  defense: 'Defence in depth',
  cosmetic: 'Cosmetic',
  harmful: 'Harmful',
} as const

function stateOf(session: SessionRecord): IncidentState {
  return session.state as unknown as IncidentState
}

export function IncidentPage() {
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const content = useContent()
  const scenario = content.incidentById.get(id)
  const sessions = useApp((s) => s.sessions)
  const runs = Object.values(sessions)
    .filter((s) => s.mode === 'incident' && s.itemIds[0] === id)
    .sort((a, b) => b.startedAt - a.startedAt)
  const requested = search.get('run')
  const session =
    (requested ? runs.find((r) => r.id === requested) : undefined) ?? runs.find((r) => r.status === 'active')

  if (!scenario) {
    return (
      <EmptyState title="Incident not found" action={<ButtonLink to="/incidents">All incidents</ButtonLink>}>
        No incident has the id “{id}”.
      </EmptyState>
    )
  }

  const start = () => {
    const initial: IncidentState = {
      phase: 'investigate',
      steps: [],
      hypothesisText: '',
      mitigationIds: [],
      fixIds: [],
      notes: '',
      notesRubric: {},
      activeMs: 0,
    }
    const s = startSession({
      mode: 'incident',
      title: scenario.title,
      itemIds: [scenario.id],
      config: {
        feedback: 'delayed',
        shuffleOptions: true,
        hintsAllowed: false,
        summary: 'Incident investigation',
        params: {},
      },
      state: initial as unknown as Record<string, unknown>,
    })
    navigate(`/incidents/${scenario.id}?run=${s.id}`, { replace: true })
  }

  return (
    <div>
      <PageHeader title={scenario.title} actions={<ItemTools itemId={scenario.id} />} />
      <div className="mb-4 flex flex-wrap gap-1.5 text-xs">
        <Badge>{moduleDef(scenario.module).short}</Badge>
        <Badge>{DIFFICULTY_LABEL[scenario.difficulty]}</Badge>
        <Badge>{scenario.budgetMinutes} min investigation budget</Badge>
      </div>
      {session ? (
        <Run key={session.id} scenario={scenario} session={session} onRestart={start} />
      ) : (
        <Intro scenario={scenario} runs={runs} onStart={start} />
      )}
    </div>
  )
}

function Intro({
  scenario,
  runs,
  onStart,
}: {
  scenario: IncidentScenario
  runs: SessionRecord[]
  onStart: () => void
}) {
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h2 className="text-base font-semibold">How it works</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[14px]">
          <li>Read the alert and the system context, and note the impact you can see.</li>
          <li>Keep hypotheses in the notebook: what supports or contradicts each, and what you will check next.</li>
          <li>
            Choose diagnostic steps. Each costs simulated minutes and reveals evidence; the minutes are educational
            approximations, not real durations. You have {scenario.budgetMinutes} minutes; going over costs points, and
            so does chasing low-value leads. More than one order of steps can be sound.
          </li>
          <li>Commit your own written diagnosis. Only then do you see a list of candidate causes.</li>
          <li>
            Choose an immediate mitigation and say what it could make worse. Apply it, see what happens, and judge
            whether service recovered and whether the root cause is gone.
          </li>
          <li>
            Choose a permanent fix and write a short analysis. The debrief shows an efficient path and why each choice
            helped or hurt. No command is ever executed.
          </li>
        </ol>
        <Button variant="primary" icon="play" className="mt-4" onClick={onStart}>
          Start the investigation
        </Button>
      </Card>
      <LabConnections kind="incident" id={scenario.id} title="Concepts this incident exercises" />
      {runs.length > 0 && (
        <Card>
          <CardHeader title="Previous runs" />
          <ul className="divide-y divide-line">
            {runs.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                <span>{formatDateTime(r.startedAt)}</span>
                <span className="flex items-center gap-3">
                  {r.status === 'submitted' && (
                    <span className="tabular-nums">{scoreIncident(scenario, runOf(stateOf(r))).total}/100</span>
                  )}
                  <ButtonLink size="sm" to={`/incidents/${scenario.id}?run=${r.id}`}>
                    {r.status === 'active' ? 'Continue' : 'Debrief'}
                  </ButtonLink>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

const runOf = incidentRun

function Run({
  scenario,
  session,
  onRestart,
}: {
  scenario: IncidentScenario
  session: SessionRecord
  onRestart: () => void
}) {
  const st = stateOf(session)
  const take = useStopwatch(session.id)
  const set = (patch: Partial<IncidentState>) =>
    saveSession({
      ...session,
      state: { ...st, ...patch, activeMs: st.activeMs + take() } as unknown as Record<string, unknown>,
    })
  // Seeded per run, so the order is stable across reloads and says nothing about value.
  const order = useMemo(() => {
    const rng = createRng(session.seed)
    return {
      steps: rng.shuffle(scenario.steps),
      hypotheses: rng.shuffle(scenario.hypotheses),
      mitigations: rng.shuffle(scenario.mitigations),
      fixes: rng.shuffle(scenario.fixes),
    }
  }, [session.seed, scenario])
  const spent = minutesSpent(scenario, st.steps)
  const applied = st.phase === 'recover' || st.phase === 'debrief'
  const visible = revealedEvidence(scenario, st.steps)
  const afterMitigation = applied ? mitigationEvidence(scenario, st.mitigationIds) : new Set<string>()
  for (const id of afterMitigation) visible.add(id)
  const notebook = st.notebook ?? []
  const evidenceOptions: EvidenceOption[] = scenario.evidence
    .filter((e) => visible.has(e.exhibit.id))
    .map((e) => ({ id: e.exhibit.id, label: e.exhibit.title ? `${e.exhibit.title}: ${e.caption}` : e.caption }))
  const lastStep = scenario.steps.find((s) => s.id === st.steps[st.steps.length - 1])
  const fresh = new Set(lastStep?.reveals ?? [])
  const evidence = scenario.evidence.filter((e) => visible.has(e.exhibit.id))

  const submit = () => {
    const t = now()
    const attemptId = st.attemptId ?? newId()
    // The leadership rehearsal and the postmortem are not read here: the attempt has its usual shape.
    const attempt = buildIncidentAttempt(scenario, session, st, { attemptId, time: t, activeMs: st.activeMs + take() })
    recordAttempts([attempt])
    saveSession({
      ...session,
      status: 'submitted',
      submittedAt: t,
      state: { ...st, phase: 'debrief', attemptId, activeMs: attempt.activeMs } as unknown as Record<string, unknown>,
    })
    window.scrollTo({ top: 0 })
  }

  const header = (
    <div className="space-y-4">
      <Callout tone="bad" title="Alert">
        <RichText text={scenario.alert} />
      </Callout>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-semibold">System context</h2>
        <RichText text={scenario.context.summary} />
        <ArchDiagram graph={scenario.context.graph} title="System context" className="mt-3" />
        <h3 className="mt-4 mb-1 text-[13px] font-semibold">Timeline</h3>
        <ol className="space-y-0.5 text-[13px]">
          {scenario.timeline.map((t, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-16 shrink-0 font-mono text-muted">{t.at}</span>
              <span>{t.text}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )

  const evidencePanel = (
    <Card>
      <CardHeader
        title={`Evidence gathered (${evidence.length})`}
        description="Newest first within each category. Captions say what you are looking at, not what it means."
      />
      <div className="space-y-5 p-4">
        {EVIDENCE_CATEGORIES.filter((c) => evidence.some((e) => e.category === c)).map((c) => (
          <section key={c}>
            <h3 className="mb-2 text-[13px] font-semibold text-muted uppercase">{EVIDENCE_LABEL[c]}</h3>
            <div className="space-y-3">
              {evidence
                .filter((e) => e.category === c)
                .map((e) => (
                  <div
                    key={e.exhibit.id}
                    className={cn(
                      'rounded-md',
                      fresh.has(e.exhibit.id) &&
                        st.phase === 'investigate' &&
                        'ring-2 ring-accent ring-offset-2 ring-offset-surface',
                    )}
                  >
                    <p className="mb-1 text-[13px]">
                      {fresh.has(e.exhibit.id) && st.phase === 'investigate' && (
                        <Badge tone="accent" className="mr-2">
                          New
                        </Badge>
                      )}
                      {afterMitigation.has(e.exhibit.id) && <Badge className="mr-2">After the mitigation</Badge>}
                      {e.caption}
                    </p>
                    <Exhibit exhibit={e.exhibit} />
                  </div>
                ))}
            </div>
          </section>
        ))}
        {!evidence.length && <p className="text-[13px] text-muted">Nothing yet. Choose a diagnostic step.</p>}
      </div>
    </Card>
  )

  if (st.phase === 'investigate') {
    return (
      <div className="space-y-5">
        {header}
        <div className="grid gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
            <Card className="p-4">
              <div className="mb-1 flex items-center justify-between text-[13px]">
                <span className="font-medium">Time used</span>
                <span className={cn('tabular-nums', spent > scenario.budgetMinutes && 'font-semibold text-bad')}>
                  {spent} of {scenario.budgetMinutes} min
                </span>
              </div>
              <Meter
                value={Math.min(1, spent / scenario.budgetMinutes)}
                label="Investigation time used"
                tone={
                  spent > scenario.budgetMinutes ? 'bad' : spent > scenario.budgetMinutes * 0.75 ? 'warn' : 'accent'
                }
              />
              {spent > scenario.budgetMinutes && (
                <p className="mt-2 text-xs text-bad">
                  Over budget: the incident is dragging on while users are affected.
                </p>
              )}
            </Card>
            <Card>
              <CardHeader
                title="Diagnostic steps"
                description="Minutes are educational approximations. Nothing is executed."
              />
              <ul className="divide-y divide-line">
                {order.steps.map((s) => {
                  const taken = st.steps.includes(s.id)
                  return (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                      <span className={cn('min-w-0 flex-1', taken && 'text-muted line-through')}>
                        {s.label}
                        {s.kind && (
                          <span className="mt-0.5 block text-xs text-muted no-underline">
                            {ACTION_KIND_LABEL[s.kind]}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted tabular-nums">{s.costMinutes} min</span>
                      <Button
                        size="sm"
                        disabled={taken}
                        onClick={() => set({ steps: [...st.steps, s.id] })}
                        aria-label={`${s.label}, ${s.costMinutes} minutes`}
                      >
                        {taken ? 'Done' : 'Run'}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            </Card>
            <Card className="p-4">
              <label className="block">
                <span className="mb-1 block text-[13px] font-medium">Impact so far</span>
                <Textarea
                  rows={2}
                  value={st.impact ?? ''}
                  onChange={(e) => set({ impact: e.target.value })}
                  placeholder="Who is affected, how badly, since when?"
                />
              </label>
            </Card>
            <Card className="p-4">
              <label className="block">
                <span className="mb-1 block text-[13px] font-medium">Your diagnosis</span>
                <Textarea
                  rows={4}
                  value={st.hypothesisText}
                  onChange={(e) => set({ hypothesisText: e.target.value })}
                  placeholder="What do you think is happening, and which evidence supports it?"
                />
              </label>
              <Button
                variant="primary"
                className="mt-3 w-full"
                disabled={st.hypothesisText.trim().length < 15}
                onClick={() => set({ phase: 'diagnose' })}
              >
                Commit and see the candidate causes
              </Button>
              <p className="mt-2 text-xs text-muted">
                Committing ends the investigation: you cannot gather more evidence after seeing the list.
              </p>
            </Card>
          </div>
          <div className="min-w-0 space-y-5">
            <Notebook
              scenario={scenario}
              notebook={notebook}
              evidence={evidenceOptions}
              takenSteps={st.steps}
              startersShown={st.startersShownAt !== undefined}
              onChange={(next) => set({ notebook: next })}
              onShowStarters={() => set({ startersShownAt: now() })}
            />
            <Correlation scenario={scenario} visible={visible} />
            {evidencePanel}
          </div>
        </div>
      </div>
    )
  }

  if (st.phase === 'diagnose') {
    return (
      <div className="space-y-5">
        <Callout tone="info" title="Your diagnosis">
          <p className="whitespace-pre-wrap">{st.hypothesisText}</p>
        </Callout>
        <Card className="p-5">
          <fieldset>
            <legend className="text-base font-semibold">Which statement best describes the root cause?</legend>
            <div className="mt-3 space-y-2">
              {order.hypotheses.map((h) => (
                <label
                  key={h.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 text-[14px] hover:bg-surface-2',
                    st.hypothesisId === h.id ? 'border-accent bg-accent-soft' : 'border-line',
                  )}
                >
                  <input
                    type="radio"
                    name="hypothesis"
                    className="mt-1"
                    checked={st.hypothesisId === h.id}
                    onChange={() => set({ hypothesisId: h.id })}
                  />
                  <span>{h.statement}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
        <Card className="p-5">
          <fieldset>
            <legend className="text-base font-semibold">Immediate mitigation</legend>
            <p className="mt-1 text-[13px] text-muted">
              What do you do right now to restore service? Choose every action you would take.
            </p>
            <div className="mt-3 space-y-2">
              {order.mitigations.map((m) => (
                <Checkbox
                  key={m.id}
                  checked={st.mitigationIds.includes(m.id)}
                  onChange={(on) =>
                    set({
                      mitigationIds: on ? [...st.mitigationIds, m.id] : st.mitigationIds.filter((x) => x !== m.id),
                    })
                  }
                >
                  {m.text}
                </Checkbox>
              ))}
            </div>
          </fieldset>
        </Card>
        <Card className="p-5">
          <label className="block">
            <span className="mb-1 block text-base font-semibold">Side effects</span>
            <span className="mb-2 block text-[13px] text-muted">
              What could the chosen mitigation make worse, for whom, and how would you notice? Mitigations are not free.
            </span>
            <Textarea rows={3} value={st.sideEffects ?? ''} onChange={(e) => set({ sideEffects: e.target.value })} />
          </label>
        </Card>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            disabled={!st.hypothesisId || !st.mitigationIds.length || (st.sideEffects ?? '').trim().length < 10}
            onClick={() => set({ phase: 'recover', appliedAt: now() })}
          >
            Apply the mitigation
          </Button>
          {(!st.hypothesisId || !st.mitigationIds.length || (st.sideEffects ?? '').trim().length < 10) && (
            <span className="self-center text-[13px] text-muted">
              Choose a cause and at least one mitigation, and say what it could make worse.
            </span>
          )}
          <span className="self-center text-xs text-muted">Applying locks the cause and the mitigation you chose.</span>
        </div>
      </div>
    )
  }

  if (st.phase === 'recover') {
    const chosen = scenario.mitigations.filter((m) => st.mitigationIds.includes(m.id))
    const ready = st.fixIds.length > 0 && Boolean(st.recovered) && Boolean(st.rootCauseGone) && Boolean(st.confidence)
    return (
      <div className="space-y-5">
        <Card className="p-5">
          <h2 className="text-base font-semibold">After the mitigation</h2>
          <ul className="mt-2 space-y-3 text-[14px]">
            {chosen.map((m) => (
              <li key={m.id}>
                <p className="font-medium">{m.text}</p>
                {m.consequence ? (
                  <RichText text={m.consequence} className="mt-1" />
                ) : (
                  <p className="mt-1 text-[13px] text-muted">
                    This incident does not describe the visible effect of this action; the debrief explains it.
                  </p>
                )}
              </li>
            ))}
          </ul>
          {afterMitigation.size > 0 && (
            <p className="mt-3 text-[13px] text-muted">
              New evidence from after the mitigation is in the evidence panel below, marked “After the mitigation”.
            </p>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold">Verify recovery</h2>
          <p className="mt-1 text-[13px] text-muted">
            Service recovering and the root cause being gone are different claims. Say which signals you rely on for
            each.
          </p>
          <Textarea
            rows={3}
            className="mt-2"
            aria-label="Signals that verify recovery"
            placeholder="Which signals show recovery, and what will you keep watching?"
            value={st.verification ?? ''}
            onChange={(e) => set({ verification: e.target.value })}
          />
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-1 text-[13px] font-medium">Has service recovered?</legend>
              <div className="flex flex-wrap gap-3 text-[13px]">
                {(Object.keys(RECOVERED_LABEL) as (keyof typeof RECOVERED_LABEL)[]).map((k) => (
                  <label key={k} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="recovered"
                      checked={st.recovered === k}
                      onChange={() => set({ recovered: k })}
                    />
                    {RECOVERED_LABEL[k]}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-[13px] font-medium">Is the root cause eliminated?</legend>
              <div className="flex flex-wrap gap-3 text-[13px]">
                {(Object.keys(ROOT_GONE_LABEL) as (keyof typeof ROOT_GONE_LABEL)[]).map((k) => (
                  <label key={k} className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="root-gone"
                      checked={st.rootCauseGone === k}
                      onChange={() => set({ rootCauseGone: k })}
                    />
                    {ROOT_GONE_LABEL[k]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </Card>
        <Card className="p-5">
          <fieldset>
            <legend className="text-base font-semibold">Permanent fix</legend>
            <p className="mt-1 text-[13px] text-muted">
              What changes so this cannot happen again? Choose every change you would make.
            </p>
            <div className="mt-3 space-y-2">
              {order.fixes.map((f) => (
                <Checkbox
                  key={f.id}
                  checked={st.fixIds.includes(f.id)}
                  onChange={(on) => set({ fixIds: on ? [...st.fixIds, f.id] : st.fixIds.filter((x) => x !== f.id) })}
                >
                  {f.text}
                </Checkbox>
              ))}
            </div>
          </fieldset>
        </Card>
        <Card className="p-5">
          <label className="block">
            <span className="mb-1 block text-base font-semibold">Status update</span>
            <span className="mb-2 block text-[13px] text-muted">
              As you would post it in the incident channel: impact, cause as far as known, what was done, what comes
              next. Self-assessed in the debrief.
            </span>
            <Textarea rows={6} value={st.notes} onChange={(e) => set({ notes: e.target.value })} />
          </label>
        </Card>
        <Card className="p-5">
          <ConfidencePicker
            legend="How sure are you of your diagnosis, before you see the debrief?"
            value={st.confidence}
            onChange={(confidence) => set({ confidence })}
            shortcuts={false}
          />
          <p className="mt-2 text-xs text-muted">
            Recorded with the attempt. It changes only when the incident comes up for review again, not its score.
          </p>
        </Card>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={!ready} onClick={submit}>
            Submit and see the debrief
          </Button>
          {!ready && (
            <span className="self-center text-[13px] text-muted">
              Answer both recovery questions, choose at least one fix and say how sure you are.
            </span>
          )}
        </div>
        {evidencePanel}
      </div>
    )
  }

  return (
    <Debrief
      scenario={scenario}
      session={session}
      st={st}
      set={set}
      onRestart={onRestart}
      evidencePanel={evidencePanel}
    />
  )
}

function Debrief({
  scenario,
  session,
  st,
  set,
  onRestart,
  evidencePanel,
}: {
  scenario: IncidentScenario
  session: SessionRecord
  st: IncidentState
  set: (p: Partial<IncidentState>) => void
  onRestart: () => void
  evidencePanel: React.ReactNode
}) {
  const score = scoreIncident(scenario, runOf(st))
  const capabilities = incidentCapabilities(score)
  const stepById = new Map(scenario.steps.map((s) => [s.id, s]))
  const otherActive = useApp((s) =>
    Object.values(s.sessions).some(
      (r) => r.mode === 'incident' && r.status === 'active' && r.itemIds[0] === scenario.id && r.id !== session.id,
    ),
  )
  // How the evidence model classified this run, with the history (the 18-hour repeat window included).
  const derived = useDerived()
  const runFact = useMemo(
    () =>
      classifyEvidence(
        derived.attempts.filter((a) => a.itemId === scenario.id && a.itemKind === 'incident'),
        derived.evidenceOptions,
      ).find((f) => f.attempt.sessionId === session.id),
    [derived, scenario.id, session.id],
  )
  const assisted = runFact && !runFact.independent ? runFact.assistance.map((a) => ASSISTANCE_LABEL[a]).join('; ') : undefined

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Debrief</h2>
          <div className="flex gap-2">
            {!otherActive && (
              <Button size="sm" onClick={onRestart}>
                Run it again
              </Button>
            )}
            <Button size="sm" variant="ghost" icon="trash" onClick={() => deleteSession(session.id)}>
              Delete this run
            </Button>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Total" value={`${score.total}/100`} />
          <Stat
            label="Investigation"
            value={`${score.investigation}/30`}
            hint={`${score.keyStepsTaken} of ${score.keyStepsTotal} key steps covered · ${score.minutesSpent} of ${scenario.budgetMinutes} min`}
          />
          <Stat
            label="Root cause"
            value={`${score.rootCause}/30`}
            hint={score.verdict === 'none' ? 'Not chosen' : VERDICT_LABEL[score.verdict]}
          />
          <Stat label="Mitigation" value={`${score.mitigation}/20`} />
          <Stat label="Permanent fix" value={`${score.fix}/20`} />
        </div>
        <Callout tone={capabilities.diagnosisEvidence ? 'ok' : 'warn'} className="mt-3">
          {capabilities.summary}{' '}
          {!capabilities.diagnosisEvidence
            ? 'For concept progress this run does not count as a correct answer: only the diagnosis does, and a good mitigation does not make a wrong diagnosis right.'
            : assisted
              ? `For concept progress this run counts as assisted (${assisted}), not as a diagnosis on your own.`
              : st.startersShownAt !== undefined
                ? 'The common starting hypotheses were shown, so for concept progress this run counts as assisted.'
                : 'For concept progress this run counts as a correct diagnosis.'}
        </Callout>
        <p className="mt-3 text-xs text-muted">
          Recognising a cause in a list is easier than forming one under pressure; compare your own written hypothesis
          with the narrative below. Step values are the author’s judgement.
        </p>
      </Card>

      <DimensionFeedback scenario={scenario} score={score} st={st} set={set} />

      <Card className="p-5">
        <h2 className="mb-2 text-base font-semibold">What happened</h2>
        <RichText text={scenario.debrief.narrative} />
        <h3 className="mt-4 mb-1 text-sm font-semibold">Your diagnosis</h3>
        <p className="rounded-md bg-surface-2 px-3 py-2 text-[14px] whitespace-pre-wrap">{st.hypothesisText}</p>
        {st.impact?.trim() && (
          <>
            <h3 className="mt-4 mb-1 text-sm font-semibold">Impact you noted</h3>
            <p className="rounded-md bg-surface-2 px-3 py-2 text-[14px] whitespace-pre-wrap">{st.impact}</p>
          </>
        )}
      </Card>

      {(st.notebook?.length ?? 0) > 0 && (
        <Card>
          <CardHeader
            title="Your notebook"
            description="How your hypotheses moved as evidence arrived. Changing your mind is part of the method and was not scored."
          />
          <ul className="divide-y divide-line">
            {st.notebook!.map((h) => (
              <li key={h.id} className="px-4 py-2.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 font-medium">{h.statement}</span>
                  <Badge>{HYPOTHESIS_STATUS_LABEL[h.status]}</Badge>
                  <Badge>{h.confidence} confidence</Badge>
                </div>
                <p className="mt-1 text-muted">
                  Written after {h.stepsAtCreation} step{h.stepsAtCreation === 1 ? '' : 's'}
                  {h.history.length > 1 &&
                    `; ${h.history.map((x) => HYPOTHESIS_STATUS_LABEL[x.status].toLowerCase()).join(' → ')}`}
                  {` · ${h.supporting.length} piece${h.supporting.length === 1 ? '' : 's'} of evidence for, ${h.contradicting.length} against`}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(st.sideEffects || st.recovered || scenario.lab) && (
        <Card className="p-5">
          <h2 className="mb-2 text-base font-semibold">Mitigation and recovery</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 text-[14px]">
              {st.sideEffects && (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Side effects you expected</h3>
                  <p className="rounded-md bg-surface-2 px-3 py-2 whitespace-pre-wrap">{st.sideEffects}</p>
                </div>
              )}
              {(st.verification || st.recovered) && (
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Your verification</h3>
                  {st.verification && (
                    <p className="rounded-md bg-surface-2 px-3 py-2 whitespace-pre-wrap">{st.verification}</p>
                  )}
                  <p className="mt-1 text-[13px]">
                    Service recovered: {st.recovered ? RECOVERED_LABEL[st.recovered] : 'not answered'} · Root cause
                    eliminated: {st.rootCauseGone ? ROOT_GONE_LABEL[st.rootCauseGone] : 'not answered'}
                  </p>
                </div>
              )}
            </div>
            {scenario.lab && (
              <div className="space-y-3 text-[14px]">
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Signals that verify recovery</h3>
                  <RichText text={scenario.lab.recovery.signals} />
                </div>
                <div>
                  <h3 className="mb-1 text-sm font-semibold">Recovered, but is the cause gone?</h3>
                  <RichText text={scenario.lab.recovery.rootCause} />
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {scenario.lab && (
        <Card className="p-5">
          <h2 className="mb-2 text-base font-semibold">Evidence that pointed the wrong way</h2>
          <ul className="space-y-3 text-[14px]">
            {scenario.lab.misleading.map((m) => {
              const ev = scenario.evidence.find((e) => e.exhibit.id === m.exhibit)
              return (
                <li key={m.exhibit}>
                  <p className="font-medium">{ev?.exhibit.title ?? ev?.caption ?? m.exhibit}</p>
                  <RichText text={m.explanation} className="mt-1" />
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your investigation" description={`${st.steps.length} steps in the order you took them`} />
          <ol className="divide-y divide-line">
            {st.steps.map((sid, i) => {
              const s = stepById.get(sid)
              if (!s) return null
              return (
                <li key={sid} className="px-4 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-muted">{i + 1}</span>
                    <span className="min-w-0 flex-1 font-medium">{s.label}</span>
                    <Badge tone={VALUE_TONE[s.value]}>{VALUE_LABEL[s.value]}</Badge>
                  </div>
                  <RichText text={s.rationale} className="mt-1 text-muted" />
                </li>
              )
            })}
          </ol>
        </Card>
        <Card>
          <CardHeader title="An efficient path" description="One sound order; not the only one" />
          <ol className="divide-y divide-line">
            {scenario.debrief.idealPath.map((sid, i) => {
              const s = stepById.get(sid)
              if (!s) return null
              return (
                <li key={sid} className="flex items-center gap-2 px-4 py-2.5 text-[13px]">
                  <span className="font-mono text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">{s.label}</span>
                  {st.steps.includes(sid) ? <Badge tone="ok">You took it</Badge> : <Badge>Missed</Badge>}
                </li>
              )
            })}
          </ol>
          <div className="border-t border-line px-4 py-3">
            <p className="mb-1 text-[13px] font-medium">Steps you did not take</p>
            <ul className="space-y-2 text-[13px]">
              {scenario.steps
                .filter((s) => !st.steps.includes(s.id))
                .map((s) => (
                  <li key={s.id}>
                    <span className="font-medium">{s.label}</span>{' '}
                    <Badge tone={VALUE_TONE[s.value]}>{VALUE_LABEL[s.value]}</Badge>
                    <RichText text={s.rationale} className="mt-0.5 text-muted" />
                  </li>
                ))}
            </ul>
          </div>
          <AlternativePaths scenario={scenario} />
        </Card>
      </div>

      <ChoiceReview
        title="Candidate causes"
        items={scenario.hypotheses.map((h) => ({
          id: h.id,
          text: h.statement,
          why: h.why,
          tone: VERDICT_TONE[h.verdict],
          label: VERDICT_LABEL[h.verdict],
          chosen: st.hypothesisId === h.id,
        }))}
      />
      <ChoiceReview
        title="Mitigations"
        items={scenario.mitigations.map((m) => ({
          id: m.id,
          text: m.text,
          why: m.why,
          tone: EFFECT_TONE[m.effect],
          label: EFFECT_LABEL[m.effect],
          chosen: st.mitigationIds.includes(m.id),
        }))}
      />
      <ChoiceReview
        title="Permanent fixes"
        items={scenario.fixes.map((f) => ({
          id: f.id,
          text: f.text,
          why: f.why,
          tone: QUALITY_TONE[f.quality],
          label: QUALITY_LABEL[f.quality],
          chosen: st.fixIds.includes(f.id),
        }))}
      />

      <Card className="p-5">
        <h2 className="mb-2 text-base font-semibold">Your status update</h2>
        <p className="mb-3 rounded-md bg-surface-2 px-3 py-2 text-[14px] whitespace-pre-wrap">
          {st.notes.trim() || 'No status update written.'}
        </p>
        <h3 className="mb-2 text-sm font-semibold">
          Did it cover these? ({st.assessor === 'interviewer' ? 'assessed by an interviewer' : 'self-assessed'},
          reported separately from the score)
        </h3>
        <RubricChecklist
          rubric={scenario.notesRubric}
          ticked={st.notesRubric}
          onChange={(notesRubric) => set({ notesRubric })}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-2 text-base font-semibold">Prevention</h2>
          <RichText text={scenario.debrief.prevention} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-2 text-base font-semibold">In an interview</h2>
          <RichText text={scenario.debrief.interviewAngle} />
        </Card>
      </div>
      <LeadershipPanel
        scenario={scenario}
        phase={st.phase}
        value={st.leadership}
        onChange={(leadership) => set({ leadership })}
      />
      <Postmortem scenario={scenario} st={st} set={set} />
      {evidencePanel}
      <LabConnections kind="incident" id={scenario.id} title="Concepts this incident exercised, and where to go next" />
      <Card className="p-5">
        <h2 className="mb-2 text-base font-semibold">References</h2>
        <References references={scenario.references} />
      </Card>
      <p className="text-xs text-muted">
        <Link to="/incidents" className="underline">
          All incidents
        </Link>
      </p>
    </div>
  )
}

function ChoiceReview({
  title,
  items,
}: {
  title: string
  items: {
    id: string
    text: string
    why: string
    tone: 'ok' | 'accent' | 'neutral' | 'bad'
    label: string
    chosen: boolean
  }[]
}) {
  return (
    <Card>
      <CardHeader title={title} />
      <ul className="divide-y divide-line">
        {items.map((it) => (
          <li key={it.id} className={cn('px-4 py-2.5 text-[13px]', it.chosen && 'bg-surface-2')}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 font-medium">{it.text}</span>
              {it.chosen && <Badge tone="info">Your choice</Badge>}
              <Badge tone={it.tone}>{it.label}</Badge>
            </div>
            <RichText text={it.why} className="mt-1 text-muted" />
          </li>
        ))}
      </ul>
    </Card>
  )
}
