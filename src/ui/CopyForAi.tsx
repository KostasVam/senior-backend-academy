import { useState } from 'react'
import { Button, Textarea } from './primitives'

/**
 * Copies a ready-made review request to the clipboard, for pasting into an AI assistant.
 * The application itself sends nothing anywhere.
 */
export function CopyForAi({ build, label = 'Copy for AI review', what = 'the question, the rubric and your answer' }: { build: () => string; label?: string; what?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const [text, setText] = useState('')
  const copy = async () => {
    const prompt = build()
    setText(prompt)
    try {
      await navigator.clipboard.writeText(prompt)
      setState('copied')
    } catch {
      setState('manual')
    }
  }
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" icon="external" onClick={() => void copy()}>
          {label}
        </Button>
        <span className="text-[13px] text-muted" role="status">
          {state === 'copied'
            ? 'Copied. Paste it into an AI assistant such as Claude.'
            : state === 'manual'
              ? 'Copying is blocked here; select the text below and copy it.'
              : `Copies ${what} as one message to paste into an AI assistant. This app sends nothing.`}
        </span>
      </div>
      {state === 'manual' && <Textarea className="mt-3 font-mono text-xs" readOnly value={text} aria-label="Review request" onFocus={(e) => e.currentTarget.select()} />}
    </div>
  )
}
