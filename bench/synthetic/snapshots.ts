/**
 * Part 9B.1: seeded synthetic learner snapshots for storage and sync measurements.
 *
 * Unlike bench/synthetic/learners.ts (which feeds the learning engine and leaves `response` empty),
 * these are whole persisted snapshots as a device holds them: attempts with real response shapes for
 * every interaction, recall and open answers in words, code submissions, incident runs, the session
 * records that carry each answer a second time, lesson events, notes, design workspaces, projects,
 * stories and an adopted study plan. Text is sampled from the words of the real curriculum and code
 * from the real exercises with changes, so that the data does not compress better than a learner's
 * would because it repeats one string. Generated, never copied: no private learner data is used.
 */
import type { RawContent } from '@/content/repository'
import type { Question } from '@/domain/content/schema'
import { DATA_VERSION, type Snapshot } from '@/domain/persistence/adapter'
import {
  DEFAULT_SETTINGS,
  type Attempt,
  type Confidence,
  type DesignWorkspace,
  type DraftAnswer,
  type ItemState,
  type LearningEvent,
  type SessionRecord,
  type StudyMode,
} from '@/domain/types'
import { rng, seedOf, type Rng } from './rng'

/** How the history is made up. Each changes the mix of item kinds and the amount of text. */
export const STORAGE_MIXES = ['mcq', 'mixed', 'retries', 'code', 'incident', 'freetext', 'workspace'] as const
export type StorageMix = (typeof STORAGE_MIXES)[number]

interface Mix {
  /** Shares of attempts by kind; the rest are questions. */
  exercise: number
  incident: number
  design: number
  /** Among questions: open answers, and recall-first questions with an answer in words. */
  open: number
  recall: number
  /** Only choice questions (single, multi, boolean) when true. */
  choiceOnly: boolean
  hints: number
  revealed: number
  /** Share of answers on an item answered before. */
  repeat: number
  /** Design workspaces, projects and stories kept (they are edited, not appended). */
  workspaces: number
  notes: number
}

const MIXES: Record<StorageMix, Mix> = {
  mcq: { exercise: 0, incident: 0, design: 0, open: 0, recall: 0.03, choiceOnly: true, hints: 0.05, revealed: 0.01, repeat: 0.3, workspaces: 0, notes: 20 },
  mixed: { exercise: 0.03, incident: 0.01, design: 0.002, open: 0.05, recall: 0.2, choiceOnly: false, hints: 0.08, revealed: 0.02, repeat: 0.35, workspaces: 6, notes: 120 },
  retries: { exercise: 0.05, incident: 0.01, design: 0.002, open: 0.03, recall: 0.15, choiceOnly: false, hints: 0.35, revealed: 0.1, repeat: 0.85, workspaces: 4, notes: 60 },
  code: { exercise: 0.3, incident: 0.02, design: 0.002, open: 0.03, recall: 0.1, choiceOnly: false, hints: 0.15, revealed: 0.05, repeat: 0.4, workspaces: 4, notes: 80 },
  incident: { exercise: 0.03, incident: 0.15, design: 0.005, open: 0.05, recall: 0.15, choiceOnly: false, hints: 0.1, revealed: 0.03, repeat: 0.35, workspaces: 6, notes: 80 },
  freetext: { exercise: 0.03, incident: 0.02, design: 0.005, open: 0.3, recall: 0.4, choiceOnly: false, hints: 0.05, revealed: 0.02, repeat: 0.3, workspaces: 8, notes: 400 },
  workspace: { exercise: 0.05, incident: 0.03, design: 0.01, open: 0.08, recall: 0.2, choiceOnly: false, hints: 0.08, revealed: 0.02, repeat: 0.35, workspaces: 20, notes: 600 },
}

const DAY = 86_400_000
const CONF: Confidence[] = ['knew', 'knew', 'uncertain', 'guessed', 'did-not-know']
const MODES: StudyMode[] = ['practice', 'practice', 'practice', 'weakness', 'mock', 'flashcards', 'exam']

/** Words of the real curriculum, kept with their frequencies so sampled text follows them. */
function vocabulary(raw: RawContent): string[] {
  const words: string[] = []
  const walk = (v: unknown, depth: number) => {
    if (words.length > 400_000 || depth > 8) return
    if (typeof v === 'string') {
      for (const w of v.match(/[A-Za-z][a-z'-]{1,15}/g) ?? []) words.push(w.toLowerCase())
    } else if (Array.isArray(v)) for (const x of v) walk(x, depth + 1)
    else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1)
  }
  walk(raw.questions, 0)
  walk(raw.lessons, 0)
  return words
}

function uuid(r: Rng): string {
  const h = () => Math.floor(r.next() * 0x10000).toString(16).padStart(4, '0')
  return `${h()}${h()}-${h()}-4${h().slice(1)}-${(8 + r.int(4)).toString(16)}${h().slice(1)}-${h()}${h()}${h()}`
}

export interface SnapshotParts {
  snapshot: Snapshot
  /** What the history holds, for the report. */
  counts: Record<string, number>
}

/**
 * A snapshot with `n` attempts ending before `now`. The same (raw, mix, n, now, seed) always gives
 * the same snapshot.
 */
export function syntheticSnapshot(raw: RawContent, mix: StorageMix, n: number, now: number, seed = seedOf(`snapshot:${mix}`)): SnapshotParts {
  const m = MIXES[mix]
  const r = rng(seed)
  const vocab = vocabulary(raw)
  const sentence = (min: number, max: number) => {
    const len = min + r.int(max - min + 1)
    const ws: string[] = []
    for (let i = 0; i < len; i++) ws.push(vocab[r.int(vocab.length)]!)
    const s = ws.join(' ')
    return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`
  }
  const words = (min: number, max: number) => {
    const target = min + r.int(max - min + 1)
    const out: string[] = []
    let count = 0
    while (count < target) {
      const s = sentence(6, 18)
      out.push(s)
      count += s.split(' ').length
    }
    return out.join(' ')
  }
  const code = () => {
    const ex = r.pick(raw.exercises)
    const lines = (r.chance(0.5) ? ex.solution : ex.starter || ex.solution).split('\n')
    const out: string[] = []
    for (const line of lines) {
      if (r.chance(0.08)) continue
      out.push(r.chance(0.15) ? line.replace(/\b([a-z][A-Za-z]{2,})\b/, vocab[r.int(vocab.length)]!) : line)
      if (r.chance(0.06)) out.push(`    // ${sentence(4, 10)}`)
    }
    return out.join('\n')
  }

  const questions = (m.choiceOnly ? raw.questions.filter((q) => ['single', 'multi', 'boolean'].includes(q.interaction)) : raw.questions).filter((q) => q.interaction !== 'open')
  const opens = raw.questions.filter((q) => q.interaction === 'open')
  const choice = raw.questions.filter((q) => q.interaction === 'single' || q.interaction === 'multi')

  const response = (q: Question): unknown => {
    switch (q.interaction) {
      case 'single':
        return { interaction: 'single', choice: r.chance(0.7) ? q.answer : r.pick(q.options).id }
      case 'multi':
        return { interaction: 'multi', choices: q.options.filter(() => r.chance(0.4)).map((o) => o.id) }
      case 'boolean':
        return { interaction: 'boolean', value: r.chance(0.5) }
      case 'fill-blanks':
        return { interaction: 'fill-blanks', values: Object.fromEntries(q.blanks.map((b) => [b.id, r.pick(b.options).id])) }
      case 'matching':
        return { interaction: 'matching', pairs: Object.fromEntries(q.left.map((l) => [l.id, r.pick(q.right).id])) }
      case 'ordering':
        return { interaction: 'ordering', order: [...q.items].sort(() => r.next() - 0.5).map((i) => i.id) }
      case 'line-select':
        return { interaction: 'line-select', lines: [1 + r.int(12), 1 + r.int(12)] }
      case 'numeric':
        return { interaction: 'numeric', value: Math.round(q.expected * (0.5 + r.next())) }
      case 'open': {
        const rubric = Object.fromEntries(q.rubric.map((_, i) => [String(i), r.chance(0.6)]))
        return { interaction: 'open', text: words(60, 380), rubric }
      }
    }
  }

  const attempts: Attempt[] = []
  const sessions: SessionRecord[] = []
  const events: LearningEvent[] = []
  const answered: string[] = []
  const end = now - DAY
  const span = Math.max(30, Math.ceil(n / 40))
  let t = end - span * DAY
  const step = (span * DAY) / n

  let session: SessionRecord | undefined
  const closeSession = () => {
    if (!session) return
    session.status = r.chance(0.92) ? 'submitted' : 'abandoned'
    session.submittedAt = session.updatedAt
    sessions.push(session)
    session = undefined
  }

  for (let i = 0; i < n; i++) {
    t += step * (0.5 + r.next())
    const kindRoll = r.next()
    const kind = kindRoll < m.exercise ? 'exercise' : kindRoll < m.exercise + m.incident ? 'incident' : kindRoll < m.exercise + m.incident + m.design ? 'design' : 'question'
    const base = {
      id: uuid(r),
      startedAt: Math.round(t - 30_000 - r.int(240_000)),
      answeredAt: Math.round(t),
      feedbackAt: Math.round(t + r.int(4_000)),
      activeMs: 5_000 + r.int(300_000),
      hintsUsed: r.chance(m.hints) ? 1 + r.int(3) : 0,
      revealed: r.chance(m.revealed),
      confidence: r.pick(CONF),
    }
    if (kind === 'exercise') {
      const ex = r.pick(raw.exercises)
      const solved = r.chance(0.7)
      attempts.push({
        ...base,
        itemId: ex.id,
        itemKind: 'exercise',
        itemRev: ex.rev,
        module: ex.module,
        subtopic: ex.subtopic,
        difficulty: ex.difficulty,
        sessionId: `code-${ex.id}`,
        mode: 'code',
        response: { code: code(), failedSubmits: r.int(4) },
        grading: { kind: 'auto', raw: solved ? 1 : 0, correct: solved },
      })
      continue
    }
    if (kind === 'incident') {
      const sc = r.pick(raw.incidents)
      const sessionId = uuid(r)
      const steps = Array.from({ length: 4 + r.int(10) }, () => ({ action: `act-${r.int(30)}`, at: Math.round(t - r.int(600_000)) }))
      attempts.push({
        ...base,
        itemId: sc.id,
        itemKind: 'incident',
        itemRev: sc.rev,
        module: sc.module,
        subtopic: sc.subtopic,
        difficulty: sc.difficulty,
        sessionId,
        mode: 'incident',
        response: {
          steps,
          hypothesisId: `h-${r.int(6)}`,
          mitigationIds: [`m-${r.int(5)}`],
          fixIds: [`f-${r.int(5)}`],
          hypothesisText: words(15, 60),
          notebook: Array.from({ length: 1 + r.int(5) }, () => ({ kind: 'note', text: sentence(5, 25) })),
          recovered: r.chance(0.7),
          rootCauseGone: r.chance(0.6),
          startersShown: r.chance(0.2),
        },
        grading: { kind: 'blended', raw: r.next(), correct: r.chance(0.5) },
      })
      sessions.push({
        id: sessionId,
        mode: 'incident',
        status: 'submitted',
        seed: uuid(r),
        title: sc.title,
        config: { feedback: 'immediate', shuffleOptions: false, hintsAllowed: true, summary: `Incident: ${sc.title}`, params: { scenarioId: sc.id } },
        itemIds: [sc.id],
        cursor: 0,
        answers: {},
        state: { steps, notebook: [{ kind: 'note', text: words(20, 80) }], leadership: { currentState: sentence(5, 15), nextUpdate: sentence(5, 15) } },
        startedAt: base.startedAt,
        submittedAt: base.answeredAt,
        updatedAt: base.answeredAt,
      })
      continue
    }
    if (kind === 'design') {
      const sc = r.pick(raw.designs)
      attempts.push({
        ...base,
        itemId: sc.id,
        itemKind: 'design',
        itemRev: sc.rev,
        module: 'system-design',
        subtopic: 'full-designs',
        difficulty: sc.difficulty,
        sessionId: `lab:${sc.id}`,
        mode: 'lab',
        response: { capacityAnswers: { qps: r.int(100_000), storage: r.int(10_000) }, checklist: { a: true, b: false }, overriddenChecks: [], rubricTicked: r.int(10), rubricTotal: 10, studioMode: 'guided', judgment: { assessor: 'self', ticked: r.int(10), total: 10 }, decisions: r.int(8) },
        grading: { kind: 'self', raw: r.next(), correct: false },
      })
      continue
    }
    // A question, in a session of about a dozen.
    if (!session || Object.keys(session.answers).length >= 8 + r.int(10)) {
      closeSession()
      const mode = r.pick(MODES)
      session = {
        id: uuid(r),
        mode,
        status: 'active',
        seed: uuid(r),
        title: `${mode} session`,
        config: { feedback: mode === 'exam' ? 'delayed' : 'immediate', shuffleOptions: true, hintsAllowed: mode !== 'exam', summary: sentence(4, 10), params: { count: 12 } },
        itemIds: [],
        cursor: 0,
        answers: {},
        startedAt: base.startedAt,
        updatedAt: base.answeredAt,
      }
    }
    const repeat = answered.length > 0 && r.chance(m.repeat)
    const isOpen = !m.choiceOnly && r.chance(m.open) && opens.length > 0
    const q: Question = isOpen ? r.pick(opens) : repeat ? (raw.questions.find((x) => x.id === r.pick(answered)) ?? r.pick(questions)) : r.pick(questions)
    const recall = q.interaction !== 'open' && choice.some((c) => c.id === q.id) && r.chance(m.recall)
    const res = response(q)
    const correct = r.chance(0.7)
    const attempt: Attempt = {
      ...base,
      itemId: q.id,
      itemKind: 'question',
      itemRev: q.rev,
      module: q.module,
      subtopic: q.subtopic,
      difficulty: q.difficulty,
      sessionId: session.id,
      mode: session.mode,
      response: res,
      grading: q.interaction === 'open' ? { kind: 'self', raw: r.next(), correct: false } : { kind: 'auto', raw: correct ? 1 : 0, correct },
    }
    if (r.chance(0.1)) attempt.context = { lessonId: `lesson-${r.int(200)}`, segmentId: `s${r.int(9)}`, stage: r.pick(['guided', 'recall', 'application', 'transfer'] as const) }
    if (recall) {
      const dontKnow = r.chance(0.15)
      attempt.recall = { text: dontKnow ? '' : words(8, 70), dontKnow, at: base.answeredAt - 1_000 }
      if (r.chance(0.6)) attempt.recall.selfRating = r.pick([0, 0.5, 1] as const)
    }
    attempts.push(attempt)
    answered.push(q.id)
    const draft: DraftAnswer = { response: res as NonNullable<DraftAnswer['response']>, confidence: base.confidence, hintsUsed: base.hintsUsed, startedAt: base.startedAt, answeredAt: base.answeredAt, activeMs: base.activeMs, attemptId: attempt.id }
    if (attempt.recall) draft.recall = attempt.recall
    session.answers[q.id] = draft
    session.itemIds.push(q.id)
    session.cursor = session.itemIds.length
    session.updatedAt = base.feedbackAt
    if (attempt.context || r.chance(0.08))
      events.push({ id: uuid(r), type: r.pick(['segment-completed', 'lesson-started', 'recall-attempted', 'example-viewed'] as const), at: base.feedbackAt, lessonId: attempt.context?.lessonId ?? `lesson-${r.int(200)}`, segmentId: attempt.context?.segmentId ?? `s${r.int(9)}` } as LearningEvent)
  }
  // The last session is still open on the device.
  if (session) sessions.push(session)

  const itemState: ItemState[] = raw.questions.slice(0, Math.min(raw.questions.length, m.notes + 200)).map((q, i) => {
    const s: ItemState = { itemId: q.id, bookmarked: i % 3 === 0, updatedAt: end - r.int(span) * DAY }
    if (i < m.notes) s.note = words(5, 80)
    return s
  })
  const designs: DesignWorkspace[] = raw.designs.slice(0, m.workspaces).map((sc) => ({
    id: uuid(r),
    scenarioId: sc.id,
    scenarioRev: sc.rev,
    phase: 'revealed',
    sectionAnswers: { requirements: words(80, 250), apis: words(60, 200), dataModel: words(80, 250), architecture: words(150, 400), scaling: words(80, 250), failures: words(80, 250) },
    capacityAnswers: { qps: r.int(100_000), storage: r.int(10_000) },
    capacityLocked: ['qps'],
    graph: {
      nodes: Array.from({ length: 6 + r.int(10) }, (_, k) => ({ id: `n${k}`, kind: 'service', label: sentence(1, 3), pos: [r.int(800), r.int(600)] as [number, number] })),
      edges: Array.from({ length: 6 + r.int(12) }, (_, k) => ({ id: `e${k}`, from: `n${r.int(6)}`, to: `n${r.int(6)}`, kind: 'sync', label: sentence(1, 3) })),
    },
    injections: {},
    overriddenChecks: [],
    selfAssessment: { a: true, b: false, c: true },
    startedAt: end - 40 * DAY,
    updatedAt: end - r.int(30) * DAY,
  })) as DesignWorkspace[]

  const snapshot: Snapshot = {
    dataVersion: DATA_VERSION,
    attempts,
    sessions,
    itemState,
    designs,
    stories: [],
    events,
    projects: [],
    settings: { ...DEFAULT_SETTINGS },
  }
  return {
    snapshot,
    counts: {
      attempts: attempts.length,
      sessions: sessions.length,
      events: events.length,
      notes: itemState.filter((s) => s.note).length,
      designs: designs.length,
      exercises: attempts.filter((a) => a.itemKind === 'exercise').length,
      incidents: attempts.filter((a) => a.itemKind === 'incident').length,
      recall: attempts.filter((a) => a.recall).length,
    },
  }
}
