/**
 * Start-up with metadata only, as the production app starts: progress pages render before any
 * item body is loaded, pages that need bodies load them first, and a failed load is shown with
 * a retry and changes nothing about progress.
 */
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bootstrap, ensureContent, getDerived, useApp } from '@/app/store'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { startDiagnostic, startExam, startPractice, startTestOut, startWeakness } from '@/features/session/create'
import { renderAt } from './harness'

async function bootMetaOnly(): Promise<void> {
  useApp.setState({ content: null, contentError: null, meta: null })
  await bootstrap({ adapter: new MemoryAdapter() })
  if (useApp.getState().status !== 'ready') throw new Error(`bootstrap failed: ${useApp.getState().error}`)
}

/** Counts full-content loads and can make them fail, around the real loader. */
const control = vi.hoisted(() => ({ calls: 0, fail: false }))
vi.mock('@/content/repository', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/content/repository')>()
  return {
    ...real,
    loadContent: () => {
      control.calls++
      return control.fail ? Promise.reject(new Error('chunk failed')) : real.loadContent()
    },
  }
})

beforeEach(() => {
  control.calls = 0
  control.fail = false
})

describe('start-up with metadata only', () => {
  it('shows the dashboard and progress without loading item bodies', async () => {
    await bootMetaOnly()
    expect(useApp.getState().content).toBeNull()
    expect(useApp.getState().meta?.questions.length).toBeGreaterThan(700)
    // Progress is complete from the metadata alone.
    expect(getDerived().catalog.length).toBe(useApp.getState().meta!.questions.length + useApp.getState().meta!.designs.length + useApp.getState().meta!.incidents.length + useApp.getState().meta!.exercises.length)
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    expect(control.calls).toBe(0)
  })

  it('loads the full content before showing a question, once for concurrent pages', async () => {
    await bootMetaOnly()
    renderAt('/question/kafka-delivery-001')
    expect(await screen.findByText('Loading the content…')).toBeVisible()
    const title = useApp.getState().meta!.questionById.get('kafka-delivery-001')!.title
    expect(await screen.findByRole('heading', { level: 1, name: title }, { timeout: 20_000 })).toBeVisible()
    await ensureContent()
    expect(control.calls).toBe(1)
  }, 30_000)

  it('shows a failed load with a retry, and the retry loads the page', async () => {
    await bootMetaOnly()
    control.fail = true
    const before = getDerived()
    renderAt('/lessons')
    expect(await screen.findByText('This content could not be loaded')).toBeVisible()
    // Progress is untouched by the failure.
    expect(getDerived()).toBe(before)
    control.fail = false
    screen.getByRole('button', { name: 'Try again' }).click()
    await waitFor(() => expect(useApp.getState().content).not.toBeNull(), { timeout: 20_000 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible()
  }, 30_000)

  it('starts every kind of session from the metadata, before the full content is in', async () => {
    await bootMetaOnly()
    const results = [
      startPractice({ module: 'kafka', count: 10, includeOpen: true }, 'immediate'),
      startDiagnostic(20),
      startExam({ count: 20 }),
      startWeakness(10),
      startTestOut(['consumer-groups-offsets']),
    ]
    for (const r of results) expect(r.ok, r.ok ? '' : r.reason).toBe(true)
    expect(useApp.getState().content).toBeNull()
  })
  it('opens a concept page with its lessons, primers, projects and tracks, without loading the whole curriculum (Part 9B.1)', async () => {
    await bootMetaOnly()
    const meta = useApp.getState().meta!
    const { loadSpecializations } = await import('@/content/repository')
    const tracks = await loadSpecializations()
    const inTrack = (id: string) => tracks.some((t) => [...t.foundations, ...t.stages.flatMap((st) => st.concepts), ...t.advanced].includes(id))
    const concept = meta.knowledge.find(
      (c) =>
        inTrack(c.id) &&
        c.resources.some((r) => r.kind === 'primer') &&
        meta.lessons.some((l) => l.objectives.some((o) => o.concept === c.id)) &&
        c.assessments.filter((a) => a.kind === 'question').length >= 2,
    )!
    renderAt(`/concepts/${concept.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: concept.title }, { timeout: 20_000 })).toBeVisible()
    const lesson = meta.lessons.find((l) => l.objectives.some((o) => o.concept === concept.id))!
    expect(screen.getAllByRole('link', { name: lesson.title })[0]).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Test out' })[0]).toBeVisible()
    const track = tracks.find((t) => [...t.foundations, ...t.stages.flatMap((st) => st.concepts), ...t.advanced].includes(concept.id))!
    expect(await screen.findByRole('link', { name: track.title })).toBeVisible()
    expect(control.calls).toBe(0)
    expect(useApp.getState().content).toBeNull()
  }, 30_000)
})
