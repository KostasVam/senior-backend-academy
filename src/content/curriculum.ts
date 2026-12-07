/**
 * The curriculum: 21 modules, their subtopics, and long-term item targets.
 *
 * `target` is the curriculum goal from the product brief. The coverage report
 * compares it with the number of items that are really implemented.
 */
import type { ModuleId } from '@/domain/content/schema'

export interface SubtopicDef {
  id: string
  title: string
  /** What the subtopic covers, shown on module pages and used by content authors. */
  scope: string
}

export interface ModuleDef {
  id: ModuleId
  number: number
  title: string
  short: string
  description: string
  target: number
  domain: DomainId
  /** Relative importance for the accelerated Java/Python backend track (1 = normal). */
  weight: number
  subtopics: SubtopicDef[]
}

export const DOMAINS = [
  { id: 'jvm', title: 'Java platform' },
  { id: 'frameworks', title: 'Frameworks and Python' },
  { id: 'data', title: 'Data and money' },
  { id: 'messaging', title: 'Messaging' },
  { id: 'distributed', title: 'Distributed systems and design' },
  { id: 'architecture', title: 'Architecture and APIs' },
  { id: 'platform', title: 'Platform, security and operations' },
  { id: 'craft', title: 'Engineering craft' },
] as const
export type DomainId = (typeof DOMAINS)[number]['id']

export const CURRICULUM: ModuleDef[] = [
  {
    id: 'java-jvm',
    number: 1,
    title: 'Core Java and JVM',
    short: 'Java & JVM',
    description:
      'Language semantics from Java 8 to 21, object contracts, and how the JVM loads, compiles, allocates and collects.',
    target: 40,
    domain: 'jvm',
    weight: 1.3,
    subtopics: [
      {
        id: 'language-types',
        title: 'Language and type system',
        scope:
          'Java 8, 11, 17 and 21 features; OOP; records and sealed classes; generics, type erasure and PECS; reflection and annotations.',
      },
      {
        id: 'object-contracts',
        title: 'Object contracts',
        scope: 'equals and hashCode contracts, immutability, exceptions and error handling.',
      },
      {
        id: 'jvm-runtime',
        title: 'JVM runtime',
        scope: 'JVM architecture; stack, heap and metaspace; class loading; JIT compilation.',
      },
      {
        id: 'gc-diagnostics',
        title: 'Garbage collection and diagnostics',
        scope:
          'GC fundamentals; G1, ZGC and Parallel GC; memory leaks; heap dumps, thread dumps and Java Flight Recorder.',
      },
    ],
  },
  {
    id: 'collections-streams',
    number: 2,
    title: 'Collections and Streams',
    short: 'Collections',
    description:
      'How the standard collections really behave, and how to write correct, readable aggregations with streams and Map operations.',
    target: 30,
    domain: 'jvm',
    weight: 1.5,
    subtopics: [
      {
        id: 'map-internals',
        title: 'Map and Set internals',
        scope:
          'HashMap buckets, collisions, resizing and treeification; ConcurrentHashMap; HashSet, TreeMap and LinkedHashMap.',
      },
      {
        id: 'collection-choice',
        title: 'Choosing and iterating collections',
        scope:
          'ArrayList versus LinkedList, operation complexity, Comparable versus Comparator, fail-fast iterators.',
      },
      {
        id: 'stream-mechanics',
        title: 'Stream mechanics',
        scope:
          'Lazy evaluation, intermediate and terminal operations, map versus flatMap, reduce and collect, parallel streams, Optional, side effects and non-interference.',
      },
      {
        id: 'aggregation',
        title: 'Aggregation and Map operations',
        scope:
          'groupingBy, partitioningBy, toMap, Map.merge, computeIfAbsent, real-world aggregation and deduplication.',
      },
    ],
  },
  {
    id: 'concurrency',
    number: 3,
    title: 'Concurrency and Java Memory Model',
    short: 'Concurrency',
    description:
      'Reasoning about visibility, atomicity and ordering, and choosing the right concurrency tool for a workload.',
    target: 35,
    domain: 'jvm',
    weight: 1.4,
    subtopics: [
      {
        id: 'memory-model',
        title: 'Memory model and thread safety',
        scope:
          'Threads and processes, race conditions, atomicity, visibility and ordering, the Java Memory Model, happens-before, volatile, safe publication.',
      },
      {
        id: 'locks-atomics',
        title: 'Locks and atomics',
        scope:
          'synchronized and intrinsic locks, ReentrantLock, ReadWriteLock, AtomicInteger and compare-and-swap, LongAdder, deadlock, livelock and starvation.',
      },
      {
        id: 'executors-async',
        title: 'Executors and asynchronous composition',
        scope:
          'Thread pools and rejection policies, ExecutorService, CompletableFuture, blocking queues, backpressure.',
      },
      {
        id: 'coordination-virtual-threads',
        title: 'Coordination and virtual threads',
        scope: 'Semaphores, CountDownLatch, ThreadLocal, virtual threads in Java 21, concurrent code analysis.',
      },
    ],
  },
  {
    id: 'spring-hibernate',
    number: 4,
    title: 'Spring Boot and Hibernate',
    short: 'Spring & JPA',
    description:
      'What the container, the proxies and the persistence context do on your behalf, and where that surprises people.',
    target: 40,
    domain: 'frameworks',
    weight: 1.4,
    subtopics: [
      {
        id: 'container-proxies',
        title: 'Container and proxies',
        scope:
          'Dependency injection and IoC, bean lifecycle and scopes, auto-configuration, starters, AOP and proxy mechanisms.',
      },
      {
        id: 'transactions',
        title: 'Transaction management',
        scope: 'Transactional self-invocation, propagation, isolation, rollback semantics.',
      },
      {
        id: 'jpa-persistence',
        title: 'JPA and Hibernate persistence',
        scope:
          'Persistence context, entity lifecycle, dirty checking, first- and second-level caches, lazy versus eager loading, N+1, fetch joins and entity graphs, optimistic and pessimistic locking, flush versus commit, batching.',
      },
      {
        id: 'web-cloud',
        title: 'Web, security and cloud integration',
        scope:
          'Spring MVC and WebFlux, filters and interceptors, Spring Security filter chain, connection pooling and HikariCP, Spring Cloud Gateway, service discovery, Resilience4j.',
      },
    ],
  },
  {
    id: 'python',
    number: 5,
    title: 'Python',
    short: 'Python',
    description:
      'The object model, the protocols behind the syntax, and what CPython does about memory and concurrency.',
    target: 30,
    domain: 'frameworks',
    weight: 1.2,
    subtopics: [
      {
        id: 'object-model',
        title: 'Object model',
        scope:
          'Mutable and immutable objects, references and identity, mutable default arguments, shallow and deep copies, the data model and dunder methods, dataclasses, type hints, Decimal arithmetic.',
      },
      {
        id: 'functions-protocols',
        title: 'Functions and protocols',
        scope: 'Decorators, closures, generators and iterators, context managers, exception handling.',
      },
      {
        id: 'runtime-concurrency',
        title: 'Runtime and concurrency',
        scope:
          'CPython memory management, reference counting and garbage collection, the GIL and version-specific behaviour, threading, multiprocessing, asyncio and event loops.',
      },
      {
        id: 'web-data',
        title: 'Web and data frameworks',
        scope: 'Flask and FastAPI fundamentals, SQLAlchemy, Alembic.',
      },
    ],
  },
  {
    id: 'databases',
    number: 6,
    title: 'Databases, SQL, PostgreSQL and Oracle',
    short: 'Databases',
    description:
      'Transactions, indexing, query plans and the operational behaviour of PostgreSQL, with Oracle differences where they matter.',
    target: 40,
    domain: 'data',
    weight: 1.4,
    subtopics: [
      {
        id: 'transactions-isolation',
        title: 'Transactions and isolation',
        scope:
          'ACID, isolation levels, dirty, non-repeatable and phantom reads, lost updates and write skew, MVCC, locks and deadlocks, PostgreSQL versus Oracle behaviour.',
      },
      {
        id: 'indexing-plans',
        title: 'Indexing and query plans',
        scope:
          'B-tree and hash indexes; composite, partial and covering indexes; selectivity; EXPLAIN and EXPLAIN ANALYZE; sequential and index scans; join algorithms.',
      },
      {
        id: 'sql-modeling',
        title: 'SQL and data modelling',
        scope: 'Relational design, normalization and denormalization, window functions, common table expressions.',
      },
      {
        id: 'internals-operations',
        title: 'Internals and operations',
        scope:
          'WAL, VACUUM and autovacuum, replication and replication lag, partitioning versus sharding, connection pooling, performance troubleshooting.',
      },
      {
        id: 'migrations',
        title: 'Schema migrations',
        scope: 'Flyway, backward-compatible migrations, zero-downtime deployments.',
      },
    ],
  },
  {
    id: 'kafka',
    number: 7,
    title: 'Apache Kafka',
    short: 'Kafka',
    description:
      'Replication, delivery guarantees and consumer behaviour in enough depth to predict what happens when something fails.',
    target: 40,
    domain: 'messaging',
    weight: 1.5,
    subtopics: [
      {
        id: 'architecture-replication',
        title: 'Architecture and replication',
        scope:
          'Brokers, topics, partitions and replicas; leaders and followers; KRaft and the historical ZooKeeper design; in-sync replicas; high watermark and leader epochs.',
      },
      {
        id: 'producers',
        title: 'Producers',
        scope:
          'Acknowledgments, min.insync.replicas, batching and compression, linger.ms and batch.size, partition key selection, ordering guarantees, idempotent producers.',
      },
      {
        id: 'consumers',
        title: 'Consumers',
        scope:
          'Consumer groups, offsets, rebalancing, cooperative rebalancing and static membership, offset commit strategies, lag, polling behaviour, consumer scalability.',
      },
      {
        id: 'delivery-semantics',
        title: 'Delivery semantics and error handling',
        scope:
          'At-most-once, at-least-once and exactly-once semantics and their limits; transactions; duplicate and out-of-order events; retry topics, dead-letter topics and poison messages.',
      },
      {
        id: 'ecosystem-operations',
        title: 'Ecosystem and operations',
        scope:
          'Retention and log compaction; Schema Registry, Avro, Protobuf and JSON, schema evolution; Kafka Streams and Connect; CDC, Debezium and the transactional outbox; event replay; hot partitions; production failure scenarios.',
      },
    ],
  },
  {
    id: 'rabbitmq',
    number: 8,
    title: 'RabbitMQ and Messaging',
    short: 'RabbitMQ',
    description: 'Routing topology, reliability settings, and when a broker fits better than a log.',
    target: 20,
    domain: 'messaging',
    weight: 1,
    subtopics: [
      {
        id: 'routing-topology',
        title: 'Routing topology',
        scope: 'Exchanges and queues; direct, topic, fanout and headers exchanges; routing keys.',
      },
      {
        id: 'reliability',
        title: 'Reliability',
        scope:
          'Acknowledgments, publisher confirms, prefetch, durability and persistence, dead-letter exchanges, retry strategies, message TTL, quorum queues.',
      },
      {
        id: 'messaging-models',
        title: 'Messaging models',
        scope:
          'Competing consumers, delivery guarantees, RabbitMQ versus Kafka, message brokers versus event streaming platforms.',
      },
    ],
  },
  {
    id: 'redis-caching',
    number: 9,
    title: 'Redis and Caching',
    short: 'Redis',
    description: 'Caching patterns and their failure modes, and using Redis safely for locks, limits and idempotency.',
    target: 25,
    domain: 'data',
    weight: 1.1,
    subtopics: [
      {
        id: 'data-structures-expiry',
        title: 'Data structures and expiry',
        scope: 'Redis data structures, TTL and expiration, eviction policies, Lua scripting and atomic operations.',
      },
      {
        id: 'caching-patterns',
        title: 'Caching patterns',
        scope:
          'Cache-aside, read-through, write-through and write-behind; invalidation; stampede, penetration and avalanche; hot keys.',
      },
      {
        id: 'persistence-ha',
        title: 'Persistence and high availability',
        scope: 'RDB and AOF, replication, Sentinel, Cluster, Redis failure modes.',
      },
      {
        id: 'locks-limits-idempotency',
        title: 'Locks, limits and idempotency',
        scope:
          'Distributed locks, lease expiration, ownership and fencing tokens, rate limiting algorithms, idempotency keys, distributed sessions.',
      },
    ],
  },
  {
    id: 'distributed-systems',
    number: 10,
    title: 'Distributed Systems',
    short: 'Distributed',
    description: 'Correctness under partial failure: what can be guaranteed, at what cost, and how to say so precisely.',
    target: 40,
    domain: 'distributed',
    weight: 1.5,
    subtopics: [
      {
        id: 'consistency-models',
        title: 'Consistency models',
        scope: 'CAP, PACELC, linearizability, sequential and causal consistency, eventual consistency.',
      },
      {
        id: 'consensus-coordination',
        title: 'Consensus and coordination',
        scope:
          'Consensus, Raft and Paxos fundamentals, leader election, quorum reads and writes, split-brain, failure detection, distributed locking, logical clocks and clock skew.',
      },
      {
        id: 'transactions-messaging',
        title: 'Distributed transactions and messaging',
        scope:
          'Two-phase commit, saga orchestration and choreography, transactional outbox and inbox, idempotency, deduplication, exactly-once business effects.',
      },
      {
        id: 'resilience',
        title: 'Resilience patterns',
        scope:
          'Retries, exponential backoff and jitter, circuit breakers, bulkheads, timeouts and deadlines, cascading failures, backpressure, load shedding, fail-open versus fail-closed.',
      },
      {
        id: 'scaling-topology',
        title: 'Scaling and topology',
        scope:
          'Service discovery, load balancing, horizontal and vertical scaling, replication, sharding, network partitions.',
      },
    ],
  },
  {
    id: 'system-design',
    number: 11,
    title: 'System Design',
    short: 'System design',
    description:
      'The full interview process, from requirements and estimation to trade-offs, practised in the System Design Studio.',
    target: 40,
    domain: 'distributed',
    weight: 1.5,
    subtopics: [
      {
        id: 'requirements-estimation',
        title: 'Requirements and estimation',
        scope:
          'Functional and non-functional requirements, capacity estimation, requests per second, peak traffic, storage and bandwidth, latency, throughput, availability targets.',
      },
      {
        id: 'data-api-modeling',
        title: 'Data and API modelling',
        scope: 'Read-heavy versus write-heavy workloads, data modelling, API contracts, high- and low-level design.',
      },
      {
        id: 'scaling-tradeoffs',
        title: 'Scaling and trade-offs',
        scope:
          'Scaling strategies, bottleneck identification, failure recovery, security, observability, cost and operational complexity, architectural trade-offs.',
      },
      {
        id: 'full-designs',
        title: 'Full design challenges',
        scope: 'End-to-end scenarios in the System Design Studio.',
      },
    ],
  },
  {
    id: 'architecture-ddd',
    number: 12,
    title: 'Software Architecture and DDD',
    short: 'Architecture',
    description: 'Boundaries, models and architectural styles, judged by the forces they answer rather than by fashion.',
    target: 35,
    domain: 'architecture',
    weight: 1.3,
    subtopics: [
      {
        id: 'design-principles',
        title: 'Design principles',
        scope: 'SOLID, coupling and cohesion, separation of concerns, composition versus inheritance.',
      },
      {
        id: 'tactical-ddd',
        title: 'Tactical DDD',
        scope:
          'Entities and value objects, aggregates and aggregate roots, domain events, domain and application services, repositories.',
      },
      {
        id: 'boundaries',
        title: 'Strategic DDD and service boundaries',
        scope:
          'Bounded contexts, ubiquitous language, context mapping, anti-corruption layers, service boundaries, database ownership, shared-database anti-patterns.',
      },
      {
        id: 'styles-evolution',
        title: 'Architectural styles and evolution',
        scope:
          'Layered, hexagonal and clean architecture; modular monoliths and microservices; vertical slices; CQRS and event sourcing; Strangler Fig; ADRs; evolutionary architecture; technical debt.',
      },
    ],
  },
  {
    id: 'design-patterns',
    number: 13,
    title: 'Design Patterns',
    short: 'Patterns',
    description: 'Recognising the problem a pattern solves, and recognising when it is not that problem.',
    target: 25,
    domain: 'architecture',
    weight: 0.9,
    subtopics: [
      {
        id: 'creational-structural',
        title: 'Creational and structural patterns',
        scope:
          'Factory Method, Abstract Factory, Builder, Singleton and its drawbacks, Dependency Injection, Adapter, Decorator, Facade, Proxy.',
      },
      {
        id: 'behavioral',
        title: 'Behavioural patterns',
        scope: 'Strategy, Observer, Command, Template Method, Chain of Responsibility, State, Specification.',
      },
      {
        id: 'applied-judgement',
        title: 'Enterprise patterns and judgement',
        scope:
          'Repository, Unit of Work, practical pattern identification, overengineering and inappropriate pattern usage.',
      },
    ],
  },
  {
    id: 'networking-api',
    number: 14,
    title: 'Networking and API Design',
    short: 'Networking & APIs',
    description: 'What happens on the wire, and how to design contracts that survive change.',
    target: 25,
    domain: 'architecture',
    weight: 1,
    subtopics: [
      {
        id: 'transport-protocols',
        title: 'Transport and protocols',
        scope:
          'TCP and UDP, DNS, TLS, HTTP/1.1, HTTP/2 and HTTP/3, keep-alive and connection pooling, reverse proxies and load balancers, timeouts.',
      },
      {
        id: 'http-semantics',
        title: 'HTTP semantics and REST',
        scope: 'Methods, status codes, idempotency and safety, REST.',
      },
      {
        id: 'api-styles-evolution',
        title: 'API styles and evolution',
        scope:
          'GraphQL, gRPC, WebSockets, Server-Sent Events, versioning, cursor versus offset pagination, API contracts, OpenAPI, compatibility.',
      },
    ],
  },
  {
    id: 'infrastructure',
    number: 15,
    title: 'Infrastructure and Cloud',
    short: 'Infrastructure',
    description: 'Containers, Kubernetes behaviour under pressure, and releasing without downtime.',
    target: 30,
    domain: 'platform',
    weight: 1,
    subtopics: [
      {
        id: 'containers',
        title: 'Containers',
        scope: 'Docker images and containers, layers and multi-stage builds, container networking.',
      },
      {
        id: 'kubernetes',
        title: 'Kubernetes',
        scope:
          'Architecture, Pods, Deployments, StatefulSets, Services, Ingress, ConfigMaps and Secrets, probes, requests and limits, HPA, OOMKilled, CrashLoopBackOff, graceful shutdown.',
      },
      {
        id: 'delivery-cloud',
        title: 'Delivery and cloud',
        scope:
          'Rolling, blue-green and canary releases; CI/CD with Jenkins and GitHub Actions; Infrastructure as Code; AWS and GCP fundamentals; managed versus self-hosted.',
      },
    ],
  },
  {
    id: 'security',
    number: 16,
    title: 'Security',
    short: 'Security',
    description: 'Identity, cryptography and the common attack classes, as a backend engineer needs to reason about them.',
    target: 25,
    domain: 'platform',
    weight: 1,
    subtopics: [
      {
        id: 'identity-access',
        title: 'Identity and access',
        scope:
          'Authentication versus authorization, JWT, access and refresh tokens, OAuth 2.0, OpenID Connect, RBAC and ABAC, sessions, token revocation, service-to-service authentication, zero trust.',
      },
      {
        id: 'cryptography-secrets',
        title: 'Cryptography and secrets',
        scope:
          'Password hashing with Argon2 and bcrypt, symmetric and asymmetric encryption, TLS and certificates, secret management, OTP security.',
      },
      {
        id: 'application-attacks',
        title: 'Application attacks and defences',
        scope: 'SQL injection, CSRF, CORS, XSS, SSRF, OWASP Top 10, rate limiting, replay attacks.',
      },
    ],
  },
  {
    id: 'testing',
    number: 17,
    title: 'Testing and Quality',
    short: 'Testing',
    description: 'Choosing what to test at which level, and keeping asynchronous and data-heavy tests trustworthy.',
    target: 25,
    domain: 'craft',
    weight: 1,
    subtopics: [
      {
        id: 'strategy-design',
        title: 'Test strategy and design',
        scope:
          'Unit, integration and end-to-end testing; the test pyramid; test doubles; mocking versus stubbing; TDD and BDD; property-based and mutation testing; code review practices.',
      },
      {
        id: 'integration-contracts',
        title: 'Integration and contract testing',
        scope:
          'JUnit 5, Mockito, Spock, Testcontainers, WireMock, contract testing and consumer-driven contracts, testing database transactions.',
      },
      {
        id: 'async-reliability',
        title: 'Asynchronous and non-functional testing',
        scope:
          'Testing asynchronous systems and Kafka consumers, deterministic tests, flaky tests, performance, load and regression testing.',
      },
    ],
  },
  {
    id: 'sre',
    number: 18,
    title: 'Production Engineering and SRE',
    short: 'Production',
    description: 'Seeing what a system is doing, deciding what good looks like, and responding when it is not.',
    target: 25,
    domain: 'platform',
    weight: 1.2,
    subtopics: [
      {
        id: 'observability',
        title: 'Observability',
        scope:
          'Logs, metrics and traces; OpenTelemetry; distributed tracing and correlation IDs; Prometheus and Grafana; RED and USE; percentile latency.',
      },
      {
        id: 'reliability-targets',
        title: 'Reliability targets',
        scope: 'SLIs, SLOs and SLAs, error budgets, alert fatigue, capacity planning, chaos engineering.',
      },
      {
        id: 'incident-recovery',
        title: 'Incidents and recovery',
        scope:
          'Incident response, root cause analysis, blameless postmortems, runbooks, disaster recovery, RPO and RTO, backup and restore, production debugging.',
      },
    ],
  },
  {
    id: 'algorithms',
    number: 19,
    title: 'Algorithms and Data Structures',
    short: 'Algorithms',
    description: 'Complexity analysis and the handful of structures and techniques backend work really uses.',
    target: 30,
    domain: 'craft',
    weight: 1.3,
    subtopics: [
      {
        id: 'complexity-analysis',
        title: 'Complexity analysis',
        scope: 'Big O time and space complexity, amortized complexity, recursion.',
      },
      {
        id: 'core-structures',
        title: 'Core structures and algorithms',
        scope:
          'Arrays and linked lists, hash tables, stacks and queues, heaps and priority queues, trees and BSTs, graphs, BFS and DFS, sorting, binary search.',
      },
      {
        id: 'backend-patterns',
        title: 'Backend problem patterns',
        scope:
          'Sliding window, two pointers, top-K, aggregation, deduplication, LRU cache, dynamic programming fundamentals.',
      },
    ],
  },
  {
    id: 'financial',
    number: 20,
    title: 'Financial Computing',
    short: 'Financial',
    description: 'Getting money right: representation, rounding, accrual, and ledgers that can be audited and replayed.',
    target: 20,
    domain: 'data',
    weight: 1.5,
    subtopics: [
      {
        id: 'numeric-precision',
        title: 'Numeric precision and money',
        scope:
          'Floating-point and IEEE 754, BigDecimal, Python Decimal, precision and scale, rounding strategies, monetary representations, currency conversion.',
      },
      {
        id: 'interest-accrual',
        title: 'Interest and accrual',
        scope: 'Interest calculation, accrual, day-count conventions, reproducible calculations, historical corrections.',
      },
      {
        id: 'ledger-integrity',
        title: 'Ledger integrity',
        scope:
          'Double-entry accounting, ledger invariants, idempotent financial operations, reconciliation, audit trails, transaction consistency, financial data migrations.',
      },
    ],
  },
  {
    id: 'leadership',
    number: 21,
    title: 'Technical Leadership and Behavioral',
    short: 'Leadership',
    description:
      'Telling the story of your decisions. These items are self-assessed against rubrics; there is no single right answer.',
    target: 20,
    domain: 'craft',
    weight: 1,
    subtopics: [
      {
        id: 'ownership-decisions',
        title: 'Ownership and decisions',
        scope:
          'Technical ownership, architectural decision-making, build versus buy, risk assessment, estimation, prioritization, managing technical debt.',
      },
      {
        id: 'collaboration-influence',
        title: 'Collaboration and influence',
        scope:
          'Mentoring, code review feedback, disagreeing with stakeholders, challenging requirements, ambiguity, cross-team dependencies, communicating trade-offs.',
      },
      {
        id: 'delivery-incidents',
        title: 'Delivery under pressure',
        scope:
          'Incident ownership, leading migrations, working with legacy systems, delivering under pressure, measuring technical impact, the STAR method.',
      },
    ],
  },
]

/** Long-term targets for content types that are not ordinary questions. */
export const DESIGN_SCENARIO_TARGET = 32
export const INCIDENT_TARGET = 19

const byId = new Map(CURRICULUM.map((m) => [m.id, m]))

export function moduleDef(id: ModuleId): ModuleDef {
  const def = byId.get(id)
  if (!def) throw new Error(`Unknown module: ${id}`)
  return def
}

export function subtopicDef(moduleId: ModuleId, subtopicId: string): SubtopicDef | undefined {
  return moduleDef(moduleId).subtopics.find((s) => s.id === subtopicId)
}

export function subtopicKey(moduleId: string, subtopicId: string): string {
  return `${moduleId}/${subtopicId}`
}
