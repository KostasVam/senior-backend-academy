import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { recordEvents, useApp, useContent, useDerived } from '@/app/store'
import { newId, now } from '@/domain/clock'
import { LEVEL_LABEL } from '@/domain/content/knowledge'
import { DEPTH_LABEL, DEPTHS, type Depth, type Lesson, type PracticeRef, type Segment } from '@/domain/content/lesson'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import {
  lessonProgress,
  planLesson,
  remainingMinutes,
  segmentAttempts,
  stageOf,
  type PlannedSegment,
  type SegmentAdvice,
} from '@/domain/lessons/engine'
import type { Attempt, LearningEvent } from '@/domain/types'
import { Exhibits } from '@/ui/exhibits/Exhibit'
import { CodeBlock } from '@/ui/CodeBlock'
import { ItemTools } from '@/ui/question/ItemTools'
import { References } from '@/ui/question/Feedback'
import { Badge, Button, ButtonLink, Callout, Card, EmptyState, Textarea, type Tone } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { useRunTarget } from '../concepts/useConceptActions'
import { useHotkeys } from '@/ui/useHotkeys'
import { startLessonPractice } from '../session/create'

const ADVICE_TONE: Record<SegmentAdvice, Tone> = { recommended: 'accent', optional: 'neutral', checkpoint: 'warn' }
const ADVICE_LABEL: Record<SegmentAdvice, string> = {
  recommended: 'Recommended',
  optional: 'Optional',
  checkpoint: 'Checkpoint',
}
const TYPE_LABEL: Record<Segment['type'], string> = {
  prerequisites: 'Prerequisites',
  diagnostic: 'Quick check',
  explanation: 'Explanation',
  diagram: 'Diagram',
  'worked-example': 'Worked example',
  guided: 'Guided practice',
  recall: 'Recall',
  application: 'Application',
  transfer: 'Transfer',
  summary: 'Summary',
}

function event(type: LearningEvent['type'], lesson: Lesson, extra: Partial<LearningEvent> = {}): LearningEvent {
  return { id: newId(), type, at: now(), lessonId: lesson.id, ...extra }
}

function itemTitle(content: ReturnType<typeof useContent>, ref: PracticeRef): string {
  switch (ref.kind) {
    case 'question':
      return content.questionById.get(ref.id)?.title ?? ref.id
    case 'exercise':
      return content.exerciseById.get(ref.id)?.title ?? ref.id
    case 'design':
      return content.designById.get(ref.id)?.title ?? ref.id
    case 'incident':
      return content.incidentById.get(ref.id)?.title ?? ref.id
  }
}

function PracticeStep({
  lesson,
  segment,
  refs,
  attempts,
  startedAt,
}: {
  lesson: Lesson
  segment: Segment
  refs: PracticeRef[]
  attempts: readonly Attempt[]
  startedAt: number | undefined
}) {
  const content = useContent()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const stage = stageOf(segment)!
  const mine = segmentAttempts(lesson, segment, attempts, startedAt)
  const questions = refs.filter((r) => r.kind === 'question').map((r) => r.id)
  const others = refs.filter((r) => r.kind !== 'question')
  const start = () => {
    const result = startLessonPractice({
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      segmentId: segment.id,
      stage,
      itemIds: questions,
    })
    if (result.ok) navigate(`/session/${result.session.id}`)
    else setError(result.reason)
  }
  return (
    <div className="space-y-3">
      {segment.type === 'guided' && <RichText text={segment.support} />}
      {segment.type === 'transfer' && (
        <Callout tone="info" title="A different context">
          <RichText text={segment.shift} />
        </Callout>
      )}
      <ul className="list-disc pl-5 text-sm">
        {refs.map((r) => (
          <li key={`${r.kind}:${r.id}`}>{itemTitle(content, r)}</li>
        ))}
      </ul>
      <p className="text-[13px] text-muted">
        {stage === 'guided'
          ? 'Hints are available. This attempt is recorded as assisted practice, not as independent evidence.'
          : stage === 'recall'
            ? 'Answer from memory first; the options appear afterwards. No hints.'
            : 'Answer on your own, without hints. This is what counts as evidence.'}
      </p>
      {mine.length > 0 && (
        <p className="text-[13px]">
          <Badge tone="ok">Answered</Badge> {mine.length} attempt{mine.length === 1 ? '' : 's'} recorded from this step.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {questions.length > 0 && (
          <Button variant="primary" onClick={start}>
            {mine.length ? 'Answer again' : 'Answer'}
          </Button>
        )}
        {others.map((r) => (
          <ButtonLink key={r.id} to={resourceRoute(r)!}>
            Open the {RESOURCE_DESCRIPTORS[r.kind].label.toLowerCase()}
          </ButtonLink>
        ))}
      </div>
      {others.length > 0 && (
        <p className="text-[13px] text-muted">Your result there is recorded as an ordinary attempt on that item.</p>
      )}
      {error && <Callout tone="bad">{error}</Callout>}
    </div>
  )
}

/** Starts a Test Out; its answers then make the matching lesson steps optional. */
function TestOutButton({ conceptIds, label }: { conceptIds: string[]; label: string }) {
  const { run, error } = useRunTarget()
  return (
    <div>
      <Button size="sm" onClick={() => run({ kind: 'test-out', conceptIds }, label)}>
        {label}
      </Button>
      {error && (
        <Callout tone="warn" className="mt-2">
          {error}
        </Callout>
      )}
    </div>
  )
}

function WorkedExample({ lesson, segment }: { lesson: Lesson; segment: Extract<Segment, { type: 'worked-example' }> }) {
  const content = useContent()
  const [shown, setShown] = useState(0)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const reveal = () => {
    if (shown === 0) recordEvents([event('example-viewed', lesson, { segmentId: segment.id })])
    setShown((n) => Math.min(segment.steps.length, n + 1))
  }
  const next = segment.steps[shown]
  return (
    <div className="space-y-4">
      <RichText text={segment.problem} />
      <div>
        <p className="text-sm font-medium">Assumptions</p>
        <ul className="list-disc pl-5 text-sm">
          {segment.assumptions.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      </div>
      <ol className="space-y-3">
        {segment.steps.slice(0, shown).map((step, i) => (
          <li key={i} className="rounded-md border border-line p-3">
            <p className="text-xs text-muted">Step {i + 1}</p>
            {step.learnerCompletes && drafts[i] && (
              <p className="mt-1 text-[13px] text-muted">
                Your version: <span className="whitespace-pre-wrap">{drafts[i]}</span>
              </p>
            )}
            <RichText text={step.text} />
            {step.code && <CodeBlock code={step.code.code} language={step.code.language} />}
            {step.state && (
              <div className="mt-2 rounded bg-surface-2 p-2 text-[13px]">
                <p className="text-xs font-medium text-muted">State after this step</p>
                <RichText text={step.state} />
              </div>
            )}
            <p className="mt-2 text-[13px]">
              <span className="font-medium">Why: </span>
              <RichText text={step.why} inline />
            </p>
          </li>
        ))}
      </ol>
      {next ? (
        next.learnerCompletes ? (
          <div className="rounded-md border border-dashed border-line p-3">
            <p className="text-sm font-medium">Step {shown + 1}: your turn</p>
            <p className="text-[13px] text-muted">Write this step yourself, then compare it with the worked version.</p>
            <Textarea
              className="mt-2"
              value={drafts[shown] ?? ''}
              onChange={(e) => setDrafts({ ...drafts, [shown]: e.target.value })}
              aria-label={`Your step ${shown + 1}`}
            />
            <Button className="mt-2" disabled={!drafts[shown]?.trim()} onClick={reveal}>
              Compare with the worked step
            </Button>
          </div>
        ) : (
          <Button onClick={reveal}>{shown === 0 ? 'Show the first step' : 'Show the next step'}</Button>
        )
      ) : (
        <>
          <Callout tone="ok" title="Result">
            <RichText text={segment.result} />
          </Callout>
          <Callout tone="warn" title="A common incorrect approach">
            <RichText text={segment.incorrectApproach.approach} />
            <p className="mt-2 font-medium">Why it fails</p>
            <RichText text={segment.incorrectApproach.whyItFails} />
          </Callout>
          {segment.next && (
            <p className="text-[13px] text-muted">Next, on your own: {itemTitle(content, segment.next)}.</p>
          )}
        </>
      )}
    </div>
  )
}

function Explanation({
  segment,
  initial,
}: {
  segment: Extract<Segment, { type: 'explanation' }>
  initial: Depth | undefined
}) {
  const available = DEPTHS.filter((d) => segment.depths[d])
  const [depth, setDepth] = useState<Depth>(initial && segment.depths[initial] ? initial : available[0]!)
  return (
    <div className="space-y-3">
      {available.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Depth of explanation">
          {available.map((d) => (
            <Button
              key={d}
              size="sm"
              variant={d === depth ? 'primary' : 'secondary'}
              aria-pressed={d === depth}
              onClick={() => setDepth(d)}
            >
              {DEPTH_LABEL[d]}
            </Button>
          ))}
        </div>
      )}
      <RichText text={segment.depths[depth]!} />
      {segment.simplifications?.length ? (
        <Callout tone="info" title="Simplified on purpose">
          <ul className="list-disc pl-5">
            {segment.simplifications.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </Callout>
      ) : null}
    </div>
  )
}

function SegmentBody({
  lesson,
  planned,
  attempts,
  startedAt,
}: {
  lesson: Lesson
  planned: PlannedSegment
  attempts: readonly Attempt[]
  startedAt: number | undefined
}) {
  const { segment } = planned
  const concepts = useContent().knowledgeById
  const derived = useDerived()
  switch (segment.type) {
    case 'prerequisites': {
      const missing = segment.concepts.filter((id) => !hasIndependentSuccess(derived.conceptEvidence.get(id)))
      return (
        <div className="space-y-3">
          <ul className="space-y-1.5 text-sm">
            {segment.concepts.map((id) => {
              const e = derived.conceptEvidence.get(id)
              const ok = hasIndependentSuccess(e)
              const tried = hasIndependentEvidence(e)
              return (
                <li key={id} className="flex flex-wrap items-center gap-2">
                  <Badge tone={ok ? 'ok' : tried ? 'warn' : 'neutral'}>
                    {ok ? 'Answered correctly' : tried ? 'Not yet correct' : 'No evidence yet'}
                  </Badge>
                  <Link to={`/concepts/${id}`} className="underline">
                    {concepts.get(id)?.title ?? id}
                  </Link>
                </li>
              )
            })}
          </ul>
          {missing.length > 0 && (
            <TestOutButton
              conceptIds={missing}
              label={`Test out of ${missing.length === 1 ? 'it' : `these ${missing.length}`}`}
            />
          )}
        </div>
      )
    }
    case 'explanation':
      return <Explanation segment={segment} initial={planned.depth} />
    case 'diagram':
      return (
        <div className="space-y-3">
          <RichText text={segment.purpose} />
          <Exhibits exhibits={[segment.exhibit]} />
          <details className="text-[13px]">
            <summary className="cursor-pointer">Text description of the diagram</summary>
            <RichText text={segment.alt} />
          </details>
        </div>
      )
    case 'worked-example':
      return <WorkedExample lesson={lesson} segment={segment} />
    case 'summary':
      return (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {segment.points.map((p, i) => (
            <li key={i}>
              <RichText text={p} inline />
            </li>
          ))}
        </ul>
      )
    case 'diagnostic':
      return (
        <PracticeStep
          lesson={lesson}
          segment={segment}
          refs={segment.items}
          attempts={attempts}
          startedAt={startedAt}
        />
      )
    case 'guided':
    case 'recall':
    case 'application':
    case 'transfer':
      return (
        <PracticeStep
          lesson={lesson}
          segment={segment}
          refs={[segment.item]}
          attempts={attempts}
          startedAt={startedAt}
        />
      )
  }
}

export function LessonPage() {
  const { id = '' } = useParams()
  const [search, setSearch] = useSearchParams()
  const content = useContent()
  const derived = useDerived()
  const events = useApp((s) => s.events)
  const attempts = useApp((s) => s.attempts)
  const [skipping, setSkipping] = useState(false)
  const [reason, setReason] = useState('')
  const lesson = content.lessonById.get(id)
  const plan = useMemo(
    () => (lesson ? planLesson(lesson, content.knowledgeById, derived.conceptEvidence) : undefined),
    [lesson, content, derived],
  )
  const progress = useMemo(
    () => (lesson ? lessonProgress(lesson, events, attempts) : undefined),
    [lesson, events, attempts],
  )

  const requested = search.get('segment')
  const index = Math.max(0, lesson?.segments.findIndex((s) => s.id === requested) ?? 0)
  const go = (i: number) => {
    if (!lesson) return
    const target = lesson.segments[Math.max(0, Math.min(lesson.segments.length - 1, i))]!
    setSearch({ segment: target.id }, { replace: true })
    setSkipping(false)
    setReason('')
    window.scrollTo?.({ top: 0 })
  }
  useHotkeys({ arrowright: () => go(index + 1), arrowleft: () => go(index - 1) }, Boolean(lesson))

  if (!lesson || !plan || !progress) {
    return (
      <EmptyState title="This lesson does not exist" action={<ButtonLink to="/lessons">All lessons</ButtonLink>}>
        It may have been renamed or removed.
      </EmptyState>
    )
  }
  const planned = plan.segments[index]!
  const segment = planned.segment
  const left = remainingMinutes(lesson, plan, progress.done)
  const taught = [...new Set(lesson.objectives.map((o) => o.concept))].flatMap(
    (c) => content.knowledgeById.get(c) ?? [],
  )
  const readings = [...new Map(taught.flatMap((c) => c.readings).map((r) => [r.url ?? r.title, r])).values()]
  const isPractice = stageOf(segment) !== undefined
  const markDone = () => {
    const first = !progress.started
    recordEvents([
      ...(first ? [event('lesson-started', lesson)] : []),
      event('segment-completed', lesson, { segmentId: segment.id }),
    ])
    go(index + 1)
  }
  const skip = () => {
    recordEvents([
      ...(!progress.started ? [event('lesson-started', lesson)] : []),
      event('activity-skipped', lesson, { segmentId: segment.id, ...(reason.trim() ? { reason: reason.trim() } : {}) }),
    ])
    go(index + 1)
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[16rem_1fr]">
      <aside aria-label="Lesson outline" className="order-2 lg:order-1">
        <Card className="p-3">
          <p className="text-xs text-muted">Lesson</p>
          <h1 className="text-base font-semibold leading-snug">{lesson.title}</h1>
          <p className="mt-1 text-xs text-muted">
            Level {lesson.level}: {LEVEL_LABEL[lesson.level]} · about {plan.estimatedMinutes} of {lesson.minutes}{' '}
            minutes for the recommended steps
            {progress.started && <>, about {left} left</>}
          </p>
          <div className="mt-2">
            <ItemTools itemId={lesson.id} compact />
          </div>
          <nav aria-label="Lesson steps" className="mt-2">
            <ol className="space-y-1">
              {plan.segments.map((p, i) => (
                <li key={p.segment.id}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={i === index ? 'step' : undefined}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[13px] ${i === index ? 'bg-accent-soft font-medium' : 'hover:bg-surface-2'}`}
                  >
                    <span aria-hidden className="w-4 text-center">
                      {progress.done.has(p.segment.id) ? '✓' : i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{p.segment.title}</span>
                    {p.advice !== 'recommended' && (
                      <span className="text-[11px] text-muted">{p.advice === 'checkpoint' ? '◆' : 'opt.'}</span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <p className="mt-3 text-[12px] text-muted">
            {progress.completed
              ? 'Every checkpoint has been answered. Completing a lesson is study activity; your answers are the evidence.'
              : `${progress.checkpointsAttempted.length} of ${lesson.completion.attempt.length} checkpoints answered.`}
          </p>
          <details open className="mt-3 text-[13px]">
            <summary className="cursor-pointer">
              <h2 className="inline text-xs font-medium text-muted">Objectives ({lesson.objectives.length})</h2>
            </summary>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {lesson.objectives.map((o) => {
                const obj = content.knowledgeById.get(o.concept)?.objectives.find((x) => x.id === o.objective)
                return <li key={`${o.concept}:${o.objective}`}>{obj?.text ?? o.objective}</li>
              })}
            </ul>
          </details>
          {plan.prerequisites.length > 0 && (
            <div className="mt-3 text-[13px]">
              <h2 className="text-xs font-medium text-muted">Builds on</h2>
              <ul className="mt-1 space-y-0.5">
                {plan.prerequisites.map((p) => (
                  <li key={p.conceptId}>
                    <Link to={`/concepts/${p.conceptId}`} className="hover:underline">
                      {p.title}
                    </Link>
                    <span className="text-xs text-muted">
                      {' '}
                      (
                      {p.status === 'demonstrated'
                        ? 'shown'
                        : p.status === 'no-evidence'
                          ? 'not assessed'
                          : 'not yet shown'}
                      )
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {readings.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-medium text-muted">
                Reference reading ({readings.length})
              </summary>
              <div className="mt-2">
                <References references={readings} />
              </div>
            </details>
          )}
        </Card>
      </aside>

      <div className="order-1 min-w-0 lg:order-2">
        <Card className="p-4 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge>{TYPE_LABEL[segment.type]}</Badge>
            <Badge tone={ADVICE_TONE[planned.advice]}>{ADVICE_LABEL[planned.advice]}</Badge>
            <span className="text-xs text-muted">
              Step {index + 1} of {lesson.segments.length}
            </span>
          </div>
          <h2 className="text-lg font-semibold tracking-tight">{segment.title}</h2>
          <p className="mt-1 text-[13px] text-muted">{planned.reason}</p>
          {index === 0 && (
            <div className="mt-4 rounded-md bg-surface-2 p-3 text-sm">
              <p>
                {plan.objectivesDemonstrated} of the lesson’s {plan.objectivesTotal} objectives already shown in your
                independent answers.
              </p>
              {plan.objectivesDemonstrated < plan.objectivesTotal && (
                <div className="mt-2">
                  <TestOutButton
                    conceptIds={[...new Set(lesson.objectives.map((o) => o.concept))]}
                    label="Already know this? Test out"
                  />
                </div>
              )}
            </div>
          )}
          <div className="mt-4">
            <SegmentBody lesson={lesson} planned={planned} attempts={attempts} startedAt={progress.startedAt} />
          </div>
        </Card>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button disabled={index === 0} onClick={() => go(index - 1)}>
            Previous
          </Button>
          <div className="flex flex-wrap gap-2">
            {!skipping && (
              <Button variant="ghost" onClick={() => setSkipping(true)}>
                Skip this step
              </Button>
            )}
            {!isPractice && (
              <Button variant="primary" onClick={markDone}>
                {index === lesson.segments.length - 1 ? 'Done' : 'Done, next step'}
              </Button>
            )}
            {isPractice && index < lesson.segments.length - 1 && (
              <Button onClick={() => go(index + 1)}>Next step</Button>
            )}
          </div>
        </div>
        {skipping && (
          <Callout tone="info" title="Skip this step" className="mt-3">
            <p>
              A skip is recorded as a skip. It is never counted as knowing the material, and you can come back at any
              time.
            </p>
            <Textarea
              className="mt-2"
              placeholder="Why? (optional, for your own record)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-label="Reason for skipping"
            />
            <div className="mt-2 flex gap-2">
              <Button variant="primary" onClick={skip}>
                Skip
              </Button>
              <Button onClick={() => setSkipping(false)}>Cancel</Button>
            </div>
          </Callout>
        )}
        <p className="mt-4 text-xs text-muted">
          Reading and skipping are recorded as study activity, never as evidence.{' '}
          <Link to="/lessons" className="underline">
            All lessons
          </Link>
        </p>
      </div>
    </div>
  )
}
