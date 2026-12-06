import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { recordAttempts, setSuspended, useApp, useContent, useDerived } from '@/app/store'
import { CURRICULUM, moduleDef } from '@/content/curriculum'
import { newId, now } from '@/domain/clock'
import type { ModuleId } from '@/domain/content/schema'
import { createRng, newSeed } from '@/domain/rng'
import { buildCards, buildDeck, type Flashcard } from '@/domain/sessions/flashcards'
import { isDue } from '@/domain/srs'
import type { Attempt } from '@/domain/types'
import { cn } from '@/ui/cn'
import { relativeDay } from '@/ui/labels'
import { Badge, Button, Callout, Card, Checkbox, EmptyState, Field, Kbd, PageHeader, Select, Stat } from '@/ui/primitives'
import { RichText } from '@/ui/RichText'
import { useHotkeys } from '@/ui/useHotkeys'

const SOURCE_LABEL: Record<Flashcard['source'], string> = { concept: 'Concept', misconception: 'Misconception', 'failed-question': 'Missed question' }
const GRADES = [
  { grade: 1, label: 'Again', hint: 'Did not remember', key: '1' },
  { grade: 3, label: 'Hard', hint: 'Remembered with effort', key: '2' },
  { grade: 4, label: 'Good', hint: 'Remembered', key: '3' },
  { grade: 5, label: 'Easy', hint: 'Instant and certain', key: '4' },
] as const

export function FlashcardsPage() {
  const content = useContent()
  const { history, reviews } = useDerived()
  const itemState = useApp((s) => s.itemState)
  const [module, setModule] = useState<ModuleId | ''>('')
  const [sources, setSources] = useState<Flashcard['source'][]>(['concept', 'misconception', 'failed-question'])
  const [deck, setDeck] = useState<Flashcard[] | null>(null)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [shownAt, setShownAt] = useState(0)
  const [graded, setGraded] = useState(0)

  const cards = useMemo(() => buildCards(content, history), [content, history])
  const suspended = useMemo(() => new Set(Object.values(itemState).filter((s) => s.suspended).map((s) => s.itemId)), [itemState])
  const t = now()
  const scoped = cards.filter((c) => (!module || c.module === module) && sources.includes(c.source) && !suspended.has(c.id))
  const dueCount = scoped.filter((c) => {
    const r = reviews.get(c.id)
    return r && isDue(r, t)
  }).length
  const newCount = scoped.filter((c) => !reviews.has(c.id)).length

  const start = () => {
    const d = buildDeck(cards, reviews, suspended, history, { module: module || undefined, sources, newLimit: 15, limit: 30 }, createRng(newSeed()), now())
    setDeck(d.cards)
    setIndex(0)
    setFlipped(false)
    setGraded(0)
    setShownAt(now())
  }

  const card = deck?.[index]
  const grade = (value: number) => {
    if (!card || !flipped) return
    const at = now()
    const attempt: Attempt = {
      id: newId(),
      itemId: card.id,
      itemKind: 'flashcard',
      itemRev: 1,
      module: card.module,
      subtopic: card.subtopic,
      difficulty: 'intermediate',
      sessionId: 'flashcards',
      mode: 'flashcards',
      startedAt: shownAt,
      answeredAt: at,
      feedbackAt: at,
      activeMs: Math.min(at - shownAt, 600_000),
      response: { grade: value },
      grading: { kind: 'self', raw: value >= 4 ? 1 : value === 3 ? 0.6 : 0, correct: value >= 4 },
      confidence: value === 5 ? 'knew' : value === 4 ? 'knew' : value === 3 ? 'uncertain' : 'did-not-know',
      hintsUsed: 0,
      revealed: false,
    }
    recordAttempts([attempt])
    setGraded((g) => g + 1)
    setIndex((i) => i + 1)
    setFlipped(false)
    setShownAt(now())
  }

  const keys: Record<string, () => void> = {
    ' ': () => card && setFlipped(true),
    enter: () => card && setFlipped(true),
  }
  for (const g of GRADES) keys[g.key] = () => grade(g.grade)
  useHotkeys(keys, Boolean(card))

  if (deck && card) {
    const review = reviews.get(card.id)
    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={() => setDeck(null)}>
            ← End review
          </Button>
          <span className="text-sm text-muted tabular-nums" aria-live="polite">
            Card {index + 1} of {deck.length}
          </span>
        </div>
        <Card className="p-6">
          <div className="mb-4 flex flex-wrap gap-1.5">
            <Badge tone="accent">{moduleDef(card.module).short}</Badge>
            <Badge>{SOURCE_LABEL[card.source]}</Badge>
            <Badge>{review ? `Seen before · interval ${review.intervalDays} d` : 'New'}</Badge>
          </div>
          <RichText text={card.front} className="text-[15px]" />
          {flipped ? (
            <div className="mt-6 border-t border-line pt-5" aria-live="polite">
              <RichText text={card.back} />
              {card.questionId && (
                <p className="mt-3 text-[13px]">
                  <Link className="text-accent underline" to={`/question/${card.questionId}`}>
                    Open the source question
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <div className="mt-6">
              <Button variant="primary" onClick={() => setFlipped(true)}>
                Show answer <Kbd>Space</Kbd>
              </Button>
            </div>
          )}
        </Card>
        {flipped && (
          <div className="mt-4">
            <p className="mb-2 text-[13px] text-muted">How well did you remember it? This only changes when the card comes back; it never affects mastery.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GRADES.map((g) => (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => grade(g.grade)}
                  className={cn('rounded-md border px-3 py-2 text-left hover:bg-surface-2', g.grade === 1 ? 'border-bad' : 'border-line-strong')}
                >
                  <span className="flex items-center justify-between text-sm font-medium">
                    {g.label} <Kbd>{g.key}</Kbd>
                  </span>
                  <span className="text-xs text-muted">{g.hint}</span>
                </button>
              ))}
            </div>
            <button type="button" className="mt-3 text-xs text-muted underline hover:text-fg" onClick={() => (setSuspended(card.id, true), setIndex((i) => i + 1), setFlipped(false))}>
              Don’t show this card again
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Flashcards"
        description="Quick revision from three sources: concept cards, the misconceptions recorded on every question, and questions you last answered incorrectly. Cards come back on a spaced-repetition schedule."
      />
      {deck && !card && (
        <Callout tone="ok" title="Review finished">
          {graded} card{graded === 1 ? '' : 's'} reviewed. {dueCount ? `${dueCount} still due.` : 'Nothing else is due right now.'}
        </Callout>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Due now" value={dueCount} />
        <Stat label="Never reviewed" value={newCount} hint="Up to 15 new cards per review" />
        <Stat label="Cards in scope" value={scoped.length} hint={suspended.size ? `${suspended.size} hidden by you` : undefined} />
      </div>
      <Card className="space-y-4 p-5">
        <Field label="Module" className="max-w-xs">
          <Select value={module} onChange={(e) => setModule(e.target.value as ModuleId | '')}>
            <option value="">All modules</option>
            {CURRICULUM.map((m) => (
              <option key={m.id} value={m.id}>
                {m.short}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Card types</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {(Object.keys(SOURCE_LABEL) as Flashcard['source'][]).map((s) => (
              <Checkbox key={s} checked={sources.includes(s)} onChange={(on) => setSources(on ? [...sources, s] : sources.filter((x) => x !== s))}>
                {SOURCE_LABEL[s]} ({cards.filter((c) => c.source === s && (!module || c.module === module)).length})
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <Button variant="primary" icon="play" onClick={start} disabled={!scoped.length || (!dueCount && !newCount)}>
          Start reviewing
        </Button>
        {scoped.length > 0 && !dueCount && !newCount && (
          <p className="text-[13px] text-muted">
            Nothing is due. The next card comes back{' '}
            {relativeDay(Math.min(...scoped.map((c) => reviews.get(c.id)?.dueAt ?? Infinity)), t)}.
          </p>
        )}
      </Card>
      {!cards.length && <EmptyState title="No flashcards yet">Concept cards ship with the content; misconception and missed-question cards appear as you study.</EmptyState>}
    </div>
  )
}
