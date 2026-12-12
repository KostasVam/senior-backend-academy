/** Concept registry: java. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'object-equality-hashing',
    title: 'Equality and hash codes (equals/hashCode, __eq__/__hash__, mutable keys)',
    aliases: [
      'equals and hashCode contract',
      '__eq__ and __hash__',
      'value equality',
      'mutable keys',
      'identity vs equality',
    ],
    domain: 'java',
    summary:
      'Objects that are equal must have equal hash codes, and a hash must use only fields that equals uses and must not change while the object sits in a hash-based collection. Java enforces none of this; Python sets __hash__ to None when __eq__ is defined alone.',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'object-contracts',
      },
      {
        module: 'python',
        subtopic: 'object-model',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'jpa-persistence',
      },
    ],
    objectives: [
      {
        id: 'oeh-contract',
        level: 1,
        text: 'State the equals/hashCode (and __eq__/__hash__) contract and recognise that records and dataclasses derive equality from their components, so identity-equal components such as arrays break value equality.',
        relevance: 'essential',
      },
      {
        id: 'oeh-implement',
        level: 2,
        text: 'Implement equals and hashCode consistently, and diagnose why a hash collection cannot find a value, for example when equals is overloaded instead of overridden or __hash__ is missing.',
        relevance: 'essential',
      },
      {
        id: 'oeh-failure-modes',
        level: 3,
        text: 'Explain lost entries and wrong sets caused by mutable keys, ids assigned after insertion, and equals broken by inheritance (symmetry, transitivity).',
        relevance: 'essential',
      },
      {
        id: 'oeh-review',
        level: 4,
        text: 'Review a value class for combined defects across equals, hashCode, Comparable consistency, mutable fields and BigDecimal scale sensitivity.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['hash-function'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/object-contracts',
      },
      {
        kind: 'primer',
        id: 'python/object-model',
      },
      {
        kind: 'flashcard',
        id: 'concept-java-equals-getclass-instanceof',
      },
      {
        kind: 'flashcard',
        id: 'concept-python-is-versus-eq',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-contracts-005',
        objective: 'oeh-contract',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-001',
        objective: 'oeh-implement',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-007',
        objective: 'oeh-implement',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'arch-tactical-004',
        objective: 'oeh-implement',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'python-object-002',
        objective: 'oeh-implement',
        dimensions: ['mechanism'],
      },
      {
        kind: 'exercise',
        id: 'exercise-py-money-value-object',
        objective: 'oeh-implement',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'collections-map-002',
        objective: 'oeh-failure-modes',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-jpa-008',
        objective: 'oeh-failure-modes',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-008',
        objective: 'oeh-failure-modes',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-040',
        objective: 'oeh-review',
        dimensions: ['troubleshooting', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Object.equals (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html#equals(java.lang.Object)',
        kind: 'official',
      },
      {
        title: 'Effective Java, 3rd edition (Bloch)',
        kind: 'book',
        locator: 'Item 10: Obey the general contract when overriding equals',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: Python __hash__ when only __eq__ is defined; records and arrays in the JLS; the Effective Java locator.',
      fingerprint: 'ec7d395f012820da',
    },
  },
  {
    id: 'java-hashmap',
    title: 'Java HashMap internals',
    aliases: ['HashMap', 'HashSet', 'treeification', 'initial capacity', 'HashMap.newHashMap'],
    domain: 'java',
    summary:
      'OpenJDK HashMap keeps entries in a power-of-two array of buckets indexed by a spread of hashCode(). Collisions chain in a list that becomes a balanced tree when long (Java 8+). The table doubles when size exceeds capacity times load factor (default 0.75). Iteration order is unspecified.',
    modules: [
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'collections-streams',
        subtopic: 'collection-choice',
      },
      {
        module: 'collections-streams',
        subtopic: 'aggregation',
      },
    ],
    objectives: [
      {
        id: 'jh-order',
        level: 1,
        text: 'Recognise that HashMap and HashSet iteration order is unspecified and can change, unlike LinkedHashMap, TreeMap and EnumMap.',
        relevance: 'essential',
      },
      {
        id: 'jh-put',
        level: 2,
        text: 'Trace HashMap.put: hash spreading, bucket selection, equals comparison, treeification of long chains (Java 8+) and resize at the load-factor threshold.',
        relevance: 'essential',
      },
      {
        id: 'jh-sizing',
        level: 2,
        text: 'Size a HashMap for an expected number of entries from initial capacity and load factor, knowing capacity rounds up to a power of two (HashMap.newHashMap since Java 19).',
        relevance: 'expected',
      },
      {
        id: 'jh-keys',
        level: 3,
        text: 'Diagnose lost or duplicated entries when a key changes hash after insertion or when equals and hashCode disagree.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['hash-table', 'object-equality-hashing'],
    resources: [
      {
        kind: 'primer',
        id: 'collections-streams/map-internals',
      },
      {
        kind: 'flashcard',
        id: 'concept-collections-hashmap-presize',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'collections-choice-004',
        objective: 'jh-order',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-map-001',
        objective: 'jh-put',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-map-007',
        objective: 'jh-sizing',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-map-002',
        objective: 'jh-keys',
        dimensions: ['mechanism'],
      },
    ],
    readings: [
      {
        title: 'HashMap (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html',
        kind: 'official',
      },
      {
        title: 'JEP 180: Handle Frequent HashMap Collisions with Balanced Trees',
        url: 'https://openjdk.org/jeps/180',
        kind: 'spec',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '8+',
        note: 'Tree bins were added in Java 8 (JEP 180).',
      },
      {
        tech: 'Java',
        range: '19+',
        note: 'HashMap.newHashMap, LinkedHashMap.newLinkedHashMap and HashSet.newHashSet size for an expected number of entries.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: LinkedHashMap.newLinkedHashMap and HashSet.newHashSet since Java 19. Bucket layout and treeification are OpenJDK implementation detail.',
      fingerprint: 'b69cdd867e88c8c1',
    },
  },
  {
    id: 'concurrent-hash-map',
    title: 'Concurrent maps (ConcurrentHashMap, atomic compute operations)',
    aliases: ['ConcurrentMap', 'computeIfAbsent', 'putIfAbsent', 'merge', 'check-then-act on maps'],
    domain: 'java',
    summary:
      'ConcurrentHashMap makes each operation atomic and lets reads proceed without blocking, but a sequence such as containsKey then put is not atomic. putIfAbsent, computeIfAbsent, compute and merge run atomically per key; their functions should be short and must not update the same map.',
    modules: [
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'concurrency',
        subtopic: 'memory-model',
      },
      {
        module: 'concurrency',
        subtopic: 'locks-atomics',
      },
      {
        module: 'collections-streams',
        subtopic: 'aggregation',
      },
    ],
    objectives: [
      {
        id: 'chm-atomic-ops',
        level: 2,
        text: 'Replace check-then-act sequences on a concurrent map (containsKey then put, get then put) with atomic putIfAbsent, computeIfAbsent, compute or merge.',
        relevance: 'essential',
      },
      {
        id: 'chm-counters',
        level: 2,
        text: 'Choose merge or a LongAdder value for per-key counters updated from many threads, and recognise which map idioms lose increments.',
        relevance: 'expected',
      },
      {
        id: 'chm-compute-pitfalls',
        level: 3,
        text: 'Evaluate the cost of a slow or blocking mapping function in computeIfAbsent, which holds a bin lock, and the risk of recursive updates of the same map.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['java-hashmap', 'shared-mutable-state'],
    resources: [
      {
        kind: 'primer',
        id: 'collections-streams/map-internals',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'concurrency-jmm-007',
        objective: 'chm-atomic-ops',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'concurrency-locks-040',
        objective: 'chm-atomic-ops',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'collections-map-006',
        objective: 'chm-counters',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'collections-map-003',
        objective: 'chm-compute-pitfalls',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'ConcurrentHashMap.computeIfAbsent (Java SE 21 API)',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html#computeIfAbsent(K,java.util.function.Function)',
        kind: 'official',
      },
      {
        title: 'Java Concurrency in Practice (Goetz et al.)',
        kind: 'book',
        locator: 'Section 5.6: Building an efficient, scalable result cache',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '9+',
        note: 'In Java 8, computeIfAbsent locked the bin even when the key was present; Java 9 added a lock-free fast path for a present key at the head of its bin, and detection of some recursive updates.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the exact release (9) that added the recursive-update check; the JCIP locator.',
      fingerprint: '4c621fe00787a6f5',
    },
  },
  {
    id: 'jvm-memory-areas',
    title: 'JVM memory areas and how they map to OS memory',
    aliases: ['Metaspace', 'native memory', 'direct buffers', 'Xmx', 'OOMKilled', 'NMT'],
    domain: 'java',
    summary:
      'A HotSpot JVM process uses the heap, per-thread stacks, Metaspace (class metadata, native memory since Java 8), the code cache, GC structures and direct buffers. Only the heap is bounded by -Xmx, so resident memory exceeds it and a container limit applies to the whole process.',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'jvm-runtime',
      },
      {
        module: 'infrastructure',
        subtopic: 'kubernetes',
      },
      {
        module: 'sre',
        subtopic: 'incident-recovery',
      },
    ],
    objectives: [
      {
        id: 'jvm-areas-names',
        level: 1,
        text: 'Name the JVM memory areas (heap, thread stacks, Metaspace, code cache, direct buffers) and say what each holds.',
        relevance: 'essential',
      },
      {
        id: 'jvm-heap-footprint',
        level: 2,
        text: 'Estimate the heap footprint of a data structure from object headers, references, alignment and boxing.',
        relevance: 'expected',
      },
      {
        id: 'jvm-container-limit',
        level: 3,
        text: 'Account for native memory when sizing -Xmx against a container limit, and diagnose an OOM kill that happens while the heap is healthy.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['virtual-memory', 'stack-and-heap'],
    related: ['virtual-memory', 'garbage-collection', 'managed-memory-leak'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/jvm-runtime',
      },
      {
        kind: 'primer',
        id: 'infrastructure/kubernetes',
      },
      {
        kind: 'flashcard',
        id: 'concept-infra-requests-vs-limits',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-runtime-006',
        objective: 'jvm-areas-names',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'java-runtime-010',
        objective: 'jvm-heap-footprint',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'java-runtime-001',
        objective: 'jvm-container-limit',
        dimensions: ['recognition', 'mechanism', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-006',
        objective: 'jvm-container-limit',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'incident',
        id: 'incident-k8s-oomkilled',
        objective: 'jvm-container-limit',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Troubleshooting Guide (Java SE 21): Diagnostic Tools, NMT Memory Categories',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html',
        kind: 'official',
      },
      {
        title: 'Java Virtual Machine Specification, section 2.5: Run-Time Data Areas',
        url: 'https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5',
        kind: 'spec',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '11+',
        note: 'Container awareness is on by default since JDK 10 and 8u191. Metaspace replaced PermGen in Java 8.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: Metaspace being native memory since Java 8; container awareness in JDK 10 and 8u191.',
      fingerprint: '22098dcd11b75259',
    },
  },
  {
    id: 'garbage-collection',
    title: 'Garbage collection: reachability, generations, pauses',
    aliases: ['GC', 'G1', 'ZGC', 'stop-the-world', 'GC pause', 'generational GC'],
    domain: 'java',
    summary:
      'A tracing collector reclaims objects not reachable from GC roots. HotSpot collectors exploit the weak generational hypothesis (most objects die young) and trade pause time, throughput and memory: Serial, Parallel, G1 (default on most configurations since Java 9) and ZGC (generational mode available from Java 21).',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'gc-diagnostics',
      },
    ],
    objectives: [
      {
        id: 'gc-reachability-generations',
        level: 1,
        text: 'Define reachability from GC roots and reference strength, and explain why generational collection pays off.',
        relevance: 'essential',
      },
      {
        id: 'gc-log-reading',
        level: 2,
        text: 'Compute allocation rate and pause share from unified GC log lines and distinguish young, mixed and full collections.',
        relevance: 'expected',
      },
      {
        id: 'gc-cycle-collector-choice',
        level: 3,
        text: 'Describe the phases of a G1 cycle and choose among Serial, Parallel, G1 and ZGC for a workload latency and throughput profile.',
        relevance: 'expected',
      },
      {
        id: 'gc-pause-diagnosis',
        level: 3,
        text: 'Diagnose long pauses and GC CPU use from logs (humongous allocations, to-space exhaustion) and separate GC causes from safepoint or CPU-throttling causes.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['jvm-memory-areas'],
    related: ['jvm-memory-areas', 'managed-memory-leak', 'stack-and-heap'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/gc-diagnostics',
      },
      {
        kind: 'flashcard',
        id: 'concept-java-generational-hypothesis',
      },
      {
        kind: 'flashcard',
        id: 'concept-java-safepoint',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-gc-005',
        objective: 'gc-reachability-generations',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-gc-011',
        objective: 'gc-log-reading',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'java-gc-001',
        objective: 'gc-cycle-collector-choice',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'java-gc-006',
        objective: 'gc-cycle-collector-choice',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-gc-012',
        objective: 'gc-pause-diagnosis',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'java-gc-002',
        objective: 'gc-pause-diagnosis',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-gc-008',
        objective: 'gc-pause-diagnosis',
        dimensions: ['recall', 'communication', 'troubleshooting'],
      },
      {
        kind: 'incident',
        id: 'incident-lease-expiry-stale-writer',
        objective: 'gc-pause-diagnosis',
        dimensions: ['recognition'],
      },
    ],
    readings: [
      {
        title:
          'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Garbage-First (G1) Garbage Collector',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/garbage-first-g1-garbage-collector1.html',
        kind: 'official',
      },
      {
        title: 'HotSpot Virtual Machine Garbage Collection Tuning Guide (Java SE 21): Available Collectors',
        url: 'https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'Phase names as in the JDK 17 and 21 GC Tuning Guides and unified GC logs.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '9e89cc43fe331c79',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'executors-thread-pools',
    title: 'Executors and thread pools: queues, sizing, saturation and shutdown',
    aliases: ['ExecutorService', 'ThreadPoolExecutor', 'thread pool sizing', 'rejection policy', 'backpressure', 'thread starvation', 'virtual-thread executor', 'bounded queue'],
    domain: 'java',
    summary:
      'An executor runs tasks on reusable threads taken from a pool, with a work queue in front. Core size, maximum size, queue bound and rejection policy decide how a burst is absorbed, delayed or refused; sizing depends on whether work is CPU-bound or waits on I/O and on limited downstream resources.',
    modules: [
      { module: 'concurrency', subtopic: 'executors-async' },
      { module: 'concurrency', subtopic: 'coordination-virtual-threads' },
    ],
    objectives: [
      {
        id: 'ex-pool-mechanics',
        level: 2,
        text: 'Predict how a ThreadPoolExecutor creates threads, queues tasks and rejects them from its core size, maximum size and queue, and say what each rejection policy does.',
        relevance: 'essential',
      },
      {
        id: 'ex-sizing-virtual',
        level: 3,
        text: 'Derive a measured starting size for a pool from CPU-bound versus I/O-bound work, cap it by downstream limits such as connection pools, and explain what virtual threads change and what they do not.',
        relevance: 'expected',
      },
      {
        id: 'ex-saturation-starvation',
        level: 3,
        text: 'Diagnose pool saturation and thread starvation, including tasks that wait for tasks in the same pool, and choose bounds, rejection, timeouts or separate pools as the fix.',
        relevance: 'expected',
      },
      {
        id: 'ex-shutdown-cancel',
        level: 2,
        text: 'Shut an executor down correctly with shutdown, shutdownNow and awaitTermination, and explain cooperative cancellation by interruption and why a pool must have an owner that stops it.',
        relevance: 'expected',
      },
      {
        id: 'ex-graceful-shutdown',
        level: 3,
        text: 'Design a bounded graceful shutdown for a service with in-flight work: stop intake first, budget the drain and the forced stop within the grace period, rely on cooperative interruption, and make unfinished work safe to redeliver.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['thread', 'synchronization'],
    related: ['server-thread-pool', 'db-connection-pool', 'deadlock', 'concurrent-hash-map', 'python-concurrency-models'],
    resources: [
      { kind: 'primer', id: 'concurrency/executors-async' },
      { kind: 'primer', id: 'concurrency/coordination-virtual-threads' },
    ],
    assessments: [
      { kind: 'question', id: 'concurrency-executors-001', objective: 'ex-pool-mechanics', dimensions: ['recognition', 'mechanism', 'application'] },
      { kind: 'question', id: 'concurrency-coordination-006', objective: 'ex-sizing-virtual', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'spring-web-007', objective: 'ex-sizing-virtual', dimensions: ['application', 'mechanism'] },
      { kind: 'question', id: 'concurrency-executors-008', objective: 'ex-sizing-virtual', dimensions: ['application', 'communication', 'transfer'] },
      { kind: 'question', id: 'concurrency-executors-002', objective: 'ex-saturation-starvation', dimensions: ['communication', 'troubleshooting'] },
      { kind: 'question', id: 'concurrency-executors-007', objective: 'ex-saturation-starvation', dimensions: ['troubleshooting', 'mechanism'] },
      { kind: 'incident', id: 'incident-thread-pool-starvation', objective: 'ex-saturation-starvation', dimensions: ['recognition', 'troubleshooting'] },
      { kind: 'question', id: 'concurrency-executors-005', objective: 'ex-shutdown-cancel', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'concurrency-executors-040', objective: 'ex-shutdown-cancel', dimensions: ['troubleshooting'] },
      { kind: 'question', id: 'concurrency-executors-041', objective: 'ex-graceful-shutdown', dimensions: ['application', 'communication'] },
    ],
    readings: [
      {
        title: 'ThreadPoolExecutor (Java SE 21 API): Core and maximum pool sizes, Queuing, Rejected tasks',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
        kind: 'official',
      },
      {
        title: 'ExecutorService (Java SE 21 API): shutdown, shutdownNow, awaitTermination, close',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html',
        kind: 'official',
      },
      { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444', kind: 'spec' },
    ],
    versions: [
      { tech: 'Java', range: '21+', note: 'Virtual threads are final in Java 21 (JEP 444); ExecutorService is AutoCloseable since Java 19.' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'bae565570a89f475',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'managed-memory-leak',
    title: 'Memory leaks in garbage-collected languages',
    aliases: ['heap leak', 'unintentional retention', 'lapsed listener', 'classloader leak'],
    domain: 'java',
    summary:
      'In a garbage-collected language a leak is memory kept reachable but never used again: unbounded caches, forgotten listeners, static or ThreadLocal references, captured lambdas, class loaders. The collector cannot free it, so the live set grows until OutOfMemoryError.',
    modules: [
      {
        module: 'java-jvm',
        subtopic: 'gc-diagnostics',
      },
      {
        module: 'collections-streams',
        subtopic: 'map-internals',
      },
      {
        module: 'python',
        subtopic: 'functions-protocols',
      },
    ],
    objectives: [
      {
        id: 'leak-definition',
        level: 1,
        text: 'Define a managed-memory leak as reachable but unused objects, and say why the collector cannot reclaim them.',
        relevance: 'essential',
      },
      {
        id: 'leak-find-reference',
        level: 2,
        text: 'Identify in code the reference chain (static field, scheduled task, lambda capture, cache) that keeps objects reachable.',
        relevance: 'expected',
      },
      {
        id: 'leak-retention-patterns',
        level: 3,
        text: 'Recognise retention patterns such as weak keys with strong values, class loader leaks, finalizers, listeners and memoised methods, and say how to break each.',
        relevance: 'advanced',
      },
      {
        id: 'leak-diagnose-production',
        level: 3,
        text: 'Diagnose a slow leak from live-set trend, heap histogram or dump and GC logs, and confirm the fix.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['garbage-collection'],
    related: ['garbage-collection', 'jvm-memory-areas', 'shared-mutable-state'],
    resources: [
      {
        kind: 'primer',
        id: 'java-jvm/gc-diagnostics',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'java-gc-014',
        objective: 'leak-definition',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-gc-009',
        objective: 'leak-find-reference',
        dimensions: ['troubleshooting', 'application'],
      },
      {
        kind: 'question',
        id: 'collections-map-008',
        objective: 'leak-retention-patterns',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-runtime-002',
        objective: 'leak-retention-patterns',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-gc-007',
        objective: 'leak-retention-patterns',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'python-functions-007',
        objective: 'leak-retention-patterns',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'java-gc-003',
        objective: 'leak-diagnose-production',
        dimensions: ['recall', 'communication', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'java-gc-013',
        objective: 'leak-diagnose-production',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'incident',
        id: 'incident-jvm-memory-leak',
        objective: 'leak-diagnose-production',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Java SE 21 Troubleshooting Guide: Troubleshoot Memory Leaks',
        url: 'https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html',
        kind: 'official',
      },
      {
        title: 'JEP 421: Deprecate Finalization for Removal',
        url: 'https://openjdk.org/jeps/421',
        kind: 'spec',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '17 to 25',
        note: 'Finalization is deprecated since Java 9 and deprecated for removal since Java 18 (JEP 421), which also added `--finalization=disabled`.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: finalization deprecated since Java 9; weak-key and ThreadLocal leak patterns.',
      fingerprint: 'fa5dd7ca9dea26d3',
    },
  },
  {
    id: 'spring-transaction-boundaries',
    title: 'Spring transaction boundaries (@Transactional, proxies, propagation)',
    aliases: [
      '@Transactional',
      'self-invocation',
      'propagation',
      'REQUIRES_NEW',
      'NESTED',
      'UnexpectedRollbackException',
      'rollback rules',
      'TransactionalEventListener',
    ],
    domain: 'java',
    summary:
      'In Spring, @Transactional is applied by an AOP proxy around calls that cross the proxy, so self-invocation and private methods are not covered (interface proxies need public methods; class proxies add protected and package-visible ones from Spring 6.0). By default only unchecked exceptions roll back; propagation decides whether a call joins or suspends a transaction.',
    modules: [
      {
        module: 'spring-hibernate',
        subtopic: 'transactions',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'container-proxies',
      },
      {
        module: 'architecture-ddd',
        subtopic: 'tactical-ddd',
      },
    ],
    objectives: [
      {
        id: 'sptx-proxy-and-rollback',
        level: 1,
        text: 'State that @Transactional works through a proxy around a call and that by default unchecked exceptions roll back while checked exceptions do not.',
        relevance: 'essential',
      },
      {
        id: 'sptx-predict-behaviour',
        level: 2,
        text: 'Predict behaviour for self-invocation, propagation settings and the commit sequence (flush, before-commit, commit, after-commit).',
        relevance: 'essential',
      },
      {
        id: 'sptx-diagnose-boundaries',
        level: 3,
        text: 'Diagnose boundary defects: rollback-only marking, side effects before commit, after-commit listeners, proxy limits and connections held across remote calls.',
        relevance: 'expected',
      },
      {
        id: 'sptx-events-and-brokers',
        level: 4,
        text: 'Reason about domain events and messages across the transaction boundary, including after-commit publication and the case for an outbox.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['transaction-acid'],
    related: ['transaction-acid', 'optimistic-locking', 'db-connection-pool', 'transactional-outbox'],
    resources: [
      {
        kind: 'primer',
        id: 'spring-hibernate/transactions',
      },
      {
        kind: 'primer',
        id: 'spring-hibernate/container-proxies',
      },
      {
        kind: 'flashcard',
        id: 'concept-spring-self-invocation',
      },
      {
        kind: 'flashcard',
        id: 'concept-spring-rollback-rules',
      },
      {
        kind: 'flashcard',
        id: 'concept-spring-flush-vs-commit',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'spring-transactions-005',
        objective: 'sptx-proxy-and-rollback',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-001',
        objective: 'sptx-predict-behaviour',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-002',
        objective: 'sptx-predict-behaviour',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-006',
        objective: 'sptx-predict-behaviour',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-008',
        objective: 'sptx-predict-behaviour',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-container-006',
        objective: 'sptx-predict-behaviour',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-003',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-007',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-040',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-004',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['recall', 'communication', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-container-002',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'incident',
        id: 'incident-hikari-pool-exhaustion',
        objective: 'sptx-diagnose-boundaries',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'arch-tactical-008',
        objective: 'sptx-events-and-brokers',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-transactions-010',
        objective: 'sptx-events-and-brokers',
        dimensions: ['recall', 'application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Spring Framework reference: Rolling Back a Declarative Transaction',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework Javadoc: @EnableTransactionManagement (rollbackOn)',
        url: 'https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/EnableTransactionManagement.html',
        kind: 'official',
      },
      {
        title: 'Spring Framework reference: Transaction Propagation',
        url: 'https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'b7064bdb2bd1c5ab',
    },
  },
  {
    id: 'persistence-context',
    title: 'JPA persistence context (entity states, dirty checking, flush, merge)',
    aliases: [
      'first-level cache',
      'EntityManager',
      'Hibernate Session',
      'dirty checking',
      'flush',
      'merge',
      'detached entity',
      'cascade',
      'orphanRemoval',
      'LazyInitializationException',
    ],
    domain: 'java',
    summary:
      'The set of managed entity instances that one EntityManager (a Hibernate Session) tracks during a unit of work: at most one instance per identity, each with a snapshot that dirty checking compares at flush to decide which SQL to send. Entities outside it are new, detached or removed.',
    modules: [{ module: 'spring-hibernate', subtopic: 'jpa-persistence' }],
    objectives: [
      {
        id: 'pc-states-identity',
        level: 1,
        text: 'Name the four entity states (new, managed, detached, removed), say how an instance moves between them, and state that a context holds one instance per identity.',
        relevance: 'essential',
      },
      {
        id: 'pc-flush-and-dirty-checking',
        level: 2,
        text: 'Predict when SQL is sent: dirty checking at flush, the automatic flush before a query, the order of statements in a flush, and the difference between flush and commit.',
        relevance: 'essential',
      },
      {
        id: 'pc-merge-and-cascade',
        level: 2,
        text: 'Predict what merge, cascade and orphanRemoval do to a new or detached object graph, including which instance is managed afterwards.',
        relevance: 'expected',
      },
      {
        id: 'pc-lazy-and-growth',
        level: 3,
        text: 'Diagnose lazy loading outside an open context and a context that grows without bound, and choose a fetch plan, clear() in chunks or a stateless approach.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['transaction-acid'],
    related: ['spring-transaction-boundaries', 'optimistic-locking', 'object-equality-hashing', 'db-connection-pool'],
    resources: [
      { kind: 'primer', id: 'spring-hibernate/jpa-persistence' },
      { kind: 'flashcard', id: 'concept-spring-dirty-checking' },
      { kind: 'flashcard', id: 'concept-spring-flush-vs-commit' },
    ],
    assessments: [
      { kind: 'question', id: 'spring-jpa-006', objective: 'pc-states-identity', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'spring-jpa-005', objective: 'pc-states-identity', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'spring-jpa-010', objective: 'pc-flush-and-dirty-checking', dimensions: ['recognition', 'troubleshooting', 'mechanism'] },
      { kind: 'question', id: 'spring-jpa-013', objective: 'pc-merge-and-cascade', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'spring-jpa-014', objective: 'pc-merge-and-cascade', dimensions: ['recognition', 'mechanism', 'application'] },
      { kind: 'question', id: 'spring-jpa-003', objective: 'pc-lazy-and-growth', dimensions: ['recall', 'troubleshooting', 'communication'] },
      { kind: 'question', id: 'spring-jpa-012', objective: 'pc-lazy-and-growth', dimensions: ['recall', 'troubleshooting', 'communication'] },
    ],
    readings: [
      {
        title: 'An Introduction to Hibernate 7: Interacting with the database (persistence contexts, flushing, cascading, lazy fetching)',
        url: 'https://docs.hibernate.org/orm/7.0/introduction/html_single/',
        kind: 'official',
      },
      {
        title: 'Jakarta Persistence 3.2 specification, section 3.3 (entity instance life cycle, merge, synchronization to the database)',
        url: 'https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2',
        kind: 'spec',
      },
    ],
    versions: [
      {
        tech: 'Hibernate ORM',
        range: '7.4',
        note: 'Observed on 7.4.15: persist() of an entity whose non-optional many-to-one points at a new, unsaved entity fails at once with TransientPropertyValueException (wrapped in IllegalStateException); the specification requires the failure by flush at the latest.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against the Hibernate 7 user guide, the Spring Framework 7 transaction docs and PostgreSQL 17 docs; both Maven experiments (Hibernate 7.4, Spring Boot 4.2, H2) were re-run and matched the records. Findings applied and re-reviewed. No human expert review.',
      fingerprint: 'bd490811419fcfae',
    },
  },
  {
    id: 'java-compilation-and-class-loading',
    title: 'Java compilation, bytecode, class loading and the JIT',
    aliases: [
      'javac',
      'bytecode',
      'class file version',
      'JDK versus JRE',
      'class initialization',
      'static initializer',
      'JIT warm-up',
    ],
    domain: 'java',
    summary:
      'javac compiles source to bytecode in class files stamped with a format version; the JVM loads, verifies and initialises classes on demand and runs bytecode first interpreted, then JIT-compiled. The JDK adds the development tools to a runtime.',
    modules: [{ module: 'java-jvm', subtopic: 'jvm-runtime' }],
    objectives: [
      {
        id: 'jc-pipeline',
        level: 1,
        text: 'Describe how source becomes running behaviour (javac, class file and its version, JVM, interpreter and JIT), what the JDK and a runtime each contain, and why a class file can be rejected by an older JVM.',
        relevance: 'essential',
      },
      {
        id: 'jc-initialization',
        level: 2,
        text: 'Predict when a class is loaded and initialised and the order of static initialisers, superclass constructor, field initialisers and subclass constructor, including constants that do not trigger initialisation.',
        relevance: 'expected',
      },
      {
        id: 'jc-jit',
        level: 3,
        text: 'Explain tiered JIT compilation and why a fresh JVM is slower for its first minutes, and what that means for benchmarks and rolling deployments.',
        relevance: 'expected',
      },
    ],
    related: [
      'jvm-memory-areas',
      'garbage-collection',
      'inheritance-polymorphism-composition',
      'python-modules-and-execution',
    ],
    resources: [{ kind: 'primer', id: 'java-jvm/jvm-runtime' }],
    assessments: [
      { kind: 'question', id: 'java-runtime-018', objective: 'jc-pipeline', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'java-runtime-004', objective: 'jc-initialization', dimensions: ['mechanism'] },
      { kind: 'question', id: 'java-runtime-003', objective: 'jc-jit', dimensions: ['communication', 'mechanism'] },
    ],
    readings: [
      {
        title: 'The Java Virtual Machine Specification, SE 17, section 4.1: The ClassFile Structure',
        url: 'https://docs.oracle.com/javase/specs/jvms/se17/html/jvms-4.html',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 12.4: Initialization of Classes and Interfaces',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-12.html#jls-12.4',
        kind: 'spec',
      },
      {
        title: 'The javac command (JDK 17)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/specs/man/javac.html',
        kind: 'official',
      },
    ],
    versions: [
      { tech: 'Java', range: '11 to 17', note: 'Class file major versions: 55 for Java SE 11, 61 for Java SE 17.' },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Checked: JVMS 17 table 4.1-A (55 is Java 11, 61 is Java 17), JLS 12.4.1, 12.4.2 and 12.5, javac --release and the UnsupportedClassVersionError API; programs run on JDK 17.0.15. Not verified: tiered JIT and warm-up follow the reviewed jvm-runtime primer, HotSpot docs not re-read; jc-jit is taught only by that primer.',
      fingerprint: 'a0fd5fbcc9c6c057',
    },
  },
  {
    id: 'java-primitives-and-boxing',
    title: 'Java primitive and reference types, boxing and overload resolution',
    aliases: [
      'int versus Integer',
      'autoboxing',
      'unboxing NullPointerException',
      'Integer cache',
      'widening',
      'wrapper classes',
    ],
    domain: 'java',
    summary:
      'Java has eight primitive types whose variables hold the value itself (never null) and reference types whose variables hold a reference to an object. Wrapper classes box primitives for generics and collections, with identity traps, null unboxing and extra memory.',
    modules: [{ module: 'java-jvm', subtopic: 'language-types' }],
    objectives: [
      {
        id: 'jp-types',
        level: 1,
        text: 'Distinguish primitive from reference variables (value held directly, default values, no null, fixed ranges that wrap on overflow) and say why collections need wrapper types.',
        relevance: 'essential',
      },
      {
        id: 'jp-boxing',
        level: 2,
        text: 'Predict autoboxing behaviour: the Integer cache and == on wrappers, unboxing a null, and equals between different wrapper types such as Integer and Long map keys.',
        relevance: 'essential',
      },
      {
        id: 'jp-overloads',
        level: 2,
        text: 'Predict which overload the compiler selects when widening, boxing and varargs compete, from the static argument types.',
        relevance: 'expected',
      },
      {
        id: 'jp-memory',
        level: 2,
        text: 'Estimate the memory cost of boxed values compared with primitive arrays, using object headers and references.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['variables-types-and-scope'],
    related: [
      'binary-representation',
      'object-equality-hashing',
      'values-references-and-parameter-passing',
      'jvm-memory-areas',
    ],
    assessments: [
      { kind: 'question', id: 'java-lang-011', objective: 'jp-types', dimensions: ['recognition', 'mechanism'] },
      { kind: 'question', id: 'java-lang-005', objective: 'jp-boxing', dimensions: ['mechanism', 'recognition'] },
      { kind: 'question', id: 'java-lang-006', objective: 'jp-overloads', dimensions: ['mechanism'] },
      { kind: 'question', id: 'java-runtime-010', objective: 'jp-memory', dimensions: ['application', 'mechanism'] },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 4.2: Primitive Types and Values',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.2',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 5.1.7: Boxing Conversion',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-5.html#jls-5.1.7',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 15.12.2: Compile-Time Step 2: Determine Method Signature',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.12.2',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 4.2, 5.1.7 (identity guaranteed for -128 to 127), 15.12.2 and the Integer API (equals needs an Integer); boxing, overload and wrap examples run on JDK 17.0.15. Not verified: the memory estimate follows java-runtime-010 (header and padding assumptions, not measured with JOL). Taught by the lesson only.',
      fingerprint: '76eba484ef840685',
    },
  },
  {
    id: 'java-strings',
    title: 'Java strings: immutability, the pool and building strings',
    aliases: [
      'String immutability',
      'string pool',
      'intern',
      'string equality',
      'StringBuilder',
      'string concatenation in a loop',
    ],
    domain: 'java',
    summary:
      'A Java String never changes: its methods return new strings. Literals and constant expressions share pooled instances, so == compares identity and equals compares content. Immutability makes repeated concatenation copy the text each time, so loops use StringBuilder or join.',
    modules: [
      { module: 'java-jvm', subtopic: 'object-contracts' },
      { module: 'collections-streams', subtopic: 'stream-mechanics' },
    ],
    objectives: [
      {
        id: 'str-immutable',
        level: 1,
        text: 'Explain that String is immutable (methods return new strings), how literals and constant expressions are pooled, and why strings are compared with equals and not ==.',
        relevance: 'essential',
      },
      {
        id: 'str-building',
        level: 2,
        text: 'Choose StringBuilder, String.join or a collector over repeated concatenation or reduce when building a string, from the copying cost of immutable strings.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['java-primitives-and-boxing'],
    related: ['object-equality-hashing', 'big-o-notation', 'python-built-in-types'],
    assessments: [
      {
        kind: 'question',
        id: 'java-contracts-018',
        objective: 'str-immutable',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'collections-stream-003',
        objective: 'str-building',
        dimensions: ['mechanism', 'application'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 3.10.5: String Literals',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-3.html#jls-3.10.5',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 15.29: Constant Expressions',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-15.html#jls-15.29',
        kind: 'spec',
      },
      {
        title: 'String (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/String.html',
        kind: 'official',
      },
      {
        title: 'StringBuilder (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/StringBuilder.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 3.10.5, 15.29 and 12.5 (non-constant concatenation creates a new String) and the String API (constant, intern); pool example run on JDK 17.0.15. Not verified: the cost of repeated concatenation is arithmetic (n(n+1)/2 characters), not measured.',
      fingerprint: '7e74eea9ec1eb33a',
    },
  },
  {
    id: 'java-exceptions',
    title: 'Java exceptions: checked and unchecked, finally, try-with-resources and policy',
    aliases: [
      'checked exceptions',
      'unchecked exceptions',
      'try-with-resources',
      'suppressed exceptions',
      'exception translation',
      'exception chaining',
      'finally',
    ],
    domain: 'java',
    summary:
      'Java exceptions are checked (declared or caught), unchecked (RuntimeException and Error) or errors. Finally and try-with-resources run cleanup on every path, with defined rules for exceptions thrown by close and by finally. A service needs a policy for where to translate, log and handle each kind of failure.',
    modules: [{ module: 'java-jvm', subtopic: 'object-contracts' }],
    objectives: [
      {
        id: 'jx-flow',
        level: 2,
        text: 'Predict what runs and what propagates through try, catch, finally and try-with-resources, including reverse-order closing, suppressed exceptions and a finally that returns.',
        relevance: 'essential',
      },
      {
        id: 'jx-translate',
        level: 2,
        text: 'Translate a low-level exception into one that fits the layer while keeping the original as the cause, and avoid swallowing, double logging and losing the stack trace.',
        relevance: 'essential',
      },
      {
        id: 'jx-policy',
        level: 3,
        text: 'Classify failures (expected outcome, invalid input, transient or permanent infrastructure failure, programming error), choose checked or unchecked for each, and set where to catch, translate, log and retry.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['functions-and-control-flow'],
    related: ['python-exceptions-and-context-managers', 'api-contracts-and-errors', 'retries-backoff', 'timeouts'],
    resources: [{ kind: 'flashcard', id: 'concept-java-finally-return' }],
    assessments: [
      { kind: 'question', id: 'java-contracts-004', objective: 'jx-flow', dimensions: ['mechanism'] },
      { kind: 'question', id: 'java-contracts-003', objective: 'jx-flow', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'java-contracts-006',
        objective: 'jx-translate',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-009',
        objective: 'jx-policy',
        dimensions: ['communication', 'application'],
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, chapter 11: Exceptions',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-11.html#jls-11.1.1',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 14.20.3: try-with-resources',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-14.html#jls-14.20.3',
        kind: 'spec',
      },
      {
        title: 'AutoCloseable (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/AutoCloseable.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 11.1.1 (checked and unchecked), 14.20.2 and 14.20.3 (finally replaces, reverse-order close, suppressed) and the AutoCloseable API. Not verified: jx-policy (classify, translate, log, retry) is judgement. No lesson or primer teaches it (the object-contracts primer lacks jx-policy): needs instruction.',
      fingerprint: '923e8a49d5853edf',
    },
  },
  {
    id: 'java-generics',
    title: 'Java generics: type safety, erasure and wildcards',
    aliases: [
      'type erasure',
      'PECS',
      'bounded wildcards',
      'invariance',
      'raw types',
      'heap pollution',
      'generic methods',
    ],
    domain: 'java',
    summary:
      'Generics give compile-time type safety for containers and methods, and the compiler then erases the type arguments, so List<String> and List<Integer> are one class at run time. Wildcards let an API accept families of types: producer extends, consumer super.',
    modules: [{ module: 'java-jvm', subtopic: 'language-types' }],
    objectives: [
      {
        id: 'jg-erasure',
        level: 2,
        text: 'Explain what generics guarantee at compile time and what erasure removes at run time (no new T(), no instanceof List<String>, unchecked casts failing later), and that signatures keep their generic types for reflection.',
        relevance: 'essential',
      },
      {
        id: 'jg-wildcards',
        level: 2,
        text: 'Write method signatures with bounded wildcards by the producer-extends, consumer-super rule, and explain why generic types are invariant while arrays are covariant.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['interfaces-and-contracts'],
    related: ['java-streams', 'java-primitives-and-boxing'],
    resources: [{ kind: 'flashcard', id: 'concept-java-type-erasure' }],
    assessments: [
      { kind: 'question', id: 'java-lang-007', objective: 'jg-erasure', dimensions: ['mechanism', 'recognition'] },
      { kind: 'question', id: 'java-lang-002', objective: 'jg-wildcards', dimensions: ['application', 'mechanism'] },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 4.6: Type Erasure',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.6',
        kind: 'spec',
      },
      {
        title: 'Java Language Specification, section 4.5: Parameterized Types',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-4.html#jls-4.5',
        kind: 'spec',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: JLS 4.5 and 4.6 (erasure removes parameterized types). The Signature-attribute reflection claim rests on reviewed java-lang-007; JVMS not re-read. PECS is a convention, not in the JLS. No instruction: the language-types primer lacks the reflection point and any worked example; needs instruction.',
      fingerprint: '5e22e7f590131929',
    },
  },
  {
    id: 'java-streams',
    title: 'Java streams: lazy pipelines, collecting, Optional and parallelism',
    aliases: [
      'Stream API',
      'intermediate and terminal operations',
      'collect',
      'Collectors',
      'Optional',
      'parallel streams',
      'reduce',
    ],
    domain: 'java',
    summary:
      'A stream is a lazy pipeline description: a source, intermediate operations and one terminal operation that triggers a single pass. Results are gathered with collect or reduce, Optional models a possibly absent result, and parallel streams pay off only for CPU-bound work on splittable data.',
    modules: [
      { module: 'collections-streams', subtopic: 'stream-mechanics' },
      { module: 'collections-streams', subtopic: 'aggregation' },
    ],
    objectives: [
      {
        id: 'js-pipeline',
        level: 2,
        text: 'Describe a stream as a lazy pipeline with one terminal operation, and predict the order in which elements pass the stages and when short-circuiting stops the work.',
        relevance: 'essential',
      },
      {
        id: 'js-collect',
        level: 2,
        text: 'Aggregate with collect and Collectors (groupingBy, toMap, joining) and explain why reduce is wrong for mutable accumulation and expensive for string building.',
        relevance: 'essential',
      },
      {
        id: 'js-optional',
        level: 1,
        text: 'Use Optional as a return type and predict when orElse evaluates its argument and orElseGet does not.',
        relevance: 'expected',
      },
      {
        id: 'js-parallel',
        level: 3,
        text: 'Decide whether a parallel stream helps from the size, the source and whether the work blocks, and name the shared-state hazards of side effects in it.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['functional-programming-basics'],
    related: ['hash-aggregation', 'java-strings', 'thread', 'shared-mutable-state'],
    resources: [{ kind: 'flashcard', id: 'concept-collections-map-vs-flatmap' }],
    assessments: [
      { kind: 'question', id: 'collections-stream-001', objective: 'js-pipeline', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'collections-aggregation-003',
        objective: 'js-collect',
        dimensions: ['application', 'mechanism'],
      },
      { kind: 'question', id: 'collections-stream-003', objective: 'js-collect', dimensions: ['mechanism'] },
      {
        kind: 'question',
        id: 'collections-stream-004',
        objective: 'js-optional',
        dimensions: ['mechanism', 'recognition'],
      },
      {
        kind: 'question',
        id: 'collections-stream-006',
        objective: 'js-parallel',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'collections-stream-002',
        objective: 'js-parallel',
        dimensions: ['communication', 'application'],
      },
    ],
    readings: [
      {
        title: 'java.util.stream package summary (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/stream/package-summary.html',
        kind: 'official',
      },
      {
        title: 'Optional (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Optional.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Checked: stream package summary (laziness, stateless, non-interference, side effects) and the Optional API (orElse takes a value, orElseGet a supplier). Not verified: when parallel streams pay off is judgement. No instruction: the primers lack why orElse is eager, joining and the string cost of reduce; needs instruction.',
      fingerprint: '1a78511c692c7cf0',
    },
  },
  {
    id: 'java-records-and-immutability',
    title: 'Java records and immutable classes',
    aliases: ['record', 'compact constructor', 'defensive copy', 'immutable class', 'sealed types', 'value object'],
    domain: 'java',
    summary:
      'A record is a transparent final carrier whose constructor, accessors, equals, hashCode and toString derive from its components; it is only shallowly immutable. A truly immutable class needs final fields, no overridable methods and defensive copies of mutable inputs and outputs.',
    modules: [
      { module: 'java-jvm', subtopic: 'language-types' },
      { module: 'java-jvm', subtopic: 'object-contracts' },
    ],
    objectives: [
      {
        id: 'jr-records',
        level: 2,
        text: 'State what a record generates and what it leaves out: component-based equals, shallow immutability, array and mutable-collection components, and validation or copying in a compact constructor.',
        relevance: 'essential',
      },
      {
        id: 'jr-immutable',
        level: 2,
        text: 'List what an immutable class needs (final class or fields, no escaping this, defensive copies in and out) and find the holes in a class claimed to be immutable.',
        relevance: 'essential',
      },
      {
        id: 'jr-modelling',
        level: 3,
        text: 'Compare modelling a closed set of outcomes with records and a sealed hierarchy against a class with a type code, in terms of exhaustiveness and change.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['values-references-and-parameter-passing'],
    related: [
      'object-equality-hashing',
      'shared-mutable-state',
      'encapsulation-and-abstraction',
      'python-classes-and-dataclasses',
    ],
    assessments: [
      { kind: 'question', id: 'java-contracts-005', objective: 'jr-records', dimensions: ['recognition', 'mechanism'] },
      {
        kind: 'question',
        id: 'java-contracts-002',
        objective: 'jr-immutable',
        dimensions: ['troubleshooting', 'recognition'],
      },
      {
        kind: 'question',
        id: 'java-lang-009',
        objective: 'jr-modelling',
        dimensions: ['communication', 'application'],
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '16 to 21',
        note: 'Records are final in Java 16 and sealed types in Java 17; exhaustive pattern switch over a sealed hierarchy is final only in Java 21 (preview in 17).',
      },
    ],
    readings: [
      {
        title: 'Java Language Specification, section 8.10: Record Classes',
        url: 'https://docs.oracle.com/javase/specs/jls/se17/html/jls-8.html#jls-8.10',
        kind: 'spec',
      },
      {
        title: 'Record (Java SE 17 API)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Record.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references', 'versions'],
      limitations:
        'Checked: JLS 8.10 (implicitly final, component fields, accessors) and the Record API (shallowly immutable, transparent carrier). Not verified: the immutable-class recipe and record versus sealed comparison are judgement. No instruction: the primers lack the comparison with a type code (jr-modelling); needs instruction.',
      fingerprint: 'e5d279c4c2ef8d3b',
    },
  },
  {
    id: 'cpu-profiling',
    title: 'CPU profiling (sampling, self and total time, flame graphs)',
    aliases: ['profiler', 'flame graph', 'sampling profiler', 'JFR', 'async-profiler', 'hot path', 'self time', 'inclusive time', 'off-CPU'],
    domain: 'java',
    summary:
      'A sampling profiler records the call stacks of running threads at intervals, so the share of samples in a method estimates the share of CPU time spent there. Self time shows the leaf that was running; total time shows the paths that lead to it. A CPU profile does not show time spent waiting.',
    modules: [{ module: 'java-jvm', subtopic: 'gc-diagnostics' }],
    objectives: [
      {
        id: 'cp-sampling',
        level: 2,
        text: 'Explain how a sampling profiler works, how it differs from instrumentation, and what its overhead and sampling bias mean for the results.',
        relevance: 'expected',
      },
      {
        id: 'cp-read',
        level: 3,
        text: 'Read a CPU profile or flame graph using self and total time, find the code path you own that causes the cost, and choose a change to try first.',
        relevance: 'essential',
      },
      {
        id: 'cp-off-cpu',
        level: 3,
        text: 'Recognise when latency is caused by waiting that a CPU profile cannot show, and choose evidence that can: blocking events, wall-clock profiles, thread dumps or traces.',
        relevance: 'essential',
      },
    ],
    prerequisites: ['jvm-memory-areas'],
    related: ['garbage-collection', 'executors-thread-pools'],
    resources: [{ kind: 'primer', id: 'java-jvm/gc-diagnostics' }],
    assessments: [
      { kind: 'question', id: 'java-gc-015', objective: 'cp-read', dimensions: ['application'] },
      { kind: 'question', id: 'java-gc-016', objective: 'cp-off-cpu', dimensions: ['mechanism', 'troubleshooting', 'transfer', 'communication'] },
      { kind: 'question', id: 'java-gc-017', objective: 'cp-sampling', dimensions: ['recognition', 'mechanism'] },
    ],
    readings: [
      { title: 'JDK 21 tools: jfr', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html', kind: 'official' },
      { title: 'Brendan Gregg: Flame Graphs', url: 'https://www.brendangregg.com/flamegraphs.html', kind: 'article' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-11',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Objectives and assessment mapping checked by an independent model. No human expert review.',
      fingerprint: '7c44e8bd77a35119',
    },
  },
  {
    id: 'performance-investigation',
    title: 'Performance investigation and benchmarking method',
    aliases: ['benchmarking', 'microbenchmark', 'JMH', 'warm-up', 'latency percentiles', 'critical path', 'latency attribution', 'trace waterfall', 'coordinated omission', 'bottleneck'],
    domain: 'java',
    summary:
      'A method for performance work: state the goal and workload, take a baseline, change one variable at a time and re-measure with percentiles and their uncertainty. It covers benchmark traps on the JVM (warm-up, dead code, constant folding, noise) and attributing request latency along the critical path of a trace.',
    modules: [
      { module: 'java-jvm', subtopic: 'jvm-runtime' },
      { module: 'sre', subtopic: 'observability' },
      { module: 'testing', subtopic: 'async-reliability' },
      { module: 'system-design', subtopic: 'scaling-tradeoffs' },
    ],
    objectives: [
      {
        id: 'pi-method',
        level: 3,
        text: 'Run a performance investigation as a method: state goal and workload, take a baseline, form a hypothesis, change one variable, re-measure with percentiles and saturation signals, and recognise when the bottleneck moves.',
        relevance: 'essential',
      },
      {
        id: 'pi-benchmark',
        level: 3,
        text: 'Design and critique a benchmark: warm-up and JIT, forks, dead-code elimination, constant folding, noise and repetition, the percentile that matters and coordinated omission, and report the result with its uncertainty.',
        relevance: 'expected',
      },
      {
        id: 'pi-attribution',
        level: 3,
        text: 'Attribute request latency from a trace waterfall and client-side timings: find the critical path, separate connection setup, queueing and pool waits from service time, and choose the next measurement.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['java-compilation-and-class-loading', 'latency-throughput'],
    related: ['cpu-profiling', 'garbage-collection', 'db-connection-pool'],
    assessments: [
      { kind: 'question', id: 'sysdesign-scaling-001', objective: 'pi-method', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'java-gc-008', objective: 'pi-method', dimensions: ['troubleshooting', 'transfer', 'communication'] },
      { kind: 'question', id: 'testing-async-002', objective: 'pi-benchmark', dimensions: ['application', 'transfer', 'communication'] },
      { kind: 'question', id: 'testing-async-008', objective: 'pi-benchmark', dimensions: ['recognition', 'application'] },
      { kind: 'question', id: 'java-runtime-019', objective: 'pi-benchmark', dimensions: ['application', 'troubleshooting'] },
      { kind: 'question', id: 'java-runtime-020', objective: 'pi-benchmark', dimensions: ['application', 'communication'] },
      { kind: 'question', id: 'sre-observability-010', objective: 'pi-attribution', dimensions: ['troubleshooting', 'transfer', 'communication'] },
      { kind: 'question', id: 'sre-observability-011', objective: 'pi-attribution', dimensions: ['application'] },
    ],
    readings: [
      { title: 'OpenJDK JMH samples (warm-up, dead code, constant folding, forking)', url: 'https://github.com/openjdk/jmh/tree/master/jmh-samples/src/main/java/org/openjdk/jmh/samples', kind: 'official' },
      { title: 'Brendan Gregg: The USE Method', url: 'https://www.brendangregg.com/usemethod.html', kind: 'article' },
      { title: 'Google SRE book, chapter 6: Monitoring Distributed Systems', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', kind: 'book' },
      { title: 'Gil Tene: wrk2 README (coordinated omission)', url: 'https://github.com/giltene/wrk2', kind: 'article' },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'An independent model reviewed it against the JMH samples, wrk2 and Gil Tene on coordinated omission, the USE method and the SRE book, re-ran the warm-up benchmark on JDK 21 and the exhibit script; its findings were applied and a re-review approved them. One machine, no JMH run. No human expert review.',
      fingerprint: '2ee4ba211636732d',
    },
  },
])

