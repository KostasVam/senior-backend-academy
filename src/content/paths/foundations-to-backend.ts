import { definePaths } from '@/domain/content/explorer'
import type { KnowledgePathInput, PathStep, PathStepKind } from '@/domain/content/explorer'

const step =
  (kind: PathStepKind) =>
  (ref: string, why: string): PathStep => ({ kind, ref, why })
const concept = step('concept')
const lesson = step('lesson')
const comparison = step('comparison')
const question = step('question')
const exercise = step('exercise')
const design = step('design')
const incident = step('incident')

const reviewed = (fingerprint: string): KnowledgePathInput['review'] => ({
  status: 'reviewed',
  on: '2026-12-07',
  by: 'second-model',
  checks: ['claims'],
  fingerprint,
  limitations:
    'Order, step accuracy and practice fit were checked by a second model against the repository content; the referenced items were not re-reviewed.',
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
    ],
    review: reviewed('b7ad471edccb2214'),
  },
  {
    id: 'hash-function-to-partitioned-cluster',
    title: 'From a hash function to a partitioned cluster',
    goal: 'Trace one idea, hashing, from a bucket in a HashMap to the partition that keeps one key in order in Kafka, and choose a partition key with its trade-offs in mind.',
    audience: 'Engineers who use maps and Kafka but have not connected the two through hashing.',
    steps: [
      concept('hash-function', 'Defines the primitive: a deterministic function that spreads inputs across a range.'),
      concept('hash-table', 'Uses the hash to index buckets and explains why lookup is expected constant time.'),
      concept(
        'object-equality-hashing',
        'Adds the equals and hashCode contract that keeps objects findable in a hash table.',
      ),
      concept('java-hashmap', 'Applies all of it to the HashMap you use daily, including treeified buckets.'),
      lesson(
        'hash-tables-and-hashmap',
        'Consolidates hash table cost, HashMap put and sizing, and key requirements in one place.',
      ),
      concept(
        'hash-partitioning',
        'Moves the same idea across machines: hash the key to pick a shard, and the cost of changing the count.',
      ),
      concept(
        'kafka-partitions-ordering',
        'Shows hashing of a message key choosing a partition, and per-partition ordering as the result.',
      ),
      comparison('replication-vs-partitioning', 'Separates splitting data from copying it, which people often mix up.'),
      question('collections-map-002', 'Tests what happens when a key is changed after it was put into a HashMap.'),
      question('distsys-scaling-004', 'Tests where the keys of a removed node go on a hash ring.'),
      question(
        'kafka-producers-004',
        'Tests how a key-based partitioner maps keys before and after a partition increase.',
      ),
      question(
        'kafka-operations-002',
        'Tests why adding partitions does not fix one hot key, and what it does to key ordering.',
      ),
    ],
    review: reviewed('c93a32d6ff7a8ec5'),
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
      question('databases-tx-011', 'Tests spotting and preventing a lost update.'),
      question('databases-tx-013', 'Tests optimistic locking in a concrete scenario.'),
      design(
        'design-bank-transfer',
        'Applies locking, ordering and lost-update prevention to a transfer between two accounts.',
      ),
      incident('incident-postgres-deadlocks', 'Diagnoses real deadlocks from logs and chooses the fix.'),
    ],
    review: reviewed('0fa90eee90d151b0'),
  },
  {
    id: 'packet-to-authenticated-request',
    title: 'From a packet to an authenticated HTTP request',
    goal: 'Follow a request from Ethernet frame to HTTP session, saying what each layer contributes, and end with the distinction between authentication (who) and authorization (what). Login mechanisms such as passwords, OAuth and token validation are not covered.',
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
      question('networking-transport-014', 'Tests handshake failures and where TLS terminates.'),
      question(
        'networking-http-011',
        'Tests why users are logged out behind a load balancer, which is where session state lives.',
      ),
      question(
        'security-identity-004',
        'Tests the status code for a valid token without permission, which is authentication versus authorization.',
      ),
    ],
    review: reviewed('e5dbea9f9a2201ed'),
  },
  {
    id: 'log-to-effectively-once',
    title: 'From an append-only log to effectively-once processing',
    goal: 'Design a Kafka consumer pipeline that tolerates retries and crashes and still produces each effect once, using idempotency and the outbox.',
    audience: 'Engineers who have used Kafka or a queue and need to reason about duplicates and lost messages.',
    steps: [
      concept(
        'storage-and-durability',
        'Grounds the log in hardware: a record is durable only after fsync has made the device store it.',
      ),
      concept('append-only-log', 'Builds on that with the data structure: records appended and read by offset.'),
      concept('kafka-partitions-ordering', 'Shows how a log is split for scale and where ordering survives.'),
      concept('consumer-groups-offsets', 'Explains how consumers share partitions and record progress.'),
      concept('delivery-guarantees', 'Derives at-most-once and at-least-once from when the offset is committed.'),
      comparison('delivery-guarantees-compared', 'Sets at-most-once, at-least-once and effectively-once side by side.'),
      concept(
        'idempotency',
        'Makes at-least-once safe: an idempotency key or deduplication record written atomically with the effect makes retries harmless.',
      ),
      concept('transaction-acid', 'Supplies the atomic local commit that the outbox relies on.'),
      concept('transactional-outbox', 'Closes the producer side: write state and event in one transaction.'),
      comparison('outbox-vs-dual-write-vs-2pc', 'Compares the outbox with a dual write and with two-phase commit.'),
      lesson(
        'messaging-and-kafka',
        'Consolidates log versus queue, partitions, offsets, delivery guarantees, idempotency and the outbox in one lesson.',
      ),
      question('distsys-txmsg-006', 'Tests idempotent handling against the outbox pattern.'),
      design('design-idempotency-service', 'Designs a service that makes retried requests safe.'),
      incident('incident-kafka-duplicate-processing', 'Diagnoses duplicates after a rebalance and fixes the consumer.'),
    ],
    review: reviewed('0539174cd430327f'),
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
      concept('database-indexes', 'Applies the tree to table rows: what an index stores and what it costs on write.'),
      comparison('btree-vs-hash-index', 'Shows which lookups a B-tree serves that a hash index cannot.'),
      concept('query-execution-plans', 'Lets you see whether the database used the index, and why.'),
      question('databases-plans-013', 'Tests what an index on a lookup column changes and what it costs.'),
      question('databases-plans-004', 'Tests choosing an index type for five access patterns.'),
      question('databases-plans-001', 'Tests why a lookup ignores the index on its column.'),
      question(
        'databases-plans-010',
        'Tests diagnosing an indexed account lookup that still scans forty million rows.',
      ),
    ],
    review: reviewed('69e5b5e424b04723'),
  },
  {
    id: 'memory-to-garbage-collector',
    title: 'From memory pages to the garbage collector',
    goal: 'Connect hardware memory, virtual memory and the process to JVM regions, explain how the collector reclaims objects, and find a leak that still has references.',
    audience: 'Java engineers who tune heap flags without a model of the layers below the JVM.',
    steps: [
      concept(
        'memory-hierarchy',
        'Starts with the cost ladder from registers and caches through memory and SSD to the network.',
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
      question(
        'java-gc-005',
        'Tests choosing a reference type for each retention need, which depends on how reachability decides reclamation.',
      ),
      question('java-gc-014', 'Tests defining a managed memory leak and why the collector keeps the memory.'),
      incident('incident-jvm-memory-leak', 'Diagnoses a growing heap from evidence and fixes the leak.'),
      incident('incident-k8s-oomkilled', 'Separates heap limits from the container limit when the process is killed.'),
    ],
    review: reviewed('98a6dbbc0e4ea933'),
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
      design('design-double-entry-ledger', 'Designs the ledger that enforces the invariants.'),
    ],
    review: reviewed('605a32cfc1f94556'),
  },
])
