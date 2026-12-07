import { defineLessons } from '../define'

/**
 * Part 4.1 lesson for replication, consistency models and basic coordination (batch 8b).
 * Claims about PostgreSQL, Kafka, Jepsen, Raft and Lamport come from the pages and papers
 * fetched for the concept readings; quorum arithmetic was checked by hand. Every practice
 * step reuses an existing mapped item.
 */
export default defineLessons([
  {
    id: 'distributed-replication-consistency-and-coordination',
    title: 'Replication, consistency and coordination',
    objectives: [
      { concept: 'replication', objective: 'rep-model' },
      { concept: 'replication', objective: 'rep-lag' },
      { concept: 'replication', objective: 'rep-quorum' },
      { concept: 'consistency-models', objective: 'con-eventual' },
      { concept: 'consistency-models', objective: 'con-session' },
      { concept: 'consistency-models', objective: 'con-strong' },
      { concept: 'coordination-basics', objective: 'co-quorum' },
      { concept: 'coordination-basics', objective: 'co-clocks' },
      { concept: 'coordination-basics', objective: 'co-leader' },
    ],
    level: 3,
    prerequisites: ['distributed-system-model'],
    minutes: 65,
    segments: [
      {
        id: 'before-you-start',
        type: 'prerequisites',
        title: 'What this lesson builds on',
        concepts: ['distributed-system-model'],
      },
      {
        id: 'quick-check',
        type: 'diagnostic',
        title: 'Quick check: replication and read capacity',
        items: [{ kind: 'question', id: 'kafka-replication-004' }],
      },
      {
        id: 'replication-explained',
        type: 'explanation',
        title: 'Replication: copies, leaders, followers and lag',
        depths: {
          refresher: [
            '- **Replication** keeps copies of data on several machines for **availability** (a copy survives a failure) and sometimes **read capacity**. It is not a backup: a bad write or a delete is replicated too.',
            '- **Leader-follower**: writes go to a leader, followers copy its log. **Asynchronous** followers lag and recent commits can be lost on failover; **synchronous** replication makes the commit wait for a standby, which costs latency and, if the standby is down, availability.',
            '- Reads from followers can be **stale**. Fix with read-your-writes routing: remember the position of your last write and read from a replica only once it has caught up, otherwise read from the leader.',
            '- **Quorum** replication (Dynamo style): N replicas, write to W, read from R; if **R + W > N** every read overlaps every successful write.',
          ].join('\n'),
          foundational: [
            'A replica is a copy of data held by another machine. Replication has two goals: keep the data available when a machine or zone fails, and let several machines serve reads. It does **not** protect against a bad migration, a bug or an accidental delete, because the change is copied to every replica; backups do that.',
            '',
            "The commonest design is **leader-follower**. Clients send writes to the leader; the followers receive the leader's log and apply it. PostgreSQL streams its write-ahead log to a standby and Kafka has each partition lead by one broker with followers that pull from it. A follower is a *hot spare* and, in PostgreSQL, a read-only server. In Kafka's default configuration followers do not serve consumer fetches, so raising the replication factor adds durability, not read throughput.",
            '',
            'When does the leader consider a write done? With **asynchronous** replication, as soon as it has it itself. The PostgreSQL manual says the standby is then a small delay behind, typically under a second, and that if the primary crashes the committed transactions that were not yet shipped are lost, in proportion to the replication delay. With **synchronous** replication the commit waits until a standby has written it to its log; data can then be lost only if both machines fail at once, but every commit pays at least the round trip to the standby, and when the synchronous standby is down writes stall unless another takes over. Kafka sits between: a record is committed once all **in-sync replicas** have it, and the producer picks how many acknowledgements to wait for (0, 1 or all).',
            '',
            "Because followers lag, a reader on a follower can see old data, even its own write: a user saves an order, is redirected to a page served by a lagging replica and gets a 404. A sound fix is to keep the log position of the user's last commit and read from a replica only after it has replayed to that position, falling back to the leader; sending every read to the leader also works but gives up the read scaling.",
            '',
            '**Quorum** replication has no leader. Each key is stored on N replicas; a write succeeds when W acknowledge, and a read asks R replicas and takes the newest version. If **R + W > N**, any read set and any successful write set share at least one replica, so a read sees the latest acknowledged write. N = 5, W = 3, R = 3 satisfies this and survives two failures for both reads and writes.',
            '',
            '**Common misconceptions.** (1) Replicas are backups: they copy mistakes too. (2) More replicas always mean more read capacity: depends on the system; Kafka consumers read from leaders by default. (3) Synchronous replication is free insurance: it adds latency and a new way to lose availability.',
          ].join('\n'),
        },
      },
      {
        id: 'consistency-explained',
        type: 'explanation',
        title: 'Consistency models: what a read may return',
        depths: {
          refresher: [
            '- A **consistency model** states what reads may return in a replicated system.',
            '- **Eventual consistency** promises only that if writes stop, replicas converge. It says nothing about staleness during writes or how long convergence takes.',
            '- **Session guarantees** add per-client rules: **read-your-writes**, **monotonic reads** (never go backwards), **consistent prefix** (never see an effect before its cause).',
            '- **Linearizability**: every operation appears atomic, in an order consistent with real time; a read that starts after a write has completed sees it. It cannot be available under a network partition.',
            '- **CAP**: during a partition choose consistency or availability. **PACELC**: otherwise you still trade latency for consistency, and the two choices are independent.',
          ].join('\n'),
          foundational: [
            'Once data is copied, "what will a read return?" needs an answer. A **consistency model** is that answer, a contract between the store and its clients.',
            '',
            '**Eventual consistency** is the weakest useful model: if updates to an item stop, all replicas eventually return the same value. It is a promise about convergence, not about staleness. During the writes a client may read old values, in any order, for an unbounded time, and a stock page can show 3 items while checkout says none: that is the model working, not a bug.',
            '',
            '**Session guarantees** add rules per client. **Read-your-writes**: after you write, your later reads see that write or a newer one. **Monotonic reads**: if you read a value, later reads never return an older one (no flicker from SHIPPED back to PACKED). **Consistent prefix**: you never see a reply before the question it answers. Each is provided by a mechanism: route a client to the same replica or to the leader, carry a log position, order writes by a shared key. Jepsen classes read-your-writes as *sticky available*: every node keeps working as long as a client keeps talking to the same server.',
            '',
            "**Linearizability** is the strong end. Jepsen defines it as every operation appearing to take place atomically, in some order consistent with the real-time ordering of the operations. If client B's read completes and then client C's read starts, C cannot return an older value than B did. A history where it does can still be *sequentially consistent* (some single order of all operations explains the results and respects each client's own order) without being linearizable. Linearizability cannot be totally or sticky available: under a network partition some nodes must refuse to answer.",
            '',
            '**CAP** states that during a partition a system chooses between consistency (refuse some requests) and availability (answer, possibly stale). **PACELC** adds that without a partition there is still a trade between latency and consistency, and the two halves are independent choices: a system can be available and consistent-when-possible during a partition and still choose low latency otherwise. Many databases let each request choose its level, so decide per operation: a balance check may need a linearizable read, a "likes" counter does not.',
            '',
            '**Common misconceptions.** (1) Eventually consistent means a few milliseconds behind: there is no bound. (2) A CP database means consistency is solved: your application still needs session guarantees if it reads from followers. (3) CAP means pick any two always: the choice only bites during a partition.',
          ].join('\n'),
        },
      },
      {
        id: 'consistency-diagram',
        type: 'diagram',
        title: 'The models side by side',
        purpose:
          'Notice that each model is named after the symptom it removes, and that the stronger the guarantee the less it can offer during a partition.',
        exhibit: {
          id: 'consistency-models-table',
          kind: 'table',
          title: 'What each consistency model promises and what its absence looks like',
          columns: ['Model', 'Promise', 'Symptom when missing', 'Typical mechanism', 'During a partition'],
          rows: [
            [
              'Eventual',
              'Replicas converge once writes stop',
              'Stale reads for an unbounded time',
              'Anti-entropy, replication',
              'Every side keeps answering',
            ],
            [
              'Read-your-writes',
              'My reads see my writes',
              'I save, reload, and see the old value',
              'Read from leader, or carry a log position',
              'Sticky available (Jepsen)',
            ],
            [
              'Monotonic reads',
              'Reads never go backwards',
              'Status flickers from SHIPPED to PACKED',
              'Pin a client to one replica',
              'Totally available (Jepsen)',
            ],
            [
              'Consistent prefix',
              'Effects never appear before causes',
              'A reply appears before its question',
              'Order related writes through one partition',
              'Not classified by Jepsen',
            ],
            [
              'Linearizable',
              'Operations appear atomic in real-time order',
              'A later read returns an older value than an earlier one',
              'Consensus, single leader with synchronous reads',
              'Some or all nodes cannot make progress (Jepsen)',
            ],
          ],
          caption:
            'Availability cells marked Jepsen are quoted from jepsen.io/consistency/models (read your writes, monotonic reads, linearizable); Jepsen has no page for consistent prefix, and the eventual row is the usual textbook behaviour.',
        },
        alt: 'A table with five rows for eventual consistency, read-your-writes, monotonic reads, consistent prefix and linearizability. For each, columns give the promise, the symptom when the guarantee is missing, a typical mechanism and the behaviour during a network partition. Eventual consistency keeps answering everywhere; read-your-writes is sticky available and monotonic reads totally available per Jepsen; consistent prefix is not classified by Jepsen; linearizability makes some or all nodes unable to make progress.',
      },
      {
        id: 'coordination-explained',
        type: 'explanation',
        title: 'Coordination: quorums, clocks, leaders and leases',
        depths: {
          refresher: [
            '- A **majority quorum** is more than half of N: `⌊N/2⌋ + 1`. It tolerates `N − quorum` failures: 3 nodes need 2 and tolerate 1, 5 need 3 and tolerate 2, and **4 need 3 and still tolerate only 1**.',
            '- **Lamport clock**: increment on each local event; stamp messages; on receive set the clock to `max(local, received) + 1`. If a happened before b then `C(a) < C(b)`; the converse does not hold.',
            '- **Raft**: time is divided into **terms**; a follower that hears no leader for an **election timeout** becomes a candidate and asks for votes; **at most one leader per term**; randomized timeouts make split votes resolve.',
            '- A **lease** is a lock that expires. The holder can pause past its expiry, so the protected resource must check a **fencing token** that increases with each grant.',
          ].join('\n'),
          foundational: [
            'Machines without a shared clock still have to agree: who is leader, which write came first, who holds a lock. The tools are few.',
            '',
            '**Quorums.** A decision that needs a majority of N voters can be made by any group bigger than half; two such groups always overlap, so two conflicting decisions cannot both win. The majority is `⌊N/2⌋ + 1`. Three voters need two and tolerate one failure; five need three and tolerate two. Growing a cluster from three to four does not help: four need three, still one failure, and one more machine to fail. That is why consensus clusters have an odd size, and why five voters split over two zones as 3 and 2 lose the cluster when the zone with 3 fails.',
            '',
            "**Logical clocks.** Wall clocks disagree, so Lamport's paper orders events by *happened before*: events in one process, and a message send before its receive. Each process keeps a counter, increments it for every event, stamps each message with it, and on receipt sets its counter to `max(own, received) + 1`. The result satisfies the **clock condition**: if a happened before b then `C(a) < C(b)`. The converse is false: a smaller timestamp does not prove causality. An implementation that forgets the `+ 1` can give a receive the same timestamp as its send, and a tie-break by node id can then sort the receive before the send.",
            '',
            '**Leader election (Raft).** Raft divides time into **terms**. A follower that receives no message from a leader within its **election timeout** assumes there is no viable leader, increments its term, becomes a candidate, votes for itself and asks the others for votes. A candidate needs a majority; each server votes once per term, so **at most one leader can be elected in a term**. If two candidates split the votes, nobody wins, the timeouts expire again, and because each timeout is randomized one candidate usually gets ahead.',
            '',
            '**Leases and fencing.** A **lease** is a lock that expires, so a crashed holder cannot block others forever. With a single Redis instance you acquire it with `SET key token NX PX ttl` and release it only if the stored token is still yours (a script that checks and deletes atomically). The danger is a holder that pauses (garbage collection, a stalled VM) past its expiry and then writes while a new holder is active. A **fencing token** closes the gap: the lock service issues an increasing number with each grant, and the protected resource rejects a request carrying a lower number than one it has already seen.',
            '',
            '**Common misconceptions.** (1) Adding a fourth node makes a three-node cluster safer: it adds cost without tolerating more failures. (2) A lock with a TTL guarantees mutual exclusion: not without fencing, because the holder can outlive its lease. (3) A smaller Lamport timestamp means the event happened first: only that it could have.',
          ].join('\n'),
        },
        simplifications: [
          'Raft log replication, commit rules and membership changes are left out; only terms, election and the majority rule are covered.',
        ],
      },
      {
        id: 'worked-quorum',
        type: 'worked-example',
        title: 'Worked example: choosing R and W for seven replicas',
        problem:
          'A leaderless store keeps N = 7 replicas of every key. Reads and writes must both keep succeeding when any two replicas are unavailable, and every read must see the latest acknowledged write. The workload is read-heavy, so reads should wait for as few replicas as possible. Choose R and W.',
        assumptions: [
          'A write is acknowledged when W replicas confirm it; a read waits for R responses and returns the newest version among them.',
          'Replicas fail only by being unavailable; there are no partial writes.',
        ],
        steps: [
          {
            text: 'Availability: with two replicas down, only 5 can answer. Writes need W of them and reads need R, so W ≤ 5 and R ≤ 5.',
            why: 'A quorum larger than the number of live replicas can never be reached, and the operation would fail.',
            state: 'W ≤ 5, R ≤ 5',
          },
          {
            text: 'Freshness: every read set must overlap every write set. Two sets of sizes R and W out of 7 are guaranteed to share a replica when R + W > 7, that is R + W ≥ 8.',
            why: 'If R + W ≤ 7 a read can pick exactly the replicas the write skipped and miss it.',
            state: 'R + W ≥ 8',
          },
          {
            text: 'Read-heavy workload: make R as small as the constraints allow. With W at most 5, R must be at least 8 − 5 = 3. Choose W = 5 and R = 3.',
            why: 'Larger W lets R shrink, which speeds up the common operation; writes get slower but rarely happen.',
            state: 'W = 5, R = 3: sum 8 > 7',
          },
          {
            text: 'Check the corner: can R = 2 work? It would need W ≥ 6, but W ≤ 5. And W = R = 4 is valid but makes reads wait for 4 replicas, one more than necessary.',
            why: 'Testing the neighbouring choices confirms the answer is the smallest R that satisfies both constraints.',
            learnerCompletes: true,
          },
        ],
        result:
          'W = 5 and R = 3 satisfy both constraints (5 and 3 are at most 5, and 3 + 5 = 8 > 7). R = 3 is the smallest read quorum that still overlaps every write quorum while writes can survive two failures.',
        incorrectApproach: {
          approach:
            'Choosing a simple majority for both, W = R = 4 for N = 7, or lowering R to 1 for speed with W = 5.',
          whyItFails:
            'W = R = 4 works but makes the common read wait for more replicas than needed. R = 1 with W = 5 gives R + W = 6, which is not more than 7, so a read can hit a replica that missed the latest write and return a stale value.',
        },
        next: { kind: 'question', id: 'distsys-consensus-001' },
      },
      {
        id: 'guided-quorum-growth',
        type: 'guided',
        title: 'Guided practice: growing a consensus cluster to four members',
        item: { kind: 'question', id: 'distsys-consensus-004' },
        support:
          'Work out the majority of four, then compare how many failures three and four members each tolerate. Hints are available.',
      },
      {
        id: 'recall-eventual',
        type: 'recall',
        title: 'Recall: what eventual consistency promises',
        item: { kind: 'question', id: 'distsys-consistency-004' },
      },
      {
        id: 'apply-read-your-writes',
        type: 'application',
        title: 'Application: seeing your own writes on a replicated PostgreSQL',
        item: { kind: 'question', id: 'distsys-consistency-006' },
      },
      {
        id: 'apply-quorum',
        type: 'application',
        title: 'Application: a write quorum for two requirements',
        item: { kind: 'question', id: 'distsys-consensus-001' },
      },
      {
        id: 'apply-lsn-token',
        type: 'application',
        title: 'Application: seeing your order straight after creating it',
        item: { kind: 'question', id: 'sysdesign-modeling-008' },
      },
      {
        id: 'remember',
        type: 'summary',
        title: 'What to remember',
        points: [
          'Replicas give availability and sometimes read capacity, not backup. Asynchronous followers lag and can lose recent commits; synchronous replication costs latency and can stall writes.',
          'Eventual consistency promises only convergence once writes stop. Session guarantees such as read-your-writes need a mechanism: route to the leader or carry a log position.',
          'Linearizability makes operations appear atomic in real-time order and cannot be fully available under a partition; choose the level per operation.',
          'Majority is more than half; R + W > N makes read and write sets overlap. A fourth member adds no failure tolerance over three.',
          'Leader election uses terms and randomized timeouts; locks with expiry need fencing tokens; a smaller Lamport timestamp does not prove an event came first.',
        ],
      },
    ],
    completion: { attempt: ['recall-eventual', 'apply-read-your-writes', 'apply-quorum', 'apply-lsn-token'] },
    review: {
      status: 'reviewed',
      method: 'docs',
      on: '2026-12-07',
      by: 'second-model',
      checks: ['claims', 'references'],
      limitations:
        'Jepsen pages fetched (table corrected for monotonic reads and consistent prefix), PostgreSQL warm-standby page, Raft and Lamport paper text, Dynamo R + W > N. Quorum arithmetic by hand. CAP and PACELC, Kafka replication details and the Redis fencing text were not checked in a source.',
      fingerprint: '9460dfe2069312b9',
    },
  },
])
