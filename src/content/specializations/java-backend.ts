import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'java-backend',
  kind: 'track',
  title: 'Java backend engineering',
  summary:
    'Java and the JVM for backend services: language semantics, collections and streams, memory and garbage collection, concurrency, Spring and transactions, SQL and Hibernate persistence, testing and performance.',
  audience:
    'Developers who know basic Java syntax and want to work on Spring and PostgreSQL services. Assumes you can read Java and run a small program.',
  foundations: ['hash-table', 'hash-function', 'big-o-notation', 'thread', 'stack-and-heap', 'http-semantics'],
  objectives: [
    'Predict Java behaviour around boxing, strings, equality, exceptions and generics.',
    'Choose collections and write stream pipelines, and explain HashMap internals.',
    'Explain JVM memory areas and garbage collection, and diagnose a memory leak or OOM kill.',
    'Write thread-safe code with locks and executors, size a thread pool, and recognise where concurrent maps and atomics fit.',
    'Recognise where Spring transaction boundaries apply and why proxies change behaviour.',
    'Design persistence with SQL, indexes and optimistic locking, and recognise the N+1 problem.',
    'Test a service at unit and integration level and reason about latency and throughput.',
  ],
  stages: [
    {
      id: 'language',
      title: 'Java language fundamentals',
      summary:
        'What Java source becomes and how it behaves: bytecode and class loading, primitives and boxing, strings, equality and hash codes, exceptions, generics, records and immutability.',
      concepts: ['java-compilation-and-class-loading', 'java-primitives-and-boxing', 'java-strings', 'java-exceptions', 'java-generics', 'java-records-and-immutability', 'object-equality-hashing'],
      steps: [
        { kind: 'lesson', ref: 'java-language-semantics', why: 'Bytecode, initialisation, boxing, strings and lambdas.' },
        { kind: 'lesson', ref: 'java-exceptions-generics-streams-records', why: 'Failure policy, generics, records and immutability.' },
      ],
      practice: ['java-jvm/language-types', 'java-jvm/object-contracts'],
    },
    {
      id: 'collections',
      title: 'Collections and streams',
      summary:
        'How HashMap and sets work, how to choose a collection, and how lazy stream pipelines, collectors and Optional behave.',
      concepts: ['java-hashmap', 'java-streams', 'hash-aggregation'],
      steps: [
        { kind: 'lesson', ref: 'hash-tables-and-hashmap', why: 'From buckets to the Java HashMap: collisions, treeification and resizing.' },
        { kind: 'visualizer', ref: 'hash-tables', why: 'Collisions and resizing step by step.' },
        { kind: 'exercise', ref: 'exercise-py-top-k', why: 'Counting and top-k in Python; the same hash-count-heap idea applies to Java collections.' },
      ],
      practice: ['collections-streams/map-internals', 'collections-streams/collection-choice', 'collections-streams/stream-mechanics', 'collections-streams/aggregation'],
    },
    {
      id: 'jvm',
      title: 'The JVM: memory and garbage collection',
      summary:
        'JVM memory areas and how they map to OS memory, generational garbage collection and pauses, and how managed-memory leaks and container kills present in production.',
      concepts: ['jvm-memory-areas', 'garbage-collection', 'managed-memory-leak'],
      steps: [
        { kind: 'lesson', ref: 'processes-threads-and-jvm-memory', why: 'Stack, heap, JVM memory areas, collection and leaks.' },
        { kind: 'visualizer', ref: 'process-memory', why: 'Frames, the heap, collection and resident pages.' },
        { kind: 'incident', ref: 'incident-jvm-memory-leak', why: 'A service that slows over days until the heap runs out.' },
        { kind: 'incident', ref: 'incident-k8s-oomkilled', why: 'Pods killed although the Java heap is never full.' },
      ],
      practice: ['java-jvm/jvm-runtime', 'java-jvm/gc-diagnostics'],
    },
    {
      id: 'concurrency',
      title: 'Concurrency',
      summary:
        'Shared mutable state, locks and monitors, concurrent maps and atomics, and executors: queues, sizing, saturation and shutdown.',
      concepts: ['shared-mutable-state', 'synchronization', 'concurrent-hash-map', 'executors-thread-pools', 'deadlock'],
      steps: [
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Taking turns with locks, then sizing a thread pool.' },
        { kind: 'visualizer', ref: 'java-thread-interleaving', why: 'Lost increments, monitors, CAS and deadlock.' },
        { kind: 'project', ref: 'lru-cache/concurrency', why: 'After the earlier stages of this project (eviction): Make a data structure safe for concurrent use (the project is in Java).' },
      ],
      practice: ['concurrency/memory-model', 'concurrency/locks-atomics', 'concurrency/executors-async', 'concurrency/coordination-virtual-threads'],
    },
    {
      id: 'spring-web',
      title: 'Spring and the web layer',
      summary:
        'Dependency injection, proxies and @Transactional boundaries, request threads and connection pools, and a REST API with validation and clear error contracts. Spring itself has few registry concepts, so most Spring coverage is through practice questions.',
      concepts: ['spring-transaction-boundaries', 'dependency-injection-and-inversion', 'rest-resource-design', 'api-contracts-and-errors', 'request-validation', 'server-thread-pool', 'db-connection-pool'],
      steps: [
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'Resources, pagination, JSON, contracts, errors and validation.' },
        { kind: 'project', ref: 'rest-api/create-and-read', why: 'After the earlier stages of this project (schema): Create, read and error handling in Spring Boot.' },
        { kind: 'incident', ref: 'incident-hikari-pool-exhaustion', why: 'Checkout times out while the database looks idle: pool exhaustion.' },
      ],
      practice: ['spring-hibernate/container-proxies', 'spring-hibernate/transactions', 'spring-hibernate/web-cloud'],
    },
    {
      id: 'persistence',
      title: 'SQL and Hibernate persistence',
      summary:
        'SQL queries, constraints, indexes and plans, transactions and isolation, and optimistic locking as used through JPA. Hibernate specifics (lazy loading, N+1) are covered by an incident and practice questions.',
      concepts: ['sql-dml-basics', 'sql-joins-subqueries', 'relational-integrity', 'database-indexes', 'query-execution-plans', 'transaction-acid', 'isolation-levels', 'lost-update', 'optimistic-locking'],
      steps: [
        { kind: 'lesson', ref: 'data-relational-model-and-sql', why: 'Core SQL: joins, aggregates and NULL.' },
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Index design and reading a query plan.' },
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Isolation and lost updates.' },
        { kind: 'comparison', ref: 'optimistic-vs-pessimistic-locking', why: 'When version checks beat row locks.' },
        { kind: 'incident', ref: 'incident-hibernate-n-plus-one', why: 'Order list latency grows with the number of rows: the N+1 select problem.' },
        { kind: 'project', ref: 'rest-api/update-and-retire', why: 'Optimistic locking on updates in a Spring Boot service.' },
      ],
      practice: ['spring-hibernate/jpa-persistence', 'databases/sql-modeling', 'databases/indexing-plans'],
    },
    {
      id: 'testing',
      title: 'Testing services',
      summary:
        'Designing test cases from a lesson; test levels, test doubles and determinism are practice questions only (testing/strategy-design, testing/integration-contracts).',
      concepts: ['test-case-design', 'test-levels', 'test-doubles', 'deterministic-tests'],
      steps: [
        { kind: 'lesson', ref: 'testing-test-case-design', why: 'Structure, partitions, boundaries and regression tests.' },
        { kind: 'project', ref: 'rest-api/persistence', why: 'After the earlier stages of this project (schema): Restart, failure and review of a service with a real database.' },
      ],
      practice: ['testing/strategy-design', 'testing/integration-contracts'],
    },
    {
      id: 'performance',
      title: 'Performance and reliable pipelines',
      summary:
        'Latency, throughput and rate limiting, then the idempotency and outbox patterns that keep Kafka-based Java services correct. Profiling tools are not covered; performance here means reasoning with queues, limits and delivery guarantees.',
      concepts: ['latency-throughput', 'rate-limiting', 'idempotency', 'delivery-guarantees', 'transactional-outbox'],
      steps: [
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Latency, throughput and failure in one lesson.' },
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Delivery guarantees, idempotency and the outbox.' },
        { kind: 'project', ref: 'rate-limiter/concurrency', why: 'After the earlier stages of this project (bucket): Many instances sharing one limit.' },
        { kind: 'project', ref: 'event-pipeline/outbox', why: 'Write the event in the business transaction.' },
        { kind: 'project', ref: 'event-pipeline/consumer', why: 'After the earlier stages of this project (relay): An idempotent consumer.' },
      ],
      practice: ['kafka/delivery-semantics', 'redis-caching/locks-limits-idempotency'],
    },
  ],
  advanced: ['timeouts', 'retries-backoff', 'circuit-breakers', 'cascading-failure'],
  projects: [
    { ref: 'rest-api', why: 'Spring Boot and PostgreSQL: schema, pagination, optimistic locking and a batch transaction.' },
    { ref: 'rate-limiter', why: 'A Redis-backed limiter shared by several service instances.' },
    { ref: 'event-pipeline', why: 'An outbox, a relay and an idempotent consumer on Kafka.' },
  ],
  capstone: { project: 'event-pipeline', why: 'It combines transactions, concurrency, Kafka and failure handling in a Java service; rest-api is a good first project before it.' },
  goalId: 'java-backend',
  boundaries: [
    'This is not a complete Java language reference and not a certification; it targets the semantics that cause backend bugs.',
    'Spring, Hibernate and JVM tuning are covered mainly by practice questions and incidents, not by dedicated lessons, so coverage is limited.',
    'Performance work here is conceptual; profilers, benchmarks and GC tuning flags are not taught.',
  ],
  review: {
    status: 'reviewed',
    method: 'reasoning',
    on: '2026-12-11',
    by: 'second-model',
    checks: ['claims', 'references'],
    limitations:
      'Two second models checked every reference, why, summary, objective and boundary against the items; a further model agent applied their findings, checked by the validator (references, assessability, goal scope, project-stage order) without a re-review. No human review.',
    fingerprint: 'a3e00e0f2c35bdf4',
  },
})
