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
        kind: 'design',
        id: 'design-url-shortener',
        objective: 'http-judgement',
        dimensions: ['application', 'transfer'],
      },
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
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '814d6b0c6331b971',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added design assessment links only; an independent model checked that each linked design's scored criteria assess the objective. No human review.",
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
  {
    id: 'rest-resource-design',
    title: 'REST and resource-oriented API design',
    aliases: [
      'REST',
      'RESTful API',
      'resource modelling',
      'URI design',
      'HATEOAS',
      'uniform interface',
      'statelessness',
      'API style',
    ],
    domain: 'web-backend',
    summary:
      'REST is an architectural style in which an API exposes resources identified by URIs and manipulated through a uniform interface of standard HTTP methods, with self-contained, stateless requests. In practice it means noun URIs, methods and status codes used with their HTTP meaning, and actions modelled as resources.',
    modules: [
      { module: 'networking-api', subtopic: 'http-semantics' },
      { module: 'networking-api', subtopic: 'api-styles-evolution' },
    ],
    objectives: [
      {
        id: 'rest-resources',
        level: 2,
        text: 'Model an API as resources with noun URIs, use each method and status code with its HTTP meaning (201 and Location on create, no state change on GET), keep requests stateless, and model non-CRUD operations as sub-resources.',
        relevance: 'essential',
      },
      {
        id: 'rest-style-choice',
        level: 3,
        text: 'Choose between resource-oriented REST, gRPC and GraphQL for a group of consumers, and name the cost of each choice.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['http-semantics'],
    related: ['api-contracts-and-errors', 'api-pagination', 'http-sessions'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-api-011',
        objective: 'rest-resources',
        dimensions: [
          'application',
          'communication',
        ],
      },
      {
        kind: 'question',
        id: 'networking-http-009',
        objective: 'rest-resources',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'networking-api-003',
        objective: 'rest-style-choice',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'Fielding, Architectural Styles and the Design of Network-based Software Architectures',
        url: 'https://ics.uci.edu/~fielding/pubs/dissertation/rest_arch_style.htm',
        kind: 'paper',
        locator: 'Section 5.1.5, Uniform Interface',
      },
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 9.2.1 (safe methods) and Section 15.3.2 (201 Created)',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'df20cd22cb662f87',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added assessment networking-api-011 (rest-resources); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'api-pagination',
    title: 'Pagination of API collections',
    aliases: [
      'offset pagination',
      'cursor pagination',
      'keyset pagination',
      'page token',
      'limit offset',
      'seek method',
    ],
    domain: 'web-backend',
    summary:
      'A collection that can grow without bound is returned a page at a time. Offset pagination is simple but skips or repeats items when data changes and slows down on deep pages; cursor (keyset) pagination continues after the last item seen, using a stable sort with a unique tie-breaker.',
    modules: [{ module: 'networking-api', subtopic: 'api-styles-evolution' }],
    objectives: [
      {
        id: 'pg-offset-cursor',
        level: 2,
        text: 'Explain why offset pagination skips or repeats items when the data changes between requests, and why a cursor, which continues after the last item seen, does not.',
        relevance: 'essential',
      },
      {
        id: 'pg-keyset',
        level: 2,
        text: 'Write the next-page query for keyset pagination with a deterministic sort order and a unique tie-breaker, and bound the page size.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['rest-resource-design'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-api-011',
        objective: 'pg-offset-cursor',
        dimensions: ['application'],
      },
      {
        kind: 'question',
        id: 'networking-api-001',
        objective: 'pg-offset-cursor',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      { kind: 'exercise', id: 'exercise-sql-keyset-page', objective: 'pg-keyset', dimensions: ['application'] },
    ],
    readings: [
      {
        title: 'Google AIP-158: Pagination',
        url: 'https://google.aip.dev/158',
        kind: 'official',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '36afb15f5ad44bb3',
      limitations:
        "Reviewed earlier (2026-12-07); that review's scope still applies. Part 7A added assessment networking-api-011 (pg-offset-cursor); an independent model checked that each linked item genuinely assesses the objective at the stated dimensions. No human review.",
    },
  },
  {
    id: 'json-and-serialization',
    title: 'JSON and serialization',
    aliases: [
      'JSON',
      'serialization',
      'deserialization',
      'Protobuf',
      'wire format',
      'marshalling',
      'unsafe deserialization',
    ],
    domain: 'web-backend',
    summary:
      'Serialization turns in-memory data into bytes for storage or transport and back. JSON is the common text format of web APIs: it has few types, no date or binary type, and numbers that only interoperate within double precision. Deserializing untrusted input with a format that can build arbitrary objects is dangerous.',
    modules: [
      { module: 'networking-api', subtopic: 'api-styles-evolution' },
      { module: 'security', subtopic: 'application-attacks' },
    ],
    objectives: [
      {
        id: 'js-json-model',
        level: 2,
        text: 'Predict how JSON behaves across parsers: integers above 2^53 lose precision in double-based clients, duplicate names are accepted with the last value winning in some parsers, and NaN is not valid JSON.',
        relevance: 'expected',
      },
      {
        id: 'js-deserialization',
        level: 3,
        text: 'Explain why deserializing untrusted data with a format that can instantiate arbitrary types is dangerous, and choose data-only formats with explicit schemas or allow-lists instead.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['api-contracts-and-errors', 'injection-and-input-validation', 'request-validation'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-api-008',
        objective: 'js-json-model',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'security-attacks-007',
        objective: 'js-deserialization',
        dimensions: ['recognition', 'application'],
      },
      { kind: 'question', id: 'security-attacks-015', objective: 'js-deserialization', dimensions: ['application', 'communication'] },
    ],
    readings: [
      {
        title: 'RFC 8259: The JavaScript Object Notation (JSON) Data Interchange Format',
        url: 'https://www.rfc-editor.org/rfc/rfc8259',
        kind: 'spec',
        locator: 'Section 4 (Objects) and Section 6 (Numbers)',
      },
    ],
    versions: [
      {
        tech: 'Python',
        range: '3.11',
        note: 'json.loads keeps the last of duplicate names; json.dumps writes NaN unless allow_nan is False.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations: 'Checked by an independent model against RFC 7519/7515/8725, the OWASP cheat sheets, the Fetch standard, SLSA, CycloneDX/SPDX, npm docs and the repository sync docs; findings applied and re-reviewed. The threat ranking is the author\'s judgement. No compliance claim is made. No human expert review.',
      fingerprint: 'bf207f0cb8546f7f',
    },
  },
  {
    id: 'api-contracts-and-errors',
    title: 'API contracts, compatibility and error responses',
    aliases: [
      'API contract',
      'OpenAPI',
      'breaking change',
      'backward compatibility',
      'API versioning',
      'problem details',
      'RFC 9457',
      'error handling',
      'exception translation',
      'consumer-driven contracts',
    ],
    domain: 'web-backend',
    summary:
      'An API contract states what clients may rely on: paths, schemas, status codes and error formats. Changes are compatible only if existing clients keep working; errors are part of the contract, returned with the right status and a stable body, and internal exceptions are translated at one boundary.',
    modules: [
      { module: 'networking-api', subtopic: 'http-semantics' },
      { module: 'networking-api', subtopic: 'api-styles-evolution' },
      { module: 'testing', subtopic: 'integration-contracts' },
    ],
    objectives: [
      {
        id: 'ac-compat',
        level: 3,
        text: 'Classify a change as compatible or breaking for existing clients (optional response fields versus new required request fields, renamed or removed fields, changed types) and choose how to evolve or version the API.',
        relevance: 'essential',
      },
      {
        id: 'ac-deprecation',
        level: 3,
        text: 'Plan the removal of an API field, endpoint or version: headers for an endpoint, a schema flag for a field, direct notice, use measured or confirmed per consumer, a timeline the slowest can meet, and removal in steps.',
        relevance: 'expected',
      },
      {
        id: 'ac-contract-tests',
        level: 3,
        text: 'Explain how a written contract and consumer-driven contract tests catch a breaking change before release, without deploying the services together.',
        relevance: 'expected',
      },
      {
        id: 'ac-error-format',
        level: 3,
        text: 'Design API error responses: the right status class, a stable machine-readable body such as RFC 9457 problem details with field errors, and no internal details.',
        relevance: 'essential',
      },
      {
        id: 'ac-error-translation',
        level: 2,
        text: 'Translate internal exceptions into stable API errors at one boundary, keeping the cause in the server log and out of the response, and separate expected failures from faults.',
        relevance: 'expected',
      },
    ],
    prerequisites: ['http-semantics'],
    related: ['rest-resource-design', 'json-and-serialization', 'request-validation', 'application-logging'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-api-011',
        objective: 'ac-error-format',
        dimensions: [
          'application',
        ],
      },
      {
        kind: 'question',
        id: 'networking-api-009',
        objective: 'ac-deprecation',
        dimensions: [
          'application',
          'communication',
        ],
      },
      {
        kind: 'question',
        id: 'networking-api-010',
        objective: 'ac-compat',
        dimensions: [
          'transfer',
          'application',
        ],
      },
      {
        kind: 'question',
        id: 'networking-api-002',
        objective: 'ac-compat',
        dimensions: ['recognition', 'application', 'transfer'],
      },
      {
        kind: 'question',
        id: 'testing-integration-003',
        objective: 'ac-contract-tests',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'testing-integration-007',
        objective: 'ac-contract-tests',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'networking-http-008',
        objective: 'ac-error-format',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'java-contracts-006',
        objective: 'ac-error-translation',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'java-contracts-009',
        objective: 'ac-error-translation',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'RFC 9457: Problem Details for HTTP APIs',
        url: 'https://www.rfc-editor.org/rfc/rfc9457',
        kind: 'spec',
        locator: 'Section 3 (The Problem Details JSON Object)',
      },
      {
        title: 'OpenAPI Specification',
        url: 'https://spec.openapis.org/oas/latest.html',
        kind: 'spec',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '9908dcec09d0665c',
      limitations:
        "Reviewed earlier; that review's scope still applies. Part 7A added objective ac-deprecation and assessments networking-api-009, 010 and 011; an independent model checked the objective against RFC 9745 and RFC 8594 and the mappings against the items. No human review.",
    },
  },
  {
    id: 'http-cookies',
    title: 'HTTP cookies and their attributes',
    aliases: ['cookie', 'Set-Cookie', 'Secure', 'HttpOnly', 'SameSite', 'cookie attributes', 'CSRF cookie'],
    domain: 'web-backend',
    summary:
      'A cookie is a name and value that a server sets with Set-Cookie and the browser sends back on matching requests. Attributes control who receives it and who can read it: Secure, HttpOnly, SameSite, Domain, Path and an expiry.',
    modules: [
      { module: 'networking-api', subtopic: 'http-semantics' },
      { module: 'security', subtopic: 'identity-access' },
      { module: 'security', subtopic: 'application-attacks' },
    ],
    objectives: [
      {
        id: 'ck-attributes',
        level: 2,
        text: 'Choose the Set-Cookie attribute (Secure, HttpOnly, SameSite, Max-Age or Expires, Domain, Path) that meets a stated requirement.',
        relevance: 'essential',
      },
      {
        id: 'ck-samesite-csrf',
        level: 3,
        text: 'Judge what SameSite=Lax does and does not protect against, including state changes made with GET, and when anti-CSRF tokens are still needed.',
        relevance: 'advanced',
      },
    ],
    prerequisites: [],
    related: ['http-sessions', 'authentication-and-authorization', 'http-semantics'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-http-010',
        objective: 'ck-attributes',
        dimensions: ['recognition'],
      },
      {
        kind: 'question',
        id: 'security-attacks-005',
        objective: 'ck-samesite-csrf',
        dimensions: ['recognition', 'application', 'transfer'],
      },
    ],
    readings: [
      {
        title: 'RFC 6265: HTTP State Management Mechanism',
        url: 'https://www.rfc-editor.org/rfc/rfc6265',
        kind: 'spec',
        locator: 'Section 4.1.2 (Set-Cookie attributes) and Section 5.2.3 (Domain)',
      },
      {
        title: 'MDN: Set-Cookie header',
        url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Browsers',
        range: 'current',
        note: 'SameSite is documented by browser vendors, not by RFC 6265; some browsers treat a cookie without SameSite as Lax.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 6265 4.1.2 and 5.2.3 and MDN Set-Cookie. Not verified: SameSite is not in RFC 6265; browser defaults and Lax allowing POST briefly were not checked.',
      fingerprint: '08e4365b84c77b1d',
    },
  },
  {
    id: 'http-sessions',
    title: 'Sessions: server-side state and session tokens',
    aliases: [
      'session',
      'session id',
      'session cookie',
      'session store',
      'sticky sessions',
      'session fixation',
      'server-side session',
      'stateless sessions',
    ],
    domain: 'web-backend',
    summary:
      'HTTP is stateless, so a server links requests to a user with a session: a random identifier in a cookie that points to state kept on the server (or a signed token that carries the state). Where the state lives decides how instances scale, how sessions end and how access can be revoked.',
    modules: [
      { module: 'security', subtopic: 'identity-access' },
      { module: 'redis-caching', subtopic: 'locks-limits-idempotency' },
      { module: 'networking-api', subtopic: 'http-semantics' },
    ],
    objectives: [
      {
        id: 'ss-model',
        level: 2,
        text: 'Explain that a session cookie carries an identifier while the state lives on the server, and what this implies when several instances serve requests: shared store, affinity or signed tokens.',
        relevance: 'essential',
      },
      {
        id: 'ss-fixation',
        level: 2,
        text: 'Recognise session fixation (an identifier that stays valid across login) and prevent it by issuing a new session identifier when the privilege level changes.',
        relevance: 'expected',
      },
      {
        id: 'ss-revocation',
        level: 3,
        text: 'Choose between a shared session store and self-contained signed tokens given requirements for revocation, logout everywhere, statelessness and behaviour when the store fails.',
        relevance: 'advanced',
      },
    ],
    prerequisites: ['http-cookies'],
    related: ['authentication-and-authorization', 'rest-resource-design', 'reverse-proxy'],
    assessments: [
      {
        kind: 'question',
        id: 'networking-http-011',
        objective: 'ss-model',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'security-identity-008',
        objective: 'ss-fixation',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'redis-locks-006',
        objective: 'ss-revocation',
        dimensions: ['application', 'communication'],
      },
      {
        kind: 'question',
        id: 'security-identity-003',
        objective: 'ss-revocation',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'RFC 6265: HTTP State Management Mechanism',
        url: 'https://www.rfc-editor.org/rfc/rfc6265',
        kind: 'spec',
        locator: 'Section 8.4, Session Identifiers',
      },
      {
        title: 'OWASP Session Management Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Renew the Session ID After Any Privilege Level Change; Session Expiration',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against RFC 6265 8.4 and the OWASP session cheat sheet (renewal, idle and absolute timeouts, id length). Not verified: timeouts are taught but not assessed; Redis session design comes from the existing case study.',
      fingerprint: '278d1241f351b472',
    },
  },
  {
    id: 'request-validation',
    title: 'Request validation at the boundary',
    aliases: [
      'input validation',
      'Bean Validation',
      '@Valid',
      'constraint annotations',
      'bad request',
      '400 versus 422',
      'allow-list',
    ],
    domain: 'web-backend',
    summary:
      'A backend validates every request at its boundary, on the server, whatever the client does: shape, type, length, range and format are checked against explicit rules, failures return a client error that lists each invalid field, and business rules that need state are enforced in the domain layer.',
    modules: [
      { module: 'spring-hibernate', subtopic: 'web-cloud' },
      { module: 'security', subtopic: 'application-attacks' },
    ],
    objectives: [
      {
        id: 'rv-boundary',
        level: 2,
        text: 'Validate request bodies at the boundary and make sure validation really runs (for example @Valid on a Spring request body), reporting failures as a 4xx response that lists each invalid field.',
        relevance: 'essential',
      },
      {
        id: 'rv-rules',
        level: 2,
        text: 'Treat request values as untrusted: constrain them on the server, and recognise that joining an untrusted file name to a base directory does not confine it (.. and absolute paths escape).',
        relevance: 'expected',
      },
    ],
    prerequisites: ['http-semantics'],
    related: ['injection-and-input-validation', 'api-contracts-and-errors', 'json-and-serialization'],
    assessments: [
      {
        kind: 'question',
        id: 'spring-web-009',
        objective: 'rv-boundary',
        dimensions: ['recognition', 'troubleshooting'],
      },
      {
        kind: 'question',
        id: 'security-attacks-008',
        objective: 'rv-rules',
        dimensions: ['recognition', 'mechanism'],
      },
    ],
    readings: [
      {
        title: 'Spring Framework reference: Validation in Spring MVC',
        url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html',
        kind: 'official',
      },
      {
        title: 'OWASP Input Validation Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Spring Boot',
        range: '3.x',
        note: 'Bean Validation uses the jakarta.validation package and spring-boot-starter-validation.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Spring behaviour read in the Framework @RequestBody reference and run (MockMvc: no @Valid means no validation, 400 with it). Not verified: the OWASP Input Validation cheat sheet was not read; 400 versus 422 is judgement; constraint types are taught, not assessed.',
      fingerprint: 'cfecb82836d3cd90',
    },
  },
  {
    id: 'application-configuration',
    title: 'Application configuration',
    aliases: [
      'externalized configuration',
      'twelve-factor config',
      'environment variables',
      'Spring profiles',
      'application.yml',
      'ConfigMap',
      'config precedence',
    ],
    domain: 'web-backend',
    summary:
      'Configuration is everything that varies between deployments. It lives outside the build artifact so that one artifact runs everywhere; frameworks merge several sources in a fixed precedence order, a value is usually read once at startup, and secrets are supplied at run time from a secrets store.',
    modules: [
      { module: 'spring-hibernate', subtopic: 'container-proxies' },
      { module: 'infrastructure', subtopic: 'kubernetes' },
      { module: 'security', subtopic: 'cryptography-secrets' },
    ],
    objectives: [
      {
        id: 'cfg-externalize',
        level: 2,
        text: 'Keep environment-specific settings outside the build artifact, and predict which value wins when a property is set in a packaged file, a profile file and the environment.',
        relevance: 'essential',
      },
      {
        id: 'cfg-delivery',
        level: 2,
        text: 'Say how a changed configuration value reaches a running process (environment variable fixed at start, mounted file refreshed later) and when a restart is needed.',
        relevance: 'expected',
      },
      {
        id: 'cfg-secrets',
        level: 3,
        text: 'Keep secrets out of source control and images, supply them at run time from a secrets store, and treat an exposed secret as compromised.',
        relevance: 'essential',
      },
    ],
    prerequisites: [],
    related: ['secrets-management', 'request-lifecycle'],
    assessments: [
      {
        kind: 'question',
        id: 'spring-container-010',
        objective: 'cfg-externalize',
        dimensions: ['recognition', 'mechanism', 'application'],
      },
      {
        kind: 'question',
        id: 'infra-kubernetes-005',
        objective: 'cfg-delivery',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'security-crypto-003',
        objective: 'cfg-secrets',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'The Twelve-Factor App: III. Config',
        url: 'https://12factor.net/config',
        kind: 'official',
      },
      {
        title: 'Spring Boot reference: Externalized Configuration',
        url: 'https://docs.spring.io/spring-boot/reference/features/external-config.html',
        kind: 'official',
      },
    ],
    versions: [
      {
        tech: 'Spring Boot',
        range: '3.x',
        note: 'Property source order as in the 3.x reference: later sources override earlier ones.',
      },
    ],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Precedence checked against the Spring Boot 3.3 reference and the twelve-factor config page. Not verified: Kubernetes ConfigMap behaviour and secret handling come from existing items; Boot versions other than 3.3.',
      fingerprint: '836a8b2ef94e2102',
    },
  },
  {
    id: 'application-logging',
    title: 'Application logging practice',
    aliases: ['log levels', 'structured logging', 'MDC', 'correlation id', 'SLF4J', 'log and rethrow', 'PII in logs'],
    domain: 'web-backend',
    summary:
      'Logs are records for a reader who was not there. Levels say who must act, lines are structured and carry a correlation id, secrets and personal data stay out, expensive arguments are not evaluated for disabled levels, and an exception is logged once, where it is handled.',
    modules: [
      { module: 'spring-hibernate', subtopic: 'web-cloud' },
      { module: 'sre', subtopic: 'observability' },
      { module: 'java-jvm', subtopic: 'object-contracts' },
    ],
    objectives: [
      {
        id: 'lg-levels',
        level: 2,
        text: 'Choose log levels by who must act, write structured lines with ids and without secrets or personal data, and avoid costly argument evaluation for disabled levels.',
        relevance: 'essential',
      },
      {
        id: 'lg-correlation',
        level: 2,
        text: 'Carry a request or correlation id through every log line, including across threads and tasks, and say why thread-local context must be passed on explicitly.',
        relevance: 'expected',
      },
      {
        id: 'lg-handle-once',
        level: 2,
        text: 'Log an exception once, where it is handled, with its cause chain, instead of at every layer that rethrows it.',
        relevance: 'expected',
      },
    ],
    prerequisites: [],
    related: ['request-lifecycle', 'api-contracts-and-errors', 'application-configuration'],
    assessments: [
      {
        kind: 'question',
        id: 'spring-web-010',
        objective: 'lg-levels',
        dimensions: ['recognition', 'application'],
      },
      {
        kind: 'question',
        id: 'sre-observability-006',
        objective: 'lg-correlation',
        dimensions: ['recognition', 'mechanism'],
      },
      {
        kind: 'question',
        id: 'java-contracts-009',
        objective: 'lg-handle-once',
        dimensions: ['application', 'communication'],
      },
    ],
    readings: [
      {
        title: 'SLF4J user manual',
        url: 'https://www.slf4j.org/manual.html',
        kind: 'official',
        locator: 'Typical usage pattern ({}-placeholders)',
      },
      {
        title: 'OWASP Logging Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html',
        kind: 'official',
        locator: 'Data to exclude',
      },
    ],
    versions: [],
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Claims read against the SLF4J manual (placeholders) and OWASP Logging cheat sheet. Not verified: MDC propagation was not run (the mapped item uses Python ContextVar); SLF4J trailing-throwable rule not located in the fetched page.',
      fingerprint: 'ad3c771708358f4f',
    },
  },
])
