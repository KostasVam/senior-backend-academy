import { useState } from 'react'
import type { ArchGraph } from '@/domain/content/schema'
import { newId } from '@/domain/clock'
import { addGroup, DiagramError, removeGroup, setEdgeNote, setNodeNote, updateGroup } from '@/domain/studio/diagram'
import { GROUP_KINDS, type EdgeAnnotation, type GroupKind, type NodeAnnotation, type StudioWork } from '@/domain/types'
import { NODE_KIND_LABEL } from '@/ui/arch'
import { Badge, Button, Card, Checkbox, Field, Input, Select } from '@/ui/primitives'
import { GROUP_KIND_LABEL } from './labels'

type Update = (studio: StudioWork) => void

const NODE_FIELDS: readonly { key: keyof NodeAnnotation; label: string; placeholder: string }[] = [
  { key: 'owner', label: 'Owner', placeholder: 'Team or service that owns it' },
  { key: 'replication', label: 'Replication', placeholder: 'For example: synchronous standby, 3 replicas' },
  { key: 'partitioning', label: 'Partitioning', placeholder: 'For example: by account id, 24 partitions' },
  { key: 'throughput', label: 'Throughput assumption', placeholder: 'For example: 2,000 writes per second at peak' },
  { key: 'note', label: 'Note', placeholder: 'Anything else about this component' },
]

const EDGE_FIELDS: readonly { key: Exclude<keyof EdgeAnnotation, 'mode'>; label: string; placeholder: string }[] = [
  { key: 'protocol', label: 'Protocol', placeholder: 'For example: HTTPS, gRPC, Kafka, JDBC' },
  { key: 'data', label: 'Data carried', placeholder: 'What flows over this connection' },
  { key: 'throughput', label: 'Throughput assumption', placeholder: 'For example: 500 messages per second' },
  { key: 'note', label: 'Description', placeholder: 'Timeouts, retries, idempotency, …' },
]

const nodeName = (graph: ArchGraph, id: string) => {
  const n = graph.nodes.find((x) => x.id === id)
  return n ? n.label || NODE_KIND_LABEL[n.kind] : 'removed component'
}

/** Annotations on components and connections, kept beside the diagram rather than in it. */
export function AnnotationsPanel({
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
  const [target, setTarget] = useState('')
  const node = graph.nodes.find((n) => `node:${n.id}` === target)
  const edge = graph.edges.find((e) => `edge:${e.id}` === target)
  const annotated = [
    ...graph.nodes
      .filter((n) => studio.nodeNotes[n.id])
      .map((n) => ({
        key: `node:${n.id}`,
        name: nodeName(graph, n.id),
        fields: Object.entries(studio.nodeNotes[n.id]!),
      })),
    ...graph.edges
      .filter((e) => studio.edgeNotes[e.id])
      .map((e) => ({
        key: `edge:${e.id}`,
        name: `${nodeName(graph, e.from)} → ${nodeName(graph, e.to)}`,
        fields: Object.entries(studio.edgeNotes[e.id]!),
      })),
  ]
  const label = (k: string) =>
    [...NODE_FIELDS, ...EDGE_FIELDS].find((f) => f.key === k)?.label ?? (k === 'mode' ? 'Communication' : k)

  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Annotations</h3>
      <p className="mt-1 text-[13px] text-muted">
        Say who owns each component, how it is replicated and partitioned, and what each connection carries and how. The
        structural checklist does not read annotations; they are for your reasoning and the interviewer.
      </p>
      {!graph.nodes.length ? (
        <p className="mt-3 text-[13px] text-muted">Add components to the diagram first.</p>
      ) : (
        <>
          {!locked && (
            <Field label="Annotate" className="mt-3 max-w-md">
              <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Choose a component or connection…</option>
                <optgroup label="Components">
                  {graph.nodes.map((n) => (
                    <option key={n.id} value={`node:${n.id}`}>
                      {nodeName(graph, n.id)}
                    </option>
                  ))}
                </optgroup>
                {graph.edges.length > 0 && (
                  <optgroup label="Connections">
                    {graph.edges.map((e) => (
                      <option key={e.id} value={`edge:${e.id}`}>
                        {nodeName(graph, e.from)} → {nodeName(graph, e.to)}
                        {e.label ? ` (${e.label})` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            </Field>
          )}
          {node && !locked && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {NODE_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input
                    value={studio.nodeNotes[node.id]?.[f.key] ?? ''}
                    placeholder={f.placeholder}
                    onChange={(e) => update(setNodeNote(studio, node.id, { [f.key]: e.target.value }))}
                  />
                </Field>
              ))}
            </div>
          )}
          {edge && !locked && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Communication">
                <Select
                  value={studio.edgeNotes[edge.id]?.mode ?? ''}
                  onChange={(e) =>
                    update(
                      setEdgeNote(studio, edge.id, {
                        mode: e.target.value === '' ? undefined : (e.target.value as 'sync' | 'async'),
                      }),
                    )
                  }
                >
                  <option value="">Not stated</option>
                  <option value="sync">Synchronous: the caller waits</option>
                  <option value="async">Asynchronous: the caller does not wait</option>
                </Select>
              </Field>
              {EDGE_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <Input
                    value={studio.edgeNotes[edge.id]?.[f.key] ?? ''}
                    placeholder={f.placeholder}
                    onChange={(e) => update(setEdgeNote(studio, edge.id, { [f.key]: e.target.value }))}
                  />
                </Field>
              ))}
            </div>
          )}
          {annotated.length > 0 && (
            <table className="mt-4 w-full text-left text-[13px]">
              <caption className="sr-only">Annotations by component and connection</caption>
              <thead>
                <tr className="border-b border-line text-muted">
                  <th scope="col" className="py-1.5 pr-3 font-medium">
                    Component or connection
                  </th>
                  <th scope="col" className="py-1.5 font-medium">
                    Annotations
                  </th>
                </tr>
              </thead>
              <tbody>
                {annotated.map((a) => (
                  <tr key={a.key} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="py-1.5 pr-3 font-medium">
                      {a.name}
                    </th>
                    <td className="py-1.5">
                      {a.fields.map(([k, v]) => (
                        <div key={k}>
                          <span className="text-muted">{label(k)}: </span>
                          {v === 'sync' ? 'synchronous' : v === 'async' ? 'asynchronous' : v}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </Card>
  )
}

/** Boundaries drawn around components: trust zones, transactions, failure domains, ownership. */
export function GroupsPanel({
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
  const [kind, setKind] = useState<GroupKind>('trust')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const add = () => {
    try {
      update(addGroup(studio, { id: newId(), kind, label: name, nodes: [] }))
      setName('')
      setError(null)
    } catch (e) {
      if (e instanceof DiagramError) setError(e.message)
      else throw e
    }
  }
  return (
    <Card className="p-5">
      <h3 className="text-base font-semibold">Boundaries</h3>
      <p className="mt-1 text-[13px] text-muted">
        Group components inside a trust boundary, a consistency boundary (what one transaction covers), a failure
        domain, or a team’s ownership.
      </p>
      {studio.groups.length > 0 && (
        <ul className="mt-3 space-y-3">
          {studio.groups.map((g) => (
            <li key={g.id} className="rounded-md border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{GROUP_KIND_LABEL[g.kind]}</Badge>
                <span className="font-medium">{g.label}</span>
                {!locked && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="trash"
                    className="ml-auto"
                    onClick={() => update(removeGroup(studio, g.id))}
                    aria-label={`Remove the boundary ${g.label}`}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <fieldset className="mt-2">
                <legend className="sr-only">Components inside {g.label}</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {graph.nodes.map((n) => (
                    <Checkbox
                      key={n.id}
                      checked={g.nodes.includes(n.id)}
                      disabled={locked}
                      onChange={(on) =>
                        update(
                          updateGroup(studio, g.id, {
                            nodes: on ? [...g.nodes, n.id] : g.nodes.filter((x) => x !== n.id),
                          }),
                        )
                      }
                    >
                      {nodeName(graph, n.id)}
                    </Checkbox>
                  ))}
                </div>
              </fieldset>
              {g.nodes.length === 0 && <p className="mt-1 text-xs text-muted">No components inside yet.</p>}
            </li>
          ))}
        </ul>
      )}
      {!locked && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Kind of boundary">
            <Select value={kind} onChange={(e) => setKind(e.target.value as GroupKind)}>
              {GROUP_KINDS.map((k) => (
                <option key={k} value={k}>
                  {GROUP_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: public internet" />
          </Field>
          <Button onClick={add}>Add the boundary</Button>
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
