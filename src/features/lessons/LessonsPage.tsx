import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useContent, useDerived } from '@/app/store'
import { LEVEL_LABEL } from '@/domain/content/knowledge'
import { lessonProgress, planLesson } from '@/domain/lessons/engine'
import { Badge, Card, EmptyState, PageHeader } from '@/ui/primitives'

export function LessonsPage() {
  const content = useContent()
  const derived = useDerived()
  const events = useApp((s) => s.events)
  const attempts = useApp((s) => s.attempts)
  const rows = useMemo(
    () =>
      content.lessons.map((lesson) => ({
        lesson,
        plan: planLesson(lesson, content.knowledgeById, derived.conceptEvidence, derived.computedAt),
        progress: lessonProgress(lesson, events, attempts),
      })),
    [content, derived, events, attempts],
  )

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Lessons"
        description="Each lesson teaches a few connected concepts, from explanation and worked examples to answering on your own. Steps your independent answers already cover are marked optional; you can skip anything, and a skip is never counted as knowing it."
      />
      {!rows.length ? (
        <EmptyState title="No lessons yet">Lessons are being written for the first six concept families.</EmptyState>
      ) : (
        <div className="grid gap-3">
          {rows.map(({ lesson, plan, progress }) => (
            <Card key={lesson.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-semibold">
                    <Link to={`/lessons/${lesson.id}`} className="hover:underline">
                      {lesson.title}
                    </Link>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Level {lesson.level}: {LEVEL_LABEL[lesson.level]} · {lesson.minutes} minutes in full ·{' '}
                    {lesson.segments.length} steps
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lesson.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
                  {progress.completed ? (
                    <Badge tone="ok">Checkpoints answered</Badge>
                  ) : progress.started ? (
                    <Badge tone="accent">In progress</Badge>
                  ) : (
                    <Badge>Not started</Badge>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[13px] text-muted">
                {plan.objectivesDemonstrated} of {plan.objectivesTotal} objectives already shown in independent answers
                {plan.prerequisites.some((p) => p.status !== 'demonstrated')
                  ? ` · ${plan.prerequisites.filter((p) => p.status !== 'demonstrated').length} prerequisite(s) without evidence yet`
                  : ''}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
