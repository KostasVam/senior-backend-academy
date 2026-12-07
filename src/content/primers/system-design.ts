import { definePrimers } from '@/content/define'

export default definePrimers('system-design', [
  {
    subtopic: 'requirements-estimation',
    summary:
      'A design interview starts by turning a vague prompt into **functional requirements** (what the system does), **non-functional requirements** (latency, availability, consistency, durability, scale) and a few numbers. Estimation is not about the exact answer; it shows which resource dominates (requests per second, storage, bandwidth, memory) so that the design addresses the right bottleneck.\n\nThe numbers are rough on purpose. What matters is the method, the stated assumptions and the conclusion drawn.',
    keyPoints: [
      'Clarify scope first: users, read and write volume, data size, geographic spread, latency target, consistency needs, what is out of scope. State the assumptions you make; they become the inputs for the estimate.',
      'A day has 86,400 seconds, roughly 10^5. So 100 million requests a day is about 1,200 per second on average (1,000 with the rounded figure). **Peak** traffic is often 2 to 10 times the average, and capacity is planned for peak, not average.',
      'Storage is `records per day x size per record x retention x replication factor`, plus indexes and overhead. Bandwidth is `requests per second x payload size`, and the read path and write path are estimated separately.',
      'Know the orders of magnitude, using the widely quoted figures from Jeff Dean\'s talks: a main-memory reference about 100 nanoseconds, a round trip inside one datacentre about 0.5 milliseconds, a disk seek about 10 milliseconds, a packet from California to the Netherlands and back about 150 milliseconds. Hardware has moved since, so treat them as orders of magnitude.',
      '**Availability** targets translate to downtime: 99.9% is about 8.8 hours a year, 99.99% about 53 minutes, 99.999% about 5 minutes. Components in series multiply availability when failures are independent, so three dependencies at 99.9% give about 99.7%.',
      '**Latency** is time per request, **throughput** is requests per unit time. Little\'s law,`concurrency = arrival rate x latency` (for a stable system, averaged over time), sizes thread pools and connection pools. Quote percentiles (p95, p99) or latency histograms, not averages, which hide the slow tail.',
      'Read:write ratio, payload size and fan-out shape the architecture more than the raw request count does.',
    ],
    pitfalls: [
      'Jumping to boxes and technologies before asking what the system must guarantee. The design then solves a problem nobody asked about.',
      'Designing for average load, and then having no answer for the peak, a flash event or a retry storm.',
      'Spending ten minutes on precise arithmetic. A wrong power of ten matters; a few percent does not.',
      'Promising "five nines" without checking what the dependencies, deploys and failover times allow. 99.999% is about five minutes of downtime a year.',
      'Forgetting replication, indexes and retention in the storage estimate, so the total is off by a factor of three or more.',
    ],
    interviewAngle:
      'Interviewers look at whether you ask the questions that change the design, and whether the estimate leads to a decision: single database or sharded, cache or not, synchronous or queued. A strong answer states assumptions aloud, computes average and peak, identifies the dominant constraint, and revisits the numbers when a requirement changes. It treats non-functional requirements as targets with values, not adjectives.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Arithmetic recomputed. Latency figures are from the Jeff Dean slides and are dated. Little\'s law is stated from the standard result, not re-read in the 1961 paper. Estimation technique is guidance.', fingerprint: '5384f513da3312da' },
  },
  {
    subtopic: 'data-api-modeling',
    summary:
      'The data model and the API are the two contracts that are hardest to change later, so a design interview spends real time on them. The model follows the access patterns: what is read and written, how often, by which key, and how fresh it must be.\n\nWhether a workload is read-heavy or write-heavy decides where work is done: at write time (precompute, denormalize, fan out) or at read time (join, aggregate, compute on demand).',
    keyPoints: [
      'List the access patterns first, then choose storage and keys. A relational model suits flexible queries and transactions; key-value and wide-column stores suit known access paths at large scale and push joins into the application or into denormalized copies.',
      'Read-heavy workloads: cache, replicas, precomputed views, denormalization. Write-heavy workloads: batching, append-only storage, queues to smooth bursts, partitioning to spread writes, and fewer secondary indexes.',
      '**Fan-out on write** (push to followers\' feeds) makes reads cheap and writes expensive, and it breaks down for accounts with huge audiences. **Fan-out on read** does the reverse. A hybrid treats very large accounts differently.',
      'API contract: resources and operations, request and response shapes, pagination (prefer opaque cursor tokens for large or changing data), error model, authentication, rate limits, and idempotency for operations that clients may retry.',
      'Design for evolution: additive changes are safe, removing or reinterpreting fields is breaking. Identifiers should be opaque and stable, and should not leak ordering or counts when that matters.',
      'High-level design shows components, data stores and flows. Low-level design zooms into one component: classes, interfaces, state, concurrency and the main algorithm. Be ready to switch levels when asked.',
      'Choose identifiers and ordering deliberately: auto-increment keys are simple but do not work across shards, while time-ordered unique identifiers such as ULIDs (a millisecond timestamp prefix plus random bits) avoid central coordination and sort roughly by creation time. Order within the same millisecond is not guaranteed unless the generator is monotonic.',
    ],
    pitfalls: [
      'Picking a database by fashion before knowing the queries. A model that cannot answer the main read efficiently forces a rewrite.',
      'Normalizing fully in a read-heavy path and then joining across shards, or denormalizing everywhere and having no plan to keep copies consistent.',
      'Offset pagination over a large, changing table. The database still computes the skipped rows, so deep pages are slow, and pages shift (duplicates or skips) as rows are inserted or deleted. Without a unique `ORDER BY` the pages are not even well defined.',
      'A write API that is not safe to retry. Clients and gateways will retry, and the result is duplicate orders or charges.',
      'Presenting the API as a list of endpoints without error cases, limits and versioning, which are what show it can survive production.',
    ],
    interviewAngle:
      'Interviewers watch whether the data model is derived from stated access patterns and whether read and write paths are treated differently. A strong answer names the entities and keys, says what is denormalized and how it is kept consistent, shows two or three representative API calls including pagination and retries, and explains one trade-off such as fan-out on write versus read with the number that tips it.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'Only pagination, ULID and OFFSET cost were checked against documentation. Fan-out, normalization and API evolution advice is architectural judgement, read for balance, not verified.', fingerprint: 'c6970b33198fe29e' },
  },
  {
    subtopic: 'scaling-tradeoffs',
    summary:
      'After the baseline design, the interview turns to what happens at ten or a hundred times the load, and when parts fail. The method is to find the bottleneck by measurement or estimate, relieve it with the cheapest effective change, and then say what the change costs: complexity, consistency, money or operational burden.\n\nEvery scaling move is a trade. The senior signal is naming both sides, not listing technologies.',
    keyPoints: [
      'Identify the bottleneck before acting: CPU, memory, disk or network I/O, connection counts, a hot row or key, a single-threaded component, or a downstream dependency. A change anywhere else does nothing.',
      'The usual order: optimize queries and indexes, scale the stateless tier horizontally, add caching, add read replicas, move work off the request path with queues, then partition data. Each step adds failure modes.',
      'Asynchronous processing smooths bursts and decouples failure, but gives eventual results, needs idempotent consumers and moves the problem to queue depth and lag.',
      '**Failure recovery**: define RPO (the maximum acceptable time between the last recovery point and the failure, that is, how much data may be lost) and RTO (the maximum acceptable delay before service is restored), then pick replication, backups and failover to match. Test failover; an untested one is a guess.',
      'Security is part of the design: authentication and authorization at the right layers, encryption in transit and at rest, secrets handling, rate limiting and abuse protection, and tenant isolation.',
      '**Observability**: metrics (the four golden signals of latency, traffic, errors and saturation), structured logs, traces across services, and alerts tied to user-visible objectives. A design with no way to see its bottleneck cannot be scaled safely.',
      'Cost and operational complexity are requirements. A multi-region active-active design may meet a target but cost more in money, on-call load and conflict handling than the business needs.',
    ],
    pitfalls: [
      'Reaching for microservices, sharding or Kafka because the problem is "at scale", without showing a number that requires it.',
      'Adding a cache without saying what is cached, how it is invalidated, and what the database does when it is cold.',
      'Describing failover without stating the data loss or the time to recover. "Highly available" is not a measurement.',
      'Ignoring the operations side: deploys, migrations, on-call load and debugging across services.',
      'Treating every request as equally important, with no priority classes or load shedding, so a flood of low-value traffic harms the critical path.',
    ],
    interviewAngle:
      'Interviewers push on the design: what is the first thing that breaks, what if a region goes down, what does this cost. A strong answer picks the bottleneck from the estimate, proposes the smallest change that removes it, names the downside in terms of consistency, latency, cost or complexity, and states RPO and RTO for failures. Staff-level answers also discuss sequencing: what to build now, what to defer, and what signal triggers the next step.',
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['claims'], by: 'second-model', limitations: 'RPO, RTO, golden signals and DR testing were checked against AWS and Google SRE pages. The scaling order, security and cost advice is judgement, read for balance, not verified.', fingerprint: '3f4eae962d8a877b' },
  },
  {
    subtopic: 'full-designs',
    summary:
      'A full design challenge asks you to design a whole system (a URL shortener, a chat service, a news feed, a rate limiter, a payment flow) in about 45 minutes. The content is the same fundamentals as the other subtopics, but the skill is pacing, structure and communication under time pressure.\n\nYou are judged on how you drive the conversation, make and defend decisions, and notice your own design\'s weaknesses before the interviewer does.',
    keyPoints: [
      'A reliable shape: clarify requirements and scope, estimate load, define the API and data model, draw a simple high-level design, then deep-dive into the one or two hardest components the interviewer or the numbers point to.',
      'Start simple and make it work end to end for the main flow, then scale and harden. A correct simple design beats an elaborate one that is half specified.',
      'Name the core trade-off of each decision and the alternative you rejected: SQL or NoSQL, push or pull, sync or async, cache placement, consistency level.',
      'Reuse known building blocks with correct claims: load balancer, stateless services, cache, relational or key-value store, queue, object storage, CDN, search index, with the failure mode of each.',
      'Cover cross-cutting concerns briefly but explicitly: failure handling and retries, idempotency, data growth and retention, security and abuse, monitoring.',
      'Handle the hot spots that each classic problem hides: key generation collisions for a shortener, fan-out for a feed, ordering and delivery for chat, atomicity and reconciliation for payments.',
      'State your assumptions and revisit them when the interviewer changes a requirement. Adapting the design is the test.',
    ],
    pitfalls: [
      'Spending most of the time on the diagram and none on a deep dive, so every component is a labelled box with nothing behind it.',
      'Memorizing a canonical solution and reciting it. A changed requirement then exposes that the reasons were never understood.',
      'Silence while thinking. The interviewer cannot credit reasoning they cannot hear.',
      'Introducing many technologies with no justification, or naming one for each box regardless of the numbers.',
      'Not checking the design against its own requirements at the end: does it meet the latency, availability and consistency stated at the start?',
    ],
    interviewAngle:
      'The interviewer scores structure, depth in at least one area, sound trade-offs, and responsiveness to hints and changes. A strong candidate manages time, asks before assuming, produces a working baseline, then goes deep where it matters with numbers, and closes by reviewing risks and what they would do next. At staff level the answer also addresses phasing, migration, team ownership and operational readiness.',
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', checks: ['explanation'], by: 'second-model', limitations: 'Interview guidance, not verified fact. Read for balance and internal consistency with the other system design primers.', fingerprint: '28da9c5691138351' },
  },
])
