import { useState } from 'react'
import { setNote, setReport, toggleBookmark, useApp } from '@/app/store'
import { cn } from '../cn'
import { Icon, type IconName } from '../Icon'
import { Button, Textarea } from '../primitives'

type Panel = 'note' | 'report' | null

/** Bookmark toggle, personal note and problem report for any item. */
export function ItemTools({ itemId, compact }: { itemId: string; compact?: boolean }) {
  const state = useApp((s) => s.itemState[itemId])
  const rev = useApp((s) => s.content?.questionById.get(itemId)?.rev ?? s.content?.designById.get(itemId)?.rev ?? s.content?.incidentById.get(itemId)?.rev ?? s.content?.exerciseById.get(itemId)?.rev)
  const [panel, setPanel] = useState<Panel>(null)
  const [draft, setDraft] = useState(state?.note ?? '')
  const [reportDraft, setReportDraft] = useState(state?.report?.text ?? '')
  // When the same component is reused for another item, start from that item's saved text.
  // Adjusting state during render, rather than in an effect, avoids a render with stale drafts.
  const [shownFor, setShownFor] = useState(itemId)
  if (shownFor !== itemId) {
    setShownFor(itemId)
    setDraft(state?.note ?? '')
    setReportDraft(state?.report?.text ?? '')
    setPanel(null)
  }
  const hasNote = Boolean(state?.note?.trim())
  const hasReport = Boolean(state?.report)
  const toggle = (p: Exclude<Panel, null>) => setPanel((open) => (open === p ? null : p))

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <ToolButton icon="bookmark" active={Boolean(state?.bookmarked)} pressed={Boolean(state?.bookmarked)} compact={compact} label={state?.bookmarked ? 'Bookmarked' : 'Bookmark'} srLabel={state?.bookmarked ? 'Remove bookmark' : 'Bookmark'} onClick={() => toggleBookmark(itemId)} />
        <ToolButton icon="note" active={hasNote} expanded={panel === 'note'} compact={compact} label={hasNote ? 'Edit note' : 'Add note'} onClick={() => toggle('note')} />
        <ToolButton icon="flag" active={hasReport} expanded={panel === 'report'} compact={compact} label={hasReport ? 'Problem reported' : 'Report a problem'} onClick={() => toggle('report')} />
      </div>
      {panel === 'note' && (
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
      {panel === 'report' && (
        <form
          className="mt-2 space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            setReport(itemId, reportDraft, rev)
            setPanel(null)
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">What looks wrong?</span>
            <Textarea
              value={reportDraft}
              autoFocus
              placeholder="For example: option b is also correct because… , or the explanation contradicts the key."
              onChange={(e) => setReportDraft(e.target.value)}
            />
          </label>
          <p className="text-xs text-muted">Saved only on this device. Collect your reports under Bookmarks and notes, then copy them to send to whoever maintains the content.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={!reportDraft.trim()}>
              Save report
            </Button>
            {hasReport && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setReport(itemId, '')
                  setReportDraft('')
                  setPanel(null)
                }}
              >
                Remove report
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

function ToolButton({
  icon,
  label,
  srLabel,
  active,
  pressed,
  expanded,
  compact,
  onClick,
}: {
  icon: IconName
  label: string
  srLabel?: string
  active: boolean
  pressed?: boolean
  expanded?: boolean
  compact: boolean | undefined
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...(pressed !== undefined && { 'aria-pressed': pressed })}
      {...(expanded !== undefined && { 'aria-expanded': expanded })}
      {...(compact && { title: srLabel ?? label })}
      className={cn('inline-flex h-8 items-center gap-1.5 rounded border px-2 text-[13px]', active ? 'border-accent bg-accent-soft' : 'border-line text-muted hover:bg-surface-2 hover:text-fg')}
    >
      <Icon name={icon} size={14} />
      {compact ? <span className="sr-only">{srLabel ?? label}</span> : label}
    </button>
  )
}
