import { defineQuestions } from '@/content/define'

export default defineQuestions('system-design', 'data-api-modeling', [
  {
    id: 'sysdesign-modeling-001',
    tags: ['partition-key', 'hot-partition', 'skew', 'sharding', 'multi-tenancy'],
    difficulty: 'advanced',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Write load on one partition under a skewed key',
    prompt:
      'A multi-tenant event table receives **40,000 writes per second**. It is split into **64 partitions** by `hash(tenant_id)`, each on its own node, and a node sustains about **2,000 writes per second**.\n\nOne tenant produces **18%** of all writes. The remaining writes come from thousands of small tenants and spread evenly over all 64 partitions.\n\nWhat write rate reaches the partition that holds the large tenant, in writes per second?',
    unit: 'writes/second',
    expected: 7712.5,
    fullWithinPct: 8,
    partialWithinFactor: 1.5,
    explanation:
      'On average the design looks comfortable: 40,000 / 64 = 625 writes per second per partition, under a third of what a node sustains. The average is the wrong number to look at.\n\nHashing spreads **keys** evenly, not **load**. Every row of one tenant has the same `tenant_id`, so the same hash, so the same partition.\n\n- The large tenant: 18% × 40,000 = 7,200 writes per second, all on one partition.\n- The rest: 82% × 40,000 = 32,800 writes per second over 64 partitions = 512.5 each, including the one that also holds the large tenant.\n- Hottest partition: 7,200 + 512.5 = **7,712.5 writes per second**.\n\nThat is about 12 times the per-partition average and almost 4 times what the node can take, while the other 63 nodes idle at a quarter of their capacity.\n\nAdding partitions does not help: with 128 partitions the hot one still receives 7,200 + 256 = 7,456. The key itself has to change for the hot tenant, for example by adding a second component such as `(tenant_id, bucket)` so that its writes spread over several partitions, or by placing large tenants on dedicated shards through a lookup directory.',
    productionImplications:
      'A skewed partition key turns a horizontally scalable system into one that is limited by a single node: throughput stops growing when the hot partition saturates, and the cluster-wide utilisation graph still looks healthy. Monitor per-partition load, not only totals, and know your largest keys. The remedies all have a price. Splitting a hot key over sub-partitions makes writes scale but turns reads for that tenant into scatter-gather over the buckets. Dedicated shards for large tenants need a routing directory and a way to move tenants. Choose the key from the access pattern and the real distribution of the data, and assume the distribution will become more skewed as the largest customers grow.',
    misconceptions: [
      {
        claim: 'Hash partitioning distributes load evenly.',
        correction:
          'It distributes distinct key values evenly. If a few key values carry most of the traffic, the partitions that hold them carry it too.',
      },
      {
        claim: 'A hot partition is fixed by adding more partitions.',
        correction:
          'All rows with the same key still land together. More partitions thin out the background load only; the hot key keeps its full weight.',
      },
    ],
    modelAnswer:
      'On paper it is 625 writes per partition, well under the 2,000 a node can take. But hashing spreads keys, not load. The big tenant is one key, so all of its eighteen percent, 7,200 writes a second, land on one partition, plus about 500 from the small tenants that share it. That is roughly 7,700, nearly four times the capacity of the node, while the rest of the cluster is mostly idle. More partitions do not change that. I would keep tenant id as the key for the small tenants and treat the large ones specially: either a compound key with a bucket so their writes spread, accepting scatter-gather reads for them, or dedicated shards behind a routing directory.',
    followUps: [
      {
        prompt: 'How would you relieve the hot tenant without changing the key for everyone else, and what does it cost?',
        difficulty: 'advanced',
        keyPoints: [
          'Add a sub-key for flagged tenants only, for example (tenant_id, bucket) with 8 buckets: about 900 writes per second per bucket from this tenant',
          'Writers choose the bucket by hashing a stable attribute such as the event id, so retries land in the same place',
          'Reads for that tenant must query all buckets and merge, which costs latency and complexity',
          'Alternatively give the tenant a dedicated shard via a directory lookup; this needs tenant migration tooling',
          'Existing data must be migrated or both layouts read during a transition',
        ],
      },
      {
        prompt:
          'The most frequent query is "events of one tenant in a time range, newest first". How does that constrain the choice of partition key and sort order?',
        difficulty: 'expert',
        keyPoints: [
          'The partition key should match the equality part of the query (tenant, possibly with a time bucket) so one or few partitions are read',
          'The sort key within the partition should be the event time, descending, so the range is a sequential slice',
          'Partitioning by time alone makes the current period a hot partition for every tenant',
          'A random or purely unique key spreads writes perfectly but turns every tenant query into a scan of all partitions',
          'Time-bucketing (tenant, month) bounds partition size and makes old data cheap to expire',
        ],
      },
    ],
    prerequisites: ['Hash partitioning', 'Average versus distribution'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning: Skewed Workloads and Relieving Hot Spots',
      },
      {
        title: 'AWS Builders\' Library: Workload isolation using shuffle-sharding',
        url: 'https://aws.amazon.com/builders-library/workload-isolation-using-shuffle-sharding/',
        kind: 'article',
      },
    ],
    hints: [
      'Where do all rows with the same `tenant_id` go?',
      'Add the large tenant\'s own writes to that partition\'s share of everybody else\'s writes.',
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-modeling-002',
    tags: ['api-contract', 'asynchronous-api', 'http-202', 'polling', 'idempotency-key'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Sequence of an asynchronous request with status polling',
    prompt:
      'Generating a report takes between 2 and 10 minutes, so `POST /reports` is designed as an asynchronous operation with a status resource that the client polls.\n\nPut the events of one successful request in the order that a sound contract produces.',
    items: [
      { id: 'submit', text: 'The client sends `POST /reports` with an `Idempotency-Key` header.' },
      {
        id: 'persist',
        text: 'The server validates the request and durably stores a job in state `queued`, together with the idempotency key.',
      },
      {
        id: 'accept',
        text: 'The server responds `202 Accepted` with `Location: /reports/jobs/{id}`.',
      },
      {
        id: 'poll-running',
        text: 'The client sends `GET /reports/jobs/{id}` and receives `200 OK` with `"status": "running"` and a `Retry-After` header.',
      },
      {
        id: 'complete',
        text: 'A worker finishes the report, stores the file and marks the job `succeeded` with the location of the result.',
      },
      {
        id: 'poll-done',
        text: 'The client sends `GET /reports/jobs/{id}` and receives `"status": "succeeded"` with a link to the result.',
      },
      { id: 'fetch', text: 'The client downloads the report from the result URL.' },
    ],
    order: ['submit', 'persist', 'accept', 'poll-running', 'complete', 'poll-done', 'fetch'],
    explanation:
      'The flow is the *asynchronous request-reply* pattern, and one position in it matters more than the others: the job is **stored durably before the server answers 202**.\n\n1. **Submit with an idempotency key.** The client cannot tell a lost request from a lost response. With a key, a retry of the `POST` returns the existing job and does not start a second report.\n2. **Persist, then acknowledge.** `202 Accepted` is a promise that the work will be attempted. If the server answers first and crashes before recording the job, the client holds an id for work that does not exist. Storing the job and the key in one transaction makes the promise true; handing it to the queue can follow from that record (an outbox works well).\n3. **202 with a status resource.** HTTP defines 202 as deliberately non-committal: accepted for processing, not completed. The response should point to a status monitor, here the `Location` of the job resource.\n4. **Poll.** The job resource exists, so the poll returns `200` with a status body. `Retry-After` tells the client how long to wait and lets the server control polling load.\n5. **Completion** is recorded by the worker on the job resource, including where the result is.\n6. **The next poll** sees `succeeded` and a link (some APIs answer `303 See Other` to the result instead).\n7. **Fetch** the result as a separate resource, which can be cached, expire, or be served from object storage.\n\nA complete contract also defines the unhappy paths: a `failed` state with an error body, cancellation, how long jobs and results are retained, and what a poll for an unknown or expired job returns.',
    productionImplications:
      'The contract shapes load and failure behaviour. Without an idempotency key, client retries after timeouts create duplicate expensive jobs. Without `Retry-After` or a documented polling interval, clients poll in tight loops and the status endpoint becomes the hottest endpoint in the system; make it cheap to serve. Webhooks remove polling but move work to you: signed payloads, retries with backoff, and a status endpoint anyway, because callbacks get lost. Decide retention for jobs and results and say so in the contract, and make job ids unguessable or authorised, since they are capabilities to fetch someone\'s data.',
    misconceptions: [
      {
        claim: '`202 Accepted` means the operation succeeded and will finish.',
        correction:
          'It means the request was accepted for processing. The outcome is unknown and may still be a failure, which is why the response has to point to a status resource.',
      },
      {
        claim: 'Polling a job that is still running should return an error status or 202 from the status resource.',
        correction:
          'The job resource exists and the read succeeded, so `200 OK` with a status field is the clear choice. The state of the job is data, not an HTTP error.',
      },
      {
        claim: 'The server can answer 202 immediately and enqueue the job afterwards to be fast.',
        correction: 'A crash between the response and the enqueue loses work the client was told had been accepted. Record first, respond second.',
      },
    ],
    modelAnswer:
      'The client posts with an idempotency key, so that a retry after a timeout cannot start a second report. The server validates and durably stores the job as queued together with that key, and only then answers 202 Accepted with a Location header pointing at the job resource, because 202 is a promise and I want it to be true even if the process dies right after. The client polls the job resource and gets a 200 with status running and a Retry-After. When the worker finishes it stores the file and marks the job succeeded with the result location. The next poll sees succeeded and a link, and the client downloads the result. In the full contract I would also define failed and cancelled states, retention of jobs and results, and probably offer a webhook as an alternative to polling.',
    followUps: [
      {
        prompt: 'A client times out on the `POST` and retries with the same idempotency key. What should the server do in each possible case?',
        difficulty: 'intermediate',
        keyPoints: [
          'Key known, same request body: return the same 202 and Location as the first time, without creating a job',
          'Key known, different body: reject as a client error (the IETF Idempotency-Key draft suggests 422), because the key is being reused for another request',
          'First request still in flight: either wait for it or answer 409 Conflict so the client retries later',
          'Keys are stored with a retention period that is longer than any realistic retry window',
        ],
      },
      {
        prompt: 'When would you offer webhooks in place of, or in addition to, polling? What do they add to the contract?',
        difficulty: 'advanced',
        keyPoints: [
          'Webhooks suit server-to-server clients and long or unpredictable durations; polling suits browsers and clients that cannot receive calls',
          'Delivery is at-least-once: retries with backoff, so the receiver must deduplicate by event id',
          'Payloads must be signed and the callback URL validated to avoid forged events and requests to internal addresses',
          'Ordering is not guaranteed; include a version or timestamp, or send a thin event and let the client fetch the state',
          'Keep the status endpoint as the source of truth for reconciliation',
        ],
      },
    ],
    prerequisites: ['HTTP status codes', 'Idempotency'],
    versions: [],
    references: [
      {
        title: 'RFC 9110: HTTP Semantics',
        url: 'https://www.rfc-editor.org/rfc/rfc9110',
        kind: 'spec',
        locator: 'Section 15.3.3 (202 Accepted) and section 10.2.3 (Retry-After)',
      },
      {
        title: 'AWS Builders\' Library: Making retries safe with idempotent APIs',
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
        kind: 'article',
      },
    ],
    hints: ['What must be true on the server before it is allowed to promise that the work will happen?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-modeling-003',
    tags: ['sql-vs-nosql', 'access-patterns', 'data-modelling', 'polyglot-persistence', 'trade-offs'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'open',
    title: 'Choosing a data store from four access patterns',
    prompt:
      'You are designing storage for a parcel-tracking platform (fictional). The known access patterns are:\n\n1. Fetch one shipment by id: 20,000 requests per second at peak.\n2. Append tracking events (about 1,000 per second on average, 5,000 at peak) and list the latest 50 events of one shipment.\n3. Operations staff search shipments by arbitrary combinations of customer, status, carrier and date range: about 50 queries per second.\n4. Monthly billing: aggregate shipments per customer, joined with contracts and tariffs, and write invoices that must be consistent with what was aggregated.\n\nEvent data grows by about 6 TB per year. One colleague says: "everything in a wide-column NoSQL store, because it scales". Another says: "everything in PostgreSQL, because we know it".\n\nHow do you decide? Compare the approaches, say what you would recommend, and say what would change your recommendation.',
    rubric: [
      {
        id: 'patterns-first',
        text: 'Starts from the access patterns, volumes and consistency needs, and rejects both slogans as reasons',
        weight: 3,
        level: 'must',
      },
      {
        id: 'key-access',
        text: 'Recognises patterns 1 and 2 as key-based access that both models can serve, and names the model for each: primary-key lookup, and events keyed by shipment and ordered by time',
        weight: 2,
        level: 'must',
      },
      {
        id: 'adhoc-and-joins',
        text: 'Recognises that ad hoc multi-attribute search and transactional joins (patterns 3 and 4) fit a relational model and fit a partition-key store poorly',
        weight: 3,
        level: 'must',
      },
      {
        id: 'quantify',
        text: 'Uses the numbers: 5,000 inserts per second and 20,000 key reads per second are within reach of a relational primary with replicas or a cache; 6 TB per year is what becomes operationally heavy over time',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'query-first',
        text: 'Explains that wide-column modelling is query-first and denormalised, so a new query pattern later means a new table and a backfill, whereas a relational schema absorbs new queries with an index',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'polyglot-cost',
        text: 'Considers a split (relational system of record, separate event store) and names its costs: two systems to operate, no transaction across them, consistency by outbox or change data capture',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'recommendation',
        text: 'Gives a clear recommendation with its reasoning, not a list of options',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'change-conditions',
        text: 'States what evidence would change the decision: growth of an order of magnitude, multi-region write availability, latency targets, team operating experience, managed service options',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'evolution-path',
        text: 'Designs for a later move: a seam around event storage, idempotent event ids, time partitioning, and trigger metrics that say when to migrate',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Claims that relational databases do not scale or that NoSQL stores always do',
      'Chooses by popularity or familiarity without mapping the four patterns',
      'Ignores the ad hoc search or the billing joins when recommending a single wide-column store',
      'Says a schemaless store removes the need for migrations',
      'Proposes two stores written from the request path with no plan for keeping them consistent',
    ],
    explanation:
      'Neither slogan is a derivation from the workload, so the first move is to map each pattern to what it needs.\n\n**Patterns 1 and 2 are key-based.** Both models serve them. In a wide-column store the events table is keyed by shipment id with event time as a descending sort key, so "latest 50" is one contiguous slice of one partition, and appends scale by adding nodes. In a relational database the same shape is a primary-key lookup and an index on `(shipment_id, event_time DESC)`, with the events table partitioned by time. The stated rates do not force the choice: 5,000 inserts per second at peak is within reach of one well-provisioned primary, and 20,000 key reads per second can be spread over replicas or a cache.\n\n**Pattern 3 is ad hoc.** Arbitrary combinations of four attributes are what relational indexes and a query planner are for. A partition-key store answers the queries that were designed into its keys; anything else needs secondary indexes that fan out to all nodes, or a separate search index.\n\n**Pattern 4 needs joins and a transaction.** Aggregating with contracts and tariffs and writing consistent invoices is ordinary relational work. In a wide-column store it becomes application code or an export to another system.\n\n**What the volume changes.** Six terabytes a year is not a throughput problem; it is an operations problem that grows: backup and restore times, index size, vacuum, replica rebuilds. That is the real argument for moving *events* out of the relational database eventually, and it applies to events only.\n\n**A defensible recommendation.** Keep shipments, customers, contracts and invoices in a relational database. For events there are two sound options. With a small team and uncertain growth: start with a time-partitioned events table in the same database, drop or archive old partitions, and keep a seam (a repository interface, idempotent event ids) so events can move later. With confirmed high growth or a need for multi-region writes: put events in a wide-column store from the start and accept the cost, which is a second system to operate and no transaction across the two, so consistency between shipment status and events comes from an outbox or change data capture.\n\nThe decision is conditional, and a strong answer says on what: growth forecasts, availability requirements across regions, latency targets, and what the team can operate at three in the morning.',
    productionImplications:
      'Most data-store regret comes from choosing by reputation and discovering the awkward pattern later: the search screen nobody mentioned, or the finance report that needs a join. Write the access patterns down with volumes before choosing, and revisit them when the product changes. A second store is never free: every pair of stores creates a consistency boundary that needs an outbox, a reconciliation job and monitoring of the lag between them. And a single relational database is not free either once tables reach terabytes: plan partitioning and archival early, because retrofitting them into a hot table is one of the harder migrations.',
    misconceptions: [
      {
        claim: 'NoSQL scales and SQL does not.',
        correction:
          'Partition-key stores scale writes and key lookups horizontally by restricting what you can ask. Relational databases scale reads with replicas and handle large write rates on one primary; what they give up first is easy horizontal write scaling, not everything.',
      },
      {
        claim: 'A schemaless store means no schema design and no migrations.',
        correction:
          'The schema moves into the keys and the application code. Changing a partition key or adding a query pattern usually means building a new table and backfilling it.',
      },
      {
        claim: 'Using the best store for each pattern is always the best architecture.',
        correction:
          'Each additional store adds operating load and a consistency boundary. One store that is adequate for everything often beats three that are each ideal.',
      },
    ],
    modelAnswer:
      'I would not accept either slogan; I map the patterns. Fetch by id and latest events per shipment are key-based, and both a relational database and a wide-column store do those well. The search by arbitrary attribute combinations and the billing with joins and consistent invoices are relational work; in a partition-key store they need extra indexes, a search system or application code. So the core, shipments, customers, contracts, invoices, goes into a relational database.\n\nThe open question is only the events. Five thousand inserts a second is fine for one primary, so throughput does not force a second store. What grows painful is six terabytes a year: backups, index size, replica rebuilds. My recommendation for a small team is to start with a time-partitioned events table in the same database, archive old partitions, and keep a clean seam with idempotent event ids so the events can move. If growth is confirmed at ten times this, or we need writes to survive a region, I would put events into a wide-column store keyed by shipment and time, and pay for it knowingly: a second system to run and no transaction across the two, so status and events are kept consistent through an outbox. I would also name the metrics that trigger that move, such as restore time and table size.',
    followUps: [
      {
        prompt:
          'You put tracking events into the wide-column store. Design the table: partition key, sort order, and how you keep writes idempotent.',
        difficulty: 'advanced',
        keyPoints: [
          'Partition key shipment id: a shipment has a bounded number of events, so partitions stay small and load spreads across shipments',
          'Sort by event time descending, with the event id as a tie-breaker, so "latest 50" is the head of the partition',
          'The primary key includes the event id, so a retried write overwrites the same row instead of adding a duplicate',
          'Partitioning by day or by carrier would create huge, hot partitions',
          'Use a time-to-live or time-bucketed tables for retention',
        ],
        modelAnswer:
          'The partition key is the shipment id. A shipment has tens of events, perhaps a few hundred, so partitions stay small, and shipments are numerous and similar in size, so load spreads evenly. Inside the partition I sort by event time descending with the event id as a tie-breaker, which makes the latest fifty the first rows of the partition, one sequential read. Because the event id is part of the primary key, a retry writes the same row again, so appends are idempotent without a read. What I would avoid is a key such as the day or the carrier: that concentrates all current writes into a few enormous partitions. For retention I would use a time-to-live or tables bucketed by period, so old data can be dropped cheaply.',
      },
      {
        prompt:
          'Shipment status lives in PostgreSQL and events in the other store. A scan event arrives. How do you keep the two consistent?',
        difficulty: 'advanced',
        keyPoints: [
          'There is no transaction across the two stores, and writing to both from the request path leaves them inconsistent when one write fails',
          'Pick one source of truth and derive the other from it',
          'For example: write the event and the status change in PostgreSQL with an outbox row, and let a relay copy the event to the event store',
          'Or: append to a log first and have idempotent consumers update both stores',
          'Make consumers idempotent by event id, monitor the lag, and run a reconciliation job',
        ],
        modelAnswer:
          'I cannot have a transaction across the two, and a dual write from the request handler will sooner or later succeed on one side and fail on the other. So I choose a source of truth and derive the rest. One option: in one PostgreSQL transaction I update the shipment status and insert an outbox row with the event, and a relay copies events to the wide-column store, retrying until it succeeds. The other option is to append the event to a log first and let idempotent consumers update both stores. In both cases the consumers deduplicate by event id, the status view states how fresh it is, I alert on the lag, and a periodic reconciliation compares the two, because bugs produce drift that retries alone do not repair.',
      },
      {
        prompt:
          'Two years later the business wants "all events of one carrier in a time range" served online. What does that cost in each model?',
        difficulty: 'expert',
        keyPoints: [
          'Relational: an additional index on carrier and time, built online; expensive on a large table but mechanical',
          'Wide-column: the existing key cannot serve it, so a new table keyed by carrier and a time bucket, a backfill of all history, and a second write path from now on',
          'The carrier key is skewed, so it needs time buckets, possibly sub-buckets, to avoid huge hot partitions',
          'If seconds of latency are acceptable, an analytical store fed by change data capture may be the cheaper answer in both models',
          'This is the deferred cost of query-first modelling, and it should have been part of the original decision',
        ],
        modelAnswer:
          'In the relational model it is a new index on carrier and event time. On a table of that size the build takes a long time and the index costs write throughput and space, but it is a mechanical, online operation. In the wide-column model the table is keyed by shipment, so this query would scan everything. I need a second table keyed by carrier plus a time bucket, a backfill of two years of history, and every new event written to both tables, which again raises the consistency question. Carriers are very unequal in size, so the big ones need narrower buckets or sub-buckets to avoid hot partitions. Before doing either I would ask how fresh and how fast the answer must be, because if seconds are acceptable, an analytical store fed from the change stream answers this and the next ten such requests. That is the trade I accepted with query-first modelling: new questions are paid for later.',
      },
    ],
    prerequisites: ['Relational indexing', 'Partition and sort keys', 'Transactional outbox'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 2, Data Models and Query Languages',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 6, Partitioning and Secondary Indexes',
      },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
