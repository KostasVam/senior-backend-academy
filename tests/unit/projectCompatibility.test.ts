/**
 * Part 7E adds a project and extends the shared project tooling. Learner workspaces key their stage
 * progress, task ticks, recorded test results and interview notes by project, stage, task,
 * criterion and interview ids, and the archives a learner downloaded are named by version. The
 * fixture records every such id of the six projects as of v3.7.0, before Part 7E. Nothing here may
 * change them: every recorded id still exists, and revisions and archive versions are unchanged
 * (a changed `rev` shows the "outdated" callout; a new archive version breaks the old download link).
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { testContent } from '../helpers'

interface Snapshot {
  rev: number
  starter: string
  reference: string
  stages: Record<string, { tasks: string[]; acceptance: string[] }>
  acceptance: string[]
  incorrect: string[]
  interview: string[]
}

const before = JSON.parse(
  readFileSync(resolve(process.cwd(), 'tests/fixtures/projects/pre-7e-ids.json'), 'utf8'),
) as Record<string, Snapshot>

describe('Part 7E keeps every id a project workspace may refer to', async () => {
  const content = await testContent()

  it('records the six projects that existed before Part 7E', () => {
    expect(Object.keys(before).sort()).toEqual([
      'event-pipeline',
      'ferry-reservation',
      'lru-cache',
      'rate-limiter',
      'rest-api',
      'satellite-telemetry',
    ])
  })

  for (const [id, snap] of Object.entries(before)) {
    it(id, () => {
      const p = content.projectById.get(id)
      expect(p, 'a project is never removed').toBeDefined()
      if (!p) return
      expect(p.rev).toBe(snap.rev)
      expect(p.starter.version).toBe(snap.starter)
      expect(p.reference.version).toBe(snap.reference)
      const stages = new Map(p.stages.map((s) => [s.id, s]))
      for (const [stageId, stage] of Object.entries(snap.stages)) {
        const now = stages.get(stageId)
        expect(now, `stage ${stageId}`).toBeDefined()
        expect(now?.tasks.map((t) => t.id)).toEqual(stage.tasks)
        expect(now?.acceptance).toEqual(stage.acceptance)
      }
      expect(p.stages.length, 'no stage added: it would show "N-1 of N" to finished learners').toBe(Object.keys(snap.stages).length)
      expect(p.acceptance.map((a) => a.id)).toEqual(snap.acceptance)
      expect(p.incorrect.map((i) => i.id)).toEqual(snap.incorrect)
      expect(p.interview.map((i) => i.id)).toEqual(snap.interview)
    })
  }
})
