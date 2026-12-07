/**
 * The design and decision summary, as Markdown. Built only from what the learner recorded and
 * what the scenario states; nothing is inferred or scored here.
 */
import type { ArchGraph, SystemDesignScenario } from '@/domain/content/schema'
import { CALCULATOR_BY_ID, formatQuantity, runCalculator, UNITS } from '@/domain/studio/capacity'
import { DECISION_FIELDS } from '@/domain/studio/decisions'
import { scenarioStatements } from '@/domain/studio/register'
import { recordedMode, STAGES, studioOf } from '@/domain/studio/stages'
import type { DesignWorkspace } from '@/domain/types'
import { EDGE_KIND_LABEL, NODE_KIND_LABEL } from '@/ui/arch'
import { INJECTION_LABEL, SECTION_LABEL } from '@/ui/labels'
import {
  DECISION_FIELD_LABEL,
  GROUP_KIND_LABEL,
  REGISTER_CATEGORY_LABEL,
  REGISTER_KIND_LABEL,
  STEP_KIND_LABEL,
} from './labels'

const name = (graph: ArchGraph, id: string) => {
  const n = graph.nodes.find((x) => x.id === id)
  return n ? n.label || NODE_KIND_LABEL[n.kind] : '(removed component)'
}
const indent = (text: string) => text.trim().replace(/\n/g, '\n  ')

export function buildDesignSummary(scenario: SystemDesignScenario, ws: DesignWorkspace, exportedAt: Date): string {
  const studio = studioOf(ws)
  const out: string[] = []
  const line = (s = '') => out.push(s)
  const phase =
    ws.phase === 'revealed' ? 'reference revealed' : ws.phase === 'baseline-locked' ? 'baseline locked' : 'draft'

  line(`# ${scenario.title}: design summary`)
  line()
  line(
    `Exported ${exportedAt.toISOString().slice(0, 10)} from Senior Backend Academy. Mode: ${recordedMode(ws)}. Status: ${phase}.`,
  )
  line('Everything below was written by the learner unless it is marked as stated by the scenario.')

  line()
  line('## Requirements, assumptions and constraints')
  const statements = scenarioStatements(scenario)
  if (statements.length) {
    line()
    line('Stated by the scenario:')
    line()
    for (const s of statements) {
      line(
        `- ${s.text}${s.category ? ` (${REGISTER_KIND_LABEL[s.kind].toLowerCase()}, ${REGISTER_CATEGORY_LABEL[s.category].toLowerCase()})` : ''}`,
      )
      const c = studio.challenges[s.id]
      if (c) line(`  - Challenged: ${c.note}`)
    }
  }
  const active = studio.register.filter((e) => e.status === 'active')
  line()
  if (!active.length) line('No entries of my own.')
  for (const e of active) {
    line(
      `- **${REGISTER_KIND_LABEL[e.kind]}** (${REGISTER_CATEGORY_LABEL[e.category].toLowerCase()}): ${e.text}${e.history.length ? ` _(revised ${e.history.length}×)_` : ''}`,
    )
    if (e.rationale) line(`  - Why: ${e.rationale}`)
  }
  const withdrawn = studio.register.filter((e) => e.status === 'withdrawn')
  if (withdrawn.length) {
    line()
    line('Withdrawn:')
    for (const e of withdrawn) line(`- ~~${e.text}~~`)
  }

  if (studio.calcs.length) {
    line()
    line('## Capacity estimates')
    line()
    line('Arithmetic estimates from the inputs shown, not measurements.')
    for (const c of studio.calcs) {
      const calc = CALCULATOR_BY_ID.get(c.calculator)
      if (!calc) continue
      line()
      line(`### ${c.label}`)
      line()
      for (const def of calc.inputs) {
        const v = c.inputs[def.id] ?? { value: def.value, unit: def.unit }
        const unit = UNITS[def.dimension].find((u) => u.id === v.unit)?.label ?? v.unit
        line(`- ${def.label}: ${v.value} ${unit}`)
      }
      const outcome = runCalculator(calc, c.inputs)
      if (outcome.ok)
        for (const r of outcome.computation.results) line(`- **${r.label}: ${formatQuantity(r.value, r.dimension)}**`)
      else line('- No result: some inputs are not valid.')
      if (c.note.trim()) line(`- Note: ${c.note.trim()}`)
    }
  }

  line()
  line('## Architecture')
  line()
  if (!ws.graph.nodes.length) line('No components drawn.')
  for (const n of ws.graph.nodes) {
    const notes = studio.nodeNotes[n.id]
    const extra = notes
      ? Object.entries(notes)
          .map(([k, v]) => `${k}: ${v}`)
          .join('; ')
      : ''
    line(
      `- ${n.label || NODE_KIND_LABEL[n.kind]} (${NODE_KIND_LABEL[n.kind]}${n.instances && n.instances > 1 ? `, ${n.instances} instances` : ''})${extra ? ` — ${extra}` : ''}`,
    )
  }
  if (ws.graph.edges.length) {
    line()
    line('Connections:')
    line()
    for (const e of ws.graph.edges) {
      const notes = studio.edgeNotes[e.id]
      const extra = notes
        ? Object.entries(notes)
            .map(([k, v]) => `${k}: ${v === 'sync' ? 'synchronous' : v === 'async' ? 'asynchronous' : v}`)
            .join('; ')
        : ''
      line(
        `- ${name(ws.graph, e.from)} → ${name(ws.graph, e.to)}: ${EDGE_KIND_LABEL[e.kind].toLowerCase()}${e.label ? ` (${e.label})` : ''}${extra ? ` — ${extra}` : ''}`,
      )
    }
  }
  if (studio.groups.length) {
    line()
    line('Boundaries:')
    line()
    for (const g of studio.groups)
      line(
        `- ${GROUP_KIND_LABEL[g.kind]} “${g.label}”: ${g.nodes.map((id) => name(ws.graph, id)).join(', ') || 'no components'}`,
      )
  }

  if (studio.workflows.length) {
    line()
    line('## Critical workflows')
    for (const w of studio.workflows) {
      line()
      line(`### ${w.title}`)
      line()
      w.steps.forEach((s, i) =>
        line(
          `${i + 1}. ${STEP_KIND_LABEL[s.kind]}: ${name(ws.graph, s.from)} → ${name(ws.graph, s.to)}${s.text ? `. ${s.text}` : ''}`,
        ),
      )
    }
  }

  const written = STAGES.flatMap((st) => [
    ...st.sections
      .filter((k) => ws.sectionAnswers[k]?.trim())
      .map((k) => ({ title: SECTION_LABEL[k], text: ws.sectionAnswers[k]! })),
    ...(st.panels.includes('notes') && studio.notes[st.id]?.trim()
      ? [{ title: st.notesLabel ?? st.title, text: studio.notes[st.id]! }]
      : []),
  ])
  if (written.length) {
    line()
    line('## Written answers')
    for (const w of written) {
      line()
      line(`### ${w.title}`)
      line()
      line(w.text.trim())
    }
  }

  if (studio.decisions.length) {
    line()
    line('## Decisions')
    for (const d of studio.decisions) {
      const injection = scenario.injections.find((i) => i.id === d.injectionId)
      const replaced = studio.decisions.find((x) => x.id === d.supersedes)
      line()
      line(`### ${d.title}`)
      line()
      line(
        `Status: ${d.status}. ${d.phase === 'baseline' ? 'Part of the baseline.' : 'Revision after the baseline was locked.'}${injection ? ` Prompted by: ${INJECTION_LABEL[injection.kind]}.` : ''}${replaced ? ` Replaces “${replaced.title}”.` : ''}`,
      )
      line()
      for (const f of DECISION_FIELDS) if (d[f].trim()) line(`- **${DECISION_FIELD_LABEL[f]}:** ${indent(d[f])}`)
    }
  }

  const worked = scenario.injections.filter((i) => ws.injections[i.id])
  if (worked.length) {
    line()
    line('## Failure scenarios')
    for (const inj of worked) {
      const w = ws.injections[inj.id]!
      line()
      line(`### ${INJECTION_LABEL[inj.kind]}`)
      line()
      if (w.alreadyHandled) line('The baseline already handles this.')
      if (w.explanation.trim()) line(w.explanation.trim())
      if (w.analysis) {
        const a = w.analysis
        for (const [label, text] of [
          ['Symptoms', a.symptoms],
          ['Mitigation', a.mitigation],
          ['Permanent correction', a.correction],
          ['Trade-offs', a.tradeoffs],
        ] as const)
          if (text.trim()) line(`- **${label}:** ${indent(text)}`)
      }
      if (JSON.stringify(w.graph) !== JSON.stringify(ws.graph))
        line(
          `- Revised diagram: ${w.graph.nodes.length} components, ${w.graph.edges.length} connections (baseline: ${ws.graph.nodes.length} and ${ws.graph.edges.length}).`,
        )
    }
  }
  return out.join('\n') + '\n'
}
