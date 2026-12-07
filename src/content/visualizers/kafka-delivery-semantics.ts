import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'kafka-delivery-semantics',
  title: 'Kafka delivery semantics: lost acknowledgements, commit order and idempotence',
  area: 'backend',
  summary:
    'Follow two messages from producer to side effect. Lose an acknowledgement, crash the consumer before or after it commits, and see where duplicates and losses come from and what removes them.',
  objectives: [
    { concept: 'delivery-guarantees', objective: 'dg-definitions' },
    { concept: 'delivery-guarantees', objective: 'dg-ack-order' },
    { concept: 'delivery-guarantees', objective: 'dg-exactly-once-effect' },
    { concept: 'idempotency', objective: 'idem-key-dedup' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['append-only-log', 'consumer-groups-offsets'],
  learn: [
    'Why a producer that retries after a lost acknowledgement can write a message twice.',
    'What the idempotent producer removes (its own retry duplicates) and what it does not.',
    'How committing before or after processing gives at-most-once or at-least-once behaviour.',
    'How at-least-once delivery plus an idempotent consumer gives each message one effect.',
  ],
  assumptions: [
    'One producer session writes to one partition, and one consumer reads it.',
    'The idempotent consumer records the applied message id in the same transaction as the effect, so both happen or neither does.',
    'Message ids are unique per business event.',
  ],
  simplifications: [
    'A lost acknowledgement is an explicit action; request timeouts, `delivery.timeout.ms` and in-flight request limits are not modelled.',
    'A single partition, no batching and no producer restarts: the broker deduplicates per producer id, partition and sequence, so a restarted producer (new id) or an application-level resend is not deduplicated.',
    'Kafka transactions and `isolation.level=read_committed`, which make read-process-write within Kafka exactly once, are not modelled here.',
    'The consumer handles one record at a time and commits the offset after it.',
  ],
  versions:
    'Since Kafka 3.0 `enable.idempotence` defaults to true; conflicting settings (acks not all, retries 0, max.in.flight above 5) silently turn it off unless it is set explicitly.',
  scenarios: ['lost-ack', 'lost-ack-idempotent', 'commit-first', 'process-first', 'process-first-idempotent'],
  predictions: [
    {
      id: 'retry-copies',
      scenario: 'lost-ack',
      beforeStep: 2,
      prompt:
        'm2 was written but its acknowledgement was lost. The producer, without idempotence, retries m2. How many copies of m2 will the log hold?',
      options: [
        { id: 'one', text: 'One: the broker sees it is the same message.' },
        { id: 'two', text: 'Two: the broker appends the retry as a new record.' },
      ],
      answer: 'two',
      explanation:
        'Without idempotence the broker has nothing to recognise a retry by, so it appends the message again. Both copies will be consumed.',
    },
    {
      id: 'retry-copies-idempotent',
      scenario: 'lost-ack-idempotent',
      beforeStep: 2,
      prompt:
        'Same situation, but the idempotent producer is on. How many copies of m2 will the log hold after the retry?',
      options: [
        { id: 'one', text: 'One: the broker recognises the producer id and sequence number.' },
        { id: 'two', text: 'Two: idempotence only applies to the consumer.' },
      ],
      answer: 'one',
      explanation:
        "With idempotence the producer tags each batch with its producer id and a sequence number, and the broker discards a batch it has already written (within one producer session). This removes duplicates from the producer's own retries, not from a consumer that processes a record twice.",
    },
    {
      id: 'after-restart',
      scenario: 'commit-first',
      beforeStep: 6,
      prompt:
        'The consumer committed offset 1 right after reading m1, then crashed before applying m1, and restarted. Which message does it read next?',
      options: [
        { id: 'm1', text: 'm1, because it was never applied.' },
        { id: 'm2', text: 'm2, because the committed offset is already past m1.' },
      ],
      answer: 'm2',
      explanation:
        'A restarted consumer resumes at the committed offset. The commit said m1 was done, so m1 is skipped and its effect is lost: committing before processing gives at most once.',
    },
    {
      id: 'm1-effects',
      scenario: 'process-first',
      beforeStep: 7,
      prompt:
        'The consumer applied m1, crashed before committing, restarted at offset 0 and read m1 again. After it applies m1 now, how many times will m1 have taken effect?',
      options: [
        { id: 'once', text: 'Once: Kafka knows m1 was already delivered.' },
        { id: 'twice', text: 'Twice.' },
        { id: 'never', text: 'Never: the crash undid the first effect.' },
      ],
      answer: 'twice',
      explanation:
        'The first effect happened outside Kafka and was not undone by the crash. Processing before committing means no record is lost, but a crash between the two repeats the work: at least once.',
    },
    {
      id: 'm1-effects-idempotent',
      scenario: 'process-first-idempotent',
      beforeStep: 7,
      prompt:
        'Same crash, but the consumer records each applied message id in the same transaction as its effect. After it handles m1 the second time, how many times will m1 have taken effect?',
      options: [
        { id: 'once', text: 'Once: the consumer finds m1 already recorded and skips it.' },
        { id: 'twice', text: 'Twice: the record was delivered twice.' },
      ],
      answer: 'once',
      explanation:
        'Delivery is still at least once, but the effect is now idempotent: the recorded id and the effect were committed together, so the second delivery finds the id and does nothing.',
    },
  ],
  checks: ['kafka-producers-003', 'kafka-delivery-004', 'kafka-delivery-005'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-kafka-duplicate-processing',
      why: 'The simulation shows two sources of duplicates: producer retries and consumer redelivery. Decide from the topic contents and the consumer-side evidence which one applies here, and check whether the handler’s side effect is protected the way the idempotent consumer is.',
    },
    {
      kind: 'design',
      id: 'design-idempotency-service',
      why: 'The design is the idempotent consumer from the last scenario at service scale: a key per operation, one recorded outcome, replays answered from it. Check where the key is recorded relative to the effect, and how duplicate redelivery and duplicate relay rows are told apart.',
    },
    {
      kind: 'exercise',
      id: 'exercise-py-in-order-delivery',
      why: 'Under at-least-once delivery the consumer sees repeats. The simulation records message ids; here a per-key high-water mark is the compact record of what was already applied. Note what the exercise adds, holding back events that arrive early, and why the mark must be stored with the effect.',
    },
  ],
  references: [
    {
      title: 'Apache Kafka documentation: design, message delivery semantics',
      url: 'https://kafka.apache.org/41/design/design/#message-delivery-semantics',
      kind: 'official',
    },
    {
      title: 'Apache Kafka documentation: producer configs (enable.idempotence)',
      url: 'https://kafka.apache.org/41/configuration/producer-configs/#producerconfigs_enable.idempotence',
      kind: 'official',
    },
    {
      title: 'KIP-98: Exactly Once Delivery and Transactional Messaging',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging',
      kind: 'spec',
    },
    {
      title: 'KIP-679: Producer will enable the strongest delivery guarantee by default',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-679%3A+Producer+will+enable+the+strongest+delivery+guarantee+by+default',
      kind: 'spec',
    },
  ],
  review: {
    status: 'reviewed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references'],
    fingerprint: '8d1ad4fd19872e5d',
    limitations:
      '2026-12-08: the transfer applications were checked by a second model against the linked content. 2026-12-07: Claims checked against the Kafka 4.1 design and producer-config pages, KIP-98 and KIP-679 as fetched; broker-side sequence-window details and transactions not checked. The simulation was not compared with a running Kafka cluster.',
  },
})
