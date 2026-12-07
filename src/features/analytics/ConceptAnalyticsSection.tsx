import { useMemo } from 'react'
import { Link } from 'react-router'
import { useApp, useContent, useDerived } from '@/app/store'
import { conceptAnalytics } from '@/domain/analytics/concepts'
import { foundationsOverview } from '@/domain/concepts/foundations'
import { CONCEPT_STATE_LABEL, type ConceptState } from '@/domain/concepts/states'
import { DIMENSION_LABEL } from '@/domain/content/knowledge'
import { STAGE_EXIT, trackProgress } from '@/domain/sessions/recommend'
import { BarList } from '@/ui/charts/BarList'
import { ChartFrame, DataTable } from '@/ui/charts/ChartFrame'
import { percent } from '@/ui/labels'
import { Card, CardHeader, Stat } from '@/ui/primitives'
import { useConceptContext } from '../concepts/useConceptActions'
import { EvaluationCard } from './EvaluationCard'

const STATE_COLUMNS: readonly ConceptState[] = [
  'not-assessed',
  'learning',
  'needs-practice',
  'demonstrated',
  'needs-review',
  'retained',
]

function dayLabel(offset: number): string {
  return offset === 1 ? 'Tomorrow' : `In ${offset} days`
}

/** Concept and foundations views of the analytics page (specification section 28). */
export function ConceptAnalyticsSection() {
  const content = useContent()
  const derived = useDerived()
  const ctx = useConceptContext()
  const activeTrackId = useApp((s) => s.settings.activeTrackId)
  const analytics = useMemo(() => conceptAnalytics(content.knowledge, ctx, derived.reviews), [content, ctx, derived])
  const overview = useMemo(() => foundationsOverview(content.knowledge, content.foundations, ctx), [content, ctx])
  const track = content.tracks.find((t) => t.id === activeTrackId) ?? content.tracks[0]
  const stages = track ? trackProgress(track, derived.mastery) : []
  const { workload, retention } = analytics
  const maxDay = Math.max(1, workload.overdue + workload.today, ...workload.nextDays)
  const days = [
    { key: 'today', label: 'Today, overdue included', count: workload.overdue + workload.today },
    ...workload.nextDays.map((count, i) => ({ key: `d${i + 1}`, label: dayLabel(i + 1), count })),
  ]

  return (
    <section aria-labelledby="concept-analytics" className="space-y-6">
      <div>
        <h2 id="concept-analytics" className="text-base font-semibold">
          Concepts and foundations
        </h2>
        <p className="text-[13px] text-muted">
          Counts of concepts, each with the evidence it rests on. {analytics.withEvidence} of {analytics.total} concepts
          have at least one independent answer; the others are not assessed, which says nothing about what you know.
        </p>
      </div>

      <Card>
        <CardHeader
          level={3}
          title="Foundations coverage"
          description="Concepts in each foundation domain, by state. See the Foundations page for the suggested order."
        />
        <div className="overflow-x-auto p-4">
          <DataTable
            data={{
              columns: ['Domain', ...STATE_COLUMNS.map((s) => CONCEPT_STATE_LABEL[s])],
              rows: overview.domains
                .filter((d) => d.concepts.length)
                .map((d) => [d.domain.title, ...STATE_COLUMNS.map((s) => d.counts[s])]),
            }}
          />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            level={3}
            title="Evidence by dimension"
            description="Recognition is choosing among options; recall is answering without them; application, troubleshooting and transfer use a concept in a situation. Each row counts concepts."
          />
          <div className="overflow-x-auto p-4">
            <DataTable
              data={{
                columns: ['Dimension', 'Can be assessed', 'Answered', 'Demonstrated'],
                rows: analytics.dimensions
                  .filter((d) => d.assessable > 0)
                  .map((d) => [DIMENSION_LABEL[d.dimension], d.assessable, d.answered, d.demonstrated]),
              }}
            />
            {analytics.recognisedNotRecalled.length > 0 && (
              <p className="mt-3 text-[13px]">
                <span className="font-medium">Recognised, not yet recalled:</span>{' '}
                {analytics.recognisedNotRecalled.map((c, i) => (
                  <span key={c.id}>
                    {i > 0 && ', '}
                    <Link to={`/concepts/${c.id}`} className="hover:underline">
                      {c.title}
                    </Link>
                  </span>
                ))}
                . A Test Out asks these from memory first.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            level={3}
            title="Delayed retention"
            description="A concept counts as retained only after a correct answer at least a week after it was first shown, on a question not seen before, and not straight after studying it."
          />
          <div className="grid grid-cols-2 gap-3 p-4">
            <Stat label="Waiting for a delayed check" value={retention.waiting} hint="Demonstrated recently" />
            <Stat label="Delayed check due" value={retention.checkDue} hint="Demonstrated a week or more ago" />
            <Stat label="Retained" value={retention.retained} hint="Shown again after a delay" />
            <Stat label="Needs review" value={retention.needsReview} hint="No correct answer for a while" />
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartFrame
          title="Review workload"
          description="Spaced reviews of questions and flashcards due on each study day"
          table={{ columns: ['Day', 'Reviews due'], rows: days.map((d) => [d.label, d.count]) }}
        >
          <BarList
            rows={days.map((d) => ({ key: d.key, label: d.label, value: d.count / maxDay, display: String(d.count) }))}
          />
        </ChartFrame>

        <Card>
          <CardHeader
            level={3}
            title="Prerequisite gaps"
            description="A wrong answer on a concept whose prerequisite has no correct answer yet."
          />
          {overview.gaps.length ? (
            <ul className="divide-y divide-line text-[13px]">
              {overview.gaps.map((g) => (
                <li key={`${g.concept.id}:${g.prerequisite.id}`} className="px-4 py-2">
                  <Link to={`/concepts/${g.prerequisite.id}`} className="font-medium hover:underline">
                    {g.prerequisite.title}
                  </Link>{' '}
                  <span className="text-muted">under {g.concept.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm text-muted">None found in your answers so far.</p>
          )}
        </Card>
      </div>

      {track && stages.length > 0 && (
        <ChartFrame
          title={`Progress by stage: ${track.title}`}
          description={`Mean subtopic mastery per stage, with how many of its subtopics you have tested. A stage is complete at ${percent(STAGE_EXIT.minMastery)} mastery with ${percent(STAGE_EXIT.minTestedShare)} of its subtopics tested.`}
          table={{
            columns: ['Stage', 'Mastery', 'Subtopics tested', 'Complete'],
            rows: stages.map((s) => [
              s.title,
              percent(s.mastery),
              `${s.tested} of ${s.total}`,
              s.complete ? 'Yes' : 'No',
            ]),
          }}
        >
          <BarList
            rows={stages.map((s) => ({
              key: s.stageId,
              label: s.title,
              value: s.tested ? s.mastery : null,
              display: s.tested ? percent(s.mastery) : 'untested',
              detail: `${s.tested} of ${s.total} subtopics tested${s.complete ? ' · complete' : ''}`,
            }))}
            emptyDisplay="untested"
          />
        </ChartFrame>
      )}
      <EvaluationCard />
    </section>
  )
}
