import { defineQuestions } from '@/content/define'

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
])
