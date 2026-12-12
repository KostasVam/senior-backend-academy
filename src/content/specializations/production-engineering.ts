import { defineSpecialization } from '@/domain/content/specialization'

export default defineSpecialization({
  id: 'production-engineering',
  kind: 'track',
  title: 'Production engineering',
  summary:
    'Running backend systems: observability, incident response, JVM and database performance, resource exhaustion, resilience patterns, operational metrics and capacity planning, practised through the failure experiments in the projects.',
  audience:
    'Backend engineers who are, or are about to be, on call for a service. Assumes you can build a service with a database and read basic Linux output.',
  foundations: ['process', 'thread', 'sql-dml-basics', 'http-semantics'],
  objectives: [
    'Choose metrics, logs and signals that distinguish a slow dependency, a saturated pool and a stuck consumer.',
    'Work an incident from symptom to hypothesis to mitigation, and write down what the evidence showed.',
    'Diagnose heap growth, GC pressure and thread-pool saturation in a JVM service.',
    'Read a query plan, and explain how indexes, connection pools and locks produce database slowness.',
    'Explain how file descriptors, memory limits, CPU quotas and queues exhaust a host or container.',
    'Configure timeouts, retries, circuit breakers and rate limits that contain a failure instead of amplifying it.',
    'Estimate capacity and headroom from latency, throughput and queueing arithmetic, and investigate a slowdown from a measured baseline.',
    'Review a service for production readiness, and an infrastructure plan for destructive changes, before either ships.',
  ],
  stages: [
    {
      id: 'observability',
      title: 'Observability and operational metrics',
      summary:
        'Logs that identify what they concern, metrics with one unit and one definition, and the host signals that tell load from saturation. Cache hit rate and measured cost in the LRU project are a small example of choosing metrics deliberately.',
      concepts: ['application-logging', 'host-resource-monitoring', 'request-lifecycle', 'application-configuration'],
      steps: [
        { kind: 'lesson', ref: 'web-state-configuration-and-logging', why: 'Logging practice and configuration for a long-running service.' },
        { kind: 'visualizer', ref: 'request-lifecycle', why: 'Where time goes in one request: DNS, TCP, TLS, keep-alive and waiting for a pool connection.' },
        { kind: 'lesson', ref: 'linux-shell-files-and-host-tools', why: 'The host tools an operator reaches for: load, CPU, memory and network checks.' },
        { kind: 'project', ref: 'lru-cache/metrics', why: 'After the earlier stages of this project (eviction): Statistics and measured cost: define each metric exactly and check it against the real behaviour.' },
      ],
      practice: ['sre/observability'],
    },
    {
      id: 'incident-response',
      title: 'Readiness, incident response and recovery',
      summary:
        'An incident is a process: detect, triage, mitigate, then find the cause. Reliability targets decide how much risk is acceptable. Before launch, a readiness review separates blockers from accepted risks, and an infrastructure plan review catches destructive changes and drift, and dependency advisories are triaged against what is deployed. The incidents here are case studies to reason from the symptoms.',
      concepts: ['cascading-failure', 'deployment-strategies', 'deadlock', 'production-readiness', 'infrastructure-as-code', 'managed-service-semantics'],
      steps: [
        { kind: 'lesson', ref: 'reliability-production-readiness', why: 'A readiness review: which findings block a launch, which are accepted risks with an owner, and the rollback it requires.' },
        { kind: 'lesson', ref: 'security-supply-chain', why: 'Lockfiles, pinning, SBOMs and advisory triage: deciding whether an advisory affects what is actually deployed.' },
        { kind: 'lesson', ref: 'infrastructure-as-code-and-managed-services', why: 'Reading an infrastructure plan for destructive changes and drift, and how a managed service fails and limits you.' },
        { kind: 'incident', ref: 'incident-retry-storm-cascade', why: 'A shop-wide outage that outlives a 38-second database switchover: retries as the amplifier.' },
        { kind: 'incident', ref: 'incident-kafka-rebalance-loop', why: 'Lag grows while consumers sit idle: symptoms that point away from the obvious cause.' },
        { kind: 'incident', ref: 'incident-outbox-publishing-stall', why: 'Business writes succeed, but events stop: finding the stage that is silently stuck.' },
        { kind: 'incident', ref: 'incident-postgres-deadlocks', why: 'Periodic bursts of failures traced to lock ordering.' },
        { kind: 'lesson', ref: 'databases-failover-and-promotion', why: 'Promoting an asynchronous standby: which acknowledged commits can be lost, and how fencing stops two primaries.' },
        { kind: 'incident', ref: 'incident-stale-reads-after-failover', why: 'A failover well inside its recovery-time target that still loses acknowledged writes: what the recovery point means for users.' },
      ],
      practice: ['sre/incident-recovery', 'sre/reliability-targets'],
    },
    {
      id: 'jvm-performance',
      title: 'JVM and application performance',
      summary:
        'An investigation method and latency attribution first, then heap, stack and native memory, generational GC and pauses, leaks in managed languages and thread pools. Know what a profile or GC log would show before you run one; the LRU cache\'s optional profiling experiment then runs one.',
      concepts: ['jvm-memory-areas', 'garbage-collection', 'managed-memory-leak', 'executors-thread-pools', 'stack-and-heap', 'performance-investigation'],
      steps: [
        { kind: 'lesson', ref: 'performance-investigation-method', why: 'A method before tools: baseline, one hypothesis, one change, a second measurement, and benchmarks that warm up.' },
        { kind: 'lesson', ref: 'performance-latency-attribution', why: 'Read a trace waterfall along the critical path to find which span a fix must shorten.' },
        { kind: 'lesson', ref: 'processes-threads-and-jvm-memory', why: 'Stack, heap, JVM memory areas, GC and leaks in one connected explanation.' },
        { kind: 'visualizer', ref: 'process-memory', why: 'Stack frames, the heap, garbage collection and resident pages.' },
        { kind: 'incident', ref: 'incident-jvm-memory-leak', why: 'A quote service slows over days until the heap is gone: diagnosing a leak.' },
        { kind: 'lesson', ref: 'concurrency-synchronization-and-thread-pools', why: 'Sizing pools and how a saturated queue shows up as latency.' },
        { kind: 'visualizer', ref: 'thread-pool-saturation', why: 'Push a fixed pool towards full utilisation and predict queue length, waits, rejections and recovery after a burst.' },
        { kind: 'lesson', ref: 'concurrency-thread-dump-diagnosis', why: 'Read real thread dumps: a printed deadlock cycle, contention and starvation, and why successive dumps are compared before a restart.' },
        { kind: 'incident', ref: 'incident-thread-pool-starvation', why: 'Quotes stop for good after an eight-second burst while the pool is not busy: tasks waiting for tasks queued behind them, read from successive dumps.' },
        { kind: 'lesson', ref: 'performance-cpu-profiling', why: 'Sampling, self and total time and flame graphs, and what a profile cannot show: read before the profiling experiment.' },
        { kind: 'project', ref: 'lru-cache/metrics', why: 'After the earlier stages of this project (eviction): The optional profile-recency experiment: record a profile on JDK 21, make one change chosen from it, and measure again.' },
      ],
      practice: ['java-jvm/gc-diagnostics', 'java-jvm/jvm-runtime'],
    },
    {
      id: 'database-performance',
      title: 'Database performance',
      summary:
        'Indexes, plans, connection pools and lock waits explain most slow-database incidents. Persistence behaviour across restarts and failure is exercised in the REST API project.',
      concepts: ['database-indexes', 'query-execution-plans', 'db-connection-pool', 'row-locking'],
      steps: [
        { kind: 'lesson', ref: 'data-normalization-indexes-and-plans', why: 'Reading a plan and choosing an index.' },
        { kind: 'incident', ref: 'incident-hikari-pool-exhaustion', why: 'Checkout times out while the database looks idle: pool exhaustion.' },
        { kind: 'incident', ref: 'incident-hibernate-n-plus-one', why: 'Latency creeps up for the largest customers: the N+1 query pattern.' },
        { kind: 'lesson', ref: 'databases-online-schema-migration', why: 'Changing a live schema: why a DDL statement waiting for its lock blocks every later query, and lock_timeout as the guard.' },
        { kind: 'incident', ref: 'incident-migration-lock-queue', why: 'Checkout stops minutes after a routine deploy: a migration queued behind a long transaction, and every query queued behind it.' },
        { kind: 'exercise', ref: 'exercise-sql-p95-latency', why: 'Compute a 95th percentile latency per endpoint in SQL.' },
        { kind: 'project', ref: 'rest-api/persistence', why: 'After the earlier stages of this project (schema and create-and-read): Restart, failure and review for a service backed by PostgreSQL.' },
      ],
      practice: ['databases/indexing-plans', 'databases/internals-operations'],
    },
    {
      id: 'resource-exhaustion',
      title: 'Resource exhaustion',
      summary:
        'Descriptors, memory limits, CPU quotas and request threads are finite. A container can be killed while the heap is half empty; a server can stall with idle CPUs.',
      concepts: ['file-descriptor', 'unix-signals', 'container-isolation', 'cpu-scheduling', 'server-thread-pool', 'virtual-memory'],
      steps: [
        { kind: 'lesson', ref: 'os-kernel-signals-and-scheduling', why: 'Descriptors, signals, scheduling and deadlock from the kernel side.' },
        { kind: 'incident', ref: 'incident-k8s-oomkilled', why: 'Pods restart although the Java heap is never full: limits versus heap.' },
        { kind: 'incident', ref: 'incident-redis-cache-stampede', why: 'Hot cache keys expire together and many callers rebuild them at once.' },
      ],
      practice: ['infrastructure/containers', 'infrastructure/kubernetes'],
    },
    {
      id: 'resilience',
      title: 'Resilience and failure experiments',
      summary:
        'Timeouts, retries with backoff and jitter, circuit breakers and rate limits contain a failure when set together. The failure stages of four projects break the system on purpose and measure recovery.',
      concepts: ['timeouts', 'retries-backoff', 'circuit-breakers', 'rate-limiting'],
      steps: [
        { kind: 'lesson', ref: 'resilience-circuit-breakers-and-cascading-failure', why: 'How a breaker stops a failure spreading.' },
        { kind: 'exercise', ref: 'exercise-py-retry-backoff', why: 'Write a retry decorator with exponential backoff.' },
        { kind: 'exercise', ref: 'exercise-py-token-bucket', why: 'A token bucket with an injected clock, so tests are deterministic.' },
        { kind: 'project', ref: 'rate-limiter/failure', why: 'After the earlier stages of this project (bucket): What the limiter should do when Redis is slow or gone: fail open or closed.' },
        { kind: 'project', ref: 'rate-limiter/operate', why: 'After the earlier stages of this project (refill and expiry): Two instances, metrics and a review: operate a component and report on it.' },
        { kind: 'project', ref: 'event-pipeline/failures', why: 'After the earlier stages of this project (relay and consumer): Crashes and redelivery: what the system guarantees afterwards.' },
        { kind: 'project', ref: 'satellite-telemetry/failures', why: 'After the earlier stages of this project (pipeline): A database and broker outage: retries, lag and recovery measured.' },
        { kind: 'project', ref: 'ferry-reservation/recovery', why: 'After the earlier stages of this project (reserve): Crashes and retries around a reservation: recovery without double booking.' },
      ],
      practice: ['distributed-systems/resilience'],
    },
    {
      id: 'capacity',
      title: 'Capacity planning',
      summary:
        'Latency, throughput and queueing arithmetic predict where a system saturates; partition skew and redundancy change the answer, and headroom and unit cost decide how much spare capacity to pay for. Measurement and load experiments confirm it.',
      concepts: ['latency-throughput', 'hot-partitions', 'availability-redundancy', 'capacity-and-headroom'],
      steps: [
        { kind: 'lesson', ref: 'distributed-systems-basics', why: 'Latency, throughput and availability as the basic quantities.' },
        { kind: 'lesson', ref: 'performance-capacity-and-headroom', why: 'Utilisation and queueing with stated assumptions, an instance count that survives a zone loss, and cost per request.' },
        { kind: 'lesson', ref: 'distributed-hot-partitions', why: 'Why one key limits the capacity of the whole group.' },
        { kind: 'incident', ref: 'incident-kafka-hot-partition', why: 'Lag grows while most consumers idle: one tenant’s traffic saturates the single consumer of its partition.' },
        { kind: 'design', ref: 'design-rate-limiter', why: 'A design that sizes its state and traffic before choosing a store.' },
        { kind: 'project', ref: 'satellite-telemetry/load', why: 'After the earlier stages of this project (pipeline): Lag with one consumer, three consumers and a constant key.' },
      ],
      practice: ['system-design/requirements-estimation'],
    },
  ],
  advanced: ['multicore-memory-ordering', 'tcp-flow-congestion', 'storage-and-durability'],
  projects: [
    { ref: 'rate-limiter/failure', why: 'Behaviour when the shared store is slow or unavailable.' },
    { ref: 'rate-limiter/operate', why: 'Operating two instances with metrics, and writing the review.' },
    { ref: 'event-pipeline/failures', why: 'Crashes and redelivery.' },
    { ref: 'event-pipeline/operate', why: 'Outage, backlog and review.' },
    { ref: 'satellite-telemetry/failures', why: 'Database and broker failure with backpressure.' },
    { ref: 'ferry-reservation/recovery', why: 'Crash recovery in a reservation system.' },
    { ref: 'rest-api/persistence', why: 'Restart and failure of a persistent service.' },
    { ref: 'lru-cache/metrics', why: 'Defining and verifying metrics.' },
  ],
  capstone: {
    project: 'rate-limiter',
    why: 'Its failure stage forces a fail-open or fail-closed decision, its concurrency stage exposes races between instances, and its operate stage ends in metrics and a written review: observability, resilience and operations in one small system.',
  },
  goalId: 'production-engineering',
  boundaries: [
    'This track teaches reasoning about production behaviour. The projects run locally; they are not a substitute for on-call experience with real traffic, real alerting and real people.',
    'It does not teach a specific cloud provider, monitoring product or Kubernetes operations in depth. Observability is covered through logging, host metrics, the project metrics and one lesson on reading a trace waterfall; instrumenting traces is not practised in this track.',
    'Completing it is not an SRE qualification or certification.',
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-12',
    by: 'second-model',
    checks: ['claims'],
    fingerprint: '2afd229c9ea234b7',
    limitations:
      "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
  },
})
