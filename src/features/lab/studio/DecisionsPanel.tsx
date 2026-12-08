import { useState } from 'react'
import type { SystemDesignScenario } from '@/domain/content/schema'
import { newId, now } from '@/domain/clock'
import {
  addDecision,
  COMMON_DECISIONS,
  DECISION_FIELDS,
  decisionEditable,
  DecisionError,
  emptyDecisionDraft,
  removeDecision,
  supersedeDecision,
  updateDecision,
  type DecisionDraft,
} from '@/domain/studio/decisions'
import type { DecisionRecord, DesignWorkspace, StudioWork } from '@/domain/types'
import { formatDateTime, INJECTION_LABEL } from '@/ui/labels'
import { Badge, Button, Card, Collapsible, Field, Input, Select, Textarea } from '@/ui/primitives'
import { DECISION_FIELD_LABEL } from './labels'

type Update = (studio: StudioWork) => void

export function DecisionForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: DecisionDraft
  submitLabel: string
  onSubmit: (d: DecisionDraft) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    try {
      onSubmit(draft)
    } catch (e) {
      if (e instanceof DecisionError) setError(e.message)
      else throw e
    }
  }
  return (
    <div className="space-y-3 rounded-md border border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label="Decision">
          <Input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="For example: transactional outbox or direct publication"
          />
        </Field>
        <Field label="Status">
          <Select
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value as DecisionDraft['status'] })}
          >
            <option value="proposed">Proposed</option>
            <option value="accepted">Accepted</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {DECISION_FIELDS.map((f) => (
          <Field key={f} label={DECISION_FIELD_LABEL[f]}>
            <Textarea rows={2} value={draft[f]} onChange={(e) => setDraft({ ...draft, [f]: e.target.value })} />
          </Field>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={submit}>
          {submitLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export function DecisionBody({ d }: { d: DecisionRecord }) {
  return (
    <dl className="space-y-2 text-[13px]">
      {DECISION_FIELDS.filter((f) => d[f].trim()).map((f) => (
        <div key={f}>
          <dt className="font-medium">{DECISION_FIELD_LABEL[f]}</dt>
          <dd className="whitespace-pre-wrap text-muted">{d[f]}</dd>
        </div>
      ))}
    </dl>
  )
}

function DecisionCard({
  d,
  scenario,
  ws,
  studio,
  update,
}: {
  d: DecisionRecord
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  studio: StudioWork
  update: Update
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'supersede'>('view')
  const [error, setError] = useState<string | null>(null)
  const editable = decisionEditable(d, ws)
  const replaced = studio.decisions.find((x) => x.id === d.supersedes)
  const injection = scenario.injections.find((i) => i.id === d.injectionId)
  const act = (f: () => StudioWork) => {
    try {
      update(f())
      setError(null)
    } catch (e) {
      if (e instanceof DecisionError) setError(e.message)
      else throw e
    }
  }
  if (mode === 'edit') {
    return (
      <li>
        <DecisionForm
          initial={d}
          submitLabel="Save the decision"
          onSubmit={(draft) => {
            update(updateDecision(studio, ws, d.id, draft, now()))
            setMode('view')
          }}
          onCancel={() => setMode('view')}
        />
      </li>
    )
  }
  if (mode === 'supersede') {
    return (
      <li className="space-y-2">
        <p className="text-[13px] font-medium">
          Revision of “{d.title}”. The original stays in the record, marked superseded.
        </p>
        <DecisionForm
          initial={{ ...d, status: 'accepted' }}
          submitLabel="Record the revision"
          onSubmit={(draft) => {
            update(supersedeDecision(studio, ws, d.id, draft, newId(), now(), d.injectionId))
            setMode('view')
          }}
          onCancel={() => setMode('view')}
        />
      </li>
    )
  }
  return (
    <li
      className={
        d.status === 'superseded' ? 'rounded-md border border-line p-3 opacity-75' : 'rounded-md border border-line p-3'
      }
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone={d.phase === 'baseline' ? 'neutral' : 'accent'}>
          {d.phase === 'baseline' ? 'Baseline decision' : 'Revision'}
        </Badge>
        <Badge tone={d.status === 'accepted' ? 'ok' : d.status === 'superseded' ? 'warn' : 'neutral'}>
          {d.status === 'accepted' ? 'Accepted' : d.status === 'superseded' ? 'Superseded' : 'Proposed'}
        </Badge>
        {injection && <Badge>After: {INJECTION_LABEL[injection.kind]}</Badge>}
        <span className="text-muted">Updated {formatDateTime(d.updatedAt)}</span>
      </div>
      <p className="mt-1.5 font-medium">{d.title}</p>
      {replaced && <p className="text-[13px] text-muted">Replaces “{replaced.title}”.</p>}
      <p className="mt-1 text-[13px]">
        <span className="font-medium">Chosen: </span>
        {d.chosen}
      </p>
      <Collapsible title="The full record" className="mt-2">
        <DecisionBody d={d} />
      </Collapsible>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-bad">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {editable && (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setMode('edit')}
              aria-label={`Edit the decision ${d.title}`}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => act(() => removeDecision(studio, ws, d.id))}
              aria-label={`Remove the decision ${d.title}`}
            >
              Remove
            </Button>
          </>
        )}
        {!editable && d.status !== 'superseded' && ws.phase === 'baseline-locked' && (
          <Button size="sm" onClick={() => setMode('supersede')} aria-label={`Revise the decision ${d.title}`}>
            Revise this decision
          </Button>
        )}
      </div>
    </li>
  )
}

/** Decision records. With `injectionId`, shows and adds only the decisions prompted by that failure scenario. */
export function DecisionsPanel({
  scenario,
  ws,
  studio,
  update,
  injectionId,
}: {
  scenario: SystemDesignScenario
  ws: DesignWorkspace
  studio: StudioWork
  update: Update
  injectionId?: string
}) {
  const [adding, setAdding] = useState<string | null>(null)
  const [starter, setStarter] = useState('')
  const list = studio.decisions.filter((d) => (injectionId ? d.injectionId === injectionId : true))
  // The scenario's own decision topics are a hint, so interview mode offers only the common ones.
  const starters = [
    ...(studio.mode === 'guided' ? (scenario.studio?.decisions.map((d) => d.topic) ?? []) : []),
    ...COMMON_DECISIONS,
  ]
  const open = ws.phase !== 'revealed'
  const body = (
    <>
      {list.length > 0 && (
        <ul className="mt-3 space-y-3">
          {list.map((d) => (
            <DecisionCard key={d.id} d={d} scenario={scenario} ws={ws} studio={studio} update={update} />
          ))}
        </ul>
      )}
      {open &&
        (adding !== null ? (
          <div className="mt-3">
            <DecisionForm
              initial={emptyDecisionDraft(adding)}
              submitLabel="Record the decision"
              onSubmit={(draft) => {
                update(addDecision(studio, ws, draft, newId(), now(), injectionId))
                setAdding(null)
              }}
              onCancel={() => setAdding(null)}
            />
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            {!injectionId && (
              <Field label="Start from">
                <Select value={starter} onChange={(e) => setStarter(e.target.value)} className="w-80 max-w-full">
                  <option value="">A blank record</option>
                  {starters.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Button size="sm" onClick={() => setAdding(injectionId ? '' : starter)}>
              {injectionId ? 'Record a decision for this failure' : 'Record a decision'}
            </Button>
          </div>
        ))}
    </>
  )
  if (injectionId) return <div className="mt-3 border-t border-line pt-3">{body}</div>
  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Decision records</h3>
      <p className="mt-1 text-[13px] text-muted">
        Record each significant decision: the context, the options, why one won, what it costs and when to revisit it.
        Decisions made before you lock the baseline are part of it; after the lock you revise a decision by superseding
        it, so both versions stay visible. Records are not scored by keywords; after the reveal you compare them with
        the scenario’s considerations.
      </p>
      {body}
    </Card>
  )
}
