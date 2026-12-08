import { defineVisualizer } from '@/domain/content/visualizer'

export default defineVisualizer({
  id: 'transactional-outbox',
  title: 'Transactional outbox: why dual writes fail and what the outbox guarantees',
  area: 'backend',
  summary:
    'Save an order and announce it on a broker. Crash the service between the two writes, fail a commit after publishing, then switch to an outbox and crash its relay, and see which failures disappear and which one remains for the consumer to handle.',
  objectives: [
    { concept: 'transactional-outbox', objective: 'outbox-problem' },
    { concept: 'transactional-outbox', objective: 'outbox-mechanism' },
    { concept: 'transactional-outbox', objective: 'outbox-operations' },
    { concept: 'idempotency', objective: 'idem-key-dedup' },
  ],
  level: 3,
  minutes: 12,
  prerequisites: ['transaction-acid', 'delivery-guarantees'],
  learn: [
    'Why writing to a database and then to a broker (or the reverse) can lose an event or announce something that never happened.',
    'How writing the event as a row in the same transaction as the business change makes the two atomic.',
    'Why the relay that publishes outbox rows gives at-least-once delivery, not exactly once.',
    'How a consumer that records processed event ids, atomically with its effect, turns duplicates into a single effect.',
  ],
  assumptions: [
    'The database supports transactions that cover the business table and the outbox table together.',
    'Each event has a unique id that the consumer can record.',
    'The consumer records the id atomically with its effect, for example in the same database transaction as the stock update.',
    'A crashed relay is eventually restarted.',
    'A crashed component restarts with no memory of unfinished work, only what was committed.',
  ],
  simplifications: [
    'One service instance, one relay and one consumer; the consumer applies events in broker order.',
    'The relay publishes one row and then marks it, rather than working in batches; publishing never fails except through a crash.',
    'A relay that tails the database log (change data capture) instead of polling is not shown separately; the model treats it like the polling relay.',
    'The consumer’s effect and the recording of its id are one step; a crash between them is not modelled.',
    'Outbox clean-up, ordering across several relays and broker-side idempotence are not modelled.',
  ],
  scenarios: [
    'commit-then-publish-crash',
    'publish-then-commit-rollback',
    'outbox-happy',
    'outbox-relay-crash',
    'outbox-idempotent-consumer',
  ],
  predictions: [
    {
      id: 'o2-event',
      scenario: 'commit-then-publish-crash',
      beforeStep: 4,
      prompt: 'o2 is committed. The service crashes before publishing o2-created. Will o2-created ever be published?',
      options: [
        { id: 'later', text: 'Yes, when the service restarts and retries.' },
        { id: 'never', text: 'No: nothing durable records that the event is still owed.' },
      ],
      answer: 'never',
      explanation:
        'The obligation to publish existed only in the memory of the crashed process. The database says o2 exists and the broker has never heard of it, and nothing in this pattern reconciles them. The misconception behind "it retries": a restarted process has no memory of what it was in the middle of, so there is nothing to retry from.',
    },
    {
      id: 'phantom-consume',
      scenario: 'publish-then-commit-rollback',
      beforeStep: 3,
      prompt: 'o1-created was published, then the commit failed. What does the consumer do with o1-created?',
      options: [
        { id: 'ignored', text: 'Nothing: the broker withdraws the event when the transaction rolls back.' },
        { id: 'acts-anyway', text: 'It acts on it, for an order that does not exist.' },
      ],
      answer: 'acts-anyway',
      explanation:
        'The broker is not part of the database transaction, so a rollback cannot recall a published event. Reversing the order of a dual write moves the failure; it does not remove it. The misconception behind "ignored": thinking a rollback undoes everything the request did, when it only undoes writes made inside that database transaction.',
    },
    {
      id: 'crash-after-commit',
      scenario: 'outbox-happy',
      beforeStep: 1,
      prompt: 'The order and its outbox row have committed. The service crashes now. What happens to the event?',
      options: [
        { id: 'survives', text: 'It is safe: the outbox row is committed and the relay will publish it.' },
        { id: 'lost', text: 'It is lost, as in the dual write.' },
      ],
      answer: 'survives',
      explanation:
        'The event is now data in the same database as the order. Whoever publishes it, the relay here, can do so after any crash of the service. The misconception behind "lost": carrying over the dual-write failure, where the obligation lived in process memory; here it is a committed row that survives the crash.',
    },
    {
      id: 'restart-republish',
      scenario: 'outbox-relay-crash',
      beforeStep: 4,
      prompt:
        'The relay published o1-created and crashed before marking the row. After it restarts and publishes again, how many copies of o1-created are on the broker?',
      options: [
        { id: '1', text: 'One.' },
        { id: '2', text: 'Two.' },
      ],
      answer: '2',
      explanation:
        'The relay cannot publish and mark in one atomic step, because they are writes to two different systems. After a crash between them it publishes again: the outbox gives at least once. The misconception behind "one": believing the outbox makes delivery exactly once; it removes lost events, not duplicates.',
    },
    {
      id: 'second-copy-effect',
      scenario: 'outbox-idempotent-consumer',
      beforeStep: 7,
      prompt:
        'The consumer has acted on o1-created and recorded its id. It now reads the second copy. How many times will o1 have been acted on?',
      options: [
        { id: '1', text: 'Once: the id is already recorded, so the copy is skipped.' },
        { id: '2', text: 'Twice.' },
      ],
      answer: '1',
      explanation:
        'Because the consumer records the id in the same transaction as its effect, a duplicate finds the id and does nothing. The outbox and an idempotent consumer together give one effect per event, provided the effect and the id are recorded together. The misconception behind "twice": assuming duplicates cannot be avoided; they cannot be prevented on the broker side here, but the consumer can make them harmless. If the id were recorded in a separate step from the effect, a crash between them would bring the duplicate back.',
    },
  ],
  checks: ['distsys-txmsg-002', 'distsys-txmsg-005', 'arch-tactical-005'],
  apply: [
    {
      kind: 'incident',
      id: 'incident-outbox-publishing-stall',
      why: 'The relay is the step you crashed in the last scenario, where committed rows waited unpublished. Compare the rate of committed outbox rows with the rate of published events, and what consumers see while nothing new arrives. The simulation models only a relay crash, not other relay failures.',
    },
    {
      kind: 'design',
      id: 'design-order-management',
      why: 'The design writes state changes and outgoing messages in one local transaction and a relay publishes them. Note how it keys messages for per-order ordering and uses an inbox on the consumer side, the duplicate handling the outbox alone does not give.',
    },
    {
      kind: 'design',
      id: 'design-event-driven-ecommerce',
      why: 'Check how the producer side combines an outbox written with the business change, a relay, and consumers that tolerate repeats. Map each piece to the failure it removes in the simulation, and note what is left for the consumer.',
    },
  ],
  references: [
    {
      title: 'Chris Richardson, microservices.io: Pattern: Transactional outbox',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      kind: 'article',
    },
    {
      title: 'Debezium documentation: Outbox Event Router',
      url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html',
      kind: 'official',
    },
  ],
  review: {
    status: 'reviewed',
    method: 'docs',
    on: '2026-12-08',
    by: 'second-model',
    checks: ['claims', 'references', 'explanation', 'versions'],
    fingerprint: '845703b92082372d',
    limitations:
      'Partly compared with PostgreSQL 17.2 in local experiments (experiments/outbox): atomic commit/rollback of order+outbox rows, relay crash republish, SKIP LOCKED with two relays, idempotent consumer, multi-relay reordering all matched. Dual-write scenarios not run (no broker); no real relay process, CDC or broker tested. No human review.',
  },
})
