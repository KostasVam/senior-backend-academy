import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { cn } from '@/ui/cn'
import { Icon } from '@/ui/Icon'
import { Badge } from '@/ui/primitives'
import { buildSearchIndex, search, SEARCH_KIND_LABEL } from './search'
import { ensureContent, useContentIfLoaded, useMeta } from './store'
import { timed } from '@/domain/perf'

/** Global search (Ctrl+K or /). A modal dialog with a listbox of results. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const content = useMeta()
  const full = useContentIfLoaded()
  const index = useMemo(() => timed('search-index', () => buildSearchIndex(content, full)), [content, full])
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const results = useMemo(() => search(index, query), [index, query])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      // Item text joins the index once the full content is in. Part 9B (P9B.4): it is no longer
      // loaded in the background on every visit, so opening the search starts it, as the search page does.
      void ensureContent()
      setQuery('')
      setActive(0)
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close()
      else d.removeAttribute('open')
    }
  }, [open])

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-label="Search"
      className="m-auto mt-[10vh] w-[min(40rem,calc(100vw-2rem))] rounded-lg border border-line-strong bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/40"
    >
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Icon name="search" className="text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={results[active] ? `result-${active}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(results.length - 1, a + 1))
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
            else if (e.key === 'Enter' && results[active]) go(results[active].to)
            else return
            e.preventDefault()
          }}
          placeholder="Search concepts, terms, lessons, questions and labs"
          className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        />
        <kbd className="rounded border border-line px-1.5 text-[11px] text-muted">Esc</kbd>
      </div>
      <ul id="search-results" role="listbox" aria-label="Results" className="max-h-[60vh] overflow-y-auto p-1">
        {results.map((r, i) => (
          <li
            key={r.id}
            id={`result-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseMove={() => setActive(i)}
            onClick={() => go(r.to)}
            className={cn('flex cursor-pointer items-center gap-3 rounded px-3 py-2', i === active && 'bg-accent-soft')}
          >
            <Badge className="w-16 justify-center">{SEARCH_KIND_LABEL[r.kind]}</Badge>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{r.title}</span>
              <span className="block truncate text-xs text-muted">{r.subtitle}</span>
            </span>
          </li>
        ))}
        {!results.length && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{query}”.</li>}
      </ul>
      <p className="flex flex-wrap justify-between gap-2 border-t border-line px-3 py-1.5 text-xs text-muted">
        <span>↑ ↓ to move · Enter to open · {results.length} results</span>
        <button type="button" className="underline" onClick={() => go(`/search?q=${encodeURIComponent(query)}`)}>
          All results and filters
        </button>
      </p>
    </dialog>
  )
}
