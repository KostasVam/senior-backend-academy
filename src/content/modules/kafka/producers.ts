import { code, defineQuestions } from '@/content/define'

export default defineQuestions('kafka', 'producers', [
  {
    id: 'kafka-producers-001',
    tags: ['durability', 'acks', 'min-insync-replicas', 'unclean-leader-election'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Settings that keep acknowledged writes through a broker failure',
    prompt:
      'A ledger service publishes postings to a topic with **replication factor 3**. The requirement is: *a write that the producer saw acknowledged must survive the permanent loss of any single broker.*\n\nWhich of the following are **necessary** parts of that guarantee? Select all that apply.',
    options: [
      {
        id: 'acks-all',
        text: 'Producer `acks=all`',
        rationale:
          'Necessary. With `acks=1` the leader acknowledges after its own local append. If that leader dies before a follower fetches the record, the acknowledged write is gone.',
      },
      {
        id: 'min-isr',
        text: 'Topic or broker `min.insync.replicas=2`',
        rationale:
          'Necessary. `acks=all` only waits for the *current* in-sync replica set. If the ISR has shrunk to the leader alone, `acks=all` degrades to a single copy unless `min.insync.replicas` forces the write to be rejected instead.',
      },
      {
        id: 'unclean',
        text: '`unclean.leader.election.enable=false`',
        rationale:
          'Necessary. If an out-of-sync replica may become leader, it truncates the log to its own state and acknowledged records that it never received are lost. (This has been the default since Kafka 0.11, but the guarantee depends on it staying off.)',
      },
      {
        id: 'idempotence',
        text: 'Producer `enable.idempotence=true`',
        rationale:
          'Not part of this guarantee. Idempotence prevents duplicates and reordering caused by producer retries. It says nothing about whether an acknowledged record survives a broker loss. (It does require `acks=all`, which is why the two are often configured together.)',
      },
      {
        id: 'compression',
        text: 'Producer `compression.type=zstd`',
        rationale: 'Compression affects throughput, network and disk usage. It has no bearing on durability.',
      },
      {
        id: 'min-isr-3',
        text: '`min.insync.replicas=3`',
        rationale:
          'Not necessary, and harmful to availability. It would survive two losses of *copies*, but with replication factor 3 any single broker being down, including for a rolling restart, makes the partition unwritable.',
      },
      {
        id: 'flush',
        text: 'Broker `log.flush.interval.messages=1` (fsync every message)',
        rationale:
          'Not necessary for this failure model. Kafka relies on replication, not per-message fsync, for durability. Losing one broker permanently leaves two full copies. Per-message fsync addresses correlated crashes of all replicas at once, at a large throughput cost.',
      },
    ],
    answer: ['acks-all', 'min-isr', 'unclean'],
    explanation:
      'Durability of an acknowledged write in Kafka is a property of three settings working together:\n\n- `acks=all` makes the leader wait until every replica **currently in the ISR** has the record before acknowledging.\n- `min.insync.replicas=2` puts a floor under the ISR size. Below it, producers using `acks=all` get `NotEnoughReplicasException` rather than a weak acknowledgement.\n- `unclean.leader.election.enable=false` ensures that only an in-sync replica can take over, so the new leader has every acknowledged record.\n\nWith replication factor 3 and `min.insync.replicas=2`, every acknowledged record exists on at least two brokers, so losing any one leaves a complete copy that is eligible for leadership. The cost is explicit: when two replicas are unavailable, the partition refuses writes. That is the consistency-over-availability choice being made.',
    productionImplications:
      'The common failure is setting `acks=all` and assuming the job is done. During a broker outage the ISR shrinks, writes continue with a single copy, and a second failure loses data that was acknowledged. Set `min.insync.replicas` at topic level for critical topics, alert on under-min-ISR partitions, and treat `NotEnoughReplicasException` as backpressure to surface, not an error to swallow. RF 3 with min ISR 2 is the standard shape because it tolerates one broker down for maintenance while keeping the guarantee.',
    misconceptions: [
      {
        claim: '`acks=all` means all three replicas have the record.',
        correction: 'It means all replicas in the current ISR. The ISR can legitimately be a single broker.',
      },
      {
        claim: 'Idempotent producers make writes durable.',
        correction: 'Idempotence addresses duplication and ordering on retry. Durability comes from replication settings.',
      },
      {
        claim: 'Kafka fsyncs each message before acknowledging.',
        correction:
          'By default Kafka leaves flushing to the operating system and relies on replication across brokers for durability.',
      },
    ],
    modelAnswer:
      'Three settings together. Acks all on the producer, so the leader waits for the in-sync replicas. Min in-sync replicas of two on the topic, because acks all only covers whoever is currently in the ISR, and without a floor that can be the leader alone. And unclean leader election disabled, so a replica that is missing acknowledged records can never become leader. With replication factor three that gives me at least two copies of everything acknowledged, and I accept that when two brokers are down the partition stops taking writes. Idempotence is something I would also enable, but it solves duplicates on retry, not durability.',
    followUps: [
      {
        prompt: 'With these settings, what does the producer experience during a rolling broker restart, and what should the application do?',
        difficulty: 'advanced',
        keyPoints: [
          'One broker down leaves ISR at 2, so writes continue',
          'Leadership moves cause retriable errors such as NotLeaderOrFollower; retries within delivery.timeout.ms handle them',
          'With idempotence enabled, those retries cannot duplicate or reorder',
          'If a second replica is lagging at the same time, NotEnoughReplicas appears and must be surfaced as backpressure',
        ],
      },
      {
        prompt: 'Is there still a way to lose an acknowledged write with RF 3, acks=all, min ISR 2 and unclean election off?',
        difficulty: 'expert',
        keyPoints: [
          'Correlated failure of all in-sync replicas before data reaches disk (for example a power loss across a rack), since acknowledgement does not imply fsync',
          'Loss of two brokers that were the only ISR members, followed by an operator forcing an unclean election to restore availability',
          'Mitigations: rack awareness across failure domains, and treating forced unclean election as a data-loss decision',
        ],
      },
    ],
    prerequisites: ['Partitions, leaders and followers', 'In-sync replicas'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'unclean.leader.election.enable defaults to false from 0.11.' },
      { tech: 'Apache Kafka', range: '3.0+', note: 'Producers default to acks=all and enable.idempotence=true.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Design, Replication', url: 'https://kafka.apache.org/documentation/#replication', kind: 'official' },
      { title: 'Apache Kafka documentation: Topic configs, min.insync.replicas', url: 'https://kafka.apache.org/documentation/#topicconfigs_min.insync.replicas', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'verified', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'kafka-producers-002',
    tags: ['batching', 'linger-ms', 'batch-size', 'throughput', 'producer-metrics'],
    difficulty: 'intermediate',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'A producer that sends thousands of tiny requests',
    prompt:
      'A telemetry gateway publishes about 20,000 records per second, around 200 bytes each, to a 12-partition topic with evenly spread keys. The brokers are close to their request-handling limit and the team wants to reduce that load without weakening delivery guarantees. A few milliseconds of extra publish latency are acceptable.\n\nGiven the configuration and the metrics, which single change addresses what the metrics show most directly?',
    exhibits: [
      {
        id: 'producer-config',
        kind: 'code',
        language: 'properties',
        title: 'Producer configuration',
        code: code`
          acks=all
          enable.idempotence=true
          linger.ms=0
          batch.size=16384
          compression.type=lz4
          max.in.flight.requests.per.connection=5
        `,
      },
      {
        id: 'producer-metrics',
        kind: 'table',
        title: 'Producer and broker metrics (5-minute average)',
        columns: ['Metric', 'Value'],
        rows: [
          ['record-send-rate', '20,000 /s'],
          ['request-rate', '9,400 /s'],
          ['records-per-request-avg', 2.1],
          ['batch-size-avg', '310 bytes'],
          ['compression-rate-avg', 0.93],
          ['record-queue-time-avg', '0.4 ms'],
          ['request-latency-avg', '2.8 ms'],
          ['Broker RequestHandlerAvgIdlePercent', '18%'],
        ],
        caption: 'compression-rate-avg is compressed size divided by uncompressed size; lower is better.',
      },
    ],
    options: [
      {
        id: 'raise-linger',
        text: 'Set `linger.ms` to about 20, so that records for a partition accumulate before a batch is sent.',
        rationale:
          'Correct. Batches average 310 bytes against a 16 KB limit and requests carry about two records: the producer sends almost every record on its own. A short linger lets batches fill, which cuts the request rate by an order of magnitude and gives the compressor repeated content to work with. The cost is at most the linger time when traffic is light.',
      },
      {
        id: 'raise-batch-size',
        text: 'Raise `batch.size` to 1 MB and keep `linger.ms=0`, so that each request can carry more records.',
        rationale:
          '`batch.size` is an upper bound, not a target. Batches are already at 2% of the current limit because, with no linger, a batch is sent as soon as the sender thread is free. A larger bound that is never reached changes nothing except buffer allocation.',
      },
      {
        id: 'zstd',
        text: 'Switch `compression.type` to `zstd`, because a ratio of 0.93 shows that lz4 is the wrong codec for this data.',
        rationale:
          'The ratio is poor because each batch holds one or two records, and compression works per batch. A stronger codec on 300-byte batches gains little and costs more CPU. Fix the batching first and the same codec will do far better.',
      },
      {
        id: 'acks-one',
        text: 'Set `acks=1`, so that brokers answer each request without waiting for followers.',
        rationale:
          'This shortens each request but leaves 9,400 requests per second in place, weakens durability, and conflicts with idempotence, which requires `acks=all`. The team asked not to weaken guarantees.',
      },
      {
        id: 'more-in-flight',
        text: 'Raise `max.in.flight.requests.per.connection` to 20, so that more requests are pipelined per connection.',
        rationale:
          'More concurrent requests let the producer send small batches even sooner, which works against batching. Values above 5 are also incompatible with idempotence.',
      },
    ],
    answer: 'raise-linger',
    explanation:
      'The producer collects records per partition into batches, and the sender thread groups ready batches into one request per broker. A batch becomes ready when it reaches `batch.size` **or** when it has waited `linger.ms`, whichever comes first.\n\nWith `linger.ms=0` a batch is ready immediately, so batching only happens by accident: when records arrive while the sender is busy. The metrics show how little that is here. 20,000 records in 9,400 requests is about 2.1 records per request, and the average batch is 310 bytes, roughly one and a half records, against a limit of 16,384.\n\nEvery request has fixed costs on the broker (network handling, a log append per batch, replication fetches, a response), which is where the 18% idle figure comes from. Compression is applied to a whole batch, so batches of one or two records barely compress.\n\nA linger of 10 to 20 ms at this rate (about 1,670 records per second per partition) gathers roughly 15 to 35 records per partition per batch. The request rate falls to a few hundred per second, the compression ratio improves, and broker load drops. `batch.size` only becomes relevant once batches start hitting it; then it is worth raising it together with the linger.',
    productionImplications:
      'Check `records-per-request-avg`, `batch-size-avg` and `compression-rate-avg` before adding brokers or partitions: a producer fleet that does not batch can saturate request handlers at a modest byte rate. Under real load a small linger often *reduces* end-to-end latency, because brokers spend less time on per-request overhead; that reasoning is why the default became 5 ms in Kafka 4.0. Remember that the linger applies per partition, so with many partitions and low per-partition rates batches stay small regardless, and that `delivery.timeout.ms` must cover the linger plus retries.',
    misconceptions: [
      {
        claim: 'A larger `batch.size` makes the producer wait until the batch is full.',
        correction: 'Only `linger.ms` makes the producer wait. `batch.size` caps how much one batch may hold and triggers an immediate send when reached.',
      },
      {
        claim: 'Any linger adds that much latency to every record.',
        correction: 'It is an upper bound that applies when a batch does not fill first. With busy brokers, fewer and larger requests frequently lower the observed latency.',
      },
      {
        claim: 'A poor compression ratio means the codec does not suit the data.',
        correction: 'Compression is per batch. Tiny batches compress badly with any codec because there is no repetition to exploit.',
      },
    ],
    modelAnswer:
      'The metrics say the producer is hardly batching: about two records per request and batches of three hundred bytes with a sixteen kilobyte limit. That is what linger zero does, a batch goes out the moment the sender is free. So the brokers pay per-request overhead nine thousand times a second and lz4 has nothing to compress. I would set linger to something like ten or twenty milliseconds. That bounds the added delay, lets batches fill, cuts the request rate by an order of magnitude and improves the compression ratio. Raising batch size alone does nothing, because it is only a ceiling and we are nowhere near it; I would raise it afterwards if batches start reaching it.',
    followUps: [
      {
        prompt: 'After the change, which metrics tell you that it worked and that you have not gone too far?',
        difficulty: 'intermediate',
        keyPoints: [
          'records-per-request-avg and batch-size-avg rise; request-rate falls',
          'compression-rate-avg improves',
          'record-queue-time-avg rises to at most roughly the linger; watch p99 publish latency',
          'Broker request handler idle percentage recovers',
          'If batch-size-avg sits at batch.size, raise batch.size rather than linger',
        ],
      },
      {
        prompt: 'The same producer sends records with a null key. How are partitions chosen, and how does that interact with batching?',
        difficulty: 'advanced',
        keyPoints: [
          'The default partitioner is sticky for null keys: it stays on one partition until about batch.size bytes have been produced, then switches',
          'This produces fuller batches than strict round-robin per record',
          'There is no per-entity ordering without a key',
          'Newer clients also bias the choice away from brokers with long queues (adaptive partitioning)',
        ],
      },
    ],
    prerequisites: ['Producer batching', 'Request and response model of the Kafka protocol'],
    versions: [
      { tech: 'Apache Kafka clients', range: 'before 4.0', note: 'linger.ms defaults to 0.' },
      { tech: 'Apache Kafka clients', range: '4.0+', note: 'linger.ms defaults to 5. The scenario sets it to 0 explicitly.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Producer configs (linger.ms, batch.size)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
      { title: 'Apache Kafka documentation: Monitoring (producer sender metrics)', url: 'https://kafka.apache.org/documentation/#monitoring', kind: 'official' },
    ],
    hints: ['Divide the record rate by the request rate.', 'Which setting makes the producer wait, and which one only sets a ceiling?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
  {
    id: 'kafka-producers-003',
    tags: ['idempotent-producer', 'duplicates', 'ordering', 'max-in-flight', 'sequence-numbers'],
    difficulty: 'advanced',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What the idempotent producer deduplicates',
    prompt:
      'A service publishes account events with `enable.idempotence=true`, `acks=all` and `max.in.flight.requests.per.connection=5`. It does not set a `transactional.id`.\n\nWhich of the following problems does this producer configuration prevent **by itself**? Select all that apply.',
    options: [
      {
        id: 'lost-response',
        text: 'The response to a produce request is lost in a network glitch, and the client retries a batch that the leader had already appended.',
        rationale:
          'Prevented. The retried batch carries the same producer id, epoch and sequence numbers. The leader recognises it as already written and acknowledges it without appending again.',
      },
      {
        id: 'reorder',
        text: 'Batch A to a partition fails with a retriable error while the later batch B to the same partition is in flight, so A would be written after B.',
        rationale:
          'Prevented. The broker accepts a batch only if its first sequence number follows the last one it wrote for that producer. B is rejected as out of sequence and the client resends both in order. This is why ordering holds with up to five in-flight requests.',
      },
      {
        id: 'app-resend',
        text: 'The `send()` callback reports a `TimeoutException` after `delivery.timeout.ms`, and the application calls `send()` again with the same event.',
        rationale:
          'Not prevented. A second `send()` is a new record with a new sequence number. If the first attempt did reach the log, the event is now there twice.',
      },
      {
        id: 'restart',
        text: 'The service crashes after publishing an event but before marking the source row as published. After the restart it publishes the row again.',
        rationale:
          'Not prevented. A restarted producer without a `transactional.id` is given a new producer id, so the broker has no way to relate the new record to the old one.',
      },
      {
        id: 'two-instances',
        text: 'Two instances of the service pick up the same job and each publishes the event once.',
        rationale:
          'Not prevented. Each instance has its own producer id and sequence. Deduplication is per producer session and per partition, not per business event.',
      },
      {
        id: 'consumer-redelivery',
        text: 'After a consumer group rebalance, an event is handed to a second consumer although the first one had already processed it.',
        rationale:
          'Not prevented. That duplicate arises on the consuming side from an uncommitted offset. The producer wrote the record exactly once.',
      },
    ],
    answer: ['lost-response', 'reorder'],
    explanation:
      'When idempotence is enabled the producer obtains a **producer id** and an epoch from the cluster and numbers the batches it sends to each partition with a **sequence**. The partition leader remembers the last few batches per producer id (five, hence the limit on in-flight requests) and that state is part of the replicated log, so it survives a leader change.\n\nFrom this follow exactly two guarantees, and both are about the client library retrying *its own* requests:\n\n- A retry of a batch that was already appended is detected and not appended again.\n- A batch that arrives ahead of an earlier, still missing batch is rejected, so retries cannot reorder records within a partition.\n\nEverything else is outside its view. The broker deduplicates on (producer id, epoch, partition, sequence), never on message content or key. A new `send()` call, a restarted process or a second instance produces new sequence numbers or a new producer id. Duplicates created by consumers reprocessing a record are unrelated to the producer altogether.',
    productionImplications:
      'Idempotence removes one class of duplicates cheaply and should stay on, which is the default since Kafka 3.0. It does not remove the need for idempotent consumers or for a deterministic event id that downstream systems can deduplicate on. Treat an expired `delivery.timeout.ms` as "outcome unknown": resending may duplicate, not resending may lose, so decide per use case and carry an event id either way. Setting `acks=1` or more than five in-flight requests conflicts with idempotence and silently disables it when idempotence was only on by default; only an explicit `enable.idempotence=true` turns the conflict into a configuration error. Check the effective configuration after any tuning.',
    misconceptions: [
      {
        claim: 'An idempotent producer guarantees that each business event appears once in the topic.',
        correction: 'It guarantees that each `send()` call results in at most one record despite internal retries. Calling `send()` twice writes two records.',
      },
      {
        claim: 'With retries enabled, ordering within a partition needs `max.in.flight.requests.per.connection=1`.',
        correction: 'That is true only without idempotence. With it, ordering is preserved for any value up to 5.',
      },
      {
        claim: 'Deduplication is based on the record key.',
        correction: 'It is based on producer id, epoch and sequence number. Two records with the same key are both written.',
      },
    ],
    modelAnswer:
      'Idempotence covers the client library retrying its own batches. Each producer gets a producer id and numbers its batches per partition; the leader keeps the recent sequence numbers, so a retry of something already written is acknowledged without a second append, and a batch that arrives out of sequence is rejected, which keeps order even with five requests in flight. That is all it covers. If my code calls send again after a timeout, if the process restarts and republishes, or if two instances publish the same event, those are new sequence numbers or new producer ids and the broker writes them. And duplicates from consumer redelivery are a different problem entirely. So I keep idempotence on, and I still put an event id in the message and make consumers idempotent.',
    followUps: [
      {
        prompt: 'The partition leader fails between the original send and the retry. Does deduplication still work?',
        difficulty: 'advanced',
        keyPoints: [
          'Producer id, epoch and sequence are stored in the record batch headers, so they are replicated with the data',
          'The new leader rebuilds producer state from its log (and snapshots) and recognises the retry',
          'This holds for records that reached the in-sync replicas; with acks=all an unacknowledged batch may be absent on the new leader, and the retry then appends it once',
        ],
      },
      {
        prompt: 'How does a `transactional.id` extend these guarantees, and what still remains uncovered?',
        difficulty: 'expert',
        keyPoints: [
          'The transactional id maps to a stable producer id across restarts, with an epoch bump that fences the previous instance',
          'Unfinished transactions of the old instance are aborted on initTransactions',
          'Republishing the same business event in a new transaction is still a second record',
          'Atomic consume-transform-produce avoids the republish by committing input offsets with the output',
        ],
      },
    ],
    prerequisites: ['Producer retries and acknowledgments', 'Partition leaders'],
    versions: [
      { tech: 'Apache Kafka', range: '0.11+', note: 'Idempotent producer introduced (KIP-98).' },
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'enable.idempotence=true and acks=all are the defaults.' },
      { tech: 'Apache Kafka clients', range: '3.2+', note: 'Idempotence on by default is silently disabled by a conflicting setting (acks other than all, more than five in flight); if enable.idempotence=true is set explicitly, the conflict raises a ConfigException.' },
    ],
    references: [
      { title: 'KIP-98: Exactly Once Delivery and Transactional Messaging', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging', kind: 'spec' },
      { title: 'Apache Kafka documentation: Producer configs (enable.idempotence, max.in.flight.requests.per.connection)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
      { title: 'Apache Kafka documentation: Message delivery semantics', url: 'https://kafka.apache.org/documentation/#semantics', kind: 'official' },
    ],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06' },
  },
])
