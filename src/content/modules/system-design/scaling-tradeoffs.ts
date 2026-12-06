import { defineQuestions } from '@/content/define'

export default defineQuestions('system-design', 'scaling-tradeoffs', [
  {
    id: 'sysdesign-scaling-001',
    tags: ['bottleneck', 'load-test', 'saturation', 'use-method', 'disk-io'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Where a stepped load test stops scaling',
    prompt:
      '`order-service` runs 10 pods. Every accepted order is written to a PostgreSQL primary in one transaction with three inserts; reads are served from Redis. The data volume of the primary is provisioned for **6,000 IOPS**. A stepped load test produced the table below.\n\nWhich change is most likely to raise the throughput ceiling?',
    exhibits: [
      {
        id: 'architecture',
        kind: 'diagram',
        title: 'Request path',
        graph: {
          nodes: [
            { id: 'client', kind: 'client', label: 'Load generator', pos: [0, 60] },
            { id: 'lb', kind: 'load-balancer', label: 'Load balancer', pos: [220, 60] },
            { id: 'orders', kind: 'service', label: 'order-service', instances: 10, pos: [440, 60] },
            { id: 'pg', kind: 'sql-db', label: 'PostgreSQL primary', pos: [660, 0] },
            { id: 'redis', kind: 'redis', label: 'Redis (reads)', pos: [660, 120] },
          ],
          edges: [
            { id: 'e1', from: 'client', to: 'lb', kind: 'sync' },
            { id: 'e2', from: 'lb', to: 'orders', kind: 'sync' },
            { id: 'e3', from: 'orders', to: 'pg', kind: 'sync', label: '3 inserts per order' },
            { id: 'e4', from: 'orders', to: 'redis', kind: 'cache' },
          ],
        },
      },
      {
        id: 'load-test',
        kind: 'table',
        title: 'Stepped load test, 10 minutes per step',
        columns: [
          'Offered (req/s)',
          'Completed (req/s)',
          'p99 (ms)',
          'Pod CPU (mean)',
          'DB CPU',
          'DB volume IOPS',
          'DB write latency (ms)',
          'Pool in use (of 30 per pod)',
        ],
        rows: [
          [500, 500, 38, '12%', '14%', 1510, 1.1, 2],
          [1000, 1000, 41, '24%', '27%', 3020, 1.2, 4],
          [1500, 1498, 47, '35%', '39%', 4490, 1.6, 7],
          [2000, 1960, 310, '45%', '48%', 5950, 14, 19],
          [2500, 1985, 2600, '46%', '49%', 6000, 85, 26],
        ],
      },
    ],
    options: [
      {
        id: 'iops',
        text: 'Provision more IOPS for the primary\'s volume, or reduce the disk writes each order needs.',
        rationale:
          'Correct. The volume is the only resource at its limit: 6,000 of 6,000 IOPS, with write latency rising from about 1 ms to 85 ms. Each order costs about 3 IOPS at every step, so the ceiling is 6,000 / 3 ≈ 2,000 orders per second, which is where throughput stops.',
      },
      {
        id: 'pods',
        text: 'Double `order-service` to 20 pods so that more requests are processed in parallel.',
        rationale:
          'Pod CPU is at 46% and stopped rising because throughput stopped rising. More pods would send more concurrent transactions to a disk that is already saturated; they would queue there instead.',
      },
      {
        id: 'replicas',
        text: 'Add two read replicas and route queries to them to take load off the primary.',
        rationale:
          'The primary is limited by writes, and reads already go to Redis. Replicas do not absorb inserts; each replica must apply the same writes itself.',
      },
      {
        id: 'cpu',
        text: 'Move the primary to an instance type with twice the vCPUs, keeping the same volume.',
        rationale:
          'Database CPU is at 49% and flat. Doubling a resource that is half idle changes nothing while the volume limit stays at 6,000 IOPS.',
      },
      {
        id: 'pool',
        text: 'Raise the connection pool from 30 to 60 per pod so requests stop waiting for the database.',
        rationale:
          'The pool is not exhausted (26 of 30). Connections are held longer because commits are slow; more connections add more waiters on the same disk and do not make it faster.',
      },
    ],
    answer: 'iops',
    explanation:
      'To find a bottleneck in a load test, look for the step where completed throughput stops following offered load, then find the resource that is **at its limit** there and whose **queueing indicator** is growing.\n\n- Throughput follows the offered load up to 1,500 requests per second and flattens just under 2,000. The p99 goes from 47 ms to 310 ms to 2,600 ms: requests are queueing somewhere.\n- Pod CPU and database CPU rise in proportion to throughput and then stop at 46% and 49%. They are flat because throughput is flat, not because they are full.\n- The connection pool is busier (26 of 30) but not exhausted. It is a symptom: each transaction holds its connection longer.\n- The volume reaches 6,000 of 6,000 provisioned IOPS and its write latency rises from 1.1 ms to 85 ms. Utilisation at 100% plus growing latency is the signature of saturation.\n\nThe arithmetic confirms it. IOPS per completed request is constant: 1,510 / 500 = 3.02, 3,020 / 1,000 = 3.02, 5,950 / 1,960 = 3.04. With about 3 IOPS per order, a 6,000 IOPS volume allows 6,000 / 3 ≈ 2,000 orders per second, which matches the observed plateau of 1,985.\n\nSo the ceiling moves only if the volume gets more IOPS or each order needs fewer of them, for example by writing the three rows in one multi-row statement or by batching commits. Every other option adds capacity to a resource that has spare capacity.',
    productionImplications:
      'A system has one bottleneck at a time, and money spent anywhere else buys nothing. After the volume is fixed, the next limit can be predicted from the same table: database CPU is at 48% for 1,960 requests per second, so it reaches 100% near 4,000 and a sensible 70% target near 2,900, slightly before the pods do. Watch for limits that are not CPU or memory: provisioned IOPS, network bandwidth, connection limits, API quotas. They do not show on the usual dashboards, and saturation appears as latency in the caller. Step load tests with per-resource utilisation and saturation metrics are the cheapest way to find them before production does.',
    misconceptions: [
      {
        claim: 'If CPU is below 50% everywhere, the system has capacity left.',
        correction:
          'CPU is one resource among many. Disk IOPS, network, locks and pool limits saturate independently, and a saturated one caps throughput while CPU stays low.',
      },
      {
        claim: 'A busy connection pool means the pool is too small.',
        correction:
          'Pool usage rises whenever the database gets slower, because each request holds its connection longer. Enlarging the pool then increases pressure on the real bottleneck.',
      },
      {
        claim: 'Read replicas scale a database.',
        correction: 'They scale reads. Every replica still has to apply all writes, so a write-bound primary gains nothing.',
      },
    ],
    modelAnswer:
      'I look for where completed throughput stops following offered load, which is just under two thousand a second, and then for the resource that is at its limit there. CPU on the pods and on the database is under fifty percent and flat, and the pool is not exhausted. The volume, though, is at six thousand of six thousand IOPS and its write latency went from one millisecond to eighty-five. Each order costs about three IOPS at every step, so six thousand IOPS gives two thousand orders a second, exactly the plateau. So I would raise the provisioned IOPS or cut the writes per order, for instance one multi-row insert. More pods, a bigger pool, more vCPUs or read replicas all add capacity where there is already slack. And I would predict the next limit: database CPU, at around four thousand a second.',
    followUps: [
      {
        prompt: 'The volume is upgraded to 12,000 IOPS. Where do you expect the next ceiling, and how do you derive it from the table?',
        difficulty: 'advanced',
        keyPoints: [
          'Database CPU: 48% at 1,960 requests per second, so about 0.0245% per request and 100% near 4,080',
          'Pod CPU: 45% at 1,960, so 100% near 4,350; the database gets there first',
          'The disk would allow 12,000 / 3 = 4,000, so CPU and disk limits now nearly coincide',
          'Latency degrades well before 100% utilisation; plan for about 70%, roughly 2,900 requests per second',
          'Linear extrapolation is a first estimate; verify with another stepped test',
        ],
      },
      {
        prompt: 'IOPS cannot be raised further. Which design changes reduce the disk writes per order, and what does each cost?',
        difficulty: 'advanced',
        keyPoints: [
          'One multi-row insert or fewer, wider rows: less overhead per order, little cost',
          'Group commit or a small commit delay: several transactions share one log flush, at the price of slightly higher latency',
          'Asynchronous commit: much less flushing, but a crash can lose the last transactions, which is rarely acceptable for orders',
          'Fewer secondary indexes on the hot table: each index is extra writes',
          'Spread writes over several primaries by sharding, with the complexity that brings',
        ],
      },
    ],
    prerequisites: ['Utilisation and saturation', 'Reading load-test results'],
    versions: [],
    references: [
      {
        title: 'Systems Performance, 2nd edition (Brendan Gregg)',
        kind: 'book',
        locator: 'Chapter 2, Methodologies: The USE Method',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Approaches for Coping with Load',
      },
    ],
    hints: [
      'Which column reaches a stated limit at the step where completed throughput flattens?',
      'Divide the volume IOPS by the completed requests per second at each step.',
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-scaling-002',
    tags: ['caching', 'read-replicas', 'sharding', 'connection-pooling', 'scaling-strategies'],
    difficulty: 'intermediate',
    format: 'compare-approaches',
    interaction: 'matching',
    title: 'Cache, replica, shard or pooler: fitting the remedy to the symptom',
    prompt:
      'Each symptom on the left was observed on a different service backed by a single PostgreSQL primary. Match it with the change that **most directly** addresses it. One change is not used.',
    left: [
      {
        id: 'hot-reads',
        text: 'Primary CPU is at 85%, almost all of it from the same few hundred product-page queries repeated thousands of times per second. The rows change a few times a day and a minute of staleness is acceptable.',
      },
      {
        id: 'diverse-reads',
        text: 'Primary CPU is at 85% from read queries with highly varied filters, so hardly any result is requested twice. Writes are 5% of the load and reads may lag by a few seconds.',
      },
      {
        id: 'write-volume',
        text: 'Inserts arrive steadily at three times the rate the largest available instance can commit. Queries and indexes are already tuned, and the data no longer fits on one node.',
      },
      {
        id: 'connections',
        text: 'The primary is at 20% CPU but refuses new connections: 400 application pods each hold a pool of 10 connections that are idle most of the time.',
      },
    ],
    right: [
      { id: 'cache', text: 'A cache-aside cache with a short TTL in front of the queries' },
      { id: 'replicas', text: 'Read replicas, with read queries routed to them' },
      { id: 'sharding', text: 'Sharding the data over several primaries by a partition key' },
      { id: 'pooler', text: 'A connection pooler in transaction mode between pods and database' },
      { id: 'queue', text: 'A message queue that buffers writes in front of the primary' },
    ],
    pairs: {
      'hot-reads': 'cache',
      'diverse-reads': 'replicas',
      'write-volume': 'sharding',
      connections: 'pooler',
    },
    explanation:
      'Each remedy removes a different kind of work, so the symptom decides.\n\n- **Repeated identical reads of slowly changing data** are work that need not be done at all. A cache answers them from memory; a few hundred keys with a one-minute TTL can remove most of the read load at very low cost.\n- **Varied reads** have a low cache hit ratio by nature: each result is used once. The work is necessary, so it has to be *spread*. Read replicas add read capacity, and the tolerance for a few seconds of lag makes asynchronous replicas acceptable.\n- **Sustained write volume beyond one node** is the case neither of the above touches: a cache does not absorb writes, and every replica must apply every write. Only splitting the data over several primaries adds write capacity. It is also the most expensive remedy, which is why it comes after tuning has been exhausted.\n- **Connection exhaustion with an idle database** is not a capacity problem. Four thousand mostly idle connections exceed what PostgreSQL handles well, since each one is a server process. A pooler multiplexes them onto a small number of real connections.\n\nThe queue is unused. It smooths *bursts*, when the average write rate is below capacity. With a steady rate at three times capacity the queue only grows.',
    productionImplications:
      'Each remedy brings a new failure mode, and choosing one means accepting it. A cache adds invalidation, stampedes on expiry and a database that may no longer survive a cold cache. Replicas add replication lag, so a user may not see their own write unless such reads are sent to the primary. Sharding removes cross-shard joins and transactions and adds rebalancing and hot-shard problems. A pooler in transaction mode breaks session state such as `SET`, advisory locks and, before PgBouncer 1.21, protocol-level prepared statements. Start with the least invasive remedy that matches the measured symptom, and measure again afterwards, since removing one bottleneck exposes the next.',
    misconceptions: [
      {
        claim: 'A cache helps any read-heavy workload.',
        correction:
          'Only when requests repeat. With a long tail of distinct queries the hit ratio is low and the cache adds cost and staleness without removing load.',
      },
      {
        claim: 'A queue in front of the database increases its write capacity.',
        correction:
          'It decouples the arrival time from the processing time. That absorbs peaks, but the sustained rate the database can commit is unchanged.',
      },
      {
        claim: 'Sharding is the natural next step once a database is busy.',
        correction:
          'It is the last step. Query tuning, caching, replicas and a larger instance are far cheaper and reversible; sharding changes the data model and the operations for good.',
      },
    ],
    modelAnswer:
      'I match on what kind of work is causing the pain. A few hundred identical reads repeated thousands of times is avoidable work, so a cache with a short TTL. Varied reads cannot be cached, so the work has to be spread, which is read replicas, and the lag tolerance allows it. Steady writes beyond the largest node are the only case that needs sharding, because replicas and caches do nothing for writes. And a database that is idle but out of connections needs a pooler, not capacity. The queue is the distractor: it helps with bursts, not with a sustained rate above capacity. Whatever I pick, I name the failure mode I am buying, such as stale reads, replication lag or cross-shard queries.',
    followUps: [
      {
        prompt: 'After adding replicas, a user updates their profile and immediately sees the old value. What are the options?',
        difficulty: 'intermediate',
        keyPoints: [
          'This is a read-your-writes violation caused by replication lag',
          'Route a user\'s reads to the primary for a short time after their own write',
          'Or remember the log position of the write and read only from a replica that has reached it',
          'Reads of data only the owner can change can go to the primary permanently',
          'Monitor lag and remove lagging replicas from rotation',
        ],
      },
      {
        prompt:
          'The cache in front of the product pages is restarted at peak and the primary collapses. Why, and how do you design against it?',
        difficulty: 'advanced',
        keyPoints: [
          'With a cold cache every request misses, so the database receives the full read load it has not seen for months',
          'Many concurrent misses on the same key recompute the same result: a stampede',
          'Coalesce concurrent misses per key, add jitter to TTLs, and warm the cache before taking traffic',
          'Serve stale data while refreshing, and shed load at the database instead of queueing',
          'Know whether the database can carry the load without the cache; if not, the cache is a critical dependency and needs redundancy',
        ],
      },
    ],
    prerequisites: ['Replication', 'Caching basics', 'Partitioning'],
    versions: [
      {
        tech: 'PgBouncer',
        range: '1.21+',
        note: 'Supports protocol-level prepared statements in transaction pooling mode; earlier versions do not.',
      },
    ],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 5, Problems with Replication Lag; Chapter 6, Partitioning',
      },
      {
        title: 'AWS Builders\' Library: Caching challenges and strategies',
        url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/',
        kind: 'article',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'sysdesign-scaling-003',
    tags: ['interview-technique', 'communication', 'trade-offs', 'time-management'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'Structuring and narrating a 45-minute design interview',
    prompt:
      'An interviewer for a senior or staff role says: "Design a notification service. You have 45 minutes."\n\nBefore designing anything, describe how you would use the time: the phases, what you produce in each, how you communicate while you work, and how you talk about trade-offs.',
    rubric: [
      {
        id: 'requirements-first',
        text: 'Spends the first minutes on scope: users and use cases, functional requirements, and the non-functional requirements that drive the design (scale, latency, availability, consistency, durability)',
        weight: 3,
        level: 'must',
      },
      {
        id: 'explicit-assumptions',
        text: 'States assumptions and numbers aloud and confirms them with the interviewer, instead of designing for an imagined system',
        weight: 2,
        level: 'must',
      },
      {
        id: 'time-plan',
        text: 'Has a deliberate time plan that puts a simple end-to-end design on the board by about the half-way mark, before any deep dive',
        weight: 2,
        level: 'must',
      },
      {
        id: 'trade-off-narration',
        text: 'Narrates each significant decision as a trade-off: the options, the choice, why it fits these requirements, what it costs, and what would change it',
        weight: 3,
        level: 'must',
      },
      {
        id: 'estimation-purpose',
        text: 'Uses estimation only as far as it changes a decision, and says which decision each number informs',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'api-and-data',
        text: 'Defines the main API operations and the data model early, because they anchor the architecture',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'deep-dive-choice',
        text: 'Chooses deep dives by risk, the hardest or most failure-prone part, and agrees the choice with the interviewer',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'failure-and-operations',
        text: 'Covers failure modes, bottlenecks and observability without being asked',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'collaboration',
        text: 'Checks in at phase boundaries, takes hints, and corrects course openly when a flaw appears',
        weight: 1,
        level: 'senior',
      },
      {
        id: 'drives-agenda',
        text: 'Drives the agenda: says what is deliberately out of scope, evolves the design in steps from simple to scaled, and connects decisions to cost, operability and the teams that would own the parts',
        weight: 2,
        level: 'staff',
      },
      {
        id: 'wrap-up',
        text: 'Ends with a summary: what the design guarantees, its known weaknesses, and what to examine next',
        weight: 1,
        level: 'staff',
      },
    ],
    redFlags: [
      'Starts drawing components before asking a single question',
      'Presents one architecture as the only correct answer',
      'Names technologies without saying which requirement each one serves',
      'Spends a third of the time on arithmetic that changes no decision',
      'Goes silent for minutes while drawing',
      'Defends a flawed choice after a hint instead of re-evaluating it',
    ],
    explanation:
      'The interview assesses how you get to a design at least as much as the design. A workable plan for 45 minutes, to be adapted to the interviewer:\n\n1. **Requirements, about 5 minutes.** Who sends notifications, to whom, over which channels? What must it do (send, schedule, preferences, deduplicate)? Which qualities matter: volume, delivery latency, whether a notification may be lost or duplicated, availability. Write them down and get agreement. Say what you leave out.\n2. **Estimation, about 3 minutes.** Orders of magnitude only, each tied to a decision: notifications per second at peak (does one queue partition suffice?), fan-out size (is a broadcast one job or millions?), storage for history.\n3. **API and data model, about 5 minutes.** The two or three main operations and the main entities with their keys. These expose misunderstandings early and anchor everything else.\n4. **High-level design, about 10 minutes.** The simplest end-to-end design that meets the functional requirements. Walk one request through it. Being complete at this level by the half-way mark is the most important timing rule.\n5. **Deep dives, about 15 minutes.** Pick the riskiest areas, propose them and let the interviewer choose: for example delivery guarantees and deduplication, or fan-out to millions of recipients, or provider failure and retries.\n6. **Failure, operations and wrap-up, about 5 minutes.** What breaks first, how you would see it, what you would do next. Summarise guarantees and weaknesses.\n\n**Communication.** Think aloud, in short statements. Announce transitions ("I have the requirements; I will now sketch the API"). Check in at each boundary. Treat hints as information about where the interviewer wants to go.\n\n**Trade-offs.** Use one consistent shape: *"The options are A and B. I choose A because requirement R matters most here. The cost is C. I would switch to B if Z."* That one sentence shows that you saw alternatives, that the choice follows from requirements, that you know its price, and that you are not attached to it. Do it for the three or four decisions that matter, not for every box.\n\nThe minute counts are a guide. Some interviewers want depth in one area and will pull you there; follow them, and say what you are skipping.',
    productionImplications:
      'The same structure is how design work goes well outside interviews. Design reviews fail for the reasons interviews do: the requirements were assumed, the simple version was skipped, or alternatives were never written down, so nobody can tell later why a choice was made. Stating a decision with its options, cost and reversal condition is the content of an architecture decision record. Engineers who do this habitually produce designs that others can challenge early, when changing direction is cheap.',
    misconceptions: [
      {
        claim: 'The goal is to arrive at the correct architecture.',
        correction:
          'There are several sound architectures for any realistic prompt. The assessment is of requirements handling, reasoning, trade-offs and communication. A fine diagram delivered in silence scores poorly.',
      },
      {
        claim: 'Asking many clarifying questions makes you look unsure.',
        correction:
          'Targeted questions about scope and scale are the first senior signal. What looks weak is asking without using the answers, or asking for ten minutes without starting.',
      },
      {
        claim: 'Detailed capacity arithmetic demonstrates rigour.',
        correction: 'Numbers matter when they change a decision. A precise figure that leads nowhere costs time that the deep dive needed.',
      },
    ],
    modelAnswer:
      'I split the time into six parts and say so at the start. About five minutes on requirements: who uses it, what it must do, and the qualities that will drive the design, such as volume, delivery latency and whether a notification may be lost or duplicated. I write them down, state my assumptions and say what I leave out. Then a few minutes of estimation, only numbers that change a decision. Then the main API calls and the data model. By around minute twenty I want a simple end-to-end design on the board and one request traced through it.\n\nThe next fifteen minutes are deep dives. I propose the two riskiest areas, for this system probably delivery guarantees with deduplication, and large fan-out, and I let the interviewer pick. I keep the last five minutes for failure modes, monitoring and a summary of what the design guarantees and where it is weak.\n\nThroughout I think aloud and announce transitions, and I check in at each boundary. For the decisions that matter I use one pattern: the options, my choice, the requirement that justifies it, what it costs, and what would make me change it. If I get a hint or find a flaw, I say so and adjust, because that is what I would do in a real design review.',
    followUps: [
      {
        prompt: 'At minute 15 the interviewer says: "Assume the traffic is 100 times what you estimated." How do you respond?',
        difficulty: 'advanced',
        keyPoints: [
          'Treat it as the planned next step of the design, not as a correction',
          'Redo the key numbers aloud and identify which component fails first at the new scale',
          'Change only what the new scale requires: partitioning, asynchronous processing, batching, caching',
          'Say what stays the same and what the change costs in complexity and money',
          'Check whether other requirements change with the scale, such as latency or delivery guarantees',
        ],
        modelAnswer:
          'I take it as an invitation to evolve the design, which is easier because I started simple. First I redo the numbers aloud: a hundred times the send rate, the fan-out and the storage. Then I walk the request path and ask which component breaks first. Typically it is the single database writing delivery records, or a single queue. I change that part only: partition the queue by recipient, batch the writes, move the history to a store that scales horizontally. I say what remains unchanged, such as the API, and what the change costs us in operations. And I ask whether the larger scale relaxes or tightens anything else, for example whether a delay of some seconds is acceptable for bulk sends.',
      },
      {
        prompt: 'At minute 30 you notice that your data model cannot serve one of the required queries. What do you do?',
        difficulty: 'advanced',
        keyPoints: [
          'Say it immediately and plainly; the interviewer has probably noticed already',
          'Explain why the current model fails for that query',
          'Propose the smallest fix, such as an additional index or a second table keyed for that query, with its cost',
          'Do not restart the design; state what the fix affects downstream',
          'Finding and repairing your own flaw is a positive signal',
        ],
        modelAnswer:
          'I say it as soon as I see it: "I have a problem here. I keyed notifications by recipient, so listing everything sent by one campaign would scan all partitions." Hiding it and hoping is the worst choice, since the interviewer will probably find it anyway. Then I propose the smallest repair, for instance a second table keyed by campaign that the send path also writes, and I name the price: one more write and a consistency question between the two tables. I check what else it touches and move on. I do not start over. In a real review this is what I would want from a colleague, and showing that I audit my own design counts for more than a design that was never tested.',
      },
      {
        prompt:
          'The interviewer asks: "Kafka or RabbitMQ for the send queue?" You are not sure which fits better. How do you answer?',
        difficulty: 'expert',
        keyPoints: [
          'Do not bluff and do not answer by reputation',
          'Reduce the question to the properties that differ: replay and retention, ordering per key, how consumers scale, per-message acknowledgement and routing, delayed and priority delivery',
          'Name the requirement that would decide, and ask for it or state an assumption',
          'Make a provisional choice, say what it would cost to reverse, and how you would validate it',
          'Include operating experience of the team as a legitimate factor',
        ],
        modelAnswer:
          'I would say that I do not think one is better in general, and reason from the properties. A log such as Kafka gives me retention and replay, ordering within a partition, and high throughput, and it scales consumers by partitions. A broker such as RabbitMQ gives per-message acknowledgement, flexible routing, and simpler handling of individual retries, priorities and delays. So the deciding questions are: do I need to replay notifications or feed several independent consumers from the same stream? Do I need per-recipient ordering? Do I need priorities, so that a one-time password overtakes a marketing batch? For this system priorities and per-message retries matter and replay matters less, so I would lean to a broker for the send queue, and say that if analytics and audit consumers appear, I would publish delivery events to a log as well. I would confirm with a load test, and I would weigh what the team already operates, since a familiar system that is good enough often beats a better one that nobody knows how to run.',
      },
    ],
    prerequisites: ['Functional and non-functional requirements', 'Back-of-the-envelope estimation'],
    versions: [],
    references: [
      {
        title: 'System Design Interview: An Insider\'s Guide, volume 1 (Alex Xu)',
        kind: 'book',
        locator: 'Chapter 3, A Framework for System Design Interviews',
      },
      {
        title: 'The Site Reliability Workbook, chapter 12: Introducing Non-Abstract Large System Design',
        url: 'https://sre.google/workbook/non-abstract-design/',
        kind: 'book',
      },
    ],
    estimatedSeconds: 600,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
