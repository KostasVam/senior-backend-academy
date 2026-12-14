import { code, defineQuestions } from '@/content/define'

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
  {
    id: 'sysdesign-scaling-004',
    tags: ['caching', 'hit-ratio', 'database-load', 'capacity-estimation'],
    difficulty: 'foundational',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Database read load after a cache hit-ratio improvement',
    prompt:
      'A product catalogue serves **20,000 reads per second** through a cache placed in front of its database (cache-aside: a miss reads from the database and fills the cache). The cache hit ratio is **90%**. After the team increases the cache size and fixes key normalisation, the hit ratio rises to **98%**, with the same read traffic.\n\nBy what factor does the read load on the database fall? (For example, enter 2 if it halves.)',
    unit: 'times lower',
    expected: 5,
    fullWithinPct: 2,
    partialWithinFactor: 1.5,
    explanation:
      'The database sees only the misses, so look at the **miss ratio**, not the hit ratio.\n\n- Before: 10% misses × 20,000 = 2,000 reads per second reach the database.\n- After: 2% misses × 20,000 = 400 reads per second.\n- Factor: 2,000 / 400 = **5**.\n\nAn 8-point improvement of the hit ratio sounds modest, but the miss ratio dropped from 10% to 2%. The same reasoning works in reverse: a hit ratio falling from 99% to 95% multiplies the database load by five, which is why a small change in the cache, a deploy that changes keys or an eviction storm, can overload a database sized for the cached load.',
    productionImplications:
      'Size and monitor the database for the miss rate you would see on a bad day, not for the usual one: a cold cache after a restart, a mass expiry or a new key format turns hits into misses at once. Alert on the miss rate in requests per second, not only on the hit ratio percentage, because the absolute miss rate is what the database feels. Warm-up procedures, staggered expiry and request coalescing on misses keep the database from seeing the worst case.',
    misconceptions: [
      {
        claim: 'Raising the hit ratio from 90% to 98% reduces database load by about 8%.',
        correction: 'Database load follows the miss ratio. Misses went from 10% to 2%, a fivefold reduction.',
      },
      {
        claim: 'With a high hit ratio, the database can be sized for a small fraction of the traffic and forgotten.',
        correction:
          'The database must survive the cases where the cache is cold or lost, or there must be a plan, such as load shedding or warm-up, that keeps traffic away from it during those periods.',
      },
    ],
    modelAnswer:
      'The database only sees misses. At ninety percent hits that is ten percent of twenty thousand, two thousand reads a second; at ninety-eight percent it is two percent, four hundred. So the load falls by a factor of five. The flip side is what worries me operationally: the database is now sized for four hundred reads a second, and a cold cache would send it fifty times that, so I would want warm-up and request coalescing before trusting that number.',
    followUps: [
      {
        prompt: 'The cache cluster restarts and comes back empty. What reaches the database, and how would you protect it?',
        difficulty: 'intermediate',
        keyPoints: [
          'Up to all 20,000 reads per second until the cache refills, fifty times the steady 400',
          'Coalesce concurrent misses for the same key so only one request loads it',
          'Warm the most popular keys before taking traffic, or ramp traffic gradually',
          'Shed or rate-limit load at the service so the database is not overloaded while it refills',
        ],
      },
      {
        prompt: 'Doubling the cache size again would raise the hit ratio from 98% to 99%. How do you decide whether it is worth it?',
        difficulty: 'advanced',
        keyPoints: [
          'It halves the database read load again, from 400 to 200 reads per second',
          'Compare the cost of the memory with the cost of the database capacity it saves',
          'Diminishing returns: popularity is usually skewed, so the extra memory holds rarely used keys',
          'Consider whether latency for misses or freshness matters more than the load reduction',
        ],
      },
    ],
    prerequisites: ['Cache-aside pattern', 'Hit ratio and miss ratio'],
    versions: [],
    references: [
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 1, Scalability',
      },
      {
        title: 'Site Reliability Engineering, chapter 22: Addressing Cascading Failures',
        url: 'https://sre.google/sre-book/addressing-cascading-failures/',
        kind: 'book',
      },
    ],
    hints: ['Which requests reach the database: the hits or the misses?'],
    estimatedSeconds: 60,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-scaling-005',
    tags: ['sharding', 'consistent-hashing', 'rendezvous-hashing', 'rebalancing', 'partitioning'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'Keys that change node when a fifth node joins',
    prompt:
      'The Python program below assigns 100,000 keys to cache nodes with two placement functions, then adds a fifth node and measures, for each function, the share of keys whose node changed.\n\nWhich output does it print?',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'python',
        title: 'placement.py',
        code: code`
          import hashlib


          def h(text):
              return int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], "big")


          def modulo(key, nodes):
              return nodes[h(key) % len(nodes)]


          def rendezvous(key, nodes):
              return max(nodes, key=lambda node: h(node + ":" + key))


          keys = [f"user-{i}" for i in range(100_000)]
          before = ["node-a", "node-b", "node-c", "node-d"]
          after = before + ["node-e"]

          for name, place in [("modulo", modulo), ("rendezvous", rendezvous)]:
              moved = sum(place(k, before) != place(k, after) for k in keys)
              print(f"{name}: {moved / len(keys):.2f}")
        `,
        expectedOutput: 'modulo: 0.80\nrendezvous: 0.20\n',
      },
    ],
    options: [
      {
        id: 'correct',
        text: '```\nmodulo: 0.80\nrendezvous: 0.20\n```',
        rationale:
          'Correct. With modulo placement a key stays only if h mod 4 equals h mod 5, which holds for 4 of every 20 hash values, so 80% move. With rendezvous hashing a key moves only if the new node wins its comparison, which happens for about one key in five.',
      },
      {
        id: 'both-fifth',
        text: '```\nmodulo: 0.20\nrendezvous: 0.20\n```',
        rationale:
          'Wrong. One fifth is the minimum any scheme must move to give the new node its share, and rendezvous achieves it. Modulo placement changes the divisor for every key, so most keys land somewhere else.',
      },
      {
        id: 'quarter',
        text: '```\nmodulo: 0.25\nrendezvous: 0.05\n```',
        rationale:
          'Wrong. Neither figure follows from the placement rules: modulo moves far more than a quarter, and rendezvous must move about a fifth for the new node to receive its fair share of keys.',
      },
      {
        id: 'both-most',
        text: '```\nmodulo: 0.80\nrendezvous: 0.80\n```',
        rationale:
          'Wrong. In rendezvous hashing each node\'s score for a key does not depend on the other nodes, so adding a node cannot change which of the old nodes wins. A key moves only to the new node.',
      },
    ],
    answer: 'correct',
    explanation:
      '**Modulo placement** (`hash mod N`) spreads keys evenly, but its result depends on N. Going from 4 to 5 nodes, a key stays on its node only when `h mod 4 == h mod 5`. Over any 20 consecutive hash values that is true for 0, 1, 2 and 3 only, so 4 / 20 = 20% stay and **80% move**. For a cache, that means 80% misses right after scaling out.\n\n**Rendezvous hashing** (highest random weight) scores every node for each key with `h(node + key)` and picks the highest score. A node\'s score does not depend on which other nodes exist. When node-e joins, a key changes only if node-e\'s score beats the previous winner, which happens for about 1 in 5 keys, and those keys move **to the new node**. 20% is also the minimum possible, since the new node should own a fifth of the keys.\n\nConsistent hashing on a ring with virtual nodes has the same property with a different mechanism, and is cheaper when there are many nodes, because rendezvous computes one hash per node per lookup.\n\nThe program is deterministic because it uses SHA-256 rather than Python\'s built-in `hash`, which is randomised per process for strings.',
    productionImplications:
      'With modulo placement, adding capacity to a cache cluster during a traffic peak causes a miss storm on the database behind it, the moment you can least afford it, and for a sharded store it means migrating most of the data. Use a placement scheme with minimal movement (consistent hashing, rendezvous, or a fixed number of logical partitions mapped to nodes, as many databases do) and still add nodes gradually. Note that client libraries must agree on the algorithm and node list exactly, or different clients look for the same key on different nodes.',
    misconceptions: [
      {
        claim: 'Any even hash-based distribution makes adding a node cheap.',
        correction:
          'An even spread says nothing about stability. `hash mod N` is perfectly even and moves almost every key when N changes.',
      },
      {
        claim: 'Consistent hashing means no keys move when a node is added.',
        correction: 'About 1/N of the keys must move so the new node gets its share. Good schemes move only those, and only to the new node.',
      },
    ],
    modelAnswer:
      'It prints 0.80 for modulo and 0.20 for rendezvous. With modulo, a key stays put only if its hash gives the same remainder mod four and mod five, which is four values in twenty, so eighty percent move, which for a cache is an eighty percent miss storm. With rendezvous each node\'s score for a key is independent of the others, so the only keys that move are the ones the new node wins, about a fifth, which is the minimum needed to give it a fair share.',
    followUps: [
      {
        prompt: 'Many databases split data into a fixed number of logical partitions, far more than nodes, and move whole partitions. Why?',
        difficulty: 'intermediate',
        keyPoints: [
          'The key-to-partition mapping never changes; only the partition-to-node assignment does',
          'Rebalancing moves whole partitions, which is easy to track, throttle and resume',
          'The partition count must be chosen up front with room for growth, since splitting later is harder',
        ],
      },
      {
        prompt: 'One node in a rendezvous-hashed cache has twice the memory of the others. How do you give it twice the keys?',
        difficulty: 'advanced',
        keyPoints: [
          'Use weighted rendezvous hashing, which transforms the score with the node weight, for example -weight / ln(u) with u a uniform hash in (0, 1)',
          'Or give the node several virtual identities, which is the ring-based approach',
          'Changing a weight moves keys only between that node and the others, not among the others',
        ],
      },
    ],
    prerequisites: ['Hash functions', 'Sharding'],
    versions: [{ tech: 'Python', range: '3.11+', note: 'String hash() is randomised per process, so the snippet uses hashlib for deterministic placement.' }],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 6, Rebalancing Partitions' },
      { title: 'Python documentation: hashlib', url: 'https://docs.python.org/3/library/hashlib.html', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-scaling-006',
    tags: ['online-migration', 'dual-writes', 'backfill', 'zero-downtime', 'data-stores'],
    difficulty: 'intermediate',
    format: 'order-steps',
    interaction: 'ordering',
    title: 'Moving a live table to a new data store without downtime',
    prompt:
      'A subscriptions table has outgrown its database, and the team moves it to a new, sharded store while the service keeps taking traffic. Writes are done by one service, which the team controls. They want to be able to switch back at every step until the end.\n\nPut the steps in the order that achieves this without losing or corrupting data.',
    items: [
      { id: 'dual-write', text: 'Write every change to both stores, with the old store still the source of truth.' },
      { id: 'backfill', text: 'Copy existing rows from the old store to the new one, without overwriting rows that newer dual writes have already changed.' },
      { id: 'verify', text: 'Compare the stores, for example with shadow reads and checksums, and fix differences until they agree.' },
      { id: 'reads', text: 'Serve reads from the new store, while still writing to both.' },
      { id: 'writes', text: 'Make the new store the source of truth for writes, replicating its changes back to the old store for a safety period.' },
      { id: 'remove', text: 'After a safety period, delete the old table and the dual-write code.' },
    ],
    order: ['dual-write', 'backfill', 'verify', 'reads', 'writes', 'remove'],
    explanation:
      'The sequence is built so that each step can be reversed and each step is checked before the next.\n\n1. **Dual writes first.** From this moment every new change reaches the new store. Starting the backfill before this would miss rows changed while the copy runs.\n2. **Backfill.** Copy the history. It must not overwrite newer data written by the dual writes, for example by inserting only absent rows or comparing a version column.\n3. **Verify.** Only after both the backfill and the dual writes are in place can the stores be expected to agree. Shadow reads (read both, serve the old, log differences) find bugs in the new write path without users seeing them.\n4. **Switch reads.** Reads are the less risky half: if the new store misbehaves, reads go back to the old one, which is still complete because writes still go to both.\n5. **Switch writes.** Now the new store is authoritative. Until the old store is removed, you can still return to it if you keep it updated, for example by writing back to it for a while.\n6. **Remove** the old path once nothing reads it and the team is confident.\n\nThe same expand, migrate and contract pattern is used for database schema changes and API versions.',
    productionImplications:
      'Dual writes to two stores are not atomic: one write can succeed and the other fail. Treat the old store as the truth during the migration, log or queue failed writes to the new store, and rely on verification to find what slipped through, or use change data capture from the old store instead of application dual writes. Expect the migration to take weeks for a large table, run the backfill with throttling so it does not hurt production, and give each step a metric, such as the mismatch rate from shadow reads, that decides whether to proceed.',
    misconceptions: [
      {
        claim: 'Copy the data first, then turn on dual writes.',
        correction:
          'Rows changed during the copy would be missing or stale in the new store. Start capturing changes first, then backfill without overwriting newer data.',
      },
      {
        claim: 'Switching reads and writes at the same moment is simpler and just as safe.',
        correction:
          'Switching them separately gives a step that can be undone cheaply. If reads go first, the old store stays complete and is a valid fallback.',
      },
    ],
    modelAnswer:
      'I start dual writes, with the old store as the source of truth, so every new change lands in both. Then I backfill the history without overwriting anything newer. Then I verify, with checksums and shadow reads that compare answers without serving them. Once the mismatch rate is zero, I move reads to the new store, while still writing to both, so going back is just a flag. Then I make the new store authoritative for writes, and only after a safety period do I delete the old table and the dual-write code.',
    followUps: [
      {
        prompt: 'A dual write succeeds on the old store and fails on the new one. What should the service do?',
        difficulty: 'advanced',
        keyPoints: [
          'Do not fail the user request: the old store is the source of truth during this phase',
          'Record the failure, for example in a retry queue or outbox, and repair asynchronously',
          'Rely on verification to catch anything the repair misses',
          'Change data capture from the old store avoids the problem by making the copy asynchronous and ordered',
        ],
      },
      {
        prompt: 'How would change data capture replace application dual writes here, and what new problems does it bring?',
        difficulty: 'advanced',
        keyPoints: [
          'Read the old database\'s log (for example logical replication) and apply changes to the new store in commit order',
          'No code path can forget to write, and failures are retried from the log position',
          'New problems: lag between the stores, schema mapping, handling of deletes, and running the connector reliably',
          'Reads must not switch until the lag is near zero, and the write switch needs a short pause or a fence',
        ],
      },
    ],
    prerequisites: ['Replication and backfills', 'Feature flags'],
    versions: [],
    references: [
      { title: 'Stripe engineering blog: Online migrations at scale', url: 'https://stripe.com/blog/online-migrations', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 11, Change Data Capture' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'sysdesign-scaling-007',
    tags: ['queueing', 'utilisation', 'headroom', 'latency', 'autoscaling'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Utilisation, queueing and headroom',
    prompt:
      'A team argues that its services run at 50% utilisation and could be packed much tighter to save money. Which of the following statements are **correct**? Select all that apply.',
    options: [
      {
        id: 'mm1',
        text: 'For an M/M/1 queue with a 20 ms mean service time, raising utilisation from 50% to 90% raises the mean response time from 40 ms to 200 ms.',
        rationale:
          'Correct. For M/M/1 the mean response time is S / (1 − ρ): 20 / 0.5 = 40 ms and 20 / 0.1 = 200 ms. Utilisation rose by 80%, response time by a factor of five.',
      },
      {
        id: 'linear',
        text: 'Queueing delay grows roughly in proportion to utilisation, so running at 90% instead of 50% costs about 80% more latency.',
        rationale:
          'Wrong. Waiting time grows with ρ / (1 − ρ), which is gentle at low utilisation and explodes as utilisation approaches 100%. The last 10 to 20 points are the expensive ones.',
      },
      {
        id: 'averaging',
        text: 'A fleet averaging 55% CPU over five-minute samples can still saturate for seconds at a time, so requests queue during bursts the dashboard does not show.',
        rationale:
          'Correct. Averaging over minutes hides bursts. Queues form on the timescale of the requests, milliseconds to seconds, so short saturation increases tail latency even though the average shows headroom.',
      },
      {
        id: 'pooling',
        text: 'At the same utilisation per worker, one queue shared by 8 workers gives a lower mean wait than 8 separate single-worker queues.',
        rationale:
          'Correct. With a shared queue no worker sits idle while work waits elsewhere. This pooling effect is why one larger pool usually beats many small partitioned ones.',
      },
      {
        id: 'cpu-scaling',
        text: 'For an I/O-bound service whose requests wait for a fixed-size database connection pool, autoscaling on CPU utilisation reliably adds capacity before latency rises.',
        rationale:
          'Wrong. The bottleneck is the connection pool or the database, and CPU stays low while requests queue for connections. Scaling on CPU reacts late or not at all, and adding instances may add connections that the database cannot serve.',
      },
      {
        id: 'p99-means-cpu',
        text: 'A rising p99 latency means the service is short of CPU, so adding instances is the right first response.',
        rationale:
          'Wrong. Tail latency also rises from garbage collection, lock contention, a slow dependency, a hot partition or a noisy neighbour. Adding instances helps only when the service itself is saturated.',
      },
    ],
    answer: ['mm1', 'averaging', 'pooling'],
    explanation:
      'Queueing theory gives the shape of the curve even when the exact model does not fit.\n\nFor the simplest model, M/M/1 (random arrivals, random service times, one server), the mean response time is **T = S / (1 − ρ)**, where S is the mean service time and ρ the utilisation. At 50% the response time is twice the service time; at 90%, ten times; at 95%, twenty times. Real services differ in detail, but the hockey stick is universal: latency is flat for a long time and then rises steeply.\n\nTwo consequences matter for capacity planning:\n\n- **Measure utilisation at the timescale of queueing.** A five-minute average of 55% can contain seconds at 100%. Bursts, not averages, decide the tail.\n- **Pooling helps.** Several workers sharing one queue (M/M/c) wait much less than the same workers each with their own queue, because idle capacity is never stranded.\n\nAnd two traps: scaling signals must track the real bottleneck (connections, threads, queue length), not a convenient metric like CPU, and a rising p99 is a symptom with many causes, not a proof of CPU shortage.\n\nSo the team can pack tighter, but the target should come from measured latency at each utilisation level, not from the idea that idle capacity is waste.',
    productionImplications:
      'Pick utilisation targets from load tests that plot latency against throughput, and keep headroom for failure (the loss of an instance or zone shifts its load onto the rest), for bursts and for deploys. Autoscale on the signal that saturates first, such as concurrency, queue depth or connection pool wait time, and measure at short intervals. When cost pressure argues for higher utilisation, offer the trade explicitly: for example, 70% target with a known p99 increase and a load-shedding policy for spikes.',
    misconceptions: [
      {
        claim: 'A server at 50% utilisation is wasting half its capacity.',
        correction:
          'The spare half is what keeps queueing delay low and absorbs bursts and failures. Removing it trades money for latency and resilience, which may or may not be the right trade.',
      },
      {
        claim: 'CPU utilisation is the universal signal for scaling.',
        correction: 'Only for CPU-bound services. Services that wait on I/O, pools or locks saturate with low CPU.',
      },
    ],
    modelAnswer:
      'I would push back on the idea that fifty percent is waste. Queueing delay is not linear: in the simplest model response time is service time divided by one minus utilisation, so going from fifty to ninety percent turns forty milliseconds into two hundred. Five-minute CPU averages also hide second-long saturation, which is what users feel in the tail. And sharing one queue across workers beats partitioning them. So I would load test to find the latency curve, set the target from that plus headroom for losing a zone, and autoscale on whatever saturates first, which for an I/O-bound service is often the connection pool, not CPU.',
    followUps: [
      {
        prompt: 'Using the M/M/1 formula, what utilisation keeps the mean response time at or below three times the service time?',
        difficulty: 'intermediate',
        keyPoints: [
          'S / (1 − ρ) ≤ 3S gives 1 − ρ ≥ 1/3',
          'ρ ≤ 2/3, about 67%',
          'Percentiles grow faster than the mean, so a p99 target needs more headroom',
        ],
      },
      {
        prompt: 'Which signal would you autoscale an I/O-bound service on, and how do you keep scaling out from overloading its database?',
        difficulty: 'advanced',
        keyPoints: [
          'Concurrency per instance, request queue depth, or time spent waiting for a pool connection',
          'Total database connections grow with instances: cap them with a pooler or a per-instance pool sized from the database limit',
          'Set a maximum instance count derived from the downstream capacity',
          'Prefer shedding load to scaling into a saturated dependency',
        ],
      },
    ],
    prerequisites: ['Utilisation', 'Latency percentiles', 'Autoscaling'],
    versions: [],
    references: [
      { title: 'Systems Performance, 2nd edition (Gregg)', kind: 'book', locator: 'Chapter 2, Methodologies: Queueing Theory' },
      { title: 'Site Reliability Engineering, chapter 21: Handling Overload', url: 'https://sre.google/sre-book/handling-overload/', kind: 'book' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: 'e886abe06c3e0a33', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against an executed Python calculation (M/M/1 response time 40 ms and 200 ms; mean wait 4.00 service times in 8 separate queues against 0.29 in one shared M/M/8 queue at 80% utilisation).' },
  },
  {
    id: 'sysdesign-scaling-008',
    tags: ['multi-region', 'active-active', 'disaster-recovery', 'rto-rpo', 'trade-offs', 'cost'],
    difficulty: 'expert',
    format: 'case-study',
    interaction: 'open',
    title: 'Responding to a request for active-active across two regions',
    prompt:
      'An online retailer runs its order platform in one cloud region across three availability zones: stateless services, a PostgreSQL primary with replicas, Kafka, and calls to an external payment provider. Peak load is about 2,000 orders per minute. Last month a regional outage of the cloud provider stopped all sales for three hours.\n\nThe CTO asks your team to "make the platform active-active in two regions so this never happens again". As the staff engineer, how do you respond? Cover the questions you ask, the options, their costs and risks, your recommendation and how you would prove it works.',
    rubric: [
      { id: 'targets', text: 'Turns "never again" into recovery targets: acceptable downtime (RTO) and data loss (RPO) for a regional outage, based on the cost of downtime and how often regional outages happen', weight: 3, level: 'must' },
      { id: 'options', text: 'Lays out the spectrum: backup and restore, pilot light, warm standby (active-passive with asynchronous replication), and active-active, with what each achieves', weight: 3, level: 'must' },
      { id: 'data', text: 'Identifies data as the hard part: asynchronous cross-region replication means some data loss on failover; synchronous replication adds tens of milliseconds to every write', weight: 3, level: 'must' },
      { id: 'invariants', text: 'Names the invariants that do not tolerate two writers, such as stock levels, order state and payment status, and explains why multi-writer active-active needs conflict resolution or partitioning', weight: 2, level: 'senior' },
      { id: 'failover', text: 'Designs the failover decision: who or what decides, how split brain is prevented (fencing, a single authority), and how the system fails back', weight: 2, level: 'senior' },
      { id: 'dependencies', text: 'Checks the dependencies that also need to survive: DNS and traffic steering, identity, secrets, CI/CD, the payment provider, and the cloud control plane during the outage', weight: 2, level: 'senior' },
      { id: 'cost', text: 'Estimates the cost: a second full-capacity environment for active-active, cross-region data transfer, slower delivery and more complex operations', weight: 2, level: 'senior' },
      { id: 'recommend', text: 'Makes a phased recommendation, for example warm standby first, with an option to partition customers by home region later, and ties it to the agreed targets', weight: 2, level: 'staff' },
      { id: 'prove', text: 'Proves the capability with regular failover drills in production-like conditions, runbooks and measured recovery times, since an untested standby is not a standby', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Agrees to active-active without asking for recovery targets or cost of downtime',
      'Assumes a multi-master database solves consistency of stock and payments automatically',
      'Ignores the data loss of asynchronous replication or the latency of synchronous replication',
      'Leaves failover to automatic health checks without addressing split brain',
      'Never mentions testing failover',
    ],
    explanation:
      '**Start with the goal, not the topology.** "Never again" has to become a recovery time objective and a recovery point objective for a regional outage, weighed against the cost of downtime: three hours at the peak rate of 2,000 orders per minute is up to about 360,000 orders delayed or lost (less if the outage fell outside peak hours). Regional outages are rare; zone outages, bad deploys and data corruption are not, and multi-region does not help with the latter two unless designed for them.\n\n**The options**, in increasing cost and complexity:\n\n- **Backup and restore** in another region: the slowest recovery, because infrastructure is redeployed and data restored; data loss is up to the last backup copied across.\n- **Pilot light**: data replicated continuously, core infrastructure present, application servers switched off. They must be switched on and scaled up during failover, so recovery takes longer than with warm standby.\n- **Warm standby**: a scaled-down but fully functional copy that can take traffic at reduced capacity at once and only needs to scale up. With asynchronous database and Kafka replication, data loss is whatever the replication lag is at that moment, typically seconds or less.\n- **Active-active**: both regions take traffic, which can bring recovery close to zero for most disasters. Either each customer has a home region (data partitioned, each partition single-writer, failover moves partitions), or every region writes everything, which requires conflict resolution (for example last-writer-wins, which discards one of two concurrent updates).\n\nHow long each takes in practice depends on the implementation, so state your own measured numbers rather than quoting category averages.\n\n**Data is the hard part.** Synchronous replication between regions adds at least one cross-region round trip, often tens of milliseconds or more, to every commit; asynchronous replication loses the writes not yet replicated, in proportion to the lag at failover. Stock reservations, order state transitions and payment status are invariants that two independent writers break: two regions can each sell the last item. Active-active with multiple writers therefore needs either partitioned ownership or data types that merge safely, which most of this domain does not have.\n\n**Failover itself is a design problem**: someone must decide that a region is down (automatic failover on health checks can fire on a false alarm, so many teams automate the steps but keep the decision manual), the old primary must be fenced so it cannot keep accepting writes, and traffic steering, identity, secrets and deployment tooling must work without the failed region. The payment provider must also be reachable, and payments in flight need reconciliation.\n\n**A sound recommendation** is usually phased: warm standby that meets an agreed target such as RTO under 30 minutes and RPO under a minute, practised quarterly; then, if the business case holds, active-active by customer home region for the parts that need it. It costs significantly less than full active-active and removes most of the risk.',
    productionImplications:
      'The most common failure of multi-region setups is that failover was never exercised and does not work when needed: configuration drifted, capacity in the standby region was not available, or a hidden dependency still pointed at the failed region. Regular game days, running production from the second region for a period, are what make the investment real. Monitor replication lag continuously, because it is your actual RPO at any moment, and treat cross-region data transfer as a recurring cost line.',
    misconceptions: [
      {
        claim: 'Active-active is simply two copies of the system behind global load balancing.',
        correction:
          'Stateless services are easy to duplicate. Data with invariants is not: two regions writing independently will violate stock, ordering and payment rules unless ownership is partitioned or conflicts are resolved.',
      },
      {
        claim: 'Multi-region deployment makes the platform immune to outages.',
        correction:
          'It addresses regional infrastructure failures. Bad deploys, data corruption and dependency failures replicate to every region unless releases and backups are designed for them too.',
      },
    ],
    modelAnswer:
      'I would take the concern seriously but reframe the request. First I would agree targets: how long can we be down in a regional outage and how much data can we lose, given that three hours at peak rate could have cost us up to about 360,000 orders. Then I would show the options: backup and restore, pilot light, warm standby and active-active, with recovery time, data loss and cost for each, using numbers we measure.\n\nThe crux is the data. Cross-region synchronous replication adds at least a cross-region round trip, often tens of milliseconds, to every commit; asynchronous means losing whatever has not replicated, typically seconds, on failover. And our core data has invariants, stock, order state, payment status, that two writing regions would break, so true active-active means partitioning customers by home region or building conflict resolution, which is a large, risky project.\n\nMy recommendation would be phased: a warm standby with asynchronous replication, fenced failover and a target like thirty minutes recovery and under a minute of data loss, plus making DNS, identity, secrets and deployment work without the primary region. We prove it with quarterly drills where we actually run from the second region. If the business still needs more after that, we look at active-active per home region for the order path. I would also point out that zone failures and bad releases cause more downtime than regions, so part of the budget should go there.',
    followUps: [
      {
        prompt: 'During a failover drill, the old primary region comes back after 10 minutes, and some orders written there were never replicated. What do you do with them?',
        difficulty: 'expert',
        keyPoints: [
          'Fencing should have stopped the old primary from accepting writes; this shows that fencing failed or came too late',
          'The unreplicated orders must be recovered from the old primary\'s log, not discarded',
          'Reconcile each one against the new primary: stock may have been sold twice, payments may exist without orders',
          'Resolve per business rules, with customer communication, and fix fencing before the next drill',
        ],
        modelAnswer:
          'First, it tells me fencing failed, because the old primary should not have been able to accept writes once we failed over. For the orders themselves, I would extract them from the old primary\'s write-ahead log and reconcile each against the new primary: was the stock sold again, was the payment captured. Some will apply cleanly, some need a refund or a customer contact. They must not be silently dropped. Then the action item is to make fencing reliable, for example by revoking the old region\'s write access at the traffic and credential level, and to rerun the drill.',
      },
      {
        prompt: 'How would you partition customers by home region for active-active, and what happens to a customer whose home region fails?',
        difficulty: 'expert',
        keyPoints: [
          'Assign each customer to a home region that owns their writes; route requests by customer id',
          'Replicate each region\'s data asynchronously to the other as a standby copy',
          'On failure, promote the standby copy of the failed region\'s partitions in the surviving region, accepting the RPO of the replication lag',
          'Shared data such as global stock needs its own owner or a per-region allocation of stock',
        ],
        modelAnswer:
          'Each customer gets a home region that owns their writes, and the routing layer sends their requests there by customer id. Each region replicates its partitions asynchronously to the other. When a region fails, the survivor promotes its copy of the failed region\'s partitions and starts serving those customers, losing whatever had not replicated yet. The hard part is shared data like stock: I would either keep one owner for stock with a fallback, or allocate stock quotas per region so each region can sell without asking the other, and rebalance quotas periodically.',
      },
    ],
    prerequisites: ['Replication', 'Recovery time and recovery point objectives', 'Availability zones'],
    versions: [],
    references: [
      { title: 'AWS whitepaper: Disaster recovery options in the cloud', url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html', kind: 'official', locator: 'Backup and restore; Pilot light; Warm standby; Multi-site active/active (read local, write global, write local, write partitioned)' },
      { title: 'AWS Well-Architected Reliability Pillar: Disaster Recovery (DR) objectives', url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html', kind: 'official', locator: 'RTO and RPO definitions' },
      { title: 'PostgreSQL documentation: High availability, load balancing and replication', url: 'https://www.postgresql.org/docs/current/warm-standby.html', kind: 'official', locator: '26.2.8 Synchronous Replication' },
      { title: 'Designing Data-Intensive Applications, first edition (Kleppmann)', kind: 'book', locator: 'Chapter 5, Multi-Leader Replication' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', checks: ['explanation', 'rubric', 'references', 'claims'], by: 'second-model', limitations: 'DR strategies, RTO and RPO, async and sync replication and failover caution were checked against AWS and PostgreSQL docs. Recovery times are not quoted. The recommendation and cost reasoning are judgement, read for balance.', fingerprint: '4c7a1077aab4e68c' },
  },
  {
    id: 'sysdesign-scaling-009',
    tags: ['cpu-pipeline', 'throughput', 'latency', 'instruction-level-parallelism'],
    difficulty: 'intermediate',
    format: 'complexity',
    interaction: 'numeric',
    title: 'Cycles for a stream of instructions in a pipeline',
    prompt:
      'A simple processor has a **5-stage pipeline** (fetch, decode, execute, memory access, write back). Every stage takes one clock cycle, a new instruction enters the pipeline every cycle, and **nothing ever stalls**: the 1,000 instructions are independent, with no branches and no cache misses.\n\nHow many cycles pass from the start of the first instruction until the last of the 1,000 instructions has completed?',
    unit: 'cycles',
    expected: 1004,
    fullWithinPct: 1,
    explanation:
      'The first instruction needs all 5 cycles to travel through the stages. After that, the pipeline is full and one instruction completes every cycle, so the remaining 999 complete in 999 more cycles: 5 + 999 = **1,004** cycles, or k + n - 1 for k stages and n instructions.\n\nWithout overlap each instruction would occupy the processor for 5 cycles, which gives 5,000 cycles for the same work. The speedup approaches the number of stages (here 4.98x). Pipelining raises **throughput**, the instructions completed per cycle. It does not shorten the **latency** of one instruction, which is still 5 cycles or slightly more.',
    productionImplications:
      'The ideal rate of about one instruction per cycle is the best case. Real programs fall below it whenever the pipeline stalls: on data that is not yet available, on mispredicted branches and on cache misses. That is why "the CPU is busy" says little about how much useful work is done, and why instructions per cycle is a more informative counter than CPU utilisation.',
    misconceptions: [
      {
        claim: 'A 5-stage pipeline makes each instruction 5 times faster.',
        correction: 'Each instruction still takes at least 5 cycles. The gain is that a new one completes every cycle, a throughput gain.',
      },
      {
        claim: 'The answer is 5 x 1,000 = 5,000, since each instruction passes 5 stages.',
        correction: 'Stages of different instructions overlap. Only the first instruction pays the full fill time of the pipeline.',
      },
    ],
    modelAnswer:
      'The first instruction takes five cycles to get through the stages. After that the pipeline is full, so one instruction finishes each cycle and the other 999 take 999 more cycles, which makes 1,004. Without pipelining it would be 5,000, so throughput improves nearly fivefold, while the latency of a single instruction stays at five cycles.',
    followUps: [
      {
        prompt: 'Name three things that stop real code from reaching one instruction per cycle.',
        difficulty: 'intermediate',
        keyPoints: [
          'Data hazards: an instruction needs a result that an earlier one has not produced yet',
          'Control hazards: a mispredicted branch discards the work fetched down the wrong path',
          'Memory stalls: a cache miss leaves the instruction waiting for data',
        ],
      },
    ],
    prerequisites: ['Clock cycles', 'Throughput versus latency'],
    versions: [],
    references: [
      {
        title: 'Instruction pipelining: overlapping stages, hazards, stalls and flushes',
        url: 'https://en.wikipedia.org/wiki/Instruction_pipelining',
        kind: 'article',
      },
    ],
    hints: ['How long until the first instruction completes, and what is the completion rate after that?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: '6d085b3ab7c0325a',
      limitations:
        '5 + 999 = 1,004 cycles (k + n - 1), 5,000 without overlap and the 4.98x speedup computed in Python 3.11; throughput versus latency and hazards checked against the fetched Wikipedia pipelining page. Not verified: Wikipedia does not state the k + n - 1 formula.',
    },
  },
  {
    id: 'sysdesign-scaling-010',
    tags: ['branch-prediction', 'cpu-pipeline', 'performance', 'sorted-data'],
    difficulty: 'intermediate',
    format: 'single-choice',
    interaction: 'single',
    title: 'Why the same loop runs faster on sorted data',
    prompt:
      'A service sums the `amount` of every record whose `amount` is at least 500 in an array of 10 million records, using a plain loop with an `if`. The records arrive in random order. A developer sorts the array by `amount` first (the sort is done outside the timed section). The filter loop, which performs exactly the same comparisons and additions on the same array, becomes about three times faster, and hardware counters show far fewer branch mispredictions.\n\nWhich explanation fits best?',
    options: [
      {
        id: 'predictor',
        text: 'On random data the `if` is unpredictable, so the processor often guesses wrong and discards speculative work. Sorted data gives long runs of one outcome, which the predictor gets right.',
        rationale:
          'Correct. A mispredicted branch flushes the pipeline, which costs on the order of 10 to 20 cycles. Sorting changes the data pattern, not the number of operations, so the predictor stops missing.',
      },
      {
        id: 'cache',
        text: 'Sorted values are stored closer together, so more of them fit in the CPU cache and the loop causes far fewer cache misses than it did on the random order.',
        rationale:
          'The loop still reads the same 10 million records in the same sequential order; sorting does not change how many cache lines are touched. Cache misses are not what the counters show.',
      },
      {
        id: 'fewer-comparisons',
        text: 'On sorted data the loop makes fewer comparisons, because once a value is below 500 all the following ones can be skipped by the loop.',
        rationale:
          'The loop in the question has no early exit: it still compares every record. The number of comparisons is identical, as the prompt states.',
      },
      {
        id: 'memory-bandwidth',
        text: 'Sorting moves the array into a faster level of memory, so the loop is limited by memory bandwidth much less often than before.',
        rationale:
          'Sorting rearranges values within the same memory. It does not move the array to a different level of the memory hierarchy.',
      },
    ],
    answer: 'predictor',
    explanation:
      'A pipelined CPU starts later instructions before an earlier branch is resolved, so it must **predict** which way the branch goes. A correct guess costs nothing. A wrong guess means the speculative work is thrown away and the pipeline restarts from the correct path, a penalty of about 10 to 20 cycles on modern processors. For a branch whose outcome is random, about half the guesses are wrong; for a branch that goes the same way for long stretches, almost none are.\n\nSorting makes the comparison outcome a long run of "no" followed by a long run of "yes". Nothing else changes, which is the clue: same work, same memory, different speed. The effect can disappear if the compiler or JIT turns the `if` into a branch-free conditional move; it depends on the code generated, so measure rather than assume.',
    productionImplications:
      'Data-dependent branches in hot loops (filters, parsing, validation, comparators) can cost several times more on unpredictable data. Profiling counters such as branch-misses show it. Remedies are to restructure data so that branches become predictable (sorting, partitioning, bucketing), to use branch-free forms where the compiler allows, and to benchmark with realistic data, since a benchmark on sorted or constant input hides the cost.',
    misconceptions: [
      {
        claim: 'If two loops do the same operations, they run at the same speed.',
        correction: 'Speed also depends on how well the hardware can predict and overlap the work. The same instructions can run at very different rates on different data.',
      },
      {
        claim: 'A faster loop on sorted data must come from the cache.',
        correction: 'Cache effects come from the memory access pattern. Here the access pattern is the same; the branch pattern changed.',
      },
    ],
    modelAnswer:
      'It is branch prediction. The processor speculates past the if, and when it guesses wrong it flushes the pipeline, which costs on the order of ten to twenty cycles. With random amounts the branch is close to a coin flip, so it mispredicts often. Sorted, the outcomes come in two long runs, so the predictor is almost always right. The hardware counters showing fewer branch misses confirm it, and I would check that a conditional move is not hiding the effect.',
    followUps: [
      {
        prompt: 'The array must stay in arrival order. How could you still avoid mispredictions in this loop?',
        difficulty: 'advanced',
        keyPoints: [
          'Write the condition as arithmetic or a conditional move so there is no branch to predict, if the compiler or JIT supports it',
          'Or partition once and reuse: sort or bucket a copy if the filter runs many times',
          'Measure with realistic data and branch-miss counters before and after',
        ],
      },
    ],
    prerequisites: ['Instruction pipeline', 'Cache lines'],
    versions: [],
    references: [
      {
        title: 'Branch predictor: prediction, misprediction penalty and flushing',
        url: 'https://en.wikipedia.org/wiki/Branch_predictor',
        kind: 'article',
      },
      {
        title: 'Instruction pipelining: control hazards and flushes',
        url: 'https://en.wikipedia.org/wiki/Instruction_pipelining',
        kind: 'article',
      },
    ],
    hints: ['The array, the comparisons and the additions are all unchanged. What does change between the two runs?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: 'a427ec725b1b32bf',
      limitations:
        'Key checked: the 10 to 20 cycle misprediction delay and flush are on the fetched Wikipedia branch-predictor and pipelining pages; the loop is a scenario, the 3x speedup is not measured. Not verified: no benchmark was run, and the JIT conditional-move caveat was not checked.',
    },
  },
  {
    id: 'sysdesign-scaling-011',
    tags: ['hdd', 'random-io', 'iops', 'storage', 'latency'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Random reads per second from one spinning disk',
    prompt:
      'A 7,200 rpm hard disk has an average **seek time of 9 ms** and an average **rotational latency of 4.17 ms** (half a revolution). After the head is positioned, the time to transfer one 4 KB block is negligible. Each read is at a random location.\n\nAt most how many random 4 KB reads per second can one disk perform?',
    unit: 'reads per second',
    expected: 76,
    fullWithinPct: 5,
    partialWithinFactor: 2,
    explanation:
      'Every random read pays the seek and the rotational wait before any data moves: 9 ms + 4.17 ms = 13.17 ms. One second holds 1,000 / 13.17 = about **76** such reads. The result is an upper bound for one request at a time, since transfer time was ignored.\n\nCompare an SSD, which has no moving parts: the SSD article gives random access times of roughly 0.05 to 0.2 ms for consumer NAND drives, so one request at a time reaches thousands of reads per second. Sequential access avoids most seeks, which is why disks suit append-only logs far better than scattered updates.\n\nThe average rotational latency of 4.17 ms at 7,200 rpm is half of 60 / 7,200 s; both the seek and the rotation figures are from the cited article, and the division was computed in Python 3.11.',
    productionImplications:
      'Random I/O on spinning disks caps database and index workloads at about a hundred operations per second per spindle, which is why older systems used many disks, large caches and sequential logs. On SSDs the cap is far higher but not unlimited, and cloud volumes add provisioned IOPS and throughput limits. Look at IOPS and latency, not only throughput, when sizing storage for a random-access workload.',
    misconceptions: [
      {
        claim: 'A disk that reads 150 MB per second can do 150 MB / 4 KB, about 37,000 random reads per second.',
        correction: 'The throughput figure applies to sequential reads. Random reads are limited by positioning time, so the same disk delivers a small fraction of that.',
      },
      {
        claim: 'Rotational latency is the time of a full revolution.',
        correction: 'On average the wanted sector is half a revolution away, so the average wait is half of 60 / rpm.',
      },
    ],
    modelAnswer:
      'Each random read costs a seek of about nine milliseconds plus on average half a revolution, 4.17 milliseconds at 7,200 rpm, so about 13 milliseconds. One second divided by 13.17 milliseconds is roughly 76 reads per second. An SSD has no moving parts and answers in tens to hundreds of microseconds, so it handles thousands of times more random reads, which is why random-access workloads moved to flash.',
    followUps: [
      {
        prompt: 'A workload needs 3,800 random reads per second from spinning disks. Roughly how many disks does that need, and what else could you do?',
        difficulty: 'intermediate',
        keyPoints: [
          'About 3,800 / 76 = 50 disks, if the load spreads evenly',
          'Cache the hot data in memory, use SSDs, or make the access pattern sequential (batching, log-structured storage)',
        ],
      },
    ],
    prerequisites: ['Latency versus throughput', 'Memory hierarchy'],
    versions: [],
    references: [
      {
        title: 'Hard disk drive performance characteristics: seek time and rotational latency',
        url: 'https://en.wikipedia.org/wiki/Hard_disk_drive_performance_characteristics',
        kind: 'article',
      },
      {
        title: 'Solid-state drive: random access times compared with hard disks',
        url: 'https://en.wikipedia.org/wiki/Solid-state_drive',
        kind: 'article',
      },
    ],
    hints: ['What must the disk do before it can read the block, and how long does that take on average?'],
    estimatedSeconds: 90,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['key', 'distractors', 'explanation', 'claims'],
      fingerprint: '63d8af1e8e24a139',
      limitations:
        '9 + 4.17 = 13.17 ms and 76 reads per second computed in Python 3.11; seek 9 ms (desktop) and rotational latency per rpm checked against the fetched Wikipedia HDD page; SSD 0.05 to 0.2 ms from a page summary. Not verified: the 3,800 reads follow-up divides to 50 only.',
    },
  },
  {
    id: 'sysdesign-scaling-012',
    tags: [
      'partitioning',
      'partition-key',
      'skew',
      'multi-tenant',
      'ordering',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Choosing a partition key for a workplace chat service',
    prompt: 'Tern Chat, a fictional workplace messaging service, stores messages in a partitioned store and publishes them on a partitioned log. Facts:\n\n- 2,000 customer organisations; 3,000 messages per second at peak in total.\n- The largest organisation produces 12% of all messages (about 360 per second at peak); the median organisation produces under 1 per second.\n- The busiest single channel, a company-wide announcement channel with bots, peaks at 40 messages per second.\n- Main reads: the latest messages of one channel, in order; search within one organisation; export and deletion of one organisation\'s data on request.\n- Each partition comfortably handles 500 writes per second; there are 32 partitions today.\n\nCandidates for the partition key are the organisation id, the channel id, and the user id. Choose one, or a combination, and justify it. More than one answer can be defended; what matters is the reasoning.',
    rubric: [
      {
        id: 'patterns',
        text: 'Starts from the access patterns and ordering needs: per-channel order for reading the latest messages, per-organisation scope for search, export and deletion',
        weight: 2,
        level: 'must',
      },
      {
        id: 'skew-numbers',
        text: 'Uses the numbers: keying by organisation puts about 360 writes per second (72% of one partition) on one partition and grows with that customer; keying by channel keeps the busiest key at 40 per second',
        weight: 3,
        level: 'must',
      },
      {
        id: 'ordering',
        text: 'Notes that keying by channel (or by organisation) keeps per-channel order on one partition, whereas keying by user spreads a channel over many partitions and loses its order',
        weight: 3,
        level: 'must',
      },
      {
        id: 'tenant-ops',
        text: 'Explains the cost of the chosen key\'s weak side: for channel id, organisation-wide search, export and deletion fan out over every partition and need a per-organisation index or job; for organisation id, a hot tenant needs splitting and isolation is bought with uneven load',
        weight: 2,
        level: 'must',
      },
      {
        id: 'defensible',
        text: 'Defends a choice with its trade-off, for example channel id with an organisation index, or organisation id with large customers split by channel, and says when each is better',
        weight: 3,
        level: 'senior',
      },
      {
        id: 'change',
        text: 'Plans for change: how a growing customer or a hot channel would be handled (dedicated partitions, splitting) and what adding partitions does to key placement and ordering, and states each remedy\'s cost in per-key ordering, read fan-out and migration risk',
        weight: 2,
        level: 'staff',
      },
    ],
    redFlags: [
      'Chooses user id without addressing per-channel ordering',
      'Chooses organisation id without noticing the largest customer\'s share of one partition',
      'Ignores organisation-wide deletion and export',
    ],
    explanation: '**Access patterns decide.** Reading a channel needs its messages in order, so all messages of a channel should be on one partition. Search, export and deletion are scoped to one organisation.\n\n**Organisation id** keeps each organisation together, which makes its operations simple and isolates customers. But the largest customer alone puts about 360 writes per second on one partition, 72% of its capacity, and that customer is likely to grow; meanwhile partitions with many small customers sit idle. It works if large customers are split further, for example by channel, which makes the key scheme two-level.\n\n**Channel id** spreads load evenly: the busiest key is 40 writes per second, 8% of a partition, and per-channel order is kept. The cost is that organisation-wide operations touch every partition, so they need a per-organisation index (for search) and fan-out jobs (for export and deletion).\n\n**User id** spreads load but scatters every channel across partitions, so reading the latest messages in order needs a merge across partitions; it fits the reads poorly.\n\nBoth channel id with an organisation index and organisation id with large customers split by channel can be defended. Under hash-mod-N partitioning, such as a log\'s default partitioner, adding partitions moves most keys, so per-key order across the change needs care. Creating many more partitions than nodes at the start, and moving whole partitions between nodes, avoids rehashing.',
    productionImplications: 'Partition keys are among the most expensive decisions to change, because changing them means moving all data. Choosing with the largest tenant and the hottest key in view, and with a plan for when they grow, avoids a forced migration under load.',
    misconceptions: [
      {
        claim: 'The partition key with the most distinct values is always best.',
        correction: 'Distinct values spread load, but the key must also keep together what must be read together or kept in order. User id has many values and breaks channel order.',
      },
    ],
    modelAnswer: 'The main read is the latest messages of a channel in order, so a channel must live on one partition; search, export and deletion are per organisation. Keying by organisation would put about 360 writes per second from the largest customer on one partition, 72% of its 500, and that customer will grow, while many partitions hold only small customers. Keying by user would spread every channel and lose its order. I would key messages by channel: the busiest channel is 40 writes per second, 8% of a partition, and per-channel order is preserved. The price is that organisation-wide operations touch all partitions, so I would maintain a per-organisation search index fed from the log and run export and deletion as fan-out jobs over all partitions, tracked per organisation until complete. If a single channel ever approached a partition\'s capacity, I would isolate it on a dedicated partition. Organisation id with large customers split by channel is also defensible, especially if tenant isolation matters more than even load; I would choose it if customers demanded data placement per organisation. Adding partitions under hash-mod-N remaps most channels, so I would start with more partitions than nodes and grow by moving whole partitions to new nodes; if the count must change, I would drain affected channels during the cut-over.',
    followUps: [
      {
        prompt: 'A customer asks for their data to be stored only in a specific region. How does your choice of key affect this?',
        difficulty: 'advanced',
        keyPoints: [
          'Placement by region is a per-organisation property',
          'With channel keys, route organisations to a regional cluster first, then partition by channel inside it',
          'The organisation-to-region mapping becomes part of routing',
          'Moving an organisation between regions is a migration with its own cut-over',
        ],
        modelAnswer: 'Region is a per-organisation property, so routing must first choose a cluster by organisation and only then partition by channel within that cluster. The organisation-to-region mapping becomes part of every write and read path. Moving an organisation to another region later is a migration: copy, catch up from the log, cut over, and delete the old copy.',
      },
    ],
    prerequisites: [
      'Hash partitioning',
      'Hot partitions',
    ],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann, Designing Data-Intensive Applications (1st edition)',
        kind: 'book',
        locator: 'Chapter 1 (describing load) and Chapter 6 (partitioning)',
      },
    ],
    estimatedSeconds: 900,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: '1ba54bd9f1a47342',
      limitations:
        "Part 7A. Second-model review, two rounds; arithmetic recomputed in Python; claims checked against RFC 9110, 9457, 6585, the IETF idempotency-key draft, the Google SRE book and the OWASP threat modelling cheat sheet (from model knowledge where not fetched). Findings applied, the last verbatim. Design choices are judgement. No human review.",
    },
  },
  {
    id: 'sysdesign-scaling-013',
    tags: [
      'operability',
      'security',
      'cost',
      'threat-modelling',
      'slo',
      'production-readiness',
    ],
    difficulty: 'advanced',
    format: 'case-study',
    interaction: 'open',
    title: 'Operability, security and cost of a reminder service, assessed separately',
    prompt: 'Brindle Pharmacies, a fictional chain, has built a prescription-reminder service. Its design, already agreed:\n\n- A web form where patients register a phone number and consent to reminders; data in one PostgreSQL database (names, phone numbers, medicine names, due dates).\n- A scheduler job, every 5 minutes, that selects due reminders and sends SMS through an external SMS provider\'s API, using an API key.\n- About 200,000 patients; about 30,000 reminders a day, mostly sent between 08:00 and 10:00.\n- Fictional prices for this exercise: each SMS costs 0.04 units; the database costs 400 units a month; compute costs 150 units a month.\n\nThe team asks for three separate assessments before launch. Answer each under its own heading:\n\n1. **Operability:** how will the team know it works, what will they do when it does not, and which gaps block launch?\n2. **Security and privacy:** what can go wrong, and what are the most important controls?\n3. **Cost:** what does it cost per month and per reminder, what drives it, and what would you watch?',
    rubric: [
      {
        id: 'ops-slo',
        text: 'Operability: defines a user-centred objective, for example the share of due reminders sent within 15 minutes, and alerts on it and on the job not running, rather than on CPU alone',
        weight: 3,
        level: 'must',
      },
      {
        id: 'ops-failure',
        text: 'Operability: covers the failure modes that matter: provider errors and throttling with bounded retries; duplicate sends after a crash, limited by a send-intent row under a unique key written before the provider call and reconciled rather than resent (with a provider-side client reference where supported); a job that overlaps itself; and a backlog after an outage',
        weight: 3,
        level: 'must',
      },
      {
        id: 'ops-runbook',
        text: 'Operability: names runbooks and evidence: pausing sends, replaying missed reminders, a tested restore of the database, and a rollback for releases',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'ops-blockers',
        text: 'Operability: classifies findings as launch blockers, each tied to a failure mode (for example no alert on a stalled job, an untested restore), or as risks accepted with an owner and a review date',
        weight: 2,
        level: 'senior',
      },
      {
        id: 'sec-threats',
        text: 'Security: identifies the main threats with trust boundaries: exposure of health-related personal data, theft or misuse of the SMS API key, abuse of the registration form to send messages to other people\'s numbers, and insider access',
        weight: 3,
        level: 'must',
      },
      {
        id: 'sec-controls',
        text: 'Security: proposes controls matched to those threats: confirming the phone number before sending, least-privilege and rotated secrets, encryption and access logging, minimal message content (no medicine names in SMS), and retention limits',
        weight: 3,
        level: 'must',
      },
      {
        id: 'cost-calc',
        text: 'Cost: computes about 900,000 SMS a month at 0.04 = 36,000 units, plus 550 units of infrastructure, about 36,550 units a month and about 0.04 units per reminder (36,550 / 900,000), assuming one SMS segment per reminder, and identifies SMS as about 98% of the cost',
        weight: 3,
        level: 'must',
      },
      {
        id: 'cost-watch',
        text: 'Cost: says what to watch and change: duplicate or failed-but-billed sends, multi-part messages that cost more, channel alternatives such as app notifications or e-mail where patients agree, and a budget alert',
        weight: 2,
        level: 'senior',
      },
    ],
    redFlags: [
      'Mixes the three assessments so none is complete',
      'Puts medicine names in SMS text without considering who can read the phone',
      'Spends the cost discussion on servers when SMS dominates',
      'Monitors only infrastructure metrics',
    ],
    explanation: 'The three lenses ask different questions about the same design, which is why they are assessed separately.\n\n**Operability** asks whether the team will know the service works and can act when it does not. The objective is what patients experience: reminders sent on time. Alerts follow it, and the job itself is watched for not running. The real failure modes are the provider failing or throttling, duplicates after a crash between sending and recording, overlapping runs, and backlogs after outages. Runbooks and a tested restore turn these into routine work.\n\n**Security and privacy** start from the data: phone numbers with medicine names are health-related personal data. The boundaries are the public form, the SMS provider and staff access. Threats include data exposure, misuse of the API key, and the form being used to send messages to someone else\'s number. Controls follow from each threat, including keeping medicine names out of SMS, which can be read on a lock screen.\n\n**Cost** at 30,000 reminders a day is about 900,000 SMS a month at 0.04 units, or 36,000 units, against 550 units of infrastructure: SMS is about 98% of the cost, about 0.04 units per reminder in total. Watching duplicates, multi-part messages and cheaper channels matters far more than tuning servers.',
    productionImplications: 'Readiness reviews that look only at the architecture miss what fails in practice. Separate lenses with their own criteria make gaps visible: a service can be well built yet unobservable, observable yet leaking data, or secure yet costing far more than planned because of one external price.',
    misconceptions: [
      {
        claim: 'The servers are the main cost of a service.',
        correction: 'External per-use services such as SMS, data transfer or third-party APIs often dominate. Cost per unit of work shows which.',
      },
    ],
    modelAnswer: '**Operability.** The objective is that 99% of due reminders are sent within 15 minutes of their due time, measured from the send records. Alerts fire on that objective, on the scheduler not completing a run for 15 minutes, and on the provider\'s error or throttling rate. Each reminder is claimed with a lock or a status row so overlapping runs cannot both send it, and a send-intent row is written under a unique key before the provider call, with the reminder id as the provider\'s client reference; after a crash, rows left in `sending` are reconciled against the provider\'s status API rather than resent, so duplicates are rare and detectable. Provider errors are retried with backoff up to a limit; after an outage the backlog drains at a rate the provider allows, and reminders older than a cut-off are rescheduled by a documented rule rather than sent late at night. Blockers before launch: the on-time alert, the send-intent guard and a tested restore. Accepted risk, owned by the team lead and reviewed in three months: a single SMS provider with no failover. Runbooks cover pausing sends, replaying a missed window, and restoring the database; testing the restore is the blocker above. Releases can be rolled back.\n\n**Security and privacy.** The data is health-related personal data. Threats: exposure through the database or logs; theft or misuse of the SMS API key, which would let someone send messages in the pharmacy\'s name; the public form used to register other people\'s numbers; and staff browsing records. Controls: confirm each phone number with a code before any reminder; keep the API key in a secret store, scoped to sending and rotated; encrypt the database and backups and log staff access; send only "You have a prescription due; open the app or call" rather than the medicine name; limit form submissions per number and IP; and delete data when consent is withdrawn or after a retention period.\n\n**Cost.** 30,000 reminders a day is about 900,000 SMS a month at 0.04 units, 36,000 units; with 550 units of database and compute, about 36,550 units a month, about 0.04 units per reminder (assuming each message fits one segment). SMS is about 98% of the cost. A single non-GSM character, such as a curly apostrophe, cuts a segment from 160 to 70 characters, so templates are checked. I would watch for duplicate sends, failed messages that are still billed, and messages that exceed one SMS segment, set a budget alert, and offer app notifications or e-mail to patients who agree, which would reduce the main cost.',
    followUps: [
      {
        prompt: 'The SMS provider has a two-hour outage at 08:30. What happens, and what should happen?',
        difficulty: 'advanced',
        keyPoints: [
          'Sends fail and are retried with backoff, not hammered',
          'The objective alert fires; the runbook says whether to wait or pause',
          'After recovery the backlog drains within the provider\'s rate limit',
          'Reminders that are now very late are skipped or rescheduled by a rule, and the decision is recorded',
        ],
        modelAnswer: 'Sends fail and are retried with backoff, so the service does not hammer the provider. The on-time objective alert fires within minutes and the runbook says to check the provider\'s status and pause retries if it confirms an outage. After recovery the backlog drains at the provider\'s allowed rate. Reminders that are more than a set time late are rescheduled by a documented rule, for example to the next morning, rather than sent at once, and the incident and decision are recorded.',
      },
    ],
    prerequisites: [
      'Service level objectives',
      'Threat modelling',
      'Cost per unit of work',
    ],
    versions: [],
    references: [
      {
        title: 'Google, Site Reliability Engineering',
        url: 'https://sre.google/sre-book/table-of-contents/',
        kind: 'book',
        locator: 'Chapters 4 (Service Level Objectives) and 6 (Monitoring Distributed Systems)',
      },
      {
        title: 'OWASP Threat Modeling Cheat Sheet',
        url: 'https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html',
        kind: 'official',
      },
    ],
    estimatedSeconds: 1500,
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-14',
      by: 'second-model',
      checks: ['rubric', 'explanation', 'references', 'claims'],
      fingerprint: 'adbc3bd601eba53a',
      limitations:
        "Part 7A. Second-model review, two rounds; arithmetic recomputed in Python; claims checked against RFC 9110, 9457, 6585, the IETF idempotency-key draft, the Google SRE book and the OWASP threat modelling cheat sheet (from model knowledge where not fetched). Findings applied, the last verbatim. Design choices are judgement. No human review.",
    },
  },
])
