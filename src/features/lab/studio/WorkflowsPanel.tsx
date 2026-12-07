import { useState } from 'react'
import type { ArchGraph } from '@/domain/content/schema'
import { newId, now } from '@/domain/clock'
import {
  addStep,
  addWorkflow,
  DiagramError,
  moveStep,
  removeStep,
  removeWorkflow,
  renameWorkflow,
  stepLink,
  updateStep,
  type StepLink,
} from '@/domain/studio/diagram'
import { WORKFLOW_STEP_KINDS, type DesignWorkflow, type StudioWork, type WorkflowStepKind } from '@/domain/types'
import { NODE_KIND_LABEL } from '@/ui/arch'
import { Button, Card, Field, Input, Select } from '@/ui/primitives'
import { STEP_KIND_LABEL } from './labels'

type Update = (studio: StudioWork) => void

const LINK_TEXT: Record<StepLink, string> = {
  direct: 'Connected in the diagram',
  indirect: 'Connected only through other components',
  none: 'Not connected in the diagram',
  missing: 'A component is no longer in the diagram',
  same: 'Within one component',
}

const nameOf = (graph: ArchGraph, id: string) => {
  const n = graph.nodes.find((x) => x.id === id)
  return n ? n.label || NODE_KIND_LABEL[n.kind] : 'removed component'
}

const DASHED: ReadonlySet<WorkflowStepKind> = new Set(['response', 'message'])
const STROKE: Partial<Record<WorkflowStepKind, string>> = {
  failure: 'var(--bad)',
  compensation: 'var(--warn)',
  timeout: 'var(--warn)',
  retry: 'var(--warn)',
}

/** A drawing of the steps as a sequence diagram. The ordered list beside it carries the same content. */
function SequenceDiagram({ workflow, graph }: { workflow: DesignWorkflow; graph: ArchGraph }) {
  const participants: string[] = []
  for (const s of workflow.steps)
    for (const id of [s.from, s.to]) if (id && !participants.includes(id)) participants.push(id)
  if (!participants.length) return null
  const COL = 150
  const ROW = 34
  const top = 34
  const width = Math.max(participants.length * COL, 300)
  const height = top + workflow.steps.length * ROW + 16
  const x = (id: string) => participants.indexOf(id) * COL + COL / 2
  const clip = (t: string) => (t.length > 26 ? `${t.slice(0, 25)}…` : t)
  return (
    <div
      className="mt-3 overflow-x-auto rounded-md border border-line bg-surface-2 p-2"
      tabIndex={0}
      role="region"
      aria-label={`Sequence drawing of ${workflow.title}, scrollable. The numbered steps above have the same content.`}
    >
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" className="text-fg">
        <defs>
          <marker
            id={`seq-arrow-${workflow.id}`}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
          </marker>
        </defs>
        {participants.map((p) => (
          <g key={p}>
            <text x={x(p)} y={16} textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor">
              {clip(nameOf(graph, p))}
            </text>
            <line x1={x(p)} x2={x(p)} y1={top - 10} y2={height - 6} stroke="var(--line-strong)" strokeDasharray="3 3" />
          </g>
        ))}
        {workflow.steps.map((s, i) => {
          const y = top + i * ROW + 18
          const stroke = STROKE[s.kind] ?? 'currentColor'
          const label = clip(`${i + 1}. ${s.text || STEP_KIND_LABEL[s.kind]}`)
          if (!s.from || !s.to) return null
          if (s.from === s.to) {
            const cx = x(s.from)
            return (
              <g key={s.id} style={{ color: stroke }}>
                <path
                  d={`M${cx},${y - 6} h24 v12 h-22`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="1.5"
                  markerEnd={`url(#seq-arrow-${workflow.id})`}
                />
                <text x={cx + 30} y={y + 4} fontSize="11" fill="currentColor">
                  {label}
                </text>
              </g>
            )
          }
          const x1 = x(s.from)
          const x2 = x(s.to)
          return (
            <g key={s.id} style={{ color: stroke }}>
              <line
                x1={x1}
                x2={x2 + (x2 > x1 ? -3 : 3)}
                y1={y}
                y2={y}
                stroke={stroke}
                strokeWidth="1.5"
                strokeDasharray={DASHED.has(s.kind) ? '5 4' : undefined}
                markerEnd={`url(#seq-arrow-${workflow.id})`}
              />
              <text x={(x1 + x2) / 2} y={y - 5} textAnchor="middle" fontSize="11" fill="var(--fg)">
                {label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function WorkflowCard({
  workflow,
  graph,
  studio,
  update,
  locked,
}: {
  workflow: DesignWorkflow
  graph: ArchGraph
  studio: StudioWork
  update: Update
  locked: boolean
}) {
  const first = graph.nodes[0]?.id ?? ''
  const addOne = () => {
    const last = workflow.steps[workflow.steps.length - 1]
    update(
      addStep(
        studio,
        workflow.id,
        newId(),
        { kind: 'request', from: last?.to ?? first, to: graph.nodes[1]?.id ?? first, text: '' },
        now(),
      ),
    )
  }
  return (
    <li className="rounded-md border border-line p-4">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Workflow" className="min-w-0 flex-1">
          <Input
            value={workflow.title}
            disabled={locked}
            onChange={(e) => update(renameWorkflow(studio, workflow.id, e.target.value, now()))}
          />
        </Field>
        {!locked && (
          <Button
            size="sm"
            variant="ghost"
            icon="trash"
            onClick={() => update(removeWorkflow(studio, workflow.id))}
            aria-label={`Remove the workflow ${workflow.title}`}
          >
            Remove
          </Button>
        )}
      </div>
      {workflow.steps.length === 0 && <p className="mt-2 text-[13px] text-muted">No steps yet.</p>}
      <ol className="mt-3 space-y-2">
        {workflow.steps.map((s, i) => {
          const link = stepLink(graph, s.from, s.to)
          const n = i + 1
          return (
            <li key={s.id} className="rounded-md bg-surface-2 p-3">
              {locked ? (
                <p className="text-[13px]">
                  <span className="font-medium">
                    {n}. {STEP_KIND_LABEL[s.kind]}
                  </span>{' '}
                  from {nameOf(graph, s.from)} to {nameOf(graph, s.to)}
                  {s.text ? `: ${s.text}` : ''}
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-[2rem_14rem_1fr_1fr] sm:items-center">
                  <span className="font-mono text-[13px] text-muted">{n}</span>
                  <Select
                    aria-label={`Step ${n}: kind`}
                    value={s.kind}
                    onChange={(e) =>
                      update(updateStep(studio, workflow.id, s.id, { kind: e.target.value as WorkflowStepKind }, now()))
                    }
                  >
                    {WORKFLOW_STEP_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {STEP_KIND_LABEL[k]}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label={`Step ${n}: from`}
                    value={s.from}
                    onChange={(e) => update(updateStep(studio, workflow.id, s.id, { from: e.target.value }, now()))}
                  >
                    {!graph.nodes.some((x) => x.id === s.from) && <option value={s.from}>Removed component</option>}
                    {graph.nodes.map((x) => (
                      <option key={x.id} value={x.id}>
                        From {nameOf(graph, x.id)}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label={`Step ${n}: to`}
                    value={s.to}
                    onChange={(e) => update(updateStep(studio, workflow.id, s.id, { to: e.target.value }, now()))}
                  >
                    {!graph.nodes.some((x) => x.id === s.to) && <option value={s.to}>Removed component</option>}
                    {graph.nodes.map((x) => (
                      <option key={x.id} value={x.id}>
                        To {nameOf(graph, x.id)}
                      </option>
                    ))}
                  </Select>
                  <Input
                    className="sm:col-span-3 sm:col-start-2"
                    aria-label={`Step ${n}: what happens`}
                    placeholder="What happens, for example: debit and credit in one transaction"
                    value={s.text}
                    onChange={(e) => update(updateStep(studio, workflow.id, s.id, { text: e.target.value }, now()))}
                  />
                  <div className="flex gap-1 sm:col-span-3 sm:col-start-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={i === 0}
                      onClick={() => update(moveStep(studio, workflow.id, s.id, -1, now()))}
                      aria-label={`Move step ${n} up`}
                    >
                      ↑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={i === workflow.steps.length - 1}
                      onClick={() => update(moveStep(studio, workflow.id, s.id, 1, now()))}
                      aria-label={`Move step ${n} down`}
                    >
                      ↓
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => update(removeStep(studio, workflow.id, s.id, now()))}
                      aria-label={`Remove step ${n}`}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              )}
              <p
                className={link === 'none' || link === 'missing' ? 'mt-1 text-xs text-bad' : 'mt-1 text-xs text-muted'}
              >
                {LINK_TEXT[link]}
              </p>
            </li>
          )
        })}
      </ol>
      {!locked && (
        <Button size="sm" className="mt-3" onClick={addOne}>
          Add a step
        </Button>
      )}
      <SequenceDiagram workflow={workflow} graph={graph} />
    </li>
  )
}

/** Critical workflows as ordered steps between diagram components, with a sequence drawing. */
export function WorkflowsPanel({
  graph,
  studio,
  update,
  locked,
}: {
  graph: ArchGraph
  studio: StudioWork
  update: Update
  locked: boolean
}) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = () => {
    try {
      update(addWorkflow(studio, newId(), title, now()))
      setTitle('')
      setError(null)
    } catch (e) {
      if (e instanceof DiagramError) setError(e.message)
      else throw e
    }
  }
  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Workflows</h3>
      <p className="mt-1 text-[13px] text-muted">
        Each step is an interaction between two components of your diagram: a request, a response, a database
        transaction, an asynchronous message, a retry, a timeout, a compensation or a failure branch. A step between
        components that the diagram does not connect is flagged; it may mean a missing connection.
      </p>
      {!graph.nodes.length && (
        <p className="mt-3 text-[13px] text-muted">Add components to the diagram first; steps refer to them.</p>
      )}
      {studio.workflows.length > 0 && (
        <ul className="mt-4 space-y-4">
          {studio.workflows.map((w) => (
            <WorkflowCard key={w.id} workflow={w} graph={graph} studio={studio} update={update} locked={locked} />
          ))}
        </ul>
      )}
      {!locked && graph.nodes.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <Field label="New workflow">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="For example: internal transfer"
            />
          </Field>
          <Button onClick={add}>Add the workflow</Button>
          {error && (
            <p role="alert" className="w-full text-[13px] text-bad">
              {error}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
