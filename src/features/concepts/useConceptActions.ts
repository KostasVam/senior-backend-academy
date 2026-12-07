import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { recordEvents, useApp, useContent, useDerived } from '@/app/store'
import { newId, now } from '@/domain/clock'
import type { Concept } from '@/domain/content/knowledge'
import { resourceRoute } from '@/domain/content/resources'
import {
  conceptActions,
  type ConceptAction,
  type ConceptActionTarget,
  type ConceptContext,
} from '@/domain/concepts/next'
import type { EvidenceSummary } from '@/domain/concepts/evidence'
import type { Tone } from '@/ui/primitives'
import { startCustomPractice, startTestOut } from '../session/create'

export const SUMMARY_TONE: Record<EvidenceSummary, Tone> = {
  none: 'neutral',
  'not-yet': 'warn',
  some: 'info',
  all: 'ok',
}

/** The context the concept rules need, from the store. */
export function useConceptContext(): ConceptContext {
  const content = useContent()
  const derived = useDerived()
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  return useMemo(
    () => ({
      concepts: content.knowledgeById,
      evidence: derived.conceptEvidence,
      lessons: content.lessons,
      questionIds: new Set(content.questionById.keys()),
      attempts,
      events,
      now: now(),
    }),
    [content, derived, attempts, events],
  )
}

export function useConceptActions(concept: Concept | undefined): ConceptAction[] {
  const ctx = useConceptContext()
  return useMemo(() => (concept ? conceptActions(concept, ctx) : []), [concept, ctx])
}

/** Opens or starts what an action points to. Returns an error message to show, if any. */
export function useRunTarget(): { run: (target: ConceptActionTarget, title: string) => void; error: string | null } {
  const navigate = useNavigate()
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
