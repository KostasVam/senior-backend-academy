import { useEffect, useMemo, useState } from 'react'
import { siteCurriculumVersion } from '@/app/coach/share'
import { useApp, useMeta } from '@/app/store'
import { useSyncStatus } from '@/app/sync/status'
import { GOAL_BY_ID } from '@/content/goals'
import { now } from '@/domain/clock'
import { learnerFacts } from '@/domain/studyPlan/facts'
import type { ValidationContext } from '@/domain/studyPlan/validate'

/** What a proposal is checked against: this Academy's content and the learner's own records. */
export function useStudyPlanContext(): { ctx: ValidationContext; siteVersion: string | undefined } {
  const content = useMeta()
  const attempts = useApp((s) => s.attempts)
  const events = useApp((s) => s.events)
  const settings = useApp((s) => s.settings)
  const revision = useSyncStatus((s) => (s.enabled ? s.revision : undefined))
  const [siteVersion, setSiteVersion] = useState<string | undefined>(undefined)
  useEffect(() => {
    let live = true
    void siteCurriculumVersion().then((v) => {
      if (live) setSiteVersion(v)
    })
    return () => {
      live = false
    }
  }, [])
  const [at] = useState(() => now())
  const ctx = useMemo<ValidationContext>(() => {
    const facts = learnerFacts({
      content,
      attempts,
      events,
      settings,
      now: at,
      ...(siteVersion && siteVersion !== 'unknown' ? { siteCurriculumVersion: siteVersion } : {}),
      ...(revision !== undefined ? { cloudRevision: revision } : {}),
    })
    return { content, facts, goalIds: new Set(GOAL_BY_ID.keys()) }
  }, [content, attempts, events, settings, at, siteVersion, revision])
  return { ctx, siteVersion }
}
