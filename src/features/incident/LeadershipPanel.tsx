/**
 * Optional leadership rehearsal for an incident (Part 7B). The learner plans roles, estimates the
 * impact, keeps a decision log, writes stakeholder updates, an escalation note and follow-up
 * actions. After submitting their own work they see the incident's references and tick a
 * descriptive rubric themselves. Nothing here is scored or reaches the attempt or mastery.
 */
import { useState } from 'react'
import { newId, now } from '@/domain/clock'
import { INCIDENT_ROLES, type IncidentScenario, type StakeholderAudience } from '@/domain/content/schema'
import {
  AUDIENCE_LABEL,
  canSubmitLeadership,
  completeUpdates,
  LEADERSHIP_BUDGET_BYTES,
  LEADERSHIP_CAPS,
  leadershipBytes,
  leadershipReducer,
  leadershipRevealed,
  ROLE_LABEL,
  sanitizeLeadership,
  UPDATE_QUESTIONS,
  type LeadershipAction,
  type LeadershipState,
} from '@/domain/incident/leadership'
import { Badge, Button, Callout, Card, Checkbox, Collapsible, Field, Input, Select, Textarea } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'

const C = LEADERSHIP_CAPS
const fmt = (n: number) => n.toLocaleString('en-US')

/** Written once for every incident: what the roles are for. */
export function IncidentRolesExplainer() {
  return (
    <Collapsible title="How incident roles work">
      <div className="space-y-2 text-[14px]">
        <p>
          Larger incidents split the work so that nobody has to diagnose, decide and communicate at the same time. The
          roles are jobs, not ranks; in a small team one person may hold several, and they can be handed over.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Incident commander:</strong> owns the response as a whole. Sets priorities, makes or confirms the
            recovery decision, assigns the other roles and decides when to escalate. Does not debug.
          </li>
          <li>
            <strong>Operations or technical lead:</strong> runs the technical investigation and mitigation, and is the
            only one who changes production during the incident.
          </li>
          <li>
            <strong>Communications lead:</strong> writes and sends updates to each audience on a fixed cadence, so that
            the people fixing the problem are not interrupted.
          </li>
          <li>
            <strong>Scribe:</strong> keeps the timeline of observations, decisions and actions as they happen. The
            postmortem depends on it.
          </li>
          <li>
            <strong>Subject-matter experts:</strong> are brought in for a specific system and answer the operations
            lead.
          </li>
          <li>
            <strong>Business owner:</strong> speaks for the product and customers when a recovery option trades one kind
            of harm against another.
          </li>
        </ul>
        <p>
          Good updates answer six questions: what happened, the impact, the current state, what is being done, when the
          next update comes, and what is not known yet.
        </p>
      </div>
    </Collapsible>
  )
}

export function LeadershipPanel({
  scenario,
  phase,
  value,
  onChange,
}: {
  scenario: IncidentScenario
  phase: string
  /** The raw `leadership` value of the session state; may be absent or come from an older session. */
  value: unknown
  onChange: (next: LeadershipState) => void
}) {
  const lead = scenario.leadership
  const audiences = lead?.stakeholders.map((x) => x.audience) ?? []
  const st = sanitizeLeadership(value, audiences)
  const [audience, setAudience] = useState<StakeholderAudience>(
    () => completeUpdates(st)[0] ?? lead?.stakeholders[0]?.audience ?? 'engineering',
  )
  const [cut, setCut] = useState(false)
  // Only in the debrief: the briefing and the references discuss the cause and the fixes, so the
  // panel appears once the attempt has been recorded and nothing scored can change any more.
  if (!lead || phase !== 'debrief') return null
  const dispatch = (a: LeadershipAction) => {
    const next = leadershipReducer(st, a, audiences)
    if ('value' in a) {
      // The edit was cut or refused because the run reached its size budget.
      const stored = JSON.stringify(next)
      setCut(next === st || (a.value.length > 0 && !stored.includes(JSON.stringify(a.value).slice(1, -1))))
    }
    if (next !== st) onChange(next)
  }
  const used = leadershipBytes(st)
  const revealed = leadershipRevealed(st, phase)
  const update = st.updates?.[audience] ?? {}
  const decisions = st.decisions ?? []
  const followUps = st.followUps ?? []
  const ready = canSubmitLeadership(st)

  return (
    <Card>
      <Collapsible title="Leadership rehearsal (optional)" defaultOpen={revealed} className="border-0">
        <div className="space-y-5">
          <Callout tone="info" title="Rehearsal, not evidence">
            Practise leading this incident: who does what, how big the impact is, what you decide and what you tell
            whom. It is optional, separate from the technical diagnosis, self-assessed and not scored. It adds no
            mastery and is not evidence of professional incident leadership. Nothing is graded or sent to any third
            party; it syncs with the rest of your progress if you have turned on cloud sync.
          </Callout>
          <IncidentRolesExplainer />

          <section aria-labelledby="lead-roles" className="space-y-3">
            <h3 id="lead-roles" className="text-sm font-semibold">
              1. Roles: your plan
            </h3>
            <ul className="space-y-3">
              {INCIDENT_ROLES.map((r) => {
                const brief = lead.roles.find((x) => x.role === r)
                const plan = st.roles?.[r] ?? {}
                return (
                  <li key={r} className="rounded-md border border-line p-3">
                    <p className="text-[13px] font-medium">{ROLE_LABEL[r]}</p>
                    {brief && (
                      <div className="mt-1 text-[13px] text-muted">
                        <p>In this incident: {brief.responsibilities.join('; ')}.</p>
                        <p>Constraints: {brief.constraints.join('; ')}.</p>
                      </div>
                    )}
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Field label={`Who (${ROLE_LABEL[r]})`}>
                        <Input
                          value={plan.who ?? ''}
                          maxLength={C.short}
                          onChange={(e) => dispatch({ type: 'role', role: r, field: 'who', value: e.target.value })}
                        />
                      </Field>
                      <Field label={`First task (${ROLE_LABEL[r]})`}>
                        <Input
                          value={plan.task ?? ''}
                          maxLength={C.text}
                          onChange={(e) => dispatch({ type: 'role', role: r, field: 'task', value: e.target.value })}
                        />
                      </Field>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section aria-labelledby="lead-impact" className="space-y-3">
            <h3 id="lead-impact" className="text-sm font-semibold">
              2. Impact estimate
            </h3>
            <div className="text-[13px]">
              <p className="mb-1 font-medium">Facts you have</p>
              <ul className="list-disc space-y-0.5 pl-5">
                {lead.impactData.map((f) => (
                  <li key={f.id}>
                    {f.label}: {fmt(f.value)} {f.unit}
                    {f.note && <span className="text-muted"> ({f.note})</span>}
                  </li>
                ))}
              </ul>
            </div>
            <Field label="What you are estimating">
              <Input
                value={st.impact?.metric ?? ''}
                maxLength={C.short}
                placeholder="For example: failed cart and checkout requests"
                onChange={(e) => dispatch({ type: 'impact', field: 'metric', value: e.target.value })}
              />
            </Field>
            <div className="grid gap-2 sm:grid-cols-3">
              <Field label="Low end of the range">
                <Input
                  value={st.impact?.low ?? ''}
                  maxLength={C.short}
                  inputMode="decimal"
                  onChange={(e) => dispatch({ type: 'impact', field: 'low', value: e.target.value })}
                />
              </Field>
              <Field label="High end of the range">
                <Input
                  value={st.impact?.high ?? ''}
                  maxLength={C.short}
                  inputMode="decimal"
                  onChange={(e) => dispatch({ type: 'impact', field: 'high', value: e.target.value })}
                />
              </Field>
              <Field label="Unit">
                <Input
                  value={st.impact?.unit ?? ''}
                  maxLength={C.short}
                  onChange={(e) => dispatch({ type: 'impact', field: 'unit', value: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Assumptions behind the range">
              <Textarea
                rows={3}
                value={st.impact?.assumptions ?? ''}
                maxLength={C.longText}
                onChange={(e) => dispatch({ type: 'impact', field: 'assumptions', value: e.target.value })}
              />
            </Field>
          </section>

          <section aria-labelledby="lead-decisions" className="space-y-3">
            <h3 id="lead-decisions" className="text-sm font-semibold">
              3. Decision log
            </h3>
            <div className="text-[13px]">
              <p className="font-medium">The decision in front of you</p>
              <RichText text={lead.priorities.decision} className="mt-1" />
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {lead.priorities.options.map((o) => (
                  <li key={o.id}>
                    <span className="font-medium">{o.text}.</span> <span className="text-muted">{o.tradeoff}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1">Constraints: {lead.priorities.constraints.join('; ')}.</p>
            </div>
            {decisions.map((d, i) => (
              <div key={d.id} className="space-y-2 rounded-md border border-line p-3">
                <div className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
                  <Field label={`Time (decision ${i + 1})`}>
                    <Input
                      value={d.at ?? ''}
                      maxLength={C.short}
                      placeholder="14:22"
                      onChange={(e) => dispatch({ type: 'decision', id: d.id, field: 'at', value: e.target.value })}
                    />
                  </Field>
                  <Field label={`What was decided (decision ${i + 1})`}>
                    <Input
                      value={d.decision ?? ''}
                      maxLength={C.text}
                      onChange={(e) =>
                        dispatch({ type: 'decision', id: d.id, field: 'decision', value: e.target.value })
                      }
                    />
                  </Field>
                </div>
                <Field label={`Alternatives considered (decision ${i + 1})`}>
                  <Textarea
                    rows={2}
                    value={d.alternatives ?? ''}
                    maxLength={C.text}
                    onChange={(e) =>
                      dispatch({ type: 'decision', id: d.id, field: 'alternatives', value: e.target.value })
                    }
                  />
                </Field>
                <Field label={`Risk (decision ${i + 1})`}>
                  <Textarea
                    rows={2}
                    value={d.risk ?? ''}
                    maxLength={C.text}
                    onChange={(e) => dispatch({ type: 'decision', id: d.id, field: 'risk', value: e.target.value })}
                  />
                </Field>
                <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'remove-decision', id: d.id })}>
                  Remove decision {i + 1}
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              disabled={decisions.length >= C.list}
              onClick={() => dispatch({ type: 'add-decision', id: newId().toLowerCase() })}
            >
              Add a decision
            </Button>
            {decisions.length >= C.list && <p className="text-xs text-muted">The log holds {C.list} entries.</p>}
          </section>

          <section aria-labelledby="lead-updates" className="space-y-3">
            <h3 id="lead-updates" className="text-sm font-semibold">
              4. Stakeholder updates
            </h3>
            <ul className="space-y-1 text-[13px]">
              {lead.stakeholders.map((s) => (
                <li key={s.audience}>
                  <span className="font-medium">{AUDIENCE_LABEL[s.audience]}</span> (every {s.cadence}):{' '}
                  <span className="text-muted">{s.needs}</span>
                </li>
              ))}
            </ul>
            <Field label="Audience of this update">
              <Select value={audience} onChange={(e) => setAudience(e.target.value as StakeholderAudience)}>
                {lead.stakeholders.map((s) => (
                  <option key={s.audience} value={s.audience}>
                    {AUDIENCE_LABEL[s.audience]}
                    {completeUpdates(st).includes(s.audience) ? ' (complete)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 md:grid-cols-2">
              {UPDATE_QUESTIONS.map((q) => (
                <Field key={q.id} label={q.label} hint={q.hint}>
                  {q.id === 'nextUpdate' ? (
                    <Input
                      value={update[q.id] ?? ''}
                      maxLength={C.short}
                      onChange={(e) => dispatch({ type: 'update', audience, field: q.id, value: e.target.value })}
                    />
                  ) : (
                    <Textarea
                      rows={2}
                      value={update[q.id] ?? ''}
                      maxLength={C.text}
                      onChange={(e) => dispatch({ type: 'update', audience, field: q.id, value: e.target.value })}
                    />
                  )}
                </Field>
              ))}
            </div>
          </section>

          <section aria-labelledby="lead-escalation" className="space-y-2">
            <h3 id="lead-escalation" className="text-sm font-semibold">
              5. Escalation
            </h3>
            <Field label="Escalation note" hint="Whom you would bring in or inform, when, and why.">
              <Textarea
                rows={3}
                value={st.escalation ?? ''}
                maxLength={C.longText}
                onChange={(e) => dispatch({ type: 'escalation', value: e.target.value })}
              />
            </Field>
          </section>

          <section aria-labelledby="lead-follow-up" className="space-y-3">
            <h3 id="lead-follow-up" className="text-sm font-semibold">
              6. Follow-up actions
            </h3>
            {followUps.map((f, i) => (
              <div
                key={f.id}
                className="grid gap-2 rounded-md border border-line p-3 sm:grid-cols-[minmax(0,1fr)_12rem]"
              >
                <Field label={`Action (follow-up ${i + 1})`}>
                  <Input
                    value={f.action ?? ''}
                    maxLength={C.text}
                    onChange={(e) => dispatch({ type: 'follow-up', id: f.id, field: 'action', value: e.target.value })}
                  />
                </Field>
                <Field label={`Owner (follow-up ${i + 1})`}>
                  <Input
                    value={f.owner ?? ''}
                    maxLength={C.short}
                    onChange={(e) => dispatch({ type: 'follow-up', id: f.id, field: 'owner', value: e.target.value })}
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'remove-follow-up', id: f.id })}>
                    Remove follow-up {i + 1}
                  </Button>
                </div>
              </div>
            ))}
            <Button
              size="sm"
              disabled={followUps.length >= C.list}
              onClick={() => dispatch({ type: 'add-follow-up', id: newId().toLowerCase() })}
            >
              Add a follow-up action
            </Button>
          </section>

          <p className="text-xs text-muted" aria-live="polite">
            {Math.ceil(used / 1024)} of {LEADERSHIP_BUDGET_BYTES / 1024} KB used for this run.
            {cut && (
              <strong className="ml-1 font-semibold text-fg">
                Your last edit was cut because this run reached its size limit. Shorten other answers to add more.
              </strong>
            )}
          </p>
          {!revealed ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" disabled={!ready} onClick={() => dispatch({ type: 'submit', at: now() })}>
                Submit my leadership work
              </Button>
              <span className="text-[13px] text-muted">
                {ready
                  ? 'The reference updates, impact estimate and rubric appear after you submit.'
                  : 'Answer all six questions for at least one audience to submit. The references stay hidden until then.'}
              </span>
            </div>
          ) : (
            <LeadershipReferences scenario={scenario} st={st} dispatch={dispatch} />
          )}
        </div>
      </Collapsible>
    </Card>
  )
}

function LeadershipReferences({
  scenario,
  st,
  dispatch,
}: {
  scenario: IncidentScenario
  st: LeadershipState
  dispatch: (a: LeadershipAction) => void
}) {
  const lead = scenario.leadership!
  return (
    <div className="space-y-5 border-t border-line pt-4">
      <p className="text-[13px] text-muted">
        Submitted. You can still edit your work above. The references below are one sound way to do it, not the only
        one.
      </p>
      <section aria-labelledby="lead-ref-updates" className="space-y-3">
        <h3 id="lead-ref-updates" className="text-sm font-semibold">
          Reference updates
        </h3>
        {lead.referenceUpdates.map((u) => (
          <div key={u.id} className="rounded-md border border-line p-3 text-[14px]">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <Badge>{AUDIENCE_LABEL[u.audience]}</Badge> Posted at {u.at}
            </p>
            <dl className="mt-2 space-y-1">
              {UPDATE_QUESTIONS.map((q) => (
                <div key={q.id}>
                  <dt className="text-[13px] font-semibold">{q.label}</dt>
                  <dd>
                    <RichText text={u[q.id]} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[13px] font-semibold">Why it is written this way</p>
            <RichText text={u.annotation} className="text-[13px]" />
            <p className="mt-2 text-[13px] font-semibold">Alternatives, and why they are worse</p>
            <ul className="list-disc space-y-1 pl-5 text-[13px]">
              {u.alternatives.map((a, i) => (
                <li key={i}>
                  <RichText text={a.text} />
                  <RichText text={a.whyWorse} className="text-muted" />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section aria-labelledby="lead-ref-impact" className="space-y-2 text-[14px]">
        <h3 id="lead-ref-impact" className="text-sm font-semibold">
          Reference impact estimate
        </h3>
        {lead.referenceImpact.estimates.map((e) => (
          <div key={e.id}>
            <p className="font-medium">
              {e.label}: {fmt(e.low)} to {fmt(e.high)} {e.unit}
            </p>
            <RichText text={e.arithmetic} className="text-[13px]" />
          </div>
        ))}
        <p className="text-[13px] font-semibold">Assumptions</p>
        <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
          {lead.referenceImpact.assumptions.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="lead-ref-escalation" className="space-y-2 text-[14px]">
        <h3 id="lead-ref-escalation" className="text-sm font-semibold">
          Reference escalation
        </h3>
        <ul className="space-y-2">
          {lead.escalation.map((x, i) => (
            <li key={i}>
              <p>
                <span className="font-medium">When:</span> {x.when}. <span className="font-medium">To:</span> {x.to}.
              </p>
              <RichText text={x.why} className="text-[13px] text-muted" />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="lead-rubric" className="space-y-2">
        <h3 id="lead-rubric" className="text-sm font-semibold">
          Did your work do these? (self-assessed, not scored)
        </h3>
        <ul className="space-y-2">
          {lead.rubric.map((c) => (
            <li key={c.id} className="rounded-md border border-line bg-surface px-3 py-2">
              <Checkbox
                checked={Boolean(st.rubric?.[c.id])}
                onChange={(checked) => dispatch({ type: 'tick', id: c.id, checked })}
              >
                <span>{c.criterion}</span>
                <span className="mt-1 block text-[13px] text-muted">{c.looksLike}</span>
              </Checkbox>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
