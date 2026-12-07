/** Concept registry: web-backend. See src/domain/content/knowledge.ts. */
import { defineKnowledge } from '@/content/define'

export default defineKnowledge([
  {
    id: 'http-semantics',
    title: 'HTTP semantics',
    aliases: ['HTTP methods', 'HTTP status codes', 'keep-alive', 'persistent connections', 'RFC 9110'],
    domain: 'web-backend',
    summary:
      'HTTP defines method semantics (safe, idempotent), status-code classes, headers for caching and preconditions, and persistent connections that carry several exchanges. Clients, proxies and caches rely on these meanings, not only on payloads. Method and status-code semantics and preconditions are defined in RFC 9110, caching in RFC 9111, and HTTP/1.1 persistent connections in RFC 9112.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'http-semantics',
      },
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
    ],
    objectives: [
      {
        id: 'http-methods-safety',
        level: 1,
        text: 'Define safe and idempotent methods and the status-code classes, and recognise which standard methods and codes have which properties.',
        relevance: 'essential',
      },
      {
        id: 'http-apply-contract',
        level: 2,
        text: 'Choose methods, status codes, conditional requests and Cache-Control headers for given API behaviour.',
        relevance: 'essential',
      },
      {
        id: 'http-persistent-connections',
        level: 2,
        text: 'Explain persistent connections and pooled-connection reuse, including the failure when a peer or intermediary closes an idle connection.',
        relevance: 'expected',
      },
      {
        id: 'http-judgement',
        level: 3,
        text: 'Evaluate an API against HTTP semantics: error signalling, retry safety, caches and intermediaries, and graceful shutdown of HTTP/2 connections.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection'],
    related: ['idempotency', 'request-lifecycle'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/http-semantics',
      },
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-put-vs-patch',
      },
      {
        kind: 'flashcard',
        id: 'concept-networking-etag-conditional',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-http-002',
        objective: 'http-methods-safety',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'security-identity-004',
        objective: 'http-methods-safety',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'networking-http-001',
        objective: 'http-apply-contract',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'networking-http-004',
        objective: 'http-apply-contract',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'networking-http-005',
        objective: 'http-apply-contract',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-008',
        objective: 'http-persistent-connections',
        dimensions: ['troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-transport-003',
        objective: 'http-persistent-connections',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-http-008',
        objective: 'http-judgement',
        dimensions: ['recall', 'communication'],
      },
      {
        kind: 'question',
        id: 'networking-transport-010',
        objective: 'http-judgement',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'RFC 9110: HTTP Semantics, Common Method Properties',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 9.2',
      },
      {
        title: 'RFC 9110: HTTP Semantics, Status Codes',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 15',
      },
      {
        title: 'RFC 9112: HTTP/1.1, Persistence',
        url: 'https://www.rfc-editor.org/rfc/rfc9112.html#name-persistence',
        kind: 'spec',
        locator: 'Section 9.3',
      },
    ],
    versions: [
      {
        tech: 'HTTP',
        range: 'RFC 9110 (2022)',
        note: '422 is named "Unprocessable Content" in RFC 9110; older texts call it "Unprocessable Entity".',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: method properties and status classes in the body of RFC 9110 (the fetch was truncated); HTTP/2 GOAWAY.',
      fingerprint: 'aeb8f4fa6e18890e',
    },
  },
  {
    id: 'server-thread-pool',
    title: 'Request threads and queues in application servers',
    aliases: ['thread per request', 'worker pool', 'Tomcat threads', 'accept queue', 'bulkhead', 'thread starvation'],
    domain: 'web-backend',
    summary:
      "A thread-per-request server runs each request on a worker thread from a bounded pool, with an accept or work queue in front. When threads block on slow dependencies, concurrency (arrival rate times latency, by Little's law) can exceed the pool and requests queue or are rejected.",
    modules: [
      {
        module: 'concurrency',
        subtopic: 'executors-async',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'web-cloud',
      },
      {
        module: 'system-design',
        subtopic: 'requirements-estimation',
      },
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
      {
        module: 'concurrency',
        subtopic: 'coordination-virtual-threads',
      },
    ],
    objectives: [
      {
        id: 'pool-model',
        level: 1,
        text: 'Describe a thread-per-request server: a bounded worker pool, an accept or work queue, and what happens to arriving requests when both are full.',
        relevance: 'essential',
      },
      {
        id: 'pool-sizing-littles-law',
        level: 2,
        text: "Estimate concurrent requests and required threads with Little's law, and predict queueing and rejection from a pool's core size, maximum size and queue.",
        relevance: 'expected',
      },
      {
        id: 'pool-saturation',
        level: 3,
        text: 'Diagnose and prevent request-thread exhaustion caused by a slow dependency, using timeouts, bounded queues, rejection policies and bulkheads.',
        relevance: 'expected',
      },
      {
        id: 'pool-virtual-threads',
        level: 4,
        text: 'Reason about how virtual threads remove the platform-thread limit on concurrent requests and which downstream limits (connection pools, partner capacity) then become binding.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['thread', 'http-semantics'],
    related: ['timeouts', 'db-connection-pool', 'system-call', 'file-descriptor'],
    resources: [
      {
        kind: 'primer',
        id: 'concurrency/executors-async',
      },
      {
        kind: 'primer',
        id: 'spring-hibernate/web-cloud',
      },
      {
        kind: 'flashcard',
        id: 'concept-concurrency-rejection-policies',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'distsys-resilience-011',
        objective: 'pool-model',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-executors-001',
        objective: 'pool-sizing-littles-law',
        dimensions: ['mechanism'],
      },
      {
        kind: 'question',
        id: 'sysdesign-estimation-006',
        objective: 'pool-sizing-littles-law',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-007',
        objective: 'pool-saturation',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-executors-002',
        objective: 'pool-saturation',
        dimensions: ['recall', 'communication', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-coordination-009',
        objective: 'pool-saturation',
        dimensions: ['recall', 'communication', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'spring-web-007',
        objective: 'pool-virtual-threads',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'concurrency-coordination-003',
        objective: 'pool-virtual-threads',
        dimensions: ['recall', 'communication', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Performance Modeling and Design of Computer Systems (Harchol-Balter)',
        kind: 'book',
        locator: "Chapter 6, Little's Law and Other Operational Laws",
      },
      {
        title: 'ThreadPoolExecutor (Java SE 21 API): Core and maximum pool sizes, Queuing, Rejected tasks',
        url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Java',
        range: '21+',
        note: 'Virtual threads remove the platform-thread limit; pools of connections and downstream capacity still bound concurrency.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        "Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: Little's law and the virtual-thread claim against a fetched source; the Harchol-Balter locator.",
      fingerprint: '9de459356ff10ff5',
    },
  },
  {
    id: 'db-connection-pool',
    title: 'Database connection pools',
    aliases: ['HikariCP', 'connection pooling', 'pool exhaustion', 'PgBouncer', 'pool sizing'],
    domain: 'web-backend',
    summary:
      'A connection pool keeps a bounded set of open database connections that threads borrow and return, avoiding connection setup cost and capping load on the database. Undersized or leaking pools make requests wait for a connection until a timeout; oversized pools overload the database.',
    modules: [
      {
        module: 'spring-hibernate',
        subtopic: 'web-cloud',
      },
      {
        module: 'databases',
        subtopic: 'internals-operations',
      },
      {
        module: 'python',
        subtopic: 'web-data',
      },
      {
        module: 'testing',
        subtopic: 'integration-contracts',
      },
    ],
    objectives: [
      {
        id: 'dbpool-purpose-sizing',
        level: 2,
        text: "Explain why applications pool database connections and what maximum size and wait timeout do, and size a pool with Little's law against instance count and the database limit.",
        relevance: 'essential',
      },
      {
        id: 'dbpool-exhaustion',
        level: 3,
        text: 'Diagnose pool exhaustion, such as connections held across remote calls or long transactions, and choose remedies.',
        relevance: 'expected',
      },
      {
        id: 'dbpool-pooler',
        level: 3,
        text: 'Explain what an external pooler in transaction mode changes: session state, prepared statements and the number of server connections.',
        relevance: 'advanced',
      },
      {
        id: 'dbpool-boundaries',
        level: 4,
        text: 'Reason across tiers: pools multiplied by worker processes, instances or test contexts, interaction with virtual threads, and a database limit shared during rollouts.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['tcp-connection', 'server-thread-pool'],
    related: ['timeouts', 'transaction-acid', 'nat', 'file-descriptor'],
    resources: [
      {
        kind: 'primer',
        id: 'spring-hibernate/web-cloud',
      },
      {
        kind: 'primer',
        id: 'databases/internals-operations',
      },
      {
        kind: 'flashcard',
        id: 'concept-databases-pgbouncer-transaction-pooling',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'spring-web-004',
        objective: 'dbpool-purpose-sizing',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'spring-web-005',
        objective: 'dbpool-purpose-sizing',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'databases-ops-005',
        objective: 'dbpool-exhaustion',
        dimensions: ['application', 'mechanism'],
      },
      {
        kind: 'incident',
        id: 'incident-hikari-pool-exhaustion',
        objective: 'dbpool-exhaustion',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'databases-ops-006',
        objective: 'dbpool-pooler',
        dimensions: ['recognition', 'troubleshooting', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'testing-integration-006',
        objective: 'dbpool-boundaries',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'sre-incidents-009',
        objective: 'dbpool-boundaries',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'python-web-006',
        objective: 'dbpool-boundaries',
        dimensions: ['recall', 'communication', 'application'],
      },
      {
        kind: 'question',
        id: 'spring-web-007',
        objective: 'dbpool-boundaries',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'HikariCP wiki: About Pool Sizing',
        url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing',
        kind: 'article',
      },
      {
        title: 'PgBouncer documentation: Features (pooling modes and their limits)',
        url: 'https://www.pgbouncer.org/features.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'HikariCP',
        range: '5.x and 6.x',
        note: 'Defaults: maximumPoolSize 10, connectionTimeout 30 s, minimumIdle equal to maximumPoolSize.',
      },
      {
        tech: 'PgBouncer',
        range: '1.21+',
        note: 'Protocol-level prepared statement tracking with max_prepared_statements was added in 1.21.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        "Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: Little's law sizing (the Hikari sizing page does not cover it); HikariCP defaults beyond the current README.",
      fingerprint: 'ab60465e32572f61',
    },
  },
  {
    id: 'request-lifecycle',
    title: 'The lifecycle of a backend request',
    aliases: ['request path', 'end-to-end request flow', 'request journey', 'what happens when you hit a URL'],
    domain: 'web-backend',
    summary:
      'A request crosses name resolution, a TCP and TLS connection, a proxy or load balancer, an application worker thread, a pooled database connection and the database, then returns. Each hop adds latency, a limit and a failure mode.',
    modules: [
      {
        module: 'networking-api',
        subtopic: 'transport-protocols',
      },
      {
        module: 'spring-hibernate',
        subtopic: 'web-cloud',
      },
      {
        module: 'distributed-systems',
        subtopic: 'resilience',
      },
      {
        module: 'sre',
        subtopic: 'observability',
      },
    ],
    objectives: [
      {
        id: 'lifecycle-stages',
        level: 1,
        text: 'List, in order, the stages a request crosses from client to database and back, and what each stage contributes to latency or failure.',
        relevance: 'essential',
      },
      {
        id: 'lifecycle-trace',
        level: 2,
        text: 'Trace a request through the stages using logs, metrics or traces, and identify where time is spent or where it failed.',
        relevance: 'expected',
      },
      {
        id: 'lifecycle-capacity',
        level: 3,
        text: 'Reason about limits that multiply across stages (per-hop timeouts, thread and connection pool sizes, retries) when sizing or debugging a service.',
        relevance: 'advanced',
      },
    ],
    prerequisites: [
      'dns-resolution',
      'tcp-connection',
      'tls-handshake',
      'http-semantics',
      'reverse-proxy',
      'server-thread-pool',
      'db-connection-pool',
    ],
    related: ['timeouts', 'retries-backoff', 'tcp-flow-congestion'],
    resources: [
      {
        kind: 'primer',
        id: 'networking-api/transport-protocols',
      },
      {
        kind: 'primer',
        id: 'spring-hibernate/web-cloud',
      },
      {
        kind: 'primer',
        id: 'distributed-systems/resilience',
      },
    ],
    assessments: [
      {
        kind: 'question',
        id: 'networking-transport-016',
        objective: 'lifecycle-stages',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'distsys-resilience-003',
        objective: 'lifecycle-trace',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'incident',
        id: 'incident-hikari-pool-exhaustion',
        objective: 'lifecycle-capacity',
        dimensions: ['recognition', 'troubleshooting'],
      },
    ],
    readings: [
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
        locator: 'Latency and Deadlines',
      },
      {
        title: 'gRPC documentation: Deadlines',
        url: 'https://grpc.io/docs/guides/deadlines/',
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
        'Claims checked by a second model against the fetched readings; its fixes were checked by the coordinator. Not verified: the stage list (DNS, TLS, proxy), which is a simplified model.',
      fingerprint: '1825a6149c75daf0',
    },
  },
])
