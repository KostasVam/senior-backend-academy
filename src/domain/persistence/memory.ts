import { DEFAULT_SETTINGS, type Attempt, type DesignWorkspace, type ItemState, type LearningEvent, type ProjectWorkspace, type SessionRecord, type Settings, type Story } from '@/domain/types'
import { DATA_VERSION, type PersistenceAdapter, type Snapshot } from './adapter'

/** Keeps everything in memory. Used in tests and as a fallback when IndexedDB is unavailable. */
export class MemoryAdapter implements PersistenceAdapter {
  readonly kind = 'memory' as const
  private attempts = new Map<string, Attempt>()
  private sessions = new Map<string, SessionRecord>()
  private itemState = new Map<string, ItemState>()
  private designs = new Map<string, DesignWorkspace>()
  private projects = new Map<string, ProjectWorkspace>()
  private stories: Story[] = []
  private events = new Map<string, LearningEvent>()
  private settings: Settings = { ...DEFAULT_SETTINGS }
  private dataVersion = DATA_VERSION
  backups: unknown[] = []

  constructor(initial?: Partial<Snapshot>) {
    if (initial) this.assign({ dataVersion: DATA_VERSION, attempts: [], sessions: [], itemState: [], designs: [], stories: [], events: [], projects: [], settings: { ...DEFAULT_SETTINGS }, ...initial })
  }

  private assign(snapshot: Snapshot) {
    this.dataVersion = snapshot.dataVersion
    this.attempts = new Map(snapshot.attempts.map((a) => [a.id, a]))
    this.sessions = new Map(snapshot.sessions.map((s) => [s.id, s]))
    this.itemState = new Map(snapshot.itemState.map((s) => [s.itemId, s]))
    this.designs = new Map(snapshot.designs.map((d) => [d.id, d]))
    this.stories = [...snapshot.stories]
    this.events = new Map((snapshot.events ?? []).map((e) => [e.id, e]))
    this.projects = new Map((snapshot.projects ?? []).map((p) => [p.id, p]))
    this.settings = { ...snapshot.settings }
  }

  async load(): Promise<Snapshot> {
    return structuredClone({
      dataVersion: this.dataVersion,
      attempts: [...this.attempts.values()],
      sessions: [...this.sessions.values()],
      itemState: [...this.itemState.values()],
      designs: [...this.designs.values()],
      stories: this.stories,
      events: [...this.events.values()],
      projects: [...this.projects.values()],
      settings: this.settings,
    })
  }
  async putAttempts(attempts: readonly Attempt[]) {
    for (const a of attempts) this.attempts.set(a.id, structuredClone(a))
  }
  async putEvents(events: readonly LearningEvent[]) {
    for (const e of events) this.events.set(e.id, structuredClone(e))
  }
  async putSession(session: SessionRecord) {
    this.sessions.set(session.id, structuredClone(session))
  }
  async deleteSession(id: string) {
    this.sessions.delete(id)
  }
  async putItemState(state: ItemState) {
    this.itemState.set(state.itemId, structuredClone(state))
  }
  async putDesign(workspace: DesignWorkspace) {
    this.designs.set(workspace.id, structuredClone(workspace))
  }
  async deleteDesign(id: string) {
    this.designs.delete(id)
  }
  async putProject(workspace: ProjectWorkspace) {
    this.projects.set(workspace.id, structuredClone(workspace))
  }
  async deleteProject(id: string) {
    this.projects.delete(id)
  }
  async putStories(stories: readonly Story[]) {
    this.stories = structuredClone([...stories])
  }
  async putSettings(settings: Settings) {
    this.settings = structuredClone(settings)
  }
  async replaceAll(snapshot: Snapshot) {
    this.assign(structuredClone(snapshot))
  }
  async backup(raw: unknown) {
    this.backups = [...this.backups, structuredClone(raw)].slice(-2)
  }
}
