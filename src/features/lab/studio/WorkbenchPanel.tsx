import { useState } from 'react'
import { newId, now } from '@/domain/clock'
import {
  addCalc,
  CALCULATOR_BY_ID,
  CALCULATORS,
  formatQuantity,
  removeCalc,
  runCalculator,
  UNITS,
  updateCalc,
  type Calculator,
} from '@/domain/studio/capacity'
import type { CapacityCalc, StudioWork } from '@/domain/types'
import { Badge, Button, Callout, Card, Collapsible, Field, Input, Select, Textarea } from '@/ui/primitives'

type Update = (studio: StudioWork) => void

/** Keeps what is typed; stores only finite numbers, so saved work always has a usable value. */
function NumberInput({
  id,
  value,
  error,
  onValue,
}: {
  id: string
  value: number
  error: string | undefined
  onValue: (n: number) => void
}) {
  const [text, setText] = useState(String(value))
  const typedNumber = text.trim() !== '' && Number.isFinite(Number(text))
  const shownError = typedNumber ? error : 'Enter a number.'
  return (
    <>
      <Input
        id={id}
        type="number"
        step="any"
        className="w-36"
        value={text}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={shownError ? `${id}-error` : undefined}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value.trim() !== '' && Number.isFinite(n)) onValue(n)
        }}
      />
      {shownError && !error && (
        <span id={`${id}-error`} className="self-center text-xs text-bad">
          {shownError}
        </span>
      )}
    </>
  )
}

function CalcCard({
  entry,
  calc,
  studio,
  update,
  lockedAt,
}: {
  entry: CapacityCalc
  calc: Calculator
  studio: StudioWork
  update: Update
  lockedAt: number | undefined
}) {
  const outcome = runCalculator(calc, entry.inputs)
  const errors = outcome.ok ? {} : outcome.errors
  const setInput = (id: string, patch: Partial<{ value: number; unit: string }>) => {
    const current = entry.inputs[id] ?? { value: 0, unit: calc.inputs.find((i) => i.id === id)!.unit }
    update(updateCalc(studio, entry.id, { inputs: { ...entry.inputs, [id]: { ...current, ...patch } } }, now()))
  }
  return (
    <li className="rounded-md border border-line p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Name of this estimate">
            <Input
              value={entry.label}
              onChange={(e) => update(updateCalc(studio, entry.id, { label: e.target.value }, now()))}
            />
          </Field>
          <p className="mt-1 text-xs text-muted">
            {calc.title}: {calc.purpose}
          </p>
        </div>
        {lockedAt !== undefined && entry.updatedAt > lockedAt && (
          <Badge tone="warn">Changed after the baseline was locked</Badge>
        )}
        <Button
          size="sm"
          variant="ghost"
          icon="trash"
          onClick={() => update(removeCalc(studio, entry.id))}
          aria-label={`Remove the estimate ${entry.label}`}
        >
          Remove
        </Button>
      </div>

      <fieldset className="mt-3">
        <legend className="mb-2 text-[13px] font-semibold">Inputs</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {calc.inputs.map((def) => {
            const given = entry.inputs[def.id] ?? { value: def.value, unit: def.unit }
            const units = UNITS[def.dimension]
            const error = errors[def.id]
            const inputId = `${entry.id}-${def.id}`
            return (
              <div key={def.id}>
                <label htmlFor={inputId} className="mb-1 block text-[13px] font-medium">
                  {def.label}
                </label>
                <div className="flex gap-2">
                  <NumberInput
                    id={inputId}
                    value={given.value}
                    error={error}
                    onValue={(value) => setInput(def.id, { value })}
                  />
                  {units.length > 1 ? (
                    <Select
                      className="w-44"
                      aria-label={`Unit of ${def.label}`}
                      value={given.unit}
                      onChange={(e) => setInput(def.id, { unit: e.target.value })}
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.label}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <span className="self-center text-[13px] text-muted">{units[0]!.label}</span>
                  )}
                </div>
                {def.hint && <p className="mt-1 text-xs text-muted">{def.hint}</p>}
                {error && (
                  <p id={`${inputId}-error`} className="mt-1 text-xs text-bad">
                    {error}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </fieldset>

      <div className="mt-4 rounded-md bg-surface-2 p-3">
        <p className="text-[13px]">
          <span className="font-semibold">Formula: </span>
          {calc.formula}
        </p>
        {outcome.ok ? (
          <>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
              {outcome.computation.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            <dl className="mt-3 grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2" aria-live="polite">
              {outcome.computation.results.map((r) => (
                <div key={r.label} className="flex justify-between gap-3 border-b border-line py-1 last:border-0">
                  <dt className="text-muted">{r.label}</dt>
                  <dd className={r.main ? 'text-right font-semibold tabular-nums' : 'text-right tabular-nums'}>
                    {formatQuantity(r.value, r.dimension)}
                  </dd>
                </div>
              ))}
            </dl>
            {outcome.computation.warnings.map((w) => (
              <Callout key={w} tone="warn" className="mt-3">
                {w}
              </Callout>
            ))}
          </>
        ) : (
          <p className="mt-2 text-[13px] text-bad" role="status">
            No result until every input is valid.
          </p>
        )}
      </div>

      <Collapsible title="Assumptions and limitations" className="mt-3">
        <p className="text-[13px] font-medium">The calculation assumes</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px]">
          {calc.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] font-medium">It leaves out</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px]">
          {calc.limitations.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </Collapsible>
      <Field label="Where your inputs come from, and what the result means for the design" className="mt-3">
        <Textarea
          rows={2}
          value={entry.note}
          onChange={(e) => update(updateCalc(studio, entry.id, { note: e.target.value }, now()))}
        />
      </Field>
    </li>
  )
}

/** The capacity workbench: the learner's own calculations, beside the scenario's graded estimates. */
export function WorkbenchPanel({ studio, update }: { studio: StudioWork; update: Update }) {
  const [choice, setChoice] = useState(CALCULATORS[0]!.id)
  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Capacity workbench</h3>
      <p className="mt-1 text-[13px] text-muted">
        Work out the numbers your design depends on. Every result is an estimate computed from your inputs, not a
        measurement: only a load test or production metrics measure capacity. The graded estimates above are separate
        and are not affected by what you do here.
      </p>
      {studio.calcs.length > 0 && (
        <ul className="mt-4 space-y-4">
          {studio.calcs.map((entry) => {
            const calc = CALCULATOR_BY_ID.get(entry.calculator)
            return calc ? (
              <CalcCard
                key={entry.id}
                entry={entry}
                calc={calc}
                studio={studio}
                update={update}
                lockedAt={studio.baselineLockedAt}
              />
            ) : null
          })}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <Field label="Calculator">
          <Select value={choice} onChange={(e) => setChoice(e.target.value)} className="w-80 max-w-full">
            {CALCULATORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <Button onClick={() => update(addCalc(studio, choice, newId(), now()))}>Add the calculation</Button>
      </div>
    </Card>
  )
}
