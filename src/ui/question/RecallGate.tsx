import { useId, useState } from 'react'
import type { RecallRecord } from '@/domain/types'
import { Button } from '@/ui/primitives'

/**
 * Recall before revealing options: the learner answers from memory, or says they do not know,
 * before the options of a choice question are shown. What they write is kept apart from the
 * choice that follows and is never graded automatically.
 */
export function RecallGate({ onReveal }: { onReveal: (recall: { text: string; dontKnow: boolean }) => void }) {
  const [text, setText] = useState('')
  const id = useId()
  return (
    <div className="mt-4 rounded-md border border-line bg-surface-2 p-4">
      <label htmlFor={id} className="block text-sm font-medium">
        Answer from memory first
      </label>
      <p className="mt-1 text-[13px] text-muted">
        The options appear after you write an answer or say you do not know. Your recall is recorded separately from the
        choice you make next.
      </p>
      <textarea
        id={id}
        className="mt-3 min-h-24 w-full rounded-md border border-line bg-surface p-2 text-sm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What is the answer, and why?"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={!text.trim()}
          onClick={() => onReveal({ text: text.trim(), dontKnow: false })}
        >
          Show the options
        </Button>
        <Button variant="ghost" onClick={() => onReveal({ text: '', dontKnow: true })}>
          I don’t know: show the options
        </Button>
      </div>
    </div>
  )
}

const RATINGS: { value: 0 | 0.5 | 1; label: string }[] = [
  { value: 1, label: 'My recall matched' },
  { value: 0.5, label: 'Partly' },
  { value: 0, label: 'It did not match' },
]

/** After feedback: the learner compares what they recalled with the explanation. */
export function RecallRating({ recall, onRate }: { recall: RecallRecord; onRate: (rating: 0 | 0.5 | 1) => void }) {
  if (recall.dontKnow)
    return (
      <p className="mt-3 text-[13px] text-muted">
        You said you did not know before seeing the options. That is recorded as recall evidence of its own.
      </p>
    )
  return (
    <div className="mt-4 rounded-md border border-line p-3">
      <p className="text-sm font-medium">What you recalled before the options</p>
      <p className="mt-1 whitespace-pre-wrap text-[13px] text-muted">{recall.text}</p>
      <p className="mt-3 text-[13px]">Compare it with the explanation above:</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Rate your recall">
        {RATINGS.map((r) => (
          <Button
            key={r.value}
            size="sm"
            aria-pressed={recall.selfRating === r.value}
            variant={recall.selfRating === r.value ? 'primary' : 'secondary'}
            onClick={() => onRate(r.value)}
          >
            {r.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
