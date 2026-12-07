import { Link } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { CURRICULUM, subtopicKey } from '@/content/curriculum'
import { weeklyTrend, type ConfidenceOutcomes } from '@/domain/analytics/selectors'
import { now } from '@/domain/clock'
import { DIFFICULTIES } from '@/domain/content/schema'
import { MASTERY_STATE_LABEL } from '@/domain/mastery'
import { BarList } from '@/ui/charts/BarList'
import { ChartFrame } from '@/ui/charts/ChartFrame'
import { LineChart } from '@/ui/charts/LineChart'
import { SERIES_COLORS } from '@/ui/charts/scale'
import { CONFIDENCE_LABEL, DIFFICULTY_LABEL, formatDate, formatDuration, percent } from '@/ui/labels'
import { MasteryBadge } from '@/ui/MasteryBadge'
import { ButtonLink, Card, CardHeader, EmptyState, PageHeader, Stat } from '@/ui/primitives'
import { ConceptAnalyticsSection } from './ConceptAnalyticsSection'

/** Confidence against correctness, as counts: a separate outcome from correctness itself. */
function ConfidenceOutcomesCard({ outcomes: o }: { outcomes: ConfidenceOutcomes }) {
  const rows: [string, number, string][] = [
    ['Sure and correct', o.confidentCorrect, 'Confidence that matched the result.'],
    ['Sure and wrong', o.confidentWrong, 'The clearest sign of a misconception. These are suggested first for review.'],
    ['Unsure and correct', o.uncertainCorrect, 'Counts as correct. More than you thought you knew.'],
    ['Unsure and wrong', o.uncertainWrong, 'An honest gap: the uncertainty was right.'],
    ['Guessed and correct', o.guessedCorrect, 'Not counted as understanding, whatever the result.'],
    ['Guessed and wrong', o.guessedWrong, 'An honest gap.'],
    ['“I don’t know”', o.didNotKnow, 'An honest gap, never treated as a misconception.'],
  ]
  return (
    <Card>
      <CardHeader
        title="Confidence and correctness"
        description="Automatically graded answers only. Confidence is chosen before feedback. An unsure correct answer still counts as a correct answer on a concept; a sure but wrong answer is flagged as a possible misconception."
      />
      <div className="overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1 pr-4 font-medium">Confidence and result</th>
              <th className="py-1 pr-4 font-medium">Answers</th>
              <th className="py-1 font-medium">What it means</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, n, meaning]) => (
              <tr key={label} className="border-t border-line">
                <td className="py-1.5 pr-4">{label}</td>
                <td className="py-1.5 pr-4 tabular-nums">{n}</td>
                <td className="py-1.5 text-muted">{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export function AnalyticsPage() {
  const content = useContent()
  const derived = useDerived()
  const { summary, mastery } = derived
  const t = now()
  if (!summary.total.attempts) {
    return (
      <div>
        <PageHeader title="Analytics" />
        <EmptyState title="Nothing to analyse yet" action={<ButtonLink to="/diagnostic" variant="primary">Take a diagnostic</ButtonLink>}>
          Statistics appear once you have answered questions. <Link to="/analytics/scoring" className="underline">How scores work</Link>
        </EmptyState>
      </div>
    )
  }
  const trend = weeklyTrend(derived.attempts, t, 12)
  const maxModuleAttempts = Math.max(1, ...CURRICULUM.map((m) => summary.byModule[m.id].attempts))
  const selfShare = summary.total.attempts ? summary.selfAssessedAttempts / summary.total.attempts : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="Statistics derived from every attempt you have made. First attempts measure what you knew; independent repeats (18 hours or more after seeing the answer) measure what you retained."
        actions={<ButtonLink to="/analytics/scoring" icon="help">How scores work</ButtonLink>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Attempts" value={summary.total.attempts} hint={`${summary.uniqueItems} distinct items`} />
        <Stat label="First-attempt accuracy" value={percent(summary.firstAttempt.accuracy)} hint={`${summary.firstAttempt.attempts} first attempts`} />
        <Stat label="Repeat accuracy" value={percent(summary.repeatAttempt.accuracy)} hint={`Independent repeats: ${percent(summary.independentRepeat.accuracy)} of ${summary.independentRepeat.attempts}`} />
        <Stat label="Median time per item" value={summary.medianActiveMs === null ? '–' : formatDuration(summary.medianActiveMs)} hint={`${formatDuration(summary.totalActiveMs)} in total`} />
        <Stat label="Confident and wrong" value={summary.misconceptions} hint="Answers marked “I knew it” that were wrong" />
        <Stat label="Correct guesses" value={summary.correctGuesses} hint="Counted at a quarter of full credit" />
        <Stat label="Hints used" value={summary.hintsUsed} hint={`on ${summary.attemptsWithHints} attempts`} />
        <Stat label="Self-assessed share" value={percent(selfShare)} hint="Rubric scores are your own judgement" />
      </div>

      <ChartFrame
        level={2}
        title="Weekly accuracy and score"
        description="Accuracy counts fully correct answers; score also accounts for confidence and hints"
        legend={[
          { label: 'Accuracy', color: SERIES_COLORS[0], shape: 'line' },
          { label: 'Mean score', color: SERIES_COLORS[1], shape: 'line' },
        ]}
        table={{ columns: ['Week of', 'Attempts', 'Accuracy', 'Mean score'], rows: trend.map((w) => [formatDate(w.weekStart), w.attempts, percent(w.accuracy), percent(w.meanScore)]) }}
      >
        {trend.filter((w) => w.attempts > 0).length >= 2 ? (
          <LineChart
            series={[
              { name: 'Accuracy', points: trend.filter((w) => w.accuracy !== null).map((w) => [w.weekStart, Math.round((w.accuracy ?? 0) * 100)] as const) },
              { name: 'Mean score', points: trend.filter((w) => w.meanScore !== null).map((w) => [w.weekStart, Math.round((w.meanScore ?? 0) * 100)] as const) },
            ]}
            xLabel="week"
            unit="%"
            formatX={(x) => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          />
        ) : (
          <p className="py-10 text-center text-sm text-muted">A trend needs activity in at least two different weeks.</p>
        )}
      </ChartFrame>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartFrame
        level={2}
          title="Accuracy by difficulty"
          table={{ columns: ['Difficulty', 'Attempts', 'Correct', 'Accuracy'], rows: DIFFICULTIES.map((d) => [DIFFICULTY_LABEL[d], summary.byDifficulty[d].attempts, summary.byDifficulty[d].correct, percent(summary.byDifficulty[d].accuracy)]) }}
        >
          <BarList rows={DIFFICULTIES.map((d) => ({ key: d, label: DIFFICULTY_LABEL[d], value: summary.byDifficulty[d].accuracy, display: percent(summary.byDifficulty[d].accuracy), detail: `${summary.byDifficulty[d].attempts} attempts` }))} />
        </ChartFrame>
        <ChartFrame
        level={2}
          title="Confidence calibration"
          description="Auto-graded answers only"
          table={{ columns: ['Confidence', 'Attempts', 'Correct', 'Accuracy'], rows: summary.calibration.map((c) => [CONFIDENCE_LABEL[c.confidence], c.attempts, c.correct, percent(c.accuracy)]) }}
        >
          <BarList rows={summary.calibration.map((c) => ({ key: c.confidence, label: CONFIDENCE_LABEL[c.confidence], value: c.accuracy, display: percent(c.accuracy), detail: `${c.attempts} answers` }))} />
        </ChartFrame>
      </div>

      <ConfidenceOutcomesCard outcomes={summary.confidenceOutcomes} />

      <ChartFrame
        level={2}
        title="Accuracy by module"
        description="Bar length is accuracy; the detail line shows how many attempts it rests on"
        table={{ columns: ['Module', 'Attempts', 'Correct', 'Accuracy'], rows: CURRICULUM.map((m) => [m.title, summary.byModule[m.id].attempts, summary.byModule[m.id].correct, percent(summary.byModule[m.id].accuracy)]) }}
      >
        <BarList
          rows={CURRICULUM.map((m) => ({
            key: m.id,
            label: m.short,
            value: summary.byModule[m.id].accuracy,
            display: percent(summary.byModule[m.id].accuracy),
            detail: `${summary.byModule[m.id].attempts} attempts${summary.byModule[m.id].attempts / maxModuleAttempts < 0.2 && summary.byModule[m.id].attempts ? ' · little evidence' : ''}`,
          }))}
          emptyDisplay="untested"
        />
      </ChartFrame>

      <Card>
        <CardHeader title="Mastery by subtopic" description="Proficiency is how well you answered; evidence is how much of the subtopic you tested, weighted by difficulty and freshness. Mastery is their product." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="border-b border-line px-4 py-2 font-medium">Subtopic</th>
                <th scope="col" className="border-b border-line px-2 py-2 font-medium">State</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Proficiency</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Evidence</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Mastery</th>
                <th scope="col" className="border-b border-line px-4 py-2 text-right font-medium">Items</th>
              </tr>
            </thead>
            <tbody>
              {CURRICULUM.map((m) => (
                <SubtopicRows key={m.id} moduleId={m.id} title={m.short} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <ConceptAnalyticsSection />

      <p className="text-xs text-muted">
        {content.questions.length} questions, {content.designs.length} design scenarios and {content.incidents.length} incidents can earn mastery. Flashcards affect review scheduling only. {MASTERY_STATE_LABEL.untested} means no evidence, not weakness.
      </p>
    </div>
  )

  function SubtopicRows({ moduleId, title }: { moduleId: (typeof CURRICULUM)[number]['id']; title: string }) {
    const def = CURRICULUM.find((m) => m.id === moduleId)!
    return (
      <>
        {def.subtopics.map((s, i) => {
          const sm = mastery.subtopics.get(subtopicKey(moduleId, s.id))
          if (!sm || sm.state === 'no-content') return null
          return (
            <tr key={s.id} className="border-b border-line last:border-0">
              <th scope="row" className="px-4 py-1.5 text-left font-normal">
                {i === 0 && <span className="mr-1 font-medium">{title}:</span>}
                <span className={i === 0 ? '' : 'pl-0'}>{s.title}</span>
              </th>
              <td className="px-2 py-1.5">
                <MasteryBadge state={sm.state} stale={sm.stale} />
              </td>
              <td className="px-2 py-1.5 text-right tabular-nums">{sm.itemsAttempted ? percent(sm.proficiency) : '–'}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{sm.itemsAttempted ? percent(sm.evidence) : '–'}</td>
              <td className="px-2 py-1.5 text-right font-medium tabular-nums">{sm.itemsAttempted ? percent(sm.mastery) : '–'}</td>
              <td className="px-4 py-1.5 text-right tabular-nums">
                {sm.itemsAttempted}/{sm.itemsTotal}
              </td>
            </tr>
          )
        })}
      </>
    )
  }
}
