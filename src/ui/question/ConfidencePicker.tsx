import { CONFIDENCES, type Confidence } from '@/domain/types'
import { cn } from '../cn'
import { CONFIDENCE_LABEL } from '../labels'
import { CONFIDENCE_KEY } from './confidenceKeys'

const SHORT: Record<Confidence, string> = { knew: 'Sure', uncertain: 'Uncertain', guessed: 'Guessing', 'did-not-know': "Don't know" }

/**
 * Asked before feedback is shown, so that hindsight cannot change the answer.
 * `shortcuts`: show the key hints; only where the page handles those keys (the question player).
 */
export function ConfidencePicker({
  value,
  onChange,
  disabled,
  shortcuts = true,
  legend = 'How sure are you?',
}: {
  value: Confidence | undefined
  onChange: (value: Confidence) => void
  disabled?: boolean
  shortcuts?: boolean
  legend?: string
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-[13px] font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {CONFIDENCES.map((c) => (
          <label
            key={c}
            title={CONFIDENCE_LABEL[c]}
            className={cn(
              'inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-[13px] font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--accent)',
              value === c ? 'border-accent bg-accent-soft text-fg' : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg',
            )}
          >
            <input type="radio" name="confidence" className="sr-only" checked={value === c} onChange={() => onChange(c)} />
            {SHORT[c]}
            {shortcuts && (
              <kbd className="rounded border border-line px-1 font-mono text-[10px] text-muted" aria-hidden="true">
                {Object.keys(CONFIDENCE_KEY).find((k) => CONFIDENCE_KEY[k] === c)?.toUpperCase()}
              </kbd>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
