import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toggleBookmark, useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { formatDate } from '@/ui/labels'
import { Badge, Button, EmptyState, Input, PageHeader, Segmented, Textarea } from '@/ui/primitives'
import { startCustomPractice } from '../session/create'

export function BookmarksPage() {
  const content = useContent()
  const itemState = useApp((s) => s.itemState)
  const navigate = useNavigate()
  const [filter, setFilter] = useState<'all' | 'bookmarks' | 'notes' | 'reports'>('all')
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState<'idle' | 'copied' | 'manual'>('idle')

  const rows = useMemo(() => {
    const lc = query.toLowerCase()
    return Object.values(itemState)
      .filter((s) => s.bookmarked || s.note?.trim() || s.report)
      .flatMap((s) => {
        const q = content.questionById.get(s.itemId)
        const d = content.designById.get(s.itemId)
        const i = content.incidentById.get(s.itemId)
        const e = content.exerciseById.get(s.itemId)
        const l = content.lessonById.get(s.itemId)
        const title = q?.title ?? d?.title ?? i?.title ?? e?.title ?? l?.title
        if (!title) return []
        const to = q ? `/question/${q.id}` : d ? `/lab/${d.id}` : e ? `/code/${e.id}` : l ? `/lessons/${l.id}` : `/incidents/${s.itemId}`
        const where = q ? moduleDef(q.module).short : d ? 'System design' : e ? 'Code Lab' : l ? 'Lesson' : 'Incident'
        const rev = q?.rev ?? d?.rev ?? i?.rev ?? e?.rev
        return [{ state: s, title, to, where, rev, isQuestion: Boolean(q) }]
      })
      .filter((r) => (filter === 'all' ? true : filter === 'bookmarks' ? r.state.bookmarked : filter === 'notes' ? Boolean(r.state.note?.trim()) : Boolean(r.state.report)))
      .filter((r) => !lc || r.title.toLowerCase().includes(lc) || Boolean(r.state.note?.toLowerCase().includes(lc)) || Boolean(r.state.report?.text.toLowerCase().includes(lc)))
      .sort((a, b) => b.state.updatedAt - a.state.updatedAt)
  }, [itemState, content, filter, query])

  const bookmarkedQuestions = rows.filter((r) => r.isQuestion && r.state.bookmarked)
  const reported = useMemo(
    () =>
      Object.values(itemState)
        .filter((s) => s.report)
        .sort((a, b) => (a.report?.at ?? 0) - (b.report?.at ?? 0)),
    [itemState],
  )
  const reportText = reported
    .map((s) => {
      const title =
        content.questionById.get(s.itemId)?.title ??
        content.designById.get(s.itemId)?.title ??
        content.incidentById.get(s.itemId)?.title ??
        content.exerciseById.get(s.itemId)?.title ??
        content.lessonById.get(s.itemId)?.title ??
        '(no longer in the content)'
      const rev = s.report?.rev ? ` rev ${s.report.rev}` : ''
      return `- ${s.itemId}${rev}, "${title}" (${formatDate(s.report?.at ?? 0)}):\n  ${s.report?.text.replace(/\n/g, '\n  ')}`
    })
    .join('\n')
  const copyReports = async () => {
    try {
      await navigator.clipboard.writeText(`Problems reported in Senior Backend Academy:\n${reportText}\n`)
      setCopied('copied')
    } catch {
      setCopied('manual')
    }
  }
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
        description="Items you bookmarked, annotated or reported a problem with. Press B on any question to bookmark it."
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
            { value: 'reports', label: `Reported (${reported.length})` },
          ]}
        />
        <Input className="max-w-xs" placeholder="Filter by title or note" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Filter bookmarks" />
      </div>
      {filter === 'reports' && reported.length > 0 && (
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button icon="flag" onClick={() => void copyReports()}>
              Copy {reported.length} report{reported.length === 1 ? '' : 's'} as text
            </Button>
            <span className="text-[13px] text-muted" role="status">
              {copied === 'copied' ? 'Copied. Paste it wherever you send feedback.' : copied === 'manual' ? 'Copying is blocked here; select the text below and copy it.' : 'Reports stay on this device until you copy and send them.'}
            </span>
          </div>
          {copied === 'manual' && <Textarea className="mt-3 font-mono text-xs" readOnly value={reportText} aria-label="Reports as text" onFocus={(e) => e.currentTarget.select()} />}
        </div>
      )}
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
              {r.state.report && (
                <p className="mt-2 border-l-2 border-warn pl-3 text-[13px] whitespace-pre-wrap">
                  <span className="font-medium">Reported problem{r.state.report.rev && r.rev && r.state.report.rev !== r.rev ? ' (the item has been revised since)' : ''}: </span>
                  {r.state.report.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={Object.keys(itemState).length ? 'Nothing matches' : 'No bookmarks or notes yet'}>Bookmark questions and lessons while you study, add notes, or use “Report a problem” when an answer looks wrong.</EmptyState>
      )}
    </div>
  )
}
