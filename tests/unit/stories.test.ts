import { describe, expect, it } from 'vitest'
import { storyPrompt } from '@/domain/aiPrompt'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import { buildExport, mergeSnapshots, parseImport } from '@/domain/persistence/exportImport'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { analyseStory, emptyStory, STORY_THEMES, uncoveredThemes } from '@/domain/stories'
import { DEFAULT_SETTINGS, type Story } from '@/domain/types'
import { T0 } from '../helpers'

const repeat = (word: string, n: number) => Array.from({ length: n }, () => word).join(' ')
const story = (patch: Partial<Story> = {}): Story => ({
  ...emptyStory('s-1', T0),
  title: 'Ledger migration',
  themes: ['legacy', 'technical-decision'],
  situation: repeat('context', 30),
  task: repeat('goal', 20),
  action: `I ${repeat('did', 180)}`,
  result: `Errors fell by 40 percent ${repeat('and', 30)}`,
  reflection: 'Next time I would migrate the read path first and keep the old writer for a week.',
  ...patch,
})
const snapshot = (stories: Story[]): Snapshot => ({ dataVersion: DATA_VERSION, attempts: [], sessions: [], itemState: [], designs: [], stories, events: [], projects: [], settings: { ...DEFAULT_SETTINGS } })

describe('story analysis', () => {
  it('passes every check for a balanced story', () => {
    const a = analyseStory(story())
    expect(a.checks.filter((c) => !c.ok)).toEqual([])
    expect(a.speakingSeconds).toBeGreaterThanOrEqual(90)
    expect(Math.round((a.share.situation + a.share.task + a.share.action + a.share.result) * 100)).toBe(100)
  })

  it('flags a story that is mostly context, says "we" and has no measure', () => {
    const a = analyseStory(story({ situation: repeat('context', 200), action: `We ${repeat('did', 60)}`, result: 'It went well', reflection: '' }))
    const failed = a.checks.filter((c) => !c.ok).map((c) => c.id)
    expect(failed).toEqual(expect.arrayContaining(['action-share', 'context-share', 'first-person', 'measurable', 'reflection']))
  })

  it('reports an empty story without dividing by zero', () => {
    const a = analyseStory(emptyStory('s-2', T0))
    expect(a).toMatchObject({ words: 0, speakingSeconds: 0, share: { situation: 0, task: 0, action: 0, result: 0 } })
    expect(a.checks.every((c) => !c.ok)).toBe(true)
  })

  it('lists the themes that no story covers', () => {
    expect(uncoveredThemes([])).toHaveLength(STORY_THEMES.length)
    const gaps = uncoveredThemes([story()]).map((t) => t.id)
    expect(gaps).not.toContain('legacy')
    expect(gaps).toContain('conflict')
  })

  it('builds a review request with the story and the question asked', () => {
    const text = storyPrompt(story(), ['Legacy systems and migrations'], 'Tell me about a migration you led.')
    expect(text).toContain('## Question\nTell me about a migration you led.')
    expect(text).toContain('### Action\nI did')
    expect(text).toContain('## My story: Ledger migration')
  })
})

describe('stories in storage and progress files', () => {
  it('survive an export and import', () => {
    const file = buildExport(snapshot([story()]), '1.0.0', new Date(T0))
    const preview = parseImport(JSON.stringify(file))
    expect(preview.counts.stories).toBe(1)
    expect(preview.snapshot.stories[0]).toEqual(story())
  })

  it('read a file written before the story bank existed as having no stories', () => {
    const { stories: _none, ...old } = snapshot([])
    const file = { ...buildExport(snapshot([]), '1.0.0', new Date(T0)), data: { attempts: old.attempts, sessions: old.sessions, itemState: old.itemState, designs: old.designs, settings: old.settings } }
    expect(parseImport(JSON.stringify(file)).snapshot.stories).toEqual([])
  })

  it('keep the most recently edited copy on merge', () => {
    const older = story({ title: 'Old title', updatedAt: T0 })
    const newer = story({ title: 'New title', updatedAt: T0 + 1000 })
    expect(mergeSnapshots(snapshot([older]), snapshot([newer])).stories[0]!.title).toBe('New title')
    expect(mergeSnapshots(snapshot([newer]), snapshot([older])).stories[0]!.title).toBe('New title')
    expect(mergeSnapshots(snapshot([older]), snapshot([story({ id: 's-9' })])).stories).toHaveLength(2)
  })

  it('are written and replaced by the adapter', async () => {
    const adapter = new MemoryAdapter()
    await adapter.putStories([story()])
    expect((await adapter.load()).stories).toHaveLength(1)
    await adapter.replaceAll(snapshot([]))
    expect((await adapter.load()).stories).toEqual([])
  })
})
