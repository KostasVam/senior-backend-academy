import { defineQuestions } from '@/content/define'

export default defineQuestions('distributed-systems', 'consensus-coordination', [
  {
    id: 'distsys-consensus-001',
    tags: ['quorum', 'replication', 'availability', 'leaderless'],
    difficulty: 'intermediate',
    format: 'estimation',
    interaction: 'numeric',
    title: 'Choosing a write quorum under two requirements',
    prompt:
      'A leaderless (Dynamo-style) key-value store keeps **N = 5** replicas of every key. A write succeeds once **W** replicas have acknowledged it. A read waits for responses from **R** replicas and returns the newest version among them.\n\nTwo requirements must hold at the same time:\n\n1. Every read quorum shares at least one replica with every successful write quorum.\n2. Reads **and** writes keep succeeding when any **two** replicas are unavailable.\n\nWhat must W be?',
    unit: 'replicas',
    expected: 3,
    fullWithinPct: 0,
    explanation:
      'Translate each requirement into an inequality.\n\n- **Overlap.** A set of R replicas and a set of W replicas, both drawn from N, are certain to intersect only if `R + W > N`. With N = 5: `R + W ≥ 6`.\n- **Availability with two replicas down.** Only three replicas can answer, so `W ≤ 3` and `R ≤ 3`.\n\nFrom `R ≤ 3` and `R + W ≥ 6` it follows that `W ≥ 3`. Together with `W ≤ 3`, **W = 3**, and R = 3 as well.\n\nThis is why majority quorums are the usual choice: with N = 5 they are the only configuration that tolerates two failures on both paths while keeping the overlap. Any attempt to make one side cheaper makes the other more fragile. For example R = 1 forces W = 5, and then one unavailable replica blocks all writes.\n\nNote what overlap does and does not give. It ensures that a read contacts at least one replica that holds the latest *successful* write. It does not by itself make the store linearizable: concurrent writes, writes that reached fewer than W replicas and were reported as failed but not rolled back, sloppy quorums and replicas restored from old state can all still produce stale or surprising reads.',
    productionImplications:
      'Quorum settings are a statement about which failures you ride through and at what latency: the slowest of the fastest W (or R) replicas sets the response time. Before tuning them, check what the store really does. Many leaderless stores use sloppy quorums and hinted handoff by default, which keep writes available but break the overlap argument, and they offer consistency levels per request that silently change R and W. Monitor how often read repair finds divergent replicas, since that measures how much the overlap is doing for you.',
    misconceptions: [
      {
        claim: 'R + W > N makes a leaderless store strongly consistent.',
        correction:
          'It makes a read overlap with the latest successful write. Concurrent writes, partially applied failed writes and sloppy quorums can still yield stale or conflicting results; linearizability needs more, such as synchronous read repair or consensus.',
      },
      {
        claim: 'Lowering R only affects reads.',
        correction: 'To keep the overlap, W has to rise by the same amount, which reduces the number of failures that writes can tolerate.',
      },
    ],
    modelAnswer:
      'Three. For read and write quorums to always intersect I need R plus W greater than N, so at least six with five replicas. To survive two replicas being down on both paths, neither R nor W can exceed three. The only pair that satisfies both is three and three, the majority quorum. I would add that overlap is not the same as linearizability: it only tells me a read touches a replica that has the latest successful write, and concurrent writes or sloppy quorums can still give me stale data.',
    followUps: [
      {
        prompt: 'Operations want faster reads and propose R = 1. What does that require of W to keep the overlap, and what is the consequence?',
        difficulty: 'intermediate',
        keyPoints: [
          'W must be 5 so that R + W > N',
          'Every write then needs all five replicas, so a single unavailable replica blocks writes',
          'Write latency becomes that of the slowest replica',
          'Alternatively keep W = 3, accept stale reads at R = 1 and say so explicitly',
        ],
      },
      {
        prompt: 'Give two concrete ways in which a store with R + W > N can still return a stale value.',
        difficulty: 'advanced',
        keyPoints: [
          'A sloppy quorum accepts writes on nodes outside the key\'s home replicas, so a later read of the home replicas may miss them',
          'A write that reached fewer than W replicas is reported as failed but stays on those replicas, and may or may not be returned by later reads',
          'A read concurrent with a write may see the new value on one replica and a following read may not',
          'A replica restored from an old backup reduces the number of replicas holding a value below W',
          'Last-write-wins with skewed clocks can discard the newer write during reconciliation',
        ],
      },
    ],
    prerequisites: ['Replication', 'Set intersection of quorums'],
    versions: [],
    references: [
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 5, Quorums for reading and writing; Limitations of Quorum Consistency' },
      {
        title: 'Dynamo: Amazon\'s Highly Available Key-value Store (DeCandia et al.)',
        kind: 'paper',
        locator: 'SOSP 2007, section 4.5',
      },
    ],
    hints: ['Write the overlap requirement as an inequality in R, W and N.', 'With two replicas down, what is the largest quorum that can still be assembled?'],
    estimatedSeconds: 90,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-consensus-002',
    tags: ['raft', 'terms', 'leader-election', 'split-brain', 'majority'],
    difficulty: 'advanced',
    format: 'single-choice',
    interaction: 'single',
    title: 'A write sent to a Raft leader on the minority side of a partition',
    prompt:
      'A Raft cluster has five nodes: A, B, C, D and E. A is the leader in term 3. A network partition leaves A and B on one side and C, D and E on the other. C is elected leader for term 4 and goes on committing entries. A has not yet learned of this, and a client that can still reach A sends it the write `x = 7`.\n\nWhat happens to that write?',
    options: [
      {
        id: 'never-committed',
        text: 'A appends it and sends it to B, but two of five nodes are not a majority, so it is never committed. After the partition heals, A steps down and the entry is overwritten.',
        rationale:
          'Correct. Commitment needs the entry on a majority of the whole cluster, three of five. When A next exchanges any message with a node in term 4 it becomes a follower, and the log consistency check makes it replace its conflicting entries with those of C.',
      },
      {
        id: 'committed-in-term',
        text: 'A commits it once B acknowledges, because a leader stays authoritative for its own term. After the partition heals, the two logs are merged in index order.',
        rationale:
          'A term does not confer authority to commit; a majority does. Raft never merges logs: a follower\'s conflicting entries are deleted and replaced by the leader\'s.',
      },
      {
        id: 'rejected-at-once',
        text: 'A rejects it at once, because a Raft leader verifies that it can reach a majority before it accepts a client request into its log.',
        rationale:
          'A leader appends first and then replicates. A cannot know at once that it is cut off. Some implementations make a leader step down after an election timeout without majority contact, but that is detection after the fact, not a check before accepting.',
      },
      {
        id: 'wins-after-heal',
        text: 'It is stored on A and B and, after the partition heals, replaces the entry of C at the same index, because it was written to that index first.',
        rationale:
          'Arrival order plays no part. C\'s entries carry the higher term and are committed on a majority. Raft guarantees that committed entries are never overwritten.',
      },
      {
        id: 'forwarded',
        text: 'A forwards it to C, because any node that is not the current leader redirects client requests to the leader it knows about.',
        rationale: 'A still believes that it is the leader, so it has no reason to redirect, and it cannot reach C in any case.',
      },
    ],
    answer: 'never-committed',
    explanation:
      'Two rules of Raft decide the outcome.\n\n**A majority commits.** An entry is committed only when the leader has stored it on a majority of the full cluster. A can reach only B: two of five. The entry `x = 7` stays in the logs of A and B, uncommitted, and A never applies it or confirms it to the client. Meanwhile C, D and E form a majority and commit entries in term 4. Because any two majorities of five share a node, two leaders cannot both commit: this is what rules out split-brain.\n\n**Terms expose stale leaders.** Every message carries the sender\'s term. A node that sees a higher term than its own updates its term and becomes a follower; a node that receives a request with a lower term rejects it. When the partition heals, A learns of term 4 from the first message exchanged, in either direction, and steps down. C\'s `AppendEntries` then fails the consistency check at the index where the logs diverge, and A and B delete their conflicting entries and take C\'s.\n\nFrom the client\'s point of view the write neither succeeded nor failed: it received no answer. It must retry against the new leader, and the request needs an identifier so that the retry cannot apply twice if the first attempt did get through in some other scenario.\n\nOne trap remains for **reads**. Until A learns of term 4 it believes that it is the leader. If it answers reads from its local state, they can be stale. Raft therefore requires a leader to confirm its leadership with a majority before answering a read, or to rely on a lease with bounded clock drift.',
    productionImplications:
      'For clients of etcd, Consul, ZooKeeper-like systems and Raft-based databases this means: a timeout is an unknown outcome, never a failure, so writes need idempotency (request identifiers, conditional updates) to be retried safely. Know the read mode in use, since many systems offer faster "stale" or "local" reads that give up linearizability. Operationally, a leader that keeps accepting requests it cannot commit shows up as rising write latency and timeouts on the minority side; implementations with a quorum check on the leader step down sooner, so that clients fail over.',
    misconceptions: [
      {
        claim: 'During a partition a Raft cluster has two working leaders.',
        correction:
          'Two nodes may believe that they are leader, in different terms. Only the one with a majority can commit. The other can append entries locally, but they are never committed and are discarded later.',
      },
      {
        claim: 'An entry stored on the leader and one follower is durable.',
        correction: 'In a five-node cluster it must be on three nodes to be committed. Uncommitted entries can be overwritten by a later leader.',
      },
      {
        claim: 'After a partition heals, Raft reconciles both sides\' logs.',
        correction: 'There is no reconciliation. The leader\'s log wins, and followers delete entries that conflict with it. Safety comes from never committing on the minority side.',
      },
    ],
    modelAnswer:
      'A appends the entry and replicates it to B, but that is two out of five, and commitment needs a majority of the whole cluster, so the entry is never committed and the client gets no acknowledgement. C, D and E are a majority, so the new leader in term 4 keeps committing. When the partition heals, the first message A sees with term 4 makes it step down, and the consistency check in AppendEntries makes A and B delete their uncommitted entries and take C\'s log. So the write is lost, but it was never acknowledged, which is the point. The client sees a timeout, which is an unknown outcome, so it retries against the new leader with an idempotent request. I would also watch reads: A could serve stale reads until it steps down unless reads are confirmed with a majority.',
    followUps: [
      {
        prompt: 'Why can C, D and E be sure that the new leader they elect has every entry that was committed in term 3?',
        difficulty: 'advanced',
        keyPoints: [
          'A committed entry is stored on a majority, and any majority that elects a leader overlaps with it in at least one node',
          'A node grants its vote only if the candidate\'s log is at least as up to date as its own (higher last term, or same term and at least the same length)',
          'So a candidate missing a committed entry cannot gather a majority of votes',
          'This is the leader completeness property',
        ],
      },
      {
        prompt: 'How does a Raft leader serve a linearizable read without writing a log entry for it?',
        difficulty: 'expert',
        keyPoints: [
          'It must know that it has committed an entry in its current term, so that its commit index is current (a no-op entry at the start of the term)',
          'ReadIndex: record the commit index, confirm leadership by a heartbeat round acknowledged by a majority, wait until the state machine has applied that index, then answer',
          'Lease-based reads skip the heartbeat round but depend on bounded clock drift',
          'Follower reads can use the same index obtained from the leader',
        ],
      },
    ],
    prerequisites: ['Replicated logs', 'Majority quorums', 'Network partitions'],
    versions: [],
    references: [
      {
        title: 'In Search of an Understandable Consensus Algorithm, extended version (Ongaro, Ousterhout)',
        url: 'https://raft.github.io/raft.pdf',
        kind: 'paper',
        locator: 'Sections 5.1 to 5.4 and section 8',
      },
      { title: 'Designing Data-Intensive Applications (Kleppmann)', kind: 'book', locator: 'Chapter 9, Epoch numbering and quorums' },
    ],
    hints: ['How many nodes must store an entry before it counts as committed in a five-node cluster?'],
    estimatedSeconds: 120,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
  {
    id: 'distsys-consensus-003',
    tags: ['clock-skew', 'last-write-wins', 'lamport-timestamps', 'version-vectors', 'causality'],
    difficulty: 'expert',
    format: 'multiple-choice',
    interaction: 'multi',
    title: 'Last-write-wins with a clock that runs ahead',
    prompt:
      'A leaderless replicated store resolves conflicting writes to a key with last-write-wins, using the wall-clock time of the node that accepts each write. The clock of node A runs 200 ms ahead; the clock of node B is accurate.\n\n1. At true time 10:00:00.000 client 1 writes `x = 1` through node A.\n2. Client 2 reads `x = 1`. At true time 10:00:00.100 it writes `x = 2` through node B, a value it computed from what it read.\n\nBoth writes are acknowledged, and the replicas later exchange their data.\n\nSelect all statements that are correct.',
    options: [
      {
        id: 'later-write-lost',
        text: 'The replicas converge on `x = 1`. The second write is discarded without an error, although it was causally later.',
        rationale:
          'Correct. A stamps its write 10:00:00.200 and B stamps the later write 10:00:00.100. Last-write-wins keeps the higher timestamp and silently drops the other.',
      },
      {
        id: 'version-vectors',
        text: 'With version vectors, where a write carries the version that the client had read, the store could tell that `x = 2` supersedes `x = 1`.',
        rationale:
          'Correct. Client 2 wrote after reading `x = 1`, so its write carries a version that dominates the version of `x = 1`. The store sees a successor, not a conflict, whatever the clocks say.',
      },
      {
        id: 'lamport-orders',
        text: 'With Lamport timestamps that clients carry from reads into later writes, node B would assign `x = 2` a higher timestamp than `x = 1`.',
        rationale:
          'Correct. A node receiving a request sets its counter above the highest value it has seen, including the one in the request. Client 2 presents the timestamp of `x = 1`, so the new write gets a larger one.',
      },
      {
        id: 'ntp-fixes',
        text: 'Keeping clocks within 10 ms of each other with NTP makes last-write-wins safe for causally related writes.',
        rationale:
          'Two causally related writes can be less than 10 ms apart, and NTP gives an estimate without a hard bound: clocks can jump, drift or be misconfigured. Smaller skew makes the anomaly rarer and no less silent.',
      },
      {
        id: 'lamport-concurrency',
        text: 'Lamport timestamps would additionally show whether two writes were concurrent, so that real conflicts could be flagged.',
        rationale:
          'Lamport timestamps give a total order that is consistent with causality, but two timestamps cannot tell you whether the events were causally related or concurrent. That requires version vectors.',
      },
      {
        id: 'siblings',
        text: 'Because the writes were accepted by different nodes, the store recognises a conflict and keeps both values for the application to merge.',
        rationale: 'Keeping siblings is the alternative to last-write-wins. Under last-write-wins the store picks one value by timestamp and never surfaces a conflict.',
      },
    ],
    answer: ['later-write-lost', 'version-vectors', 'lamport-orders'],
    explanation:
      'Work out the timestamps. Node A stamps `x = 1` with its own clock: 10:00:00.200. Node B stamps `x = 2` with 10:00:00.100. When replicas reconcile, last-write-wins compares 200 with 100 and keeps `x = 1`. The write that happened later, and that was *derived from* the first one, disappears. Nobody receives an error.\n\nWall clocks cannot order events across machines, because each machine has its own clock with unknown and changing error. The order that matters to an application is **causality**: which write knew about which.\n\n- **Lamport timestamps** are counters. Each node increments its counter for every event and, on receiving a message, first raises it above the counter in the message. If event *a* could have influenced event *b*, then `L(a) < L(b)`. The reverse does not hold: from `L(a) < L(b)` you cannot conclude that *a* influenced *b*. They give a total order consistent with causality, which is enough for "the later write wins" to respect causality, provided clients pass on what they have seen.\n- **Version vectors** keep one counter per replica. Comparing two vectors gives one of three answers: the first dominates the second, the second dominates the first (in both cases one is a successor of the other), or neither dominates (the writes are concurrent). That third answer is what lets a store detect a real conflict and keep both versions instead of guessing.\n\nIn this scenario the writes are not concurrent at all. A system that tracked causality would simply let `x = 2` replace `x = 1`.',
    productionImplications:
      'Last-write-wins is the default conflict policy in several widely used multi-writer and leaderless stores, and clock problems in production are ordinary: NTP misconfiguration, a virtual machine resumed from a pause, a leap-second smear applied on some hosts. The resulting data loss produces no error and no log line. Use last-write-wins only for values that are written once or where losing an update is harmless. For anything else prefer single-leader writes per key, conditional writes (compare-and-set on a version), or data types that merge. Where timestamps must be used, monitor clock offset on every node and treat a node with a large offset as unhealthy.',
    misconceptions: [
      {
        claim: 'With NTP, timestamps from different machines can be compared to decide which event happened first.',
        correction: 'Only when the events are further apart than the clock error, which is neither known precisely nor bounded. Close events can be ordered wrongly, and nothing signals it.',
      },
      {
        claim: 'Lamport timestamps tell you which of two events happened first.',
        correction:
          'They guarantee that a cause has a smaller timestamp than its effect. A smaller timestamp does not prove causation; the two events may be concurrent.',
      },
      {
        claim: 'Last-write-wins loses data only when two writes are truly simultaneous.',
        correction: 'It can discard a write that happened clearly later, and even one that was computed from the value that survives, whenever the accepting node\'s clock is behind.',
      },
    ],
    modelAnswer:
      'Node A is 200 milliseconds ahead, so it stamps the first write at point two hundred, and B stamps the later write at point one hundred. Last-write-wins keeps the higher timestamp, so the replicas converge on x equals 1 and the second write, which was derived from the first, is silently dropped. Tighter NTP only shrinks the window, because related writes can be closer together than any skew and NTP gives no hard bound. What I need is causality. Lamport timestamps would order the second write after the first if clients carry the timestamp they read, since the node bumps its counter past it. They give a total order consistent with causality but cannot tell me whether two writes were concurrent. Version vectors can: here they would show that the second write supersedes the first, and in a real conflict they would show concurrency so I can keep both and merge.',
    followUps: [
      {
        prompt: 'Two version vectors for the same key are `{A: 2, B: 1}` and `{A: 1, B: 2}`. What is their relationship and what should the store do?',
        difficulty: 'advanced',
        keyPoints: [
          'Neither dominates: each is ahead on one component, so the writes are concurrent',
          'The store should keep both versions (siblings) and return them to the reader, or apply a deterministic merge',
          'The merged value is written back with a vector that dominates both, for example `{A: 2, B: 2}` plus the increment of the node that accepts the write',
          'Picking one by timestamp at this point is last-write-wins again',
        ],
      },
      {
        prompt: 'Some databases do use physical time for ordering and remain correct. What do they add to make that safe?',
        difficulty: 'expert',
        keyPoints: [
          'They do not trust a single timestamp; they work with a bound on clock uncertainty',
          'Spanner\'s TrueTime returns an interval and commit waits out the uncertainty before making a transaction visible',
          'Hybrid logical clocks combine physical time with a logical counter so that causality is preserved even when clocks disagree',
          'Nodes whose clock offset exceeds the configured bound must remove themselves, or correctness is lost',
        ],
      },
    ],
    prerequisites: ['Replication with several writers', 'Clock synchronisation basics'],
    versions: [],
    references: [
      {
        title: 'Time, Clocks, and the Ordering of Events in a Distributed System (Lamport)',
        url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf',
        kind: 'paper',
      },
      {
        title: 'Designing Data-Intensive Applications (Kleppmann)',
        kind: 'book',
        locator: 'Chapter 8, Timestamps for ordering events; Chapter 5, Version vectors; Chapter 9, Lamport timestamps',
      },
    ],
    hints: ['Compute the timestamp that each node attaches to its write.'],
    estimatedSeconds: 180,
    review: { status: 'reviewed', method: 'reasoning', on: '2026-12-06' },
  },
])
