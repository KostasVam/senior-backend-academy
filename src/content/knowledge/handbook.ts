/**
 * Which segments of a lesson that teaches several concepts explain each concept. Lessons that
 * teach one concept need no entry. Validated by `npm run content:validate`; see
 * src/domain/content/handbook.ts.
 */
import type { HandbookEntry } from '@/domain/content/handbook'

const handbook: HandbookEntry[] = [
  {
    concept: 'normalization',
    segments: [
      'data-normalization-indexes-and-plans/normalization-explained',
      'data-normalization-indexes-and-plans/decomposition-diagram',
    ],
  },
  {
    concept: 'synchronization',
    segments: ['concurrency-synchronization-and-thread-pools/synchronization-explained', 'concurrency-synchronization-and-thread-pools/interleaving-timeline', 'concurrency-synchronization-and-thread-pools/worked-lost-update'],
  },
  {
    concept: 'executors-thread-pools',
    segments: ['concurrency-synchronization-and-thread-pools/pools-explained', 'concurrency-synchronization-and-thread-pools/pool-submission-table', 'concurrency-synchronization-and-thread-pools/worked-pool-sizing', 'concurrency-thread-dump-diagnosis/worked-io-and-saturation', 'concurrency-thread-dump-diagnosis/worked-futures', 'concurrency-thread-dump-diagnosis/worked-connection-pool'],
  },
  {
    concept: 'database-indexes',
    segments: [
      'data-normalization-indexes-and-plans/indexes-explained',
      'data-normalization-indexes-and-plans/worked-composite-index',
    ],
  },
  { concept: 'query-execution-plans', segments: ['data-normalization-indexes-and-plans/plans-explained'] },
  { concept: 'relational-model', segments: ['data-relational-model-and-sql/tables-and-keys'] },
  {
    concept: 'relational-algebra',
    segments: ['data-relational-model-and-sql/algebra-and-sql', 'data-relational-model-and-sql/algebra-diagram'],
  },
  { concept: 'sql-dml-basics', segments: ['data-relational-model-and-sql/select-and-dml'] },
  {
    concept: 'sql-joins-subqueries',
    segments: ['data-relational-model-and-sql/joins-and-subqueries', 'data-relational-model-and-sql/worked-fan-out'],
  },
  {
    concept: 'sql-aggregation-null',
    segments: ['data-relational-model-and-sql/worked-fan-out', 'data-relational-model-and-sql/aggregation-and-null'],
  },
  { concept: 'replication', segments: ['distributed-replication-consistency-and-coordination/replication-explained'] },
  {
    concept: 'consistency-models',
    segments: [
      'distributed-replication-consistency-and-coordination/consistency-explained',
      'distributed-replication-consistency-and-coordination/consistency-diagram',
    ],
  },
  {
    concept: 'coordination-basics',
    segments: [
      'distributed-replication-consistency-and-coordination/coordination-explained',
      'distributed-replication-consistency-and-coordination/worked-quorum',
    ],
  },
  { concept: 'distributed-system-model', segments: ['distributed-systems-basics/failure-premise'] },
  { concept: 'sync-async-communication', segments: ['distributed-systems-basics/sync-async'] },
  { concept: 'latency-throughput', segments: ['distributed-systems-basics/latency-throughput-explained'] },
  {
    concept: 'availability-redundancy',
    segments: [
      'distributed-systems-basics/availability-explained',
      'distributed-systems-basics/availability-diagram',
      'distributed-systems-basics/worked-chain',
    ],
  },
  {
    concept: 'searching-algorithms',
    segments: [
      'dsa-search-invariants-and-recursion/search-explained',
      'dsa-search-invariants-and-recursion/binary-search-example',
    ],
  },
  {
    concept: 'loop-invariants',
    segments: [
      'dsa-search-invariants-and-recursion/search-explained',
      'dsa-search-invariants-and-recursion/binary-search-example',
    ],
  },
  { concept: 'recursion', segments: ['dsa-search-invariants-and-recursion/recursion-explained'] },
  {
    concept: 'heap-priority-queue',
    segments: [
      'dsa-core-techniques/heap-explained',
      'dsa-core-techniques/heap-array',
      'dsa-core-techniques/heap-example',
    ],
  },
  {
    concept: 'sorting-algorithms',
    segments: ['dsa-core-techniques/sorting-explained', 'dsa-core-techniques/stable-example'],
  },
  {
    concept: 'dynamic-programming',
    segments: [
      'dsa-core-techniques/dp-explained',
      'dsa-core-techniques/dp-table-diagram',
      'dsa-core-techniques/dp-example',
    ],
  },
  {
    concept: 'two-pointers-sliding-window',
    segments: ['dsa-core-techniques/window-explained', 'dsa-core-techniques/window-example'],
  },
  { concept: 'time-space-tradeoff', segments: ['dsa-core-techniques/tradeoff-explained'] },
  {
    concept: 'linear-structures',
    segments: [
      'dsa-linear-structures-and-sets/linear-explained',
      'dsa-linear-structures-and-sets/reverse-trace',
      'dsa-linear-structures-and-sets/deque-end-table',
    ],
  },
  { concept: 'set-data-structure', segments: ['dsa-linear-structures-and-sets/sets-explained'] },
  { concept: 'balanced-search-trees', segments: ['dsa-balanced-trees-and-tries/balance-explained'] },
  {
    concept: 'trie',
    segments: [
      'dsa-balanced-trees-and-tries/trie-explained',
      'dsa-balanced-trees-and-tries/trie-nodes-diagram',
      'dsa-balanced-trees-and-tries/longest-prefix-example',
    ],
  },
  {
    concept: 'refactoring-and-technical-debt',
    segments: [
      'engineering-refactoring-and-code-review/what-refactoring-is',
      'engineering-refactoring-and-code-review/refactor-untested-function',
    ],
  },
  { concept: 'code-review', segments: ['engineering-refactoring-and-code-review/what-review-is'] },
  {
    concept: 'memory-hierarchy',
    segments: [
      'hardware-memory-hierarchy-and-storage/hierarchy-explained',
      'hardware-memory-hierarchy-and-storage/locality-arithmetic',
    ],
  },
  {
    concept: 'storage-and-durability',
    segments: [
      'hardware-memory-hierarchy-and-storage/storage-explained',
      'hardware-memory-hierarchy-and-storage/durability-ladder',
    ],
  },
  { concept: 'cpu-pipelines', segments: ['hardware-pipelines-and-cores/pipeline-explained'] },
  {
    concept: 'multicore-memory-ordering',
    segments: [
      'hardware-pipelines-and-cores/worked-amdahl',
      'hardware-pipelines-and-cores/cores-explained',
      'hardware-pipelines-and-cores/message-passing-table',
    ],
  },
  {
    concept: 'hash-table',
    segments: [
      'hash-tables-and-hashmap/how-it-works',
      'hash-tables-and-hashmap/bucket-picture',
      'hash-tables-and-hashmap/trace-put-and-resize',
    ],
  },
  {
    concept: 'java-hashmap',
    segments: ['hash-tables-and-hashmap/how-it-works', 'hash-tables-and-hashmap/trace-put-and-resize'],
  },
  { concept: 'hash-function', segments: ['hash-tables-and-hashmap/how-it-works'] },
  {
    concept: 'java-exceptions',
    segments: [
      'java-exceptions-generics-streams-records/exceptions-explained',
      'java-exceptions-generics-streams-records/failure-policy-table',
      'java-exceptions-generics-streams-records/trace-policy',
    ],
  },
  {
    concept: 'java-generics',
    segments: [
      'java-exceptions-generics-streams-records/generics-explained',
      'java-exceptions-generics-streams-records/generics-at-runtime-table',
      'java-exceptions-generics-streams-records/trace-generics',
    ],
  },
  {
    concept: 'java-streams',
    segments: [
      'java-exceptions-generics-streams-records/streams-explained',
      'java-exceptions-generics-streams-records/trace-reduce-and-optional',
    ],
  },
  {
    concept: 'java-records-and-immutability',
    segments: [
      'java-exceptions-generics-streams-records/records-explained',
      'java-exceptions-generics-streams-records/trace-holes',
    ],
  },
  {
    concept: 'java-compilation-and-class-loading',
    segments: [
      'java-language-semantics/compile-and-run',
      'java-language-semantics/init-order-picture',
      'java-language-semantics/trace-initialisation',
    ],
  },
  {
    concept: 'java-primitives-and-boxing',
    segments: ['java-language-semantics/types-boxing-strings', 'java-language-semantics/trace-boxing'],
  },
  { concept: 'java-strings', segments: ['java-language-semantics/types-boxing-strings'] },
  { concept: 'functional-programming-basics', segments: ['java-language-semantics/functional-basics'] },
  { concept: 'files-and-directories', segments: ['linux-shell-files-and-host-tools/files-links-inodes'] },
  {
    concept: 'shell-pipelines',
    segments: [
      'linux-shell-files-and-host-tools/streams-pipes-status',
      'linux-shell-files-and-host-tools/pipeline-worked-example',
    ],
  },
  { concept: 'environment-variables', segments: ['linux-shell-files-and-host-tools/environment'] },
  { concept: 'container-images', segments: ['linux-shell-files-and-host-tools/environment'] },
  {
    concept: 'network-diagnostic-tools',
    segments: ['linux-shell-files-and-host-tools/network-tools', 'linux-shell-files-and-host-tools/tools-table'],
  },
  { concept: 'host-resource-monitoring', segments: ['linux-shell-files-and-host-tools/monitoring'] },
  { concept: 'package-management', segments: ['linux-shell-files-and-host-tools/packages'] },
  { concept: 'deployment-strategies', segments: ['linux-shell-files-and-host-tools/deployments'] },
  {
    concept: 'loop-invariants-and-induction',
    segments: [
      'math-invariants-induction-and-recurrences/invariants-explained',
      'math-invariants-induction-and-recurrences/worked-isqrt-invariant',
    ],
  },
  {
    concept: 'recurrence-relations',
    segments: [
      'math-invariants-induction-and-recurrences/recurrences-explained',
      'math-invariants-induction-and-recurrences/recurrence-table',
    ],
  },
  {
    concept: 'relations-functions-orders',
    segments: [
      'math-relations-orders-and-graphs/relations-explained',
      'math-relations-orders-and-graphs/equivalence-orders-explained',
      'math-relations-orders-and-graphs/relation-properties-table',
    ],
  },
  {
    concept: 'graph-fundamentals',
    segments: [
      'math-relations-orders-and-graphs/graphs-explained',
      'math-relations-orders-and-graphs/worked-topological-waves',
    ],
  },
  { concept: 'set-operations', segments: ['math-sets-logic-and-counting/sets-explained'] },
  {
    concept: 'boolean-logic',
    segments: [
      'math-sets-logic-and-counting/logic-explained',
      'math-sets-logic-and-counting/de-morgan-table',
      'math-sets-logic-and-counting/worked-negation-null',
    ],
  },
  {
    concept: 'counting-and-collisions',
    segments: [
      'math-sets-logic-and-counting/counting-probability-explained',
      'math-sets-logic-and-counting/birthday-table',
      'math-sets-logic-and-counting/worked-id-size',
    ],
  },
  { concept: 'probability-basics', segments: ['math-sets-logic-and-counting/counting-probability-explained'] },
  {
    concept: 'append-only-log',
    segments: ['messaging-and-kafka/queue-log-partitions', 'messaging-and-kafka/offsets-and-redelivery'],
  },
  { concept: 'kafka-partitions-ordering', segments: ['messaging-and-kafka/queue-log-partitions'] },
  {
    concept: 'consumer-groups-offsets',
    segments: [
      'messaging-and-kafka/consumers-and-offsets',
      'messaging-and-kafka/offsets-and-redelivery',
      'messaging-and-kafka/trace-crash-and-redelivery',
    ],
  },
  {
    concept: 'delivery-guarantees',
    segments: [
      'messaging-and-kafka/consumers-and-offsets',
      'messaging-and-kafka/offsets-and-redelivery',
      'messaging-and-kafka/trace-crash-and-redelivery',
    ],
  },
  { concept: 'idempotency', segments: ['messaging-and-kafka/make-it-idempotent'] },
  { concept: 'transactional-outbox', segments: ['messaging-and-kafka/make-it-idempotent'] },
  { concept: 'floating-point', segments: ['money-in-software/how-money-works'] },
  { concept: 'decimal-arithmetic', segments: ['money-in-software/how-money-works'] },
  {
    concept: 'rounding-modes',
    segments: [
      'money-in-software/how-money-works',
      'money-in-software/rounding-table',
      'money-in-software/trace-split',
    ],
  },
  { concept: 'money-representation', segments: ['money-in-software/how-money-works'] },
  {
    concept: 'network-layers-and-ethernet',
    segments: [
      'network-addressing-and-transport/layers-and-local-delivery',
      'network-addressing-and-transport/hops-table',
    ],
  },
  {
    concept: 'ip-addressing-and-routing',
    segments: [
      'network-addressing-and-transport/addresses-and-routes',
      'network-addressing-and-transport/hops-table',
      'network-addressing-and-transport/worked-subnet-and-route',
    ],
  },
  { concept: 'nat', segments: ['network-addressing-and-transport/nat-explained'] },
  { concept: 'tcp-flow-congestion', segments: ['network-addressing-and-transport/windows-explained'] },
  {
    concept: 'kernel-user-space',
    segments: [
      'os-kernel-signals-and-scheduling/kernel-and-system-calls',
      'os-kernel-signals-and-scheduling/one-kernel',
    ],
  },
  { concept: 'system-call', segments: ['os-kernel-signals-and-scheduling/kernel-and-system-calls'] },
  {
    concept: 'file-descriptor',
    segments: ['os-kernel-signals-and-scheduling/descriptors', 'os-kernel-signals-and-scheduling/descriptor-table'],
  },
  {
    concept: 'unix-signals',
    segments: ['os-kernel-signals-and-scheduling/signals', 'os-kernel-signals-and-scheduling/signal-worked-example'],
  },
  { concept: 'cpu-scheduling', segments: ['os-kernel-signals-and-scheduling/scheduling'] },
  {
    concept: 'deadlock',
    segments: [
      'os-kernel-signals-and-scheduling/deadlock',
      'os-kernel-signals-and-scheduling/transfer-worked-example',
      'concurrency-thread-dump-diagnosis/deadlock-report',
      'concurrency-thread-dump-diagnosis/worked-lock-states',
      'concurrency-thread-dump-diagnosis/worked-futures',
    ],
  },
  {
    concept: 'thread',
    segments: ['concurrency-thread-dump-diagnosis/reading-explained', 'concurrency-thread-dump-diagnosis/states-table'],
  },
  { concept: 'stack-and-heap', segments: ['processes-threads-and-jvm-memory/process-to-stack-and-heap'] },
  {
    concept: 'jvm-memory-areas',
    segments: [
      'processes-threads-and-jvm-memory/jvm-memory-gc-leaks',
      'processes-threads-and-jvm-memory/memory-areas-table',
      'processes-threads-and-jvm-memory/budget-for-a-container',
    ],
  },
  { concept: 'garbage-collection', segments: ['processes-threads-and-jvm-memory/jvm-memory-gc-leaks'] },
  { concept: 'managed-memory-leak', segments: ['processes-threads-and-jvm-memory/jvm-memory-gc-leaks'] },
  { concept: 'encapsulation-and-abstraction', segments: ['programming-object-oriented-design/encapsulation'] },
  {
    concept: 'inheritance-polymorphism-composition',
    segments: [
      'programming-object-oriented-design/polymorphism',
      'programming-object-oriented-design/dispatch-table',
      'programming-object-oriented-design/trace-dispatch',
    ],
  },
  { concept: 'interfaces-and-contracts', segments: ['programming-object-oriented-design/contracts'] },
  {
    concept: 'dependency-injection-and-inversion',
    segments: ['programming-object-oriented-design/dependencies', 'programming-object-oriented-design/trace-injection'],
  },
  { concept: 'variables-types-and-scope', segments: ['programming-values-scope-and-functions/types-and-scope'] },
  {
    concept: 'values-references-and-parameter-passing',
    segments: [
      'programming-values-scope-and-functions/values-and-references',
      'programming-values-scope-and-functions/what-a-call-leaves',
      'programming-values-scope-and-functions/trace-pass-by-value',
    ],
  },
  {
    concept: 'functions-and-control-flow',
    segments: [
      'programming-values-scope-and-functions/control-and-functions',
      'programming-values-scope-and-functions/trace-control-flow',
    ],
  },
  {
    concept: 'python-classes-and-dataclasses',
    segments: [
      'python-classes-modules-and-tooling/classes-explained',
      'python-classes-modules-and-tooling/class-attribute-worked',
    ],
  },
  {
    concept: 'python-modules-and-execution',
    segments: [
      'python-classes-modules-and-tooling/modules-and-execution',
      'python-classes-modules-and-tooling/two-phases',
    ],
  },
  { concept: 'python-type-hints', segments: ['python-classes-modules-and-tooling/hints-explained'] },
  {
    concept: 'python-pytest-basics',
    segments: [
      'python-classes-modules-and-tooling/pytest-explained',
      'python-classes-modules-and-tooling/patch-where-used-worked',
    ],
  },
  {
    concept: 'python-built-in-types',
    segments: ['python-data-and-functions/types-and-collections', 'python-data-and-functions/dedupe-worked'],
  },
  {
    concept: 'python-functions-and-scope',
    segments: [
      'python-data-and-functions/functions-and-arguments',
      'python-data-and-functions/scope-and-closures',
      'python-data-and-functions/legb-table',
      'python-data-and-functions/closure-worked',
    ],
  },
  { concept: 'python-iteration-and-generators', segments: ['python-data-and-functions/iteration-and-generators'] },
  {
    concept: 'test-coverage',
    segments: [
      'testing-coverage-and-properties/what-coverage-measures',
      'testing-coverage-and-properties/coverage-example',
    ],
  },
  {
    concept: 'property-based-testing',
    segments: [
      'testing-coverage-and-properties/what-properties-are',
      'testing-coverage-and-properties/property-example',
    ],
  },
  {
    concept: 'test-case-design',
    segments: [
      'testing-test-case-design/anatomy-of-a-test',
      'testing-test-case-design/partitions-and-boundaries',
      'testing-test-case-design/boundary-example',
    ],
  },
  { concept: 'regression-tests', segments: ['testing-test-case-design/regression-first'] },
  { concept: 'test-levels', segments: ['testing-writing-tests-and-fault-injection/kinds-of-test', 'testing-writing-tests-and-fault-injection/what-a-suite-proves'] },
  { concept: 'test-doubles', segments: ['testing-writing-tests-and-fault-injection/seams-and-doubles'] },
  { concept: 'deterministic-tests', segments: ['testing-writing-tests-and-fault-injection/deterministic-faults', 'testing-writing-tests-and-fault-injection/fallback-example'] },
  { concept: 'shared-mutable-state', segments: ['concurrency-testing-and-cancellation/testing-explained', 'concurrency-testing-and-cancellation/evidence-table', 'concurrency-testing-and-cancellation/worked-scripted-race'] },
  { concept: 'request-forgery-and-replay', segments: ['security-request-attacks/borrowed-trust', 'security-request-attacks/trust-table', 'security-request-attacks/worked-ssrf'] },
  { concept: 'aggregate', segments: ['architecture-aggregates-and-bounded-contexts/building-blocks', 'architecture-aggregates-and-bounded-contexts/worked-boundary'] },
  { concept: 'bounded-context', segments: ['architecture-aggregates-and-bounded-contexts/building-blocks', 'architecture-aggregates-and-bounded-contexts/rule-placement'] },
  { concept: 'infrastructure-as-code', segments: ['infrastructure-as-code-and-managed-services/iac', 'infrastructure-as-code-and-managed-services/plan-symbols'] },
  { concept: 'managed-service-semantics', segments: ['infrastructure-as-code-and-managed-services/managed', 'infrastructure-as-code-and-managed-services/responsibility-table', 'infrastructure-as-code-and-managed-services/worked-semantics'] },
  { concept: 'tls-handshake', segments: ['the-life-of-a-request/the-path', 'the-life-of-a-request/hop-table', 'networking-failure-diagnosis-and-tls/tls-where', 'networking-failure-diagnosis-and-tls/worked-tls'] },
  {
    concept: 'network-failure-diagnosis',
    segments: [
      'networking-failure-diagnosis-and-tls/layers-in-order',
      'networking-failure-diagnosis-and-tls/evidence-table',
      'networking-failure-diagnosis-and-tls/dns-evidence',
      'networking-failure-diagnosis-and-tls/tcp-evidence',
      'networking-failure-diagnosis-and-tls/above-tcp',
    ],
  },
  { concept: 'timeouts', segments: ['the-life-of-a-request/hop-table', 'the-life-of-a-request/latency-budget'] },
  {
    concept: 'db-connection-pool',
    segments: [
      'the-life-of-a-request/the-path',
      'the-life-of-a-request/hop-table',
      'the-life-of-a-request/latency-budget',
    ],
  },
  {
    concept: 'request-lifecycle',
    segments: [
      'the-life-of-a-request/the-path',
      'the-life-of-a-request/hop-table',
      'the-life-of-a-request/latency-budget',
    ],
  },
  { concept: 'transaction-acid', segments: ['transactions-and-concurrency-control/what-a-transaction-guarantees'] },
  { concept: 'isolation-levels', segments: ['transactions-and-concurrency-control/isolation-and-snapshots'] },
  { concept: 'mvcc', segments: ['transactions-and-concurrency-control/isolation-and-snapshots'] },
  {
    concept: 'lost-update',
    segments: [
      'transactions-and-concurrency-control/lost-update-timeline',
      'transactions-and-concurrency-control/trace-lost-update',
      'transactions-and-concurrency-control/write-skew-and-fixes',
    ],
  },
  { concept: 'write-skew', segments: ['transactions-and-concurrency-control/write-skew-and-fixes'] },
  { concept: 'rest-resource-design', segments: ['web-api-design-essentials/resources-explained'] },
  {
    concept: 'api-pagination',
    segments: ['web-api-design-essentials/pagination-explained', 'web-api-design-essentials/worked-pagination'],
  },
  { concept: 'json-and-serialization', segments: ['web-api-design-essentials/json-explained'] },
  { concept: 'api-contracts-and-errors', segments: ['web-api-design-essentials/contracts-and-errors-explained'] },
  { concept: 'request-validation', segments: ['web-api-design-essentials/validation-explained'] },
  { concept: 'http-cookies', segments: ['web-state-configuration-and-logging/cookies-explained'] },
  { concept: 'http-sessions', segments: ['web-state-configuration-and-logging/sessions-explained'] },
  {
    concept: 'application-configuration',
    segments: [
      'web-state-configuration-and-logging/config-explained',
      'web-state-configuration-and-logging/worked-precedence',
    ],
  },
  { concept: 'application-logging', segments: ['web-state-configuration-and-logging/logging-explained'] },
  {
    concept: 'circuit-breakers',
    segments: [
      'resilience-circuit-breakers-and-cascading-failure/breaker-explained',
      'resilience-circuit-breakers-and-cascading-failure/breaker-states-diagram',
      'resilience-circuit-breakers-and-cascading-failure/worked-breaker-trace',
    ],
  },
  {
    concept: 'cascading-failure',
    segments: [
      'resilience-circuit-breakers-and-cascading-failure/cascade-explained',
      'resilience-circuit-breakers-and-cascading-failure/cascade-queue-diagram',
      'resilience-circuit-breakers-and-cascading-failure/worked-cascade-numbers',
    ],
  },
  // Part 7E
  { concept: 'metrics-instrumentation', segments: ['observability-instrumentation/metrics', 'observability-instrumentation/series-cost', 'observability-instrumentation/worked-fleet-p95'] },
  { concept: 'distributed-tracing', segments: ['observability-instrumentation/traces-and-pipeline', 'observability-instrumentation/collector-pipeline'] },
  { concept: 'kubernetes-workloads', segments: ['kubernetes-workloads-services-config/workloads', 'kubernetes-workloads-services-config/probes-config', 'kubernetes-scheduling-resources-failures/termination-rollouts', 'kubernetes-access-isolation-packaging/packaging'] },
  { concept: 'kubernetes-service-networking', segments: ['kubernetes-workloads-services-config/services', 'kubernetes-access-isolation-packaging/network-policy', 'kubernetes-access-isolation-packaging/ingress-gateway'] },
  { concept: 'kubernetes-scheduling-resources', segments: ['kubernetes-scheduling-resources-failures/resources', 'kubernetes-scheduling-resources-failures/failures', 'kubernetes-scheduling-resources-failures/scaling-disruption'] },
  { concept: 'kubernetes-access-control', segments: ['kubernetes-access-isolation-packaging/rbac'] },
  { concept: 'cloud-networking', segments: ['cloud-architecture-fundamentals/network', 'cloud-architecture-fundamentals/flow-table', 'cloud-architecture-fundamentals/worked-layout', 'cloud-provider-literacy/networks', 'cloud-provider-literacy/worked-translate'] },
  { concept: 'cloud-identity-access', segments: ['cloud-architecture-fundamentals/identity', 'cloud-provider-literacy/networks'] },
]

export default handbook
