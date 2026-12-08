import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'kafka-consumer-groups',
  title: 'Kafka consumer groups: assignment, commits and rebalancing',
  area: 'backend',
  summary:
    'Watch partitions move between the members of a consumer group, see lag build up, and find out which records are read again after a crash or a rebalance.',
  objectives: [
    { concept: 'consumer-groups-offsets', objective: 'cg-assignment' },
    { concept: 'consumer-groups-offsets', objective: 'cg-offset-commit' },
    { concept: 'consumer-groups-offsets', objective: 'cg-rebalance' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['append-only-log', 'kafka-partitions-ordering'],
  learn: [
    'Why a group never uses more consumers than the topic has partitions.',
    'What lag measures, and why a crashed consumer makes it grow on its partitions only.',
    'Where a new owner starts reading after a rebalance, and why uncommitted work is done again.',
    'Why committing before a partition moves, not leaving gracefully, is what prevents reprocessing.',
  ],
  assumptions: [
    'One topic, read by one consumer group whose members subscribe to it.',
    'Offsets are committed explicitly by the application after processing (auto-commit is off).',
    'Members do not commit in a rebalance listener when partitions are revoked.',
  ],
  simplifications: [
    'Rebalances are eager: every partition is revoked and reassigned. The cooperative protocol and the consumer protocol of KIP-848 move only the partitions that change owner.',
    'Partitions are assigned with the range strategy (one topic) over members sorted by name; real member ids are generated, so the order differs. The assignment is computed by the coordinator here, by the group leader client in Kafka.',
    'A rebalance is instant: no join and sync phases, no pause while members rejoin. A new group starts at offset 0; real consumers use `auto.offset.reset` when nothing is committed, and the CLI shows lag as `-` until the first commit.',
    'A crashed member is removed by one "session times out" step; in Kafka that takes about `session.timeout.ms` (default 45 s). Heartbeats and `max.poll.interval.ms` are not timed.',
    'Processing happens inside the poll, and each poll reads a fixed number of records per partition.',
    'No static membership, no replication or broker failures, no consumer lag from slow processing, no committing on revocation (auto-commit would do that).',
  ],
  versions:
    'Classic protocol with eager Range, as Kafka 4.1 clients default (`group.protocol=classic`; Range + CooperativeSticky resolves to Range). Opt-in: KIP-429 cooperative, KIP-848 consumer protocol.',
  scenarios: ['scale-out', 'crash-before-commit', 'commit-then-leave', 'leave-without-commit'],
  predictions: [
    {
      id: 'c2-gets',
      scenario: 'scale-out',
      beforeStep: 2,
      prompt: 'c1 owns all four partitions and has committed. c2 now joins the group. What does c2 get?',
      options: [
        { id: 'half', text: 'Two of the four partitions, after the group rebalances.' },
        { id: 'none', text: 'Nothing: c1 keeps its partitions until it leaves.' },
        { id: 'all', text: 'All four: the newest member takes over.' },
      ],
      answer: 'half',
      explanation:
        'A join triggers a rebalance: with the classic protocol and Range, every partition is revoked and dealt out again, two each (Kafka 4.1.0: c1 got P0 and P1, c2 got P2 and P3). "Nothing" assumes members keep what they own until they leave; that holds only for sticky or cooperative assignors. "All four" assumes the newest member wins; assignment splits evenly by sorted member id, not by arrival.',
    },
    {
      id: 'c5-gets',
      scenario: 'scale-out',
      beforeStep: 5,
      prompt: 'Four members each own one of the four partitions. c5 joins. What does c5 get?',
      options: [
        { id: 'one', text: 'One partition: someone gives theirs up.' },
        { id: 'shares', text: 'A share of a partition, read together with its current owner.' },
        { id: 'none', text: 'No partition: it stays idle.' },
      ],
      answer: 'none',
      explanation:
        'Within a group, each partition is read by exactly one member, so a fifth member of a four-partition topic gets none (Kafka 4.1.0: c5 showed 0 partitions). "One partition" assumes the assignor makes room for everyone; it only divides what exists. "A share" assumes members can read a partition together; that is what separate groups do, not members of one group (in a classic consumer group). c5 adds no throughput and only stands by for a failure.',
    },
    {
      id: 'p0-stalls',
      scenario: 'crash-before-commit',
      beforeStep: 4,
      prompt:
        'c1 has just crashed, and its session has not timed out yet. New records arrive on both partitions. What happens on P0, which c1 owned?',
      options: [
        { id: 'grows', text: 'Nobody reads P0, so its lag grows until the group notices c1 is gone.' },
        { id: 'taken-over', text: 'c2 takes over P0 at once and reads the new records.' },
      ],
      answer: 'grows',
      explanation:
        'The coordinator only learns a member is gone when heartbeats stop for `session.timeout.ms` (default 45 s) or the member leaves; a killed process sends no leave. Until then c1 still owns P0 and nobody reads it. "c2 takes over at once" assumes crashes are detected instantly. Kafka 4.1.0 with a 12 s timeout: P1 kept flowing, P0 moved about 12.5 s after the kill.',
    },
    {
      id: 'p0-restart',
      scenario: 'crash-before-commit',
      beforeStep: 6,
      prompt:
        'After the rebalance c2 owns P0. c1 had processed offsets 0–3 of P0 but never committed. Where does c2 start reading P0?',
      options: [
        { id: 'zero', text: 'At offset 0, the start of the log, so offsets 0–3 are processed again.' },
        { id: 'four', text: 'At offset 4, where c1 stopped.' },
        { id: 'end', text: 'At the end of the log, skipping what c1 left behind.' },
      ],
      answer: 'zero',
      explanation:
        "c1's position lived in its memory and died with it. If P0 has a committed offset, c2 resumes there and repeats c1's uncommitted work (at-least-once). Here nothing was committed on P0 (the simulation treats this as offset 0): with `auto.offset.reset=earliest`, as run on Kafka 4.1.0, c2 starts at 0; with the client default `latest` it would skip to the end, the \"end\" option. \"Offset 4\" treats the position as shared state; it is not.",
    },
    {
      id: 'graceful-duplicates',
      scenario: 'commit-then-leave',
      beforeStep: 3,
      prompt: "c1 committed P0 at 4 and then left. c2 now polls P0. Does c2 process any of P0's offsets a second time?",
      options: [
        { id: 'no', text: 'No: it starts at the committed offset, 4.' },
        { id: 'yes', text: 'Yes: a rebalance always replays the last poll.' },
      ],
      answer: 'no',
      explanation:
        'The new owner starts at the committed offset, and c1 committed everything it processed, so nothing is repeated (Kafka 4.1.0: c2 read only the new offsets). "A rebalance always replays" confuses moving ownership with replaying: only the gap between processed and committed is repeated. Compare the scenario where c1 leaves without committing: there the same graceful leave does replay offsets 0 to 3.',
    },
  ],
  checks: ['kafka-consumers-004', 'kafka-consumers-001', 'kafka-consumers-002'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-kafka-rebalance-loop',
      why: 'The simulation covers commits, membership changes and where a new owner resumes; it does not time heartbeats or poll intervals, so those are extra evidence here. Compare lag with commit activity, follow how membership and generations change over time, and ask where each consumer resumes.',
    },
    {
      kind: 'incident',
      id: 'incident-kafka-duplicate-processing',
      why: 'Use the commit and rebalance scenarios as a lens. Line up the times of the duplicates against other events in the timeline, and compare committed offsets with what each consumer had processed when a partition changed owner.',
    },
  ],
  references: [
    {
      title: 'Apache Kafka documentation: design, consumer position',
      url: 'https://kafka.apache.org/41/design/design/#consumer-position',
      kind: 'official',
    },
    {
      title: 'Apache Kafka documentation: consumer configs (session.timeout.ms, max.poll.interval.ms)',
      url: 'https://kafka.apache.org/41/configuration/consumer-configs/',
      kind: 'official',
    },
    {
      title: 'RangeAssignor (Kafka javadoc)',
      url: 'https://kafka.apache.org/41/javadoc/org/apache/kafka/clients/consumer/RangeAssignor.html',
      kind: 'official',
    },
    {
      title: 'KIP-429: Kafka Consumer Incremental Rebalance Protocol',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-429%3A+Kafka+Consumer+Incremental+Rebalance+Protocol',
      kind: 'spec',
    },
    {
      title: 'KIP-848: The Next Generation of the Consumer Rebalance Protocol',
      url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-848%3A+The+Next+Generation+of+the+Consumer+Rebalance+Protocol',
      kind: 'spec',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'executed',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation', 'versions'],
    fingerprint: '528ba0d8841db347',
    limitations:
      'All four scenarios reproduced on Kafka 4.1.0 in Docker (classic protocol, Range, kill -9, SIGTERM); outcomes matched. KIP-848 revocation seen once; cooperative rebalancing not run. Offset 0 needed auto.offset.reset=earliest. Explanations revised in a 2026-12-08 feedback audit, checked by a separate model review; no human review. See experiments/kafka/.',
  },
})
