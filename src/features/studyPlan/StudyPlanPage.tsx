/**
 * Study plan (Part 8.3): import a proposal from the learner's AI coach, check it, adjust it and adopt
 * it explicitly; then see where the adopted plan stands. Nothing is sent anywhere, nothing is written
 * until the learner adopts, and the proposal is never executed: it is data checked against the
 * Academy's own content.
 */
import { useMemo, useRef, useState } from 'react'
import { updateSettings, useApp, useMeta } from '@/app/store'
import { GOAL_BY_ID } from '@/content/goals'
import { newId, now } from '@/domain/clock'
import { adoptProposal, planSummary } from '@/domain/studyPlan/adopt'
import { WEEKDAYS, type Weekday } from '@/domain/studyPlan/constants'
import { dayNumber, dayString, studyDate } from '@/domain/studyPlan/dates'
import { planDay, targetExists } from '@/domain/studyPlan/progress'
import { planRequestPrompt } from '@/domain/studyPlan/prompt'
import { repairReport } from '@/domain/studyPlan/repair'
import { MAX_PROPOSAL_BYTES, type Proposal } from '@/domain/studyPlan/schema'
import { validateProposal, validateProposalText, type ValidationResult } from '@/domain/studyPlan/validate'
import { DEFAULT_PLAN_SETTINGS, type Settings } from '@/domain/types'
import { CopyForCoach } from '@/ui/CopyForCoach'
import { Button, Callout, Card, CardHeader, Field, PageHeader, Segmented, Textarea } from '@/ui/primitives'
import { ActivePlan } from './ActivePlan'
import { IssueList, ProposalPreview } from './ProposalPreview'
import { useStudyPlanContext } from './useStudyPlanContext'

const DAYS_BY_COUNT: Record<number, Weekday[]> = {
  1: ['sat'],
  2: ['tue', 'sat'],
  3: ['mon', 'wed', 'fri'],
  4: ['mon', 'tue', 'thu', 'fri'],
  5: ['mon', 'tue', 'wed', 'thu', 'fri'],
  6: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
  7: [...WEEKDAYS],
}

function AskCoach() {
  const settings = useApp((s) => s.settings)
  const [days, setDays] = useState<7 | 14>(7)
  const [focus, setFocus] = useState('')
  const tomorrow = dayString((dayNumber(studyDate(now())) ?? 0) + 1)
  return (
    <Card>
      <CardHeader
        title="Ask your coach for a plan"
        description="Copy a request with your time and goal, paste it into your AI coach, then paste its answer below."
      />
      <div className="space-y-3 px-4 pb-4">
        <Segmented<7 | 14>
          label="Plan length"
          value={days}
          options={[
            { value: 7, label: '7 days' },
            { value: 14, label: '14 days' },
          ]}
          onChange={setDays}
        />
        <Field label="What you want from it (optional)" hint="Shown to your coach as your own words.">
          <Textarea rows={2} maxLength={300} value={focus} onChange={(e) => setFocus(e.target.value)} />
        </Field>
        <CopyForCoach
          label="Copy the request for my coach"
          build={() =>
            planRequestPrompt({
              startDate: tomorrow,
              days,
              minutesPerDay: settings.plan?.minutes ?? DEFAULT_PLAN_SETTINGS.minutes,
              studyDays:
                DAYS_BY_COUNT[settings.plan?.daysPerWeek ?? DEFAULT_PLAN_SETTINGS.daysPerWeek] ?? DAYS_BY_COUNT[5]!,
              ...(settings.plan?.goalId ? { goalId: settings.plan.goalId } : {}),
              ...(settings.interviewDate ? { interviewDate: settings.interviewDate } : {}),
              focus,
            })
          }
        />
      </div>
    </Card>
  )
}

export function StudyPlanPage() {
  const content = useMeta()
  const settings = useApp((s) => s.settings)
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const { ctx, siteVersion } = useStudyPlanContext()
  const [text, setText] = useState('')
  const [checked, setChecked] = useState<ValidationResult | undefined>(undefined)
  const [draft, setDraft] = useState<Proposal | undefined>(undefined)
  const [alsoMinutes, setAlsoMinutes] = useState(false)
  const [importing, setImporting] = useState(false)
  const [message, setMessage] = useState<string | undefined>(undefined)
  const file = useRef<HTMLInputElement>(null)

  // Every edit is checked again against the content and the learner's records.
  const result = useMemo(() => (draft ? validateProposal(draft, ctx) : checked), [draft, checked, ctx])

  const check = (raw: string) => {
    setMessage(undefined)
    const r = validateProposalText(raw, ctx)
    setChecked(r)
    setDraft(r.proposal)
    setAlsoMinutes(false)
  }
  const cancel = () => {
    setText('')
    setChecked(undefined)
    setDraft(undefined)
    setImporting(false)
    if (file.current) file.current.value = ''
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_PROPOSAL_BYTES) {
      setChecked(undefined)
      setDraft(undefined)
      setMessage(
        `That file is ${Math.ceil(f.size / 1024)} KiB; a proposal is at most ${MAX_PROPOSAL_BYTES / 1024} KiB. Nothing was read.`,
      )
      return
    }
    const raw = await f.text()
    setText(raw)
    check(raw)
  }
  const adopt = () => {
    if (!result?.proposal || result.errors.length) return
    const at = now()
    const current = settings.studyPlan
    const previous =
      current &&
      (() => {
        const d = planDay(current, { attempts, events }, at, {
          budget: settings.plan?.minutes ?? current.minutesPerDay,
          exists: (a) => targetExists(a.target, content),
          conceptsById: content.knowledgeById,
        })
        return planSummary(current, at, d.requiredDone, d.requiredTotal)
      })()
    const studyPlan = adoptProposal(result, { id: newId(), now: at, ...(previous ? { previous } : {}) })
    const t = result.proposal.time
    const goalId = result.proposal.intent.goalId
    const patch: Partial<Settings> = { studyPlan }
    if (!settings.plan)
      patch.plan = {
        ...DEFAULT_PLAN_SETTINGS,
        minutes: t.minutesPerDay,
        daysPerWeek: t.studyDays.length,
        ...(goalId && GOAL_BY_ID.has(goalId) ? { goalId } : {}),
      }
    else if (alsoMinutes) patch.plan = { ...settings.plan, minutes: t.minutesPerDay }
    updateSettings(patch)
    cancel()
    setMessage('Plan adopted. Its activities appear in Today on its study days.')
  }

  const showImport = !settings.studyPlan || importing || !!result

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Study plan"
        description="A plan for the next week or two from your AI coach, checked against the Academy and adopted only by you. The Academy keeps every record; the plan only orders what Today suggests."
      />
      {message && (
        <Callout tone="ok" title={message.startsWith('Plan adopted') ? 'Adopted' : undefined}>
          <span role="status">{message}</span>
        </Callout>
      )}

      {settings.studyPlan && !result && <ActivePlan plan={settings.studyPlan} onReplace={() => setImporting(true)} />}

      {showImport && !result && (
        <>
          <AskCoach />
          <Card>
            <CardHeader
              title={settings.studyPlan ? 'Import a new plan' : 'Import a plan'}
              description={`Paste the JSON your coach wrote, or open a file (up to ${MAX_PROPOSAL_BYTES / 1024} KiB). It is checked here; nothing is saved until you adopt it.`}
            />
            <div className="space-y-3 px-4 pb-4">
              <Field label="Proposal (JSON)">
                <Textarea
                  rows={8}
                  className="font-mono text-xs"
                  value={text}
                  spellCheck={false}
                  onChange={(e) => setText(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={!text.trim()} onClick={() => check(text)}>
                  Check proposal
                </Button>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                  <span className="text-muted">or open a file</span>
                  <input
                    ref={file}
                    type="file"
                    accept=".json,application/json"
                    className="text-sm"
                    onChange={(e) => void onFile(e.target.files?.[0])}
                  />
                </label>
                {settings.studyPlan && (
                  <Button variant="ghost" onClick={cancel}>
                    Back to my plan
                  </Button>
                )}
              </div>
            </div>
          </Card>
        </>
      )}

      {result && (
        <>
          {result.proposal && draft ? (
            <ProposalPreview
              proposal={draft}
              result={result}
              content={content}
              alsoMinutes={alsoMinutes}
              onAlsoMinutes={setAlsoMinutes}
              onChange={setDraft}
            />
          ) : (
            <IssueList title="This is not a proposal the Academy can read" issues={result.errors} tone="bad" />
          )}
          {result.errors.length > 0 && (
            <Card>
              <CardHeader
                title="Ask your coach to fix it"
                description="A short report of what is wrong, for your coach. Nothing was adopted and nothing was changed."
              />
              <div className="px-4 pb-4">
                <CopyForCoach label="Copy the repair report" build={() => repairReport(result, siteVersion)} />
              </div>
            </Card>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={!result.proposal || result.errors.length > 0} onClick={adopt}>
              {settings.studyPlan ? 'Adopt and replace my current plan' : 'Adopt this plan'}
            </Button>
            <Button variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            {settings.studyPlan && (
              <span className="text-[13px] text-muted">
                Your current plan “{settings.studyPlan.title}” stays until you adopt.
              </span>
            )}
          </div>
        </>
      )}
    </div>
  )
}
