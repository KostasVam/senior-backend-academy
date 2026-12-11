import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useMeta } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import type { Exercise } from '@/domain/content/exercise'
import { DIFFICULTY_LABEL, formatDate } from '@/ui/labels'
import { Badge, Callout, Card, PageHeader, Stat } from '@/ui/primitives'

const KIND_LABEL: Record<Exercise['kind'], string> = { sql: 'SQL', python: 'Python' }
const SECTIONS: { kind: Exercise['kind']; title: string; text: string }[] = [
  { kind: 'sql', title: 'SQL on PostgreSQL', text: 'Each exercise loads its own tables. Your query is compared with a reference result, and you can ask for the real execution plan.' },
  { kind: 'python', title: 'Python', text: 'Write a function or class. Example cases run with Run; the full set runs when you submit.' },
]

export function CodeLabPage() {
  const content = useMeta()
  const attempts = useApp((s) => s.attempts)
  const last = useMemo(() => {
    const m = new Map<string, { solved: boolean; at: number }>()
    for (const a of attempts) {
      if (a.itemKind !== 'exercise') continue
      const prev = m.get(a.itemId)
      if (!prev || a.answeredAt > prev.at) m.set(a.itemId, { solved: a.grading.correct, at: a.answeredAt })
    }
    return m
  }, [attempts])
  const solved = content.exercises.filter((e) => last.get(e.id)?.solved).length

  return (
    <div className="space-y-5">
      <PageHeader
        title="Code Lab"
        description="Exercises you solve by writing code that really runs: SQL on a PostgreSQL engine and Python on CPython, both compiled to WebAssembly and running inside this browser tab."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Exercises" value={content.exercises.length} />
        <Stat label="Solved" value={solved} hint="last attempt passed" />
        <Stat label="Tried, not solved" value={[...last.values()].filter((x) => !x.solved).length} />
      </div>
      <Callout tone="info" title="What happens when you run code">
        Your code runs on your own device, in a worker that cannot reach other sites or this site's saved data. Your code is never sent to a server, and the worker cannot reach the cloud sync service either. The first run downloads the engine from this site (about 15 MB for SQL, 14 MB for Python); the browser then keeps it
        cached.
      </Callout>

      {SECTIONS.map((section) => {
        const list = content.exercises.filter((e) => e.kind === section.kind)
        if (!list.length) return null
        return (
          <section key={section.kind} className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">{section.title}</h2>
              <p className="text-[13px] text-muted">{section.text}</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {list.map((e) => {
                const result = last.get(e.id)
                return (
                  <Card key={e.id} className="flex flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[15px] font-semibold">
                        <Link to={`/code/${e.id}`} className="hover:underline">
                          {e.title}
                        </Link>
                      </h3>
                      {result && <Badge tone={result.solved ? 'ok' : 'warn'}>{result.solved ? 'Solved' : 'Not solved'}</Badge>}
                    </div>
                    <div className="mt-3 flex flex-1 flex-wrap items-end gap-1.5 text-xs">
                      <Badge>{KIND_LABEL[e.kind]}</Badge>
                      <Badge>{moduleDef(e.module).short}</Badge>
                      <Badge>{DIFFICULTY_LABEL[e.difficulty]}</Badge>
                      <Badge>about {e.estimatedMinutes} min</Badge>
                      {result && <span className="ml-auto text-muted">{formatDate(result.at)}</span>}
                    </div>
                  </Card>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
