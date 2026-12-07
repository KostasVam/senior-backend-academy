import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { now } from '@/domain/clock'
import { buildRoadmap, ROADMAP_STAGE_LABEL, roadmapByModule, type RoadmapStage, type RoadmapStep } from '@/domain/roadmap'
import { percent } from '@/ui/labels'
import { MasteryBadge } from '@/ui/MasteryBadge'
import { Badge, Button, Callout, Card, Collapsible, PageHeader, Segmented, Stat, type Tone } from '@/ui/primitives'
import { References } from '@/ui/question/Feedback'
import { PrimerView } from '@/ui/PrimerView'
import { RichText } from '@/ui/RichText'
import { startCustomPractice, startPractice } from '../session/create'

const STAGE_TONE: Record<RoadmapStage, Tone> = { fix: 'bad', learn: 'accent', strengthen: 'warn', maintain: 'ok' }
const STAGES: RoadmapStage[] = ['fix', 'learn', 'strengthen', 'maintain']
const STAGE_HELP: Record<RoadmapStage, string> = {
  fix: 'answered wrong last time',
  learn: 'not attempted yet',
  strengthen: 'little or shaky evidence',
  maintain: 'solid',
}
const PAGE = 8

export function RoadmapPage() {
  const content = useContent()
  const derived = useDerived()
  const [order, setOrder] = useState<'priority' | 'module'>('priority')
  const [stage, setStage] = useState<RoadmapStage | 'all'>('all')
  const [shown, setShown] = useState(PAGE)
  const steps = useMemo(() => buildRoadmap(content, derived, now()), [content, derived])
  const counts = useMemo(() => Object.fromEntries(STAGES.map((s) => [s, steps.filter((x) => x.stage === s).length])) as Record<RoadmapStage, number>, [steps])
  const filtered = stage === 'all' ? steps : steps.filter((s) => s.stage === stage)
  const untouched = derived.attempts.length === 0

  return (
    <div className="space-y-5">
      <PageHeader
        title="Learning Roadmap"
        description="What to study next and what to read for it, one step per subtopic. The order follows your answers: mistakes first, then what you have not tried, then what rests on thin evidence."
      />

      {untouched && (
        <Callout tone="info" title="No answers yet, so this is the default order">
          Until you answer some questions, the steps follow the importance of each module for a Java and Python backend role. Take the{' '}
          <Link className="underline" to="/diagnostic">
            diagnostic
          </Link>{' '}
          to get an order based on what you actually miss.
        </Callout>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STAGES.map((s) => (
          <Stat key={s} label={ROADMAP_STAGE_LABEL[s]} value={counts[s]} hint={`subtopics ${STAGE_HELP[s]}`} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Order"
          value={order}
          onChange={setOrder}
          options={[
            { value: 'priority', label: 'By priority' },
            { value: 'module', label: 'By module' },
          ]}
        />
        <Segmented
          label="Stage"
          value={stage}
          onChange={(v) => {
            setStage(v)
            setShown(PAGE)
          }}
          options={[{ value: 'all' as const, label: 'All' }, ...STAGES.map((s) => ({ value: s, label: `${ROADMAP_STAGE_LABEL[s]} (${counts[s]})` }))]}
        />
      </div>

      {order === 'priority' ? (
        <>
          <ol className="space-y-3">
            {filtered.slice(0, shown).map((step, i) => (
              <li key={`${step.module}/${step.subtopic}`}>
                <StepCard step={step} number={i + 1} defaultOpen={i === 0} />
              </li>
            ))}
          </ol>
          {filtered.length > shown && (
            <Button onClick={() => setShown((n) => n + PAGE)}>
              Show the next {Math.min(PAGE, filtered.length - shown)} of {filtered.length - shown} remaining steps
            </Button>
          )}
          {!filtered.length && <p className="text-sm text-muted">No subtopics at this stage.</p>}
        </>
      ) : (
        <div className="space-y-3">
          {roadmapByModule(filtered).map((group) => (
            <Collapsible
              key={group.module}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <span>{group.title}</span>
                  {STAGES.map((s) => {
                    const n = group.steps.filter((x) => x.stage === s).length
                    return n ? (
                      <Badge key={s} tone={STAGE_TONE[s]}>
                        {ROADMAP_STAGE_LABEL[s]} {n}
                      </Badge>
                    ) : null
                  })}
                </span>
              }
            >
              <ul className="space-y-3">
                {group.steps.map((step) => (
                  <li key={step.subtopic}>
                    <StepCard step={step} />
                  </li>
                ))}
              </ul>
            </Collapsible>
          ))}
        </div>
      )}
    </div>
  )
}

function StepCard({ step, number, defaultOpen = false }: { step: RoadmapStep; number?: number; defaultOpen?: boolean }) {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const go = (result: ReturnType<typeof startPractice>) => {
    if (result.ok) navigate(`/session/${result.session.id}`)
    else setError(result.reason)
  }
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">
            {number !== undefined && <span className="mr-1.5 text-muted tabular-nums">{number}.</span>}
            {step.title}
          </h2>
          <p className="text-xs text-muted">
            <Link className="hover:underline" to={`/modules/${step.module}`}>
              {step.moduleTitle}
            </Link>{' '}
            · {step.itemsAttempted} of {step.itemsTotal} questions attempted{step.itemsAttempted ? ` · mastery ${percent(step.mastery)}` : ''}
          </p>
        </div>
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone={STAGE_TONE[step.stage]}>{ROADMAP_STAGE_LABEL[step.stage]}</Badge>
          <MasteryBadge state={step.state} stale={step.stale} />
        </span>
      </div>
      <p className="mt-2 text-[13px]">
        <span className="font-medium">Why now: </span>
        {step.reason}
      </p>

      <Collapsible className="mt-3" defaultOpen={defaultOpen} title={step.primer ? 'Primer, what to read and what you missed' : 'What to know, what to read and what you missed'}>
        <div className="space-y-4">
          <section>
            <h3 className="mb-1 text-[13px] font-semibold">What to know</h3>
            <p className="text-[13px]">{step.scope}</p>
          </section>

          {step.primer && (
            <section className="rounded-md border border-line bg-surface px-3 py-3">
              <h3 className="mb-1 text-[13px] font-semibold">Primer</h3>
              <PrimerView primer={step.primer} />
            </section>
          )}

          {step.mistakes.length > 0 && (
            <section>
              <h3 className="mb-1 text-[13px] font-semibold">What you missed</h3>
              <ul className="space-y-2">
                {step.mistakes.map((m) => (
                  <li key={m.itemId} className="rounded-md border border-line bg-surface px-3 py-2 text-[13px]">
                    <Link className="font-medium text-accent hover:underline" to={`/question/${m.itemId}`}>
                      {m.title}
                    </Link>
                    {m.confidentWrong && (
                      <Badge tone="bad" className="ml-2">
                        confident and wrong
                      </Badge>
                    )}
                    <ul className="mt-1.5 space-y-1.5">
                      {m.misconceptions.map((c, i) => (
                        <li key={i}>
                          <p>
                            <span className="mr-1.5 rounded bg-bad-soft px-1 text-xs text-bad">Myth</span>
                            {c.claim}
                          </p>
                          <RichText text={c.correction} className="mt-0.5 text-muted" />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {step.prerequisites.length > 0 && (
            <section>
              <h3 className="mb-1 text-[13px] font-semibold">Background the missed questions assume</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                {step.prerequisites.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-1 text-[13px] font-semibold">Read</h3>
            <p className="mb-1.5 text-xs text-muted">
              {step.mistakes.length ? 'Sources behind the questions you missed come first, then the most cited ones.' : 'The sources most cited by the questions of this subtopic.'}
            </p>
            <References references={step.reading.map((r) => r.reference)} />
          </section>
        </div>
      </Collapsible>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {step.mistakes.length > 0 && (
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              go(
                startCustomPractice(
                  `Retry · ${step.title}`,
                  step.mistakes.map((m) => m.itemId),
                ),
              )
            }
          >
            Retry {step.mistakes.length} missed
          </Button>
        )}
        <Button size="sm" variant={step.mistakes.length ? 'secondary' : 'primary'} icon="play" onClick={() => go(startPractice({ module: step.module, subtopic: step.subtopic, count: 8, includeOpen: false }, 'immediate'))}>
          Practise this subtopic
        </Button>
        {step.conceptCards > 0 && (
          <Link className="text-[13px] text-accent hover:underline" to="/flashcards">
            {step.conceptCards} concept card{step.conceptCards === 1 ? '' : 's'}
          </Link>
        )}
        {error && (
          <span role="alert" className="text-[13px] text-bad">
            {error}
          </span>
        )}
      </div>
    </Card>
  )
}
