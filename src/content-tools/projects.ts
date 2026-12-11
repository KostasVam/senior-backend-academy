/**
 * Static validation of project specifications: schema, references to the registry and the
 * question bank, stage dependencies, and that every requirement and invariant is decided by an
 * acceptance criterion. Whether the named tests exist and pass in the shipped artifacts is
 * checked by `npm run content:projects` (scripts/projects.ts), which runs them.
 */
import type { RawContent } from '@/content/repository'
import { ASSESSMENT_KINDS, ProjectSchema, stageOrder, type Project } from '@/domain/content/project'
import { ASSESSABLE_KINDS, RESOURCE_KINDS } from '@/domain/content/knowledge'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

const dupes = (ids: readonly string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]

export function validateProjects(raw: RawContent, add: (f: Finding) => void): Project[] {
  const out: Project[] = []
  raw.projects.forEach((item, i) => {
    const where = `project:${(item as { id?: string })?.id ?? `#${i}`}`
    const parsed = ProjectSchema.safeParse(item)
    if (parsed.success) out.push(parsed.data)
    else
      for (const issue of parsed.error.issues)
        add({ level: 'error', where, message: `schema: ${issue.path.map(String).join('.')} ${issue.message}` })
  })
  const concepts = new Map(raw.knowledge.map((c) => [c.id, c]))
  const questions = new Set(raw.questions.map((q) => q.id))
  const assessed = new Set(raw.knowledge.flatMap((c) => c.assessments.map((a) => `${a.kind}:${a.id}:${c.id}`)))
  const seen = new Set<string>()
  for (const p of out) {
    const where = `project:${p.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    const warning = (message: string) => add({ level: 'warning', where, message })
    if (seen.has(p.id)) error('duplicate id')
    seen.add(p.id)

    const objective = (o: { concept: string; objective: string }, label: string) => {
      const c = concepts.get(o.concept)
      if (!c) error(`${label}: unknown concept "${o.concept}"`)
      else if (!c.objectives.some((x) => x.id === o.objective))
        error(`${label}: concept "${o.concept}" has no objective "${o.objective}"`)
    }
    for (const o of p.objectives) objective(o, 'objectives')
    for (const c of p.prerequisites) if (!concepts.has(c)) error(`unknown prerequisite concept "${c}"`)

    // Local ids are unique within their list, and requirement ids are unique across the lists
    // an acceptance criterion can cover.
    const coverable = [...p.requirements.functional, ...p.requirements.nonFunctional, ...p.invariants].map((s) => s.id)
    for (const id of dupes(coverable)) error(`requirement or invariant id "${id}" is used twice`)
    for (const id of dupes(p.acceptance.map((a) => a.id))) error(`acceptance criterion "${id}" is listed twice`)
    for (const id of dupes(p.stages.map((s) => s.id))) error(`stage "${id}" is listed twice`)
    for (const id of dupes(p.interview.map((x) => x.id))) error(`interview prompt "${id}" is listed twice`)
    // The shared defence prompts store their answers under `defence-…` ids in the same record.
    for (const x of p.interview) if (x.id.startsWith('defence-')) error(`interview prompt "${x.id}" uses the reserved prefix "defence-"`)
    for (const id of dupes(p.challenges.map((x) => x.id))) error(`challenge "${id}" is listed twice`)
    for (const id of dupes(p.selfReview.map((x) => x.dimension))) error(`review dimension "${id}" is listed twice`)

    const known = new Set(coverable)
    const covered = new Set<string>()
    for (const a of p.acceptance) {
      for (const c of a.covers) {
        if (!known.has(c)) error(`acceptance "${a.id}" covers unknown requirement "${c}"`)
        covered.add(c)
      }
      if (a.tests.length === 0 && !a.limitations)
        error(`acceptance "${a.id}" names no test; a manual experiment must state its limitations`)
      for (const t of dupes(a.tests)) error(`acceptance "${a.id}" names test "${t}" twice`)
    }
    for (const r of p.requirements.functional)
      if (!covered.has(r.id)) error(`functional requirement "${r.id}" is not covered by an acceptance criterion`)
    for (const r of p.invariants)
      if (!covered.has(r.id)) error(`invariant "${r.id}" is not covered by an acceptance criterion`)
    for (const r of p.requirements.nonFunctional)
      if (!covered.has(r.id)) warning(`non-functional requirement "${r.id}" has no acceptance criterion`)

    // Stages: dependencies resolve and form no cycle; every criterion is decided in exactly one stage.
    const stageIds = new Set(p.stages.map((s) => s.id))
    const criteria = new Set(p.acceptance.map((a) => a.id))
    const decidedIn = new Map<string, string>()
    for (const s of p.stages) {
      const at = `stage "${s.id}"`
      for (const d of s.dependsOn) {
        if (!stageIds.has(d)) error(`${at} depends on unknown stage "${d}"`)
        if (d === s.id) error(`${at} depends on itself`)
      }
      for (const o of s.objectives) objective(o, at)
      for (const a of s.acceptance) {
        if (!criteria.has(a)) error(`${at} lists unknown acceptance criterion "${a}"`)
        const other = decidedIn.get(a)
        if (other) error(`acceptance criterion "${a}" is decided in both "${other}" and "${s.id}"`)
        decidedIn.set(a, s.id)
      }
      for (const id of dupes(s.tasks.map((t) => t.id))) error(`${at}: task "${id}" is listed twice`)
      for (const id of dupes(s.hints.map((t) => t.id))) error(`${at}: hint "${id}" is listed twice`)
      for (const id of dupes(s.experiments.map((t) => t.id))) error(`${at}: experiment "${id}" is listed twice`)
      for (const q of s.questions) {
        if (!questions.has(q)) error(`${at}: unknown question "${q}"`)
        // A review question must be mapped to a concept the project practises, so that its
        // attempt is evidence for that concept through the registry, like any other.
        else if (!p.objectives.some((o) => assessed.has(`question:${q}:${o.concept}`)))
          error(`${at}: question "${q}" is not mapped in the registry to any concept the project practises`)
      }
      if (s.optional && s.acceptance.length > 0) error(`${at} is optional but decides acceptance criteria`)
      for (const r of s.resources) checkRef(r.ref, `${at} resource`)
    }
    for (const a of p.acceptance)
      if (!decidedIn.has(a.id)) error(`acceptance criterion "${a.id}" is not decided in any stage`)
    const order = stageOrder(p.stages)
    if ('cycle' in order) error(`stage dependencies form a cycle: ${order.cycle.join(' → ')}`)

    for (const r of p.resources) checkRef(r.ref, 'resource')
    // Independent assessment: every kind of question at least once, each an assessable item
    // that produces evidence through the ordinary attempt pipeline.
    for (const kind of ASSESSMENT_KINDS)
      if (!p.assessment.some((a) => a.kind === kind)) error(`independent assessment has no "${kind}" item`)
    for (const id of dupes(p.assessment.map((a) => `${a.ref.kind}:${a.ref.id}`))) error(`independent assessment lists "${id}" twice`)
    for (const a of p.assessment) {
      if (!(ASSESSABLE_KINDS as readonly string[]).includes(a.ref.kind))
        error(`independent assessment: "${a.ref.kind}" is not an assessable kind`)
      else checkRef(a.ref, 'independent assessment')
    }
    for (const id of dupes(p.incorrect.map((x) => x.id))) error(`incorrect implementation "${id}" is listed twice`)
    const named = new Set(p.acceptance.flatMap((a) => a.tests))
    for (const x of p.incorrect)
      for (const t of x.rejectedBy)
        if (!named.has(t)) error(`incorrect implementation "${x.id}" is rejected by "${t}", which no acceptance criterion names`)
    if (p.starter.source !== 'starter') error('starter artifact must use the "starter" source')
    if (p.reference.source !== 'reference') error('reference artifact must use the "reference" source')

    function checkRef(ref: { kind: string; id: string }, label: string) {
      if (!(RESOURCE_KINDS as readonly string[]).includes(ref.kind))
        return error(`${label}: unknown kind "${ref.kind}"`)
      const ok = (() => {
        switch (ref.kind) {
          case 'question':
            return questions.has(ref.id)
          case 'lesson':
          case 'worked-example':
            return raw.lessons.some((l) => l.id === ref.id.split('/')[0])
          case 'visualizer':
            return raw.visualizers.some((v) => v.id === ref.id)
          case 'exercise':
            return raw.exercises.some((e) => e.id === ref.id)
          case 'design':
            return raw.designs.some((d) => d.id === ref.id)
          case 'incident':
            return raw.incidents.some((x) => x.id === ref.id)
          case 'project': {
            const [pid, sid] = ref.id.split('/')
            const target = raw.projects.find((x) => (x as { id?: string }).id === pid)
            return Boolean(target) && (!sid || (target?.stages ?? []).some((s) => s.id === sid))
          }
          case 'primer':
            return raw.primers.some((x) => `${x.module}/${x.subtopic}` === ref.id)
          default:
            return true
        }
      })()
      if (!ok) error(`${label}: unknown ${ref.kind} "${ref.id}"`)
    }
  }
  return out
}
