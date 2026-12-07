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
        text: 'The response to a produce request is lost, and the client retries a batch that the leader had already appended.',
        rationale:
          'Prevented. The retried batch carries the same producer id, epoch and sequence numbers. The leader recognises it as already written and acknowledges it without appending again.',
      },
      {
        id: 'reorder',
        text: 'Batch A to a partition fails with a retriable error while batch B to the same partition is in flight, so A would be written after B.',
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
    review: { status: 'reviewed', method: 'docs', on: '2026-12-06', fingerprint: 'a814fd7ee5855c3a', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kafka 4.0 producer configuration (enable.idempotence, max.in.flight.requests.per.connection) and KIP-98 (producer id, per-partition sequence numbers, single session).' },
  },
  {
    id: 'kafka-producers-004',
    tags: ['custom-partitioner', 'partition-key', 'adding-partitions', 'hashing'],
    difficulty: 'intermediate',
    format: 'predict-output',
    interaction: 'single',
    title: 'A custom partitioner before and after a partition increase',
    prompt:
      'A team replaced the default partitioner with their own, which routes a record by its string key. The program below applies the same rule to three customer keys, first for the current 8 partitions and then for the 12 partitions the topic is about to be given.\n\nWhat does it print? The three output lines are shown in order, separated by ` | `.',
    exhibits: [
      {
        id: 'program',
        kind: 'code',
        language: 'java',
        code: code`
          public class KeyRouting {
              // The team's custom partitioner, reduced to its routing rule.
              static int partitionFor(String key, int numPartitions) {
                  return Math.abs(key.hashCode()) % numPartitions;
              }

              public static void main(String[] args) {
                  String[] keys = {"cust-31877402215", "cust-52090017346", "cust-40782334636"};
                  for (String key : keys) {
                      System.out.println(key + ": " + partitionFor(key, 8) + " -> " + partitionFor(key, 12));
                  }
              }
          }
        `,
        expectedOutput: 'cust-31877402215: 0 -> 8\ncust-52090017346: 1 -> 5\ncust-40782334636: 0 -> -8\n',
      },
    ],
    options: [
      {
        id: 'negative',
        text: '`cust-31877402215: 0 -> 8` | `cust-52090017346: 1 -> 5` | `cust-40782334636: 0 -> -8`',
        rationale:
          'Correct. The third key has the hash code `Integer.MIN_VALUE`, and `Math.abs` of that value is `Integer.MIN_VALUE` itself. It is divisible by 8, so the bug stays hidden with 8 partitions, but the remainder modulo 12 is -8.',
      },
      {
        id: 'abs-positive',
        text: '`cust-31877402215: 0 -> 8` | `cust-52090017346: 1 -> 5` | `cust-40782334636: 0 -> 8`',
        rationale:
          'This assumes `Math.abs` always returns a non-negative number. In two\'s complement the positive value 2,147,483,648 does not fit in an `int`, so `Math.abs(Integer.MIN_VALUE)` stays negative.',
      },
      {
        id: 'stable',
        text: '`cust-31877402215: 0 -> 0` | `cust-52090017346: 1 -> 1` | `cust-40782334636: 0 -> 0`',
        rationale:
          'This assumes that existing keys keep their partition when partitions are added. A modulo rule depends on the partition count, so most keys move: 0 becomes 8 and 1 becomes 5 here.',
      },
      {
        id: 'throws',
        text: 'The first two lines as in the other options, then an `ArithmeticException` from `Math.abs` for the third key',
        rationale:
          '`Math.abs(int)` never throws; it silently overflows. Only `Math.absExact`, added in Java 15, throws `ArithmeticException` for `Integer.MIN_VALUE`.',
      },
    ],
    answer: 'negative',
    explanation:
      'The three hash codes are 366,002,912, -395,060,369 and -2,147,483,648 (`Integer.MIN_VALUE`).\n\n- 366,002,912 is divisible by 8 and leaves 8 modulo 12: **0 -> 8**.\n- `Math.abs` gives 395,060,369, which leaves 1 modulo 8 and 5 modulo 12: **1 -> 5**.\n- `Math.abs(Integer.MIN_VALUE)` returns `Integer.MIN_VALUE`, as its Javadoc documents, because +2,147,483,648 is not representable. Java\'s `%` takes the sign of the dividend. 2^31 is divisible by 8, giving 0, and 2,147,483,648 = 12 × 178,956,970 + 8, giving **-8** modulo 12.\n\nTwo problems surface together. First, with 8 partitions the overflow was invisible, and after the increase this customer\'s records get a negative partition. The current Java producer rejects a negative partition from a custom partitioner with an `IllegalArgumentException` thrown from `send()`, so every event for that customer fails. Second, even the healthy keys move: adding partitions changes the result of any `hash % n` rule, so for a while a key has older records in one partition and newer ones in another.\n\nKafka\'s built-in partitioner avoids the first problem by hashing the serialized key with murmur2 and clearing the sign bit (`Utils.toPositive`) before taking the modulo. No modulo rule avoids the second.',
    productionImplications:
      'Write custom partitioners with `Math.floorMod(hash, n)` or by masking the sign bit, and test them with extreme hash values, not a handful of sample keys. Better still, keep the default partitioner unless there is a real reason not to: a custom partitioner must also be used, identically, by every other producer of the topic, including other languages, or the same key lands in different partitions. Treat adding partitions to a keyed topic as a migration: per-key ordering breaks at the moment of the change, and consumers that keep per-key state may see a key on two partitions. Common alternatives are over-provisioning partitions at creation or moving to a new topic with a controlled cutover.',
    misconceptions: [
      {
        claim: '`Math.abs` always returns a non-negative value.',
        correction: 'For `Integer.MIN_VALUE` (and `Long.MIN_VALUE`) it returns the argument unchanged, which is negative.',
      },
      {
        claim: 'Adding partitions to a topic leaves existing keys where they are.',
        correction: 'With hash-modulo partitioning most keys map to a different partition once the count changes. Only new records are affected; old records stay where they were written.',
      },
      {
        claim: 'If a partitioner passes tests for many keys, it works for all keys.',
        correction: 'Overflow bugs hit a tiny fraction of keys and can depend on the partition count, as here, where 8 partitions hide the bug and 12 expose it.',
      },
    ],
    modelAnswer:
      'The first two keys simply move: zero becomes eight and one becomes five, because a modulo rule depends on the partition count. The third key has the hash code Integer.MIN_VALUE, and Math.abs of that is still negative, so with twelve partitions it computes minus eight. With eight it happened to give zero, which is why nobody noticed. In production the producer would reject that partition and every event for that customer would fail. I would use floorMod or mask the sign bit, or better, keep the default murmur2 partitioner, and I would treat adding partitions to a keyed topic as a migration because per-key ordering breaks at that moment.',
    followUps: [
      {
        prompt: 'The topic must grow from 8 to 12 partitions and consumers rely on per-key ordering. How would you make the change?',
        difficulty: 'advanced',
        keyPoints: [
          'Records already written stay in their old partition; new records for a moved key go to another partition',
          'Option: pause producers, let consumers drain all partitions to zero lag, add partitions, resume',
          'Option: create a new topic with the target partition count and cut over, draining the old topic first',
          'Consumers that keep per-key state must cope with a key arriving on a different partition',
        ],
      },
    ],
    prerequisites: ['Key-based partitioning', 'Java integer overflow'],
    versions: [
      { tech: 'Java', range: '15+', note: 'Math.absExact throws ArithmeticException on overflow; Math.abs never throws.' },
      { tech: 'Apache Kafka clients', range: '3.2+', note: 'KafkaProducer rejects a negative partition returned by a custom partitioner with IllegalArgumentException (KAFKA-7572); older clients sent the request and the broker rejected it.' },
    ],
    references: [
      { title: 'Java SE 17 API: Math.abs(int)', url: 'https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/lang/Math.html#abs(int)', kind: 'official' },
      { title: 'Apache Kafka documentation: Producer configs (partitioner.class)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
    ],
    hints: ['Look at the hash code of the third key.', 'What is the largest value an `int` can hold?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'executed', on: '2026-12-07' },
  },
  {
    id: 'kafka-producers-005',
    tags: ['ordering', 'partition-key', 'partitions'],
    difficulty: 'foundational',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Which ordering a keyed topic provides',
    prompt:
      'An order service publishes `OrderCreated`, `OrderPaid` and `OrderShipped` events to a topic with 12 partitions, using the order id as the key and the default partitioner. One producer instance is responsible for each order, and it uses the default client configuration (idempotence enabled). A consumer group reads the topic.\n\nWhich statements are true? Select all that apply.',
    options: [
      {
        id: 'per-key',
        text: 'The events of one order reach the consumer group in the order the producer sent them, because they share a key and therefore a partition.',
        rationale:
          'True. Records with the same key go to the same partition, a partition is an append-only log read in offset order, and the idempotent producer keeps its retries in order.',
      },
      {
        id: 'same-partition',
        text: 'Records of different orders that share a partition are also delivered in offset order, whatever their keys.',
        rationale:
          'True. Ordering is a property of the partition, not of the key. Every record in a partition is read in the order it was appended, whatever its key.',
      },
      {
        id: 'global',
        text: 'A consumer assigned all 12 partitions sees all events of the topic in produced order.',
        rationale:
          'False. There is no order across partitions. The consumer interleaves partitions according to fetch timing, so an event produced later on one partition can arrive before an earlier one on another.',
      },
      {
        id: 'add-partitions',
        text: 'If partitions are added later, each order\'s future events stay on the partition its earlier events used.',
        rationale:
          'False. The default partitioner computes the hash of the key modulo the partition count, so a different count sends many keys to different partitions.',
      },
      {
        id: 'timestamp',
        text: 'If two producers publish events for the same order, the broker orders them by their record timestamps.',
        rationale:
          'False. The broker appends records in the order the requests arrive at the leader. Record timestamps do not reorder anything, so two writers for one key can interleave in any order.',
      },
    ],
    answer: ['per-key', 'same-partition'],
    explanation:
      'Kafka guarantees order **within a partition** and nowhere else. Two things turn that into per-entity ordering:\n\n1. **A stable key.** The default partitioner hashes the key (murmur2) modulo the number of partitions, so all events of one order land in the same partition as long as the partition count does not change.\n2. **A single, well-behaved writer.** The leader appends requests in the order they arrive. One producer with idempotence enabled keeps its own retries in sequence; two independent writers for the same key have no defined order relative to each other.\n\nThe consumer side preserves this because each partition is consumed by exactly one member of the group, in offset order. Across partitions there is no order at all, even for a single consumer that owns them all.',
    productionImplications:
      'Choose the key as the entity whose events must stay in order, typically an aggregate id, and make sure only one writer produces events for it at a time. When an order of events across entities matters, Kafka partitioning cannot give it cheaply; the usual answers are a single partition, which caps throughput, or carrying a version or sequence number in the event so consumers can detect and handle gaps. Plan the partition count up front for keyed topics, because increasing it later breaks per-key ordering at the moment of change.',
    misconceptions: [
      {
        claim: 'Kafka keeps a topic in order.',
        correction: 'Only each partition is ordered. A topic with several partitions has no total order.',
      },
      {
        claim: 'Record timestamps let the broker order events from different producers.',
        correction: 'The append order at the partition leader decides. Timestamps are metadata that the broker does not sort by.',
      },
    ],
    modelAnswer:
      'Kafka only orders within a partition. With the order id as key, all events of one order go to the same partition, and with a single idempotent producer per order they stay in send order, so per order I get the sequence I need. Anything sharing a partition is ordered too, but there is no order between partitions, even for one consumer reading all of them. Two things break it: two producers writing the same key, because then append order is just arrival order, and adding partitions, because the hash modulo changes.',
    followUps: [
      {
        prompt: 'A consumer hands records to a thread pool for parallel processing. How do you keep per-order ordering?',
        difficulty: 'intermediate',
        keyPoints: [
          'Process each partition on one thread, or route records to workers by key hash so one key always goes to the same worker',
          'Commit an offset only when every record below it is finished',
          'Unbounded parallelism per record breaks per-key ordering',
        ],
      },
    ],
    prerequisites: ['Partitions and keys'],
    versions: [
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'enable.idempotence=true is the producer default.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Introduction, Main concepts and terminology', url: 'https://kafka.apache.org/documentation/#intro_concepts_and_terms', kind: 'official' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 3, Kafka Producers: Partitions' },
    ],
    estimatedSeconds: 75,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07', fingerprint: '3395a73096b662ad', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against Kafka 4.0 documentation: introduction (same key, same partition, per-partition order) and basic operations (adding partitions shuffles hash(key) placement).' },
  },
  {
    id: 'kafka-producers-006',
    tags: ['producer-config', 'idempotent-producer', 'delivery-timeout', 'acks'],
    difficulty: 'intermediate',
    format: 'complete-code',
    interaction: 'fill-blanks',
    title: 'Completing a producer configuration for a payments topic',
    prompt:
      'A payment service publishes to a topic with replication factor 3 and `min.insync.replicas=2`. The requirements: an acknowledged record survives the loss of one broker, internal retries never create duplicates or reorder records of a key, and throughput is as high as those guarantees allow. The producer must start without a configuration error.\n\nComplete the three blanks.',
    template: {
      language: 'properties',
      code: code`
        bootstrap.servers=kafka-1.example:9092,kafka-2.example:9092,kafka-3.example:9092
        enable.idempotence=true
        acks={{acks}}
        max.in.flight.requests.per.connection={{in-flight}}
        linger.ms=10
        request.timeout.ms=30000
        delivery.timeout.ms={{delivery-timeout}}
      `,
    },
    blanks: [
      {
        id: 'acks',
        options: [
          { id: 'all', text: '`all`', rationale: 'Correct. The leader waits for every in-sync replica, and together with `min.insync.replicas=2` an acknowledged record exists on at least two brokers. Idempotence also requires it.' },
          { id: 'one', text: '`1`', rationale: 'Only the leader has the record when it is acknowledged, so a leader failure can lose it. With `enable.idempotence=true` set explicitly, this conflict makes the producer constructor throw a `ConfigException`.' },
          { id: 'zero', text: '`0`', rationale: 'The producer does not wait for any response, so it cannot know about failures and cannot retry meaningfully. It also conflicts with explicit idempotence.' },
        ],
        answer: 'all',
      },
      {
        id: 'in-flight',
        options: [
          { id: 'five', text: '`5`', rationale: 'Correct. Five is the largest value the idempotent producer supports, and the broker uses sequence numbers to keep order across all of them.' },
          { id: 'one', text: '`1`', rationale: 'This also keeps order, but it allows only one request per broker connection at a time, which lowers throughput. With idempotence it is not needed for ordering.' },
          { id: 'ten', text: '`10`', rationale: 'The broker tracks the last five batches per producer and partition, so idempotence supports at most five. With `enable.idempotence=true` set explicitly, a larger value is a `ConfigException`.' },
        ],
        answer: 'five',
      },
      {
        id: 'delivery-timeout',
        options: [
          { id: 'two-minutes', text: '`120000`', rationale: 'Correct. The default of two minutes is at least `linger.ms + request.timeout.ms` (30,010 ms) and leaves room for several retries across a leader change.' },
          { id: 'twenty-seconds', text: '`20000`', rationale: 'This is shorter than `linger.ms + request.timeout.ms`. Because it is set explicitly, the producer constructor rejects it with a `ConfigException`.' },
          { id: 'thirty-seconds', text: '`30000`', rationale: 'Also below 30,010 ms, so it is rejected at startup. Even a value just above the minimum would leave no time for a retry after the first request times out.' },
        ],
        answer: 'two-minutes',
      },
    ],
    explanation:
      '**acks.** Surviving the loss of a broker requires that a record is on more than one broker before it is acknowledged, which only `acks=all` (together with `min.insync.replicas=2`) provides. The idempotent producer requires `acks=all` too.\n\n**max.in.flight.requests.per.connection.** Idempotence numbers the batches of each partition, and the leader keeps the state of the last five batches per producer. Up to five requests in flight, a batch that arrives out of sequence after a retry is rejected and resent in order, so ordering holds without dropping to one. Above five the guarantee cannot be kept.\n\n**delivery.timeout.ms.** This is the upper bound on the time from `send()` to the callback reporting success or failure, covering time in the accumulator, all retries and in-flight time. The producer checks that it is at least `linger.ms + request.timeout.ms`; a smaller value that the user set explicitly is a configuration error, while a smaller default would be raised silently with a warning.\n\nSince Kafka 3.0, `acks=all`, idempotence and five in-flight requests are already the defaults. Writing them out documents intent, and an explicit `enable.idempotence=true` changes how conflicts are handled: a conflicting setting fails at startup instead of silently disabling idempotence.',
    productionImplications:
      'Make durability-critical settings explicit so that a later tuning change, such as someone setting `acks=1` for latency, fails loudly instead of quietly turning idempotence off. Size `delivery.timeout.ms` for the longest disruption you want to ride out invisibly, typically a leader election plus metadata refresh, and decide what the application does when it does expire: the outcome is unknown, so a resend needs an event id that consumers can deduplicate on. Watch `record-retry-rate` and `record-error-rate` to see whether the timeout is being reached.',
    misconceptions: [
      {
        claim: 'Ordering with retries requires `max.in.flight.requests.per.connection=1`.',
        correction: 'Only without idempotence. The idempotent producer keeps order with up to five requests in flight.',
      },
      {
        claim: '`delivery.timeout.ms` can be set as short as the latency target of the calling request.',
        correction: 'It must be at least `linger.ms + request.timeout.ms`, and a useful value leaves room for retries. Bound the caller\'s wait separately, for example with a timeout on the returned future.',
      },
    ],
    modelAnswer:
      'Acks all, so a record is on every in-sync replica, which with min ISR two means at least two brokers, before it is acknowledged; idempotence requires it anyway. Max in flight five, because the idempotent producer keeps ordering with up to five and one would just cost throughput. And delivery timeout two minutes: it has to be at least linger plus request timeout, so twenty or thirty seconds would fail at startup, and I want room for retries during a leader election. I set idempotence explicitly so that a conflicting change later fails at startup instead of silently switching it off.',
    followUps: [
      {
        prompt: 'An HTTP handler must answer within 2 seconds, but the producer may take up to 2 minutes to give up. How do you reconcile the two?',
        difficulty: 'advanced',
        keyPoints: [
          'Do not lower delivery.timeout.ms below what retries need; wait on the future with a 2-second timeout instead',
          'A timed-out wait means "unknown", not "failed": the record may still be delivered',
          'Respond with an accepted or pending status, or use a transactional outbox so the HTTP request only writes to the database',
          'max.block.ms also bounds how long send() itself can block on metadata or a full buffer',
        ],
      },
    ],
    prerequisites: ['Producer acknowledgments', 'Idempotent producer'],
    versions: [
      { tech: 'Apache Kafka clients', range: '2.1+', note: 'delivery.timeout.ms bounds the whole send (KIP-91).' },
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'acks=all and enable.idempotence=true are the defaults.' },
      { tech: 'Apache Kafka clients', range: '3.2+', note: 'An explicit enable.idempotence=true with a conflicting setting raises ConfigException; otherwise idempotence is disabled silently.' },
    ],
    references: [
      { title: 'KIP-91: Provide Intuitive User Timeouts in The Producer', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-91+Provide+Intuitive+User+Timeouts+in+The+Producer', kind: 'spec' },
      { title: 'Apache Kafka documentation: Producer configs', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
    ],
    estimatedSeconds: 100,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07' },
  },
  {
    id: 'kafka-producers-007',
    tags: ['buffer-memory', 'max-block-ms', 'backpressure', 'producer-metrics', 'thread-dump'],
    difficulty: 'advanced',
    format: 'logs-metrics',
    interaction: 'single',
    title: 'Request threads parked inside the producer',
    prompt:
      'A checkout service publishes an event from its HTTP request threads with `producer.send(record, callback)`; it never calls `get()` on the returned future. Since 14:05 the service has had almost no free request threads and many requests fail after about 60 seconds with `org.apache.kafka.common.errors.TimeoutException`. At 14:03 one broker started showing very slow disk writes.\n\nBased on the evidence, which explanation fits?',
    exhibits: [
      {
        id: 'config',
        kind: 'code',
        language: 'properties',
        title: 'Producer configuration (excerpt)',
        code: code`
          acks=all
          linger.ms=5
          batch.size=65536
          buffer.memory=33554432
          max.block.ms=60000
          delivery.timeout.ms=120000
        `,
      },
      {
        id: 'metrics',
        kind: 'table',
        title: 'Producer metrics, one instance',
        columns: ['Metric', '13:55', '14:10'],
        rows: [
          ['record-send-rate', '2,400 /s', '310 /s'],
          ['request-latency-avg', '14 ms', '1,850 ms'],
          ['record-queue-time-avg', '6 ms', '4,200 ms'],
          ['buffer-available-bytes', '31.2 MB', '0.1 MB'],
          ['bufferpool-wait-ratio', '0.00', '0.91'],
          ['metadata-age', '42 s', '38 s'],
        ],
      },
      {
        id: 'thread-dump',
        kind: 'code',
        language: 'plaintext',
        title: 'Thread dump excerpt (37 request threads show this stack)',
        code: code`
          "http-nio-8080-exec-17" #81 daemon prio=5 TIMED_WAITING (parking)
              at jdk.internal.misc.Unsafe.park(Native Method)
              at java.util.concurrent.locks.LockSupport.parkNanos(LockSupport.java)
              at java.util.concurrent.locks.AbstractQueuedSynchronizer$ConditionObject.await(AbstractQueuedSynchronizer.java)
              at org.apache.kafka.clients.producer.internals.BufferPool.allocate(BufferPool.java)
              at org.apache.kafka.clients.producer.internals.RecordAccumulator.append(RecordAccumulator.java)
              at org.apache.kafka.clients.producer.KafkaProducer.doSend(KafkaProducer.java)
              at org.apache.kafka.clients.producer.KafkaProducer.send(KafkaProducer.java)
              at com.example.checkout.OrderEventPublisher.publish(OrderEventPublisher.java:42)
        `,
      },
    ],
    options: [
      {
        id: 'buffer-full',
        text: 'Batches drain far more slowly than records arrive, so the 32 MB record buffer is full and `send()` blocks waiting for free memory, failing after `max.block.ms`.',
        rationale:
          'Correct. `buffer-available-bytes` is near zero, threads spend 91% of the time waiting on the buffer pool, and the stacks are parked in `BufferPool.allocate`. Slow produce requests to one broker keep batches in memory longer until the buffer is exhausted.',
      },
      {
        id: 'metadata',
        text: 'The producer has lost the metadata for the topic, so `send()` blocks waiting for a metadata update and fails after `max.block.ms`.',
        rationale:
          'A metadata wait would show threads in the producer\'s metadata wait, not in `BufferPool.allocate`, and `metadata-age` shows that metadata is being refreshed normally. `max.block.ms` does bound both waits, which makes this tempting.',
      },
      {
        id: 'sync-acks',
        text: 'With `acks=all`, `send()` does not return until the in-sync replicas have confirmed the record, so a slow follower holds each request thread for the length of the request.',
        rationale:
          '`send()` is asynchronous: it appends to an in-memory batch and returns a future. Waiting for the acknowledgement happens only in `get()` or in the callback, and this service calls neither on the request thread.',
      },
      {
        id: 'linger',
        text: '`linger.ms=5` forces each record to wait in its batch, and under load these waits accumulate on the calling threads until they time out.',
        rationale:
          'Linger delays when a batch is sent, on the background sender thread. It never makes the calling thread wait, and 5 ms cannot explain a 4-second queue time or 60-second blocking.',
      },
      {
        id: 'in-flight',
        text: 'Each connection has reached `max.in.flight.requests.per.connection`, and `send()` blocks until one of those requests completes.',
        rationale:
          'The in-flight limit holds ready batches in the accumulator; it does not block `send()` directly. It contributes to the buffer filling up, but the calling thread waits only when no buffer memory is left.',
      },
    ],
    answer: 'buffer-full',
    explanation:
      '`send()` serializes the record, picks a partition and appends it to a per-partition batch in the **record accumulator**, a memory pool of `buffer.memory` bytes (32 MB here). A background sender thread drains ready batches to the partition leaders. `send()` blocks only in two places, both bounded by `max.block.ms`: while waiting for metadata of the topic, and while waiting for **free buffer memory**.\n\nThe evidence points at the second:\n\n- `request-latency-avg` went from 14 ms to 1,850 ms after one broker\'s disk slowed down. With `acks=all`, every partition that has a replica on that broker is now slow to acknowledge.\n- Batches therefore stay in memory longer (`record-queue-time-avg` 4.2 s) and the pool runs out (`buffer-available-bytes` 0.1 MB, `bufferpool-wait-ratio` 0.91).\n- The calling threads are parked in `BufferPool.allocate`. After 60 seconds without memory, `send()` throws a `TimeoutException`, which is what the requests report.\n\nThe effect is that a slow broker becomes thread starvation in an unrelated HTTP service. Notably, it is not only traffic for the slow partitions that blocks: the buffer is shared, so every `send()` waits.',
    productionImplications:
      'A full producer buffer is backpressure, and the default reaction, blocking the caller for up to a minute, is rarely what an HTTP service wants. Decide on the behaviour explicitly: a short `max.block.ms` with a fast failure or a fallback (such as writing to an outbox table), a bulkhead so that publishing cannot consume all request threads, or decoupling publishing from the request path entirely. Alert on `bufferpool-wait-ratio` and `buffer-available-bytes`, which move before callers start timing out. Raising `buffer.memory` only buys time when the drain rate stays below the arrival rate. On the broker side, the slow disk should show up in produce request latency and in followers falling out of the ISR.',
    misconceptions: [
      {
        claim: '`KafkaProducer.send()` waits for the broker to acknowledge the record.',
        correction: 'It returns a future after appending to an in-memory batch. It blocks only for metadata or for buffer memory, each bounded by `max.block.ms`.',
      },
      {
        claim: 'A slow broker only affects the partitions it leads or replicates.',
        correction: 'All partitions share one producer buffer. Once slow batches fill it, sends to healthy partitions block as well.',
      },
    ],
    modelAnswer:
      'The threads are parked in BufferPool.allocate, buffer-available-bytes is almost zero and the wait ratio is ninety percent, so send is blocking on producer memory. Send is normally asynchronous, it just appends to a batch, but when the thirty-two megabyte accumulator is full it waits for memory for up to max.block.ms, sixty seconds here, and then throws a timeout. The buffer filled because the slow broker pushed request latency to nearly two seconds with acks all, so batches drained more slowly than records arrived. Metadata is fine, so it is not a metadata wait. I would make the failure fast with a short max.block.ms and a fallback such as an outbox, isolate publishing from the request threads, and alert on the buffer metrics.',
    followUps: [
      {
        prompt: 'Would increasing `buffer.memory` to 256 MB fix this incident?',
        difficulty: 'advanced',
        keyPoints: [
          'It delays the blocking but does not fix it while the drain rate is below the arrival rate',
          'Records then wait longer in memory, so more of them hit delivery.timeout.ms and fail anyway',
          'More memory at risk if the process dies: unsent records are lost',
          'The real fixes are on the slow broker and in how the application handles backpressure',
        ],
      },
      {
        prompt: 'The team wants publishing to never block or fail an HTTP request, while still not losing events. What design would you propose?',
        difficulty: 'expert',
        keyPoints: [
          'Transactional outbox: write the event to the database in the business transaction, relay it to Kafka asynchronously',
          'The relay absorbs broker slowness and retries without holding request threads',
          'Events need an id for consumer-side deduplication because the relay is at-least-once',
          'Monitor relay lag as the new backpressure signal',
        ],
      },
    ],
    prerequisites: ['Producer batching', 'Reading a Java thread dump'],
    versions: [
      { tech: 'Apache Kafka clients', range: '2.1+', note: 'max.block.ms bounds both metadata waits and buffer allocation in send(); delivery.timeout.ms bounds the rest of the send.' },
    ],
    references: [
      { title: 'Apache Kafka documentation: Producer configs (buffer.memory, max.block.ms)', url: 'https://kafka.apache.org/documentation/#producerconfigs', kind: 'official' },
      { title: 'KafkaProducer (Kafka 4.0 API)', url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html', kind: 'official' },
      { title: 'Apache Kafka documentation: Monitoring (producer metrics)', url: 'https://kafka.apache.org/documentation/#monitoring', kind: 'official' },
    ],
    hints: ['Which producer class is at the top of the Kafka part of the stack?', 'Compare `buffer-available-bytes` with `buffer.memory`.'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'kafka-producers-008',
    tags: ['producer-internals', 'record-accumulator', 'sender-thread', 'callbacks', 'interview'],
    difficulty: 'advanced',
    format: 'open-ended',
    interaction: 'open',
    title: 'From send() to the callback',
    prompt:
      'An interviewer asks: *"Walk me through what happens between a call to `KafkaProducer.send(record, callback)` and the moment the callback runs. Where can the calling thread block, where can the send fail, and what decides when the callback fires?"*\n\nAssume a Java client on Kafka 4.x with `acks=all` and idempotence enabled.',
    rubric: [
      { id: 'client-steps', text: 'Describes the steps on the calling thread: serialization of key and value, choice of partition (explicit, key hash or sticky for null keys), append to a per-partition batch in the record accumulator, return of a future', weight: 3, level: 'must' },
      { id: 'sender', text: 'Explains that a background sender thread drains batches that are full or have waited `linger.ms`, grouping them into one produce request per broker', weight: 3, level: 'must' },
      { id: 'broker-acks', text: 'Explains the broker side with `acks=all`: the leader appends, followers fetch, and the response is sent when the high watermark passes the batch; `min.insync.replicas` can reject the write', weight: 2, level: 'must' },
      { id: 'blocking', text: 'Names the only places `send()` blocks: waiting for topic metadata and waiting for buffer memory, both bounded by `max.block.ms`', weight: 2, level: 'senior' },
      { id: 'failures', text: 'Distinguishes failure types: errors reported at once (a serialization error is thrown from `send()`; an oversized record or a timeout waiting for metadata or memory comes back through the callback and a failed future instead), retriable errors retried within `delivery.timeout.ms`, and non-retriable errors passed to the callback', weight: 2, level: 'senior' },
      { id: 'callback-thread', text: 'States that callbacks generally run on the producer I/O thread, in order per partition, and must not block or do heavy work', weight: 2, level: 'senior' },
      { id: 'idempotence', text: 'Explains how producer id and sequence numbers make retries safe and ordered with up to five requests in flight', weight: 1, level: 'senior' },
      { id: 'tuning', text: 'Connects the path to tuning and monitoring: linger and batch size, compression per batch, buffer metrics, request latency, and the meaning of an expired delivery timeout as an unknown outcome', weight: 2, level: 'staff' },
    ],
    redFlags: [
      'Says send() waits for the broker acknowledgement before returning',
      'Believes each send() produces its own network request',
      'Does blocking work, such as a database call or future.get(), inside the callback',
      'Treats a delivery timeout as proof that the record was not written',
      'Thinks min.insync.replicas makes the leader wait for that many replicas rather than for the whole ISR',
    ],
    explanation:
      '**On the calling thread.** `send()` first makes sure it has metadata for the topic, waiting up to `max.block.ms` if not. It serializes key and value, chooses a partition (the one given in the record, the murmur2 hash of the key modulo the partition count, or, for null keys, a sticky partition that the producer changes after roughly `batch.size` bytes), checks the record size against `max.request.size`, and appends it to the open batch for that partition in the record accumulator. If the `buffer.memory` pool has no room, it waits, again bounded by `max.block.ms`. It returns a future. A serialization error is thrown from `send()`. An oversized record, or a timeout waiting for metadata or buffer memory, is not thrown in the Kafka 4.0 client: `send()` runs the callback immediately on the calling thread and returns a future that has already failed.\n\n**On the sender thread.** A single background thread looks for batches that are ready, meaning full at `batch.size` or older than `linger.ms`, groups the ready batches by leader broker into one produce request each, and respects `max.in.flight.requests.per.connection`. Compression is applied to whole batches. With idempotence each batch carries the producer id and a per-partition sequence number.\n\n**On the broker.** The partition leader validates the batch (including the sequence number), appends it, and with `acks=all` parks the request until every in-sync replica has fetched the batch and the high watermark has passed it. If the ISR is smaller than `min.insync.replicas`, the write is rejected with a not-enough-replicas error.\n\n**Completion.** When the response arrives, the sender thread completes the future and runs the callbacks of that batch, in order. Retriable errors (leader change, timeout, not enough replicas) cause the batch to be retried until `delivery.timeout.ms` expires, counted from when `send()` returned. Non-retriable errors and expiry complete the callback with the exception. Because callbacks generally run on the one I/O thread, a slow callback stalls all sends of that producer.',
    productionImplications:
      'Most production problems map onto one step of this path. Many tiny requests means batching is not happening (linger and batch size). Request threads stuck in `send()` means the buffer or metadata wait. Latency that comes and goes with ISR changes means slow followers with `acks=all`. Producer throughput collapsing with callbacks doing database work means the I/O thread is blocked. And an expired `delivery.timeout.ms` means the outcome is unknown, so resends need an event id that downstream systems can deduplicate. Monitoring the matching producer metrics (records per request, queue time, buffer availability, request latency, retry and error rates) lets you place a problem on the path quickly.',
    misconceptions: [
      {
        claim: 'The callback runs on the thread that called `send()`.',
        correction: 'It runs on the producer\'s sender I/O thread, so it must be quick and must not block.',
      },
      {
        claim: 'Every `send()` call becomes one network request.',
        correction: 'Records are batched per partition, and batches for the same broker are combined into one request.',
      },
      {
        claim: 'A `TimeoutException` in the callback means the record was not written.',
        correction: 'It means the producer stopped waiting. The broker may have appended the record; the outcome is unknown.',
      },
    ],
    modelAnswer:
      'On my thread, send makes sure it has metadata for the topic, serializes key and value, picks the partition, from the key hash or a sticky partition for null keys, and appends the record to that partition\'s batch in the accumulator. Then it returns a future. It can only block in two places: waiting for metadata and waiting for buffer memory, both capped by max.block.ms. A serialization error is thrown right there, while an oversized record or a metadata timeout is reported through the callback.\n\nA background sender thread takes batches that are full or have lingered long enough, combines them into one request per broker, compresses them and tags them with the producer id and sequence numbers. With acks all, the leader appends and answers once all in-sync replicas have the batch, or rejects it if the ISR is below the minimum.\n\nWhen the response comes back, the sender thread runs the callbacks for that batch in order. Retriable errors are retried until the delivery timeout, counted from when send returned; anything else goes to the callback. Because callbacks run on that single I/O thread, I keep them tiny, and I treat a timeout as an unknown outcome, not as a failure.',
    followUps: [
      {
        prompt: 'A developer puts a database update in the callback to mark the event as published. What goes wrong, and what would you do instead?',
        difficulty: 'advanced',
        keyPoints: [
          'The callback blocks the single sender thread, so all sends of that producer slow down and the buffer fills',
          'A crash between broker append and database update republishes the event later, so duplicates remain possible',
          'Hand the completion to another executor, or batch the status updates',
          'Better: a transactional outbox where the relay, not the request path, tracks publication',
        ],
        modelAnswer:
          'The callback runs on the producer\'s only I/O thread, so every millisecond of database work there delays every other batch of that producer, the buffer fills, and eventually callers block in send. It also does not make publishing exactly-once: if the process dies after the broker appended the record but before the update commits, the event is published again on restart. I would hand completions to a separate executor if I need them, but for "mark as published" I would rather use a transactional outbox, where the relay process owns the publication status and consumers deduplicate by event id.',
      },
      {
        prompt: 'With `max.in.flight.requests.per.connection=5`, a batch for partition 0 fails with a retriable error while two later batches for the same partition are already in flight. Describe what the broker and the producer do, step by step, and why ordering is preserved.',
        difficulty: 'expert',
        keyPoints: [
          'The later batches carry higher sequence numbers than the leader expects next, so the leader rejects them as out of sequence',
          'The producer requeues the failed batch and the rejected batches in sequence order and resends them',
          'If a later batch had actually been appended, its retry is recognised as a duplicate and acknowledged without appending',
          'Callbacks still fire in send order per partition',
        ],
        modelAnswer:
          'Each batch for partition 0 carries a sequence number, and the leader only appends a batch whose first sequence follows the last one it wrote for this producer. When the first batch fails, the two later ones arrive with sequence numbers that skip ahead, so the leader rejects them with an out-of-order sequence error rather than appending them. The producer puts all three back in the accumulator in sequence order and resends from the failed one. If one of them had in fact been appended before, say its response was lost, the leader sees a sequence it already has and acknowledges it without writing it again. So the log ends up with each batch once, in send order, and the callbacks complete in that order too.',
      },
    ],
    prerequisites: ['Producer configuration basics', 'Partition leaders and the ISR'],
    versions: [
      { tech: 'Apache Kafka clients', range: '2.4+', note: 'Sticky partitioning for records without a key (KIP-480).' },
      { tech: 'Apache Kafka clients', range: '3.0+', note: 'acks=all and idempotence are the defaults.' },
    ],
    references: [
      { title: 'KafkaProducer (Kafka 4.0 API)', url: 'https://kafka.apache.org/40/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html', kind: 'official' },
      { title: 'KIP-480: Sticky Partitioner', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-480%3A+Sticky+Partitioner', kind: 'spec' },
      { title: 'Apache Kafka 4.0 documentation: Producer configs', url: 'https://kafka.apache.org/40/configuration/producer-configs/', kind: 'official', locator: 'acks, enable.idempotence, linger.ms, delivery.timeout.ms, max.block.ms, partitioner.class' },
      { title: 'Apache Kafka 4.0 source: KafkaProducer.doSend', url: 'https://github.com/apache/kafka/blob/4.0/clients/src/main/java/org/apache/kafka/clients/producer/KafkaProducer.java', kind: 'official', locator: 'doSend: exception handling (ApiException is returned in the future)' },
      { title: 'Kafka: The Definitive Guide, 2nd edition (Shapira, Palino, Sivaram, Petty)', kind: 'book', locator: 'Chapter 3, Kafka Producers: Producer Overview' },
    ],
    estimatedSeconds: 420,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', by: 'second-model', checks: ['claims', 'references', 'versions', 'explanation', 'rubric'], limitations: 'Send path checked against Kafka 4.0 documentation and client source. The book locator was not checked. Tuning and outbox advice was read for balance, not verified.', fingerprint: 'b0447a1af8a572e2' },
  },
])
