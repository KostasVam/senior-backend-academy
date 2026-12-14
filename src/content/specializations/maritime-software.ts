import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'maritime-software',
  kind: 'track',
  title: 'Maritime software engineering',
  summary:
    'Backend skills used in maritime-style systems: domain modelling, reservation and capacity management, scheduling, event processing of vessel positions, concurrency and reliability, taught through a ferry reservation platform and a vessel-tracking design.',
  audience:
    'Backend engineers curious about ferry, port or fleet software who want the general engineering first. No maritime knowledge is assumed or taught.',
  foundations: ['sql-dml-basics', 'variables-types-and-scope', 'http-semantics', 'test-levels', 'database-backup-recovery'],
  objectives: [
    'Model a reservation domain with a clear state machine and invariants, and expose it through a stable API contract.',
    'Prevent overbooking of a limited capacity under concurrent requests.',
    'Release held capacity with expiry and explain how timers interact with crashes.',
    'Schedule and order work using priority queues, intervals and dependency order.',
    'Process a stream of position reports with ordering, duplicates and late arrivals handled deliberately.',
    'Choose locks, version checks or atomic operations to keep shared state correct.',
    'Plan recovery for crashes, timeouts and retries around a reservation.',
  ],
  stages: [
    {
      id: 'domain-model',
      title: 'Domain modelling and contracts',
      summary:
        'Sailings, fare categories, passengers, holds and confirmations become entities, states and invariants. The ferry project starts here: what is a valid reservation, and what may change it.',
      concepts: ['relational-model', 'relational-integrity', 'requirements-and-nfrs', 'api-contracts-and-errors'],
      steps: [
        { kind: 'lesson', ref: 'web-api-design-essentials', why: 'Resources, errors and compatibility for the reservation API.' },
        { kind: 'project', ref: 'ferry-reservation/background', why: 'Inventory, races and architecture: the problem before the code.' },
        { kind: 'project', ref: 'ferry-reservation/model', why: 'Domain model, state machine and contract.' },
        { kind: 'exercise', ref: 'exercise-sql-double-booking', why: 'Find double-booked rooms: an interval-overlap query for exclusive resources; ferry capacity is a counter instead.' },
      ],
      practice: ['architecture-ddd/tactical-ddd'],
    },
    {
      id: 'reservations-capacity',
      title: 'Reservations and capacity management',
      summary:
        'Capacity is a limited counter that many requests read and change at once. Transactions, isolation and version checks prevent overbooking.',
      concepts: ['transaction-acid', 'isolation-levels', 'lost-update', 'write-skew', 'optimistic-locking'],
      steps: [
        { kind: 'lesson', ref: 'transactions-and-concurrency-control', why: 'Lost updates and write skew, the bugs behind overbooking.' },
        { kind: 'comparison', ref: 'optimistic-vs-pessimistic-locking', why: 'Choosing between a row lock and a version check for a seat count.' },
        { kind: 'project', ref: 'ferry-reservation/reserve', why: 'Hold, confirm and cancel against limited capacity.' },
        { kind: 'design', ref: 'design-ticket-booking', why: 'A larger-scale design of the same contention problem.' },
      ],
      practice: ['databases/transactions-isolation'],
    },
    {
      id: 'scheduling',
      title: 'Scheduling and ordering',
      summary:
        'Departures, holds that expire and jobs that depend on each other are scheduling problems. Priority queues, interval merging and dependency order are the building blocks; expiry is practised in the ferry project. Real timetabling and route optimisation are not covered.',
      concepts: ['heap-priority-queue', 'greedy-algorithms', 'graph-traversal', 'sorting-algorithms'],
      steps: [
        { kind: 'lesson', ref: 'dsa-core-techniques', why: 'Heaps and sorting, the building blocks of priority-based schedulers.' },
        { kind: 'exercise', ref: 'exercise-py-merge-intervals', why: 'Merge overlapping time intervals.' },
        { kind: 'exercise', ref: 'exercise-py-deploy-order', why: 'Order tasks so dependencies come first.' },
        { kind: 'design', ref: 'design-job-scheduler', why: 'A distributed scheduler: timers, leases and missed runs.' },
        { kind: 'project', ref: 'ferry-reservation/expire', why: 'Expire abandoned holds and release their capacity.' },
      ],
      practice: [],
    },
    {
      id: 'event-processing',
      title: 'Event processing of vessel positions',
      summary:
        'Position reports arrive continuously, duplicated and out of order. A log, partitions keyed by vessel and idempotent storage keep a current picture. The vessel-tracking design is about AIS-style data volume and flow, not the AIS protocol.',
      concepts: ['append-only-log', 'kafka-partitions-ordering', 'consumer-groups-offsets', 'delivery-guarantees', 'idempotency', 'hot-partitions'],
      steps: [
        { kind: 'design', ref: 'design-vessel-tracking', why: 'Real-time vessel tracking: ingestion, storage, latest position and query.' },
        { kind: 'lesson', ref: 'messaging-and-kafka', why: 'Logs, keys, offsets and idempotent consumers.' },
        { kind: 'comparison', ref: 'log-vs-queue', why: 'Whether position data wants a log or a queue.' },
        { kind: 'project', ref: 'satellite-telemetry/pipeline', why: 'After the earlier stages of this project (store): The same ingestion pattern applied to telemetry, in a different domain.' },
      ],
      practice: ['kafka/consumers'],
    },
    {
      id: 'concurrency',
      title: 'Concurrency',
      summary:
        'Two requests for the last place, a timer firing during a confirmation: shared mutable state needs locks, atomics or database guarantees, and tests that force the race.',
      concepts: ['shared-mutable-state', 'synchronization', 'thread', 'deadlock'],
      steps: [
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Locks, monitors and pools.' },
        { kind: 'visualizer', ref: 'java-thread-interleaving', why: 'See lost increments and deadlock arise from interleaving.' },
        { kind: 'project', ref: 'ferry-reservation/concurrency', why: 'Races forced and tested.' },
      ],
      practice: ['concurrency/locks-atomics'],
    },
    {
      id: 'reliability',
      title: 'Reliability and recovery',
      summary:
        'Crashes between a hold and its confirmation, timeouts that hide the outcome and retries that duplicate work must all leave the system consistent.',
      concepts: ['timeouts', 'retries-backoff', 'circuit-breakers', 'availability-redundancy'],
      steps: [
        { kind: 'lesson', ref: 'resilience-circuit-breakers-and-cascading-failure', why: 'Containing a failing dependency.' },
        { kind: 'project', ref: 'ferry-reservation/recovery', why: 'Crashes and retries around a reservation.' },
        { kind: 'project', ref: 'satellite-telemetry/failures', why: 'Broker and database failure in a streaming pipeline.' },
        { kind: 'project', ref: 'ferry-reservation/architecture', why: 'Architecture review and trade-offs of the finished platform.' },
        { kind: 'lesson', ref: 'distributed-multi-region-trade-offs', why: 'Recovery targets in numbers, one writer at a time, failover and failback.' },
        { kind: 'design', ref: 'design-multi-region-ferry-platform', why: 'The ferry problem across two regions: recovery targets, one writer at a time, failover and failback, and ports that keep boarding offline.' },
      ],
      practice: ['sre/incident-recovery'],
    },
  ],
  advanced: ['replication', 'consistency-models', 'transactional-outbox'],
  projects: [
    { ref: 'ferry-reservation', why: 'The capstone: model, reserve, expire, race, recover and review a reservation platform.' },
    { ref: 'satellite-telemetry/pipeline', why: 'A streaming pipeline of the same shape as vessel position ingestion.' },
  ],
  capstone: { project: 'ferry-reservation', why: 'Exercises domain modelling, capacity under concurrency, expiry, recovery and architecture review in one system.' },
  goalId: 'maritime-software',
  boundaries: [
    'This track teaches general backend engineering applied to a maritime-style domain. It does not teach maritime industry standards or specialist nautical knowledge.',
    'It does not cover SOLAS, AIS message specifications, navigation, ship stability, port operations (the multi-region design treats port check-in only as offline software), or port and safety regulation. The vessel-tracking design is about data flow, not protocol conformance.',
    'The ferry reservation is a simplified, synthetic system. It is not a real booking, ticketing or port-operations product.',
    'Completing the track is not a maritime qualification or certification of any kind.',
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-14',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: 'd2829b72ec33e957',
    limitations:
      "Reviewed earlier (2026-12-11); that review's scope still applies. Part 7A added the multi-region lesson and the ferry multi-region design, with database-backup-recovery in foundations. An independent model checked placement, order, prerequisites and the why texts in two rounds; findings applied. No human review.",
  },
})
