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
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the Java 9 default (JEP 248 not fetched); G1 phases beyond the JDK 21 guide.',
      fingerprint: '136a881eed5b3737',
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
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the commit sequence of transaction synchronisation callbacks.',
      fingerprint: '57beb12d1e001354',
    },
  },
])
