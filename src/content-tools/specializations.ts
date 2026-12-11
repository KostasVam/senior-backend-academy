/**
 * Validation for specializations (src/content/specializations): every concept, resource,
 * subtopic, project and goal named must exist; every core concept must be assessable by
 * questions the registry already maps to it, since a specialization adds no questions of its
 * own; a track names projects and a capstone; and its goal should cover its core concepts, so
 * that the daily plan works on what the track teaches.
 */
import { GOALS } from '@/content/goals'
import { CURRICULUM, subtopicKey } from '@/content/curriculum'
import type { RawContent } from '@/content/repository'
import type { QuestionMeta } from '@/content/meta'
import { inGoalScope } from '@/domain/content/goal'
import { coreConcepts, SpecializationSchema, type Specialization } from '@/domain/content/specialization'
import type { PathStepKind } from '@/domain/content/explorer'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

/** Fewer mapped questions than this and Test Out cannot check a concept on more than one item. */
export const MIN_MAPPED_QUESTIONS = 2

export function validateSpecializations(raw: RawContent, add: (f: Finding) => void): Specialization[] {
  const out: Specialization[] = []
  raw.specializations.forEach((item, i) => {
    const where = `specialization:${(item as { id?: string })?.id ?? `#${i}`}`
    const parsed = SpecializationSchema.safeParse(item)
    if (parsed.success) out.push(parsed.data)
    else
      for (const issue of parsed.error.issues)
        add({ level: 'error', where, message: `schema: ${issue.path.map(String).join('.')} ${issue.message}` })
  })
  const concepts = new Map(raw.knowledge.map((c) => [c.id, c]))
  const subtopics = new Set(CURRICULUM.flatMap((m) => m.subtopics.map((s) => subtopicKey(m.id, s.id))))
  const questions = new Map(raw.questions.map((q) => [q.id, q as unknown as QuestionMeta]))
  const questionIds = new Set(raw.questions.map((q) => q.id))
  const projects = new Map(raw.projects.map((p) => [p.id, p]))
  const projectRef = (ref: string) => {
    const [pid, sid] = ref.split('/')
    const p = projects.get(pid ?? '')
    return Boolean(p) && (!sid || p!.stages.some((s) => s.id === sid))
  }
  const exists: Record<PathStepKind, (id: string) => boolean> = {
    concept: (id) => concepts.has(id),
    lesson: (id) => raw.lessons.some((l) => l.id === id),
    comparison: (id) => raw.comparisons.some((c) => c.id === id),
    visualizer: (id) => raw.visualizers.some((v) => v.id === id),
    question: (id) => questionIds.has(id),
    exercise: (id) => raw.exercises.some((e) => e.id === id),
    design: (id) => raw.designs.some((d) => d.id === id),
    incident: (id) => raw.incidents.some((x) => x.id === id),
    project: projectRef,
  }
  const seen = new Set<string>()
  for (const s of out) {
    const where = `specialization:${s.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    const warning = (message: string) => add({ level: 'warning', where, message })
    if (seen.has(s.id)) error('duplicate id')
    seen.add(s.id)

    const core = coreConcepts(s)
    for (const id of [...s.foundations, ...core, ...s.advanced]) if (!concepts.has(id)) error(`unknown concept "${id}"`)
    const stageIds = new Set<string>()
    for (const st of s.stages) {
      if (stageIds.has(st.id)) error(`stage "${st.id}" is listed twice`)
      stageIds.add(st.id)
      const steps = new Set<string>()
      for (const step of st.steps) {
        const key = `${step.kind}:${step.ref}`
        if (steps.has(key)) error(`stage "${st.id}": step ${key} appears twice`)
        steps.add(key)
        if (!exists[step.kind](step.ref)) error(`stage "${st.id}": unknown ${step.kind} "${step.ref}"`)
      }
      for (const key of st.practice) if (!subtopics.has(key)) error(`stage "${st.id}": unknown subtopic "${key}"`)
    }
    // A project stage builds on the stages it depends on: those come earlier in the track, or
    // the step says so ("After the earlier stages of this project ...").
    const before = new Set<string>()
    for (const step of s.stages.flatMap((st) => st.steps)) {
      if (step.kind !== 'project') continue
      const [pid, sid] = step.ref.split('/')
      if (pid && !sid) for (const ps of projects.get(pid)?.stages ?? []) before.add(`${pid}/${ps.id}`)
      if (!pid || !sid) continue
      const deps = projects.get(pid)?.stages.find((x) => x.id === sid)?.dependsOn ?? []
      const missing = deps.filter((d) => !before.has(`${pid}/${d}`))
      if (missing.length && !/^After\b/.test(step.why))
        warning(`step project:${step.ref} comes before the stages it depends on (${missing.join(', ')}); reorder, or start its why with "After"`)
      before.add(step.ref)
    }
    const repeated = s.stages.flatMap((st) => st.concepts).filter((c, i, all) => all.indexOf(c) !== i)
    for (const c of new Set(repeated)) warning(`concept "${c}" is a core concept of more than one stage`)
    for (const c of s.advanced) if (core.includes(c)) error(`concept "${c}" is both core and advanced`)
    for (const c of s.foundations) if (core.includes(c)) error(`concept "${c}" is both a foundation and a core concept`)

    // The assessment is the registry's mapped questions: a core concept without them cannot be assessed.
    for (const c of core) {
      const mapped = new Set((concepts.get(c)?.assessments ?? []).filter((a) => a.kind === 'question' && questionIds.has(a.id)).map((a) => a.id))
      if (mapped.size === 0) error(`core concept "${c}" has no mapped question, so the track cannot assess it`)
      else if (mapped.size < MIN_MAPPED_QUESTIONS) warning(`core concept "${c}" has only one mapped question`)
    }

    for (const p of s.projects) if (!projectRef(p.ref)) error(`unknown project or project stage "${p.ref}"`)
    if (s.capstone && !projects.has(s.capstone.project)) error(`unknown capstone project "${s.capstone.project}"`)
    if (s.kind === 'track') {
      if (!s.capstone) error('a track names a suggested capstone project')
      if (!s.projects.length) error('a track names at least one engineering project or project stage')
    }

    if (s.goalId) {
      const goal = GOALS.find((g) => g.id === s.goalId)
      if (!goal) error(`unknown goal "${s.goalId}"`)
      else
        for (const c of core) {
          const concept = concepts.get(c)
          if (concept && !inGoalScope(concept, goal, questions))
            warning(`core concept "${c}" is outside the goal "${s.goalId}", so the daily plan will not schedule it under that goal`)
        }
    }
  }
  return out
}
