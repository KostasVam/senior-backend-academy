import { useEffect, useState } from 'react'
import { REGISTER_CATEGORIES, type SystemDesignScenario } from '@/domain/content/schema'
import { newId, now } from '@/domain/clock'
import {
  addEntry,
  RegisterError,
  reviseEntry,
  scenarioStatements,
  setChallenge,
  setEntryStatus,
  statementInView,
  type EntryDraft,
} from '@/domain/studio/register'
import type { RegisterView, Stage } from '@/domain/studio/stages'
import { inRegisterView } from '@/domain/studio/stages'
import type { RegisterCategory, RegisterEntry, RegisterKind, StudioWork } from '@/domain/types'
import { formatDateTime } from '@/ui/labels'
import { REGISTER_CATEGORY_LABEL, REGISTER_KIND_LABEL } from './labels'
import { Badge, Button, Callout, Card, Collapsible, Field, Select, Textarea } from '@/ui/primitives'

/** Elapsed time against the scenario's estimate. Informational: nothing is enforced or scored. */
export function InterviewClock({ startedAt, minutes }: { startedAt: number; minutes: number }) {
  const [t, setT] = useState(() => now())
  useEffect(() => {
    const timer = window.setInterval(() => setT(now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  const elapsed = Math.max(0, Math.floor((t - startedAt) / 60_000))
  return (
    <span className="text-[13px] text-muted tabular-nums">
      Interview clock: {elapsed} min of about {minutes}
    </span>
  )
}

type Update = (studio: StudioWork) => void

const blankDraft = (view: RegisterView): EntryDraft => ({
  kind: view.defaultKind,
  category: view.defaultCategory,
  text: '',
  rationale: '',
})

function EntryForm({
  view,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  view: RegisterView
  initial: EntryDraft
  submitLabel: string
  onSubmit: (d: EntryDraft) => void
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const categories = view.categories ?? REGISTER_CATEGORIES
  const submit = () => {
    try {
      onSubmit(draft)
      setError(null)
    } catch (e) {
      if (e instanceof RegisterError) setError(e.message)
      else throw e
    }
  }
  return (
    <div className="space-y-3 rounded-md border border-line bg-surface-2 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <Select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as RegisterKind })}>
            {view.kinds.map((k) => (
              <option key={k} value={k}>
                {REGISTER_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Area">
          <Select
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value as RegisterCategory })}
          >
            {(categories.includes(draft.category) ? categories : [draft.category, ...categories]).map((c) => (
              <option key={c} value={c}>
                {REGISTER_CATEGORY_LABEL[c]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Statement">
        <Textarea rows={2} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
      </Field>
      <Field
        label={draft.kind === 'assumption' ? 'Why you assume it, and what changes if it is wrong' : 'Why (optional)'}
      >
        <Textarea
          rows={2}
          value={draft.rationale}
          onChange={(e) => setDraft({ ...draft, rationale: e.target.value })}
        />
      </Field>
      {error && (
        <p role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={submit}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  )
}

function EntryItem({
  entry,
  view,
  studio,
  update,
  lockedAt,
}: {
  entry: RegisterEntry
  view: RegisterView
  studio: StudioWork
  update: Update
  lockedAt: number | undefined
}) {
  const [editing, setEditing] = useState(false)
  const afterLock = lockedAt !== undefined && entry.updatedAt > lockedAt
  if (editing) {
    return (
      <li>
        <EntryForm
          view={view}
          initial={{ kind: entry.kind, category: entry.category, text: entry.text, rationale: entry.rationale }}
          submitLabel="Save the revision"
          onSubmit={(d) => {
            update(reviseEntry(studio, entry.id, d, now()))
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    )
  }
  return (
    <li className="rounded-md border border-line px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge tone="accent">Yours</Badge>
        <Badge>{REGISTER_KIND_LABEL[entry.kind]}</Badge>
        <Badge>{REGISTER_CATEGORY_LABEL[entry.category]}</Badge>
        {entry.history.length > 0 && (
          <Badge tone="warn">Revised {entry.history.length === 1 ? 'once' : `${entry.history.length} times`}</Badge>
        )}
        {afterLock && <Badge tone="warn">Changed after the baseline was locked</Badge>}
      </div>
      <p className={entry.status === 'withdrawn' ? 'mt-1.5 text-[14px] text-muted line-through' : 'mt-1.5 text-[14px]'}>
        {entry.text}
      </p>
      {entry.rationale && <p className="mt-1 text-[13px] text-muted">{entry.rationale}</p>}
      {entry.history.length > 0 && (
        <Collapsible title="Earlier wordings" className="mt-2">
          <ol className="space-y-2 text-[13px]">
            {entry.history.map((h, i) => (
              <li key={i}>
                <span className="text-xs text-muted">{formatDateTime(h.at)}</span>
                <p>{h.text}</p>
                {h.rationale && <p className="text-muted">{h.rationale}</p>}
              </li>
            ))}
          </ol>
        </Collapsible>
      )}
      <div className="mt-2 flex gap-2">
        {entry.status === 'active' ? (
          <>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Revise: ${entry.text}`}>
              Revise
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => update(setEntryStatus(studio, entry.id, 'withdrawn', now()))}
              aria-label={`Withdraw: ${entry.text}`}
            >
              Withdraw
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => update(setEntryStatus(studio, entry.id, 'active', now()))}
            aria-label={`Restore: ${entry.text}`}
          >
            Restore
          </Button>
        )}
      </div>
    </li>
  )
}

function ChallengeBox({ id, studio, update }: { id: string; studio: StudioWork; update: Update }) {
  const current = studio.challenges[id]
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(current?.note ?? '')
  if (!open) {
    return (
      <div className="mt-1.5">
        {current && (
          <p className="mb-1 rounded bg-surface-2 px-2 py-1 text-[13px]">
            <span className="font-medium">Your challenge: </span>
            {current.note}
          </p>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setText(current?.note ?? '')
            setOpen(true)
          }}
        >
          {current ? 'Edit the challenge' : 'Challenge this'}
        </Button>
      </div>
    )
  }
  return (
    <div className="mt-2 space-y-2">
      <Field label="What you would question or confirm with the interviewer">
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            update(setChallenge(studio, id, text, now()))
            setOpen(false)
          }}
        >
          {text.trim() ? 'Save the challenge' : current ? 'Remove the challenge' : 'Close'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/** The requirements register, filtered to one stage's kinds and areas. */
export function RegisterPanel({
  scenario,
  stage,
  studio,
  update,
}: {
  scenario: SystemDesignScenario
  stage: Stage
  studio: StudioWork
  update: Update
}) {
  const view = stage.register!
  const [adding, setAdding] = useState(false)
  const statements = scenarioStatements(scenario).filter((s) => statementInView(view, s))
  const mine = studio.register.filter((e) => inRegisterView(view, e.kind, e.category))
  const active = mine.filter((e) => e.status === 'active')
  const withdrawn = mine.filter((e) => e.status === 'withdrawn')
  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Register: {stage.title.toLowerCase()}</h3>
      <p className="mt-1 text-[13px] text-muted">
        Statements the scenario makes are marked as such and cannot be edited; you can challenge them. Everything else
        is yours: an assumption stays an assumption until the interviewer confirms it.
      </p>
      {statements.length > 0 && (
        <>
          <h4 className="mt-4 text-sm font-semibold">Stated by the scenario</h4>
          <ul className="mt-2 space-y-2">
            {statements.map((s) => (
              <li key={s.id} className="rounded-md border border-line bg-surface-2 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge tone="ok">Scenario</Badge>
                  <Badge>{REGISTER_KIND_LABEL[s.kind]}</Badge>
                  {s.category && <Badge>{REGISTER_CATEGORY_LABEL[s.category]}</Badge>}
                  {s.origin === 'givens' && <Badge>Capacity given</Badge>}
                </div>
                <p className="mt-1.5 text-[14px]">{s.text}</p>
                <ChallengeBox id={s.id} studio={studio} update={update} />
              </li>
            ))}
          </ul>
        </>
      )}
      <h4 className="mt-4 text-sm font-semibold">Your entries</h4>
      {active.length === 0 && <p className="mt-1 text-[13px] text-muted">None yet.</p>}
      <ul className="mt-2 space-y-2">
        {active.map((e) => (
          <EntryItem
            key={e.id}
            entry={e}
            view={view}
            studio={studio}
            update={update}
            lockedAt={studio.baselineLockedAt}
          />
        ))}
      </ul>
      <div className="mt-3">
        {adding ? (
          <EntryForm
            view={view}
            initial={blankDraft(view)}
            submitLabel="Add to the register"
            onSubmit={(d) => {
              update(addEntry(studio, d, newId(), now()))
              setAdding(false)
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <Button size="sm" onClick={() => setAdding(true)}>
            Add an entry
          </Button>
        )}
      </div>
      {withdrawn.length > 0 && (
        <Collapsible title={`Withdrawn (${withdrawn.length})`} className="mt-3">
          <ul className="space-y-2">
            {withdrawn.map((e) => (
              <EntryItem
                key={e.id}
                entry={e}
                view={view}
                studio={studio}
                update={update}
                lockedAt={studio.baselineLockedAt}
              />
            ))}
          </ul>
        </Collapsible>
      )}
    </Card>
  )
}

export function NotesPanel({
  stage,
  studio,
  update,
  locked,
}: {
  stage: Stage
  studio: StudioWork
  update: Update
  locked: boolean
}) {
  return (
    <Card className="p-5">
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium">{stage.notesLabel}</span>
        <Textarea
          rows={6}
          value={studio.notes[stage.id] ?? ''}
          disabled={locked}
          placeholder={locked ? 'Nothing written.' : 'Write as you would explain it to an interviewer.'}
          onChange={(e) => update({ ...studio, notes: { ...studio.notes, [stage.id]: e.target.value } })}
        />
      </label>
    </Card>
  )
}

export function ModeNotice({ studio }: { studio: StudioWork }) {
  if (studio.mode !== 'interview') return null
  return (
    <Callout tone="info" className="mb-4">
      Interview mode: hint questions, stage guidance and worked capacity solutions stay hidden until you reveal the
      reference. Switching to guided shows them, and your saved result then records guided mode.
    </Callout>
  )
}
