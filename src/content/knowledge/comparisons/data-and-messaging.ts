import { defineComparisons } from '@/domain/content/explorer'

export default defineComparisons([
  {
    id: 'optimistic-vs-pessimistic-locking',
    title: 'Optimistic versus pessimistic locking',
    concepts: ['optimistic-locking', 'row-locking', 'lost-update'],
    sharedPurpose:
      'Both stop two concurrent read-modify-write cycles on the same row from silently overwriting each other (a lost update).',
    confusion:
      'Both are called "locking", but only one holds a lock. The question that separates them is: do you block other writers while you think, or let them proceed and detect the conflict at write time?',
    options: [
      {
        label: 'Optimistic locking',
        concept: 'optimistic-locking',
        mechanism:
          'Read the row together with a version (or ETag). Write with a condition such as `UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?`. Zero rows updated means someone else won, so reload and retry or report a conflict.',
        assumes:
          'Conflicts on the same row are rare, every writer goes through the version check, and the caller can retry or surface a conflict.',
        goodFor:
          'Long user think time, HTTP APIs with `If-Match`, and low-contention rows. No lock is held between the read and the write.',
        limits:
          'Under high contention most attempts fail and work is repeated. A writer that skips the version check defeats it. It guards one row, not an invariant across rows.',
        failsBy:
          'A hot row (for example a shared counter) shows a high rate of version-conflict errors and retry storms, and latency rises while throughput falls.',
      },
      {
        label: 'Pessimistic locking',
        concept: 'row-locking',
        mechanism:
          'Take a row lock before changing the row, for example `SELECT ... FOR UPDATE` inside a transaction. Other writers (and other lockers) wait until commit or rollback.',
        assumes:
          'The transaction is short, locks are always taken in a consistent order, and a lock timeout is set so waiters give up.',
        goodFor:
          'High contention on a few rows, work that cannot be cheaply retried, and queue-style claiming of rows (`SKIP LOCKED` in engines that support it).',
        limits:
          'Waiters queue behind the holder. Holding a lock across a network call or user think time blocks everyone. Locking multiple rows invites deadlocks.',
        failsBy:
          'Requests pile up waiting on one long-lived transaction and time out; or the database reports a deadlock and aborts one transaction.',
      },
    ],
    decision: [
      {
        when: 'Two users edit a record through a form or API, with seconds or minutes between read and save',
        prefer: 'Optimistic locking',
        because:
          'No lock can sensibly be held across user think time, and a conflict is rare enough to show as an error.',
      },
      {
        when: 'Many workers update the same few rows at the same time and each attempt is costly',
        prefer: 'Pessimistic locking',
        because: 'Waiting for the lock avoids repeated failed attempts that optimistic retries would produce.',
      },
      {
        when: 'The whole read-modify-write fits in one short transaction on one database',
        prefer: 'Pessimistic locking',
        because: 'The lock is held for milliseconds, and the result is deterministic without a retry loop.',
      },
      {
        when: 'Updates are mostly to different rows and a conflict can be retried safely',
        prefer: 'Optimistic locking',
        because: 'Readers and writers do not block each other, and the version check costs one extra column.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL: Explicit Locking (row-level locks, SELECT FOR UPDATE, deadlocks)',
        url: 'https://www.postgresql.org/docs/current/explicit-locking.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Transaction Isolation',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '71ef5d19df762e32',
      limitations:
        'Checked row-lock and deadlock behaviour against PostgreSQL docs; the version-column pattern and lock_timeout advice are standard practice not taken from a fetched source, and MySQL behaviour was not checked.',
    },
  },
  {
    id: 'isolation-levels-compared',
    title: 'Read committed, snapshot (repeatable read) and serializable',
    concepts: ['isolation-levels', 'mvcc', 'write-skew'],
    sharedPurpose:
      'Each level decides which effects of concurrent transactions a transaction is allowed to see, trading anomalies against blocking and retries.',
    confusion:
      'The SQL level names are defined by anomalies, and engines implement them differently, so the same name does not mean the same behaviour. Ask which anomalies you must exclude and what the engine does to exclude them.',
    options: [
      {
        label: 'Read committed',
        concept: 'isolation-levels',
        mechanism:
          'Each statement sees data committed before that statement began, so two statements in one transaction can see different data. In PostgreSQL this is the default, and READ UNCOMMITTED behaves the same way.',
        assumes:
          'Each statement is correct on its own, and multi-statement logic does not depend on a stable view or on a value staying unchanged after it is read.',
        goodFor:
          'Simple request handlers, single-statement updates such as `SET n = n + 1`, and workloads where lock waits and retries must stay minimal.',
        limits:
          'Non-repeatable reads, phantom rows, lost updates in read-then-write code, and write skew are all possible.',
        failsBy:
          'A report reads two tables in separate statements and its totals do not add up; or two requests read a balance, both write, and one update is lost.',
      },
      {
        label: 'Snapshot (repeatable read)',
        concept: 'mvcc',
        mechanism:
          'The transaction reads one snapshot, taken at its first statement, using row versions (MVCC). In PostgreSQL, REPEATABLE READ is snapshot isolation: updating a row that a concurrent transaction has changed and committed aborts with a serialization failure.',
        assumes:
          'The application retries on serialization failure, and its invariants do not depend on rows that the transaction only reads and never writes.',
        goodFor:
          'Consistent multi-statement reads such as reports and exports, and read-modify-write on a single row, where the conflict is detected.',
        limits:
          'Write skew is still possible: two transactions read overlapping data and write different rows. MySQL InnoDB REPEATABLE READ differs: plain reads use a snapshot, but locking reads, UPDATE and DELETE use the latest committed data and take next-key or gap locks.',
        failsBy:
          'Two on-call engineers each check that another is still on call and both go off call; no error is raised and the invariant is broken.',
      },
      {
        label: 'Serializable',
        concept: 'write-skew',
        mechanism:
          'Behaves as if transactions ran one at a time. PostgreSQL uses serializable snapshot isolation (SSI): it adds checks for serialization anomalies to snapshot isolation and aborts a transaction when one is detected, without blocking on predicate locks.',
        assumes:
          'Every transaction can be retried from the start, side effects are kept outside the transaction until commit, and transactions are short.',
        goodFor:
          'Invariants spanning several rows, such as bookings or quotas, where reasoning about interleavings is too error-prone.',
        limits:
          'In PostgreSQL, serialization failures (SQLSTATE 40001) are expected and the whole transaction must be retried. Errors can also occur that true serial execution would not produce, and which transactions abort is hard to predict.',
        failsBy: 'Clients without a retry loop surface "could not serialize access" errors to users at peak load.',
      },
    ],
    decision: [
      {
        when: 'Statements are independent and each is an atomic single-row or single-statement change',
        prefer: 'Read committed',
        because: 'It is the cheapest level and no anomaly matters for such statements.',
      },
      {
        when: 'A report or export must see one consistent view across several queries',
        prefer: 'Snapshot (repeatable read)',
        because: 'Every query in the transaction reads the same snapshot without blocking writers.',
      },
      {
        when: 'An invariant spans several rows that different transactions can change independently',
        prefer: 'Serializable',
        because: 'It detects write skew, which snapshot isolation does not, provided clients retry.',
      },
      {
        when: 'You can express the check as explicit row locks or a constraint instead',
        prefer: 'Read committed',
        because: 'Locking the relevant rows or using a unique or exclusion constraint avoids retries at lower cost.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL: Transaction Isolation',
        url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Introduction to MVCC',
        url: 'https://www.postgresql.org/docs/current/mvcc-intro.html',
        kind: 'official',
      },
      {
        title: 'MySQL: InnoDB transaction isolation levels',
        url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html',
        kind: 'official',
      },
      {
        title: 'Jepsen: Snapshot isolation',
        url: 'https://jepsen.io/consistency/models/snapshot-isolation',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '42f446f7db81288a',
      limitations:
        'Checked against PostgreSQL and MySQL 8.4 docs and Jepsen; the write-skew example is illustrative and the page does not cover other engines beyond MySQL InnoDB.',
    },
  },
  {
    id: 'delivery-guarantees-compared',
    title: 'At-most-once, at-least-once and effectively-once processing',
    concepts: ['delivery-guarantees', 'idempotency'],
    sharedPurpose:
      'All three describe what a consumer can rely on when messages travel over an unreliable network and processes crash.',
    confusion:
      '"Exactly-once" suggests that a message is physically delivered once, which no network can promise. The useful question is: what happens to the effect if the same message arrives twice, or never?',
    options: [
      {
        label: 'At-most-once',
        concept: 'delivery-guarantees',
        mechanism:
          'The offset or acknowledgement is recorded before processing. If the consumer crashes after that and before finishing, the message is not processed again.',
        assumes: 'Losing an occasional message is acceptable.',
        goodFor: 'Telemetry, metrics samples and cache warm-up events where the next message supersedes the lost one.',
        limits: 'Messages can be lost silently; nothing in the pipeline reports them.',
        failsBy:
          'After a consumer crash, counts in a downstream table are lower than the source, with no error and no redelivery.',
      },
      {
        label: 'At-least-once',
        concept: 'delivery-guarantees',
        mechanism:
          'Acknowledge or commit the offset after processing. A crash between the effect and the acknowledgement causes redelivery, so duplicates can occur.',
        assumes: 'The handler tolerates being run twice for the same message, or duplicates are filtered somewhere.',
        goodFor: 'Most business events when handlers are idempotent or naturally repeatable.',
        limits:
          'Duplicates appear on retries, rebalances, timeouts and redelivery. Without idempotency, side effects repeat.',
        failsBy:
          'A customer receives two confirmation emails or is charged twice after a rebalance or channel close redelivers a batch.',
      },
      {
        label: 'Effectively-once',
        concept: 'idempotency',
        mechanism:
          'At-least-once delivery plus an idempotent effect: a deduplication key stored in the same transaction as the effect, or a naturally repeatable operation. Kafka exactly-once semantics cover read-process-write within Kafka only (idempotent producer, transactions with offset commits, consumers using `isolation.level=read_committed`).',
        assumes:
          'The effect and the deduplication record commit atomically, or the effect is idempotent. Kafka transactions do not cover external side effects such as an HTTP call or a write to another database.',
        goodFor: 'Payments, inventory and any effect that must not be applied twice.',
        limits:
          'It needs a stable key per logical operation, storage for seen keys, and care with their retention. It is built per effect and not given by the broker.',
        failsBy:
          'The deduplication table is purged or keyed wrongly, so a late redelivery is applied a second time; or a Kafka transaction is assumed to cover an HTTP call that then runs twice.',
      },
    ],
    decision: [
      {
        when: 'Losing a message is harmless because a newer one replaces it',
        prefer: 'At-most-once',
        because: 'It is the simplest and never repeats work.',
      },
      {
        when: 'The handler is a pure upsert or otherwise safe to repeat',
        prefer: 'At-least-once',
        because: 'Redelivery is harmless, and nothing is lost.',
      },
      {
        when: 'The effect is money, stock or a notification that must not repeat',
        prefer: 'Effectively-once',
        because: 'Duplicates will occur, so the effect must absorb them through a key or an idempotent operation.',
      },
      {
        when: 'The pipeline reads from Kafka and writes only to Kafka',
        prefer: 'Effectively-once',
        because:
          'Kafka transactions that include the offset commit, read by `read_committed` consumers, make read-process-write atomic inside the cluster.',
      },
    ],
    references: [
      {
        title: 'Apache Kafka documentation: Message delivery semantics',
        url: 'https://kafka.apache.org/documentation/#semantics',
        kind: 'official',
        locator: 'Design, Message Delivery Semantics',
      },
      {
        title: 'RabbitMQ: Consumer acknowledgements and publisher confirms',
        url: 'https://www.rabbitmq.com/docs/confirms',
        kind: 'official',
      },
      {
        title: 'RabbitMQ: Reliability guide (acknowledgements, redelivery, publisher confirms)',
        url: 'https://www.rabbitmq.com/docs/reliability',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '9b0f3f753d474ed8',
      limitations:
        'Kafka claims checked against the design docs (the #semantics anchor itself redirects, content read from the versioned design page) and RabbitMQ reliability and confirms guides; effectively-once deduplication patterns are general practice.',
    },
  },
  {
    id: 'log-vs-queue',
    title: 'A partitioned log (Kafka) versus a message queue (RabbitMQ)',
    concepts: ['append-only-log', 'message-queue', 'consumer-groups-offsets'],
    sharedPurpose:
      'Both decouple producers from consumers and buffer messages so that work can proceed at different speeds.',
    confusion:
      'Both are called "message brokers". A queue holds work until it is acknowledged and then removes it; a log keeps records for a retention period and each consumer tracks its own position. Ask whether messages are tasks to finish or events to replay.',
    options: [
      {
        label: 'Partitioned log',
        concept: 'append-only-log',
        mechanism:
          'Records are appended to partitions and kept by retention policy, not by consumption. Consumers in a group each own some partitions and commit offsets. Order is guaranteed only within a partition.',
        assumes:
          'A partition key that keeps related records together, and consumers that can tolerate rebalances and replays.',
        goodFor:
          'Event streams, replay and reprocessing, several independent consumer groups reading the same data, and high-throughput ingestion.',
        limits:
          'Parallelism is bounded by the partition count. A slow record blocks later records in its partition. There is no per-message acknowledgement or routing flexibility.',
        failsBy:
          'One slow or failing message stalls its partition, consumer lag grows, and a rebalance causes duplicate processing of uncommitted records.',
      },
      {
        label: 'Message queue',
        concept: 'message-queue',
        mechanism:
          'The broker routes each message to a queue and delivers it to one competing consumer, which acknowledges it. Unacknowledged messages are redelivered; acknowledged ones are removed.',
        assumes:
          'Messages are independent tasks, consumers acknowledge only after the work is done, and a prefetch limit is set.',
        goodFor:
          'Task distribution to workers, flexible routing, per-message retry and dead-lettering, and work that does not need replay.',
        limits:
          'In classic and quorum queues acknowledged messages are removed, so replay needs another mechanism; RabbitMQ streams are a separate log-like queue type with non-destructive reads and offsets. Strict ordering is lost with several consumers or redelivery.',
        failsBy:
          'A poison message is requeued and redelivered in a loop, or a queue grows when consumers are slower than producers until a memory alarm blocks publishing connections.',
      },
    ],
    decision: [
      {
        when: 'Several teams need to read the same event stream independently, and new ones must replay history',
        prefer: 'Partitioned log',
        because: 'Records are retained and each consumer group keeps its own offset.',
      },
      {
        when: 'Workers pull jobs, each job is handled once, and failed jobs should be retried or dead-lettered',
        prefer: 'Message queue',
        because: 'Per-message acknowledgement and redelivery are built in, and rejected messages can be dead-lettered.',
      },
      {
        when: 'Order per entity matters and throughput is high',
        prefer: 'Partitioned log',
        because: 'Keying by entity places its records in one ordered partition.',
      },
      {
        when: 'Routing depends on message attributes and consumers differ per message type',
        prefer: 'Message queue',
        because: 'Exchanges and bindings route messages without consumers filtering a shared stream.',
      },
    ],
    references: [
      {
        title: 'Apache Kafka documentation: Design and consumer groups',
        url: 'https://kafka.apache.org/documentation/#design',
        kind: 'official',
        locator: 'Design',
      },
      {
        title: 'RabbitMQ: Queues',
        url: 'https://www.rabbitmq.com/docs/queues',
        kind: 'official',
      },
      {
        title: 'RabbitMQ: Consumer acknowledgements and publisher confirms',
        url: 'https://www.rabbitmq.com/docs/confirms',
        kind: 'official',
      },
      {
        title: 'RabbitMQ: Streams',
        url: 'https://www.rabbitmq.com/docs/streams',
        kind: 'official',
      },
      {
        title: 'RabbitMQ: AMQP 0-9-1 concepts (exchanges and bindings)',
        url: 'https://www.rabbitmq.com/tutorials/amqp-concepts',
        kind: 'official',
      },
      {
        title: 'RabbitMQ: Dead letter exchanges',
        url: 'https://www.rabbitmq.com/docs/dlx',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '3c7ba28d0a487f7a',
      limitations:
        'Checked against Kafka design docs and RabbitMQ queues, confirms, streams, memory, dlx and AMQP concepts pages; Kafka retention and rebalance details were not fetched separately.',
    },
  },
  {
    id: 'outbox-vs-dual-write-vs-2pc',
    title: 'Dual write, transactional outbox and two-phase commit',
    concepts: ['transactional-outbox', 'coordination-basics', 'distributed-system-model'],
    sharedPurpose:
      'Each tries to keep a database change and a message or second-store change from disagreeing when one of them can fail.',
    confusion:
      'They look like three ways to "do both writes". The difference is what happens when the process crashes between them, and whether a coordinator can block everyone while it is down.',
    options: [
      {
        label: 'Dual write',
        concept: 'distributed-system-model',
        mechanism:
          'The application writes to the database and then publishes the message (or the reverse) as two separate operations with no shared transaction.',
        assumes: 'Nothing fails between the two writes, which a distributed system cannot guarantee.',
        goodFor: 'Prototypes and cases where an occasional inconsistency is repaired by a reconciliation job.',
        limits: 'There is no atomicity. A timeout leaves the outcome unknown, and retries can duplicate.',
        failsBy:
          'The order row is committed but the broker publish fails, so downstream services never learn of the order; or the message is sent and the transaction rolls back.',
      },
      {
        label: 'Transactional outbox',
        concept: 'transactional-outbox',
        mechanism:
          'Insert the business row and an outbox row in one local database transaction. A separate relay (a polling publisher or change data capture) reads the outbox and publishes to the broker.',
        assumes:
          'Consumers are idempotent, because the relay can publish a row more than once, and the outbox table is cleaned up.',
        goodFor: 'Reliable event publication from a service with its own database, with at-least-once delivery.',
        limits:
          'Delivery is delayed by relay polling or CDC lag, ordering needs care, and the outbox adds a table and a relay to operate.',
        failsBy:
          'The relay stops and the outbox grows, so events arrive minutes late; or a relay restart republishes rows and consumers apply them twice.',
      },
      {
        label: 'Two-phase commit',
        concept: 'coordination-basics',
        mechanism:
          'A coordinator asks every participant to prepare, then tells all to commit or abort. Participants hold locks on prepared data until they hear the decision.',
        assumes:
          'Every participant supports a prepare protocol (for example XA), the coordinator is durable and recoverable, and participants can tolerate holding locks during the protocol.',
        goodFor: 'Atomic commit across a few databases or resource managers inside one trust and operations domain.',
        limits:
          'It blocks if the coordinator fails after prepare. Latency includes extra round trips, and external HTTP APIs and many message brokers do not offer a prepare step.',
        failsBy:
          'A coordinator crash leaves prepared transactions holding locks, and other transactions queue behind them until recovery or manual resolution.',
      },
    ],
    decision: [
      {
        when: 'A service must publish an event whenever its own database row changes, and it can accept at-least-once publication',
        prefer: 'Transactional outbox',
        because: 'The row and the event commit atomically in one local transaction.',
      },
      {
        when: 'Loss or duplication of the second write can be repaired later, and an outbox is not justified',
        prefer: 'Dual write',
        because: 'It is the simplest option, and repair covers its inconsistency window.',
      },
      {
        when: 'Two databases you control must commit atomically and both support prepared transactions',
        prefer: 'Two-phase commit',
        because: 'It provides atomic commit across participants, at the cost of blocking risk.',
      },
      {
        when: 'The second system is a broker or an external API without prepare support',
        prefer: 'Transactional outbox',
        because:
          'Two-phase commit is unavailable, and an outbox with idempotent consumers gives effectively-once effects.',
      },
    ],
    references: [
      {
        title: 'microservices.io: Transactional outbox pattern',
        url: 'https://microservices.io/patterns/data/transactional-outbox.html',
        kind: 'article',
      },
      {
        title: 'PostgreSQL: PREPARE TRANSACTION (prepared transactions keep their locks)',
        url: 'https://www.postgresql.org/docs/current/sql-prepare-transaction.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '47c6d95b7e65ba1a',
      limitations:
        'Outbox checked against microservices.io and 2PC locking against PostgreSQL PREPARE TRANSACTION docs; XA specifics and broker prepare support were not checked.',
    },
  },
  {
    id: 'btree-vs-hash-index',
    title: 'B-tree versus hash indexes',
    concepts: ['database-indexes', 'balanced-search-trees', 'hash-table'],
    sharedPurpose: 'Both let the database find rows by key without scanning the whole table.',
    confusion:
      'A hash table gives constant-time lookup, so a hash index sounds strictly faster. The question is whether queries need anything other than equality, such as ranges, ordering or prefix matches.',
    options: [
      {
        label: 'B-tree index',
        concept: 'balanced-search-trees',
        mechanism:
          'A balanced tree keeps keys in sorted order, so lookups cost logarithmic page reads and scans can follow leaf pages in order. It is the default index type in PostgreSQL.',
        assumes: 'Keys are comparable, and the write cost of keeping the tree ordered is acceptable.',
        goodFor:
          'Equality, ranges, `ORDER BY`, uniqueness constraints and composite-key prefixes. It is the right default.',
        limits:
          'Every index adds write cost and storage. In PostgreSQL only B-tree, GiST, GIN and BRIN support multicolumn indexes.',
        failsBy:
          'A composite index is queried without a constraint on its leading column, so much more of the index must be scanned (or it is skipped), and a query that was fast in testing is slow in production.',
      },
      {
        label: 'Hash index',
        concept: 'hash-table',
        mechanism:
          'The key is hashed to a bucket and the lookup goes straight to it. PostgreSQL hash indexes store only a 4-byte hash code, support only the `=` operator, and have been WAL-logged and crash safe since version 10.',
        assumes:
          'Every query on the column is an equality lookup, and no ordering or uniqueness enforcement is needed from this index.',
        goodFor:
          'Equality lookups on long, unique or nearly unique keys: the index stores a hash code, not the key, so it can be smaller than a B-tree. Scans are lossy and rechecked against the table.',
        limits:
          'No range scans, no ordering, single-column only and no unique constraints in PostgreSQL. Other engines differ: InnoDB builds its adaptive hash index internally and automatically, and hash indexes are declared explicitly in engines such as MySQL MEMORY. Skewed data can make a hash index slower than a B-tree.',
        failsBy:
          'A later query adds `WHERE col > x` or `ORDER BY col`, the hash index cannot serve it, and the query uses another index or a sequential scan.',
      },
    ],
    decision: [
      {
        when: 'You are unsure which queries will be run, or need ranges or sorting',
        prefer: 'B-tree index',
        because: 'It supports equality, ranges and ordered access, and it is the default in PostgreSQL.',
      },
      {
        when: 'The column enforces uniqueness or is the leading part of a composite key',
        prefer: 'B-tree index',
        because: 'In PostgreSQL only B-tree indexes enforce unique constraints.',
      },
      {
        when: 'Queries only test equality on a long text value and the index size matters',
        prefer: 'Hash index',
        because: 'The index stores hash codes instead of the long keys, and equality is all that is needed.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL: Index Types',
        url: 'https://www.postgresql.org/docs/current/indexes-types.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Hash Indexes',
        url: 'https://www.postgresql.org/docs/current/hash-index.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Unique Indexes',
        url: 'https://www.postgresql.org/docs/current/indexes-unique.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Multicolumn Indexes',
        url: 'https://www.postgresql.org/docs/current/indexes-multicolumn.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL 10 release notes (WAL support for hash indexes)',
        url: 'https://www.postgresql.org/docs/release/10.0/',
        kind: 'official',
      },
      {
        title: 'MySQL: InnoDB adaptive hash index',
        url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-adaptive-hash.html',
        kind: 'official',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: 'f06b6cc92032790c',
      limitations:
        'Checked against PostgreSQL index docs and release 10 notes and MySQL adaptive hash index docs; InnoDB B-tree default was not confirmed from a fetched page so the claim was removed, and UUID insert-cost effects were not checked.',
    },
  },
  {
    id: 'acid-vs-cap-consistency',
    title: 'Consistency in ACID versus consistency in CAP',
    concepts: ['transaction-acid', 'consistency-models', 'replication'],
    sharedPurpose: 'Both use the word "consistency" to say that data is not left in a wrong state.',
    confusion:
      'The two words are unrelated. In ACID it concerns whether a transaction moves the data from one valid state to another. In CAP it concerns whether replicas look like one copy. Ask: is the rule about the data, or about the copies?',
    options: [
      {
        label: 'ACID consistency',
        concept: 'transaction-acid',
        mechanism:
          'The application defines invariants (constraints, foreign keys, "balance is not negative"). A transaction that would violate a declared constraint is aborted, and atomicity and isolation keep intermediate states from leaking.',
        assumes:
          'The invariants are written down as constraints or enforced correctly in code, and the isolation level is strong enough for them.',
        goodFor: 'Keeping business rules true inside one database, even with crashes and concurrent writers.',
        limits:
          'The database only enforces what is declared. Rules the database cannot see, or races allowed by a weak isolation level, still break the invariant.',
        failsBy:
          'An invariant spanning rows is violated by write skew under snapshot isolation, and the data is stored without any error.',
      },
      {
        label: 'CAP consistency',
        concept: 'consistency-models',
        mechanism:
          'In the CAP theorem, consistency means linearizability: every read returns the latest completed write, as if there were one copy. During a network partition a system must give up either this or availability.',
        assumes:
          'The system is replicated, a partition can occur, and reads and writes go through a mechanism such as a leader or quorum that orders operations.',
        goodFor:
          'Reasoning about replicated stores: it describes what a single logical copy of one object looks like to clients.',
        limits:
          'It is a single-object model and says nothing about application invariants or multi-object transactions. Linearizable systems cannot be totally available during a network partition.',
        failsBy:
          'Reads served from a lagging replica return a stale value right after a write, so a user does not see their own change.',
      },
    ],
    decision: [
      {
        when: 'The question is whether a business rule such as "no negative balance" can be broken',
        prefer: 'ACID consistency',
        because:
          'It is about invariants and transactions, so constraints and an adequate isolation level are the tools.',
      },
      {
        when: 'The question is whether a read can return an older value after a write was acknowledged',
        prefer: 'CAP consistency',
        because: 'It is about replica agreement, so read-from-leader or quorum settings decide the answer.',
      },
      {
        when: 'A single-node database is described as "consistent"',
        prefer: 'ACID consistency',
        because: 'With one copy there is no replica question; only invariants and isolation remain.',
      },
      {
        when: 'A replicated system must choose behaviour during a partition',
        prefer: 'CAP consistency',
        because: 'The partition forces a choice between linearizable answers and availability.',
      },
    ],
    references: [
      {
        title: 'PostgreSQL: Transactions (tutorial)',
        url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html',
        kind: 'official',
      },
      {
        title: 'PostgreSQL: Constraints',
        url: 'https://www.postgresql.org/docs/current/ddl-constraints.html',
        kind: 'official',
      },
      {
        title: 'Jepsen: Linearizability',
        url: 'https://jepsen.io/consistency/models/linearizable',
        kind: 'article',
      },
    ],
    review: {
      status: 'reviewed',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      fingerprint: '43b4dba9af18b6ad',
      limitations:
        'Checked against PostgreSQL constraints and tutorial and Jepsen linearizability pages; the ACID versus CAP distinction itself and the CAP theorem proof were not verified from a primary paper.',
    },
  },
])
