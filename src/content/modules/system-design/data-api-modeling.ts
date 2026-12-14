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
  {
    id: 'sysdesign-modeling-004',
    tags: ['data-modelling', 'key-design', 'access-patterns', 'hot-keys', 'search'],
    difficulty: 'foundational',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Fitting a key or structure to five access patterns',
    prompt:
      'Each access pattern on the left belongs to a different part of a social marketplace. Match each one with the data layout that serves it best at large scale. Two layouts are not used.',
    left: [
      { id: 'timeseries', text: 'Sensors in a warehouse send a reading every second; the main query is "readings of one sensor in the last 24 hours".' },
      { id: 'graph', text: 'Both "who follows account X" and "which accounts does X follow" must be answered quickly, for accounts with millions of followers.' },
      { id: 'counter', text: 'A viral listing receives about 5,000 likes per second, and its like count is displayed with a few seconds of delay at most.' },
      { id: 'leaderboard', text: 'Show the top 100 sellers by score, while scores change thousands of times per second.' },
      { id: 'fulltext', text: 'Buyers search listing titles and descriptions by words, with typo tolerance and relevance ranking.' },
    ],
    right: [
      { id: 'composite-range', text: 'A composite key of (sensor id, timestamp), so one sensor\'s recent readings are a single range scan' },
      { id: 'two-orientations', text: 'Store every follow edge twice, keyed by (follower, followee) and by (followee, follower)' },
      { id: 'sharded-counter', text: 'Split the count into N sub-counters updated at random and sum them when reading' },
      { id: 'sorted-structure', text: 'Keep scores in a structure ordered by score, such as a sorted set or an index on the score' },
      { id: 'inverted-index', text: 'An inverted index in a search engine, fed from the primary store by change events' },
      { id: 'single-row', text: 'One row per listing, updated with `UPDATE ... SET likes = likes + 1` for every like' },
      { id: 'embedded-array', text: 'Embed the full list of followers as an array inside each account document' },
    ],
    pairs: {
      timeseries: 'composite-range',
      graph: 'two-orientations',
      counter: 'sharded-counter',
      leaderboard: 'sorted-structure',
      fulltext: 'inverted-index',
    },
    explanation:
      'Data modelling at scale starts from the queries, not from the entities.\n\n- **Time series per sensor**: a key that starts with the sensor id and continues with the timestamp puts one sensor\'s readings next to each other in time order, so "last 24 hours" is one contiguous range read. A key that starts with the timestamp would scatter one sensor across the whole range and concentrate all current writes in one place.\n- **Follow graph in both directions**: an edge table with one index answers one direction cheaply. Writing each edge in both orientations (or keeping a second index) makes both lookups a key-prefix scan, at the cost of two writes per follow.\n- **Hot counter**: a single row updated 5,000 times per second serialises every update on one row lock or one partition. Splitting it into N sub-counters spreads the writes; reads sum N values, which is cheap, and the requirement allows a little delay.\n- **Leaderboard**: top-N by a constantly changing score needs a structure kept in score order, so the top 100 is a short read instead of a sort of all sellers.\n- **Full-text search**: tokenising, typo tolerance and relevance ranking are what an inverted index in a search engine is built for. It is a secondary, eventually consistent copy fed from the system of record.\n\nThe unused layouts are the tempting naive versions: the single counter row is the hot spot the sub-counters remove, and an embedded follower array grows without bound and must be rewritten on every follow.',
    productionImplications:
      'Each layout moves cost somewhere: double-written edges need both writes to succeed (or a repair job), sharded counters make reads slightly more expensive and the value approximate during updates, and a search index is always behind the primary store and must be rebuildable from it. When access patterns change, the layout has to change too, which is why it pays to list the main queries with their rates before choosing keys, and to monitor per-key load to discover the hot counter before users do.',
    misconceptions: [
      {
        claim: 'A normalised schema with the right indexes serves every access pattern at any scale.',
        correction:
          'Indexes help reads, but they do not remove hot-row contention, unbounded documents or full-text ranking. At scale the layout is chosen per access pattern, often with deliberate duplication.',
      },
      {
        claim: 'Storing the same relationship twice is always a modelling mistake.',
        correction:
          'Duplication is a deliberate trade: two writes to make two reads cheap. It is a mistake only when nothing keeps the copies consistent.',
      },
    ],
    modelAnswer:
      'I design keys from the queries. Sensor readings get a key of sensor id then timestamp, so one sensor\'s last day is a range scan. The follow graph is stored in both orientations so that followers and following are both prefix lookups. The viral like counter is split into sub-counters that I sum on read, because a single row would serialise five thousand updates a second. The leaderboard lives in something ordered by score, like a sorted set. And text search goes to a search engine with an inverted index, fed by change events from the main database.',
    followUps: [
      {
        prompt: 'How many sub-counters would you use for the viral listing, and what does the choice trade?',
        difficulty: 'intermediate',
        keyPoints: [
          'Enough that each sub-counter stays well under the safe update rate of one row or partition, for example 5,000 / 500 per second ≈ 10, rounded up with headroom',
          'More sub-counters mean cheaper writes but more values to sum per read',
          'Create sub-counters only for hot items, or grow them dynamically, so that ordinary listings keep one row',
        ],
      },
      {
        prompt: 'Writing a follow edge twice can leave the two copies inconsistent. How do you keep them in step?',
        difficulty: 'advanced',
        keyPoints: [
          'Write both in one transaction when they live in the same database',
          'Across partitions or stores, write one copy as the source of truth and derive the other asynchronously from change events',
          'Make the derived write idempotent and run a periodic repair job that compares the two',
        ],
      },
    ],
    prerequisites: ['Composite keys and range scans', 'Hot keys'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 3, Storage and Retrieval, and Chapter 6, Partitioning',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-modeling-005',
    tags: ['identifiers', 'uuid', 'uuidv7', 'primary-keys', 'offline-first', 'b-tree'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Identifiers for records created offline on mobile devices',
    prompt:
      'A field-service app lets technicians create work orders on their phones while offline; the phones sync later. Requirements:\n\n- The id must be **final from the moment of creation**, because photos and checklists created offline reference it.\n- Ids must be unique across all devices without coordination.\n- On the server, work orders go into a PostgreSQL table with a B-tree primary key. The table receives about **3,000 inserts per second** and is far larger than memory.\n\nWhich identifier scheme fits these requirements best?',
    options: [
      {
        id: 'uuidv7',
        text: 'A UUID version 7, generated on the device: a millisecond Unix timestamp in the high bits followed by random bits.',
        rationale:
          'Correct. It is generated without coordination, the 74 random bits make collisions negligible, and because the high bits are time, new keys land near the right-hand end of the B-tree, so inserts touch a small, cached set of pages.',
      },
      {
        id: 'uuidv4',
        text: 'A UUID version 4, generated on the device: 122 random bits, so every id is independent of every other.',
        rationale:
          'Wrong for this workload. It meets the uniqueness and offline requirements, but random keys are inserted all over the index. On a table larger than memory each insert tends to need a different leaf page, causing many random reads, page splits and a larger write-ahead log.',
      },
      {
        id: 'server-sequence',
        text: 'A `bigint` identity column assigned by the server at sync time; the device uses a temporary local id until then.',
        rationale:
          'Wrong. A sequence gives the best index locality, but the id is not known until the device syncs, which breaks the requirement that offline photos and checklists reference the final id. Remapping temporary ids is possible but error-prone.',
      },
      {
        id: 'timestamp',
        text: 'The creation time in milliseconds as a `bigint`, generated on the device and stored as the primary key.',
        rationale:
          'Wrong. Two devices creating a work order in the same millisecond collide, and at 3,000 inserts per second that happens constantly. Device clocks can also be wrong or move backwards.',
      },
      {
        id: 'content-hash',
        text: 'A SHA-256 hash of the work order\'s initial contents, so that the same work order always gets the same id.',
        rationale:
          'Wrong. Two different work orders with identical initial contents (same template, customer and time) get the same id, and the hash is random with respect to time, so it has the same index locality problem as UUID version 4.',
      },
    ],
    answer: 'uuidv7',
    explanation:
      'Three requirements pull in different directions: **coordination-free generation** (rules out a server sequence), **uniqueness** (rules out timestamps and content hashes) and **index locality** (penalises fully random keys).\n\nIn a B-tree, where a new key goes decides how expensive the insert is. Sequential keys always go to the right-most leaf, which stays in memory. Random keys go to a random leaf; once the index is larger than memory, many inserts need a page read first, pages split at random positions and stay half full, and with full-page writes after each checkpoint the write-ahead log grows too.\n\n**UUID version 7** (RFC 9562, 2024) puts a 48-bit Unix timestamp in milliseconds at the front and fills most of the rest with random bits. Ids created around the same time sort together, so inserts cluster at the recent end of the index, while the random part still makes collisions between devices negligible. The ordering is only approximate across devices with skewed clocks, which costs a little locality but no correctness.',
    productionImplications:
      'Switching from random UUIDs to time-ordered ones is one of the cheaper fixes for write amplification on large insert-heavy tables. Two cautions: the id now reveals its creation time, which may matter if ids are exposed to other customers, and a device with a badly wrong clock produces ids far from the others, which is harmless for uniqueness but should not be used as the order of business events. Store UUIDs in the native `uuid` type (16 bytes), not as text (36 characters or more).',
    misconceptions: [
      {
        claim: 'All UUIDs are random, so they all fragment B-tree indexes.',
        correction: 'Only version 4 is fully random. Version 7 is time-ordered by design so that it indexes almost as well as a sequence.',
      },
      {
        claim: 'A millisecond timestamp is unique enough to be an identifier.',
        correction: 'At thousands of creations per second across many devices, many ids share a millisecond. Uniqueness needs random or coordinated bits as well.',
      },
    ],
    modelAnswer:
      'The ids have to be created offline and be final, so a server sequence is out. A timestamp or a content hash is not unique enough. Between the two UUID versions I would choose version 7: it is generated on the device without coordination like version 4, but its first bits are a millisecond timestamp, so new rows go to the recent end of the primary key index instead of to random pages. On a table bigger than memory with thousands of inserts a second that is the difference between inserts that hit cached pages and inserts that read and split random pages.',
    followUps: [
      {
        prompt: 'The existing table already has a UUID version 4 primary key and a billion rows. What would you do?',
        difficulty: 'advanced',
        keyPoints: [
          'New rows can use version 7 immediately; both are valid UUIDs in the same column, and locality improves for new inserts',
          'Rewriting existing keys is rarely worth it because every foreign key and external reference would change',
          'Alternatively add a separate time-ordered column for clustering or range queries, or partition by time',
          'Measure first: buffer cache hit ratio, write-ahead log volume and index bloat',
        ],
      },
      {
        prompt: 'Work order ids appear in URLs that customers can see. What changes?',
        difficulty: 'advanced',
        keyPoints: [
          'Version 7 reveals the creation time, and sequential ids reveal volume and are guessable',
          'Ids must never be the access control: check authorization on every request',
          'If creation time is sensitive, expose a separate random public id and keep the ordered id internal',
        ],
      },
    ],
    prerequisites: ['B-tree indexes', 'UUID formats'],
    versions: [
      { tech: 'UUID', range: 'RFC 9562 (2024)', note: 'Defines version 7; it obsoletes RFC 4122.' },
      { tech: 'PostgreSQL', range: '18+', note: 'Built-in uuidv7() function; earlier versions need an extension or application-side generation.' },
      { tech: 'Python', range: '3.14+', note: 'uuid.uuid7() was added to the standard library.' },
    ],
    references: [
      { title: 'RFC 9562: Universally Unique IDentifiers (UUIDs)', url: 'https://www.rfc-editor.org/rfc/rfc9562', kind: 'spec', locator: 'Section 5.7, UUID Version 7' },
      { title: 'PostgreSQL 18 documentation: UUID Functions', url: 'https://www.postgresql.org/docs/18/functions-uuid.html', kind: 'official' },
    ],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-modeling-006',
    tags: ['data-modelling', 'constraints', 'double-booking', 'unique-index', 'money'],
    difficulty: 'intermediate',
    format: 'identify-bug',
    interaction: 'line-select',
    title: 'A seat reservation schema reviewed against its invariants',
    prompt:
      'A ticketing service for concerts stores reservations in PostgreSQL with the schema below. The requirements are:\n\n1. A seat can be held or sold to **at most one** customer per event, even when many requests for the same seat arrive at once.\n2. A cancelled reservation frees the seat for others.\n3. Prices are summed for settlement with the promoter and must be **exact**.\n\nSelect every line that prevents the schema from enforcing these requirements.',
    snippet: {
      language: 'sql',
      code: `CREATE TABLE seat_reservation (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_id     BIGINT NOT NULL REFERENCES event (id),
    seat_label   TEXT   NOT NULL,
    customer_id  BIGINT NOT NULL,
    price        REAL   NOT NULL,
    status       TEXT   NOT NULL CHECK (status IN ('HELD', 'CONFIRMED', 'CANCELLED')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX seat_reservation_event_seat ON seat_reservation (event_id, seat_label);`,
    },
    answer: [6, 11],
    lineNotes: {
      '2': 'A surrogate identity key is fine. Uniqueness of the seat is a separate business rule and needs its own constraint.',
      '7': 'A text column with a CHECK constraint is a valid way to restrict states. It does not cause any of the problems listed.',
      '8': 'timestamptz with a default is correct for creation time.',
    },
    explanation:
      '**Line 11** creates an ordinary index. It makes lookups by event and seat fast, but it allows any number of rows for the same seat. Requirement 1 is an invariant across rows, and under concurrency only the database can enforce it: two requests that both check "is the seat free?" and then insert will both succeed unless a unique constraint makes the second insert fail. Because requirement 2 says cancelled rows must not block the seat, the right fix is a **partial unique index**:\n\n```sql\nCREATE UNIQUE INDEX seat_reservation_active\n    ON seat_reservation (event_id, seat_label)\n    WHERE status <> \'CANCELLED\';\n```\n\nA second request for the same seat now gets a unique violation, which the service turns into "seat no longer available".\n\n**Line 6** stores the price as `REAL`, a 4-byte binary floating-point number with about 6 significant decimal digits. Values such as 49.99 cannot be represented exactly, and sums of thousands of them drift. Money belongs in `NUMERIC(12, 2)` (or an integer number of minor units) together with a currency column if more than one currency exists.',
    productionImplications:
      'Invariants enforced only in application code break under concurrency, retries and the second service that someone writes later; a unique constraint keeps holding no matter which code path writes. For high-demand on-sales, the unique index also turns a race into a cheap, immediate failure instead of an oversold seat discovered at the venue. Keep holds short-lived with an expiry and a job that cancels expired holds, otherwise abandoned holds block seats indefinitely. Floating-point money shows up as settlement differences of a few cents that take days of reconciliation to explain.',
    misconceptions: [
      {
        claim: 'An index on the columns is enough, because the service checks availability before inserting.',
        correction:
          'Check-then-insert is a race: two transactions can both see the seat as free. Only a unique constraint (or serialisable isolation with retries) makes the second insert fail.',
      },
      {
        claim: 'Floating point is fine for prices as long as values are rounded when displayed.',
        correction:
          'The stored values are already inexact, and errors accumulate in sums and comparisons. Use a decimal type or integer minor units.',
      },
    ],
    modelAnswer:
      'Two lines are wrong. The index on line 11 is not unique, so nothing stops two concurrent requests from both reserving the same seat; I would make it a partial unique index on event and seat where the status is not cancelled, so cancelled reservations free the seat. And line 6 stores money as REAL, a binary float, which cannot represent most prices exactly; I would use NUMERIC with two decimals or integer cents. The rest is fine: an identity surrogate key, a checked status column and a timestamp.',
    followUps: [
      {
        prompt: 'During an on-sale, 20,000 users try to hold seats in the same block within one second. What happens with the partial unique index, and is it enough?',
        difficulty: 'advanced',
        keyPoints: [
          'Each seat is won by exactly one insert; the losers get a unique violation quickly',
          'The database still handles every attempt, so admission control or a queue in front protects it',
          'Many concurrent inserts on the same keys wait on each other until the first commits, so keep the hold transaction short',
          'Offer the user alternatives instead of retrying the same seat',
        ],
      },
      {
        prompt: 'How do expired holds get released, and what can go wrong?',
        difficulty: 'advanced',
        keyPoints: [
          'Store an expiry time with the hold; a job sets expired holds to CANCELLED',
          'Confirmation must check that the hold is still active in the same transaction, otherwise a payment completes for a seat already released',
          'Treat a payment that completes after expiry as a case to resolve: confirm if the seat is still free, otherwise refund',
        ],
      },
    ],
    prerequisites: ['Unique constraints', 'Decimal versus floating-point types'],
    versions: [{ tech: 'PostgreSQL', range: '16 to 18', note: 'Partial unique indexes and NUMERIC behave the same across these versions.' }],
    references: [
      { title: 'PostgreSQL documentation: Partial Indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html', kind: 'official' },
      { title: 'PostgreSQL documentation: Numeric Types', url: 'https://www.postgresql.org/docs/current/datatype-numeric.html', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-modeling-007',
    tags: ['news-feed', 'fan-out', 'read-heavy', 'hot-keys', 'timeline'],
    difficulty: 'advanced',
    format: 'compare-approaches',
    interaction: 'single',
    title: 'Building home timelines when a few accounts have millions of followers',
    prompt:
      'A social app shows each user a home timeline: recent posts from the accounts they follow, newest first. Figures:\n\n- About **5,000 new posts per second** and **300,000 timeline reads per second** at peak.\n- The median account has 200 followers, but a few hundred accounts have between 1 and 30 million.\n- A user follows 300 accounts on average.\n- A new post should appear in followers\' timelines within a few seconds.\n\nWhich approach to building timelines fits best?',
    options: [
      {
        id: 'push-all',
        text: 'Fan-out on write for every account: when someone posts, append the post id to a cached timeline list of each of their followers.',
        rationale:
          'Wrong. It makes reads cheap, but one post by a 30-million-follower account means 30 million list writes. Those posts arrive late for most followers and starve the fan-out workers of capacity for everyone else.',
      },
      {
        id: 'pull-all',
        text: 'Fan-out on read for every account: when a timeline is requested, fetch recent posts of all followed accounts and merge them.',
        rationale:
          'Wrong. It makes posting cheap, but each of the 300,000 reads per second touches about 300 accounts, roughly 90 million lookups per second, mostly to produce the same result again and again.',
      },
      {
        id: 'hybrid',
        text: 'Push posts into followers\' cached timelines for ordinary accounts, but merge in posts from very large accounts when the timeline is read.',
        rationale:
          'Correct. Ordinary posts are pushed, which costs about 200 writes each and keeps reads cheap. Posts from the few huge accounts are pulled at read time, which adds a handful of lookups per read, and those lookups are themselves highly cacheable because millions of readers ask for the same posts.',
      },
      {
        id: 'global-index',
        text: 'Keep one table of all posts indexed by (author, time); answer each read with a query joining the user\'s follow list, and cache the result for 60 seconds.',
        rationale:
          'Wrong. This is fan-out on read with a short cache. Every cache miss is the expensive 300-account query, and a 60-second cache fails the requirement that new posts show up within seconds.',
      },
    ],
    answer: 'hybrid',
    explanation:
      'The choice is where to pay for the many-to-many relationship between authors and readers.\n\n- **Fan-out on write (push)**: the cost of a post is proportional to the author\'s follower count; reads are a single list lookup. Good while follower counts are small.\n- **Fan-out on read (pull)**: the cost of a read is proportional to the number of accounts the reader follows; posting is one write. Good when reads are rare compared with writes, which is the opposite of this workload.\n\nWith a 60:1 read-to-write ratio, push is the right default: 5,000 posts per second × about 200 followers is about a million list appends per second, spread over many keys. Push breaks down only for the long tail of huge accounts, where one post creates millions of writes. Treating those accounts differently, pulling their recent posts at read time and merging them into the pushed timeline, removes the worst case of each approach. The threshold is a tunable, for example accounts with more than about a million followers.\n\nThis is a common pattern in read-heavy systems: precompute for the common case, compute on demand for the skewed cases that make precomputation explode.',
    productionImplications:
      'The hybrid needs two code paths and a merge step, so test that ordering and deduplication are correct when an account crosses the threshold. Timeline caches hold only post ids and are trimmed to a few hundred entries; inactive users can be dropped from push entirely and rebuilt on their next visit, which saves a large share of writes. Watch fan-out queue lag as the key freshness metric, and give celebrity reads their own cache so that a viral post does not create a hot key in the timeline store.',
    misconceptions: [
      {
        claim: 'Precomputing timelines is always better for read-heavy systems.',
        correction:
          'Precomputation cost scales with follower count, which is extremely skewed. For the largest accounts it costs more than computing on read, so the right answer is per account, not global.',
      },
      {
        claim: 'Fan-out on read is too expensive to use anywhere at this scale.',
        correction:
          'It is too expensive as the only mechanism. For a few hundred very popular accounts, reading their recent posts is cheap and cache-friendly because so many users read the same data.',
      },
    ],
    modelAnswer:
      'The workload is read-heavy, about sixty reads per post, so by default I would precompute: fan out each post into followers\' cached timelines. That costs a couple of hundred writes per post and makes a read one lookup. The problem is the skew: one post from an account with thirty million followers is thirty million writes. So I would use a hybrid: accounts above a follower threshold are not fanned out; their recent posts are fetched and merged when a timeline is read, which is cheap because those posts are hot in cache. That keeps freshness within seconds and avoids both the write explosion and the cost of pulling three hundred accounts per read.',
    followUps: [
      {
        prompt: 'Roughly how many timeline writes per second does push create, and how would you reduce it without changing the user experience?',
        difficulty: 'advanced',
        keyPoints: [
          'About 5,000 × 200 = 1 million list appends per second at the median, more with the mean follower count',
          'Skip inactive followers and rebuild their timeline when they return',
          'Store only post ids and cap each list at a few hundred entries',
          'Batch appends per timeline shard in the fan-out workers',
        ],
      },
      {
        prompt: 'An account crosses the celebrity threshold. What breaks if you are not careful, and how do you handle the transition?',
        difficulty: 'expert',
        keyPoints: [
          'Posts already pushed remain in followers\' timelines; new posts are pulled, so the merge must deduplicate by post id',
          'Use hysteresis (different thresholds up and down) so accounts near the limit do not flip back and forth',
          'Decide per post at publish time and record the decision, so readers know where to look',
          'Deleting or editing a post must work on both paths',
        ],
      },
    ],
    prerequisites: ['Read-heavy versus write-heavy workloads', 'Caching', 'Skewed distributions'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Describing Load (the home timeline example)',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-modeling-008',
    tags: ['read-your-writes', 'replication-lag', 'read-replicas', 'consistency', 'api-design'],
    difficulty: 'expert',
    format: 'single-choice',
    interaction: 'single',
    title: 'Seeing your own order straight after creating it',
    prompt:
      'An orders API writes to a PostgreSQL primary and serves `GET` requests from asynchronous streaming replicas. Replication lag is usually under 100 ms, but during nightly batch jobs it reaches **30 seconds**. Mobile users sometimes create an order, get `201 Created`, and then see `404` on `GET /orders/{id}` or an order list without the new order.\n\nRequirements: a user must always see their own writes; data written by others may be up to a minute stale; ordinary writes must **not** wait for the replicas.\n\nWhich approach meets all three requirements?',
    options: [
      {
        id: 'lsn-token',
        text: 'After a write, return the primary\'s WAL position as a token; a replica serves that client\'s reads once it has replayed it, else the primary does.',
        rationale:
          'Correct. A replica serves a read only once it has replayed the token\'s position. The token states exactly how far a replica must be to include the user\'s writes. A replica compares it with `pg_last_wal_replay_lsn()`; when it is behind, the read goes to the primary or waits briefly. It works for any lag, covers lists as well as single orders, and costs nothing on the write path.',
      },
      {
        id: 'sticky-window',
        text: 'For 5 seconds after a user writes anything, route all of that user\'s reads to the primary; after that, use the replicas again as normal.',
        rationale:
          'Wrong. It is a common approximation, but it guarantees read-your-writes only while lag stays below the window. With lag of up to 30 seconds during batch jobs, a read 6 seconds after the write can still miss it.',
      },
      {
        id: 'remote-apply',
        text: 'Make every replica a synchronous standby and set `synchronous_commit = remote_apply`, so a commit returns only once all replicas have applied it.',
        rationale:
          'Wrong. It does guarantee that replicas show committed data, but it makes every write wait for every replica, which the requirements exclude, and a slow or failed replica then stalls all writes.',
      },
      {
        id: 'client-retry',
        text: 'Have the mobile app retry a `GET` that returns 404 with exponential backoff for up to a minute, and refresh lists after each write.',
        rationale:
          'Wrong. It hides some symptoms but guarantees nothing: a list can be stale without any error to trigger a retry, a 404 may be genuine, and the user still sees missing data while the client retries.',
      },
    ],
    answer: 'lsn-token',
    explanation:
      '**Read-your-writes** is a session guarantee: a client must observe its own earlier writes, while other clients may see older data. It does not require the whole system to be strongly consistent, only that each read is served by a copy that is at least as new as that client\'s last write.\n\nThe precise way to say "at least as new" in PostgreSQL is a WAL position (LSN). After the write commits, the service reads the primary\'s current WAL position, which is at or beyond the commit, and returns it to the client, for example in a response header or in the session. On later reads, the routing layer checks whether a replica\'s `pg_last_wal_replay_lsn()` has reached the token. If yes, the replica is fresh enough for this user; if not, the read goes to the primary, or waits a short time for the replica to catch up.\n\nWhy the alternatives fall short:\n\n- A **fixed time window** works only while lag is shorter than the window. It is a probability, not a guarantee, and here lag is known to reach 30 seconds.\n- **Synchronous replication with `remote_apply`** gives the guarantee to everyone by slowing every write, the opposite of the requirement.\n- **Client retries** treat a correctness property as an error to recover from, and cannot detect a stale list at all.',
    productionImplications:
      'The token is per session, so a user who writes on the phone and reads on a laptop is not covered; storing the last write position per user on the server, for example in a fast shared store, extends the guarantee across devices. Track how often reads fall back to the primary: during batch jobs it can move a large share of read traffic to the primary, which must be sized for it, or the batch jobs need throttling. The same approach works with other databases that expose a replication position, and some managed databases and proxies provide it as a built-in feature.',
    misconceptions: [
      {
        claim: 'Reading your own writes requires synchronous replication.',
        correction:
          'Synchronous replication gives it to everyone at the cost of write latency. Read-your-writes only needs each read routed to a copy that has caught up with that client\'s last write, which a replication position can express.',
      },
      {
        claim: 'Routing to the primary for a few seconds after a write is equivalent.',
        correction: 'It is only correct when lag is shorter than the window. Lag is unbounded in principle and large in practice during bulk work.',
      },
    ],
    modelAnswer:
      'The requirement is read-your-writes, a per-session guarantee, so I do not need to make every write synchronous. After a write I would return the primary\'s WAL position as a token, in a header or in the session. When that user reads, the router compares the token with the replica\'s replayed position; if the replica has caught up, it serves the read, otherwise the read goes to the primary or waits briefly. That holds for any amount of lag, it covers lists as well as single orders, and the write path is unchanged. A fixed five-second stickiness is a decent approximation, but with thirty seconds of lag at night it would still show missing orders.',
    followUps: [
      {
        prompt: 'The same user creates an order on the phone and opens the web app on a laptop a second later. How do you extend the guarantee?',
        difficulty: 'expert',
        keyPoints: [
          'A token held by one client does not reach another device',
          'Store the last write position per user on the server, for example in Redis with a short expiry, and look it up on each read',
          'Or route a user\'s reads to the primary while their recorded position is ahead of the replicas',
          'Measure the extra lookup latency and the share of reads that fall back to the primary',
        ],
        modelAnswer:
          'The token lives in one client, so the laptop does not have it. I would store the last write position per user on the server side, in a small shared store with an expiry of a few minutes, written after every commit. The read path then looks it up by user id and applies the same check. If that lookup fails, the safe fallback is the primary. I would watch the fallback rate, because during batch windows it decides how much read load the primary has to carry.',
      },
    ],
    prerequisites: ['Asynchronous replication', 'Session consistency guarantees', 'PostgreSQL WAL'],
    versions: [{ tech: 'PostgreSQL', range: '16 to 18', note: 'pg_current_wal_lsn() on the primary and pg_last_wal_replay_lsn() on standbys; remote_apply is a synchronous_commit level.' }],
    references: [
      { title: 'PostgreSQL documentation: System Administration Functions (WAL and recovery information)', url: 'https://www.postgresql.org/docs/current/functions-admin.html', kind: 'official' },
      { title: 'PostgreSQL documentation: synchronous_commit', url: 'https://www.postgresql.org/docs/current/runtime-config-wal.html', kind: 'official' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Problems with Replication Lag: Reading Your Own Writes' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-modeling-009',
    tags: ['functions', 'injective', 'sharding', 'hash-function', 'discrete-math'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'What kind of mapping a shard rule is',
    prompt:
      'An orders service routes each request to one of 16 database shards with `shard = hash(customerId) mod 16`. The system has about 40 million distinct customer ids.\n\nWhich statement describes this mapping from customer ids to shards correctly?',
    options: [
      {
        id: 'function-not-injective',
        text: 'It is a function, because every id gets exactly one shard, but it is not one-to-one: with far more ids than shards, many ids must share a shard.',
        rationale:
          'Correct. A function gives each input exactly one output. It is injective (one-to-one) only if different inputs always give different outputs, which is impossible when 40 million ids map into 16 values (the pigeonhole principle).',
      },
      {
        id: 'not-function',
        text: 'It is not a function, because several customers are mapped to the same shard.',
        rationale:
          'Sharing an output is allowed. What a function forbids is one input with two outputs. A deterministic rule gives each id one shard.',
      },
      {
        id: 'one-to-one',
        text: 'It is one-to-one, because the hash is deterministic: the same id always gives the same shard, so different ids give different shards.',
        rationale:
          'Determinism makes it a function, not an injection. Different ids can, and by counting must, give the same shard.',
      },
      {
        id: 'needs-injective',
        text: 'It is a function only if it is one-to-one; otherwise a request could not be routed back from the shard to its customer.',
        rationale:
          'Being a function does not depend on being invertible. Routing goes from id to shard; recovering the id from a shard was never required.',
      },
      {
        id: 'injective-no-collisions',
        text: 'It is one-to-one provided the underlying hash function has no collisions on the 40 million ids.',
        rationale:
          'The reduction `mod 16` collapses the hash values to 16 outputs after hashing. A perfect hash would still send 40 million ids to 16 shards.',
      },
    ],
    answer: 'function-not-injective',
    explanation:
      'A relation is a set of pairs. A **function** is a relation in which every input appears in exactly one pair, so every customer id has exactly one shard. It is **injective** (one-to-one) when no two inputs share an output, and **surjective** (onto) when every output is used by some input. With 40 million inputs and 16 outputs, injectivity is impossible by counting: some shards must receive many ids. Surjectivity is likely in practice, since with this many ids it is practically certain every shard receives some.\n\nThe same reasoning explains why a hash table has collisions and why a shard cannot be mapped back to a single customer.',
    productionImplications:
      'Any reduction into a smaller range is many-to-one, so uniqueness must come from somewhere else: a unique key in the table, not the shard rule. The counting argument also tells you that a hash of a long identifier cannot be an identifier, and that capacity planning must consider how evenly the function spreads inputs.',
    misconceptions: [
      {
        claim: 'If two inputs give the same output, the rule is not a function.',
        correction: 'A function may send many inputs to one output. It may not send one input to two outputs.',
      },
      {
        claim: 'A hash with a good spread is one-to-one on the data it sees.',
        correction: 'A good spread means the outputs are evenly used, not distinct. Distinct outputs for n inputs need at least n possible outputs.',
      },
    ],
    modelAnswer:
      'It is a function because each customer id has exactly one shard. It cannot be one-to-one, because there are forty million ids and only sixteen shards, so by counting many ids share a shard. It is almost certainly onto, since every shard will receive some customers. So uniqueness of customers has to come from a key, not from the shard.',
    followUps: [
      {
        prompt: 'Why does it follow that a hash table must handle collisions even with a perfect hash function?',
        difficulty: 'intermediate',
        keyPoints: [
          'The table has fewer buckets than there are possible keys, so the reduction to a bucket index is many-to-one',
          'A collision is two keys with the same bucket, not necessarily the same hash value',
        ],
      },
    ],
    prerequisites: ['Sets', 'Hash functions'],
    versions: [],
    references: [
      {
        title: 'Injective function: distinct inputs give distinct outputs, so the codomain cannot be smaller than the domain',
        url: 'https://en.wikipedia.org/wiki/Injective_function',
        kind: 'article',
      },
      {
        title: 'Java SE 17 API: Object.hashCode (equal objects must have equal hash codes; unequal objects may share one)',
        url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Object.html#hashCode()',
        kind: 'official',
      },
    ],
    hints: ['Compare the number of possible inputs with the number of possible outputs.'],
    estimatedSeconds: 75,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: 'f8d6a94a13fd90cf',
      limitations:
        'Key and distractors checked by the definitions of function, injective and surjective and the pigeonhole counting (40 million ids into 16 shards). Not verified: the two references (Wikipedia injective function, Object.hashCode Javadoc) were not fetched.',
    },
  },
  {
    id: 'sysdesign-modeling-010',
    tags: ['induction', 'proof', 'base-case', 'doubling', 'discrete-math'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Which argument proves the formula for every size',
    prompt:
      'A buffer doubles its capacity whenever it is full. After k doublings the copies made so far total 1 + 2 + 4 + ... + 2^(k-1) elements. A teammate wants to confirm that this always equals 2^k - 1 for every k >= 1 before using it in a capacity estimate.\n\nWhich argument is a complete proof?',
    options: [
      {
        id: 'base-and-step',
        text: 'Base case: for k = 1 the sum is 1, which is 2^1 - 1. Step: assume the sum for k equals 2^k - 1; then the sum for k + 1 is (2^k - 1) + 2^k = 2^(k+1) - 1.',
        rationale:
          'Correct. The base case anchors the claim, and the step shows that if it holds for k it holds for k + 1. Together they cover k = 1, then 2, then 3, and so on.',
      },
      {
        id: 'many-examples',
        text: 'Run a script for k = 1 to 30 and compare both sides; every case matches, so the formula holds for every k.',
        rationale:
          'Checking cases is evidence, not proof: it says nothing about k = 31. Induction covers all k with two finite arguments.',
      },
      {
        id: 'step-only',
        text: 'Assume the sum for k equals 2^k - 1 and add the next term 2^k to get 2^(k+1) - 1. No base case is needed, because the step works for every k.',
        rationale:
          'The step alone proves nothing. The same style of step "proves" the false claim that the sum equals 2^k: assuming 2^k and adding 2^k gives 2^(k+1). The base case (1 versus 2) is what rejects it.',
      },
      {
        id: 'backwards',
        text: 'Base case: k = 1 holds. Then assume the formula for k + 1 and subtract the last term 2^k to obtain 2^k - 1, which is the formula for k.',
        rationale:
          'This assumes the claim for the larger case in order to prove the smaller one. Induction goes from k to k + 1, using only what is already established.',
      },
      {
        id: 'pattern',
        text: 'Base case: k = 1 holds. The pattern clearly continues, because every term is double the previous one.',
        rationale:
          'Describing a pattern is not a step. The proof needs the explicit implication from k to k + 1, here that adding 2^k to 2^k - 1 gives 2^(k+1) - 1.',
      },
    ],
    answer: 'base-and-step',
    explanation:
      '**Proof by induction** shows that a statement P(k) holds for all k from a starting value. It needs two parts. The base case proves P at the start. The inductive step proves that if P(k) holds (the inductive hypothesis) then P(k + 1) holds. Because the base case is true and every case implies the next one, all cases are true.\n\nHere P(k) is "1 + 2 + ... + 2^(k-1) = 2^k - 1". For k = 1 both sides are 1. If the sum for k is 2^k - 1, adding the next term 2^k gives 2^(k+1) - 1. That is the identity behind the total copy cost of a doubling buffer: about twice the final size.',
    productionImplications:
      'Induction is the argument behind loop invariants and recursion: a loop body that preserves a property is the inductive step, and the state before the loop is the base case. Knowing the structure helps you review "it works for all inputs" claims, which are often only a few examples checked.',
    misconceptions: [
      {
        claim: 'If the step from k to k + 1 is valid, the formula is proved.',
        correction: 'A valid step needs a true base case. Without one, the step also "proves" false claims, because a chain of implications starting from nothing proves nothing.',
      },
      {
        claim: 'Testing many cases by machine is as good as a proof for integers.',
        correction: 'Finitely many checks leave infinitely many cases open. Induction closes them with a finite argument.',
      },
    ],
    modelAnswer:
      'Induction needs a base case and a step. The base case is k equals one: the sum is one, and two to the one minus one is one. For the step I assume the sum up to two to the k minus one equals two to the k minus one, add two to the k, and get two to the k plus one minus one. A step alone is not enough, since the same kind of step would prove that the sum equals two to the k, which the base case refutes.',
    followUps: [
      {
        prompt: 'How is a loop invariant related to induction?',
        difficulty: 'intermediate',
        keyPoints: [
          'Initialization is the base case: the property holds before the first iteration',
          'Maintenance is the inductive step: if it holds before an iteration, it holds after',
          'Termination uses the invariant together with the exit condition to conclude the result',
        ],
      },
    ],
    prerequisites: ['Sums and powers of two', 'Implication'],
    versions: [],
    references: [
      {
        title: 'Mathematical induction (base case, inductive step, strong induction)',
        url: 'https://en.wikipedia.org/wiki/Mathematical_induction',
        kind: 'article',
      },
    ],
    hints: ['A proof by induction has two parts. Which one would reject the false claim that the sum equals 2^k?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'reasoning',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: 'a427f68b363aaecb',
      limitations:
        "Key and distractors checked by working the proof: base case, step, and the base-case-less step that also 'proves' sum = 2^k. The identity was also run in Python 3.11 for k below 200. Not verified: the Wikipedia induction reference was not fetched.",
    },
  },
  {
    id: 'sysdesign-modeling-011',
    tags: ['graph', 'dag', 'tree', 'degree', 'dependencies', 'discrete-math'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Reading a service call graph',
    prompt:
      'The exhibit lists which service calls which. Model it as a directed graph with an edge from caller to callee.\n\nSelect **all** statements that are true.',
    exhibits: [
      {
        id: 'calls',
        kind: 'table',
        title: 'Calls between six services',
        columns: ['Caller', 'Callee'],
        rows: [
          ['gateway', 'orders'],
          ['gateway', 'payments'],
          ['orders', 'inventory'],
          ['orders', 'payments'],
          ['orders', 'notifications'],
          ['payments', 'ledger'],
        ],
      },
    ],
    options: [
      {
        id: 'degrees',
        text: '`orders` has out-degree 3 and `payments` has in-degree 2.',
        rationale:
          'Correct. `orders` has three outgoing edges (inventory, payments, notifications). `payments` receives edges from gateway and orders.',
      },
      {
        id: 'not-a-tree',
        text: 'Ignoring directions the graph is connected but has 6 edges on 6 vertices, so it contains a cycle and is not a tree, even though it has no directed cycle.',
        rationale:
          'Correct. A tree on n vertices has n - 1 edges. Here gateway, orders and payments form a cycle if directions are ignored. A directed acyclic graph (DAG) may still have undirected cycles.',
      },
      {
        id: 'new-cycle',
        text: 'Adding a call from `ledger` to `gateway` would create a directed cycle.',
        rationale:
          'Correct. gateway to payments to ledger to gateway returns to the start, and no valid start-up order could then exist.',
      },
      {
        id: 'tree-claim',
        text: 'The graph is a tree, because no service can reach itself by following calls.',
        rationale:
          'That shows it has no directed cycle (it is a DAG), which is weaker than being a tree. A tree has no cycles when directions are ignored, and exactly n - 1 edges.',
      },
      {
        id: 'unique-order',
        text: 'There is exactly one valid order in which to start the services so that each starts after the services it calls, because the graph is connected.',
        rationale:
          'Connectivity does not make the order unique. `inventory`, `notifications` and `payments` have no order between them, so several orders are valid (12 in all).',
      },
      {
        id: 'in-degree-three',
        text: '`payments` has in-degree 3, because gateway, orders and ledger are all connected to it.',
        rationale:
          'The edge between payments and ledger leaves payments (payments calls ledger), so it counts toward out-degree. In-degree counts incoming edges only: gateway and orders.',
      },
    ],
    answer: ['degrees', 'not-a-tree', 'new-cycle'],
    explanation:
      'A **graph** is a set of vertices and edges. Edges can be directed or undirected. The **degree** of a vertex counts its edges, split into in-degree and out-degree for directed graphs. A **cycle** is a path that returns to its start. A **tree** is a connected graph without cycles, and a connected graph with n vertices is a tree exactly when it has n - 1 edges. A **DAG** is a directed graph without directed cycles; many dependencies form a DAG, and its vertices can be put in an order where every edge points forward (a topological order), usually in many ways.\n\nThe valid orders and the path counts were computed with Python 3.11 (`graphlib` and a brute-force check of all permutations).',
    productionImplications:
      'Service dependencies, build and deployment ordering, schema migrations and workflow steps are graphs. Checking for a cycle before executing a plan, and treating "no cycle" as different from "a tree", avoids both impossible plans and wrongly assuming a unique order.',
    misconceptions: [
      {
        claim: 'A graph with no directed cycle is a tree.',
        correction: 'A DAG can have several paths between two vertices and cycles when directions are ignored; a tree has neither.',
      },
      {
        claim: 'A dependency graph defines one correct order.',
        correction: 'It defines only that each service comes after its dependencies. Unrelated services can come in any relative order.',
      },
    ],
    modelAnswer:
      'I read it as a directed graph. Orders has three outgoing edges, so out-degree three, and payments is called by gateway and orders, so in-degree two. It has six vertices and six edges, so ignoring directions it has a cycle and is not a tree, but it has no directed cycle, so it is a DAG. Adding ledger calling gateway would close a directed cycle. And the start-up order is not unique, since inventory, notifications and payments are independent.',
    followUps: [
      {
        prompt: 'How would you start all six services as fast as possible, and what would you do if the manifest had a cycle?',
        difficulty: 'intermediate',
        keyPoints: [
          'Topological order in waves: start every service whose dependencies are all running, in parallel',
          'Callees first: inventory, notifications and ledger; then payments; then orders; then gateway',
          'A cycle means no wave can start; report the services on the cycle',
        ],
      },
    ],
    prerequisites: ['Sets of pairs', 'Paths and cycles'],
    versions: [],
    references: [
      {
        title: 'Python library: graphlib, topological ordering (a complete order exists if and only if the graph is a DAG)',
        url: 'https://docs.python.org/3.11/library/graphlib.html',
        kind: 'official',
      },
      {
        title: 'Tree (graph theory): connected and acyclic, n - 1 edges',
        url: 'https://en.wikipedia.org/wiki/Tree_(graph_theory)',
        kind: 'article',
      },
    ],
    hints: ['Count vertices and edges, and remember that in-degree counts only incoming edges.'],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: '94211b98c94675dd',
      limitations:
        'Degrees, 6 vertices and 6 edges, the cycle after adding ledger to gateway and the 12 valid start orders run in Python 3.11 (graphlib, brute-force permutations). Not verified: the Wikipedia tree reference was not fetched; the graphlib claim was checked against the fetched docs.',
    },
  },
  {
    id: 'sysdesign-modeling-012',
    tags: [
      'storage-selection',
      'search-index',
      'system-of-record',
      'derived-data',
    ],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Where the search index belongs',
    prompt: 'A fictional recipe-sharing site, Pantry Notes, stores recipes in PostgreSQL. Users now want full-text search with typo tolerance and relevance ranking across 30 million recipes, and the team adds a search engine. Which arrangement is sound?',
    options: [
      {
        id: 'derived',
        text: 'PostgreSQL stays the system of record; changes reach the search engine by change data capture, and the index can be rebuilt from PostgreSQL.',
        rationale: 'Correct. The index is derived data: fed asynchronously, allowed to lag a little, and rebuildable from the source of truth when its mapping changes or it is lost.',
      },
      {
        id: 'dual-write',
        text: 'The application writes each recipe to PostgreSQL and then to the search engine in the same request, so both are always in step.',
        rationale: 'Two writes without a shared transaction diverge when the second fails or the process crashes between them, and concurrent updates can arrive in different orders. "Always in step" is not achieved.',
      },
      {
        id: 'search-only',
        text: 'Move recipes into the search engine entirely, since it can store whole documents, and drop them from PostgreSQL.',
        rationale: 'A search engine lacks constraints and multi-document transactions and refreshes in near real time; making it the only copy ties the data\'s durability to an index you will need to rebuild and remap, with no independent source to check it against.',
      },
      {
        id: 'like',
        text: 'Avoid the second store: use `LIKE \'%term%\'` queries with a B-tree index on the title, which PostgreSQL already supports.',
        rationale: 'A leading wildcard cannot use a B-tree index, and `LIKE` gives neither typo tolerance nor ranking. PostgreSQL\'s own full-text search, or the pg_trgm extension for fuzzy matching, could be a reasonable middle step, but not this.',
      },
    ],
    answer: 'derived',
    explanation: 'Adding a store for a new access pattern is often right; the important decision is which store is the **system of record**. The search engine serves the new pattern (ranked, typo-tolerant text search) but is fed from PostgreSQL and can be rebuilt from it. Feeding it through change data capture or an outbox avoids the lost and reordered updates of dual writes. Because the index lags by seconds, reads that must reflect the user\'s own latest save go to PostgreSQL.',
    productionImplications: 'Plan the rebuild from day one: mapping changes, analyser changes and corruption all mean reindexing. A full reindex of 30 million documents can take hours, so build a new index alongside the old one and switch an alias.',
    misconceptions: [
      {
        claim: 'Writing to both stores in the same request keeps them consistent.',
        correction: 'Without a shared transaction, a failure or crash between the writes leaves them different, with nothing to repair it.',
      },
    ],
    modelAnswer: 'Keep PostgreSQL as the system of record and treat the search index as derived data: fed by change data capture or an outbox, rebuildable from PostgreSQL, and allowed to lag, with reads that must be current served from PostgreSQL.',
    followUps: [
      {
        prompt: 'The team must change how recipe titles are analysed, which requires reindexing all 30 million recipes. How do they do it without downtime?',
        difficulty: 'intermediate',
        keyPoints: [
          'Build a new index alongside the old one from the system of record',
          'Keep feeding changes to both, or replay changes since the rebuild started',
          'Switch an alias to the new index once it is complete and checked',
          'Keep the old index until the new one has served traffic for a while',
        ],
      },
    ],
    prerequisites: [
      'Database indexes',
      'Transactional outbox',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Part III introduction (systems of record and derived data) and Chapter 11 (keeping systems in sync)',
      },
      {
        title: 'PostgreSQL documentation: Full Text Search',
        url: 'https://www.postgresql.org/docs/current/textsearch.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 120,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: '013a7a0a10b1645b',
      limitations:
        "Part 7A. Second-model review, three rounds; PostgreSQL (B-tree and LIKE, full-text search, GiST), PostGIS, S3 consistency, search-engine reindexing and DDIA (1st edition) checked from model knowledge, not fetched. Arithmetic recomputed. Findings applied, the last verbatim. Store fit and when to add a store are judgement. No human review.",
    },
  },
  {
    id: 'sysdesign-modeling-013',
    tags: [
      'storage-selection',
      'object-storage',
      'geospatial',
      'search-index',
      'time-series',
      'derived-data',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Storage for an Earth-observation image catalogue',
    prompt: 'Northfell Imaging, a fictional operator of three Earth-observation satellites, needs storage for its image archive and catalogue:\n\n- About 2,000 new scenes a day. Each scene is a set of image files totalling about 1.5 GB, plus about 4 KB of metadata: footprint polygon, acquisition time, satellite, cloud cover, processing level.\n- Customers search the catalogue by area (a polygon or bounding box), time range, cloud cover below a threshold and satellite: about 20 searches per second at peak. Results list matching scenes with thumbnails.\n- Customers download whole scenes; downloads total about 30 TB a month.\n- A reprocessing campaign sometimes regenerates all scenes of a period with a new algorithm, producing new processing levels for old scenes.\n- The catalogue must never list a scene whose files are missing.\n\nChoose the stores for files, metadata and search. Justify each by an access pattern, say which is the system of record, how the stores are kept consistent, and what you would not add.',
    rubric: [
      {
        id: 'objects',
        text: 'Puts the image files in object storage, with metadata outside it, because files are large, immutable and read whole',
        weight: 3,
        level: 'must',
      },
      {
        id: 'record',
        text: 'Names one system of record for scene metadata, for example a relational database with a spatial extension, and treats any search index as derived and rebuildable',
        weight: 3,
        level: 'must',
      },
      {
        id: 'spatial',
        text: 'Supports the main search with spatial and time indexes (for example a GiST index on the footprint and a B-tree on time), and checks whether this alone meets 20 searches per second before adding a search engine',
        weight: 3,
        level: 'must',
      },
      {
        id: 'ordering',
        text: 'Orders writes so the catalogue never lists missing files: upload and verify files first, then insert or publish the catalogue row; deletes in the reverse order; sweeps orphans only after a grace period',
        weight: 3,
        level: 'must',
      },
      {
        id: 'volume',
        text: 'Uses the numbers: about 3 TB of new files a day and about 1 PB a year dominate cost, while metadata is about 8 MB a day and small',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'reprocessing',
        text: 'Handles reprocessing as new versions or processing levels of a scene under new object keys, written alongside the old ones and switched in the catalogue, not as overwrites',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'not-add',
        text: 'Names what not to add and why, for example a separate time-series or document database, or a search engine before measurements show the need',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Stores image files as blobs in the relational database',
      'Makes a search engine the only home of scene metadata',
      'Publishes catalogue rows before the files exist',
      'Adds a store per data type without an access pattern that needs it',
    ],
    explanation: '**Files.** Scenes are large, written once and read whole: object storage fits, at the lowest cost per byte, with lifecycle rules for colder tiers; use an instant-retrieval tier, or record availability in the catalogue, because archive tiers can need hours to restore. At about 3 TB a day (2,000 × 1.5 GB), files are the cost driver: roughly 1 PB a year. Downloads of about 30 TB a month (about 1 TB a day, roughly 100 Mbit/s on average) are served straight from object storage through time-limited signed links or a CDN, never through the database; thumbnails are small objects there too.\n\n**Metadata.** About 4 KB per scene is about 8 MB a day and about 3 GB a year: small. A relational database with a spatial extension (for example PostgreSQL with PostGIS) can index footprints with GiST and time with a B-tree. Twenty searches per second over a few million rows (after some years, more with reprocessing) should be within reach if queries are selective and results are paginated; confirm with a load test using realistic polygons (a multicolumn GiST index with btree_gist is an option). It is the system of record for the catalogue. A dedicated search engine is added only if measurements show the need, and then as derived data fed from the database.\n\n**Consistency between stores.** There is no transaction across object storage and the database, so order the writes: upload and verify the files, then insert the catalogue row (or flip it to published). A crash in between leaves unreferenced files, never a row without files; a periodic sweep removes them once they are older than a grace period longer than any ingestion, so it cannot race an upload in progress. Objects get new, never-reused keys, so a published row is never pointed at overwritten data. Deletion runs the other way: unpublish first, delete files after a grace period.\n\n**Reprocessing.** New processing levels are new objects and new rows (or versions), published when complete, so customers never see a half-reprocessed period.',
    productionImplications: 'Storage choices are cheapest to get right before data accumulates. The usual mistakes are a search engine as the only catalogue, which then has no independent record to rebuild or verify from, and files in the database, which make backups and replicas carry petabytes they do not need.',
    misconceptions: [
      {
        claim: 'Each kind of data needs its own specialised database.',
        correction: 'Each additional store is another system to operate, secure, back up and keep consistent. Add one only for an access pattern the existing stores cannot meet.',
      },
    ],
    modelAnswer: 'Image files go to object storage: they are large, immutable and read whole, and at about 3 TB a day (some 1 PB a year) they dominate cost, so lifecycle rules move old scenes to colder, instant-retrieval tiers. Scene metadata, about 8 MB a day, goes to PostgreSQL with PostGIS, which is the system of record: a GiST index on the footprint, a B-tree on acquisition time, and filters on cloud cover and satellite. Twenty searches a second should be within reach when queries are selective and paginated, which I would confirm with a load test using realistic polygons, so I would not add a search engine until measurements show a need, and then only as an index fed from the database through change data capture and rebuildable from it.\n\nTo keep the catalogue honest, ingestion uploads the files under new keys, verifies their checksums, and only then inserts the catalogue row as published; a crash in between leaves orphaned files that a daily sweep removes after a grace period, never a row without files. Deletion runs in reverse, with files removed after a grace period. Downloads go straight from object storage through signed links, and old scenes stay in an instant-retrieval tier. Reprocessing writes new objects and rows for a new processing level and publishes them when the period is complete, rather than overwriting. I would not add a time-series or document database: no access pattern here needs one, and each extra store is another thing to back up, secure and keep consistent.',
    followUps: [
      {
        prompt: 'Search traffic grows to 500 requests per second and customers ask for free-text search over scene descriptions. What changes?',
        difficulty: 'advanced',
        keyPoints: [
          'Measure first: read replicas may carry the spatial queries',
          'A search engine with geo and text support becomes justified, as derived data',
          'Feed it by change data capture or an outbox; rebuild it from the database',
          'PostgreSQL full-text search with a GIN index may suffice first',
          'Reads that must be exact, such as a scene\'s availability before download, stay on the database',
        ],
        modelAnswer: 'I would first measure whether read replicas of the database carry the spatial and time queries. For free-text search over descriptions, PostgreSQL full-text search with a GIN index may suffice first; a search engine with geo and text support is justified when typo tolerance, relevance tuning or load exceed it. It is derived data: fed from the database by change data capture, rebuildable from it, allowed to lag by seconds, while exact reads such as a scene\'s availability before download stay on the database.',
      },
    ],
    prerequisites: [
      'Database indexes',
      'Object storage basics',
      'Transactional outbox',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapters 2 and 3: data models and storage engines',
      },
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Part III introduction (systems of record and derived data) and Chapter 11 (keeping systems in sync)',
      },
      {
        title: 'PostgreSQL documentation: GiST indexes',
        url: 'https://www.postgresql.org/docs/current/gist.html',
        kind: 'official',
      },
      {
        title: 'PostGIS manual: building indexes',
        url: 'https://postgis.net/docs/using_postgis_dbmanagement.html#build-indexes',
        kind: 'official',
      },
    ],
    estimatedSeconds: 1200,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '9633433e7fd30330',
      limitations:
        "Part 7A. Second-model review, three rounds; PostgreSQL (B-tree and LIKE, full-text search, GiST), PostGIS, S3 consistency, search-engine reindexing and DDIA (1st edition) checked from model knowledge, not fetched. Arithmetic recomputed. Findings applied, the last verbatim. Store fit and when to add a store are judgement. No human review.",
    },
  },
  {
    id: 'sysdesign-modeling-014',
    tags: [
      'storage-selection',
      'data-stores',
      'access-patterns',
    ],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Matching access patterns to store families',
    prompt: 'A fictional regional rail operator, Kestrel Rail, is listing the data needs of six systems. Match each access pattern with the store family that fits it best. Two families are not used.',
    left: [
      {
        id: 'tickets',
        text: 'Sell tickets: decrement seats and record the sale and the payment reference together, so a seat is never sold twice.',
      },
      {
        id: 'session',
        text: 'Look up a passenger\'s web session by its token on every request, about 20,000 times a second; sessions expire after 30 minutes idle.',
      },
      {
        id: 'sensors',
        text: 'Store a temperature reading from each of 5,000 axle sensors every second and chart one sensor over the last week.',
      },
      {
        id: 'cctv',
        text: 'Keep 30 days of station CCTV recordings, each a large file that is played back whole when an incident is investigated.',
      },
      {
        id: 'search',
        text: 'Let passengers search lost-property descriptions by words such as "blue rucksack", with typos tolerated and the best matches first.',
      },
      {
        id: 'feed',
        text: 'Pass every train-position change, in order per train, to five downstream systems that each read at their own pace and may replay the last day.',
      },
    ],
    right: [
      {
        id: 'relational',
        text: 'A relational database with transactions and constraints',
      },
      {
        id: 'key-value',
        text: 'A key-value store',
      },
      {
        id: 'time-series',
        text: 'A time-series database, or a table keyed by sensor and time',
      },
      {
        id: 'object',
        text: 'Object storage',
      },
      {
        id: 'search-index',
        text: 'A search index fed from the system of record',
      },
      {
        id: 'log',
        text: 'A partitioned, replayable log',
      },
      {
        id: 'graph',
        text: 'A graph database',
      },
      { id: 'document', text: 'A document store holding each aggregate as one document' },
    ],
    pairs: {
      tickets: 'relational',
      session: 'key-value',
      sensors: 'time-series',
      cctv: 'object',
      search: 'search-index',
      feed: 'log',
    },
    explanation: 'Each pattern names the property that decides it.\n\n- **Tickets** need an invariant (no seat sold twice) and several writes that succeed or fail together: transactions and constraints.\n- **Sessions** are read by one known key at a high rate, with per-key expiry: a key-value store.\n- **Sensor readings** are appended continuously and read by sensor and time range: a time-series database, or a table keyed by sensor and time.\n- **CCTV recordings** are large, immutable and read whole: object storage.\n- **Lost-property search** needs ranked, typo-tolerant text search: a search index, fed from the record rather than being it.\n- **Train positions** must reach several consumers in order per train, each at its own pace and able to replay: a partitioned log keyed by train, which keeps each train\'s changes in order.\n\nA graph database fits queries that traverse relationships many steps deep, and a document store fits whole aggregates read and written together; no pattern here needs either.',
    productionImplications: 'Most systems need only two or three of these families. The matching is the start: each additional store still has to earn its operating cost.',
    misconceptions: [
      {
        claim: 'Sensor data always needs a specialised time-series database.',
        correction: 'A relational table keyed by sensor and time, partitioned by time, often serves moderate volumes; at 5,000 readings a second (over 400 million a day) a time-series database earns its place with ingest rate, compression, downsampling and retention.',
      },
    ],
    modelAnswer: 'Tickets: relational, for the transaction and the constraint. Sessions: key-value, for lookups by token. Sensors: time-series, or a table keyed by sensor and time. CCTV: object storage. Lost property: a search index fed from the system of record. Train positions: a partitioned log keyed by train. Graph and document stores are not needed.',
    followUps: [
      {
        prompt: 'Which of these stores would you expect to be the system of record, and which derived?',
        difficulty: 'intermediate',
        keyPoints: [
          'The relational database is the record for tickets',
          'The search index is derived from the lost-property records',
          'The log can be a record of events, with consumers deriving their own state',
          'Sessions in a key-value store are often the only copy, and may be lost by design',
          'Object storage and the time-series store are the only homes of recordings and readings, so they are records too, with retention as the deletion policy',
        ],
      },
    ],
    prerequisites: [
      'Relational model',
      'Database indexes',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapter 11: partitioned logs and log-based message brokers',
      },
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapters 2 and 3: data models and storage engines',
      },
    ],
    estimatedSeconds: 150,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'references', 'claims'],
      fingerprint: 'f926c240edfb8b1b',
      limitations:
        "Part 7A. Second-model review, three rounds; PostgreSQL (B-tree and LIKE, full-text search, GiST), PostGIS, S3 consistency, search-engine reindexing and DDIA (1st edition) checked from model knowledge, not fetched. Arithmetic recomputed. Findings applied, the last verbatim. Store fit and when to add a store are judgement. No human review.",
    },
  },
])
