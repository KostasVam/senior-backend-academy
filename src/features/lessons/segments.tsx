/**
 * Lesson segments that are also shown outside the lesson: explanations, diagrams and worked
 * examples appear in place on concept pages (the handbook views), so they live here rather
 * than inside the lesson page.
 */
import { useState } from 'react'
import { recordEvents, useContent } from '@/app/store'
import { DEPTH_LABEL, DEPTHS, type Depth, type Lesson, type Segment } from '@/domain/content/lesson'
import { CodeBlock } from '@/ui/CodeBlock'
import { Exhibits } from '@/ui/exhibits/Exhibit'
import { Button, Callout, Textarea } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'
import { event, itemTitle } from './helpers'

export function WorkedExample({
  lesson,
  segment,
}: {
  lesson: Lesson
  segment: Extract<Segment, { type: 'worked-example' }>
}) {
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

export function Explanation({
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

export function DiagramSegment({ segment }: { segment: Extract<Segment, { type: 'diagram' }> }) {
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
}
