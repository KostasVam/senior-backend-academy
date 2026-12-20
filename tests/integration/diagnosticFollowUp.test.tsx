/**
 * Part 9B (P9B.8): a diagnostic follow-up is an independent check (no hints, feedback at the
 * end), linked to its diagnostic, and its result is shown next to the diagnostic's without
 * changing the diagnostic record.
 */
import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useApp } from '@/app/store'
import { diagnosticReport, followUpResults } from '@/domain/sessions/diagnostic'
import { finishSession } from '@/features/session/engine'
import { startDiagnostic, startDiagnosticFollowUp } from '@/features/session/create'
import { makeAttempt } from '../helpers'
import { bootApp, renderAt } from './harness'

afterEach(cleanup)

describe('diagnostic follow-up', () => {
  it('is an independent check linked to its diagnostic, reported separately', async () => {
    await bootApp()
    const d = startDiagnostic(20)
    if (!d.ok) throw new Error(d.reason)
    const diagnostic = finishSession(d.session)
    const content = useApp.getState().content!
    const report = diagnosticReport(
      { itemIds: diagnostic.itemIds, level: diagnostic.config.params.level as 'domain', notAssessed: [] },
      content.questionById,
      [],
    )
    const group = report.groups[0]!
    const f = startDiagnosticFollowUp(group.title, group, report.level, diagnostic)
    if (!f.ok) throw new Error(f.reason)
    expect(f.session.config).toMatchObject({ feedback: 'delayed', hintsAllowed: false, params: { followUpOf: diagnostic.id, group: group.key } })
    expect(f.session.itemIds.some((id) => diagnostic.itemIds.includes(id))).toBe(false)

    // Two answers in the follow-up: one right, one wrong.
    const [a, b] = f.session.itemIds
    const attempts = [
      makeAttempt({ id: 'f1', itemId: a!, sessionId: f.session.id }),
      makeAttempt({ id: 'f2', itemId: b!, sessionId: f.session.id, grading: { kind: 'auto', raw: 0, correct: false } }),
    ]
    const before = useApp.getState().sessions[diagnostic.id]
    useApp.setState((s) => ({ attempts: [...s.attempts, ...attempts] }))
    finishSession(useApp.getState().sessions[f.session.id]!)
    const results = followUpResults(diagnostic.id, Object.values(useApp.getState().sessions), useApp.getState().attempts)
    expect(results.get(group.key)).toEqual([
      expect.objectContaining({ sessionId: f.session.id, status: 'submitted', answered: 2, correct: 1, asked: f.session.itemIds.length }),
    ])
    expect(useApp.getState().sessions[diagnostic.id]).toEqual(before)

    renderAt(`/session/${diagnostic.id}/report`)
    expect(await screen.findByRole('heading', { name: 'Follow-up checks' }, { timeout: 10_000 })).toBeVisible()
    expect(screen.getByText(/The diagnostic's own result above is unchanged/)).toBeVisible()
    expect(screen.getByText(new RegExp(`1 of 2 correct`))).toBeVisible()
  }, 30_000)
})
