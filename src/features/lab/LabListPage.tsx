import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useApp, useContent } from '@/app/store'
import { moduleDef } from '@/content/curriculum'
import { attemptScore } from '@/domain/scoring'
import { DIFFICULTIES, type Difficulty } from '@/domain/content/schema'
import { DIFFICULTY_LABEL, formatDate, percent } from '@/ui/labels'
import { Badge, Card, PageHeader, Segmented } from '@/ui/primitives'

const PHASE_LABEL = {
  draft: 'In progress',
  'baseline-locked': 'Baseline locked',
  revealed: 'Reference revealed',
} as const

export function LabListPage() {
  const content = useContent()
  const designs = useApp((s) => s.designs)
  const attempts = useApp((s) => s.attempts)
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all')
  const best = useMemo(() => {
    const m = new Map<string, { score: number; at: number }>()
    for (const a of attempts) {
      if (a.itemKind !== 'design') continue
      const s = attemptScore(a)
      const prev = m.get(a.itemId)
      if (!prev || a.answeredAt > prev.at) m.set(a.itemId, { score: s, at: a.answeredAt })
    }
    return m
  }, [attempts])
  const list = content.designs.filter((d) => difficulty === 'all' || d.difficulty === difficulty)

  return (
    <div className="space-y-5">
      <PageHeader
        title="System Design Studio"
        description="Work a design the way an interview runs: clarify requirements and assumptions, estimate capacity, draw the architecture, walk the critical workflows, then test the design against failure scenarios. Choose guided mode for prompts and worked solutions, or interview mode to work unaided. The reference architecture and its alternatives stay hidden until you reveal them."
      />
      <Segmented
        label="Difficulty"
        value={difficulty}
        onChange={setDifficulty}
        options={[
          { value: 'all' as const, label: 'All' },
          ...DIFFICULTIES.filter((d) => content.designs.some((s) => s.difficulty === d)).map((d) => ({
            value: d,
            label: DIFFICULTY_LABEL[d],
          })),
        ]}
      />
      <p className="text-[13px] text-muted">
        Every scenario uses the Studio workflow. {content.designs.filter((d) => d.studio).length} enriched scenarios
        also state their requirements and assumptions, give structured reasoning for their failure scenarios, and come
        with reference invariants, workflows, decision considerations and judgment criteria written for them; the others
        use general criteria.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((d) => {
          const ws = designs[d.id]
          const last = best.get(d.id)
          return (
            <Card key={d.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-[15px] font-semibold">
                  <Link to={`/lab/${d.id}`} className="hover:underline">
                    {d.title}
                  </Link>
                </h2>
                {ws && <Badge tone={ws.phase === 'revealed' ? 'ok' : 'accent'}>{PHASE_LABEL[ws.phase]}</Badge>}
              </div>
              <p className="mt-1 flex-1 text-[13px] text-muted">{d.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <Badge>{DIFFICULTY_LABEL[d.difficulty]}</Badge>
                <Badge>about {d.estimatedMinutes} min</Badge>
                {d.studio && <Badge tone="accent">Enriched Studio scenario</Badge>}
                <Badge>{d.injections.length} failure scenarios</Badge>
                {d.relatedModules.slice(0, 3).map((m) => (
                  <Badge key={m}>{moduleDef(m).short}</Badge>
                ))}
                {last && (
                  <span className="ml-auto text-muted">
                    Last result {percent(last.score)} · {formatDate(last.at)}
                  </span>
                )}
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
