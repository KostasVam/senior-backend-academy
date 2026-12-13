import { useState } from 'react'
import { useApp } from '@/app/store'
import { Button, Textarea } from './primitives'

const CLIENT: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' }

/**
 * Copy for my Coach (docs/PART8_2_PLAN.md, section 5.8): a preview of the request, then a copy to
 * the clipboard. It says "copied", never "sent": the Academy sends nothing to any AI provider.
 */
export function CopyForCoach({ label, build }: { label: string; build: () => string }) {
  const client = useApp((s) => s.settings.coach?.preferredClient)
  const name = (client && CLIENT[client]) ?? 'your AI assistant'
  const [text, setText] = useState<string | null>(null)
  const [state, setState] = useState<'preview' | 'copied' | 'manual'>('preview')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text ?? '')
      setState('copied')
    } catch {
      setState('manual')
    }
  }
  if (text === null)
    return (
      <Button
        size="sm"
        icon="external"
        onClick={() => {
          setText(build())
          setState('preview')
        }}
      >
        {label}
      </Button>
    )
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-3" role="group" aria-label={label}>
      <p className="text-[13px] text-muted">
        Preview. Copy it, then paste it into {name} yourself. The Academy sends nothing.
      </p>
      <Textarea
        className="mt-2 font-mono text-xs"
        rows={8}
        readOnly
        value={text}
        aria-label="Request for your coach"
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => void copy()}>
          Copy
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setText(null)}>
          Close
        </Button>
        <span className="text-[13px] text-muted" role="status">
          {state === 'copied'
            ? `Copied. Paste it into ${name}; nothing has been sent.`
            : state === 'manual'
              ? 'Copying is blocked here; select the text above and copy it.'
              : ''}
        </span>
      </div>
    </div>
  )
}
