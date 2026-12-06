import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toggleBookmark, useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { formatDate } from '@/ui/labels'
import { Badge, Button, EmptyState, Input, PageHeader, Segmented } from '@/ui/primitives'
import { startCustomPractice } from '../session/create'

export function BookmarksPage() {
  const content = useContent()
  const itemState = useApp((s) => s.itemState)
  const navigate = useNavigate()
  const [filter, setFilter] = useState<'all' | 'bookmarks' | 'notes'>('all')
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    const lc = query.toLowerCase()
    return Object.values(itemState)
      .filter((s) => s.bookmarked || s.note?.trim())
      .flatMap((s) => {
        const q = content.questionById.get(s.itemId)
        const d = content.designById.get(s.itemId)
        const i = content.incidentById.get(s.itemId)
        const title = q?.title ?? d?.title ?? i?.title
        if (!title) return []
        const to = q ? `/question/${q.id}` : d ? `/lab/${d.id}` : `/incidents/${s.itemId}`
        const where = q ? moduleDef(q.module).short : d ? 'System design' : 'Incident'
        return [{ state: s, title, to, where, isQuestion: Boolean(q) }]
      })
      .filter((r) => (filter === 'all' ? true : filter === 'bookmarks' ? r.state.bookmarked : Boolean(r.state.note?.trim())))
      .filter((r) => !lc || r.title.toLowerCase().includes(lc) || Boolean(r.state.note?.toLowerCase().includes(lc)))
      .sort((a, b) => b.state.updatedAt - a.state.updatedAt)
  }, [itemState, content, filter, query])

  const bookmarkedQuestions = rows.filter((r) => r.isQuestion && r.state.bookmarked)
  const practise = () => {
    const r = startCustomPractice(
      'Bookmarked questions',
      bookmarkedQuestions.map((r) => r.state.itemId),
    )
    if (r.ok) navigate(`/session/${r.session.id}`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookmarks and notes"
        description="Items you bookmarked or annotated. Press B on any question to bookmark it."
        actions={
          bookmarkedQuestions.length > 0 && (
            <Button variant="primary" icon="play" onClick={practise}>
              Practise {bookmarkedQuestions.length} bookmarked
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'bookmarks', label: 'Bookmarks' },
            { value: 'notes', label: 'With notes' },
          ]}
        />
        <Input className="max-w-xs" placeholder="Filter by title or note" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter bookmarks" />
      </div>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.state.itemId} className="rounded-lg border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={r.to} className="min-w-0 flex-1 font-medium hover:underline">
                  {r.title}
                </Link>
                <Badge>{r.where}</Badge>
                <span className="text-xs text-muted">{formatDate(r.state.updatedAt)}</span>
                {r.state.bookmarked && (
                  <button type="button" className="text-xs text-muted underline hover:text-fg" onClick={() => toggleBookmark(r.state.itemId)}>
                    Remove bookmark
                  </button>
                )}
              </div>
              {r.state.note?.trim() && <p className="mt-2 border-l-2 border-line-strong pl-3 text-[13px] whitespace-pre-wrap">{r.state.note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={Object.keys(itemState).length ? 'Nothing matches' : 'No bookmarks or notes yet'}>Bookmark questions while you practise, or add notes from any question page.</EmptyState>
      )}
    </div>
  )
}
