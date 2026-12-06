/**
 * One renderer per interaction. The registry at the bottom is the only place
 * that maps an interaction to a component, so adding a question never needs a
 * change here, and adding an interaction needs exactly one new entry.
 */
import { Fragment, type ComponentType } from 'react'
import type { Interaction, Option, Question, QuestionOf } from '@/domain/content/schema'
import { displayOrder } from '@/domain/presentation'
import type { Response } from '@/domain/types'
import { cn } from '../cn'
import { CodeBlock, type LineMark } from '../CodeBlock'
import { Icon } from '../Icon'
import { Select, Textarea } from '../primitives'
import { RichText } from '../RichText'

type ResponseOf<I extends Interaction> = Extract<Response, { interaction: I }>

export interface RendererProps<I extends Interaction = Interaction> {
  question: QuestionOf<I>
  response: ResponseOf<I>
  onChange: (response: ResponseOf<I>) => void
  disabled: boolean
  /** Show the answer key and the per-option explanations. */
  reveal: boolean
  /** Seed for the display order of options. */
  seed: string
  shuffle: boolean
}

const LETTERS = 'ABCDEFGH'

function Verdict({ kind }: { kind: 'correct' | 'wrong' | 'missed' }) {
  const map = {
    correct: { icon: 'check' as const, text: 'Correct', cls: 'text-ok' },
    wrong: { icon: 'x' as const, text: 'Your answer, incorrect', cls: 'text-bad' },
    missed: { icon: 'info' as const, text: 'Correct answer', cls: 'text-ok' },
  }[kind]
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-semibold', map.cls)}>
      <Icon name={map.icon} size={13} />
      {map.text}
    </span>
  )
}

function OptionList({
  options,
  selected,
  correct,
  multiple,
  name,
  disabled,
  reveal,
  onToggle,
}: {
  options: Option[]
  selected: ReadonlySet<string>
  correct: ReadonlySet<string>
  multiple: boolean
  name: string
  disabled: boolean
  reveal: boolean
  onToggle: (id: string) => void
}) {
  return (
    <div role={multiple ? 'group' : 'radiogroup'} aria-label={multiple ? 'Select all that apply' : 'Select one answer'} className="space-y-2">
      {options.map((option, index) => {
        const isSelected = selected.has(option.id)
        const isCorrect = correct.has(option.id)
        const verdict = !reveal ? null : isSelected && isCorrect ? 'correct' : isSelected ? 'wrong' : isCorrect ? 'missed' : null
        return (
          <label
            key={option.id}
            data-option-index={index}
            className={cn(
              'flex gap-3 rounded-md border px-3 py-2.5',
              !disabled && 'cursor-pointer hover:border-line-strong',
              !reveal && isSelected && 'border-accent bg-accent-soft',
              !reveal && !isSelected && 'border-line bg-surface',
              reveal && verdict === 'correct' && 'border-ok bg-ok-soft',
              reveal && verdict === 'missed' && 'border-ok bg-surface',
              reveal && verdict === 'wrong' && 'border-bad bg-bad-soft',
              reveal && !verdict && 'border-line bg-surface',
            )}
          >
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              className="mt-1 size-4 shrink-0 accent-(--accent)"
              checked={isSelected}
              disabled={disabled}
              onChange={() => onToggle(option.id)}
            />
            <span className="min-w-0 flex-1">
              <span className="flex gap-2">
                <span className="font-mono text-[13px] text-muted" aria-hidden="true">
                  {LETTERS[index]}
                </span>
                <RichText text={option.text} className="min-w-0 flex-1" />
              </span>
              {reveal && (
                <span className="mt-2 block border-t border-line pt-2 text-[13px]">
                  {verdict && <Verdict kind={verdict} />}
                  <RichText text={option.rationale} className="text-muted" />
                </span>
              )}
            </span>
          </label>
        )
      })}
    </div>
  )
}

function SingleRenderer({ question, response, onChange, disabled, reveal, seed, shuffle }: RendererProps<'single'>) {
  const options = displayOrder(question.options, `${seed}:${question.id}`, shuffle)
  return (
    <OptionList
      options={options}
      selected={new Set(response.choice ? [response.choice] : [])}
      correct={new Set([question.answer])}
      multiple={false}
      name={question.id}
      disabled={disabled}
      reveal={reveal}
      onToggle={(id) => onChange({ interaction: 'single', choice: id })}
    />
  )
}

function MultiRenderer({ question, response, onChange, disabled, reveal, seed, shuffle }: RendererProps<'multi'>) {
  const options = displayOrder(question.options, `${seed}:${question.id}`, shuffle)
  return (
    <div>
      <p className="mb-2 text-[13px] text-muted">Select all that apply. A wrong selection cancels a right one.</p>
      <OptionList
        options={options}
        selected={new Set(response.choices)}
        correct={new Set(question.answer)}
        multiple
        name={question.id}
        disabled={disabled}
        reveal={reveal}
        onToggle={(id) =>
          onChange({ interaction: 'multi', choices: response.choices.includes(id) ? response.choices.filter((c) => c !== id) : [...response.choices, id] })
        }
      />
    </div>
  )
}

function BooleanRenderer({ question, response, onChange, disabled, reveal }: RendererProps<'boolean'>) {
  return (
    <div role="radiogroup" aria-label="True or false" className="flex flex-wrap gap-2">
      {[true, false].map((value, index) => {
        const isSelected = response.value === value
        const isCorrect = question.answer === value
        return (
          <label
            key={String(value)}
            data-option-index={index}
            className={cn(
              'flex min-w-32 items-center gap-2.5 rounded-md border px-4 py-2.5 font-medium',
              !disabled && 'cursor-pointer hover:border-line-strong',
              !reveal && (isSelected ? 'border-accent bg-accent-soft' : 'border-line bg-surface'),
              reveal && isCorrect && 'border-ok bg-ok-soft',
              reveal && !isCorrect && isSelected && 'border-bad bg-bad-soft',
              reveal && !isCorrect && !isSelected && 'border-line bg-surface',
            )}
          >
            <input type="radio" name={question.id} className="size-4 accent-(--accent)" checked={isSelected} disabled={disabled} onChange={() => onChange({ interaction: 'boolean', value })} />
            {value ? 'True' : 'False'}
            {reveal && isCorrect && <Verdict kind={isSelected ? 'correct' : 'missed'} />}
            {reveal && !isCorrect && isSelected && <Verdict kind="wrong" />}
          </label>
        )
      })}
    </div>
  )
}

function FillBlanksRenderer({ question, response, onChange, disabled, reveal, seed, shuffle }: RendererProps<'fill-blanks'>) {
  const parts = question.template.code.split(/(\{\{[a-z0-9-]+\}\})/g)
  const blankById = new Map(question.blanks.map((b) => [b.id, b]))
  // Number blanks by their position in the template, computed up front rather than counted during render.
  const numberAt = new Map<number, number>()
  parts.forEach((part, i) => {
    const id = /^\{\{([a-z0-9-]+)\}\}$/.exec(part)?.[1]
    if (id && blankById.has(id)) numberAt.set(i, numberAt.size + 1)
  })
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">Choose a value for each numbered blank.</p>
      <div className="overflow-x-auto rounded-md border border-line bg-code-bg">
        <pre className="min-w-max p-3 text-[13px] leading-8">
          <code>
            {parts.map((part, i) => {
              const id = /^\{\{([a-z0-9-]+)\}\}$/.exec(part)?.[1]
              const blank = id ? blankById.get(id) : undefined
              if (!blank) return <Fragment key={i}>{part}</Fragment>
              const blankNumber = numberAt.get(i) ?? 0
              const value = response.values[blank.id] ?? ''
              const correct = value === blank.answer
              return (
                <select
                  key={i}
                  aria-label={`Blank ${blankNumber}`}
                  value={value}
                  disabled={disabled}
                  onChange={(e) => onChange({ interaction: 'fill-blanks', values: { ...response.values, [blank.id]: e.target.value } })}
                  className={cn(
                    'mx-0.5 h-7 max-w-64 rounded border bg-surface px-1.5 font-mono text-[13px]',
                    !reveal && 'border-accent',
                    reveal && (correct ? 'border-ok bg-ok-soft' : 'border-bad bg-bad-soft'),
                  )}
                >
                  <option value="">{`(${blankNumber}) choose…`}</option>
                  {displayOrder(blank.options, `${seed}:${question.id}:${blank.id}`, shuffle).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.text}
                    </option>
                  ))}
                </select>
              )
            })}
          </code>
        </pre>
      </div>
      {reveal && (
        <ol className="space-y-2 text-[13px]">
          {question.blanks.map((blank, i) => {
            const chosen = blank.options.find((o) => o.id === response.values[blank.id])
            const right = blank.options.find((o) => o.id === blank.answer)!
            const ok = chosen?.id === right.id
            return (
              <li key={blank.id} className={cn('rounded-md border px-3 py-2', ok ? 'border-ok bg-ok-soft' : 'border-bad bg-bad-soft')}>
                <p className="font-medium">
                  Blank {i + 1}: <Verdict kind={ok ? 'correct' : 'wrong'} />
                </p>
                {!ok && (
                  <p className="mt-1">
                    You chose <code>{chosen?.text ?? 'nothing'}</code>. {chosen && <RichText inline text={chosen.rationale} />}
                  </p>
                )}
                <p className="mt-1">
                  Answer: <code>{right.text}</code>. <RichText inline text={right.rationale} />
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

function MatchingRenderer({ question, response, onChange, disabled, reveal, seed, shuffle }: RendererProps<'matching'>) {
  const right = displayOrder(question.right, `${seed}:${question.id}:right`, shuffle)
  const letterOf = new Map(right.map((r, i) => [r.id, LETTERS[i] ?? String(i + 1)]))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <p className="mb-2 text-[13px] text-muted">Choose the matching letter for each item. Some letters may stay unused.</p>
        <ol className="space-y-2">
          {question.left.map((item, i) => {
            const value = response.pairs[item.id] ?? ''
            const ok = value === question.pairs[item.id]
            return (
              <li key={item.id} className={cn('rounded-md border px-3 py-2', !reveal && 'border-line bg-surface', reveal && (ok ? 'border-ok bg-ok-soft' : 'border-bad bg-bad-soft'))}>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-[13px] text-muted">{i + 1}</span>
                  <RichText text={item.text} className="min-w-0 flex-1" />
                  <Select
                    aria-label={`Match for item ${i + 1}`}
                    className="!h-8 !w-20 shrink-0"
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange({ interaction: 'matching', pairs: { ...response.pairs, [item.id]: e.target.value } })}
                  >
                    <option value="">–</option>
                    {right.map((r) => (
                      <option key={r.id} value={r.id}>
                        {letterOf.get(r.id)}
                      </option>
                    ))}
                  </Select>
                </div>
                {reveal && (
                  <p className="mt-1.5 text-[13px]">
                    <Verdict kind={ok ? 'correct' : 'wrong'} />
                    {!ok && <span> · Correct match: {letterOf.get(question.pairs[item.id] ?? '')}</span>}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </div>
      <ol className="space-y-2 self-start">
        {right.map((item) => (
          <li key={item.id} className="flex gap-3 rounded-md border border-line bg-surface-2 px-3 py-2">
            <span className="font-mono text-[13px] font-semibold">{letterOf.get(item.id)}</span>
            <RichText text={item.text} className="min-w-0 flex-1" />
          </li>
        ))}
      </ol>
    </div>
  )
}

function OrderingRenderer({ question, response, onChange, disabled, reveal }: RendererProps<'ordering'>) {
  const byId = new Map(question.items.map((i) => [i.id, i]))
  const move = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= response.order.length) return
    const order = [...response.order]
    const [item] = order.splice(index, 1)
    order.splice(target, 0, item!)
    onChange({ interaction: 'ordering', order })
  }
  return (
    <div>
      <p className="mb-2 text-[13px] text-muted">Put the steps in order, first at the top. Use the arrow buttons, or focus a step and press Alt with the up or down arrow key.</p>
      <ol className="space-y-2">
        {response.order.map((id, index) => {
          const item = byId.get(id)
          if (!item) return null
          const correctIndex = question.order.indexOf(id)
          const ok = correctIndex === index
          return (
            <li
              key={id}
              tabIndex={disabled ? undefined : 0}
              onKeyDown={(e) => {
                if (disabled || !e.altKey) return
                if (e.key === 'ArrowUp') move(index, -1)
                else if (e.key === 'ArrowDown') move(index, 1)
                else return
                e.preventDefault()
              }}
              className={cn('flex items-center gap-3 rounded-md border px-3 py-2', !reveal && 'border-line bg-surface', reveal && (ok ? 'border-ok bg-ok-soft' : 'border-warn bg-warn-soft'))}
            >
              <span className="w-5 font-mono text-[13px] text-muted">{index + 1}</span>
              <RichText text={item.text} className="min-w-0 flex-1" />
              {reveal ? (
                <span className="shrink-0 text-xs font-medium">{ok ? <Verdict kind="correct" /> : `belongs at ${correctIndex + 1}`}</span>
              ) : (
                <span className="flex shrink-0 gap-1">
                  <button type="button" disabled={disabled || index === 0} onClick={() => move(index, -1)} aria-label={`Move step ${index + 1} up`} className="grid size-8 place-items-center rounded border border-line hover:bg-surface-2 disabled:opacity-30">
                    <Icon name="arrowUp" size={14} />
                  </button>
                  <button type="button" disabled={disabled || index === response.order.length - 1} onClick={() => move(index, 1)} aria-label={`Move step ${index + 1} down`} className="grid size-8 place-items-center rounded border border-line hover:bg-surface-2 disabled:opacity-30">
                    <Icon name="arrowDown" size={14} />
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {reveal && (
        <div className="mt-3 rounded-md border border-line bg-surface px-3 py-2 text-[13px]">
          <p className="mb-1 font-medium">Correct order</p>
          <ol className="list-decimal space-y-1 pl-5">
            {question.order.map((id) => (
              <li key={id}>
                <RichText inline text={byId.get(id)?.text ?? id} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}

function LineSelectRenderer({ question, response, onChange, disabled, reveal }: RendererProps<'line-select'>) {
  const marks: Record<number, LineMark> = {}
  const answer = new Set(question.answer)
  if (reveal) {
    for (const line of response.lines) marks[line] = answer.has(line) ? 'correct' : 'wrong'
    for (const line of question.answer) if (!response.lines.includes(line)) marks[line] = 'missed'
  } else {
    for (const line of response.lines) marks[line] = 'selected'
  }
  const notes = Object.entries(question.lineNotes ?? {}).filter(([line]) => response.lines.includes(Number(line)) && !answer.has(Number(line)))
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">
        Select the line{question.answer.length > 1 ? 's' : ''} responsible ({question.answer.length} expected). Click a line, or tab to it and press Enter.
      </p>
      <CodeBlock
        code={question.snippet.code}
        language={question.snippet.language}
        marks={marks}
        onToggleLine={
          disabled
            ? undefined
            : (line) => onChange({ interaction: 'line-select', lines: response.lines.includes(line) ? response.lines.filter((l) => l !== line) : [...response.lines, line].sort((a, b) => a - b) })
        }
      />
      {reveal && (
        <div className="space-y-1 text-[13px]">
          <p>
            <span className="font-medium">Answer:</span> line{question.answer.length > 1 ? 's' : ''} {question.answer.join(', ')}. <span className="text-muted">You selected: {response.lines.length ? response.lines.join(', ') : 'nothing'}.</span>
          </p>
          {notes.map(([line, note]) => (
            <p key={line}>
              <span className="font-medium">Line {line}:</span> <RichText inline text={note} />
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

function NumericRenderer({ question, response, onChange, disabled, reveal }: RendererProps<'numeric'>) {
  return (
    <div className="space-y-2">
      <label className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-medium">Your answer</span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          className="h-10 w-44 rounded-md border border-line-strong bg-surface px-3 font-mono text-sm"
          value={response.value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange({ interaction: 'numeric', value: e.target.value === '' ? null : Number(e.target.value) })}
        />
        <span className="text-sm text-muted">{question.unit}</span>
      </label>
      <p className="text-[13px] text-muted">
        Full credit within {question.fullWithinPct}% of the reference value
        {question.partialWithinFactor ? `; half credit within a factor of ${question.partialWithinFactor}` : ''}.
      </p>
      {reveal && (
        <p className="rounded-md border border-line bg-surface px-3 py-2 text-sm">
          Reference value:{' '}
          <strong className="font-mono">
            {question.expected.toLocaleString('en-US', { maximumFractionDigits: 6 })} {question.unit}
          </strong>
          . You answered <span className="font-mono">{response.value === null ? 'nothing' : response.value.toLocaleString('en-US', { maximumFractionDigits: 6 })}</span>.
        </p>
      )}
    </div>
  )
}

function OpenRenderer({ question, response, onChange, disabled }: RendererProps<'open'>) {
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium">Your answer</span>
        <Textarea
          className="min-h-44"
          value={response.text}
          disabled={disabled}
          placeholder="Write the answer you would give in the interview, or rehearse it aloud and note the main points."
          onChange={(e) => onChange({ ...response, text: e.target.value })}
        />
      </label>
      <p className="mt-1 text-xs text-muted">
        Free text is never graded automatically. After you finish you compare it with a reference answer and a rubric ({question.rubric.length} criteria).
      </p>
    </div>
  )
}

const REGISTRY: { [I in Interaction]: ComponentType<RendererProps<I>> } = {
  single: SingleRenderer,
  multi: MultiRenderer,
  boolean: BooleanRenderer,
  'fill-blanks': FillBlanksRenderer,
  matching: MatchingRenderer,
  ordering: OrderingRenderer,
  'line-select': LineSelectRenderer,
  numeric: NumericRenderer,
  open: OpenRenderer,
}

export function AnswerInput(props: { question: Question; response: Response; onChange: (response: Response) => void; disabled: boolean; reveal: boolean; seed: string; shuffle: boolean }) {
  const Component = REGISTRY[props.question.interaction] as ComponentType<RendererProps>
  return <Component {...(props as unknown as RendererProps)} />
}
