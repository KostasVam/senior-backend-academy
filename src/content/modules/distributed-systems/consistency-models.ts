import { defineQuestions } from '@/content/define'

export default defineQuestions('distributed-systems', 'consistency-models', [
  {
    id: 'distsys-consistency-001',
    tags: ['linearizability', 'sequential-consistency', 'serializability', 'histories'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Classifying a history of three operations on one register',
    prompt:
      'A replicated store holds a single register `x`, initially `0`. Three clients each perform one operation. The table shows when each operation was invoked and when its response arrived, on a common timeline.\n\nWhich statement describes this history?',
    exhibits: [
      {
        id: 'history',
        kind: 'table',
        title: 'Observed history',
        columns: ['Client', 'Operation', 'Invoked', 'Completed', 'Result'],
        rows: [
          ['A', 'write(x, 1)', '0 ms', '40 ms', 'ok'],
          ['B', 'read(x)', '10 ms', '20 ms', '1'],
          ['C', 'read(x)', '25 ms', '35 ms', '0'],
        ],
        caption: 'Initial value of x is 0.',
      },
    ],
    options: [
      {
        id: 'seq-not-lin',
        text: 'Sequentially consistent but not linearizable: the read by C began after the read by B had completed, yet returned the older value.',
        rationale:
          'Correct. B observed 1 and finished at 20 ms. C started at 25 ms, so in any linearization C comes after B and must also see 1. Without the real-time constraint the order "C reads 0, A writes 1, B reads 1" is legal, so the history is sequentially consistent.',
      },
      {
        id: 'linearizable',
        text: 'Linearizable: both reads overlap the write, so each of them may legitimately return either the old or the new value.',
        rationale:
          'Each read on its own could return either value. Together they cannot: once any client has observed the new value, every operation that starts later must observe it too.',
      },
      {
        id: 'b-too-early',
        text: 'Not linearizable, because B returned 1 before the write had been acknowledged to A.',
        rationale:
          'That is allowed. A write may take effect at any instant between its invocation and its response. B seeing 1 at 20 ms only means the write took effect before then.',
      },
      {
        id: 'neither',
        text: 'Neither linearizable nor sequentially consistent: no ordering of the three operations is valid for a register.',
        rationale:
          'The order "C reads 0, A writes 1, B reads 1" is a valid register execution and respects each client\'s own order, which is all that sequential consistency requires.',
      },
      {
        id: 'serializable',
        text: 'Serializable, and therefore linearizable, because the three operations are equivalent to some serial execution.',
        rationale:
          'Serializability is an isolation property of multi-operation transactions and places no real-time constraint on the serial order. It does not imply linearizability.',
      },
    ],
    answer: 'seq-not-lin',
    explanation:
      '**Linearizability** requires a total order of all operations that (1) is a correct sequential execution of the object, and (2) respects real time: if operation P completes before operation Q is invoked, P comes before Q. Operations that overlap in time may be ordered either way.\n\nApply that here:\n\n- A\'s write is open from 0 to 40 ms, so it may take effect anywhere in that span.\n- B read 1, so the write took effect before B\'s read, somewhere before 20 ms.\n- C was invoked at 25 ms, after B completed at 20 ms. C must be ordered after B, and therefore after the write. It must return 1. It returned 0.\n\nNo valid order exists, so the history is **not linearizable**. Informally: the value went back in time between two non-overlapping reads.\n\n**Sequential consistency** keeps requirement (1) but replaces (2) with something weaker: the order only has to respect the order of operations *within each client*. Each client here has one operation, so "C, A, B" is acceptable.\n\nThis is what a lagging replica produces: B read from a replica that had applied the write and C from one that had not.',
    productionImplications:
      'This pattern is what users report as "it was there and then it was gone". It occurs whenever reads are served by replicas that apply writes at different times, including follower reads in systems that are linearizable for leader operations. Linearizable reads cost a round trip to a quorum or leader (or a lease with clock assumptions), so most systems make them optional. Know which operations in your system need them: uniqueness checks, locks and leader election, balance checks before a debit. Tools such as Jepsen test exactly this property by recording invocation and completion times and searching for a valid order.',
    misconceptions: [
      {
        claim: 'Linearizability and serializability are the same guarantee.',
        correction:
          'Linearizability is about single operations on single objects and real-time order. Serializability is about transactions over several objects being equivalent to some serial order, with no real-time requirement. Strict serializability combines both.',
      },
      {
        claim: 'A read concurrent with a write must return the old value until the write is acknowledged.',
        correction: 'It may return either. But once one read has returned the new value, all reads that start later must return it as well.',
      },
    ],
    modelAnswer:
      'It is not linearizable but it is sequentially consistent. Linearizability needs one total order that is valid for a register and respects real time for operations that do not overlap. B read 1 and completed at 20 milliseconds, so the write took effect before that. C started at 25, after B finished, so C has to come after B and see 1, but it saw 0. There is no such order. If I drop the real-time requirement and only keep each client\'s own order, I can put C first, then the write, then B, which is valid, so it is sequentially consistent. In practice this is two reads hitting replicas at different points in the replication stream.',
    followUps: [
      {
        prompt: 'How can a system with a single leader and asynchronous followers produce this history, and what are the ways to prevent it for reads that need it?',
        difficulty: 'advanced',
        keyPoints: [
          'B read from the leader or an up-to-date follower, C from a lagging follower',
          'Serve such reads from the leader after it confirms it is still the leader (quorum round or read index), or with a leader lease that relies on bounded clock drift',
          'Reading from the leader without that confirmation is still unsafe during a partition with a stale leader',
          'Session guarantees such as monotonic reads are cheaper when linearizability is not required',
        ],
      },
      {
        prompt: 'Why is linearizability impossible to provide together with availability during a network partition?',
        difficulty: 'expert',
        keyPoints: [
          'A replica cut off from the others cannot know whether a newer write has completed elsewhere',
          'If it answers, it may return a value older than one already observed, violating real-time order',
          'If it refuses or waits, it is not available in the CAP sense',
          'This is the CAP theorem: the argument applies to any algorithm, not to a particular product',
        ],
      },
    ],
    prerequisites: ['Replication', 'Concurrent versus sequential operations'],
    versions: [],
    references: [
      { title: 'Jepsen: Consistency models, Linearizability', url: 'https://jepsen.io/consistency/models/linearizable', kind: 'article' },
      { title: 'Jepsen: Consistency models, Sequential consistency', url: 'https://jepsen.io/consistency/models/sequential', kind: 'article' },
      {
        title: 'Linearizability: A Correctness Condition for Concurrent Objects (Herlihy, Wing)',
        kind: 'paper',
        locator: 'ACM Transactions on Programming Languages and Systems 12(3), 1990',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, Linearizability' },
    ],
    hints: ['Which pairs of operations do not overlap in time?', 'What does B\'s result tell you about when the write took effect?'],
    estimatedSeconds: 150,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-consistency-002',
    tags: ['replication-lag', 'read-your-writes', 'monotonic-reads', 'consistent-prefix', 'conflict-resolution'],
    difficulty: 'intermediate',
    format: 'match-concepts',
    interaction: 'matching',
    title: 'Naming the guarantee that each symptom shows to be missing',
    prompt:
      'Each symptom on the left comes from a replicated data store that favours availability and low latency. Match it with the guarantee or mechanism whose **absence** it demonstrates. Two entries on the right are not used.',
    left: [
      {
        id: 'own-write',
        text: 'A user saves a new delivery address and is redirected to the profile page, which shows the old address. A few seconds later it is correct.',
      },
      {
        id: 'backwards',
        text: 'A user refreshes an order page three times and sees the status `SHIPPED`, then `PACKED`, then `SHIPPED` again.',
      },
      {
        id: 'effect-first',
        text: 'In a sharded chat store an observer sees the reply "Yes, at nine" before the question it answers, because the two messages live on shards that replicate at different speeds.',
      },
      {
        id: 'silent-loss',
        text: 'Two sites each accept an edit to the same document title while disconnected from each other. After they reconnect one edit has vanished and neither author was told.',
      },
    ],
    right: [
      { id: 'ryw', text: 'Read-your-writes (read-after-write) consistency' },
      { id: 'monotonic', text: 'Monotonic reads' },
      { id: 'prefix', text: 'Consistent prefix reads (causally related writes are seen in order)' },
      { id: 'conflicts', text: 'Detection of concurrent writes (version vectors) with an explicit merge' },
      { id: 'serializable', text: 'Serializable isolation for transactions on the leader' },
      { id: 'durability', text: 'Synchronous flush of the write-ahead log on commit' },
    ],
    pairs: {
      'own-write': 'ryw',
      backwards: 'monotonic',
      'effect-first': 'prefix',
      'silent-loss': 'conflicts',
    },
    explanation:
      'Eventual consistency only promises that replicas converge once writes stop. The symptoms are what users see in the meantime, and each has a named, weaker-than-linearizable guarantee that removes it.\n\n- **Read-your-writes.** The write went to the leader, the following read to a follower that had not received it. The guarantee is per user: *you* see your own writes; others may still see old data. Typical implementations: read from the leader for a short time after a write, or carry the position of the last write and wait until the replica has reached it.\n- **Monotonic reads.** Successive reads hit replicas with different lag, so time appears to run backwards. The guarantee: once you have seen a state, you never see an older one. Typical implementation: pin a user to one replica, or carry the highest position seen.\n- **Consistent prefix reads.** Writes that depend on each other are applied in different orders in different places, here because shards replicate independently. The guarantee: you see a prefix of the history in which causes precede effects.\n- **Concurrent-write detection.** With several writable replicas, two writes to one key may be concurrent. Last-write-wins picks one by timestamp and drops the other without notice. Version vectors let the store recognise concurrency and keep both versions for a merge.\n\nSerializable isolation governs concurrent transactions on one node and synchronous log flushing governs durability. Neither says anything about what a lagging replica returns.',
    productionImplications:
      'These anomalies are rarely caught in testing because replication lag in a test environment is close to zero. They appear under load, during failovers and across regions. Decide per screen or per API call which guarantee is needed, since each has a cost: reading from the leader removes read scaling for that path, pinning to a replica complicates failover, and causal ordering across shards needs explicit dependency tracking. Monitor replication lag as a user-facing number, and be suspicious of any multi-writer store configured with last-write-wins for data that users edit.',
    misconceptions: [
      {
        claim: 'Read-your-writes means everyone sees a write immediately after it is made.',
        correction: 'It is a per-session guarantee about a user\'s own writes. Other users may see the old value for a while.',
      },
      {
        claim: 'Eventual consistency just means reads may be slightly stale.',
        correction:
          'It also permits reads that go backwards in time, effects that appear before their causes, and, with last-write-wins, acknowledged writes that are silently discarded.',
      },
    ],
    modelAnswer:
      'The first is a missing read-your-writes guarantee: the write went to the leader and the read to a lagging follower. The second is missing monotonic reads: consecutive reads went to replicas with different lag, so the user moved backwards in time. The third is missing consistent prefix reads: two causally related writes on different shards became visible out of order. The fourth is a multi-writer conflict resolved by last-write-wins, which silently drops one edit; it needs concurrency detection with version vectors and a merge. I would fix each where it matters, for instance leader reads for a user\'s own recent writes and sticky routing for monotonic reads, instead of paying for linearizability everywhere.',
    followUps: [
      {
        prompt: 'How do you provide read-your-writes when the user writes on a phone and then reads on a laptop?',
        difficulty: 'advanced',
        keyPoints: [
          'Session-local state (a cookie, sticky routing) does not follow the user across devices',
          'Keep the position or timestamp of the user\'s last write server-side, keyed by user',
          'Route reads for that user to the leader, or to a replica that has reached that position, until lag has passed',
          'With several regions, the devices may reach different regions; route such reads to the region holding the leader',
        ],
      },
      {
        prompt: 'When is last-write-wins an acceptable conflict policy, and what are the alternatives when it is not?',
        difficulty: 'advanced',
        keyPoints: [
          'Acceptable when each key is written once (immutable values) or when losing concurrent updates is harmless, as in caches',
          'Unacceptable for values edited by several writers or derived from previous state, such as counters and collections',
          'Alternatives: keep sibling versions and merge in the application, or use CRDTs that merge automatically',
          'Avoiding conflicts by routing all writes for a key to one leader is often simpler than resolving them',
        ],
      },
    ],
    prerequisites: ['Leader and follower replication', 'Replication lag'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Problems with Replication Lag; Detecting Concurrent Writes' },
      { title: 'Jepsen: Consistency models', url: 'https://jepsen.io/consistency', kind: 'article' },
      {
        title: 'Session Guarantees for Weakly Consistent Replicated Data (Terry et al.)',
        kind: 'paper',
        locator: 'Proceedings of the 3rd International Conference on Parallel and Distributed Information Systems, 1994',
      },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-consistency-003',
    tags: ['cap-theorem', 'pacelc', 'linearizability', 'trade-offs', 'multi-region'],
    difficulty: 'expert',
    format: 'open-ended',
    interaction: 'open',
    title: 'A design review comment: "we use a CP database, so consistency is solved"',
    prompt:
      'Stagepass, a ticketing platform, is designing a seat-inventory service deployed in two regions. Seat maps are stored in a replicated database. The design document says:\n\n*"We will use a CP database, so consistency is solved. By CAP we give up availability, which is acceptable."*\n\nYou are the reviewer. Is this an accurate use of CAP? How should the team decide the consistency of (a) reserving a seat and (b) displaying the seat map?',
    rubric: [
      { id: 'cap-terms', text: 'Defines the terms precisely: C is linearizability, A means every request to a non-failed node receives a non-error response, P is a network partition', weight: 3, level: 'must' },
      { id: 'during-partition', text: 'States that CAP constrains behaviour only while a partition lasts, and that partitions cannot be opted out of, so it is not a free choice of two out of three', weight: 3, level: 'must' },
      { id: 'per-operation', text: 'Decides per operation: reserving needs a linearizable conditional write; displaying the map can be served stale from a local replica', weight: 3, level: 'must' },
      { id: 'pacelc', text: 'Uses PACELC: without a partition the trade is latency against consistency, so linearizable operations pay a cross-region round trip', weight: 2, level: 'senior' },
      { id: 'label-limits', text: 'Points out that "CP" depends on configuration and operation: follower reads, asynchronous replicas and failover behaviour can break linearizability', weight: 2, level: 'senior' },
      { id: 'availability-meaning', text: 'Distinguishes CAP availability from uptime: the majority side of a consistent system keeps serving, and many real systems are neither CP nor AP', weight: 2, level: 'senior' },
      { id: 'invariant', text: 'Names the real invariant (a seat is sold at most once) and how it is enforced: compare-and-set or a unique constraint, and separates linearizability from serializability', weight: 2, level: 'staff' },
      { id: 'partition-plan', text: 'Describes what each region does during a partition, including the user experience on the minority side, and frames oversell against lost sales as a business decision', weight: 2, level: 'staff' },
      { id: 'alternatives', text: 'Offers a design that reduces coordination, such as allocating inventory per region, and states its limits', weight: 1, level: 'staff' },
    ],
    redFlags: [
      'Describes CAP as "pick any two of three"',
      'Equates the C in CAP with the C in ACID',
      'Treats the CP label of a product as a guarantee for every operation and configuration',
      'Demands linearizability for every read without mentioning the latency cost',
      'Says a CP system is simply down during a partition',
    ],
    explanation:
      'The comment uses the right vocabulary and draws the wrong conclusion in three ways.\n\n**What CAP says.** If the network partitions, a system cannot be both *consistent* (linearizable: behaves as a single copy, respecting real-time order) and *available* (every request to a non-failed node gets a non-error response). That is all. It says nothing about normal operation, it is not "two out of three" because partitions are not optional, and its C is not the C of ACID.\n\n**What "CP database" leaves open.**\n- The label describes what a product does in some configuration for some operations. A read from a follower, an asynchronous replica or a failover with a stale leader can each return non-linearizable results from a "CP" system.\n- CAP availability is not uptime. During a partition the majority side of a consensus-based system keeps working; only clients that can reach just the minority are refused.\n- Linearizability of single operations does not enforce the business rule. "A seat is sold at most once" needs a conditional write (compare-and-set from FREE to HELD) or a transaction with a suitable constraint.\n\n**What PACELC adds.** Else, when there is no partition, the trade is latency against consistency. With two regions, every linearizable operation waits for a cross-region round trip to a leader or quorum. That cost is paid on every request, not only during failures.\n\n**Decide per operation.**\n- *Reserve a seat*: must not double-sell. Linearizable conditional write through the leader or quorum. During a partition the minority region cannot reserve; the product needs a defined experience for that. In normal operation it pays the latency.\n- *Display the seat map*: staleness is tolerable because the reservation is checked again at write time. Serve from the local replica, fast and available, and show "seat no longer available" on conflict.\n\nIf the business wants both regions to sell during a partition, the design changes: pre-allocate inventory per region so that each sells from its own share without coordination.',
    productionImplications:
      'The useful questions in a review are concrete. Which operations must never return stale data, and what do they cost in latency per region? What does a client in the minority region experience during a partition, and for how long? Which reads are allowed to lag, and by how much? What happens to in-flight reservations during a leader failover? Check the answers against the documentation of the specific database and configuration, and ideally against an independent analysis, since default settings often trade consistency for latency. Then test with a partition, because the minority-side behaviour is the part nobody has seen.',
    misconceptions: [
      {
        claim: 'CAP means choosing two of consistency, availability and partition tolerance.',
        correction: 'Partitions happen whether or not they are chosen. The choice is what to sacrifice while one lasts: linearizability or availability.',
      },
      {
        claim: 'A CP database makes the application consistent.',
        correction:
          'It offers linearizable operations in certain configurations. Application invariants still need conditional writes or transactions, and reads from replicas may still be stale.',
      },
      {
        claim: 'CAP is the main trade-off to reason about.',
        correction: 'Partitions are rare. The latency cost of consistency, which PACELC names, is paid on every request and usually shapes the design more.',
      },
    ],
    modelAnswer:
      'I would push back on the wording, because it hides the decisions. CAP is narrow: during a network partition you cannot have both linearizability and a non-error answer from every node that is up. It is not pick two, since you do not get to decline partitions, and its consistency is linearizability, not ACID consistency.\n\nSaying we use a CP database does not settle much. Whether an operation is linearizable depends on how we read and how the database is configured: follower reads or asynchronous replicas can be stale. And availability in CAP is not uptime: the majority side keeps serving.\n\nThe cost we will feel every day is the one PACELC names: without a partition, consistency costs latency. With two regions every linearizable operation pays a cross-region round trip.\n\nSo I would decide per operation. Reserving a seat must never double-sell: a conditional write from free to held, through the leader or a quorum. We accept the latency, and in a partition the minority region cannot reserve, so the product needs a defined behaviour for that. Displaying the seat map can be stale by a second or two, served from the local replica, because the reservation is checked again when it is made. And if the business wants both regions to sell through a partition, we should talk about splitting the inventory per region instead.',
    followUps: [
      {
        prompt: 'Seat maps are read from a local follower. A user reserves a seat and the refreshed map still shows it as free. Which guarantee is missing, and how do you provide it without making every read linearizable?',
        difficulty: 'advanced',
        keyPoints: [
          'Read-your-writes for the user who made the reservation',
          'Return the reservation in the write response and let the client overlay it on the map',
          'Or carry the commit position of the write and have the follower wait until it has applied it, or route that user\'s reads to the leader briefly',
          'Other users may see the seat as free slightly longer; the conditional write protects them from a double sale',
        ],
        modelAnswer:
          'That is read-your-writes: the user must see the effect of their own reservation, while other users can lag a little. The cheapest fix is in the client: the reserve call returns the held seat, and the client overlays it on whatever map it gets. If I want it server-side, the write returns its commit position, the client sends it with the next read, and the follower waits until it has applied that position or the request falls back to the leader. Only this user\'s reads for a short time pay the extra latency. Everyone else still reads locally, and they are protected from double booking by the conditional write, not by the map.',
      },
      {
        prompt: 'The business insists that both regions keep selling during a partition. Can you do this without selling a seat twice?',
        difficulty: 'expert',
        keyPoints: [
          'Not with a single shared inventory: two sides that cannot communicate cannot both safely sell the same seat',
          'Partition the inventory in advance: each region owns an allocation and sells only from it, so no coordination is needed at sale time',
          'Rebalance allocations while connected; a region that runs out during a partition stops selling although seats remain elsewhere',
          'For specific numbered seats allocation means assigning seat ranges; for general admission it is a simple quota',
          'The alternative is to accept oversell and compensate, which is a business decision with a known price',
        ],
        modelAnswer:
          'Not if both regions sell from the same pool. Two sides that cannot talk cannot both decide who gets seat 14C; that is exactly what CAP rules out. What I can do is remove the need to coordinate at sale time. Each region is given its own allocation in advance, a quota for general admission or specific seat blocks for numbered seating, and sells only from that with local conditional writes. While connected, the regions rebalance. In a partition each keeps selling its own share, and the cost is that one region may sell out while the other still has seats. The other route is to allow overselling and compensate customers, as airlines do. That is a legitimate choice, but it belongs to the business, with the expected cost written down.',
      },
    ],
    prerequisites: ['Replication and quorums', 'Linearizability', 'Network partitions'],
    versions: [],
    references: [
      {
        title: 'Martin Kleppmann: Please stop calling databases CP or AP',
        url: 'https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html',
        kind: 'article',
      },
      {
        title: 'Brewer\'s Conjecture and the Feasibility of Consistent, Available, Partition-Tolerant Web Services (Gilbert, Lynch)',
        kind: 'paper',
        locator: 'ACM SIGACT News 33(2), 2002',
      },
      {
        title: 'Consistency Tradeoffs in Modern Distributed Database System Design (Abadi)',
        kind: 'paper',
        locator: 'IEEE Computer 45(2), 2012 (PACELC)',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, The Cost of Linearizability' },
      { title: 'Jepsen: Consistency models', url: 'https://jepsen.io/consistency', kind: 'article' },
    ],
    estimatedSeconds: 720,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-consistency-004',
    tags: ['eventual-consistency', 'convergence', 'session-guarantees', 'bounded-staleness'],
    difficulty: 'foundational',
    format: 'single-choice',
    interaction: 'single',
    title: 'What an eventually consistent store promises on its own',
    prompt:
      'A product page reads stock levels from a replicated store that is documented only as **eventually consistent**, with no further guarantees.\n\nWhich statement is the guarantee that eventual consistency itself gives?',
    options: [
      {
        id: 'convergence',
        text: 'If writes to an item stop, all replicas eventually return the same value for it.',
        rationale:
          'Correct. Eventual consistency is a liveness property about convergence once updates cease. It says nothing about what a read returns while writes continue or how long convergence takes.',
      },
      {
        id: 'bounded',
        text: 'Every read returns a value that is at most a few seconds older than the latest write.',
        rationale: 'That is bounded staleness, a stronger model. Plain eventual consistency gives no bound on how old a value can be.',
      },
      {
        id: 'own-writes',
        text: 'A client that has written a value sees that value, or a newer one, on its next read.',
        rationale: 'That is read-your-writes, a session guarantee that must be provided separately, for example by routing the client\'s reads to the leader.',
      },
      {
        id: 'monotonic',
        text: 'Once a client has seen a value, its later reads never return an older one.',
        rationale: 'That is monotonic reads. Without it, consecutive reads served by replicas with different lag can go backwards in time.',
      },
      {
        id: 'same-order',
        text: 'All replicas apply the writes they receive in the same order, possibly with a delay.',
        rationale:
          'Agreeing on one order is what a single-leader log or consensus provides. Eventually consistent stores may apply writes in different orders and reconcile afterwards.',
      },
    ],
    answer: 'convergence',
    explanation:
      'Eventual consistency is a deliberately weak promise: **if no new updates are made to an item, eventually every replica returns the last updated value**. Two consequences follow.\n\n- It is a statement about the end state, not about individual reads. While writes are happening, a read may return any value that was written, including one older than a value the same client has just seen.\n- It contains no time bound. "Eventually" can be milliseconds or, during a partition, hours.\n\nThe other statements are real guarantees, but each is stronger and has its own name: **bounded staleness** limits age, **read-your-writes** and **monotonic reads** are session guarantees for one client, and **agreement on a single order** is what a replicated log or consensus provides. A store may offer some of them in addition; you have to check, and usually you have to ask for them per request or per session.\n\nAlso note what convergence needs when replicas accept concurrent writes: a deterministic way to resolve conflicts, such as last-write-wins or a merge function. Convergence by last-write-wins can mean converging on a value that silently discarded another write.',
    productionImplications:
      'When a design says "eventually consistent", ask the follow-up questions: how stale can reads be in practice (measure replication lag at the 99th percentile and during failover), which session guarantees the client needs, and how conflicts are resolved. For a stock display, staleness is usually fine as long as the decrement itself is checked against an authoritative copy. Alert on replication lag, because "eventually" with a stuck replica means never.',
    misconceptions: [
      {
        claim: 'Eventual consistency means reads are at most a little stale.',
        correction: 'It gives no bound and no ordering: reads can be arbitrarily stale and can go backwards for the same client.',
      },
      {
        claim: 'Converging replicas never lose a write.',
        correction: 'Convergence only says replicas agree. If conflicts are resolved by last-write-wins, they can agree on a state that dropped an acknowledged write.',
      },
    ],
    modelAnswer:
      'Eventual consistency only promises convergence: if writes to an item stop, all replicas eventually agree on the same value. It has no time bound, and it says nothing about reads in the meantime, so a client can see stale values or even go backwards. Things like bounded staleness, read-your-writes, monotonic reads or a single agreed order are separate, stronger guarantees, so I would check which of them the store offers and which the page actually needs.',
    followUps: [
      {
        prompt: 'The stock page shows 3 left, the customer adds the item to the basket, and checkout says it is out of stock. Is that a bug?',
        difficulty: 'intermediate',
        keyPoints: [
          'Not necessarily: the display read a stale replica, which eventual consistency allows',
          'Correctness lives in the checkout, which must check and decrement against an authoritative copy atomically',
          'The product question is how often this happens; measure lag and the rate of checkout rejections',
          'Showing "few left" instead of an exact number, or reserving at add-to-basket, changes the user experience',
        ],
      },
      {
        prompt: 'How would you measure how "eventual" your store really is?',
        difficulty: 'advanced',
        keyPoints: [
          'Export replication lag per replica, as time and as log position, and alert on percentiles',
          'Write canary records with timestamps and measure when each replica can read them',
          'Measure during failovers, deployments and peak load, not only at rest',
          'Count conflicts resolved, since they show how often concurrent writes happen',
        ],
      },
    ],
    prerequisites: ['Replication'],
    versions: [],
    references: [
      { title: 'Eventually Consistent (Vogels)', kind: 'paper', locator: 'Communications of the ACM 52(1), 2009' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Problems with Replication Lag; Chapter 9, Consistency Guarantees' },
      { title: 'Jepsen: Consistency models', url: 'https://jepsen.io/consistency', kind: 'article' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-consistency-005',
    tags: ['pacelc', 'cap-theorem', 'latency', 'trade-offs'],
    difficulty: 'intermediate',
    format: 'true-false',
    interaction: 'boolean',
    title: 'Are the two halves of PACELC linked?',
    prompt:
      'Statement: under PACELC, a system that gives up availability to stay consistent during a network partition must also give up low latency to stay consistent when there is no partition.',
    answer: false,
    explanation:
      'PACELC states two separate trade-offs: **if** there is a **P**artition, choose between **A**vailability and **C**onsistency; **E**lse, choose between **L**atency and **C**onsistency. The two choices are independent, which is why systems are classified with two letters each: PA/EL, PC/EC, PA/EC and PC/EL are all possible.\n\n- **PC/EC**: consistent in both cases. Typical of consensus-based stores where every write and linearizable read goes through a leader or quorum.\n- **PA/EL**: available during partitions and fast otherwise, by answering from the nearest replica. Typical defaults of leaderless Dynamo-style stores.\n- **PA/EC**: consistent in normal operation, but during a partition keeps serving and accepts inconsistency.\n- **PC/EL**: answers from local replicas for speed in normal operation (so reads may be stale), yet refuses to accept conflicting writes on the minority side during a partition.\n\nIn practice the letters often describe the default configuration or a single operation type rather than the whole system, because many stores let you choose consistency per request. The useful point of PACELC is that the latency cost of consistency is paid on **every** request, while the availability cost is paid only during partitions, which are rare.',
    productionImplications:
      'Most designs feel the else branch far more than the partition branch: a linearizable write across three regions pays a cross-region round trip on every request. Decide latency against consistency per operation (strongly consistent reads for balance checks, local reads for listings) and look at whether your database lets you choose per request. Then decide separately, and explicitly, what each operation does during a partition.',
    misconceptions: [
      {
        claim: 'PACELC is a more detailed name for CP versus AP.',
        correction: 'It adds a second, independent choice for normal operation. A CP system can still trade consistency for latency when there is no partition.',
      },
      {
        claim: 'Consistency costs nothing when the network is healthy.',
        correction: 'Coordinating with a leader or quorum adds at least one round trip to every consistent operation, which across regions is tens of milliseconds or more.',
      },
    ],
    modelAnswer:
      'False. PACELC has two independent choices: during a partition, availability versus consistency, and otherwise, latency versus consistency. A system can be consistent during partitions and still serve fast, possibly stale reads from local replicas in normal operation; that is PC/EL. The point of the second half is that the latency cost of consistency is paid on every request, not only when the network breaks, and that is usually the trade-off that shapes the design.',
    followUps: [
      {
        prompt: 'Your database lets each request choose its consistency level. How do you decide per operation?',
        difficulty: 'intermediate',
        keyPoints: [
          'Ask what happens if the operation sees stale data: harmless display, wrong decision, or broken invariant',
          'Operations that enforce invariants (uniqueness, balances, inventory) need consistent reads or conditional writes',
          'Listings, dashboards and recommendations can read locally',
          'Document the choice per endpoint and test it under replication lag',
        ],
      },
      {
        prompt: 'Estimate the latency cost of a linearizable write in a three-region deployment with one-way latencies of 30 ms and 60 ms from the leader region.',
        difficulty: 'advanced',
        keyPoints: [
          'A majority of three is the leader plus one follower, so the commit waits for the nearer follower',
          'That is a round trip of about 60 ms on top of local processing',
          'A client in a remote region also pays its own round trip to the leader',
          'Losing the nearer region raises the commit latency to the farther follower\'s round trip, about 120 ms',
        ],
      },
    ],
    prerequisites: ['CAP theorem', 'Replication'],
    versions: [],
    references: [
      {
        title: 'Consistency Tradeoffs in Modern Distributed Database System Design (Abadi)',
        kind: 'paper',
        locator: 'IEEE Computer 45(2), 2012',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, The Cost of Linearizability' },
    ],
    estimatedSeconds: 45,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-consistency-006',
    tags: ['read-your-writes', 'replication-lag', 'postgresql', 'synchronous-replication', 'lsn'],
    difficulty: 'intermediate',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Mechanisms for seeing one\'s own writes on a replicated PostgreSQL',
    prompt:
      'An application writes to a PostgreSQL primary and reads from one asynchronous streaming replica. Replica lag is usually under 100 ms but occasionally reaches 30 seconds. Users must always see their own changes on the next page load. Ignore failover.\n\nSelect every mechanism that **guarantees** read-your-writes in this setup.',
    options: [
      {
        id: 'lsn-wait',
        text: 'Keep the commit\'s WAL position in the user\'s session after a write, and read from the replica only once its `pg_last_wal_replay_lsn()` has reached it; otherwise read from the primary.',
        rationale:
          'Correct. Once the replica has replayed past the commit\'s position, the commit is visible there, and replay only moves forward. Otherwise the read falls back to the primary.',
      },
      {
        id: 'primary-only',
        text: 'Send every read to the primary.',
        rationale: 'Correct, trivially. The primary has every committed write. The cost is giving up read scaling on the replica.',
      },
      {
        id: 'remote-apply',
        text: 'Set `synchronous_commit = remote_apply`, name the replica in `synchronous_standby_names`, and keep reading from it.',
        rationale:
          'Correct. With `remote_apply` a commit returns only after the standby has applied it, so it is visible there before the client is told it succeeded. Commits now wait for the replica, and stall if it is down.',
      },
      {
        id: 'remote-write',
        text: 'Set `synchronous_commit = remote_write`, name the replica in `synchronous_standby_names`, and keep reading from it.',
        rationale:
          '`remote_write` waits only until the standby has received the WAL and handed it to its operating system. Replay can still lag, so a read on the replica may not see the commit yet.',
      },
      {
        id: 'five-seconds',
        text: 'For 5 seconds after a user writes, send that user\'s reads to the primary, then go back to the replica.',
        rationale: 'This works only while lag stays below 5 seconds. With lag up to 30 seconds, a read after the window can still miss the write.',
      },
      {
        id: 'sticky',
        text: 'Pin each user\'s session to the replica for its whole duration, so that the user always sees one consistent copy.',
        rationale:
          'Pinning gives monotonic reads at best. The user\'s writes go to the primary, and the pinned replica may not have replayed them yet.',
      },
    ],
    answer: ['lsn-wait', 'primary-only', 'remote-apply'],
    explanation:
      'Read-your-writes is violated when a read reaches a copy that has not yet applied the user\'s write. A mechanism guarantees it only if it rules that out **whatever the lag**.\n\n- **Position tracking** compares the replica\'s replay position with the position of the user\'s last commit. The comparison is exact, so it holds with any lag; when the replica is behind, the read goes to the primary (or waits briefly). PostgreSQL exposes the needed functions: `pg_current_wal_lsn()` on the primary after commit and `pg_last_wal_replay_lsn()` on the standby.\n- **Primary reads** are always correct and give up the replica for those reads.\n- **`synchronous_commit = remote_apply`** makes the commit wait until the named synchronous standby has **applied** the WAL, so the write is visible there before the client hears that it committed. The price is commit latency on every write and blocked commits when that standby is unavailable.\n\nThe others fail in specific ways. `remote_write` (and `on` with a synchronous standby, which waits for the standby to flush WAL to disk) guarantees durability on the standby, not visibility: replay can still be behind. A fixed time window is a guess about lag, and the prompt says lag can exceed it. A sticky session to a replica keeps one user on one copy, which prevents going backwards, but that copy can still lag behind the user\'s own write on the primary.',
    productionImplications:
      'Position-based routing is the usual production answer because it pays only when needed: most reads still go to the replica, and only reads that would be stale go to the primary. It needs plumbing (a session or cookie carrying the last commit position, middleware that checks the replica), and it falls back to the primary under heavy lag, so make sure the primary can absorb that. `remote_apply` is simpler for the application but couples write latency and write availability to the replica. Whatever you choose, test it with artificially delayed replay, because with sub-100 ms lag the bug is invisible in normal testing.',
    misconceptions: [
      {
        claim: 'Synchronous replication means a committed row can be read on the standby immediately.',
        correction: 'Only with `remote_apply`. The default synchronous level waits for the WAL to be flushed on the standby, not replayed, so the row may not yet be visible.',
      },
      {
        claim: 'Sticky sessions give users read-your-writes.',
        correction: 'They give monotonic reads while the replica is up. The user\'s writes go to the primary, which the pinned replica may not have caught up with.',
      },
    ],
    modelAnswer:
      'Three of them guarantee it. Reading everything from the primary, trivially. Tracking the WAL position of the user\'s last commit and reading from the replica only when its replay position has passed it, otherwise falling back to the primary. And remote_apply with that replica as synchronous standby, because the commit returns only after the replica has applied it. Remote_write is not enough, since it only waits for the WAL to reach the standby, not to be replayed. A fixed five-second window fails when lag is thirty seconds, and pinning to a replica gives monotonic reads but not visibility of writes that went to the primary. In production I would usually pick the position tracking, because only the reads that would be stale pay for it.',
    followUps: [
      {
        prompt: 'With `remote_apply`, what happens to the application when the replica is restarted for maintenance, and how do you avoid an outage?',
        difficulty: 'advanced',
        keyPoints: [
          'Commits wait for a synchronous standby; with the only one down, every commit blocks',
          'Configure several standbys with `ANY 1 (...)` or `FIRST n (...)` so one can be down',
          'With `ANY 1`, a read on a particular standby is no longer guaranteed to see the commit',
          'Alternatively switch the setting off during maintenance and accept that read-your-writes is suspended',
        ],
      },
      {
        prompt: 'How does read-your-writes interact with failover to an asynchronous replica?',
        difficulty: 'advanced',
        keyPoints: [
          'Writes acknowledged by the old primary but not yet replicated are lost when the replica is promoted',
          'A user can then fail to see a write they were told had succeeded, on any copy',
          'Position tracking will detect that the new primary is behind the remembered position',
          'Synchronous replication for the failover candidate prevents the loss at the cost of commit latency',
        ],
      },
    ],
    prerequisites: ['Streaming replication', 'Replication lag'],
    versions: [
      { tech: 'PostgreSQL', range: '16 to 18', note: '`remote_apply` exists since 9.6; `pg_last_wal_replay_lsn()` since 10.' },
    ],
    references: [
      {
        title: 'PostgreSQL documentation: synchronous_commit',
        url: 'https://www.postgresql.org/docs/current/runtime-config-wal.html#GUC-SYNCHRONOUS-COMMIT',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Synchronous Replication',
        url: 'https://www.postgresql.org/docs/current/warm-standby.html#SYNCHRONOUS-REPLICATION',
        kind: 'official',
      },
      {
        title: 'PostgreSQL documentation: Recovery Control Functions',
        url: 'https://www.postgresql.org/docs/current/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL',
        kind: 'official',
      },
      { title: 'Jepsen: Consistency models, Read your writes', url: 'https://jepsen.io/consistency/models/read-your-writes', kind: 'article' },
    ],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'docs', on: '2026-12-07', fingerprint: '29c048e229ecf626', limitations: 'Options reworded to remove answer cues on 2026-12-07; the reworded options were checked against PostgreSQL current documentation, functions-admin (pg_last_wal_replay_lsn, pg_current_wal_lsn) and runtime-config-wal (synchronous_commit).' },
  },
  {
    id: 'distsys-consistency-007',
    tags: ['causal-consistency', 'sequential-consistency', 'concurrent-writes', 'histories'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'Two observers disagree on the order of two writes',
    prompt:
      'Four clients use a replicated register `x`. Clients P1 and P2 each write once, without having read anything and without communicating with each other. Clients P3 and P4 each read twice, in the order shown. No timing information is available.\n\nWhich statement is correct?',
    exhibits: [
      {
        id: 'ops',
        kind: 'table',
        title: 'Operations per client, in program order',
        columns: ['Client', 'First operation', 'Second operation'],
        rows: [
          ['P1', 'write(x, 1)', '-'],
          ['P2', 'write(x, 2)', '-'],
          ['P3', 'read(x) returns 1', 'read(x) returns 2'],
          ['P4', 'read(x) returns 2', 'read(x) returns 1'],
        ],
      },
    ],
    options: [
      {
        id: 'causal-not-seq',
        text: 'The history is causally consistent but not sequentially consistent.',
        rationale:
          'Correct. The two writes are concurrent, so causal consistency lets different clients see them in different orders. Sequential consistency needs one order for all clients, and P3 and P4 imply opposite ones.',
      },
      {
        id: 'seq',
        text: 'The history is sequentially consistent, because each client\'s operations appear in its own program order.',
        rationale:
          'Program order is necessary but not sufficient. There must also be one total order valid for all clients: P3 needs write 1 before write 2, P4 needs the reverse.',
      },
      {
        id: 'not-causal',
        text: 'The history is not causally consistent, because P4 read 1 after P3 had already moved on to 2.',
        rationale:
          'Without timing there is no "after" between P3 and P4, and P3\'s reads create no causal link to P4. Only causal dependencies constrain the order each client observes.',
      },
      {
        id: 'monotonic',
        text: 'The history violates monotonic reads for P4, so it is not even eventually consistent.',
        rationale:
          'Write 1 is not causally earlier than write 2, so P4 reading 1 after 2 is not going back in time. Eventual consistency, a convergence property, is not violated by any finite history like this one.',
      },
      {
        id: 'linearizable',
        text: 'The history is linearizable, because without timing information any order of the writes can be chosen.',
        rationale:
          'Linearizability is stronger than sequential consistency. Since no single order satisfies both P3 and P4, the history cannot be linearizable either.',
      },
    ],
    answer: 'causal-not-seq',
    explanation:
      '**Causal consistency** requires every client to observe causally related writes in causal order. Write *a* causally precedes write *b* if *b*\'s client had seen *a* before writing *b*, directly or through a chain. Writes with no such link are **concurrent**, and different clients may observe concurrent writes in different orders.\n\nHere P1 and P2 read nothing before writing and do not communicate, so `write(x, 1)` and `write(x, 2)` are concurrent. P3 observes 1 then 2, P4 observes 2 then 1. Both are allowed, so the history is causally consistent.\n\n**Sequential consistency** requires one total order of all operations that respects every client\'s program order and is valid for a register. Any such order puts one write first. If write 1 comes first, P4\'s reads (2 then 1) are impossible; if write 2 comes first, P3\'s are. No order exists, so the history is not sequentially consistent, and therefore not linearizable.\n\nThis is the classic separating example in the literature. It is also what a multi-leader or leaderless system with asynchronous replication produces: each write is accepted at a different replica, and P3 and P4 read from replicas that received them in opposite orders. Systems offering *causal+* (convergent causal) consistency additionally make replicas converge on one value, using a deterministic conflict rule, so in a longer history P3 and P4 would end up reading the same value.',
    productionImplications:
      'Causal consistency is the strongest model that remains available during partitions, which makes it attractive for geo-replicated systems: replies never appear before the messages they answer, yet every region keeps accepting writes. The cost appears with concurrent writes to the same item, which different regions may show in different orders until a conflict rule makes them converge. If the application needs everyone to agree on one order (an auction, a sequence of state transitions), causal consistency is not enough and the writes have to be ordered through a single leader or consensus.',
    misconceptions: [
      {
        claim: 'Causal consistency means everyone sees all writes in the same order.',
        correction: 'Only causally related writes must be seen in the same order. Concurrent writes may be seen in different orders by different clients.',
      },
      {
        claim: 'Sequential consistency only requires that each client\'s operations stay in order.',
        correction: 'It also requires a single global order that explains every client\'s observations at once.',
      },
    ],
    modelAnswer:
      'It is causally consistent but not sequentially consistent. The two writes are concurrent: neither writer had seen the other\'s value. Causal consistency only orders writes that are causally related, so P3 seeing 1 then 2 and P4 seeing 2 then 1 are both allowed. Sequential consistency needs one total order that explains everyone, and any such order puts one write first, which contradicts either P3 or P4. So it is not sequentially consistent and certainly not linearizable. This is exactly what you get from two replicas accepting the writes and propagating them asynchronously in different orders.',
    followUps: [
      {
        prompt: 'Change the history so that P2 had read `x = 1` before writing 2. Is the history still causally consistent?',
        difficulty: 'advanced',
        keyPoints: [
          'Now write 1 causally precedes write 2',
          'Every client must observe 1 before 2',
          'P4 reading 2 and then 1 violates causal consistency',
          'P3\'s observations remain valid',
        ],
      },
      {
        prompt: 'Why is causal consistency compatible with availability during partitions while sequential consistency is not?',
        difficulty: 'expert',
        keyPoints: [
          'Causal consistency only needs a replica to have applied the dependencies a client has already seen, which it can track locally',
          'A replica can accept writes and serve reads on its own side of a partition without waiting for the other side',
          'Sequential consistency needs agreement on one total order, which requires coordination across the partition',
          'Known results show causal consistency (with convergence) is about the strongest model achievable with total availability',
        ],
      },
    ],
    prerequisites: ['Happens-before relation', 'Linearizability'],
    versions: [],
    references: [
      { title: 'Jepsen: Consistency models, Causal consistency', url: 'https://jepsen.io/consistency/models/causal', kind: 'article' },
      { title: 'Jepsen: Consistency models, Sequential consistency', url: 'https://jepsen.io/consistency/models/sequential', kind: 'article' },
      {
        title: 'Causal Memory: Definitions, Implementation and Programming (Ahamad et al.)',
        kind: 'paper',
        locator: 'Distributed Computing 9(1), 1995',
      },
    ],
    hints: ['Is either write causally before the other?', 'Try to build one order of the two writes that explains both P3 and P4.'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
  {
    id: 'distsys-consistency-008',
    tags: ['crdt', 'strong-eventual-consistency', 'convergence', 'invariants'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'What conflict-free replicated data types can and cannot do',
    prompt:
      'A team plans to replicate shopping-cart and stock data across three regions using conflict-free replicated data types (CRDTs), with every region accepting writes during partitions.\n\nSelect all statements that are correct.',
    options: [
      {
        id: 'merge-properties',
        text: 'The merge function of a state-based CRDT is commutative, associative and idempotent, so replicas may exchange states in any order and more than once.',
        rationale:
          'Correct. Those three properties make the merged result independent of delivery order, grouping and duplication, which is what lets state-based CRDTs work over unreliable gossip.',
      },
      {
        id: 'sec',
        text: 'Replicas that have received the same set of updates are in the same state, without any coordination at write time.',
        rationale:
          'Correct. That is strong eventual consistency, the defining guarantee of CRDTs: convergence follows from the data type, not from consensus or conflict resolution by hand.',
      },
      {
        id: 'lww',
        text: 'A last-writer-wins register is a valid CRDT, even though it discards one of two concurrent writes.',
        rationale:
          'Correct. Its merge (keep the higher timestamp, with a deterministic tie-break) is commutative, associative and idempotent, so replicas converge. Converging and preserving every write are different properties.',
      },
      {
        id: 'pn-floor',
        text: 'A PN-counter for stock can enforce "never below zero" if each region checks the merged value before applying a decrement.',
        rationale:
          'Two regions can each see stock 1, each decrement, and merge to -1. A lower bound is an invariant that needs coordination, such as escrow of the remaining quantity per region.',
      },
      {
        id: 'or-set',
        text: 'In an observed-remove set, a remove that is concurrent with an add of the same element wins, so the element ends up absent.',
        rationale:
          'The reverse: a remove deletes only the add operations it has observed. A concurrent add has a tag the remove did not see, so the element stays (add wins).',
      },
      {
        id: 'op-duplicates',
        text: 'An operation-based counter tolerates duplicated delivery of its increment operations, because merging is idempotent.',
        rationale:
          'Operation-based CRDTs exchange operations, not states, and an increment applied twice counts twice. They rely on a delivery layer that delivers each operation exactly once and in causal order where needed.',
      },
    ],
    answer: ['merge-properties', 'sec', 'lww'],
    explanation:
      'A CRDT is a data type whose concurrent updates can always be merged deterministically, so replicas converge without coordinating at write time.\n\n- **State-based** CRDTs ship their whole state (or deltas) and combine states with a merge that is a join in a semilattice: commutative, associative and idempotent. Message reordering and duplication are harmless.\n- **Operation-based** CRDTs ship operations that commute. They are smaller on the wire but need a reliable broadcast that delivers each operation once and respects causal order; a duplicated increment is a wrong count.\n\nThe guarantee is **strong eventual consistency**: same updates received, same state. It is convergence by construction, and it is all CRDTs promise.\n\nTwo limits matter in design reviews:\n\n1. **Convergence is not intent preservation.** A last-writer-wins register converges by dropping a concurrent write. An observed-remove set chooses add-wins semantics. Each CRDT encodes a specific policy, and you have to check that the policy is the one the business wants (add-wins is pleasant for carts, since an item added on one device is not lost).\n2. **Invariants that limit a value need coordination.** No merge can turn two decrements of the last unit into a valid state: one of them must not have been allowed. Bounded counters solve this by splitting the remaining quantity into per-region rights (escrow), so each region decrements only what it owns and must ask others for more. That is coordination, moved off the hot path, not avoided.\n\nSo carts are a natural fit for CRDTs; "never sell below zero" is not, without escrow or a single authority.',
    productionImplications:
      'CRDTs are used in production for carts, presence, counters, collaborative editing and multi-region caches. The operational costs are metadata growth (tombstones and per-replica entries that need garbage collection, which itself requires some agreement), and the need for every developer to understand the merge semantics of each type. For inventory, combine CRDTs for the parts that can merge with escrow or a single authoritative decrement for the part that guards an invariant, and reconcile oversells as a business process if escrow is too rigid.',
    misconceptions: [
      {
        claim: 'CRDTs give you strong consistency without coordination.',
        correction: 'They give strong eventual consistency: convergence. Reads can be stale and invariants such as a lower bound still need coordination.',
      },
      {
        claim: 'Any CRDT preserves every user\'s update.',
        correction: 'Each type embeds a policy. Last-writer-wins drops concurrent writes; sets choose add-wins or remove-wins. Convergence and preserving intent are separate questions.',
      },
      {
        claim: 'Operation-based and state-based CRDTs have the same delivery requirements.',
        correction: 'State-based merges tolerate duplicates and reordering. Operation-based types need exactly-once, usually causally ordered, delivery of operations.',
      },
    ],
    modelAnswer:
      'Three are right. State-based CRDTs merge with a commutative, associative and idempotent function, which is why they tolerate any gossip order and duplicates. The core guarantee is strong eventual consistency: same updates, same state, no coordination. And a last-writer-wins register is a perfectly valid CRDT; it converges by throwing away one concurrent write, which reminds you that convergence is not the same as preserving intent. The PN-counter cannot enforce a floor, because two regions can both take the last unit and the merge goes negative; that invariant needs coordination, for example escrowing stock per region. The observed-remove set is add-wins, not remove-wins, and op-based counters need exactly-once delivery because applying an increment twice counts twice. So I would use CRDTs for the cart and something with escrow or a single authority for stock.',
    followUps: [
      {
        prompt: 'Describe how escrow (a bounded counter) lets regions sell stock during a partition without overselling.',
        difficulty: 'expert',
        keyPoints: [
          'Split the available quantity into rights held by each region',
          'A region decrements only against its own rights, locally and without coordination',
          'Rights can be transferred between regions while they can communicate',
          'During a partition a region that exhausts its rights stops selling even if others have stock: availability is traded for the invariant',
        ],
      },
      {
        prompt: 'Why do CRDT sets and maps accumulate metadata, and why is removing it hard?',
        difficulty: 'expert',
        keyPoints: [
          'Removes leave tombstones or remembered tags so that late-arriving concurrent adds are handled correctly',
          'Per-replica entries in version vectors grow with the number of replicas ever involved',
          'A tombstone can be discarded only once every replica has seen the remove, which requires knowing the membership and their progress',
          'That stability detection is a form of coordination, done in the background',
        ],
      },
    ],
    prerequisites: ['Eventual consistency', 'Concurrent writes and conflict resolution'],
    versions: [],
    references: [
      {
        title: 'Conflict-free Replicated Data Types (Shapiro, Preguiça, Baquero, Zawirski)',
        kind: 'paper',
        locator: 'Proceedings of SSS 2011, LNCS 6976',
      },
      { title: 'CRDT.tech: About CRDTs', url: 'https://crdt.tech/', kind: 'article' },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Automatic Conflict Resolution; Detecting Concurrent Writes' },
    ],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-07' },
  },
])
