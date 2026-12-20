import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { recordEvents, useApp, useMeta, useDerived, useDerivedHistory } from '@/app/store'
import { newId, now } from '@/domain/clock'
import type { Concept } from '@/domain/content/knowledge'
import { resourceRoute } from '@/domain/content/resources'
import { withFromToday } from '@/domain/guided/next'
import {
  conceptActions,
  type ConceptAction,
  type ConceptActionTarget,
  type ConceptContext,
} from '@/domain/concepts/next'
import { conceptState, reviewClock, shownStatus, type ConceptState, type ConceptStateResult, type DimensionState, type ReviewClock, type ShownStatus } from '@/domain/concepts/states'
import type { PathEvidence } from '@/domain/concepts/paths'
import type { Tone } from '@/ui/primitives'
import { startCustomPractice, startTestOut } from '../session/create'

export const STATE_TONE: Record<ConceptState, Tone> = {
  'not-assessed': 'neutral',
  learning: 'info',
  'needs-practice': 'warn',
  demonstrated: 'ok',
  'needs-review': 'warn',
  retained: 'ok',
}

export const SHOWN_STATUS_TONE: Record<ShownStatus, Tone> = { shown: 'ok', tried: 'warn', none: 'neutral' }

export const DIMENSION_STATE_TONE: Record<DimensionState, Tone> = {
  'not-assessed': 'neutral',
  learning: 'info',
  'needs-practice': 'warn',
  'not-enough-evidence': 'neutral',
  demonstrated: 'ok',
  'needs-review': 'warn',
}

/** The context the concept rules need, from the store. */
export function useConceptContext(): ConceptContext {
  const content = useMeta()
  // The history the evidence was derived from, not the store's newest: both are deferred together.
  const { derived, attempts } = useDerivedHistory()
  const events = useApp((s) => s.events)
  return useMemo(
    () => ({
      concepts: content.knowledgeById,
      evidence: derived.conceptEvidence,
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      exerciseIds: new Set(content.exerciseById.keys()),
      attempts,
      events,
      now: now(),
    }),
    [content, derived, attempts, events],
  )
}

/** The inputs of path, specialization and concept-status views: the derived evidence with the registry. */
export function usePathEvidence(): PathEvidence {
  const content = useMeta()
  const derived = useDerived()
  return useMemo(() => ({ ...derived, concepts: content.knowledgeById }), [content, derived])
}

/** Shown, tried or none for a concept: the one status of progress views (states.ts `shownStatus`). */
export function useShownStatus(): (conceptId: string) => ShownStatus {
  const evidence = usePathEvidence()
  return useCallback(
    (id: string) => shownStatus(evidence.concepts.get(id), evidence.conceptEvidence.get(id), evidence.computedAt),
    [evidence],
  )
}

export function useConceptState(concept: Concept | undefined): ConceptStateResult | undefined {
  const ctx = useConceptContext()
  return useMemo(() => (concept ? conceptState(concept, ctx.evidence.get(concept.id), ctx) : undefined), [concept, ctx])
}

/** Part 9B (AI-049): what keeps the concept's review clock going, at the same moment as its state. */
export function useReviewClock(concept: Concept | undefined): ReviewClock | undefined {
  const ctx = useConceptContext()
  return useMemo(() => (concept ? reviewClock(concept, ctx.evidence.get(concept.id), ctx.now) : undefined), [concept, ctx])
}

export function useConceptActions(concept: Concept | undefined): ConceptAction[] {
  const ctx = useConceptContext()
  return useMemo(() => (concept ? conceptActions(concept, ctx) : []), [concept, ctx])
}

/** Opens or starts what an action points to. Returns an error message to show, if any. */
/** `from: 'today'` marks the activity as started from the daily plan, so its end offers the way back. */
export function useRunTarget(from?: 'today'): {
  run: (target: ConceptActionTarget, title: string) => void
  error: string | null
} {
  const go = useNavigate()
  const navigate = (route: string) => go(from ? withFromToday(route) : route)
  const [error, setError] = useState<string | null>(null)
  const run = (target: ConceptActionTarget, title: string) => {
    setError(null)
    switch (target.kind) {
      case 'lesson':
        navigate(
          resourceRoute({
            kind: 'lesson',
            id: target.segmentId ? `${target.lessonId}/${target.segmentId}` : target.lessonId,
          })!,
        )
        return
      case 'primer':
        navigate(resourceRoute({ kind: 'primer', id: target.id })!)
        return
      case 'concept':
        navigate(`/concepts/${target.conceptId}`)
        return
      case 'exercise':
        navigate(resourceRoute({ kind: 'exercise', id: target.id })!)
        return
      case 'test-out': {
        const result = startTestOut(target.conceptIds)
        if (result.ok) navigate(`/session/${result.session.id}`)
        else setError(result.reason)
        return
      }
      case 'practice': {
        const result = startCustomPractice(`Concept · ${title}`, target.itemIds)
        if (result.ok) navigate(`/session/${result.session.id}`)
        else setError(result.reason)
      }
    }
  }
  return { run, error }
}

/** Records that the learner set a suggestion aside. The rule stays quiet for this concept for a week. */
export function overrideAction(conceptId: string, action: ConceptAction, reason: string): void {
  recordEvents([
    {
      id: newId(),
      type: 'recommendation-overridden',
      at: now(),
      conceptId,
      rule: action.rule,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    },
  ])
}
