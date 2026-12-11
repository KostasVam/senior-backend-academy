import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'python-backend',
  kind: 'track',
  title: 'Python backend engineering',
  summary:
    'Python for backend services: the object model, type hints, collections and generators, concurrency and asyncio, testing with pytest, numeric data processing and database access, finishing with a Kafka telemetry pipeline.',
  audience:
    'Developers who can write basic Python scripts and want to build data-handling backend services. SQL is taught from the basics.',
  foundations: ['variables-types-and-scope', 'thread', 'http-semantics'],
  objectives: [
    'Explain Python names, mutability, scope and how modules execute.',
    'Annotate code with type hints and say what does and does not enforce them.',
    'Use comprehensions and generators to process data lazily, and implement a cache and top-k with the right data structures.',
    'Choose between threads, processes and asyncio for a workload.',
    'Write pytest tests with fixtures, parametrization and patching, and keep them deterministic.',
    'Process numeric data without float errors, query a relational database and reason about transactions and isolation.',
    'Build an idempotent consumer that stores events from a log.',
  ],
  stages: [
    {
      id: 'fundamentals',
      title: 'Python fundamentals',
      summary:
        'Names and objects, built-in types, functions and scope, exceptions and context managers, and how CPython imports and runs modules. Names and mutability, and exceptions and context managers, are covered by python/object-model practice and exercise-py-transaction-context, with no lesson.',
      concepts: ['python-names-and-mutability', 'python-built-in-types', 'python-functions-and-scope', 'python-exceptions-and-context-managers', 'python-modules-and-execution'],
      steps: [
        { kind: 'lesson', ref: 'python-data-and-functions', why: 'Built-in types, functions, scope and iteration.' },
        { kind: 'exercise', ref: 'exercise-py-transaction-context', why: 'Write a context manager that commits or rolls back.' },
      ],
      practice: ['python/object-model', 'python/functions-protocols'],
    },
    {
      id: 'types-and-classes',
      title: 'Type hints, classes and data models',
      summary:
        'Dataclasses, type hints and what enforces them, and JSON and validation at the boundary. The python/web-data practice questions are FastAPI and Alembic questions, not validated JSON models.',
      concepts: ['python-classes-and-dataclasses', 'python-type-hints', 'json-and-serialization', 'request-validation'],
      steps: [
        { kind: 'lesson', ref: 'python-classes-modules-and-tooling', why: 'Classes, dataclasses, modules, type hints and pytest.' },
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'JSON, validation and error contracts for an API boundary.' },
        { kind: 'exercise', ref: 'exercise-py-money-value-object', why: 'An immutable, hashable value object.' },
      ],
      practice: ['python/web-data'],
    },
    {
      id: 'data-structures-generators',
      title: 'Data structures and generators',
      summary:
        'Hash tables, queues and heaps in Python terms, complexity analysis, and lazy iteration with generators and functional style.',
      concepts: ['python-iteration-and-generators', 'functional-programming-basics', 'hash-table', 'linear-structures', 'heap-priority-queue', 'big-o-notation'],
      steps: [
        { kind: 'lesson', ref: 'hash-tables-and-hashmap', why: 'How hash-based maps work underneath, shown through a hash table (the lesson also uses Java).' },
        { kind: 'exercise', ref: 'exercise-py-batched', why: 'A lazy batching generator.' },
        { kind: 'exercise', ref: 'exercise-py-lru-cache', why: 'An O(1) cache from a dict and a recency list.' },
        { kind: 'exercise', ref: 'exercise-py-top-k', why: 'A heap and counting for the k most frequent values.' },
      ],
      practice: ['algorithms/core-structures'],
    },
    {
      id: 'concurrency',
      title: 'Concurrency and asynchronous I/O',
      summary:
        'Threads, processes and asyncio, the shared-state hazards that threads bring, and synchronous versus asynchronous communication. There is no dedicated asyncio lesson; asyncio is covered by the concurrency-models concept, one comparison and practice questions.',
      concepts: ['python-concurrency-models', 'shared-mutable-state', 'synchronization', 'sync-async-communication'],
      steps: [
        { kind: 'comparison', ref: 'processes-threads-async', why: 'Processes, threads and asyncio in Python.' },
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Locks and thread pools; examples are Java but the hazards are the same.' },
        { kind: 'exercise', ref: 'exercise-py-retry-backoff', why: 'Resilience rather than concurrency: a retry decorator with exponential backoff for transient failures.' },
      ],
      practice: ['python/runtime-concurrency'],
    },
    {
      id: 'testing',
      title: 'Testing with pytest',
      summary:
        'Fixtures, parametrization and patching, test case design and doubles, property-based testing, and deterministic tests with an injected clock.',
      concepts: ['python-pytest-basics', 'test-case-design', 'test-doubles', 'deterministic-tests', 'property-based-testing'],
      steps: [
        { kind: 'lesson', ref: 'testing-test-case-design', why: 'Structure, partitions, boundaries and regression tests.' },
        { kind: 'lesson', ref: 'testing-coverage-and-properties', why: 'What coverage does not prove, and property-based testing.' },
        { kind: 'exercise', ref: 'exercise-py-token-bucket', why: 'A rate limiter whose clock is injected so it can be tested.' },
      ],
      practice: ['testing/strategy-design'],
    },
    {
      id: 'data-processing',
      title: 'Data processing and numeric correctness',
      summary:
        'Grouping and counting with hashes, floating-point error, decimal arithmetic, rounding modes and money representation.',
      concepts: ['hash-aggregation', 'floating-point', 'decimal-arithmetic', 'rounding-modes', 'money-representation'],
      steps: [
        { kind: 'lesson', ref: 'money-in-software', why: 'Floats, decimals, rounding and money types.' },
        { kind: 'comparison', ref: 'float-vs-decimal', why: 'Why binary floating point is wrong for money.' },
        { kind: 'exercise', ref: 'exercise-py-allocate', why: 'Split an amount by ratios without losing a cent.' },
        { kind: 'exercise', ref: 'exercise-py-interest-half-even', why: 'Half-even rounding in integer arithmetic.' },
      ],
      practice: ['financial/numeric-precision'],
    },
    {
      id: 'database-access',
      title: 'Database interaction',
      summary:
        'SQL from application code: queries, joins and aggregation, transactions and isolation, lost updates and connection pools. Python database libraries are not taught; the concepts apply to any driver.',
      concepts: ['sql-dml-basics', 'sql-joins-subqueries', 'sql-aggregation-null', 'transaction-acid', 'isolation-levels', 'lost-update', 'db-connection-pool'],
      steps: [
        { kind: 'lesson', ref: 'data-relational-model-and-sql', why: 'Core SQL, joins, aggregates and NULL.' },
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Isolation levels and lost updates.' },
        { kind: 'exercise', ref: 'exercise-sql-upsert-counters', why: 'Merge a batch of counts into a totals table.' },
        { kind: 'exercise', ref: 'exercise-sql-dedupe', why: 'Delete duplicate rows, keeping the oldest.' },
      ],
      practice: ['databases/sql-modeling', 'databases/transactions-isolation'],
    },
    {
      id: 'pipeline',
      title: 'A telemetry pipeline',
      summary:
        'Ingest through an append-only log, consume with offsets, and store each event once with an idempotency key.',
      concepts: ['append-only-log', 'kafka-partitions-ordering', 'consumer-groups-offsets', 'delivery-guarantees', 'idempotency'],
      steps: [
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Logs, partitions, offsets, delivery guarantees and idempotency.' },
        { kind: 'visualizer', ref: 'kafka-delivery-semantics', why: 'Where a crash causes loss or duplication.' },
        { kind: 'exercise', ref: 'exercise-py-in-order-delivery', why: 'Deliver events once and in order per key.' },
        { kind: 'project', ref: 'satellite-telemetry/pipeline', why: 'After the earlier stages of this project (store): Kafka ingest and a Python consumer.' },
        { kind: 'project', ref: 'satellite-telemetry/store', why: 'After the earlier stages of this project (contract): Idempotent storage and late data.' },
      ],
      practice: ['kafka/consumers'],
    },
  ],
  advanced: ['hash-partitioning', 'hot-partitions', 'retries-backoff'],
  projects: [
    { ref: 'satellite-telemetry', why: 'Contract, generator, Kafka ingest, consumer and PostgreSQL storage in Python.' },
  ],
  capstone: { project: 'satellite-telemetry', why: 'It uses type-hinted models, a consumer loop, testing and database storage together in Python.' },
  goalId: 'python-backend',
  boundaries: [
    'This is not a complete Python language reference and not a certification.',
    'Asynchronous I/O is covered thinly: one concept, one comparison and practice questions, with no dedicated asyncio lesson.',
    'Web frameworks, ORMs and data libraries such as pandas are not taught; python/web-data practice questions are FastAPI and Alembic questions that touch them only briefly.',
  ],
  review: {
    status: 'reviewed',
    method: 'reasoning',
    on: '2026-12-11',
    by: 'second-model',
    checks: ['claims', 'references'],
    limitations:
      'Two second models checked every reference, why, summary, objective and boundary against the items; a further model agent applied their findings, checked by the validator (references, assessability, goal scope, project-stage order) without a re-review. No human review.',
    fingerprint: '1cdc8337bcc8bec7',
  },
})
