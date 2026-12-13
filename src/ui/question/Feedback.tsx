import type { FollowUp, Question, Reference, RubricCriterion } from '@/domain/content/schema'
import { openAnswerPrompt } from '@/domain/aiPrompt'
import { CopyForAi } from '../CopyForAi'
import type { Confidence } from '@/domain/types'
import { cn } from '../cn'
import { Icon } from '../Icon'
import { CONFIDENCE_LABEL, DIFFICULTY_LABEL, percent } from '../labels'
import { Badge, Callout, Checkbox, Collapsible } from '../primitives'
import { RichText } from '../RichText'
import { StudyWhy } from './StudyWhy'
import { mistakePrompt } from '@/domain/guided/handoff'
import { academyLink } from '../academyLink'
import { CopyForCoach } from '../CopyForCoach'

const LEVEL_LABEL: Record<RubricCriterion['level'], string> = { must: 'Expected', senior: 'Senior signal', staff: 'Staff signal' }

/** Rubric the learner ticks after comparing their answer with the reference. */
export function RubricChecklist({
  rubric,
  ticked,
  onChange,
  disabled,
  idPrefix = '',
}: {
  rubric: readonly RubricCriterion[]
  ticked: Record<string, boolean>
  onChange?: ((ticked: Record<string, boolean>) => void) | undefined
  disabled?: boolean
  /** Prefix applied to criterion ids when several rubrics share one record. */
  idPrefix?: string
}) {
  return (
    <ul className="space-y-2">
      {rubric.map((c) => {
        const key = `${idPrefix}${c.id}`
        return (
          <li key={key} className="rounded-md border border-line bg-surface px-3 py-2">
            <Checkbox checked={Boolean(ticked[key])} disabled={Boolean(disabled) || !onChange} onChange={(checked) => onChange?.({ ...ticked, [key]: checked })}>
              <span>{c.text}</span>
              <span className="mt-1 flex gap-1.5">
                <Badge tone={c.level === 'must' ? 'neutral' : c.level === 'senior' ? 'info' : 'accent'}>{LEVEL_LABEL[c.level]}</Badge>
                <Badge>weight {c.weight}</Badge>
              </span>
            </Checkbox>
          </li>
        )
      })}
    </ul>
  )
}

export function References({ references }: { references: readonly Reference[] }) {
  return (
    <ul className="space-y-1 text-[13px]">
      {references.map((r, i) => (
        <li key={i} className="flex gap-2">
          <Badge className="shrink-0 self-start">{r.kind}</Badge>
          <span>
            {r.url ? (
              <a href={r.url} target="_blank" rel="noreferrer noopener" className="text-accent underline underline-offset-2">
                {r.title}
                <Icon name="external" size={11} className="ml-1 inline" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              r.title
            )}
            {r.locator && <span className="text-muted"> · {r.locator}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function FollowUps({
  followUps,
  ticked,
  onTick,
  answers,
}: {
  followUps: readonly FollowUp[]
  /** Keyed `${followUpIndex}:${pointIndex}`. */
  ticked?: Record<string, boolean> | undefined
  onTick?: ((ticked: Record<string, boolean>) => void) | undefined
  answers?: Record<string, string> | undefined
}) {
  return (
    <ol className="space-y-3">
      {followUps.map((f, i) => (
        <li key={i} className="rounded-md border border-line bg-surface px-3 py-2.5">
          <div className="flex items-start gap-2">
            <span className="font-mono text-[13px] text-muted">{i + 1}</span>
            <div className="min-w-0 flex-1 space-y-2">
              <RichText text={f.prompt} className="font-medium" />
              <Badge>{DIFFICULTY_LABEL[f.difficulty]}</Badge>
              {answers?.[String(i)]?.trim() && (
                <div className="rounded border border-line bg-surface-2 px-2.5 py-2 text-[13px]">
                  <p className="mb-1 text-xs font-medium text-muted">Your answer</p>
                  <p className="whitespace-pre-wrap">{answers[String(i)]}</p>
                </div>
              )}
              <div>
                <p className="mb-1 text-xs font-medium text-muted">A strong answer covers</p>
                {onTick ? (
                  <ul className="space-y-1.5">
                    {f.keyPoints.map((point, j) => (
                      <li key={j}>
                        <Checkbox checked={Boolean(ticked?.[`${i}:${j}`])} onChange={(checked) => onTick({ ...ticked, [`${i}:${j}`]: checked })}>
                          {point}
                        </Checkbox>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="list-disc space-y-1 pl-5 text-[13px]">
                    {f.keyPoints.map((point, j) => (
                      <li key={j}>{point}</li>
                    ))}
                  </ul>
                )}
              </div>
              {f.modelAnswer && (
                <Collapsible title="Model answer">
                  <RichText text={f.modelAnswer} className="text-[13px]" />
                </Collapsible>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export interface Outcome {
  kind: 'auto' | 'self' | 'blended'
  raw: number
  correct: boolean
  confidence: Confidence
  revealed: boolean
  hintsUsed: number
  score: number
}

function OutcomeBanner({ outcome }: { outcome: Outcome }) {
  if (outcome.kind !== 'auto') {
    return (
      <Callout tone="info" title={`Self-assessed: ${percent(outcome.raw)} of the rubric`}>
        Counted as {percent(outcome.score)} toward mastery. Self-assessed answers are capped at 85%, because marking your own work is generous by nature.
      </Callout>
    )
  }
  if (outcome.revealed) {
    return (
      <Callout tone="warn" title="Answer revealed">
        Recorded as not known. It will come back in the weakness trainer.
      </Callout>
    )
  }
  const confident = outcome.confidence === 'knew'
  if (outcome.correct) {
    const guessed = outcome.confidence === 'guessed' || outcome.confidence === 'did-not-know'
    return (
      <Callout tone={guessed ? 'warn' : 'ok'} title={guessed ? 'Correct, but a guess' : outcome.confidence === 'uncertain' ? 'Correct, with some doubt' : 'Correct'}>
        {guessed
          ? `A correct guess is not treated as understanding: it counts ${percent(outcome.score)} and the item returns in two days.`
          : `Counted as ${percent(outcome.score)} toward mastery${outcome.hintsUsed ? ` (reduced for ${outcome.hintsUsed} hint${outcome.hintsUsed > 1 ? 's' : ''})` : ''}.`}
      </Callout>
    )
  }
  return (
    <Callout tone="bad" title={outcome.raw > 0 ? `Partly correct (${percent(outcome.raw)})` : confident ? 'Incorrect, and you were sure' : 'Incorrect'}>
      {confident
        ? 'Being confident and wrong is the most useful thing to find before an interview. This item is scheduled for an early review.'
        : `Confidence stated: ${CONFIDENCE_LABEL[outcome.confidence].toLowerCase()}. Counted as ${percent(outcome.score)}.`}
    </Callout>
  )
}

/** Everything shown after an answer has been graded. */
export function Feedback({
  question,
  outcome,
  rubricTicked,
  onRubricChange,
  followUpTicked,
  onFollowUpTick,
  followUpAnswers,
  answerText,
  className,
}: {
  question: Question
  outcome?: Outcome | undefined
  rubricTicked?: Record<string, boolean> | undefined
  onRubricChange?: ((ticked: Record<string, boolean>) => void) | undefined
  followUpTicked?: Record<string, boolean> | undefined
  onFollowUpTick?: ((ticked: Record<string, boolean>) => void) | undefined
  followUpAnswers?: Record<string, string> | undefined
  /** The learner's written answer to an open question; enables the AI review request. */
  answerText?: string | undefined
  className?: string
}) {
  return (
    <div className={cn('space-y-4', className)}>
      {outcome && <OutcomeBanner outcome={outcome} />}
      {outcome && !outcome.correct && <StudyWhy itemId={question.id} />}
      {outcome && !outcome.correct && (
        <CopyForCoach
          label="Copy for my Coach: help me understand this mistake"
          build={() => mistakePrompt(question, academyLink)}
        />
      )}

      {question.interaction === 'open' && (
        <section className="space-y-3">
          <div>
            <h3 className="mb-1.5 text-sm font-semibold">Reference answer</h3>
            <div className="rounded-md border border-line bg-surface px-3 py-3">
              <RichText text={question.modelAnswer} />
            </div>
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">Assess your answer</h3>
            <p className="mb-2 text-[13px] text-muted">Tick only what your answer really covered. The reference is one good answer, not the only one.</p>
            <RubricChecklist rubric={question.rubric} ticked={rubricTicked ?? {}} onChange={onRubricChange} />
          </div>
          {answerText?.trim() && <CopyForAi build={() => openAnswerPrompt(question, answerText, followUpAnswers)} />}
          <Callout tone="warn" title="Red flags an interviewer would notice">
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {question.redFlags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>
          </Callout>
        </section>
      )}

      <section>
        <h3 className="mb-1.5 text-sm font-semibold">Explanation</h3>
        <RichText text={question.explanation} />
      </section>

      <section>
        <h3 className="mb-1.5 text-sm font-semibold">In production</h3>
        <RichText text={question.productionImplications} />
      </section>

      <section>
        <h3 className="mb-1.5 text-sm font-semibold">Common misconceptions</h3>
        <ul className="space-y-2">
          {question.misconceptions.map((m, i) => (
            <li key={i} className="rounded-md border border-line bg-surface px-3 py-2">
              <p className="font-medium">
                <span className="mr-1.5 rounded bg-bad-soft px-1 text-xs text-bad">Myth</span>
                {m.claim}
              </p>
              <RichText text={m.correction} className="mt-1 text-[13px]" />
            </li>
          ))}
        </ul>
      </section>

      {question.interaction !== 'open' && (
        <Collapsible title="How to say it in an interview">
          <RichText text={question.modelAnswer} />
        </Collapsible>
      )}

      <Collapsible title={`Follow-up questions (${question.followUps.length})`} defaultOpen={Boolean(onFollowUpTick)}>
        <FollowUps followUps={question.followUps} ticked={followUpTicked} onTick={onFollowUpTick} answers={followUpAnswers} />
      </Collapsible>

      {(question.prerequisites.length > 0 || question.versions.length > 0) && (
        <section className="grid gap-4 sm:grid-cols-2">
          {question.prerequisites.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">Prerequisites</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                {question.prerequisites.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {question.versions.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">Applies to</h3>
              <ul className="space-y-1 text-[13px]">
                {question.versions.map((v, i) => (
                  <li key={i}>
                    <span className="font-medium">
                      {v.tech} {v.range}
                    </span>
                    {v.note && <span className="text-muted"> · {v.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section>
        <h3 className="mb-1.5 text-sm font-semibold">References</h3>
        <References references={question.references} />
        <p className="mt-1.5 text-xs text-muted">
          Review status: {question.review.status}
          {question.review.method ? ` (${question.review.method})` : ''}, {question.review.on}.
          {question.review.by ? ` Reviewed by ${question.review.by === 'second-model' ? 'a second model, which is not independent verification' : `the ${question.review.by}`}.` : ''}
          {question.review.checks?.length ? ` Checked: ${question.review.checks.join(', ')}.` : ''}
          {question.review.limitations ? ` Not covered: ${question.review.limitations}` : ''}
        </p>
      </section>
    </div>
  )
}
