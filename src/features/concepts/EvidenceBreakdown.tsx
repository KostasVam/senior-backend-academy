/**
 * Part 9A (P9A.9): the evidence behind a concept's state, on request. The short state and its
 * reason come first; this lists what the answers were, how each was assessed and what assistance
 * was recorded, from the same classification the state uses (domain/evidence/classify.ts).
 */
import { useMemo } from 'react'
import { useDerived, useMeta } from '@/app/store'
import type { Concept } from '@/domain/content/knowledge'
import type { ConceptEvidence } from '@/domain/concepts/evidence'
import type { ConceptStateResult } from '@/domain/concepts/states'
import { ASSISTANCE_LABEL, classifyEvidence, evidenceOptions, METHOD_LABEL, type Assistance, type Method } from '@/domain/evidence/classify'
import { Collapsible } from '@/ui/primitives'

export function EvidenceBreakdown({
  concept,
  state,
  evidence,
}: {
  concept: Concept
  state: ConceptStateResult
  evidence: ConceptEvidence | undefined
}) {
  const content = useMeta()
  const derived = useDerived()
  const facts = useMemo(() => {
    const ids = new Set(concept.assessments.map((m) => m.id))
    return classifyEvidence(
      derived.attempts.filter((a) => ids.has(a.itemId) && a.itemKind !== 'flashcard' && a.answeredAt <= derived.computedAt),
      evidenceOptions(content),
    )
  }, [concept, derived, content])
  if (!facts.length) return null

  const independent = facts.filter((f) => f.independent)
  const byMethod = new Map<Method, { all: number; correct: number }>()
  for (const f of independent) {
    const x = byMethod.get(f.method) ?? { all: 0, correct: 0 }
    x.all++
    if (f.correct) x.correct++
    byMethod.set(f.method, x)
  }
  const byAssistance = new Map<Assistance, number>()
  for (const f of facts) for (const a of f.assistance) byAssistance.set(a, (byAssistance.get(a) ?? 0) + 1)
  const unknown = facts.filter((f) => f.assistanceUnknown).length
  const { coverage } = state

  return (
    <Collapsible title="How this was judged">
      <ul className="list-disc space-y-1 pl-5 text-[13px]">
        <li>
          {independent.length} of {facts.length} answers on your own
          {independent.length < facts.length ? `; ${facts.length - independent.length} assisted, shown but not counted` : ''}.
        </li>
        {[...byMethod].map(([m, x]) => (
          <li key={m}>
            {METHOD_LABEL[m]}: {x.correct} of {x.all} correct.
          </li>
        ))}
        {[...byAssistance].map(([a, n]) => (
          <li key={a}>
            Assisted, {ASSISTANCE_LABEL[a]}: {n}.
          </li>
        ))}
        {unknown > 0 && (
          <li>
            {unknown} design {unknown === 1 ? 'save does' : 'saves do'} not record whether guidance was used; counted as on your own, as
            before.
          </li>
        )}
        <li>
          Essential objectives: {coverage.essentialShown} of {coverage.essentialAssessable} shown
          {coverage.othersUntested ? `; ${coverage.othersUntested} other objective${coverage.othersUntested === 1 ? '' : 's'} not tried yet, which never block` : ''}.
        </li>
        {evidence && evidence.timeline.length > 0 && !coverage.automaticAvailable && (
          <li>No question on this concept is graded automatically.</li>
        )}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Help the Academy cannot see, such as a search or a colleague, is not detected. “On your own” means no hint, no guided
        step and not a repeat within 18 hours of seeing the answer.
      </p>
    </Collapsible>
  )
}
