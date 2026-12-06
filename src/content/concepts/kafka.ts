import { defineConcepts } from '@/content/define'

export default defineConcepts('kafka', [
  {
    id: 'concept-kafka-high-watermark',
    subtopic: 'architecture-replication',
    front: 'What is the high watermark of a partition, and why can consumers not read beyond it?',
    back: 'It is the smallest log end offset among the in-sync replicas: everything below it is on every ISR member. Consumers only receive records below it, so they never see a record that a leader failover could remove. An `acks=all` write is acknowledged when the high watermark passes it.',
    tags: ['high-watermark', 'isr'],
  },
  {
    id: 'concept-kafka-leader-epoch',
    subtopic: 'architecture-replication',
    front: 'What is a leader epoch used for when a failed leader rejoins as a follower?',
    back: 'Each new leader gets a higher epoch, stamped on the batches it writes. The returning replica asks the current leader where its last known epoch ends, truncates its log to that offset, and then fetches. This removes records that were never committed, without relying on a possibly stale high watermark (KIP-101).',
    tags: ['leader-epoch', 'log-truncation'],
  },
  {
    id: 'concept-kafka-idempotent-producer-scope',
    subtopic: 'producers',
    front: 'Which duplicates does `enable.idempotence=true` prevent, and which not?',
    back: 'It prevents duplicates and reordering caused by the client retrying its own batches: the broker checks producer id, epoch and per-partition sequence number. It does not cover a second `send()` of the same event, a restarted producer (new producer id without a `transactional.id`), other instances, or consumer redelivery.',
    tags: ['idempotent-producer', 'duplicates'],
  },
  {
    id: 'concept-kafka-two-liveness-checks',
    subtopic: 'consumers',
    front: 'A consumer heartbeats on time but is removed from its group. Which timeout fired?',
    back: '`max.poll.interval.ms`. Heartbeats come from a background thread and prove the process is alive (`session.timeout.ms`). Progress is checked separately: if `poll()` is not called again within `max.poll.interval.ms`, the member is considered stuck and its partitions are reassigned.',
    tags: ['rebalancing', 'max-poll-interval', 'session-timeout'],
  },
  {
    id: 'concept-kafka-committed-offset',
    subtopic: 'consumers',
    front: 'You have processed the record at offset 41. Which offset do you commit, and when?',
    back: 'Commit 42, after processing. A committed offset is the position of the next record to read, not of the last one processed. Process-then-commit gives at-least-once; commit-then-process gives at-most-once. A commit covers everything below it, so there is no per-record acknowledgement.',
    tags: ['offset-commit', 'at-least-once'],
  },
  {
    id: 'concept-kafka-transaction-scope',
    subtopic: 'delivery-semantics',
    front: 'What does a Kafka transaction make atomic, and what stays outside it?',
    back: 'Atomic: records produced to any partitions plus the input offsets sent with `sendOffsetsToTransaction`. That is exactly-once for consume-transform-produce within Kafka. Outside: HTTP calls, database writes, emails. They run again if the transaction aborts and the input is redelivered, so they need idempotency keys or deduplication.',
    tags: ['exactly-once', 'transactions'],
  },
  {
    id: 'concept-kafka-last-stable-offset',
    subtopic: 'delivery-semantics',
    front: 'Why can a `read_committed` consumer stall although the partition is fully replicated?',
    back: 'It reads only up to the last stable offset: the first offset of the oldest open transaction. Records are delivered in offset order, so everything behind an open transaction waits, including non-transactional records, until it commits, aborts or hits `transaction.timeout.ms`.',
    tags: ['read-committed', 'last-stable-offset'],
  },
  {
    id: 'concept-kafka-partition-count-and-keys',
    subtopic: 'ecosystem-operations',
    front: 'What happens to keyed records when you add partitions to a topic?',
    back: 'Existing records stay where they are. New records use hash(key) mod the new count, so most keys move to a different partition and per-key order is broken across the change. A single hot key still maps to one partition. Partitions can never be removed.',
    tags: ['partition-count', 'key-skew', 'ordering'],
  },
])
