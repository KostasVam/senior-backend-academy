import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'staff-engineering',
  kind: 'extension',
  title: 'Staff engineering extension',
  summary:
    'An advanced pathway across the tracks that reuses existing material to practise the thinking behind staff-level work: architectural strategy, communicating decisions, migration planning, risk, operational trade-offs, cross-team dependencies and system evolution.',
  audience:
    'Senior engineers who have already worked through several tracks or have equivalent experience, and want to practise reasoning about whole systems and the people around them.',
  foundations: ['database-indexes', 'http-semantics', 'test-levels'],
  objectives: [
    'Compare how an architectural decision would be framed, with context, options, trade-offs and a recommendation, so another team can act on it.',
    'Describe how a trade-off would be explained to a reviewer, a peer team and a non-technical stakeholder.',
    'Plan a migration in reversible steps, with explicit risks and a rollback.',
    'Identify the main risks of a system from its failure, operations, readiness and threat reviews, and rank them.',
    'Weigh operational trade-offs such as availability, consistency, cost and complexity against stated requirements.',
    'Describe the dependencies between teams that a design creates and how to reduce their coupling.',
  ],
  stages: [
    {
      id: 'strategy',
      title: 'Architectural strategy and trade-offs',
      summary:
        'Choose structure by the pressures on it: requirements, team shape and cost of change. The review stages of the projects show the same exercise at small scale. These stages assume the earlier stages of the same project.',
      concepts: ['architecture-basics', 'requirements-and-nfrs', 'refactoring-and-technical-debt', 'modularity-coupling-cohesion'],
      steps: [
        { kind: 'project', ref: 'ferry-reservation/architecture', why: 'After the earlier stages of this project (concurrency and recovery): Architecture review and trade-offs for a small platform.' },
        { kind: 'project', ref: 'satellite-telemetry/review', why: 'After the earlier stages of this project (failures and load): An engineering review of a pipeline: what to keep, change and measure.' },
        { kind: 'design', ref: 'design-monolith-migration', why: 'Incremental modernisation of a lending monolith.' },
      ],
      practice: ['architecture-ddd/styles-evolution', 'architecture-ddd/boundaries', 'leadership/ownership-decisions'],
    },
    {
      id: 'communication',
      title: 'Technical leadership and communicating decisions',
      summary:
        'A decision is useful when others can read, challenge and carry it out. Code review, API contracts and regression tests are the day-to-day forms; the leadership questions cover ownership and influence. There is no longer-form writing exercise in the app.',
      concepts: ['code-review', 'api-contracts-and-errors', 'regression-tests'],
      steps: [
        { kind: 'lesson', ref: 'engineering-refactoring-and-code-review', why: 'Giving and receiving review, and refactoring safely.' },
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'A contract is a decision other teams depend on.' },
      ],
      practice: ['leadership/collaboration-influence', 'leadership/ownership-decisions'],
    },
    {
      id: 'migration',
      title: 'Migration planning',
      summary:
        'Plan for old and new running side by side: delivery strategy, data migration, outbox-style consistency and a rollback at every step.',
      concepts: ['deployment-strategies', 'transactional-outbox', 'application-configuration'],
      steps: [
        { kind: 'design', ref: 'design-monolith-migration', why: 'Seams, parallel running and data ownership in a lending monolith.' },
        { kind: 'comparison', ref: 'outbox-vs-dual-write-vs-2pc', why: 'The consistency options when data moves between systems.' },
        { kind: 'project', ref: 'event-pipeline/background', why: 'Why a dual write is unsafe, and the pattern that replaces it.' },
        { kind: 'project', ref: 'rest-api/schema', why: 'Schema migrations in a small, real service.' },
      ],
      practice: ['databases/migrations'],
    },
    {
      id: 'risk-operations',
      title: 'Risk and operational trade-offs',
      summary:
        'Read operations reviews for the risks they reveal: overload, cascading failure, weak redundancy. Decide how much reliability is worth, which findings block a launch, how to rank threats, and how to lead through an incident. These stages assume the earlier stages of the same project.',
      concepts: ['cascading-failure', 'availability-redundancy', 'rate-limiting', 'production-readiness'],
      steps: [
        { kind: 'lesson', ref: 'reliability-production-readiness', why: 'A readiness review that separates blocking findings from accepted risks with owners, and requires a rollback.' },
        { kind: 'lesson', ref: 'security-threat-model-cloud-sync', why: 'A ranked threat model of a real feature: the same ranking by likelihood and impact, applied to security risks. It assumes authentication, authorization and OAuth, which this extension does not teach.' },
        { kind: 'lesson', ref: 'security-privacy-by-design', why: 'The same feature seen as personal data: minimisation, retention and deletion as design decisions with owners.' },
        { kind: 'incident', ref: 'incident-retry-storm-cascade', why: 'A small outage amplified by retries across a whole shop.' },
        { kind: 'incident', ref: 'incident-migration-lock-queue', why: 'The incident is scored as usual; its leadership rehearsal is optional, self-assessed and never scored: roles, updates and the choice of which end of a lock chain to cut during a checkout outage.' },
        { kind: 'incident', ref: 'incident-lease-expiry-stale-writer', why: 'The incident is scored as usual; its leadership rehearsal is optional, self-assessed and never scored: stopping sales of affected products to repair inventory, and briefing the business owner first.' },
        { kind: 'incident', ref: 'incident-event-schema-semantic-break', why: 'The incident is scored as usual; its leadership rehearsal is optional, self-assessed and never scored: pausing billing to protect a replay window, and correcting credit notes with finance.' },
        { kind: 'incident', ref: 'incident-stale-reads-after-failover', why: 'The incident is scored as usual; its leadership rehearsal is optional, self-assessed and never scored: the recovery order after lost acknowledged writes, and telling tenants what changed.' },
        { kind: 'project', ref: 'rate-limiter/operate', why: 'After the earlier stages of this project (refill, expiry and failure): Operate and review a limiter: what the metrics said and what to change.' },
        { kind: 'project', ref: 'event-pipeline/operate', why: 'After the earlier stages of this project (failures and poison): Outage, backlog and review of an event pipeline.' },
      ],
      practice: ['sre/reliability-targets', 'sre/incident-recovery', 'leadership/delivery-incidents'],
    },
    {
      id: 'evolution-dependencies',
      title: 'Cross-team dependencies and system evolution',
      summary:
        'Every service boundary is also a team boundary. Synchronous calls couple teams in time; events and weaker consistency decouple them at a cost. Use the larger designs to practise naming those dependencies.',
      concepts: ['sync-async-communication', 'consistency-models', 'replication'],
      steps: [
        { kind: 'design', ref: 'design-event-driven-ecommerce', why: 'Events between teams: ownership, contracts and failure.' },
        { kind: 'design', ref: 'design-payment-processing', why: 'Many parties and failure modes in one flow.' },
        { kind: 'design', ref: 'design-notification-platform', why: 'A platform consumed by many teams.' },
      ],
      practice: ['system-design/scaling-tradeoffs', 'distributed-systems/transactions-messaging', 'leadership/collaboration-influence'],
    },
  ],
  advanced: ['hash-partitioning', 'coordination-basics', 'solid-principles'],
  projects: [
    { ref: 'ferry-reservation/architecture', why: 'Architecture review.' },
    { ref: 'satellite-telemetry/review', why: 'Engineering review of a pipeline.' },
    { ref: 'event-pipeline/operate', why: 'Operating and reviewing a pipeline.' },
    { ref: 'rate-limiter/operate', why: 'Operating and reviewing a limiter.' },
  ],
  goalId: 'lead-staff',
  boundaries: [
    'This extension does not infer Staff-level competence from project completion. Finishing the stages and questions shows that you have practised the material, not that you can lead across an organisation.',
    'It is not a promotion, a role assessment or a performance evaluation, and it does not map to any company\'s career ladder.',
    'It reuses existing material only. Leadership questions test recognition of good practice; strategy, influence and communication are learned on the job, with real teams.',
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: '5484496a2564feed',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
  },
})
