/**
 * "Continue learning" on the guided Home (docs/PART8_2_PLAN.md, section 5.2): the learner's own
 * unfinished, recent work, read from what is already stored. Not a recommender: it ranks nothing
 * by value, only by when the learner last touched it, and it never invents progress.
 */
import type { Attempt, DesignWorkspace, LearningEvent, ProjectWorkspace, SessionRecord, StudyMode } from '../types'

/** Work untouched for longer than this is not offered as "continue": it is still on its own page. */
export const RECENT_DAYS = 7
const RECENT_MS = RECENT_DAYS * 86_400_000

export interface ContinueItem {
  /** Unique among the results; equal to the route. */
  key: string
  title: string
  /** What kind of work it is, in the learner's words. */
  label: string
  route: string
  /** When the learner last worked on it. */
  at: number
  /** Only what is known, for example "3 of 10 answered" or "step 4 of 9". */
  progress?: string
}

interface LessonLike {
  id: string
  title: string
  segments: readonly { id: string; title: string }[]
  completion: { attempt: readonly string[] }
}

export interface ContinueSources {
  sessions: Readonly<Record<string, SessionRecord>>
  designs: Readonly<Record<string, DesignWorkspace>>
  projects: Readonly<Record<string, ProjectWorkspace>>
  events: readonly LearningEvent[]
  attempts: readonly Attempt[]
  lessonById: ReadonlyMap<string, LessonLike>
  designById: ReadonlyMap<string, { title: string }>
  incidentById: ReadonlyMap<string, { title: string }>
  projectById: ReadonlyMap<string, { title: string; stages: readonly { id: string; title: string }[] }>
}

const SESSION_LABEL: Record<StudyMode, string> = {
  diagnostic: 'Diagnostic',
  practice: 'Practice session',
  weakness: 'Review session',
  mock: 'Mock interview',
  exam: 'Exam',
  flashcards: 'Flashcards',
  lab: 'System design',
  incident: 'Incident run',
  code: 'Code exercise',
  'test-out': 'Test Out',
}

/** Modes whose items are questions answered on the session page. */
const QUESTION_MODES: ReadonlySet<StudyMode> = new Set(['diagnostic', 'practice', 'weakness', 'exam', 'test-out'])

/**
 * Where an active session is continued. Each player owns its sessions: incident runs, design
 * work, code exercises and mock interviews open in their own pages, never in the question
 * session page, which cannot render them.
 */
export function sessionRoute(session: Pick<SessionRecord, 'id' | 'mode' | 'itemIds'>): string {
  const item = session.itemIds[0]
  switch (session.mode) {
    case 'mock':
      return `/interviews/${session.id}`
    case 'incident':
      return item ? `/incidents/${encodeURIComponent(item)}?run=${encodeURIComponent(session.id)}` : '/incidents'
    case 'lab':
      return item ? `/lab/${encodeURIComponent(item)}` : '/lab'
    case 'code':
      return item ? `/code/${encodeURIComponent(item)}` : '/code'
    case 'flashcards':
      return '/flashcards'
    default:
      return `/session/${session.id}`
  }
}

function sessionItems(s: ContinueSources, t: number): ContinueItem[] {
  return Object.values(s.sessions)
    .filter((x) => x.status === 'active' && x.updatedAt >= t - RECENT_MS && x.updatedAt <= t)
    .map((x) => {
      const answered = Object.values(x.answers).filter((a) => a.response !== undefined).length
      const incident = x.mode === 'incident' && x.itemIds[0] ? s.incidentById.get(x.itemIds[0]) : undefined
      return {
        key: sessionRoute(x),
        title: incident?.title ?? x.title,
        label: SESSION_LABEL[x.mode],
        route: sessionRoute(x),
        at: x.updatedAt,
        ...(QUESTION_MODES.has(x.mode) && x.itemIds.length > 0
          ? { progress: `${answered} of ${x.itemIds.length} answered` }
          : {}),
      }
    })
}

function lessonItems(s: ContinueSources, t: number): ContinueItem[] {
  const last = new Map<string, number>()
  const touch = (id: string, at: number) => {
    if (at >= t - RECENT_MS && at <= t) last.set(id, Math.max(at, last.get(id) ?? 0))
  }
  for (const e of s.events) if (e.lessonId) touch(e.lessonId, e.at)
  for (const a of s.attempts) if (a.context?.lessonId) touch(a.context.lessonId, a.answeredAt)

  return [...last].flatMap(([id, at]) => {
    const lesson = s.lessonById.get(id)
    if (!lesson) return []
    // The same steps the lesson page counts as done: read, skipped or answered from the lesson.
    const done = new Set<string>()
    for (const e of s.events) {
      if (e.lessonId === id && e.segmentId && (e.type === 'segment-completed' || e.type === 'activity-skipped')) {
        done.add(e.segmentId)
      }
    }
    for (const a of s.attempts) if (a.context?.lessonId === id) done.add(a.context.segmentId)
    const steps = lesson.segments.filter((g) => done.has(g.id)).length
    const finished = lesson.completion.attempt.every((g) => done.has(g)) || steps >= lesson.segments.length
    if (finished) return []
    const next = lesson.segments.find((g) => !done.has(g.id))
    const route = `/lessons/${encodeURIComponent(id)}${next ? `?segment=${encodeURIComponent(next.id)}` : ''}`
    return [
      {
        key: route,
        title: lesson.title,
        label: 'Lesson',
        route,
        at,
        progress: `${steps} of ${lesson.segments.length} steps done`,
      },
    ]
  })
}

function designItems(s: ContinueSources, t: number): ContinueItem[] {
  return Object.values(s.designs).flatMap((w) => {
    const scenario = s.designById.get(w.scenarioId)
    if (!scenario || w.phase === 'revealed' || w.updatedAt < t - RECENT_MS || w.updatedAt > t) return []
    const route = `/lab/${encodeURIComponent(w.scenarioId)}`
    return [{ key: route, title: scenario.title, label: 'System design', route, at: w.updatedAt }]
  })
}

/** A stage the learner started and has not marked finished. Self-reported, like all project progress. */
const OPEN_STAGE = new Set(['in-progress', 'implementation-reported', 'self-review-recorded'])

function projectItems(s: ContinueSources, t: number): ContinueItem[] {
  return Object.values(s.projects).flatMap((w) => {
    const project = s.projectById.get(w.projectId)
    if (!project) return []
    const open = Object.entries(w.stages)
      .filter(([, st]) => OPEN_STAGE.has(st.status) && st.updatedAt >= t - RECENT_MS && st.updatedAt <= t)
      .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)[0]
    if (!open) return []
    const stage = project.stages.find((g) => g.id === open[0])
    const route = `/projects/${encodeURIComponent(w.projectId)}`
    return [
      {
        key: route,
        title: project.title,
        label: 'Project',
        route,
        at: open[1].updatedAt,
        ...(stage ? { progress: `Stage: ${stage.title}` } : {}),
      },
    ]
  })
}

/**
 * The learner's unfinished work from the last seven days, most recent first, one entry per page.
 * Empty when there is none; the Home then falls back to today's plan.
 */
export function unfinishedWork(s: ContinueSources, t: number): ContinueItem[] {
  const all = [...sessionItems(s, t), ...lessonItems(s, t), ...designItems(s, t), ...projectItems(s, t)].sort(
    (a, b) => b.at - a.at || a.key.localeCompare(b.key),
  )
  const seen = new Set<string>()
  // A design scenario has a workspace and may have a session: both open the same page.
  const byPage = (route: string) => route.split('?')[0]!
  return all.filter((i) => {
    const page = byPage(i.route)
    if (seen.has(page)) return false
    seen.add(page)
    return true
  })
}
