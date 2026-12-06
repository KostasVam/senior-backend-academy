import { CONFIDENCES, type Confidence } from '@/domain/types'
import { cn } from '../cn'
import { CONFIDENCE_LABEL } from '../labels'

const SHORT: Record<Confidence, string> = { knew: 'Sure', uncertain: 'Uncertain', guessed: 'Guessing', 'did-not-know': "Don't know" }
export const CONFIDENCE_KEY: Record<string, Confidence> = { k: 'knew', u: 'uncertain', g: 'guessed', d: 'did-not-know' }

/** Asked before feedback is shown, so that hindsight cannot change the answer. */
export function ConfidencePicker({ value, onChange, disabled }: { value: Confidence | undefined; onChange: (value: Confidence) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-[13px] font-medium">How sure are you?</legend>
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
            <kbd className="rounded border border-line px-1 font-mono text-[10px] text-muted" aria-hidden="true">
              {Object.keys(CONFIDENCE_KEY).find((k) => CONFIDENCE_KEY[k] === c)?.toUpperCase()}
            </kbd>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
