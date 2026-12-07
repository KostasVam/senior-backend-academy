/**
 * The Connections view: a focused neighbourhood of the concept graph, with an equivalent
 * outline. Nodes are buttons in reading order, relationships differ by line pattern and by
 * label as well as by arrowheads, and learning state is written out, never shown by colour
 * alone. Everything in the picture is also in the outline below it.
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { hasIndependentEvidence, hasIndependentSuccess } from '@/domain/concepts/evidence'
import {
  buildGraphIndex,
  DIRECTED,
  neighbourhood,
  neighbours,
  prerequisiteChain,
  RELATION_LABEL,
  RELATIONS,
  type GraphIndex,
  type Relation,
} from '@/domain/concepts/graph'
import { FOUNDATION_DOMAINS, type Concept, type FoundationDomainId } from '@/domain/content/knowledge'
import type { ModuleId } from '@/domain/content/schema'
import { Badge, Button, Card, CardHeader, Select, type Tone } from '@/ui/primitives'

const COL_WIDTH = 230
const ROW_HEIGHT = 74
const NODE_W = 190
const NODE_H = 54

/** Line pattern per relationship, so the picture does not depend on colour. */
const DASH: Record<Relation, string | undefined> = {
  requires: undefined,
  'required-by': undefined,
  related: '2 4',
  alternative: '8 5',
  'confused-with': '10 4 2 4',
}

type Knowledge = 'shown' | 'tried' | 'none'
const KNOWLEDGE_LABEL: Record<Knowledge, string> = {
  shown: 'Answered correctly',
  tried: 'Not yet correct',
  none: 'No evidence yet',
}
const KNOWLEDGE_TONE: Record<Knowledge, Tone> = { shown: 'ok', tried: 'warn', none: 'neutral' }

function useKnowledge(): (id: string) => Knowledge {
  const derived = useDerived()
  return (id) => {
    const e = derived.conceptEvidence.get(id)
    return hasIndependentSuccess(e) ? 'shown' : hasIndependentEvidence(e) ? 'tried' : 'none'
  }
}

function useGraphIndex(): GraphIndex {
  const content = useContent()
  return useMemo(() => buildGraphIndex(content.knowledge, content.comparisons.map((c) => c.concepts)), [content])
}

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="Line patterns">
      {(['requires', 'related', 'alternative', 'confused-with'] as const).map((r) => (
        <li key={r} className="flex items-center gap-1.5">
          <svg width="34" height="10" aria-hidden="true">
            <line
              x1="1"
              y1="5"
              x2={DIRECTED.has(r) ? 27 : 33}
              y2="5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray={DASH[r]}
            />
            {DIRECTED.has(r) && <path d="M27 1 L33 5 L27 9 Z" fill="currentColor" />}
          </svg>
          {r === 'requires' ? 'Requires (arrow points to what is needed)' : RELATION_LABEL[r]}
        </li>
      ))}
    </ul>
  )
}

export function ConceptGraph({ concept }: { concept: Concept }) {
  const content = useContent()
  const index = useGraphIndex()
  const knowledge = useKnowledge()
  const navigate = useNavigate()
  const [relations, setRelations] = useState<ReadonlySet<Relation>>(new Set(RELATIONS))
  const [domain, setDomain] = useState<FoundationDomainId | ''>('')
  const [module, setModule] = useState<ModuleId | ''>('')
  const [expanded, setExpanded] = useState<string[]>([])
  const [selected, setSelected] = useState<string>(concept.id)

  const hood = useMemo(
    () =>
      neighbourhood(concept.id, expanded, index, {
        relations,
        domain: domain || undefined,
        module: module || undefined,
      }),
    [concept.id, expanded, index, relations, domain, module],
  )
  const reset = () => {
    setRelations(new Set(RELATIONS))
    setDomain('')
    setModule('')
    setExpanded([])
    setSelected(concept.id)
  }
  const title = (id: string) => index.byId.get(id)?.title ?? id
  const cols = [...hood.position.values()].map((p) => p.col)
  const minCol = Math.min(...cols)
  const maxCol = Math.max(...cols)
  const maxRows = Math.max(
    ...[...new Set(cols)].map((c) => [...hood.position.values()].filter((p) => p.col === c).length),
  )
  const width = (maxCol - minCol + 1) * COL_WIDTH
  const height = maxRows * ROW_HEIGHT
  const at = (id: string) => {
    const p = hood.position.get(id)!
    return {
      x: (p.col - minCol) * COL_WIDTH + (COL_WIDTH - NODE_W) / 2,
      y: p.row * ROW_HEIGHT + (ROW_HEIGHT - NODE_H) / 2,
    }
  }
  const selectedConcept = index.byId.get(selected) ?? concept
  const chain = prerequisiteChain(concept.id, index)
  const modules = concept.modules
    .map((m) => CURRICULUM.find((c) => c.id === m.module))
    .filter((m, i, all) => m && all.indexOf(m) === i) as (typeof CURRICULUM)[number][]

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Connections"
          description="The concepts around this one. Select a concept to see what it is, expand its own connections, or move the focus to it."
        />
        <div className="space-y-3 border-b border-line p-4">
          <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <legend className="mb-1 text-xs font-medium text-muted">Show relationships</legend>
            {(['requires', 'required-by', 'related', 'alternative', 'confused-with'] as const).map((r) => (
              <label key={r} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={relations.has(r)}
                  onChange={(e) => {
                    const next = new Set(relations)
                    if (e.target.checked) next.add(r)
                    else next.delete(r)
                    setRelations(next)
                  }}
                />
                {RELATION_LABEL[r]}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Foundation domain</span>
              <Select value={domain} onChange={(e) => setDomain(e.target.value as FoundationDomainId | '')}>
                <option value="">All domains</option>
                {FOUNDATION_DOMAINS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted">Backend module</span>
              <Select value={module} onChange={(e) => setModule(e.target.value as ModuleId | '')}>
                <option value="">All modules</option>
                {CURRICULUM.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </Select>
            </label>
            <Button size="sm" onClick={reset}>
              Reset the view
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto p-4">
          <div
            className="relative mx-auto"
            style={{ width, height }}
            role="group"
            aria-label={`Concepts connected to ${concept.title}`}
          >
            <svg className="absolute inset-0 text-muted" width={width} height={height} aria-hidden="true">
              <defs>
                <marker
                  id="concept-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 0 L10 5 L0 10 Z" fill="currentColor" />
                </marker>
              </defs>
              {hood.edges.map((e) => {
                const a = at(e.from)
                const b = at(e.to)
                const sameCol = hood.position.get(e.from)!.col === hood.position.get(e.to)!.col
                const ax = sameCol ? a.x + NODE_W : a.x + (b.x < a.x ? 0 : NODE_W)
                const bx = sameCol ? b.x + NODE_W : b.x + (b.x < a.x ? NODE_W : 0)
                const ay = a.y + NODE_H / 2
                const by = b.y + NODE_H / 2
                const bend = sameCol ? Math.max(30, Math.abs(by - ay) / 3) : 0
                const d = sameCol
                  ? `M${ax} ${ay} C${ax + bend} ${ay} ${bx + bend} ${by} ${bx} ${by}`
                  : `M${ax} ${ay} C${(ax + bx) / 2} ${ay} ${(ax + bx) / 2} ${by} ${bx} ${by}`
                return (
                  <path
                    key={`${e.from}-${e.to}-${e.relation}`}
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.4}
                    strokeDasharray={DASH[e.relation]}
                    markerEnd={DIRECTED.has(e.relation) ? 'url(#concept-arrow)' : undefined}
                  />
                )
              })}
            </svg>
            {hood.nodes.map((id) => {
              const p = at(id)
              const k = knowledge(id)
              const isFocus = id === concept.id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelected(id)}
                  aria-pressed={selected === id}
                  className={`absolute flex flex-col justify-center rounded-md border bg-surface px-2 text-left text-[12px] leading-tight shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${
                    isFocus ? 'border-2 border-accent font-semibold' : 'border-line-strong'
                  } ${selected === id ? 'ring-2 ring-accent/50' : ''}`}
                  style={{ left: p.x, top: p.y, width: NODE_W, height: NODE_H }}
                >
                  <span className="line-clamp-2">{title(id)}</span>
                  <span className="mt-0.5 text-[10px] font-normal text-muted">
                    {isFocus ? 'Focus · ' : ''}
                    {KNOWLEDGE_LABEL[k]}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-3">
            <Legend />
            {hood.hidden > 0 && (
              <p className="mt-1 text-xs text-muted">
                {hood.hidden} connected {hood.hidden === 1 ? 'concept is' : 'concepts are'} not drawn because of the
                filters or the size of the picture; they are in the list below.
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-line p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium">{selectedConcept.title}</p>
              <p className="mt-0.5 text-[13px] text-muted">{selectedConcept.summary}</p>
              <Badge className="mt-1" tone={KNOWLEDGE_TONE[knowledge(selectedConcept.id)]}>
                {KNOWLEDGE_LABEL[knowledge(selectedConcept.id)]}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedConcept.id !== concept.id && (
                <>
                  <Button
                    size="sm"
                    onClick={() =>
                      setExpanded((x) =>
                        x.includes(selectedConcept.id)
                          ? x.filter((y) => y !== selectedConcept.id)
                          : [...x, selectedConcept.id],
                      )
                    }
                  >
                    {expanded.includes(selectedConcept.id) ? 'Hide its connections' : 'Show its connections'}
                  </Button>
                  <Button size="sm" onClick={() => navigate(`/concepts/${selectedConcept.id}?view=connections`)}>
                    Move the focus here
                  </Button>
                </>
              )}
              <Button size="sm" variant="primary" onClick={() => navigate(`/concepts/${selectedConcept.id}`)}>
                Open the concept page
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="As a list"
          description="The same connections in text, including any the picture leaves out."
        />
        <div className="space-y-4 p-4 text-sm">
          {[concept.id, ...expanded].map((source) => {
            const groups = RELATIONS.map((r) => ({
              r,
              ids: neighbours(source, index)
                .filter((n) => n.relation === r)
                .map((n) => n.id),
            })).filter((g) => g.ids.length)
            return (
              <section key={source} aria-label={`Connections of ${title(source)}`}>
                <p className="font-medium">{title(source)}</p>
                {groups.length ? (
                  <dl className="mt-1 space-y-1">
                    {groups.map((g) => (
                      <div key={g.r} className="flex flex-wrap gap-x-2">
                        <dt className="text-muted">{RELATION_LABEL[g.r]}:</dt>
                        <dd className="flex flex-wrap gap-x-2">
                          {g.ids.map((id, i) => (
                            <span key={id}>
                              <Link to={`/concepts/${id}?view=connections`} className="underline">
                                {title(id)}
                              </Link>{' '}
                              <span className="text-xs text-muted">
                                ({KNOWLEDGE_LABEL[knowledge(id)].toLowerCase()})
                              </span>
                              {i < g.ids.length - 1 ? ',' : ''}
                            </span>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-muted">No registered connections.</p>
                )}
              </section>
            )
          })}
          {modules.length > 0 && (
            <p>
              <span className="text-muted">Used by the backend modules: </span>
              {modules.map((m, i) => (
                <span key={m.id}>
                  <Link to={`/modules/${m.id}`} className="underline">
                    {m.title}
                  </Link>
                  {i < modules.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
          )}
        </div>
      </Card>

      {chain.length > 0 && (
        <Card>
          <CardHeader
            title="Everything it builds on"
            description="Prerequisites all the way down, nearest first. No evidence means unknown, not weak; only a wrong answer on your own shows a gap. This is one sensible order, not the only one."
          />
          <ul className="space-y-1.5 p-4 text-sm">
            {chain.map((id) => {
              const k = knowledge(id)
              return (
                <li key={id} className="flex flex-wrap items-center gap-2">
                  <Badge tone={KNOWLEDGE_TONE[k]}>{KNOWLEDGE_LABEL[k]}</Badge>
                  <Link to={`/concepts/${id}`} className="underline">
                    {title(id)}
                  </Link>
                  <span className="text-xs text-muted">
                    {content.knowledgeById.get(id)?.objectives.length} objectives
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
