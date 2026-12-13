/**
 * Part 5.1 (P5.1.6): every golden export, from data version 1 to the current one, imports and
 * gives the same derived progress whether it is replayed against the start-up metadata or the
 * full content (P5.1.1), and keeps its raw history through an export and import round trip.
 */
import { describe, expect, it } from 'vitest'
import { metaOf } from '@/app/store'
import { DATA_VERSION } from '@/domain/persistence/adapter'
import { buildExport, parseImport } from '@/domain/persistence/exportImport'
import { derive } from '@/domain/replay'
import { testContent } from '../helpers'
import v1 from '../fixtures/exports/v1.json'
import v2 from '../fixtures/exports/v2.json'
import v3 from '../fixtures/exports/v3.json'
import v4 from '../fixtures/exports/v4.json'
import v5 from '../fixtures/exports/v5.json'
import v6 from '../fixtures/exports/v6.json'

const GOLDEN = { 1: v1, 2: v2, 3: v3, 4: v4, 5: v5, 6: v6 } as const

describe('golden exports after the start-up change', async () => {
  const content = await testContent()
  const meta = metaOf(content)

  it('covers every data version', () => {
    expect(Object.keys(GOLDEN).map(Number)).toEqual(Array.from({ length: DATA_VERSION }, (_, i) => i + 1))
  })

  it.each(Object.entries(GOLDEN))(
    'version %s derives the same progress from the metadata as from the full content',
    (_v, file) => {
      const { snapshot } = parseImport(JSON.stringify(file))
      expect(snapshot.attempts.length).toBeGreaterThan(0)
      const now = Math.max(...snapshot.attempts.map((a) => a.answeredAt)) + 3 * 86_400_000
      const interviewDate = snapshot.settings.interviewDate
      const fromFull = derive(content, snapshot.attempts, interviewDate, now)
      const fromMeta = derive(meta, snapshot.attempts, interviewDate, now)
      for (const key of [
        'catalog',
        'attempts',
        'history',
        'reviews',
        'mastery',
        'summary',
        'weaknesses',
        'conceptEvidence',
      ] as const) {
        expect(fromMeta[key], key).toEqual(fromFull[key])
      }
    },
  )

  it.each(Object.entries(GOLDEN))('version %s keeps its raw history through export and import', (_v, file) => {
    const first = parseImport(JSON.stringify(file)).snapshot
    const again = parseImport(JSON.stringify(buildExport(first, 'test', new Date('2026-12-08T00:00:00Z')))).snapshot
    // Every store: attempts and sessions (incident investigations included), learning events,
    // item state (bookmarks and notes), designs (Studio requirements and decision records),
    // stories and settings.
    expect(again).toEqual(first)
  })
})
