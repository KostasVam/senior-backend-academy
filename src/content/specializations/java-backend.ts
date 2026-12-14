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
    'Write thread-safe code with locks and executors, size a thread pool, test a race deterministically, and recognise where concurrent maps and atomics fit.',
    'Recognise where Spring transaction boundaries apply, why proxies change behaviour, and what each propagation commits when part of the work fails.',
    'Design persistence with SQL constraints, indexes and optimistic locking, predict when Hibernate writes, and recognise the N+1 problem.',
    'Keep every read and write inside the caller\'s tenant, and store passwords as slow, salted hashes.',
    'Write tests that catch planted faults, test a service at unit and integration level, and investigate latency from a measured baseline.',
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
        'Shared mutable state, locks and monitors, concurrent maps and atomics, and executors: queues, sizing, saturation and shutdown. Races are tested by scripting the interleaving instead of hoping a stress test hits it.',
      concepts: ['shared-mutable-state', 'synchronization', 'concurrent-hash-map', 'executors-thread-pools', 'deadlock'],
      steps: [
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Taking turns with locks, then sizing a thread pool.' },
        { kind: 'lesson', ref: 'concurrency-testing-and-cancellation', why: 'Forcing an interleaving in a test so a race fails every run, and shutting an executor down without hanging or losing tasks.' },
        { kind: 'visualizer', ref: 'java-thread-interleaving', why: 'Lost increments, monitors, CAS and deadlock.' },
        { kind: 'visualizer', ref: 'thread-pool-saturation', why: 'A fixed pool and its queue under a burst: predict waits, rejections and recovery as utilisation nears 100%.' },
        { kind: 'lesson', ref: 'concurrency-thread-dump-diagnosis', why: 'Read real thread dumps: a printed deadlock cycle, contention and starvation, and why successive dumps are compared before a restart.' },
        { kind: 'incident', ref: 'incident-thread-pool-starvation', why: 'A fixed pool stops completing anything after a short burst: tasks that join subtasks queued in the same pool, diagnosed from successive thread dumps.' },
        { kind: 'exercise', ref: 'exercise-py-scripted-interleaving', why: 'Write a test that exposes a lost update on every run by choosing the schedule; Python, but the technique carries to Java.' },
        { kind: 'project', ref: 'lru-cache/concurrency', why: 'After the earlier stages of this project (eviction): Make a data structure safe for concurrent use (the project is in Java).' },
      ],
      practice: ['concurrency/memory-model', 'concurrency/locks-atomics', 'concurrency/executors-async', 'concurrency/coordination-virtual-threads'],
    },
    {
      id: 'spring-web',
      title: 'Spring and the web layer',
      summary:
        'Dependency injection, proxies and @Transactional boundaries, propagation when part of the work fails, request threads and connection pools, a REST API with validation and clear error contracts, and the attacks a web layer must refuse. Spring itself has few registry concepts, so most Spring coverage is through practice questions.',
      concepts: ['spring-transaction-boundaries', 'dependency-injection-and-inversion', 'rest-resource-design', 'api-contracts-and-errors', 'request-validation', 'server-thread-pool', 'db-connection-pool'],
      steps: [
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'Resources, pagination, JSON, contracts, errors and validation.' },
        { kind: 'lesson', ref: 'spring-transaction-propagation-and-partial-failure', why: 'What commits and what rolls back under REQUIRED, REQUIRES_NEW and NESTED when one part of a unit of work fails.' },
        { kind: 'lesson', ref: 'security-request-attacks', why: 'SSRF, CSRF, CORS, deserialization, replay and broken access control: the attacks a web layer must refuse.' },
        { kind: 'project', ref: 'rest-api/create-and-read', why: 'After the earlier stages of this project (schema): Create, read and error handling in Spring Boot.' },
        { kind: 'incident', ref: 'incident-hikari-pool-exhaustion', why: 'Checkout times out while the database looks idle: pool exhaustion.' },
      ],
      practice: ['spring-hibernate/container-proxies', 'spring-hibernate/transactions', 'spring-hibernate/web-cloud'],
    },
    {
      id: 'persistence',
      title: 'SQL and Hibernate persistence',
      summary:
        'SQL queries, constraints, indexes and plans, transactions and isolation, optimistic locking as used through JPA, and the persistence context that decides when Hibernate writes. The N+1 problem is covered by an incident and practice questions. The stage scopes every query to the caller\'s tenant, and a closing design scales that boundary to a whole platform.',
      concepts: ['sql-dml-basics', 'sql-joins-subqueries', 'relational-integrity', 'database-indexes', 'query-execution-plans', 'transaction-acid', 'isolation-levels', 'lost-update', 'optimistic-locking', 'persistence-context', 'authentication-and-authorization', 'password-storage'],
      steps: [
        { kind: 'lesson', ref: 'data-relational-model-and-sql', why: 'Core SQL: joins, aggregates and NULL.' },
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Index design and reading a query plan.' },
        { kind: 'exercise', ref: 'exercise-sql-schema-constraints', why: 'Write DDL whose keys and checks refuse every invalid row, graded by which inserts and one delete the database accepts.' },
        { kind: 'exercise', ref: 'exercise-sql-index-workload', why: 'Choose at most two indexes for a three-query workload, graded by the plans and buffer counts PostgreSQL reports.' },
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Isolation and lost updates.' },
        { kind: 'lesson', ref: 'jpa-persistence-context', why: 'Entity states, dirty checking, flush, merge and lazy loading, from the SQL Hibernate really sends.' },
        { kind: 'comparison', ref: 'optimistic-vs-pessimistic-locking', why: 'When version checks beat row locks.' },
        { kind: 'incident', ref: 'incident-hibernate-n-plus-one', why: 'Order list latency grows with the number of rows: the N+1 select problem.' },
        { kind: 'project', ref: 'rest-api/update-and-retire', why: 'Optimistic locking on updates in a Spring Boot service.' },
        { kind: 'lesson', ref: 'security-tenant-isolation', why: 'Where a tenant boundary leaks (queries, unique constraints, caches, messages) and the structural controls the tenant-isolation stage applies.' },
        { kind: 'lesson', ref: 'security-password-storage', why: 'Salts, work factors and rehashing at login: what the password encoder of the tenant-isolation stage must do.' },
        { kind: 'project', ref: 'rest-api/tenant-isolation', why: 'After the earlier stages of this project (list and batch): Take the tenant from the caller, scope every query and unique constraint to it, and store passwords as Argon2id or scrypt hashes.' },
        { kind: 'design', ref: 'design-multi-tenant-fleet-saas', why: 'The tenant boundary from one service to a whole platform: isolation models, noisy neighbours, per-tenant restore and deletion.' },
      ],
      practice: ['spring-hibernate/jpa-persistence', 'databases/sql-modeling', 'databases/indexing-plans'],
    },
    {
      id: 'testing',
      title: 'Testing services',
      summary:
        'Designing test cases, then writing tests yourself: the grader runs them against a correct implementation and planted faulty ones. Test levels, test doubles and deterministic fault injection have a lesson; integration and contract tests are practice questions (testing/integration-contracts).',
      concepts: ['test-case-design', 'test-levels', 'test-doubles', 'deterministic-tests', 'test-coverage'],
      steps: [
        { kind: 'lesson', ref: 'testing-test-case-design', why: 'Structure, partitions, boundaries and regression tests.' },
        { kind: 'lesson', ref: 'testing-writing-tests-and-fault-injection', why: 'Test levels, doubles and deterministic fault injection, and what a suite that catches planted faults does not prove.' },
        { kind: 'exercise', ref: 'exercise-py-test-discount-tiers', why: 'Write the boundary tests of a rule; they must pass on the correct rule and fail on each planted fault.' },
        { kind: 'exercise', ref: 'exercise-py-test-retry-fault-injection', why: 'Write a fake that fails on a script and test a retry policy without real waits.' },
        { kind: 'project', ref: 'rest-api/persistence', why: 'After the earlier stages of this project (schema): Restart, failure and review of a service with a real database.' },
      ],
      practice: ['testing/strategy-design', 'testing/integration-contracts'],
    },
    {
      id: 'performance',
      title: 'Performance and reliable pipelines',
      summary:
        'A method for performance work (baseline, hypothesis, one change, a second measurement), latency, throughput and rate limiting, then the idempotency and outbox patterns that keep Kafka-based Java services correct. A CPU profiling lesson prepares one optional project experiment that uses a profiler.',
      concepts: ['latency-throughput', 'rate-limiting', 'idempotency', 'delivery-guarantees', 'transactional-outbox', 'performance-investigation'],
      steps: [
        { kind: 'lesson', ref: 'performance-investigation-method', why: 'Measure before changing: a baseline, one hypothesis, one change, and a benchmark that warms up before it is trusted.' },
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Latency, throughput and failure in one lesson.' },
        { kind: 'lesson', ref: 'performance-cpu-profiling', why: 'Sampling, self and total time and flame graphs, and what a profile cannot show: read before the profiling experiment.' },
        { kind: 'project', ref: 'lru-cache/metrics', why: 'After the earlier stages of this project (eviction): The optional profile-recency experiment records a profile on JDK 21, makes one change chosen from it, and measures again.' },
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
    'Spring and Hibernate have dedicated lessons only for transaction propagation and the persistence context; the rest of Spring, Hibernate and JVM tuning is covered by practice questions and incidents, so coverage is limited.',
    'Performance work is mostly reasoning: one lesson teaches a measurement method and benchmark pitfalls, one teaches reading a CPU profile, and one optional project experiment applies a profiler. GC tuning flags are not taught.',
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: 'fbd844dff4f394dd',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. Part 7A added the fleet SaaS design after the tenant-isolation project stage. An independent model checked placement, order, prerequisites and the why texts in two rounds; findings applied. No human review.",
  },
})
