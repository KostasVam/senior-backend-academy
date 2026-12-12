import type { Track } from '@/domain/content/schema'

/**
 * Accelerated track for an experienced Java/Python backend engineer.
 * Stages follow the seventeen priority areas; interview scenarios are generic and fictional.
 */
const track: Track = {
  id: 'senior-backend-accelerated',
  title: 'Accelerated track: senior Java/Python backend',
  audience:
    'For an engineer who already ships Java and Python services and wants to be sharp on the topics senior, lead and staff interviews probe hardest: the details that decide correctness (collections, money, concurrency, transactions), the distributed-systems trade-offs behind event-driven designs, and the judgement needed to lead migrations and incidents. Work the stages in order; each one exits when its subtopics reach 60% mastery with at least three quarters of them tested.',
  stages: [
    {
      id: 'collections-maps',
      title: 'Collections, Streams, Map.merge and computeIfAbsent',
      rationale:
        'Live-coding rounds and code reviews lean on the collections API constantly. Know what `HashMap` does on a collision, when `merge` removes an entry, why `computeIfAbsent` on a `ConcurrentHashMap` must stay short, and how downstream collectors compose. Small mistakes here read as a lack of fluency.',
      focus: [{ module: 'collections-streams' }, { module: 'java-jvm', subtopics: ['object-contracts'] }],
      designIds: [],
      incidentIds: [],
    },
    {
      id: 'money-correctness',
      title: 'BigDecimal precision and financial calculation correctness',
      rationale:
        'Rounding mode, scale, day-count conventions and where rounding happens are the questions that separate engineers who have owned money code from those who have not. Expect to defend why balances are derived from immutable postings and how a historical correction is made auditable.',
      focus: [{ module: 'financial' }, { module: 'python', subtopics: ['object-model'] }],
      designIds: ['design-interest-accrual-engine', 'design-double-entry-ledger'],
      incidentIds: [],
    },
    {
      id: 'complexity',
      title: 'Algorithm complexity analysis',
      rationale:
        'Interviewers rarely ask for exotic algorithms at this level, but they do expect you to spot a hidden quadratic loop, reason about amortised cost and pick the right structure for a backend requirement without hesitation.',
      focus: [{ module: 'algorithms', subtopics: ['complexity-analysis', 'core-structures'] }],
      designIds: [],
      incidentIds: [],
    },
    {
      id: 'concurrency',
      title: 'Java concurrency and the memory model',
      rationale:
        'Happens-before, safe publication, pool sizing and back-pressure come up in almost every senior Java loop, now with virtual threads as a follow-up. Be ready to explain why a fix is correct, not only that it works.',
      focus: [{ module: 'concurrency' }],
      designIds: [],
      incidentIds: ['incident-jvm-memory-leak', 'incident-thread-pool-starvation'],
    },
    {
      id: 'python-internals',
      title: 'Python internals and concurrency',
      rationale:
        'For mixed Java/Python roles, expect questions on the GIL and free-threading, asyncio pitfalls, closures, mutability and the data model. Explain when threads, processes or an event loop fit a workload.',
      focus: [{ module: 'python', subtopics: ['runtime-concurrency', 'functions-protocols'] }],
      designIds: [],
      incidentIds: [],
    },
    {
      id: 'spring-hibernate',
      title: 'Spring transaction propagation, proxies and Hibernate persistence and locking',
      rationale:
        'Self-invocation, rollback-only surprises, propagation choices, N+1 queries, batching and optimistic versus pessimistic locking are the classic deep-dive topics. Tie each one to the proxy and persistence-context mechanics underneath.',
      focus: [{ module: 'spring-hibernate', subtopics: ['container-proxies', 'transactions', 'jpa-persistence'] }],
      designIds: [],
      incidentIds: ['incident-hibernate-n-plus-one', 'incident-hikari-pool-exhaustion'],
    },
    {
      id: 'transactions-migrations',
      title: 'PostgreSQL and Oracle transactions, and database migrations',
      rationale:
        'Isolation levels behave differently across engines, and write skew catches people who assume repeatable read is enough. Zero-downtime schema changes (expand and contract, lock timeouts, concurrent index builds) are the practical half of the same topic.',
      focus: [{ module: 'databases', subtopics: ['transactions-isolation', 'migrations', 'indexing-plans'] }],
      designIds: [],
      incidentIds: ['incident-postgres-deadlocks', 'incident-migration-lock-queue'],
    },
    {
      id: 'kafka-events',
      title: 'Kafka architecture, delivery guarantees and event-driven microservices',
      rationale:
        'Replication, acks and min ISR, consumer groups and rebalancing, transactions and their limits, outbox and inbox patterns. The senior signal is knowing where "exactly once" stops and what makes a consumer safe to replay.',
      focus: [{ module: 'kafka' }, { module: 'distributed-systems', subtopics: ['transactions-messaging'] }, { module: 'rabbitmq', subtopics: ['messaging-models'] }],
      designIds: ['design-event-driven-ecommerce', 'design-order-management'],
      incidentIds: [
        'incident-kafka-duplicate-processing',
        'incident-kafka-rebalance-loop',
        'incident-outbox-publishing-stall',
        'incident-kafka-hot-partition',
        'incident-event-schema-semantic-break',
      ],
    },
    {
      id: 'consistency-idempotency',
      title: 'Distributed consistency and idempotency',
      rationale:
        'Consistency models, quorums, clocks and the failure modes of retries. Idempotency keys appear in API design, ledger postings, consumers and payment flows; be able to design one end to end, including the race between two identical requests.',
      focus: [
        { module: 'distributed-systems', subtopics: ['consistency-models', 'consensus-coordination', 'resilience'] },
        { module: 'networking-api', subtopics: ['http-semantics'] },
        { module: 'redis-caching', subtopics: ['locks-limits-idempotency'] },
      ],
      designIds: ['design-idempotency-service', 'design-bank-transfer', 'design-payment-processing'],
      incidentIds: ['incident-retry-storm-cascade', 'incident-lease-expiry-stale-writer', 'incident-stale-reads-after-failover'],
    },
    {
      id: 'modernisation',
      title: 'Legacy system modernisation',
      rationale:
        'Staff-level loops ask how you would move a large system without stopping delivery: bounded contexts, data ownership, strangler fig, anti-corruption layers, and when a modular monolith is the better answer.',
      focus: [{ module: 'architecture-ddd' }],
      designIds: ['design-monolith-migration'],
      incidentIds: [],
    },
    {
      id: 'design-communication',
      title: 'System design communication',
      rationale:
        'Structure the conversation: requirements, estimates, a first design, then deliberate trade-offs and failure handling. Practise narrating, not only drawing. Work at least two full lab scenarios end to end with the failure injections.',
      focus: [{ module: 'system-design' }],
      designIds: ['design-financial-reconciliation', 'design-job-scheduler'],
      incidentIds: [],
    },
  ],
  interviewScenarios: [
    {
      id: 'financial-engine-owner',
      title: 'Owning a financial calculation engine',
      narrative:
        'You lead the team behind a fictional lender’s interest and fee engine. An interviewer wants to understand how you keep calculations correct, how you prove it, and what you did when a defect reached customers.',
      questionIds: ['leadership-ownership-001', 'financial-accrual-001', 'financial-ledger-004', 'financial-ledger-003'],
      designIds: ['design-interest-accrual-engine', 'design-double-entry-ledger'],
      talkingPoints: [
        'Correctness controls: golden test cases agreed with finance, property-based tests, reconciliation against independent totals',
        'Explicit rounding policy: where rounding happens, which mode, and why it is written down',
        'Reproducibility: versioned rates and rules so any past figure can be recalculated',
        'Corrections as new postings with an audit trail, never edits to history',
        'How you communicated impact and remediation to non-engineers',
      ],
      pitfalls: ['Describing only the happy path and never a defect you owned', 'Claiming floating point "was fine" for money', 'Fixing data in place without an audit trail'],
    },
    {
      id: 'monolith-decomposition',
      title: 'Decomposing a monolith',
      narrative:
        'A fictional company runs a ten-year-old monolith that every team deploys together. You are asked how you would decide whether and how to split it, and how you would keep shipping features during the move.',
      questionIds: ['leadership-delivery-002', 'arch-styles-003', 'arch-tactical-003'],
      designIds: ['design-monolith-migration'],
      talkingPoints: [
        'Start from the problem: deployment coupling, team autonomy, scaling hot spots, not fashion',
        'Find seams with domain boundaries and data ownership before drawing services',
        'Strangler fig with routing at the edge, dual running, and measurable exit criteria per slice',
        'Consider a modular monolith first; extract only where independence pays for the operational cost',
      ],
      pitfalls: ['Proposing a big-bang rewrite', 'Splitting by technical layer instead of by domain', 'Ignoring shared database tables until the end'],
    },
    {
      id: 'service-boundaries',
      title: 'Defining microservice boundaries',
      narrative:
        'You join a fictional platform where three services share one database and every change needs a cross-team release. The interviewer asks how you would redraw the boundaries and handle workflows that span them.',
      questionIds: ['arch-boundaries-001', 'distsys-txmsg-004', 'networking-api-003'],
      designIds: ['design-event-driven-ecommerce', 'design-order-management'],
      talkingPoints: [
        'Boundaries follow business capabilities and invariants, with one owner per piece of data',
        'Cross-service workflows as sagas with explicit compensation, coordinated through an outbox',
        'Synchronous calls only where the caller truly needs the answer now; events otherwise',
        'Contract evolution rules and consumer-driven contract tests between teams',
      ],
      pitfalls: ['Entity services (one service per table) that chat constantly', 'Distributed transactions across services', 'Sharing a database "temporarily" with no plan to stop'],
    },
    {
      id: 'migration-standards',
      title: 'Introducing database migration standards',
      narrative:
        'After a schema change locked a busy table during business hours at a fictional company, you are asked to introduce migration standards across several teams that do not report to you.',
      questionIds: ['leadership-collab-003', 'databases-migrations-003', 'testing-strategy-001'],
      designIds: [],
      talkingPoints: [
        'Expand and contract as the default; destructive steps only after all readers have moved',
        'Guardrails in CI: lock timeouts, concurrent index builds, checks against forbidden operations',
        'Influence without authority: a short written standard, a pilot team, and tooling that makes the safe path the easy one',
        'Measure adoption and incidents before and after',
      ],
      pitfalls: ['Mandating a process with no tooling behind it', 'Treating migrations as a DBA problem rather than an application release concern', 'Editing migrations that production has already applied'],
    },
    {
      id: 'production-failures',
      title: 'Investigating production failures',
      narrative:
        'The interviewer describes a fictional payments service with rising latency and intermittent errors after a routine deployment, and asks how you would lead the response and what you would change afterwards.',
      questionIds: ['leadership-delivery-001', 'java-gc-003', 'sre-targets-003', 'sre-observability-002'],
      designIds: [],
      talkingPoints: [
        'Mitigate first (roll back, shed load, fail over), then diagnose; say who owns which role',
        'Hypothesis-driven investigation: what evidence would confirm or rule out each cause',
        'Use metrics, traces and logs together; know which signal answers which question',
        'Blameless postmortem with owned, dated actions; alerts tied to user-facing symptoms',
        'Practise with the Production Incident Lab scenarios to rehearse the order of investigation',
      ],
      pitfalls: ['Debugging in production before stopping the bleeding', 'Changing several things at once so the cause is never confirmed', 'A postmortem that blames a person or ends without owned actions'],
    },
  ],
}

export default track
