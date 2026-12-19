import { Link, useParams } from 'react-router'
import { useApp, useMeta, useDerived } from '@/app/store'
import { CURRICULUM, moduleDef, subtopicKey } from '@/content/curriculum'
import { MODULE_IDS, type ModuleId } from '@/domain/content/schema'
import { MASTERY_STATE_LABEL } from '@/domain/mastery'
import { DIFFICULTY_LABEL, FORMAT_LABEL, percent } from '@/ui/labels'
import { MasteryBadge } from '@/ui/MasteryBadge'
import { PrimerView } from '@/ui/PrimerView'
import { Badge, ButtonLink, Card, CardHeader, Collapsible, EmptyState, Meter, PageHeader } from '@/ui/primitives'
import { WithContent } from '@/app/WithContent'
import { StartPractice } from './StartPractice'

export function ModuleDetailPage() {
  const { moduleId = '' } = useParams()
  const content = useMeta()
  const { mastery, history } = useDerived()
  const itemState = useApp((s) => s.itemState)
  if (!(MODULE_IDS as readonly string[]).includes(moduleId)) {
    return <EmptyState title="Unknown module" action={<ButtonLink to="/modules">All modules</ButtonLink>} />
  }
  const id = moduleId as ModuleId
  const def = moduleDef(id)
  const mm = mastery.modules.get(id)
  const questions = content.questionsByModule.get(id) ?? []
  const designs = id === 'system-design' ? content.designs : []
  const incidents = content.incidents.filter((i) => i.module === id)
  const index = CURRICULUM.findIndex((m) => m.id === id)
  const prev = CURRICULUM[index - 1]
  const next = CURRICULUM[index + 1]

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-2 text-[13px] text-muted">
        <Link to="/modules" className="hover:underline">
          Study modules
        </Link>{' '}
        / Module {def.number}
      </nav>
      <PageHeader title={def.title} description={def.description} actions={mm && <MasteryBadge state={mm.state} stale={mm.stale} />} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Subtopics" description="Mastery per subtopic. Untested means no evidence yet, which is not the same as weak." />
            <ul className="divide-y divide-line">
              {def.subtopics.map((s) => {
                const sm = mastery.subtopics.get(subtopicKey(id, s.id))
                const count = content.questionsBySubtopic.get(subtopicKey(id, s.id))?.length ?? 0
                const primer = content.primerBySubtopic.get(subtopicKey(id, s.id))
                return (
                  <li key={s.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium">{s.title}</h3>
                        <p className="mt-0.5 text-[13px] text-muted">{s.scope}</p>
                      </div>
                      {sm && <MasteryBadge state={sm.state} stale={sm.stale} />}
                    </div>
                    {sm && sm.state !== 'no-content' && (
                      <div className="mt-2 grid grid-cols-[1fr_auto] items-center gap-3">
                        <Meter value={sm.mastery} label={`${s.title} mastery`} />
                        <span className="text-xs text-muted tabular-nums">
                          {sm.itemsAttempted ? percent(sm.mastery) : MASTERY_STATE_LABEL[sm.state]} · {sm.itemsAttempted}/{sm.itemsTotal} items
                          {sm.highestDifficultyWell ? ` · up to ${DIFFICULTY_LABEL[sm.highestDifficultyWell].toLowerCase()}` : ''}
                        </span>
                      </div>
                    )}
                    {count === 0 && s.id !== 'full-designs' && <p className="mt-1 text-xs text-muted">No questions in this subtopic yet.</p>}
                    {primer && (
                      <Collapsible className="mt-2" title={<span className="text-[13px]">Primer: what to know before practising</span>}>
                        <WithContent inline>
                          {(full) => {
                            const text = full.primerBySubtopic.get(subtopicKey(primer.module, primer.subtopic))
                            return text ? <PrimerView primer={text} /> : null
                          }}
                        </WithContent>
                      </Collapsible>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>

          {designs.length > 0 && (
            <Card>
              <CardHeader title="System design scenarios" actions={<ButtonLink size="sm" to="/lab">Open the lab</ButtonLink>} />
              <ul className="divide-y divide-line">
                {designs.map((d) => (
                  <li key={d.id}>
                    <Link to={`/lab/${d.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-2">
                      <span>{d.title}</span>
                      <Badge>{DIFFICULTY_LABEL[d.difficulty]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {incidents.length > 0 && (
            <Card>
              <CardHeader title="Incident scenarios" />
              <ul className="divide-y divide-line">
                {incidents.map((i) => (
                  <li key={i.id}>
                    <Link to={`/incidents/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-surface-2">
                      <span>{i.title}</span>
                      <Badge>{DIFFICULTY_LABEL[i.difficulty]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader title={`Question bank (${questions.length})`} description="Open any question to read it, answer it on its own, or review its explanation." />
            {questions.length ? (
              <ul className="divide-y divide-line">
                {questions.map((q) => {
                  const h = history.get(q.id)
                  return (
                    <li key={q.id}>
                      <Link to={`/question/${q.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-surface-2">
                        <span className="min-w-0 flex-1 text-sm">{q.title}</span>
                        <span className="flex flex-wrap gap-1.5">
                          {itemState[q.id]?.bookmarked && <Badge tone="accent">Bookmarked</Badge>}
                          {h && <Badge tone={h.lastCorrect ? 'ok' : 'bad'}>{h.lastCorrect ? 'Last: correct' : 'Last: incorrect'}</Badge>}
                          <Badge>{FORMAT_LABEL[q.format]}</Badge>
                          <Badge>{DIFFICULTY_LABEL[q.difficulty]}</Badge>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-4 py-6 text-sm text-muted">This module has no questions yet.</p>
            )}
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Practise this module</h2>
            <StartPractice module={id} />
          </Card>
          <div className="flex justify-between text-[13px]">
            {prev ? (
              <Link to={`/modules/${prev.id}`} className="text-accent hover:underline">
                ← {prev.short}
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link to={`/modules/${next.id}`} className="text-accent hover:underline">
                {next.short} →
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
