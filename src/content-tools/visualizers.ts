/**
 * Static validation of visualizer entries: schema, concept objectives, predictions and checks.
 * Behaviour (scenarios exist in the model, invariants hold, answer keys match the simulation)
 * is checked by tests/unit/visualizers.test.ts, which runs the models.
 */
import type { RawContent } from '@/content/repository'
import { VisualizerSchema, type Visualizer } from '@/domain/content/visualizer'
import { SIMULATIONS } from '@/domain/sim/registry'

interface Finding {
  level: 'error' | 'warning'
  where: string
  message: string
}

export function validateVisualizers(raw: RawContent, add: (f: Finding) => void): Visualizer[] {
  const out: Visualizer[] = []
  raw.visualizers.forEach((item, i) => {
    const where = `visualizer:${(item as { id?: string })?.id ?? `#${i}`}`
    const parsed = VisualizerSchema.safeParse(item)
    if (parsed.success) out.push(parsed.data)
    else
      for (const issue of parsed.error.issues)
        add({ level: 'error', where, message: `schema: ${issue.path.map(String).join('.')} ${issue.message}` })
  })
  const concepts = new Map(raw.knowledge.map((c) => [c.id, c]))
  const questions = new Set(raw.questions.map((q) => q.id))
  const appliable = {
    design: new Set(raw.designs.map((d) => d.id)),
    incident: new Set(raw.incidents.map((i) => i.id)),
    exercise: new Set(raw.exercises.map((e) => e.id)),
  }
  const seen = new Set<string>()
  for (const v of out) {
    const where = `visualizer:${v.id}`
    const error = (message: string) => add({ level: 'error', where, message })
    if (seen.has(v.id)) error('duplicate id')
    seen.add(v.id)
    if (!(v.id in SIMULATIONS)) error('no simulation model is registered under this id in src/domain/sim/registry.ts')
    for (const o of v.objectives) {
      const c = concepts.get(o.concept)
      if (!c) error(`unknown concept "${o.concept}"`)
      else if (!c.objectives.some((x) => x.id === o.objective))
        error(`concept "${o.concept}" has no objective "${o.objective}"`)
    }
    for (const p of v.prerequisites) if (!concepts.has(p)) error(`unknown prerequisite concept "${p}"`)
    if (new Set(v.scenarios).size !== v.scenarios.length) error('a scenario is listed twice')
    const predictionIds = new Set<string>()
    for (const p of v.predictions) {
      if (predictionIds.has(p.id)) error(`duplicate prediction "${p.id}"`)
      predictionIds.add(p.id)
      if (!v.scenarios.includes(p.scenario))
        error(`prediction "${p.id}" uses scenario "${p.scenario}", which the entry does not list`)
      const options = p.options.map((o) => o.id)
      if (new Set(options).size !== options.length) error(`prediction "${p.id}" repeats an option id`)
      if (!options.includes(p.answer)) error(`prediction "${p.id}" has answer "${p.answer}", which is not an option`)
    }
    for (const a of v.apply) if (!appliable[a.kind].has(a.id)) error(`unknown ${a.kind} "${a.id}" in apply`)
    if (new Set(v.apply.map((a) => a.id)).size !== v.apply.length) error('an application is listed twice')
    const taught = new Set(v.objectives.map((o) => o.concept))
    for (const q of v.checks) {
      if (!questions.has(q)) {
        error(`unknown check question "${q}"`)
        continue
      }
      const assesses = [...taught].some((c) => concepts.get(c)?.assessments.some((a) => a.id === q))
      if (!assesses)
        add({
          level: 'warning',
          where,
          message: `check "${q}" is not an assessment of any concept the visualizer illustrates`,
        })
    }
  }
  return out
}
