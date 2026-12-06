import { useEffect, useState } from 'react'
import { setNote, toggleBookmark, useApp } from '@/app/store'
import { cn } from '../cn'
import { Icon } from '../Icon'
import { Textarea } from '../primitives'

/** Bookmark toggle and personal note for any item. */
export function ItemTools({ itemId, compact }: { itemId: string; compact?: boolean }) {
  const state = useApp((s) => s.itemState[itemId])
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(state?.note ?? '')
  useEffect(() => {
    setDraft(useApp.getState().itemState[itemId]?.note ?? '')
    setOpen(false)
  }, [itemId])
  const hasNote = Boolean(state?.note?.trim())
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => toggleBookmark(itemId)}
          aria-pressed={Boolean(state?.bookmarked)}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded border px-2 text-[13px]', state?.bookmarked ? 'border-accent bg-accent-soft' : 'border-line text-muted hover:bg-surface-2 hover:text-fg')}
        >
          <Icon name="bookmark" size={14} />
          {!compact && (state?.bookmarked ? 'Bookmarked' : 'Bookmark')}
          {compact && <span className="sr-only">{state?.bookmarked ? 'Remove bookmark' : 'Bookmark'}</span>}
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={cn('inline-flex h-8 items-center gap-1.5 rounded border px-2 text-[13px]', hasNote ? 'border-accent bg-accent-soft' : 'border-line text-muted hover:bg-surface-2 hover:text-fg')}
        >
          <Icon name="note" size={14} />
          {!compact && (hasNote ? 'Edit note' : 'Add note')}
          {compact && <span className="sr-only">{hasNote ? 'Edit note' : 'Add note'}</span>}
        </button>
      </div>
      {open && (
        <label className="mt-2 block">
          <span className="sr-only">Personal note</span>
          <Textarea
            value={draft}
            autoFocus
            placeholder="Your note. Saved on this device when you leave the field."
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (draft !== (state?.note ?? '')) setNote(itemId, draft)
            }}
          />
        </label>
      )}
    </div>
  )
}
