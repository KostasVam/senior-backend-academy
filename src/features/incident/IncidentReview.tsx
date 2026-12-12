import type { IncidentScenario } from '@/domain/content/schema'
import {
  buildPostmortemMarkdown,
  CORE_POSTMORTEM_FIELDS,
  isOptionalPostmortemField,
  judgmentTally,
  OPTIONAL_POSTMORTEM_CAP,
  POSTMORTEM_FIELDS,
  POSTMORTEM_RUBRIC,
  postmortemValue,
  REVIEW_DIMENSIONS,
  rubricFor,
  type PostmortemField,
} from '@/domain/incident/review'
import type { LeadershipState } from '@/domain/incident/leadership'
import type { IncidentScore } from '@/domain/incident/score'
import { Button, Callout, Card, CardHeader, Collapsible, Segmented, Textarea } from '@/ui/primitives'
import { RubricChecklist } from '@/ui/question/Feedback'
import { RichText } from '@/ui/RichText'

export interface ReviewState {
  judgment?: Record<string, boolean> | undefined
  assessor?: 'self' | 'interviewer' | undefined
  postmortem?: Partial<Record<PostmortemField, string>> | undefined
  postmortemRubric?: Record<string, boolean> | undefined
  notesRubric: Record<string, boolean>
  /** Included in the Markdown export; never scored. */
  leadership?: LeadershipState | undefined
}

const ASSESSORS = [
  { value: 'self', label: 'Myself' },
  { value: 'interviewer', label: 'An interviewer' },
] as const

/** Feedback by dimension: points where the scenario can judge choices, rubrics where it cannot. */
export function DimensionFeedback({
  scenario,
  score,
  st,
  set,
}: {
  scenario: IncidentScenario
  score: IncidentScore
  st: ReviewState
  set: (patch: Partial<ReviewState>) => void
}) {
  const judgment = st.judgment ?? {}
  const tally = new Map(
    judgmentTally(scenario, { ...judgment, ...prefixed('communication', st.notesRubric) }).map((t) => [t.dim, t]),
  )
  const points: Record<string, string> = {
    efficiency: `${score.investigation}/30 points`,
    reasoning: `${score.rootCause}/30 points for the cause chosen`,
    mitigation: `${score.mitigation}/20 points`,
    fix: `${score.fix}/20 points`,
  }
  return (
    <Card>
      <CardHeader
        title="Feedback by dimension"
        description="Four dimensions are scored from your choices, because the incident can judge them objectively. Evidence quality, the reasoning you wrote, recovery verification and communication are judged against the criteria below by you or by someone acting as interviewer, and are never added to the score."
      />
      <div className="border-t border-line px-4 py-3">
        <Segmented
          label="Who is assessing"
          value={st.assessor ?? 'self'}
          options={ASSESSORS}
          onChange={(assessor) => set({ assessor })}
        />
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {REVIEW_DIMENSIONS.map((d) => {
          const t =
            d.id === 'evidence' || d.id === 'reasoning' || d.id === 'recovery' || d.id === 'communication'
              ? tally.get(d.id)
              : undefined
          return (
            <li key={d.id} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{d.label}</h3>
                <span className="text-[13px] text-muted tabular-nums">
                  {[points[d.id], t ? `${t.ticked} of ${t.total} criteria weight ticked` : undefined]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              {(d.id === 'evidence' || d.id === 'reasoning' || d.id === 'recovery') && (
                <div className="mt-2">
                  <RubricChecklist
                    rubric={rubricFor(scenario, d.id)}
                    ticked={judgment}
                    idPrefix={`${d.id}:`}
                    onChange={(next) => set({ judgment: next })}
                  />
                </div>
              )}
              {d.id === 'communication' && (
                <p className="mt-1 text-[13px] text-muted">Ticked against your status update, further down.</p>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

const prefixed = (prefix: string, ticks: Readonly<Record<string, boolean>>) =>
  Object.fromEntries(Object.entries(ticks).map(([k, v]) => [`${prefix}:${k}`, v]))

/** Other sound investigation orders, and which steps reach the same evidence as a key step. */
export function AlternativePaths({ scenario }: { scenario: IncidentScenario }) {
  const label = (id: string) => scenario.steps.find((s) => s.id === id)?.label ?? id
  const subs = scenario.steps.filter((s) => s.substitutes)
  const paths = scenario.debrief.alternativePaths ?? []
  if (!subs.length && !paths.length) return null
  return (
    <div className="border-t border-line px-4 py-3 text-[13px]">
      <p className="mb-1 font-medium">Other sound paths</p>
      {paths.map((p, i) => (
        <div key={i} className="mb-2">
          <p>{p.steps.map(label).join(' → ')}</p>
          <RichText text={p.note} className="mt-0.5 text-muted" />
        </div>
      ))}
      {subs.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5">
          {subs.map((s) => (
            <li key={s.id}>
              “{s.label}” reaches the same evidence as “{label(s.substitutes!)}” and counts as covering it.
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A blameless postmortem, written after the debrief, compared with the incident's points, never scored. */
export function Postmortem({
  scenario,
  st,
  set,
}: {
  scenario: IncidentScenario
  st: ReviewState
  set: (patch: Partial<ReviewState>) => void
}) {
  const pm = st.postmortem ?? {}
  const written = CORE_POSTMORTEM_FIELDS.filter((f) => pm[f.id]?.trim()).length
  const optionalWritten = POSTMORTEM_FIELDS.filter((f) => isOptionalPostmortemField(f) && pm[f.id]?.trim()).length
  const download = () => {
    const blob = new Blob([buildPostmortemMarkdown(scenario, pm, new Date(), st.leadership)], {
      type: 'text/markdown',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${scenario.id}-postmortem.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Card>
      <CardHeader
        title={`Postmortem (${written} of ${CORE_POSTMORTEM_FIELDS.length} sections)`}
        description={`Write it as you would for your team. It is saved with this run and not scored. Sections marked optional help with causal analysis${optionalWritten ? ` (${optionalWritten} written)` : ''}.`}
        actions={
          <Button size="sm" variant="ghost" icon="download" onClick={download}>
            Postmortem (Markdown)
          </Button>
        }
      />
      <div className="space-y-4 border-t border-line p-4">
        <Callout tone="info" title="Blameless analysis">
          Describe decisions and the conditions they were made in, not who is at fault. “Someone made a mistake” is
          never a sufficient root cause: ask what in the system, its defaults, its tests or its review process made the
          mistake possible and kept it from being caught.
        </Callout>
        <Collapsible title="How to analyse causes">
          <div className="space-y-2 text-[14px]">
            <p>
              Incidents in complex systems rarely have a single root cause. Separate the <strong>trigger</strong> (the
              event that set it off, often harmless on its own), the <strong>mechanism</strong> (how the trigger became
              user impact and what kept it going) and the <strong>contributing conditions</strong> (defaults, limits,
              missing safeguards and earlier decisions that let the mechanism run). Removing any one of them may have
              prevented the incident, which is why one “root cause” usually hides the others.
            </p>
            <p>
              <strong>“Human error” is not a root cause.</strong> It describes where the analysis stopped. Ask what made
              the action reasonable at the time, what the system allowed, and why nothing caught it: a missing check, a
              misleading signal, a default nobody multiplied out, time pressure. Those are the conditions you can
              change.
            </p>
            <p>
              Say how sure you are. Mark what the evidence shows, what you infer, and what is still unknown, and name
              the evidence that would change your conclusion.
            </p>
          </div>
        </Collapsible>
        <div className="grid gap-4 md:grid-cols-2">
          {POSTMORTEM_FIELDS.map((f) => (
            <label key={f.id} className="block">
              <span className="block text-[13px] font-medium">
                {f.label}
                {isOptionalPostmortemField(f) && <span className="font-normal text-muted"> (optional)</span>}
              </span>
              {f.hint && <span className="mb-1 block text-xs text-muted">{f.hint}</span>}
              <Textarea
                rows={3}
                value={pm[f.id] ?? ''}
                maxLength={isOptionalPostmortemField(f) ? OPTIONAL_POSTMORTEM_CAP : undefined}
                onChange={(e) => set({ postmortem: { ...pm, [f.id]: postmortemValue(f, e.target.value) } })}
              />
            </label>
          ))}
        </div>
        {scenario.lab && (
          <Collapsible title="Points a good postmortem of this incident makes">
            <div className="space-y-3 text-[14px]">
              <div>
                <h3 className="mb-1 text-sm font-semibold">Contributing factors</h3>
                <RichText text={scenario.lab.postmortem.contributing} />
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold">Detection</h3>
                <RichText text={scenario.lab.postmortem.detection} />
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold">Actions</h3>
                <RichText text={scenario.lab.postmortem.actions} />
              </div>
            </div>
          </Collapsible>
        )}
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            Did it do these? ({(st.assessor ?? 'self') === 'self' ? 'self-assessed' : 'assessed by an interviewer'})
          </h3>
          <RubricChecklist
            rubric={POSTMORTEM_RUBRIC}
            ticked={st.postmortemRubric ?? {}}
            onChange={(postmortemRubric) => set({ postmortemRubric })}
          />
        </div>
      </div>
    </Card>
  )
}
