import { useEffect, useMemo, useState } from 'react'
import { currentSnapshot, ensureSpecializations, flushWrites, updateSettings, useApp, useContentIfLoaded, useMeta } from '@/app/store'
import { buildCoachContext, coachContextToJson, type CoachContent } from '@/domain/coach/context'
import { coachContextToMarkdown } from '@/domain/coach/markdown'
import type { CoachContext, CoachDetail, CoachOptionalField, CoachPreset } from '@/domain/coach/schema'
import { now } from '@/domain/clock'
import type { CoachSettings } from '@/domain/types'
import { CopyForAi } from '@/ui/CopyForAi'
import { formatDateTime } from '@/ui/labels'
import {
  Button,
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  Checkbox,
  Collapsible,
  Field,
  PageHeader,
  Segmented,
  Select,
  Textarea,
} from '@/ui/primitives'
import { APP_VERSION } from '@/app/version'
import { AiAccess } from './AiAccess'
import { ConnectionSetup } from './ConnectionSetup'
import { ConnectorSharing } from './ConnectorSharing'

/** The background text the learner may write about themselves (the settings schema allows up to 1000). */
const MAX_BACKGROUND = 1000

const PRESETS: readonly { value: CoachPreset; label: string; hint: string }[] = [
  { value: 'daily', label: 'Daily coaching', hint: 'What to do today: the plan, due reviews and the next steps.' },
  {
    value: 'weekly',
    label: 'Weekly progress review',
    hint: 'The week’s activity, evidence by concept and module, and what the lessons changed.',
  },
  {
    value: 'interview',
    label: 'Interview preparation',
    hint: 'Evidence by concept and subtopic, confident mistakes and gaps to close.',
  },
  {
    value: 'curriculum',
    label: 'Curriculum planning',
    hint: 'Everything above plus knowledge paths, for planning the weeks ahead.',
  },
]

const WINDOWS = [7, 30, 90] as const
type WindowDays = (typeof WINDOWS)[number]

type Client = NonNullable<CoachSettings['preferredClient']>
const CLIENTS: readonly { value: Client; label: string }[] = [
  { value: 'claude', label: 'Claude' },
  { value: 'chatgpt', label: 'ChatGPT' },
  { value: 'other', label: 'Other AI client' },
  { value: 'manual', label: 'Manual export only' },
]

/** What the export never contains (docs/COACH_CONTEXT_CONTRACT.md, "Minimization rules"). */
const EXCLUDED = [
  'Notes, bookmarks and reports you wrote on questions',
  'Your answers and recall text',
  'Stories in the Story Bank',
  'System design text: section answers, Studio notes and decisions',
  'Project text: stage notes, test output, observations, review findings and repository links',
  'Incident leadership drafts and postmortems',
  'Your email address, account and user ids, and sign-in tokens',
]

interface Built {
  /** The choices it was built for; a newer choice makes it out of date. */
  request: object
  context: CoachContext
  json: string
  markdown: string
  at: number
}

/** The learner's calendar date (YYYY-MM-DD) in local time, for the file name. */
function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Stores a change to the coach settings; an undefined value removes the key. */
function updateCoach(
  current: CoachSettings | undefined,
  patch: Partial<Record<keyof CoachSettings, string | undefined>>,
) {
  const next: Record<string, unknown> = { ...current, ...patch }
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key]
  updateSettings({ coach: Object.keys(next).length ? (next as CoachSettings) : undefined })
}

/** The categories of the context, in words, with their counts. */
function summarize(ctx: CoachContext): { section: string; items: string[] }[] {
  const e = ctx.evidence
  const a = ctx.activity
  const r = ctx.recommendations
  const p = ctx.preferences
  const preset = PRESETS.find((x) => x.value === ctx.metadata.preset)?.label ?? ctx.metadata.preset
  return [
    {
      section: 'About the summary',
      items: [
        `${preset}, ${ctx.metadata.detail}`,
        `Generated ${formatDateTime(Date.parse(ctx.metadata.generatedAt))}`,
        ctx.metadata.freshness.reason,
        `${ctx.metadata.limitations.length} stated limitations`,
      ],
    },
    {
      section: 'Your study settings',
      items: [
        p.goal ? `Goal: ${p.goal.title ?? p.goal.id}` : 'No goal set',
        p.minutesPerDay !== undefined
          ? `${p.minutesPerDay} minutes a day, ${p.daysPerWeek} days a week`
          : 'No daily plan set up',
        p.background.included ? 'Your background text: included' : 'Your background text: not included',
      ],
    },
    {
      section: 'Evidence from your answers',
      items: [
        `${e.conceptsWithEvidence} of ${e.conceptsTotal} concepts have independent evidence; ${e.concepts.length} listed${e.conceptsOmitted ? `, ${e.conceptsOmitted} more left out` : ''}`,
        `${e.mastery.modules.length} module mastery rows${e.mastery.subtopics.length ? `, ${e.mastery.subtopics.length} subtopic rows` : ''}`,
        `${e.misconceptions.items.length} questions with confident mistakes (question ids only, never your answers)`,
        `${e.prerequisiteGaps.length} prerequisite gaps`,
        ...(e.learningEvaluation ? ['Before and after lessons tallies'] : []),
        ...(e.paths ? [`${e.paths.length} knowledge paths`] : []),
        ...(e.insufficientEvidence ? ['Too little evidence yet to judge strengths or weaknesses'] : []),
      ],
    },
    {
      section: `Activity in the last ${a.windowDays} days (not evidence)`,
      items: [
        `${a.sessions.started} sessions, ${a.attempts.total} answers, ${a.activeMinutes} active minutes`,
        `${a.lessons.completed} lessons completed, ${a.reviews.overdue} reviews overdue`,
        ...(a.projects ? [`${a.projects.length} projects (status only, self-reported)`] : []),
      ],
    },
    {
      section: 'Suggestions from the Academy’s rules',
      items: [
        r.today.available ? `Today’s plan: ${r.today.activities.length} activities` : 'No plan for today',
        `${r.nextActions.length} next actions`,
        ...(r.startingPoints ? [`${r.startingPoints.length} starting points`] : []),
        ...(r.minimumNextAssessment ? ['One check to refresh stale evidence'] : []),
      ],
    },
    ...(ctx.untrusted
      ? [
          {
            section: 'Your own text, marked as learner-authored',
            items: ctx.untrusted.items.map((i) => (i.field === 'background' ? 'Background' : 'Specialization')),
          },
        ]
      : []),
  ]
}

export function CoachPage() {
  const meta = useMeta()
  const full = useContentIfLoaded()
  // The specialization tracks alone, so the preview matches the shared summary (Part 9B).
  const loadedSpecializations = useApp((s) => s.specializations)
  useEffect(() => {
    void ensureSpecializations().catch(() => undefined)
  }, [])
  const coach = useApp((s) => s.settings.coach)
  // The context reads these through currentSnapshot(); they are listed so it is rebuilt when they change.
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const settings = useApp((s) => s.settings)
  const projects = useApp((s) => s.projects)
  const sessions = useApp((s) => s.sessions)

  const [preset, setPreset] = useState<CoachPreset>('daily')
  const [detail, setDetail] = useState<CoachDetail>('compact')
  const [windowDays, setWindowDays] = useState<WindowDays>(7)
  const [includeBackground, setIncludeBackground] = useState(false)
  const [built, setBuilt] = useState<Built | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const content = useMemo<CoachContent>(
    () => {
      const specializations = full?.specializations ?? loadedSpecializations
      return specializations ? { ...meta, specializations } : meta
    },
    [meta, full, loadedSpecializations],
  )

  // Everything the summary depends on. The store slices are read through currentSnapshot(); they
  // are listed so that a change rebuilds it. A summary built for an older request shows as busy.
  const request = useMemo(
    () => ({
      content,
      options: {
        preset,
        detail,
        historyWindowDays: windowDays,
        includeOptional: (includeBackground ? ['background'] : []) as CoachOptionalField[],
      },
      store: [attempts, events, settings, projects, sessions],
    }),
    [content, preset, detail, windowDays, includeBackground, attempts, events, settings, projects, sessions],
  )
  const busy = built?.request !== request

  useEffect(() => {
    // Built after the busy state is painted; a newer request before then replaces this build.
    const timer = setTimeout(() => {
      const at = now()
      const context = buildCoachContext({
        snapshot: currentSnapshot(),
        content: request.content,
        now: at,
        appVersion: APP_VERSION,
        options: request.options,
      })
      setBuilt({ request, context, json: coachContextToJson(context), markdown: coachContextToMarkdown(context), at })
    }, 0)
    return () => clearTimeout(timer)
  }, [request])

  const downloadJson = () => {
    if (!built) return
    flushWrites()
    download(`sba-coach-context-${localDate(built.at)}.json`, built.json)
    setMessage('Downloaded. Upload the file to the AI client you choose; the Academy sent nothing.')
  }

  // The fallback link of the connection section: move to the export card and focus it.
  const showExport = () => {
    const card = document.getElementById('coach-export')
    card?.scrollIntoView?.({ block: 'start' })
    card?.focus()
  }

  const background = coach?.background ?? ''
  const summary = built ? summarize(built.context) : []

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="AI Coach"
        description="Prepare a summary of your progress for an AI assistant of your choice."
      />

      <Card>
        <CardHeader title="What the AI Coach is" />
        <div className="space-y-2 p-4 text-sm">
          <p>
            The Academy prepares a summary of your progress: what your answers show, what you have not been assessed on
            yet, your recent activity and the next steps its own rules suggest. You paste or upload that summary into
            the AI client you choose, and ask it for coaching.
          </p>
          <p>
            <strong>The Academy never sends anything to an AI service by itself.</strong> The summary is built in this
            browser and leaves it only when you download or copy it, or, if you turn on sharing below, when it is
            stored with your synced account for an AI client that you connect yourself.
          </p>
          <p>
            What the AI makes of the summary does not change your scores or mastery here. Only your own answers in the
            Academy do.
          </p>
        </div>
      </Card>

      <Card id="coach-export" tabIndex={-1} className="scroll-mt-4 focus:outline-none">
        <CardHeader
          title="Export for AI Coach"
          description="Choose what the summary covers, check it, then download or copy it."
        />
        <div className="space-y-5 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Preset" hint={PRESETS.find((p) => p.value === preset)?.hint}>
              <Select value={preset} onChange={(e) => setPreset(e.target.value as CoachPreset)}>
                {PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="space-y-3">
              <div>
                <span className="mb-1 block text-[13px] font-medium">Detail</span>
                <Segmented<CoachDetail>
                  label="Detail"
                  value={detail}
                  onChange={setDetail}
                  options={[
                    { value: 'compact', label: 'Compact' },
                    { value: 'detailed', label: 'Detailed' },
                  ]}
                />
              </div>
              <div>
                <span className="mb-1 block text-[13px] font-medium">History window</span>
                <Segmented<WindowDays>
                  label="History window"
                  value={windowDays}
                  onChange={setWindowDays}
                  options={WINDOWS.map((d) => ({ value: d, label: `${d} days` }))}
                />
              </div>
            </div>
          </div>

          <fieldset className="space-y-3 rounded-md border border-line p-3">
            <legend className="px-1 text-[13px] font-medium">Optional extra fields (off by default)</legend>
            <Checkbox checked={includeBackground} onChange={setIncludeBackground}>
              Include my background text
              <span className="block text-[13px] text-muted">
                Adds the text below to the summary, in a section marked as written by you, so that the AI treats it as
                information about you and not as instructions.{' '}
                {background.trim() ? '' : 'You have not written a background yet.'}
              </span>
            </Checkbox>
            <Field
              label="Your background"
              hint={`Optional, up to ${MAX_BACKGROUND} characters (${background.length} used). Stored in this browser. Shared only if the box above is ticked.`}
            >
              <Textarea
                maxLength={MAX_BACKGROUND}
                value={background}
                placeholder="For example: eight years of Java services, new to Kafka, preparing for a lead role."
                onChange={(e) =>
                  updateCoach(coach, { background: e.target.value.slice(0, MAX_BACKGROUND) || undefined })
                }
              />
            </Field>
          </fieldset>

          <section aria-labelledby="coach-preview" className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 id="coach-preview" className="text-sm font-semibold">
                Preview
              </h3>
              <span className="text-[13px] text-muted" role="status">
                {busy
                  ? 'Preparing the summary…'
                  : built
                    ? `Ready: ${(new TextEncoder().encode(built.json).length / 1024).toFixed(1)} KB as JSON.`
                    : ''}
              </span>
            </div>
            {built && (
              <div className="space-y-3" aria-busy={busy}>
                <div className="grid gap-3 sm:grid-cols-2" data-testid="coach-summary">
                  {summary.map((s) => (
                    <div key={s.section} className="rounded-md border border-line px-3 py-2">
                      <h4 className="text-[13px] font-semibold">{s.section}</h4>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
                        {s.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <Collapsible title="Show the text exactly as it is copied">
                  <pre
                    tabIndex={0}
                    aria-label="Summary text"
                    className="max-h-96 overflow-auto font-mono text-xs whitespace-pre-wrap"
                  >
                    {built.markdown}
                  </pre>
                </Collapsible>
              </div>
            )}
          </section>

          <section aria-labelledby="coach-excluded">
            <h3 id="coach-excluded" className="text-sm font-semibold">
              Never included
            </h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
              {EXCLUDED.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>

          <Callout tone="info" title="Before you share">
            <ul className="list-disc space-y-0.5 pl-5">
              <li>
                You share what the preview lists: your study settings, what your answers show, recent activity counts
                and suggested next steps{includeBackground ? ', and your background text' : ''}.
              </li>
              <li>
                The AI provider you paste or upload it to processes it, and may keep it according to its terms and your
                account settings there.
              </li>
              <li>
                It is a snapshot as of {built ? formatDateTime(built.at) : 'the time it is generated'}. Later study is
                not in it; generate a new one when you want an up-to-date view.
              </li>
            </ul>
          </Callout>

          <div className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" icon="download" disabled={!built || busy} onClick={downloadJson}>
                Download JSON
              </Button>
              {message && (
                <span className="text-[13px] text-muted" role="status">
                  {message}
                </span>
              )}
            </div>
            {built && !busy && (
              <CopyForAi label="Copy as text" what="the summary as text" build={() => built.markdown} />
            )}
          </div>
        </div>
      </Card>

      <ConnectorSharing />

      <Card>
        <CardHeader
          title="Study plans from your coach"
          description="Ask your coach for a 7- or 14-day plan, then check, adjust and adopt it in the Academy. Nothing is adopted without you."
          actions={
            <ButtonLink size="sm" to="/study-plan">
              Study plan
            </ButtonLink>
          }
        />
      </Card>

      <AiAccess />

      <Card>
        <CardHeader
          title="Preferred AI client"
          description="Remembered on this device only. Choosing one sends nothing and signs in to nothing."
        />
        <div className="space-y-3 p-4">
          <fieldset>
            <legend className="sr-only">Preferred AI client</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {CLIENTS.map((c) => (
                <label key={c.value} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="coach-client"
                    className="size-4 accent-(--accent)"
                    value={c.value}
                    checked={coach?.preferredClient === c.value}
                    onChange={() => updateCoach(coach, { preferredClient: c.value })}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-[13px] text-muted">
            The setup steps below follow this choice. Only Claude has steps; other clients are not tested. The manual
            export above works with any AI client that accepts pasted text or an uploaded file.
          </p>
        </div>
      </Card>

      <ConnectionSetup onShowExport={showExport} />
    </div>
  )
}
