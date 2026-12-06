import { useMemo } from 'react'
import { useContent } from '@/app/store'
import { DESIGN_SCENARIO_TARGET, INCIDENT_TARGET } from '@/content/curriculum'
import { buildReport } from '@/content-tools/validate'
import { DIFFICULTIES, FORMATS } from '@/domain/content/schema'
import { BarList } from '@/ui/charts/BarList'
import { DIFFICULTY_LABEL, FORMAT_LABEL, percent } from '@/ui/labels'
import { Card, CardHeader, PageHeader, Stat } from '@/ui/primitives'

/** Actual content counts against the curriculum's long-term targets. Generated from the loaded content, never hand-maintained. */
export function CoveragePage() {
  const content = useContent()
  const report = useMemo(() => buildReport(content), [content])
  const reviewCounts = useMemo(() => {
    const all = [...content.questions.map((q) => q.review.status), ...content.designs.map((d) => d.review.status), ...content.incidents.map((i) => i.review.status)]
    return { draft: all.filter((s) => s === 'draft').length, reviewed: all.filter((s) => s === 'reviewed').length, verified: all.filter((s) => s === 'verified').length }
  }, [content])
  const totalQuestions = report.totals.questions
  return (
    <div className="space-y-6">
      <PageHeader
        title="Content coverage"
        description="What the question bank actually contains, compared with the long-term curriculum targets. This page is computed from the content files, so it is always current."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Items" value={`${report.totals.items} / ${report.totals.target}`} hint={`${percent(report.totals.items / report.totals.target)} of the long-term target`} />
        <Stat label="Design scenarios" value={`${report.totals.designs} / ${DESIGN_SCENARIO_TARGET}`} />
        <Stat label="Incidents" value={`${report.totals.incidents} / ${INCIDENT_TARGET}`} />
        <Stat label="Flashcard concepts" value={report.totals.concepts} hint="Plus cards derived from every misconception" />
      </div>
      <p className="text-[13px] text-muted">
        Review status: {reviewCounts.verified} verified, {reviewCounts.reviewed} reviewed by a second reader, {reviewCounts.draft} draft. Auto-graded questions: {report.autoGraded} of {totalQuestions}.
      </p>

      <Card>
        <CardHeader title="By module" description="Items include questions, plus design scenarios for system design and incidents for the module they teach." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="border-b border-line px-4 py-2 font-medium">Module</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Questions</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Scenarios</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Total</th>
                <th scope="col" className="border-b border-line px-2 py-2 text-right font-medium">Target</th>
                <th scope="col" className="border-b border-line px-4 py-2 font-medium">Progress</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => {
                const total = r.questions + r.designs + r.incidents
                return (
                  <tr key={r.module} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-1.5 text-left font-normal">
                      {r.number}. {r.title}
                    </th>
                    <td className="px-2 py-1.5 text-right tabular-nums">{r.questions}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{r.designs + r.incidents || ''}</td>
                    <td className="px-2 py-1.5 text-right font-medium tabular-nums">{total}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{r.target}</td>
                    <td className="w-48 px-4 py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-surface-2" aria-hidden="true">
                          <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (total / r.target) * 100)}%` }} />
                        </div>
                        <span className="w-10 text-right text-xs tabular-nums">{percent(total / r.target)}</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Questions by difficulty" />
          <div className="p-4">
            <BarList rows={DIFFICULTIES.map((d) => ({ key: d, label: DIFFICULTY_LABEL[d], value: (report.byDifficulty[d] ?? 0) / Math.max(1, totalQuestions), display: String(report.byDifficulty[d] ?? 0) }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Questions by format" />
          <div className="p-4">
            <BarList
              rows={FORMATS.filter((f) => report.byFormat[f]).map((f) => ({ key: f, label: FORMAT_LABEL[f], value: (report.byFormat[f] ?? 0) / Math.max(1, totalQuestions), display: String(report.byFormat[f] ?? 0) }))}
            />
          </div>
        </Card>
      </div>
    </div>
  )
}
