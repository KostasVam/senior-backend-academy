import { useState } from 'react'
import { newId, now } from '@/domain/clock'
import type { IncidentScenario } from '@/domain/content/schema'
import {
  addHypothesis,
  CONFIDENCE_LEVELS,
  HYPOTHESIS_STATUS_LABEL,
  HYPOTHESIS_STATUSES,
  NotebookError,
  removeHypothesis,
  updateHypothesis,
  type HypothesisPatch,
  type NotebookHypothesis,
} from '@/domain/incident/notebook'
import { Badge, Button, Card, CardHeader, Input, Select, Textarea } from '@/ui/primitives'

const STATUS_TONE = {
  unexplored: 'neutral',
  plausible: 'accent',
  supported: 'info',
  weakened: 'warn',
  rejected: 'neutral',
  confirmed: 'ok',
} as const

/** The evidence a hypothesis may cite: what the learner has seen so far. */
export interface EvidenceOption {
  id: string
  label: string
}

function EvidencePicker({
  legend,
  options,
  chosen,
  onChange,
  disabled,
}: {
  legend: string
  options: readonly EvidenceOption[]
  chosen: readonly string[]
  onChange: (ids: string[]) => void
  disabled: boolean
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[13px] font-medium">{legend}</legend>
      {options.length === 0 ? (
        <p className="text-xs text-muted">No evidence gathered yet.</p>
      ) : (
        <ul className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[13px]">
          {options.map((o) => (
            <li key={o.id}>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-1"
                  disabled={disabled}
                  checked={chosen.includes(o.id)}
                  onChange={(e) => onChange(e.target.checked ? [...chosen, o.id] : chosen.filter((x) => x !== o.id))}
                />
                <span>{o.label}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}

function HypothesisCard({
  h,
  scenario,
  evidence,
  takenSteps,
  readOnly,
  onChange,
  onRemove,
}: {
  h: NotebookHypothesis
  scenario: IncidentScenario
  evidence: readonly EvidenceOption[]
  takenSteps: readonly string[]
  readOnly: boolean
  onChange: (patch: HypothesisPatch) => void
  onRemove: () => void
}) {
  const steps = scenario.steps.filter((s) => !takenSteps.includes(s.id) || s.id === h.action)
  return (
    <li className="space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-start gap-2">
        <p className="min-w-0 flex-1 text-[14px] font-medium">{h.statement}</p>
        <Badge tone={STATUS_TONE[h.status]}>{HYPOTHESIS_STATUS_LABEL[h.status]}</Badge>
        {h.history.length > 1 && <Badge>Revised {h.history.length - 1}×</Badge>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Status</span>
          <Select
            value={h.status}
            disabled={readOnly}
            onChange={(e) => onChange({ status: e.target.value as NotebookHypothesis['status'] })}
          >
            {HYPOTHESIS_STATUSES.map((s) => (
              <option key={s} value={s}>
                {HYPOTHESIS_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Confidence</span>
          <Select
            value={h.confidence}
            disabled={readOnly}
            onChange={(e) => onChange({ confidence: e.target.value as NotebookHypothesis['confidence'] })}
          >
            {CONFIDENCE_LEVELS.map((c) => (
              <option key={c} value={c}>
                {c[0]!.toUpperCase() + c.slice(1)}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <EvidencePicker
            legend="Evidence for"
            options={evidence}
            chosen={h.supporting}
            disabled={readOnly}
            onChange={(supporting) => onChange({ supporting })}
          />
          <Textarea
            rows={2}
            aria-label={`Why the evidence supports: ${h.statement}`}
            placeholder="What in it supports the hypothesis?"
            value={h.supportingNote}
            disabled={readOnly}
            onChange={(e) => onChange({ supportingNote: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <EvidencePicker
            legend="Evidence against"
            options={evidence}
            chosen={h.contradicting}
            disabled={readOnly}
            onChange={(contradicting) => onChange({ contradicting })}
          />
          <Textarea
            rows={2}
            aria-label={`Why the evidence contradicts: ${h.statement}`}
            placeholder="What in it does not fit?"
            value={h.contradictingNote}
            disabled={readOnly}
            onChange={(e) => onChange({ contradictingNote: e.target.value })}
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Next diagnostic action</span>
          <Select value={h.action} disabled={readOnly} onChange={(e) => onChange({ action: e.target.value })}>
            <option value="">None chosen</option>
            {steps.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Expected outcome</span>
          <Input
            value={h.expected}
            disabled={readOnly}
            onChange={(e) => onChange({ expected: e.target.value })}
            placeholder="If true, I expect to see…"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[13px] font-medium">Actual outcome</span>
          <Input
            value={h.actual}
            disabled={readOnly}
            onChange={(e) => onChange({ actual: e.target.value })}
            placeholder="What it showed"
          />
        </label>
      </div>
      {h.history.length > 1 && (
        <p className="text-xs text-muted">
          History:{' '}
          {h.history
            .map(
              (x) =>
                `${HYPOTHESIS_STATUS_LABEL[x.status].toLowerCase()} (${x.confidence}) after ${x.steps} step${x.steps === 1 ? '' : 's'}`,
            )
            .join(' → ')}
        </p>
      )}
      {!readOnly && (
        <Button
          size="sm"
          variant="ghost"
          icon="trash"
          onClick={onRemove}
          aria-label={`Remove the hypothesis: ${h.statement}`}
        >
          Remove
        </Button>
      )}
    </li>
  )
}

/**
 * The investigation notebook. Statuses are the learner's own judgement; changing one's mind is
 * recorded as history and costs nothing.
 */
export function Notebook({
  scenario,
  notebook,
  evidence,
  takenSteps,
  readOnly = false,
  startersShown,
  onChange,
  onShowStarters,
}: {
  scenario: IncidentScenario
  notebook: readonly NotebookHypothesis[]
  evidence: readonly EvidenceOption[]
  takenSteps: readonly string[]
  readOnly?: boolean
  startersShown: boolean
  onChange: (notebook: NotebookHypothesis[]) => void
  onShowStarters: () => void
}) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const add = (statement: string) => {
    try {
      onChange(addHypothesis(notebook, statement, newId(), now(), takenSteps.length))
      setDraft('')
      setError('')
    } catch (e) {
      if (e instanceof NotebookError) setError(e.message)
      else throw e
    }
  }
  const starters = scenario.lab?.startingHypotheses ?? []

  return (
    <Card>
      <CardHeader
        title={`Hypothesis notebook (${notebook.length})`}
        description="Record what you suspect, what supports or contradicts it, and what you will check next. You set every status, including “confirmed by available evidence”; the app does not decide it, and changing your mind costs nothing."
      />
      {notebook.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {notebook.map((h) => (
            <HypothesisCard
              key={h.id}
              h={h}
              scenario={scenario}
              evidence={evidence}
              takenSteps={takenSteps}
              readOnly={readOnly}
              onChange={(patch) => onChange(updateHypothesis(notebook, h.id, patch, now(), takenSteps.length))}
              onRemove={() => onChange(removeHypothesis(notebook, h.id))}
            />
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="space-y-3 border-t border-line p-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add(draft)
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="mb-1 block text-[13px] font-medium">New hypothesis</span>
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="For example: the new release changed how orders are loaded"
              />
            </label>
            <Button type="submit" disabled={!draft.trim()}>
              Add to the notebook
            </Button>
          </form>
          {error && (
            <p className="text-[13px] text-bad" role="alert">
              {error}
            </p>
          )}
          {starters.length > 0 &&
            (startersShown ? (
              <div>
                <p className="mb-1 text-[13px] font-medium">Hypotheses responders often start from (some are wrong)</p>
                <ul className="space-y-1 text-[13px]">
                  {starters.map((s) => {
                    const added = notebook.some((h) => h.statement.toLowerCase() === s.toLowerCase())
                    return (
                      <li key={s} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">{s}</span>
                        <Button size="sm" disabled={added} onClick={() => add(s)}>
                          {added ? 'Added' : 'Add'}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={onShowStarters}>
                Show common starting hypotheses
              </Button>
            ))}
        </div>
      )}
    </Card>
  )
}
