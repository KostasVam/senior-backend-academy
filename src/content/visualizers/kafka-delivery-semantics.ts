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
    '`enable.idempotence` defaults to true since Kafka 3.0 (seen in 4.1.0), so scenario 1 sets it false; conflicting settings turn it off silently unless set explicitly (then ConfigException).',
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
        'Without idempotence the broker cannot tell a retry from a new send: it does not compare payloads, it appends. The first attempt was written and only the acknowledgement was lost, so the retry is a second record (Kafka 4.1.0 behind a proxy that dropped one response: offsets 0 and 1). "One" assumes the broker deduplicates by content, which a plain log does not. The producer retries because dropping the send could lose it; both copies will be consumed.',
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
        'The producer tags each batch with its producer id and a sequence number; the broker has already written that sequence, so it acknowledges the retry without appending (Kafka 4.1.0: one record). "Idempotence only applies to the consumer" mixes up two meanings: this is a producer and broker feature. It covers its own retries in one producer session, not a consumer processing a record twice or a resend by a new producer.',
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
        'A restarted consumer resumes at the committed offset, and the commit already said m1 was done, so m1 is skipped and its effect is lost: at most once (Kafka 4.1.0 read the second record after a commit-then-crash). "m1" assumes the broker knows which records the application finished; it only knows what was committed.',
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
        'The first effect happened outside Kafka and the crash did not undo it. Processing before committing loses no record, but a crash between the two repeats the work: at least once (Kafka 4.1.0 redelivered m1). "Once" assumes Kafka remembers what the application did. "Never" assumes a crash rolls effects back; a charge or an email is not tied to the offset.',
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
        'Delivery is still at least once (the record arrives twice), but the effect is idempotent: the id and the effect were stored together, so the second delivery finds the id and does nothing. "Twice" confuses delivery with effect. This is application logic, not a Kafka feature, and it only works if the id and the effect are stored atomically.',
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
    method: 'executed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation', 'versions'],
    fingerprint: 'eae7525c1471d5af',
    limitations:
      'All five scenarios reproduced on Kafka 4.1.0 in Docker and matched (dropping proxy, crash before/after commit, file as idempotent-consumer id table). Transactions and read_committed not tested. Explanations revised in a 2026-12-08 feedback audit, checked by a separate model review; no human review. See experiments/kafka/.',
  },
})
