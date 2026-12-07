import type { Goal } from '@/domain/content/goal'

/**
 * Learning goals over the one concept registry and curriculum. Scopes and relevance overrides
 * are editorial judgements about what each goal needs, not interview-frequency statistics.
 * Validated by `npm run content:validate` (src/content-tools/goals.ts).
 */
export const GOALS: readonly Goal[] = [
  {
    id: 'cs-foundations',
    title: 'Computer science foundations',
    summary:
      'Discrete mathematics, how the machine and the operating system work, and the core data structures and algorithms that backend topics build on.',
    kind: 'scope',
    scope: {
      domains: ['discrete-math', 'computer-architecture', 'operating-systems', 'data-structures', 'algorithms'],
    },
    foundational: true,
  },
  {
    id: 'junior-backend',
    title: 'Junior backend fundamentals',
    summary:
      'Programming, data structures, databases, HTTP and networking basics, and testing, at foundational and applied depth.',
    kind: 'scope',
    scope: {
      domains: ['programming', 'data-structures', 'algorithms', 'databases', 'web-backend', 'networking', 'testing'],
      maxLevel: 2,
    },
    foundational: true,
  },
  {
    id: 'mid-backend',
    title: 'Mid-level backend fundamentals',
    summary:
      'The junior foundations plus transactions and concurrency, the request lifecycle, and the basics of distributed systems, up to engineering judgement.',
    kind: 'scope',
    scope: {
      domains: [
        'programming',
        'data-structures',
        'algorithms',
        'databases',
        'web-backend',
        'networking',
        'testing',
        'operating-systems',
        'distributed-systems',
      ],
      maxLevel: 3,
    },
  },
  {
    id: 'senior-backend',
    title: 'Senior backend engineering',
    summary:
      'The whole backend curriculum at every depth, ordered by the accelerated senior track: correctness details, distributed-systems trade-offs and production judgement.',
    kind: 'scope',
    scope: {},
    trackId: 'senior-backend-accelerated',
  },
  {
    id: 'java-backend',
    title: 'Java backend engineering',
    summary:
      'Java and the JVM, collections, concurrency, Spring and Hibernate, with the database and request-handling foundations a Java service depends on.',
    kind: 'scope',
    scope: {
      domains: ['java', 'programming', 'databases', 'web-backend'],
      modules: ['java-jvm', 'collections-streams', 'concurrency', 'spring-hibernate'],
    },
    relevance: { 'garbage-collection': 'expected', 'jvm-memory-areas': 'essential', 'managed-memory-leak': 'expected' },
  },
  {
    id: 'python-backend',
    title: 'Python backend engineering',
    summary:
      'Python internals and concurrency, with the programming, database and request-handling foundations a Python service depends on.',
    kind: 'scope',
    scope: { domains: ['python', 'programming', 'databases', 'web-backend'], modules: ['python'] },
  },
  {
    id: 'distributed-systems',
    title: 'Distributed systems',
    summary:
      'Messaging and logs, delivery guarantees, idempotency, partitioning, retries and timeouts, and the networking and database behaviour underneath them.',
    kind: 'scope',
    scope: {
      domains: ['distributed-systems', 'networking'],
      modules: ['distributed-systems', 'kafka', 'rabbitmq', 'redis-caching'],
    },
    relevance: { 'kafka-partitions-ordering': 'essential', 'transactional-outbox': 'essential' },
  },
  {
    id: 'financial-systems',
    title: 'Financial systems engineering',
    summary:
      'Exact money arithmetic, rounding and allocation, ledger invariants and reconciliation, and the transaction and idempotency guarantees that protect balances.',
    kind: 'scope',
    scope: {
      concepts: [
        'floating-point',
        'decimal-arithmetic',
        'rounding-modes',
        'money-representation',
        'financial-invariants',
        'reconciliation',
        'idempotency',
        'lost-update',
        'transaction-acid',
      ],
      modules: ['financial'],
    },
    relevance: {
      'floating-point': 'essential',
      'decimal-arithmetic': 'essential',
      'rounding-modes': 'essential',
      'money-representation': 'essential',
      'financial-invariants': 'essential',
      reconciliation: 'essential',
    },
  },
  {
    id: 'system-design',
    title: 'System design',
    summary:
      'Designing services end to end: capacity, data and messaging choices, consistency and failure handling, practised in the System Design Studio.',
    kind: 'scope',
    scope: {
      domains: ['distributed-systems'],
      modules: ['system-design', 'architecture-ddd', 'distributed-systems'],
    },
  },
  {
    id: 'production-engineering',
    title: 'Production engineering',
    summary:
      'Operating services: memory and resource limits, timeouts and retries, observability and incident response, practised in the Production Incident Lab.',
    kind: 'scope',
    scope: {
      domains: ['operating-systems', 'linux-infrastructure'],
      modules: ['sre', 'infrastructure'],
      concepts: ['timeouts', 'retries-backoff', 'db-connection-pool', 'managed-memory-leak'],
    },
    relevance: {
      'jvm-memory-areas': 'essential',
      'managed-memory-leak': 'essential',
      'db-connection-pool': 'essential',
    },
  },
  {
    id: 'lead-staff',
    title: 'Lead and staff engineering',
    summary:
      'Architecture and design judgement, system design, and the leadership topics of ownership, decisions and incidents.',
    kind: 'scope',
    scope: { modules: ['leadership', 'architecture-ddd', 'system-design'] },
  },
  {
    id: 'complete',
    title: 'Complete curriculum',
    summary: 'Everything in the academy, foundations included, with no filter on domain, module or level.',
    kind: 'scope',
    scope: {},
  },
  {
    id: 'interview-tomorrow',
    title: 'Interview tomorrow',
    summary:
      'No new material. Clear confident mistakes, review what is due on essential topics, and rehearse answering aloud.',
    kind: 'interview',
    scope: {},
    horizonDays: 1,
  },
  {
    id: 'interview-3-days',
    title: 'Interview in three days',
    summary:
      'Repair mistakes and refresh essential topics; new material only where it is essential. One rehearsal a day.',
    kind: 'interview',
    scope: {},
    horizonDays: 3,
  },
  {
    id: 'interview-7-days',
    title: 'Interview in seven days',
    summary:
      'Essential and expected topics first, short delayed checks on what is already shown, and regular rehearsal.',
    kind: 'interview',
    scope: {},
    horizonDays: 7,
  },
  {
    id: 'custom-interview',
    title: 'Custom interview preparation',
    summary:
      'Uses the interview date and the priority technologies from the plan settings, and the same rules as the other interview goals.',
    kind: 'interview',
    scope: {},
    usePriorities: true,
  },
]

export const GOAL_BY_ID: ReadonlyMap<string, Goal> = new Map(GOALS.map((g) => [g.id, g]))
