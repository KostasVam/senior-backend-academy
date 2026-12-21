import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useContent, useContentIfLoaded, useDerived, useMeta } from '@/app/store'
import { loadSpecializations } from '@/content/repository'
import type { Specialization } from '@/domain/content/specialization'
import {
  DIMENSION_LABEL,
  FOUNDATION_DOMAINS,
  LEVEL_LABEL,
  RELEVANCE_LABEL,
  type Concept,
  type DeclarableDimension,
} from '@/domain/content/knowledge'
import { RESOURCE_DESCRIPTORS, resourceRoute } from '@/domain/content/resources'
import { evidenceSummary } from '@/domain/concepts/evidence'
import { ShownBadge } from './ShownBadge'
import { EvidenceBreakdown } from './EvidenceBreakdown'
import { lessonsTeaching, type ConceptAction } from '@/domain/concepts/next'
import { conceptHandbook, HANDBOOK_VIEW_LABEL, isHandbookView, type HandbookView } from '@/domain/concepts/handbook'
import {
  CONCEPT_STATE_LABEL,
  DIMENSION_STATE_LABEL,
  RETENTION_KIND_LABEL,
  type ConceptStateResult,
  type ReviewClock,
} from '@/domain/concepts/states'
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  Collapsible,
  EmptyState,
  PageHeader,
  Textarea,
} from '@/ui/primitives'
import { References } from '@/ui/question/Feedback'
import {
  DIMENSION_STATE_TONE,
  overrideAction,
  STATE_TONE,
  useConceptActions,
  useConceptState,
  useReviewClock,
  useRunTarget,
  useShownStatus,
} from './useConceptActions'
import { JourneyCard } from './JourneyCard'
import { conceptPrompt } from '@/domain/guided/handoff'
import { academyLink } from '@/ui/academyLink'
import { CopyForCoach } from '@/ui/CopyForCoach'
import { comparisonsOf, pathsThrough } from '@/domain/concepts/paths'
import { visualizersOf } from '@/domain/concepts/integration'
import { ConceptGraph } from './ConceptGraph'
import { HandbookViewBody } from './HandbookViews'

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function RetentionNote({ state, clock }: { state: ConceptStateResult; clock: ReviewClock }) {
  const last = state.retention.at(-1)
  return (
    <>
      {last
        ? `Correct on ${dateFormat.format(last.at)}, on ${RETENTION_KIND_LABEL[last.kind]}, at least a week after an earlier correct answer.`
        : state.delayedCheckDueAt !== undefined
          ? `No delayed answer yet. A check is useful from ${dateFormat.format(state.delayedCheckDueAt)}.`
          : 'No delayed answer yet.'}
      {state.afterStudy > 0 &&
        ` ${state.afterStudy} later correct ${state.afterStudy === 1 ? 'answer was' : 'answers were'} given within 18 hours of studying the lesson, so not counted as delayed.`}
      {clock.familiarOnly &&
        ` Since it was demonstrated, ${clock.correctSince === 1 ? 'the one correct answer was' : `all ${clock.correctSince} correct answers were`} on questions answered before: the review clock is kept going by familiar questions only. A question not seen before would show more.`}
    </>
  )
}

function NextAction({ concept, action, primary }: { concept: Concept; action: ConceptAction; primary: boolean }) {
  const { run, error } = useRunTarget()
  const [overriding, setOverriding] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <li className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{action.title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{action.reason}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={primary ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => run(action.target, concept.title)}
          >
            {action.target.kind === 'test-out'
              ? 'Start Test Out'
              : action.target.kind === 'practice'
                ? 'Answer'
                : 'Open'}
          </Button>
          {!overriding && (
            <Button variant="ghost" size="sm" onClick={() => setOverriding(true)}>
              Not now
            </Button>
          )}
        </div>
      </div>
      {overriding && (
        <div className="mt-3">
          <Textarea
            placeholder="Why? (optional, for your own record)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for setting this aside"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => overrideAction(concept.id, action, reason)}>
              Set aside for a week
            </Button>
            <Button size="sm" onClick={() => setOverriding(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Callout tone="warn" className="mt-3">
          {error}
        </Callout>
      )}
    </li>
  )
}

export function ConceptPage() {
  const { id = '' } = useParams()
  // Part 9B.1: the page loads only its own items (router: `conceptItems`). Lookups by id come from that
  // partial index; lists that must be complete (lessons, projects) come from the start-up metadata.
  const content = useContent()
  const meta = useMeta()
  const derived = useDerived()
  const shownOf = useShownStatus()
  const concept = content.knowledgeById.get(id)
  const actions = useConceptActions(concept)
  const state = useConceptState(concept)
  const clock = useReviewClock(concept)
  const { run, error } = useRunTarget()
  const [params, setParams] = useSearchParams()
  const book = useMemo(() => (concept ? conceptHandbook(concept, content) : undefined), [concept, content])
  const requested = params.get('view')
  if (!concept || !state || !book) {
    return (
      <EmptyState title="This concept does not exist" action={<ButtonLink to="/concepts">All concepts</ButtonLink>}>
        It may have been renamed or removed.
      </EmptyState>
    )
  }
  const view: HandbookView = isHandbookView(requested) && book.views.includes(requested) ? requested : 'overview'
  const e = derived.conceptEvidence.get(concept.id)
  const { shown, assessable } = evidenceSummary(concept, e)
  const domain = FOUNDATION_DOMAINS.find((d) => d.id === concept.domain)?.title ?? concept.domain
  const lessons = lessonsTeaching(concept.id, meta.lessons)
  const questionCount = concept.assessments.filter(
    (m) => m.kind === 'question' && content.questionById.has(m.id),
  ).length
  const missingPrereqs = concept.prerequisites.filter((p) => shownOf(p) !== 'shown')
  const dims = Object.entries(state.dimensions) as [
    DeclarableDimension,
    ConceptStateResult['dimensions'][DeclarableDimension] & {},
  ][]
  const link = (cid: string) => {
    const c = content.knowledgeById.get(cid)
    return c ? (
      <Link to={`/concepts/${cid}`} className="underline">
        {c.title}
      </Link>
    ) : (
      cid
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title={concept.title}
        description={concept.summary}
        actions={
          <>
            {questionCount >= 2 && (
              <Button
                variant="primary"
                onClick={() => run({ kind: 'test-out', conceptIds: [concept.id] }, concept.title)}
              >
                Test out
              </Button>
            )}
            <ButtonLink to="/concepts">All concepts</ButtonLink>
          </>
        }
      />
      {error && <Callout tone="warn">{error}</Callout>}
      <div className="flex flex-wrap gap-1.5 text-xs">
        <Badge>{domain}</Badge>
        <Badge tone={STATE_TONE[state.state]}>{CONCEPT_STATE_LABEL[state.state]}</Badge>
        {state.state === 'learning' && !state.enoughEvidence && <Badge>Not enough evidence</Badge>}
        {concept.review.status === 'draft' && <Badge tone="warn">Draft content</Badge>}
        {concept.aliases.length > 0 && <span className="text-muted">Also called: {concept.aliases.join(', ')}</span>}
      </div>
      <ComparedAndPaths conceptId={concept.id} />

      <ViewSwitch
        views={book.views}
        current={view}
        onChange={(v) => setParams(v === 'overview' ? {} : { view: v }, { replace: true })}
      />

      {view === 'connections' ? (
        <ConceptGraph key={concept.id} concept={concept} />
      ) : view !== 'overview' ? (
        <>
          <HandbookViewBody view={view} concept={concept} book={book} />
          {concept.readings.length > 0 && (
            <Card className="p-4">
              <References references={concept.readings} />
            </Card>
          )}
          <p className="text-xs text-muted">
            Reading these views is study: it is not counted as evidence. Your answers to the questions are.
            {concept.review.status === 'draft' ? ' This concept is a draft and has not been reviewed yet.' : ''}
          </p>
        </>
      ) : (
        <>
          <Callout tone={state.state === 'needs-practice' || state.state === 'needs-review' ? 'warn' : 'info'}>
            <span className="font-medium">{CONCEPT_STATE_LABEL[state.state]}.</span> {state.reason}
            {state.limitations.map((l) => (
              <span key={l} className="mt-1 block text-[13px]">
                {l}
              </span>
            ))}
          </Callout>
          <EvidenceBreakdown concept={concept} state={state} evidence={e} />

          <Card>
            <CardHeader
              title="What to do next"
              description="Suggestions from your answers, each with the reason. Setting one aside is recorded, and it is not suggested again for a week."
            />
            {actions.length ? (
              <ul className="divide-y divide-line">
                {actions.map((a, i) => (
                  <NextAction
                    key={`${a.rule}:${JSON.stringify(a.target)}`}
                    concept={concept}
                    action={a}
                    primary={i === 0}
                  />
                ))}
              </ul>
            ) : (
              <p className="p-4 text-sm text-muted">Nothing to suggest right now.</p>
            )}
          </Card>

          <JourneyCard concept={concept} />
          <CopyForCoach
            label="Copy for my Coach: explain this concept"
            build={() => conceptPrompt(concept, academyLink)}
          />

          <Card>
            <CardHeader
              title="Objectives"
              description={
                assessable
                  ? `${shown} of ${assessable} assessable objectives with a correct answer on your own. ${state.coverage.essentialShown} of ${state.coverage.essentialAssessable} essential objectives shown: a demonstrated concept needs all of them.`
                  : 'No item assesses these objectives yet.'
              }
            />
            <ul className="divide-y divide-line">
              {concept.objectives.map((o) => {
                const has = concept.assessments.some((m) => m.objective === o.id)
                const ok = e?.objectivesDemonstrated.includes(o.id)
                return (
                  <li key={o.id} className="flex flex-wrap items-start justify-between gap-2 p-4 text-sm">
                    <div className="min-w-0 flex-1">
                      <p>{o.text}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        Level {o.level}: {LEVEL_LABEL[o.level]} · {RELEVANCE_LABEL[o.relevance]}
                      </p>
                    </div>
                    <Badge tone={ok ? 'ok' : 'neutral'}>
                      {ok ? 'Correct on your own' : has ? 'Not yet shown' : 'No item yet'}
                    </Badge>
                  </li>
                )
              })}
            </ul>
          </Card>

          {concept.prerequisites.length > 0 && (
            <Card>
              <CardHeader
                title="Builds on"
                actions={
                  missingPrereqs.length > 0 && (
                    <Button
                      size="sm"
                      onClick={() => run({ kind: 'test-out', conceptIds: missingPrereqs }, concept.title)}
                    >
                      Test out of {missingPrereqs.length === 1 ? 'it' : `these ${missingPrereqs.length}`}
                    </Button>
                  )
                }
              />
              <ul className="space-y-1.5 p-4 text-sm">
                {concept.prerequisites.map((p) => (
                  <li key={p} className="flex flex-wrap items-center gap-2">
                    <ShownBadge conceptId={p} />
                    {link(p)}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Evidence by kind"
              description="Each kind is judged on its own, so strong evidence of one kind never hides missing evidence of another. Only independent answers count; assisted answers (guided practice, repeats within 18 hours) are shown but never counted."
            />
            {dims.length ? (
              <div className="overflow-x-auto p-4">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th className="py-1 pr-4 font-medium">Kind</th>
                      <th className="py-1 pr-4 font-medium">State</th>
                      <th className="py-1 pr-4 font-medium">Correct on your own</th>
                      <th className="py-1 pr-4 font-medium">Different questions</th>
                      <th className="py-1 pr-4 font-medium">Self-assessed</th>
                      <th className="py-1 font-medium">Assisted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dims.map(([d, s]) => {
                      const x = e?.byDimension[d]
                      return (
                        <tr key={d} className="border-t border-line">
                          <td className="py-1.5 pr-4">{DIMENSION_LABEL[d]}</td>
                          <td className="py-1.5 pr-4">
                            <Badge tone={DIMENSION_STATE_TONE[s.state]} title={s.reason}>
                              {DIMENSION_STATE_LABEL[s.state]}
                            </Badge>
                          </td>
                          <td className="py-1.5 pr-4 tabular-nums">
                            {x?.independentCorrect ?? 0} of {x?.independent ?? 0}
                          </td>
                          <td className="py-1.5 pr-4 tabular-nums">{x?.distinctItemsCorrect ?? 0}</td>
                          <td className="py-1.5 pr-4 tabular-nums">{x?.selfAssessed ?? 0}</td>
                          <td className="py-1.5 tabular-nums">{x?.assisted ?? 0}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <p className="mt-3 text-[13px]">
                  <span className="font-medium">Delayed retention: </span>
                  <RetentionNote state={state} clock={clock!} />
                </p>
              </div>
            ) : (
              <p className="p-4 text-sm text-muted">
                No answers on this concept yet. That says nothing about what you know.
              </p>
            )}
          </Card>

          <Card>
            <CardHeader title="Learn and practise" />
            <div className="space-y-3 p-4 text-sm">
              {lessons.length > 0 && (
                <div>
                  <p className="font-medium">Lessons</p>
                  <ul className="list-disc space-y-2 pl-5">
                    {lessons.map((l) => (
                      <li key={l.id}>
                        <Link to={`/lessons/${l.id}`} className="underline">
                          {l.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ConceptVisualizers conceptId={concept.id} />
              <ConceptProjects conceptId={concept.id} />
              {concept.resources.length > 0 && (
                <div>
                  <p className="font-medium">Study material</p>
                  <ul className="list-disc space-y-2 pl-5">
                    {concept.resources.map((r) => {
                      const to = resourceRoute(r)
                      const label = `${RESOURCE_DESCRIPTORS[r.kind].label}: ${r.kind === 'flashcard' ? r.id.replace(/^concept-/, '') : r.id}`
                      return (
                        <li key={`${r.kind}:${r.id}`}>
                          {to ? (
                            <Link to={to} className="underline">
                              {label}
                            </Link>
                          ) : (
                            label
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              <Collapsible title={`Questions and exercises that assess it (${concept.assessments.length})`}>
                <ul className="list-disc space-y-2 pl-5">
                  {concept.assessments.map((m) => {
                    const title =
                      m.kind === 'question'
                        ? content.questionById.get(m.id)?.title
                        : m.kind === 'exercise'
                          ? content.exerciseById.get(m.id)?.title
                          : m.kind === 'design'
                            ? content.designById.get(m.id)?.title
                            : content.incidentById.get(m.id)?.title
                    return (
                      <li key={`${m.kind}:${m.id}`}>
                        <Link to={resourceRoute(m)!} className="underline">
                          {title ?? m.id}
                        </Link>{' '}
                        <span className="text-xs text-muted">
                          ({m.dimensions.map((d) => DIMENSION_LABEL[d].toLowerCase()).join(', ')})
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </Collapsible>
              {(concept.related.length > 0 || concept.alternatives.length > 0) && (
                <p className="text-[13px]">
                  {concept.related.length > 0 && (
                    <>Related: {concept.related.map((r, i) => [i > 0 && ', ', <span key={r}>{link(r)}</span>])}. </>
                  )}
                  {concept.alternatives.length > 0 && (
                    <>
                      Alternatives:{' '}
                      {concept.alternatives.map((r, i) => [i > 0 && ', ', <span key={r}>{link(r)}</span>])}.
                    </>
                  )}
                </p>
              )}
            </div>
          </Card>

          {concept.readings.length > 0 && (
            <Card className="p-4">
              <References references={concept.readings} />
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function ViewSwitch({
  views,
  current,
  onChange,
}: {
  views: readonly HandbookView[]
  current: HandbookView
  onChange: (view: HandbookView) => void
}) {
  return (
    <nav aria-label="Ways to explore this concept" className="flex flex-wrap gap-1.5">
      {views.map((v) => (
        <Button
          key={v}
          size="sm"
          variant={v === current ? 'primary' : 'secondary'}
          aria-current={v === current ? 'page' : undefined}
          onClick={() => onChange(v)}
        >
          {HANDBOOK_VIEW_LABEL[v]}
        </Button>
      ))}
    </nav>
  )
}

/** Simulations that illustrate this concept: guided practice, never evidence. */
function ConceptVisualizers({ conceptId }: { conceptId: string }) {
  const content = useContent()
  const list = visualizersOf(conceptId, content.visualizers)
  if (!list.length) return null
  return (
    <div>
      <p className="font-medium">Interactive visualizers</p>
      <ul className="list-disc space-y-2 pl-5">
        {list.map((v) => (
          <li key={v.id}>
            <Link to={`/visualizers/${v.id}`} className="underline">
              {v.title}
            </Link>{' '}
            <span className="text-muted">
              (about {v.minutes} min; experiment and predict, then answer its questions for evidence)
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Comparison pages and knowledge paths that involve this concept. */
function ComparedAndPaths({ conceptId }: { conceptId: string }) {
  const meta = useMeta()
  const compared = comparisonsOf(conceptId, meta.comparisons)
  const paths = pathsThrough(conceptId, meta.paths, meta.lessons)
  if (!compared.length && !paths.length) return null
  return (
    <div className="space-y-1 text-sm">
      {compared.length > 0 && (
        <p>
          <span className="text-muted">Compared with look-alikes in: </span>
          {compared.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ' · '}
              <Link to={`/compare/${c.id}`} className="underline underline-offset-2">
                {c.title}
              </Link>
            </span>
          ))}
        </p>
      )}
      {paths.length > 0 && (
        <p>
          <span className="text-muted">On the knowledge paths: </span>
          {paths.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ' · '}
              <Link to={`/paths/${p.id}`} className="underline underline-offset-2">
                {p.title}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

/**
 * The specialization tracks: from the full content when it is loaded, otherwise their own small files
 * (Part 9B.1). Until they arrive, or if they cannot be loaded, the page shows no tracks and works on.
 */
function useSpecializationList(): readonly Specialization[] {
  const full = useContentIfLoaded()
  const [loaded, setLoaded] = useState<Specialization[]>()
  useEffect(() => {
    if (full) return
    let live = true
    loadSpecializations().then(
      (list) => live && setLoaded(list),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [full])
  return full?.specializations ?? loaded ?? []
}

/** Part 6: the projects that practise a concept and the specializations that include it. Study, not evidence. */
function ConceptProjects({ conceptId }: { conceptId: string }) {
  const meta = useMeta()
  const specializations = useSpecializationList()
  const projects = meta.projects.filter((p) => p.objectives.some((o) => o.concept === conceptId))
  const tracks = specializations.filter((s) => [...s.foundations, ...s.stages.flatMap((st) => st.concepts), ...s.advanced].includes(conceptId))
  if (!projects.length && !tracks.length) return null
  return (
    <div className="space-y-2">
      {projects.length > 0 && (
        <div>
          <p className="font-medium">Engineering projects that practise it</p>
          <ul className="list-disc space-y-2 pl-5">
            {projects.map((p) => (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`} className="underline">
                  {p.title}
                </Link>
                <span className="text-muted"> · built in your own environment; not evidence of what you know</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tracks.length > 0 && (
        <div>
          <p className="font-medium">Specializations that include it</p>
          <ul className="list-disc space-y-2 pl-5">
            {tracks.map((t) => (
              <li key={t.id}>
                <Link to={`/specializations/${t.id}`} className="underline">
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
