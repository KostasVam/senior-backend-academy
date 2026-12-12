import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'software-architecture',
  kind: 'track',
  title: 'Software architecture',
  summary:
    'Designing the structure of a backend system: modularity, coupling and cohesion, SOLID, domain-driven design, architectural styles from modular monolith to microservices, recorded decisions, incremental migration and system design.',
  audience:
    'Backend engineers who want to move from writing classes to shaping services and modules, and who can already build and test a working service. Assumes basic object-oriented programming and HTTP.',
  foundations: [
    'variables-types-and-scope',
    'http-semantics',
    'sql-dml-basics',
    'test-levels',
    'transaction-acid',
    'row-locking',
    'consumer-groups-offsets',
    'json-and-serialization',
    'idempotency',
  ],
  objectives: [
    'Assess a module for coupling and cohesion and propose a change that moves a dependency in the right direction.',
    'Apply the SOLID principles, and say when applying one of them would only add indirection.',
    'Draw domain boundaries from a requirement, separating entities, value objects and aggregates from the services around them.',
    'Compare a layered, hexagonal, modular-monolith and microservice structure for one concrete system, naming what each costs.',
    'Record an architecture decision with its context, alternatives and consequences.',
    'Plan an incremental migration with a rollback path instead of a rewrite.',
    'Produce a system design from requirements, estimates and data model, and defend its trade-offs.',
  ],
  stages: [
    {
      id: 'modularity',
      title: 'Modularity, coupling and cohesion',
      summary:
        'A module is good when what changes together lives together and the rest depends only on a small contract. Encapsulation, interfaces, composition and SOLID are the everyday tools; patterns are a vocabulary, not a goal.',
      concepts: [
        'modularity-coupling-cohesion',
        'solid-principles',
        'encapsulation-and-abstraction',
        'interfaces-and-contracts',
        'inheritance-polymorphism-composition',
        'design-patterns-intent',
      ],
      steps: [
        { kind: 'lesson', ref: 'programming-object-oriented-design', why: 'Encapsulation, polymorphism, contracts and dependencies: the object-level basis of modularity.' },
        { kind: 'lesson', ref: 'engineering-refactoring-and-code-review', why: 'Improving structure in small, safe steps, and reviewing for design as well as correctness.' },
      ],
      practice: ['architecture-ddd/design-principles', 'design-patterns/creational-structural', 'design-patterns/applied-judgement'],
    },
    {
      id: 'domain-boundaries',
      title: 'Domain-driven design and boundaries',
      summary:
        'Model the business first. Entities, value objects and aggregates protect invariants inside a boundary; bounded contexts decide which model owns which word. Aggregates and bounded contexts have a lesson and an exercise; the contract concepts around them come from the API material.',
      concepts: ['aggregate', 'bounded-context', 'api-contracts-and-errors', 'rest-resource-design', 'relational-integrity', 'dependency-injection-and-inversion'],
      steps: [
        { kind: 'lesson', ref: 'architecture-aggregates-and-bounded-contexts', why: 'Where a rule lives: a root that checks its invariant on every change, and the context that decides what a word means.' },
        { kind: 'exercise', ref: 'exercise-py-order-aggregate', why: 'Turn an anemic order into an aggregate whose root refuses any change that breaks its limit.' },
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'A published API is the contract between two models; its errors and compatibility rules are a boundary in practice.' },
        { kind: 'project', ref: 'ferry-reservation/model', why: 'Domain model, state machine and contract for a reservation: a state machine and invariants for one reservation.' },
        { kind: 'design', ref: 'design-order-management', why: 'Order lifecycle as a saga across payment, inventory and shipping: where service boundaries fall and what each owns. It does not teach aggregate or bounded-context modelling.' },
      ],
      practice: ['architecture-ddd/tactical-ddd', 'architecture-ddd/boundaries'],
    },
    {
      id: 'styles',
      title: 'Architecture styles, hexagonal and decisions',
      summary:
        'Layered, hexagonal (ports and adapters), modular monolith and microservices answer different pressures. Hexagonal structure is covered through dependency inversion, interfaces and the `styles-evolution` questions; there is no dedicated lesson. Decisions and their trade-offs, the content of an ADR, are practised in the review stage.',
      concepts: ['architecture-basics', 'requirements-and-nfrs', 'sync-async-communication', 'refactoring-and-technical-debt', 'test-doubles'],
      steps: [
        { kind: 'project', ref: 'ferry-reservation/architecture', why: 'After the earlier stages of this project (concurrency and recovery): An architecture review with explicit trade-offs: write the decision you would record as an ADR.' },
        { kind: 'design', ref: 'design-event-driven-ecommerce', why: 'Events between services versus calls inside one process: a style choice with consequences.' },
        { kind: 'comparison', ref: 'outbox-vs-dual-write-vs-2pc', why: 'What it costs to keep two stores consistent across a service boundary.' },
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Partial failure and latency: what changes the moment a module becomes a network call.' },
      ],
      practice: ['architecture-ddd/styles-evolution'],
    },
    {
      id: 'migration',
      title: 'Evolving and migrating a system',
      summary:
        'Rewrites fail; incremental migration with a seam, a parallel run and a rollback works. Delivery strategy and regression tests keep each step reversible; schema migration needs its own rollback plan.',
      concepts: ['deployment-strategies', 'transactional-outbox', 'regression-tests', 'application-configuration'],
      steps: [
        { kind: 'design', ref: 'design-monolith-migration', why: 'Incremental modernisation of a lending monolith: strangler seams, data ownership, rollback.' },
        { kind: 'lesson', ref: 'architecture-incremental-modernization', why: 'Seams, characterization tests, strangler fig and parallel run: how each migration step stays reversible.' },
        { kind: 'visualizer', ref: 'transactional-outbox', why: 'Why a dual write fails and what an outbox changes.' },
        { kind: 'exercise', ref: 'exercise-py-test-split-regression', why: 'Write regression tests for a reported bug that fail on the bug and on wrong fixes: the safety net each migration step relies on.' },
        { kind: 'project', ref: 'rest-api/schema', why: 'The first versioned Flyway migration with constraints and indexes; creating a schema under version control, not evolving a live one.' },
        { kind: 'lesson', ref: 'databases-online-schema-migration', why: 'Evolving a live schema: expand and contract across a rolling deploy, and lock queues behind DDL.' },
        { kind: 'incident', ref: 'incident-migration-lock-queue', why: 'A routine deploy whose migration stops checkout: why each migration step needs a lock timeout and a rollback.' },
        { kind: 'lesson', ref: 'messaging-schema-evolution', why: 'Evolving an event contract: compatible representation versus compatible meaning, and replay.' },
        { kind: 'incident', ref: 'incident-event-schema-semantic-break', why: 'A field changes unit while the schema stays the same: a contract break that every compatibility check misses.' },
      ],
      practice: ['databases/migrations', 'architecture-ddd/styles-evolution'],
    },
    {
      id: 'system-design',
      title: 'System design',
      summary:
        'From requirements and rough estimates to data model, API, scaling and trade-offs. Use the designs as worked examples and argue each choice against the stated requirements.',
      concepts: ['latency-throughput', 'availability-redundancy', 'replication', 'consistency-models'],
      steps: [
        { kind: 'lesson', ref: 'distributed-replication-consistency-and-coordination', why: 'Replication and consistency choices that most designs must make explicit.' },
        { kind: 'design', ref: 'design-ticket-booking', why: 'High-contention inventory: the same problem as a ferry seat, at larger scale.' },
        { kind: 'design', ref: 'design-notification-platform', why: 'Asynchronous fan-out, retries and ordering across channels.' },
        { kind: 'design', ref: 'design-url-shortener', why: 'A small design to practise estimation, key generation and caching.' },
        { kind: 'project', ref: 'ferry-reservation', why: 'Capstone: build the system, then review its architecture against the trade-offs in these designs.' },
      ],
      practice: ['system-design/requirements-estimation', 'system-design/data-api-modeling', 'system-design/scaling-tradeoffs'],
    },
  ],
  advanced: ['hash-partitioning', 'coordination-basics', 'cascading-failure'],
  projects: [
    { ref: 'ferry-reservation', why: 'The capstone: a domain model, concurrency, recovery and a closing architecture review.' },
    { ref: 'event-pipeline/background', why: 'Dual writes and delivery semantics: the motivation for an architectural pattern.' },
    { ref: 'rate-limiter/operate', why: 'Reviewing a running component and its trade-offs.' },
  ],
  capstone: { project: 'ferry-reservation', why: 'Has a real domain model with invariants, a concurrency and recovery story, and an explicit architecture review stage.' },
  goalId: 'software-architecture',
  boundaries: [
    'Architecture judgement comes from comparing trade-offs across systems. The projects exercise a few of them and do not replace experience of a large system evolving over years.',
    'Hexagonal architecture, ADRs and modular monoliths are covered through nearby material (dependency inversion, design reviews, the migration design), not by dedicated lessons.',
    'The question bank tests recognition of principles; it does not assess a real architecture. Completing the track is not an architect certification.',
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: 'b8c55c41007f5c05',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. Five prerequisite concepts were also added to foundations. An independent model re-checked each addition for accuracy, fit and order. No human review.",
  },
})
