import { definePaths } from '@/domain/content/explorer'
import type { KnowledgePathInput, PathStep, PathStepKind } from '@/domain/content/explorer'

const step =
  (kind: PathStepKind) =>
  (ref: string, why: string): PathStep => ({ kind, ref, why })
const concept = step('concept')
const lesson = step('lesson')
const comparison = step('comparison')
const visualizer = step('visualizer')
const question = step('question')
const exercise = step('exercise')
const design = step('design')
const incident = step('incident')

const reviewedAgain = (fingerprint: string, limitations: string): KnowledgePathInput['review'] => ({
  status: 'reviewed',
  on: '2026-12-08',
  by: 'second-model',
  checks: ['claims'],
  fingerprint,
  limitations,
})

export default definePaths([
  {
    id: 'bytes-to-durable-commit',
    title: 'From bytes on disk to a durable, isolated commit',
    goal: 'Explain what a commit guarantees, how the log makes it durable, how MVCC and isolation levels let concurrent transactions coexist, and what replication adds or weakens.',
    audience: 'Engineers who know basic SQL and want to reason about what really happens on COMMIT.',
    steps: [
      concept(
        'storage-and-durability',
        'Start at the bottom: what a write to disk actually promises, and when it survives a crash.',
      ),
      lesson(
        'hardware-memory-hierarchy-and-storage',
        'Puts the memory hierarchy and storage devices on one scale and shows what durability requires of them.',
      ),
      concept(
        'transaction-acid',
        'Turns the storage guarantee into a contract: atomicity and durability built on a log, plus consistency and isolation.',
      ),
      concept(
        'isolation-levels',
        'Names the anomalies a transaction may observe (dirty, non-repeatable, phantom, lost update, write skew) and how products map the level names to mechanisms.',
      ),
      concept('mvcc', 'Shows how a database keeps old row versions so readers and writers do not block each other.'),
      lesson(
        'transactions-and-concurrency-control',
        'Consolidates the commit path, isolation levels, MVCC, lost update and write skew with worked traces.',
      ),
      comparison(
        'isolation-levels-compared',
        'Sets the levels side by side so you can see which anomalies each one permits.',
      ),
      visualizer(
        'transactions-isolation',
        'Run two transactions at read committed, repeatable read and serializable and predict, before each step, what the second one reads, whether it waits and whether it fails.',
      ),
      concept(
        'replication',
        'Extends the commit across machines: what a replica sees and when a commit is truly durable.',
      ),
      lesson(
        'distributed-replication-consistency-and-coordination',
        'Explains lag, quorum and consistency models that follow from replication.',
      ),
      question(
        'databases-tx-004',
        'Tests MVCC at READ COMMITTED: what a reader sees of a row another session is updating.',
      ),
      question(
        'databases-tx-009',
        'Tests ACID: matches four failures to the property whose job it is to prevent each.',
      ),
      question('databases-ops-002', 'Applies asynchronous replication to stale reads after a write.'),
      question(
        'distsys-consistency-006',
        'Tests which mechanisms guarantee read-your-writes when reading from a lagging replica.',
      ),
      lesson(
        'databases-failover-and-promotion',
        'Shows what replication weakens: promoting an asynchronous standby loses the commits it had not received, although each client was told they were durable.',
      ),
      incident(
        'incident-stale-reads-after-failover',
        'Applies it: tickets reopen and replies vanish after a failover; find the lost window, and recover it without destroying the only copy.',
      ),
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'bd9bce0e8f00e2d3',
      limitations:
        "Reviewed earlier (2026-12-08); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'hash-function-to-partitioned-cluster',
    title: 'From a hash function to a partitioned cluster',
    goal: 'Trace one idea, hashing, from a bucket in a HashMap to the partition that keeps one key in order in Kafka, and choose a partition key with its trade-offs in mind.',
    audience: 'Engineers who use maps and Kafka but have not connected the two through hashing.',
    steps: [
      concept('hash-function', 'Defines the primitive: a deterministic function that spreads inputs across a range.'),
      concept(
        'amortized-complexity',
        'Introduces the cost model first: an occasional expensive step, such as growing an array, is spread over many cheap operations, so the average cost stays constant.',
      ),
      concept(
        'hash-table',
        'Uses the hash to index buckets; lookup is expected constant time, and resizing is the amortized cost just introduced.',
      ),
      concept(
        'object-equality-hashing',
        'Adds the equals and hashCode contract that keeps objects findable in a hash table.',
      ),
      concept('java-hashmap', 'Applies all of it to the HashMap you use daily, including treeified buckets.'),
      lesson(
        'hash-tables-and-hashmap',
        'Consolidates hash table cost, HashMap put and sizing, and key requirements in one place.',
      ),
      visualizer(
        'hash-tables',
        'Put keys into the table and predict the bucket of each, which keys will share a chain and at which insert the table doubles.',
      ),
      concept(
        'hash-partitioning',
        'Moves the same idea across machines: hash the key to pick a shard, and the cost of changing the count.',
      ),
      concept(
        'kafka-partitions-ordering',
        'Shows hashing of a message key choosing a partition, and per-partition ordering as the result.',
      ),
      concept(
        'consumer-groups-offsets',
        'Adds the consumer side: each partition is read by one member of a group, which bounds parallelism.',
      ),
      visualizer(
        'kafka-consumer-groups',
        'Add and remove group members and predict which partitions move, where lag builds up and which records are read again after a rebalance.',
      ),
      concept(
        'hot-partitions',
        'Shows where even hashing stops helping: one key, or one tenant, carries so much traffic that its partition is overloaded while the others idle, and more consumers cannot help.',
      ),
      lesson(
        'distributed-hot-partitions',
        'Works through a hot partition in numbers, reads per-partition lag to find it, and weighs the fixes (key redesign, salting, more partitions) against what each costs in ordering.',
      ),
      comparison('replication-vs-partitioning', 'Separates splitting data from copying it, which people often mix up.'),
      question('collections-map-002', 'Tests what happens when a key is changed after it was put into a HashMap.'),
      question(
        'algorithms-complexity-002',
        'Tests the amortized cost in numbers: the total copying a doubling array does, which is why HashMap resizing stays cheap on average.',
      ),
      question('distsys-scaling-004', 'Tests where the keys of a removed node go on a hash ring.'),
      question(
        'kafka-producers-005',
        'Foundational check of which ordering a keyed topic gives, before the harder partition-count case.',
      ),
      question(
        'kafka-producers-004',
        'Tests how a key-based partitioner maps keys before and after a partition increase.',
      ),
      design(
        'design-vessel-tracking',
        'Applies partitioning by key in a design: an ingest log partitioned by vessel id gives per-vessel ordering, vessel ids hash evenly although geography does not, and changing the partition count later breaks that locality.',
      ),
    ],
    review: reviewedAgain(
      '1c17a24b4d291399',
      'Order, step accuracy and practice fit checked by a second model against repository content after the Part 5.1 changes; referenced items not re-reviewed.',
    ),
  },
  {
    id: 'thread-to-safe-update',
    title: 'From a thread to a safe concurrent update',
    goal: 'Reason about why concurrent updates are lost, in memory and in a database, and pick between optimistic and pessimistic protection while avoiding deadlock.',
    audience: 'Engineers who write multi-threaded or multi-request services and want a single mental model of races.',
    steps: [
      concept('thread', 'Starts with the unit of concurrent execution and what threads share.'),
      concept('shared-mutable-state', 'Names the root hazard: shared state that changes, and the races that follow.'),
      concept(
        'multicore-memory-ordering',
        'Explains why even a simple read can be stale: caches and reordering on real cores.',
      ),
      concept(
        'concurrent-hash-map',
        'Shows a library structure that makes each operation atomic, while a check-then-put sequence still is not.',
      ),
      visualizer(
        'java-thread-interleaving',
        'Step two threads through count++ and a check-then-act and predict the final value before you run it, then repeat with synchronized and compareAndSet.',
      ),
      concept('lost-update', 'Lifts the same race to the database: two read-modify-write cycles overwrite each other.'),
      lesson(
        'transactions-and-concurrency-control',
        'Shows lost update next to isolation levels and the techniques that prevent it.',
      ),
      concept('optimistic-locking', 'First remedy: detect the conflict with a version and retry.'),
      concept(
        'row-locking',
        'Second remedy: SELECT FOR UPDATE makes conflicting writers wait until the transaction ends.',
      ),
      comparison(
        'optimistic-vs-pessimistic-locking',
        'Contrasts the two remedies by contention level and failure mode.',
      ),
      concept(
        'deadlock',
        'Names the cost of locking: waiters blocked in a cycle, which needs four conditions and is prevented most often by one global lock order.',
      ),
      visualizer(
        'locks-deadlocks',
        'Lock rows from two or three transactions in different orders, predict who waits and who is aborted, then fix the order and see the cycle disappear.',
      ),
      question('concurrency-jmm-009', 'Foundational check of how a thread starts: run, start, and start called twice.'),
      question(
        'concurrency-jmm-005',
        'Tests visibility when two threads use different monitors, and why caches make it fail.',
      ),
      question(
        'concurrency-jmm-007',
        'Tests a check-then-put on a concurrent map: each call is atomic, the sequence is not.',
      ),
      question(
        'concurrency-locks-001',
        'Tests two transfers that block each other forever, and the lock order that prevents it.',
      ),
      question('databases-tx-011', 'Tests spotting and preventing a lost update.'),
      question('databases-tx-013', 'Tests optimistic locking in a concrete scenario.'),
      design(
        'design-bank-transfer',
        'Applies locking, ordering and lost-update prevention to a transfer between two accounts.',
      ),
      incident('incident-postgres-deadlocks', 'Diagnoses real deadlocks from logs and chooses the fix.'),
    ],
    review: reviewedAgain(
      '5770388289794cc4',
      'Order, step accuracy and practice fit checked by a second model against repository content after the Part 5.1 changes; referenced items not re-reviewed.',
    ),
  },
  {
    id: 'packet-to-authenticated-request',
    title: 'From a packet to an authenticated HTTP request',
    goal: 'Follow a request from Ethernet frame to HTTP session, saying what each layer contributes, and end with the distinction between authentication (who) and authorization (what), applied by validating a signed token before authorizing a request. Password login is not covered.',
    audience: 'Engineers who call HTTP APIs daily but have not tied the layers underneath to authentication.',
    steps: [
      concept('network-layers-and-ethernet', 'Starts with layered framing: how a frame carries a packet on one link.'),
      concept('ip-addressing-and-routing', 'Adds addresses and routing so packets cross networks.'),
      concept('tcp-connection', 'Builds a reliable ordered byte stream on top of unreliable packets.'),
      lesson(
        'network-addressing-and-transport',
        'Consolidates layers, local delivery, addressing, NAT and TCP flow and congestion control.',
      ),
      comparison('tcp-vs-udp', 'Clarifies what TCP buys you and costs compared with UDP.'),
      concept('tls-handshake', 'Adds confidentiality and server identity on top of the TCP stream.'),
      concept(
        'http-semantics',
        'Defines methods, status codes and headers: the meaning carried over the secure stream.',
      ),
      lesson(
        'the-life-of-a-request',
        'Traces one request through the TLS handshake, timeouts and the database connection pool.',
      ),
      concept('http-sessions', 'Adds state to a stateless protocol: cookies and server-side sessions.'),
      comparison('sessions-vs-tokens', 'Weighs server-held sessions against self-contained tokens.'),
      concept('authentication-and-authorization', 'Finishes with who the caller is and what they may do.'),
      question(
        'networking-transport-006',
        'Foundational check that TCP delivers a byte stream, not messages: two writes may arrive as one read.',
      ),
      question('networking-transport-014', 'Tests handshake failures and where TLS terminates.'),
      question(
        'networking-http-011',
        'Tests why users are logged out behind a load balancer, which is where session state lives.',
      ),
      question(
        'security-identity-004',
        'Tests the status code for a valid token without permission, which is authentication versus authorization.',
      ),
      lesson(
        'security-oauth-and-oidc',
        'Explains where an access token comes from and what a resource server must check before trusting it.',
      ),
      exercise(
        'exercise-py-jwt-hs256-validation',
        'Applies the distinction in code: validate an HS256 token (signature, algorithm, issuer, audience, expiry) to establish who the caller is, then decide what they may do.',
      ),
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: '1534491c6ca71230',
      limitations:
        'Part 7D integration: a second model checked every added step (why, fit, order, prerequisites) and the rewritten summaries, objectives and boundaries against the items; findings applied and re-reviewed, last wording fixes checked by the validator. No human review.',
    },
  },
  {
    id: 'log-to-effectively-once',
    title: 'From transactions to event-driven correctness',
    goal: 'Follow correctness from a local ACID transaction and its isolation level to a Kafka pipeline that tolerates retries and crashes, and produce each effect once using the outbox and idempotency.',
    audience:
      'Engineers who know SQL transactions and have used Kafka or a queue, and need to reason about duplicates, lost messages and anomalies together.',
    steps: [
      concept(
        'relational-integrity',
        'Starts with what the database itself enforces: keys, constraints and references that keep stored facts consistent.',
      ),
      concept(
        'transaction-acid',
        'Groups changes into one atomic, durable unit and names the consistency and isolation promises around it.',
      ),
      concept(
        'isolation-levels',
        'Describes what concurrent transactions may observe of each other and the anomalies each level allows.',
      ),
      concept('mvcc', 'Shows how row versions let readers and writers coexist, which is how isolation is implemented.'),
      lesson(
        'transactions-and-concurrency-control',
        'Works through commit, isolation levels, MVCC, lost update and write skew with traces.',
      ),
      visualizer(
        'transactions-isolation',
        'Run two transactions at each isolation level and predict what the second reads and when it waits or fails; this is the local correctness the outbox later relies on.',
      ),
      concept('kafka-partitions-ordering', 'Moves to the log: how it is split for scale and where ordering survives.'),
      concept('consumer-groups-offsets', 'Explains how consumers share partitions and record progress.'),
      concept('delivery-guarantees', 'Derives at-most-once and at-least-once from when the offset is committed.'),
      visualizer(
        'kafka-delivery-semantics',
        'Lose an acknowledgement and crash the consumer before and after its commit; predict where a duplicate or a loss appears and which fix removes it.',
      ),
      concept(
        'idempotency',
        'Makes at-least-once safe: an idempotency key or deduplication record written atomically with the effect makes retries harmless.',
      ),
      concept(
        'transactional-outbox',
        'Closes the producer side by reusing the local transaction: write state and event together, publish later.',
      ),
      comparison('outbox-vs-dual-write-vs-2pc', 'Compares the outbox with a dual write and with two-phase commit.'),
      visualizer(
        'transactional-outbox',
        'Crash the service between the two writes, then switch to an outbox and crash the relay; predict which failures disappear and which one the consumer must still handle.',
      ),
      lesson(
        'messaging-and-kafka',
        'Consolidates log versus queue, partitions, offsets, delivery guarantees, idempotency and the outbox in one lesson.',
      ),
      question(
        'databases-tx-004',
        'Tests MVCC at READ COMMITTED: what a reader sees of a row another session is updating.',
      ),
      question(
        'databases-sql-009',
        'Tests which constraint rejects each of five bad rows: the integrity the database enforces for you.',
      ),
      question('distsys-txmsg-006', 'Tests idempotent handling against the outbox pattern.'),
      design('design-idempotency-service', 'Designs a service that makes retried requests safe.'),
      incident(
        'incident-kafka-duplicate-processing',
        'Applies the chain: some customers are charged twice for one order; trace from reconciliation data to the cause and choose a fix.',
      ),
    ],
    review: reviewedAgain(
      '71cf714c61b1b5b4',
      'Order, step accuracy and practice fit checked by a second model against repository content after the Part 5.1 changes; referenced items not re-reviewed. Some prerequisites (hash partitioning, message queue) lie outside the path.',
    ),
  },
  {
    id: 'big-o-to-fast-query',
    title: 'From Big O to a fast query',
    goal: 'Explain why an index makes a query fast, read an execution plan, and decide whether a query needs an index.',
    audience: 'Engineers who know SQL and basic complexity but guess at performance fixes.',
    steps: [
      concept('big-o-notation', 'Gives the vocabulary for how cost grows with input size.'),
      concept(
        'searching-algorithms',
        'Contrasts linear scan with binary search, the way an ordered structure avoids scanning everything.',
      ),
      lesson(
        'dsa-search-invariants-and-recursion',
        'Makes binary search precise through boundaries, loop invariants and recursion.',
      ),
      concept('balanced-search-trees', 'Keeps search logarithmic while data changes, the basis of B-trees.'),
      visualizer(
        'search-trees',
        'Insert the same keys in mixed and in sorted order and predict the height and the nodes visited by a search, then compare with a B-tree.',
      ),
      concept('database-indexes', 'Applies the tree to table rows: what an index stores and what it costs on write.'),
      comparison('btree-vs-hash-index', 'Shows which lookups a B-tree serves that a hash index cannot.'),
      concept('query-execution-plans', 'Lets you see whether the database used the index, and why.'),
      question(
        'algorithms-structures-020',
        'Tests what happens when a full B-tree page receives one more key: the split that keeps the tree balanced.',
      ),
      question('databases-plans-013', 'Tests what an index on a lookup column changes and what it costs.'),
      question('databases-plans-004', 'Tests choosing an index type for five access patterns.'),
      question('databases-plans-001', 'Tests why a lookup ignores the index on its column.'),
      question(
        'databases-plans-010',
        'Tests diagnosing an indexed account lookup that still scans forty million rows.',
      ),
      exercise(
        'exercise-sql-index-workload',
        'Applies the whole path on a real planner: choose at most two indexes for a three-query workload, graded by the plan nodes, filtered rows and buffers PostgreSQL reports.',
      ),
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'd3d3749be37887db',
      limitations:
        'Part 7D integration: a second model checked every added step (why, fit, order, prerequisites) and the rewritten summaries, objectives and boundaries against the items; findings applied and re-reviewed, last wording fixes checked by the validator. No human review.',
    },
  },
  {
    id: 'memory-to-garbage-collector',
    title: 'From memory pages to the garbage collector',
    goal: 'Connect hardware memory, virtual memory and the process to JVM regions, explain how the collector reclaims objects, and find a leak that still has references.',
    audience: 'Java engineers who tune heap flags without a model of the layers below the JVM.',
    steps: [
      concept(
        'cpu-pipelines',
        'Starts at the processor: instructions overlap in a pipeline and cache misses and branches stall it, which leads to the question of what memory costs.',
      ),
      concept(
        'memory-hierarchy',
        'Gives the cost ladder from registers and caches through memory and SSD to the network.',
      ),
      lesson('hardware-memory-hierarchy-and-storage', 'Gives numbers and locality effects for that ladder.'),
      concept('process', 'Defines the running program with its private address space, file descriptors and threads.'),
      concept('virtual-memory', 'Explains how each process sees a private address space mapped onto pages.'),
      concept('stack-and-heap', 'Splits a process into call frames and dynamically allocated objects.'),
      comparison('stack-vs-heap', 'Contrasts lifetimes and costs of the two regions.'),
      concept('jvm-memory-areas', 'Maps the idea to JVM heap, metaspace, thread stacks and native memory.'),
      concept(
        'garbage-collection',
        'Shows how objects unreachable from GC roots are reclaimed, and the pause, throughput and memory trade-offs of collectors.',
      ),
      concept('managed-memory-leak', 'Explains why a collected language still leaks: reachable but unneeded objects.'),
      lesson(
        'processes-threads-and-jvm-memory',
        'Consolidates stack and heap, JVM memory areas, reachability and finding the leaking reference.',
      ),
      visualizer(
        'process-memory',
        'Push and pop frames, let objects outlive their method and predict what the collector can reclaim; note why resident memory differs from live data.',
      ),
      question(
        'sysdesign-scaling-010',
        'Tests why the same loop runs faster on sorted data: branch prediction in the pipeline.',
      ),
      question(
        'java-runtime-011',
        'Tests what starting the same program twice gives: two processes with separate memory.',
      ),
      question('java-runtime-013', 'Tests why the virtual size of a JVM can be twenty times its resident size.'),
      question(
        'java-runtime-006',
        'Tests placing each kind of data in the right JVM memory area, now that you have watched stack and heap behave.',
      ),
      question('java-gc-014', 'Tests defining a managed memory leak and why the collector keeps the memory.'),
      incident(
        'incident-jvm-memory-leak',
        'Applies the whole chain: a service slows over days until it fails, and you work from GC and heap evidence to the cause and choose a fix.',
      ),
      incident(
        'incident-k8s-oomkilled',
        'Pods are killed repeatedly although heap usage looks safe; use what you know about the memory layers of a process to decide what to measure and what to change.',
      ),
    ],
    review: reviewedAgain(
      '24424f2baf466216',
      'Order, step accuracy and practice fit checked by a second model against repository content after the Part 5.1 changes; referenced items not re-reviewed. The thread prerequisite of stack-and-heap is outside the path.',
    ),
  },
  {
    id: 'dns-to-resilient-call',
    title: 'From a DNS lookup to a resilient remote call',
    goal: 'Follow one remote call from name lookup through TCP, TLS and HTTP, and then decide timeouts, retries and protections so that a slow dependency does not turn into a cascading failure.',
    audience:
      'Engineers who call other services over HTTP and want to understand where time goes and how retries can make an outage worse.',
    steps: [
      concept(
        'dns-resolution',
        'Starts before any byte is sent: turning a name into an address, with caching and TTL.',
      ),
      concept(
        'tcp-connection',
        'Adds the connection: a handshake and a reliable byte stream with its own failure modes.',
      ),
      concept('tls-handshake', 'Adds the secure channel and its extra round trips before the first request.'),
      concept('http-semantics', 'Adds the meaning: methods, status codes and which requests are safe to repeat.'),
      lesson(
        'the-life-of-a-request',
        'Shows one request through all those stages and into the thread pool and database pool of the server.',
      ),
      visualizer(
        'request-lifecycle',
        'Time one HTTPS request stage by stage and predict the cost of a new client, TLS 1.2 against 1.3, keep-alive, and an exhausted database pool.',
      ),
      concept('timeouts', 'Bounds each stage: connect, read, pool acquisition and the overall deadline.'),
      concept(
        'retries-backoff',
        'Recovers from transient failures with bounded, jittered retries, but only when repeating the call is safe, and within a budget so that retries do not multiply the load.',
      ),
      concept(
        'server-thread-pool',
        'Shows what a slow dependency does to the caller: bounded threads fill up and the caller becomes slow too.',
      ),
      concept(
        'cascading-failure',
        'Follows the slowdown upstream: exhausted threads, growing queues and retries at every tier turn one slow dependency into an outage of the callers, and recovery can stall.',
      ),
      concept(
        'circuit-breakers',
        'Adds the protection that stops calling a dependency that is failing: closed, open and half-open states, and how a breaker composes with timeouts and retries.',
      ),
      lesson(
        'resilience-circuit-breakers-and-cascading-failure',
        'Traces a breaker through its states and a cascade in numbers, with practice on thread exhaustion, retry amplification and load shedding.',
      ),
      question('networking-transport-011', 'Tests the order of events in a name lookup with nothing cached.'),
      question(
        'networking-transport-006',
        'Foundational check that TCP delivers a byte stream, not messages: two writes may arrive as one read.',
      ),
      question(
        'networking-transport-013',
        'Foundational check of what a completed TLS handshake does and does not give a client.',
      ),
      question('distsys-resilience-009', 'Tests which client timeouts exist and what each one bounds.'),
      question(
        'networking-http-002',
        'Tests which HTTP methods are safe and idempotent, which decides what a client may repeat.',
      ),
      question('distsys-resilience-010', 'Tests which failures to retry and which calls may be repeated.'),
      exercise(
        'exercise-py-retry-backoff',
        'Implements retry with capped exponential backoff and jitter for transient errors only.',
      ),
      incident(
        'incident-retry-storm-cascade',
        'Applies the chain to a shop-wide outage that outlives a short database switchover: find from alerts and metrics why it did not recover, and choose the fixes.',
      ),
    ],
    review: reviewedAgain(
      '28b410822883504e',
      'Order, step accuracy and practice fit checked by a second model against repository content after the Part 5.1 changes; referenced items not re-reviewed.',
    ),
  },
  {
    id: 'process-to-saturated-pool',
    title: 'From a process to a saturated connection pool',
    goal: 'Build up from processes and threads through shared state and locks to thread pools and connection pools, and use that model to investigate a service that stops responding under load.',
    audience:
      'Java engineers who run services with thread and connection pools and need to diagnose hangs and exhaustion.',
    steps: [
      concept('process', 'Starts with the running program and its private address space.'),
      concept('thread', 'Adds threads: concurrent execution that shares the memory of its process.'),
      comparison(
        'processes-threads-async',
        'Contrasts processes, threads and asynchronous code by what they share and cost.',
      ),
      concept('shared-mutable-state', 'Names the hazard created by sharing: races, lost updates and stale reads.'),
      concept(
        'synchronization',
        'Adds the tools that make sharing safe: critical sections, locks, monitors, semaphores and condition variables, and where to draw the boundary of a lock.',
      ),
      concept(
        'deadlock',
        'Names the price of the locks that fix races: threads waiting in a cycle forever, avoided by a global lock order.',
      ),
      visualizer(
        'java-thread-interleaving',
        'Step two threads over shared fields and predict when count++ loses an update, how synchronized and compareAndSet prevent it, and how two monitors deadlock.',
      ),
      concept(
        'executors-thread-pools',
        'Separates tasks from threads: a pool reuses a bounded set of threads fed by a queue, with a rejection policy, and is sized differently for CPU-bound and I/O-bound work.',
      ),
      lesson(
        'concurrency-synchronization-and-thread-pools',
        'Works through a lost update and its fix, then sizes a pool and finds the limit a connection pool puts on it, with practice on locks, semaphores, starvation and shutdown.',
      ),
      visualizer(
        'thread-pool-saturation',
        'Feed a fixed pool with a bounded or unbounded queue and predict, before each run, how long the queue grows, when tasks are rejected and how waits rise as utilisation nears 100%.',
      ),
      concept(
        'server-thread-pool',
        'Applies the executor model to a server: request threads, their queue, and what happens when all of them are busy or waiting.',
      ),
      concept(
        'db-connection-pool',
        'Adds the second bounded resource: connections held while a request waits, and how the pool size is derived.',
      ),
      lesson(
        'the-life-of-a-request',
        'Puts both pools in one request path, so you can see where a request queues when one is exhausted.',
      ),
      question('java-runtime-011', 'Tests what starting the same program twice gives: two processes, nothing shared.'),
      question('java-runtime-012', 'Tests what the threads of one process share and what each has of its own.'),
      question('concurrency-locks-001', 'Tests reading a thread dump with two blocked threads and removing the cycle.'),
      question(
        'concurrency-executors-002',
        'Tests how a slow downstream call fills a fixed pool and starves unrelated requests.',
      ),
      question('databases-ops-005', 'Tests sizing the pool from request rate and connection hold time.'),
      incident(
        'incident-hikari-pool-exhaustion',
        'Applies the chain: checkout hangs and fails while the database looks idle; investigate from metrics and logs and choose the fix.',
      ),
      incident(
        'incident-thread-pool-starvation',
        'Applies the same model to a thread pool: after a short burst every worker waits for subtasks queued behind it, so the pool stops completing anything; confirm it from successive thread dumps.',
      ),
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'e9a146c6fc6b995a',
      limitations:
        "Reviewed earlier (2026-12-12); that review's scope still applies. P7B.6 added links to the new Incident Lab scenarios only. An independent model re-checked each addition for accuracy, fit and order. No human review.",
    },
  },
  {
    id: 'bits-to-ledger',
    title: 'From bits to a balanced ledger',
    goal: 'Represent and compute money correctly, and state and enforce the invariants that keep a ledger balanced.',
    audience:
      'Engineers who will handle money, know what a database transaction is, and want to know why doubles and in-place balances are unsafe.',
    steps: [
      concept(
        'binary-representation',
        "Starts with how integers are stored as fixed-width two's complement bit patterns, and what happens beyond the range.",
      ),
      lesson(
        'hardware-integers-bits-and-overflow',
        'Shows overflow and exact integer ranges that money code relies on.',
      ),
      concept(
        'floating-point',
        'Explains why 0.1 has no exact binary form, so results carry error and == is unreliable.',
      ),
      visualizer(
        'binary-floating-point',
        'Flip bits and watch a byte wrap, then add small amounts to a float and predict which ones are lost before you compare with exact decimals.',
      ),
      comparison('float-vs-decimal', 'Contrasts binary floating point with decimal arithmetic for money.'),
      concept('decimal-arithmetic', 'Gives the exact alternative and its scale and precision rules.'),
      concept('rounding-modes', 'Makes rounding an explicit, reproducible decision such as half-even.'),
      concept('money-representation', 'Combines amount, currency and scale into a value type.'),
      lesson('money-in-software', 'Consolidates representation, rounding and allocation of money.'),
      concept('financial-invariants', 'Moves from values to the rules a set of entries must obey.'),
      question('financial-precision-004', 'Tests five small float and Decimal checks in Python.'),
      question(
        'financial-ledger-005',
        'Tests posting balanced double-entry journal entries for top-up, fee, refund and withdrawal.',
      ),
      exercise('exercise-py-allocate', 'Implements allocation so cents are conserved after rounding.'),
      exercise(
        'exercise-py-test-ledger-invariant',
        'Turns the invariant into tests: a transfer, successful or refused, never creates or destroys money, and planted faulty ledgers must fail the tests.',
      ),
      design('design-double-entry-ledger', 'Designs the ledger that enforces the invariants.'),
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['claims'],
      fingerprint: 'c677685b87d877b4',
      limitations:
        'Part 7D integration: a second model checked every added step (why, fit, order, prerequisites) and the rewritten summaries, objectives and boundaries against the items; findings applied and re-reviewed, last wording fixes checked by the validator. No human review.',
    },
  },
])
