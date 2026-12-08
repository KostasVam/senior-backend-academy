import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ensureContent, updateSettings, useApp, useMeta, useDerived } from '@/app/store'
import { moduleDef, subtopicDef } from '@/content/curriculum'
import type { Question, Track } from '@/domain/content/schema'
import type { QuestionMeta } from '@/content/meta'
import { STAGE_EXIT, trackProgress } from '@/domain/sessions/recommend'
import { percent } from '@/ui/labels'
import { Badge, Button, Callout, Card, EmptyState, Meter, PageHeader } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'
import { startScriptedMock } from '../mock/startMock'
import { startCustomPractice } from '../session/create'

type Stage = Track['stages'][number]

/** Questions in a stage: the focus module, limited to its subtopics, plus any question in that module carrying one of its tags. */
function stageQuestions<Q extends QuestionMeta>(stage: Stage, questions: readonly Q[]): Q[] {
  return questions.filter((q) =>
    stage.focus.some((f) => {
      if (q.module !== f.module) return false
      if (!f.subtopics?.length && !f.tags?.length) return true
      return Boolean(f.subtopics?.includes(q.subtopic)) || Boolean(f.tags?.some((t) => q.tags.includes(t)))
    }),
  )
}

export function TrackPage() {
  const content = useMeta()
  const { mastery, history } = useDerived()
  const activeTrackId = useApp((s) => s.settings.activeTrackId)
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const track = content.tracks.find((t) => t.id === activeTrackId) ?? content.tracks[0]

  useEffect(() => {
    const id = location.hash.slice(1)
    if (id) document.getElementById(`stage-${id}`)?.scrollIntoView({ block: 'start' })
  }, [location.hash])

  if (!track) return <EmptyState title="No study track available">Tracks are content files under src/content/tracks.</EmptyState>
  const progress = trackProgress(track, mastery)
  const firstOpen = progress.find((p) => !p.complete)

  const practise = (stage: Stage) => {
    const qs = stageQuestions(stage, content.questions)
    // Untested and incorrect questions first, so a stage session targets what is not yet known.
    const ranked = [...qs].sort((a, b) => rank(a) - rank(b)).slice(0, 15)
    const r = startCustomPractice(`Track: ${stage.title}`, ranked.map((q) => q.id))
    if (r.ok) navigate(`/session/${r.session.id}`)
    else setError(r.reason)
  }
  const rank = (q: QuestionMeta) => {
    const h = history.get(q.id)
    if (!h) return 0
    return h.lastCorrect ? 2 : 1
  }
  const rehearse = async (scenario: Track['interviewScenarios'][number]) => {
    // A mock interview needs the questions' follow-ups, which are in the full content.
    const full = await ensureContent()
    if (!full) {
      setError('The questions could not be loaded. Check the connection and try again.')
      return
    }
    const qs = scenario.questionIds.map((id) => full.questionById.get(id)).filter((q): q is Question => Boolean(q))
    const r = startScriptedMock(`Rehearsal: ${scenario.title}`, qs)
    if (r.ok) navigate(`/interviews/${r.session.id}`)
    else setError(r.reason)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={track.title} description={<RichText text={track.audience} inline />} />
      {content.tracks.length > 1 && (
        <label className="flex items-center gap-2 text-[13px]">
          Track
          <select className="h-9 rounded-md border border-line-strong bg-surface px-2" value={track.id} onChange={(e) => updateSettings({ activeTrackId: e.target.value })}>
            {content.tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <Callout tone="warn">{error}</Callout>}

      <section aria-labelledby="stages-heading" className="space-y-3">
        <h2 id="stages-heading" className="text-base font-semibold">
          Stages
        </h2>
        <p className="text-[13px] text-muted">
          A stage is complete when its subtopics average {percent(STAGE_EXIT.minMastery)} mastery and at least {percent(STAGE_EXIT.minTestedShare)} of them have been tested.
        </p>
        <ol className="space-y-3">
          {track.stages.map((stage, i) => {
            const p = progress[i]!
            const qs = stageQuestions(stage, content.questions)
            const current = firstOpen?.stageId === stage.id
            return (
              <li key={stage.id} id={`stage-${stage.id}`} className="scroll-mt-4">
                <Card className={current ? 'border-accent p-4' : 'p-4'}>
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="mt-0.5 font-mono text-sm text-muted">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                        {stage.title}
                        {p.complete ? <Badge tone="ok">Complete</Badge> : current ? <Badge tone="accent">Next up</Badge> : null}
                      </h3>
                      <RichText text={stage.rationale} className="mt-1 text-[13px] text-muted" />
                      <div className="mt-3 grid items-center gap-2 sm:grid-cols-[minmax(0,16rem)_auto]">
                        <Meter value={p.mastery} label={`${stage.title} mastery`} tone={p.complete ? 'ok' : 'accent'} />
                        <span className="text-xs text-muted tabular-nums">
                          {percent(p.mastery)} mastery · {p.tested} of {p.total} subtopics tested
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                        {stage.focus.flatMap((f) =>
                          f.subtopics?.length
                            ? f.subtopics.map((s) => (
                                <Link key={`${f.module}/${s}`} to={`/modules/${f.module}`}>
                                  <Badge>
                                    {moduleDef(f.module).short}: {subtopicDef(f.module, s)?.title ?? s}
                                  </Badge>
                                </Link>
                              ))
                            : [
                                <Link key={f.module} to={`/modules/${f.module}`}>
                                  <Badge>{moduleDef(f.module).short}</Badge>
                                </Link>,
                              ],
                        )}
                      </div>
                      {(stage.designIds.length > 0 || stage.incidentIds.length > 0) && (
                        <ul className="mt-3 space-y-1 text-[13px]">
                          {stage.designIds.map((id) => (
                            <li key={id}>
                              Design lab:{' '}
                              <Link className="text-accent underline" to={`/lab/${id}`}>
                                {content.designById.get(id)?.title ?? id}
                              </Link>
                            </li>
                          ))}
                          {stage.incidentIds.map((id) => (
                            <li key={id}>
                              Incident:{' '}
                              <Link className="text-accent underline" to={`/incidents/${id}`}>
                                {content.incidentById.get(id)?.title ?? id}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <Button variant={current ? 'primary' : 'secondary'} icon="play" onClick={() => practise(stage)} disabled={!qs.length}>
                      Practise ({Math.min(15, qs.length)})
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ol>
      </section>

      <section aria-labelledby="scenarios-heading" className="space-y-3">
        <h2 id="scenarios-heading" className="text-base font-semibold">
          Interview scenarios
        </h2>
        <p className="text-[13px] text-muted">Each scenario is a timed rehearsal of open questions with follow-ups, assessed against rubrics at the end. Every company and system in them is fictional.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {track.interviewScenarios.map((s) => (
            <Card key={s.id} className="flex flex-col p-4">
              <h3 className="font-semibold">{s.title}</h3>
              <RichText text={s.narrative} className="mt-1 text-[13px]" />
              <p className="mt-3 text-xs font-semibold text-muted uppercase">Points to make</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
                {s.talkingPoints.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-semibold text-muted uppercase">Pitfalls</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
                {s.pitfalls.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
              {s.designIds.length > 0 && (
                <p className="mt-3 text-[13px]">
                  Related designs:{' '}
                  {s.designIds.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <Link className="text-accent underline" to={`/lab/${id}`}>
                        {content.designById.get(id)?.title ?? id}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              <div className="mt-auto pt-4">
                <Button icon="play" onClick={() => void rehearse(s)}>
                  Rehearse ({s.questionIds.length} questions)
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}
