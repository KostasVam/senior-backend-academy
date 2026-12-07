/**
 * The handbook views of a concept page. Every block shows existing material in place and
 * names where it comes from, so the lesson, primer or question stays the one source.
 * Reading a view is study, never evidence.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import type { ConceptHandbook, HandbookView } from '@/domain/concepts/handbook'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import { LEVEL_LABEL, RELEVANCE_LABEL, type Concept } from '@/domain/content/knowledge'
import type { Depth, Lesson } from '@/domain/content/lesson'
import { Badge, ButtonLink, Card, CardHeader, Collapsible } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'
import { DiagramSegment, WorkedExample } from '../lessons/segments'

function Source({ lesson, segmentId }: { lesson: Lesson; segmentId: string }) {
  return (
    <p className="mt-2 text-xs text-muted">
      From the lesson{' '}
      <Link to={`/lessons/${lesson.id}?segment=${segmentId}`} className="underline">
        {lesson.title}
      </Link>
      {lesson.review.status === 'draft' && ' (draft, not yet reviewed)'}
    </p>
  )
}

function Block({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} {...(description ? { description } : {})} />
      <div className="space-y-5 p-4 text-sm">{children}</div>
    </Card>
  )
}

function Explanations({ book, depth, title }: { book: ConceptHandbook; depth: Depth; title: string }) {
  const parts = book.explanations[depth]
  if (!parts.length) return null
  return (
    <Block title={title}>
      {parts.map((p) => (
        <section key={`${p.lesson.id}/${p.segment.id}`} aria-label={p.segment.title}>
          <h3 className="mb-1 font-medium">{p.segment.title}</h3>
          <RichText text={p.text} />
          {p.segment.simplifications?.length ? (
            <p className="mt-2 text-[13px] text-muted">Simplified on purpose: {p.segment.simplifications.join(' ')}</p>
          ) : null}
          <Source lesson={p.lesson} segmentId={p.segment.id} />
        </section>
      ))}
    </Block>
  )
}

function Diagrams({ book }: { book: ConceptHandbook }) {
  if (!book.diagrams.length) return null
  return (
    <Block title={book.diagrams.length === 1 ? 'Diagram' : 'Diagrams'}>
      {book.diagrams.map((d) => (
        <section key={`${d.lesson.id}/${d.segment.id}`} aria-label={d.segment.title}>
          <h3 className="mb-1 font-medium">{d.segment.title}</h3>
          <DiagramSegment segment={d.segment} />
          <Source lesson={d.lesson} segmentId={d.segment.id} />
        </section>
      ))}
    </Block>
  )
}

function WorkedExamples({ book }: { book: ConceptHandbook }) {
  if (!book.workedExamples.length) return null
  return (
    <Block
      title={book.workedExamples.length === 1 ? 'Worked example' : 'Worked examples'}
      description="Reveal the steps one at a time and predict each before you read it."
    >
      {book.workedExamples.map((w) => (
        <section key={`${w.lesson.id}/${w.segment.id}`} aria-label={w.segment.title}>
          <h3 className="mb-1 font-medium">{w.segment.title}</h3>
          <WorkedExample lesson={w.lesson} segment={w.segment} />
          <Source lesson={w.lesson} segmentId={w.segment.id} />
        </section>
      ))}
    </Block>
  )
}

function Misconceptions({ book }: { book: ConceptHandbook }) {
  if (!book.misconceptions.length) return null
  return (
    <Block title="Common misconceptions" description="Each is taken from a question on this concept.">
      <ul className="space-y-3">
        {book.misconceptions.map((m) => (
          <li key={m.text}>
            <p>
              <span className="font-medium">Not quite: </span>
              <RichText text={m.text} inline />
            </p>
            <p className="mt-0.5">
              <span className="font-medium">Instead: </span>
              <RichText text={m.correction} inline />
            </p>
            <p className="mt-0.5 text-xs text-muted">
              From{' '}
              <Link to={`/question/${m.itemId}`} className="underline">
                {m.itemTitle}
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </Block>
  )
}

function Practice({ book }: { book: ConceptHandbook }) {
  const groups: { label: string; items: { id: string; title: string; to: string }[] }[] = [
    {
      label: 'Code Lab exercises',
      items: book.exercises.map((e) => ({ id: e.id, title: e.title, to: `/code/${e.id}` })),
    },
    {
      label: 'System design scenarios',
      items: book.designs.map((d) => ({ id: d.id, title: d.title, to: `/lab/${d.id}` })),
    },
    {
      label: 'Production incidents',
      items: book.incidents.map((i) => ({ id: i.id, title: i.title, to: `/incidents/${i.id}` })),
    },
  ].filter((g) => g.items.length)
  if (!groups.length) return null
  return (
    <Block
      title="Apply it"
      description="Hands-on work that assesses this concept. Your submitted attempts are the evidence."
    >
      {groups.map((g) => (
        <div key={g.label}>
          <p className="font-medium">{g.label}</p>
          <ul className="list-disc space-y-1 pl-5">
            {g.items.map((i) => (
              <li key={i.id}>
                <Link to={i.to} className="underline">
                  {i.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Block>
  )
}

function Prerequisites({ concept }: { concept: Concept }) {
  const content = useContent()
  const derived = useDerived()
  if (!concept.prerequisites.length) return null
  return (
    <Block title="Required first" description="Concepts this one builds on, with what your answers show so far.">
      <ul className="space-y-1.5">
        {concept.prerequisites.map((p) => {
          const e = derived.conceptEvidence.get(p)
          const ok = hasIndependentSuccess(e)
          const tried = hasIndependentEvidence(e)
          return (
            <li key={p} className="flex flex-wrap items-center gap-2">
              <Badge tone={ok ? 'ok' : tried ? 'warn' : 'neutral'}>
                {ok ? 'Answered correctly' : tried ? 'Not yet correct' : 'No evidence yet'}
              </Badge>
              <Link to={`/concepts/${p}?view=foundations`} className="underline">
                {content.knowledgeById.get(p)?.title ?? p}
              </Link>
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

/** Shown when a view has nothing for this concept, instead of filler. */
function Nothing({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line p-4 text-sm text-muted">{children}</p>
}

export function HandbookViewBody({
  view,
  concept,
  book,
}: {
  view: Exclude<HandbookView, 'overview' | 'connections'>
  concept: Concept
  book: ConceptHandbook
}) {
  switch (view) {
    case 'refresher':
      return (
        <div className="space-y-4">
          <Block title="In short">
            <RichText text={concept.summary} />
            {book.summaryPoints.map((s) => (
              <div key={s.lesson.id}>
                <ul className="list-disc space-y-1 pl-5">
                  {s.points.map((p, i) => (
                    <li key={i}>
                      <RichText text={p} inline />
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">
                  From the summary of{' '}
                  <Link to={`/lessons/${s.lesson.id}`} className="underline">
                    {s.lesson.title}
                  </Link>
                </p>
              </div>
            ))}
          </Block>
          <Explanations book={book} depth="refresher" title="Refresher" />
          {book.primers.map((p) => (
            <Block
              key={`${p.module}/${p.subtopic}`}
              title="Key points"
              description={`From the primer for ${p.module} / ${p.subtopic}.`}
            >
              <ul className="list-disc space-y-1.5 pl-5">
                {p.keyPoints.map((k, i) => (
                  <li key={i}>
                    <RichText text={k} inline />
                  </li>
                ))}
              </ul>
            </Block>
          ))}
        </div>
      )
    case 'foundations':
      return (
        <div className="space-y-4">
          <Prerequisites concept={concept} />
          <Block title="What you will be able to do">
            <ul className="space-y-1.5">
              {concept.objectives.map((o) => (
                <li key={o.id}>
                  {o.text}{' '}
                  <span className="text-xs text-muted">
                    (level {o.level}: {LEVEL_LABEL[o.level]} · {RELEVANCE_LABEL[o.relevance]})
                  </span>
                </li>
              ))}
            </ul>
          </Block>
          <Explanations book={book} depth="foundational" title="Explanation" />
          <Diagrams book={book} />
          <WorkedExamples book={book} />
          {!book.explanations.foundational.length && !book.workedExamples.length && (
            <Nothing>
              No lesson explains this concept from the beginning yet. The primers and readings below are the place to
              start.
            </Nothing>
          )}
        </div>
      )
    case 'mechanism':
      return (
        <div className="space-y-4">
          <Explanations book={book} depth="mechanism" title="How it works" />
          <Diagrams book={book} />
          {!book.explanations.mechanism.length && (
            <Nothing>No lesson has a mechanism-level explanation of this concept yet.</Nothing>
          )}
        </div>
      )
    case 'production':
      return (
        <div className="space-y-4">
          <Explanations book={book} depth="production" title="In production" />
          {book.primers.map((p) => (
            <Block
              key={`${p.module}/${p.subtopic}`}
              title="Pitfalls"
              description={`From the primer for ${p.module} / ${p.subtopic}.`}
            >
              <ul className="list-disc space-y-1.5 pl-5">
                {p.pitfalls.map((k, i) => (
                  <li key={i}>
                    <RichText text={k} inline />
                  </li>
                ))}
              </ul>
            </Block>
          ))}
          {book.productionNotes.length > 0 && (
            <Block
              title="Where it matters"
              description="The production consequences noted on questions about this concept."
            >
              <ul className="space-y-3">
                {book.productionNotes.map((n) => (
                  <li key={n.itemId}>
                    <RichText text={n.text} />
                    <p className="mt-0.5 text-xs text-muted">
                      From{' '}
                      <Link to={`/question/${n.itemId}`} className="underline">
                        {n.itemTitle}
                      </Link>
                    </p>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          <Misconceptions book={book} />
          <Practice book={book} />
        </div>
      )
    case 'interview':
      return (
        <div className="space-y-4">
          {book.primers.map((p) => (
            <Block
              key={`${p.module}/${p.subtopic}`}
              title="What interviewers probe"
              description={`From the primer for ${p.module} / ${p.subtopic}.`}
            >
              <RichText text={p.interviewAngle} />
            </Block>
          ))}
          {book.openQuestions.length > 0 && (
            <Block
              title="Explain it aloud"
              description="Answer each in your own words before opening it; the model answer and rubric are on the question page."
            >
              <ul className="space-y-2">
                {book.openQuestions.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-start justify-between gap-2">
                    <span>{q.title}</span>
                    <ButtonLink size="sm" to={`/question/${q.id}`}>
                      Answer
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {book.followUps.length > 0 && (
            <Block
              title="Follow-up questions"
              description="What an interviewer may ask next. Key points stay hidden until you open one."
            >
              <ul className="space-y-2">
                {book.followUps.map((f, i) => (
                  <li key={`${f.itemId}:${i}`}>
                    <Collapsible title={<RichText text={f.prompt} inline />}>
                      <ul className="list-disc pl-5 text-[13px]">
                        {f.keyPoints.map((k, j) => (
                          <li key={j}>
                            <RichText text={k} inline />
                          </li>
                        ))}
                      </ul>
                    </Collapsible>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          <Misconceptions book={book} />
        </div>
      )
  }
}
