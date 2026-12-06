import { defineConcepts } from '@/content/define'

export default defineConcepts('distributed-systems', [
  {
    id: 'concept-distsys-linearizable-vs-serializable',
    subtopic: 'consistency-models',
    front: 'Linearizability versus serializability: what does each one constrain?',
    back: '**Linearizability**: single operations on a single object appear to take effect at one instant, in an order that respects real time (a recency guarantee). **Serializability**: transactions over several objects behave as if run in *some* serial order, with no real-time requirement (an isolation guarantee). Strict serializability is both.',
    tags: ['linearizability', 'serializability'],
  },
  {
    id: 'concept-distsys-cap-scope',
    subtopic: 'consistency-models',
    front: 'What does the CAP theorem state, precisely?',
    back: 'While a network partition lasts, a system cannot be both linearizable and available (every non-failed node answers without error). It is not "pick two of three": partitions are not optional, and CAP says nothing about normal operation, where the trade is latency against consistency (PACELC).',
    tags: ['cap-theorem', 'pacelc'],
  },
  {
    id: 'concept-distsys-raft-terms',
    subtopic: 'consensus-coordination',
    front: 'In Raft, why can a deposed leader on the minority side of a partition not commit anything?',
    back: 'An entry is committed only when stored on a majority of the whole cluster, and the minority side cannot form one. Any two majorities overlap, so only one leader can commit. When the stale leader sees a message with a higher term it steps down, and its uncommitted entries are overwritten.',
    tags: ['raft', 'terms', 'split-brain'],
  },
  {
    id: 'concept-distsys-2pc-in-doubt',
    subtopic: 'transactions-messaging',
    front: 'Why is two-phase commit called a blocking protocol?',
    back: 'A participant that has voted YES can no longer abort or commit on its own. If the coordinator fails before delivering the decision, the participant stays in doubt, holding its locks, until the coordinator recovers. A timeout cannot resolve it safely, because another participant may already have committed.',
    tags: ['two-phase-commit', 'blocking'],
  },
  {
    id: 'concept-distsys-outbox',
    subtopic: 'transactions-messaging',
    front: 'What problem does the transactional outbox solve, and what does it guarantee?',
    back: 'The dual write: a database row and a broker message cannot be written atomically one after the other. The outbox stores the message as a row in the same local transaction as the business change; a relay publishes committed rows afterwards. Publication is at least once, so consumers must deduplicate.',
    tags: ['transactional-outbox', 'dual-write'],
  },
  {
    id: 'concept-distsys-exactly-once',
    subtopic: 'transactions-messaging',
    front: 'What does "exactly-once processing" mean in a real system?',
    back: 'At-least-once delivery plus an idempotent effect. The consumer records the message id under a unique constraint in the **same transaction** as the effect, so a redelivery is detected and skipped. No broker can provide this for a side effect outside the broker.',
    tags: ['exactly-once', 'idempotent-consumer'],
  },
  {
    id: 'concept-distsys-deadline-propagation',
    subtopic: 'resilience',
    front: 'What is deadline propagation, and what does it prevent?',
    back: 'The edge sets an absolute deadline for a request and every hop passes it on, uses the remaining time as the timeout of its own calls, and stops when it has passed. It prevents downstream services from working, and retrying, for a caller that has already given up, which is what sustains overload.',
    tags: ['timeouts', 'deadlines'],
  },
])
