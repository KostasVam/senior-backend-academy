/**
 * Part 9B (P9B.4): item bodies load file by file. A page gets the bodies it asks for, from the
 * files that hold them; files load once, failures are retried once and then reported, and files
 * from another version of the Academy are refused rather than mixed with this one.
 */
import { describe, expect, it, vi } from 'vitest'
import { ContentVersionError, fileLoader, loadItems, loadSpecializations, versionAware } from '@/content/repository'
import { anotherBuildPublished } from '@/content/published'
import { bodyFiles } from '@/content/meta'
import bodies from 'virtual:content-bodies'
import { metaOf } from '@/app/store'
import { testContent } from '../helpers'

describe('the file loader', () => {
  it('loads each file once, also for concurrent callers', async () => {
    const loader = vi.fn(async () => ({ default: [1] }))
    const load = fileLoader({ './a.ts': loader })
    const [x, y] = await Promise.all([load('./a.ts'), load('./a.ts')])
    await load('./a.ts')
    expect(x).toBe(y)
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('retries a failed load once', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ default: 'ok' })
    expect(await fileLoader({ './a.ts': loader })('./a.ts')).toBe('ok')
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('reports a second failure, then tries again on the next call', async () => {
    const loader = vi.fn().mockRejectedValue(new Error('network'))
    const load = fileLoader({ './a.ts': loader })
    await expect(load('./a.ts')).rejects.toThrow('network')
    expect(loader).toHaveBeenCalledTimes(2)
    loader.mockResolvedValue({ default: 'later' })
    expect(await load('./a.ts')).toBe('later')
  })

  it('refuses a file this version does not have', async () => {
    await expect(fileLoader({})('./gone.ts')).rejects.toBeInstanceOf(ContentVersionError)
  })
})

describe('the body map', () => {
  it('is generated from the content as it is now', async () => {
    const content = await testContent()
    expect(bodies).toEqual(bodyFiles(content))
  })

  it('places every large item in a file', async () => {
    const content = await testContent()
    const missing = [
      ...content.questions.map((q) => `question:${q.id}`),
      ...content.designs.map((d) => `design:${d.id}`),
      ...content.incidents.map((i) => `incident:${i.id}`),
      ...content.exercises.map((e) => `exercise:${e.id}`),
      ...content.lessons.map((l) => `lesson:${l.id}`),
      ...content.projects.map((p) => `project:${p.id}`),
      ...content.primers.map((p) => `primer:${p.module}/${p.subtopic}`),
    ].filter((key) => bodies.of[key] === undefined)
    expect(missing).toEqual([])
  })
})

describe('loading items', () => {
  it('gives the full bodies of the items asked for, equal to the full load', async () => {
    const content = await testContent()
    const meta = metaOf(content)
    const q = content.questions[100]!
    const lesson = content.lessons[5]!
    const scoped = await loadItems(
      [
        { kind: 'question', id: q.id },
        { kind: 'lesson', id: lesson.id },
        { kind: 'design', id: content.designs[0]!.id },
        { kind: 'exercise', id: content.exercises[0]!.id },
        { kind: 'incident', id: content.incidents[0]!.id },
      ],
      meta,
    )
    expect(scoped.questionById.get(q.id)).toEqual(q)
    expect(scoped.lessonById.get(lesson.id)).toEqual(lesson)
    expect(scoped.designById.get(content.designs[0]!.id)).toEqual(content.designs[0])
    expect(scoped.exerciseById.get(content.exercises[0]!.id)).toEqual(content.exercises[0])
    expect(scoped.incidentById.get(content.incidents[0]!.id)).toEqual(content.incidents[0])
    // Small kinds are whole; large lists hold only what is loaded.
    expect(scoped.knowledge).toBe(meta.knowledge)
    expect(scoped.questions.length).toBeLessThan(content.questions.length)
  })

  it('ignores ids the metadata does not know, as a missing item is shown today', async () => {
    const content = await testContent()
    const scoped = await loadItems([{ kind: 'question', id: 'no-such-question' }], metaOf(content))
    expect(scoped.questionById.get('no-such-question')).toBeUndefined()
  })

  it('refuses bodies whose revision differs from this page’s index', async () => {
    const content = await testContent()
    const q = content.questions[0]!
    const meta = metaOf(content)
    const stale = { ...meta, questionById: new Map(meta.questionById).set(q.id, { ...meta.questionById.get(q.id)!, rev: q.rev + 1 }) }
    await expect(loadItems([{ kind: 'question', id: q.id }], stale)).rejects.toBeInstanceOf(ContentVersionError)
  })

  it('refuses a project body whose revision differs too', async () => {
    const content = await testContent()
    const p = content.projects[0]!
    const meta = metaOf(content)
    const stale = { ...meta, projectById: new Map(meta.projectById).set(p.id, { ...meta.projectById.get(p.id)!, rev: p.rev + 1 }) }
    await expect(loadItems([{ kind: 'project', id: p.id }], stale)).rejects.toBeInstanceOf(ContentVersionError)
  })

  it('loads the specialization tracks on their own', async () => {
    const content = await testContent()
    expect(await loadSpecializations()).toEqual(content.specializations)
  })

})

describe('a failed load after a new version was published (Part 9B.1)', () => {
  it('is reported as an update when the site serves another build, and as a failure otherwise', async () => {
    const failing = () => Promise.reject(new Error('Failed to fetch dynamically imported module'))
    await expect(versionAware(failing(), async () => true)).rejects.toBeInstanceOf(ContentVersionError)
    await expect(versionAware(failing(), async () => false)).rejects.toThrow('Failed to fetch')
    await expect(versionAware(Promise.resolve(1), async () => true)).resolves.toBe(1)
  })

  it('asks the site once, and says yes only when its page names another entry script', async () => {
    const script = document.createElement('script')
    script.type = 'module'
    script.src = '/academy/assets/index-old111.js'
    document.head.append(script)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    try {
      fetchMock.mockResolvedValueOnce(new Response('<script type="module" crossorigin src="/academy/assets/index-new222.js"></script>'))
      expect(await anotherBuildPublished()).toBe(true)
      fetchMock.mockResolvedValueOnce(new Response('<script type="module" crossorigin src="/academy/assets/index-old111.js"></script>'))
      expect(await anotherBuildPublished()).toBe(false)
      fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }))
      expect(await anotherBuildPublished()).toBe(false)
      fetchMock.mockRejectedValueOnce(new TypeError('offline'))
      expect(await anotherBuildPublished()).toBe(false)
      // A page that is not the app (a captive portal, an error page) is not taken for a new version.
      fetchMock.mockResolvedValueOnce(new Response('<html><body>Sign in to the network</body></html>'))
      expect(await anotherBuildPublished()).toBe(false)
      expect(fetchMock).toHaveBeenCalledTimes(5)
      expect(fetchMock.mock.calls[0]![1]).toMatchObject({ cache: 'no-store' })
    } finally {
      vi.unstubAllGlobals()
      script.remove()
    }
  })

  it('compares relative sources as the build writes them, under a path as on GitHub Pages (Part 9B.1 review)', async () => {
    window.history.replaceState(null, '', '/academy/#/concepts/hash-table')
    const script = document.createElement('script')
    script.type = 'module'
    script.setAttribute('src', './assets/main-old111.js')
    document.head.append(script)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    try {
      fetchMock.mockResolvedValueOnce(new Response('<script type="module" crossorigin src="./assets/main-old111.js"></script>'))
      expect(await anotherBuildPublished()).toBe(false)
      fetchMock.mockResolvedValueOnce(new Response('<script type="module" crossorigin src="./assets/main-new222.js"></script>'))
      expect(await anotherBuildPublished()).toBe(true)
      expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/academy\/$/)
    } finally {
      vi.unstubAllGlobals()
      script.remove()
      window.history.replaceState(null, '', '/')
    }
  })
})
