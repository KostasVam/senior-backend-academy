import { useMemo, useState } from 'react'
import { deleteStory, saveStory, useApp } from '@/app/store'
import { storyPrompt } from '@/domain/aiPrompt'
import { newId, now } from '@/domain/clock'
import { analyseStory, emptyStory, STORY_THEMES, TARGET_SECONDS, themeLabel, uncoveredThemes } from '@/domain/stories'
import type { Story } from '@/domain/types'
import { CopyForAi } from '@/ui/CopyForAi'
import { Icon } from '@/ui/Icon'
import { formatDate } from '@/ui/labels'
import { Badge, Button, Callout, Card, Checkbox, Collapsible, EmptyState, Field, Input, PageHeader, Select, Stat, Textarea } from '@/ui/primitives'
import { Recorder } from '@/ui/Recorder'

const PARTS: { key: 'situation' | 'task' | 'action' | 'result' | 'reflection'; label: string; hint: string; rows: number }[] = [
  { key: 'situation', label: 'Situation', hint: 'Two or three sentences of context: the system, the stakes, your role. No history lesson.', rows: 3 },
  { key: 'task', label: 'Task', hint: 'What you were responsible for, and what made it hard.', rows: 2 },
  { key: 'action', label: 'Action', hint: 'What you did, step by step, and why you chose it over the alternatives. Say "I". This is most of the story.', rows: 8 },
  { key: 'result', label: 'Result', hint: 'What changed, with a number where you have one, and what it meant for users or the business.', rows: 3 },
  { key: 'reflection', label: 'Reflection', hint: 'What you learned or would do differently. Interviewers nearly always ask.', rows: 2 },
]

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function StoriesPage() {
  const stories = useApp((s) => s.stories)
  const [openId, setOpenId] = useState<string | null>(null)
  const sorted = useMemo(() => [...stories].sort((a, b) => b.updatedAt - a.updatedAt), [stories])
  const gaps = uncoveredThemes(stories)
  const rehearsed = stories.filter((s) => s.rehearsals.length > 0).length
  const open = stories.find((s) => s.id === openId)

  const add = (theme?: string) => {
    const story = saveStory({ ...emptyStory(newId(), now()), themes: theme ? [theme] : [] })
    setOpenId(story.id)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Story Bank"
        description="Behavioural rounds decide senior and staff offers as often as technical ones. Write six to eight true stories in STAR form, make sure they cover the themes below, and rehearse them aloud against the clock."
        actions={
          <Button variant="primary" onClick={() => add()}>
            New story
          </Button>
        }
      />
      <Callout tone="warn" title="These are your own words: keep them safe to share">
        Stories are saved only in this browser and are included in the progress file you export. Leave out names of people, customers and employers, and anything confidential: describe "a payments company" or "a colleague", as you
        would in the interview itself.
      </Callout>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Stories" value={stories.length} hint="aim for six to eight" />
        <Stat label="Themes covered" value={`${STORY_THEMES.length - gaps.length} of ${STORY_THEMES.length}`} />
        <Stat label="Rehearsed aloud" value={`${rehearsed} of ${stories.length}`} />
      </div>

      {open ? (
        <StoryEditor key={open.id} story={open} onClose={() => setOpenId(null)} />
      ) : (
        <>
          {gaps.length > 0 && (
            <Card className="p-4">
              <h2 className="text-sm font-semibold">Themes with no story yet</h2>
              <p className="mt-0.5 text-[13px] text-muted">One story can serve two or three themes. Start one from a theme to see the questions it must answer.</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {gaps.map((t) => (
                  <li key={t.id}>
                    <Button size="sm" onClick={() => add(t.id)}>
                      {t.label}
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {sorted.length === 0 ? (
            <EmptyState title="No stories yet">Pick a theme above, or start with the incident you remember best: it usually makes the strongest story.</EmptyState>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {sorted.map((s) => {
                const a = analyseStory(s)
                const passed = a.checks.filter((c) => c.ok).length
                const last = s.rehearsals.at(-1)
                return (
                  <li key={s.id}>
                    <Card className="flex h-full flex-col p-4">
                      <h2 className="text-[15px] font-semibold">
                        <button type="button" className="text-left hover:underline" onClick={() => setOpenId(s.id)}>
                          {s.title.trim() || 'Untitled story'}
                        </button>
                      </h2>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                        {s.themes.map((t) => (
                          <Badge key={t}>{themeLabel(t)}</Badge>
                        ))}
                        {!s.themes.length && <Badge tone="warn">no theme</Badge>}
                      </div>
                      <p className="mt-3 flex-1 text-xs text-muted">
                        {a.words} words, about {clock(a.speakingSeconds)} spoken · {passed} of {a.checks.length} checks · {last ? `rehearsed ${s.rehearsals.length}×, last ${clock(last.seconds)} on ${formatDate(last.at)}` : 'not rehearsed'}
                      </p>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function StoryEditor({ story, onClose }: { story: Story; onClose: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [question, setQuestion] = useState('')
  const analysis = useMemo(() => analyseStory(story), [story])
  const update = (patch: Partial<Story>) => saveStory({ ...story, ...patch })
  const prompts = STORY_THEMES.filter((t) => story.themes.includes(t.id)).flatMap((t) => t.prompts)
  const asked = question || prompts[0] || ''

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onClose}>
          <span aria-hidden="true">←</span> All stories
        </Button>
        <span className="text-[13px] text-muted">Saved as you type.</span>
        <span className="ml-auto flex items-center gap-2">
          {confirmDelete ? (
            <>
              <span className="text-[13px]">Delete this story for good?</span>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  deleteStory(story.id)
                  onClose()
                }}
              >
                Delete
              </Button>
              <Button size="sm" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirmDelete(true)}>
              Delete story
            </Button>
          )}
        </span>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="space-y-4 p-4">
          <Field label="Title" hint="A handle for you, for example “Ledger migration without downtime”.">
            <Input value={story.title} onChange={(e) => update({ title: e.target.value })} maxLength={120} />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium">Themes this story can answer for</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {STORY_THEMES.map((t) => (
                <Checkbox key={t.id} checked={story.themes.includes(t.id)} onChange={(on) => update({ themes: on ? [...story.themes, t.id] : story.themes.filter((x) => x !== t.id) })}>
                  {t.label}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          {PARTS.map((p) => (
            <Field key={p.key} label={p.label} hint={p.hint}>
              <Textarea rows={p.rows} value={story[p.key]} onChange={(e) => update({ [p.key]: e.target.value })} />
            </Field>
          ))}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h2 className="text-sm font-semibold">Shape of the story</h2>
            <p className="mt-0.5 text-xs text-muted">Mechanical checks on length and balance. They count words; they cannot tell whether the story is true, relevant or impressive.</p>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`Situation ${Math.round(analysis.share.situation * 100)}%, task ${Math.round(analysis.share.task * 100)}%, action ${Math.round(analysis.share.action * 100)}%, result ${Math.round(analysis.share.result * 100)}%`}>
              {(['situation', 'task', 'action', 'result'] as const).map((k, i) => (
                <span key={k} className={['bg-muted/50', 'bg-muted/80', 'bg-accent', 'bg-ok'][i]} style={{ width: `${analysis.share[k] * 100}%`, marginRight: analysis.share[k] ? 2 : 0 }} />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">
              Situation {Math.round(analysis.share.situation * 100)}% · Task {Math.round(analysis.share.task * 100)}% · Action {Math.round(analysis.share.action * 100)}% · Result {Math.round(analysis.share.result * 100)}% · {analysis.words} words
            </p>
            <ul className="mt-3 space-y-1.5 text-[13px]">
              {analysis.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  <Icon name={c.ok ? 'check' : 'x'} className={c.ok ? 'mt-0.5 size-4 shrink-0 text-ok' : 'mt-0.5 size-4 shrink-0 text-warn'} />
                  <span>
                    <span className="sr-only">{c.ok ? 'Met: ' : 'Not met: '}</span>
                    {c.text}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-sm font-semibold">Rehearse aloud</h2>
            {prompts.length > 0 ? (
              <Field label="Question to answer">
                <Select value={asked} onChange={(e) => setQuestion(e.target.value)}>
                  {prompts.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <p className="text-[13px] text-muted">Choose at least one theme to get the questions this story should answer.</p>
            )}
            <p className="text-[13px]">Look away from the text and answer as you would in the room. Reading it out teaches you to recite, not to tell.</p>
            <Recorder targetSeconds={TARGET_SECONDS} onFinished={(seconds) => seconds >= 5 && update({ rehearsals: [...story.rehearsals, { at: now(), seconds }].slice(-20) })} />
            {story.rehearsals.length > 0 && (
              <Collapsible title={`Earlier rehearsals (${story.rehearsals.length})`}>
                <ol className="space-y-0.5 text-[13px]">
                  {[...story.rehearsals].reverse().map((r, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span>{formatDate(r.at)}</span>
                      <span className="font-mono tabular-nums">{clock(r.seconds)}</span>
                    </li>
                  ))}
                </ol>
              </Collapsible>
            )}
          </Card>

          <Card className="space-y-2 p-4">
            <h2 className="text-sm font-semibold">A second opinion</h2>
            <p className="text-[13px] text-muted">Read the story once more for anything confidential before you paste it anywhere.</p>
            <CopyForAi label="Copy story for AI review" what="the story and a review request" build={() => storyPrompt(story, story.themes.map(themeLabel), asked || undefined)} />
          </Card>
        </div>
      </div>
    </div>
  )
}
